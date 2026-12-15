import React, { useEffect, useState } from 'react';
import { Link2, Trash2, X } from 'lucide-react';
import { sanitizeLinkHref } from '../utils/richText';
import { ModalPortal } from './ModalPortal';

interface InsertLinkModalProps {
  open: boolean;
  initialUrl: string;
  initialText: string;
  hasExistingLink: boolean;
  hasSelection: boolean;
  onClose: () => void;
  onApply: (url: string, linkText?: string) => void;
  onRemove: () => void;
}

export const InsertLinkModal: React.FC<InsertLinkModalProps> = ({
  open,
  initialUrl,
  initialText,
  hasExistingLink,
  hasSelection,
  onClose,
  onApply,
  onRemove,
}) => {
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [textInput, setTextInput] = useState(initialText);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setUrlInput(initialUrl || 'https://');
    setTextInput(initialText);
    setError(null);
  }, [open, initialUrl, initialText]);

  if (!open) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const safeUrl = sanitizeLinkHref(urlInput);
    if (!safeUrl) {
      setError('Masukkan alamat tautan yang valid dengan awalan http:// atau https://');
      return;
    }
    onApply(safeUrl, !hasSelection ? textInput.trim() || safeUrl : undefined);
    onClose();
  }

  return (
    <ModalPortal>
      <div
        className="rc-modal-backdrop fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="insert-link-modal-title"
      >
      <form
        onSubmit={handleSubmit}
        className="rc-modal-panel paper-surface w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 sm:p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#EAD2D6]/75 dark:border-[#614F66]">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3]" />
            <h2
              id="insert-link-modal-title"
              className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
            >
              {hasExistingLink ? 'Ubah Tautan' : 'Sisipkan Tautan'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
            aria-label="Tutup dialog tautan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3.5">
          {!hasSelection && (
            <div className="space-y-1.5">
              <label
                htmlFor="rich-link-text"
                className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
              >
                Teks Tampilan (opsional)
              </label>
              <input
                id="rich-link-text"
                type="text"
                maxLength={200}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Misal: Referensi riset"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="rich-link-url"
              className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
            >
              Alamat Tautan (URL)
            </label>
            <input
              id="rich-link-url"
              type="url"
              autoFocus
              required
              maxLength={2048}
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (error) setError(null);
              }}
              placeholder="https://contoh.com/referensi"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm font-mono text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
            />
          </div>

          {error && (
            <p className="text-xs text-[#B0413E] dark:text-[#E89B8D] leading-relaxed">
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EAD2D6]/75 dark:border-[#614F66]">
          {hasExistingLink ? (
            <button
              type="button"
              onClick={() => {
                onRemove();
                onClose();
              }}
              className="min-h-[42px] px-3 py-2 rounded-xl text-xs font-medium text-[#B0413E] dark:text-[#E89B8D] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Tautan</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold"
            >
              Terapkan
            </button>
          </div>
        </div>
      </form>
    </div>
    </ModalPortal>
  );
};
