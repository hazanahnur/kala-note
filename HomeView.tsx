import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BookHeart,
  BookmarkPlus,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  LayoutTemplate,
  Lightbulb,
  Pencil,
  PenLine,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { pickIdeaRecommendations } from '../data/ideaPrompts';
import type {
  AppTab,
  DailyChecklist,
  DailyChecklistItem,
  GoalUnit,
  IdeaRecommendation,
  MonthlyGoal,
  ProjectItem,
  WritingDay,
  WritingItem,
  YearlyGoal,
} from '../types';
import {
  buildCalmExcerpt,
  estimateReadingMinutes,
  formatDateKeyIndonesian,
  formatFullIndonesianDate,
  formatIndonesianDate,
  formatMonthYear,
  getDeadlineNotice,
  getGenreLabel,
  getLocalDateKey,
  getLocalMonthKey,
  getStatusLabel,
} from '../utils/formatters';

interface HomeViewProps {
  displayName: string;
  writingIntention: string;
  yearlyGoal?: YearlyGoal;
  monthlyGoal?: MonthlyGoal;
  dailyChecklist?: DailyChecklist;
  writings: WritingItem[];
  projects: ProjectItem[];
  writingDays: WritingDay[];
  onNavigate: (tab: AppTab) => void;
  onOpenWriting: (writingId: string) => void;
  onOpenProject: (projectId: string) => void;
  onCreateBlankDraft?: () => Promise<void> | void;
  onQuickCreateIdea: () => void;
  onCreateDraftFromIdea: (idea: IdeaRecommendation) => Promise<void> | void;
  onSaveRecommendedIdea: (idea: IdeaRecommendation) => Promise<void> | void;
  onSaveWritingIntention: (intention: string) => Promise<void>;
  onSaveYearlyGoal: (goal: YearlyGoal) => Promise<void>;
  onSaveMonthlyGoal: (goal: MonthlyGoal) => Promise<void>;
  onSaveDailyChecklist: (checklist: DailyChecklist) => Promise<void>;
}

interface ReminderEntry {
  id: string;
  type: 'proyek' | 'bab';
  title: string;
  parentTitle?: string;
  deadline: string;
  kind: 'today' | 'upcoming' | 'past';
  label: string;
  diffDays: number;
  statusLabel: string;
}

const BookDateIllustration: React.FC = () => (
  <svg
    viewBox="0 0 48 34"
    fill="none"
    aria-hidden="true"
    className="w-9 h-6.5 shrink-0"
  >
    <rect
      x="3"
      y="5"
      width="42"
      height="25"
      rx="3.5"
      className="fill-[#FDADB3]/30 dark:fill-[#FDADB3]/22 stroke-[#D68A96] dark:stroke-[#FDADB3]"
      strokeWidth="1.4"
    />
    <path
      d="M6.5 7.5C12.5 6.3 18.5 6.8 24 9.5V27.2C18.5 25 12.5 24.6 6.5 25.5V7.5Z"
      className="fill-[#FFF9FA] dark:fill-[#4B3C4F] stroke-[#EAD2D6] dark:stroke-[#614F66]"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      d="M41.5 7.5C35.5 6.3 29.5 6.8 24 9.5V27.2C29.5 25 35.5 24.6 41.5 25.5V7.5Z"
      className="fill-[#FFF9FA] dark:fill-[#4B3C4F] stroke-[#EAD2D6] dark:stroke-[#614F66]"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path
      d="M10.5 12.2C14 11.7 17.5 12 20.5 13.1M10.5 16.1C14 15.6 17.5 15.9 20.5 17M10.5 20C14 19.5 17 19.8 19.5 20.7"
      className="stroke-[#D68A96] dark:stroke-[#614F66]"
      strokeWidth="1.1"
      strokeLinecap="round"
    />
    <path
      d="M27.5 13.1C30.5 12 34 11.7 37.5 12.2M27.5 17C30.5 15.9 34 15.6 37.5 16.1M28.5 20.7C31 19.8 34 19.5 37.5 20"
      className="stroke-[#D68A96] dark:stroke-[#614F66]"
      strokeWidth="1.1"
      strokeLinecap="round"
    />
    <g className="book-turning-page">
      <path
        d="M24 9.5C29.3 6.9 35 6.5 40.2 7.6V25.2C35 24.4 29.3 24.8 24 27.1V9.5Z"
        className="fill-[#F5E5E8] dark:fill-[#56455A] stroke-[#D68A96] dark:stroke-[#FDADB3]"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
    </g>
    <path
      d="M24 27.2V31.4L22.1 29.9L20.3 31.4V26.3"
      className="fill-[#D8B467]/85 dark:fill-[#D8B467]/90 stroke-[#8C621C] dark:stroke-[#D8B467]"
      strokeWidth="1.15"
      strokeLinejoin="round"
    />
  </svg>
);

