import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  BookmarkPlus,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Download,
  FolderPlus,
  GitCompare,
  History,
  LayoutTemplate,
  Lightbulb,
  Link2,
  MessageSquareText,
  PenLine,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  StickyNote,
  Target,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { BUILT_IN_TEMPLATES, buildQuickTemplateDraft } from '../data/builtInTemplates';
import { pickIdeaRecommendations } from '../data/ideaPrompts';
import type {
  AiConsent,
  BuiltInTemplate,
  CharacterCard,
  CustomTemplate,
  EditorFontKey,
  EditorFontSize,
  Genre,
  IdeaRecommendation,
  IdeaStatus,
  ProjectItem,
  ProjectKind,
  ReaderFeedbackItem,
  SaveState,
  SharedLink,
  StoryArcBeat,
  WritingItem,
  WritingVersion,
} from '../types';
import {
  createProject,
  createWriting,
  createWritingVersion,
  deleteWriting,
  listWritingVersions,
  updateWriting,
} from '../services/firestoreService';
import { fetchWritingPrompts } from '../services/geminiClient';
import {
  PROJECT_KIND_LABELS,
  STATUS_LABELS,
  buildCalmExcerpt,
  countWords,
  formatIndonesianDate,
  formatIndonesianTime,
  getDeadlineNotice,
  getGenreLabel,
  getProjectKindLabel,
  getStatusLabel,
  getTemplateGenreLabel,
} from '../utils/formatters';
import { type ExportFormat, exportSingleWriting } from '../utils/exportUtils';
import {
  hasTemplateSections,
  richHtmlHasVisibleContent,
  richHtmlToPlainText,
  sanitizeRichHtml,
} from '../utils/richText';
import { computeTextDiff } from '../utils/textDiff';
import { CharacterCardsPanel } from './CharacterCardsPanel';
import { ConfirmDialog } from './ConfirmDialog';
import { ModalPortal } from './ModalPortal';
import { ProjectWorkspaceView } from './ProjectWorkspaceView';
import { ReaderFeedbackPanel } from './ReaderFeedbackPanel';
import { RichContentViewer } from './RichContentViewer';
import { RichTextEditor } from './RichTextEditor';
import { ShareLinkModal } from './ShareLinkModal';

interface WritingsViewProps {
  uid: string;
  displayName: string;
  writings: WritingItem[];
  projects: ProjectItem[];
  customTemplates: CustomTemplate[];
  sharedLinks: SharedLink[];
  readerFeedback: ReaderFeedbackItem[];
  activeWritingId: string | null;
  activeProjectId: string | null;
  projectCharacters: CharacterCard[];
  projectStoryArcs: StoryArcBeat[];
  aiConsent: AiConsent;
  onSelectWriting: (writingId: string | null) => void;
  onSelectProject: (projectId: string | null) => void;
  onUpdateAiConsent: (consent: AiConsent) => Promise<void>;
  onPreviewShare: (shareId: string) => void;
}

const STATUS_OPTIONS: IdeaStatus[] = [
  'benih',
  'dikembangkan',
  'draf',
  'editor',
  'selesai',
];
const PROJECT_KINDS: ProjectKind[] = [
  'novel',
  'antologi',
  'seri',
  'cerpen',
  'puisi',
  'artikel',
];

const EXPORT_FORMATS: Array<{ id: ExportFormat; label: string; desc: string }> = [
  { id: 'docx', label: 'Word (.docx)', desc: 'Dokumen siap sunting & format utuh' },
  { id: 'pdf', label: 'PDF (.pdf)', desc: 'Tata letak cetak profesional' },
  { id: 'html', label: 'HTML (.html)', desc: 'Halaman dokumen siap cetak' },
  { id: 'md', label: 'Markdown (.md)', desc: 'Heading # untuk web' },
  { id: 'txt', label: 'Teks Polos (.txt)', desc: 'Teks ringan universal' },
];

const SESSION_TARGET_STORAGE_KEY = 'ruang-cerita-session-word-target';

function escapePlainHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const WritingsView: React.FC<WritingsViewProps> = ({
  uid,
  displayName,
  writings,
  projects,
  customTemplates,
  sharedLinks,
  readerFeedback,
  activeWritingId,
  activeProjectId,
  projectCharacters,
  projectStoryArcs,
  aiConsent,
  onSelectWriting,
  onSelectProject,
  onUpdateAiConsent,
  onPreviewShare,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [viewScope, setViewScope] = useState<'semua' | 'proyek' | 'draf'>('semua');
  const [creating, setCreating] = useState(false);

  // Template picker & empty-draft starter state
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [creatingFromTemplateId, setCreatingFromTemplateId] = useState<string | null>(null);
  const [editorStarterOpen, setEditorStarterOpen] = useState(false);
  const [editorTemplateModalOpen, setEditorTemplateModalOpen] = useState(false);
  const [pendingTemplateTarget, setPendingTemplateTarget] = useState<
    BuiltInTemplate | CustomTemplate | null
  >(null);
  const [applyingTemplate, setApplyingTemplate] = useState(false);
  const [editorIdeaPicks, setEditorIdeaPicks] = useState<IdeaRecommendation[]>(() =>
    pickIdeaRecommendations([], 2)
  );

  // Create Project Modal state
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [projTitle, setProjTitle] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projKind, setProjKind] = useState<ProjectKind>('novel');
  const [projStatus, setProjStatus] = useState<IdeaStatus>('draf');
  const [projDeadline, setProjDeadline] = useState('');
  const [creatingProject, setCreatingProject] = useState(false);
  const [projectFormError, setProjectFormError] = useState<string | null>(null);

  const activeWriting = useMemo(
    () => writings.find((w) => w.id === activeWritingId) || null,
    [writings, activeWritingId]
  );

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId]
  );

  const editorParentProject = useMemo(() => {
    if (!activeWriting?.projectId) return null;
    return projects.find((p) => p.id === activeWriting.projectId) || null;
  }, [activeWriting, projects]);

  const editorProjectChapters = useMemo(() => {
    if (!editorParentProject) return [];
    return writings
      .filter((w) => w.projectId === editorParentProject.id)
      .sort((a, b) =>
        a.chapterOrder !== b.chapterOrder
          ? a.chapterOrder - b.chapterOrder
          : a.createdAtMs - b.createdAtMs
      );
  }, [writings, editorParentProject]);

  // Editor state
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [notes, setNotes] = useState('');
  const [genre, setGenre] = useState<Genre>('cerpen');
  const [templateName, setTemplateName] = useState('');
  const [status, setStatus] = useState<IdeaStatus>('draf');
  const [chapterDeadline, setChapterDeadline] = useState('');
  const [editorFont, setEditorFont] = useState<EditorFontKey>('sans');
  const [editorFontSize, setEditorFontSize] = useState<EditorFontSize>(16);
  const [switchingChapter, setSwitchingChapter] = useState(false);
  const [restoreNonce, setRestoreNonce] = useState(0);
  const [editorSessionNonce, setEditorSessionNonce] = useState(0);
  const [hydratedWritingId, setHydratedWritingId] = useState<string>('');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [lastSavedMs, setLastSavedMs] = useState<number>(0);

  // Optional flexible session word target
  const [sessionTarget, setSessionTarget] = useState<number>(() => {
    const raw = window.localStorage.getItem(SESSION_TARGET_STORAGE_KEY);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  });
  const [sessionBaselineWords, setSessionBaselineWords] = useState<number>(0);
  const [targetMenuOpen, setTargetMenuOpen] = useState(false);
  const [customTargetInput, setCustomTargetInput] = useState('');

  // Export & Share modals
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const titleTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const notesTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  // Side/Bottom Panels
  const [showNotesPanel, setShowNotesPanel] = useState(true);
  const [panelTab, setPanelTab] = useState<'catatan' | 'karakter' | 'masukan'>('catatan');

  // Version History & Diff View
  const [showVersions, setShowVersions] = useState(false);
  const [versions, setVersions] = useState<WritingVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [savingVersion, setSavingVersion] = useState(false);
  const [previewVersion, setPreviewVersion] = useState<WritingVersion | null>(null);
  const [diffMode, setDiffMode] = useState(false);
  const [diffBaseId, setDiffBaseId] = useState<string>('');
  const [diffTargetId, setDiffTargetId] = useState<string>('__current__');
  const [restoreTarget, setRestoreTarget] = useState<WritingVersion | null>(null);

  // Copy & delete
  const [copied, setCopied] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<WritingItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Optional AI prompts
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showAiConsentPrompt, setShowAiConsentPrompt] = useState(false);

  // Track last persisted snapshot to avoid no-op autosaves
  const persistedRef = useRef({
    id: '',
    title: '',
    content: '',
    notes: '',
    genre: 'cerpen' as Genre,
    templateName: '',
    status: 'draf' as IdeaStatus,
    deadline: '',
    editorFont: 'sans' as EditorFontKey,
    editorFontSize: 16 as EditorFontSize,
  });
  const lastVersionWordsRef = useRef(0);
  const latestDraftRef = useRef({
    uid,
    activeWritingId,
    title,
    content,
    notes,
    genre,
    templateName,
    status,
    chapterDeadline,
    editorFont,
    editorFontSize,
    hasParentProject: Boolean(editorParentProject),
  });
  latestDraftRef.current = {
    uid,
    activeWritingId,
    title,
    content,
    notes,
    genre,
    templateName,
    status,
    chapterDeadline,
    editorFont,
    editorFontSize,
    hasParentProject: Boolean(editorParentProject),
  };

  // Flush any pending unsaved changes on tab-switch unmount or pagehide
  useEffect(() => {
    const flushPendingOnLeave = () => {
      const d = latestDraftRef.current;
      if (!d.activeWritingId || persistedRef.current.id !== d.activeWritingId) return;
      const dirty =
        d.title !== persistedRef.current.title ||
        d.content !== persistedRef.current.content ||
        d.notes !== persistedRef.current.notes ||
        d.genre !== persistedRef.current.genre ||
        d.templateName !== persistedRef.current.templateName ||
        d.status !== persistedRef.current.status ||
        d.chapterDeadline !== persistedRef.current.deadline ||
        d.editorFont !== persistedRef.current.editorFont ||
        d.editorFontSize !== persistedRef.current.editorFontSize;
      if (!dirty) return;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      persistedRef.current = {
        id: d.activeWritingId,
        title: d.title,
        content: d.content,
        notes: d.notes,
        genre: d.genre,
        templateName: d.templateName,
        status: d.status,
        deadline: d.chapterDeadline,
        editorFont: d.editorFont,
        editorFontSize: d.editorFontSize,
      };
      void updateWriting(d.uid, d.activeWritingId, {
        title: d.title,
        content: d.content,
        notes: d.notes,
        genre: d.genre,
        templateName: d.templateName,
        status: d.status,
        editorFont: d.editorFont,
        editorFontSize: d.editorFontSize,
        ...(d.hasParentProject ? { deadline: d.chapterDeadline } : {}),
      });
    };

    window.addEventListener('pagehide', flushPendingOnLeave);
    return () => {
      window.removeEventListener('pagehide', flushPendingOnLeave);
      flushPendingOnLeave();
    };
  }, []);

  // Close export popover on outside click (desktop)
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    }
    if (exportMenuOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [exportMenuOpen]);

  // Ensure opening a draft or chapter starts cleanly at the top
  useEffect(() => {
    if (!activeWritingId) return;
    window.scrollTo({ top: 0, behavior: 'auto' });
    const rafId = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'auto' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeWritingId]);

  // Keep manuscript title textarea snug to wrapped lines across mobile & desktop widths
  useEffect(() => {
    const syncTitleHeight = () => {
      const el = titleTextareaRef.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    syncTitleHeight();
    const rafId = window.requestAnimationFrame(syncTitleHeight);
    window.addEventListener('resize', syncTitleHeight);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncTitleHeight);
    };
  }, [title, hydratedWritingId]);

  // Sync editor state when activeWritingId changes
  useEffect(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (!activeWriting) {
      persistedRef.current.id = '';
      setHydratedWritingId('');
      setTitle('');
      setContent('');
      setNotes('');
      setGenre('cerpen');
      setTemplateName('');
      setStatus('draf');
      setChapterDeadline('');
      setEditorFont('sans');
      setEditorFontSize(16);
      setEditorStarterOpen(false);
      setEditorTemplateModalOpen(false);
      setPendingTemplateTarget(null);
      return;
    }
    if (persistedRef.current.id !== activeWriting.id) {
      const initialWords = countWords(activeWriting.content);
      const nextFont = activeWriting.editorFont || 'sans';
      const nextFontSize = activeWriting.editorFontSize || 16;
      const nextTemplateName = activeWriting.templateName || '';
      setTitle(activeWriting.title);
      setContent(activeWriting.content);
      setNotes(activeWriting.notes);
      setGenre(activeWriting.genre);
      setTemplateName(nextTemplateName);
      setStatus(activeWriting.status);
      setChapterDeadline(activeWriting.deadline || '');
      setEditorFont(nextFont);
      setEditorFontSize(nextFontSize);
      setSaveState('saved');
      setLastSavedMs(activeWriting.updatedAtMs);
      setAiSuggestions([]);
      setAiError(null);
      setShowVersions(false);
      setPreviewVersion(null);
      setDiffMode(false);
      setEditorStarterOpen(false);
      setEditorTemplateModalOpen(false);
      setPendingTemplateTarget(null);
      setSessionBaselineWords(initialWords);
      if (!activeWriting.projectId && panelTab === 'karakter') {
        setPanelTab('catatan');
      }
      persistedRef.current = {
        id: activeWriting.id,
        title: activeWriting.title,
        content: activeWriting.content,
        notes: activeWriting.notes,
        genre: activeWriting.genre,
        templateName: nextTemplateName,
        status: activeWriting.status,
        deadline: activeWriting.deadline || '',
        editorFont: nextFont,
        editorFontSize: nextFontSize,
      };
      lastVersionWordsRef.current = initialWords;
      setHydratedWritingId(activeWriting.id);
    }
  }, [activeWriting]);

  // Debounced autosave
  useEffect(() => {
    if (!activeWritingId || persistedRef.current.id !== activeWritingId) return;

    const changed =
      title !== persistedRef.current.title ||
      content !== persistedRef.current.content ||
      notes !== persistedRef.current.notes ||
      genre !== persistedRef.current.genre ||
      templateName !== persistedRef.current.templateName ||
      status !== persistedRef.current.status ||
      chapterDeadline !== persistedRef.current.deadline ||
      editorFont !== persistedRef.current.editorFont ||
      editorFontSize !== persistedRef.current.editorFontSize;

    if (!changed) return;

    setSaveState('saving');
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const targetId = activeWritingId;
    saveTimerRef.current = window.setTimeout(async () => {
      saveTimerRef.current = null;
      if (persistedRef.current.id !== targetId) return;
      try {
        await updateWriting(uid, targetId, {
          title,
          content,
          notes,
          genre,
          templateName,
          status,
          editorFont,
          editorFontSize,
          ...(editorParentProject ? { deadline: chapterDeadline } : {}),
        });
        persistedRef.current = {
          id: targetId,
          title,
          content,
          notes,
          genre,
          templateName,
          status,
          deadline: chapterDeadline,
          editorFont,
          editorFontSize,
        };
        setSaveState('saved');
        setLastSavedMs(Date.now());

        const currentWords = countWords(content);
        if (Math.abs(currentWords - lastVersionWordsRef.current) >= 60 && currentWords > 0) {
          lastVersionWordsRef.current = currentWords;
          void createWritingVersion(uid, targetId, {
            title,
            content,
            notes,
            label: `Otomatis · ${currentWords} kata`,
            editorFont,
            editorFontSize,
          });
        }
      } catch {
        setSaveState('error');
      }
    }, 1100);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [
    uid,
    activeWritingId,
    title,
    content,
    notes,
    genre,
    templateName,
    status,
    chapterDeadline,
    editorFont,
    editorFontSize,
    editorParentProject,
  ]);

  async function retrySaveNow() {
    if (!activeWritingId) return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setSaveState('saving');
    try {
      await updateWriting(uid, activeWritingId, {
        title,
        content,
        notes,
        genre,
        templateName,
        status,
        editorFont,
        editorFontSize,
        ...(editorParentProject ? { deadline: chapterDeadline } : {}),
      });
      persistedRef.current = {
        id: activeWritingId,
        title,
        content,
        notes,
        genre,
        templateName,
        status,
        deadline: chapterDeadline,
        editorFont,
        editorFontSize,
      };
      setSaveState('saved');
      setLastSavedMs(Date.now());
    } catch {
      setSaveState('error');
    }
  }

  async function flushUnsavedIfAny() {
    const hasUnsaved =
      activeWritingId &&
      persistedRef.current.id === activeWritingId &&
      (title !== persistedRef.current.title ||
        content !== persistedRef.current.content ||
        notes !== persistedRef.current.notes ||
        genre !== persistedRef.current.genre ||
        templateName !== persistedRef.current.templateName ||
        status !== persistedRef.current.status ||
        chapterDeadline !== persistedRef.current.deadline ||
        editorFont !== persistedRef.current.editorFont ||
        editorFontSize !== persistedRef.current.editorFontSize);

    if (hasUnsaved) {
      await retrySaveNow();
    }
  }

  async function handleExitEditor() {
    await flushUnsavedIfAny();
    if (editorParentProject) {
      onSelectProject(editorParentProject.id);
    }
    onSelectWriting(null);
  }

  async function handleSwitchChapter(targetWritingId: string) {
    if (!targetWritingId || targetWritingId === activeWritingId || switchingChapter) return;
    setSwitchingChapter(true);
    try {
      await flushUnsavedIfAny();
      setShowVersions(false);
      setPreviewVersion(null);
      setDiffMode(false);
      onSelectWriting(targetWritingId);

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
    } finally {
      setSwitchingChapter(false);
    }
  }

  function applySessionTarget(targetValue: number) {
    const clean = Math.max(0, Math.min(50000, Math.floor(targetValue)));
    setSessionTarget(clean);
    if (clean > 0) {
      window.localStorage.setItem(SESSION_TARGET_STORAGE_KEY, String(clean));
    } else {
      window.localStorage.removeItem(SESSION_TARGET_STORAGE_KEY);
    }
    setCustomTargetInput(clean > 0 ? String(clean) : '');
    setTargetMenuOpen(false);
  }

  async function handleCreateBlank() {
    setCreating(true);
    try {
      await flushUnsavedIfAny();
      const id = await createWriting(uid, {
        title: '',
        content: '',
        notes: '',
        genre: 'cerpen',
        status: 'draf',
        templateName: '',
        editorFont: 'sans',
        editorFontSize: 16,
      });
      setShowVersions(false);
      setPreviewVersion(null);
      setDiffMode(false);
      setEditorStarterOpen(false);
      setEditorTemplateModalOpen(false);
      setPendingTemplateTarget(null);
      setEditorSessionNonce((n) => n + 1);
      onSelectWriting(id);
    } finally {
      setCreating(false);
    }
  }

  async function handleCreateFromTemplate(tpl: BuiltInTemplate | CustomTemplate) {
    setCreatingFromTemplateId(tpl.id);
    try {
      await flushUnsavedIfAny();
      const payload = buildQuickTemplateDraft(tpl);
      const id = await createWriting(uid, {
        title: payload.title,
        content: payload.content,
        notes: payload.notes,
        genre: payload.genre,
        status: 'draf',
        templateName: payload.templateName,
        editorFont: 'sans',
        editorFontSize: 16,
      });
      setTemplateModalOpen(false);
      setShowVersions(false);
      setPreviewVersion(null);
      setDiffMode(false);
      setEditorStarterOpen(false);
      setEditorTemplateModalOpen(false);
      setPendingTemplateTarget(null);
      setEditorSessionNonce((n) => n + 1);
      onSelectWriting(id);
    } finally {
      setCreatingFromTemplateId(null);
    }
  }

  async function applyTemplateToEditor(tpl: BuiltInTemplate | CustomTemplate) {
    const targetId = activeWritingId;
    if (!targetId) return;

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    const payload = buildQuickTemplateDraft(tpl);
    const nextGenre: Genre = editorParentProject ? genre : payload.genre;
    const nextTemplateName = payload.templateName;
    const nextFont: EditorFontKey = 'sans';
    const nextFontSize: EditorFontSize = 16;

    setApplyingTemplate(true);
    setTitle(payload.title);
    setContent(payload.content);
    setNotes(payload.notes);
    setGenre(nextGenre);
    setTemplateName(nextTemplateName);
    setEditorFont(nextFont);
    setEditorFontSize(nextFontSize);
    setEditorStarterOpen(false);
    setEditorTemplateModalOpen(false);
    setPendingTemplateTarget(null);
    setSaveState('saving');

    const tplWords = countWords(payload.content);
    setSessionBaselineWords(tplWords);
    lastVersionWordsRef.current = tplWords;
    setHydratedWritingId(targetId);
    setEditorSessionNonce((n) => n + 1);
    window.scrollTo({ top: 0, behavior: 'auto' });

    try {
      await updateWriting(uid, targetId, {
        title: payload.title,
        content: payload.content,
        notes: payload.notes,
        genre: nextGenre,
        templateName: nextTemplateName,
        status,
        editorFont: nextFont,
        editorFontSize: nextFontSize,
        ...(editorParentProject ? { deadline: chapterDeadline } : {}),
      });
      if (persistedRef.current.id === targetId || activeWritingId === targetId) {
        persistedRef.current = {
          id: targetId,
          title: payload.title,
          content: payload.content,
          notes: payload.notes,
          genre: nextGenre,
          templateName: nextTemplateName,
          status,
          deadline: chapterDeadline,
          editorFont: nextFont,
          editorFontSize: nextFontSize,
        };
      }
      setSaveState('saved');
      setLastSavedMs(Date.now());
    } catch {
      setSaveState('error');
    } finally {
      setApplyingTemplate(false);
    }
  }

  function handleRequestApplyTemplate(tpl: BuiltInTemplate | CustomTemplate) {
    const hasExistingContent =
      richHtmlHasVisibleContent(content) ||
      hasTemplateSections(content) ||
      title.trim().length > 0;
    if (hasExistingContent) {
      setEditorTemplateModalOpen(false);
      setPendingTemplateTarget(tpl);
      return;
    }
    void applyTemplateToEditor(tpl);
  }

  function handleApplyIdeaToBlankEditor(idea: IdeaRecommendation) {
    const nextContent = sanitizeRichHtml(`<p>${escapePlainHtml(idea.openingLine)}</p>`);
    if (!title.trim()) {
      setTitle(idea.title);
    }
    setContent(nextContent);
    const ideaNote = `Pemantik ide (${idea.category}):\n${idea.prompt}`;
    setNotes((prev) => (prev.trim() ? `${prev.trim()}\n\n${ideaNote}` : ideaNote));
    if (!editorParentProject) {
      setGenre(idea.genre);
    }
    setTemplateName('');
    lastVersionWordsRef.current = countWords(nextContent);
    setEditorSessionNonce((n) => n + 1);
    setEditorStarterOpen(false);
  }

  async function handleCreateProjectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!projTitle.trim()) {
      setProjectFormError('Judul proyek wajib diisi.');
      return;
    }
    setCreatingProject(true);
    setProjectFormError(null);
    try {
      const id = await createProject(uid, {
        title: projTitle,
        description: projDesc,
        kind: projKind,
        status: projStatus,
        deadline: projDeadline,
      });
      setProjectModalOpen(false);
      onSelectProject(id);
    } catch (err) {
      setProjectFormError(err instanceof Error ? err.message : 'Gagal membuat proyek.');
    } finally {
      setCreatingProject(false);
    }
  }

  async function openVersionHistory() {
    if (!activeWritingId) return;
    setShowVersions(true);
    setPreviewVersion(null);
    setDiffMode(false);
    setLoadingVersions(true);
    try {
      const list = await listWritingVersions(uid, activeWritingId);
      setVersions(list);
    } finally {
      setLoadingVersions(false);
    }
  }

  async function handleSaveManualVersion() {
    if (!activeWritingId) return;
    setSavingVersion(true);
    try {
      await createWritingVersion(uid, activeWritingId, {
        title,
        content,
        notes,
        label: `Disimpan manual · ${formatIndonesianTime(Date.now())}`,
        editorFont,
        editorFontSize,
      });
      const list = await listWritingVersions(uid, activeWritingId);
      setVersions(list);
    } finally {
      setSavingVersion(false);
    }
  }

  async function handleConfirmRestore() {
    if (!restoreTarget || !activeWritingId) return;
    setTitle(restoreTarget.title);
    setContent(restoreTarget.content);
    setNotes(restoreTarget.notes);
    setEditorFont(restoreTarget.editorFont || 'sans');
    setEditorFontSize(restoreTarget.editorFontSize || 16);
    lastVersionWordsRef.current = countWords(restoreTarget.content);
    setRestoreNonce((n) => n + 1);
    setEditorSessionNonce((n) => n + 1);
    setRestoreTarget(null);
    setPreviewVersion(null);
    setDiffMode(false);
    setShowVersions(false);
  }

  async function handleExportFormat(format: ExportFormat) {
    setExportingFormat(format);
    setExportMenuOpen(false);
    try {
      const subtitle = editorParentProject ? editorParentProject.title : undefined;
      const metaParts = [
        getStatusLabel(status),
        `${countWords(content)} kata`,
      ];
      await exportSingleWriting(format, {
        title,
        content,
        subtitle,
        metaLine: metaParts.join(' · '),
        defaultFont: editorFont,
        defaultFontSize: editorFontSize,
      });
    } finally {
      setExportingFormat(null);
    }
  }

  async function handleCopyText() {
    const cleanTitle = title.trim();
    const plainBody = richHtmlToPlainText(content, { includeSectionLabels: true });
    const fullText = cleanTitle ? `${cleanTitle}\n\n${plainBody}` : plainBody;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteWriting(uid, deleteTarget.id);
      if (activeWritingId === deleteTarget.id) {
        onSelectWriting(null);
      }
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  async function handleRequestAiPrompts(forceConsent = false) {
    if (!forceConsent && aiConsent !== 'granted') {
      setShowAiConsentPrompt(true);
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const suggestions = await fetchWritingPrompts({
        title,
        genre: activeWriting ? getGenreLabel(activeWriting.genre) : 'Draf bebas',
        excerpt: richHtmlToPlainText(content).slice(-4000),
        notes,
      });
      setAiSuggestions(suggestions);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Gagal meminta saran.');
    } finally {
      setAiLoading(false);
    }
  }

  // Diff computation for Riwayat Versi
  const diffBaseVersion = useMemo(
    () => versions.find((v) => v.id === diffBaseId) || versions[0] || null,
    [versions, diffBaseId]
  );

  const diffTargetSnapshot = useMemo(() => {
    if (diffTargetId === '__current__') {
      return {
        label: 'Draf saat ini',
        title,
        content,
      };
    }
    const found = versions.find((v) => v.id === diffTargetId);
    if (found) {
      return {
        label: found.label,
        title: found.title,
        content: found.content,
      };
    }
    return {
      label: 'Draf saat ini',
      title,
      content,
    };
  }, [diffTargetId, versions, title, content]);

  const diffComputation = useMemo(() => {
    if (!diffMode || !diffBaseVersion) return null;
    const contentDiff = computeTextDiff(
      richHtmlToPlainText(diffBaseVersion.content),
      richHtmlToPlainText(diffTargetSnapshot.content)
    );
    const titleDiff =
      diffBaseVersion.title.trim() !== diffTargetSnapshot.title.trim()
        ? computeTextDiff(
            diffBaseVersion.title || 'Tanpa Judul',
            diffTargetSnapshot.title || 'Tanpa Judul'
          )
        : null;
    return { contentDiff, titleDiff };
  }, [diffMode, diffBaseVersion, diffTargetSnapshot]);

  // Standalone drafts (project chapters live inside ProjectWorkspaceView)
  const standaloneWritings = useMemo(
    () => writings.filter((w) => !w.projectId),
    [writings]
  );

  // Precompute chapter counts and total words per project
  const projectStatsMap = useMemo(() => {
    const map = new Map<string, { count: number; words: number }>();
    writings.forEach((w) => {
      if (!w.projectId) return;
      const cur = map.get(w.projectId) || { count: 0, words: 0 };
      cur.count += 1;
      cur.words += w.wordCount || 0;
      map.set(w.projectId, cur);
    });
    return map;
  }, [writings]);

  // Calm deadline reminders on Tulisanku list
  const listReminders = useMemo(() => {
    const projectMap = new Map(projects.map((p) => [p.id, p]));
    const items: Array<{
      id: string;
      type: 'proyek' | 'bab';
      title: string;
      parentTitle?: string;
      label: string;
      kind: 'today' | 'upcoming' | 'past';
      diffDays: number;
    }> = [];

    projects.forEach((p) => {
      if (!p.deadline || p.status === 'selesai') return;
      const notice = getDeadlineNotice(p.deadline);
      if (!notice || notice.kind === 'future') return;
      items.push({
        id: p.id,
        type: 'proyek',
        title: p.title,
        label: notice.label,
        kind: notice.kind,
        diffDays: notice.diffDays,
      });
    });

    writings.forEach((w) => {
      if (!w.deadline || w.status === 'selesai') return;
      const notice = getDeadlineNotice(w.deadline);
      if (!notice || notice.kind === 'future') return;
      items.push({
        id: w.id,
        type: 'bab',
        title: w.title.trim() || 'Bab Tanpa Judul',
        parentTitle: w.projectId ? projectMap.get(w.projectId)?.title : undefined,
        label: notice.label,
        kind: notice.kind,
        diffDays: notice.diffDays,
      });
    });

    return items.sort((a, b) => a.diffDays - b.diffDays);
  }, [projects, writings]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [projects, searchQuery]);

  const filteredDrafts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return standaloneWritings.filter((w) => {
      if (!q) return true;
      return (
        w.title.toLowerCase().includes(q) ||
        richHtmlToPlainText(w.content).toLowerCase().includes(q)
      );
    });
  }, [standaloneWritings, searchQuery]);

  const plainContent = useMemo(() => richHtmlToPlainText(content), [content]);
  const liveWords = countWords(content);
  const liveChars = plainContent.length;
  const sessionWrittenWords = Math.max(0, liveWords - sessionBaselineWords);

  if (activeWritingId && !activeWriting) {
    return (
      <div className="min-h-[320px] flex flex-col items-center justify-center gap-3 rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-8 text-center">
        <p className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
          Membuka lembar tulismu...
        </p>
        <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
          Menyiapkan naskah dan struktur template dari ruang penyimpanan.
        </p>
      </div>
    );
  }

  // ---------- 1. EDITOR VIEW (Standalone or Project Chapter) ----------
  if (activeWriting) {
    const chapterIndex = editorParentProject
      ? editorProjectChapters.findIndex((c) => c.id === activeWriting.id)
      : -1;
    const prevChapter =
      chapterIndex > 0 ? editorProjectChapters[chapterIndex - 1] : null;
    const nextChapter =
      chapterIndex >= 0 && chapterIndex < editorProjectChapters.length - 1
        ? editorProjectChapters[chapterIndex + 1]
        : null;

    const writingShareLink =
      sharedLinks.find(
        (l) => l.targetType === 'writing' && l.targetId === activeWriting.id
      ) || null;

    const writingFeedbackItems = readerFeedback.filter(
      (fb) =>
        fb.targetId === activeWriting.id ||
        (editorParentProject ? fb.targetId === editorParentProject.id : false)
    );
    const unreadFeedbackCount = writingFeedbackItems.filter((fb) => !fb.isRead).length;

    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-5 min-w-0 w-full"
      >
        {/* Top Editor Bar */}
        <div className="flex flex-col gap-2.5 pb-3.5 border-b border-[#EAD2D6] dark:border-[#614F66] min-w-0">
          {/* Row 1: Kembali + Autosave + Desktop Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => void handleExitEditor()}
                className="tactile-btn min-h-[38px] sm:min-h-[40px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs sm:text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Kembali</span>
              </button>

              {/* Autosave indicator */}
              <div className="text-xs flex items-center gap-1.5 whitespace-nowrap">
                {saveState === 'saving' && (
                  <span className="text-[#615165] dark:text-[#DDD0D9]">Menyimpan...</span>
                )}
                {saveState === 'saved' && (
                  <span className="text-[#8E3E4B] dark:text-[#FDADB3] flex items-center gap-1 font-medium">
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      Tersimpan{lastSavedMs ? ` · ${formatIndonesianTime(lastSavedMs)}` : ''}
                    </span>
                  </span>
                )}
                {saveState === 'error' && (
                  <button
                    type="button"
                    onClick={() => void retrySaveNow()}
                    className="text-[#B0413E] dark:text-[#E89B8D] font-medium flex items-center gap-1 underline"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Gagal menyimpan · Coba lagi</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right Controls: Target Sesi + Status + Kata/Karakter + Single-Row Icon Actions */}
            <div className="flex flex-wrap xl:flex-nowrap items-center justify-between lg:justify-end gap-2 w-full lg:w-auto min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
                {/* Optional Session Target Control */}
                <button
                  type="button"
                  onClick={() => {
                    setCustomTargetInput(sessionTarget > 0 ? String(sessionTarget) : '');
                    setTargetMenuOpen(true);
                  }}
                  title="Atur target kata sesi"
                  className={`tactile-btn min-h-[36px] sm:min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors max-w-full min-w-0 ${
                    sessionTarget > 0
                      ? 'bg-[#FBE8EB] dark:bg-[#4D3947] border-[#FDADB3] dark:border-[#FDADB3]/55 text-[#8E3E4B] dark:text-[#FDADB3]'
                      : 'border-[#EAD2D6] dark:border-[#614F66] text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#FBE8EB]/80 dark:hover:bg-[#4D3947] hover:border-[#FDADB3] dark:hover:border-[#614F66]'
                  }`}
                  aria-expanded={targetMenuOpen}
                >
                  <Target className="w-3.5 h-3.5 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0" />
                  <span className="font-mono-nums truncate max-w-[140px] sm:max-w-none">
                    {sessionTarget > 0
                      ? `Target ${sessionWrittenWords.toLocaleString('id-ID')}/${sessionTarget.toLocaleString('id-ID')}`
                      : 'Target Sesi'}
                  </span>
                </button>

                {/* Status Tulisan Dropdown */}
                <select
                  aria-label="Status tulisan"
                  title="Status tulisan"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as IdeaStatus)}
                  className="min-h-[36px] sm:min-h-[38px] px-2.5 py-1 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4]"
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>

                {/* Live Word & Character Indicator */}
                <div className="text-xs text-[#615165] dark:text-[#DDD0D9] font-mono-nums flex items-center gap-1.5 whitespace-nowrap px-1">
                  <span>{liveWords} kata</span>
                  <span aria-hidden="true">·</span>
                  <span>{liveChars} karakter</span>
                </div>
              </div>

              {/* Single-row Compact Icon Action Bar */}
              <div
                className="flex items-center flex-nowrap gap-1 sm:gap-1.5 shrink-0 max-w-full overflow-x-auto sm:overflow-visible"
                role="group"
                aria-label="Aksi tulisan"
              >
                <button
                  type="button"
                  onClick={() => void handleCopyText()}
                  title={copied ? 'Tersalin!' : 'Salin teks'}
                  aria-label={copied ? 'Tersalin' : 'Salin teks'}
                  className="tactile-btn min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-[#3F3242] dark:text-[#F9F2F4] flex items-center justify-center transition-colors shrink-0"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3]" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>

                {/* Full Export Dropdown */}
                <div className="relative shrink-0" ref={exportMenuRef}>
                  <button
                    type="button"
                    disabled={Boolean(exportingFormat)}
                    onClick={() => setExportMenuOpen((o) => !o)}
                    title={exportingFormat ? `Mengekspor .${exportingFormat}...` : 'Ekspor tulisan'}
                    aria-label="Ekspor tulisan"
                    aria-expanded={exportMenuOpen}
                    className={`tactile-btn min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl border flex items-center justify-center transition-colors disabled:opacity-60 ${
                      exportMenuOpen
                        ? 'bg-[#F5E5E8] dark:bg-[#56455A] border-[#EAD2D6] dark:border-[#614F66] text-[#3F3242] dark:text-[#F9F2F4]'
                        : 'border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-[#3F3242] dark:text-[#F9F2F4]'
                    }`}
                  >
                    <Download className="w-4 h-4" />
                  </button>

                  {exportMenuOpen && (
                    <>
                      <div
                        className="rc-modal-backdrop fixed inset-0 bg-black/30 z-40 sm:hidden"
                        aria-hidden="true"
                        onClick={() => setExportMenuOpen(false)}
                      />
                      <div className="rc-modal-panel paper-surface fixed inset-x-4 bottom-20 z-50 max-h-[75vh] overflow-y-auto sm:inset-auto sm:absolute sm:right-0 sm:mt-2 sm:w-64 rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] shadow-xl p-2 sm:p-1.5 space-y-0.5 sm:z-40">
                        <div className="flex items-center justify-between px-2.5 py-1.5 sm:hidden border-b border-[#EAD2D6]/75 dark:border-[#614F66] mb-1">
                          <span className="text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                            Ekspor Tulisan
                          </span>
                          <button
                            type="button"
                            onClick={() => setExportMenuOpen(false)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#615165] dark:text-[#DDD0D9]"
                            aria-label="Tutup menu ekspor"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        {EXPORT_FORMATS.map((fmt) => (
                          <button
                            key={fmt.id}
                            type="button"
                            onClick={() => void handleExportFormat(fmt.id)}
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl text-left hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex flex-col justify-center transition-colors"
                          >
                            <span className="text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                              {fmt.label}
                            </span>
                            <span className="text-[11px] text-[#615165] dark:text-[#DDD0D9]">
                              {fmt.desc}
                            </span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShareModalOpen(true)}
                  title={writingShareLink?.active ? 'Bagikan (Tautan aktif)' : 'Bagikan baca-saja'}
                  aria-label={writingShareLink?.active ? 'Bagikan, tautan aktif' : 'Bagikan'}
                  className={`tactile-btn min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
                    writingShareLink?.active
                      ? 'bg-[#FBE8EB] dark:bg-[#4D3947] border-[#FDADB3]/70 dark:border-[#FDADB3]/60 text-[#8E3E4B] dark:text-[#FDADB3]'
                      : 'border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-[#3F3242] dark:text-[#F9F2F4]'
                  }`}
                >
                  <Link2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setEditorTemplateModalOpen(true)}
                  title={templateName ? `Template aktif: ${templateName}` : 'Pilih atau ganti template'}
                  aria-label="Template"
                  className={`tactile-btn min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
                    templateName
                      ? 'bg-[#FBE8EB] dark:bg-[#4D3947] border-[#FDADB3]/65 dark:border-[#FDADB3]/55 text-[#8E3E4B] dark:text-[#FDADB3]'
                      : 'border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-[#8E3E4B] dark:text-[#FDADB3]'
                  }`}
                >
                  <LayoutTemplate className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => void openVersionHistory()}
                  title="Riwayat Versi"
                  aria-label="Riwayat Versi"
                  className="tactile-btn min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#FBE8EB] dark:hover:bg-[#4D3947] hover:border-[#FDADB3] dark:hover:border-[#614F66] text-[#8E3E4B] dark:text-[#FDADB3] flex items-center justify-center transition-colors shrink-0"
                >
                  <History className="w-4 h-4" />
                </button>

                {editorParentProject && (
                  <button
                    type="button"
                    onClick={() => {
                      if (showNotesPanel && panelTab === 'karakter') {
                        setShowNotesPanel(false);
                      } else {
                        setPanelTab('karakter');
                        setShowNotesPanel(true);
                      }
                    }}
                    title={`Karakter (${projectCharacters.length})`}
                    aria-label={`Karakter (${projectCharacters.length})`}
                    className={`relative tactile-btn min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
                      showNotesPanel && panelTab === 'karakter'
                        ? 'bg-[#FBE8EB] dark:bg-[#4D3947] border-[#FDADB3]/60 dark:border-[#FDADB3]/50 text-[#8E3E4B] dark:text-[#FDADB3]'
                        : 'border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    {projectCharacters.length > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242] text-[10px] font-mono-nums font-bold leading-none flex items-center justify-center">
                        {projectCharacters.length > 99 ? '99+' : projectCharacters.length}
                      </span>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (showNotesPanel && panelTab === 'masukan') {
                      setShowNotesPanel(false);
                    } else {
                      setPanelTab('masukan');
                      setShowNotesPanel(true);
                    }
                  }}
                  title={`Masukan (${writingFeedbackItems.length}${
                    unreadFeedbackCount > 0 ? ` · ${unreadFeedbackCount} baru` : ''
                  })`}
                  aria-label={`Masukan (${writingFeedbackItems.length})`}
                  className={`relative tactile-btn min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
                    showNotesPanel && panelTab === 'masukan'
                      ? 'bg-[#FBE8EB] dark:bg-[#4D3947] border-[#FDADB3]/60 dark:border-[#FDADB3]/50 text-[#8E3E4B] dark:text-[#FDADB3]'
                      : 'border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]'
                  }`}
                >
                  <MessageSquareText className="w-4 h-4" />
                  {writingFeedbackItems.length > 0 && (
                    <span
                      className={`absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full text-[10px] font-mono-nums font-bold leading-none flex items-center justify-center ${
                        unreadFeedbackCount > 0
                          ? 'bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242]'
                          : 'bg-[#EAD2D6] dark:bg-[#614F66] text-[#3F3242] dark:text-[#F9F2F4]'
                      }`}
                    >
                      {writingFeedbackItems.length > 99 ? '99+' : writingFeedbackItems.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (showNotesPanel && panelTab === 'catatan') {
                      setShowNotesPanel(false);
                    } else {
                      setPanelTab('catatan');
                      setShowNotesPanel(true);
                    }
                  }}
                  title="Catatan Samping"
                  aria-label="Catatan Samping"
                  className={`tactile-btn min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
                    showNotesPanel && panelTab === 'catatan'
                      ? 'bg-[#F5E5E8] dark:bg-[#342937] border-[#D68A96] dark:border-[#614F66] text-[#3F3242] dark:text-[#F9F2F4]'
                      : 'border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]'
                  }`}
                >
                  <StickyNote className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Main Word/Docs Editor Canvas + Responsive Side/Bottom Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start min-w-0">
          {/* Document Workspace */}
          <div
            className={
              showNotesPanel
                ? 'lg:col-span-8 w-full min-w-0'
                : 'lg:col-span-12 max-w-4xl mx-auto w-full min-w-0'
            }
          >
            {hydratedWritingId !== activeWriting.id ? (
              <div className="min-h-[420px] rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-8 flex items-center justify-center">
                <p className="text-sm text-[#615165] dark:text-[#DDD0D9]">
                  Menyiapkan lembar tulisan...
                </p>
              </div>
            ) : (
              <RichTextEditor
                key={`${activeWriting.id}-${editorSessionNonce}`}
                writingId={activeWriting.id}
                content={content}
                defaultFont={editorFont}
                defaultFontSize={editorFontSize}
                restoreNonce={restoreNonce}
                onChangeHtml={setContent}
                onChangeDefaultFont={setEditorFont}
                onChangeDefaultFontSize={setEditorFontSize}
              onFocusNotesPanel={() => {
                setShowNotesPanel(true);
                setPanelTab('catatan');
                window.setTimeout(() => {
                  notesTextareaRef.current?.focus();
                  notesTextareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 60);
              }}
              paperTopContent={
                <div className="space-y-5">
                  {editorParentProject && (
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 border-b border-[#EAD2D6]/75 dark:border-[#614F66] text-xs text-[#615165] dark:text-[#DDD0D9] min-w-0">
                      <div className="flex flex-wrap items-center gap-2 min-w-0 w-full sm:w-auto">
                        <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3] truncate max-w-full sm:max-w-[280px]">
                          {editorParentProject.title}
                        </span>
                        {editorProjectChapters.length > 1 && (
                          <>
                            <span aria-hidden="true" className="hidden sm:inline text-[#857389] dark:text-[#735E79]">
                              ·
                            </span>
                            <select
                              aria-label="Lompat ke bab lain dalam proyek"
                              disabled={switchingChapter}
                              value={activeWriting.id}
                              onChange={(e) => void handleSwitchChapter(e.target.value)}
                              className="min-h-[36px] w-full sm:w-auto sm:max-w-[260px] min-w-0 px-2.5 py-1 rounded-lg bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] truncate disabled:opacity-60"
                            >
                              {editorProjectChapters.map((ch, idx) => (
                                <option key={ch.id} value={ch.id}>
                                  {ch.title.trim()
                                    ? `Bab ${idx + 1}: ${ch.title.trim()}`
                                    : `Bab ${idx + 1} (belum diberi judul)`}
                                </option>
                              ))}
                            </select>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0 w-full sm:w-auto">
                        <div className="flex items-center gap-1.5">
                          <label
                            htmlFor="chapter-deadline-input"
                            className="text-xs text-[#615165] dark:text-[#DDD0D9] whitespace-nowrap"
                          >
                            Deadline:
                          </label>
                          <input
                            id="chapter-deadline-input"
                            type="date"
                            value={chapterDeadline}
                            onChange={(e) => setChapterDeadline(e.target.value)}
                            className="min-h-[32px] px-2 py-0.5 rounded-lg bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-xs text-[#3F3242] dark:text-[#F9F2F4]"
                          />
                          {chapterDeadline && (
                            <button
                              type="button"
                              onClick={() => setChapterDeadline('')}
                              className="text-[11px] text-[#615165] dark:text-[#DDD0D9] hover:underline px-1"
                            >
                              Hapus
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-nums text-[#8E3E4B] dark:text-[#FDADB3] mr-1">
                            Bab {chapterIndex >= 0 ? chapterIndex + 1 : 1} dari{' '}
                            {editorProjectChapters.length || 1}
                          </span>
                          {editorProjectChapters.length > 1 && (
                            <>
                              <button
                                type="button"
                                disabled={switchingChapter || !prevChapter}
                                onClick={() => prevChapter && void handleSwitchChapter(prevChapter.id)}
                                title={
                                  prevChapter
                                    ? prevChapter.title.trim()
                                      ? `Bab sebelumnya: ${prevChapter.title.trim()}`
                                      : `Bab ${chapterIndex}`
                                    : 'Ini bab pertama'
                                }
                                aria-label="Bab sebelumnya"
                                className="tactile-btn min-h-[32px] min-w-[32px] rounded-lg border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center justify-center text-[#3F3242] dark:text-[#F9F2F4] disabled:opacity-35"
                              >
                                <ChevronLeft className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                disabled={switchingChapter || !nextChapter}
                                onClick={() => nextChapter && void handleSwitchChapter(nextChapter.id)}
                                title={
                                  nextChapter
                                    ? nextChapter.title.trim()
                                      ? `Bab berikutnya: ${nextChapter.title.trim()}`
                                      : `Bab ${chapterIndex + 2}`
                                    : 'Ini bab terakhir'
                                }
                                aria-label="Bab berikutnya"
                                className="tactile-btn min-h-[32px] min-w-[32px] rounded-lg border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center justify-center text-[#3F3242] dark:text-[#F9F2F4] disabled:opacity-35"
                              >
                                <ChevronRight className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <textarea
                    ref={titleTextareaRef}
                    rows={1}
                    maxLength={200}
                    value={title}
                    aria-label={editorParentProject ? 'Judul bab' : 'Judul tulisan'}
                    onChange={(e) => setTitle(e.target.value.replace(/[\r\n]+/g, ' '))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                      }
                    }}
                    placeholder={editorParentProject ? 'Judul bab...' : 'Judul tulisanmu...'}
                    className="w-full max-w-full min-w-0 block resize-none overflow-hidden bg-transparent font-display text-[1.35rem] leading-[1.32] sm:text-3xl sm:leading-[1.22] font-semibold text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] break-words [overflow-wrap:break-word] focus:outline-none"
                  />

                  {!richHtmlHasVisibleContent(content) && !hasTemplateSections(content) && !templateName && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                          Tarik napas pelan—mulai dari satu kalimat sederhana; kamu bisa merapikannya kapan saja.
                        </p>
                        <button
                          type="button"
                          onClick={() => setEditorStarterOpen((o) => !o)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3] inline-flex items-center gap-1.5 whitespace-normal sm:whitespace-nowrap text-left max-w-full transition-colors"
                          aria-expanded={editorStarterOpen}
                        >
                          <LayoutTemplate className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {editorStarterOpen ? 'Tutup Bantuan Awal' : 'Mulai dari Template atau Ide'}
                          </span>
                        </button>
                      </div>

                      {editorStarterOpen && (
                        <div className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-4 space-y-4">
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                              Gunakan struktur template
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {BUILT_IN_TEMPLATES.map((tpl) => (
                                <button
                                  key={tpl.id}
                                  type="button"
                                  onClick={() => handleRequestApplyTemplate(tpl)}
                                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] hover:border-[#FDADB3] dark:hover:border-[#FDADB3] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] transition-colors"
                                >
                                  {tpl.name}
                                </button>
                              ))}
                              {customTemplates.map((tpl) => (
                                <button
                                  key={tpl.id}
                                  type="button"
                                  onClick={() => handleRequestApplyTemplate(tpl)}
                                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#FDADB3] dark:border-[#614F66] hover:border-[#FDADB3] dark:hover:border-[#FDADB3] text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3] transition-colors"
                                >
                                  {tpl.name}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="pt-3 border-t border-[#EAD2D6]/75 dark:border-[#614F66] space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] inline-flex items-center gap-1.5">
                                <Lightbulb className="w-3.5 h-3.5 text-[#8E3E4B] dark:text-[#FDADB3]" />
                                <span>Atau mulai dari pemantik ide</span>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditorIdeaPicks((prev) =>
                                    pickIdeaRecommendations(
                                      prev.map((item) => item.id),
                                      2
                                    )
                                  )
                                }
                                className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] inline-flex items-center gap-1.5 transition-colors"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>Ganti Ide</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {editorIdeaPicks.map((idea) => (
                                <div
                                  key={idea.id}
                                  className="rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-3 space-y-2 flex flex-col justify-between"
                                >
                                  <div className="space-y-1">
                                    <span className="block text-[11px] font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                                      {idea.category}
                                    </span>
                                    <p className="text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] leading-snug">
                                      {idea.title}
                                    </p>
                                    <p className="text-xs italic text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                                      “{idea.openingLine}”
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleApplyIdeaToBlankEditor(idea)}
                                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold transition-colors"
                                  >
                                    Pakai Kalimat Pembuka
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              }
              paperBottomContent={
                editorParentProject && editorProjectChapters.length > 1 ? (
                  <div className="pt-5 border-t border-[#EAD2D6]/75 dark:border-[#614F66] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 min-w-0">
                    {prevChapter ? (
                      <button
                        type="button"
                        disabled={switchingChapter}
                        onClick={() => void handleSwitchChapter(prevChapter.id)}
                        className="tactile-btn min-h-[44px] px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-2 w-full sm:w-auto sm:max-w-[48%] min-w-0 disabled:opacity-60"
                      >
                        <ChevronLeft className="w-4 h-4 shrink-0 text-[#615165] dark:text-[#DDD0D9]" />
                        <span className="truncate">
                          {prevChapter.title.trim()
                            ? `Bab ${chapterIndex}: ${prevChapter.title.trim()}`
                            : `Bab ${chapterIndex}`}
                        </span>
                      </button>
                    ) : (
                      <span className="hidden sm:inline" />
                    )}

                    {nextChapter && (
                      <button
                        type="button"
                        disabled={switchingChapter}
                        onClick={() => void handleSwitchChapter(nextChapter.id)}
                        className="tactile-btn min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F5E5E8] dark:bg-[#342937] hover:bg-[#FBE8EB] dark:hover:bg-[#56455A] border border-[#EAD2D6] dark:border-[#614F66] text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto sm:ml-auto sm:max-w-[48%] min-w-0 disabled:opacity-60"
                      >
                        <span className="truncate">
                          {nextChapter.title.trim()
                            ? `Bab ${chapterIndex + 2}: ${nextChapter.title.trim()}`
                            : `Bab ${chapterIndex + 2}`}
                        </span>
                        <ChevronRight className="w-4 h-4 shrink-0 text-[#8E3E4B] dark:text-[#FDADB3]" />
                      </button>
                    )}
                  </div>
                ) : undefined
              }
            />
            )}
          </div>

          {/* Side/Bottom Panel: Catatan, Kartu Karakter, or Masukan Pembaca */}
          <AnimatePresence initial={false}>
            {showNotesPanel && (
              <motion.aside
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="lg:col-span-4 shelf-surface rounded-3xl bg-[#F5E5E8]/85 dark:bg-[#342937] border border-[#EAD2D6] dark:border-[#614F66] p-4 sm:p-5 space-y-5 min-w-0 w-full"
              >
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 rounded-xl bg-[#EAD2D6]/65 dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66]">
                <button
                  type="button"
                  onClick={() => setPanelTab('catatan')}
                  className={`flex-1 min-w-[88px] min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                    panelTab === 'catatan'
                      ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                      : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
                  }`}
                >
                  <StickyNote className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Catatan</span>
                </button>
                {editorParentProject && (
                  <button
                    type="button"
                    onClick={() => setPanelTab('karakter')}
                    className={`flex-1 min-w-[96px] min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                      panelTab === 'karakter'
                        ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                        : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Karakter ({projectCharacters.length})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPanelTab('masukan')}
                  className={`flex-1 min-w-[96px] min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                    panelTab === 'masukan'
                      ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                      : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
                  }`}
                >
                  <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-mono-nums truncate">
                    Masukan ({writingFeedbackItems.length})
                  </span>
                </button>
              </div>

              {panelTab === 'masukan' ? (
                <ReaderFeedbackPanel
                  items={writingFeedbackItems}
                  onOpenShareModal={() => setShareModalOpen(true)}
                  hasActiveShare={Boolean(writingShareLink?.active)}
                  variant="compact"
                />
              ) : editorParentProject && panelTab === 'karakter' ? (
                <CharacterCardsPanel
                  uid={uid}
                  projectId={editorParentProject.id}
                  characters={projectCharacters}
                  variant="compact"
                />
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                      Catatan Samping
                    </h2>
                    <button
                      type="button"
                      onClick={() => void handleSaveManualVersion()}
                      disabled={savingVersion}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF9FA] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-1.5 hover:border-[#FDADB3] dark:hover:border-[#FDADB3] transition-colors whitespace-nowrap"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5 text-[#8E3E4B] dark:text-[#FDADB3]" />
                      <span>{savingVersion ? 'Menyimpan...' : 'Simpan Versi'}</span>
                    </button>
                  </div>

                  <textarea
                    ref={notesTextareaRef}
                    rows={8}
                    maxLength={15000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Simpan catatan tokoh, pengingat alur, atau potongan kalimat yang belum sempat masuk ke naskah..."
                    className="w-full p-3.5 rounded-2xl bg-[#FFF9FA] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm leading-relaxed text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/55 dark:focus:ring-[#FDADB3]/45"
                  />

                  {/* Optional Reflection Questions */}
                  <div className="pt-4 border-t border-[#EAD2D6] dark:border-[#614F66] space-y-3">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                        Butuh sudut pandang lain?
                      </p>
                      <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                        Dapatkan beberapa pertanyaan pemantik untuk melihat adegan ini dari sudut
                        baru—naskah tetap sepenuhnya milikmu.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={() => void handleRequestAiPrompts(false)}
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FBE8EB] dark:bg-[#4D3947] border border-[#FDADB3] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3] flex items-center justify-center gap-2 transition-colors"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>
                        {aiLoading ? 'Menyiapkan pertanyaan...' : 'Cari pertanyaan pemantik'}
                      </span>
                    </button>

                    {showAiConsentPrompt && (
                      <div className="rounded-2xl bg-[#FFF9FA] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-4 space-y-3">
                        <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                          Sebelum memakai fitur ini, ketahuilah bahwa cuplikan tulisan dan
                          catatanmu akan dikirim ke layanan pembuat pertanyaan melalui server agar
                          saran yang muncul nyambung dengan naskahmu.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await onUpdateAiConsent('granted');
                              setShowAiConsentPrompt(false);
                              void handleRequestAiPrompts(true);
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold"
                          >
                            Setuju & Lanjutkan
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAiConsentPrompt(false)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                          >
                            Tidak Jadi
                          </button>
                        </div>
                      </div>
                    )}

                    {aiError && (
                      <p className="text-xs text-[#B0413E] dark:text-[#E89B8D]">{aiError}</p>
                    )}

                    {aiSuggestions.length > 0 && (
                      <ul className="space-y-2">
                        {aiSuggestions.map((item, idx) => (
                          <li
                            key={idx}
                            className="p-3 rounded-xl bg-[#FFF9FA] dark:bg-[#3F3242] border border-[#FDADB3] dark:border-[#614F66] text-xs leading-relaxed text-[#3F3242] dark:text-[#F9F2F4]"
                          >
                            {item}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
              </motion.aside>
            )}
          </AnimatePresence>
        </div>

        {/* Version History & Diff View Modal */}
        {showVersions && (
          <ModalPortal>
            <div
              className="rc-modal-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-5"
              role="dialog"
              aria-modal="true"
            >
              <div className="rc-modal-panel paper-surface w-full sm:max-w-3xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[88dvh] flex flex-col rounded-2xl sm:rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 sm:p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#EAD2D6]/75 dark:border-[#614F66]">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                    {diffMode ? 'Bandingkan Revisi' : 'Riwayat Versi'}
                  </h2>
                  <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
                    {diffMode
                      ? 'Lihat bagian yang ditambahkan atau dihapus dengan tenang.'
                      : 'Simpan, bandingkan, atau pulihkan versi sebelumnya kapan saja.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowVersions(false);
                    setPreviewVersion(null);
                    setDiffMode(false);
                  }}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                  aria-label="Tutup riwayat versi"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {loadingVersions ? (
                  <p className="text-sm text-[#615165] dark:text-[#DDD0D9] py-6 text-center">
                    Memuat riwayat versi...
                  </p>
                ) : versions.length === 0 ? (
                  <p className="text-sm text-[#615165] dark:text-[#DDD0D9] py-6 text-center">
                    Belum ada versi tersimpan. Klik "Simpan Versi" di panel catatan untuk membuat
                    penanda versi pertamamu.
                  </p>
                ) : diffMode && diffBaseVersion && diffComputation ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setDiffMode(false)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                      >
                        Kembali ke daftar versi
                      </button>

                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono-nums">
                        <span className="px-2 py-0.5 rounded-lg bg-[#FBE8EB] dark:bg-[#4D3947] text-[#8E3E4B] dark:text-[#FDADB3]">
                          +{diffComputation.contentDiff.addedWords} kata ditambahkan
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-[#F8E5E3] dark:bg-[#3A2422] text-[#963330] dark:text-[#E89B8D]">
                          -{diffComputation.contentDiff.removedWords} kata dihapus
                        </span>
                      </div>
                    </div>

                    {/* Base & Target selectors */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-[#F5E5E8] dark:bg-[#342937] border border-[#EAD2D6] dark:border-[#614F66] p-3.5">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-[#615165] dark:text-[#DDD0D9]">
                          Versi Pembanding (Sebelum)
                        </label>
                        <select
                          value={diffBaseVersion.id}
                          onChange={(e) => setDiffBaseId(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FFF9FA] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-xs text-[#3F3242] dark:text-[#F9F2F4]"
                        >
                          {versions.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label} ({formatIndonesianTime(v.createdAtMs)})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-[#615165] dark:text-[#DDD0D9]">
                          Dibandingkan dengan (Sesudah)
                        </label>
                        <select
                          value={diffTargetId}
                          onChange={(e) => setDiffTargetId(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FFF9FA] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-xs text-[#3F3242] dark:text-[#F9F2F4]"
                        >
                          <option value="__current__">Draf saat ini (di editor)</option>
                          {versions.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label} ({formatIndonesianTime(v.createdAtMs)})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Diff Output Box */}
                    <div className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-4 sm:p-5 space-y-3">
                      {diffComputation.titleDiff ? (
                        <h3 className="font-display text-lg font-semibold leading-snug text-[#3F3242] dark:text-[#F9F2F4]">
                          {diffComputation.titleDiff.tokens.map((tk, idx) =>
                            tk.type === 'add' ? (
                              <span
                                key={idx}
                                className="bg-[#FBE8EB] dark:bg-[#4D3947] text-[#8E3E4B] dark:text-[#FDADB3] rounded px-0.5"
                              >
                                {tk.text}
                              </span>
                            ) : tk.type === 'remove' ? (
                              <span
                                key={idx}
                                className="bg-[#F8E5E3] dark:bg-[#3A2422] text-[#963330] dark:text-[#E89B8D] line-through rounded px-0.5"
                              >
                                {tk.text}
                              </span>
                            ) : (
                              <span key={idx}>{tk.text}</span>
                            )
                          )}
                        </h3>
                      ) : (
                        <h3 className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                          {diffTargetSnapshot.title || 'Tanpa Judul'}
                        </h3>
                      )}

                      {diffComputation.contentDiff.addedWords === 0 &&
                      diffComputation.contentDiff.removedWords === 0 &&
                      !diffComputation.titleDiff ? (
                        <p className="text-sm text-[#615165] dark:text-[#DDD0D9] italic">
                          Tidak ada perbedaan teks antara kedua versi ini.
                        </p>
                      ) : (
                        <div className="text-sm sm:text-[15px] whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-[1.85] text-[#3F3242] dark:text-[#F9F2F4]">
                          {diffComputation.contentDiff.tokens.map((tk, idx) =>
                            tk.type === 'add' ? (
                              <span
                                key={idx}
                                className="bg-[#FBE8EB] dark:bg-[#4D3947] text-[#8E3E4B] dark:text-[#FDADB3] rounded px-0.5"
                              >
                                {tk.text}
                              </span>
                            ) : tk.type === 'remove' ? (
                              <span
                                key={idx}
                                className="bg-[#F8E5E3] dark:bg-[#3A2422] text-[#963330] dark:text-[#E89B8D] line-through rounded px-0.5"
                              >
                                {tk.text}
                              </span>
                            ) : (
                              <span key={idx}>{tk.text}</span>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ) : previewVersion ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewVersion(null)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                      >
                        Kembali ke daftar versi
                      </button>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDiffBaseId(previewVersion.id);
                            setDiffTargetId('__current__');
                            setPreviewVersion(null);
                            setDiffMode(true);
                          }}
                          className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-[#8E3E4B] dark:text-[#FDADB3] hover:bg-[#FBE8EB] dark:hover:bg-[#4D3947] text-xs font-medium flex items-center gap-1.5"
                        >
                          <GitCompare className="w-3.5 h-3.5" />
                          <span>Bandingkan</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRestoreTarget(previewVersion)}
                          className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Pulihkan Versi Ini</span>
                        </button>
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-4 space-y-3">
                      <h3 className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                        {previewVersion.title || 'Tanpa Judul'}
                      </h3>
                      <RichContentViewer
                        content={previewVersion.content}
                        defaultFont={previewVersion.editorFont || 'sans'}
                        defaultFontSize={previewVersion.editorFontSize || 16}
                        emptyText="(Kosong)"
                      />
                    </div>
                  </div>
                ) : (
                  versions.map((ver) => (
                    <div
                      key={ver.id}
                      className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                          {ver.label}
                        </p>
                        <p className="text-xs text-[#615165] dark:text-[#DDD0D9] font-mono-nums">
                          {formatIndonesianDate(ver.createdAtMs)} · {formatIndonesianTime(ver.createdAtMs)} ·{' '}
                          {ver.wordCount} kata
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewVersion(ver)}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4]"
                        >
                          Pratinjau
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDiffBaseId(ver.id);
                            setDiffTargetId('__current__');
                            setDiffMode(true);
                          }}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-[#8E3E4B] dark:text-[#FDADB3] hover:bg-[#FBE8EB] dark:hover:bg-[#4D3947] text-xs font-medium flex items-center gap-1.5"
                        >
                          <GitCompare className="w-3.5 h-3.5" />
                          <span>Bandingkan</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRestoreTarget(ver)}
                          className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Pulihkan</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
          </ModalPortal>
        )}

        <ConfirmDialog
          open={Boolean(restoreTarget)}
          title="Pulihkan versi ini?"
          description="Isi editor saat ini akan diganti dengan versi yang dipilih. Kamu bisa menyimpan versi saat ini terlebih dahulu jika perlu."
          confirmLabel="Pulihkan Versi"
          onConfirm={() => void handleConfirmRestore()}
          onCancel={() => setRestoreTarget(null)}
        />

        {/* Responsive Modal Target Kata Sesi */}
        {targetMenuOpen && (
          <ModalPortal>
            <div
              className="rc-modal-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-5"
              role="dialog"
              aria-modal="true"
              aria-labelledby="session-target-modal-title"
            >
              <div className="rc-modal-panel paper-surface w-full sm:max-w-sm rounded-2xl sm:rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 sm:p-6 space-y-4 shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2
                    id="session-target-modal-title"
                    className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
                  >
                    Target Kata Sesi (Opsional)
                  </h2>
                  <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                    Penanda langkah ringan untuk sesi menulis ini—bebas diubah atau dimatikan kapan saja.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTargetMenuOpen(false)}
                  className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] shrink-0"
                  aria-label="Tutup pengaturan target kata"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[300, 500, 1000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => applySessionTarget(preset)}
                    className={`min-h-[44px] rounded-xl border text-xs font-semibold font-mono-nums transition-colors ${
                      sessionTarget === preset
                        ? 'bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242] border-transparent'
                        : 'bg-[#FAF1F2] dark:bg-[#3F3242] border-[#EAD2D6] dark:border-[#614F66] text-[#3F3242] dark:text-[#F9F2F4] hover:border-[#FDADB3] dark:hover:border-[#FDADB3]'
                    }`}
                  >
                    {preset.toLocaleString('id-ID')}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = parseInt(customTargetInput, 10);
                  if (Number.isFinite(val) && val > 0) {
                    applySessionTarget(val);
                  }
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="number"
                  min={10}
                  max={50000}
                  placeholder="Angka bebas (mis. 750)..."
                  value={customTargetInput}
                  onChange={(e) => setCustomTargetInput(e.target.value)}
                  className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm font-mono-nums text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  Pasang
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EAD2D6]/75 dark:border-[#614F66]">
                <button
                  type="button"
                  onClick={() => {
                    setSessionBaselineWords(liveWords);
                    setTargetMenuOpen(false);
                  }}
                  className="min-h-[40px] text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3] hover:underline"
                >
                  Mulai hitung dari 0 lagi
                </button>
                {sessionTarget > 0 && (
                  <button
                    type="button"
                    onClick={() => applySessionTarget(0)}
                    className="min-h-[40px] text-xs font-medium text-[#B0413E] dark:text-[#E89B8D] hover:underline"
                  >
                    Nonaktifkan target
                  </button>
                )}
              </div>
            </div>
          </div>
          </ModalPortal>
        )}
        {/* Modal Pilih / Terapkan Template di Dalam Editor */}
        {editorTemplateModalOpen && (
          <ModalPortal>
            <div
              className="rc-modal-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-5"
              role="dialog"
              aria-modal="true"
              aria-labelledby="editor-template-modal-title"
            >
              <div className="rc-modal-panel paper-surface w-full sm:max-w-3xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[88dvh] flex flex-col rounded-2xl sm:rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 sm:p-6 space-y-5 shadow-xl">
              <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#EAD2D6]/75 dark:border-[#614F66] shrink-0">
                <div className="space-y-1">
                  <h2
                    id="editor-template-modal-title"
                    className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
                  >
                    Pilih Struktur Template
                  </h2>
                  <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                    Terapkan struktur persis sesuai template yang kamu pilih pada{' '}
                    {editorParentProject ? 'bab' : 'tulisan'} ini.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditorTemplateModalOpen(false)}
                  className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                  aria-label="Tutup pilihan template"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto pr-1 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {BUILT_IN_TEMPLATES.map((tpl) => {
                    const isCurrent = templateName === tpl.name;
                    return (
                      <div
                        key={tpl.id}
                        className={`rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border p-4 flex flex-col justify-between gap-3 ${
                          isCurrent
                            ? 'border-[#FDADB3] dark:border-[#FDADB3]'
                            : 'border-[#EAD2D6] dark:border-[#614F66]'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                            <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                              {getTemplateGenreLabel(tpl.genre)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-nums">{tpl.fields.length} bagian</span>
                          </div>
                          <h3 className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                            {tpl.name}
                          </h3>
                          <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                            {tpl.description}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={applyingTemplate}
                          onClick={() => handleRequestApplyTemplate(tpl)}
                          className="tactile-btn min-h-[42px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                        >
                          <LayoutTemplate className="w-3.5 h-3.5 shrink-0" />
                          <span>Terapkan Template</span>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {customTemplates.length > 0 && (
                  <div className="pt-4 border-t border-[#EAD2D6]/75 dark:border-[#614F66] space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#615165] dark:text-[#DDD0D9]">
                      Template Buatan Sendiri
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {customTemplates.map((tpl) => {
                        const isCurrent = templateName === tpl.name;
                        return (
                          <div
                            key={tpl.id}
                            className={`rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border p-4 flex flex-col justify-between gap-3 ${
                              isCurrent
                                ? 'border-[#FDADB3] dark:border-[#FDADB3]'
                                : 'border-[#EAD2D6] dark:border-[#614F66]'
                            }`}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                                <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                                  {getTemplateGenreLabel(tpl.genre)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-nums">{tpl.fields.length} kolom</span>
                              </div>
                              <h4 className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                                {tpl.name}
                              </h4>
                              {tpl.description && (
                                <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                                  {tpl.description}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={applyingTemplate}
                              onClick={() => handleRequestApplyTemplate(tpl)}
                              className="tactile-btn min-h-[42px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                            >
                              <LayoutTemplate className="w-3.5 h-3.5 shrink-0" />
                              <span>Terapkan Template</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
          </ModalPortal>
        )}

        <ConfirmDialog
          open={Boolean(pendingTemplateTarget)}
          title="Terapkan struktur template?"
          description={`Judul, isi naskah, dan catatan pada ${editorParentProject ? 'bab' : 'tulisan'} ini akan diganti persis sesuai struktur template "${pendingTemplateTarget?.name || ''}".`}
          confirmLabel="Terapkan Template"
          busy={applyingTemplate}
          onConfirm={() => {
            if (pendingTemplateTarget) {
              void applyTemplateToEditor(pendingTemplateTarget);
            }
          }}
          onCancel={() => setPendingTemplateTarget(null)}
        />

        <ShareLinkModal
          open={shareModalOpen}
          uid={uid}
          targetType="writing"
          targetId={activeWriting.id}
          title={title}
          subtitle={
            editorParentProject
              ? editorParentProject.title
              : getGenreLabel(genre)
          }
          defaultAuthorName={displayName}
          content={content}
          editorFont={editorFont}
          editorFontSize={editorFontSize}
          existingLink={writingShareLink}
          onClose={() => setShareModalOpen(false)}
          onOpenPreview={(shareId) => {
            setShareModalOpen(false);
            onPreviewShare(shareId);
          }}
        />
      </motion.div>
    );
  }

  // ---------- 2. PROJECT WORKSPACE VIEW ----------
  if (activeProject) {
    const projectChapters = writings.filter((w) => w.projectId === activeProject.id);
    return (
      <ProjectWorkspaceView
        uid={uid}
        displayName={displayName}
        project={activeProject}
        chapters={projectChapters}
        characters={projectCharacters}
        storyArcs={projectStoryArcs}
        sharedLinks={sharedLinks}
        readerFeedback={readerFeedback}
        onBack={() => onSelectProject(null)}
        onOpenWriting={(writingId) => onSelectWriting(writingId)}
        onPreviewShare={onPreviewShare}
      />
    );
  }

  // ---------- 3. LIST VIEW (Proyek + Draf) ----------
  return (
    <div className="space-y-5 sm:space-y-6 min-w-0 w-full">
      {/* Compact Header & Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 pb-4 border-b border-[#EAD2D6] dark:border-[#614F66]">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
            Tulisanku
          </h1>
          <p className="text-xs sm:text-sm text-[#615165] dark:text-[#DDD0D9]">
            Kelola proyek berbab dan draf tulisan pribadimu.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0">
          <button
            type="button"
            disabled={creating}
            onClick={() => void handleCreateBlank()}
            className="col-span-2 sm:col-span-1 sm:order-3 tactile-btn min-h-[44px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shadow-xs"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{creating ? 'Membuka...' : 'Tulis Baru'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setProjTitle('');
              setProjDesc('');
              setProjKind('novel');
              setProjStatus('draf');
              setProjDeadline('');
              setProjectFormError(null);
              setProjectModalOpen(true);
            }}
            className="sm:order-2 tactile-btn min-h-[44px] px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs sm:text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0" />
            <span>Proyek Baru</span>
          </button>

          <button
            type="button"
            onClick={() => setTemplateModalOpen(true)}
            className="sm:order-1 tactile-btn min-h-[44px] px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs sm:text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <LayoutTemplate className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0" />
            <span>Template</span>
          </button>
        </div>
      </div>

      {/* Compact Deadline Reminder Strip */}
      {listReminders.length > 0 && (
        <section
          aria-label="Jadwal tulisan terdekat"
          className="rounded-xl bg-[#FBE8EB]/85 dark:bg-[#4D3947]/80 border border-[#EAD2D6] dark:border-[#614F66] px-3.5 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#8E3E4B] dark:text-[#FDADB3] shrink-0">
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span>Jadwal:</span>
          </span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            {listReminders.slice(0, 3).map((item) => (
              <button
                key={`${item.type}-${item.id}`}
                type="button"
                onClick={() =>
                  item.type === 'proyek'
                    ? onSelectProject(item.id)
                    : onSelectWriting(item.id)
                }
                className="min-h-[30px] max-w-full min-w-0 text-left inline-flex items-center gap-1.5 hover:underline underline-offset-2"
              >
                <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3] shrink-0">
                  {item.label}
                </span>
                <span aria-hidden="true" className="text-[#857389] dark:text-[#B7A4B3] shrink-0">
                  ·
                </span>
                <span className="font-medium text-[#3F3242] dark:text-[#F9F2F4] truncate max-w-[190px]">
                  {item.parentTitle ? `${item.parentTitle}: ${item.title}` : item.title}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Search & Scope Filter */}
      <div className="flex flex-col sm:flex-row gap-2.5 min-w-0">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#615165] dark:text-[#DDD0D9] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari proyek atau draf..."
            className="w-full min-h-[42px] pl-10 pr-3.5 py-2 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:border-[#FDADB3]"
          />
        </div>

        <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-[#F5E5E8] dark:bg-[#342937] border border-[#EAD2D6] dark:border-[#614F66] shrink-0">
          <button
            type="button"
            onClick={() => setViewScope('semua')}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium text-center whitespace-nowrap transition-colors ${
              viewScope === 'semua'
                ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
            }`}
          >
            Semua
          </button>
          <button
            type="button"
            onClick={() => setViewScope('proyek')}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium text-center whitespace-nowrap transition-colors ${
              viewScope === 'proyek'
                ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
            }`}
          >
            Proyek ({projects.length})
          </button>
          <button
            type="button"
            onClick={() => setViewScope('draf')}
            className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium text-center whitespace-nowrap transition-colors ${
              viewScope === 'draf'
                ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
            }`}
          >
            Draf ({standaloneWritings.length})
          </button>
        </div>
      </div>

      {/* Proyek Section */}
      {viewScope !== 'draf' && (filteredProjects.length > 0 || viewScope === 'proyek') && (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-lg sm:text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
              Proyek
            </h2>
            <span className="text-xs font-mono-nums text-[#615165] dark:text-[#DDD0D9]">
              {filteredProjects.length} proyek
            </span>
          </div>

          {filteredProjects.length === 0 ? (
            <div className="paper-surface rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-6 text-center space-y-2">
              <p className="font-display text-base font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                {projects.length === 0
                  ? 'Belum ada proyek di mejamu'
                  : 'Tidak ada proyek yang cocok'}
              </p>
              <p className="text-xs sm:text-sm text-[#615165] dark:text-[#DDD0D9] max-w-md mx-auto leading-relaxed">
                {projects.length === 0
                  ? 'Buat proyek baru untuk naskah novel, antologi, atau cerita berseri.'
                  : 'Coba kata kunci pencarian lain.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredProjects.map((proj) => {
                const stats = projectStatsMap.get(proj.id) || { count: 0, words: 0 };
                const deadlineNotice = proj.deadline ? getDeadlineNotice(proj.deadline) : null;
                return (
                  <article
                    key={proj.id}
                    className="paper-surface warm-interactive-card rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] hover:border-[#FDADB3] dark:hover:border-[#FDADB3] min-w-0"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProject(proj.id)}
                      className="w-full h-full p-4 sm:p-5 text-left flex flex-col justify-between gap-3 group min-w-0"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display text-lg font-semibold leading-snug text-[#3F3242] dark:text-[#F9F2F4] break-words [overflow-wrap:break-word] group-hover:text-[#8E3E4B] dark:group-hover:text-[#FDADB3] transition-colors line-clamp-2">
                            {proj.title}
                          </h3>
                          <ChevronRight className="w-4 h-4 text-[#857389] dark:text-[#B7A4B3] group-hover:text-[#8E3E4B] dark:group-hover:text-[#FDADB3] shrink-0 mt-1 transition-colors" />
                        </div>

                        {proj.description.trim() && (
                          <p className="text-xs sm:text-sm text-[#615165] dark:text-[#DDD0D9] line-clamp-1 leading-relaxed">
                            {proj.description.trim()}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[#615165] dark:text-[#DDD0D9]">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                          <span className="font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                            {getProjectKindLabel(proj.kind)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{getStatusLabel(proj.status)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-nums">{stats.count} bab</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-nums">
                            {stats.words.toLocaleString('id-ID')} kata
                          </span>
                          {deadlineNotice && proj.status !== 'selesai' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                                {deadlineNotice.label}
                              </span>
                            </>
                          )}
                        </div>
                        <span className="text-[11px] font-mono-nums shrink-0">
                          {formatIndonesianDate(proj.updatedAtMs)}
                        </span>
                      </div>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Draf Section */}
      {viewScope !== 'proyek' && (
        <section
          className={`space-y-3 ${
            viewScope === 'semua' && filteredProjects.length > 0
              ? 'pt-5 border-t border-[#EAD2D6] dark:border-[#614F66]'
              : ''
          }`}
        >
          {viewScope === 'semua' && (
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                Draf
              </h2>
              <span className="text-xs font-mono-nums text-[#615165] dark:text-[#DDD0D9]">
                {filteredDrafts.length} draf
              </span>
            </div>
          )}

          {filteredDrafts.length === 0 ? (
            <div className="paper-surface rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-6 text-center space-y-2">
              <p className="font-display text-base font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                {standaloneWritings.length === 0
                  ? 'Lembar drafmu masih kosong'
                  : 'Tidak ada draf yang cocok'}
              </p>
              <p className="text-xs sm:text-sm text-[#615165] dark:text-[#DDD0D9] max-w-md mx-auto leading-relaxed">
                {standaloneWritings.length === 0
                  ? 'Tekan "Tulis Baru" untuk mulai menulis, atau pilih kerangka dari Template.'
                  : 'Coba kata kunci pencarian lain.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredDrafts.map((item) => {
                const draftExcerpt = buildCalmExcerpt(item.content, 125);
                return (
                  <article
                    key={item.id}
                    className="paper-surface warm-interactive-card rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] hover:border-[#FDADB3] dark:hover:border-[#FDADB3] p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectWriting(item.id)}
                      className="text-left space-y-1.5 group w-full min-w-0"
                    >
                      <h3 className="font-display text-lg font-semibold leading-snug text-[#3F3242] dark:text-[#F9F2F4] break-words [overflow-wrap:break-word] group-hover:text-[#8E3E4B] dark:group-hover:text-[#FDADB3] transition-colors line-clamp-2">
                        {item.title.trim() || 'Draf Tanpa Judul'}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed line-clamp-2">
                        {draftExcerpt ||
                          (hasTemplateSections(item.content) && item.templateName
                            ? `Template ${item.templateName} siap diisi.`
                            : 'Lembar kosong siap diisi.')}
                      </p>
                    </button>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onSelectWriting(item.id)}
                        className="min-w-0 text-left flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#615165] dark:text-[#DDD0D9]"
                      >
                        <span className="font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                          {getStatusLabel(item.status)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-nums">{item.wordCount} kata</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-nums">
                          {formatIndonesianDate(item.updatedAtMs)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="tactile-btn min-h-[36px] min-w-[36px] -mr-1.5 flex items-center justify-center rounded-xl text-[#857389] dark:text-[#B7A4B3] hover:text-[#B0413E] dark:hover:text-[#E89B8D] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] shrink-0 transition-colors"
                        aria-label={`Hapus tulisan ${item.title || 'Draf Tanpa Judul'}`}
                        title="Hapus draf"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Modal Buat Proyek Baru */}
      {projectModalOpen && (
        <ModalPortal>
          <div
            className="rc-modal-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-project-modal-title"
          >
            <form
              onSubmit={(e) => void handleCreateProjectSubmit(e)}
              className="rc-modal-panel paper-surface w-full max-w-full sm:max-w-lg max-h-[calc(100dvh-1.5rem)] sm:max-h-[88dvh] box-border overflow-hidden flex flex-col rounded-2xl sm:rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] shadow-xl"
            >
              <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6 border-b border-[#EAD2D6]/75 dark:border-[#614F66] shrink-0">
                <h2
                  id="create-project-modal-title"
                  className="font-display text-lg sm:text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
                >
                  Buat Proyek Baru
                </h2>
                <button
                  type="button"
                  onClick={() => setProjectModalOpen(false)}
                  className="min-h-[42px] min-w-[42px] -mr-1.5 flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] shrink-0"
                  aria-label="Tutup form proyek"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-6 space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="create-project-title-input"
                    className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                  >
                    Judul Proyek
                  </label>
                  <input
                    id="create-project-title-input"
                    type="text"
                    required
                    maxLength={160}
                    value={projTitle}
                    onChange={(e) => setProjTitle(e.target.value)}
                    placeholder="Misal: Senja di Kota Pelabuhan"
                    className="block w-full min-w-0 box-border min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/45"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5 min-w-0">
                    <label
                      htmlFor="create-project-kind-select"
                      className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                    >
                      Bentuk Proyek
                    </label>
                    <select
                      id="create-project-kind-select"
                      value={projKind}
                      onChange={(e) => setProjKind(e.target.value as ProjectKind)}
                      className="block w-full min-w-0 box-border min-h-[46px] px-3 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/45"
                    >
                      {PROJECT_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {PROJECT_KIND_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <label
                      htmlFor="create-project-status-select"
                      className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                    >
                      Status
                    </label>
                    <select
                      id="create-project-status-select"
                      value={projStatus}
                      onChange={(e) => setProjStatus(e.target.value as IdeaStatus)}
                      className="block w-full min-w-0 box-border min-h-[46px] px-3 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/45"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="create-project-deadline-input"
                      className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                    >
                      Tanggal Deadline (opsional)
                    </label>
                    {projDeadline && (
                      <button
                        type="button"
                        onClick={() => setProjDeadline('')}
                        className="text-xs text-[#615165] dark:text-[#DDD0D9] hover:underline"
                      >
                        Kosongkan
                      </button>
                    )}
                  </div>
                  <input
                    id="create-project-deadline-input"
                    type="date"
                    value={projDeadline}
                    onChange={(e) => setProjDeadline(e.target.value)}
                    className="block w-full min-w-0 box-border min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/45"
                  />
                </div>

                <div className="space-y-1.5 min-w-0">
                  <label
                    htmlFor="create-project-desc-input"
                    className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                  >
                    Premis atau Catatan Singkat (opsional)
                  </label>
                  <textarea
                    id="create-project-desc-input"
                    rows={4}
                    maxLength={2000}
                    value={projDesc}
                    onChange={(e) => setProjDesc(e.target.value)}
                    placeholder="Gambaran singkat cerita, suasana, atau pesan yang ingin kamu bawa..."
                    className="block w-full min-w-0 box-border min-h-[104px] p-3.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm leading-relaxed text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/45"
                  />
                </div>

                {projectFormError && (
                  <p className="text-sm text-[#B0413E] dark:text-[#E89B8D]">{projectFormError}</p>
                )}
              </div>

              <div className="px-5 py-4 sm:px-6 border-t border-[#EAD2D6]/75 dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setProjectModalOpen(false)}
                  className="tactile-btn w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creatingProject}
                  className="tactile-btn w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold disabled:opacity-60 whitespace-nowrap"
                >
                  {creatingProject ? 'Membuat...' : 'Buat Proyek'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* Modal Pilih Template Menulis */}
      {templateModalOpen && (
        <ModalPortal>
          <div
            className="rc-modal-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="writings-template-modal-title"
          >
            <div className="rc-modal-panel paper-surface w-full sm:max-w-3xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[88dvh] flex flex-col rounded-2xl sm:rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 sm:p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#EAD2D6]/75 dark:border-[#614F66] shrink-0">
              <div className="space-y-1">
                <h2
                  id="writings-template-modal-title"
                  className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
                >
                  Pilih Template Menulis
                </h2>
                <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                  Langsung buat draf baru berisi kerangka siap isi di editor Tulisanku.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTemplateModalOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                aria-label="Tutup pilihan template"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pr-1 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {BUILT_IN_TEMPLATES.map((tpl) => {
                  const busyThis = creatingFromTemplateId === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                          <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                            {getTemplateGenreLabel(tpl.genre)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-nums">{tpl.fields.length} bagian</span>
                        </div>
                        <h3 className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                          {tpl.name}
                        </h3>
                        <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                          {tpl.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={Boolean(creatingFromTemplateId)}
                        onClick={() => void handleCreateFromTemplate(tpl)}
                        className="tactile-btn min-h-[42px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                      >
                        <PenLine className="w-3.5 h-3.5 shrink-0" />
                        <span>{busyThis ? 'Menyiapkan...' : 'Mulai di Editor'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {customTemplates.length > 0 && (
                <div className="pt-4 border-t border-[#EAD2D6]/75 dark:border-[#614F66] space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#615165] dark:text-[#DDD0D9]">
                    Template Buatan Sendiri
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {customTemplates.map((tpl) => {
                      const busyThis = creatingFromTemplateId === tpl.id;
                      return (
                        <div
                          key={tpl.id}
                          className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-4 flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                              <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                                {getTemplateGenreLabel(tpl.genre)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-nums">{tpl.fields.length} kolom</span>
                            </div>
                            <h4 className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                              {tpl.name}
                            </h4>
                            {tpl.description && (
                              <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                                {tpl.description}
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={Boolean(creatingFromTemplateId)}
                            onClick={() => void handleCreateFromTemplate(tpl)}
                            className="tactile-btn min-h-[42px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                          >
                            <PenLine className="w-3.5 h-3.5 shrink-0" />
                            <span>{busyThis ? 'Menyiapkan...' : 'Mulai di Editor'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus tulisan ini?"
        description={`Tulisan "${deleteTarget?.title || 'Draf Tanpa Judul'}" akan dihapus permanen.`}
        confirmLabel="Hapus Tulisan"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
