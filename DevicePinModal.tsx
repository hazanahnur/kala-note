import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LockOpen,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  disableDevicePin,
  enableDevicePin,
  isDevicePinEnabled,
  validateDevicePinFormat,
} from '../services/deviceLockService';

interface DevicePinModalProps {
  open: boolean;
  uid: string;
  userEmail?: string;
  onClose: () => void;
  onPinConfigChanged: () => void;
  onLockNow: () => void;
}

export const DevicePinModal: React.FC<DevicePinModalProps> = ({
  open,
  uid,
  userEmail,
  onClose,
  onPinConfigChanged,
  onLockNow,
}) => {
  const [pinEnabled, setPinEnabled] = useState(() => isDevicePinEnabled(uid));
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [pinMsg, setPinMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setPinEnabled(isDevicePinEnabled(uid));
    setNewPin('');
    setConfirmPin('');
    setShowPin(false);
    setPinMsg(null);
  }, [open, uid]);

  if (!open) return null;

  async function handleSavePin(e: React.FormEvent) {
    e.preventDefault();
    setPinMsg(null);
    const err = validateDevicePinFormat(newPin);
    if (err) {
      setPinMsg({ type: 'err', text: err });
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      setPinMsg({ type: 'err', text: 'Konfirmasi PIN tidak sama.' });
      return;
    }
    setPinBusy(true);
    try {
      await enableDevicePin(uid, newPin.trim());
      setPinEnabled(true);
      setNewPin('');
      setConfirmPin('');
      setPinMsg({
        type: 'ok',
        text: 'Kunci PIN perangkat aktif. PIN ini hanya mengunci tampilan di perangkat ini.',
      });
      onPinConfigChanged();
    } catch (e2) {
      setPinMsg({
        type: 'err',
        text: e2 instanceof Error ? e2.message : 'Gagal menyimpan PIN perangkat.',
      });
    } finally {
      setPinBusy(false);
    }
  }

  function handleDisablePin() {
    disableDevicePin(uid);
    setPinEnabled(false);
    setNewPin('');
    setConfirmPin('');
    setPinMsg({
      type: 'ok',
      text: 'Kunci PIN perangkat dimatikan. Aplikasi akan terbuka langsung saat akun Google aktif.',
    });
    onPinConfigChanged();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="device-pin-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#3F3242]/50 dark:bg-black/65 backdrop-blur-xs"
    >
      <div className="paper-surface w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] text-[#3F3242] dark:text-[#F9F2F4] shadow-xl p-5 sm:p-7 space-y-5">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EAD2D6] dark:border-[#614F66]">
          <div className="space-y-1 min-w-0">
            <h2 id="device-pin-modal-title" className="font-display text-xl sm:text-2xl font-semibold">
              Kunci PIN Perangkat
            </h2>
            <p className="text-xs text-[#615165] dark:text-[#DDD0D9] truncate">
              Ruang kerja Google: {userEmail || 'Akun aktif'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan kunci PIN perangkat"
            className="min-h-[40px] min-w-[40px] rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold">
                {pinEnabled ? (
                  <Lock className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3]" />
                ) : (
                  <LockOpen className="w-4 h-4 text-[#8C621C] dark:text-[#D8B467]" />
                )}
                <span>Status Kunci Perangkat: {pinEnabled ? 'Aktif' : 'Belum Aktif'}</span>
              </span>
              {pinEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    onLockNow();
                    onClose();
                  }}
                  className="tactile-btn min-h-[36px] px-3 py-1.5 rounded-xl bg-[#3F3242] dark:bg-[#FDADB3] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold"
                >
                  Kunci Sekarang
                </button>
              )}
            </div>
            <p className="text-xs text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
              Fitur opsional ini mengunci tampilan Kala Note hanya di perangkat ini (bukan untuk
              login akun). Jika lupa PIN, kamu selalu dapat membukanya kembali lewat verifikasi akun
              Googlemu.
            </p>
          </div>

          <form onSubmit={(e) => void handleSavePin(e)} className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="settings-new-pin" className="block text-xs font-semibold">
                {pinEnabled ? 'Ganti PIN Baru (4–6 karakter)' : 'Buat PIN Perangkat (4–6 karakter)'}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#857389] dark:text-[#B7A4B3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="settings-new-pin"
                  type={showPin ? 'text' : 'password'}
                  maxLength={6}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\s+/g, '').slice(0, 6))}
                  placeholder="4–6 angka atau karakter"
                  autoComplete="new-password"
                  className="w-full min-h-[44px] pl-10 pr-12 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm font-mono-nums focus:outline-none focus:border-[#FDADB3]"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#615165] dark:text-[#DDD0D9]"
                  aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                >
                  {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="settings-confirm-pin" className="block text-xs font-semibold">
                Ulangi PIN
              </label>
              <input
                id="settings-confirm-pin"
                type={showPin ? 'text' : 'password'}
                maxLength={6}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\s+/g, '').slice(0, 6))}
                placeholder="Ketik ulang PIN yang sama"
                autoComplete="new-password"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] text-sm font-mono-nums focus:outline-none focus:border-[#FDADB3]"
              />
            </div>

            {pinMsg && (
              <p
                role={pinMsg.type === 'err' ? 'alert' : 'status'}
                className={`text-xs leading-relaxed ${
                  pinMsg.type === 'err'
                    ? 'text-[#B0413E] dark:text-[#E89B8D]'
                    : 'text-[#5C7356] dark:text-[#A5C99E]'
                }`}
              >
                {pinMsg.text}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={pinBusy}
                className="tactile-btn min-h-[44px] px-5 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{pinEnabled ? 'Simpan PIN Baru' : 'Aktifkan Kunci PIN'}</span>
              </button>

              {pinEnabled && (
                <button
                  type="button"
                  onClick={handleDisablePin}
                  className="tactile-btn min-h-[44px] px-4 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-medium text-[#B0413E] dark:text-[#E89B8D]"
                >
                  Nonaktifkan PIN
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
