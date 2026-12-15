import {
  Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, getFirebaseAuth, handleFirestoreError } from '../firebase';
import type {
  AiConsent,
  AppFeedbackItem,
  AppTab,
  CharacterCard,
  CustomTemplate,
  DailyChecklist,
  EditorFontKey,
  EditorFontSize,
  FeedbackKind,
  FeedbackStatus,
  Genre,
  GoalUnit,
  IdeaItem,
  IdeaStatus,
  JournalEntry,
  JournalMode,
  MonthlyGoal,
  ProjectItem,
  ProjectKind,
  ReaderFeedbackItem,
  SharedChapterSnapshot,
  SharedLink,
  ShareTargetType,
  StoryArcBeat,
  TemplateGenre,
  ThemeMode,
  UserProfile,
  WritingDay,
  WritingItem,
  WritingVersion,
  YearlyGoal,
} from '../types';
import {
  countWords,
  deriveIdeaTitle,
  getLocalDateKey,
  getLocalMonthKey,
  normalizeDeadlineKey,
  normalizeGenre,
  normalizeProjectKind,
  normalizeStatus,
  normalizeTemplateGenre,
  normalizeTimestampMs,
} from '../utils/formatters';
import { isValidCharacterDataUrl } from '../utils/imageUtils';
import {
  normalizeEditorFont,
  normalizeEditorFontSize,
  richHtmlHasVisibleContent,
  sanitizeRichHtml,
} from '../utils/richText';
import {
  clearLocalWorkspace,
  enqueueOutboxOp,
  emitWorkspaceSnapshot,
  getOrLoadWorkspace,
  loadOutbox,
  notifySyncListeners,
  removeOutboxOp,
  subscribeLocalWorkspace,
  updateLocalWorkspace,
  type LocalWorkspaceSnapshot,
  type OutboxOperation,
} from './offlineStore';

const SOFT_NET_TIMEOUT_MS = 4000;

function rootCol(uid: string): 'users' {
  if (!uid || uid.startsWith('spc_') || uid.startsWith('pub_')) {
    throw new Error('Akun tidak valid. Silakan masuk menggunakan akun Google.');
  }
  return 'users';
}

function isOnlineNow(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

export function hasActiveCloudAuth(uid: string): boolean {
  if (!uid || uid.startsWith('local_') || uid.startsWith('spc_') || uid.startsWith('pub_')) {
    return false;
  }
  const currentUser = getFirebaseAuth().currentUser;
  return Boolean(currentUser && currentUser.uid === uid);
}

function canSyncCloud(uid: string): boolean {
  return isOnlineNow() && hasActiveCloudAuth(uid);
}

async function enqueueSyncableOp(op: OutboxOperation): Promise<OutboxOperation[]> {
  if (!op.uid || op.uid.startsWith('local_')) {
    return [];
  }
  return enqueueOutboxOp(op);
}

function isNetworkOrOfflineError(error: unknown): boolean {
  if (!isOnlineNow()) return true;
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code || '') : '';
  const msg = 'message' in error ? String((error as { message?: unknown }).message || '') : '';
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    code === 'cancelled' ||
    /offline|network|timeout|unavailable|failed to fetch|transport/i.test(msg)
  );
}

async function runWithSoftTimeout<T>(promise: Promise<T>, ms = SOFT_NET_TIMEOUT_MS): Promise<T> {
  if (!isOnlineNow()) {
    throw new Error('offline');
  }
  let timer: number | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('network-timeout')), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

function tsToMs(value: unknown): number {
  return normalizeTimestampMs(value, Date.now());
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function makeOpId(): string {
  return makeDocId('op');
}

// Track recorded writing days per session so autosave doesn't write redundant writingDays docs
const recordedDayKeys = new Set<string>();

function parseGoalUnit(value: unknown): GoalUnit {
  return value === 'tulisan' ? 'tulisan' : 'kata';
}

function parseYearlyGoal(raw: unknown): YearlyGoal | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const year = typeof obj.year === 'number' && Number.isFinite(obj.year)
    ? Math.max(2020, Math.min(2100, Math.floor(obj.year)))
    : new Date().getFullYear();
  const target = typeof obj.target === 'number' && Number.isFinite(obj.target)
    ? Math.max(0, Math.min(1000000, Math.floor(obj.target)))
    : 0;
  return {
    year,
    target,
    unit: parseGoalUnit(obj.unit),
  };
}

function parseMonthlyGoal(raw: unknown): MonthlyGoal | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const monthKey = typeof obj.monthKey === 'string' && /^\d{4}-\d{2}$/.test(obj.monthKey)
    ? obj.monthKey
    : getLocalMonthKey();
  const target = typeof obj.target === 'number' && Number.isFinite(obj.target)
    ? Math.max(0, Math.min(500000, Math.floor(obj.target)))
    : 0;
  return {
    monthKey,
    target,
    unit: parseGoalUnit(obj.unit),
  };
}

function parseDailyChecklist(raw: unknown): DailyChecklist | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const dateKey = typeof obj.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.dateKey)
    ? obj.dateKey
    : getLocalDateKey();
  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const items = rawItems
    .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
    .map((it, idx) => ({
      id: typeof it.id === 'string' && it.id.trim() ? it.id.trim().slice(0, 64) : `chk_${idx + 1}`,
      text: typeof it.text === 'string' ? it.text.trim().slice(0, 160) : '',
      done: Boolean(it.done),
    }))
    .filter((it) => it.text.length > 0)
    .slice(0, 20);
  return { dateKey, items };
}

function buildProfileFromRemote(
  uid: string,
  fallbackDisplayName: string,
  data: Record<string, unknown>
): UserProfile {
  const rawConsent = data.aiConsent;
  const aiConsent: AiConsent =
    rawConsent === 'granted' || rawConsent === 'declined' ? rawConsent : 'unset';
  const theme: ThemeMode = data.theme === 'dark' ? 'dark' : 'light';
  return {
    uid,
    displayName:
      typeof data.displayName === 'string' && data.displayName.trim()
        ? data.displayName
        : fallbackDisplayName || 'Penulis',
    aiConsent,
    theme,
    writingIntention: typeof data.writingIntention === 'string' ? data.writingIntention : '',
    yearlyGoal: parseYearlyGoal(data.yearlyGoal),
    monthlyGoal: parseMonthlyGoal(data.monthlyGoal),
    dailyChecklist: parseDailyChecklist(data.dailyChecklist),
  };
}

function applyProfilePatch(
  base: UserProfile | null,
  uid: string,
  updates: Partial<UserProfile>,
  fallbackName = 'Penulis'
): UserProfile {
  const seed: UserProfile = base || {
    uid,
    displayName: fallbackName.slice(0, 120),
    aiConsent: 'unset',
    theme: 'light',
    writingIntention: '',
  };
  return {
    ...seed,
    ...updates,
    uid,
  };
}

function buildProfileUpdatePayload(
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'aiConsent'
      | 'theme'
      | 'writingIntention'
      | 'yearlyGoal'
      | 'monthlyGoal'
      | 'dailyChecklist'
    >
  >
): Record<string, unknown> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.displayName !== undefined) {
    payload.displayName = updates.displayName.slice(0, 120);
  }
  if (updates.aiConsent !== undefined) {
    payload.aiConsent = updates.aiConsent;
  }
  if (updates.theme !== undefined) {
    payload.theme = updates.theme;
  }
  if (updates.writingIntention !== undefined) {
    payload.writingIntention = updates.writingIntention.trim().slice(0, 300);
  }
  if (updates.yearlyGoal !== undefined) {
    payload.yearlyGoal = {
      year: Math.max(2020, Math.min(2100, Math.floor(updates.yearlyGoal.year))),
      target: Math.max(0, Math.min(1000000, Math.floor(updates.yearlyGoal.target))),
      unit: updates.yearlyGoal.unit === 'tulisan' ? 'tulisan' : 'kata',
    };
  }
  if (updates.monthlyGoal !== undefined) {
    payload.monthlyGoal = {
      monthKey: /^\d{4}-\d{2}$/.test(updates.monthlyGoal.monthKey)
        ? updates.monthlyGoal.monthKey
        : getLocalMonthKey(),
      target: Math.max(0, Math.min(500000, Math.floor(updates.monthlyGoal.target))),
      unit: updates.monthlyGoal.unit === 'tulisan' ? 'tulisan' : 'kata',
    };
  }
  if (updates.dailyChecklist !== undefined) {
    payload.dailyChecklist = {
      dateKey: /^\d{4}-\d{2}-\d{2}$/.test(updates.dailyChecklist.dateKey)
        ? updates.dailyChecklist.dateKey
        : getLocalDateKey(),
      items: updates.dailyChecklist.items
        .map((item, idx) => ({
          id: (item.id || `chk_${Date.now()}_${idx}`).slice(0, 64),
          text: item.text.trim().slice(0, 160),
          done: Boolean(item.done),
        }))
        .filter((item) => item.text.length > 0)
        .slice(0, 20),
    };
  }
  return payload;
}

