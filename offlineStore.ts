import type {
  CharacterCard,
  CustomTemplate,
  IdeaItem,
  JournalEntry,
  ProjectItem,
  ReaderFeedbackItem,
  SharedLink,
  StoryArcBeat,
  SyncStatus,
  UserProfile,
  WritingDay,
  WritingItem,
  WritingVersion,
} from '../types';

const DB_NAME = 'ruang-cerita-offline-v1';
const DB_VERSION = 1;
const WORKSPACE_STORE = 'workspaces';
const OUTBOX_STORE = 'outbox';
const FALLBACK_PREFIX = 'rc_offline_ws_v1:';
const FALLBACK_OUTBOX_PREFIX = 'rc_offline_outbox_v1:';

export interface LocalWorkspaceSnapshot {
  uid: string;
  profile: UserProfile | null;
  writings: WritingItem[];
  projects: ProjectItem[];
  ideas: IdeaItem[];
  journals: JournalEntry[];
  customTemplates: CustomTemplate[];
  writingDays: WritingDay[];
  sharedLinks: SharedLink[];
  readerFeedback: ReaderFeedbackItem[];
  charactersByProject: Record<string, CharacterCard[]>;
  storyArcsByProject: Record<string, StoryArcBeat[]>;
  versionsByWriting: Record<string, WritingVersion[]>;
  updatedAtMs: number;
}

export type OutboxOperation =
  | {
      id: string;
      uid: string;
      type: 'upsertProfile';
      payload: Partial<UserProfile> & { createIfMissing?: boolean };
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'createWriting' | 'updateWriting';
      docId: string;
      payload: Record<string, unknown>;
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'deleteWriting';
      docId: string;
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'reorderChapters';
      docId: string;
      payload: { orderedIds: string[] };
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'createIdea' | 'updateIdea';
      docId: string;
      payload: Record<string, unknown>;
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'deleteIdea';
      docId: string;
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'createJournal' | 'updateJournal';
      docId: string;
      payload: Record<string, unknown>;
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'deleteJournal';
      docId: string;
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'createProject' | 'updateProject';
      docId: string;
      payload: Record<string, unknown>;
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'deleteProject';
      docId: string;
      payload: { chapterIds: string[] };
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'createCustomTemplate' | 'updateCustomTemplate';
      docId: string;
      payload: Record<string, unknown>;
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'deleteCustomTemplate';
      docId: string;
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'recordWritingDay';
      docId: string;
      payload: { dateKey: string; monthKey: string };
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'createCharacter' | 'updateCharacter';
      docId: string;
      parentId: string;
      payload: Record<string, unknown>;
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'deleteCharacter';
      docId: string;
      parentId: string;
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'createStoryArc' | 'updateStoryArc';
      docId: string;
      parentId: string;
      payload: Record<string, unknown>;
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'deleteStoryArc';
      docId: string;
      parentId: string;
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'reorderStoryArcs';
      docId: string;
      parentId: string;
      payload: { orderedIds: string[] };
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'createVersion';
      docId: string;
      parentId: string;
      payload: Record<string, unknown>;
      createdAtMs: number;
    }
  | {
      id: string;
      uid: string;
      type: 'deleteVersion';
      docId: string;
      parentId: string;
      createdAtMs: number;
    };

