import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Cloud,
  Copy,
  ExternalLink,
  Lock,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  WifiOff,
} from 'lucide-react';
import { isLikelyInAppBrowser, isMobileBrowser, type LastAccountMeta } from '../firebase';
import type { ThemeMode } from '../types';
import { BrandLogo, CollaborationFooterBadge, MuslimahWfhLogo } from './BrandLogo';
import { OrganicBackdrop } from './OrganicBackdrop';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onGoogleSignIn: () => Promise<void>;
  onGoogleRedirectSignIn?: () => Promise<void>;
  onEnterOfflineWorkspace?: () => void;
  lastAccount?: LastAccountMeta | null;
  showRedirectFallback?: boolean;
  loading: boolean;
  error: string | null;
}

const GoogleLogoIcon: React.FC = () => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    aria-hidden="true"
    className="shrink-0"
  >
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

export const LoginScreen: React.FC<LoginScreenProps> = ({
  theme,
  onToggleTheme,
  onGoogleSignIn,
  onGoogleRedirectSignIn,
  onEnterOfflineWorkspace,
  lastAccount = null,
  showRedirectFallback = false,
  loading,
  error,
}) => {
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );
  const [copiedUrl, setCopiedUrl] = useState(false);

  const inAppBrowser = isLikelyInAppBrowser();
  const isMobile = isMobileBrowser();

  useEffect(() => {
    function syncNetworkState() {
      setIsOffline(typeof navigator !== 'undefined' && navigator.onLine === false);
    }
    window.addEventListener('online', syncNetworkState);
    window.addEventListener('offline', syncNetworkState);
    return () => {
      window.removeEventListener('online', syncNetworkState);
      window.removeEventListener('offline', syncNetworkState);
    };
  }, []);

  async function handleCopyAppUrl() {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      // Abaikan jika clipboard tidak tersedia
    }
  }

  return (
    <div className="relative min-h-screen w-full overflow-x-clip flex flex-col justify-between bg-[#FAF1F2] dark:bg-[#3F3242] text-[#3F3242] dark:text-[#F9F2F4] px-4 py-5 sm:px-8 sm:py-6">
      <OrganicBackdrop variant="login" />

      <header className="relative z-10 max-w-5xl w-full mx-auto flex items-center justify-between gap-2 sm:gap-4 pb-4 border-b border-[#EAD2D6] dark:border-[#614F66]">
        <div className="inline-flex items-center gap-2 sm:gap-2.5 shrink-0">
          <MuslimahWfhLogo
            size="sm"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl"
          />
          <span className="font-display text-[15px] min-[380px]:text-base sm:text-xl font-semibold tracking-tight whitespace-nowrap">
            Muslimah WFH
          </span>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              if (isOffline) {
                document
                  .getElementById('login-entry-card')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                return;
              }
              void onGoogleSignIn();
            }}
            title="Masuk ke ruang tulis Kala Note"
            aria-label="Masuk ke ruang tulis Kala Note"
            className="tactile-btn min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-3.5 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs sm:text-sm font-semibold text-[#3F3242] dark:text-[#F9F2F4] inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 shadow-xs transition-colors disabled:opacity-60"
          >
            <BrandLogo
              size="xs"
              className="w-5 h-5 sm:w-6 sm:h-6 rounded-md"
            />
            <span>Kala Note</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
            aria-label={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
            className="tactile-btn min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center justify-center transition-colors shrink-0 shadow-xs"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#D8B467]" />
            ) : (
              <Moon className="w-4 h-4 text-[#8E3E4B]" />
            )}
          </button>
        </div>
      </header>

      <main className="relative z-10 max-w-5xl w-full mx-auto my-auto py-8 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-6 space-y-5"
        >
          <p className="text-sm font-semibold text-[#8E3E4B] dark:text-[#FDADB3]">
            Muslimah WFH × Kala Note
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold leading-[1.16] tracking-tight text-[#3F3242] dark:text-[#F9F2F4] text-balance">
            Meja tulis yang lembut, tenang, dan siap menemani ceritamu.
          </h1>
          <p className="text-base leading-relaxed text-[#615165] dark:text-[#DDD0D9] max-w-lg">
            Masuk dengan akun Google untuk membuka ruang kerja pribadimu. Setiap akun memiliki
            ruang tulisan yang terpisah, aman, dan tetap bisa diakses meski sedang offline.
          </p>

          <div className="pt-1 space-y-3">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#615165] dark:text-[#DDD0D9]">
              <span className="inline-flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-[#8E3E4B] dark:text-[#FDADB3]" />
                <span>Sinkron lintas perangkat</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <WifiOff className="w-3.5 h-3.5 text-[#8C621C] dark:text-[#D8B467]" />
                <span>Tetap nyaman menulis saat offline</span>
              </span>
            </div>

            <div className="pt-1">
              <PWAInstallButton variant="button" />
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-6"
        >
          <div
            id="login-entry-card"
            className="paper-surface rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-5 sm:p-7 space-y-5 shadow-sm"
          >
            <div className="space-y-1.5">
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
                Masuk ke Ruang Tulismu
              </h2>
              <p className="text-xs sm:text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                Masuk dengan akun Google agar naskah, ide, dan jurnalmu tersimpan rapi di ruang
                pribadimu.
              </p>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                disabled={loading}
                onClick={() => void onGoogleSignIn()}
                className="tactile-btn w-full min-h-[50px] px-4 sm:px-6 py-3 rounded-2xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] font-semibold text-[13px] sm:text-sm transition-colors flex items-center justify-center gap-2.5 sm:gap-3 shadow-xs disabled:opacity-60"
              >
                <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white flex items-center justify-center shrink-0">
                  <GoogleLogoIcon />
                </span>
                <span className="whitespace-nowrap">
                  {loading ? 'Menghubungkan ke Google...' : 'Masuk dengan Google'}
                </span>
              </button>

              {error && (
                <div className="rounded-2xl border border-[#E6B8B5] dark:border-[#8D5A60] bg-[#FDF2F2] dark:bg-[#45313A] p-3.5 space-y-2.5">
                  <p
                    role="alert"
                    className="text-xs text-[#B0413E] dark:text-[#F5B4AD] leading-relaxed"
                  >
                    {error}
                  </p>
                  {onGoogleRedirectSignIn && (showRedirectFallback || isMobile) && !isOffline && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void onGoogleRedirectSignIn()}
                      className="tactile-btn w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3] flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span>Coba Masuk Lewat Pengalihan Halaman</span>
                    </button>
                  )}
                </div>
              )}

              {inAppBrowser && (
                <div className="rounded-2xl border border-[#D8B467]/50 bg-[#FAF4E4] dark:bg-[#4A3D49] p-3.5 space-y-2.5">
                  <p className="text-xs text-[#6B4A14] dark:text-[#F2D59B] leading-relaxed">
                    Kamu membuka halaman ini lewat browser bawaan aplikasi media sosial. Agar login
                    Google lancar di HP, buka tautan ini di{' '}
                    <strong>Chrome (Android)</strong> atau <strong>Safari (iPhone)</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopyAppUrl()}
                    className="tactile-btn min-h-[38px] px-3 py-1.5 rounded-xl border border-[#D8B467]/60 bg-[#FFF9FA] dark:bg-[#3F3242] text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4] inline-flex items-center gap-1.5"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#5D7B65] dark:text-[#A4C3AE]" />
                        <span>Tautan tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#8C621C] dark:text-[#D8B467]" />
                        <span>Salin Tautan untuk Chrome / Safari</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {isOffline && (
                <p className="text-xs text-[#8C621C] dark:text-[#D8B467] leading-relaxed">
                  Perangkat sedang offline. Kamu bisa langsung masuk ke ruang kerja lokal untuk
                  menulis, lalu sambungkan akun Google saat online untuk menyinkronkan ke cloud.
                </p>
              )}

              {onEnterOfflineWorkspace &&
                (isOffline || Boolean(error) || Boolean(lastAccount) || isMobile) && (
                  <div className="pt-1 space-y-1.5">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={onEnterOfflineWorkspace}
                      className="tactile-btn w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-[#D8B467]/70 dark:border-[#D8B467]/60 bg-[#FAF4E4] dark:bg-[#46394B] hover:bg-[#F5EBD0] dark:hover:bg-[#524357] text-[#3F3242] dark:text-[#F9F2F4] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                    >
                      <WifiOff className="w-4 h-4 text-[#8C621C] dark:text-[#D8B467] shrink-0" />
                      <span className="truncate">
                        {lastAccount
                          ? `Buka Ruang Kerja Tersimpan (${lastAccount.displayName.split(' ')[0]}) · Offline`
                          : 'Masuk ke Ruang Kerja Lokal (Offline)'}
                      </span>
                    </button>
                    <p className="text-[11px] text-[#615165] dark:text-[#DDD0D9] leading-relaxed text-center">
                      {lastAccount
                        ? 'Menampilkan catatan tersimpan di perangkat ini. Masuk dengan Google kapan saja untuk sinkronisasi cloud.'
                        : 'Tulisan tersimpan otomatis di perangkat dan dapat disinkronkan setelah masuk dengan Google.'}
                    </p>
                  </div>
                )}
            </div>

            <div className="pt-4 border-t border-[#EAD2D6] dark:border-[#614F66] grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 text-xs leading-snug text-[#615165] dark:text-[#DDD0D9]">
              <div className="flex items-center sm:items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0 sm:mt-0.5" />
                <span>Data antar-akun terisolasi pribadi</span>
              </div>
              <div className="flex items-center sm:items-start gap-2">
                <Lock className="w-4 h-4 text-[#8C621C] dark:text-[#D8B467] shrink-0 sm:mt-0.5" />
                <span>Kunci PIN perangkat opsional</span>
              </div>
              <div className="flex items-center sm:items-start gap-2">
                <RefreshCw className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0 sm:mt-0.5" />
                <span>Simpan otomatis lokal &amp; cloud</span>
              </div>
            </div>
          </div>
        </motion.div>
      </main>

      <footer className="relative z-10 max-w-5xl w-full mx-auto pt-4 border-t border-[#EAD2D6] dark:border-[#614F66] flex flex-col items-center justify-center text-center gap-2 text-xs text-[#615165] dark:text-[#DDD0D9]">
        <CollaborationFooterBadge />
      </footer>
    </div>
  );
};