export async function ensureUserProfile(actor: {
  uid: string;
  displayName?: string | null;
}): Promise<UserProfile> {
  const uid = actor.uid;
  const fallbackName = (actor.displayName || 'Penulis').slice(0, 120);
  const colName = rootCol(uid);
  const path = `${colName}/${uid}`;
  const ref = doc(db, colName, uid);

  const localWs = await getOrLoadWorkspace(uid);
  const localProfile = localWs.profile;

  if (!canSyncCloud(uid)) {
    if (localProfile) return localProfile;
    const initial = applyProfilePatch(null, uid, {}, fallbackName);
    await updateLocalWorkspace(uid, (ws) => ({ ...ws, profile: initial }));
    await enqueueSyncableOp({
      id: makeOpId(),
      uid,
      type: 'upsertProfile',
      payload: { ...initial, createIfMissing: true },
      createdAtMs: Date.now(),
    });
    return initial;
  }

  try {
    const snap = await runWithSoftTimeout(getDoc(ref));
    if (snap.exists()) {
      const remoteProfile = buildProfileFromRemote(
        uid,
        fallbackName,
        snap.data() as Record<string, unknown>
      );
      const outbox = await loadOutbox(uid);
      const hasPendingProfile = outbox.some((op) => op.type === 'upsertProfile');
      if (hasPendingProfile && localProfile) {
        return localProfile;
      }
      await updateLocalWorkspace(uid, (ws) => ({ ...ws, profile: remoteProfile }));
      return remoteProfile;
    }

    const initial: UserProfile = localProfile || applyProfilePatch(null, uid, {}, fallbackName);
    const createPayload: Record<string, unknown> = {
      uid: initial.uid,
      displayName: initial.displayName,
      aiConsent: initial.aiConsent,
      theme: initial.theme,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (initial.writingIntention) createPayload.writingIntention = initial.writingIntention.slice(0, 300);
    if (initial.yearlyGoal) createPayload.yearlyGoal = initial.yearlyGoal;
    if (initial.monthlyGoal) createPayload.monthlyGoal = initial.monthlyGoal;
    if (initial.dailyChecklist) createPayload.dailyChecklist = initial.dailyChecklist;

    await runWithSoftTimeout(setDoc(ref, createPayload));
    await updateLocalWorkspace(uid, (ws) => ({ ...ws, profile: initial }));
    return initial;
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      if (localProfile) return localProfile;
      const initial = applyProfilePatch(null, uid, {}, fallbackName);
      await updateLocalWorkspace(uid, (ws) => ({ ...ws, profile: initial }));
      await enqueueSyncableOp({
        id: makeOpId(),
        uid,
        type: 'upsertProfile',
        payload: { ...initial, createIfMissing: true },
        createdAtMs: Date.now(),
      });
      return initial;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  fallbackDisplayName: string,
  onData: (profile: UserProfile) => void
): Unsubscribe {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}`;
  const ref = doc(db, colName, uid);

  const unsubLocal = subscribeLocalWorkspace(uid, (ws) => {
    if (ws.profile) onData(ws.profile);
  });

  if (!hasActiveCloudAuth(uid)) {
    return unsubLocal;
  }

  const unsubRemote = onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) return;
      const remoteProfile = buildProfileFromRemote(
        uid,
        fallbackDisplayName,
        snap.data() as Record<string, unknown>
      );
      void loadOutbox(uid).then((outbox) => {
        const hasPendingProfile = outbox.some((op) => op.type === 'upsertProfile');
        if (hasPendingProfile) return;
        return updateLocalWorkspace(uid, (ws) => ({
          ...ws,
          profile: remoteProfile,
        })).then((ws) => {
          if (ws.profile) onData(ws.profile);
        });
      });
    },
    (error) => {
      if (isNetworkOrOfflineError(error)) return;
      handleFirestoreError(error, OperationType.GET, path);
    }
  );

  return () => {
    unsubLocal();
    unsubRemote();
  };
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'aiConsent'
      | 'theme'
      | 'writingIntention'
      | 'yearlyGoal'
      | 'monthlyGoal'
      | 'dailyChecklist'
    >
  >
): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}`;

  // Optimistic local update
  const updatedWs = await updateLocalWorkspace(uid, (ws) => ({
    ...ws,
    profile: applyProfilePatch(ws.profile, uid, updates),
  }));
  emitWorkspaceSnapshot(updatedWs);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'upsertProfile',
    payload: { ...updates },
    createdAtMs: Date.now(),
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    const payload = buildProfileUpdatePayload(updates);
    await runWithSoftTimeout(updateDoc(doc(db, colName, uid), payload));
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    // If root doc doesn't exist yet on Firestore, create it cleanly
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    if (code === 'not-found') {
      const profile = updatedWs.profile || applyProfilePatch(null, uid, updates);
      await runWithSoftTimeout(
        setDoc(doc(db, colName, uid), {
          uid,
          displayName: profile.displayName.slice(0, 120),
          aiConsent: profile.aiConsent,
          theme: profile.theme,
          ...(profile.writingIntention ? { writingIntention: profile.writingIntention.slice(0, 300) } : {}),
          ...(profile.yearlyGoal ? { yearlyGoal: profile.yearlyGoal } : {}),
          ...(profile.monthlyGoal ? { monthlyGoal: profile.monthlyGoal } : {}),
          ...(profile.dailyChecklist ? { dailyChecklist: profile.dailyChecklist } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await removeOutboxOp(uid, op.id);
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordWritingDay(uid: string): Promise<void> {
  const dateKey = getLocalDateKey();
  const monthKey = getLocalMonthKey();
  const sessionKey = `${uid}:${dateKey}`;
  if (recordedDayKeys.has(sessionKey)) return;

  const colName = rootCol(uid);
  const path = `${colName}/${uid}/writingDays/${dateKey}`;
  const ref = doc(db, colName, uid, 'writingDays', dateKey);

  // Optimistically cache writing day locally
  const updatedWs = await updateLocalWorkspace(uid, (ws) => {
    const existingIdx = ws.writingDays.findIndex((d) => d.dateKey === dateKey);
    const entry: WritingDay = {
      id: dateKey,
      userId: uid,
      dateKey,
      monthKey,
      updatedAtMs: Date.now(),
    };
    const nextDays =
      existingIdx >= 0
        ? ws.writingDays.map((d, i) => (i === existingIdx ? entry : d))
        : [entry, ...ws.writingDays];
    return { ...ws, writingDays: nextDays };
  });
  emitWorkspaceSnapshot(updatedWs);
  recordedDayKeys.add(sessionKey);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'recordWritingDay',
    docId: dateKey,
    payload: { dateKey, monthKey },
    createdAtMs: Date.now(),
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    const existing = await runWithSoftTimeout(getDoc(ref));
    if (existing.exists()) {
      await runWithSoftTimeout(updateDoc(ref, { updatedAt: serverTimestamp() }));
    } else {
      await runWithSoftTimeout(
        setDoc(ref, {
          userId: uid,
          dateKey,
          monthKey,
          updatedAt: serverTimestamp(),
        })
      );
    }
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeMonthWritingDays(
  uid: string,
  monthKey: string,
  onData: (days: WritingDay[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/writingDays`;

  const unsubLocal = subscribeLocalWorkspace(uid, (ws) => {
    onData(ws.writingDays.filter((d) => d.monthKey === monthKey));
  });

  if (!hasActiveCloudAuth(uid)) {
    return unsubLocal;
  }

  const q = query(
    collection(db, colName, uid, 'writingDays'),
    where('userId', '==', uid),
    where('monthKey', '==', monthKey),
    limit(35)
  );
  const unsubRemote = onSnapshot(
    q,
    (snapshot) => {
      const list: WritingDay[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId || uid),
          dateKey: String(data.dateKey || d.id),
          monthKey: String(data.monthKey || monthKey),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });
      void updateLocalWorkspace(uid, (ws) => {
        const otherMonths = ws.writingDays.filter((d) => d.monthKey !== monthKey);
        const merged = [...list];
        // Keep any pending local days in this month not yet echoed remotely
        ws.writingDays
          .filter((d) => d.monthKey === monthKey)
          .forEach((localDay) => {
            if (!merged.some((m) => m.dateKey === localDay.dateKey)) {
              merged.push(localDay);
            }
          });
        return { ...ws, writingDays: [...otherMonths, ...merged] };
      }).then((ws) => {
        onData(ws.writingDays.filter((d) => d.monthKey === monthKey));
      });
    },
    (error) => {
      if (isNetworkOrOfflineError(error)) return;
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  return () => {
    unsubLocal();
    unsubRemote();
  };
}

// Helper to merge remote docs with pending local outbox edits so offline changes are never lost
function mergeRemoteWithOutbox<T extends { id: string; updatedAtMs?: number }>(
  outbox: OutboxOperation[],
  remoteItems: T[],
  localItems: T[],
  entityKind: 'Idea' | 'Writing' | 'Project' | 'Journal' | 'CustomTemplate' | 'Character' | 'StoryArc',
  fromCache = false
): T[] {
  const pendingDeleteIds = new Set<string>();
  const pendingMutatedIds = new Set<string>();

  outbox.forEach((op) => {
    if (op.type === `delete${entityKind}` && 'docId' in op) {
      pendingDeleteIds.add(op.docId);
    } else if (
      (op.type === `create${entityKind}` || op.type === `update${entityKind}`) &&
      'docId' in op
    ) {
      pendingMutatedIds.add(op.docId);
    }
  });

  const localById = new Map<string, T>();
  localItems.forEach((item) => localById.set(item.id, item));

  const byId = new Map<string, T>();
  remoteItems.forEach((item) => {
    if (pendingDeleteIds.has(item.id)) return;
    const localItem = localById.get(item.id);
    if (
      fromCache &&
      localItem &&
      typeof localItem.updatedAtMs === 'number' &&
      typeof item.updatedAtMs === 'number' &&
      localItem.updatedAtMs > item.updatedAtMs
    ) {
      byId.set(item.id, localItem);
    } else {
      byId.set(item.id, item);
    }
  });
  localItems.forEach((localItem) => {
    if (pendingMutatedIds.has(localItem.id) && !pendingDeleteIds.has(localItem.id)) {
      byId.set(localItem.id, localItem);
    }
  });
  return Array.from(byId.values());
}

// ---------- IDE ----------

export function subscribeIdeas(
  uid: string,
  onData: (ideas: IdeaItem[]) => void
): Unsubscribe {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/ideas`;

  const sortIdeas = (items: IdeaItem[]) =>
    [...items].sort((a, b) => {
      if (a.dateKey !== b.dateKey) return b.dateKey.localeCompare(a.dateKey);
      return b.updatedAtMs - a.updatedAtMs;
    });

  const unsubLocal = subscribeLocalWorkspace(uid, (ws) => {
    onData(sortIdeas(ws.ideas));
  });

  if (!hasActiveCloudAuth(uid)) {
    return unsubLocal;
  }

  const q = query(
    collection(db, colName, uid, 'ideas'),
    where('userId', '==', uid),
    limit(150)
  );
  const unsubRemote = onSnapshot(
    q,
    (snapshot) => {
      const items: IdeaItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        const createdAtMs = tsToMs(data.createdAt ?? data.updatedAt);
        const updatedAtMs = tsToMs(data.updatedAt ?? data.createdAt);
        const rawTags = Array.isArray(data.tags)
          ? data.tags
          : typeof data.tags === 'string'
            ? data.tags.split(',')
            : [];
        const cleanTags = rawTags
          .map((t) => String(t || '').trim())
          .filter(Boolean)
          .slice(0, 10);
        const rawNotes = typeof data.notes === 'string' ? data.notes : typeof data.catatan === 'string' ? data.catatan : '';
        const rawTitle = typeof data.title === 'string' && data.title.trim()
          ? data.title.trim()
          : typeof data.judul === 'string' && data.judul.trim()
            ? data.judul.trim()
            : deriveIdeaTitle(rawNotes, 'Ide Tanpa Judul');
        const resolvedDateKey =
          normalizeDeadlineKey(data.dateKey ?? data.writtenDate ?? data.tanggal) ||
          getLocalDateKey(new Date(createdAtMs));

        return {
          id: d.id,
          userId: String(data.userId || uid),
          title: rawTitle,
          notes: rawNotes,
          dateKey: resolvedDateKey,
          tags: cleanTags,
          genre: normalizeGenre(data.genre ?? data.jenis, 'cerpen'),
          status: normalizeStatus(data.status, 'benih'),
          sourceJournalId: typeof data.sourceJournalId === 'string' ? data.sourceJournalId : '',
          createdAtMs,
          updatedAtMs,
        };
      });

      const fromCache = snapshot.metadata.fromCache;
      void loadOutbox(uid)
        .then((outbox) =>
          updateLocalWorkspace(uid, (ws) => ({
            ...ws,
            ideas: sortIdeas(mergeRemoteWithOutbox(outbox, items, ws.ideas, 'Idea', fromCache)),
          }))
        )
        .then((ws) => onData(ws.ideas));
    },
    (error) => {
      if (isNetworkOrOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  return () => {
    unsubLocal();
    unsubRemote();
  };
}

export async function createIdea(
  uid: string,
  input: {
    title?: string;
    notes: string;
    dateKey?: string;
    tags?: string[];
    genre?: Genre;
    status?: IdeaStatus;
    sourceJournalId?: string;
  }
): Promise<string> {
  const id = makeDocId('ide');
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/ideas/${id}`;
  const cleanNotes = input.notes.trim().slice(0, 8000);
  const cleanTitle = (input.title?.trim() || deriveIdeaTitle(cleanNotes, '')).slice(0, 160);
  if (!cleanTitle && !cleanNotes) {
    throw new Error('Tuliskan isi ide terlebih dahulu.');
  }
  const cleanTags = (input.tags || [])
    .map((t) => t.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 10);
  const cleanDateKey = normalizeDeadlineKey(input.dateKey) || getLocalDateKey();
  const now = Date.now();
  const localItem: IdeaItem = {
    id,
    userId: uid,
    title: cleanTitle || 'Ide Tanpa Judul',
    notes: cleanNotes,
    dateKey: cleanDateKey,
    tags: cleanTags,
    genre: input.genre || 'cerpen',
    status: input.status || 'benih',
    sourceJournalId: (input.sourceJournalId || '').slice(0, 128),
    createdAtMs: now,
    updatedAtMs: now,
  };

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    ideas: [localItem, ...curr.ideas],
  }));
  emitWorkspaceSnapshot(ws);

  const rawPayload = {
    userId: uid,
    title: localItem.title,
    notes: localItem.notes,
    dateKey: localItem.dateKey,
    tags: localItem.tags,
    genre: localItem.genre,
    status: localItem.status,
    sourceJournalId: localItem.sourceJournalId,
  };
  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'createIdea',
    docId: id,
    payload: rawPayload,
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return id;

  try {
    await runWithSoftTimeout(
      setDoc(doc(db, colName, uid, 'ideas', id), {
        ...rawPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await removeOutboxOp(uid, op.id);
    return id;
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return id;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateIdea(
  uid: string,
  ideaId: string,
  input: {
    title?: string;
    notes: string;
    dateKey?: string;
    tags?: string[];
    genre?: Genre;
    status?: IdeaStatus;
  }
): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/ideas/${ideaId}`;
  const cleanNotes = input.notes.trim().slice(0, 8000);
  const cleanTitle = (input.title?.trim() || deriveIdeaTitle(cleanNotes, '')).slice(0, 160);
  if (!cleanTitle && !cleanNotes) {
    throw new Error('Tuliskan isi ide terlebih dahulu.');
  }

  const rawPayload: Record<string, unknown> = {
    title: cleanTitle || 'Ide Tanpa Judul',
    notes: cleanNotes,
  };
  if (input.dateKey !== undefined) {
    rawPayload.dateKey = normalizeDeadlineKey(input.dateKey) || getLocalDateKey();
  }
  if (input.tags !== undefined) {
    rawPayload.tags = input.tags
      .map((t) => t.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 10);
  }
  if (input.genre !== undefined) rawPayload.genre = input.genre;
  if (input.status !== undefined) rawPayload.status = input.status;

  const now = Date.now();
  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    ideas: curr.ideas.map((item) =>
      item.id === ideaId
        ? {
            ...item,
            ...(rawPayload as Partial<IdeaItem>),
            updatedAtMs: now,
          }
        : item
    ),
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'updateIdea',
    docId: ideaId,
    payload: rawPayload,
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    await runWithSoftTimeout(
      updateDoc(doc(db, colName, uid, 'ideas', ideaId), {
        ...rawPayload,
        updatedAt: serverTimestamp(),
      })
    );
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateIdeaStatus(
  uid: string,
  ideaId: string,
  status: IdeaStatus
): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/ideas/${ideaId}`;
  const now = Date.now();

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    ideas: curr.ideas.map((item) =>
      item.id === ideaId ? { ...item, status, updatedAtMs: now } : item
    ),
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'updateIdea',
    docId: ideaId,
    payload: { status },
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    await runWithSoftTimeout(
      updateDoc(doc(db, colName, uid, 'ideas', ideaId), {
        status,
        updatedAt: serverTimestamp(),
      })
    );
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteIdea(uid: string, ideaId: string): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/ideas/${ideaId}`;

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    ideas: curr.ideas.filter((item) => item.id !== ideaId),
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'deleteIdea',
    docId: ideaId,
    createdAtMs: Date.now(),
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    await runWithSoftTimeout(deleteDoc(doc(db, colName, uid, 'ideas', ideaId)));
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- TULISANKU & EDITOR ----------

export function subscribeWritings(
  uid: string,
  onData: (writings: WritingItem[]) => void
): Unsubscribe {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/writings`;

  const sortWritings = (items: WritingItem[]) =>
    [...items].sort((a, b) => b.updatedAtMs - a.updatedAtMs);

  const unsubLocal = subscribeLocalWorkspace(uid, (ws) => {
    onData(sortWritings(ws.writings));
  });

  if (!hasActiveCloudAuth(uid)) {
    return unsubLocal;
  }

  const q = query(
    collection(db, colName, uid, 'writings'),
    where('userId', '==', uid),
    limit(150)
  );
  const unsubRemote = onSnapshot(
    q,
    (snapshot) => {
      const items: WritingItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        const rawContent = typeof data.content === 'string' ? data.content : '';
        const computedWords = countWords(rawContent);
        return {
          id: d.id,
          userId: String(data.userId || uid),
          title: typeof data.title === 'string' ? data.title : '',
          content: rawContent,
          notes: typeof data.notes === 'string' ? data.notes : '',
          genre: normalizeGenre(data.genre ?? data.jenis, 'cerpen'),
          status: normalizeStatus(data.status, 'draf'),
          ideaId: typeof data.ideaId === 'string' ? data.ideaId : '',
          templateName: typeof data.templateName === 'string' ? data.templateName : '',
          wordCount: computedWords,
          projectId: typeof data.projectId === 'string' ? data.projectId : '',
          chapterOrder:
            typeof data.chapterOrder === 'number' && Number.isFinite(data.chapterOrder)
              ? data.chapterOrder
              : 0,
          deadline: normalizeDeadlineKey(data.deadline),
          editorFont: normalizeEditorFont(data.editorFont, 'sans'),
          editorFontSize: normalizeEditorFontSize(data.editorFontSize, 16),
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });

      const fromCache = snapshot.metadata.fromCache;
      void loadOutbox(uid)
        .then((outbox) =>
          updateLocalWorkspace(uid, (ws) => ({
            ...ws,
            writings: sortWritings(
              mergeRemoteWithOutbox(outbox, items, ws.writings, 'Writing', fromCache)
            ),
          }))
        )
        .then((ws) => onData(ws.writings));
    },
    (error) => {
      if (isNetworkOrOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  return () => {
    unsubLocal();
    unsubRemote();
  };
}

export async function createWriting(
  uid: string,
  input: {
    title: string;
    content: string;
    notes?: string;
    genre: Genre;
    status?: IdeaStatus;
    ideaId?: string;
    templateName?: string;
    projectId?: string;
    chapterOrder?: number;
    deadline?: string;
    editorFont?: WritingItem['editorFont'];
    editorFontSize?: WritingItem['editorFontSize'];
  }
): Promise<string> {
  const id = makeDocId('tul');
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/writings/${id}`;
  const content = sanitizeRichHtml(input.content).slice(0, 200000);
  const wordCount = countWords(content);
  const now = Date.now();
  const cleanFont = normalizeEditorFont(input.editorFont, 'sans');
  const cleanFontSize = normalizeEditorFontSize(input.editorFontSize, 16);
  const cleanDeadline = input.deadline !== undefined ? normalizeDeadline(input.deadline) : '';
  const cleanProjectId = input.projectId ? input.projectId.slice(0, 128) : '';
  const cleanChapterOrder = input.projectId
    ? typeof input.chapterOrder === 'number'
      ? Math.max(0, Math.floor(input.chapterOrder))
      : 1
    : 0;

  const rawPayload: Record<string, unknown> = {
    userId: uid,
    title: input.title.slice(0, 200),
    content,
    notes: (input.notes || '').slice(0, 15000),
    genre: input.genre,
    status: input.status || 'draf',
    ideaId: (input.ideaId || '').slice(0, 128),
    templateName: (input.templateName || '').slice(0, 120),
    wordCount,
    editorFont: cleanFont,
    editorFontSize: cleanFontSize,
  };

  if (cleanProjectId) {
    rawPayload.projectId = cleanProjectId;
    rawPayload.chapterOrder = cleanChapterOrder;
  }

  if (input.deadline !== undefined) {
    rawPayload.deadline = cleanDeadline;
  }

  const localItem: WritingItem = {
    id,
    userId: uid,
    title: String(rawPayload.title),
    content,
    notes: String(rawPayload.notes),
    genre: input.genre,
    status: input.status || 'draf',
    ideaId: String(rawPayload.ideaId),
    templateName: String(rawPayload.templateName),
    wordCount,
    projectId: cleanProjectId,
    chapterOrder: cleanChapterOrder,
    deadline: cleanDeadline,
    editorFont: cleanFont,
    editorFontSize: cleanFontSize,
    createdAtMs: now,
    updatedAtMs: now,
  };

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    writings: [localItem, ...curr.writings],
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'createWriting',
    docId: id,
    payload: rawPayload,
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) {
    await recordWritingDay(uid);
    return id;
  }

  try {
    await runWithSoftTimeout(
      setDoc(doc(db, colName, uid, 'writings', id), {
        ...rawPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await removeOutboxOp(uid, op.id);
    await recordWritingDay(uid);
    return id;
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      await recordWritingDay(uid);
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return id;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function renameWritingTitle(
  uid: string,
  writingId: string,
  title: string
): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/writings/${writingId}`;
  const cleanTitle = title.slice(0, 200);
  const now = Date.now();

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    writings: curr.writings.map((item) =>
      item.id === writingId ? { ...item, title: cleanTitle, updatedAtMs: now } : item
    ),
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'updateWriting',
    docId: writingId,
    payload: { title: cleanTitle },
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    await runWithSoftTimeout(
      updateDoc(doc(db, colName, uid, 'writings', writingId), {
        title: cleanTitle,
        updatedAt: serverTimestamp(),
      })
    );
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateWritingDeadline(
  uid: string,
  writingId: string,
  deadline: string
): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/writings/${writingId}`;
  const cleanDeadline = normalizeDeadline(deadline);
  const now = Date.now();

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    writings: curr.writings.map((item) =>
      item.id === writingId ? { ...item, deadline: cleanDeadline, updatedAtMs: now } : item
    ),
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'updateWriting',
    docId: writingId,
    payload: { deadline: cleanDeadline },
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    await runWithSoftTimeout(
      updateDoc(doc(db, colName, uid, 'writings', writingId), {
        deadline: cleanDeadline,
        updatedAt: serverTimestamp(),
      })
    );
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reorderProjectChapters(
  uid: string,
  orderedWritingIds: string[]
): Promise<void> {
  if (orderedWritingIds.length === 0) return;
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/writings`;
  const now = Date.now();

  const orderMap = new Map<string, number>();
  orderedWritingIds.forEach((id, idx) => orderMap.set(id, idx + 1));

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    writings: curr.writings.map((item) =>
      orderMap.has(item.id)
        ? { ...item, chapterOrder: orderMap.get(item.id) || 1, updatedAtMs: now }
        : item
    ),
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'reorderChapters',
    docId: 'chapters',
    payload: { orderedIds: orderedWritingIds },
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    const batch = writeBatch(db);
    orderedWritingIds.forEach((writingId, index) => {
      batch.update(doc(db, colName, uid, 'writings', writingId), {
        chapterOrder: index + 1,
        updatedAt: serverTimestamp(),
      });
    });
    await runWithSoftTimeout(batch.commit());
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateWriting(
  uid: string,
  writingId: string,
  input: {
    title: string;
    content: string;
    notes: string;
    genre?: Genre;
    status?: IdeaStatus;
    templateName?: string;
    deadline?: string;
    editorFont?: WritingItem['editorFont'];
    editorFontSize?: WritingItem['editorFontSize'];
  }
): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/writings/${writingId}`;
  const content = sanitizeRichHtml(input.content).slice(0, 200000);
  const wordCount = countWords(content);
  const rawPayload: Record<string, unknown> = {
    title: input.title.slice(0, 200),
    content,
    notes: input.notes.slice(0, 15000),
    wordCount,
  };
  if (input.genre !== undefined) rawPayload.genre = input.genre;
  if (input.status !== undefined) rawPayload.status = input.status;
  if (input.templateName !== undefined) {
    rawPayload.templateName = input.templateName.slice(0, 120);
  }
  if (input.deadline !== undefined) rawPayload.deadline = normalizeDeadline(input.deadline);
  if (input.editorFont !== undefined) {
    rawPayload.editorFont = normalizeEditorFont(input.editorFont, 'sans');
  }
  if (input.editorFontSize !== undefined) {
    rawPayload.editorFontSize = normalizeEditorFontSize(input.editorFontSize, 16);
  }

  const now = Date.now();
  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    writings: curr.writings.map((item) =>
      item.id === writingId
        ? {
            ...item,
            ...(rawPayload as Partial<WritingItem>),
            updatedAtMs: now,
          }
        : item
    ),
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'updateWriting',
    docId: writingId,
    payload: rawPayload,
    createdAtMs: now,
  };
  const outboxOps = await enqueueSyncableOp(op);
  const queuedOp = outboxOps.find((item) => 'docId' in item && item.docId === writingId);
  const hasPendingCreate = queuedOp?.type === 'createWriting';

  const hasVisible = richHtmlHasVisibleContent(content) || input.title.trim().length > 0;
  if (!canSyncCloud(uid)) {
    if (hasVisible) await recordWritingDay(uid);
    return;
  }

  if (hasPendingCreate) {
    await flushPendingOutbox(uid);
    if (hasVisible) await recordWritingDay(uid);
    return;
  }

  try {
    await runWithSoftTimeout(
      updateDoc(doc(db, colName, uid, 'writings', writingId), {
        ...rawPayload,
        updatedAt: serverTimestamp(),
      })
    );
    await removeOutboxOp(uid, op.id);
    if (hasVisible) {
      await recordWritingDay(uid);
    }
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      if (hasVisible) await recordWritingDay(uid);
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWriting(uid: string, writingId: string): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/writings/${writingId}`;

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    writings: curr.writings.filter((item) => item.id !== writingId),
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'deleteWriting',
    docId: writingId,
    createdAtMs: Date.now(),
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    await runWithSoftTimeout(deleteDoc(doc(db, colName, uid, 'writings', writingId)));
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listWritingVersions(
  uid: string,
  writingId: string
): Promise<WritingVersion[]> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/writings/${writingId}/versions`;
  const ws = await getOrLoadWorkspace(uid);
  const localVersions = ws.versionsByWriting[writingId] || [];

  if (!canSyncCloud(uid)) {
    return [...localVersions].sort((a, b) => b.createdAtMs - a.createdAtMs);
  }

  try {
    const q = query(
      collection(db, colName, uid, 'writings', writingId, 'versions'),
      where('userId', '==', uid),
      limit(30)
    );
    const snap = await runWithSoftTimeout(getDocs(q));
    const remoteList: WritingVersion[] = snap.docs.map((d) => {
      const data = d.data();
      const rawContent = String(data.content || '');
      return {
        id: d.id,
        userId: String(data.userId || uid),
        writingId: String(data.writingId || writingId),
        title: String(data.title || ''),
        content: rawContent,
        notes: String(data.notes || ''),
        wordCount: countWords(rawContent),
        label: String(data.label || 'Versi tersimpan'),
        editorFont: normalizeEditorFont(data.editorFont, 'sans'),
        editorFontSize: normalizeEditorFontSize(data.editorFontSize, 16),
        createdAtMs: tsToMs(data.createdAt),
      };
    });

    const outbox = await loadOutbox(uid);
    const pendingDeletes = new Set(
      outbox
        .filter((op) => op.type === 'deleteVersion' && 'docId' in op)
        .map((op) => (op as Extract<OutboxOperation, { type: 'deleteVersion' }>).docId)
    );
    const pendingCreates = localVersions.filter((lv) =>
      outbox.some((op) => op.type === 'createVersion' && op.docId === lv.id)
    );

    const map = new Map<string, WritingVersion>();
    remoteList.forEach((v) => {
      if (!pendingDeletes.has(v.id)) map.set(v.id, v);
    });
    pendingCreates.forEach((v) => {
      if (!pendingDeletes.has(v.id)) map.set(v.id, v);
    });
    const merged = Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);

    await updateLocalWorkspace(uid, (curr) => ({
      ...curr,
      versionsByWriting: { ...curr.versionsByWriting, [writingId]: merged },
    }));
    return merged;
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      return [...localVersions].sort((a, b) => b.createdAtMs - a.createdAtMs);
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createWritingVersion(
  uid: string,
  writingId: string,
  input: {
    title: string;
    content: string;
    notes: string;
    label: string;
    editorFont?: WritingItem['editorFont'];
    editorFontSize?: WritingItem['editorFontSize'];
  }
): Promise<string> {
  const versionId = makeDocId('ver');
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/writings/${writingId}/versions/${versionId}`;
  const content = sanitizeRichHtml(input.content).slice(0, 200000);
  const cleanFont = normalizeEditorFont(input.editorFont, 'sans');
  const cleanFontSize = normalizeEditorFontSize(input.editorFontSize, 16);
  const wordCount = countWords(content);
  const now = Date.now();

  const rawPayload = {
    userId: uid,
    writingId,
    title: input.title.slice(0, 200),
    content,
    notes: input.notes.slice(0, 15000),
    wordCount,
    label: input.label.slice(0, 80),
    editorFont: cleanFont,
    editorFontSize: cleanFontSize,
  };

  const localVer: WritingVersion = {
    id: versionId,
    ...rawPayload,
    createdAtMs: now,
  };

  await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    versionsByWriting: {
      ...curr.versionsByWriting,
      [writingId]: [localVer, ...(curr.versionsByWriting[writingId] || [])],
    },
  }));

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'createVersion',
    docId: versionId,
    parentId: writingId,
    payload: rawPayload,
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return versionId;

  try {
    await runWithSoftTimeout(
      setDoc(doc(db, colName, uid, 'writings', writingId, 'versions', versionId), {
        ...rawPayload,
        createdAt: serverTimestamp(),
      })
    );
    await removeOutboxOp(uid, op.id);
    return versionId;
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return versionId;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteWritingVersion(
  uid: string,
  writingId: string,
  versionId: string
): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/writings/${writingId}/versions/${versionId}`;

  await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    versionsByWriting: {
      ...curr.versionsByWriting,
      [writingId]: (curr.versionsByWriting[writingId] || []).filter((v) => v.id !== versionId),
    },
  }));

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'deleteVersion',
    docId: versionId,
    parentId: writingId,
    createdAtMs: Date.now(),
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    await runWithSoftTimeout(
      deleteDoc(doc(db, colName, uid, 'writings', writingId, 'versions', versionId))
    );
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- JURNAL CERITA ----------

export function subscribeJournals(
  uid: string,
  onData: (journals: JournalEntry[]) => void
): Unsubscribe {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/journals`;

  const sortJournals = (items: JournalEntry[]) =>
    [...items].sort((a, b) => b.updatedAtMs - a.updatedAtMs);

  const unsubLocal = subscribeLocalWorkspace(uid, (ws) => {
    onData(sortJournals(ws.journals));
  });

  if (!hasActiveCloudAuth(uid)) {
    return unsubLocal;
  }

  const q = query(
    collection(db, colName, uid, 'journals'),
    where('userId', '==', uid),
    limit(100)
  );
  const unsubRemote = onSnapshot(
    q,
    (snapshot) => {
      const items: JournalEntry[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId || uid),
          dateKey: String(data.dateKey || getLocalDateKey()),
          mode: (data.mode === 'kertas-kosong' ? 'kertas-kosong' : 'pertanyaan') as JournalMode,
          title: String(data.title || ''),
          freeformContent: String(data.freeformContent || ''),
          mood: String(data.mood || ''),
          moment: String(data.moment || ''),
          whyFelt: String(data.whyFelt || ''),
          followupQuestions: Array.isArray(data.followupQuestions) ? data.followupQuestions.map(String) : [],
          followupAnswers: Array.isArray(data.followupAnswers) ? data.followupAnswers.map(String) : [],
          sensoryDetails: String(data.sensoryDetails || ''),
          wantOrFear: String(data.wantOrFear || ''),
          gratitude: String(data.gratitude || ''),
          nextScene: String(data.nextScene || ''),
          usedAi: Boolean(data.usedAi),
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });

      const fromCache = snapshot.metadata.fromCache;
      void loadOutbox(uid)
        .then((outbox) =>
          updateLocalWorkspace(uid, (ws) => ({
            ...ws,
            journals: sortJournals(
              mergeRemoteWithOutbox(outbox, items, ws.journals, 'Journal', fromCache)
            ),
          }))
        )
        .then((ws) => onData(ws.journals));
    },
    (error) => {
      if (isNetworkOrOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  return () => {
    unsubLocal();
    unsubRemote();
  };
}

export async function saveJournalEntry(
  uid: string,
  entry: Omit<JournalEntry, 'id' | 'userId' | 'createdAtMs' | 'updatedAtMs'>,
  existingId?: string
): Promise<string> {
  const id = existingId || makeDocId('jur');
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/journals/${id}`;
  const cleanMode: JournalMode = entry.mode === 'kertas-kosong' ? 'kertas-kosong' : 'pertanyaan';
  const cleanPayload = {
    mode: cleanMode,
    title: entry.title.slice(0, 160),
    freeformContent: entry.freeformContent.slice(0, 100000),
    mood: entry.mood.slice(0, 40),
    moment: entry.moment.slice(0, 4000),
    whyFelt: entry.whyFelt.slice(0, 4000),
    followupQuestions: entry.followupQuestions.slice(0, 2).map((q) => q.slice(0, 500)),
    followupAnswers: entry.followupAnswers.slice(0, 2).map((a) => a.slice(0, 4000)),
    sensoryDetails: entry.sensoryDetails.slice(0, 4000),
    wantOrFear: entry.wantOrFear.slice(0, 4000),
    gratitude: entry.gratitude.slice(0, 2000),
    nextScene: entry.nextScene.slice(0, 4000),
    usedAi: Boolean(entry.usedAi),
  };

  const now = Date.now();
  const ws = await updateLocalWorkspace(uid, (curr) => {
    if (existingId) {
      return {
        ...curr,
        journals: curr.journals.map((item) =>
          item.id === existingId ? { ...item, ...cleanPayload, updatedAtMs: now } : item
        ),
      };
    }
    const created: JournalEntry = {
      id,
      userId: uid,
      dateKey: entry.dateKey,
      ...cleanPayload,
      createdAtMs: now,
      updatedAtMs: now,
    };
    return {
      ...curr,
      journals: [created, ...curr.journals],
    };
  });
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = existingId
    ? {
        id: makeOpId(),
        uid,
        type: 'updateJournal',
        docId: existingId,
        payload: cleanPayload,
        createdAtMs: now,
      }
    : {
        id: makeOpId(),
        uid,
        type: 'createJournal',
        docId: id,
        payload: {
          userId: uid,
          dateKey: entry.dateKey,
          ...cleanPayload,
        },
        createdAtMs: now,
      };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) {
    await recordWritingDay(uid);
    return id;
  }

  try {
    if (existingId) {
      await runWithSoftTimeout(
        updateDoc(doc(db, colName, uid, 'journals', existingId), {
          ...cleanPayload,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await runWithSoftTimeout(
        setDoc(doc(db, colName, uid, 'journals', id), {
          userId: uid,
          dateKey: entry.dateKey,
          ...cleanPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    await removeOutboxOp(uid, op.id);
    await recordWritingDay(uid);
    return id;
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      await recordWritingDay(uid);
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return id;
    }
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteJournalEntry(uid: string, journalId: string): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/journals/${journalId}`;

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    journals: curr.journals.filter((item) => item.id !== journalId),
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'deleteJournal',
    docId: journalId,
    createdAtMs: Date.now(),
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    await runWithSoftTimeout(deleteDoc(doc(db, colName, uid, 'journals', journalId)));
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- TEMPLATE BUATAN SENDIRI ----------

export function subscribeCustomTemplates(
  uid: string,
  onData: (templates: CustomTemplate[]) => void
): Unsubscribe {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/templates`;

  const sortTemplates = (items: CustomTemplate[]) =>
    [...items].sort((a, b) => b.updatedAtMs - a.updatedAtMs);

  const unsubLocal = subscribeLocalWorkspace(uid, (ws) => {
    onData(sortTemplates(ws.customTemplates));
  });

  if (!hasActiveCloudAuth(uid)) {
    return unsubLocal;
  }

  const q = query(
    collection(db, colName, uid, 'templates'),
    where('userId', '==', uid),
    limit(50)
  );
  const unsubRemote = onSnapshot(
    q,
    (snapshot) => {
      const items: CustomTemplate[] = snapshot.docs.map((d) => {
        const data = d.data();
        const fields = Array.isArray(data.fields)
          ? data.fields.map((f: Record<string, unknown>, idx: number) => ({
              id: String(f?.id || `kolom_${idx + 1}`),
              label: String(f?.label || ''),
              hint: String(f?.hint || ''),
              example: String(f?.example || ''),
            }))
          : [];
        return {
          id: d.id,
          userId: String(data.userId || uid),
          name: String(data.name || ''),
          genre: normalizeTemplateGenre(data.genre, 'cerpen'),
          description: String(data.description || ''),
          fields,
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });

      const fromCache = snapshot.metadata.fromCache;
      void loadOutbox(uid)
        .then((outbox) =>
          updateLocalWorkspace(uid, (ws) => ({
            ...ws,
            customTemplates: sortTemplates(
              mergeRemoteWithOutbox(
                outbox,
                items,
                ws.customTemplates,
                'CustomTemplate',
                fromCache
              )
            ),
          }))
        )
        .then((ws) => onData(ws.customTemplates));
    },
    (error) => {
      if (isNetworkOrOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  return () => {
    unsubLocal();
    unsubRemote();
  };
}

export async function saveCustomTemplate(
  uid: string,
  input: {
    name: string;
    genre: TemplateGenre;
    description: string;
    fields: Array<{ id: string; label: string; hint: string; example: string }>;
  },
  existingId?: string
): Promise<string> {
  const id = existingId || makeDocId('tpl');
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/templates/${id}`;
  const cleanName = input.name.trim().slice(0, 120);
  if (!cleanName) throw new Error('Nama template wajib diisi.');

  const cleanFields = input.fields
    .filter((f) => f.label.trim().length > 0)
    .slice(0, 15)
    .map((f, idx) => ({
      id: (f.id || `kolom_${idx + 1}`).slice(0, 64),
      label: f.label.trim().slice(0, 80),
      hint: f.hint.trim().slice(0, 240),
      example: f.example.trim().slice(0, 400),
    }));

  if (cleanFields.length === 0) {
    throw new Error('Tambahkan minimal satu kolom panduan.');
  }

  const cleanDesc = input.description.trim().slice(0, 500);
  const now = Date.now();
  const ws = await updateLocalWorkspace(uid, (curr) => {
    if (existingId) {
      return {
        ...curr,
        customTemplates: curr.customTemplates.map((item) =>
          item.id === existingId
            ? { ...item, name: cleanName, genre: input.genre, description: cleanDesc, fields: cleanFields, updatedAtMs: now }
            : item
        ),
      };
    }
    const created: CustomTemplate = {
      id,
      userId: uid,
      name: cleanName,
      genre: input.genre,
      description: cleanDesc,
      fields: cleanFields,
      createdAtMs: now,
      updatedAtMs: now,
    };
    return {
      ...curr,
      customTemplates: [created, ...curr.customTemplates],
    };
  });
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = existingId
    ? {
        id: makeOpId(),
        uid,
        type: 'updateCustomTemplate',
        docId: existingId,
        payload: {
          name: cleanName,
          genre: input.genre,
          description: cleanDesc,
          fields: cleanFields,
        },
        createdAtMs: now,
      }
    : {
        id: makeOpId(),
        uid,
        type: 'createCustomTemplate',
        docId: id,
        payload: {
          userId: uid,
          name: cleanName,
          genre: input.genre,
          description: cleanDesc,
          fields: cleanFields,
        },
        createdAtMs: now,
      };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return id;

  try {
    if (existingId) {
      await runWithSoftTimeout(
        updateDoc(doc(db, colName, uid, 'templates', existingId), {
          name: cleanName,
          genre: input.genre,
          description: cleanDesc,
          fields: cleanFields,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await runWithSoftTimeout(
        setDoc(doc(db, colName, uid, 'templates', id), {
          userId: uid,
          name: cleanName,
          genre: input.genre,
          description: cleanDesc,
          fields: cleanFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    await removeOutboxOp(uid, op.id);
    return id;
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return id;
    }
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCustomTemplate(uid: string, templateId: string): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/templates/${templateId}`;

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    customTemplates: curr.customTemplates.filter((item) => item.id !== templateId),
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'deleteCustomTemplate',
    docId: templateId,
    createdAtMs: Date.now(),
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    await runWithSoftTimeout(deleteDoc(doc(db, colName, uid, 'templates', templateId)));
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- PROYEK ----------

function normalizeDeadline(value?: string): string {
  const trimmed = (value || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
}

export function subscribeProjects(
  uid: string,
  onData: (projects: ProjectItem[]) => void
): Unsubscribe {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/projects`;

  const sortProjects = (items: ProjectItem[]) =>
    [...items].sort((a, b) => b.updatedAtMs - a.updatedAtMs);

  const unsubLocal = subscribeLocalWorkspace(uid, (ws) => {
    onData(sortProjects(ws.projects));
  });

  if (!hasActiveCloudAuth(uid)) {
    return unsubLocal;
  }

  const q = query(
    collection(db, colName, uid, 'projects'),
    where('userId', '==', uid),
    limit(100)
  );
  const unsubRemote = onSnapshot(
    q,
    (snapshot) => {
      const items: ProjectItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId || uid),
          title: String(data.title || ''),
          description: String(data.description || ''),
          kind: normalizeProjectKind(data.kind, 'novel'),
          status: normalizeStatus(data.status, 'draf'),
          deadline: normalizeDeadlineKey(data.deadline),
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });

      const fromCache = snapshot.metadata.fromCache;
      void loadOutbox(uid)
        .then((outbox) =>
          updateLocalWorkspace(uid, (ws) => ({
            ...ws,
            projects: sortProjects(
              mergeRemoteWithOutbox(outbox, items, ws.projects, 'Project', fromCache)
            ),
          }))
        )
        .then((ws) => onData(ws.projects));
    },
    (error) => {
      if (isNetworkOrOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  return () => {
    unsubLocal();
    unsubRemote();
  };
}

export async function createProject(
  uid: string,
  input: {
    title: string;
    description: string;
    kind: ProjectKind;
    status: IdeaStatus;
    deadline?: string;
  }
): Promise<string> {
  const id = makeDocId('pry');
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/projects/${id}`;
  const cleanTitle = input.title.trim().slice(0, 160);
  if (!cleanTitle) throw new Error('Judul proyek wajib diisi.');
  const cleanDesc = input.description.trim().slice(0, 2000);
  const cleanDeadline = normalizeDeadline(input.deadline);
  const now = Date.now();

  const localItem: ProjectItem = {
    id,
    userId: uid,
    title: cleanTitle,
    description: cleanDesc,
    kind: input.kind,
    status: input.status,
    deadline: cleanDeadline,
    createdAtMs: now,
    updatedAtMs: now,
  };

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    projects: [localItem, ...curr.projects],
  }));
  emitWorkspaceSnapshot(ws);

  const rawPayload = {
    userId: uid,
    title: cleanTitle,
    description: cleanDesc,
    kind: input.kind,
    status: input.status,
    deadline: cleanDeadline,
  };
  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'createProject',
    docId: id,
    payload: rawPayload,
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return id;

  try {
    await runWithSoftTimeout(
      setDoc(doc(db, colName, uid, 'projects', id), {
        ...rawPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await removeOutboxOp(uid, op.id);
    return id;
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return id;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProject(
  uid: string,
  projectId: string,
  input: {
    title: string;
    description: string;
    kind: ProjectKind;
    status: IdeaStatus;
    deadline?: string;
  }
): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/projects/${projectId}`;
  const cleanTitle = input.title.trim().slice(0, 160);
  if (!cleanTitle) throw new Error('Judul proyek wajib diisi.');
  const cleanDesc = input.description.trim().slice(0, 2000);
  const cleanDeadline = normalizeDeadline(input.deadline);
  const now = Date.now();

  const rawPayload = {
    title: cleanTitle,
    description: cleanDesc,
    kind: input.kind,
    status: input.status,
    deadline: cleanDeadline,
  };

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    projects: curr.projects.map((item) =>
      item.id === projectId ? { ...item, ...rawPayload, updatedAtMs: now } : item
    ),
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'updateProject',
    docId: projectId,
    payload: rawPayload,
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    await runWithSoftTimeout(
      updateDoc(doc(db, colName, uid, 'projects', projectId), {
        ...rawPayload,
        updatedAt: serverTimestamp(),
      })
    );
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProjectAndDetachChapters(
  uid: string,
  projectId: string,
  chapterIds: string[]
): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/projects/${projectId}`;
  const now = Date.now();
  const chapterSet = new Set(chapterIds);

  const ws = await updateLocalWorkspace(uid, (curr) => {
    const nextChars = { ...curr.charactersByProject };
    delete nextChars[projectId];
    const nextArcs = { ...curr.storyArcsByProject };
    delete nextArcs[projectId];
    return {
      ...curr,
      projects: curr.projects.filter((p) => p.id !== projectId),
      writings: curr.writings.map((w) =>
        chapterSet.has(w.id) ? { ...w, projectId: '', chapterOrder: 0, updatedAtMs: now } : w
      ),
      charactersByProject: nextChars,
      storyArcsByProject: nextArcs,
    };
  });
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'deleteProject',
    docId: projectId,
    payload: { chapterIds },
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    await runWithSoftTimeout(executeDeleteProjectRemote(uid, projectId, chapterIds), 8000);
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function executeDeleteProjectRemote(
  uid: string,
  projectId: string,
  chapterIds: string[]
): Promise<void> {
  const colName = rootCol(uid);
  const [charsSnap, arcsSnap] = await Promise.all([
    getDocs(
      query(
        collection(db, colName, uid, 'projects', projectId, 'characters'),
        where('userId', '==', uid),
        limit(200)
      )
    ),
    getDocs(
      query(
        collection(db, colName, uid, 'projects', projectId, 'storyArcs'),
        where('userId', '==', uid),
        limit(200)
      )
    ),
  ]);

  const batch = writeBatch(db);
  charsSnap.docs.forEach((charDoc) => batch.delete(charDoc.ref));
  arcsSnap.docs.forEach((arcDoc) => batch.delete(arcDoc.ref));
  chapterIds.forEach((chapterId) => {
    batch.update(doc(db, colName, uid, 'writings', chapterId), {
      projectId: '',
      chapterOrder: 0,
      updatedAt: serverTimestamp(),
    });
  });
  batch.delete(doc(db, colName, uid, 'projects', projectId));
  await batch.commit();
}

// ---------- KARTU KARAKTER (STORY BIBLE PER PROYEK) ----------

function sanitizeCharacterImage(url?: string): string {
  const trimmed = (url || '').trim();
  return isValidCharacterDataUrl(trimmed) ? trimmed : '';
}

export function subscribeProjectCharacters(
  uid: string,
  projectId: string,
  onData: (characters: CharacterCard[]) => void
): Unsubscribe {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/projects/${projectId}/characters`;

  const sortChars = (items: CharacterCard[]) =>
    [...items].sort((a, b) => a.name.localeCompare(b.name, 'id-ID'));

  const unsubLocal = subscribeLocalWorkspace(uid, (ws) => {
    onData(sortChars(ws.charactersByProject[projectId] || []));
  });

  if (!hasActiveCloudAuth(uid)) {
    return unsubLocal;
  }

  const q = query(
    collection(db, colName, uid, 'projects', projectId, 'characters'),
    where('userId', '==', uid),
    limit(150)
  );
  const unsubRemote = onSnapshot(
    q,
    (snapshot) => {
      const items: CharacterCard[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId || uid),
          projectId: String(data.projectId || projectId),
          name: String(data.name || ''),
          role: String(data.role || ''),
          personality: String(data.personality || ''),
          consistencyNotes: String(data.consistencyNotes || ''),
          imageDataUrl: typeof data.imageDataUrl === 'string' ? data.imageDataUrl : '',
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });

      const fromCache = snapshot.metadata.fromCache;
      void loadOutbox(uid)
        .then((outbox) =>
          updateLocalWorkspace(uid, (ws) => ({
            ...ws,
            charactersByProject: {
              ...ws.charactersByProject,
              [projectId]: sortChars(
                mergeRemoteWithOutbox(
                  outbox,
                  items,
                  ws.charactersByProject[projectId] || [],
                  'Character',
                  fromCache
                )
              ),
            },
          }))
        )
        .then((ws) => onData(ws.charactersByProject[projectId] || []));
    },
    (error) => {
      if (isNetworkOrOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  return () => {
    unsubLocal();
    unsubRemote();
  };
}

export async function createCharacterCard(
  uid: string,
  projectId: string,
  input: {
    name: string;
    role: string;
    personality: string;
    consistencyNotes: string;
    imageDataUrl?: string;
  }
): Promise<string> {
  const id = makeDocId('kar');
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/projects/${projectId}/characters/${id}`;
  const cleanName = input.name.trim().slice(0, 100);
  if (!cleanName) throw new Error('Nama karakter wajib diisi.');

  const now = Date.now();
  const rawPayload = {
    userId: uid,
    projectId,
    name: cleanName,
    role: input.role.trim().slice(0, 80),
    personality: input.personality.trim().slice(0, 2000),
    consistencyNotes: input.consistencyNotes.trim().slice(0, 3000),
    imageDataUrl: sanitizeCharacterImage(input.imageDataUrl),
  };

  const localItem: CharacterCard = {
    id,
    ...rawPayload,
    createdAtMs: now,
    updatedAtMs: now,
  };

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    charactersByProject: {
      ...curr.charactersByProject,
      [projectId]: [...(curr.charactersByProject[projectId] || []), localItem],
    },
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'createCharacter',
    docId: id,
    parentId: projectId,
    payload: rawPayload,
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return id;

  try {
    await runWithSoftTimeout(
      setDoc(doc(db, colName, uid, 'projects', projectId, 'characters', id), {
        ...rawPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await removeOutboxOp(uid, op.id);
    return id;
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return id;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCharacterCard(
  uid: string,
  projectId: string,
  characterId: string,
  input: {
    name: string;
    role: string;
    personality: string;
    consistencyNotes: string;
    imageDataUrl?: string;
  }
): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/projects/${projectId}/characters/${characterId}`;
  const cleanName = input.name.trim().slice(0, 100);
  if (!cleanName) throw new Error('Nama karakter wajib diisi.');

  const rawPayload: Record<string, unknown> = {
    name: cleanName,
    role: input.role.trim().slice(0, 80),
    personality: input.personality.trim().slice(0, 2000),
    consistencyNotes: input.consistencyNotes.trim().slice(0, 3000),
  };

  if (input.imageDataUrl !== undefined) {
    rawPayload.imageDataUrl = sanitizeCharacterImage(input.imageDataUrl);
  }

  const now = Date.now();
  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    charactersByProject: {
      ...curr.charactersByProject,
      [projectId]: (curr.charactersByProject[projectId] || []).map((c) =>
        c.id === characterId ? { ...c, ...(rawPayload as Partial<CharacterCard>), updatedAtMs: now } : c
      ),
    },
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'updateCharacter',
    docId: characterId,
    parentId: projectId,
    payload: rawPayload,
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    await runWithSoftTimeout(
      updateDoc(doc(db, colName, uid, 'projects', projectId, 'characters', characterId), {
        ...rawPayload,
        updatedAt: serverTimestamp(),
      })
    );
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCharacterCard(
  uid: string,
  projectId: string,
  characterId: string
): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/projects/${projectId}/characters/${characterId}`;

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    charactersByProject: {
      ...curr.charactersByProject,
      [projectId]: (curr.charactersByProject[projectId] || []).filter((c) => c.id !== characterId),
    },
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'deleteCharacter',
    docId: characterId,
    parentId: projectId,
    createdAtMs: Date.now(),
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    await runWithSoftTimeout(
      deleteDoc(doc(db, colName, uid, 'projects', projectId, 'characters', characterId))
    );
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- ALUR CERITA (STORY ARC PER PROYEK) ----------

export function subscribeProjectStoryArcs(
  uid: string,
  projectId: string,
  onData: (arcs: StoryArcBeat[]) => void
): Unsubscribe {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/projects/${projectId}/storyArcs`;

  const sortArcs = (items: StoryArcBeat[]) =>
    [...items].sort((a, b) =>
      a.order !== b.order ? a.order - b.order : a.createdAtMs - b.createdAtMs
    );

  const unsubLocal = subscribeLocalWorkspace(uid, (ws) => {
    onData(sortArcs(ws.storyArcsByProject[projectId] || []));
  });

  if (!hasActiveCloudAuth(uid)) {
    return unsubLocal;
  }

  const q = query(
    collection(db, colName, uid, 'projects', projectId, 'storyArcs'),
    where('userId', '==', uid),
    limit(150)
  );
  const unsubRemote = onSnapshot(
    q,
    (snapshot) => {
      const items: StoryArcBeat[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId || uid),
          projectId: String(data.projectId || projectId),
          title: String(data.title || ''),
          stage: String(data.stage || ''),
          summary: String(data.summary || ''),
          linkedChapterId: String(data.linkedChapterId || ''),
          linkedChapterNote: String(data.linkedChapterNote || ''),
          order: typeof data.order === 'number' ? data.order : 0,
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });

      const fromCache = snapshot.metadata.fromCache;
      void loadOutbox(uid)
        .then((outbox) =>
          updateLocalWorkspace(uid, (ws) => ({
            ...ws,
            storyArcsByProject: {
              ...ws.storyArcsByProject,
              [projectId]: sortArcs(
                mergeRemoteWithOutbox(
                  outbox,
                  items,
                  ws.storyArcsByProject[projectId] || [],
                  'StoryArc',
                  fromCache
                )
              ),
            },
          }))
        )
        .then((ws) => onData(ws.storyArcsByProject[projectId] || []));
    },
    (error) => {
      if (isNetworkOrOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  return () => {
    unsubLocal();
    unsubRemote();
  };
}

export async function createStoryArcBeat(
  uid: string,
  projectId: string,
  input: {
    title: string;
    stage: string;
    summary: string;
    linkedChapterId?: string;
    linkedChapterNote?: string;
    order: number;
  }
): Promise<string> {
  const id = makeDocId('alr');
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/projects/${projectId}/storyArcs/${id}`;
  const cleanTitle = input.title.trim().slice(0, 160);
  if (!cleanTitle) throw new Error('Judul tahap alur cerita wajib diisi.');

  const now = Date.now();
  const rawPayload = {
    userId: uid,
    projectId,
    title: cleanTitle,
    stage: input.stage.trim().slice(0, 80),
    summary: input.summary.trim().slice(0, 5000),
    linkedChapterId: (input.linkedChapterId || '').trim().slice(0, 128),
    linkedChapterNote: (input.linkedChapterNote || '').trim().slice(0, 240),
    order: Math.max(0, Math.min(10000, Math.floor(input.order))),
  };

  const localItem: StoryArcBeat = {
    id,
    ...rawPayload,
    createdAtMs: now,
    updatedAtMs: now,
  };

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    storyArcsByProject: {
      ...curr.storyArcsByProject,
      [projectId]: [...(curr.storyArcsByProject[projectId] || []), localItem],
    },
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'createStoryArc',
    docId: id,
    parentId: projectId,
    payload: rawPayload,
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return id;

  try {
    await runWithSoftTimeout(
      setDoc(doc(db, colName, uid, 'projects', projectId, 'storyArcs', id), {
        ...rawPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await removeOutboxOp(uid, op.id);
    return id;
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return id;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStoryArcBeat(
  uid: string,
  projectId: string,
  arcId: string,
  input: {
    title: string;
    stage: string;
    summary: string;
    linkedChapterId?: string;
    linkedChapterNote?: string;
  }
): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/projects/${projectId}/storyArcs/${arcId}`;
  const cleanTitle = input.title.trim().slice(0, 160);
  if (!cleanTitle) throw new Error('Judul tahap alur cerita wajib diisi.');

  const rawPayload = {
    title: cleanTitle,
    stage: input.stage.trim().slice(0, 80),
    summary: input.summary.trim().slice(0, 5000),
    linkedChapterId: (input.linkedChapterId || '').trim().slice(0, 128),
    linkedChapterNote: (input.linkedChapterNote || '').trim().slice(0, 240),
  };
  const now = Date.now();

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    storyArcsByProject: {
      ...curr.storyArcsByProject,
      [projectId]: (curr.storyArcsByProject[projectId] || []).map((a) =>
        a.id === arcId ? { ...a, ...rawPayload, updatedAtMs: now } : a
      ),
    },
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'updateStoryArc',
    docId: arcId,
    parentId: projectId,
    payload: rawPayload,
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    await runWithSoftTimeout(
      updateDoc(doc(db, colName, uid, 'projects', projectId, 'storyArcs', arcId), {
        ...rawPayload,
        updatedAt: serverTimestamp(),
      })
    );
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reorderProjectStoryArcs(
  uid: string,
  projectId: string,
  orderedArcIds: string[]
): Promise<void> {
  if (orderedArcIds.length === 0) return;
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/projects/${projectId}/storyArcs`;
  const now = Date.now();
  const orderMap = new Map<string, number>();
  orderedArcIds.forEach((id, idx) => orderMap.set(id, idx + 1));

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    storyArcsByProject: {
      ...curr.storyArcsByProject,
      [projectId]: (curr.storyArcsByProject[projectId] || []).map((a) =>
        orderMap.has(a.id) ? { ...a, order: orderMap.get(a.id) || 1, updatedAtMs: now } : a
      ),
    },
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'reorderStoryArcs',
    docId: projectId,
    parentId: projectId,
    payload: { orderedIds: orderedArcIds },
    createdAtMs: now,
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    const batch = writeBatch(db);
    orderedArcIds.forEach((arcId, index) => {
      batch.update(doc(db, colName, uid, 'projects', projectId, 'storyArcs', arcId), {
        order: index + 1,
        updatedAt: serverTimestamp(),
      });
    });
    await runWithSoftTimeout(batch.commit());
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStoryArcBeat(
  uid: string,
  projectId: string,
  arcId: string
): Promise<void> {
  const colName = rootCol(uid);
  const path = `${colName}/${uid}/projects/${projectId}/storyArcs/${arcId}`;

  const ws = await updateLocalWorkspace(uid, (curr) => ({
    ...curr,
    storyArcsByProject: {
      ...curr.storyArcsByProject,
      [projectId]: (curr.storyArcsByProject[projectId] || []).filter((a) => a.id !== arcId),
    },
  }));
  emitWorkspaceSnapshot(ws);

  const op: OutboxOperation = {
    id: makeOpId(),
    uid,
    type: 'deleteStoryArc',
    docId: arcId,
    parentId: projectId,
    createdAtMs: Date.now(),
  };
  await enqueueSyncableOp(op);

  if (!canSyncCloud(uid)) return;

  try {
    await runWithSoftTimeout(
      deleteDoc(doc(db, colName, uid, 'projects', projectId, 'storyArcs', arcId))
    );
    await removeOutboxOp(uid, op.id);
  } catch (error) {
    if (isNetworkOrOfflineError(error)) {
      notifySyncListeners(uid, (await loadOutbox(uid)).length);
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- BAGIKAN LINK (SALINAN BACA-SAJA EKSPLISIT) ----------

function generateSecureShareId(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(24);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < bytes.length; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `shr_${suffix}`;
}

function mapSharedLinkDoc(id: string, data: Record<string, unknown>): SharedLink {
  const chapters: SharedChapterSnapshot[] = Array.isArray(data.chapters)
    ? data.chapters
        .filter((ch): ch is Record<string, unknown> => Boolean(ch && typeof ch === 'object'))
        .slice(0, 80)
        .map((ch, idx) => ({
          orderLabel: typeof ch.orderLabel === 'string' ? ch.orderLabel : `Bab ${idx + 1}`,
          title: typeof ch.title === 'string' ? ch.title : `Bab ${idx + 1}`,
          content: typeof ch.content === 'string' ? ch.content : '',
          editorFont: normalizeEditorFont(ch.editorFont, 'sans'),
          editorFontSize: normalizeEditorFontSize(ch.editorFontSize, 16),
        }))
    : [];

  return {
    id,
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    targetType: data.targetType === 'project' ? 'project' : 'writing',
    targetId: typeof data.targetId === 'string' ? data.targetId : '',
    title: typeof data.title === 'string' ? data.title : 'Tanpa Judul',
    subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
    authorName: typeof data.authorName === 'string' ? data.authorName : '',
    content: typeof data.content === 'string' ? data.content : '',
    editorFont: normalizeEditorFont(data.editorFont, 'sans'),
    editorFontSize: normalizeEditorFontSize(data.editorFontSize, 16),
    chapters,
    active: Boolean(data.active),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

export function subscribeOwnerSharedLinks(
  uid: string,
  onData: (links: SharedLink[]) => void
): Unsubscribe {
  rootCol(uid);
  if (!hasActiveCloudAuth(uid)) {
    onData([]);
    return () => undefined;
  }

  const path = 'sharedLinks';
  const q = query(
    collection(db, 'sharedLinks'),
    where('ownerId', '==', uid),
    limit(150)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => mapSharedLinkDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(items);
    },
    (error) => {
      if (isNetworkOrOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export type SharedLinkFetchResult =
  | { status: 'ok'; data: SharedLink }
  | { status: 'unavailable' }
  | { status: 'network-error' };

export async function fetchSharedLinkResult(shareId: string): Promise<SharedLinkFetchResult> {
  const cleanId = shareId.trim();
  if (!cleanId || cleanId.length < 16 || !/^[a-zA-Z0-9_-]+$/.test(cleanId)) {
    return { status: 'unavailable' };
  }
  try {
    const snap = await getDoc(doc(db, 'sharedLinks', cleanId));
    if (!snap.exists()) return { status: 'unavailable' };
    const mapped = mapSharedLinkDoc(snap.id, snap.data() as Record<string, unknown>);
    return mapped.active ? { status: 'ok', data: mapped } : { status: 'unavailable' };
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code === 'unavailable' || code === 'deadline-exceeded') {
      return { status: 'network-error' };
    }
    return { status: 'unavailable' };
  }
}

export async function getSharedLinkById(shareId: string): Promise<SharedLink | null> {
  const res = await fetchSharedLinkResult(shareId);
  return res.status === 'ok' ? res.data : null;
}

export async function upsertSharedLink(
  uid: string,
  input: {
    targetType: ShareTargetType;
    targetId: string;
    title: string;
    subtitle: string;
    authorName: string;
    content: string;
    editorFont?: EditorFontKey;
    editorFontSize?: EditorFontSize;
    chapters?: SharedChapterSnapshot[];
    active?: boolean;
  },
  existingShareId?: string
): Promise<string> {
  if (!isOnlineNow()) {
    throw new Error('Perlu koneksi internet untuk membuat atau memperbarui tautan bagikan.');
  }
  if (!hasActiveCloudAuth(uid)) {
    throw new Error('Sambungkan akun Google terlebih dahulu untuk membuat atau memperbarui tautan bagikan.');
  }

  const shareId = existingShareId || generateSecureShareId();
  const path = `sharedLinks/${shareId}`;
  const cleanTitle = (input.title.trim() || 'Draf Tanpa Judul').slice(0, 200);
  const cleanSubtitle = input.subtitle.trim().slice(0, 200);
  const cleanAuthor = input.authorName.trim().slice(0, 120);
  const cleanContent = input.content.slice(0, 200000);
  const cleanFont = normalizeEditorFont(input.editorFont, 'sans');
  const cleanFontSize = normalizeEditorFontSize(input.editorFontSize, 16);

  let totalChapterChars = 0;
  const maxTotalChars = 700000;
  const cleanChapters: SharedChapterSnapshot[] = (input.chapters || [])
    .slice(0, 80)
    .map((ch, idx) => {
      const remaining = Math.max(0, maxTotalChars - totalChapterChars);
      const boundedContent = ch.content.slice(0, Math.min(200000, remaining));
      totalChapterChars += boundedContent.length;
      return {
        orderLabel: (ch.orderLabel.trim() || `Bab ${idx + 1}`).slice(0, 40),
        title: (ch.title.trim() || `Bab ${idx + 1}`).slice(0, 200),
        content: boundedContent,
        editorFont: normalizeEditorFont(ch.editorFont, 'sans'),
        editorFontSize: normalizeEditorFontSize(ch.editorFontSize, 16),
      };
    });

  rootCol(uid);

  try {
    if (existingShareId) {
      await updateDoc(doc(db, 'sharedLinks', shareId), {
        title: cleanTitle,
        subtitle: cleanSubtitle,
        authorName: cleanAuthor,
        content: cleanContent,
        editorFont: cleanFont,
        editorFontSize: cleanFontSize,
        chapters: cleanChapters,
        active: input.active ?? true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'sharedLinks', shareId), {
        ownerId: uid,
        targetType: input.targetType,
        targetId: input.targetId.slice(0, 128),
        title: cleanTitle,
        subtitle: cleanSubtitle,
        authorName: cleanAuthor,
        content: cleanContent,
        editorFont: cleanFont,
        editorFontSize: cleanFontSize,
        chapters: cleanChapters,
        active: input.active ?? true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return shareId;
  } catch (error) {
    handleFirestoreError(error, existingShareId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function toggleSharedLinkActive(
  shareId: string,
  active: boolean,
  _ownerUid?: string
): Promise<void> {
  if (!isOnlineNow()) {
    throw new Error('Perlu koneksi internet untuk mengubah status tautan bagikan.');
  }
  const path = `sharedLinks/${shareId}`;

  try {
    await updateDoc(doc(db, 'sharedLinks', shareId), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSharedLink(shareId: string, _ownerUid?: string): Promise<void> {
  if (!isOnlineNow()) {
    throw new Error('Perlu koneksi internet untuk mencabut tautan bagikan.');
  }
  const path = `sharedLinks/${shareId}`;
  try {
    await deleteDoc(doc(db, 'sharedLinks', shareId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- MASUKAN PEMBACA PADA TAUTAN BAGIKAN ----------

function mapReaderFeedbackDoc(
  shareId: string,
  id: string,
  data: Record<string, unknown>,
  storageSource: 'owner' | 'shared' = 'shared'
): ReaderFeedbackItem {
  return {
    id,
    shareId: typeof data.shareId === 'string' ? data.shareId : shareId,
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    targetType: data.targetType === 'project' ? 'project' : 'writing',
    targetId: typeof data.targetId === 'string' ? data.targetId : '',
    chapterLabel: typeof data.chapterLabel === 'string' ? data.chapterLabel : '',
    readerName: typeof data.readerName === 'string' ? data.readerName : '',
    comment: typeof data.comment === 'string' ? data.comment : '',
    isRead: Boolean(data.isRead),
    createdAtMs: tsToMs(data.createdAt),
    storageSource,
  };
}

export async function submitSharedLinkFeedback(input: {
  shareId: string;
  ownerId: string;
  targetType: ShareTargetType;
  targetId: string;
  chapterLabel?: string;
  readerName?: string;
  comment: string;
}): Promise<string> {
  const cleanComment = input.comment.trim().slice(0, 1500);
  if (cleanComment.length < 3) {
    throw new Error('Tuliskan masukan minimal 3 karakter sebelum mengirim.');
  }
  const cleanShareId = input.shareId.trim();
  const cleanOwnerId = input.ownerId.trim().slice(0, 128);
  const cleanTargetId = input.targetId.trim().slice(0, 128);
  if (
    !cleanShareId ||
    cleanShareId.length < 16 ||
    !/^[a-zA-Z0-9_-]+$/.test(cleanShareId) ||
    !cleanOwnerId ||
    !/^[a-zA-Z0-9_-]+$/.test(cleanOwnerId) ||
    !cleanTargetId ||
    !/^[a-zA-Z0-9_-]+$/.test(cleanTargetId)
  ) {
    throw new Error('Tautan bacaan tidak valid.');
  }

  const feedbackId = makeDocId('rfb');
  const path = `users/${cleanOwnerId}/readerFeedback/${feedbackId}`;
  const targetRef = doc(db, 'users', cleanOwnerId, 'readerFeedback', feedbackId);

  try {
    await setDoc(targetRef, {
      shareId: cleanShareId,
      ownerId: cleanOwnerId,
      targetType: input.targetType === 'project' ? 'project' : 'writing',
      targetId: cleanTargetId,
      chapterLabel: (input.chapterLabel || '').trim().slice(0, 120),
      readerName: (input.readerName || '').trim().slice(0, 80),
      comment: cleanComment,
      isRead: false,
      createdAt: serverTimestamp(),
    });
    return feedbackId;
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    if (code === 'permission-denied') {
      throw new Error(
        'Masukan belum dapat dikirim. Pastikan tautan bacaan masih aktif oleh penulis.'
      );
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeOwnerReaderFeedback(
  uid: string,
  onData: (items: ReaderFeedbackItem[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const colName = rootCol(uid);
  if (!hasActiveCloudAuth(uid)) {
    onData([]);
    return () => undefined;
  }
  const path = `${colName}/${uid}/readerFeedback`;
  const q = query(
    collection(db, colName, uid, 'readerFeedback'),
    where('ownerId', '==', uid),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return mapReaderFeedbackDoc(String(data.shareId || ''), d.id, data, 'owner');
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      if (isNetworkOrOfflineError(error)) return;
      if (onError) {
        onError(error);
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeSharedLinksFeedback(
  uid: string,
  shareIds: string[],
  onData: (items: ReaderFeedbackItem[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const uniqueIds = Array.from(new Set(shareIds.filter((id) => Boolean(id && id.trim()))));
  if (uniqueIds.length === 0) {
    onData([]);
    return () => undefined;
  }

  rootCol(uid);
  if (!hasActiveCloudAuth(uid)) {
    onData([]);
    return () => undefined;
  }
  const byShare = new Map<string, ReaderFeedbackItem[]>();
  const emitMerged = () => {
    const merged: ReaderFeedbackItem[] = [];
    byShare.forEach((arr) => merged.push(...arr));
    merged.sort((a, b) => b.createdAtMs - a.createdAtMs);
    onData(merged);
  };

  const unsubs = uniqueIds.map((shareId) => {
    const q = query(
      collection(db, 'sharedLinks', shareId, 'feedback'),
      where('ownerId', '==', uid),
      limit(100)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) =>
          mapReaderFeedbackDoc(shareId, d.id, d.data() as Record<string, unknown>, 'shared')
        );
        byShare.set(shareId, list);
        emitMerged();
      },
      (error) => {
        if (isNetworkOrOfflineError(error)) return;
        if (onError) {
          onError(error);
          return;
        }
        console.error('Gagal memuat masukan pembaca:', error);
      }
    );
  });

  return () => {
    unsubs.forEach((unsub) => unsub());
  };
}

export async function markReaderFeedbackRead(
  shareId: string,
  feedbackId: string,
  isRead: boolean,
  ownerId?: string,
  storageSource?: 'owner' | 'shared'
): Promise<void> {
  const useOwnerStore = storageSource === 'owner' && Boolean(ownerId);
  const path = useOwnerStore
    ? `users/${ownerId}/readerFeedback/${feedbackId}`
    : `sharedLinks/${shareId}/feedback/${feedbackId}`;
  const ref = useOwnerStore
    ? doc(db, 'users', ownerId as string, 'readerFeedback', feedbackId)
    : doc(db, 'sharedLinks', shareId, 'feedback', feedbackId);
  try {
    await updateDoc(ref, {
      isRead: Boolean(isRead),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReaderFeedback(
  shareId: string,
  feedbackId: string,
  ownerId?: string,
  storageSource?: 'owner' | 'shared'
): Promise<void> {
  const useOwnerStore = storageSource === 'owner' && Boolean(ownerId);
  const path = useOwnerStore
    ? `users/${ownerId}/readerFeedback/${feedbackId}`
    : `sharedLinks/${shareId}/feedback/${feedbackId}`;
  const ref = useOwnerStore
    ? doc(db, 'users', ownerId as string, 'readerFeedback', feedbackId)
    : doc(db, 'sharedLinks', shareId, 'feedback', feedbackId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==========================================
// Masukan & Pertanyaan Pengguna (Developer-only read/manage)
// ==========================================

function normalizeFeedbackKind(value: unknown): FeedbackKind {
  return value === 'pertanyaan' ? 'pertanyaan' : 'masukan';
}

function normalizeFeedbackStatus(value: unknown): FeedbackStatus {
  if (value === 'dibaca' || value === 'ditindaklanjuti') return value;
  return 'baru';
}

function normalizeAppTab(value: unknown): AppTab {
  if (
    value === 'beranda' ||
    value === 'bank-ide' ||
    value === 'tulisanku' ||
    value === 'jurnal' ||
    value === 'template'
  ) {
    return value;
  }
  return 'beranda';
}

function normalizeThemeMode(value: unknown): ThemeMode {
  return value === 'dark' ? 'dark' : 'light';
}

function mapAppFeedbackDoc(id: string, data: Record<string, unknown>): AppFeedbackItem {
  const rawRepliedAt = data.repliedAt;
  const repliedAtMs = rawRepliedAt ? normalizeTimestampMs(rawRepliedAt, 0) : 0;
  const replyText = String(data.replyText || '');
  const hasReply = Boolean(replyText.trim());
  const replySeenByUser =
    typeof data.replySeenByUser === 'boolean' ? data.replySeenByUser : !hasReply;
  return {
    id,
    senderUid: String(data.senderUid || ''),
    senderName: String(data.senderName || 'Penulis'),
    senderEmail: String(data.senderEmail || ''),
    kind: normalizeFeedbackKind(data.kind),
    message: String(data.message || ''),
    sourceTab: normalizeAppTab(data.sourceTab),
    themeMode: normalizeThemeMode(data.themeMode),
    status: normalizeFeedbackStatus(data.status),
    developerNote: String(data.developerNote || ''),
    replyText,
    repliedAtMs,
    replySeenByUser,
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

export async function createAppFeedback(
  uid: string,
  input: {
    senderName: string;
    senderEmail: string;
    kind: FeedbackKind;
    message: string;
    sourceTab: AppTab;
    themeMode: ThemeMode;
  }
): Promise<string> {
  if (!isOnlineNow()) {
    throw new Error('Perlu koneksi internet untuk mengirim masukan atau pertanyaan.');
  }
  if (!hasActiveCloudAuth(uid)) {
    throw new Error('Sambungkan akun Google terlebih dahulu untuk mengirim masukan.');
  }
  const cleanMessage = input.message.trim().slice(0, 2000);
  if (cleanMessage.length < 3) {
    throw new Error('Pesan masukan atau pertanyaan minimal 3 karakter.');
  }

  rootCol(uid);
  const feedbackId = makeDocId('fb');
  const path = `appFeedback/${feedbackId}`;
  const cleanName = (input.senderName.trim() || 'Penulis').slice(0, 120);
  const cleanEmail = input.senderEmail.trim().slice(0, 160);

  try {
    await setDoc(doc(db, 'appFeedback', feedbackId), {
      senderUid: uid,
      senderName: cleanName,
      senderEmail: cleanEmail,
      kind: normalizeFeedbackKind(input.kind),
      message: cleanMessage,
      sourceTab: normalizeAppTab(input.sourceTab),
      themeMode: normalizeThemeMode(input.themeMode),
      status: 'baru',
      developerNote: '',
      replyText: '',
      repliedAt: null,
      replySeenByUser: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return feedbackId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeAppFeedback(
  onData: (items: AppFeedbackItem[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const path = 'appFeedback';
  const q = query(collection(db, 'appFeedback'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => mapAppFeedbackDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs || b.updatedAtMs - a.updatedAtMs);
      onData(items);
    },
    (error) => {
      if (isNetworkOrOfflineError(error)) return;
      if (onError) {
        onError(error);
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserAppFeedback(
  uid: string,
  onData: (items: AppFeedbackItem[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  rootCol(uid);
  const path = `appFeedback(senderUid=${uid})`;
  const q = query(
    collection(db, 'appFeedback'),
    where('senderUid', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => mapAppFeedbackDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs || b.updatedAtMs - a.updatedAtMs);
      onData(items);
    },
    (error) => {
      if (isNetworkOrOfflineError(error)) return;
      if (onError) {
        onError(error);
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function updateAppFeedbackReview(
  feedbackId: string,
  input: {
    status: FeedbackStatus;
    developerNote: string;
  }
): Promise<void> {
  const path = `appFeedback/${feedbackId}`;
  try {
    await updateDoc(doc(db, 'appFeedback', feedbackId), {
      status: normalizeFeedbackStatus(input.status),
      developerNote: input.developerNote.trim().slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function replyAppFeedback(
  feedbackId: string,
  input: {
    replyText: string;
    currentStatus: FeedbackStatus;
  }
): Promise<void> {
  const cleanReply = input.replyText.trim().slice(0, 2000);
  if (!cleanReply) {
    throw new Error('Isi balasan tidak boleh kosong.');
  }
  const path = `appFeedback/${feedbackId}`;
  const nextStatus: FeedbackStatus =
    input.currentStatus === 'baru' ? 'ditindaklanjuti' : input.currentStatus;
  try {
    await updateDoc(doc(db, 'appFeedback', feedbackId), {
      replyText: cleanReply,
      repliedAt: serverTimestamp(),
      replySeenByUser: false,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAppFeedbackReply(feedbackId: string): Promise<void> {
  const path = `appFeedback/${feedbackId}`;
  try {
    await updateDoc(doc(db, 'appFeedback', feedbackId), {
      replyText: '',
      repliedAt: null,
      replySeenByUser: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAppFeedbackReplySeen(
  feedbackId: string,
  seen = true
): Promise<void> {
  const path = `appFeedback/${feedbackId}`;
  try {
    await updateDoc(doc(db, 'appFeedback', feedbackId), {
      replySeenByUser: Boolean(seen),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAppFeedback(feedbackId: string): Promise<void> {
  const path = `appFeedback/${feedbackId}`;
  try {
    await deleteDoc(doc(db, 'appFeedback', feedbackId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==========================================
// Outbox Auto-Sync Engine (Offline -> Cloud)
// ==========================================

const activeFlushLocks = new Map<string, Promise<void>>();

async function executeOutboxOp(op: OutboxOperation): Promise<void> {
  const colName = rootCol(op.uid);

  switch (op.type) {
    case 'upsertProfile': {
      const ref = doc(db, colName, op.uid);
      const existing = await getDoc(ref);
      const { createIfMissing: _ignore, ...profileUpdates } = op.payload;
      if (existing.exists()) {
        const updatePayload = buildProfileUpdatePayload(profileUpdates);
        if (Object.keys(updatePayload).length > 1) {
          await updateDoc(ref, updatePayload);
        }
      } else {
        const ws = await getOrLoadWorkspace(op.uid);
        const profile = ws.profile || applyProfilePatch(null, op.uid, profileUpdates);
        await setDoc(ref, {
          uid: op.uid,
          displayName: profile.displayName.slice(0, 120),
          aiConsent: profile.aiConsent,
          theme: profile.theme,
          ...(profile.writingIntention ? { writingIntention: profile.writingIntention.slice(0, 300) } : {}),
          ...(profile.yearlyGoal ? { yearlyGoal: profile.yearlyGoal } : {}),
          ...(profile.monthlyGoal ? { monthlyGoal: profile.monthlyGoal } : {}),
          ...(profile.dailyChecklist ? { dailyChecklist: profile.dailyChecklist } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return;
    }
    case 'createWriting': {
      await setDoc(doc(db, colName, op.uid, 'writings', op.docId), {
        ...op.payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    case 'updateWriting': {
      const ref = doc(db, colName, op.uid, 'writings', op.docId);
      await updateDoc(ref, {
        ...op.payload,
        updatedAt: serverTimestamp(),
      });
      return;
    }
    case 'deleteWriting': {
      await deleteDoc(doc(db, colName, op.uid, 'writings', op.docId));
      return;
    }
    case 'reorderChapters': {
      const batch = writeBatch(db);
      op.payload.orderedIds.forEach((id, idx) => {
        batch.update(doc(db, colName, op.uid, 'writings', id), {
          chapterOrder: idx + 1,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      return;
    }
    case 'createIdea': {
      await setDoc(doc(db, colName, op.uid, 'ideas', op.docId), {
        ...op.payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    case 'updateIdea': {
      await updateDoc(doc(db, colName, op.uid, 'ideas', op.docId), {
        ...op.payload,
        updatedAt: serverTimestamp(),
      });
      return;
    }
    case 'deleteIdea': {
      await deleteDoc(doc(db, colName, op.uid, 'ideas', op.docId));
      return;
    }
    case 'createJournal': {
      await setDoc(doc(db, colName, op.uid, 'journals', op.docId), {
        ...op.payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    case 'updateJournal': {
      await updateDoc(doc(db, colName, op.uid, 'journals', op.docId), {
        ...op.payload,
        updatedAt: serverTimestamp(),
      });
      return;
    }
    case 'deleteJournal': {
      await deleteDoc(doc(db, colName, op.uid, 'journals', op.docId));
      return;
    }
    case 'createProject': {
      await setDoc(doc(db, colName, op.uid, 'projects', op.docId), {
        ...op.payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    case 'updateProject': {
      await updateDoc(doc(db, colName, op.uid, 'projects', op.docId), {
        ...op.payload,
        updatedAt: serverTimestamp(),
      });
      return;
    }
    case 'deleteProject': {
      await executeDeleteProjectRemote(op.uid, op.docId, op.payload.chapterIds || []);
      return;
    }
    case 'createCustomTemplate': {
      await setDoc(doc(db, colName, op.uid, 'templates', op.docId), {
        ...op.payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    case 'updateCustomTemplate': {
      await updateDoc(doc(db, colName, op.uid, 'templates', op.docId), {
        ...op.payload,
        updatedAt: serverTimestamp(),
      });
      return;
    }
    case 'deleteCustomTemplate': {
      await deleteDoc(doc(db, colName, op.uid, 'templates', op.docId));
      return;
    }
    case 'recordWritingDay': {
      const ref = doc(db, colName, op.uid, 'writingDays', op.docId);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, { updatedAt: serverTimestamp() });
      } else {
        await setDoc(ref, {
          userId: op.uid,
          dateKey: op.payload.dateKey,
          monthKey: op.payload.monthKey,
          updatedAt: serverTimestamp(),
        });
      }
      return;
    }
    case 'createCharacter': {
      await setDoc(doc(db, colName, op.uid, 'projects', op.parentId, 'characters', op.docId), {
        ...op.payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    case 'updateCharacter': {
      await updateDoc(doc(db, colName, op.uid, 'projects', op.parentId, 'characters', op.docId), {
        ...op.payload,
        updatedAt: serverTimestamp(),
      });
      return;
    }
    case 'deleteCharacter': {
      await deleteDoc(doc(db, colName, op.uid, 'projects', op.parentId, 'characters', op.docId));
      return;
    }
    case 'createStoryArc': {
      await setDoc(doc(db, colName, op.uid, 'projects', op.parentId, 'storyArcs', op.docId), {
        ...op.payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    case 'updateStoryArc': {
      await updateDoc(doc(db, colName, op.uid, 'projects', op.parentId, 'storyArcs', op.docId), {
        ...op.payload,
        updatedAt: serverTimestamp(),
      });
      return;
    }
    case 'deleteStoryArc': {
      await deleteDoc(doc(db, colName, op.uid, 'projects', op.parentId, 'storyArcs', op.docId));
      return;
    }
    case 'reorderStoryArcs': {
      const batch = writeBatch(db);
      op.payload.orderedIds.forEach((arcId, idx) => {
        batch.update(doc(db, colName, op.uid, 'projects', op.parentId, 'storyArcs', arcId), {
          order: idx + 1,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      return;
    }
    case 'createVersion': {
      await setDoc(doc(db, colName, op.uid, 'writings', op.parentId, 'versions', op.docId), {
        ...op.payload,
        createdAt: serverTimestamp(),
      });
      return;
    }
    case 'deleteVersion': {
      await deleteDoc(doc(db, colName, op.uid, 'writings', op.parentId, 'versions', op.docId));
      return;
    }
  }
}

export async function flushPendingOutbox(uid: string): Promise<void> {
  if (!uid || !canSyncCloud(uid)) return;
  const existingLock = activeFlushLocks.get(uid);
  if (existingLock) return existingLock;

  const task = (async () => {
    try {
      const ops = await loadOutbox(uid);
      if (ops.length === 0) {
        notifySyncListeners(uid, 0, 'synced');
        return;
      }
      notifySyncListeners(uid, ops.length, 'syncing');

      let remaining = ops.length;
      for (const op of ops) {
        if (!canSyncCloud(uid)) break;
        try {
          await runWithSoftTimeout(executeOutboxOp(op), 6000);
          const next = await removeOutboxOp(uid, op.id);
          remaining = next.length;
        } catch (err) {
          if (isNetworkOrOfflineError(err)) {
            break;
          }
          const code =
            err && typeof err === 'object' && 'code' in err
              ? String((err as { code?: unknown }).code || '')
              : '';
          // Drop permanently invalid/not-found stale ops so they don't block the queue forever
          if (code === 'not-found' || code === 'invalid-argument') {
            const next = await removeOutboxOp(uid, op.id);
            remaining = next.length;
          } else {
            break;
          }
        }
      }
      notifySyncListeners(uid, remaining);
    } finally {
      activeFlushLocks.delete(uid);
    }
  })();

  activeFlushLocks.set(uid, task);
  return task;
}

export async function initOfflineSyncState(
  uid: string,
  options?: { skipFlush?: boolean }
): Promise<LocalWorkspaceSnapshot> {
  const ws = await getOrLoadWorkspace(uid);
  const ops = await loadOutbox(uid);
  notifySyncListeners(uid, ops.length, hasActiveCloudAuth(uid) ? undefined : 'offline');
  if (!options?.skipFlush && ops.length > 0 && canSyncCloud(uid)) {
    void flushPendingOutbox(uid);
  }
  return ws;
}

export async function migrateLocalDeviceWorkspace(
  fromUid: string,
  toUid: string
): Promise<boolean> {
  if (!fromUid || !toUid || fromUid === toUid || !fromUid.startsWith('local_')) {
    return false;
  }
  const source = await getOrLoadWorkspace(fromUid);
  const hasAnyData =
    source.writings.length > 0 ||
    source.projects.length > 0 ||
    source.ideas.length > 0 ||
    source.journals.length > 0 ||
    source.customTemplates.length > 0 ||
    source.writingDays.length > 0;

  if (!hasAnyData) {
    await clearLocalWorkspace(fromUid);
    return false;
  }

  const migratedProjects = source.projects.map((p) => ({ ...p, userId: toUid }));
  const migratedIdeas = source.ideas.map((i) => ({ ...i, userId: toUid }));
  const migratedWritings = source.writings.map((w) => ({ ...w, userId: toUid }));
  const migratedJournals = source.journals.map((j) => ({ ...j, userId: toUid }));
  const migratedTemplates = source.customTemplates.map((t) => ({ ...t, userId: toUid }));
  const migratedDays = source.writingDays.map((d) => ({ ...d, userId: toUid }));

  const migratedCharsByProject: Record<string, CharacterCard[]> = {};
  Object.entries(source.charactersByProject).forEach(([projectId, list]) => {
    migratedCharsByProject[projectId] = list.map((c) => ({ ...c, userId: toUid }));
  });
  const migratedArcsByProject: Record<string, StoryArcBeat[]> = {};
  Object.entries(source.storyArcsByProject).forEach(([projectId, list]) => {
    migratedArcsByProject[projectId] = list.map((a) => ({ ...a, userId: toUid }));
  });
  const migratedVersionsByWriting: Record<string, WritingVersion[]> = {};
  Object.entries(source.versionsByWriting).forEach(([writingId, list]) => {
    migratedVersionsByWriting[writingId] = list.map((v) => ({ ...v, userId: toUid }));
  });

  const mergedWs = await updateLocalWorkspace(toUid, (curr) => {
    const mergeById = <T extends { id: string }>(existing: T[], incoming: T[]) => {
      const map = new Map<string, T>();
      existing.forEach((item) => map.set(item.id, item));
      incoming.forEach((item) => {
        if (!map.has(item.id)) map.set(item.id, item);
      });
      return Array.from(map.values());
    };

    const nextChars = { ...curr.charactersByProject };
    Object.entries(migratedCharsByProject).forEach(([pid, list]) => {
      nextChars[pid] = mergeById(nextChars[pid] || [], list);
    });
    const nextArcs = { ...curr.storyArcsByProject };
    Object.entries(migratedArcsByProject).forEach(([pid, list]) => {
      nextArcs[pid] = mergeById(nextArcs[pid] || [], list);
    });
    const nextVersions = { ...curr.versionsByWriting };
    Object.entries(migratedVersionsByWriting).forEach(([wid, list]) => {
      nextVersions[wid] = mergeById(nextVersions[wid] || [], list);
    });

    return {
      ...curr,
      projects: mergeById(curr.projects, migratedProjects),
      ideas: mergeById(curr.ideas, migratedIdeas),
      writings: mergeById(curr.writings, migratedWritings),
      journals: mergeById(curr.journals, migratedJournals),
      customTemplates: mergeById(curr.customTemplates, migratedTemplates),
      writingDays: mergeById(curr.writingDays, migratedDays),
      charactersByProject: nextChars,
      storyArcsByProject: nextArcs,
      versionsByWriting: nextVersions,
    };
  });
  emitWorkspaceSnapshot(mergedWs);

  const now = Date.now();
  let seq = 0;
  const nextTs = () => now + seq++;

  for (const p of migratedProjects) {
    await enqueueSyncableOp({
      id: makeOpId(),
      uid: toUid,
      type: 'createProject',
      docId: p.id,
      payload: {
        userId: toUid,
        title: p.title,
        description: p.description,
        kind: p.kind,
        status: p.status,
        deadline: p.deadline || '',
      },
      createdAtMs: nextTs(),
    });
  }
  for (const i of migratedIdeas) {
    await enqueueSyncableOp({
      id: makeOpId(),
      uid: toUid,
      type: 'createIdea',
      docId: i.id,
      payload: {
        userId: toUid,
        title: i.title,
        notes: i.notes,
        dateKey: i.dateKey,
        tags: i.tags,
        genre: i.genre,
        status: i.status,
        sourceJournalId: i.sourceJournalId || '',
      },
      createdAtMs: nextTs(),
    });
  }
  for (const w of migratedWritings) {
    const payload: Record<string, unknown> = {
      userId: toUid,
      title: w.title,
      content: w.content,
      notes: w.notes,
      genre: w.genre,
      status: w.status,
      ideaId: w.ideaId || '',
      templateName: w.templateName || '',
      wordCount: w.wordCount,
      editorFont: w.editorFont || 'sans',
      editorFontSize: w.editorFontSize || 16,
    };
    if (w.projectId) {
      payload.projectId = w.projectId;
      payload.chapterOrder = w.chapterOrder || 1;
    }
    if (w.deadline) {
      payload.deadline = w.deadline;
    }
    await enqueueSyncableOp({
      id: makeOpId(),
      uid: toUid,
      type: 'createWriting',
      docId: w.id,
      payload,
      createdAtMs: nextTs(),
    });
  }
  for (const j of migratedJournals) {
    await enqueueSyncableOp({
      id: makeOpId(),
      uid: toUid,
      type: 'createJournal',
      docId: j.id,
      payload: {
        userId: toUid,
        dateKey: j.dateKey,
        mode: j.mode || 'pertanyaan',
        title: j.title || '',
        freeformContent: j.freeformContent || '',
        mood: j.mood,
        moment: j.moment,
        whyFelt: j.whyFelt,
        followupQuestions: j.followupQuestions,
        followupAnswers: j.followupAnswers,
        sensoryDetails: j.sensoryDetails,
        wantOrFear: j.wantOrFear,
        gratitude: j.gratitude,
        nextScene: j.nextScene,
        usedAi: j.usedAi,
      },
      createdAtMs: nextTs(),
    });
  }
  for (const t of migratedTemplates) {
    await enqueueSyncableOp({
      id: makeOpId(),
      uid: toUid,
      type: 'createCustomTemplate',
      docId: t.id,
      payload: {
        userId: toUid,
        name: t.name,
        genre: t.genre,
        description: t.description,
        fields: t.fields,
      },
      createdAtMs: nextTs(),
    });
  }
  for (const [projectId, chars] of Object.entries(migratedCharsByProject)) {
    for (const c of chars) {
      await enqueueSyncableOp({
        id: makeOpId(),
        uid: toUid,
        type: 'createCharacter',
        docId: c.id,
        parentId: projectId,
        payload: {
          userId: toUid,
          projectId,
          name: c.name,
          role: c.role,
          personality: c.personality,
          consistencyNotes: c.consistencyNotes,
          imageDataUrl: c.imageDataUrl || '',
        },
        createdAtMs: nextTs(),
      });
    }
  }
  for (const [projectId, arcs] of Object.entries(migratedArcsByProject)) {
    for (const a of arcs) {
      await enqueueSyncableOp({
        id: makeOpId(),
        uid: toUid,
        type: 'createStoryArc',
        docId: a.id,
        parentId: projectId,
        payload: {
          userId: toUid,
          projectId,
          title: a.title,
          stage: a.stage,
          summary: a.summary,
          linkedChapterId: a.linkedChapterId || '',
          linkedChapterNote: a.linkedChapterNote || '',
          order: a.order,
        },
        createdAtMs: nextTs(),
      });
    }
  }
  for (const [writingId, versions] of Object.entries(migratedVersionsByWriting)) {
    for (const v of versions) {
      await enqueueSyncableOp({
        id: makeOpId(),
        uid: toUid,
        type: 'createVersion',
        docId: v.id,
        parentId: writingId,
        payload: {
          userId: toUid,
          writingId,
          title: v.title,
          content: v.content,
          notes: v.notes,
          wordCount: v.wordCount,
          label: v.label,
          editorFont: v.editorFont || 'sans',
          editorFontSize: v.editorFontSize || 16,
        },
        createdAtMs: nextTs(),
      });
    }
  }
  for (const d of migratedDays) {
    await enqueueSyncableOp({
      id: makeOpId(),
      uid: toUid,
      type: 'recordWritingDay',
      docId: d.dateKey,
      payload: { dateKey: d.dateKey, monthKey: d.monthKey },
      createdAtMs: nextTs(),
    });
  }

  await clearLocalWorkspace(fromUid);
  return true;
}