export function createEmptyWorkspace(uid: string): LocalWorkspaceSnapshot {
  return {
    uid,
    profile: null,
    writings: [],
    projects: [],
    ideas: [],
    journals: [],
    customTemplates: [],
    writingDays: [],
    sharedLinks: [],
    readerFeedback: [],
    charactersByProject: {},
    storyArcsByProject: {},
    versionsByWriting: {},
    updatedAtMs: Date.now(),
  };
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(WORKSPACE_STORE)) {
          db.createObjectStore(WORKSPACE_STORE, { keyPath: 'uid' });
        }
        if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
          const store = db.createObjectStore(OUTBOX_STORE, { keyPath: 'id' });
          store.createIndex('byUid', 'uid', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function readFallbackWorkspace(uid: string): LocalWorkspaceSnapshot | null {
  try {
    const raw = window.localStorage.getItem(`${FALLBACK_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalWorkspaceSnapshot>;
    return {
      ...createEmptyWorkspace(uid),
      ...parsed,
      uid,
    };
  } catch {
    return null;
  }
}

function writeFallbackWorkspace(snapshot: LocalWorkspaceSnapshot): void {
  try {
    window.localStorage.setItem(`${FALLBACK_PREFIX}${snapshot.uid}`, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export async function loadLocalWorkspace(uid: string): Promise<LocalWorkspaceSnapshot> {
  if (!uid) return createEmptyWorkspace('');
  const idb = await openOfflineDb();
  if (!idb) {
    return readFallbackWorkspace(uid) || createEmptyWorkspace(uid);
  }

  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(WORKSPACE_STORE, 'readonly');
      const req = tx.objectStore(WORKSPACE_STORE).get(uid);
      req.onsuccess = () => {
        const result = req.result as Partial<LocalWorkspaceSnapshot> | undefined;
        if (result) {
          resolve({
            ...createEmptyWorkspace(uid),
            ...result,
            uid,
          });
        } else {
          resolve(readFallbackWorkspace(uid) || createEmptyWorkspace(uid));
        }
      };
      req.onerror = () => resolve(readFallbackWorkspace(uid) || createEmptyWorkspace(uid));
    } catch {
      resolve(readFallbackWorkspace(uid) || createEmptyWorkspace(uid));
    }
  });
}

// In-memory workspace mirror so multiple rapid edits compose atomically
const memoryWorkspaceCache = new Map<string, LocalWorkspaceSnapshot>();

export async function getOrLoadWorkspace(uid: string): Promise<LocalWorkspaceSnapshot> {
  const cached = memoryWorkspaceCache.get(uid);
  if (cached) return cached;
  const loaded = await loadLocalWorkspace(uid);
  memoryWorkspaceCache.set(uid, loaded);
  return loaded;
}

export async function updateLocalWorkspace(
  uid: string,
  updater: (current: LocalWorkspaceSnapshot) => LocalWorkspaceSnapshot
): Promise<LocalWorkspaceSnapshot> {
  const current = await getOrLoadWorkspace(uid);
  const next: LocalWorkspaceSnapshot = {
    ...updater(current),
    uid,
    updatedAtMs: Date.now(),
  };
  memoryWorkspaceCache.set(uid, next);
  writeFallbackWorkspace(next);

  const idb = await openOfflineDb();
  if (idb) {
    await new Promise<void>((resolve) => {
      try {
        const tx = idb.transaction(WORKSPACE_STORE, 'readwrite');
        tx.objectStore(WORKSPACE_STORE).put(next);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  return next;
}

export async function clearLocalWorkspace(uid: string): Promise<void> {
  if (!uid) return;
  memoryWorkspaceCache.delete(uid);
  try {
    window.localStorage.removeItem(`${FALLBACK_PREFIX}${uid}`);
    window.localStorage.removeItem(`${FALLBACK_OUTBOX_PREFIX}${uid}`);
  } catch {
    // Ignore storage errors
  }

  const idb = await openOfflineDb();
  if (!idb) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = idb.transaction([WORKSPACE_STORE, OUTBOX_STORE], 'readwrite');
      tx.objectStore(WORKSPACE_STORE).delete(uid);
      const outboxStore = tx.objectStore(OUTBOX_STORE);
      const index = outboxStore.index('byUid');
      const getKeysReq = index.getAllKeys(uid);
      getKeysReq.onsuccess = () => {
        (getKeysReq.result || []).forEach((k) => outboxStore.delete(k));
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function readFallbackOutbox(uid: string): OutboxOperation[] {
  try {
    const raw = window.localStorage.getItem(`${FALLBACK_OUTBOX_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OutboxOperation[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackOutbox(uid: string, ops: OutboxOperation[]): void {
  try {
    window.localStorage.setItem(`${FALLBACK_OUTBOX_PREFIX}${uid}`, JSON.stringify(ops));
  } catch {
    // Ignore
  }
}

export async function loadOutbox(uid: string): Promise<OutboxOperation[]> {
  if (!uid) return [];
  const idb = await openOfflineDb();
  if (!idb) return readFallbackOutbox(uid);

  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(OUTBOX_STORE, 'readonly');
      const index = tx.objectStore(OUTBOX_STORE).index('byUid');
      const req = index.getAll(uid);
      req.onsuccess = () => {
        const list = (req.result as OutboxOperation[] | undefined) || [];
        list.sort((a, b) => a.createdAtMs - b.createdAtMs);
        resolve(list);
      };
      req.onerror = () => resolve(readFallbackOutbox(uid));
    } catch {
      resolve(readFallbackOutbox(uid));
    }
  });
}

async function saveAllOutboxForUid(uid: string, ops: OutboxOperation[]): Promise<void> {
  writeFallbackOutbox(uid, ops);
  const idb = await openOfflineDb();
  if (!idb) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = idb.transaction(OUTBOX_STORE, 'readwrite');
      const store = tx.objectStore(OUTBOX_STORE);
      const index = store.index('byUid');
      const getKeysReq = index.getAllKeys(uid);
      getKeysReq.onsuccess = () => {
        const existingKeys = getKeysReq.result || [];
        existingKeys.forEach((key) => store.delete(key));
        ops.forEach((op) => store.put(op));
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function enqueueOutboxOp(op: OutboxOperation): Promise<OutboxOperation[]> {
  const current = await loadOutbox(op.uid);
  const next = [...current];

  // Coalesce repeated updates to the same document so offline typing doesn't bloat queue
  if (op.type === 'upsertProfile') {
    const existingIdx = next.findIndex((item) => item.type === 'upsertProfile');
    if (existingIdx >= 0) {
      const prev = next[existingIdx] as Extract<OutboxOperation, { type: 'upsertProfile' }>;
      next[existingIdx] = {
        ...op,
        id: op.id,
        payload: { ...prev.payload, ...op.payload },
        createdAtMs: prev.createdAtMs,
      };
    } else {
      next.push(op);
    }
  } else if (
    op.type === 'updateWriting' ||
    op.type === 'updateIdea' ||
    op.type === 'updateJournal' ||
    op.type === 'updateProject' ||
    op.type === 'updateCustomTemplate' ||
    op.type === 'updateCharacter' ||
    op.type === 'updateStoryArc'
  ) {
    const createType = op.type.replace('update', 'create');
    const existingIdx = next.findIndex(
      (item) =>
        'docId' in item &&
        item.docId === op.docId &&
        (item.type === op.type || item.type === createType)
    );
    if (existingIdx >= 0) {
      const prev = next[existingIdx] as {
        id: string;
        uid: string;
        type: string;
        docId: string;
        payload?: Record<string, unknown>;
        createdAtMs: number;
      };
      next[existingIdx] = {
        ...op,
        id: op.id,
        type: prev.type as typeof op.type,
        payload: { ...(prev.payload || {}), ...op.payload },
        createdAtMs: prev.createdAtMs,
      } as OutboxOperation;
    } else {
      next.push(op);
    }
  } else if (
    op.type === 'deleteWriting' ||
    op.type === 'deleteIdea' ||
    op.type === 'deleteJournal' ||
    op.type === 'deleteProject' ||
    op.type === 'deleteCustomTemplate' ||
    op.type === 'deleteCharacter' ||
    op.type === 'deleteStoryArc' ||
    op.type === 'deleteVersion'
  ) {
    const entityBase = op.type.replace('delete', '');
    const hadPendingCreate = next.some(
      (item) => 'docId' in item && item.docId === op.docId && item.type === `create${entityBase}`
    );
    const filtered = next.filter(
      (item) =>
        !('docId' in item && item.docId === op.docId && item.type.endsWith(entityBase))
    );
    if (!hadPendingCreate) {
      filtered.push(op);
    }
    await saveAllOutboxForUid(op.uid, filtered);
    notifySyncListeners(op.uid, filtered.length);
    return filtered;
  } else if (op.type === 'recordWritingDay') {
    const exists = next.some(
      (item) => item.type === 'recordWritingDay' && item.docId === op.docId
    );
    if (!exists) next.push(op);
  } else {
    next.push(op);
  }

  await saveAllOutboxForUid(op.uid, next);
  notifySyncListeners(op.uid, next.length);
  return next;
}

export async function removeOutboxOp(uid: string, opId: string): Promise<OutboxOperation[]> {
  const current = await loadOutbox(uid);
  const next = current.filter((item) => item.id !== opId);
  await saveAllOutboxForUid(uid, next);
  notifySyncListeners(uid, next.length);
  return next;
}

// Workspace live subscribers (so optimistic offline edits update all views instantly)
type WorkspaceListener = (snapshot: LocalWorkspaceSnapshot) => void;
const workspaceListeners = new Map<string, Set<WorkspaceListener>>();

export function subscribeLocalWorkspace(
  uid: string,
  listener: WorkspaceListener
): () => void {
  const set = workspaceListeners.get(uid) || new Set<WorkspaceListener>();
  set.add(listener);
  workspaceListeners.set(uid, set);

  void getOrLoadWorkspace(uid).then((snap) => {
    listener(snap);
  });

  return () => {
    const cur = workspaceListeners.get(uid);
    if (cur) {
      cur.delete(listener);
      if (cur.size === 0) workspaceListeners.delete(uid);
    }
  };
}

export function emitWorkspaceSnapshot(snapshot: LocalWorkspaceSnapshot): void {
  memoryWorkspaceCache.set(snapshot.uid, snapshot);
  const set = workspaceListeners.get(snapshot.uid);
  if (!set) return;
  set.forEach((listener) => listener(snapshot));
}

// Sync status observers
type SyncListener = (info: { status: SyncStatus; pendingCount: number }) => void;
const syncListeners = new Set<SyncListener>();
let currentSyncInfo: { status: SyncStatus; pendingCount: number } = {
  status: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'synced',
  pendingCount: 0,
};

export function notifySyncListeners(
  _uid: string,
  pendingCount: number,
  overrideStatus?: SyncStatus
): void {
  const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  const status: SyncStatus =
    overrideStatus ||
    (!online ? 'offline' : pendingCount > 0 ? 'pending' : 'synced');
  currentSyncInfo = { status, pendingCount };
  syncListeners.forEach((listener) => listener(currentSyncInfo));
}

export function subscribeSyncStatus(listener: SyncListener): () => void {
  syncListeners.add(listener);
  listener(currentSyncInfo);
  return () => {
    syncListeners.delete(listener);
  };
}
