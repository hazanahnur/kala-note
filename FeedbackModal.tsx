import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  History,
  MessageSquare,
  MessageSquarePlus,
  Send,
  X,
} from 'lucide-react';
import {
  createAppFeedback,
  markAppFeedbackReplySeen,
} from '../services/firestoreService';
import type {
  AppFeedbackItem,
  AppTab,
  FeedbackKind,
  FeedbackStatus,
  ThemeMode,
} from '../types';
import {
  formatFullIndonesianDate,
  formatIndonesianTime,
} from '../utils/formatters';
import { ModalPortal } from './ModalPortal';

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

interface FeedbackModalProps {
  open: boolean;
  initialTab?: 'kirim' | 'riwayat';
  uid: string;
  senderName: string;
  senderEmail: string;
  sourceTab: AppTab;
  themeMode: ThemeMode;
  userFeedbackItems: AppFeedbackItem[];
  userFeedbackLoading: boolean;
  userFeedbackError: string | null;
  onClose: () => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  open,
  initialTab = 'kirim',
  uid,
  senderName,
  senderEmail,
  sourceTab,
  themeMode,
  userFeedbackItems,
  userFeedbackLoading,
  userFeedbackError,
  onClose,
}) => {
  const [modalTab, setModalTab] = useState<'kirim' | 'riwayat'>(initialTab);
  const [kind, setKind] = useState<FeedbackKind>('masukan');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [markingReadId, setMarkingReadId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const unreadReplies = useMemo(
    () =>
      userFeedbackItems.filter(
        (item) => Boolean(item.replyText.trim()) && !item.replySeenByUser
      ),
    [userFeedbackItems]
  );

  const hasUnreadReply = unreadReplies.length > 0;
  const hasAnyReply = useMemo(
    () => userFeedbackItems.some((item) => Boolean(item.replyText.trim())),
    [userFeedbackItems]
  );

  const sortedFeedbackItems = useMemo(() => {
    return [...userFeedbackItems].sort((a, b) => {
      const aUnread = Boolean(a.replyText.trim()) && !a.replySeenByUser ? 1 : 0;
      const bUnread = Boolean(b.replyText.trim()) && !b.replySeenByUser ? 1 : 0;
      if (aUnread !== bUnread) return bUnread - aUnread;
      return (b.repliedAtMs || b.createdAtMs) - (a.repliedAtMs || a.createdAtMs);
    });
  }, [userFeedbackItems]);

  useEffect(() => {
    if (open) {
      setKind('masukan');
      setMessage('');
      setSubmitting(false);
      setMarkingReadId(null);
      setError(null);
      setSent(false);
      setModalTab(initialTab);
    }
  }, [open, initialTab]);

  async function handleMarkReplyRead(feedbackId: string) {
    setMarkingReadId(feedbackId);
    try {
      await markAppFeedbackReplySeen(feedbackId, true);
    } catch (err) {
      console.error('Gagal menandai balasan sudah dibaca:', err);
    } finally {
      setMarkingReadId(null);
    }
  }

  if (!open) return null;

  const trimmedLength = message.trim().length;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (trimmedLength < 3) {
      setError('Tuliskan minimal 3 karakter agar masukan atau pertanyaanmu jelas.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await createAppFeedback(uid, {
        senderName,
        senderEmail,
        kind,
        message,
        sourceTab,
        themeMode,
      });
      setMessage('');
      setSent(true);
    } catch (err) {
      console.error('Gagal mengirim masukan:', err);
      setError('Gagal mengirim pesan. Periksa koneksi lalu coba lagi.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalPortal>
      <div
        className="rc-modal-backdrop fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-modal-title"
      >
      <div className="rc-modal-panel paper-surface w-full max-w-xl rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-6 space-y-5 shadow-xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#EAD2D6]/80 dark:border-[#614F66] shrink-0">
          <div className="space-y-1">
            <h3
              id="feedback-modal-title"
              className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-2"
            >
              <MessageSquarePlus className="w-5 h-5 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0" />
              <span>Masukan, Pertanyaan &amp; Balasan</span>
            </h3>
            <p className="text-xs leading-relaxed text-[#615165] dark:text-[#DDD0D9]">
              Pesanmu hanya dapat dibaca oleh pengembang Kala Note, dan balasannya bisa kamu lihat di sini.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
            aria-label="Tutup jendela masukan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher: Kirim Pesan vs Riwayat & Balasan */}
        <div className="grid grid-cols-2 gap-2 shrink-0" role="tablist" aria-label="Menu masukan pengguna">
          <button
            type="button"
            role="tab"
            aria-selected={modalTab === 'kirim'}
            onClick={() => setModalTab('kirim')}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 ${
              modalTab === 'kirim'
                ? 'bg-[#3F3242] dark:bg-[#FDADB3] border-[#3F3242] dark:border-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242]'
                : 'bg-[#FAF1F2] dark:bg-[#342937] border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]'
            }`}
          >
            <Send className="w-4 h-4 shrink-0" />
            <span>Kirim Pesan</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={modalTab === 'riwayat'}
            onClick={() => setModalTab('riwayat')}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 ${
              modalTab === 'riwayat'
                ? 'bg-[#3F3242] dark:bg-[#FDADB3] border-[#3F3242] dark:border-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242]'
                : 'bg-[#FAF1F2] dark:bg-[#342937] border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]'
            }`}
          >
            <History className="w-4 h-4 shrink-0" />
            <span>Balasan &amp; Pesan</span>
            {hasUnreadReply && (
              <span
                className={`text-[11px] font-semibold ${
                  modalTab === 'riwayat'
                    ? 'opacity-90'
                    : 'text-[#8E3E4B] dark:text-[#FDADB3]'
                }`}
              >
                · Baru
              </span>
            )}
          </button>
        </div>

        {/* Konten Tab */}
        <div className="flex-1 overflow-y-auto pr-0.5">
          {modalTab === 'kirim' ? (
            sent ? (
              <div className="py-3 space-y-4">
                <div className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-5 space-y-2">
                  <div className="flex items-center gap-2.5 text-[#8E3E4B] dark:text-[#FDADB3] font-semibold text-sm">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span>Terima kasih, pesanmu sudah terkirim.</span>
                  </div>
                  <p className="text-sm leading-relaxed text-[#615165] dark:text-[#DDD0D9]">
                    Status pesan dan balasan dari pengembang dapat kamu baca kapan saja melalui tab Balasan &amp; Pesan.
                  </p>
                </div>
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2 border-t border-[#EAD2D6]/70 dark:border-[#614F66]">
                  <button
                    type="button"
                    onClick={() => {
                      setSent(false);
                      setModalTab('riwayat');
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] transition-colors"
                  >
                    Buka Balasan &amp; Pesan
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-sm font-semibold text-[#FAF1F2] dark:text-[#3F3242] transition-colors"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                {hasUnreadReply ? (
                  <div className="rounded-xl bg-[#FBE8EB] dark:bg-[#4D3947] border border-[#FDADB3] dark:border-[#FDADB3] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#3F3242] dark:text-[#F9F2F4]">
                      Ada balasan baru dari pengembang untukmu.
                    </span>
                    <button
                      type="button"
                      onClick={() => setModalTab('riwayat')}
                      className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3] underline underline-offset-2"
                    >
                      Baca balasan
                    </button>
                  </div>
                ) : hasAnyReply ? (
                  <div className="rounded-xl bg-[#FAF1F2] dark:bg-[#342937] border border-[#EAD2D6] dark:border-[#614F66] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#615165] dark:text-[#DDD0D9]">
                      Balasan dari pengembang tersimpan di tab Balasan &amp; Pesan.
                    </span>
                    <button
                      type="button"
                      onClick={() => setModalTab('riwayat')}
                      className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3] underline underline-offset-2"
                    >
                      Lihat balasan
                    </button>
                  </div>
                ) : null}

                <div className="space-y-2">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-[#615165] dark:text-[#DDD0D9]">
                    Jenis Pesan
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setKind('masukan')}
                      className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors ${
                        kind === 'masukan'
                          ? 'bg-[#FDADB3] dark:bg-[#4D3947] border-[#FDADB3] dark:border-[#FDADB3] text-[#3F3242] dark:text-[#FDADB3]'
                          : 'bg-[#FAF1F2] dark:bg-[#342937] border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]'
                      }`}
                    >
                      Masukan / Saran
                    </button>
                    <button
                      type="button"
                      onClick={() => setKind('pertanyaan')}
                      className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-sm font-semibold transition-colors ${
                        kind === 'pertanyaan'
                          ? 'bg-[#FDADB3] dark:bg-[#4D3947] border-[#FDADB3] dark:border-[#FDADB3] text-[#3F3242] dark:text-[#FDADB3]'
                          : 'bg-[#FAF1F2] dark:bg-[#342937] border-[#EAD2D6] dark:border-[#614F66] text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]'
                      }`}
                    >
                      Pertanyaan
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="feedback-message-input"
                      className="text-xs font-semibold uppercase tracking-wider text-[#615165] dark:text-[#DDD0D9]"
                    >
                      {kind === 'masukan' ? 'Isi Masukan' : 'Isi Pertanyaan'}
                    </label>
                    <span className="font-mono-nums text-xs text-[#615165] dark:text-[#DDD0D9]">
                      {message.length}/2000
                    </span>
                  </div>
                  <textarea
                    id="feedback-message-input"
                    rows={5}
                    maxLength={2000}
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={
                      kind === 'masukan'
                        ? 'Tulis saran fitur, kendala yang ditemui, atau hal yang ingin diperbaiki...'
                        : 'Tulis pertanyaanmu seputar penggunaan Kala Note...'
                    }
                    className="w-full rounded-2xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] px-4 py-3 text-sm leading-relaxed text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:ring-2 focus:ring-[#FDADB3] dark:focus:ring-[#FDADB3] whitespace-pre-wrap break-words resize-y"
                  />
                </div>

                <div className="rounded-xl bg-[#FAF1F2]/85 dark:bg-[#342937] border border-[#EAD2D6]/80 dark:border-[#614F66] px-3.5 py-2.5 text-xs text-[#615165] dark:text-[#DDD0D9] flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>Pengirim: <strong className="text-[#3F3242] dark:text-[#F9F2F4]">{senderName}</strong></span>
                  <span aria-hidden="true">·</span>
                  <span>Halaman: <strong className="text-[#3F3242] dark:text-[#F9F2F4]">{TAB_LABELS[sourceTab]}</strong></span>
                </div>

                {error && (
                  <p className="text-xs font-medium text-[#B0413E] dark:text-[#E89B8D]">
                    {error}
                  </p>
                )}

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2 border-t border-[#EAD2D6]/70 dark:border-[#614F66]">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={onClose}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || trimmedLength < 3}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-sm font-semibold text-[#FAF1F2] dark:text-[#3F3242] transition-colors flex items-center justify-center gap-2 disabled:opacity-55"
                  >
                    <Send className="w-4 h-4" />
                    <span>{submitting ? 'Mengirim...' : 'Kirim Pesan'}</span>
                  </button>
                </div>
              </form>
            )
          ) : (
            <div className="space-y-3.5 py-1">
              {userFeedbackError && (
                <div className="rounded-xl border border-[#B0413E]/40 dark:border-[#E89B8D]/40 bg-[#FAF1F2] dark:bg-[#3F3242] p-3.5 text-xs text-[#B0413E] dark:text-[#E89B8D]">
                  {userFeedbackError}
                </div>
              )}

              {userFeedbackLoading && sortedFeedbackItems.length === 0 ? (
                <div className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-6 text-center text-sm text-[#615165] dark:text-[#DDD0D9]">
                  Memuat pesan dan balasan...
                </div>
              ) : sortedFeedbackItems.length === 0 ? (
                <div className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-6 text-center space-y-2">
                  <p className="font-display text-base font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                    Belum ada pesan yang kamu kirim.
                  </p>
                  <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
                    Masukan dan pertanyaan yang kamu kirim beserta balasan pengembang akan tampil di sini.
                  </p>
                </div>
              ) : (
                sortedFeedbackItems.map((item) => {
                  const dateLabel = formatFullIndonesianDate(new Date(item.createdAtMs));
                  const timeLabel = formatIndonesianTime(item.createdAtMs);
                  const hasReply = Boolean(item.replyText.trim());
                  const isUnreadReply = hasReply && !item.replySeenByUser;
                  const repliedDate = item.repliedAtMs
                    ? formatFullIndonesianDate(new Date(item.repliedAtMs))
                    : '';
                  const repliedTime = item.repliedAtMs
                    ? formatIndonesianTime(item.repliedAtMs)
                    : '';

                  return (
                    <article
                      key={item.id}
                      className={`rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border p-4 space-y-3 ${
                        isUnreadReply
                          ? 'border-[#FDADB3] dark:border-[#FDADB3]'
                          : 'border-[#EAD2D6] dark:border-[#614F66]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                          {KIND_LABELS[item.kind]}
                        </span>
                        <span aria-hidden="true" className="text-[#857389] dark:text-[#B7A4B3]">
                          ·
                        </span>
                        <span
                          className={`font-semibold ${
                            item.status === 'ditindaklanjuti'
                              ? 'text-[#8E3E4B] dark:text-[#FDADB3]'
                              : 'text-[#615165] dark:text-[#DDD0D9]'
                          }`}
                        >
                          {STATUS_LABELS[item.status]}
                        </span>
                        <span aria-hidden="true" className="text-[#857389] dark:text-[#B7A4B3]">
                          ·
                        </span>
                        <span className="font-mono-nums text-[#615165] dark:text-[#DDD0D9]">
                          {dateLabel}
                          {timeLabel ? `, ${timeLabel}` : ''}
                        </span>
                      </div>

                      <p className="text-sm leading-relaxed text-[#3F3242] dark:text-[#F9F2F4] whitespace-pre-wrap break-words">
                        {item.message}
                      </p>

                      {hasReply ? (
                        <div
                          className={`rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border p-3.5 space-y-2.5 ${
                            isUnreadReply
                              ? 'border-[#FDADB3] dark:border-[#FDADB3]'
                              : 'border-[#EAD2D6] dark:border-[#614F66]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3] inline-flex items-center gap-1.5">
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>
                                Balasan Pengembang
                                {isUnreadReply ? ' · Baru' : ''}
                              </span>
                            </span>
                            {repliedDate && (
                              <span className="font-mono-nums text-[#615165] dark:text-[#DDD0D9]">
                                {repliedDate}
                                {repliedTime ? `, ${repliedTime}` : ''}
                              </span>
                            )}
                          </div>

                          <p className="text-sm leading-relaxed text-[#3F3242] dark:text-[#F9F2F4] whitespace-pre-wrap break-words">
                            {item.replyText}
                          </p>

                          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                            {isUnreadReply ? (
                              <button
                                type="button"
                                disabled={markingReadId === item.id}
                                onClick={() => void handleMarkReplyRead(item.id)}
                                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-xs font-semibold text-[#FAF1F2] dark:text-[#3F3242] inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>
                                  {markingReadId === item.id
                                    ? 'Menyimpan...'
                                    : 'Tandai Sudah Dibaca'}
                                </span>
                              </button>
                            ) : (
                              <span className="text-[11px] font-medium text-[#615165] dark:text-[#DDD0D9] inline-flex items-center gap-1">
                                <Check className="w-3.5 h-3.5 text-[#8E3E4B] dark:text-[#FDADB3]" />
                                <span>Sudah dibaca</span>
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-[#615165] dark:text-[#DDD0D9] pt-1 border-t border-[#EAD2D6]/60 dark:border-[#614F66]">
                          {item.status === 'dibaca'
                            ? 'Pesanmu sudah dibaca oleh pengembang.'
                            : 'Menunggu ditinjau oleh pengembang.'}
                        </p>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
    </ModalPortal>
  );
};
