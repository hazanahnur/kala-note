import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Edit3,
  GitBranch,
  GripVertical,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { StoryArcBeat, WritingItem } from '../types';
import {
  createStoryArcBeat,
  deleteStoryArcBeat,
  reorderProjectStoryArcs,
  updateStoryArcBeat,
} from '../services/firestoreService';
import { STORY_ARC_STAGE_PRESETS } from '../utils/formatters';
import { ConfirmDialog } from './ConfirmDialog';
import { ModalPortal } from './ModalPortal';

interface StoryArcPanelProps {
  uid: string;
  projectId: string;
  storyArcs: StoryArcBeat[];
  chapters: WritingItem[];
  onOpenWriting: (writingId: string) => void;
}

export const StoryArcPanel: React.FC<StoryArcPanelProps> = ({
  uid,
  projectId,
  storyArcs,
  chapters,
  onOpenWriting,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBeat, setEditingBeat] = useState<StoryArcBeat | null>(null);
  const [title, setTitle] = useState('');
  const [stage, setStage] = useState('');
  const [summary, setSummary] = useState('');
  const [linkedChapterId, setLinkedChapterId] = useState('');
  const [linkedChapterNote, setLinkedChapterNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<StoryArcBeat | null>(null);
  const [deleting, setDeleting] = useState(false);

  const chapterMap = useMemo(() => {
    const map = new Map<string, { chapter: WritingItem; index: number }>();
    chapters.forEach((ch, idx) => {
      map.set(ch.id, { chapter: ch, index: idx });
    });
    return map;
  }, [chapters]);

  function openNewModal() {
    setEditingBeat(null);
    setTitle('');
    setStage('');
    setSummary('');
    setLinkedChapterId('');
    setLinkedChapterNote('');
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(beat: StoryArcBeat) {
    setEditingBeat(beat);
    setTitle(beat.title);
    setStage(beat.stage);
    setSummary(beat.summary);
    setLinkedChapterId(beat.linkedChapterId);
    setLinkedChapterNote(beat.linkedChapterNote);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Judul poin alur cerita wajib diisi.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const validChapterId =
        linkedChapterId && chapterMap.has(linkedChapterId) ? linkedChapterId : '';

      if (editingBeat) {
        await updateStoryArcBeat(uid, projectId, editingBeat.id, {
          title,
          stage,
          summary,
          linkedChapterId: validChapterId,
          linkedChapterNote,
        });
      } else {
        await createStoryArcBeat(uid, projectId, {
          title,
          stage,
          summary,
          linkedChapterId: validChapterId,
          linkedChapterNote,
          order: storyArcs.length + 1,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan alur cerita.');
    } finally {
      setSaving(false);
    }
  }

  async function commitReorder(nextList: StoryArcBeat[]) {
    setReordering(true);
    try {
      await reorderProjectStoryArcs(
        uid,
        projectId,
        nextList.map((item) => item.id)
      );
    } finally {
      setReordering(false);
    }
  }

  async function handleMoveBeat(index: number, direction: -1 | 1) {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= storyArcs.length) return;
    const copy = [...storyArcs];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    await commitReorder(copy);
  }

  async function handleDropOnBeat(targetId: string) {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }
    const fromIdx = storyArcs.findIndex((b) => b.id === draggedId);
    const toIdx = storyArcs.findIndex((b) => b.id === targetId);
    setDraggedId(null);
    if (fromIdx === -1 || toIdx === -1) return;
    const copy = [...storyArcs];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    await commitReorder(copy);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteStoryArcBeat(uid, projectId, deleteTarget.id);
      const remaining = storyArcs.filter((b) => b.id !== deleteTarget.id);
      if (remaining.length > 0) {
        await reorderProjectStoryArcs(
          uid,
          projectId,
          remaining.map((b) => b.id)
        );
      }
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4 min-w-0 w-full">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EAD2D6]/85 dark:border-[#614F66]">
        <div className="space-y-0.5">
          <h2 className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
            Alur Cerita
          </h2>
          <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
            Catat perkembangan plot, titik balik, atau adegan penting secara bebas tanpa aturan kaku.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewModal}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Poin Alur</span>
        </button>
      </div>

      {storyArcs.length === 0 ? (
        <div className="rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-9 text-center space-y-3 shadow-xs">
          <GitBranch className="w-6 h-6 mx-auto text-[#8E3E4B] dark:text-[#FDADB3]" />
          <p className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
            Belum ada catatan alur cerita
          </p>
          <p className="text-sm text-[#615165] dark:text-[#DDD0D9] max-w-md mx-auto leading-relaxed">
            Mulai dari premis pembuka, konflik utama, atau adegan apa pun yang terlintas. Urutannya
            bisa kamu susun ulang kapan saja.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
            Seret kartu atau pakai tombol naik/turun untuk mengatur urutan alur.{' '}
            {reordering ? 'Menyimpan urutan...' : ''}
          </p>

          {storyArcs.map((beat, index) => {
            const linkedInfo = beat.linkedChapterId
              ? chapterMap.get(beat.linkedChapterId)
              : undefined;
            return (
              <article
                key={beat.id}
                draggable
                onDragStart={() => setDraggedId(beat.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => void handleDropOnBeat(beat.id)}
                className={`rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 transition-colors shadow-xs min-w-0 break-words ${
                  draggedId === beat.id
                    ? 'border-[#FDADB3] dark:border-[#FDADB3] opacity-75'
                    : 'border-[#EAD2D6] dark:border-[#614F66]'
                }`}
              >
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <span
                    className="hidden sm:flex min-h-[36px] items-center text-[#857389] dark:text-[#B7A4B3] cursor-grab shrink-0"
                    title="Seret untuk mengubah urutan alur"
                    aria-hidden="true"
                  >
                    <GripVertical className="w-4 h-4" />
                  </span>

                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                      <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3] font-mono-nums">
                        Bagian {index + 1}
                      </span>
                      {beat.stage && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                            {beat.stage}
                          </span>
                        </>
                      )}
                      {linkedInfo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            Terhubung ke Bab {linkedInfo.index + 1}
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="font-display text-lg sm:text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                      {beat.title}
                    </h3>

                    {beat.summary && (
                      <p className="text-sm text-[#3F3242] dark:text-[#F9F2F4] whitespace-pre-line leading-[1.7] max-w-prose">
                        {beat.summary}
                      </p>
                    )}

                    {(linkedInfo || beat.linkedChapterNote) && (
                      <div className="pt-2.5 border-t border-[#EAD2D6]/75 dark:border-[#614F66] flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                        {linkedInfo && (
                          <button
                            type="button"
                            onClick={() => onOpenWriting(linkedInfo.chapter.id)}
                            className="min-h-[36px] max-w-full min-w-0 px-3 py-1 rounded-lg bg-[#FBE8EB] dark:bg-[#4D3947] hover:bg-[#FDADB3]/55 dark:hover:bg-[#56455A] border border-[#EAD2D6] dark:border-[#614F66] text-[#3F3242] dark:text-[#F9F2F4] font-medium flex items-center gap-1.5 transition-colors"
                          >
                            <BookOpen className="w-3.5 h-3.5 shrink-0 text-[#8E3E4B] dark:text-[#FDADB3]" />
                            <span className="truncate">
                              Buka: {linkedInfo.chapter.title.trim() || `Bab ${linkedInfo.index + 1}`}
                            </span>
                          </button>
                        )}
                        {beat.linkedChapterNote && (
                          <span>Catatan bab: {beat.linkedChapterNote}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Controls */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={index === 0 || reordering}
                    onClick={() => void handleMoveBeat(index, -1)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] disabled:opacity-35"
                    aria-label={`Naikkan urutan ${beat.title}`}
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={index === storyArcs.length - 1 || reordering}
                    onClick={() => void handleMoveBeat(index, 1)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] disabled:opacity-35"
                    aria-label={`Turunkan urutan ${beat.title}`}
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(beat)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                    aria-label={`Edit ${beat.title}`}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(beat)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#B0413E] dark:text-[#E89B8D] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                    aria-label={`Hapus ${beat.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Tambah / Edit Poin Alur Cerita */}
      {modalOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
          >
          <form
            onSubmit={(e) => void handleSave(e)}
            className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-6 space-y-5 shadow-xl"
          >
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#EAD2D6]/75 dark:border-[#614F66]">
              <h3 className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                {editingBeat ? 'Edit Poin Alur Cerita' : 'Poin Alur Cerita Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                aria-label="Tutup form alur cerita"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                  Judul Tahap atau Adegan
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Misal: Pertemuan di Stasiun Tua"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:ring-2 focus:ring-[#FDADB3]/55 dark:focus:ring-[#FDADB3]/45"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                  Jenis Tahapan (opsional)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {STORY_ARC_STAGE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setStage(stage === preset ? '' : preset)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                        stage === preset
                          ? 'bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242] border-transparent font-semibold'
                          : 'bg-[#FAF1F2] dark:bg-[#3F3242] border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  maxLength={80}
                  value={stage}
                  onChange={(e) => setStage(e.target.value)}
                  placeholder="Atau ketik label tahap sendiri (boleh dikosongkan)"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                  Isi / Catatan Alur
                </label>
                <textarea
                  rows={4}
                  maxLength={5000}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Apa yang terjadi di bagian ini, perubahan apa yang dialami tokoh, atau suasana yang ingin dibangun..."
                  className="w-full p-3.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm leading-relaxed text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                />
              </div>

              <div className="space-y-3 pt-3 border-t border-[#EAD2D6]/75 dark:border-[#614F66]">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                    Tautkan ke Bab (opsional)
                  </label>
                  <select
                    value={linkedChapterId}
                    onChange={(e) => setLinkedChapterId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4]"
                  >
                    <option value="">Belum ditautkan ke bab</option>
                    {chapters.map((ch, idx) => (
                      <option key={ch.id} value={ch.id}>
                        Bab {idx + 1}: {ch.title.trim() || `Bab ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                    Catatan Keterkaitan Bab (opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={linkedChapterNote}
                    onChange={(e) => setLinkedChapterNote(e.target.value)}
                    placeholder="Misal: Rencana masuk di awal Bab 3 atau adegan kilas balik"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                  />
                </div>
              </div>

              {formError && (
                <p className="text-sm text-[#B0413E] dark:text-[#E89B8D]">{formError}</p>
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-3 border-t border-[#EAD2D6]/75 dark:border-[#614F66]">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : 'Simpan Poin Alur'}
              </button>
            </div>
          </form>
        </div>
        </ModalPortal>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus poin alur cerita ini?"
        description={`"${deleteTarget?.title || ''}" akan dihapus dari alur cerita proyek ini.`}
        confirmLabel="Hapus Poin Alur"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
