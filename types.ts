export type Genre = 'cerpen' | 'artikel' | 'puisi' | 'adegan';
export type IdeaStatus = 'benih' | 'dikembangkan' | 'draf' | 'editor' | 'selesai';
export type SimpleIdeaStatus = 'benih' | 'draf';
export type ProjectKind = 'novel' | 'antologi' | 'seri' | 'cerpen' | 'puisi' | 'artikel';
export type TemplateGenre = 'cerpen' | 'artikel' | 'puisi' | 'lainnya';
export type AiConsent = 'unset' | 'granted' | 'declined';
export type ThemeMode = 'light' | 'dark';
export type AppTab = 'beranda' | 'bank-ide' | 'tulisanku' | 'jurnal' | 'template';
export type SaveState = 'idle' | 'saving' | 'saved' | 'error';
export type AuthMode = 'google';
export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'pending';

export interface AppSession {
  uid: string;
  authMode: AuthMode;
  displayName: string;
  email?: string;
  photoURL?: string;
  emailVerified?: boolean;
  unlockedAtMs: number;
}
export type EditorFontKey = 'sans' | 'serif' | 'mono';
export type EditorFontSize = 14 | 16 | 18 | 22 | 26;
export type InlineFontSizePx = 10 | 11 | 12 | 14 | 16 | 18 | 20 | 22 | 26 | 30;
export type HeadingStyleKey = 'normal' | 'title' | 'subtitle' | 'h1' | 'h2' | 'h3';
export type LineHeightKey = '1' | '1.15' | '1.5' | '2';
export type IndentLevel = 0 | 1 | 2 | 3 | 4 | 5;
export type TextAlignKey = 'left' | 'center' | 'right' | 'justify';
export type ImageAlignKey = 'left' | 'center' | 'right';
export type ImageWidthPercent = 25 | 50 | 75 | 100;
export type ParagraphSpaceKey = 'compact' | 'normal' | 'relaxed';

export type GoalUnit = 'kata' | 'tulisan';

export interface YearlyGoal {
  year: number;
  target: number;
  unit: GoalUnit;
}

export interface MonthlyGoal {
  monthKey: string;
  target: number;
  unit: GoalUnit;
}

export interface DailyChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface DailyChecklist {
  dateKey: string;
  items: DailyChecklistItem[];
}

export interface UserProfile {
  uid: string;
  displayName: string;
  aiConsent: AiConsent;
  theme: ThemeMode;
  writingIntention?: string;
  yearlyGoal?: YearlyGoal;
  monthlyGoal?: MonthlyGoal;
  dailyChecklist?: DailyChecklist;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectItem {
  id: string;
  userId: string;
  title: string;
  description: string;
  kind: ProjectKind;
  status: IdeaStatus;
  deadline: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CharacterCard {
  id: string;
  userId: string;
  projectId: string;
  name: string;
  role: string;
  personality: string;
  consistencyNotes: string;
  imageDataUrl: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StoryArcBeat {
  id: string;
  userId: string;
  projectId: string;
  title: string;
  stage: string;
  summary: string;
  linkedChapterId: string;
  linkedChapterNote: string;
  order: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface IdeaItem {
  id: string;
  userId: string;
  title: string;
  notes: string;
  dateKey: string;
  tags: string[];
  genre: Genre;
  status: IdeaStatus;
  sourceJournalId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface WritingItem {
  id: string;
  userId: string;
  title: string;
  content: string;
  notes: string;
  genre: Genre;
  status: IdeaStatus;
  ideaId: string;
  templateName: string;
  wordCount: number;
  projectId: string;
  chapterOrder: number;
  deadline: string;
  editorFont?: EditorFontKey;
  editorFontSize?: EditorFontSize;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface WritingVersion {
  id: string;
  userId: string;
  writingId: string;
  title: string;
  content: string;
  notes: string;
  wordCount: number;
  label: string;
  editorFont?: EditorFontKey;
  editorFontSize?: EditorFontSize;
  createdAtMs: number;
}

export type JournalMode = 'pertanyaan' | 'kertas-kosong';

export interface JournalEntry {
  id: string;
  userId: string;
  dateKey: string;
  mode: JournalMode;
  title: string;
  freeformContent: string;
  mood: string;
  moment: string;
  whyFelt: string;
  followupQuestions: string[];
  followupAnswers: string[];
  sensoryDetails: string;
  wantOrFear: string;
  gratitude: string;
  nextScene: string;
  usedAi: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface TemplateField {
  id: string;
  label: string;
  hint: string;
  example: string;
  multiline?: boolean;
  kind?: 'text' | 'textarea' | 'select' | 'senses';
  options?: Array<{ value: string; label: string }>;
}

export interface BuiltInTemplate {
  id: string;
  name: string;
  genre: TemplateGenre;
  defaultGenre?: Genre;
  description: string;
  starterHtml?: string;
  fields: TemplateField[];
}

export interface IdeaRecommendation {
  id: string;
  category: string;
  genre: Genre;
  title: string;
  prompt: string;
  openingLine: string;
}

export interface CustomTemplate {
  id: string;
  userId: string;
  name: string;
  genre: TemplateGenre;
  description: string;
  fields: Array<{
    id: string;
    label: string;
    hint: string;
    example: string;
  }>;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface WritingDay {
  id: string;
  userId: string;
  dateKey: string;
  monthKey: string;
  updatedAtMs: number;
}

export interface StorySeedSuggestion {
  kind: 'story' | 'scene' | 'conflict';
  label: string;
  genre: Genre;
  title: string;
  notes: string;
  tags: string[];
  saved?: boolean;
}

export type ShareTargetType = 'writing' | 'project';

export interface SharedChapterSnapshot {
  orderLabel: string;
  title: string;
  content: string;
  editorFont?: EditorFontKey;
  editorFontSize?: EditorFontSize;
}

export interface SharedLink {
  id: string;
  ownerId: string;
  targetType: ShareTargetType;
  targetId: string;
  title: string;
  subtitle: string;
  authorName: string;
  content: string;
  editorFont?: EditorFontKey;
  editorFontSize?: EditorFontSize;
  chapters: SharedChapterSnapshot[];
  active: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ReaderFeedbackItem {
  id: string;
  shareId: string;
  ownerId: string;
  targetType: ShareTargetType;
  targetId: string;
  chapterLabel: string;
  readerName: string;
  comment: string;
  isRead: boolean;
  createdAtMs: number;
  storageSource?: 'owner' | 'shared';
}

export type FeedbackKind = 'masukan' | 'pertanyaan';
export type FeedbackStatus = 'baru' | 'dibaca' | 'ditindaklanjuti';

export interface AppFeedbackItem {
  id: string;
  senderUid: string;
  senderName: string;
  senderEmail: string;
  kind: FeedbackKind;
  message: string;
  sourceTab: AppTab;
  themeMode: ThemeMode;
  status: FeedbackStatus;
  developerNote: string;
  replyText: string;
  repliedAtMs: number;
  replySeenByUser: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}
