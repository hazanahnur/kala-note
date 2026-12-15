import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Cloud,
  CloudRain,
  Compass,
  FileText,
  Flame,
  Layers,
  Leaf,
  Lock,
  Plus,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Sun,
  Sunrise,
  Trash2,
  Wind,
} from 'lucide-react';
import { MOOD_OPTIONS } from '../data/builtInTemplates';
import type {
  AiConsent,
  JournalEntry,
  JournalMode,
  SaveState,
  StorySeedSuggestion,
} from '../types';
import {
  createIdea,
  deleteJournalEntry,
  saveJournalEntry,
} from '../services/firestoreService';
import {
  fetchJournalFollowups,
  fetchJournalSeeds,
} from '../services/geminiClient';
import {
  countWords,
  formatIndonesianDate,
  formatIndonesianTime,
  getLocalDateKey,
} from '../utils/formatters';
import { ConfirmDialog } from './ConfirmDialog';

interface JournalViewProps {
  uid: string;
  journals: JournalEntry[];
  aiConsent: AiConsent;
  onUpdateAiConsent: (consent: AiConsent) => Promise<void>;
  onIdeaSaved?: () => void;
}

type CardId =
  | 'mood'
  | 'moment'
  | 'whyFelt'
  | 'followup_0'
  | 'followup_1'
  | 'sensoryDetails'
  | 'wantOrFear'
  | 'gratitude'
  | 'nextScene';

const MOOD_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Leaf,
  Sun,
  Cloud,
  Wind,
  Sunrise,
  CloudRain,
  Flame,
  Compass,
};

