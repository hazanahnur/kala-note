import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Download,
  Edit3,
  GitBranch,
  GripVertical,
  Link2,
  MessageSquareText,
  PenLine,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  CharacterCard,
  Genre,
  IdeaStatus,
  ProjectItem,
  ProjectKind,
  ReaderFeedbackItem,
  SharedLink,
  StoryArcBeat,
  WritingItem,
} from '../types';
import {
  createWriting,
  deleteProjectAndDetachChapters,
  deleteWriting,
  renameWritingTitle,
  reorderProjectChapters,
  updateProject,
  updateWritingDeadline,
} from '../services/firestoreService';
import {
  PROJECT_KIND_LABELS,
  STATUS_LABELS,
  buildCalmExcerpt,
  formatDateKeyIndonesian,
  formatIndonesianDate,
  getDeadlineNotice,
  getProjectKindLabel,
  getStatusLabel,
} from '../utils/formatters';
import {
  type ExportFormat,
  exportProjectManuscript,
} from '../utils/exportUtils';
import { CharacterCardsPanel } from './CharacterCardsPanel';
import { ConfirmDialog } from './ConfirmDialog';
import { ModalPortal } from './ModalPortal';
import { ReaderFeedbackPanel } from './ReaderFeedbackPanel';
import { ShareLinkModal } from './ShareLinkModal';
import { StoryArcPanel } from './StoryArcPanel';

interface ProjectWorkspaceViewProps {
  uid: string;
  displayName: string;
  project: ProjectItem;
  chapters: WritingItem[];
  characters: CharacterCard[];
  storyArcs: StoryArcBeat[];
  sharedLinks: SharedLink[];
  readerFeedback?: ReaderFeedbackItem[];
  onBack: () => void;
  onOpenWriting: (writingId: string) => void;
  onPreviewShare: (shareId: string) => void;
}

const PROJECT_KINDS: ProjectKind[] = [
  'novel',
  'antologi',
  'seri',
  'cerpen',
  'puisi',
  'artikel',
];
const STATUS_OPTIONS: IdeaStatus[] = [
  'benih',
  'dikembangkan',
  'draf',
  'editor',
  'selesai',
];

const EXPORT_FORMATS: Array<{ id: ExportFormat; label: string; desc: string }> = [
  { id: 'docx', label: 'Word (.docx)', desc: 'Naskah rapi per bab & format utuh' },
  { id: 'pdf', label: 'PDF (.pdf)', desc: 'Siap baca & cetak' },
  { id: 'html', label: 'HTML (.html)', desc: 'Dokumen web siap cetak' },
  { id: 'md', label: 'Markdown (.md)', desc: 'Heading # dan ##' },
  { id: 'txt', label: 'Teks Polos (.txt)', desc: 'Teks sederhana' },
];

function projectKindToWritingGenre(kind: ProjectKind): Genre {
  if (kind === 'puisi') return 'puisi';
  if (kind === 'artikel') return 'artikel';
  return 'cerpen';
}

