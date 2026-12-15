import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Lock,
  MessageSquare,
  Pencil,
  Search,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import {
  deleteAppFeedback,
  deleteAppFeedbackReply,
  replyAppFeedback,
  updateAppFeedbackReview,
} from '../services/firestoreService';
import type {
  AppFeedbackItem,
  AppTab,
  FeedbackKind,
  FeedbackStatus,
} from '../types';
import {
  formatFullIndonesianDate,
  formatIndonesianTime,
} from '../utils/formatters';

const TAB_LABELS: Record<AppTab, string> = {
  beranda: 'Beranda',
  'bank-ide': 'Ide',
  tulisanku: 'Tulisanku',
  jurnal: 'Jurnal Cerita',
  template: 'Template',
};

const KIND_LABELS: Record<FeedbackKind, string> = {
  masukan: 'Masukan',
  pertanyaan: 'Pertanyaan',
};

const STATUS_LABELS: Record<FeedbackStatus, string> = {
  baru: 'Baru',
  dibaca: 'Dibaca',
  ditindaklanjuti: 'Ditindaklanjuti',
};

interface DeveloperFeedbackViewProps {
  isDeveloper: boolean;
  items: AppFeedbackItem[];
  loading: boolean;
  loadError: string | null;
  onBack: () => void;
}

