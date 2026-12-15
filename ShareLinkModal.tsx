import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  EyeOff,
  Globe,
  Link2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type {
  EditorFontKey,
  EditorFontSize,
  SharedChapterSnapshot,
  SharedLink,
  ShareTargetType,
} from '../types';
import {
  deleteSharedLink,
  toggleSharedLinkActive,
  upsertSharedLink,
} from '../services/firestoreService';
import { formatIndonesianDate, formatIndonesianTime } from '../utils/formatters';
import { ModalPortal } from './ModalPortal';

interface ShareLinkModalProps {
  open: boolean;
  uid: string;
  targetType: ShareTargetType;
  targetId: string;
  title: string;
  subtitle: string;
  defaultAuthorName: string;
  content: string;
  editorFont?: EditorFontKey;
  editorFontSize?: EditorFontSize;
  chapters?: SharedChapterSnapshot[];
  existingLink: SharedLink | null;
  onClose: () => void;
  onOpenPreview?: (shareId: string) => void;
}

interface ShareUrlResolution {
  url: string;
  originLabel: string;
  isConfiguredPublicUrl: boolean;
  isDevPreviewOrigin: boolean;
}

function buildShareUrl(shareId: string): ShareUrlResolution {
  const encoded = encodeURIComponent(shareId);
  if (typeof window === 'undefined') {
    return {
      url: `/?share=${encoded}`,
      originLabel: '',
      isConfiguredPublicUrl: false,
      isDevPreviewOrigin: false,
    };
  }

  const configuredRaw = (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined)?.trim();
  const currentUrl = new URL(window.location.href);
  const isDevPreviewOrigin = currentUrl.hostname.startsWith('ais-dev-');

  let targetOrigin = currentUrl.origin;
  let isConfiguredPublicUrl = false;

  if (configuredRaw) {
    try {
      targetOrigin = new URL(configuredRaw).origin;
      isConfiguredPublicUrl = true;
    } catch {
      targetOrigin = currentUrl.origin;
    }
  }

  return {
    url: `${targetOrigin}/?share=${encoded}`,
    originLabel: targetOrigin,
    isConfiguredPublicUrl,
    isDevPreviewOrigin,
  };
}

