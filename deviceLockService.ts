import { reauthenticateWithPopup, reauthenticateWithRedirect, User } from 'firebase/auth';
import {
  clearPendingAuthRedirect,
  getGoogleProvider,
  isPopupFallbackError,
  setPendingAuthRedirect,
} from '../firebase';

const CONFIG_KEY_PREFIX = 'rc_device_lock_v1:';
const ATTEMPTS_KEY_PREFIX = 'rc_device_lock_attempts_v1:';
const FORCED_LOCK_PREFIX = 'rc_device_lock_forced_v1:';
const SESSION_UNLOCK_PREFIX = 'rc_device_unlocked_session_v1:';

const MAX_FAILED_ATTEMPTS = 5;
const COOLDOWN_MS = 30_000;

export interface DeviceLockConfig {
  enabled: boolean;
  saltHex: string;
  verifierHex: string;
  pinLength: number;
  updatedAtMs: number;
}

interface LockAttemptsState {
  count: number;
  lockedUntilMs: number;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function makeRandomSaltHex(): string {
  const bytes = new Uint8Array(16);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

async function fallbackSha256Hex(text: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const enc = new TextEncoder().encode(text);
    const digest = await window.crypto.subtle.digest('SHA-256', enc);
    return bytesToHex(new Uint8Array(digest));
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch ^ i;
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

async function derivePinVerifierHex(uid: string, pin: string, saltHex: string): Promise<string> {
  const material = `rc-device-lock:${uid}:${pin}`;
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const enc = new TextEncoder();
      const baseKey = await window.crypto.subtle.importKey(
        'raw',
        enc.encode(material),
        'PBKDF2',
        false,
        ['deriveBits']
      );
      const saltArr = hexToBytes(saltHex);
      const bits = await window.crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: saltArr.buffer as ArrayBuffer,
          iterations: 50000,
          hash: 'SHA-256',
        },
        baseKey,
        256
      );
      return bytesToHex(new Uint8Array(bits));
    } catch {
      // Fall back to SHA-256 below
    }
  }
  return fallbackSha256Hex(`${saltHex}:${material}`);
}

export function validateDevicePinFormat(pin: string): string | null {
  const trimmed = pin.trim();
  if (!/^\S{4,6}$/.test(trimmed)) {
    return 'PIN perangkat harus terdiri dari 4 hingga 6 karakter atau angka tanpa spasi.';
  }
  return null;
}

export function getDeviceLockConfig(uid: string): DeviceLockConfig | null {
  if (!uid || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${CONFIG_KEY_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DeviceLockConfig>;
    if (
      !parsed ||
      parsed.enabled !== true ||
      typeof parsed.saltHex !== 'string' ||
      typeof parsed.verifierHex !== 'string' ||
      !parsed.saltHex ||
      !parsed.verifierHex
    ) {
      return null;
    }
    return {
      enabled: true,
      saltHex: parsed.saltHex,
      verifierHex: parsed.verifierHex,
      pinLength: typeof parsed.pinLength === 'number' ? parsed.pinLength : 6,
      updatedAtMs: typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : Date.now(),
    };
  } catch {
    return null;
  }
}

export function isDevicePinEnabled(uid: string): boolean {
  return Boolean(getDeviceLockConfig(uid));
}

export function isAppLockedForUser(uid: string): boolean {
  if (!uid || typeof window === 'undefined') return false;
  const cfg = getDeviceLockConfig(uid);
  if (!cfg) return false;
  try {
    const forced = window.localStorage.getItem(`${FORCED_LOCK_PREFIX}${uid}`) === '1';
    if (forced) return true;
    const sessionUnlocked = window.sessionStorage.getItem(`${SESSION_UNLOCK_PREFIX}${uid}`) === '1';
    return !sessionUnlocked;
  } catch {
    return true;
  }
}

export function markSessionUnlocked(uid: string): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${FORCED_LOCK_PREFIX}${uid}`);
    window.sessionStorage.setItem(`${SESSION_UNLOCK_PREFIX}${uid}`, '1');
  } catch {
    // Ignore storage errors
  }
}

export function lockAppNow(uid: string): void {
  if (!uid || typeof window === 'undefined') return;
  if (!isDevicePinEnabled(uid)) return;
  try {
    window.localStorage.setItem(`${FORCED_LOCK_PREFIX}${uid}`, '1');
    window.sessionStorage.removeItem(`${SESSION_UNLOCK_PREFIX}${uid}`);
  } catch {
    // Ignore storage errors
  }
}

export async function enableDevicePin(uid: string, pin: string): Promise<DeviceLockConfig> {
  const cleanPin = pin.trim();
  const formatErr = validateDevicePinFormat(cleanPin);
  if (formatErr) throw new Error(formatErr);

  const saltHex = makeRandomSaltHex();
  const verifierHex = await derivePinVerifierHex(uid, cleanPin, saltHex);
  const config: DeviceLockConfig = {
    enabled: true,
    saltHex,
    verifierHex,
    pinLength: cleanPin.length,
    updatedAtMs: Date.now(),
  };

  window.localStorage.setItem(`${CONFIG_KEY_PREFIX}${uid}`, JSON.stringify(config));
  window.localStorage.removeItem(`${ATTEMPTS_KEY_PREFIX}${uid}`);
  markSessionUnlocked(uid);
  return config;
}

export function disableDevicePin(uid: string): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${CONFIG_KEY_PREFIX}${uid}`);
    window.localStorage.removeItem(`${ATTEMPTS_KEY_PREFIX}${uid}`);
    window.localStorage.removeItem(`${FORCED_LOCK_PREFIX}${uid}`);
    window.sessionStorage.removeItem(`${SESSION_UNLOCK_PREFIX}${uid}`);
  } catch {
    // Ignore storage errors
  }
}

