import { initializeApp } from 'firebase/app';
import {
  Auth,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  setPersistence,
} from 'firebase/auth';
import {
  Firestore,
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();

let authInstance: Auth | null = null;
let googleProviderInstance: GoogleAuthProvider | null = null;

export function getFirebaseAuth(): Auth {
  if (!authInstance) {
    try {
      authInstance = initializeAuth(app, {
        persistence: [
          browserLocalPersistence,
          indexedDBLocalPersistence,
          browserSessionPersistence,
        ],
        popupRedirectResolver: browserPopupRedirectResolver,
      });
    } catch {
      authInstance = getAuth(app);
    }
  }
  return authInstance;
}

export async function ensureLocalAuthPersistence(auth: Auth): Promise<void> {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    try {
      await setPersistence(auth, indexedDBLocalPersistence);
    } catch {
      // Abaikan jika browser membatasi storage
    }
  }
}

export function getGoogleProvider(): GoogleAuthProvider {
  if (!googleProviderInstance) {
    googleProviderInstance = new GoogleAuthProvider();
    googleProviderInstance.setCustomParameters({ prompt: 'select_account' });
  }
  return googleProviderInstance;
}

const AUTH_REDIRECT_STATE_KEY = 'kn_auth_redirect_pending_v2';
const AUTH_REDIRECT_MAX_AGE_MS = 5 * 60 * 1000;
const LAST_ACCOUNT_META_KEY = 'kn_last_account_meta_v1';
export const LOCAL_DEVICE_WORKSPACE_UID = 'local_device_ws';

export type PendingAuthRedirectMode = 'signin' | 'pin_recovery';

interface StoredRedirectState {
  mode: PendingAuthRedirectMode;
  uid?: string;
  startedAtMs: number;
}

export interface LastAccountMeta {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  savedAtMs: number;
}

export function readLastAccountMeta(): LastAccountMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LAST_ACCOUNT_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastAccountMeta>;
    if (!parsed || typeof parsed.uid !== 'string' || !parsed.uid || parsed.uid.startsWith('local_')) {
      return null;
    }
    return {
      uid: parsed.uid,
      displayName: typeof parsed.displayName === 'string' && parsed.displayName.trim() ? parsed.displayName : 'Penulis',
      email: typeof parsed.email === 'string' ? parsed.email : '',
      photoURL: typeof parsed.photoURL === 'string' ? parsed.photoURL : '',
      savedAtMs: typeof parsed.savedAtMs === 'number' ? parsed.savedAtMs : Date.now(),
    };
  } catch {
    return null;
  }
}

export function writeLastAccountMeta(meta: LastAccountMeta): void {
  if (typeof window === 'undefined') return;
  if (!meta.uid || meta.uid.startsWith('local_')) return;
  try {
    window.localStorage.setItem(LAST_ACCOUNT_META_KEY, JSON.stringify(meta));
  } catch {
    // Abaikan jika localStorage penuh / dibatasi
  }
}

export function clearLastAccountMeta(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LAST_ACCOUNT_META_KEY);
  } catch {
    // Abaikan
  }
}

export function setPendingAuthRedirect(mode: PendingAuthRedirectMode, uid?: string): void {
  if (typeof window === 'undefined') return;
  const payload: StoredRedirectState = {
    mode,
    uid: uid || undefined,
    startedAtMs: Date.now(),
  };
  try {
    window.localStorage.setItem(AUTH_REDIRECT_STATE_KEY, JSON.stringify(payload));
  } catch {
    // Abaikan jika localStorage dibatasi
  }
  try {
    window.sessionStorage.setItem(AUTH_REDIRECT_STATE_KEY, JSON.stringify(payload));
  } catch {
    // Abaikan jika sessionStorage dibatasi
  }
}

export function peekPendingAuthRedirect(): {
  mode: PendingAuthRedirectMode | null;
  uid: string | null;
} {
  if (typeof window === 'undefined') return { mode: null, uid: null };
  try {
    const raw =
      window.localStorage.getItem(AUTH_REDIRECT_STATE_KEY) ||
      window.sessionStorage.getItem(AUTH_REDIRECT_STATE_KEY);
    if (!raw) return { mode: null, uid: null };
    const parsed = JSON.parse(raw) as Partial<StoredRedirectState>;
    const startedAtMs = typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : 0;
    if (!startedAtMs || Date.now() - startedAtMs > AUTH_REDIRECT_MAX_AGE_MS) {
      clearPendingAuthRedirect();
      return { mode: null, uid: null };
    }
    const mode =
      parsed.mode === 'signin' || parsed.mode === 'pin_recovery' ? parsed.mode : null;
    const uid = typeof parsed.uid === 'string' && parsed.uid ? parsed.uid : null;
    return { mode, uid };
  } catch {
    return { mode: null, uid: null };
  }
}

export function clearPendingAuthRedirect(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(AUTH_REDIRECT_STATE_KEY);
  } catch {
    // Abaikan
  }
  try {
    window.sessionStorage.removeItem(AUTH_REDIRECT_STATE_KEY);
  } catch {
    // Abaikan
  }
}

export function getFirebaseErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const match = msg.match(/auth\/[a-z0-9-]+/i);
  return match ? match[0].toLowerCase() : '';
}

export function isPopupFallbackError(err: unknown): boolean {
  const code = getFirebaseErrorCode(err);
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment'
  );
}

export function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
}

export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia?.('(display-mode: standalone)')?.matches === true
  );
}

export function isLikelyInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (isStandalonePWA()) return false;
  const ua = navigator.userAgent || '';
  return /\b(FBAN|FBAV|FB_IAB|Instagram|Line|MicroMessenger|BytedanceWebview|TikTok|musical_ly|Snapchat)\b/i.test(
    ua
  ) || /;\s*wv\)/i.test(ua);
}

export function formatGoogleAuthError(err: unknown): string {
  const code = getFirebaseErrorCode(err);
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Jendela masuk Google ditutup sebelum selesai. Jika pop-up terhalang di HP, coba gunakan mode pengalihan halaman di bawah.';
    case 'auth/popup-blocked':
      return 'Browser memblokir jendela masuk Google. Izinkan pop-up atau gunakan mode pengalihan halaman.';
    case 'auth/cancelled-popup-request':
      return '';
    case 'auth/operation-not-supported-in-this-environment':
      return 'Browser saat ini tidak mendukung jendela pop-up. Gunakan mode pengalihan halaman atau buka di Chrome/Safari.';
    case 'auth/unauthorized-domain':
      return 'Domain aplikasi belum terdaftar di Firebase Authentication. Hubungi pengelola aplikasi.';
    case 'auth/network-request-failed':
      return 'Koneksi internet terputus saat menghubungi Google. Periksa jaringan lalu coba lagi.';
    case 'auth/web-storage-unsupported':
      return 'Penyimpanan browser (cookie/storage) sedang dinonaktifkan. Aktifkan cookie agar bisa masuk dengan Google.';
    case 'auth/user-disabled':
      return 'Akun Google ini sedang dinonaktifkan.';
    case 'auth/user-mismatch':
      return 'Akun Google yang dipilih berbeda dengan akun yang sedang aktif.';
    default:
      return 'Gagal masuk dengan Google. Pastikan kamu membuka aplikasi lewat Chrome atau Safari lalu coba lagi.';
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = authInstance?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Koneksi Firestore sedang offline. Periksa konfigurasi Firebase.');
    }
  }
}