export const ShareLinkModal: React.FC<ShareLinkModalProps> = ({
  open,
  uid,
  targetType,
  targetId,
  title,
  subtitle,
  defaultAuthorName,
  content,
  editorFont,
  editorFontSize,
  chapters,
  existingLink,
  onClose,
  onOpenPreview,
}) => {
  const [authorName, setAuthorName] = useState(defaultAuthorName);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAuthorName(existingLink ? existingLink.authorName : defaultAuthorName);
    setCopied(false);
    setStatusMessage(null);
    setErrorMessage(null);
    setConfirmDelete(false);
  }, [open, existingLink?.id, defaultAuthorName]);

  if (!open) return null;

  const shareUrlInfo = existingLink ? buildShareUrl(existingLink.id) : null;
  const shareUrl = shareUrlInfo?.url || '';
  const originLabel = shareUrlInfo?.originLabel || '';
  const isConfiguredPublicUrl = shareUrlInfo?.isConfiguredPublicUrl ?? false;
  const isDevPreviewOrigin =
    shareUrlInfo?.isDevPreviewOrigin ??
    (typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-'));
  const hasChapters = targetType === 'project';
  const chapterCount = chapters?.length || 0;

  async function handleCopyUrl(urlToCopy: string) {
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setErrorMessage('Browser menolak menyalin otomatis. Silakan salin manual dari kotak tautan.');
    }
  }

  async function handleCreateOrSync(reactivate = true) {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const shareId = await upsertSharedLink(
        uid,
        {
          targetType,
          targetId,
          title: title.trim() || (hasChapters ? 'Proyek Tanpa Judul' : 'Draf Tanpa Judul'),
          subtitle,
          authorName,
          content,
          editorFont,
          editorFontSize,
          chapters: chapters || [],
          active: reactivate,
        },
        existingLink?.id
      );
      const { url } = buildShareUrl(shareId);
      if (!existingLink) {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2400);
        } catch {
          // ignore clipboard permission failure
        }
        setStatusMessage('Tautan baca siap dibagikan.');
      } else {
        setStatusMessage('Isi tautan diperbarui sesuai naskah terbarumu.');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal menyiapkan tautan berbagi.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive() {
    if (!existingLink) return;
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const nextActive = !existingLink.active;
      await toggleSharedLinkActive(existingLink.id, nextActive);
      setStatusMessage(
        nextActive
          ? 'Tautan diaktifkan kembali dan bisa dibaca.'
          : 'Tautan dijeda. Pembaca tidak dapat membukanya sementara.'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal mengubah status tautan.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteLink() {
    if (!existingLink) return;
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await deleteSharedLink(existingLink.id, uid);
      setConfirmDelete(false);
      setStatusMessage('Tautan dicabut dan dihapus permanen.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal mencabut tautan.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalPortal>
      <div
        className="rc-modal-backdrop fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-link-modal-title"
      >
      <div className="rc-modal-panel paper-surface w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 sm:p-6 space-y-5 shadow-xl">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#EAD2D6]/75 dark:border-[#614F66]">
          <div className="space-y-1 min-w-0">
            <h2
              id="share-link-modal-title"
              className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
            >
              Bagikan Link (Hanya Lihat &amp; Masukan)
            </h2>
            <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
              {hasChapters
                ? `Salinan naskah proyek "${title || 'Tanpa Judul'}" (${chapterCount} bab).`
                : `Salinan baca-saja dari "${title.trim() || 'Draf Tanpa Judul'}".`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] shrink-0"
            aria-label="Tutup jendela bagikan link"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Security explanation */}
        <div className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-4 flex items-start gap-3">
          <ShieldCheck className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0 mt-0.5" />
          <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
            Pembaca hanya bisa membuka <strong>mode baca-saja</strong> (dengan lapisan anti-salin teks
            dan tanda air halus) serta menulis <strong>masukan singkat</strong> yang langsung masuk
            ke tab <strong>Masukan Pembaca</strong> milikmu. Draf pribadi, catatan samping, dan
            proyekmu yang lain tetap tertutup rapat.
          </p>
        </div>

        {/* Optional author display name */}
        <div className="space-y-1.5">
          <label
            htmlFor="share-author-name"
            className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
          >
            Nama penulis yang ditampilkan (opsional)
          </label>
          <input
            id="share-author-name"
            type="text"
            maxLength={120}
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            placeholder="Kosongkan jika ingin anonim"
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
          />
        </div>

        {existingLink ? (
          <div className="space-y-4">
            {/* Current Status & URL Box */}
            <div className="rounded-2xl bg-[#F5E5E8] dark:bg-[#342937] border border-[#EAD2D6] dark:border-[#614F66] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span
                  className={`font-semibold flex items-center gap-1.5 ${
                    existingLink.active
                      ? 'text-[#8E3E4B] dark:text-[#FDADB3]'
                      : 'text-[#8C6A34] dark:text-[#FDADB3]'
                  }`}
                >
                  {existingLink.active ? (
                    <Globe className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {existingLink.active
                      ? 'Aktif · Bisa dibuka lewat tautan'
                      : 'Dijeda · Akses ditutup sementara'}
                  </span>
                </span>
                <span className="text-[11px] text-[#615165] dark:text-[#DDD0D9]">
                  Disinkronkan {formatIndonesianDate(existingLink.updatedAtMs)} ·{' '}
                  {formatIndonesianTime(existingLink.updatedAtMs)}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.target.select()}
                  aria-label="Alamat tautan baca"
                  className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-xl bg-[#FFF9FA] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-xs font-mono text-[#3F3242] dark:text-[#F9F2F4]"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyUrl(shareUrl)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Link</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-1 text-[11px] text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                {originLabel && (
                  <p>
                    Alamat aplikasi yang dipakai:{' '}
                    <span className="font-mono text-[#3F3242] dark:text-[#F9F2F4]">
                      {originLabel}/?share=...
                    </span>
                    {isConfiguredPublicUrl ? ' (dari VITE_PUBLIC_APP_URL)' : ''}
                  </p>
                )}
                {isDevPreviewOrigin && !isConfiguredPublicUrl ? (
                  <p>
                    Saat ini kamu membuka dari pratinjau pengembang (<span className="font-mono">ais-dev-...</span>).
                    Setelah aplikasi di-publish atau dibuka dari alamat publiknya, link yang dibuat
                    akan otomatis memakai domain publik dan bisa dibuka langsung di tab penyamaran tanpa login.
                    Untuk cek cepat sebelum publish, gunakan tombol <strong>Lihat Tampilan Baca</strong>.
                  </p>
                ) : (
                  <p>
                    Pembaca luar dapat langsung membuka tautan ini di tab penyamaran tanpa perlu login.
                  </p>
                )}
              </div>
            </div>

            {/* Action buttons for existing share link */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreateOrSync(existingLink.active)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-1.5 transition-colors disabled:opacity-60"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Perbarui Isi Link</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleToggleActive()}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-1.5 transition-colors disabled:opacity-60"
              >
                {existingLink.active ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Nonaktifkan Sementara</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3.5 h-3.5" />
                    <span>Aktifkan Lagi</span>
                  </>
                )}
              </button>

              {onOpenPreview && existingLink.active && (
                <button
                  type="button"
                  onClick={() => onOpenPreview(existingLink.id)}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#FDADB3] dark:border-[#614F66] text-[#8E3E4B] dark:text-[#FDADB3] hover:bg-[#FBE8EB] dark:hover:bg-[#4D3947] text-xs font-medium transition-colors"
                >
                  Lihat Tampilan Baca
                </button>
              )}
            </div>

            {/* Inline delete confirmation */}
            <div className="pt-3 border-t border-[#EAD2D6] dark:border-[#614F66]">
              {!confirmDelete ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[40px] text-xs font-medium text-[#B0413E] dark:text-[#E89B8D] hover:underline flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Cabut & hapus link permanen</span>
                </button>
              ) : (
                <div className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-3.5 space-y-2.5">
                  <p className="text-xs text-[#3F3242] dark:text-[#F9F2F4] leading-relaxed">
                    Hapus tautan ini secara permanen? Siapa pun yang menyimpan tautan lama tidak
                    akan bisa membukanya lagi. Draf aslimu dan seluruh masukan pembaca yang sudah
                    diterima tetap tersimpan aman.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteLink()}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#B0413E] hover:bg-[#963330] dark:bg-[#B0413E] dark:hover:bg-[#C85A53] text-[#FFF9FA] text-xs font-semibold disabled:opacity-60"
                    >
                      {busy ? 'Menghapus...' : 'Ya, Cabut Link'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCreateOrSync(true)}
            className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <Link2 className="w-4 h-4" />
            <span>{busy ? 'Menyiapkan Tautan...' : 'Buat & Aktifkan Link Baca'}</span>
          </button>
        )}

        {statusMessage && (
          <p className="text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
            {statusMessage}
          </p>
        )}
        {errorMessage && (
          <p className="text-xs text-[#B0413E] dark:text-[#E89B8D]">{errorMessage}</p>
        )}
      </div>
    </div>
    </ModalPortal>
  );
};
