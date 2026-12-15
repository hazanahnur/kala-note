import React from 'react';
import { X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Batal',
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <ModalPortal>
      <div
        className="rc-modal-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
      >
        <div className="rc-modal-panel paper-surface w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-6 space-y-5 shadow-xl">
          <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#EAD2D6]/80 dark:border-[#614F66]">
            <h3
              id="confirm-dialog-title"
              className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
            >
              {title}
            </h3>
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
              aria-label="Tutup dialog"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <p className="text-sm leading-relaxed text-[#615165] dark:text-[#DDD0D9]">
            {description}
          </p>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2 border-t border-[#EAD2D6]/70 dark:border-[#614F66]">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] transition-colors whitespace-nowrap"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className={`min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                destructive
                  ? 'bg-[#B0413E] hover:bg-[#963330] dark:bg-[#B0413E] dark:hover:bg-[#C85A53] text-[#FFF9FA]'
                  : 'bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242]'
              } disabled:opacity-60`}
            >
              {busy ? 'Memproses...' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