export const JournalView: React.FC<JournalViewProps> = ({
  uid,
  journals,
  aiConsent,
  onUpdateAiConsent,
  onIdeaSaved,
}) => {
  const [subTab, setSubTab] = useState<'main' | 'arsip'>('main');
  const [journalMode, setJournalMode] = useState<JournalMode>('pertanyaan');

  // Active guided card game ("Pertanyaan") state
  const [stepIndex, setStepIndex] = useState(0);
  const [mood, setMood] = useState('');
  const [moment, setMoment] = useState('');
  const [whyFelt, setWhyFelt] = useState('');
  const [followupQuestions, setFollowupQuestions] = useState<string[]>([]);
  const [followupAnswers, setFollowupAnswers] = useState<string[]>(['', '']);
  const [sensoryDetails, setSensoryDetails] = useState('');
  const [wantOrFear, setWantOrFear] = useState('');
  const [gratitude, setGratitude] = useState('');
  const [nextScene, setNextScene] = useState('');

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [savingJournal, setSavingJournal] = useState(false);
  const [loadingFollowups, setLoadingFollowups] = useState(false);
  const [followupNotice, setFollowupNotice] = useState<string | null>(null);
  const [followupsFetchedKey, setFollowupsFetchedKey] = useState('');

  // Freeform ("Kertas Kosong") state with autosave
  const [freeTitle, setFreeTitle] = useState('');
  const [freeContent, setFreeContent] = useState('');
  const [freeMood, setFreeMood] = useState('');
  const [freeEntryId, setFreeEntryId] = useState<string | null>(null);
  const [freeSaveState, setFreeSaveState] = useState<SaveState>('idle');
  const [freeLastSavedMs, setFreeLastSavedMs] = useState<number>(0);
  const freePersistedRef = useRef({
    id: '' as string | null,
    title: '',
    content: '',
    mood: '',
  });
  const freeSavingRef = useRef(false);

  // Seeds ("Ubah jadi bahan cerita")
  const [seeds, setSeeds] = useState<StorySeedSuggestion[]>([]);
  const [loadingSeeds, setLoadingSeeds] = useState(false);
  const [seedsError, setSeedsError] = useState<string | null>(null);
  const [savingSeedIdx, setSavingSeedIdx] = useState<number | null>(null);

  // Archive preview & delete
  const [selectedArchive, setSelectedArchive] = useState<JournalEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<JournalEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const aiEnabled = aiConsent === 'granted';

  // Autosave for Kertas Kosong mode
  useEffect(() => {
    if (subTab !== 'main' || journalMode !== 'kertas-kosong') return;

    const hasMeaningfulInput =
      freeTitle.trim().length > 0 ||
      freeContent.trim().length > 0 ||
      (freeEntryId !== null && freeMood !== freePersistedRef.current.mood);

    if (!hasMeaningfulInput) return;

    const changed =
      freeTitle !== freePersistedRef.current.title ||
      freeContent !== freePersistedRef.current.content ||
      freeMood !== freePersistedRef.current.mood ||
      freeEntryId !== freePersistedRef.current.id;

    if (!changed) return;

    setFreeSaveState('saving');
    const timer = window.setTimeout(async () => {
      if (freeSavingRef.current) return;
      freeSavingRef.current = true;
      try {
        const savedId = await saveJournalEntry(
          uid,
          {
            dateKey: getLocalDateKey(),
            mode: 'kertas-kosong',
            title: freeTitle.trim(),
            freeformContent: freeContent,
            mood: freeMood,
            moment: freeTitle.trim() || freeContent.trim().slice(0, 140),
            whyFelt: '',
            followupQuestions: [],
            followupAnswers: [],
            sensoryDetails: '',
            wantOrFear: '',
            gratitude: '',
            nextScene: '',
            usedAi: false,
          },
          freeEntryId || undefined
        );
        freePersistedRef.current = {
          id: savedId,
          title: freeTitle,
          content: freeContent,
          mood: freeMood,
        };
        if (!freeEntryId) setFreeEntryId(savedId);
        setFreeSaveState('saved');
        setFreeLastSavedMs(Date.now());
      } catch {
        setFreeSaveState('error');
      } finally {
        freeSavingRef.current = false;
      }
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [uid, subTab, journalMode, freeTitle, freeContent, freeMood, freeEntryId]);

  const latestFreeformRef = useRef({
    uid,
    subTab,
    journalMode,
    freeTitle,
    freeContent,
    freeMood,
    freeEntryId,
  });
  latestFreeformRef.current = {
    uid,
    subTab,
    journalMode,
    freeTitle,
    freeContent,
    freeMood,
    freeEntryId,
  };

  useEffect(() => {
    const flushFreeformOnLeave = () => {
      const f = latestFreeformRef.current;
      if (freeSavingRef.current) return;
      const hasMeaningfulInput =
        f.freeTitle.trim().length > 0 ||
        f.freeContent.trim().length > 0 ||
        (f.freeEntryId !== null && f.freeMood !== freePersistedRef.current.mood);
      if (!hasMeaningfulInput) return;

      const changed =
        f.freeTitle !== freePersistedRef.current.title ||
        f.freeContent !== freePersistedRef.current.content ||
        f.freeMood !== freePersistedRef.current.mood ||
        f.freeEntryId !== freePersistedRef.current.id;
      if (!changed) return;

      freePersistedRef.current = {
        id: f.freeEntryId,
        title: f.freeTitle,
        content: f.freeContent,
        mood: f.freeMood,
      };
      void saveJournalEntry(
        f.uid,
        {
          dateKey: getLocalDateKey(),
          mode: 'kertas-kosong',
          title: f.freeTitle.trim(),
          freeformContent: f.freeContent,
          mood: f.freeMood,
          moment: f.freeTitle.trim() || f.freeContent.trim().slice(0, 140),
          whyFelt: '',
          followupQuestions: [],
          followupAnswers: [],
          sensoryDetails: '',
          wantOrFear: '',
          gratitude: '',
          nextScene: '',
          usedAi: false,
        },
        f.freeEntryId || undefined
      );
    };

    window.addEventListener('pagehide', flushFreeformOnLeave);
    return () => {
      window.removeEventListener('pagehide', flushFreeformOnLeave);
      flushFreeformOnLeave();
    };
  }, []);

  async function retrySaveFreeformNow() {
    if (freeSavingRef.current) return;
    freeSavingRef.current = true;
    setFreeSaveState('saving');
    try {
      const savedId = await saveJournalEntry(
        uid,
        {
          dateKey: getLocalDateKey(),
          mode: 'kertas-kosong',
          title: freeTitle.trim(),
          freeformContent: freeContent,
          mood: freeMood,
          moment: freeTitle.trim() || freeContent.trim().slice(0, 140),
          whyFelt: '',
          followupQuestions: [],
          followupAnswers: [],
          sensoryDetails: '',
          wantOrFear: '',
          gratitude: '',
          nextScene: '',
          usedAi: false,
        },
        freeEntryId || undefined
      );
      freePersistedRef.current = {
        id: savedId,
        title: freeTitle,
        content: freeContent,
        mood: freeMood,
      };
      if (!freeEntryId) setFreeEntryId(savedId);
      setFreeSaveState('saved');
      setFreeLastSavedMs(Date.now());
    } catch {
      setFreeSaveState('error');
    } finally {
      freeSavingRef.current = false;
    }
  }

  function resetFreeformSheet() {
    freePersistedRef.current = { id: null, title: '', content: '', mood: '' };
    setFreeEntryId(null);
    setFreeTitle('');
    setFreeContent('');
    setFreeMood('');
    setFreeSaveState('idle');
    setFreeLastSavedMs(0);
    setSeeds([]);
    setSeedsError(null);
  }

  function openFreeformArchiveInEditor(entry: JournalEntry) {
    freePersistedRef.current = {
      id: entry.id,
      title: entry.title,
      content: entry.freeformContent,
      mood: entry.mood,
    };
    setFreeEntryId(entry.id);
    setFreeTitle(entry.title);
    setFreeContent(entry.freeformContent);
    setFreeMood(entry.mood);
    setFreeSaveState('saved');
    setFreeLastSavedMs(entry.updatedAtMs);
    setSelectedArchive(null);
    setJournalMode('kertas-kosong');
    setSubTab('main');
    setSeeds([]);
  }

  // Build ordered cards dynamically based on whether Gemini returned 0, 1, or 2 follow-ups
  const cards = useMemo(() => {
    const base: Array<{ id: CardId; kicker: string; title: string; helper: string }> = [
      {
        id: 'mood',
        kicker: 'Kartu a',
        title: 'Pilih suasana hari ini',
        helper: 'Pilih satu kata yang paling mendekati perasaanmu saat ini, atau lewati saja.',
      },
      {
        id: 'moment',
        kicker: 'Kartu b',
        title: 'Apa satu momen yang paling nempel hari ini?',
        helper: 'Bisa hal besar, atau kejadian kecil seperti obrolan singkat di jalan.',
      },
      {
        id: 'whyFelt',
        kicker: 'Kartu c',
        title: 'Kenapa momen itu terasa begitu?',
        helper: 'Apa yang membuatnya membekas di pikiranmu?',
      },
    ];

    if (followupQuestions[0]) {
      base.push({
        id: 'followup_0',
        kicker: 'Pertanyaan lanjutan 1',
        title: followupQuestions[0],
        helper: 'Pertanyaan pemantik dari ceritamu barusan. Boleh dijawab singkat atau dilewati.',
      });
    }
    if (followupQuestions[1]) {
      base.push({
        id: 'followup_1',
        kicker: 'Pertanyaan lanjutan 2',
        title: followupQuestions[1],
        helper: 'Satu lagi sudut pandang kecil sebelum lanjut ke detail indera.',
      });
    }

    base.push(
      {
        id: 'sensoryDetails',
        kicker: 'Kartu d',
        title: 'Detail apa yang kamu ingat?',
        helper: 'Tempatnya seperti apa, suara apa yang terdengar, bau tertentu, atau ucapan seseorang?',
      },
      {
        id: 'wantOrFear',
        kicker: 'Kartu e',
        title: 'Apa yang sebenarnya kamu inginkan atau takutkan saat itu?',
        helper: 'Jujur pada dirimu sendiri—catatan ini sepenuhnya pribadi.',
      },
      {
        id: 'gratitude',
        kicker: 'Kartu f',
        title: 'Satu hal yang kamu syukuri, sekecil apa pun.',
        helper: 'Secangkir minuman hangat, hujan yang reda, atau waktu istirahat sebentar.',
      },
      {
        id: 'nextScene',
        kicker: 'Kartu g',
        title: 'Kalau ini adegan cerita, apa yang bisa terjadi selanjutnya?',
        helper: 'Bayangkan satu kelanjutan kecil jika momen ini menjadi pembuka sebuah cerita.',
      }
    );

    return base;
  }, [followupQuestions]);

  const currentCard = cards[stepIndex] || cards[0];

  function resetGame() {
    setStepIndex(0);
    setMood('');
    setMoment('');
    setWhyFelt('');
    setFollowupQuestions([]);
    setFollowupAnswers(['', '']);
    setSensoryDetails('');
    setWantOrFear('');
    setGratitude('');
    setNextScene('');
    setSessionId(null);
    setCompleted(false);
    setFollowupNotice(null);
    setFollowupsFetchedKey('');
    setSeeds([]);
    setSeedsError(null);
    setSubTab('main');
  }

  async function finishAndSaveJournal() {
    setSavingJournal(true);
    try {
      const id = await saveJournalEntry(
        uid,
        {
          dateKey: getLocalDateKey(),
          mode: 'pertanyaan',
          title: '',
          freeformContent: '',
          mood,
          moment,
          whyFelt,
          followupQuestions: followupQuestions.slice(0, 2),
          followupAnswers: followupQuestions.map((_, i) => followupAnswers[i] || ''),
          sensoryDetails,
          wantOrFear,
          gratitude,
          nextScene,
          usedAi: aiEnabled && (followupQuestions.length > 0 || seeds.length > 0),
        },
        sessionId || undefined
      );
      setSessionId(id);
      setCompleted(true);
    } finally {
      setSavingJournal(false);
    }
  }

  async function handleNextCard(skipCurrent = false) {
    if (skipCurrent) {
      if (currentCard.id === 'mood') setMood('');
      if (currentCard.id === 'moment') setMoment('');
      if (currentCard.id === 'whyFelt') setWhyFelt('');
      if (currentCard.id === 'followup_0') {
        setFollowupAnswers((prev) => ['', prev[1] || '']);
      }
      if (currentCard.id === 'followup_1') {
        setFollowupAnswers((prev) => [prev[0] || '', '']);
      }
      if (currentCard.id === 'sensoryDetails') setSensoryDetails('');
      if (currentCard.id === 'wantOrFear') setWantOrFear('');
      if (currentCard.id === 'gratitude') setGratitude('');
      if (currentCard.id === 'nextScene') setNextScene('');
    }

    // After card c (whyFelt): optionally fetch max 2 Gemini follow-up questions
    if (currentCard.id === 'whyFelt') {
      const effectiveWhy = skipCurrent ? '' : whyFelt.trim();
      const hasContent = Boolean(moment.trim() || effectiveWhy);
      const cacheKey = `${mood}|${moment.trim()}|${effectiveWhy}`;

      if (aiEnabled && hasContent && cacheKey !== followupsFetchedKey) {
        setLoadingFollowups(true);
        setFollowupNotice(null);
        try {
          const questions = await fetchJournalFollowups({
            mood,
            moment: moment.trim(),
            whyFelt: effectiveWhy,
          });
          setFollowupQuestions(questions.slice(0, 2));
          setFollowupsFetchedKey(cacheKey);
          setLoadingFollowups(false);
          setStepIndex(stepIndex + 1);
          return;
        } catch (err) {
          setFollowupNotice(
            err instanceof Error
              ? `${err.message} Melanjutkan ke kartu berikutnya.`
              : 'Lanjut ke kartu berikutnya tanpa pertanyaan lanjutan.'
          );
          setFollowupQuestions([]);
          setLoadingFollowups(false);
        }
      }
    }

    if (stepIndex >= cards.length - 1) {
      await finishAndSaveJournal();
    } else {
      setStepIndex(stepIndex + 1);
    }
  }

  function handlePrevCard() {
    if (stepIndex > 0) {
      setStepIndex(stepIndex - 1);
    }
  }

  async function handleConvertToStorySeeds(source?: JournalEntry) {
    const isFreeform = source
      ? source.mode === 'kertas-kosong'
      : journalMode === 'kertas-kosong';

    const data = source
      ? {
          mood: source.mood,
          moment:
            isFreeform
              ? source.freeformContent || source.title || source.moment
              : source.moment,
          whyFelt: source.whyFelt,
          followupQuestions: source.followupQuestions,
          followupAnswers: source.followupAnswers,
          sensoryDetails: source.sensoryDetails,
          wantOrFear: source.wantOrFear,
          gratitude: source.gratitude,
          nextScene: source.nextScene,
        }
      : {
          mood: isFreeform ? freeMood : mood,
          moment: isFreeform ? freeContent || freeTitle : moment,
          whyFelt: isFreeform ? '' : whyFelt,
          followupQuestions: isFreeform ? [] : followupQuestions,
          followupAnswers: isFreeform ? [] : followupAnswers,
          sensoryDetails: isFreeform ? '' : sensoryDetails,
          wantOrFear: isFreeform ? '' : wantOrFear,
          gratitude: isFreeform ? '' : gratitude,
          nextScene: isFreeform ? '' : nextScene,
        };

    setSeedsError(null);

    if (!aiEnabled) {
      const baseMoment = data.moment.trim() || 'Momen keseharian';
      setSeeds([
        {
          kind: 'story',
          label: '1 Ide Cerita',
          genre: 'cerpen',
          title: (isFreeform && (source?.title || freeTitle)) || baseMoment.slice(0, 70),
          notes:
            [
              data.moment && `Catatan jurnal:\n${data.moment.slice(0, 600)}`,
              data.whyFelt && `Makna yang terasa: ${data.whyFelt}`,
              data.nextScene && `Kemungkinan arah cerita: ${data.nextScene}`,
            ]
              .filter(Boolean)
              .join('\n\n') || 'Kembangkan dari refleksi harianmu.',
          tags: ['jurnal', data.mood || 'refleksi'].filter(Boolean),
        },
        {
          kind: 'scene',
          label: '1 Ide Adegan',
          genre: 'adegan',
          title: `Adegan: ${data.sensoryDetails.slice(0, 50) || baseMoment.slice(0, 50)}`,
          notes:
            [
              data.sensoryDetails && `Detail suasana: ${data.sensoryDetails}`,
              data.nextScene && `Kelanjutan adegan: ${data.nextScene}`,
            ]
              .filter(Boolean)
              .join('\n\n') || 'Tulis adegan berlatar detail tempat dan suara dari harimu.',
          tags: ['adegan', 'indera'],
        },
        {
          kind: 'conflict',
          label: '1 Konflik',
          genre: 'cerpen',
          title: `Konflik: ${data.wantOrFear.slice(0, 55) || 'Keinginan vs Keraguan'}`,
          notes:
            data.wantOrFear ||
            'Gali tarik-menarik antara apa yang tokoh inginkan dan apa yang ia takutkan.',
          tags: ['konflik', 'jurnal'],
        },
      ]);
      return;
    }

    setLoadingSeeds(true);
    try {
      const result = await fetchJournalSeeds({
        mood: data.mood,
        moment: data.moment.slice(0, 3500),
        whyFelt: data.whyFelt,
        followupQuestions: data.followupQuestions,
        followupAnswers: data.followupAnswers,
        sensoryDetails: data.sensoryDetails,
        wantOrFear: data.wantOrFear,
        gratitude: data.gratitude,
        nextScene: data.nextScene,
      });
      setSeeds(result);
    } catch (err) {
      setSeedsError(err instanceof Error ? err.message : 'Gagal membuat bahan cerita.');
    } finally {
      setLoadingSeeds(false);
    }
  }

  async function handleSaveSeedToIdeaBank(index: number, sourceJournalId: string) {
    const item = seeds[index];
    if (!item || item.saved) return;
    setSavingSeedIdx(index);
    try {
      await createIdea(uid, {
        title: item.title.trim() || item.label,
        notes: item.notes,
        tags: item.tags,
        genre: item.genre,
        status: 'benih',
        sourceJournalId,
      });
      setSeeds((prev) =>
        prev.map((s, i) => (i === index ? { ...s, saved: true } : s))
      );
      if (onIdeaSaved) onIdeaSaved();
    } finally {
      setSavingSeedIdx(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteJournalEntry(uid, deleteTarget.id);
      if (selectedArchive?.id === deleteTarget.id) {
        setSelectedArchive(null);
      }
      if (freeEntryId === deleteTarget.id) {
        resetFreeformSheet();
      }
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const freeWords = countWords(freeContent);

  return (
    <div className="space-y-7 max-w-3xl mx-auto min-w-0 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
            Jurnal Cerita
          </h1>
          <p className="text-sm text-[#615165] dark:text-[#DDD0D9] flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 shrink-0 text-[#8E3E4B] dark:text-[#FDADB3]" />
            <span>Catatan pribadi—hanya kamu yang bisa membacanya.</span>
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F5E5E8] dark:bg-[#342937] border border-[#EAD2D6] dark:border-[#614F66] w-full sm:w-auto">
          <button
            type="button"
            onClick={() => {
              setSubTab('main');
              setSelectedArchive(null);
            }}
            className={`flex-1 sm:flex-initial min-h-[40px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium text-center whitespace-nowrap transition-colors ${
              subTab === 'main'
                ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
            }`}
          >
            Tulis Jurnal
          </button>
          <button
            type="button"
            onClick={() => setSubTab('arsip')}
            className={`flex-1 sm:flex-initial min-h-[40px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium text-center whitespace-nowrap transition-colors ${
              subTab === 'arsip'
                ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
            }`}
          >
            Arsip Jurnal ({journals.length})
          </button>
        </div>
      </div>

      {/* Top Mode Switcher when writing journal ("Pertanyaan" vs "Kertas Kosong") */}
      {subTab === 'main' ? (
        <div className="pt-7 border-t border-[#EAD2D6] dark:border-[#614F66] space-y-2.5">
          <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-[#F5E5E8] dark:bg-[#342937] border border-[#EAD2D6] dark:border-[#614F66]">
            <button
              type="button"
              onClick={() => {
                setJournalMode('pertanyaan');
                setSeeds([]);
                setSeedsError(null);
              }}
              className={`min-h-[46px] px-2.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap min-w-0 ${
                journalMode === 'pertanyaan'
                  ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                  : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
              }`}
            >
              <Layers
                className={`w-4 h-4 shrink-0 ${
                  journalMode === 'pertanyaan' ? 'text-[#8E3E4B] dark:text-[#FDADB3]' : ''
                }`}
              />
              <span className="truncate">Pertanyaan</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setJournalMode('kertas-kosong');
                setSeeds([]);
                setSeedsError(null);
              }}
              className={`min-h-[46px] px-2.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap min-w-0 ${
                journalMode === 'kertas-kosong'
                  ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                  : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
              }`}
            >
              <FileText
                className={`w-4 h-4 shrink-0 ${
                  journalMode === 'kertas-kosong' ? 'text-[#8E3E4B] dark:text-[#FDADB3]' : ''
                }`}
              />
              <span className="truncate">Kertas Kosong</span>
            </button>
          </div>
          <p className="text-xs text-[#615165] dark:text-[#DDD0D9] px-1">
            {journalMode === 'pertanyaan'
              ? 'Mode Pertanyaan · Dipandu satu kartu refleksi per langkah.'
              : 'Mode Kertas Kosong · Menulis bebas tanpa urutan pertanyaan, tersimpan otomatis.'}
          </p>
        </div>
      ) : (
        <div className="pt-7 border-t border-[#EAD2D6] dark:border-[#614F66]" />
      )}

      {subTab === 'arsip' ? (
        /* ---------- ARSIP JURNAL ---------- */
        selectedArchive ? (
          <section className="rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-4 sm:p-9 space-y-6 shadow-xs min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#EAD2D6]/85 dark:border-[#614F66]">
              <button
                type="button"
                onClick={() => {
                  setSelectedArchive(null);
                  setSeeds([]);
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Kembali ke Arsip</span>
              </button>
              <div className="flex flex-wrap items-center gap-2">
                {selectedArchive.mode === 'kertas-kosong' && (
                  <button
                    type="button"
                    onClick={() => openFreeformArchiveInEditor(selectedArchive)}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                  >
                    Edit di Kertas Kosong
                  </button>
                )}
                <button
                  type="button"
                  disabled={loadingSeeds}
                  onClick={() => void handleConvertToStorySeeds(selectedArchive)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold flex items-center gap-2 transition-colors"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>{loadingSeeds ? 'Merangkai bahan...' : 'Rangkai jadi bahan cerita'}</span>
                </button>
              </div>
            </div>

            <div className="space-y-4 max-w-prose">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                <span>{selectedArchive.dateKey}</span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    selectedArchive.mode === 'kertas-kosong'
                      ? 'font-medium text-[#8E3E4B] dark:text-[#FDADB3]'
                      : 'font-medium text-[#8E3E4B] dark:text-[#FDADB3]'
                  }
                >
                  {selectedArchive.mode === 'kertas-kosong' ? 'Kertas Kosong' : 'Pertanyaan'}
                </span>
                {selectedArchive.mood && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Suasana:{' '}
                      {MOOD_OPTIONS.find((m) => m.id === selectedArchive.mood)?.label ||
                        selectedArchive.mood}
                    </span>
                  </>
                )}
              </div>

              {selectedArchive.mode === 'kertas-kosong' ? (
                <div className="space-y-3">
                  {selectedArchive.title && (
                    <h2 className="font-display text-2xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                      {selectedArchive.title}
                    </h2>
                  )}
                  <p className="text-sm sm:text-base leading-[1.85] whitespace-pre-line text-[#3F3242] dark:text-[#F9F2F4]">
                    {selectedArchive.freeformContent || selectedArchive.moment || '(Kosong)'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#EAD2D6]/75 dark:divide-[#614F66]">
                  {(
                    [
                      ['Momen paling nempel', selectedArchive.moment],
                      ['Kenapa terasa begitu', selectedArchive.whyFelt],
                      ...(selectedArchive.followupQuestions[0]
                        ? [
                            [
                              selectedArchive.followupQuestions[0],
                              selectedArchive.followupAnswers[0] || '',
                            ],
                          ]
                        : []),
                      ...(selectedArchive.followupQuestions[1]
                        ? [
                            [
                              selectedArchive.followupQuestions[1],
                              selectedArchive.followupAnswers[1] || '',
                            ],
                          ]
                        : []),
                      ['Detail indera', selectedArchive.sensoryDetails],
                      ['Keinginan / Ketakutan', selectedArchive.wantOrFear],
                      ['Hal yang disyukuri', selectedArchive.gratitude],
                      ['Lanjutan adegan cerita', selectedArchive.nextScene],
                    ] as Array<[string, string]>
                  )
                    .filter(([, val]) => Boolean(val?.trim()))
                    .map(([label, val], idx) => (
                      <div key={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                        <p className="text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                          {label}
                        </p>
                        <p className="text-sm leading-[1.75] whitespace-pre-line text-[#3F3242] dark:text-[#F9F2F4]">
                          {val}
                        </p>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {seedsError && (
              <p className="text-sm text-[#B0413E] dark:text-[#E89B8D]">{seedsError}</p>
            )}

            {seeds.length > 0 && (
              <SeedCardsSection
                seeds={seeds}
                savingSeedIdx={savingSeedIdx}
                onChangeSeed={(idx, updated) =>
                  setSeeds((prev) => prev.map((s, i) => (i === idx ? updated : s)))
                }
                onSave={(idx) => void handleSaveSeedToIdeaBank(idx, selectedArchive.id)}
              />
            )}
          </section>
        ) : (
          <section className="space-y-4">
            {journals.length === 0 ? (
              <div className="rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-8 text-center space-y-2.5 shadow-xs">
                <p className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                  Belum ada catatan jurnal tersimpan
                </p>
                <p className="text-sm text-[#615165] dark:text-[#DDD0D9] max-w-md mx-auto leading-relaxed">
                  Pilih mode Pertanyaan atau Kertas Kosong kapan saja kamu ingin menuliskan isi hati.
                </p>
              </div>
            ) : (
              journals.map((entry) => {
                const moodLabel =
                  MOOD_OPTIONS.find((m) => m.id === entry.mood)?.label || entry.mood;
                const isFreeform = entry.mode === 'kertas-kosong';
                const heading = isFreeform
                  ? entry.title.trim() ||
                    entry.freeformContent.trim().split('\n')[0]?.slice(0, 70) ||
                    'Catatan Bebas'
                  : entry.moment.trim() || entry.gratitude.trim() || 'Catatan Refleksi';
                const snippet = isFreeform
                  ? entry.freeformContent.trim()
                  : entry.nextScene
                    ? `Adegan: ${entry.nextScene}`
                    : '';

                return (
                  <article
                    key={entry.id}
                    className="rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 flex items-start justify-between gap-4 shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedArchive(entry);
                        setSeeds([]);
                      }}
                      className="text-left space-y-1.5 flex-1 min-w-0"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                        <span>{formatIndonesianDate(entry.updatedAtMs)}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            isFreeform
                              ? 'text-[#615165] dark:text-[#DDD0D9]'
                              : 'text-[#8E3E4B] dark:text-[#FDADB3] font-medium'
                          }
                        >
                          {isFreeform ? 'Kertas Kosong' : 'Pertanyaan'}
                        </span>
                        {moodLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                              {moodLabel}
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="font-display text-lg font-semibold line-clamp-1 text-[#3F3242] dark:text-[#F9F2F4]">
                        {heading}
                      </h3>
                      {snippet && (
                        <p className="text-xs text-[#615165] dark:text-[#DDD0D9] line-clamp-2 leading-relaxed">
                          {snippet}
                        </p>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(entry)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#B0413E] dark:text-[#E89B8D] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] shrink-0"
                      aria-label="Hapus entri jurnal"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </article>
                );
              })
            )}
          </section>
        )
      ) : journalMode === 'kertas-kosong' ? (
        /* ---------- MODE KERTAS KOSONG (AUTOSAVE FREEFORM) ---------- */
        <section className="rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-4 sm:p-9 space-y-5 shadow-xs min-w-0">
          {/* Top Status & Sheet Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#EAD2D6]/85 dark:border-[#614F66]">
            <div className="text-xs flex items-center gap-2">
              {freeSaveState === 'saving' && (
                <span className="text-[#615165] dark:text-[#DDD0D9]">Menyimpan...</span>
              )}
              {freeSaveState === 'saved' && (
                <span className="text-[#8E3E4B] dark:text-[#FDADB3] flex items-center gap-1 font-medium">
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    Tersimpan{freeLastSavedMs ? ` · ${formatIndonesianTime(freeLastSavedMs)}` : ''}
                  </span>
                </span>
              )}
              {freeSaveState === 'error' && (
                <button
                  type="button"
                  onClick={() => void retrySaveFreeformNow()}
                  className="text-[#B0413E] dark:text-[#E89B8D] font-medium flex items-center gap-1 underline"
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Gagal menyimpan · Coba lagi</span>
                </button>
              )}
              {freeSaveState === 'idle' && (
                <span className="text-[#615165] dark:text-[#DDD0D9]">
                  Otomatis tersimpan saat kamu mengetik
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-[#615165] dark:text-[#DDD0D9] font-mono-nums">
                {freeWords} kata
              </span>
              {(freeTitle || freeContent || freeEntryId) && (
                <button
                  type="button"
                  onClick={resetFreeformSheet}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] whitespace-nowrap"
                >
                  Lembar Baru
                </button>
              )}
            </div>
          </div>

          {/* Optional calm mood strip */}
          <div className="flex flex-wrap items-center gap-1.5 pb-3 border-b border-[#EAD2D6]/60 dark:border-[#614F66]/75">
            <span className="text-xs text-[#615165] dark:text-[#DDD0D9] mr-1">
              Suasana:
            </span>
            {MOOD_OPTIONS.map((opt) => {
              const active = freeMood === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFreeMood(active ? '' : opt.id)}
                  className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242] border-transparent font-semibold'
                      : 'bg-[#FAF1F2] dark:bg-[#3F3242] border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="max-w-prose space-y-5">
            <input
              type="text"
              maxLength={160}
              value={freeTitle}
              onChange={(e) => setFreeTitle(e.target.value)}
              placeholder="Judul atau penanda hari ini (opsional)..."
              className="w-full bg-transparent font-display text-2xl sm:text-3xl font-semibold text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none"
            />

            <textarea
              rows={14}
              maxLength={100000}
              value={freeContent}
              onChange={(e) => setFreeContent(e.target.value)}
              placeholder="Tulis apa saja yang ingin kamu lepaskan hari ini—tanpa urutan pertanyaan, tanpa aturan, sepenuhnya milikmu..."
              className="w-full bg-transparent text-base sm:text-[17px] leading-[1.85] text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none resize-y min-h-[320px]"
            />
          </div>

          {freeContent.trim().length > 0 && (
            <div className="pt-4 border-t border-[#EAD2D6]/85 dark:border-[#614F66] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
                Ingin memetik benih cerita dari curahan ini?
              </p>
              <button
                type="button"
                disabled={loadingSeeds}
                onClick={() => void handleConvertToStorySeeds()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-60"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>{loadingSeeds ? 'Merangkai bahan...' : 'Rangkai jadi bahan cerita'}</span>
              </button>
            </div>
          )}

          {seedsError && (
            <p className="text-sm text-[#B0413E] dark:text-[#E89B8D]">{seedsError}</p>
          )}

          {seeds.length > 0 && (
            <SeedCardsSection
              seeds={seeds}
              savingSeedIdx={savingSeedIdx}
              onChangeSeed={(idx, updated) =>
                setSeeds((prev) => prev.map((s, i) => (i === idx ? updated : s)))
              }
              onSave={(idx) => void handleSaveSeedToIdeaBank(idx, freeEntryId || '')}
            />
          )}
        </section>
      ) : aiConsent === 'unset' ? (
        /* First-time Privacy Consent Gate for Guided Pertanyaan mode */
        <section className="rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-4 sm:p-8 space-y-5 shadow-xs min-w-0">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#FBE8EB] dark:bg-[#4D3947] text-[#8E3E4B] dark:text-[#FDADB3] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="space-y-2 max-w-prose">
              <h2 className="font-display text-2xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                Sebelum mulai Kulik Harimu, pilih kenyamanan privasimu
              </h2>
              <p className="text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                Jurnalmu bersifat pribadi. Jika kamu menyalakan pertanyaan lanjutan otomatis, teks
                jawabanmu pada sesi ini akan dikirim ke layanan pembuat pertanyaan melalui server
                untuk menyusun maksimal 2 pertanyaan lanjutan dan bahan cerita.
              </p>
              <p className="text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                Kamu juga bebas memakai <strong>Mode Tulis Mandiri</strong> sepenuhnya tanpa
                mengirim teks jurnal ke server, atau langsung membuka mode{' '}
                <strong>Kertas Kosong</strong>.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-[#EAD2D6]/70 dark:border-[#614F66] flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => void onUpdateAiConsent('granted')}
              className="min-h-[48px] px-5 py-3 rounded-2xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Compass className="w-4 h-4" />
              <span>Aktifkan Pertanyaan Lanjutan</span>
            </button>
            <button
              type="button"
              onClick={() => void onUpdateAiConsent('declined')}
              className="min-h-[48px] px-5 py-3 rounded-2xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-sm font-semibold text-[#3F3242] dark:text-[#F9F2F4] transition-colors"
            >
              Gunakan Mode Tulis Mandiri
            </button>
          </div>
        </section>
      ) : (
        /* ---------- MODE PERTANYAAN (KULIK HARIMU GAME FLOW) ---------- */
        <div className="space-y-5">
          {completed ? (
            /* ---------- SESSION SUMMARY & STORY SEEDS ---------- */
            <section className="rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-4 sm:p-9 space-y-6 shadow-xs min-w-0">
              <div className="space-y-2 max-w-prose">
                <p className="text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                  Selesai · Tersimpan di Arsip Jurnal
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                  Terima kasih sudah meluangkan waktu hari ini.
                </h2>
                <p className="text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                  Catatanmu sudah aman di arsip pribadi. Kalau kamu mau, rangkai refleksi tadi
                  menjadi bahan awal cerita untuk disimpan ke halaman Ide.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-[#EAD2D6]/70 dark:border-[#614F66]">
                <button
                  type="button"
                  disabled={loadingSeeds}
                  onClick={() => void handleConvertToStorySeeds()}
                  className="min-h-[48px] px-6 py-3 rounded-2xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  <Compass className="w-4 h-4" />
                  <span>
                    {loadingSeeds
                      ? 'Menyiapkan 3 bahan cerita...'
                      : 'Rangkai jadi bahan cerita'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={resetGame}
                  className="min-h-[48px] px-5 py-3 rounded-2xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center justify-center gap-2 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Mulai Sesi Baru</span>
                </button>
              </div>

              {seedsError && (
                <p className="text-sm text-[#B0413E] dark:text-[#E89B8D]">{seedsError}</p>
              )}

              {seeds.length > 0 && (
                <SeedCardsSection
                  seeds={seeds}
                  savingSeedIdx={savingSeedIdx}
                  onChangeSeed={(idx, updated) =>
                    setSeeds((prev) => prev.map((s, i) => (i === idx ? updated : s)))
                  }
                  onSave={(idx) =>
                    void handleSaveSeedToIdeaBank(idx, sessionId || '')
                  }
                />
              )}
            </section>
          ) : (
            /* ---------- PLAYABLE QUESTION CARD ---------- */
            <section className="rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-4 sm:p-9 space-y-6 shadow-xs min-w-0">
              {/* Progress */}
              <div className="space-y-2.5 pb-3 border-b border-[#EAD2D6]/65 dark:border-[#614F66]/75">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                  <span className="font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                    {currentCard.kicker}
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateAiConsent(aiEnabled ? 'declined' : 'granted')
                      }
                      className={`text-[11px] font-medium underline underline-offset-2 whitespace-nowrap ${
                        aiEnabled
                          ? 'text-[#8E3E4B] dark:text-[#FDADB3]'
                          : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
                      }`}
                    >
                      {aiEnabled ? 'Pertanyaan lanjutan: Aktif' : 'Mode tulis mandiri'}
                    </button>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-nums whitespace-nowrap">
                      Kartu {stepIndex + 1} dari {cards.length}
                    </span>
                  </div>
                </div>
                <progress
                  value={Math.round(((stepIndex + 1) / cards.length) * 100)}
                  max={100}
                  aria-label="Progres kartu jurnal"
                  className="calm-progress w-full h-1.5 block"
                />
              </div>

              {loadingFollowups ? (
                <div className="py-12 text-center space-y-3">
                  <Compass className="w-6 h-6 text-[#8E3E4B] dark:text-[#FDADB3] mx-auto" />
                  <p className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                    Membaca ceritamu sebentar...
                  </p>
                  <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
                    Menyiapkan maksimal 2 pertanyaan lanjutan yang relevan.
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-2 max-w-prose">
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold leading-snug text-balance text-[#3F3242] dark:text-[#F9F2F4]">
                      {currentCard.title}
                    </h2>
                    <p className="text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                      {currentCard.helper}
                    </p>
                  </div>

                  {followupNotice && (
                    <p className="text-xs text-[#8E3E4B] dark:text-[#FDADB3]">
                      {followupNotice}
                    </p>
                  )}

                  {/* Card Input Body */}
                  {currentCard.id === 'mood' ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {MOOD_OPTIONS.map((opt) => {
                        const Icon = MOOD_ICONS[opt.iconName] || Sun;
                        const active = mood === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setMood(active ? '' : opt.id)}
                            className={`min-h-[84px] p-3.5 rounded-2xl border flex flex-col items-center justify-center gap-2 transition-colors ${
                              active
                                ? 'bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242] border-transparent font-semibold'
                                : 'bg-[#FAF1F2] dark:bg-[#3F3242] border-[#EAD2D6] dark:border-[#614F66] hover:border-[#FDADB3] dark:hover:border-[#FDADB3] text-[#3F3242] dark:text-[#F9F2F4]'
                            }`}
                          >
                            <Icon className="w-5 h-5" />
                            <span className="text-sm font-medium">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <textarea
                      rows={5}
                      value={
                        currentCard.id === 'moment'
                          ? moment
                          : currentCard.id === 'whyFelt'
                            ? whyFelt
                            : currentCard.id === 'followup_0'
                              ? followupAnswers[0] || ''
                              : currentCard.id === 'followup_1'
                                ? followupAnswers[1] || ''
                                : currentCard.id === 'sensoryDetails'
                                  ? sensoryDetails
                                  : currentCard.id === 'wantOrFear'
                                    ? wantOrFear
                                    : currentCard.id === 'gratitude'
                                      ? gratitude
                                      : nextScene
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (currentCard.id === 'moment') setMoment(val);
                        else if (currentCard.id === 'whyFelt') setWhyFelt(val);
                        else if (currentCard.id === 'followup_0')
                          setFollowupAnswers((p) => [val, p[1] || '']);
                        else if (currentCard.id === 'followup_1')
                          setFollowupAnswers((p) => [p[0] || '', val]);
                        else if (currentCard.id === 'sensoryDetails') setSensoryDetails(val);
                        else if (currentCard.id === 'wantOrFear') setWantOrFear(val);
                        else if (currentCard.id === 'gratitude') setGratitude(val);
                        else if (currentCard.id === 'nextScene') setNextScene(val);
                      }}
                      placeholder="Tulis sebebasmu di sini... atau tekan Lewati jika ingin melangkah ke kartu berikutnya."
                      className="w-full p-4 rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-base leading-[1.75] text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/55 dark:focus:ring-[#FDADB3]/45"
                    />
                  )}

                  {/* Card Actions */}
                  <div className="pt-3 border-t border-[#EAD2D6]/65 dark:border-[#614F66]/75 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {stepIndex > 0 && (
                        <button
                          type="button"
                          onClick={handlePrevCard}
                          className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-1.5"
                        >
                          <ArrowLeft className="w-4 h-4" />
                          <span>Kembali</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={savingJournal}
                        onClick={() => void handleNextCard(true)}
                        className="min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-medium text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center gap-1.5"
                      >
                        <SkipForward className="w-4 h-4" />
                        <span>Lewati</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={savingJournal}
                      onClick={() => void handleNextCard(false)}
                      className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-2xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                    >
                      <span>
                        {savingJournal
                          ? 'Menyimpan...'
                          : stepIndex >= cards.length - 1
                            ? 'Selesai & Simpan Jurnal'
                            : 'Lanjut'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus catatan jurnal ini?"
        description="Entri jurnal pribadi ini akan dihapus permanen."
        confirmLabel="Hapus Jurnal"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

const SeedCardsSection: React.FC<{
  seeds: StorySeedSuggestion[];
  savingSeedIdx: number | null;
  onChangeSeed: (idx: number, updated: StorySeedSuggestion) => void;
  onSave: (idx: number) => void;
}> = ({ seeds, savingSeedIdx, onChangeSeed, onSave }) => {
  return (
    <div className="space-y-4 pt-6 border-t border-[#EAD2D6] dark:border-[#614F66]">
      <div className="space-y-1">
        <h3 className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
          Pilih bahan cerita untuk disimpan ke Ide
        </h3>
        <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
          Kamu bisa menyunting judul atau catatannya dulu, lalu pilih mana saja yang ingin kamu
          simpan.
        </p>
      </div>

      <div className="space-y-4">
        {seeds.map((seed, idx) => (
          <div
            key={seed.kind}
            className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#FDADB3]/70 dark:border-[#FDADB3]/55 p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EAD2D6]/70 dark:border-[#614F66]">
              <span className="text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                {seed.label}
              </span>
              <button
                type="button"
                disabled={seed.saved || savingSeedIdx === idx}
                onClick={() => onSave(idx)}
                className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  seed.saved
                    ? 'bg-[#FBE8EB] dark:bg-[#4D3947] text-[#8E3E4B] dark:text-[#FDADB3]'
                    : 'bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] dark:text-[#3F3242] text-[#FAF1F2]'
                }`}
              >
                {seed.saved ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Tersimpan di Ide</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {savingSeedIdx === idx ? 'Menyimpan...' : 'Simpan ke Ide'}
                    </span>
                  </>
                )}
              </button>
            </div>

            <input
              type="text"
              disabled={seed.saved}
              value={seed.title}
              onChange={(e) =>
                onChangeSeed(idx, { ...seed, title: e.target.value })
              }
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-sm font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
            />
            <textarea
              rows={3}
              disabled={seed.saved}
              value={seed.notes}
              onChange={(e) =>
                onChangeSeed(idx, { ...seed, notes: e.target.value })
              }
              className="w-full p-3 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-xs sm:text-sm leading-relaxed text-[#3F3242] dark:text-[#F9F2F4]"
            />
            {seed.tags.length > 0 && (
              <p className="text-xs text-[#8E3E4B] dark:text-[#FDADB3]">
                {seed.tags.map((t) => `#${t}`).join('  ')}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
