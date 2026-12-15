import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
  appId?: string;
}

let firebaseConfig: FirebaseAppletConfig = {};
try {
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;
  }
} catch (err) {
  console.error('Gagal membaca firebase-applet-config.json:', err);
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Simple token verification cache (hash -> { uid, expiresAt })
const tokenCache = new Map<string, { uid: string; expiresAt: number }>();
// Simple Gemini rate limiter (uid -> timestamps[])
const rateLimitMap = new Map<string, number[]>();

function checkRateLimit(uid: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 20;
  const timestamps = (rateLimitMap.get(uid) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    rateLimitMap.set(uid, timestamps);
    return false;
  }
  timestamps.push(now);
  rateLimitMap.set(uid, timestamps);
  return true;
}

async function verifyFirebaseUser(req: express.Request, res: express.Response): Promise<string | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi masuk Google diperlukan untuk memakai fitur ini.' });
    return null;
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    res.status(401).json({ error: 'Token sesi tidak valid.' });
    return null;
  }

  const tokenHash = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = tokenCache.get(tokenHash);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.uid;
  }

  if (!firebaseConfig.apiKey) {
    res.status(500).json({ error: 'Konfigurasi Firebase server belum tersedia.' });
    return null;
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Sesi masuk sudah berakhir. Silakan masuk kembali dengan Google.' });
      return null;
    }

    const data = (await verifyRes.json()) as {
      users?: Array<{ localId?: string; emailVerified?: boolean }>;
    };
    const userRecord = data.users?.[0];
    if (!userRecord?.localId || !userRecord.emailVerified) {
      res.status(403).json({ error: 'Akun Google belum terverifikasi.' });
      return null;
    }

    tokenCache.set(tokenHash, {
      uid: userRecord.localId,
      expiresAt: Date.now() + 5 * 60_000,
    });
    return userRecord.localId;
  } catch (err) {
    console.error('Verifikasi token gagal:', err);
    res.status(502).json({ error: 'Gagal memverifikasi sesi pengguna.' });
    return null;
  }
}

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function handleGeminiError(err: unknown, res: express.Response) {
  console.error('Gemini API error:', err);
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes('API_KEY') || message.includes('PERMISSION_DENIED')) {
    return res.status(500).json({
      error: 'Kunci Gemini API belum aktif atau tidak valid di pengaturan server.',
    });
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return res.status(429).json({
      error: 'Permintaan ke Gemini sedang penuh. Tunggu sebentar lalu coba lagi.',
    });
  }
  return res.status(500).json({
    error: 'Gagal menghubungi Gemini saat ini. Kamu tetap bisa melanjutkan tanpa AI.',
  });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    if (req.path === '/sw.js' || req.path === '/manifest.webmanifest') {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
    next();
  });
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // 1. Jurnal Cerita: Maksimal 2 pertanyaan lanjutan setelah jawaban b dan c
  app.post('/api/gemini/journal-followups', async (req, res) => {
    const uid = await verifyFirebaseUser(req, res);
    if (!uid) return;
    if (!checkRateLimit(uid)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan dalam semenit. Tunggu sebentar ya.' });
      return;
    }

    const mood = cleanText(req.body?.mood, 40);
    const moment = cleanText(req.body?.moment, 4000);
    const whyFelt = cleanText(req.body?.whyFelt, 4000);

    if (!moment && !whyFelt) {
      res.status(400).json({ error: 'Isi momen atau alasan terlebih dahulu agar pertanyaan bisa dibuat.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY belum terpasang di server.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `Suasana hati: ${mood || 'tidak disebutkan'}`,
          `Momen yang paling menempel: ${moment || '(dilewati)'}`,
          `Alasan momen itu terasa begitu: ${whyFelt || '(dilewati)'}`,
        ].join('\n'),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'Kamu adalah pendamping menulis yang hangat, tenang, dan berempati dalam bahasa Indonesia untuk penulis pemula. ' +
            'Berdasarkan cerita singkat pengguna, buat TEPAT 1 atau maksimal 2 pertanyaan lanjutan yang spesifik terhadap detail yang ditulis pengguna, untuk membantu mereka menggali memori, sudut pandang, atau detail adegan. ' +
            'ATURAN KETAT: ' +
            '1) DILARANG mendiagnosis kondisi psikologis/medis. ' +
            '2) DILARANG menyimpulkan atau melabeli kondisi mental pengguna (mis. jangan menyebut depresi, trauma, gangguan kecemasan, dll). ' +
            '3) DILARANG mengarang kejadian, tokoh, atau fakta baru yang tidak ada di teks pengguna. ' +
            '4) Setiap pertanyaan singkat (1 kalimat), ramah, dan boleh dijawab singkat atau dilewati.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Maksimal 2 pertanyaan lanjutan spesifik dalam bahasa Indonesia.',
              },
            },
            required: ['questions'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as { questions?: unknown };
      const questions = Array.isArray(parsed.questions)
        ? parsed.questions
            .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
            .map((q) => q.trim().slice(0, 400))
            .slice(0, 2)
        : [];

      res.json({ questions });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  // 2. Jurnal Cerita: Ubah jadi bahan cerita (1 ide cerita, 1 ide adegan, 1 konflik)
  app.post('/api/gemini/journal-to-seeds', async (req, res) => {
    const uid = await verifyFirebaseUser(req, res);
    if (!uid) return;
    if (!checkRateLimit(uid)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan dalam semenit. Tunggu sebentar ya.' });
      return;
    }

    const mood = cleanText(req.body?.mood, 40);
    const moment = cleanText(req.body?.moment, 4000);
    const whyFelt = cleanText(req.body?.whyFelt, 4000);
    const sensoryDetails = cleanText(req.body?.sensoryDetails, 4000);
    const wantOrFear = cleanText(req.body?.wantOrFear, 4000);
    const gratitude = cleanText(req.body?.gratitude, 2000);
    const nextScene = cleanText(req.body?.nextScene, 4000);
    const followupQuestions = Array.isArray(req.body?.followupQuestions)
      ? req.body.followupQuestions.slice(0, 2).map((s: unknown) => cleanText(s, 500))
      : [];
    const followupAnswers = Array.isArray(req.body?.followupAnswers)
      ? req.body.followupAnswers.slice(0, 2).map((s: unknown) => cleanText(s, 4000))
      : [];

    const combinedText = [
      mood && `Suasana: ${mood}`,
      moment && `Momen: ${moment}`,
      whyFelt && `Mengapa terasa begitu: ${whyFelt}`,
      followupQuestions[0] && followupAnswers[0] && `Tanya 1 (${followupQuestions[0]}): ${followupAnswers[0]}`,
      followupQuestions[1] && followupAnswers[1] && `Tanya 2 (${followupQuestions[1]}): ${followupAnswers[1]}`,
      sensoryDetails && `Detail indera: ${sensoryDetails}`,
      wantOrFear && `Keinginan/Ketakutan: ${wantOrFear}`,
      gratitude && `Hal yang disyukuri: ${gratitude}`,
      nextScene && `Lanjutan adegan versi penulis: ${nextScene}`,
    ]
      .filter(Boolean)
      .join('\n');

    if (!combinedText) {
      res.status(400).json({ error: 'Isi minimal satu kartu jurnal sebelum mengubahnya menjadi bahan cerita.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY belum terpasang di server.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: combinedText,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'Kamu adalah mentor menulis fiksi berbahasa Indonesia yang hangat untuk penulis pemula. ' +
            'Ubah catatan jurnal pribadi pengguna menjadi 3 bahan awal cerita yang siap dikembangkan sendiri oleh penulis: ' +
            '1) storyIdea (1 premis ide cerita pendek), ' +
            '2) sceneIdea (1 ide adegan yang hidup berdasarkan detail yang ditulis), ' +
            '3) conflictIdea (1 konflik cerita yang bisa digali). ' +
            'ATURAN KETAT: Jangan menuliskan cerpen utuh, jangan mendiagnosis atau menilai kondisi mental penulis, dan gunakan bahan dari catatan penulis secara natural.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              storyIdea: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  notes: { type: Type.STRING },
                  tags: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['title', 'notes', 'tags'],
              },
              sceneIdea: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  notes: { type: Type.STRING },
                  tags: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['title', 'notes', 'tags'],
              },
              conflictIdea: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  notes: { type: Type.STRING },
                  tags: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['title', 'notes', 'tags'],
              },
            },
            required: ['storyIdea', 'sceneIdea', 'conflictIdea'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  // 3. Editor / Template: Pertanyaan pemantik atau saran ringan (tanpa menuliskan karya)
  app.post('/api/gemini/writing-prompts', async (req, res) => {
    const uid = await verifyFirebaseUser(req, res);
    if (!uid) return;
    if (!checkRateLimit(uid)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan dalam semenit. Tunggu sebentar ya.' });
      return;
    }

    const title = cleanText(req.body?.title, 200);
    const genre = cleanText(req.body?.genre, 40);
    const excerpt = cleanText(req.body?.excerpt, 6000);
    const notes = cleanText(req.body?.notes, 3000);

    if (!title && !excerpt && !notes) {
      res.status(400).json({ error: 'Tuliskan sedikit judul, catatan, atau draf terlebih dahulu.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY belum terpasang di server.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `Jenis tulisan: ${genre || 'cerpen'}`,
          `Judul sementara: ${title || '(belum ada)'}`,
          `Catatan: ${notes || '(kosong)'}`,
          `Cuplikan draf: ${excerpt || '(masih kosong)'}`,
        ].join('\n'),
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'Kamu adalah pendamping menulis yang tenang dan mendukung penulis pemula dalam bahasa Indonesia. ' +
            'Berikan tepat 3 pertanyaan pemantik atau saran arah pengembangan yang ringkas (1-2 kalimat per poin). ' +
            'ATURAN KETAT: DILARANG menuliskan kalimat cerita, paragraf, bait puisi, atau artikel jadi untuk pengguna. Fokus hanya pada pertanyaan pemantik dan saran ringan agar pengguna menulis karyanya sendiri.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['suggestions'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as { suggestions?: unknown };
      const suggestions = Array.isArray(parsed.suggestions)
        ? parsed.suggestions
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim().slice(0, 500))
            .slice(0, 3)
        : [];

      res.json({ suggestions });
    } catch (err) {
      handleGeminiError(err, res);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ruang Cerita server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
