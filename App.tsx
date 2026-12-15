import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  BookHeart,
  CloudUpload,
  Home,
  KeyRound,
  LayoutTemplate,
  Lightbulb,
  Lock,
  LogIn,
  LogOut,
  MessageSquarePlus,
  Moon,
  PenLine,
  RefreshCw,
  ShieldCheck,
  Sun,
  User as UserIcon,
  WifiOff,
} from 'lucide-react';
import { BrandLogo, CollaborationFooterBadge } from './components/BrandLogo';
import { DeveloperFeedbackView } from './components/DeveloperFeedbackView';
import { DeviceLockOverlay } from './components/DeviceLockOverlay';
import { DevicePinModal } from './components/DevicePinModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FeedbackModal } from './components/FeedbackModal';
import { HomeView } from './components/HomeView';
import { IdeaBankView } from './components/IdeaBankView';
import { JournalView } from './components/JournalView';
import { LoginScreen } from './components/LoginScreen';
import { OrganicBackdrop } from './components/OrganicBackdrop';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SharedReaderView } from './components/SharedReaderView';
import { TemplatesView } from './components/TemplatesView';
import { WritingsView } from './components/WritingsView';
import { isDeveloperAccount } from './config/developerConfig';
import {
  clearLastAccountMeta,
  clearPendingAuthRedirect,
  ensureLocalAuthPersistence,
  formatGoogleAuthError,
  getFirebaseAuth,
  getFirebaseErrorCode,
  getGoogleProvider,
  isPopupFallbackError,
  LastAccountMeta,
  LOCAL_DEVICE_WORKSPACE_UID,
  peekPendingAuthRedirect,
  readLastAccountMeta,
  setPendingAuthRedirect,
  testConnection,
  writeLastAccountMeta,
} from './firebase';
import {
  disableDevicePin,
  isAppLockedForUser,
  isDevicePinEnabled,
  lockAppNow,
} from './services/deviceLockService';
import {
  createIdea,
  createWriting,
  ensureUserProfile,
  flushPendingOutbox,
  initOfflineSyncState,
  markAppFeedbackReplySeen,
  migrateLocalDeviceWorkspace,
  subscribeAppFeedback,
  subscribeCustomTemplates,
  subscribeIdeas,
  subscribeJournals,
  subscribeMonthWritingDays,
  subscribeOwnerReaderFeedback,
  subscribeOwnerSharedLinks,
  subscribeProjectCharacters,
  subscribeProjectStoryArcs,
  subscribeProjects,
  subscribeSharedLinksFeedback,
  subscribeUserAppFeedback,
  subscribeUserProfile,
  subscribeWritings,
  updateUserProfile,
} from './services/firestoreService';
import {
  loadOutbox,
  notifySyncListeners,
  subscribeSyncStatus,
} from './services/offlineStore';
import type {
  AiConsent,
  AppFeedbackItem,
  AppTab,
  CharacterCard,
  CustomTemplate,
  DailyChecklist,
  IdeaItem,
  IdeaRecommendation,
  JournalEntry,
  MonthlyGoal,
  ProjectItem,
  ReaderFeedbackItem,
  SharedLink,
  StoryArcBeat,
  SyncStatus,
  ThemeMode,
  UserProfile,
  WritingDay,
  WritingItem,
  YearlyGoal,
} from './types';
import { getLocalMonthKey } from './utils/formatters';
import { escapeHtml, richHtmlToPlainText, sanitizeRichHtml } from './utils/richText';

const BOOT_CACHE_KEY = 'rc_boot_snapshot_v1';
const BOOT_CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

interface BootSnapshot {
  uid: string;
  displayName: string;
  photoURL: string;
  profile: UserProfile | null;
  writings: WritingItem[];
  projects: ProjectItem[];
  writingDays: WritingDay[];
  savedAtMs: number;
}

function trimWritingForBootCache(w: WritingItem): WritingItem {
  const plain = richHtmlToPlainText(w.content || '').slice(0, 420);
  const safeExcerptHtml = plain ? `<p>${escapeHtml(plain)}</p>` : '';
  return {
    ...w,
    content: safeExcerptHtml,
    notes: (w.notes || '').slice(0, 240),
  };
}

