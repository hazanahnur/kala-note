import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Lock,
  MessageSquareText,
  Moon,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { SharedLink, ThemeMode } from '../types';
import {
  fetchSharedLinkResult,
  submitSharedLinkFeedback,
} from '../services/firestoreService';
import {
  countWords,
  estimateReadingMinutes,
  formatIndonesianDate,
} from '../utils/formatters';
import { BrandLogo, CollaborationFooterBadge } from './BrandLogo';
import { RichContentViewer } from './RichContentViewer';

interface SharedReaderViewProps {
  shareId: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onExitShare: () => void;
}

function isFeedbackFormTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest('[data-reader-feedback-form="true"]')) return true;
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  );
}

export const SharedReaderView: React.FC<SharedReaderViewProps> = ({
  shareId,
  theme,
  onToggleTheme,
  onExitShare,
}) => {
  const [loading, setLoading] = useState(true);
  const [sharedDoc, setSharedDoc] = useState<SharedLink | null>(null);
  const [loadError, setLoadError] = useState<'unavailable' | 'network-error' | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [protectionToast, setProtectionToast] = useState<string | null>(null);
  const [isPrivacyShieldActive, setIsPrivacyShieldActive] = useState(false);
  const [articleHeight, setArticleHeight] = useState(0);
  const toastTimerRef = useRef<number | null>(null);
  const shieldFlashTimerRef = useRef<number | null>(null);
  const articleRef = useRef<HTMLElement | null>(null);

  // Reader feedback form state
  const [fbReaderName, setFbReaderName] = useState('');
  const [fbChapterLabel, setFbChapterLabel] = useState('');
  const [fbComment, setFbComment] = useState('');
  const [fbSending, setFbSending] = useState(false);
  const [fbError, setFbError] = useState<string | null>(null);
  const [fbSent, setFbSent] = useState(false);

  const showProtectionNotice = useCallback((message?: string) => {
    setProtectionToast(
      message ||
        'Mode baca-saja: penyalinan langsung dinonaktifkan untuk menjaga hak cipta penulis.'
    );
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setProtectionToast(null);
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  const flashPrivacyShield = useCallback(
    (message: string) => {
      setIsPrivacyShieldActive(true);
      showProtectionNotice(message);
      if (shieldFlashTimerRef.current) {
        window.clearTimeout(shieldFlashTimerRef.current);
      }
      shieldFlashTimerRef.current = window.setTimeout(() => {
        if (!document.hidden && document.hasFocus()) {
          setIsPrivacyShieldActive(false);
        }
        shieldFlashTimerRef.current = null;
      }, 1900);
    },
    [showProtectionNotice]
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    void fetchSharedLinkResult(shareId)
      .then((result) => {
        if (!active) return;
        if (result.status === 'ok') {
          setSharedDoc(result.data);
          setLoadError(null);
        } else {
          setSharedDoc(null);
          setLoadError(result.status);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shareId, reloadNonce]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (shieldFlashTimerRef.current) {
        window.clearTimeout(shieldFlashTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const el = articleRef.current;
    if (!el || !sharedDoc) {
      setArticleHeight(0);
      return;
    }

    const updateHeight = () => {
      setArticleHeight(el.scrollHeight || el.clientHeight || 0);
    };

    updateHeight();

    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(() => {
      updateHeight();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, [sharedDoc]);

  // Anti-copy, screenshot deterrent, and focus-loss blur protections (scoped away from feedback inputs)
  useEffect(() => {
    if (!sharedDoc) {
      setIsPrivacyShieldActive(false);
      return;
    }

    function isScreenshotShortcut(e: KeyboardEvent): boolean {
      const key = e.key.toLowerCase();
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen') return true;
      if ((e.metaKey || e.ctrlKey) && e.shiftKey) {
        if (['3', '4', '5', '6', '#', '$', '%', '^', 's'].includes(key)) {
          return true;
        }
      }
      return false;
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (isScreenshotShortcut(e)) {
        e.preventDefault();
        try {
          if (navigator.clipboard?.writeText) {
            void navigator.clipboard.writeText('');
          }
        } catch {
          // ignore clipboard permission errors
        }
        flashPrivacyShield(
          'Mode baca terlindungi: tangkapan layar diburamkan dan ditandai watermark kepemilikan.'
        );
        return;
      }

      if (isFeedbackFormTarget(e.target)) return;

      const key = e.key.toLowerCase();
      if (e.key === 'F12' || ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(key))) {
        e.preventDefault();
        showProtectionNotice();
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        if (['c', 'x', 'a', 's', 'u', 'p'].includes(key)) {
          e.preventDefault();
          showProtectionNotice();
        }
      }
    }

    function handleKeyUp(e: KeyboardEvent) {
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen') {
        try {
          if (navigator.clipboard?.writeText) {
            void navigator.clipboard.writeText('');
          }
        } catch {
          // ignore clipboard permission errors
        }
        flashPrivacyShield(
          'Mode baca terlindungi: tangkapan layar diburamkan dan ditandai watermark kepemilikan.'
        );
      }
    }

    function handleClipboardEvent(e: ClipboardEvent) {
      if (isFeedbackFormTarget(e.target)) return;
      e.preventDefault();
      showProtectionNotice();
    }

    function handleContextMenu(e: MouseEvent) {
      if (isFeedbackFormTarget(e.target)) return;
      e.preventDefault();
      showProtectionNotice();
    }

    function handleSelectStart(e: Event) {
      if (isFeedbackFormTarget(e.target)) return;
      e.preventDefault();
    }

    function handleDragStart(e: DragEvent) {
      if (isFeedbackFormTarget(e.target)) return;
      e.preventDefault();
    }

    function handleWindowBlur() {
      setIsPrivacyShieldActive(true);
    }

    function handleWindowFocus() {
      if (!document.hidden && !shieldFlashTimerRef.current) {
        setIsPrivacyShieldActive(false);
      }
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        setIsPrivacyShieldActive(true);
      } else if (document.hasFocus() && !shieldFlashTimerRef.current) {
        setIsPrivacyShieldActive(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('keyup', handleKeyUp, { capture: true });
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('copy', handleClipboardEvent);
    document.addEventListener('cut', handleClipboardEvent);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('selectstart', handleSelectStart);
    document.addEventListener('dragstart', handleDragStart);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('keyup', handleKeyUp, { capture: true });
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('copy', handleClipboardEvent);
      document.removeEventListener('cut', handleClipboardEvent);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('selectstart', handleSelectStart);
      document.removeEventListener('dragstart', handleDragStart);
    };
  }, [sharedDoc, showProtectionNotice, flashPrivacyShield]);

  async function handleSubmitReaderFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (!sharedDoc) return;
    const trimmedComment = fbComment.trim();
    if (trimmedComment.length < 3) {
      setFbError('Tuliskan masukan minimal 3 karakter agar jelas terbaca penulis.');
      return;
    }
    setFbSending(true);
    setFbError(null);
    try {
      await submitSharedLinkFeedback({
        shareId: sharedDoc.id,
        ownerId: sharedDoc.ownerId,
        targetType: sharedDoc.targetType,
        targetId: sharedDoc.targetId,
        chapterLabel: fbChapterLabel,
        readerName: fbReaderName,
        comment: trimmedComment,
      });
      setFbComment('');
      setFbSent(true);
    } catch (err) {
      setFbError(
        err instanceof Error
          ? err.message
          : 'Masukan belum berhasil dikirim. Periksa koneksi lalu coba lagi.'
      );
    } finally {
      setFbSending(false);
    }
  }

  const totalWords = useMemo(() => {
    if (!sharedDoc) return 0;
    if (sharedDoc.targetType === 'project') {
      return sharedDoc.chapters.reduce((sum, ch) => sum + countWords(ch.content), 0);
    }
    return countWords(sharedDoc.content);
  }, [sharedDoc]);

  const readingMinutes = estimateReadingMinutes(totalWords);

  const shortAccessCode = useMemo(() => {
    const clean = shareId.replace(/^shr_/, '');
    return clean.slice(-8).toUpperCase() || 'BACA';
  }, [shareId]);

  const templateSectionCount = useMemo(() => {
    if (!sharedDoc) return 0;
    const countMatches = (html: string) =>
      (html.match(/data-template-section/g) || []).length;
    if (sharedDoc.targetType === 'project') {
      return sharedDoc.chapters.reduce((sum, ch) => sum + countMatches(ch.content), 0);
    }
    return countMatches(sharedDoc.content);
  }, [sharedDoc]);

  const watermarkSlots = useMemo(() => {
    const chapterCount = sharedDoc?.targetType === 'project' ? sharedDoc.chapters.length : 1;
    const wordEstimate = Math.ceil(totalWords / 14) * 3 + chapterCount * 10 + templateSectionCount * 12;
    const heightEstimate = articleHeight > 0 ? Math.ceil(articleHeight / 95) * 4 : 0;
    const count = Math.min(480, Math.max(36, wordEstimate, heightEstimate));
    return Array.from({ length: count }, (_, idx) => idx);
  }, [totalWords, sharedDoc, templateSectionCount, articleHeight]);

  const watermarkLabelTop = sharedDoc
    ? `Baca-Saja · ${sharedDoc.title.slice(0, 26)}`
    : 'Kala Note';
  const watermarkLabelBottom = sharedDoc?.authorName
    ? `${sharedDoc.authorName.slice(0, 22)} · #${shortAccessCode}`
    : `Hak Cipta Penulis · #${shortAccessCode}`;

  return (
    <div
      className="reader-protected-page min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-[#FAF1F2] dark:bg-[#3F3242] text-[#3F3242] dark:text-[#F9F2F4]"
      onContextMenu={(e) => {
        if (sharedDoc && !isFeedbackFormTarget(e.target)) {
          e.preventDefault();
          showProtectionNotice();
        }
      }}
      onCopy={(e) => {
        if (sharedDoc && !isFeedbackFormTarget(e.target)) {
          e.preventDefault();
          showProtectionNotice();
        }
      }}
      onCut={(e) => {
        if (sharedDoc && !isFeedbackFormTarget(e.target)) {
          e.preventDefault();
          showProtectionNotice();
        }
      }}
      onDragStart={(e) => {
        if (sharedDoc && !isFeedbackFormTarget(e.target)) {
          e.preventDefault();
        }
      }}
    >
      <header className="sticky top-0 z-30 h-14 sm:h-16 bg-[#FAF1F2]/92 dark:bg-[#3F3242]/92 backdrop-blur-md border-b border-[#EAD2D6] dark:border-[#614F66]">
        <div className="max-w-4xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="sm" />
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-display text-base sm:text-lg font-semibold truncate text-[#3F3242] dark:text-[#F9F2F4]">
                  Kala Note
                </span>
                <span className="text-xs text-[#615165] dark:text-[#DDD0D9] hidden md:inline whitespace-nowrap">
                  · Mode Baca Terlindungi
                </span>
              </div>
              <p className="text-[10px] text-[#8E3E4B] dark:text-[#FDADB3] truncate hidden sm:block">
                Muslimah WFH × Kala Note
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] transition-colors"
              aria-label={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#D8B467]" />
              ) : (
                <Moon className="w-4 h-4 text-[#8E3E4B]" />
              )}
            </button>

            <button
              type="button"
              onClick={onExitShare}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Buka Kala Note</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-7 sm:py-11 space-y-7">
        {loading ? (
          <div className="rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-10 text-center shadow-xs">
            <p className="font-display text-lg text-[#615165] dark:text-[#DDD0D9]">
              Membuka lembar bacaan...
            </p>
          </div>
        ) : !sharedDoc ? (
          <div className="rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-8 sm:p-10 text-center space-y-4 shadow-xs">
            <h1 className="font-display text-2xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
              {loadError === 'network-error'
                ? 'Koneksi sedang terganggu'
                : 'Tautan tidak tersedia'}
            </h1>
            <p className="text-sm text-[#615165] dark:text-[#DDD0D9] max-w-md mx-auto leading-relaxed">
              {loadError === 'network-error'
                ? 'Halaman belum berhasil tersambung ke server bacaan. Periksa koneksi internetmu lalu coba muat ulang.'
                : 'Tulisan ini mungkin sudah dinonaktifkan sementara oleh penulisnya, dicabut, atau alamat tautannya kurang lengkap.'}
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              {loadError === 'network-error' && (
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="min-h-[46px] px-5 py-2.5 rounded-2xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-sm font-semibold text-[#3F3242] dark:text-[#F9F2F4] transition-colors"
                >
                  Coba Muat Ulang
                </button>
              )}
              <button
                type="button"
                onClick={onExitShare}
                className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold transition-colors"
              >
                Kembali ke Kala Note
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Polite read-only & copyright notice */}
            <div className="rounded-2xl bg-[#FBE8EB] dark:bg-[#4D3947] border border-[#FDADB3] dark:border-[#614F66] px-4 py-3 flex items-start gap-3">
              <Lock className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0 mt-0.5" />
              <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                Naskah ini dibagikan dalam <strong className="text-[#3F3242] dark:text-[#F9F2F4]">mode baca-saja</strong>{' '}
                dan dilindungi hak cipta penulis. Nikmati bacaannya dengan tenang tanpa menyalin
                atau menyebarluaskan ulang tanpa izin.
              </p>
            </div>

            <article
              ref={articleRef}
              className="reader-protected select-none relative overflow-hidden rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 sm:p-11 space-y-8 shadow-xs"
            >
              {/* Repeating diagonal ownership watermark grid (overlays both manuscript & template cards) */}
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute inset-0 overflow-hidden grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-4 sm:gap-x-6 gap-y-12 sm:gap-y-14 p-4 sm:p-6 content-start opacity-[0.155] dark:opacity-[0.175] z-20"
              >
                {watermarkSlots.map((slot) => (
                  <div
                    key={slot}
                    className="-rotate-18 flex flex-col items-center justify-center text-center text-[#3F3242] dark:text-[#F9F2F4]"
                  >
                    <span className="text-[11px] font-semibold tracking-wide truncate max-w-[175px]">
                      {watermarkLabelTop}
                    </span>
                    <span className="text-[10px] font-mono-nums font-medium truncate max-w-[175px]">
                      {watermarkLabelBottom}
                    </span>
                  </div>
                ))}
              </div>

              {/* Focus-loss & screenshot-shortcut privacy shield overlay */}
              {isPrivacyShieldActive && (
                <div
                  role="status"
                  aria-live="polite"
                  className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 p-6 text-center bg-[#FAF1F2]/84 dark:bg-[#3F3242]/86 backdrop-blur-md"
                >
                  <Lock className="w-6 h-6 text-[#8E3E4B] dark:text-[#FDADB3]" />
                  <p className="font-display text-lg font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                    Tampilan Naskah Disamarkan
                  </p>
                  <p className="text-xs sm:text-sm text-[#615165] dark:text-[#DDD0D9] max-w-sm leading-relaxed">
                    Naskah diburamkan otomatis saat jendela kehilangan fokus atau pintasan tangkapan
                    layar terdeteksi untuk menjaga hak cipta penulis.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (shieldFlashTimerRef.current) {
                        window.clearTimeout(shieldFlashTimerRef.current);
                        shieldFlashTimerRef.current = null;
                      }
                      setIsPrivacyShieldActive(false);
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold transition-colors"
                  >
                    Lanjutkan Membaca
                  </button>
                </div>
              )}

              {/* Foreground readable manuscript content */}
              <div
                className={`relative z-10 space-y-8 max-w-[68ch] mx-auto transition-[filter,opacity] duration-150 ${
                  isPrivacyShieldActive ? 'blur-md opacity-20 pointer-events-none select-none' : ''
                }`}
              >
                <header className="space-y-3 pb-6 border-b border-[#EAD2D6] dark:border-[#614F66]">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
                    <span className="font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                      {sharedDoc.targetType === 'project' ? 'Naskah Proyek' : 'Tulisan'}
                    </span>
                    {sharedDoc.subtitle && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{sharedDoc.subtitle}</span>
                      </>
                    )}
                    {sharedDoc.authorName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Oleh {sharedDoc.authorName}</span>
                      </>
                    )}
                  </div>

                  <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-tight text-balance text-[#3F3242] dark:text-[#F9F2F4]">
                    {sharedDoc.title}
                  </h1>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#615165] dark:text-[#DDD0D9] font-mono-nums">
                    {sharedDoc.targetType === 'project' && (
                      <>
                        <span>{sharedDoc.chapters.length} bab</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span>{totalWords.toLocaleString('id-ID')} kata</span>
                    {readingMinutes > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>~{readingMinutes} menit baca</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>Diperbarui {formatIndonesianDate(sharedDoc.updatedAtMs)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Kode #{shortAccessCode}</span>
                  </div>
                </header>

                {sharedDoc.targetType === 'project' ? (
                  <div className="space-y-10">
                    {sharedDoc.content.trim() && (
                      <p className="text-sm sm:text-base italic text-[#615165] dark:text-[#DDD0D9] leading-relaxed whitespace-pre-line">
                        {sharedDoc.content}
                      </p>
                    )}

                    {sharedDoc.chapters.length > 1 && (
                      <nav
                        aria-label="Daftar bab"
                        className="rounded-2xl bg-[#FBE8EB] dark:bg-[#4D3947] border border-[#EAD2D6] dark:border-[#614F66] p-4 space-y-2.5"
                      >
                        <p className="text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
                          Navigasi Bab ({sharedDoc.chapters.length} bagian)
                        </p>
                        <ol className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                          {sharedDoc.chapters.map((ch, idx) => (
                            <li key={idx}>
                              <a
                                href={`#bab-${idx + 1}`}
                                className="min-h-[40px] px-2.5 py-2 rounded-xl flex items-center text-[#3F3242] dark:text-[#F9F2F4] hover:bg-[#FFF9FA] dark:hover:bg-[#56455A] hover:text-[#8E3E4B] dark:hover:text-[#FDADB3] transition-colors truncate"
                              >
                                <span className="font-medium text-[#8E3E4B] dark:text-[#FDADB3] mr-1.5 shrink-0">
                                  {ch.orderLabel}:
                                </span>
                                <span className="truncate">{ch.title}</span>
                              </a>
                            </li>
                          ))}
                        </ol>
                      </nav>
                    )}

                    {sharedDoc.chapters.length === 0 ? (
                      <p className="text-sm text-[#615165] dark:text-[#DDD0D9]">
                        Proyek ini belum memiliki isi bab untuk dibaca.
                      </p>
                    ) : (
                      sharedDoc.chapters.map((ch, idx) => (
                        <section
                          key={idx}
                          id={`bab-${idx + 1}`}
                          className="scroll-mt-20 space-y-4 pt-8 border-t border-[#EAD2D6] dark:border-[#614F66] first:border-t-0 first:pt-0"
                        >
                          <div className="flex flex-wrap items-end justify-between gap-2">
                            <div className="space-y-1 min-w-0">
                              <p className="text-xs font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                                {ch.orderLabel}
                              </p>
                              <h2 className="font-display text-2xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                                {ch.title}
                              </h2>
                            </div>
                            {sharedDoc.chapters.length > 1 && idx > 0 && (
                              <a
                                href="#top"
                                onClick={(e) => {
                                  e.preventDefault();
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className="min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-medium text-[#8E3E4B] dark:text-[#FDADB3] hover:bg-[#FBE8EB] dark:hover:bg-[#4D3947] flex items-center gap-1 transition-colors"
                              >
                                <ArrowUp className="w-3 h-3" />
                                <span>Daftar Bab</span>
                              </a>
                            )}
                          </div>
                          <RichContentViewer
                            content={ch.content}
                            defaultFont={ch.editorFont || sharedDoc.editorFont || 'sans'}
                            defaultFontSize={ch.editorFontSize || sharedDoc.editorFontSize || 16}
                            emptyText="(Bab ini masih kosong)"
                          />
                        </section>
                      ))
                    )}
                  </div>
                ) : (
                  <RichContentViewer
                    content={sharedDoc.content}
                    defaultFont={sharedDoc.editorFont || 'sans'}
                    defaultFontSize={sharedDoc.editorFontSize || 16}
                    emptyText="(Tulisan ini masih kosong)"
                  />
                )}
              </div>
            </article>

            {/* Reader Feedback Box (Hanya Lihat & Beri Masukan) */}
            <section
              data-reader-feedback-form="true"
              aria-labelledby="reader-feedback-heading"
              className="select-text rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-6 sm:p-8 space-y-5 shadow-xs"
            >
              <div className="flex items-start gap-3">
                <MessageSquareText className="w-5 h-5 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2
                    id="reader-feedback-heading"
                    className="font-display text-xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
                  >
                    Beri Masukan untuk Penulis
                  </h2>
                  <p className="text-xs sm:text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                    Bagikan kesan, catatan alur, atau saran perbaikanmu. Pesanmu hanya terlihat oleh
                    penulis pemilik naskah ini.
                  </p>
                </div>
              </div>

              {fbSent ? (
                <div className="rounded-2xl bg-[#FBE8EB] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0 mt-0.5" />
                    <p className="text-xs sm:text-sm font-medium text-[#3F3242] dark:text-[#F9F2F4] leading-relaxed">
                      Terima kasih! Masukanmu sudah terkirim dan akan muncul di panel Masukan
                      Pembaca milik penulis.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFbSent(false);
                      setFbError(null);
                    }}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] transition-colors"
                  >
                    Kirim Masukan Lain
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmitReaderFeedback(e)} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="reader-feedback-name"
                        className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                      >
                        Namamu (opsional)
                      </label>
                      <input
                        id="reader-feedback-name"
                        type="text"
                        maxLength={80}
                        value={fbReaderName}
                        onChange={(e) => setFbReaderName(e.target.value)}
                        placeholder="Pembaca atau inisialmu..."
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                      />
                    </div>

                    {sharedDoc.targetType === 'project' && sharedDoc.chapters.length > 0 && (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="reader-feedback-chapter"
                          className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                        >
                          Bagian yang dikomentari (opsional)
                        </label>
                        <select
                          id="reader-feedback-chapter"
                          value={fbChapterLabel}
                          onChange={(e) => setFbChapterLabel(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm text-[#3F3242] dark:text-[#F9F2F4]"
                        >
                          <option value="">Keseluruhan naskah</option>
                          {sharedDoc.chapters.map((ch, idx) => {
                            const label = `${ch.orderLabel}: ${ch.title}`.slice(0, 120);
                            return (
                              <option key={idx} value={label}>
                                {label}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="reader-feedback-comment"
                        className="block text-xs font-medium text-[#615165] dark:text-[#DDD0D9]"
                      >
                        Isi Masukan
                      </label>
                      <span className="text-[11px] font-mono-nums text-[#615165] dark:text-[#DDD0D9]">
                        {fbComment.trim().length} / 1500
                      </span>
                    </div>
                    <textarea
                      id="reader-feedback-comment"
                      rows={4}
                      maxLength={1500}
                      value={fbComment}
                      onChange={(e) => {
                        setFbComment(e.target.value);
                        if (fbError) setFbError(null);
                      }}
                      placeholder="Misal: Bagian pembuka terasa sangat hangat; mungkin transisi di paragraf ketiga bisa dibuat lebih pelan..."
                      className="w-full p-3.5 rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm leading-relaxed text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3]"
                    />
                  </div>

                  {fbError && (
                    <p className="text-xs text-[#B0413E] dark:text-[#E89B8D]">{fbError}</p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[11px] text-[#615165] dark:text-[#DDD0D9]">
                      Hanya penulis yang bisa membaca masukan ini.
                    </p>
                    <button
                      type="submit"
                      disabled={fbSending || fbComment.trim().length < 3}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-55"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{fbSending ? 'Mengirim...' : 'Kirim Masukan'}</span>
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* Transparent protection boundary & watermark explanation */}
            <footer className="rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-4 space-y-2.5 shadow-xs">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-[#8C621C] dark:text-[#D8B467] shrink-0 mt-0.5" />
                <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                  Halaman ini menonaktifkan klik kanan, seleksi teks, seret, cetak, dan pintasan salin
                  langsung pada lembar naskah, serta memburamkan naskah otomatis saat jendela
                  kehilangan fokus. Karena tangkapan layar fisik tingkat sistem operasi maupun foto
                  kamera perangkat lain tidak dapat diblokir sepenuhnya oleh browser web, watermark
                  berulang (<span className="font-mono-nums">#{shortAccessCode}</span>) dan pemburaman
                  otomatis menjadi lapisan perlindungan utama di sisi web.
                </p>
              </div>
              <div className="pt-2 border-t border-[#EAD2D6]/70 dark:border-[#614F66] flex justify-center text-center">
                <CollaborationFooterBadge />
              </div>
            </footer>
          </>
        )}
      </main>

      {/* Non-intrusive protection feedback toast */}
      {protectionToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 w-[calc(100vw-2rem)] max-w-md rounded-2xl bg-[#3F3242] dark:bg-[#F9F2F4] text-[#FAF1F2] dark:text-[#3F3242] px-4 py-3 shadow-lg flex items-center gap-2.5 text-xs font-medium"
        >
          <ShieldAlert className="w-4 h-4 shrink-0 text-[#FDADB3] dark:text-[#8E3E4B]" />
          <span className="leading-snug">{protectionToast}</span>
        </div>
      )}
    </div>
  );
};
