import type { Genre, IdeaStatus, ProjectKind, TemplateGenre } from '../types';
import { richHtmlToPlainText } from './richText';

export function countWords(text: string): number {
  const cleaned = richHtmlToPlainText(text).trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function estimateReadingMinutes(wordCount: number): number {
  if (wordCount <= 0) return 0;
  return Math.max(1, Math.ceil(wordCount / 180));
}

export function buildCalmExcerpt(rawText: string, maxChars = 190): string {
  const plainText = richHtmlToPlainText(rawText);
  const normalized = plainText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^\s{0,3}(#{1,6}\s+|>\s+|[-*+]\s+)/, '').trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return '';
  if (normalized.length <= maxChars) return normalized;

  const slice = normalized.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > Math.floor(maxChars * 0.55) ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,:;—–-]+$/g, '').trim()}…`;
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatIndonesianDate(ms: number): string {
  if (!ms) return 'Baru saja';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ms));
}

export function formatDateKeyIndonesian(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return '';
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(y, m - 1, d));
}

export function formatIndonesianTime(ms: number): string {
  if (!ms) return '';
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function formatMonthYear(date = new Date()): string {
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatFullIndonesianDate(date = new Date()): string {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function getMonthKeyFromDateKey(dateKey: string, fallbackMs = Date.now()): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return dateKey.slice(0, 7);
  }
  return getLocalMonthKey(new Date(fallbackMs));
}

export function formatMonthKeyIndonesian(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return '';
  const [y, m] = monthKey.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(y, m - 1, 1));
}

export function formatFullDateKeyIndonesian(dateKey: string, fallbackMs?: number): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    const [y, m, d] = dateKey.split('-').map(Number);
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(y, m - 1, d));
  }
  if (fallbackMs) {
    return formatFullIndonesianDate(new Date(fallbackMs));
  }
  return '';
}

export interface DeadlineNotice {
  kind: 'today' | 'upcoming' | 'past' | 'future';
  diffDays: number;
  label: string;
  formattedDate: string;
}

export function getDeadlineNotice(dateKey: string, now = new Date()): DeadlineNotice | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  const targetMidnight = new Date(y, m - 1, d).getTime();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diffDays = Math.round((targetMidnight - todayMidnight) / 86400000);
  const formattedDate = formatDateKeyIndonesian(dateKey);

  if (diffDays === 0) {
    return { kind: 'today', diffDays, label: 'Hari ini', formattedDate };
  }
  if (diffDays === 1) {
    return { kind: 'upcoming', diffDays, label: 'Besok', formattedDate };
  }
  if (diffDays > 1 && diffDays <= 3) {
    return { kind: 'upcoming', diffDays, label: `${diffDays} hari lagi`, formattedDate };
  }
  if (diffDays < 0) {
    return { kind: 'past', diffDays, label: `Jadwal ${formattedDate}`, formattedDate };
  }
  return { kind: 'future', diffDays, label: formattedDate, formattedDate };
}

export function slugifyFilename(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);
  return base || 'tulisan-ruang-cerita';
}

export const GENRE_LABELS: Record<Genre, string> = {
  cerpen: 'Cerpen',
  artikel: 'Artikel',
  puisi: 'Puisi',
  adegan: 'Adegan',
};

export const PROJECT_KIND_LABELS: Record<ProjectKind, string> = {
  novel: 'Novel',
  antologi: 'Antologi',
  seri: 'Cerita Berseri',
  cerpen: 'Cerpen',
  puisi: 'Kumpulan Puisi',
  artikel: 'Seri Artikel',
};

export const TEMPLATE_GENRE_LABELS: Record<TemplateGenre, string> = {
  cerpen: 'Cerpen',
  artikel: 'Artikel',
  puisi: 'Puisi',
  lainnya: 'Lainnya',
};

export const STATUS_LABELS: Record<IdeaStatus, string> = {
  benih: 'Benih',
  dikembangkan: 'Dikembangkan',
  draf: 'Draf',
  editor: 'Editor',
  selesai: 'Selesai',
};

export const CHARACTER_ROLE_PRESETS = [
  'Tokoh Utama',
  'Pendukung',
  'Antagonis',
] as const;

export const STORY_ARC_STAGE_PRESETS = [
  'Premis / Awal',
  'Pemicu',
  'Titik Balik',
  'Konflik Utama',
  'Klimaks',
  'Resolusi',
  'Catatan Adegan',
] as const;

export function normalizeGenre(value: unknown, fallback: Genre = 'cerpen'): Genre {
  if (typeof value !== 'string') return fallback;
  const clean = value.trim().toLowerCase();
  if (clean === 'cerpen' || clean === 'artikel' || clean === 'puisi' || clean === 'adegan') {
    return clean;
  }
  return fallback;
}

export function normalizeStatus(value: unknown, fallback: IdeaStatus = 'draf'): IdeaStatus {
  if (typeof value !== 'string') return fallback;
  const clean = value.trim().toLowerCase();
  if (
    clean === 'benih' ||
    clean === 'dikembangkan' ||
    clean === 'draf' ||
    clean === 'editor' ||
    clean === 'selesai'
  ) {
    return clean;
  }
  return fallback;
}

export function normalizeProjectKind(value: unknown, fallback: ProjectKind = 'novel'): ProjectKind {
  if (typeof value !== 'string') return fallback;
  const clean = value.trim().toLowerCase();
  if (
    clean === 'novel' ||
    clean === 'antologi' ||
    clean === 'seri' ||
    clean === 'cerpen' ||
    clean === 'puisi' ||
    clean === 'artikel'
  ) {
    return clean;
  }
  return fallback;
}

export function normalizeTemplateGenre(
  value: unknown,
  fallback: TemplateGenre = 'cerpen'
): TemplateGenre {
  if (typeof value !== 'string') return fallback;
  const clean = value.trim().toLowerCase();
  if (clean === 'cerpen' || clean === 'artikel' || clean === 'puisi' || clean === 'lainnya') {
    return clean;
  }
  return fallback;
}

export function normalizeDeadlineKey(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
}

export function getGenreLabel(value: unknown): string {
  return GENRE_LABELS[normalizeGenre(value)];
}

export function getStatusLabel(value: unknown): string {
  return STATUS_LABELS[normalizeStatus(value)];
}

export function getProjectKindLabel(value: unknown): string {
  return PROJECT_KIND_LABELS[normalizeProjectKind(value)];
}

export function getTemplateGenreLabel(value: unknown): string {
  return TEMPLATE_GENRE_LABELS[normalizeTemplateGenre(value)];
}

export function deriveIdeaTitle(text: string, fallback = 'Ide Baru'): string {
  const firstLine = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  if (!firstLine) return fallback;
  return firstLine.slice(0, 160);
}

export function combineLegacyIdeaText(title: string, notes: string): string {
  const cleanTitle = title.trim();
  const cleanNotes = notes.trim();
  if (!cleanNotes) return cleanTitle;
  if (!cleanTitle) return cleanNotes;
  const firstNoteLine = cleanNotes.split(/\r?\n/).find((l) => l.trim())?.trim() || '';
  if (
    cleanNotes.toLowerCase().startsWith(cleanTitle.toLowerCase()) ||
    firstNoteLine.toLowerCase() === cleanTitle.toLowerCase()
  ) {
    return cleanNotes;
  }
  return `${cleanTitle}\n\n${cleanNotes}`;
}

export function normalizeTimestampMs(value: unknown, fallbackMs = Date.now()): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value < 1e12 ? value * 1000 : value;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  if (value && typeof value === 'object') {
    if ('toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
      return (value as { toMillis: () => number }).toMillis();
    }
    if ('seconds' in value && typeof (value as { seconds: unknown }).seconds === 'number') {
      return (value as { seconds: number }).seconds * 1000;
    }
  }
  return fallbackMs;
}