export const ProjectWorkspaceView: React.FC<ProjectWorkspaceViewProps> = ({
  uid,
  displayName,
  project,
  chapters,
  characters,
  storyArcs,
  sharedLinks,
  readerFeedback = [],
  onBack,
  onOpenWriting,
  onPreviewShare,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'bab' | 'alur' | 'karakter' | 'masukan'>('bab');
  const [creatingChapter, setCreatingChapter] = useState(false);

  // Inline chapter rename
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [savingRename, setSavingRename] = useState(false);

  // Inline chapter deadline editing
  const [editingDeadlineId, setEditingDeadlineId] = useState<string | null>(null);
  const [chapterDeadlineVal, setChapterDeadlineVal] = useState('');
  const [savingChapterDeadline, setSavingChapterDeadline] = useState(false);

  // Export & Share Link menu
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  // Drag & drop reorder
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);

  // Edit project modal
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(project.title);
  const [editDescription, setEditDescription] = useState(project.description);
  const [editKind, setEditKind] = useState<ProjectKind>(project.kind);
  const [editStatus, setEditStatus] = useState<IdeaStatus>(project.status);
  const [editDeadline, setEditDeadline] = useState(project.deadline || '');
  const [savingProject, setSavingProject] = useState(false);
  const [projectError, setProjectError] = useState<string | null>(null);

  // Confirmations
  const [deleteChapterTarget, setDeleteChapterTarget] = useState<WritingItem | null>(null);
  const [deletingChapter, setDeletingChapter] = useState(false);
  const [deleteProjectConfirm, setDeleteProjectConfirm] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);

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

  const orderedChapters = useMemo(() => {
    return [...chapters].sort((a, b) => {
      if (a.chapterOrder !== b.chapterOrder) {
        return a.chapterOrder - b.chapterOrder;
      }
      return a.createdAtMs - b.createdAtMs;
    });
  }, [chapters]);

  const totalWords = useMemo(
    () => orderedChapters.reduce((sum, ch) => sum + (ch.wordCount || 0), 0),
    [orderedChapters]
  );

  // Calm reminders for project or chapter deadlines today/upcoming
  const projectDeadlineNotice = useMemo(
    () => (project.deadline && project.status !== 'selesai' ? getDeadlineNotice(project.deadline) : null),
    [project.deadline, project.status]
  );

  const urgentChapters = useMemo(() => {
    return orderedChapters
      .map((ch, idx) => {
        if (!ch.deadline || ch.status === 'selesai') return null;
        const notice = getDeadlineNotice(ch.deadline);
        if (!notice || notice.kind === 'future') return null;
        return { chapter: ch, index: idx, notice };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [orderedChapters]);

  const projectShareLink = useMemo(
    () =>
      sharedLinks.find(
        (l) => l.targetType === 'project' && l.targetId === project.id
      ) || null,
    [sharedLinks, project.id]
  );

  const projectFeedbackItems = useMemo(() => {
    const chapterIds = new Set(orderedChapters.map((c) => c.id));
    return readerFeedback.filter(
      (fb) => fb.targetId === project.id || chapterIds.has(fb.targetId)
    );
  }, [readerFeedback, project.id, orderedChapters]);

  const unreadProjectFeedback = useMemo(
    () => projectFeedbackItems.filter((fb) => !fb.isRead).length,
    [projectFeedbackItems]
  );

  async function handleExportProject(format: ExportFormat) {
    setExportingFormat(format);
    setExportMenuOpen(false);
    try {
      const metaParts = [
        getProjectKindLabel(project.kind),
        getStatusLabel(project.status),
        `${orderedChapters.length} bab`,
        `${totalWords.toLocaleString('id-ID')} kata`,
      ];
      await exportProjectManuscript(format, {
        title: project.title,
        description: project.description,
        metaLine: metaParts.join(' · '),
        chapters: orderedChapters.map((ch, idx) => ({
          orderLabel: `Bab ${idx + 1}`,
          title: ch.title.trim() || `Bab ${idx + 1}`,
          content: ch.content,
          statusLabel: getStatusLabel(ch.status),
          defaultFont: ch.editorFont || 'sans',
          defaultFontSize: ch.editorFontSize || 16,
        })),
      });
    } finally {
      setExportingFormat(null);
    }
  }

  async function handleAddChapter() {
    setCreatingChapter(true);
    try {
      const nextNum = orderedChapters.length + 1;
      const newId = await createWriting(uid, {
        title: '',
        content: '',
        notes: '',
        genre: projectKindToWritingGenre(project.kind),
        status: 'draf',
        templateName: '',
        projectId: project.id,
        chapterOrder: nextNum,
        editorFont: 'sans',
        editorFontSize: 16,
      });
      onOpenWriting(newId);
    } finally {
      setCreatingChapter(false);
    }
  }

  async function commitReorder(nextList: WritingItem[]) {
    setReordering(true);
    try {
      await reorderProjectChapters(
        uid,
        nextList.map((c) => c.id)
      );
    } finally {
      setReordering(false);
    }
  }

  async function handleMoveChapter(index: number, direction: -1 | 1) {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= orderedChapters.length) return;
    const copy = [...orderedChapters];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    await commitReorder(copy);
  }

  async function handleDropOnChapter(targetId: string) {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }
    const fromIdx = orderedChapters.findIndex((c) => c.id === draggedId);
    const toIdx = orderedChapters.findIndex((c) => c.id === targetId);
    setDraggedId(null);
    if (fromIdx === -1 || toIdx === -1) return;
    const copy = [...orderedChapters];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    await commitReorder(copy);
  }

  async function handleSaveRename(chapterId: string) {
    setSavingRename(true);
    try {
      await renameWritingTitle(uid, chapterId, renameValue.trim() || 'Bab Tanpa Judul');
      setRenamingId(null);
    } finally {
      setSavingRename(false);
    }
  }

  async function handleSaveChapterDeadline(chapterId: string, nextValue: string) {
    setSavingChapterDeadline(true);
    try {
      await updateWritingDeadline(uid, chapterId, nextValue);
      setEditingDeadlineId(null);
    } finally {
      setSavingChapterDeadline(false);
    }
  }

  async function handleSaveProjectInfo(e: React.FormEvent) {
    e.preventDefault();
    if (!editTitle.trim()) {
      setProjectError('Judul proyek wajib diisi.');
      return;
    }
    setSavingProject(true);
    setProjectError(null);
    try {
      await updateProject(uid, project.id, {
        title: editTitle,
        description: editDescription,
        kind: editKind,
        status: editStatus,
        deadline: editDeadline,
      });
      setEditOpen(false);
    } catch (err) {
      setProjectError(err instanceof Error ? err.message : 'Gagal memperbarui proyek.');
    } finally {
      setSavingProject(false);
    }
  }

  async function handleConfirmDeleteChapter() {
    if (!deleteChapterTarget) return;
    setDeletingChapter(true);
    try {
      await deleteWriting(uid, deleteChapterTarget.id);
      const remaining = orderedChapters.filter((c) => c.id !== deleteChapterTarget.id);
      if (remaining.length > 0) {
        await reorderProjectChapters(
          uid,
          remaining.map((c) => c.id)
        );
      }
      setDeleteChapterTarget(null);
    } finally {
      setDeletingChapter(false);
    }
  }

  async function handleConfirmDeleteProject() {
    setDeletingProject(true);
    try {
      await deleteProjectAndDetachChapters(
        uid,
        project.id,
        orderedChapters.map((c) => c.id)
      );
      setDeleteProjectConfirm(false);
      onBack();
    } finally {
      setDeletingProject(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6 min-w-0 w-full"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 border-b border-[#EAD2D6] dark:border-[#614F66]">
        <button
          type="button"
          onClick={onBack}
          className="tactile-btn min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs sm:text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-1.5 sm:gap-2 whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Semua Tulisan &amp; Proyek</span>
          <span className="sm:hidden">Kembali</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {/* Export compiled manuscript dropdown */}
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              disabled={Boolean(exportingFormat)}
              onClick={() => setExportMenuOpen((o) => !o)}
              className="min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
              aria-expanded={exportMenuOpen}
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {exportingFormat ? `Mengekspor .${exportingFormat}...` : 'Ekspor Naskah'}
              </span>
              <span className="sm:hidden">
                {exportingFormat ? `.${exportingFormat}...` : 'Ekspor'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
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
                      Ekspor &amp; Bagikan Proyek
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
                      onClick={() => void handleExportProject(fmt.id)}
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

                  <div className="my-1 border-t border-[#EAD2D6]/75 dark:border-[#614F66]" />

                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      setShareModalOpen(true);
                    }}
                    className="w-full min-h-[46px] px-3 py-2 rounded-xl text-left hover:bg-[#FBE8EB] dark:hover:bg-[#4D3947] flex items-start gap-2.5 transition-colors"
                  >
                    <Link2 className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="block text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                        Bagikan Link
                      </span>
                      <span className="block text-[11px] text-[#615165] dark:text-[#DDD0D9]">
                        {projectShareLink
                          ? projectShareLink.active
                            ? 'Tautan aktif · Salin atau kelola'
                            : 'Tautan dijeda · Kelola akses'
                          : 'Buat tautan baca-saja proyek'}
                      </span>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setEditTitle(project.title);
              setEditDescription(project.description);
              setEditKind(project.kind);
              setEditStatus(project.status);
              setEditDeadline(project.deadline || '');
              setProjectError(null);
              setEditOpen(true);
            }}
            className="min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Edit3 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Edit Info Proyek</span>
            <span className="sm:hidden">Edit</span>
          </button>

          <button
            type="button"
            onClick={() => setDeleteProjectConfirm(true)}
            className="min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-medium text-[#B0413E] dark:text-[#E89B8D] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Hapus Proyek</span>
            <span className="sm:hidden">Hapus</span>
          </button>
        </div>
      </div>

      {/* Calm Project Summary Card */}
      <section className="paper-surface rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 sm:p-8 space-y-4 min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
          <span className="font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
            {getProjectKindLabel(project.kind)}
          </span>
          <span aria-hidden="true">·</span>
          <span>{getStatusLabel(project.status)}</span>
          {project.deadline && formatDateKeyIndonesian(project.deadline) && (
            <>
              <span aria-hidden="true">·</span>
              <span>Deadline {formatDateKeyIndonesian(project.deadline)}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>Diperbarui {formatIndonesianDate(project.updatedAtMs)}</span>
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#3F3242] dark:text-[#F9F2F4] text-balance break-words">
            {project.title}
          </h1>
          {project.description && (
            <p className="text-sm sm:text-[15px] text-[#615165] dark:text-[#DDD0D9] leading-[1.75] max-w-prose whitespace-pre-line">
              {project.description}
            </p>
          )}
        </div>

        {/* Quiet, non-pressuring aggregate metrics */}
        <div className="pt-4 border-t border-[#EAD2D6]/75 dark:border-[#614F66] flex flex-wrap items-center gap-x-7 gap-y-2 text-sm text-[#3F3242] dark:text-[#F9F2F4]">
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-semibold font-mono-nums text-[#8E3E4B] dark:text-[#FDADB3]">
              {orderedChapters.length}
            </span>
            <span className="text-xs text-[#615165] dark:text-[#DDD0D9]">bab</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-semibold font-mono-nums text-[#3F3242] dark:text-[#F9F2F4]">
              {totalWords.toLocaleString('id-ID')}
            </span>
            <span className="text-xs text-[#615165] dark:text-[#DDD0D9]">
              total kata gabungan
            </span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-semibold font-mono-nums text-[#8E3E4B] dark:text-[#FDADB3]">
              {characters.length}
            </span>
            <span className="text-xs text-[#615165] dark:text-[#DDD0D9]">
              kartu karakter
            </span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-semibold font-mono-nums text-[#8E3E4B] dark:text-[#FDADB3]">
              {storyArcs.length}
            </span>
            <span className="text-xs text-[#615165] dark:text-[#DDD0D9]">
              poin alur
            </span>
          </div>
        </div>

        {/* Calm reminder notice if project or chapters have a deadline today/near */}
        {(projectDeadlineNotice && projectDeadlineNotice.kind !== 'future') ||
        urgentChapters.length > 0 ? (
          <div className="rounded-2xl bg-[#FBE8EB] dark:bg-[#4D3947] border border-[#EAD2D6] dark:border-[#614F66] p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span>Catatan jadwal proyek ini</span>
            </div>
            <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
              {projectDeadlineNotice && projectDeadlineNotice.kind !== 'future'
                ? `Target proyek: ${projectDeadlineNotice.label}. `
                : ''}
              {urgentChapters.length > 0
                ? `${urgentChapters.length} bab tercatat pada rentang jadwal dekat. `
                : ''}
              Bebas disesuaikan ulang kapan saja.
            </p>
          </div>
        ) : null}
      </section>

      {/* Project Internal Sub-Tabs */}
      <div className="pt-6 border-t border-[#EAD2D6] dark:border-[#614F66] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:inline-flex sm:flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F5E5E8] dark:bg-[#342937] border border-[#EAD2D6] dark:border-[#614F66] w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveSubTab('bab')}
            className={`min-h-[42px] px-2.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap min-w-0 ${
              activeSubTab === 'bab'
                ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
            }`}
          >
            <BookOpen className={`w-4 h-4 shrink-0 ${activeSubTab === 'bab' ? 'text-[#8E3E4B] dark:text-[#FDADB3]' : ''}`} />
            <span className="truncate">Bab ({orderedChapters.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('alur')}
            className={`min-h-[42px] px-2.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap min-w-0 ${
              activeSubTab === 'alur'
                ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
            }`}
          >
            <GitBranch className={`w-4 h-4 shrink-0 ${activeSubTab === 'alur' ? 'text-[#8E3E4B] dark:text-[#FDADB3]' : ''}`} />
            <span className="truncate">Alur ({storyArcs.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('karakter')}
            className={`min-h-[42px] px-2.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap min-w-0 ${
              activeSubTab === 'karakter'
                ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
            }`}
          >
            <Users className={`w-4 h-4 shrink-0 ${activeSubTab === 'karakter' ? 'text-[#8E3E4B] dark:text-[#FDADB3]' : ''}`} />
            <span className="truncate">Karakter ({characters.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('masukan')}
            className={`min-h-[42px] px-2.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap min-w-0 ${
              activeSubTab === 'masukan'
                ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
            }`}
          >
            <MessageSquareText className={`w-4 h-4 shrink-0 ${activeSubTab === 'masukan' ? 'text-[#8E3E4B] dark:text-[#FDADB3]' : ''}`} />
            <span className="truncate">
              Masukan ({projectFeedbackItems.length}
              {unreadProjectFeedback > 0 ? ` · ${unreadProjectFeedback} baru` : ''})
            </span>
          </button>
        </div>

        {activeSubTab === 'bab' && (
          <button
            type="button"
            disabled={creatingChapter}
            onClick={() => void handleAddChapter()}
            className="tactile-btn w-full sm:w-auto min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>{creatingChapter ? 'Menyiapkan Bab...' : 'Tambah Bab'}</span>
          </button>
        )}
      </div>

      {/* Sub-tab Content */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeSubTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="min-w-0 w-full"
        >
      {activeSubTab === 'bab' ? (
        orderedChapters.length === 0 ? (
          <div className="paper-surface rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-9 text-center space-y-3">
            <p className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
              Proyek ini belum memiliki bab
            </p>
            <p className="text-sm text-[#615165] dark:text-[#DDD0D9] max-w-md mx-auto leading-relaxed">
              Tambahkan Bab 1 untuk mulai menulis. Urutan bab bisa kamu geser atau atur ulang
              kapan saja nanti.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
              Seret bab atau pakai tombol naik/turun untuk mengatur urutan. {reordering ? 'Menyimpan urutan...' : ''}
            </p>
            {orderedChapters.map((chapter, index) => {
              const isRenaming = renamingId === chapter.id;
              const isEditingDeadline = editingDeadlineId === chapter.id;
              const deadlineNotice = chapter.deadline
                ? getDeadlineNotice(chapter.deadline)
                : null;

              return (
                <article
                  key={chapter.id}
                  draggable={!isRenaming && !isEditingDeadline}
                  onDragStart={() => setDraggedId(chapter.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => void handleDropOnChapter(chapter.id)}
                  className={`paper-surface warm-interactive-card rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0 ${
                    draggedId === chapter.id
                      ? 'border-[#FDADB3] dark:border-[#FDADB3] opacity-75'
                      : 'border-[#EAD2D6] dark:border-[#614F66] hover:border-[#FDADB3]/80 dark:hover:border-[#FDADB3]/80'
                  }`}
                >
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <span
                      className="hidden sm:flex min-h-[40px] items-center text-[#857389] dark:text-[#B7A4B3] cursor-grab shrink-0"
                      title="Seret untuk mengubah urutan bab"
                      aria-hidden="true"
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>

                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                        <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3] font-mono-nums">
                          Bab {index + 1}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{getStatusLabel(chapter.status)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-nums">{chapter.wordCount} kata</span>
                        {deadlineNotice && chapter.status !== 'selesai' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                deadlineNotice.kind === 'today'
                                  ? 'font-semibold text-[#8E3E4B] dark:text-[#FDADB3]'
                                  : deadlineNotice.kind === 'upcoming' || deadlineNotice.kind === 'past'
                                    ? 'font-medium text-[#8E3E4B] dark:text-[#FDADB3]'
                                    : ''
                              }
                            >
                              Deadline {deadlineNotice.label}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{formatIndonesianDate(chapter.updatedAtMs)}</span>
                      </div>

                      {isRenaming ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            autoFocus
                            maxLength={200}
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleSaveRename(chapter.id);
                              } else if (e.key === 'Escape') {
                                setRenamingId(null);
                              }
                            }}
                            className="w-full sm:flex-1 sm:min-w-[180px] min-w-0 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4]"
                          />
                          <button
                            type="button"
                            disabled={savingRename}
                            onClick={() => void handleSaveRename(chapter.id)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Simpan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-xs text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                          >
                            Batal
                          </button>
                        </div>
                      ) : isEditingDeadline ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="date"
                            value={chapterDeadlineVal}
                            onChange={(e) => setChapterDeadlineVal(e.target.value)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-xs text-[#3F3242] dark:text-[#F9F2F4]"
                          />
                          <button
                            type="button"
                            disabled={savingChapterDeadline}
                            onClick={() =>
                              void handleSaveChapterDeadline(chapter.id, chapterDeadlineVal)
                            }
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold"
                          >
                            {savingChapterDeadline ? 'Menyimpan...' : 'Simpan Tanggal'}
                          </button>
                          {chapter.deadline && (
                            <button
                              type="button"
                              disabled={savingChapterDeadline}
                              onClick={() => void handleSaveChapterDeadline(chapter.id, '')}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-xs text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                            >
                              Hapus Tanggal
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setEditingDeadlineId(null)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs text-[#615165] dark:text-[#DDD0D9]"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenWriting(chapter.id)}
                          className="text-left block w-full group"
                        >
                          <h3 className="font-display text-lg sm:text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4] group-hover:text-[#8E3E4B] dark:group-hover:text-[#FDADB3] transition-colors truncate">
                            {chapter.title.trim() || `Bab ${index + 1}`}
                          </h3>
                          <p className="text-xs sm:text-sm text-[#615165] dark:text-[#DDD0D9] line-clamp-1 mt-0.5">
                            {buildCalmExcerpt(chapter.content, 120) ||
                              'Bab ini masih kosong—ketuk untuk mulai menulis.'}
                          </p>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Chapter Controls */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={index === 0 || reordering}
                      onClick={() => void handleMoveChapter(index, -1)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] disabled:opacity-35"
                      aria-label={`Naikkan urutan ${chapter.title || `Bab ${index + 1}`}`}
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={index === orderedChapters.length - 1 || reordering}
                      onClick={() => void handleMoveChapter(index, 1)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] disabled:opacity-35"
                      aria-label={`Turunkan urutan ${chapter.title || `Bab ${index + 1}`}`}
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(null);
                        setEditingDeadlineId(
                          editingDeadlineId === chapter.id ? null : chapter.id
                        );
                        setChapterDeadlineVal(chapter.deadline || '');
                      }}
                      className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors ${
                        chapter.deadline
                          ? 'text-[#8E3E4B] dark:text-[#FDADB3] hover:bg-[#FBE8EB] dark:hover:bg-[#4D3947]'
                          : 'text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]'
                      }`}
                      aria-label={`Atur deadline ${chapter.title || `Bab ${index + 1}`}`}
                      title="Atur deadline bab"
                    >
                      <Calendar className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingDeadlineId(null);
                        setRenamingId(chapter.id);
                        setRenameValue(chapter.title);
                      }}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                      aria-label={`Ganti judul ${chapter.title || `Bab ${index + 1}`}`}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenWriting(chapter.id)}
                      className="tactile-btn min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FBE8EB] dark:bg-[#4D3947] hover:bg-[#FDADB3]/45 dark:hover:bg-[#56455A] border border-[#EAD2D6] dark:border-[#614F66] text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <PenLine className="w-3.5 h-3.5" />
                      <span>Tulis</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteChapterTarget(chapter)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#B0413E] dark:text-[#E89B8D] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                      aria-label={`Hapus ${chapter.title || `Bab ${index + 1}`}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : activeSubTab === 'alur' ? (
        <StoryArcPanel
          uid={uid}
          projectId={project.id}
          storyArcs={storyArcs}
          chapters={orderedChapters}
          onOpenWriting={onOpenWriting}
        />
      ) : activeSubTab === 'karakter' ? (
        <CharacterCardsPanel
          uid={uid}
          projectId={project.id}
          characters={characters}
          variant="full"
        />
      ) : (
        <ReaderFeedbackPanel
          items={projectFeedbackItems}
          onOpenShareModal={() => setShareModalOpen(true)}
          hasActiveShare={Boolean(projectShareLink?.active)}
          variant="full"
        />
      )}
        </motion.div>
      </AnimatePresence>

      {/* Modal Edit Info Proyek */}
      {editOpen && (
        <ModalPortal>
          <div
            className="rc-modal-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-project-modal-title"
          >
            <form
              onSubmit={(e) => void handleSaveProjectInfo(e)}
              className="rc-modal-panel paper-surface w-full max-w-full sm:max-w-lg max-h-[calc(100dvh-1.5rem)] sm:max-h-[88dvh] box-border overflow-hidden flex flex-col rounded-2xl sm:rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] shadow-xl"
            >
              <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6 border-b border-[#EAD2D6]/75 dark:border-[#614F66] shrink-0">
                <h2
                  id="edit-project-modal-title"
                  className="font-display text-lg sm:text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
                >
                  Edit Info Proyek
                </h2>
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="min-h-[42px] min-w-[42px] -mr-1.5 flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] shrink-0"
                  aria-label="Tutup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-6 space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-project-title-input"
                    className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                  >
                    Judul Proyek
                  </label>
                  <input
                    id="edit-project-title-input"
                    type="text"
                    required
                    maxLength={160}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="block w-full min-w-0 box-border min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/45"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5 min-w-0">
                    <label
                      htmlFor="edit-project-kind-select"
                      className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                    >
                      Bentuk Proyek
                    </label>
                    <select
                      id="edit-project-kind-select"
                      value={editKind}
                      onChange={(e) => setEditKind(e.target.value as ProjectKind)}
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
                      htmlFor="edit-project-status-select"
                      className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                    >
                      Status
                    </label>
                    <select
                      id="edit-project-status-select"
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as IdeaStatus)}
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
                      htmlFor="edit-project-deadline-input"
                      className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                    >
                      Tanggal Deadline (opsional)
                    </label>
                    {editDeadline && (
                      <button
                        type="button"
                        onClick={() => setEditDeadline('')}
                        className="text-xs text-[#615165] dark:text-[#DDD0D9] hover:underline"
                      >
                        Kosongkan
                      </button>
                    )}
                  </div>
                  <input
                    id="edit-project-deadline-input"
                    type="date"
                    value={editDeadline}
                    onChange={(e) => setEditDeadline(e.target.value)}
                    className="block w-full min-w-0 box-border min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/45"
                  />
                </div>

                <div className="space-y-1.5 min-w-0">
                  <label
                    htmlFor="edit-project-desc-input"
                    className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                  >
                    Premis atau Catatan Singkat Proyek
                  </label>
                  <textarea
                    id="edit-project-desc-input"
                    rows={4}
                    maxLength={2000}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="block w-full min-w-0 box-border min-h-[104px] p-3.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm leading-relaxed text-[#3F3242] dark:text-[#F9F2F4] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/45"
                  />
                </div>

                {projectError && (
                  <p className="text-sm text-[#B0413E] dark:text-[#E89B8D]">{projectError}</p>
                )}
              </div>

              <div className="px-5 py-4 sm:px-6 border-t border-[#EAD2D6]/75 dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="tactile-btn w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingProject}
                  className="tactile-btn w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold disabled:opacity-60 whitespace-nowrap"
                >
                  {savingProject ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      <ConfirmDialog
        open={Boolean(deleteChapterTarget)}
        title="Hapus bab ini?"
        description={`Bab "${deleteChapterTarget?.title || ''}" beserta isinya akan dihapus permanen.`}
        confirmLabel="Hapus Bab"
        destructive
        busy={deletingChapter}
        onConfirm={() => void handleConfirmDeleteChapter()}
        onCancel={() => setDeleteChapterTarget(null)}
      />

      <ConfirmDialog
        open={deleteProjectConfirm}
        title="Hapus wadah proyek ini?"
        description={
          orderedChapters.length > 0
            ? `Wadah proyek "${project.title}" dan ${characters.length} kartu karakternya akan dihapus. ${orderedChapters.length} bab tulisan di dalamnya tetap aman dan dipindahkan menjadi draf.`
            : `Proyek "${project.title}" beserta kartu karakternya akan dihapus.`
        }
        confirmLabel="Hapus Proyek"
        destructive
        busy={deletingProject}
        onConfirm={() => void handleConfirmDeleteProject()}
        onCancel={() => setDeleteProjectConfirm(false)}
      />

      <ShareLinkModal
        open={shareModalOpen}
        uid={uid}
        targetType="project"
        targetId={project.id}
        title={project.title}
        subtitle={getProjectKindLabel(project.kind)}
        defaultAuthorName={displayName}
        content={project.description}
        chapters={orderedChapters.map((ch, idx) => ({
          orderLabel: `Bab ${idx + 1}`,
          title: ch.title.trim() || `Bab ${idx + 1}`,
          content: ch.content,
          editorFont: ch.editorFont || 'sans',
          editorFontSize: ch.editorFontSize || 16,
        }))}
        existingLink={projectShareLink}
        onClose={() => setShareModalOpen(false)}
        onOpenPreview={(shareId) => {
          setShareModalOpen(false);
          onPreviewShare(shareId);
        }}
      />
    </motion.div>
  );
};
