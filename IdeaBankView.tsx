import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calendar,
  Check,
  ChevronRight,
  Edit3,
  Folder,
  FolderOpen,
  Lightbulb,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { IdeaItem } from '../types';
import {
  createIdea,
  deleteIdea,
  updateIdea,
} from '../services/firestoreService';
import {
  combineLegacyIdeaText,
  deriveIdeaTitle,
  formatFullDateKeyIndonesian,
  formatMonthKeyIndonesian,
  getLocalDateKey,
  getMonthKeyFromDateKey,
} from '../utils/formatters';
import { ConfirmDialog } from './ConfirmDialog';
import { ModalPortal } from './ModalPortal';

interface IdeaBankViewProps {
  uid: string;
  ideas: IdeaItem[];
  openCreateModalSignal: number;
}

interface MonthFolderGroup {
  monthKey: string;
  label: string;
  ideas: IdeaItem[];
}

function formatSingleLineIdea(title: string, notes: string): string {
  return combineLegacyIdeaText(title, notes).replace(/\s+/g, ' ').trim();
}

export const IdeaBankView: React.FC<IdeaBankViewProps> = ({
  uid,
  ideas,
  openCreateModalSignal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>({});

  const [formOpen, setFormOpen] = useState(false);
  const [editingIdea, setEditingIdea] = useState<IdeaItem | null>(null);
  const [ideaText, setIdeaText] = useState('');
  const [writtenDate, setWrittenDate] = useState(() => getLocalDateKey());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<IdeaItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [ideaFeedback, setIdeaFeedback] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  function showIdeaWhisper(message: string) {
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setIdeaFeedback(message);
    feedbackTimerRef.current = window.setTimeout(() => {
      setIdeaFeedback(null);
      feedbackTimerRef.current = null;
    }, 2800);
  }

  // Auto-adjust textarea height so full 1-2 sentence idea stays visible without horizontal scroll
  useEffect(() => {
    if (!formOpen) return;
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [formOpen, ideaText]);

  // Open create modal when triggered from Beranda quick button
  const lastSignalRef = React.useRef(openCreateModalSignal);
  useEffect(() => {
    if (openCreateModalSignal !== lastSignalRef.current) {
      lastSignalRef.current = openCreateModalSignal;
      openNewForm();
    }
  }, [openCreateModalSignal]);

  function openNewForm() {
    setEditingIdea(null);
    setIdeaText('');
    setWrittenDate(getLocalDateKey());
    setFormError(null);
    setFormOpen(true);
  }

  function openEditForm(idea: IdeaItem) {
    setEditingIdea(idea);
    setIdeaText(formatSingleLineIdea(idea.title, idea.notes));
    setWrittenDate(idea.dateKey || getLocalDateKey(new Date(idea.createdAtMs)));
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSaveForm(e: React.FormEvent) {
    e.preventDefault();
    const cleanText = ideaText.replace(/\s+/g, ' ').trim();
    if (!cleanText) {
      setFormError('Tuliskan ide singkatmu terlebih dahulu.');
      return;
    }

    const derivedTitle = deriveIdeaTitle(cleanText, 'Ide Tanpa Judul');
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(writtenDate)
      ? writtenDate
      : getLocalDateKey();
    const targetMonthKey = getMonthKeyFromDateKey(cleanDate);

    setSaving(true);
    setFormError(null);
    try {
      if (editingIdea) {
        await updateIdea(uid, editingIdea.id, {
          title: derivedTitle,
          notes: cleanText,
          dateKey: cleanDate,
          status: editingIdea.status || 'benih',
          tags: editingIdea.tags,
        });
      } else {
        await createIdea(uid, {
          title: derivedTitle,
          notes: cleanText,
          dateKey: cleanDate,
          status: 'benih',
          tags: [],
        });
      }
      setExpandedMonths((prev) => ({ ...prev, [targetMonthKey]: true }));
      setFormOpen(false);
      const folderLabel = formatMonthKeyIndonesian(targetMonthKey) || targetMonthKey;
      showIdeaWhisper(
        editingIdea
          ? `Ide diperbarui di folder ${folderLabel}`
          : `Ide tersimpan di folder ${folderLabel}`
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan ide.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteIdea(uid, deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const filteredIdeas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...ideas]
      .filter((idea) => {
        if (!q) return true;
        const resolvedDateKey = idea.dateKey || getLocalDateKey(new Date(idea.createdAtMs));
        const fullDateText = formatFullDateKeyIndonesian(resolvedDateKey, idea.createdAtMs).toLowerCase();
        const monthText = formatMonthKeyIndonesian(
          getMonthKeyFromDateKey(resolvedDateKey, idea.createdAtMs)
        ).toLowerCase();
        const singleLine = formatSingleLineIdea(idea.title, idea.notes).toLowerCase();
        return (
          singleLine.includes(q) ||
          resolvedDateKey.toLowerCase().includes(q) ||
          fullDateText.includes(q) ||
          monthText.includes(q)
        );
      })
      .sort((a, b) => {
        const keyA = a.dateKey || getLocalDateKey(new Date(a.createdAtMs));
        const keyB = b.dateKey || getLocalDateKey(new Date(b.createdAtMs));
        if (keyA !== keyB) return keyB.localeCompare(keyA);
        return b.updatedAtMs - a.updatedAtMs;
      });
  }, [ideas, searchQuery]);

  const monthGroups = useMemo<MonthFolderGroup[]>(() => {
    const grouped = new Map<string, IdeaItem[]>();

    filteredIdeas.forEach((idea) => {
      const resolvedDateKey = idea.dateKey || getLocalDateKey(new Date(idea.createdAtMs));
      const monthKey = getMonthKeyFromDateKey(resolvedDateKey, idea.createdAtMs);
      const list = grouped.get(monthKey);
      if (list) {
        list.push(idea);
      } else {
        grouped.set(monthKey, [idea]);
      }
    });

    return Array.from(grouped.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([monthKey, items]) => ({
        monthKey,
        label: formatMonthKeyIndonesian(monthKey) || monthKey,
        ideas: items,
      }));
  }, [filteredIdeas]);

  // Open the newest month folder automatically by default when none of the visible folders have state yet
  useEffect(() => {
    if (monthGroups.length === 0) return;
    setExpandedMonths((prev) => {
      const hasAnyVisibleKey = monthGroups.some((group) => group.monthKey in prev);
      if (hasAnyVisibleKey) return prev;
      return { ...prev, [monthGroups[0].monthKey]: true };
    });
  }, [monthGroups]);

  function toggleMonthFolder(monthKey: string) {
    setExpandedMonths((prev) => ({
      ...prev,
      [monthKey]: !prev[monthKey],
    }));
  }

  const hasActiveSearch = searchQuery.trim().length > 0;
  const selectedDatePreview = formatFullDateKeyIndonesian(writtenDate);

  return (
    <div className="space-y-6 sm:space-y-7 min-w-0 w-full max-w-full overflow-x-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 min-w-0">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#FBE8EB] dark:bg-[#4D3947] border border-[#FDADB3]/70 dark:border-[#FDADB3]/55 text-[#8E3E4B] dark:text-[#FDADB3] flex items-center justify-center shrink-0">
              <Lightbulb className="w-4 h-4" />
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
              Ide
            </h1>
          </div>
          <p className="text-sm text-[#615165] dark:text-[#DDD0D9] max-w-xl leading-relaxed">
            Ruang tersendiri untuk mencatat gagasan singkat dalam satu atau dua kalimat, tersusun
            rapi sesuai hari dan bulan penulisanmu.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewForm}
          className="tactile-btn w-full sm:w-auto min-h-[46px] sm:min-h-[48px] px-5 py-3 rounded-2xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Catat Ide Baru</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="pt-6 border-t border-[#EAD2D6] dark:border-[#614F66] space-y-3">
        <div className="relative w-full">
          <Search className="w-4 h-4 text-[#615165] dark:text-[#DDD0D9] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari isi ide, hari, bulan, atau tanggal..."
            className="w-full min-h-[46px] pl-11 pr-4 py-2.5 rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/45 dark:focus:ring-[#FDADB3]/45"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 min-h-[20px]">
          {filteredIdeas.length > 0 ? (
            <p className="text-xs text-[#615165] dark:text-[#DDD0D9] font-mono-nums">
              {filteredIdeas.length} ide tersimpan dalam {monthGroups.length} folder bulan · Diurutkan
              dari tanggal penulisan terbaru
            </p>
          ) : (
            <span />
          )}

          <AnimatePresence>
            {ideaFeedback && (
              <motion.span
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
                role="status"
                aria-live="polite"
                className="text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3] flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{ideaFeedback}</span>
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Monthly Folders */}
      {monthGroups.length === 0 ? (
        <div className="paper-surface rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-9 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
            {ideas.length === 0
              ? 'Belum ada catatan ide di sini'
              : 'Tidak ada ide yang cocok dengan pencarianmu'}
          </p>
          <p className="text-sm text-[#615165] dark:text-[#DDD0D9] max-w-md mx-auto leading-relaxed">
            {ideas.length === 0
              ? 'Mulai dari satu atau dua kalimat singkat tentang hal menarik yang terlintas hari ini.'
              : 'Coba ubah kata kunci pencarian atau kosongkan kolom cari untuk melihat semua folder bulan.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {monthGroups.map((group) => {
            const isExpanded = hasActiveSearch ? true : Boolean(expandedMonths[group.monthKey]);

            return (
              <section
                key={group.monthKey}
                aria-label={`Folder bulan ${group.label}`}
                className="shelf-surface rounded-3xl bg-[#F5E5E8]/75 dark:bg-[#342937]/85 border border-[#EAD2D6] dark:border-[#614F66] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleMonthFolder(group.monthKey)}
                  aria-expanded={isExpanded}
                  className="w-full min-h-[56px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-[#FBE8EB]/70 dark:hover:bg-[#56455A]/70"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
                        isExpanded
                          ? 'bg-[#FBE8EB] dark:bg-[#4D3947] border-[#FDADB3]/75 dark:border-[#FDADB3]/75 text-[#8E3E4B] dark:text-[#FDADB3]'
                          : 'bg-[#FFF9FA] dark:bg-[#4B3C4F] border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9]'
                      }`}
                    >
                      {isExpanded ? (
                        <FolderOpen className="w-4 h-4" />
                      ) : (
                        <Folder className="w-4 h-4" />
                      )}
                    </span>
                    <h2 className="font-display text-lg sm:text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4] truncate">
                      {group.label}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-xs sm:text-sm font-medium text-[#615165] dark:text-[#DDD0D9] font-mono-nums whitespace-nowrap">
                      {group.ideas.length} ide
                    </span>
                    <motion.span
                      animate={{ rotate: isExpanded ? 90 : 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="inline-flex items-center justify-center"
                    >
                      <ChevronRight className="w-4 h-4 text-[#615165] dark:text-[#DDD0D9]" />
                    </motion.span>
                  </div>
                </button>

                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      key="folder-body"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-[#EAD2D6]/85 dark:border-[#614F66] px-3 sm:px-5 py-3.5 space-y-2.5 min-w-0">
                        {group.ideas.map((idea) => {
                          const resolvedDateKey =
                            idea.dateKey || getLocalDateKey(new Date(idea.createdAtMs));
                          const dateDisplay = formatFullDateKeyIndonesian(
                            resolvedDateKey,
                            idea.createdAtMs
                          );
                          const singleLineText =
                            formatSingleLineIdea(idea.title, idea.notes) || 'Ide Tanpa Judul';

                          return (
                            <article
                              key={idea.id}
                              className="paper-surface warm-interactive-card rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] hover:border-[#FDADB3]/80 dark:hover:border-[#FDADB3]/80 px-3 py-2.5 sm:px-5 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-3 min-w-0 w-full max-w-full"
                            >
                              <button
                                type="button"
                                onClick={() => openEditForm(idea)}
                                className="min-w-0 flex-1 overflow-hidden text-left space-y-1 py-0.5 group"
                                title={singleLineText}
                              >
                                <div className="flex items-center gap-1.5 text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3] min-w-0">
                                  <Calendar className="w-3.5 h-3.5 shrink-0 opacity-90" />
                                  <span className="truncate">{dateDisplay}</span>
                                </div>

                                <p className="text-sm sm:text-[15px] font-medium text-[#3F3242] dark:text-[#F9F2F4] leading-snug line-clamp-2 sm:truncate break-words group-hover:text-[#8E3E4B] dark:group-hover:text-[#FDADB3] transition-colors">
                                  {singleLineText}
                                </p>
                              </button>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditForm(idea)}
                                  className="tactile-btn min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                                  aria-label={`Edit ide ${singleLineText}`}
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(idea)}
                                  className="tactile-btn min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-xl text-[#B0413E] dark:text-[#E89B8D] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                                  aria-label={`Hapus ide ${singleLineText}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            );
          })}
        </div>
      )}

      {/* Modal Form Tambah / Edit Ide */}
      {formOpen && (
        <ModalPortal>
          <div
            className="rc-modal-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="idea-form-title"
          >
            <form
              onSubmit={(e) => void handleSaveForm(e)}
              className="rc-modal-panel paper-surface w-full max-w-full sm:max-w-lg max-h-[calc(100dvh-1.5rem)] sm:max-h-[88dvh] box-border overflow-hidden flex flex-col rounded-2xl sm:rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] shadow-xl"
            >
              <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6 border-b border-[#EAD2D6]/80 dark:border-[#614F66] shrink-0 min-w-0">
                <h2
                  id="idea-form-title"
                  className="font-display text-lg sm:text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4] truncate"
                >
                  {editingIdea ? 'Edit Ide' : 'Catat Ide Baru'}
                </h2>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[42px] min-w-[42px] -mr-1.5 flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] shrink-0"
                  aria-label="Tutup form"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-5 py-4 sm:px-6 space-y-5">
                {/* 1. Isi Ide (Bungkus baris otomatis, 1-2 kalimat singkat) */}
                <div className="space-y-2 min-w-0">
                  <label
                    htmlFor="idea-content-input"
                    className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                  >
                    Isi Ide
                  </label>
                  <textarea
                    ref={textareaRef}
                    id="idea-content-input"
                    rows={3}
                    required
                    maxLength={320}
                    value={ideaText}
                    onChange={(e) => setIdeaText(e.target.value.replace(/[\r\n]+/g, ' '))}
                    placeholder="Contoh: Penjaga stasiun tua menyimpan jam saku yang selalu berhenti pukul empat sore."
                    className="block w-full max-w-full min-w-0 box-border min-h-[96px] max-h-[180px] px-3.5 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm leading-relaxed text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] whitespace-pre-wrap break-words overflow-x-hidden overflow-y-auto resize-none focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/45 dark:focus:ring-[#FDADB3]/45"
                  />
                  <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                    Tulis ringkas cukup satu atau dua kalimat singkat.
                  </p>
                </div>

                {/* 2. Tanggal Hari Ditulis */}
                <div className="space-y-2 min-w-0">
                  <label
                    htmlFor="idea-date-input"
                    className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                  >
                    Tanggal Hari Ditulis
                  </label>
                  <input
                    id="idea-date-input"
                    type="date"
                    required
                    value={writtenDate}
                    onChange={(e) => setWrittenDate(e.target.value)}
                    className="block w-full max-w-full min-w-0 box-border min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/45 dark:focus:ring-[#FDADB3]/45"
                  />
                  {selectedDatePreview && (
                    <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed break-words">
                      Masuk ke folder bulan sesuai tanggal:{' '}
                      <span className="font-medium text-[#3F3242] dark:text-[#F9F2F4]">
                        {selectedDatePreview}
                      </span>
                    </p>
                  )}
                </div>

                {formError && (
                  <p className="text-sm text-[#B0413E] dark:text-[#E89B8D] break-words">{formError}</p>
                )}
              </div>

              <div className="px-5 py-4 sm:px-6 border-t border-[#EAD2D6]/75 dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] shrink-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="tactile-btn w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="tactile-btn w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold disabled:opacity-60 whitespace-nowrap"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Ide'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus ide ini?"
        description={`Ide "${deleteTarget?.title || ''}" akan dihapus dari daftar Idemu.`}
        confirmLabel="Hapus Ide"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
