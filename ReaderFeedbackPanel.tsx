import React, { useState } from 'react';
import { Check, CheckCheck, MessageSquareText, Trash2 } from 'lucide-react';
import type { ReaderFeedbackItem } from '../types';
import {
  deleteReaderFeedback,
  markReaderFeedbackRead,
} from '../services/firestoreService';
import { formatIndonesianDate, formatIndonesianTime } from '../utils/formatters';

interface ReaderFeedbackPanelProps {
  items: ReaderFeedbackItem[];
  onOpenShareModal?: () => void;
  hasActiveShare?: boolean;
  variant?: 'compact' | 'full';
}

export const ReaderFeedbackPanel: React.FC<ReaderFeedbackPanelProps> = ({
  items,
  onOpenShareModal,
  hasActiveShare = false,
  variant = 'compact',
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const unreadCount = items.filter((item) => !item.isRead).length;

  async function handleToggleRead(item: ReaderFeedbackItem) {
    setBusyId(item.id);
    setActionError(null);
    try {
      await markReaderFeedbackRead(
        item.shareId,
        item.id,
        !item.isRead,
        item.ownerId,
        item.storageSource
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal memperbarui status masukan.'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item: ReaderFeedbackItem) {
    setBusyId(item.id);
    setActionError(null);
    try {
      await deleteReaderFeedback(item.shareId, item.id, item.ownerId, item.storageSource);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal menghapus masukan pembaca.'
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4 min-w-0 w-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
            Masukan Pembaca
          </h2>
          <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
            {items.length === 0
              ? 'Catatan dari pembaca tautan bagikan akan tetap tersimpan di sini meski tautan dihapus atau diperbarui.'
              : unreadCount > 0
                ? `${unreadCount} masukan belum dibaca dari ${items.length} total (tetap tersimpan meski tautan dicabut).`
                : `${items.length} masukan tersimpan · semua sudah dibaca.`}
          </p>
        </div>

        {onOpenShareModal && (
          <button
            type="button"
            onClick={onOpenShareModal}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF9FA] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] hover:border-[#FDADB3] dark:hover:border-[#FDADB3] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] whitespace-nowrap transition-colors"
          >
            {hasActiveShare ? 'Kelola Link' : 'Bagikan Link'}
          </button>
        )}
      </div>

      {actionError && (
        <p className="text-xs text-[#B0413E] dark:text-[#E89B8D]">{actionError}</p>
      )}

      {items.length === 0 ? (
        <div
          className={`rounded-2xl bg-[#FFF9FA] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-center space-y-2 ${
            variant === 'full' ? 'p-8' : 'p-5'
          }`}
        >
          <MessageSquareText className="w-6 h-6 mx-auto text-[#8E3E4B] dark:text-[#FDADB3] opacity-80" />
          <p className="text-xs sm:text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4]">
            Belum ada masukan dari pembaca
          </p>
          <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed max-w-md mx-auto">
            Saat kamu membagikan tautan baca-saja, pembaca dapat meninggalkan catatan kesan atau
            saran untuk naskah ini secara pribadi untukmu.
          </p>
        </div>
      ) : (
        <div className={variant === 'full' ? 'grid grid-cols-1 md:grid-cols-2 gap-3.5' : 'space-y-3'}>
          {items.map((item) => {
            const isBusy = busyId === item.id;
            const isConfirming = confirmDeleteId === item.id;
            return (
              <article
                key={item.id}
                className={`rounded-2xl border p-4 space-y-2.5 transition-colors min-w-0 ${
                  item.isRead
                    ? 'bg-[#FFF9FA] dark:bg-[#3F3242] border-[#EAD2D6] dark:border-[#614F66]'
                    : 'bg-[#FFF9FA] dark:bg-[#3F3242] border-[#FDADB3] dark:border-[#FDADB3]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                        {item.readerName.trim() || 'Pembaca Anonim'}
                      </span>
                      {!item.isRead && (
                        <>
                          <span aria-hidden="true" className="text-[#857389] dark:text-[#B7A4B3]">
                            ·
                          </span>
                          <span className="font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                            Baru
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-[11px] text-[#615165] dark:text-[#DDD0D9]">
                      {formatIndonesianDate(item.createdAtMs)} ·{' '}
                      {formatIndonesianTime(item.createdAtMs)}
                      {item.chapterLabel ? ` · ${item.chapterLabel}` : ''}
                    </p>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-[#3F3242] dark:text-[#F9F2F4] leading-relaxed whitespace-pre-wrap break-words">
                  {item.comment}
                </p>

                <div className="pt-2 border-t border-[#EAD2D6]/70 dark:border-[#614F66] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleRead(item)}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-medium text-[#8E3E4B] dark:text-[#FDADB3] hover:bg-[#FBE8EB] dark:hover:bg-[#56455A] flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    {item.isRead ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Tandai belum dibaca</span>
                      </>
                    ) : (
                      <>
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Tandai sudah dibaca</span>
                      </>
                    )}
                  </button>

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(item)}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#B0413E] hover:bg-[#963330] dark:bg-[#B0413E] text-[#FFF9FA] text-[11px] font-semibold disabled:opacity-50"
                      >
                        Hapus
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#EAD2D6] dark:border-[#614F66] text-[11px] text-[#615165] dark:text-[#DDD0D9]"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-medium text-[#B0413E] dark:text-[#E89B8D] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center gap-1 transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