function readBootSnapshot(): BootSnapshot | null {
  try {
    const raw = window.localStorage.getItem(BOOT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BootSnapshot>;
    if (
      !parsed ||
      typeof parsed.uid !== 'string' ||
      !parsed.uid ||
      parsed.uid.startsWith('spc_') ||
      typeof parsed.savedAtMs !== 'number' ||
      Date.now() - parsed.savedAtMs > BOOT_CACHE_MAX_AGE_MS
    ) {
      return null;
    }
    return {
      uid: parsed.uid,
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : 'Penulis',
      photoURL: typeof parsed.photoURL === 'string' ? parsed.photoURL : '',
      profile: parsed.profile ?? null,
      writings: Array.isArray(parsed.writings) ? parsed.writings.slice(0, 40) : [],
      projects: Array.isArray(parsed.projects) ? parsed.projects.slice(0, 40) : [],
      writingDays: Array.isArray(parsed.writingDays) ? parsed.writingDays.slice(0, 40) : [],
      savedAtMs: parsed.savedAtMs,
    };
  } catch {
    return null;
  }
}

function writeBootSnapshot(snapshot: BootSnapshot): void {
  try {
    window.localStorage.setItem(BOOT_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function clearBootSnapshot(): void {
  try {
    window.localStorage.removeItem(BOOT_CACHE_KEY);
  } catch {
    // Ignore
  }
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'beranda', label: 'Beranda', mobileLabel: 'Beranda', icon: Home },
  { id: 'bank-ide', label: 'Ide', mobileLabel: 'Ide', icon: Lightbulb },
  { id: 'tulisanku', label: 'Tulisanku', mobileLabel: 'Tulisanku', icon: PenLine },
  { id: 'jurnal', label: 'Jurnal Cerita', mobileLabel: 'Jurnal', icon: BookHeart },
  { id: 'template', label: 'Template', mobileLabel: 'Template', icon: LayoutTemplate },
];

const AppShellSkeleton: React.FC = () => (
  <div className="min-h-screen w-full flex flex-col bg-[#FAF1F2] dark:bg-[#3F3242] text-[#3F3242] dark:text-[#F9F2F4]">
    <header className="sticky top-0 z-30 h-14 sm:h-16 w-full bg-[#FAF1F2]/94 dark:bg-[#3F3242]/94 border-b border-[#EAD2D6] dark:border-[#614F66]">
      <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        <span className="inline-flex items-center gap-2.5 font-display text-xl font-semibold tracking-tight">
          <BrandLogo size="sm" />
          <span>Kala Note</span>
        </span>
        <div className="hidden md:flex items-center gap-6">
          {[60, 36, 72, 86, 68].map((w, idx) => (
            <div
              key={idx}
              style={{ width: w }}
              className="h-3.5 rounded-md bg-[#EAD2D6]/80 dark:bg-[#56455A] animate-pulse"
            />
          ))}
        </div>
        <div className="w-24 h-9 rounded-xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] animate-pulse" />
      </div>
    </header>
    <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-6 sm:pt-9 pb-20 space-y-6">
      <div className="rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-6 space-y-3">
        <div className="h-4 w-32 rounded-md bg-[#EAD2D6]/80 dark:bg-[#614F66] animate-pulse" />
        <div className="h-8 w-64 max-w-full rounded-lg bg-[#EAD2D6]/65 dark:bg-[#56455A] animate-pulse" />
        <div className="h-4 w-96 max-w-full rounded-md bg-[#EAD2D6]/50 dark:bg-[#56455A]/70 animate-pulse" />
      </div>
      <div className="h-52 rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] animate-pulse" />
    </main>
  </div>
);

const AuthProcessingScreen: React.FC<{
  showOfflineEscape: boolean;
  onEnterOffline: () => void;
}> = ({ showOfflineEscape, onEnterOffline }) => (
  <div className="relative min-h-screen w-full overflow-x-clip flex flex-col justify-between bg-[#FAF1F2] dark:bg-[#3F3242] text-[#3F3242] dark:text-[#F9F2F4] px-4 py-6 sm:px-8">
    <OrganicBackdrop variant="login" />
    <header className="relative z-10 max-w-md w-full mx-auto flex items-center justify-between gap-3">
      <span className="inline-flex items-center gap-2.5 font-display text-lg font-semibold">
        <BrandLogo size="sm" />
        <span>Kala Note</span>
      </span>
    </header>
    <main className="relative z-10 max-w-md w-full mx-auto my-auto py-8">
      <div className="paper-surface rounded-3xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-6 sm:p-8 shadow-sm text-center space-y-5">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FAF1F2] dark:bg-[#3F3242] border border-[#EAD2D6] dark:border-[#614F66] flex items-center justify-center">
          <RefreshCw className="w-5 h-5 text-[#8E3E4B] dark:text-[#FDADB3] animate-spin" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
            Menyelesaikan Masuk dengan Google
          </h1>
          <p className="text-xs sm:text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
            Mohon tunggu sebentar, aplikasi sedang memverifikasi sesi akun Google kamu sebelum
            membuka ruang kerja.
          </p>
        </div>
        {showOfflineEscape && (
          <div className="pt-2 border-t border-[#EAD2D6] dark:border-[#614F66] space-y-2">
            <p className="text-[11px] text-[#615165] dark:text-[#DDD0D9]">
              Koneksi terasa lambat atau sedang offline?
            </p>
            <button
              type="button"
              onClick={onEnterOffline}
              className="tactile-btn w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3] inline-flex items-center justify-center gap-2"
            >
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>Buka Ruang Kerja Lokal / Offline</span>
            </button>
          </div>
        )}
      </div>
    </main>
    <footer className="relative z-10 max-w-md w-full mx-auto flex flex-col items-center justify-center text-center">
      <CollaborationFooterBadge />
    </footer>
  </div>
);

interface AuthenticatedAppProps {
  theme: ThemeMode;
  onSetTheme: (next: ThemeMode) => void;
  onOpenSharePreview: (shareId: string) => void;
}

function AuthenticatedApp({
  theme,
  onSetTheme,
  onOpenSharePreview,
}: AuthenticatedAppProps) {
  const [bootCache, setBootCache] = useState<BootSnapshot | null>(() => readBootSnapshot());
  const [lastAccountMeta, setLastAccountMeta] = useState<LastAccountMeta | null>(() =>
    readLastAccountMeta()
  );
  const [localOfflineSession, setLocalOfflineSession] = useState<LastAccountMeta | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authRedirectChecking, setAuthRedirectChecking] = useState(
    () => peekPendingAuthRedirect().mode !== null
  );
  const [showRedirectEscape, setShowRedirectEscape] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(() => bootCache?.profile ?? null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showRedirectFallback, setShowRedirectFallback] = useState(false);
  const signInInFlightRef = useRef(false);
  const [syncInfo, setSyncInfo] = useState<{ status: SyncStatus; pendingCount: number }>({
    status: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'synced',
    pendingCount: 0,
  });

  // Optional device PIN lock modal state
  const [appLocked, setAppLocked] = useState(false);
  const [pinEnabled, setPinEnabled] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<AppTab>('beranda');
  const [activeWritingId, setActiveWritingId] = useState<string | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [quickIdeaSignal, setQuickIdeaSignal] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // User data collections (seeded with lightweight boot cache for instant Beranda paint)
  const [ideas, setIdeas] = useState<IdeaItem[]>([]);
  const [writings, setWritings] = useState<WritingItem[]>(() => bootCache?.writings ?? []);
  const [writingsSynced, setWritingsSynced] = useState(false);
  const [projects, setProjects] = useState<ProjectItem[]>(() => bootCache?.projects ?? []);
  const [projectsSynced, setProjectsSynced] = useState(false);
  const [projectCharacters, setProjectCharacters] = useState<CharacterCard[]>([]);
  const [projectStoryArcs, setProjectStoryArcs] = useState<StoryArcBeat[]>([]);
  const [journals, setJournals] = useState<JournalEntry[]>([]);
  const [customTemplates, setCustomTemplates] = useState<CustomTemplate[]>([]);
  const [writingDays, setWritingDays] = useState<WritingDay[]>(
    () => bootCache?.writingDays ?? []
  );
  const [sharedLinks, setSharedLinks] = useState<SharedLink[]>([]);
  const [ownerReaderFeedback, setOwnerReaderFeedback] = useState<ReaderFeedbackItem[]>([]);
  const [legacyShareFeedback, setLegacyShareFeedback] = useState<ReaderFeedbackItem[]>([]);
  const [secondaryReady, setSecondaryReady] = useState(false);

  // Feedback & developer-only state
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [feedbackInitialTab, setFeedbackInitialTab] = useState<'kirim' | 'riwayat'>('kirim');
  const [markingRepliesRead, setMarkingRepliesRead] = useState(false);
  const [devViewOpen, setDevViewOpen] = useState(false);
  const [userFeedbackItems, setUserFeedbackItems] = useState<AppFeedbackItem[]>([]);
  const [userFeedbackLoading, setUserFeedbackLoading] = useState(false);
  const [userFeedbackError, setUserFeedbackError] = useState<string | null>(null);
  const [appFeedbackItems, setAppFeedbackItems] = useState<AppFeedbackItem[]>([]);
  const [appFeedbackLoading, setAppFeedbackLoading] = useState(false);
  const [appFeedbackError, setAppFeedbackError] = useState<string | null>(null);

  // Close account popover on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Element | null;
      if (target?.closest?.('[data-pwa-install-modal="true"]')) {
        return;
      }
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const activeUidRef = useRef<string | null>(bootCache?.uid || null);
  const themeTouchedRef = useRef(false);

  function resetWorkspaceState(preserveLocalSnapshots = false) {
    if (!preserveLocalSnapshots) {
      clearBootSnapshot();
      setBootCache(null);
    }
    setProfile(null);
    setIdeas([]);
    setWritings([]);
    setWritingsSynced(false);
    setProjects([]);
    setProjectsSynced(false);
    setProjectCharacters([]);
    setProjectStoryArcs([]);
    setJournals([]);
    setCustomTemplates([]);
    setWritingDays([]);
    setSharedLinks([]);
    setOwnerReaderFeedback([]);
    setLegacyShareFeedback([]);
    setActiveWritingId(null);
    setActiveProjectId(null);
    setSecondaryReady(false);
    setDevViewOpen(false);
    setPinModalOpen(false);
  }

  // Clean up legacy space-login storage keys once on mount
  useEffect(() => {
    try {
      window.localStorage.removeItem('rc_active_space_session_v1');
      window.localStorage.removeItem('rc_offline_space_verifiers_v1');
      window.localStorage.removeItem('rc_space_session_token_v1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Subscribe to offline/cloud sync status
  useEffect(() => {
    return subscribeSyncStatus(setSyncInfo);
  }, []);

  // Wait for authStateReady / getRedirectResult before deciding auth screen, with seamless offline restoration
  useEffect(() => {
    let isMounted = true;
    const auth = getFirebaseAuth();
    const pendingRedirect = peekPendingAuthRedirect();
    const hadPendingRedirect = pendingRedirect.mode !== null;
    let authBootSettled = false;

    if (hadPendingRedirect) {
      setAuthLoading(true);
      setAuthRedirectChecking(true);
    }

    const escapeTimer = hadPendingRedirect
      ? window.setTimeout(() => {
          if (isMounted) setShowRedirectEscape(true);
        }, 2400)
      : null;

    const connTimer = window.setTimeout(() => {
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        void testConnection();
      }
    }, 1200);

    function applySignedInUser(nextUser: User) {
      const previousUid = activeUidRef.current;
      const wasLocalDeviceWorkspace = previousUid === LOCAL_DEVICE_WORKSPACE_UID;
      if (previousUid && previousUid !== nextUser.uid) {
        resetWorkspaceState(previousUid.startsWith('local_'));
      }
      activeUidRef.current = nextUser.uid;
      const meta: LastAccountMeta = {
        uid: nextUser.uid,
        displayName: nextUser.displayName || 'Penulis',
        email: nextUser.email || '',
        photoURL: nextUser.photoURL || '',
        savedAtMs: Date.now(),
      };
      writeLastAccountMeta(meta);
      setLastAccountMeta(meta);
      setLocalOfflineSession(null);
      setGoogleUser(nextUser);
      setAuthLoading(false);
      setAuthRedirectChecking(false);
      setAuthError(null);
      setShowRedirectFallback(false);
      setPinEnabled(isDevicePinEnabled(nextUser.uid));
      setAppLocked(isAppLockedForUser(nextUser.uid));
      setAuthReady(true);

      void initOfflineSyncState(nextUser.uid, { skipFlush: true });
      void (async () => {
        if (wasLocalDeviceWorkspace) {
          await migrateLocalDeviceWorkspace(LOCAL_DEVICE_WORKSPACE_UID, nextUser.uid);
        }
        const userProf = await ensureUserProfile(nextUser);
        if (!isMounted || activeUidRef.current !== nextUser.uid) return;
        setProfile(userProf);
        const refreshedMeta: LastAccountMeta = {
          ...meta,
          displayName: userProf.displayName || meta.displayName,
          savedAtMs: Date.now(),
        };
        writeLastAccountMeta(refreshedMeta);
        setLastAccountMeta(refreshedMeta);
        if (!themeTouchedRef.current) {
          onSetTheme(userProf.theme);
        }
      })()
        .catch((err) => {
          console.error('Gagal menyiapkan profil pengguna:', err);
        })
        .finally(() => {
          if (!isMounted || activeUidRef.current !== nextUser.uid) return;
          if (typeof navigator === 'undefined' || navigator.onLine !== false) {
            void flushPendingOutbox(nextUser.uid);
          }
        });
    }

    function restoreSavedOfflineSession(): boolean {
      const savedMeta = readLastAccountMeta();
      const cachedBoot = !savedMeta ? readBootSnapshot() : null;
      const target: LastAccountMeta | null =
        savedMeta ||
        (cachedBoot && !cachedBoot.uid.startsWith('local_')
          ? {
              uid: cachedBoot.uid,
              displayName: cachedBoot.displayName || 'Penulis',
              email: '',
              photoURL: cachedBoot.photoURL || '',
              savedAtMs: cachedBoot.savedAtMs,
            }
          : null);
      if (!target) return false;
      activeUidRef.current = target.uid;
      setLastAccountMeta(target);
      setLocalOfflineSession(target);
      setPinEnabled(isDevicePinEnabled(target.uid));
      setAppLocked(isAppLockedForUser(target.uid));
      void initOfflineSyncState(target.uid, { skipFlush: true });
      return true;
    }

    const unsub = onAuthStateChanged(auth, (nextUser) => {
      if (!isMounted) return;
      if (nextUser) {
        clearPendingAuthRedirect();
        applySignedInUser(nextUser);
      } else {
        setGoogleUser(null);
        if (authBootSettled) {
          const isOfflineNow =
            typeof navigator !== 'undefined' && navigator.onLine === false;
          if (activeUidRef.current !== LOCAL_DEVICE_WORKSPACE_UID) {
            if (isOfflineNow) {
              restoreSavedOfflineSession();
            } else {
              setLocalOfflineSession(null);
            }
          }
          setAuthReady(true);
        }
      }
    });

    async function bootstrapAuth() {
      try {
        const isCurrentlyOffline =
          typeof navigator !== 'undefined' && navigator.onLine === false;

        const redirectPromise =
          isCurrentlyOffline && !hadPendingRedirect
            ? Promise.resolve({ kind: 'result' as const, result: null })
            : getRedirectResult(auth)
                .then((result) => ({ kind: 'result' as const, result }))
                .catch((error: unknown) => ({ kind: 'error' as const, error }));

        const readyPromise = auth.authStateReady();
        const timeoutMs = hadPendingRedirect ? 8500 : isCurrentlyOffline ? 1500 : 5000;

        const outcome = await Promise.race([
          Promise.all([redirectPromise, readyPromise]).then(([redirectOutcome]) => ({
            timedOut: false as const,
            redirectOutcome,
          })),
          new Promise<{ timedOut: true }>((resolve) =>
            window.setTimeout(() => resolve({ timedOut: true }), timeoutMs)
          ),
        ]);

        if (!isMounted) return;

        if (!outcome.timedOut && outcome.redirectOutcome.kind === 'error') {
          clearPendingAuthRedirect();
          if (hadPendingRedirect) {
            const code = getFirebaseErrorCode(outcome.redirectOutcome.error);
            if (code !== 'auth/cancelled-popup-request') {
              const formatted = formatGoogleAuthError(outcome.redirectOutcome.error);
              if (formatted) {
                setAuthError(formatted);
              }
              setShowRedirectFallback(true);
            }
          }
        } else if (
          !outcome.timedOut &&
          outcome.redirectOutcome.kind === 'result' &&
          outcome.redirectOutcome.result?.user
        ) {
          const redirectUser = outcome.redirectOutcome.result.user;
          clearPendingAuthRedirect();
          if (
            pendingRedirect.mode === 'pin_recovery' &&
            (!pendingRedirect.uid || pendingRedirect.uid === redirectUser.uid)
          ) {
            disableDevicePin(redirectUser.uid);
            setPinEnabled(false);
            setAppLocked(false);
          }
          applySignedInUser(redirectUser);
        } else if (auth.currentUser) {
          clearPendingAuthRedirect();
          applySignedInUser(auth.currentUser);
        } else if (hadPendingRedirect) {
          clearPendingAuthRedirect();
          if (pendingRedirect.mode === 'signin') {
            setAuthError(
              outcome.timedOut
                ? 'Koneksi lambat saat menyelesaikan login Google. Kamu bisa coba masuk lagi atau buka Ruang Kerja Lokal / Offline di bawah.'
                : 'Sesi Google belum terbaca setelah kembali ke aplikasi (browser membatasi cookie pengalihan). Coba masuk lagi atau lanjutkan lewat Ruang Kerja Lokal / Offline di bawah.'
            );
            setShowRedirectFallback(true);
          }
        } else if (isCurrentlyOffline) {
          restoreSavedOfflineSession();
        }
      } finally {
        if (!isMounted) return;
        authBootSettled = true;
        setAuthLoading(false);
        setAuthRedirectChecking(false);
        setAuthReady(true);
      }
    }

    void bootstrapAuth();

    return () => {
      isMounted = false;
      window.clearTimeout(connTimer);
      if (escapeTimer !== null) {
        window.clearTimeout(escapeTimer);
      }
      unsub();
    };
  }, [onSetTheme]);

  const uid = googleUser?.uid;
  const sessionUid = uid || localOfflineSession?.uid;
  const effectiveUid = sessionUid || (!authReady ? bootCache?.uid : undefined);
  const isLocalOfflineMode = Boolean(localOfflineSession && !googleUser);

  // Auto-flush outbox when internet reconnects or app regains visibility online
  useEffect(() => {
    if (!effectiveUid) return;
    function handleOnline() {
      if (!effectiveUid) return;
      void flushPendingOutbox(effectiveUid);
    }
    function handleOffline() {
      if (!effectiveUid) return;
      void loadOutbox(effectiveUid).then((ops) => {
        notifySyncListeners(effectiveUid, ops.length, 'offline');
      });
    }
    function handleVisibilityChange() {
      if (!effectiveUid || document.visibilityState !== 'visible') return;
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        void flushPendingOutbox(effectiveUid);
      }
    }
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [effectiveUid, uid]);

  // Core Firestore + offlineStore live listeners needed immediately on Beranda & navigation
  useEffect(() => {
    if (!authReady || !sessionUid) return;
    const monthKey = getLocalMonthKey();
    const fallbackName =
      googleUser?.displayName || localOfflineSession?.displayName || 'Penulis';

    const unsubProfile = subscribeUserProfile(sessionUid, fallbackName, (nextProfile) => {
      setProfile(nextProfile);
      if (!themeTouchedRef.current) {
        onSetTheme(nextProfile.theme);
      }
    });
    const unsubWritings = subscribeWritings(sessionUid, (items) => {
      setWritings(items);
      setWritingsSynced(true);
    });
    const unsubProjects = subscribeProjects(sessionUid, (items) => {
      setProjects(items);
      setProjectsSynced(true);
    });
    const unsubDays = subscribeMonthWritingDays(sessionUid, monthKey, setWritingDays);

    return () => {
      unsubProfile();
      unsubWritings();
      unsubProjects();
      unsubDays();
    };
  }, [
    authReady,
    sessionUid,
    googleUser?.displayName,
    localOfflineSession?.displayName,
    onSetTheme,
  ]);

  // Persist compact local boot snapshot scoped strictly by Google UID
  useEffect(() => {
    if (!authReady || !uid) return;
    if (!writingsSynced && !projectsSynced && !profile) return;
    const snapName = profile?.displayName || googleUser?.displayName || 'Penulis';
    const snapPhoto = googleUser?.photoURL || '';
    const timer = window.setTimeout(() => {
      writeBootSnapshot({
        uid,
        displayName: snapName,
        photoURL: snapPhoto,
        profile,
        writings: writings.slice(0, 30).map(trimWritingForBootCache),
        projects: projects.slice(0, 30),
        writingDays: writingDays.slice(0, 35),
        savedAtMs: Date.now(),
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    authReady,
    uid,
    googleUser,
    profile,
    writings,
    writingsSynced,
    projects,
    projectsSynced,
    writingDays,
  ]);

  // Defer secondary non-critical listeners (developer & user feedback) until after initial interactive paint
  useEffect(() => {
    if (!authReady || !uid) {
      setSecondaryReady(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setSecondaryReady(true);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [authReady, uid]);

  // Tab-gated Firestore listeners so Beranda initial load doesn't pull unused collections
  useEffect(() => {
    if (!authReady || !sessionUid || activeTab !== 'bank-ide') return;
    return subscribeIdeas(sessionUid, setIdeas);
  }, [authReady, sessionUid, uid, activeTab]);

  useEffect(() => {
    if (!authReady || !sessionUid || activeTab !== 'jurnal') return;
    return subscribeJournals(sessionUid, setJournals);
  }, [authReady, sessionUid, uid, activeTab]);

  useEffect(() => {
    if (!authReady || !sessionUid || (activeTab !== 'template' && activeTab !== 'tulisanku')) {
      return;
    }
    return subscribeCustomTemplates(sessionUid, setCustomTemplates);
  }, [authReady, sessionUid, uid, activeTab]);

  useEffect(() => {
    if (!authReady || !sessionUid || activeTab !== 'tulisanku') return;
    return subscribeOwnerSharedLinks(sessionUid, setSharedLinks);
  }, [authReady, sessionUid, uid, activeTab]);

  // Permanent reader feedback saved under /users/{uid}/readerFeedback
  useEffect(() => {
    if (!authReady || !sessionUid || activeTab !== 'tulisanku') {
      return;
    }
    return subscribeOwnerReaderFeedback(sessionUid, setOwnerReaderFeedback, (err) => {
      console.error('Gagal memuat masukan pembaca permanen:', err);
    });
  }, [authReady, sessionUid, uid, activeTab]);

  const sharedLinkIdsKey = useMemo(
    () =>
      sharedLinks
        .map((l) => l.id)
        .sort()
        .join(','),
    [sharedLinks]
  );

  // Reader feedback under /sharedLinks/{shareId}/feedback
  useEffect(() => {
    if (!authReady || !sessionUid || activeTab !== 'tulisanku' || !sharedLinkIdsKey) {
      if (!sharedLinkIdsKey) setLegacyShareFeedback([]);
      return;
    }
    const shareIds = sharedLinkIdsKey.split(',').filter(Boolean);
    const unsubLegacyFeedback = subscribeSharedLinksFeedback(
      sessionUid,
      shareIds,
      setLegacyShareFeedback
    );
    return () => {
      unsubLegacyFeedback();
    };
  }, [authReady, sessionUid, uid, activeTab, sharedLinkIdsKey]);

  const readerFeedback = useMemo(() => {
    const merged = new Map<string, ReaderFeedbackItem>();
    legacyShareFeedback.forEach((item) => merged.set(item.id, item));
    ownerReaderFeedback.forEach((item) => merged.set(item.id, item));
    return Array.from(merged.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [ownerReaderFeedback, legacyShareFeedback]);

  const isDeveloper = isDeveloperAccount(googleUser);

  // User-scoped feedback history listener (strictly senderUid == uid or publicOwnerId)
  useEffect(() => {
    if (!authReady || !uid) {
      setUserFeedbackItems([]);
      setUserFeedbackLoading(false);
      setUserFeedbackError(null);
      return;
    }
    if (!secondaryReady && !feedbackModalOpen) return;

    setUserFeedbackLoading(true);
    setUserFeedbackError(null);
    const unsubUserFeedback = subscribeUserAppFeedback(
      uid,
      (items) => {
        setUserFeedbackItems(items);
        setUserFeedbackLoading(false);
        setUserFeedbackError(null);
      },
      (err) => {
        setUserFeedbackLoading(false);
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
          setUserFeedbackError('Gagal memuat riwayat masukan karena izin Firestore.');
        } else {
          setUserFeedbackError('Gagal memuat riwayat masukan. Periksa koneksi lalu coba lagi.');
        }
      }
    );

    return () => {
      unsubUserFeedback();
    };
  }, [authReady, uid, secondaryReady, feedbackModalOpen]);

  const unreadUserReplies = useMemo(
    () =>
      userFeedbackItems.filter(
        (item) => Boolean(item.replyText.trim()) && !item.replySeenByUser
      ),
    [userFeedbackItems]
  );
  const hasUnreadUserReply = unreadUserReplies.length > 0;
  const latestUnreadReply = unreadUserReplies[0] || null;

  // Developer-only live feedback listener (strictly gated on verified developer Google account)
  useEffect(() => {
    if (!authReady || !uid || !isDeveloper) {
      setAppFeedbackItems([]);
      setAppFeedbackLoading(false);
      setAppFeedbackError(null);
      setDevViewOpen(false);
      return;
    }
    if (!secondaryReady && !devViewOpen) return;

    setAppFeedbackLoading(true);
    setAppFeedbackError(null);
    const unsubFeedback = subscribeAppFeedback(
      (items) => {
        setAppFeedbackItems(items);
        setAppFeedbackLoading(false);
        setAppFeedbackError(null);
      },
      (err) => {
        setAppFeedbackLoading(false);
        const msg = err instanceof Error ? err.message : '';
        if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
          setAppFeedbackError(
            'Akses ditolak oleh Firestore Rules. Pastikan email atau UID akun pengembang sudah sinkron di firestore.rules.'
          );
        } else {
          setAppFeedbackError('Gagal memuat masukan pengguna. Periksa koneksi lalu coba lagi.');
        }
      }
    );

    return () => {
      unsubFeedback();
    };
  }, [authReady, uid, isDeveloper, secondaryReady, devViewOpen]);

  const newFeedbackCount = useMemo(
    () => appFeedbackItems.filter((item) => item.status === 'baru').length,
    [appFeedbackItems]
  );

  // Subscribe to character cards for the currently active project
  const effectiveProjectId = useMemo(() => {
    if (activeWritingId) {
      const w = writings.find((item) => item.id === activeWritingId);
      if (w?.projectId) return w.projectId;
    }
    return activeProjectId;
  }, [activeWritingId, activeProjectId, writings]);

  useEffect(() => {
    if (!authReady || !sessionUid || !effectiveProjectId) {
      setProjectCharacters([]);
      setProjectStoryArcs([]);
      return;
    }
    const unsubChars = subscribeProjectCharacters(
      sessionUid,
      effectiveProjectId,
      setProjectCharacters
    );
    const unsubArcs = subscribeProjectStoryArcs(
      sessionUid,
      effectiveProjectId,
      setProjectStoryArcs
    );
    return () => {
      unsubChars();
      unsubArcs();
    };
  }, [authReady, sessionUid, uid, effectiveProjectId]);

  function handleEnterLocalOfflineMode() {
    const target: LastAccountMeta = lastAccountMeta || {
      uid: LOCAL_DEVICE_WORKSPACE_UID,
      displayName: 'Ruang Lokal',
      email: '',
      photoURL: '',
      savedAtMs: Date.now(),
    };
    clearPendingAuthRedirect();
    if (activeUidRef.current && activeUidRef.current !== target.uid) {
      resetWorkspaceState(true);
    }
    activeUidRef.current = target.uid;
    setLocalOfflineSession(target);
    setPinEnabled(isDevicePinEnabled(target.uid));
    setAppLocked(isAppLockedForUser(target.uid));
    setAuthRedirectChecking(false);
    setAuthLoading(false);
    setAuthError(null);
    setAuthReady(true);
    void initOfflineSyncState(target.uid);
  }

  async function handleGoogleRedirectSignIn() {
    if (signInInFlightRef.current) return;
    signInInFlightRef.current = true;
    setAuthLoading(true);
    setAuthError(null);
    let navigating = false;
    try {
      const auth = getFirebaseAuth();
      await ensureLocalAuthPersistence(auth);
      setPendingAuthRedirect('signin');
      await signInWithRedirect(auth, getGoogleProvider());
      navigating = true;
    } catch (err) {
      clearPendingAuthRedirect();
      const formatted = formatGoogleAuthError(err);
      if (formatted) {
        setAuthError(formatted);
      }
    } finally {
      signInInFlightRef.current = false;
      if (!navigating) {
        setAuthLoading(false);
      }
    }
  }

  async function handleGoogleSignIn() {
    if (signInInFlightRef.current) return;
    signInInFlightRef.current = true;
    setAuthLoading(true);
    setAuthError(null);
    setShowRedirectFallback(false);
    let navigating = false;
    const auth = getFirebaseAuth();
    const provider = getGoogleProvider();
    try {
      const cred = await signInWithPopup(auth, provider);
      if (cred?.user) {
        clearPendingAuthRedirect();
        const prevUid = activeUidRef.current;
        if (prevUid && prevUid === LOCAL_DEVICE_WORKSPACE_UID) {
          await migrateLocalDeviceWorkspace(LOCAL_DEVICE_WORKSPACE_UID, cred.user.uid);
        }
        if (prevUid && prevUid !== cred.user.uid) {
          resetWorkspaceState(prevUid.startsWith('local_'));
        }
        activeUidRef.current = cred.user.uid;
        const meta: LastAccountMeta = {
          uid: cred.user.uid,
          displayName: cred.user.displayName || 'Penulis',
          email: cred.user.email || '',
          photoURL: cred.user.photoURL || '',
          savedAtMs: Date.now(),
        };
        writeLastAccountMeta(meta);
        setLastAccountMeta(meta);
        setLocalOfflineSession(null);
        setPinEnabled(isDevicePinEnabled(cred.user.uid));
        setAppLocked(isAppLockedForUser(cred.user.uid));
        setGoogleUser(cred.user);
        setAuthReady(true);
      }
    } catch (err) {
      if (isPopupFallbackError(err)) {
        try {
          await ensureLocalAuthPersistence(auth);
          setPendingAuthRedirect('signin');
          await signInWithRedirect(auth, provider);
          navigating = true;
        } catch (redirectErr) {
          clearPendingAuthRedirect();
          const formatted = formatGoogleAuthError(redirectErr);
          if (formatted) {
            setAuthError(formatted);
          }
          setShowRedirectFallback(true);
        }
      } else {
        const code = getFirebaseErrorCode(err);
        if (code !== 'auth/cancelled-popup-request') {
          const formatted = formatGoogleAuthError(err);
          if (formatted) {
            setAuthError(formatted);
          }
          if (code === 'auth/popup-closed-by-user') {
            setShowRedirectFallback(true);
          }
        }
      }
    } finally {
      signInInFlightRef.current = false;
      if (!navigating) {
        setAuthLoading(false);
      }
    }
  }

  async function handleSignOut() {
    setMenuOpen(false);
    setAppLocked(false);
    setPinEnabled(false);
    const wasLocalDeviceOnly = localOfflineSession?.uid === LOCAL_DEVICE_WORKSPACE_UID && !googleUser;
    activeUidRef.current = null;
    setLocalOfflineSession(null);
    clearPendingAuthRedirect();
    if (!wasLocalDeviceOnly) {
      clearLastAccountMeta();
      setLastAccountMeta(null);
      resetWorkspaceState(false);
    } else {
      resetWorkspaceState(true);
    }
    setAuthError(null);
    if (googleUser) {
      await signOut(getFirebaseAuth());
    }
  }

  function handleLockAppNow() {
    if (!sessionUid) return;
    lockAppNow(sessionUid);
    setMenuOpen(false);
    setAppLocked(true);
  }

  async function handleToggleTheme() {
    themeTouchedRef.current = true;
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    onSetTheme(next);
    if (sessionUid) {
      setProfile((prev) => (prev ? { ...prev, theme: next } : prev));
      await updateUserProfile(sessionUid, { theme: next });
    }
  }

  async function handleUpdateAiConsent(consent: AiConsent) {
    if (!sessionUid) return;
    setProfile((prev) => (prev ? { ...prev, aiConsent: consent } : prev));
    await updateUserProfile(sessionUid, { aiConsent: consent });
  }

  async function handleSaveWritingIntention(intention: string) {
    if (!sessionUid) return;
    const clean = intention.trim().slice(0, 300);
    setProfile((prev) => (prev ? { ...prev, writingIntention: clean } : prev));
    await updateUserProfile(sessionUid, { writingIntention: clean });
  }

  async function handleSaveYearlyGoal(goal: YearlyGoal) {
    if (!sessionUid) return;
    setProfile((prev) => (prev ? { ...prev, yearlyGoal: goal } : prev));
    await updateUserProfile(sessionUid, { yearlyGoal: goal });
  }

  async function handleSaveMonthlyGoal(goal: MonthlyGoal) {
    if (!sessionUid) return;
    setProfile((prev) => (prev ? { ...prev, monthlyGoal: goal } : prev));
    await updateUserProfile(sessionUid, { monthlyGoal: goal });
  }

  async function handleSaveDailyChecklist(checklist: DailyChecklist) {
    if (!sessionUid) return;
    setProfile((prev) => (prev ? { ...prev, dailyChecklist: checklist } : prev));
    await updateUserProfile(sessionUid, { dailyChecklist: checklist });
  }

  function handleOpenWriting(writingId: string) {
    setActiveWritingId(writingId);
    setActiveTab('tulisanku');
  }

  function handleOpenProject(projectId: string) {
    setActiveWritingId(null);
    setActiveProjectId(projectId);
    setActiveTab('tulisanku');
  }

  async function handleCreateBlankDraft() {
    if (!sessionUid) return;
    const newId = await createWriting(sessionUid, {
      title: '',
      content: '',
      notes: '',
      genre: 'cerpen',
      status: 'draf',
    });
    setActiveWritingId(newId);
    setActiveProjectId(null);
    setDevViewOpen(false);
    setActiveTab('tulisanku');
  }

  function handleQuickCreateIdea() {
    setActiveTab('bank-ide');
    setQuickIdeaSignal((s) => s + 1);
  }

  function escapeIdeaHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function handleCreateDraftFromIdea(idea: IdeaRecommendation) {
    if (!sessionUid) return;
    const newId = await createWriting(sessionUid, {
      title: idea.title,
      content: sanitizeRichHtml(`<p>${escapeIdeaHtml(idea.openingLine)}</p>`),
      notes: `Pemantik ide (${idea.category}):\n${idea.prompt}`,
      genre: idea.genre,
      status: 'draf',
    });
    setActiveWritingId(newId);
    setActiveProjectId(null);
    setDevViewOpen(false);
    setActiveTab('tulisanku');
  }

  async function handleSaveRecommendedIdea(idea: IdeaRecommendation) {
    if (!sessionUid) return;
    await createIdea(sessionUid, {
      title: idea.title,
      notes: `${idea.prompt}\n\nKalimat pembuka: “${idea.openingLine}”`,
      tags: [idea.category],
      genre: idea.genre,
      status: 'benih',
    });
  }

  async function handleMarkAllUserRepliesSeen() {
    if (unreadUserReplies.length === 0) return;
    setMarkingRepliesRead(true);
    try {
      await Promise.all(
        unreadUserReplies.map((item) => markAppFeedbackReplySeen(item.id, true))
      );
    } finally {
      setMarkingRepliesRead(false);
    }
  }

  if (!authReady && authRedirectChecking) {
    return (
      <AuthProcessingScreen
        showOfflineEscape={showRedirectEscape}
        onEnterOffline={handleEnterLocalOfflineMode}
      />
    );
  }

  if (!authReady && (!bootCache || isAppLockedForUser(bootCache.uid))) {
    return <AppShellSkeleton />;
  }

  if (authReady && !googleUser && !localOfflineSession) {
    return (
      <LoginScreen
        theme={theme}
        onToggleTheme={() => void handleToggleTheme()}
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleRedirectSignIn={handleGoogleRedirectSignIn}
        onEnterOfflineWorkspace={handleEnterLocalOfflineMode}
        lastAccount={lastAccountMeta}
        showRedirectFallback={showRedirectFallback}
        loading={authLoading}
        error={authError}
      />
    );
  }

  if (!effectiveUid) {
    return <AppShellSkeleton />;
  }

  const displayName =
    profile?.displayName ||
    googleUser?.displayName ||
    localOfflineSession?.displayName ||
    bootCache?.displayName ||
    'Penulis';
  const avatarPhotoUrl =
    googleUser?.photoURL || localOfflineSession?.photoURL || bootCache?.photoURL || '';
  const aiConsent = profile?.aiConsent || 'unset';

  if (authReady && sessionUid && appLocked) {
    return (
      <DeviceLockOverlay
        uid={sessionUid}
        user={googleUser}
        userEmail={googleUser?.email || localOfflineSession?.email}
        displayName={displayName}
        onUnlocked={() => setAppLocked(false)}
        onRecovered={() => {
          setPinEnabled(false);
          setAppLocked(false);
        }}
        onRequestGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div className="relative min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-[#FAF1F2] dark:bg-[#3F3242] text-[#3F3242] dark:text-[#F9F2F4]">
      <OrganicBackdrop variant="workspace" />

      {/* Desktop & Mobile Top Header (Strict 3-zone contract) */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 w-full bg-[#FAF1F2]/92 dark:bg-[#3F3242]/92 backdrop-blur-md border-b border-[#EAD2D6] dark:border-[#614F66]">
        <div className="max-w-5xl mx-auto h-full px-3.5 sm:px-6 flex items-center justify-between gap-3 sm:gap-6">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => {
              setDevViewOpen(false);
              setActiveTab('beranda');
              setActiveWritingId(null);
              setActiveProjectId(null);
            }}
            className="inline-flex items-center gap-2.5 font-display text-xl font-semibold tracking-tight text-[#3F3242] dark:text-[#F9F2F4] whitespace-nowrap shrink-0"
          >
            <BrandLogo size="sm" />
            <span>Kala Note</span>
          </button>

          {/* Zone 2: Desktop Navigation (5 links) */}
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const active = !devViewOpen && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setDevViewOpen(false);
                    setActiveTab(item.id);
                    if (item.id !== 'tulisanku') {
                      setActiveWritingId(null);
                      setActiveProjectId(null);
                    }
                  }}
                  className={`relative py-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#3F3242] dark:text-[#F9F2F4] font-semibold'
                      : 'text-[#615165] dark:text-[#DDD0D9] hover:text-[#3F3242] dark:hover:text-[#F9F2F4]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-underline"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute left-0 right-0 bottom-0 h-0.5 rounded-full bg-gradient-to-r from-[#D68A96] via-[#FDADB3] to-[#D8B467] dark:from-[#FDADB3] dark:to-[#D8B467]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Direct Dark Mode Toggle & Account Menu Trigger */}
          <div className="relative flex items-center gap-2 shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => void handleToggleTheme()}
              title={
                theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'
              }
              aria-label={
                theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'
              }
              className="tactile-btn min-h-[40px] min-w-[40px] px-2.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center justify-center text-[#615165] dark:text-[#DDD0D9] shadow-xs"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#D8B467]" />
              ) : (
                <Moon className="w-4 h-4 text-[#8E3E4B]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="tactile-btn min-h-[40px] px-3 py-1.5 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FFF9FA] dark:bg-[#4B3C4F] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] flex items-center gap-2 whitespace-nowrap shrink-0 shadow-xs"
              aria-expanded={menuOpen}
              aria-label="Menu akun dan tampilan"
            >
              {avatarPhotoUrl ? (
                <img
                  src={avatarPhotoUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full object-cover"
                />
              ) : (
                <UserIcon className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3]" />
              )}
              <span className="max-w-[110px] truncate">{displayName.split(' ')[0]}</span>
              {syncInfo.status === 'offline' && (
                <span title="Mode offline — perubahan tersimpan lokal" aria-label="Mode offline">
                  <WifiOff className="w-3.5 h-3.5 text-[#8C621C] dark:text-[#D8B467]" />
                </span>
              )}
              {syncInfo.status !== 'offline' && syncInfo.pendingCount > 0 && (
                <span
                  title="Menyinkronkan perubahan ke cloud"
                  aria-label="Menyinkronkan perubahan ke cloud"
                >
                  <CloudUpload className="w-3.5 h-3.5 text-[#8E3E4B] dark:text-[#FDADB3]" />
                </span>
              )}
            </button>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="paper-surface absolute right-0 top-full mt-2 w-[min(18.5rem,calc(100vw-1.5rem))] rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] shadow-lg p-2 space-y-1 z-50 origin-top-right"
                >
                  <div className="px-3 py-2 border-b border-[#EAD2D6] dark:border-[#614F66]">
                    <p className="text-sm font-semibold truncate">{displayName}</p>
                    <p className="text-xs text-[#615165] dark:text-[#DDD0D9] truncate">
                      {googleUser?.email ||
                        (localOfflineSession?.email
                          ? `${localOfflineSession.email} (Mode Lokal)`
                          : 'Ruang Kerja Lokal (Offline)')}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                      Muslimah WFH × Kala Note
                    </p>
                    {(syncInfo.status === 'offline' || syncInfo.pendingCount > 0) && (
                      <p className="mt-1 text-[11px] font-medium text-[#8E3E4B] dark:text-[#FDADB3]">
                        {syncInfo.status === 'offline'
                          ? `Sedang offline${syncInfo.pendingCount > 0 ? ` · ${syncInfo.pendingCount} perubahan disimpan lokal` : ' · Tetap aman menulis'}`
                          : `Menyinkronkan ${syncInfo.pendingCount} perubahan ke cloud...`}
                      </p>
                    )}
                  </div>

                  {isLocalOfflineMode && (
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => {
                        setMenuOpen(false);
                        void handleGoogleSignIn();
                      }}
                      className="tactile-btn w-full min-h-[44px] px-3 py-2 rounded-xl text-left text-sm font-semibold text-[#8E3E4B] dark:text-[#FDADB3] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center gap-2.5 disabled:opacity-60"
                    >
                      <LogIn className="w-4 h-4 shrink-0" />
                      <span>{authLoading ? 'Menghubungkan...' : 'Sambungkan Akun Google'}</span>
                    </button>
                  )}

                  <PWAInstallButton
                    variant="menu"
                    onAfterAction={() => setMenuOpen(false)}
                  />

                  <button
                    type="button"
                    onClick={() => void handleToggleTheme()}
                    className="tactile-btn w-full min-h-[44px] px-3 py-2 rounded-xl text-left text-sm hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center gap-2.5"
                  >
                    {theme === 'dark' ? (
                      <>
                        <Sun className="w-4 h-4 text-[#D8B467]" />
                        <span>Beralih ke Mode Terang</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-4 h-4 text-[#8E3E4B]" />
                        <span>Beralih ke Mode Gelap</span>
                      </>
                    )}
                  </button>

                  {sessionUid && !sessionUid.startsWith('local_') && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setPinModalOpen(true);
                      }}
                      className="tactile-btn w-full min-h-[44px] px-3 py-2 rounded-xl text-left text-sm hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <KeyRound className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0" />
                        <span className="leading-snug">Kunci PIN Perangkat</span>
                      </span>
                      {pinEnabled && (
                        <span className="text-[11px] font-semibold text-[#8C621C] dark:text-[#D8B467] shrink-0">
                          Aktif
                        </span>
                      )}
                    </button>
                  )}

                  {pinEnabled && sessionUid && (
                    <button
                      type="button"
                      onClick={handleLockAppNow}
                      className="tactile-btn w-full min-h-[44px] px-3 py-2 rounded-xl text-left text-sm hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center gap-2.5"
                    >
                      <Lock className="w-4 h-4 text-[#8C621C] dark:text-[#D8B467] shrink-0" />
                      <span>Kunci Aplikasi Sekarang</span>
                    </button>
                  )}

                  {uid && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setFeedbackInitialTab(hasUnreadUserReply ? 'riwayat' : 'kirim');
                        setFeedbackModalOpen(true);
                      }}
                      className="tactile-btn w-full min-h-[44px] px-3 py-2 rounded-xl text-left text-sm hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <MessageSquarePlus className="w-4 h-4 text-[#8E3E4B] dark:text-[#FDADB3] shrink-0" />
                        <span className="leading-snug">Kirim Masukan &amp; Balasan</span>
                      </span>
                      {hasUnreadUserReply && (
                        <span className="text-xs font-semibold text-[#8E3E4B] dark:text-[#FDADB3] shrink-0">
                          Balasan baru
                        </span>
                      )}
                    </button>
                  )}

                  {isDeveloper && (
                    <div className="pt-1 border-t border-[#EAD2D6] dark:border-[#614F66]">
                      <button
                        type="button"
                        onClick={() => {
                          setDevViewOpen(true);
                          setMenuOpen(false);
                        }}
                        className="tactile-btn w-full min-h-[44px] px-3 py-2 rounded-xl text-left text-sm font-medium text-[#8E3E4B] dark:text-[#FDADB3] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center justify-between gap-2"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span className="leading-snug">Masukan &amp; Pertanyaan Pengguna</span>
                        </span>
                        {newFeedbackCount > 0 && (
                          <span className="font-mono-nums text-xs font-semibold shrink-0">
                            {newFeedbackCount}
                          </span>
                        )}
                      </button>
                    </div>
                  )}

                  <div className="pt-1 border-t border-[#EAD2D6] dark:border-[#614F66]">
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="tactile-btn w-full min-h-[44px] px-3 py-2 rounded-xl text-left text-sm text-[#B0413E] dark:text-[#E89B8D] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] flex items-center gap-2.5"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{isLocalOfflineMode ? 'Kembali ke Halaman Masuk' : 'Keluar'}</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative flex-1 min-w-0 w-full max-w-5xl mx-auto px-3.5 sm:px-6 pt-6 sm:pt-9 pb-8 overflow-x-clip">
        {isLocalOfflineMode && (
          <div
            role="status"
            aria-live="polite"
            className="mb-6 rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#D8B467]/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
          >
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold text-[#8C621C] dark:text-[#D8B467] inline-flex items-center gap-1.5">
                <WifiOff className="w-4 h-4 shrink-0" />
                <span>Ruang Kerja Lokal (Mode Offline)</span>
              </p>
              <p className="text-xs sm:text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
                {localOfflineSession?.uid.startsWith('local_')
                  ? 'Tulisanmu tersimpan otomatis di perangkat ini. Sambungkan akun Google kapan saja untuk menyimpan ke cloud.'
                  : 'Menampilkan ruang kerja tersimpan di perangkat. Perubahanmu akan tersinkronkan otomatis setelah tersambung ke akun Google.'}
              </p>
            </div>
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void handleGoogleSignIn()}
              className="tactile-btn min-h-[40px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center gap-2 shrink-0 disabled:opacity-60"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>{authLoading ? 'Menghubungkan...' : 'Sambungkan Akun Google'}</span>
            </button>
          </div>
        )}
        {hasUnreadUserReply && latestUnreadReply && !(isDeveloper && devViewOpen) && (
          <div
            role="status"
            aria-live="polite"
            className="mb-6 rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#D8B467]/75 dark:border-[#D8B467]/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
          >
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold text-[#8C621C] dark:text-[#D8B467] inline-flex items-center gap-1.5">
                <MessageSquarePlus className="w-4 h-4 shrink-0" />
                <span>Balasan baru dari pengembang</span>
              </p>
              <p className="text-sm text-[#3F3242] dark:text-[#F9F2F4] line-clamp-2 leading-relaxed">
                “{latestUnreadReply.replyText}”
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setFeedbackInitialTab('riwayat');
                  setFeedbackModalOpen(true);
                }}
                className="tactile-btn min-h-[42px] px-4 py-2 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-xs font-semibold whitespace-nowrap"
              >
                Baca Balasan
              </button>
              <button
                type="button"
                disabled={markingRepliesRead}
                onClick={() => void handleMarkAllUserRepliesSeen()}
                className="tactile-btn min-h-[42px] px-3.5 py-2 rounded-xl border border-[#EAD2D6] dark:border-[#614F66] bg-[#FAF1F2] dark:bg-[#3F3242] hover:bg-[#F5E5E8] dark:hover:bg-[#56455A] text-xs font-medium text-[#3F3242] dark:text-[#F9F2F4] whitespace-nowrap disabled:opacity-60"
              >
                {markingRepliesRead ? 'Menyimpan...' : 'Tandai Sudah Dibaca'}
              </button>
            </div>
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={isDeveloper && devViewOpen ? 'developer-feedback' : activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="min-w-0 w-full"
          >
            {isDeveloper && devViewOpen ? (
              <DeveloperFeedbackView
                isDeveloper={isDeveloper}
                items={appFeedbackItems}
                loading={appFeedbackLoading}
                loadError={appFeedbackError}
                onBack={() => setDevViewOpen(false)}
              />
            ) : (
              <>
                {activeTab === 'beranda' && (
                  <HomeView
                    displayName={displayName}
                    writingIntention={profile?.writingIntention || ''}
                    yearlyGoal={profile?.yearlyGoal}
                    monthlyGoal={profile?.monthlyGoal}
                    dailyChecklist={profile?.dailyChecklist}
                    writings={writings}
                    projects={projects}
                    writingDays={writingDays}
                    onNavigate={setActiveTab}
                    onOpenWriting={handleOpenWriting}
                    onOpenProject={handleOpenProject}
                    onCreateBlankDraft={handleCreateBlankDraft}
                    onQuickCreateIdea={handleQuickCreateIdea}
                    onCreateDraftFromIdea={handleCreateDraftFromIdea}
                    onSaveRecommendedIdea={handleSaveRecommendedIdea}
                    onSaveWritingIntention={handleSaveWritingIntention}
                    onSaveYearlyGoal={handleSaveYearlyGoal}
                    onSaveMonthlyGoal={handleSaveMonthlyGoal}
                    onSaveDailyChecklist={handleSaveDailyChecklist}
                  />
                )}

                {activeTab === 'bank-ide' && effectiveUid && (
                  <IdeaBankView
                    uid={effectiveUid}
                    ideas={ideas}
                    openCreateModalSignal={quickIdeaSignal}
                  />
                )}

                {activeTab === 'tulisanku' && effectiveUid && (
                  <WritingsView
                    uid={effectiveUid}
                    displayName={displayName}
                    writings={writings}
                    projects={projects}
                    customTemplates={customTemplates}
                    sharedLinks={sharedLinks}
                    readerFeedback={readerFeedback}
                    activeWritingId={activeWritingId}
                    activeProjectId={activeProjectId}
                    projectCharacters={projectCharacters}
                    projectStoryArcs={projectStoryArcs}
                    aiConsent={aiConsent}
                    onSelectWriting={setActiveWritingId}
                    onSelectProject={setActiveProjectId}
                    onUpdateAiConsent={handleUpdateAiConsent}
                    onPreviewShare={onOpenSharePreview}
                  />
                )}

                {activeTab === 'jurnal' && effectiveUid && (
                  <JournalView
                    uid={effectiveUid}
                    journals={journals}
                    aiConsent={aiConsent}
                    onUpdateAiConsent={handleUpdateAiConsent}
                  />
                )}

                {activeTab === 'template' && effectiveUid && (
                  <TemplatesView
                    uid={effectiveUid}
                    customTemplates={customTemplates}
                    aiConsent={aiConsent}
                    onUpdateAiConsent={handleUpdateAiConsent}
                    onOpenWriting={handleOpenWriting}
                  />
                )}
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="relative w-full max-w-5xl mx-auto px-3.5 sm:px-6 pb-20 md:pb-8 pt-4 flex flex-col items-center justify-center text-center gap-1.5">
        <CollaborationFooterBadge />
      </footer>

      {feedbackModalOpen && uid && (
        <FeedbackModal
          open={feedbackModalOpen}
          initialTab={feedbackInitialTab}
          uid={uid}
          senderName={displayName}
          senderEmail={googleUser?.email || ''}
          sourceTab={activeTab}
          themeMode={theme}
          userFeedbackItems={userFeedbackItems}
          userFeedbackLoading={userFeedbackLoading}
          userFeedbackError={userFeedbackError}
          onClose={() => setFeedbackModalOpen(false)}
        />
      )}

      {pinModalOpen && sessionUid && !sessionUid.startsWith('local_') && (
        <DevicePinModal
          open={pinModalOpen}
          uid={sessionUid}
          userEmail={googleUser?.email || localOfflineSession?.email || undefined}
          onClose={() => setPinModalOpen(false)}
          onPinConfigChanged={() => setPinEnabled(isDevicePinEnabled(sessionUid))}
          onLockNow={handleLockAppNow}
        />
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi seluler"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FFF9FA]/95 dark:bg-[#4B3C4F]/95 backdrop-blur-md border-t border-[#EAD2D6] dark:border-[#614F66] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = !devViewOpen && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setDevViewOpen(false);
                  setActiveTab(item.id);
                  if (item.id !== 'tulisanku') {
                    setActiveWritingId(null);
                    setActiveProjectId(null);
                  }
                }}
                className={`relative min-w-0 min-h-[48px] px-1 flex flex-col items-center justify-center gap-1 transition-colors active:scale-95 ${
                  active
                    ? 'text-[#8E3E4B] dark:text-[#FDADB3] font-semibold'
                    : 'text-[#615165] dark:text-[#DDD0D9]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute top-0 left-3.5 right-3.5 h-0.5 rounded-full bg-gradient-to-r from-[#D68A96] via-[#FDADB3] to-[#D8B467] dark:from-[#FDADB3] dark:to-[#FDADB3]"
                  />
                )}
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[10px] leading-none whitespace-nowrap max-w-full truncate">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function AppRouter() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = window.localStorage.getItem('ruang-cerita-theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [shareIdParam, setShareIdParam] = useState<string | null>(() => {
    const raw = new URLSearchParams(window.location.search).get('share');
    return raw && raw.trim() ? raw.trim() : null;
  });

  // Sync browser back/forward for ?share=...
  useEffect(() => {
    function handlePopState() {
      const raw = new URLSearchParams(window.location.search).get('share');
      setShareIdParam(raw && raw.trim() ? raw.trim() : null);
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Apply theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('ruang-cerita-theme', theme);
  }, [theme]);

  function handleOpenSharePreview(shareId: string) {
    const url = new URL(window.location.origin);
    url.pathname = '/';
    url.search = `?share=${encodeURIComponent(shareId)}`;
    window.history.pushState({}, '', url.toString());
    setShareIdParam(shareId);
  }

  function handleExitShare() {
    const url = new URL(window.location.origin);
    url.pathname = '/';
    url.search = '';
    window.history.pushState({}, '', url.toString());
    setShareIdParam(null);
  }

  if (shareIdParam) {
    return (
      <SharedReaderView
        shareId={shareIdParam}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onExitShare={handleExitShare}
      />
    );
  }

  return (
    <AuthenticatedApp
      theme={theme}
      onSetTheme={setTheme}
      onOpenSharePreview={handleOpenSharePreview}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <AppRouter />
      </MotionConfig>
    </ErrorBoundary>
  );
}