export const DeveloperFeedbackView: React.FC<DeveloperFeedbackViewProps> = ({
  isDeveloper,
  items,
  loading,
  loadError,
  onBack,
}) => {
  const [kindFilter, setKindFilter] = useState<'semua' | FeedbackKind>('semua');
  const [statusFilter, setStatusFilter] = useState<'semua' | FeedbackStatus>('semua');
  const [searchQuery, setSearchQuery] = useState('');

  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [draftReplies, setDraftReplies] = useState<Record<string, string>>({});
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);

  const [savingId, setSavingId] = useState<string | null>(null);
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [savedNoticeId, setSavedNoticeId] = useState<string | null>(null);
  const [replySavedNoticeId, setReplySavedNoticeId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<AppFeedbackItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [deleteReplyTarget, setDeleteReplyTarget] = useState<AppFeedbackItem | null>(null);
  const [deletingReply, setDeletingReply] = useState(false);

  const counts = useMemo(() => {
    let baru = 0;
    let dibaca = 0;
    let ditindaklanjuti = 0;
    let dibalas = 0;
    for (const item of items) {
      if (item.status === 'baru') baru += 1;
      else if (item.status === 'dibaca') dibaca += 1;
      else ditindaklanjuti += 1;
      if (item.replyText.trim()) dibalas += 1;
    }
    return { total: items.length, baru, dibaca, ditindaklanjuti, dibalas };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (kindFilter !== 'semua' && item.kind !== kindFilter) return false;
      if (statusFilter !== 'semua' && item.status !== statusFilter) return false;
      if (!q) return true;
      const tabLabel = TAB_LABELS[item.sourceTab] || item.sourceTab;
      return (
        item.message.toLowerCase().includes(q) ||
        item.senderName.toLowerCase().includes(q) ||
        item.senderEmail.toLowerCase().includes(q) ||
        item.developerNote.toLowerCase().includes(q) ||
        item.replyText.toLowerCase().includes(q) ||
        tabLabel.toLowerCase().includes(q)
      );
    });
  }, [items, kindFilter, statusFilter, searchQuery]);

  // Pengaman lapis UI bila komponen dirender tanpa akun pengembang terverifikasi
  if (!isDeveloper) {
    return (
      <section className="max-w-2xl mx-auto py-8">
        <div className="paper-surface rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-3 text-[#B0413E] dark:text-[#E89B8D]">
            <Lock className="w-5 h-5 shrink-0" />
            <h1 className="font-display text-xl font-semibold">Akses Terbatas</h1>
          </div>
          <p className="text-sm leading-relaxed text-[#615165] dark:text-[#DDD0D9]">
            Halaman Masukan &amp; Pertanyaan Pengguna hanya dapat dibuka oleh akun pemilik atau pengembang Kala Note yang terverifikasi.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-sm font-semibold text-[#FAF1F2] dark:text-[#3F3242] inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>
        </div>
      </section>
    );
  }

  async function handleStatusChange(item: AppFeedbackItem, nextStatus: FeedbackStatus) {
    const currentNote = draftNotes[item.id] ?? item.developerNote;
    setSavingId(item.id);
    setActionError(null);
    try {
      await updateAppFeedbackReview(item.id, {
        status: nextStatus,
        developerNote: currentNote,
      });
      setSavedNoticeId(item.id);
      window.setTimeout(() => {
        setSavedNoticeId((prev) => (prev === item.id ? null : prev));
      }, 2000);
    } catch (err) {
      console.error('Gagal memperbarui status masukan:', err);
      setActionError('Gagal memperbarui status. Pastikan aturan Firestore sudah aktif.');
    } finally {
      setSavingId(null);
    }
  }

  async function handleSaveNote(item: AppFeedbackItem) {
    const noteToSave = (draftNotes[item.id] ?? item.developerNote).trim();
    setSavingId(item.id);
    setActionError(null);
    try {
      await updateAppFeedbackReview(item.id, {
        status: item.status,
        developerNote: noteToSave,
      });
      setSavedNoticeId(item.id);
      window.setTimeout(() => {
        setSavedNoticeId((prev) => (prev === item.id ? null : prev));
      }, 2000);
    } catch (err) {
      console.error('Gagal menyimpan catatan pengembang:', err);
      setActionError('Gagal menyimpan catatan internal.');
    } finally {
      setSavingId(null);
    }
  }

  async function handleSendReply(item: AppFeedbackItem) {
    const rawReply = draftReplies[item.id] ?? item.replyText;
    const cleanReply = rawReply.trim();
    if (!cleanReply) {
      setActionError('Tuliskan isi balasan terlebih dahulu sebelum mengirim.');
      return;
    }

    setReplyingId(item.id);
    setActionError(null);
    try {
      await replyAppFeedback(item.id, {
        replyText: cleanReply,
        currentStatus: item.status,
      });
      setEditingReplyId((prev) => (prev === item.id ? null : prev));
      setDraftReplies((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      setReplySavedNoticeId(item.id);
      window.setTimeout(() => {
        setReplySavedNoticeId((prev) => (prev === item.id ? null : prev));
      }, 2500);
    } catch (err) {
      console.error('Gagal mengirim balasan pengembang:', err);
      setActionError('Gagal mengirim balasan. Periksa koneksi atau aturan Firestore.');
    } finally {
      setReplyingId(null);
    }
  }

  async function handleConfirmDeleteReply() {
    if (!deleteReplyTarget) return;
    setDeletingReply(true);
    setActionError(null);
    try {
      await deleteAppFeedbackReply(deleteReplyTarget.id);
      setEditingReplyId((prev) => (prev === deleteReplyTarget.id ? null : prev));
      setDraftReplies((prev) => {
        const next = { ...prev };
        delete next[deleteReplyTarget.id];
        return next;
      });
      setDeleteReplyTarget(null);
    } catch (err) {
      console.error('Gagal menghapus balasan pengembang:', err);
      setActionError('Gagal menghapus balasan.');
    } finally {
      setDeletingReply(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteAppFeedback(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      console.error('Gagal menghapus masukan:', err);
      setActionError('Gagal menghapus pesan masukan.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="space-y-6">
      {/* Header Panel */}
      <div className="flex flex-col gap-4 pb-5 border-b border-[#EAD2D6] dark:border-[#614F66]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="tactile-btn min-h-[44px] px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Ruang Tulis</span>
          </button>

          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
            <ShieldCheck className="w-4 h-4" />
            <span>Akses Khusus Pemilik &amp; Pengembang</span>
          </div>
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#3F3242] dark:text-[#F9F2F4]">
            Masukan &amp; Pertanyaan Pengguna
          </h1>
          <p className="text-sm text-[#615165] dark:text-[#DDD0D9] max-w-2xl leading-relaxed">
            Pantau pertanyaan dan saran dari pengguna Kala Note, kirim balasan langsung ke pengirim, dan kelola status tindak lanjutnya.
          </p>
        </div>

        {/* Ringkasan metrik unboxed */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[#615165] dark:text-[#DDD0D9]">
          <span>
            Total <strong className="font-mono-nums text-[#3F3242] dark:text-[#F9F2F4]">{counts.total}</strong> pesan
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Baru <strong className="font-mono-nums text-[#8E3E4B] dark:text-[#FDADB3]">{counts.baru}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Dibaca <strong className="font-mono-nums text-[#3F3242] dark:text-[#F9F2F4]">{counts.dibaca}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Ditindaklanjuti <strong className="font-mono-nums text-[#8E3E4B] dark:text-[#FDADB3]">{counts.ditindaklanjuti}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Sudah dibalas <strong className="font-mono-nums text-[#3F3242] dark:text-[#F9F2F4]">{counts.dibalas}</strong>
          </span>
        </div>
      </div>

      {/* Filter & Pencarian */}
      <div className="paper-surface rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-4 space-y-3.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#857389] dark:text-[#B7A4B3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari isi pesan, balasan, nama pengirim, email, atau halaman asal..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:ring-2 focus:ring-[#FDADB3] dark:focus:ring-[#FDADB3]"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter jenis pesan">
            {(['semua', 'masukan', 'pertanyaan'] as const).map((kind) => {
              const active = kindFilter === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setKindFilter(kind)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#3F3242] dark:bg-[#FDADB3] border-transparent text-[#FAF1F2] dark:text-[#3F3242]'
                      : 'bg-[#FAF1F2] dark:bg-[#342937] border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]'
                  }`}
                >
                  {kind === 'semua' ? 'Semua Jenis' : KIND_LABELS[kind]}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter status">
            {(['semua', 'baru', 'dibaca', 'ditindaklanjuti'] as const).map((status) => {
              const active = statusFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#FDADB3] dark:bg-[#4D3947] border-[#FDADB3] dark:border-[#FDADB3] text-[#3F3242] dark:text-[#FDADB3]'
                      : 'bg-[#FAF1F2] dark:bg-[#342937] border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]'
                  }`}
                >
                  {status === 'semua' ? 'Semua Status' : STATUS_LABELS[status]}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {loadError && (
        <div className="rounded-2xl border border-[#B0413E]/40 dark:border-[#E89B8D]/40 bg-[#FFF9FA] dark:bg-[#4B3C4F] p-4 text-sm text-[#B0413E] dark:text-[#E89B8D]">
          {loadError}
        </div>
      )}

      {actionError && (
        <div className="rounded-2xl border border-[#B0413E]/40 dark:border-[#E89B8D]/40 bg-[#FFF9FA] dark:bg-[#4B3C4F] p-4 text-sm text-[#B0413E] dark:text-[#E89B8D]">
          {actionError}
        </div>
      )}

      {/* Daftar Masukan */}
      {loading && items.length === 0 ? (
        <div className="paper-surface rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-8 text-center text-sm text-[#615165] dark:text-[#DDD0D9]">
          Memuat daftar masukan dan pertanyaan...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="paper-surface rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-8 text-center space-y-2">
          <p className="font-display text-base font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
            {items.length === 0
              ? 'Belum ada masukan atau pertanyaan yang masuk.'
              : 'Tidak ada pesan yang cocok dengan filter saat ini.'}
          </p>
          <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
            {items.length === 0
              ? 'Pengguna dapat mengirim pesan melalui tombol "Masukan & Balasan" di menu akun.'
              : 'Coba ubah filter jenis, status, atau kata kunci pencarian.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredItems.map((item) => {
            const noteValue = draftNotes[item.id] ?? item.developerNote;
            const noteChanged = noteValue.trim() !== item.developerNote.trim();
            const isBusy = savingId === item.id;
            const isReplying = replyingId === item.id;
            const justSaved = savedNoticeId === item.id;
            const justReplied = replySavedNoticeId === item.id;

            const hasReply = Boolean(item.replyText.trim());
            const isEditingReply = editingReplyId === item.id;
            const replyDraft = draftReplies[item.id] ?? item.replyText;

            const dateLabel = formatFullIndonesianDate(new Date(item.createdAtMs));
            const timeLabel = formatIndonesianTime(item.createdAtMs);
            const repliedDateLabel = item.repliedAtMs
              ? formatFullIndonesianDate(new Date(item.repliedAtMs))
              : '';
            const repliedTimeLabel = item.repliedAtMs
              ? formatIndonesianTime(item.repliedAtMs)
              : '';

            return (
              <article
                key={item.id}
                className="paper-surface rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 space-y-4"
              >
                {/* Header Kartu */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-[#FBE8EB] dark:bg-[#4D3947] border border-[#FDADB3]/70 dark:border-[#FDADB3]/55 font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                      {KIND_LABELS[item.kind]}
                    </span>
                    <span
                      className={`font-semibold ${
                        item.status === 'baru'
                          ? 'text-[#8E3E4B] dark:text-[#FDADB3]'
                          : item.status === 'ditindaklanjuti'
                          ? 'text-[#8E3E4B] dark:text-[#FDADB3]'
                          : 'text-[#615165] dark:text-[#DDD0D9]'
                      }`}
                    >
                      Status: {STATUS_LABELS[item.status]}
                    </span>
                    {hasReply && (
                      <>
                        <span aria-hidden="true" className="text-[#857389] dark:text-[#B7A4B3]">
                          ·
                        </span>
                        <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                          Sudah dibalas
                        </span>
                        <span aria-hidden="true" className="text-[#857389] dark:text-[#B7A4B3]">
                          ·
                        </span>
                        <span className="text-[#615165] dark:text-[#DDD0D9]">
                          {item.replySeenByUser ? 'Sudah dibaca pengirim' : 'Belum dibaca pengirim'}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-[#857389] dark:text-[#B7A4B3]">
                      ·
                    </span>
                    <span className="text-[#615165] dark:text-[#DDD0D9] font-mono-nums">
                      {dateLabel}
                      {timeLabel ? `, ${timeLabel}` : ''}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#B0413E] dark:text-[#E89B8D] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] inline-flex items-center gap-1.5 transition-colors"
                    aria-label={`Hapus pesan dari ${item.senderName}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                </div>

                {/* Info Pengirim & Konteks */}
                <div className="py-2.5 border-y border-[#EAD2D6]/70 dark:border-[#614F66] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#615165] dark:text-[#DDD0D9]">
                  <span>
                    Pengirim:{' '}
                    <strong className="text-[#3F3242] dark:text-[#F9F2F4]">
                      {item.senderName}
                    </strong>
                    {item.senderEmail ? ` (${item.senderEmail})` : ''}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Halaman:{' '}
                    <strong className="text-[#3F3242] dark:text-[#F9F2F4]">
                      {TAB_LABELS[item.sourceTab] || item.sourceTab}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Tema: {item.themeMode === 'dark' ? 'Mode Gelap' : 'Mode Terang'}
                  </span>
                </div>

                {/* Isi Pesan */}
                <p className="text-sm sm:text-[15px] leading-relaxed text-[#3F3242] dark:text-[#F9F2F4] whitespace-pre-wrap break-words">
                  {item.message}
                </p>

                {/* Bagian Balasan Langsung ke Pengguna */}
                <div className="pt-3 border-t border-[#EAD2D6]/70 dark:border-[#614F66] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#8E3E4B] dark:text-[#FDADB3] inline-flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Balasan untuk Pengguna</span>
                    </span>
                    {justReplied && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                        <Check className="w-3.5 h-3.5" />
                        <span>Balasan terkirim</span>
                      </span>
                    )}
                  </div>

                  {hasReply && !isEditingReply ? (
                    <div className="rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#FDADB3] dark:border-[#FDADB3]/60 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                        <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                          Balasan Terkirim
                        </span>
                        {repliedDateLabel && (
                          <span className="font-mono-nums">
                            {repliedDateLabel}
                            {repliedTimeLabel ? `, ${repliedTimeLabel}` : ''}
                          </span>
                        )}
                      </div>

                      <p className="text-sm leading-relaxed text-[#3F3242] dark:text-[#F9F2F4] whitespace-pre-wrap break-words">
                        {item.replyText}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingReplyId(item.id);
                            setDraftReplies((prev) => ({
                              ...prev,
                              [item.id]: item.replyText,
                            }));
                          }}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit Balasan</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteReplyTarget(item)}
                          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-semibold text-[#B0413E] dark:text-[#E89B8D] inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus Balasan</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                        <label htmlFor={`dev-reply-${item.id}`}>
                          {item.status === 'baru'
                            ? 'Saat dikirim, status pesan otomatis berubah menjadi Ditindaklanjuti.'
                            : 'Balasan akan langsung terlihat oleh pengguna pengirim pada riwayat pesannya.'}
                        </label>
                        <span className="font-mono-nums shrink-0">
                          {replyDraft.length}/2000
                        </span>
                      </div>
                      <textarea
                        id={`dev-reply-${item.id}`}
                        rows={3}
                        maxLength={2000}
                        value={replyDraft}
                        onChange={(e) =>
                          setDraftReplies((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        placeholder="Tulis balasan yang ramah dan jelas untuk pengguna ini..."
                        className="w-full rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] px-3.5 py-2.5 text-sm leading-relaxed text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:ring-2 focus:ring-[#FDADB3] dark:focus:ring-[#FDADB3] whitespace-pre-wrap break-words resize-y"
                      />
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {isEditingReply && (
                          <button
                            type="button"
                            disabled={isReplying}
                            onClick={() => {
                              setEditingReplyId(null);
                              setDraftReplies((prev) => {
                                const next = { ...prev };
                                delete next[item.id];
                                return next;
                              });
                            }}
                            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] transition-colors"
                          >
                            Batal
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={
                            isReplying ||
                            !replyDraft.trim() ||
                            (isEditingReply && replyDraft.trim() === item.replyText.trim())
                          }
                          onClick={() => void handleSendReply(item)}
                          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-sm font-semibold text-[#FAF1F2] dark:text-[#3F3242] transition-colors inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
                        >
                          <Send className="w-4 h-4" />
                          <span>
                            {isReplying
                              ? 'Mengirim...'
                              : isEditingReply
                              ? 'Simpan Perubahan Balasan'
                              : 'Kirim Balasan'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Kontrol Status & Catatan Internal Pengembang */}
                <div className="pt-3 border-t border-[#EAD2D6]/70 dark:border-[#614F66] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#615165] dark:text-[#DDD0D9]">
                      Ubah Status
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {(['baru', 'dibaca', 'ditindaklanjuti'] as const).map((statusOpt) => {
                        const active = item.status === statusOpt;
                        return (
                          <button
                            key={statusOpt}
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleStatusChange(item, statusOpt)}
                            className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-[#3F3242] dark:bg-[#FDADB3] border-transparent text-[#FAF1F2] dark:text-[#3F3242]'
                                : 'bg-[#FAF1F2] dark:bg-[#342937] border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]'
                            } disabled:opacity-60`}
                          >
                            {STATUS_LABELS[statusOpt]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`dev-note-${item.id}`}
                        className="text-xs font-semibold uppercase tracking-wider text-[#615165] dark:text-[#DDD0D9]"
                      >
                        Catatan Internal Pengembang (Khusus Admin)
                      </label>
                      {justSaved && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                          <Check className="w-3.5 h-3.5" />
                          <span>Tersimpan</span>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <textarea
                        id={`dev-note-${item.id}`}
                        rows={2}
                        maxLength={1000}
                        value={noteValue}
                        onChange={(e) =>
                          setDraftNotes((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        placeholder="Catatan pribadi pengembang (tidak ditampilkan di sisi pengguna)..."
                        className="flex-1 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] px-3.5 py-2.5 text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:ring-2 focus:ring-[#FDADB3] dark:focus:ring-[#FDADB3] whitespace-pre-wrap break-words resize-y"
                      />
                      <button
                        type="button"
                        disabled={isBusy || !noteChanged}
                        onClick={() => void handleSaveNote(item)}
                        className="min-h-[44px] sm:self-end px-4 py-2.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#F5E5E8] hover:bg-[#EAD2D6] dark:bg-[#342937] dark:hover:bg-[#56455A] text-sm font-semibold text-[#3F3242] dark:text-[#F9F2F4] transition-colors whitespace-nowrap disabled:opacity-50"
                      >
                        {isBusy ? 'Menyimpan...' : 'Simpan Catatan'}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteReplyTarget)}
        title="Hapus Balasan Pengembang?"
        description={
          deleteReplyTarget
            ? `Balasan untuk ${deleteReplyTarget.senderName} akan dihapus sehingga tidak lagi muncul pada riwayat pesan pengguna.`
            : ''
        }
        confirmLabel="Ya, Hapus Balasan"
        cancelLabel="Batal"
        destructive
        busy={deletingReply}
        onConfirm={() => void handleConfirmDeleteReply()}
        onCancel={() => {
          if (!deletingReply) setDeleteReplyTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Masukan Pengguna?"
        description={
          deleteTarget
            ? `Pesan dari ${deleteTarget.senderName} akan dihapus secara permanen dan tidak bisa dikembalikan.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </section>
  );
};