export const HomeView: React.FC<HomeViewProps> = ({
  displayName,
  writingIntention,
  yearlyGoal,
  monthlyGoal,
  dailyChecklist,
  writings,
  projects,
  writingDays,
  onNavigate,
  onOpenWriting,
  onOpenProject,
  onCreateBlankDraft,
  onQuickCreateIdea,
  onCreateDraftFromIdea,
  onSaveRecommendedIdea,
  onSaveWritingIntention,
  onSaveYearlyGoal,
  onSaveMonthlyGoal,
  onSaveDailyChecklist,
}) => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthKey = getLocalMonthKey(now);
  const todayKey = getLocalDateKey(now);

  const latestWriting = writings[0] || null;
  const latestParentProject = latestWriting?.projectId
    ? projects.find((p) => p.id === latestWriting.projectId) || null
    : null;
  const latestProjectChapters = useMemo(() => {
    if (!latestParentProject) return [];
    return writings
      .filter((w) => w.projectId === latestParentProject.id)
      .sort((a, b) =>
        a.chapterOrder !== b.chapterOrder
          ? a.chapterOrder - b.chapterOrder
          : a.createdAtMs - b.createdAtMs
      );
  }, [writings, latestParentProject]);
  const latestChapterPosition =
    latestWriting && latestParentProject
      ? latestProjectChapters.findIndex((c) => c.id === latestWriting.id)
      : -1;
  const latestExcerpt = latestWriting ? buildCalmExcerpt(latestWriting.content, 200) : '';
  const latestReadingMins = latestWriting
    ? estimateReadingMinutes(latestWriting.wordCount || 0)
    : 0;

  const daysInMonth = new Date(currentYear, now.getMonth() + 1, 0).getDate();
  const firstWeekdayOffset = (new Date(currentYear, now.getMonth(), 1).getDay() + 6) % 7;
  const activeDateKeys = new Set(writingDays.map((d) => d.dateKey));

  const trimmedName = displayName.trim();
  const firstName = trimmedName ? trimmedName.split(/\s+/)[0] : 'Penulis';

  const calendarDays = Array.from({ length: daysInMonth }, (_, idx) => {
    const dayNum = idx + 1;
    const key = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    return {
      dayNum,
      key,
      written: activeDateKeys.has(key),
      isToday: key === todayKey,
    };
  });
  const monthWrittenCount = calendarDays.filter((d) => d.written).length;
  const weekdayLabels = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

  // Collapsible drawers so Beranda stays calm and spacious
  const [ideaDrawerOpen, setIdeaDrawerOpen] = useState(false);
  const [goalDrawerOpen, setGoalDrawerOpen] = useState(false);
  const [creatingBlank, setCreatingBlank] = useState(false);

  // Niat menulis inline fold
  const [editingIntention, setEditingIntention] = useState(false);
  const [intentionDraft, setIntentionDraft] = useState(writingIntention);
  const [savingIntention, setSavingIntention] = useState(false);
  const [intentionError, setIntentionError] = useState<string | null>(null);
  const [intentionFeedback, setIntentionFeedback] = useState<string | null>(null);
  const [goalFeedback, setGoalFeedback] = useState<string | null>(null);
  const [checklistFeedback, setChecklistFeedback] = useState<string | null>(null);
  const feedbackTimersRef = useRef<Record<string, number>>({});

  // Flashcard rekomendasi ide menulis (15 kartu interaktif inside collapsible Pancing Ide drawer)
  const [ideaDeck, setIdeaDeck] = useState<IdeaRecommendation[]>(() =>
    pickIdeaRecommendations([], 15)
  );
  const [cardIndex, setCardIndex] = useState(0);
  const [swipeDirection, setSwipeDirection] = useState<1 | -1>(1);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [creatingIdeaDraftId, setCreatingIdeaDraftId] = useState<string | null>(null);
  const [savingIdeaId, setSavingIdeaId] = useState<string | null>(null);
  const [savedIdeaIds, setSavedIdeaIds] = useState<Set<string>>(() => new Set());
  const [ideaActionFeedback, setIdeaActionFeedback] = useState<string | null>(null);
  const [ideaActionError, setIdeaActionError] = useState<string | null>(null);

  const activeIdea = ideaDeck[cardIndex] || ideaDeck[0];

  function handleStepFlashcard(delta: -1 | 1) {
    setCardIndex((prev) => {
      const next = prev + delta;
      if (next < 0 || next >= ideaDeck.length) return prev;
      setSwipeDirection(delta);
      return next;
    });
  }

  function handleShuffleIdeas() {
    setSwipeDirection(1);
    setIdeaDeck(pickIdeaRecommendations([], 15));
    setCardIndex(0);
    setIdeaActionError(null);
  }

  async function handleCreateBlankClick() {
    if (!onCreateBlankDraft) {
      onNavigate('tulisanku');
      return;
    }
    setCreatingBlank(true);
    try {
      await onCreateBlankDraft();
    } finally {
      setCreatingBlank(false);
    }
  }

  async function handleCreateDraftClick(idea: IdeaRecommendation) {
    setCreatingIdeaDraftId(idea.id);
    setIdeaActionError(null);
    try {
      await onCreateDraftFromIdea(idea);
    } catch {
      setIdeaActionError('Gagal membuka draf dari ide ini. Coba lagi sebentar.');
    } finally {
      setCreatingIdeaDraftId(null);
    }
  }

  async function handleSaveIdeaClick(idea: IdeaRecommendation) {
    if (savedIdeaIds.has(idea.id)) return;
    setSavingIdeaId(idea.id);
    setIdeaActionError(null);
    try {
      await onSaveRecommendedIdea(idea);
      setSavedIdeaIds((prev) => {
        const next = new Set(prev);
        next.add(idea.id);
        return next;
      });
      const msg = `Ide "${idea.title}" tersimpan di halaman Ide`;
      setIdeaActionFeedback(msg);
      window.setTimeout(() => {
        setIdeaActionFeedback((prev) => (prev === msg ? null : prev));
      }, 2800);
    } catch {
      setIdeaActionError('Gagal menyimpan rekomendasi ke Ide. Coba lagi sebentar.');
    } finally {
      setSavingIdeaId(null);
    }
  }

  function showTimedFeedback(
    key: 'intention' | 'goal' | 'checklist',
    setter: React.Dispatch<React.SetStateAction<string | null>>,
    message: string
  ) {
    if (feedbackTimersRef.current[key]) {
      window.clearTimeout(feedbackTimersRef.current[key]);
    }
    setter(message);
    feedbackTimersRef.current[key] = window.setTimeout(() => {
      setter(null);
    }, 2600);
  }

  useEffect(() => {
    return () => {
      Object.values(feedbackTimersRef.current).forEach((timerId) => {
        window.clearTimeout(timerId);
      });
    };
  }, []);

  useEffect(() => {
    if (!editingIntention) {
      setIntentionDraft(writingIntention);
    }
  }, [writingIntention, editingIntention]);

  async function handleSubmitIntention(e: React.FormEvent) {
    e.preventDefault();
    setSavingIntention(true);
    setIntentionError(null);
    try {
      await onSaveWritingIntention(intentionDraft);
      setEditingIntention(false);
      showTimedFeedback(
        'intention',
        setIntentionFeedback,
        intentionDraft.trim() ? 'Niat menulis tersimpan' : 'Niat menulis dikosongkan'
      );
    } catch {
      setIntentionError('Gagal menyimpan niat menulis. Coba lagi sebentar.');
    } finally {
      setSavingIntention(false);
    }
  }

  // Target Tahun & Bulanan state
  const [editingYearly, setEditingYearly] = useState(false);
  const [yearlyTargetInput, setYearlyTargetInput] = useState('10000');
  const [yearlyUnitInput, setYearlyUnitInput] = useState<GoalUnit>('kata');
  const [savingYearly, setSavingYearly] = useState(false);

  const [editingMonthly, setEditingMonthly] = useState(false);
  const [monthlyTargetInput, setMonthlyTargetInput] = useState('3000');
  const [monthlyUnitInput, setMonthlyUnitInput] = useState<GoalUnit>('kata');
  const [savingMonthly, setSavingMonthly] = useState(false);
  const [goalError, setGoalError] = useState<string | null>(null);

  const activeYearlyGoal = yearlyGoal && yearlyGoal.target > 0 ? yearlyGoal : null;
  const activeMonthlyGoal = monthlyGoal && monthlyGoal.target > 0 ? monthlyGoal : null;

  const yearlyProgress = useMemo(() => {
    const unit = activeYearlyGoal?.unit || 'kata';
    const matching = writings.filter((w) => {
      const updatedYear = new Date(w.updatedAtMs).getFullYear();
      const createdYear = new Date(w.createdAtMs).getFullYear();
      return updatedYear === currentYear || createdYear === currentYear;
    });
    if (unit === 'tulisan') return matching.length;
    return matching.reduce((sum, w) => sum + (w.wordCount || 0), 0);
  }, [writings, activeYearlyGoal?.unit, currentYear]);

  const monthlyProgress = useMemo(() => {
    const unit = activeMonthlyGoal?.unit || 'kata';
    const matching = writings.filter((w) => {
      const updatedMonth = getLocalMonthKey(new Date(w.updatedAtMs));
      const createdMonth = getLocalMonthKey(new Date(w.createdAtMs));
      return updatedMonth === currentMonthKey || createdMonth === currentMonthKey;
    });
    if (unit === 'tulisan') return matching.length;
    return matching.reduce((sum, w) => sum + (w.wordCount || 0), 0);
  }, [writings, activeMonthlyGoal?.unit, currentMonthKey]);

  function openYearlyEditor() {
    setGoalError(null);
    setYearlyUnitInput(activeYearlyGoal?.unit || 'kata');
    setYearlyTargetInput(activeYearlyGoal ? String(activeYearlyGoal.target) : '10000');
    setEditingYearly(true);
  }

  function openMonthlyEditor() {
    setGoalError(null);
    setMonthlyUnitInput(activeMonthlyGoal?.unit || 'kata');
    setMonthlyTargetInput(activeMonthlyGoal ? String(activeMonthlyGoal.target) : '3000');
    setEditingMonthly(true);
  }

  async function handleSaveYearly(e: React.FormEvent) {
    e.preventDefault();
    const parsed = Math.max(0, Math.min(1000000, Math.floor(Number(yearlyTargetInput) || 0)));
    setSavingYearly(true);
    setGoalError(null);
    try {
      await onSaveYearlyGoal({
        year: currentYear,
        target: parsed,
        unit: yearlyUnitInput,
      });
      setEditingYearly(false);
      showTimedFeedback(
        'goal',
        setGoalFeedback,
        parsed > 0 ? `Target tahun ${currentYear} tersimpan` : `Target tahun ${currentYear} dihapus`
      );
    } catch {
      setGoalError('Gagal menyimpan target tahunan. Coba lagi sebentar.');
    } finally {
      setSavingYearly(false);
    }
  }

  async function handleClearYearly() {
    setSavingYearly(true);
    setGoalError(null);
    try {
      await onSaveYearlyGoal({
        year: currentYear,
        target: 0,
        unit: yearlyUnitInput,
      });
      setEditingYearly(false);
      showTimedFeedback('goal', setGoalFeedback, `Target tahun ${currentYear} dihapus`);
    } catch {
      setGoalError('Gagal menghapus target tahunan.');
    } finally {
      setSavingYearly(false);
    }
  }

  async function handleSaveMonthly(e: React.FormEvent) {
    e.preventDefault();
    const parsed = Math.max(0, Math.min(500000, Math.floor(Number(monthlyTargetInput) || 0)));
    setSavingMonthly(true);
    setGoalError(null);
    try {
      await onSaveMonthlyGoal({
        monthKey: currentMonthKey,
        target: parsed,
        unit: monthlyUnitInput,
      });
      setEditingMonthly(false);
      showTimedFeedback(
        'goal',
        setGoalFeedback,
        parsed > 0 ? 'Target bulanan tersimpan' : 'Target bulanan dihapus'
      );
    } catch {
      setGoalError('Gagal menyimpan target bulanan. Coba lagi sebentar.');
    } finally {
      setSavingMonthly(false);
    }
  }

  async function handleClearMonthly() {
    setSavingMonthly(true);
    setGoalError(null);
    try {
      await onSaveMonthlyGoal({
        monthKey: currentMonthKey,
        target: 0,
        unit: monthlyUnitInput,
      });
      setEditingMonthly(false);
      showTimedFeedback('goal', setGoalFeedback, 'Target bulanan dihapus');
    } catch {
      setGoalError('Gagal menghapus target bulanan.');
    } finally {
      setSavingMonthly(false);
    }
  }

  // Target Hari Ini (Ceklis)
  const todayItems: DailyChecklistItem[] = useMemo(() => {
    if (!dailyChecklist || dailyChecklist.dateKey !== todayKey) return [];
    return dailyChecklist.items;
  }, [dailyChecklist, todayKey]);

  const [newCheckText, setNewCheckText] = useState('');
  const [editingCheckId, setEditingCheckId] = useState<string | null>(null);
  const [editingCheckText, setEditingCheckText] = useState('');
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [checklistError, setChecklistError] = useState<string | null>(null);

  const doneTodayCount = todayItems.filter((item) => item.done).length;

  async function persistChecklist(nextItems: DailyChecklistItem[], feedbackMsg?: string) {
    setSavingChecklist(true);
    setChecklistError(null);
    try {
      await onSaveDailyChecklist({
        dateKey: todayKey,
        items: nextItems.slice(0, 20),
      });
      if (feedbackMsg) {
        showTimedFeedback('checklist', setChecklistFeedback, feedbackMsg);
      }
    } catch {
      setChecklistError('Gagal memperbarui ceklis hari ini. Coba lagi sebentar.');
    } finally {
      setSavingChecklist(false);
    }
  }

  async function handleAddChecklistItem(e: React.FormEvent) {
    e.preventDefault();
    const clean = newCheckText.trim().slice(0, 160);
    if (!clean || todayItems.length >= 20) return;
    const nextItem: DailyChecklistItem = {
      id: `chk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      text: clean,
      done: false,
    };
    setNewCheckText('');
    await persistChecklist([...todayItems, nextItem], 'Ditambahkan ke daftar hari ini');
  }

  async function handleToggleChecklistItem(itemId: string) {
    const target = todayItems.find((i) => i.id === itemId);
    const nextItems = todayItems.map((item) =>
      item.id === itemId ? { ...item, done: !item.done } : item
    );
    const nextDoneCount = nextItems.filter((i) => i.done).length;
    const becameDone = target ? !target.done : false;
    const msg = becameDone
      ? nextDoneCount === nextItems.length && nextItems.length > 0
        ? 'Semua target hari ini beres!'
        : 'Satu langkah kecil selesai'
      : undefined;
    await persistChecklist(nextItems, msg);
  }

  async function handleSaveEditedChecklistItem(itemId: string) {
    const clean = editingCheckText.trim().slice(0, 160);
    if (!clean) return;
    const nextItems = todayItems.map((item) =>
      item.id === itemId ? { ...item, text: clean } : item
    );
    setEditingCheckId(null);
    setEditingCheckText('');
    await persistChecklist(nextItems, 'Target diperbarui');
  }

  async function handleDeleteChecklistItem(itemId: string) {
    if (editingCheckId === itemId) {
      setEditingCheckId(null);
      setEditingCheckText('');
    }
    const nextItems = todayItems.filter((item) => item.id !== itemId);
    await persistChecklist(nextItems);
  }

  const reminders = useMemo<ReminderEntry[]>(() => {
    const list: ReminderEntry[] = [];
    const projectMap = new Map(projects.map((p) => [p.id, p]));

    projects.forEach((proj) => {
      if (!proj.deadline || proj.status === 'selesai') return;
      const notice = getDeadlineNotice(proj.deadline);
      if (!notice || notice.kind === 'future') return;
      list.push({
        id: proj.id,
        type: 'proyek',
        title: proj.title,
        deadline: proj.deadline,
        kind: notice.kind,
        label: notice.label,
        diffDays: notice.diffDays,
        statusLabel: getStatusLabel(proj.status),
      });
    });

    writings.forEach((w) => {
      if (!w.deadline || w.status === 'selesai') return;
      const notice = getDeadlineNotice(w.deadline);
      if (!notice || notice.kind === 'future') return;
      const parentProj = w.projectId ? projectMap.get(w.projectId) : undefined;
      list.push({
        id: w.id,
        type: 'bab',
        title: w.title.trim() || 'Bab Tanpa Judul',
        parentTitle: parentProj?.title,
        deadline: w.deadline,
        kind: notice.kind,
        label: notice.label,
        diffDays: notice.diffDays,
        statusLabel: getStatusLabel(w.status),
      });
    });

    return list.sort((a, b) => a.diffDays - b.diffDays);
  }, [projects, writings]);

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* 1. Sapaan Hangat + Niat Menulis Ringkas */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-[#8E3E4B] dark:text-[#FDADB3]">
            <BookDateIllustration />
            <span className="font-medium">{formatFullIndonesianDate(now)}</span>
          </div>

          {writings.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#615165] dark:text-[#DDD0D9]">
              <span>
                <strong className="font-mono-nums text-[#3F3242] dark:text-[#F9F2F4]">
                  {writings.length}
                </strong>{' '}
                tulisan
              </span>
              {projects.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="font-mono-nums text-[#3F3242] dark:text-[#F9F2F4]">
                      {projects.length}
                    </strong>{' '}
                    proyek
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-mono-nums text-[#8E3E4B] dark:text-[#FDADB3]">
                  {monthWrittenCount}
                </strong>{' '}
                hari menulis bulan ini
              </span>
            </div>
          )}
        </div>

        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#3F3242] dark:text-[#F9F2F4] text-balance leading-[1.18]">
          Hai, {firstName}.
        </h1>

        {/* Compact collapsible Niat Menulis */}
        {editingIntention ? (
          <form
            onSubmit={(e) => void handleSubmitIntention(e)}
            className="paper-surface max-w-2xl rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-4 space-y-3"
          >
            <label
              htmlFor="home-intention-input"
              className="block text-xs font-semibold text-[#615165] dark:text-[#DDD0D9]"
            >
              Niat menulis pribadimu
            </label>
            <textarea
              id="home-intention-input"
              value={intentionDraft}
              onChange={(e) => setIntentionDraft(e.target.value)}
              rows={2}
              maxLength={300}
              autoFocus
              placeholder="Misalnya: Menemani tokohku menemukan suaranya, cukup satu adegan kecil setiap duduk."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:border-[#FDADB3] dark:focus:border-[#FDADB3] resize-none"
            />
            {intentionError && (
              <p className="text-xs text-[#B0413E] dark:text-[#E89B8D]">{intentionError}</p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono-nums text-[#857389] dark:text-[#B7A4B3]">
                {intentionDraft.length}/300
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingIntention(false);
                    setIntentionDraft(writingIntention);
                    setIntentionError(null);
                  }}
                  disabled={savingIntention}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingIntention}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold disabled:opacity-60"
                >
                  {savingIntention ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#615165] dark:text-[#DDD0D9]">
            <p className="leading-relaxed max-w-2xl">
              {writingIntention.trim()
                ? `“${writingIntention.trim()}”`
                : 'Meja tulismu tenang dan siap. Mulai satu kalimat kapan pun kamu mau.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setIntentionDraft(writingIntention);
                setIntentionError(null);
                setEditingIntention(true);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3] hover:underline"
            >
              <Pencil className="w-3 h-3" />
              <span>{writingIntention.trim() ? 'Ubah niat' : 'Tulis niat'}</span>
            </button>
            <AnimatePresence>
              {intentionFeedback && (
                <motion.span
                  initial={{ opacity: 0, y: 2 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3]"
                >
                  <Check className="w-3 h-3" />
                  <span>{intentionFeedback}</span>
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        )}
      </section>

      {/* 2. Kartu Tulisan Terakhir + Tulis Baru + Pancing Ide */}
      <section className="space-y-4">
        <div
          id="beranda-tulisan-terakhir"
          className="scroll-mt-20 paper-surface rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-6 sm:p-8 space-y-5 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
              Tulisan terakhir
            </p>
            {latestWriting && (
              <span className="text-xs text-[#615165] dark:text-[#DDD0D9] font-mono-nums">
                Diperbarui {formatIndonesianDate(latestWriting.updatedAtMs)}
                {latestReadingMins > 0 ? ` · ~${latestReadingMins} mnt baca` : ''}
              </span>
            )}
          </div>

          {latestWriting ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <h2 className="font-display text-2xl sm:text-[30px] font-semibold text-[#3F3242] dark:text-[#F9F2F4] line-clamp-2 leading-snug">
                  {latestWriting.title.trim() || 'Draf Tanpa Judul'}
                </h2>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#615165] dark:text-[#DDD0D9]">
                  {latestParentProject ? (
                    <>
                      <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                        {latestParentProject.title}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-nums">
                        Bab {latestChapterPosition >= 0 ? latestChapterPosition + 1 : 1} dari{' '}
                        {latestProjectChapters.length || 1}
                      </span>
                      <span aria-hidden="true">·</span>
                    </>
                  ) : (
                    <>
                      <span>{getGenreLabel(latestWriting.genre)}</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span>{getStatusLabel(latestWriting.status)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-nums font-medium text-[#3F3242] dark:text-[#F9F2F4]">
                    {latestWriting.wordCount.toLocaleString('id-ID')} kata
                  </span>
                </div>
              </div>

              <div className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] px-4 py-3.5 sm:px-5 sm:py-4">
                <p className="text-sm sm:text-[15px] leading-[1.75] max-w-prose">
                  {latestExcerpt ? (
                    <span className="text-[#3C3331] dark:text-[#E7DCD6]">“{latestExcerpt}”</span>
                  ) : (
                    <span className="text-[#615165] dark:text-[#DDD0D9] italic">
                      Halaman ini masih kosong dan siap menerima kalimat pertamamu.
                    </span>
                  )}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <h2 className="font-display text-2xl sm:text-[28px] font-semibold text-[#3F3242] dark:text-[#F9F2F4] leading-snug">
                Meja tulismu masih bersih
              </h2>
              <p className="text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed max-w-xl">
                Mulai satu lembaran baru sekarang, atau pancing ide ringan terlebih dahulu jika
                belum tahu ingin bercerita tentang apa hari ini.
              </p>
            </div>
          )}

          {/* Action Row */}
          <div className="pt-4 border-t border-[#EAD2D6] dark:border-[#614F66] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {latestWriting && (
                <button
                  type="button"
                  onClick={() => onOpenWriting(latestWriting.id)}
                  className="tactile-btn group min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] font-semibold text-sm inline-flex items-center gap-2 shadow-xs whitespace-nowrap"
                >
                  <PenLine className="w-4 h-4 shrink-0" />
                  <span>Lanjutkan menulis</span>
                  <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                </button>
              )}

              <button
                type="button"
                disabled={creatingBlank}
                onClick={() => void handleCreateBlankClick()}
                className={`tactile-btn min-h-[46px] px-4 py-2.5 rounded-2xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
                  latestWriting
                    ? 'bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-[#3F3242] dark:text-[#F9F2F4]'
                    : 'bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] shadow-xs'
                } disabled:opacity-60`}
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{creatingBlank ? 'Membuka...' : 'Tulis Baru'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIdeaDrawerOpen((open) => !open)}
                aria-expanded={ideaDrawerOpen}
                className={`tactile-btn min-h-[46px] px-4 py-2.5 rounded-2xl border text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
                  ideaDrawerOpen
                    ? 'bg-[#FDADB3]/30 dark:bg-[#56455A] border-[#FDADB3] dark:border-[#FDADB3] text-[#8E3E4B] dark:text-[#FDADB3]'
                    : 'bg-[#FFF9FA] dark:bg-[#4B3C4F] border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-[#8E3E4B] dark:text-[#FDADB3]'
                }`}
              >
                <Sparkles className="w-4 h-4 text-[#8C621C] dark:text-[#D8B467] shrink-0" />
                <span>Pancing Ide</span>
                {ideaDrawerOpen ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              {latestParentProject && (
                <button
                  type="button"
                  onClick={() => onOpenProject(latestParentProject.id)}
                  className="min-h-[38px] px-2 font-semibold text-[#8E3E4B] dark:text-[#FDADB3] hover:underline whitespace-nowrap"
                >
                  Buka proyek
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('tulisanku')}
                className="min-h-[38px] px-2 font-semibold text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4] hover:underline whitespace-nowrap"
              >
                Semua tulisan
              </button>
            </div>
          </div>
        </div>

        {/* Collapsible Pancing Ide Drawer (15-card flashcard deck + gentle shortcuts) */}
        <AnimatePresence initial={false}>
          {ideaDrawerOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="paper-surface rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 sm:p-6 space-y-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                      Rekomendasi Ide
                    </h2>
                    <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
                      Hari ini udah ada ide belum? Geser kartu atau pilih jalur pemantik di bawah.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleShuffleIdeas}
                    className="tactile-btn min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#8E3E4B] dark:text-[#FDADB3]" />
                    <span>Acak Ulang</span>
                  </button>
                </div>

                {ideaActionFeedback && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>{ideaActionFeedback}</span>
                  </p>
                )}
                {ideaActionError && (
                  <p className="text-xs text-[#B0413E] dark:text-[#E89B8D]">{ideaActionError}</p>
                )}

                {activeIdea && (() => {
                  const isSaved = savedIdeaIds.has(activeIdea.id);
                  const isCreating = creatingIdeaDraftId === activeIdea.id;
                  const isSaving = savingIdeaId === activeIdea.id;
                  const busyAny = Boolean(creatingIdeaDraftId || savingIdeaId);
                  const progressPct = Math.round(((cardIndex + 1) / ideaDeck.length) * 100);

                  return (
                    <div
                      role="region"
                      aria-roledescription="flashcard"
                      aria-label={`Kartu pemantik ide ${cardIndex + 1} dari ${ideaDeck.length}`}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowRight') {
                          e.preventDefault();
                          handleStepFlashcard(1);
                        } else if (e.key === 'ArrowLeft') {
                          e.preventDefault();
                          handleStepFlashcard(-1);
                        }
                      }}
                      onTouchStart={(e) => {
                        const t = e.touches[0];
                        if (!t) return;
                        touchStartRef.current = { x: t.clientX, y: t.clientY };
                      }}
                      onTouchEnd={(e) => {
                        const start = touchStartRef.current;
                        touchStartRef.current = null;
                        const t = e.changedTouches[0];
                        if (!start || !t) return;
                        const dx = t.clientX - start.x;
                        const dy = t.clientY - start.y;
                        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                          handleStepFlashcard(dx < 0 ? 1 : -1);
                        }
                      }}
                      className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-4 sm:p-5 space-y-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FDADB3] dark:focus-visible:ring-[#FDADB3]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono-nums text-xs font-semibold text-[#615165] dark:text-[#DDD0D9]">
                          Kartu {cardIndex + 1} / {ideaDeck.length}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={cardIndex === 0}
                            onClick={() => handleStepFlashcard(-1)}
                            aria-label="Kartu ide sebelumnya"
                            className="tactile-btn min-h-[38px] min-w-[38px] px-2.5 py-1.5 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40"
                          >
                            <ChevronLeft className="w-4 h-4" />
                            <span className="hidden sm:inline">Sebelumnya</span>
                          </button>
                          <button
                            type="button"
                            disabled={cardIndex >= ideaDeck.length - 1}
                            onClick={() => handleStepFlashcard(1)}
                            aria-label="Kartu ide berikutnya"
                            className="tactile-btn min-h-[38px] min-w-[38px] px-2.5 py-1.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40"
                          >
                            <span className="hidden sm:inline">Berikutnya</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="w-full h-1 rounded-full bg-[#EAD2D6] dark:bg-[#614F66] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#D68A96] via-[#FDADB3] to-[#D8B467] dark:from-[#FDADB3] dark:to-[#D8B467] transition-[width] duration-200"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>

                      <div className="overflow-hidden">
                        <AnimatePresence mode="wait" initial={false} custom={swipeDirection}>
                          <motion.article
                            key={activeIdea.id}
                            custom={swipeDirection}
                            initial={{ opacity: 0, x: swipeDirection * 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -swipeDirection * 20 }}
                            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                            className="space-y-3"
                          >
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                              <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                                {activeIdea.category}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{getGenreLabel(activeIdea.genre)}</span>
                            </div>

                            <h3 className="font-display text-lg sm:text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                              {activeIdea.title}
                            </h3>
                            <p className="text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                              {activeIdea.prompt}
                            </p>
                            <p className="text-sm italic text-[#3F3242] dark:text-[#F9F2F4] rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] px-3.5 py-2.5">
                              “{activeIdea.openingLine}”
                            </p>
                          </motion.article>
                        </AnimatePresence>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        <button
                          type="button"
                          disabled={busyAny}
                          onClick={() => void handleCreateDraftClick(activeIdea)}
                          className="tactile-btn min-h-[40px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                        >
                          <PenLine className="w-3.5 h-3.5" />
                          <span>{isCreating ? 'Membuka...' : 'Jadikan Draf Baru'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyAny || isSaved}
                          onClick={() => void handleSaveIdeaClick(activeIdea)}
                          className="tactile-btn min-h-[40px] px-4 py-2 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] inline-flex items-center gap-1.5 disabled:opacity-70"
                        >
                          {isSaved ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#8E3E4B] dark:text-[#FDADB3]" />
                              <span>Tersimpan di Ide</span>
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="w-3.5 h-3.5 text-[#8E3E4B] dark:text-[#FDADB3]" />
                              <span>{isSaving ? 'Menyimpan...' : 'Simpan ke Ide'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* 3 Quiet Shortcuts */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('jurnal')}
                    className="tactile-btn min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] hover:border-[#FDADB3] dark:hover:border-[#FDADB3]/60 text-left flex items-center gap-2.5 text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
                  >
                    <BookHeart className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0" />
                    <span className="truncate">Tulis Jurnal Cerita</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('template')}
                    className="tactile-btn min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] hover:border-[#FDADB3] dark:hover:border-[#FDADB3]/60 text-left flex items-center gap-2.5 text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
                  >
                    <LayoutTemplate className="w-4 h-4 text-[#3F3242] dark:text-[#FDADB3] shrink-0" />
                    <span className="truncate">Pakai Panduan Template</span>
                  </button>
                  <button
                    type="button"
                    onClick={onQuickCreateIdea}
                    className="tactile-btn min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] hover:border-[#FDADB3] dark:hover:border-[#FDADB3] text-left flex items-center gap-2.5 text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
                  >
                    <Lightbulb className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0" />
                    <span className="truncate">Catat Ide Singkat</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* 3. Ringkasan Kalender & Target Ringkas di Bawah */}
      <section className="pt-6 border-t border-[#EAD2D6] dark:border-[#614F66] space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          {/* Kalender Menulis Mini */}
          <div className="md:col-span-5 paper-surface rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-4 sm:p-5 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                  Kalender Menulis
                </h2>
                <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
                  {formatMonthYear(now)}
                </p>
              </div>
              <span className="font-mono-nums text-lg font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                {monthWrittenCount} hari
              </span>
            </div>

            <div className="space-y-1" aria-label="Kalender hari menulis bulan ini">
              <div className="grid grid-cols-7 gap-1 text-center">
                {weekdayLabels.map((wd) => (
                  <span
                    key={wd}
                    className="text-[10px] font-medium text-[#857389] dark:text-[#B7A4B3]"
                  >
                    {wd}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: firstWeekdayOffset }).map((_, emptyIdx) => (
                  <div key={`empty-${emptyIdx}`} className="h-6" aria-hidden="true" />
                ))}
                {calendarDays.map((day) => (
                  <div
                    key={day.key}
                    title={`Tanggal ${day.dayNum}${day.written ? ' · Kamu menulis' : day.isToday ? ' · Hari ini' : ''}`}
                    className="h-6 flex items-center justify-center"
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono-nums transition-colors ${
                        day.written
                          ? 'bg-[#FDADB3] dark:bg-[#FDADB3] text-[#3F3242] dark:text-[#3F3242] font-semibold'
                          : day.isToday
                            ? 'ring-1.5 ring-[#D8B467] dark:ring-[#D8B467] text-[#8C621C] dark:text-[#D8B467] font-semibold'
                            : 'text-[#615165] dark:text-[#DDD0D9]'
                      }`}
                    >
                      {day.dayNum}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Ringkasan Target & Ceklis */}
          <div className="md:col-span-7 paper-surface rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-4 sm:p-5 flex flex-col justify-between gap-3.5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-[#8C621C] dark:text-[#D8B467] shrink-0" />
                  <h2 className="text-sm font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                    Target &amp; Ceklis
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setGoalDrawerOpen((o) => !o)}
                  aria-expanded={goalDrawerOpen}
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] inline-flex items-center gap-1.5"
                >
                  <span>{goalDrawerOpen ? 'Tutup rincian' : 'Atur target & ceklis'}</span>
                  {goalDrawerOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-3">
                  <p className="text-[11px] text-[#615165] dark:text-[#DDD0D9]">
                    Tahun {currentYear}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold font-mono-nums text-[#3F3242] dark:text-[#F9F2F4]">
                    {activeYearlyGoal
                      ? `${yearlyProgress.toLocaleString('id-ID')} / ${activeYearlyGoal.target.toLocaleString('id-ID')} ${activeYearlyGoal.unit}`
                      : 'Belum diatur'}
                  </p>
                </div>

                <div className="rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-3">
                  <p className="text-[11px] text-[#615165] dark:text-[#DDD0D9]">
                    {formatMonthYear(now)}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold font-mono-nums text-[#3F3242] dark:text-[#F9F2F4]">
                    {activeMonthlyGoal
                      ? `${monthlyProgress.toLocaleString('id-ID')} / ${activeMonthlyGoal.target.toLocaleString('id-ID')} ${activeMonthlyGoal.unit}`
                      : 'Belum diatur'}
                  </p>
                </div>

                <div className="rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-3">
                  <p className="text-[11px] text-[#615165] dark:text-[#DDD0D9]">
                    Ceklis Hari Ini
                  </p>
                  <p className="mt-0.5 text-sm font-semibold font-mono-nums text-[#8E3E4B] dark:text-[#FDADB3]">
                    {todayItems.length > 0
                      ? `${doneTodayCount}/${todayItems.length} selesai`
                      : 'Belum ada item'}
                  </p>
                </div>
              </div>
            </div>

            {reminders.length > 0 && (
              <div className="pt-2.5 border-t border-[#EAD2D6] dark:border-[#614F66] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#8C621C] dark:text-[#D8B467] font-medium truncate">
                  Jadwal terdekat: {reminders[0].title} ({reminders[0].label})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    reminders[0].type === 'proyek'
                      ? onOpenProject(reminders[0].id)
                      : onOpenWriting(reminders[0].id)
                  }
                  className="font-semibold text-[#3F3242] dark:text-[#FDADB3] hover:underline shrink-0"
                >
                  Buka
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Folded Target & Daily Checklist Editor Drawer */}
        <AnimatePresence initial={false}>
          {goalDrawerOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="pt-2 space-y-5">
                {goalError && (
                  <p className="text-xs text-[#B0413E] dark:text-[#E89B8D]">{goalError}</p>
                )}
                {goalFeedback && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                    <Check className="w-3.5 h-3.5" />
                    <span>{goalFeedback}</span>
                  </p>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Target Tahun & Bulanan */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="paper-surface rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EAD2D6] dark:border-[#614F66]">
                        <h3 className="text-sm font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                          Target Tahun {currentYear}
                        </h3>
                        {!editingYearly && (
                          <button
                            type="button"
                            onClick={openYearlyEditor}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                          >
                            {activeYearlyGoal ? 'Ubah' : 'Atur'}
                          </button>
                        )}
                      </div>

                      {editingYearly ? (
                        <form onSubmit={(e) => void handleSaveYearly(e)} className="space-y-3">
                          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66]">
                            {(['kata', 'tulisan'] as const).map((unitOpt) => (
                              <button
                                key={unitOpt}
                                type="button"
                                onClick={() => setYearlyUnitInput(unitOpt)}
                                className={`flex-1 min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium ${
                                  yearlyUnitInput === unitOpt
                                    ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                                    : 'text-[#615165] dark:text-[#DDD0D9]'
                                }`}
                              >
                                {unitOpt === 'kata' ? 'Jumlah kata' : 'Tulisan / bab'}
                              </button>
                            ))}
                          </div>
                          <input
                            type="number"
                            min={0}
                            max={yearlyUnitInput === 'kata' ? 1000000 : 10000}
                            value={yearlyTargetInput}
                            onChange={(e) => setYearlyTargetInput(e.target.value)}
                            aria-label={`Angka target tahun ${currentYear}`}
                            className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm font-mono-nums"
                          />
                          <div className="flex items-center justify-between gap-2">
                            {activeYearlyGoal ? (
                              <button
                                type="button"
                                onClick={() => void handleClearYearly()}
                                disabled={savingYearly}
                                className="text-xs font-medium text-[#B0413E] dark:text-[#E89B8D] hover:underline"
                              >
                                Hapus target
                              </button>
                            ) : (
                              <span />
                            )}
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingYearly(false)}
                                className="min-h-[36px] px-3 py-1 rounded-xl text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                              >
                                Batal
                              </button>
                              <button
                                type="submit"
                                disabled={savingYearly}
                                className="min-h-[36px] px-4 py-1 rounded-xl bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold"
                              >
                                Simpan
                              </button>
                            </div>
                          </div>
                        </form>
                      ) : activeYearlyGoal ? (
                        <div className="space-y-2">
                          <div className="flex items-baseline justify-between text-sm font-mono-nums">
                            <span>
                              {yearlyProgress.toLocaleString('id-ID')} /{' '}
                              {activeYearlyGoal.target.toLocaleString('id-ID')}{' '}
                              {activeYearlyGoal.unit}
                            </span>
                            <span className="text-xs font-semibold text-[#8C621C] dark:text-[#D8B467]">
                              {Math.min(
                                100,
                                Math.round((yearlyProgress / activeYearlyGoal.target) * 100)
                              )}
                              %
                            </span>
                          </div>
                          <progress
                            className="calm-progress w-full h-2"
                            value={Math.min(yearlyProgress, activeYearlyGoal.target)}
                            max={activeYearlyGoal.target}
                          />
                        </div>
                      ) : (
                        <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
                          Belum dipasang untuk tahun {currentYear}.
                        </p>
                      )}
                    </div>

                    <div className="paper-surface rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EAD2D6] dark:border-[#614F66]">
                        <h3 className="text-sm font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                          Target {formatMonthYear(now)}
                        </h3>
                        {!editingMonthly && (
                          <button
                            type="button"
                            onClick={openMonthlyEditor}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                          >
                            {activeMonthlyGoal ? 'Ubah' : 'Atur'}
                          </button>
                        )}
                      </div>

                      {editingMonthly ? (
                        <form onSubmit={(e) => void handleSaveMonthly(e)} className="space-y-3">
                          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66]">
                            {(['kata', 'tulisan'] as const).map((unitOpt) => (
                              <button
                                key={unitOpt}
                                type="button"
                                onClick={() => setMonthlyUnitInput(unitOpt)}
                                className={`flex-1 min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium ${
                                  monthlyUnitInput === unitOpt
                                    ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                                    : 'text-[#615165] dark:text-[#DDD0D9]'
                                }`}
                              >
                                {unitOpt === 'kata' ? 'Jumlah kata' : 'Tulisan / bab'}
                              </button>
                            ))}
                          </div>
                          <input
                            type="number"
                            min={0}
                            max={monthlyUnitInput === 'kata' ? 500000 : 5000}
                            value={monthlyTargetInput}
                            onChange={(e) => setMonthlyTargetInput(e.target.value)}
                            aria-label={`Angka target bulan ${formatMonthYear(now)}`}
                            className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm font-mono-nums"
                          />
                          <div className="flex items-center justify-between gap-2">
                            {activeMonthlyGoal ? (
                              <button
                                type="button"
                                onClick={() => void handleClearMonthly()}
                                disabled={savingMonthly}
                                className="text-xs font-medium text-[#B0413E] dark:text-[#E89B8D] hover:underline"
                              >
                                Hapus target
                              </button>
                            ) : (
                              <span />
                            )}
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingMonthly(false)}
                                className="min-h-[36px] px-3 py-1 rounded-xl text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                              >
                                Batal
                              </button>
                              <button
                                type="submit"
                                disabled={savingMonthly}
                                className="min-h-[36px] px-4 py-1 rounded-xl bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold"
                              >
                                Simpan
                              </button>
                            </div>
                          </div>
                        </form>
                      ) : activeMonthlyGoal ? (
                        <div className="space-y-2">
                          <div className="flex items-baseline justify-between text-sm font-mono-nums">
                            <span>
                              {monthlyProgress.toLocaleString('id-ID')} /{' '}
                              {activeMonthlyGoal.target.toLocaleString('id-ID')}{' '}
                              {activeMonthlyGoal.unit}
                            </span>
                            <span className="text-xs font-semibold text-[#8C621C] dark:text-[#D8B467]">
                              {Math.min(
                                100,
                                Math.round((monthlyProgress / activeMonthlyGoal.target) * 100)
                              )}
                              %
                            </span>
                          </div>
                          <progress
                            className="calm-progress w-full h-2"
                            value={Math.min(monthlyProgress, activeMonthlyGoal.target)}
                            max={activeMonthlyGoal.target}
                          />
                        </div>
                      ) : (
                        <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
                          Belum dipasang untuk bulan ini.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Target Hari Ini (Ceklis) */}
                  <div className="lg:col-span-7 paper-surface rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 space-y-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-[#EAD2D6] dark:border-[#614F66]">
                      <div>
                        <h3 className="text-sm font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                          Ceklis Hari Ini
                        </h3>
                        <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
                          {formatDateKeyIndonesian(todayKey)}
                        </p>
                      </div>
                      {checklistFeedback && (
                        <span className="text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                          {checklistFeedback}
                        </span>
                      )}
                    </div>

                    <form
                      onSubmit={(e) => void handleAddChecklistItem(e)}
                      className="flex flex-col sm:flex-row gap-2"
                    >
                      <input
                        type="text"
                        value={newCheckText}
                        onChange={(e) => setNewCheckText(e.target.value)}
                        maxLength={160}
                        disabled={savingChecklist || todayItems.length >= 20}
                        placeholder="Tambah langkah kecil hari ini..."
                        aria-label="Tambah item target hari ini"
                        className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm focus:outline-none focus:border-[#FDADB3] dark:focus:border-[#FDADB3]"
                      />
                      <button
                        type="submit"
                        disabled={savingChecklist || !newCheckText.trim() || todayItems.length >= 20}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tambah</span>
                      </button>
                    </form>

                    {checklistError && (
                      <p className="text-xs text-[#B0413E] dark:text-[#E89B8D]">{checklistError}</p>
                    )}

                    {todayItems.length === 0 ? (
                      <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
                        Belum ada item ceklis hari ini.
                      </p>
                    ) : (
                      <ul className="space-y-2" aria-label="Daftar ceklis target hari ini">
                        {todayItems.map((item) => {
                          const isEditing = editingCheckId === item.id;
                          return (
                            <li
                              key={item.id}
                              className={`rounded-xl border px-3 py-2 ${
                                item.done
                                  ? 'bg-[#FBE8EB] dark:bg-[#4D3947] border-[#FDADB3]/45 dark:border-[#FDADB3]/45'
                                  : 'bg-[#FAF1F2] dark:bg-[#3F3242] border-[#EAD2D6] dark:border-[#614F66]'
                              }`}
                            >
                              {isEditing ? (
                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={editingCheckText}
                                    onChange={(e) => setEditingCheckText(e.target.value)}
                                    maxLength={160}
                                    autoFocus
                                    className="flex-1 min-h-[36px] px-2.5 py-1 rounded-lg bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-sm"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => void handleSaveEditedChecklistItem(item.id)}
                                    className="min-h-[34px] px-3 rounded-lg bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold"
                                  >
                                    Simpan
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingCheckId(null)}
                                    className="min-h-[34px] px-2 text-[#615165] dark:text-[#DDD0D9]"
                                    aria-label="Batal ubah"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={item.done}
                                    onClick={() => void handleToggleChecklistItem(item.id)}
                                    className="flex-1 flex items-center gap-2.5 text-left py-1"
                                  >
                                    <span
                                      className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 ${
                                        item.done
                                          ? 'bg-[#FDADB3] dark:bg-[#FDADB3] border-[#FDADB3] dark:border-[#FDADB3] text-[#FFF9FA] dark:text-[#3F3242]'
                                          : 'bg-[#FFF9FA] dark:bg-[#4B3C4F] border-[#D68A96] dark:border-[#735E79]'
                                      }`}
                                    >
                                      {item.done && <Check className="w-3 h-3 stroke-[2.5]" />}
                                    </span>
                                    <span
                                      className={`text-sm ${
                                        item.done
                                          ? 'line-through text-[#615165] dark:text-[#DDD0D9]'
                                          : 'text-[#3F3242] dark:text-[#F9F2F4]'
                                      }`}
                                    >
                                      {item.text}
                                    </span>
                                  </button>
                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingCheckId(item.id);
                                        setEditingCheckText(item.text);
                                      }}
                                      aria-label={`Ubah target ${item.text}`}
                                      className="min-h-[34px] min-w-[34px] rounded-lg text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center justify-center"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteChecklistItem(item.id)}
                                      aria-label={`Hapus target ${item.text}`}
                                      className="min-h-[34px] min-w-[34px] rounded-lg text-[#615165] dark:text-[#DDD0D9] hover:text-[#B0413E] dark:hover:text-[#E89B8D] flex items-center justify-center"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>

                {reminders.length > 0 && (
                  <div className="paper-surface rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Catatan Jadwal Tulisan</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {reminders.slice(0, 6).map((item) => (
                        <button
                          key={`${item.type}-${item.id}`}
                          type="button"
                          onClick={() =>
                            item.type === 'proyek'
                              ? onOpenProject(item.id)
                              : onOpenWriting(item.id)
                          }
                          className="text-left rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] hover:border-[#FDADB3] dark:hover:border-[#FDADB3]/60 px-3 py-2.5 space-y-0.5"
                        >
                          <p className="text-[11px] font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                            {item.label} · {item.type === 'proyek' ? 'Proyek' : 'Bab'}
                          </p>
                          <p className="text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] truncate">
                            {item.title}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
};
