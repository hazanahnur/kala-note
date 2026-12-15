const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_INPUT_FILE_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_DATA_URL_LENGTH = 240000; // Aman di bawah batas 260 KB Firestore rule & dokumen 1 MB
const MAX_DIMENSION = 480;

export function isValidCharacterDataUrl(url: string): boolean {
  if (!url) return false;
  if (url.length > 260000) return false;
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url);
}

/**
 * Memvalidasi, mengecilkan dimensi, dan mengompres gambar unggahan pengguna
 * melalui canvas agar aman, bebas metadata berbahaya, dan ringan disimpan di Firestore.
 */
export async function processUploadedCharacterImage(file: File): Promise<string> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error('Format gambar harus JPG, PNG, atau WebP.');
  }
  if (file.size > MAX_INPUT_FILE_BYTES) {
    throw new Error('Ukuran gambar terlalu besar. Pilih gambar maksimal 8 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('File gambar tidak dapat dibaca.'));
      el.src = objectUrl;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      throw new Error('Dimensi gambar tidak valid.');
    }

    const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar.');
    }

    // Latar kertas hangat agar PNG transparan tetap terlihat rapi di mode terang & gelap
    ctx.fillStyle = '#FAF7F2';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Coba WebP dulu lalu fallback JPEG dengan beberapa tingkat kualitas agar muat batas ukuran
    const attempts: Array<{ mime: string; quality: number }> = [
      { mime: 'image/webp', quality: 0.84 },
      { mime: 'image/jpeg', quality: 0.82 },
      { mime: 'image/jpeg', quality: 0.68 },
      { mime: 'image/jpeg', quality: 0.54 },
    ];

    for (const attempt of attempts) {
      const dataUrl = canvas.toDataURL(attempt.mime, attempt.quality);
      if (isValidCharacterDataUrl(dataUrl) && dataUrl.length <= MAX_DATA_URL_LENGTH) {
        return dataUrl;
      }
    }

    throw new Error('Gambar masih terlalu padat setelah dikompres. Coba gambar lain yang lebih sederhana.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function compressSketchCanvas(canvas: HTMLCanvasElement): string {
  const attempts: Array<{ mime: string; quality: number }> = [
    { mime: 'image/webp', quality: 0.85 },
    { mime: 'image/png', quality: 1 },
    { mime: 'image/jpeg', quality: 0.8 },
  ];

  for (const attempt of attempts) {
    const dataUrl = canvas.toDataURL(attempt.mime, attempt.quality);
    if (isValidCharacterDataUrl(dataUrl) && dataUrl.length <= MAX_DATA_URL_LENGTH) {
      return dataUrl;
    }
  }
  throw new Error('Sketsa terlalu besar untuk disimpan. Coba bersihkan sedikit goresan.');
}
