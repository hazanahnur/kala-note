import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ImagePlus,
  Link2,
  Upload,
  X,
} from 'lucide-react';
import type { ImageAlignKey, ImageWidthPercent } from '../types';
import { prepareUploadedImage } from '../utils/imageUpload';
import {
  ALLOWED_IMAGE_WIDTHS,
  MAX_IMAGE_DATA_URL_CHARS,
  sanitizeImageSrc,
} from '../utils/richText';
import { ModalPortal } from './ModalPortal';

interface InsertImageModalProps {
  open: boolean;
  remainingHtmlBudget: number;
  onClose: () => void;
  onInsert: (payload: {
    src: string;
    alt: string;
    align: ImageAlignKey;
    widthPercent: ImageWidthPercent;
  }) => void;
}

export const InsertImageModal: React.FC<InsertImageModalProps> = ({
  open,
  remainingHtmlBudget,
  onClose,
  onInsert,
}) => {
  const [sourceTab, setSourceTab] = useState<'upload' | 'url'>('upload');
  const [uploadedSrc, setUploadedSrc] = useState('');
  const [uploadedInfo, setUploadedInfo] = useState('');
  const [processingUpload, setProcessingUpload] = useState(false);

  const [urlInput, setUrlInput] = useState('');
  const [urlPreviewStatus, setUrlPreviewStatus] = useState<'idle' | 'ok' | 'error'>('idle');

  const [altText, setAltText] = useState('');
  const [align, setAlign] = useState<ImageAlignKey>('center');
  const [widthPercent, setWidthPercent] = useState<ImageWidthPercent>(100);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const validatedUrl = sourceTab === 'url' ? sanitizeImageSrc(urlInput) : null;
  const activeSrc = sourceTab === 'upload' ? uploadedSrc : validatedUrl || '';

  const resetAndClose = () => {
    setErrorMsg(null);
    onClose();
  };

  async function handleFilePicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    const maxBudgetForImage = Math.min(
      MAX_IMAGE_DATA_URL_CHARS,
      Math.max(0, remainingHtmlBudget - 220)
    );
    if (maxBudgetForImage < 12000) {
      setErrorMsg(
        'Ruang penyimpanan tulisan ini hampir penuh. Gunakan opsi URL gambar eksternal atau hapus gambar lama yang tidak diperlukan.'
      );
      return;
    }

    setProcessingUpload(true);
    try {
      const prepared = await prepareUploadedImage(file, maxBudgetForImage);
      setUploadedSrc(prepared.dataUrl);
      const kb = Math.max(1, Math.round(prepared.approxBytes / 1024));
      setUploadedInfo(`${prepared.width} × ${prepared.height} px · ~${kb} KB`);
      if (!altText.trim()) {
        const cleanFileTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        if (cleanFileTitle) {
          setAltText(cleanFileTitle.slice(0, 120));
        }
      }
    } catch (err) {
      setUploadedSrc('');
      setUploadedInfo('');
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses gambar.');
    } finally {
      setProcessingUpload(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (sourceTab === 'upload') {
      if (!uploadedSrc) {
        setErrorMsg('Pilih file gambar PNG, JPG/JPEG, atau WebP terlebih dahulu.');
        return;
      }
      if (uploadedSrc.length + 180 > remainingHtmlBudget) {
        setErrorMsg(
          'Ukuran gambar melebihi sisa kapasitas penyimpanan dokumen ini. Gunakan URL gambar atau ringkas isi dokumen.'
        );
        return;
      }
      onInsert({
        src: uploadedSrc,
        alt: altText.trim().slice(0, 200),
        align,
        widthPercent,
      });
      resetAndClose();
      return;
    }

    const safeUrl = sanitizeImageSrc(urlInput);
    if (!safeUrl || !/^https?:\/\//i.test(safeUrl)) {
      setErrorMsg('Masukkan URL gambar yang valid diawali http:// atau https://.');
      return;
    }
    if (safeUrl.length + 180 > remainingHtmlBudget) {
      setErrorMsg('Sisa kapasitas dokumen ini tidak mencukupi untuk menyisipkan tautan.');
      return;
    }

    onInsert({
      src: safeUrl,
      alt: altText.trim().slice(0, 200),
      align,
      widthPercent,
    });
    resetAndClose();
  }

  const optionBtnBase =
    'tactile-btn min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors';
  const optionBtnActive =
    'bg-[#3F3242] dark:bg-[#FDADB3] border-[#3F3242] dark:border-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] font-semibold';
  const optionBtnInactive =
    'bg-[#FAF1F2] dark:bg-[#3F3242] border-[#EAD2D6] dark:border-[#614F66] text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]';

  return (
    <ModalPortal>
      <div
        className="rc-modal-backdrop fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="insert-image-modal-title"
      >
      <form
        onSubmit={handleSubmit}
        className="rc-modal-panel paper-surface w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 sm:p-6 space-y-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EAD2D6]/75 dark:border-[#614F66]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FBE8EB] dark:bg-[#4D3947] border border-[#FDADB3] dark:border-[#FDADB3]/50 flex items-center justify-center shrink-0">
              <ImagePlus className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3]" />
            </div>
            <div>
              <h2
                id="insert-image-modal-title"
                className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
              >
                Sisip Gambar ke Tulisan
              </h2>
              <p className="text-xs text-[#615165] dark:text-[#DDD0D9]">
                Pilih gambar dari perangkat atau tempel URL gambar aman.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="min-h-[40px] min-w-[40px] -mr-1.5 -mt-1 flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
            aria-label="Tutup jendela sisip gambar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F5E5E8] dark:bg-[#342937] border border-[#EAD2D6] dark:border-[#614F66]">
          <button
            type="button"
            onClick={() => {
              setSourceTab('upload');
              setErrorMsg(null);
            }}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              sourceTab === 'upload'
                ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Unggah File</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSourceTab('url');
              setErrorMsg(null);
            }}
            className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              sourceTab === 'url'
                ? 'bg-[#FFF9FA] dark:bg-[#4B3C4F] text-[#3F3242] dark:text-[#F9F2F4] shadow-xs'
                : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>URL Gambar</span>
          </button>
        </div>

        {/* Source Input */}
        {sourceTab === 'upload' ? (
          <div className="space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              onChange={(e) => void handleFilePicked(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={processingUpload}
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[84px] px-4 py-4 rounded-2xl border-2 border-dashed border-[#D68A96] dark:border-[#614F66] bg-[#FAF1F2]/80 dark:bg-[#3F3242]/80 hover:border-[#FDADB3] dark:hover:border-[#FDADB3] flex flex-col items-center justify-center gap-1.5 text-center transition-colors disabled:opacity-60"
            >
              <Upload className="w-5 h-5 text-[#8E3E4B] dark:text-[#FDADB3]" />
              <span className="text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                {processingUpload
                  ? 'Memproses dan meringankan gambar...'
                  : uploadedSrc
                    ? 'Ganti File Gambar Lain'
                    : 'Pilih Gambar dari Perangkat'}
              </span>
              <span className="text-[11px] text-[#615165] dark:text-[#DDD0D9]">
                PNG, JPG/JPEG, atau WebP · Maks. 5 MB (otomatis dioptimalkan)
              </span>
            </button>

            {uploadedSrc && (
              <div className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-3 space-y-2">
                <img
                  src={uploadedSrc}
                  alt={altText || 'Pratinjau gambar'}
                  className="max-h-44 mx-auto rounded-xl object-contain"
                />
                {uploadedInfo && (
                  <p className="text-[11px] text-center font-mono-nums text-[#615165] dark:text-[#DDD0D9]">
                    Siap disisipkan ({uploadedInfo})
                  </p>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="insert-image-url-input"
                className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
              >
                Alamat URL Gambar (http:// atau https://)
              </label>
              <input
                id="insert-image-url-input"
                type="url"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setUrlPreviewStatus('idle');
                  setErrorMsg(null);
                }}
                placeholder="https://contoh.com/ilustrasi-cerita.jpg"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
              />
            </div>

            {urlInput.trim().length > 0 && !validatedUrl && (
              <p className="text-xs text-[#B0413E] dark:text-[#E89B8D]">
                URL harus berupa tautan http:// atau https:// yang valid.
              </p>
            )}

            {validatedUrl && (
              <div className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-3 space-y-2">
                <img
                  src={validatedUrl}
                  alt={altText || 'Pratinjau URL gambar'}
                  onLoad={() => setUrlPreviewStatus('ok')}
                  onError={() => setUrlPreviewStatus('error')}
                  className={`max-h-44 mx-auto rounded-xl object-contain ${
                    urlPreviewStatus === 'error' ? 'hidden' : 'block'
                  }`}
                />
                {urlPreviewStatus === 'error' && (
                  <p className="text-xs text-[#8E3E4B] dark:text-[#FDADB3] text-center py-2">
                    Pratinjau gagal dimuat di browser (pastikan URL mengarah langsung ke berkas gambar). Kamu tetap bisa menyisipkannya bila tautan benar.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Caption / Alt + Alignment + Responsive Size */}
        <div className="space-y-3.5 pt-2 border-t border-[#EAD2D6]/75 dark:border-[#614F66]">
          <div className="space-y-1.5">
            <label
              htmlFor="insert-image-alt-input"
              className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
            >
              Keterangan Gambar (opsional)
            </label>
            <input
              id="insert-image-alt-input"
              type="text"
              maxLength={200}
              value={altText}
              onChange={(e) => setAltText(e.target.value)}
              placeholder="Misal: Sketsa suasana stasiun tua saat senja"
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                Perataan
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  aria-pressed={align === 'left'}
                  onClick={() => setAlign('left')}
                  className={`${optionBtnBase} ${
                    align === 'left' ? optionBtnActive : optionBtnInactive
                  }`}
                >
                  <AlignLeft className="w-3.5 h-3.5" />
                  <span>Kiri</span>
                </button>
                <button
                  type="button"
                  aria-pressed={align === 'center'}
                  onClick={() => setAlign('center')}
                  className={`${optionBtnBase} ${
                    align === 'center' ? optionBtnActive : optionBtnInactive
                  }`}
                >
                  <AlignCenter className="w-3.5 h-3.5" />
                  <span>Tengah</span>
                </button>
                <button
                  type="button"
                  aria-pressed={align === 'right'}
                  onClick={() => setAlign('right')}
                  className={`${optionBtnBase} ${
                    align === 'right' ? optionBtnActive : optionBtnInactive
                  }`}
                >
                  <AlignRight className="w-3.5 h-3.5" />
                  <span>Kanan</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]">
                Lebar di Lembar
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {ALLOWED_IMAGE_WIDTHS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    aria-pressed={widthPercent === pct}
                    onClick={() => setWidthPercent(pct)}
                    className={`${optionBtnBase} px-1.5 font-mono-nums ${
                      widthPercent === pct ? optionBtnActive : optionBtnInactive
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-[#F8E5E3] dark:bg-[#3A2422] border border-[#DFB8B4] dark:border-[#6E3A36] px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#963330] dark:text-[#E89B8D]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2 border-t border-[#EAD2D6]/75 dark:border-[#614F66]">
          <button
            type="button"
            onClick={resetAndClose}
            className="tactile-btn min-h-[44px] px-4 py-2.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!activeSrc || processingUpload}
            className="tactile-btn min-h-[44px] px-5 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold disabled:opacity-50"
          >
            Sisipkan Gambar
          </button>
        </div>
      </form>
    </div>
    </ModalPortal>
  );
};
