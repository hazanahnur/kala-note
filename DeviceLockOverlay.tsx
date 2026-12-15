import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { motion } from 'motion/react';
import {
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { formatGoogleAuthError, getFirebaseErrorCode, isMobileBrowser } from '../firebase';
import {
  getPinCooldownRemainingSec,
  recoverDevicePinWithGoogle,
  recoverDevicePinWithRedirect,
  verifyDevicePinAndUnlock,
} from '../services/deviceLockService';
import { BrandLogo, CollaborationFooterBadge } from './BrandLogo';
import { OrganicBackdrop } from './OrganicBackdrop';

interface DeviceLockOverlayProps {
  uid: string;
  user: User | null;
  userEmail?: string;
  displayName: string;
  onUnlocked: () => void;
  onRecovered: () => void;
  onRequestGoogleSignIn?: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const DeviceLockOverlay: React.FC<DeviceLockOverlayProps> = ({
  uid,
  user,
  userEmail,
  displayName,
  onUnlocked,
  onRecovered,
  onRequestGoogleSignIn,
  onSignOut,
}) => {
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [showRedirectRecovery, setShowRedirectRecovery] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(() => getPinCooldownRemainingSec(uid));
  const isMobile = isMobileBrowser();
  const resolvedEmail = userEmail || user?.email || '';

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      const next = getPinCooldownRemainingSec(uid);
      setCooldownSec(next);
      if (next <= 0) {
        setError(null);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec, uid]);

  async function handleUnlockSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setVerifying(true);
    try {
      const res = await verifyDevicePinAndUnlock(uid, pin);
      if (res.ok) {
        setPin('');
        onUnlocked();
      } else {
        setError(res.error || 'PIN perangkat tidak sesuai.');
        if (res.cooldownSec) {
          setCooldownSec(res.cooldownSec);
        }
      }
    } finally {
      setVerifying(false);
    }
  }

  async function handleGoogleRecovery() {
    setError(null);
    setShowRedirectRecovery(false);
    if (!user) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setError('Perlu koneksi internet untuk masuk dengan Google dan mereset PIN perangkat.');
        return;
      }
      if (onRequestGoogleSignIn) {
        setRecovering(true);
        try {
          await onRequestGoogleSignIn();
        } finally {
          setRecovering(false);
        }
      } else {
        setError('Sambungkan akun Google terlebih dahulu untuk memulihkan PIN perangkat.');
      }
      return;
    }

    setRecovering(true);
    let navigating = false;
    try {
      const result = await recoverDevicePinWithGoogle(user);
      if (result.redirected) {
        navigating = true;
        return;
      }
      setPin('');
      onRecovered();
    } catch (err) {
      const code = getFirebaseErrorCode(err);
      if (code === 'auth/popup-closed-by-user') {
        setError('Verifikasi Google ditutup sebelum selesai.');
        setShowRedirectRecovery(true);
      } else if (code === 'auth/user-mismatch') {
        setError('Pilih akun Google yang sama dengan akun yang sedang masuk.');
      } else if (code) {
        setError(formatGoogleAuthError(err));
        setShowRedirectRecovery(true);
      } else {
        const msg = err instanceof Error ? err.message : '';
        setError(msg || 'Gagal memulihkan akses lewat akun Google. Coba lagi saat online.');
      }
    } finally {
      if (!navigating) {
        setRecovering(false);
      }
    }
  }

  async function handleGoogleRedirectRecovery() {
    setError(null);
    if (!user) {
      if (onRequestGoogleSignIn) {
        setRecovering(true);
        try {
          await onRequestGoogleSignIn();
        } finally {
          setRecovering(false);
        }
      }
      return;
    }

    setRecovering(true);
    let navigating = false;
    try {
      await recoverDevicePinWithRedirect(user);
      navigating = true;
    } catch (err) {
      const code = getFirebaseErrorCode(err);
      setError(
        code
          ? formatGoogleAuthError(err)
          : err instanceof Error
          ? err.message
          : 'Gagal mengalihkan verifikasi ke Google.'
      );
    } finally {
      if (!navigating) {
        setRecovering(false);
      }
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="device-lock-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-[#FAF1F2] dark:bg-[#3F3242] text-[#3F3242] dark:text-[#F9F2F4] flex flex-col justify-between px-4 py-6 sm:px-8"
    >
      <OrganicBackdrop variant="login" />

      <header className="relative z-10 max-w-md w-full mx-auto flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 font-display text-lg font-semibold">
          <BrandLogo size="sm" />
          <span>Kala Note</span>
        </span>
        <button
          type="button"
          onClick={() => void onSignOut()}
          className="tactile-btn min-h-[38px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] text-xs font-medium text-[#615165] dark:text-[#DDD0D9] hover:text-[#B0413E] dark:hover:text-[#E89B8D] inline-flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Keluar Akun</span>
        </button>
      </header>

      <main className="relative z-10 max-w-md w-full mx-auto my-auto py-8">
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="paper-surface rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-6 sm:p-8 shadow-md space-y-6"
        >
          <div className="flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] flex items-center justify-center">
              <Lock className="w-5 h-5 text-[#8E3E4B] dark:text-[#FDADB3]" />
            </div>
            <div className="space-y-1">
              <h1
                id="device-lock-title"
                className="font-display text-2xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
              >
                Ruang Terkunci di Perangkat
              </h1>
              <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                Masuk sebagai <strong className="text-[#3F3242] dark:text-[#F9F2F4]">{displayName}</strong>
                {resolvedEmail ? ` (${resolvedEmail})` : ''}. Masukkan PIN perangkat untuk membuka tampilan.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleUnlockSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="device-lock-pin"
                className="block text-xs font-semibold text-[#3F3242] dark:text-[#F9F2F4]"
              >
                PIN Perangkat (4–6 karakter)
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#857389] dark:text-[#B7A4B3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="device-lock-pin"
                  type={showPin ? 'text' : 'password'}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\s+/g, '').slice(0, 6))}
                  maxLength={6}
                  autoFocus
                  autoComplete="off"
                  placeholder="••••••"
                  className={`w-full min-h-[48px] pl-10 pr-12 py-2.5 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-base font-mono-nums ${
                    showPin ? 'tracking-[0.2em]' : 'tracking-[0.3em]'
                  } text-[#3F3242] dark:text-[#F9F2F4] placeholder:text-[#857389] dark:placeholder:text-[#B7A4B3] focus:outline-none focus:border-[#FDADB3] dark:focus:border-[#FDADB3]`}
                />
                <button
                  type="button"
                  onClick={() => setShowPin((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#615165] dark:text-[#DDD0D9] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A]"
                  aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                >
                  {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="text-xs text-[#B0413E] dark:text-[#E89B8D] leading-relaxed"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={verifying || recovering || cooldownSec > 0}
              className="tactile-btn w-full min-h-[48px] px-5 py-2.5 rounded-2xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {cooldownSec > 0
                  ? `Tunggu ${cooldownSec} detik`
                  : verifying
                  ? 'Memeriksa PIN...'
                  : 'Buka Aplikasi'}
              </span>
            </button>
          </form>

          <div className="pt-4 border-t border-[#EAD2D6] dark:border-[#614F66] text-center space-y-2">
            <p className="text-[11px] text-[#615165] dark:text-[#DDD0D9]">
              Lupa PIN perangkat? Kamu bisa membuka kembali dan mereset PIN melalui akun Googlemu.
            </p>
            <button
              type="button"
              disabled={recovering || verifying}
              onClick={() => void handleGoogleRecovery()}
              className="tactile-btn w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3] inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${recovering ? 'animate-spin' : ''}`} />
              <span>
                {recovering
                  ? 'Memverifikasi Akun Google...'
                  : user
                  ? 'Lupa PIN? Pulihkan dengan Akun Google'
                  : 'Masuk dengan Google untuk Reset PIN'}
              </span>
            </button>
            {user && error && (showRedirectRecovery || isMobile) && (
              <button
                type="button"
                disabled={recovering || verifying}
                onClick={() => void handleGoogleRedirectRecovery()}
                className="tactile-btn w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3] inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span>Verifikasi Lewat Pengalihan Halaman</span>
              </button>
            )}
          </div>
        </motion.div>
      </main>

      <footer className="relative z-10 max-w-md w-full mx-auto flex flex-col items-center justify-center text-center">
        <CollaborationFooterBadge />
      </footer>
    </div>
  );
};