function readAttempts(uid: string): LockAttemptsState {
  try {
    const raw = window.localStorage.getItem(`${ATTEMPTS_KEY_PREFIX}${uid}`);
    if (!raw) return { count: 0, lockedUntilMs: 0 };
    const parsed = JSON.parse(raw) as Partial<LockAttemptsState>;
    return {
      count: typeof parsed.count === 'number' ? parsed.count : 0,
      lockedUntilMs: typeof parsed.lockedUntilMs === 'number' ? parsed.lockedUntilMs : 0,
    };
  } catch {
    return { count: 0, lockedUntilMs: 0 };
  }
}

function saveAttempts(uid: string, state: LockAttemptsState): void {
  try {
    window.localStorage.setItem(`${ATTEMPTS_KEY_PREFIX}${uid}`, JSON.stringify(state));
  } catch {
    // Ignore
  }
}

export function getPinCooldownRemainingSec(uid: string): number {
  if (!uid || typeof window === 'undefined') return 0;
  const state = readAttempts(uid);
  if (state.lockedUntilMs <= Date.now()) return 0;
  return Math.ceil((state.lockedUntilMs - Date.now()) / 1000);
}

export async function verifyDevicePinAndUnlock(
  uid: string,
  pin: string
): Promise<{ ok: boolean; error?: string; cooldownSec?: number }> {
  const cfg = getDeviceLockConfig(uid);
  if (!cfg) {
    markSessionUnlocked(uid);
    return { ok: true };
  }

  const remaining = getPinCooldownRemainingSec(uid);
  if (remaining > 0) {
    return {
      ok: false,
      cooldownSec: remaining,
      error: `Terlalu banyak percobaan. Tunggu ${remaining} detik atau pulihkan lewat akun Google.`,
    };
  }

  const cleanPin = pin.trim();
  if (!cleanPin) {
    return { ok: false, error: 'Masukkan PIN perangkat terlebih dahulu.' };
  }

  const candidateHex = await derivePinVerifierHex(uid, cleanPin, cfg.saltHex);
  if (timingSafeEqualHex(candidateHex, cfg.verifierHex)) {
    window.localStorage.removeItem(`${ATTEMPTS_KEY_PREFIX}${uid}`);
    markSessionUnlocked(uid);
    return { ok: true };
  }

  const prev = readAttempts(uid);
  const nextCount = prev.count + 1;
  if (nextCount >= MAX_FAILED_ATTEMPTS) {
    saveAttempts(uid, { count: 0, lockedUntilMs: Date.now() + COOLDOWN_MS });
    return {
      ok: false,
      cooldownSec: Math.ceil(COOLDOWN_MS / 1000),
      error: 'PIN salah 5 kali. Tunggu 30 detik atau pulihkan akses lewat akun Google.',
    };
  }

  saveAttempts(uid, { count: nextCount, lockedUntilMs: 0 });
  return {
    ok: false,
    error: `PIN tidak cocok (${MAX_FAILED_ATTEMPTS - nextCount} kesempatan tersisa).`,
  };
}

export async function recoverDevicePinWithRedirect(user: User): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Perlu koneksi internet untuk memverifikasi akun Google dan menghapus PIN perangkat.');
  }
  const provider = getGoogleProvider();
  setPendingAuthRedirect('pin_recovery', user.uid);
  try {
    await reauthenticateWithRedirect(user, provider);
  } catch (err) {
    clearPendingAuthRedirect();
    throw err;
  }
}

export async function recoverDevicePinWithGoogle(
  user: User
): Promise<{ redirected: boolean }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Perlu koneksi internet untuk memverifikasi akun Google dan menghapus PIN perangkat.');
  }

  const provider = getGoogleProvider();
  try {
    const credential = await reauthenticateWithPopup(user, provider);
    if (credential.user.uid !== user.uid) {
      throw new Error('Akun Google yang dipilih berbeda dengan akun yang sedang aktif.');
    }
    disableDevicePin(user.uid);
    return { redirected: false };
  } catch (err) {
    if (isPopupFallbackError(err)) {
      await recoverDevicePinWithRedirect(user);
      return { redirected: true };
    }
    throw err;
  }
}
