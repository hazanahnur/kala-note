import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'menu' | 'button';
  onAfterAction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'menu',
  onAfterAction,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (!isInstallable && !isIOS) {
    return null;
  }

  async function handleClick() {
    if (isInstallable) {
      await install();
      onAfterAction?.();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  }

  const triggerClass =
    variant === 'menu'
      ? 'tactile-btn w-full min-h-[44px] px-3 py-2 rounded-xl text-left text-sm text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center gap-2.5'
      : 'tactile-btn paper-surface w-full sm:w-auto min-h-[52px] px-5 py-3.5 rounded-2xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center justify-center gap-2.5';

  return (
    <>
      <button type="button" onClick={() => void handleClick()} className={triggerClass}>
        <Download className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0" />
        <span>{isIOS && !isInstallable ? 'Pasang di Layar Utama' : 'Pasang Aplikasi'}</span>
      </button>

      {showIOSGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-pwa-install-modal="true"
            className="rc-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="rc-modal-panel paper-surface w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-6 space-y-5 shadow-xl">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#EAD2D6]/80 dark:border-[#614F66]">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-[#FBE8EB] dark:bg-[#4D3947] border border-[#FDADB3] dark:border-[#FDADB3]/60 text-[#8E3E4B] dark:text-[#FDADB3] flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4" />
                  </span>
                  <h2
                    id="ios-install-title"
                    className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
                  >
                    Pasang di iPhone / iPad
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                  aria-label="Tutup panduan pasang"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <ol className="space-y-3 text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-nums font-semibold text-[#8E3E4B] dark:text-[#FDADB3] shrink-0">
                    1.
                  </span>
                  <span>
                    Ketuk tombol <strong className="text-[#3F3242] dark:text-[#F9F2F4] inline-flex items-center gap-1">Bagikan <Share className="w-3.5 h-3.5 inline" /></strong> pada bilah Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-nums font-semibold text-[#8E3E4B] dark:text-[#FDADB3] shrink-0">
                    2.
                  </span>
                  <span>
                    Gulir ke bawah lalu pilih{' '}
                    <strong className="text-[#3F3242] dark:text-[#F9F2F4]">
                      Tambahkan ke Layar Utama
                    </strong>{' '}
                    (Add to Home Screen).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-nums font-semibold text-[#8E3E4B] dark:text-[#FDADB3] shrink-0">
                    3.
                  </span>
                  <span>
                    Ketuk <strong className="text-[#3F3242] dark:text-[#F9F2F4]">Tambah</strong> untuk membuka Kala Note seperti aplikasi mandiri.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold transition-colors"
              >
                Mengerti
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
