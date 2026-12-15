import { getFirebaseAuth } from '../firebase';
import type { StorySeedSuggestion } from '../types';

async function authHeaders(): Promise<Record<string, string>> {
  const user = getFirebaseAuth().currentUser;
  if (!user) {
    throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchJournalFollowups(payload: {
  mood: string;
  moment: string;
  whyFelt: string;
}): Promise<string[]> {
  const headers = await authHeaders();
  const res = await fetch('/api/gemini/journal-followups', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { questions?: string[]; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Gagal membuat pertanyaan lanjutan.');
  }
  return Array.isArray(data.questions) ? data.questions.slice(0, 2) : [];
}

export async function fetchJournalSeeds(payload: {
  mood: string;
  moment: string;
  whyFelt: string;
  followupQuestions: string[];
  followupAnswers: string[];
  sensoryDetails: string;
  wantOrFear: string;
  gratitude: string;
  nextScene: string;
}): Promise<StorySeedSuggestion[]> {
  const headers = await authHeaders();
  const res = await fetch('/api/gemini/journal-to-seeds', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    storyIdea?: { title: string; notes: string; tags: string[] };
    sceneIdea?: { title: string; notes: string; tags: string[] };
    conflictIdea?: { title: string; notes: string; tags: string[] };
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Gagal mengubah jurnal menjadi bahan cerita.');
  }

  const seeds: StorySeedSuggestion[] = [];
  if (data.storyIdea) {
    seeds.push({
      kind: 'story',
      label: '1 Ide Cerita',
      genre: 'cerpen',
      title: data.storyIdea.title || 'Ide Cerita Baru',
      notes: data.storyIdea.notes || '',
      tags: Array.isArray(data.storyIdea.tags) ? data.storyIdea.tags : ['jurnal'],
    });
  }
  if (data.sceneIdea) {
    seeds.push({
      kind: 'scene',
      label: '1 Ide Adegan',
      genre: 'adegan',
      title: data.sceneIdea.title || 'Adegan Baru',
      notes: data.sceneIdea.notes || '',
      tags: Array.isArray(data.sceneIdea.tags) ? data.sceneIdea.tags : ['adegan'],
    });
  }
  if (data.conflictIdea) {
    seeds.push({
      kind: 'conflict',
      label: '1 Konflik',
      genre: 'cerpen',
      title: data.conflictIdea.title || 'Konflik Cerita',
      notes: data.conflictIdea.notes || '',
      tags: Array.isArray(data.conflictIdea.tags) ? [...data.conflictIdea.tags, 'konflik'] : ['konflik'],
    });
  }
  return seeds;
}

export async function fetchWritingPrompts(payload: {
  title: string;
  genre: string;
  excerpt: string;
  notes: string;
}): Promise<string[]> {
  const headers = await authHeaders();
  const res = await fetch('/api/gemini/writing-prompts', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { suggestions?: string[]; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Gagal meminta pertanyaan pemantik.');
  }
  return Array.isArray(data.suggestions) ? data.suggestions : [];
}
