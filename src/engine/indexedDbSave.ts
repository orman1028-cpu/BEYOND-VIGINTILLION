export const INDEXEDDB_SAVE_DATABASE = 'beyond-vigintillion-save';
export const INDEXEDDB_SAVE_DATABASE_VERSION = 1;
export const INDEXEDDB_SAVE_WRITER_LOCK = 'beyond-vigintillion-save-writer-v1';
export const INDEXEDDB_SAVE_ARCHIVE_LIMIT = 5;

export type SaveSlotName = 'primary' | 'backup';

export interface SaveSlotKeys {
  primary: string;
  backup: string;
  corruptPrimary: string;
  corruptBackup: string;
  archive: string;
  writerLease: string;
}

export interface SaveStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ParsedSaveSnapshot {
  savedAt: number;
}

export interface IndexedDbSaveRecord {
  slot: SaveSlotName;
  raw: string;
  savedAt: number;
  revision: number;
  writerId: string;
  updatedAt: number;
}

export interface CorruptSaveArchiveRecord {
  id: string;
  slot: SaveSlotName;
  raw: string;
  archivedAt: number;
  source: 'indexeddb' | 'localstorage' | 'legacy-archive';
  reason: 'invalid-envelope' | 'replaced-corrupt-slot' | 'legacy-archive-import';
}

export interface SaveStorageAccess {
  mode: 'indexeddb' | 'localstorage-fallback';
  isWriter: boolean;
  writerId: string;
  revision: number;
  message?: string;
}

export interface IndexedDbSaveInitialization {
  access: SaveStorageAccess;
  primaryRaw: string | null;
  backupRaw: string | null;
  recoveredFromBackup: boolean;
  migratedFromLocalStorage: boolean;
  corrupted: boolean;
}

export interface IndexedDbSaveOptions {
  storage: SaveStorageLike;
  keys: SaveSlotKeys;
  databaseName?: string;
  parseSnapshot: (raw: string) => ParsedSaveSnapshot | null;
}

interface SaveLeaseRecord {
  key: 'save-writer';
  ownerId: string;
  expiresAt: number;
  heartbeatAt: number;
}

interface SaveMetadataRecord {
  key: string;
  value: number | string | boolean;
}

interface SaveStorageSession {
  access: SaveStorageAccess;
  db: IDBDatabase | null;
  storage: SaveStorageLike;
  keys: SaveSlotKeys;
  databaseName: string;
  parseSnapshot: (raw: string) => ParsedSaveSnapshot | null;
  channel: BroadcastChannel | null;
  heartbeatId: number | null;
  webLockRelease: (() => void) | null;
  fallbackLease: boolean;
}

const HEARTBEAT_INTERVAL_MS = 4_000;
const LEASE_DURATION_MS = 15_000;
const LOCAL_FALLBACK_LEASE_KEY = 'beyond_vigintillion_save_writer_lease_v1';

let activeSession: SaveStorageSession | null = null;
let persistenceQueue: Promise<void> = Promise.resolve();

function createWriterId(): string {
  try {
    return globalThis.crypto?.randomUUID?.() ??
      ('writer-' + Date.now() + '-' + Math.random().toString(36).slice(2));
  } catch {
    return 'writer-' + Date.now() + '-' + Math.random().toString(36).slice(2);
  }
}

function openSaveDatabase(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }
    const request = indexedDB.open(name, INDEXEDDB_SAVE_DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('snapshots')) {
        db.createObjectStore('snapshots', { keyPath: 'slot' });
      }
      if (!db.objectStoreNames.contains('corruptArchives')) {
        const store = db.createObjectStore('corruptArchives', { keyPath: 'id' });
        store.createIndex('slot', 'slot', { unique: false });
        store.createIndex('archivedAt', 'archivedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('metadata')) {
        db.createObjectStore('metadata', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('leases')) {
        db.createObjectStore('leases', { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open the save database.'));
    request.onblocked = () => reject(new Error('Save database upgrade is blocked by another open tab.'));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function transactionResult(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction was aborted.'));
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed.'));
  });
}

function abortFailedTransaction(
  transaction: IDBTransaction,
  done: Promise<void>,
  error: unknown
): Promise<never> {
  try {
    transaction.abort();
  } catch {
    // The transaction may already have aborted because IndexedDB reported the failure.
  }
  return done.catch(() => undefined).then(() => {
    throw error;
  });
}

function safeGet(storage: SaveStorageLike, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(storage: SaveStorageLike, key: string, value: string): boolean {
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemove(storage: SaveStorageLike, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // IndexedDB remains authoritative when the browser blocks localStorage writes.
  }
}

function parseLocalArchive(raw: string | null): CorruptSaveArchiveRecord[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.flatMap((item): CorruptSaveArchiveRecord[] => {
      if (!item || typeof item !== 'object') return [];
      const record = item as Record<string, unknown>;
      if (typeof record.id !== 'string' ||
          (record.slot !== 'primary' && record.slot !== 'backup') ||
          typeof record.raw !== 'string' ||
          !Number.isFinite(Number(record.archivedAt))) return [];
      return [{
        id: record.id,
        slot: record.slot,
        raw: record.raw,
        archivedAt: Math.max(0, Number(record.archivedAt)),
        source: 'legacy-archive',
        reason: 'legacy-archive-import',
      }];
    });
  } catch {
    return [];
  }
}

function getValidCandidates(
  records: Array<{ slot: SaveSlotName; raw: string; savedAt: number; revision: number; source: 'indexeddb' | 'localstorage' }>,
  parseSnapshot: (raw: string) => ParsedSaveSnapshot | null
): Array<{ slot: SaveSlotName; raw: string; savedAt: number; revision: number; source: 'indexeddb' | 'localstorage' }> {
  const valid = records.flatMap((record) => {
    const parsed = parseSnapshot(record.raw);
    if (!parsed || !Number.isFinite(parsed.savedAt)) return [];
    return [{ ...record, savedAt: parsed.savedAt }];
  });
  return valid.sort((a, b) =>
    b.savedAt - a.savedAt ||
    b.revision - a.revision ||
    Number(b.source === 'indexeddb') - Number(a.source === 'indexeddb')
  ).filter((item, index, all) => all.findIndex((other) => other.raw === item.raw) === index);
}

function archiveId(record: CorruptSaveArchiveRecord): string {
  return record.slot + ':' + record.archivedAt + ':' + record.id;
}

function addArchive(
  records: CorruptSaveArchiveRecord[],
  slot: SaveSlotName,
  raw: string | null,
  source: CorruptSaveArchiveRecord['source'],
  reason: CorruptSaveArchiveRecord['reason'],
  archivedAt = Date.now()
): void {
  if (!raw || records.some((record) => record.slot === slot && record.raw === raw)) return;
  const newestForSlot = records.filter((record) => record.slot === slot).reduce((latest, record) => Math.max(latest, record.archivedAt), 0);
  const record: CorruptSaveArchiveRecord = {
    id: createWriterId(),
    slot,
    raw,
    archivedAt: Math.max(archivedAt, newestForSlot + 1),
    source,
    reason,
  };
  records.push({ ...record, id: archiveId(record) });
}

function dispatchStorageEvent(type: string, detail: Record<string, unknown>): void {
  if (typeof window === 'undefined' || typeof CustomEvent === 'undefined') return;
  window.dispatchEvent(new CustomEvent(type, { detail }));
}

async function acquireWebLock(): Promise<{ acquired: boolean; release: (() => void) | null; failed: boolean }> {
  if (typeof navigator === 'undefined' || !navigator.locks?.request) {
    return { acquired: false, release: null, failed: false };
  }
  let resolveAcquired!: (value: boolean) => void;
  let releaseLock!: () => void;
  let failed = false;
  const acquired = new Promise<boolean>((resolve) => { resolveAcquired = resolve; });
  const hold = new Promise<void>((resolve) => { releaseLock = resolve; });
  void navigator.locks.request(
    INDEXEDDB_SAVE_WRITER_LOCK,
    { mode: 'exclusive', ifAvailable: true },
    async (lock) => {
      if (!lock) {
        resolveAcquired(false);
        return;
      }
      resolveAcquired(true);
      await hold;
    }
  ).catch(() => {
    failed = true;
    resolveAcquired(false);
  });
  return { acquired: await acquired, release: releaseLock ?? null, failed };
}

async function acquireIndexedDbLease(db: IDBDatabase, writerId: string): Promise<boolean> {
  const transaction = db.transaction(['leases'], 'readwrite');
  const done = transactionResult(transaction);
  const store = transaction.objectStore('leases');
  const request = store.get('save-writer');
  let acquired = false;
  request.onsuccess = () => {
    const existing = request.result as SaveLeaseRecord | undefined;
    const now = Date.now();
    if (existing && existing.ownerId !== writerId && existing.expiresAt > now) {
      acquired = false;
      return;
    }
    store.put({
      key: 'save-writer',
      ownerId: writerId,
      expiresAt: now + LEASE_DURATION_MS,
      heartbeatAt: now,
    } satisfies SaveLeaseRecord);
    acquired = true;
  };
  await done;
  return acquired;
}

function acquireLocalStorageLease(storage: SaveStorageLike, writerId: string): boolean {
  const now = Date.now();
  const currentRaw = safeGet(storage, LOCAL_FALLBACK_LEASE_KEY);
  if (currentRaw) {
    try {
      const current = JSON.parse(currentRaw) as { ownerId?: string; expiresAt?: number };
      if (current.ownerId && current.ownerId !== writerId && Number(current.expiresAt) > now) return false;
    } catch {
      // Replace unreadable lease metadata without changing save snapshots.
    }
  }
  const lease = JSON.stringify({ ownerId: writerId, expiresAt: now + LEASE_DURATION_MS });
  if (!safeSet(storage, LOCAL_FALLBACK_LEASE_KEY, lease)) return false;
  try {
    const confirmed = JSON.parse(storage.getItem(LOCAL_FALLBACK_LEASE_KEY) ?? 'null') as { ownerId?: string } | null;
    return confirmed?.ownerId === writerId;
  } catch {
    return false;
  }
}

function startHeartbeat(session: SaveStorageSession): void {
  if (session.heartbeatId !== null || !session.access.isWriter || session.webLockRelease) return;
  session.heartbeatId = window.setInterval(() => {
    const now = Date.now();
    if (session.db && session.fallbackLease) {
      try {
        const transaction = session.db.transaction(['leases'], 'readwrite');
        const store = transaction.objectStore('leases');
        const request = store.get('save-writer');
        request.onsuccess = () => {
          const lease = request.result as SaveLeaseRecord | undefined;
          if (!lease || lease.ownerId !== session.access.writerId) {
            session.access = { ...session.access, isWriter: false, message: 'Another tab owns the save writer lease.' };
            dispatchStorageEvent('bv:save-access-changed', { ...session.access });
            return;
          }
          store.put({ ...lease, expiresAt: now + LEASE_DURATION_MS, heartbeatAt: now } satisfies SaveLeaseRecord);
        };
      } catch {
        // The next durable save rejects writes if this lease has expired.
      }
      return;
    }
    if (session.access.mode === 'localstorage-fallback') {
      const currentRaw = safeGet(session.storage, LOCAL_FALLBACK_LEASE_KEY);
      try {
        const lease = JSON.parse(currentRaw ?? 'null') as { ownerId?: string } | null;
        if (!lease || lease.ownerId !== session.access.writerId) {
          session.access = { ...session.access, isWriter: false, message: 'Another tab owns the save writer lease.' };
          dispatchStorageEvent('bv:save-access-changed', { ...session.access });
          return;
        }
      } catch {
        session.access = { ...session.access, isWriter: false, message: 'Save writer lease could not be verified.' };
        dispatchStorageEvent('bv:save-access-changed', { ...session.access });
        return;
      }
      safeSet(session.storage, LOCAL_FALLBACK_LEASE_KEY, JSON.stringify({
        ownerId: session.access.writerId,
        expiresAt: now + LEASE_DURATION_MS,
      }));
    }
  }, HEARTBEAT_INTERVAL_MS);
}

function startSessionEvents(session: SaveStorageSession): void {
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      session.channel = new BroadcastChannel('beyond-vigintillion-save-events-v1');
      session.channel.onmessage = (event: MessageEvent) => {
        if (event.data?.type === 'writer-released') {
          dispatchStorageEvent('bv:save-writer-released', { writerId: event.data.writerId });
        }
        if (event.data?.type === 'save-committed') {
          dispatchStorageEvent('bv:indexeddb-save-committed', event.data);
        }
      };
    } catch {
      session.channel = null;
    }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', (event: PageTransitionEvent) => {
      // A bfcache page is still a live editor. Keep its lock so a restored page does not
      // silently become a second writer after navigation back.
      if (!event.persisted) releaseSaveStorageSession();
    });
  }
  startHeartbeat(session);
}

async function readDatabaseSlots(db: IDBDatabase): Promise<{
  primary: IndexedDbSaveRecord | null;
  backup: IndexedDbSaveRecord | null;
  archives: CorruptSaveArchiveRecord[];
  revision: number;
}> {
  const transaction = db.transaction(['snapshots', 'corruptArchives', 'metadata'], 'readonly');
  const done = transactionResult(transaction);
  const snapshots = transaction.objectStore('snapshots');
  const archiveStore = transaction.objectStore('corruptArchives');
  const metadata = transaction.objectStore('metadata');
  const [primary, backup, archives, revisionRecord] = await Promise.all([
    requestResult(snapshots.get('primary')),
    requestResult(snapshots.get('backup')),
    requestResult(archiveStore.getAll()),
    requestResult(metadata.get('revision')),
  ]);
  await done;
  return {
    primary: (primary as IndexedDbSaveRecord | undefined) ?? null,
    backup: (backup as IndexedDbSaveRecord | undefined) ?? null,
    archives: (archives as CorruptSaveArchiveRecord[] | undefined) ?? [],
    revision: Math.max(0, Number((revisionRecord as SaveMetadataRecord | undefined)?.value) || 0),
  };
}

async function commitBootstrap(
  session: SaveStorageSession,
  candidates: Array<{ slot: SaveSlotName; raw: string; savedAt: number; revision: number; source: 'indexeddb' | 'localstorage' }>,
  corrupt: CorruptSaveArchiveRecord[],
  migrationNeeded: boolean
): Promise<number> {
  const db = session.db;
  if (!db) return 0;
  const transaction = db.transaction(['snapshots', 'corruptArchives', 'metadata', 'leases'], 'readwrite');
  const done = transactionResult(transaction);
  const snapshots = transaction.objectStore('snapshots');
  const archives = transaction.objectStore('corruptArchives');
  const metadata = transaction.objectStore('metadata');
  const leases = transaction.objectStore('leases');
  const [leaseValue, existingArchives] = await Promise.all([
    requestResult(leases.get('save-writer')),
    requestResult(archives.getAll()),
  ]);
  if (!session.access.isWriter) {
    transaction.abort();
    await done.catch(() => undefined);
    return session.access.revision;
  }
  if (session.fallbackLease) {
    const lease = leaseValue as SaveLeaseRecord | undefined;
    if (!lease || lease.ownerId !== session.access.writerId || lease.expiresAt <= Date.now()) {
      transaction.abort();
      await done.catch(() => undefined);
      throw new Error('The IndexedDB save writer lease was lost before migration could commit.');
    }
  }
  let nextRevision = 0;
  try {
    const valid = candidates.slice(0, 2);
    const mergedArchives = [...(existingArchives as CorruptSaveArchiveRecord[]), ...corrupt];
    for (const slot of ['primary', 'backup'] as const) {
      const forSlot = mergedArchives.filter((record) => record.slot === slot);
      const unique = forSlot.filter((record, index, all) =>
        all.findIndex((item) => item.raw === record.raw) === index
      ).sort((a, b) => b.archivedAt - a.archivedAt).slice(0, INDEXEDDB_SAVE_ARCHIVE_LIMIT);
      forSlot.forEach((record) => {
        if (!unique.some((keep) => keep.id === record.id)) archives.delete(record.id);
      });
      unique.forEach((record) => archives.put(record));
    }
    if (valid[0]) {
      snapshots.put({
        slot: 'primary',
        raw: valid[0].raw,
        savedAt: valid[0].savedAt,
        revision: Math.max(1, session.access.revision + 1),
        writerId: session.access.writerId,
        updatedAt: Date.now(),
      } satisfies IndexedDbSaveRecord);
    } else {
      snapshots.delete('primary');
    }
    if (valid[1]) {
      snapshots.put({
        slot: 'backup',
        raw: valid[1].raw,
        savedAt: valid[1].savedAt,
        revision: Math.max(1, session.access.revision + 1),
        writerId: session.access.writerId,
        updatedAt: Date.now(),
      } satisfies IndexedDbSaveRecord);
    } else {
      snapshots.delete('backup');
    }
    nextRevision = Math.max(0, session.access.revision) + 1;
    metadata.put({ key: 'revision', value: nextRevision } satisfies SaveMetadataRecord);
    metadata.put({ key: 'storageVersion', value: INDEXEDDB_SAVE_DATABASE_VERSION } satisfies SaveMetadataRecord);
    if (migrationNeeded) metadata.put({ key: 'legacyLocalStorageMigratedAt', value: Date.now() } satisfies SaveMetadataRecord);
    await done;
  } catch (error) {
    await abortFailedTransaction(transaction, done, error);
  }
  session.access = { ...session.access, revision: nextRevision };
  return nextRevision;
}

async function persistSnapshot(
  session: SaveStorageSession,
  raw: string,
  savedAt: number,
  localCorrupt?: { primary?: string | null; backup?: string | null },
  localMirror?: { primary?: string | null; backup?: string | null }
): Promise<void> {
  if (!session.db || !session.access.isWriter) {
    throw new Error('This tab does not own the save writer lock.');
  }
  const transaction = session.db.transaction(['snapshots', 'corruptArchives', 'metadata', 'leases'], 'readwrite');
  const done = transactionResult(transaction);
  const snapshots = transaction.objectStore('snapshots');
  const archives = transaction.objectStore('corruptArchives');
  const metadata = transaction.objectStore('metadata');
  const leases = transaction.objectStore('leases');
  const [primaryValue, backupValue, leaseValue, archiveValues, revisionValue] = await Promise.all([
    requestResult(snapshots.get('primary')),
    requestResult(snapshots.get('backup')),
    requestResult(leases.get('save-writer')),
    requestResult(archives.getAll()),
    requestResult(metadata.get('revision')),
  ]);
  if (session.fallbackLease) {
    const lease = leaseValue as SaveLeaseRecord | undefined;
    if (!lease || lease.ownerId !== session.access.writerId || lease.expiresAt <= Date.now()) {
      session.access = { ...session.access, isWriter: false, message: 'Save writer lease expired.' };
      transaction.abort();
      await done.catch(() => undefined);
      throw new Error('Save writer lease expired. No IndexedDB checkpoint was written.');
    }
  }
  const primary = primaryValue as IndexedDbSaveRecord | undefined;
  const backup = backupValue as IndexedDbSaveRecord | undefined;
  const archiveValuesNow = archiveValues as CorruptSaveArchiveRecord[];
  const newCorrupt: CorruptSaveArchiveRecord[] = [];
  if (localCorrupt?.primary) addArchive(newCorrupt, 'primary', localCorrupt.primary, 'localstorage', 'invalid-envelope');
  if (localCorrupt?.backup) addArchive(newCorrupt, 'backup', localCorrupt.backup, 'localstorage', 'invalid-envelope');
  const primaryValid = primary ? session.parseSnapshot(primary.raw) : null;
  const backupValid = backup ? session.parseSnapshot(backup.raw) : null;
  if (primary && !primaryValid) addArchive(newCorrupt, 'primary', primary.raw, 'indexeddb', 'replaced-corrupt-slot');
  if (backup && !backupValid) addArchive(newCorrupt, 'backup', backup.raw, 'indexeddb', 'replaced-corrupt-slot');

  const previousCandidates = [
    primaryValid && primary ? { record: primary, savedAt: primaryValid.savedAt } : null,
    backupValid && backup ? { record: backup, savedAt: backupValid.savedAt } : null,
    ...(localMirror?.primary ? (() => {
      const parsed = session.parseSnapshot(localMirror.primary);
      return parsed ? [{
        record: { slot: 'primary' as const, raw: localMirror.primary!, savedAt: parsed.savedAt, revision: 0, writerId: session.access.writerId, updatedAt: 0 },
        savedAt: parsed.savedAt,
      }] : [];
    })() : []),
    ...(localMirror?.backup ? (() => {
      const parsed = session.parseSnapshot(localMirror.backup);
      return parsed ? [{
        record: { slot: 'backup' as const, raw: localMirror.backup!, savedAt: parsed.savedAt, revision: 0, writerId: session.access.writerId, updatedAt: 0 },
        savedAt: parsed.savedAt,
      }] : [];
    })() : []),
  ].filter((item): item is { record: IndexedDbSaveRecord; savedAt: number } => item !== null)
    .sort((a, b) => b.savedAt - a.savedAt)
    .filter((item, index, all) => all.findIndex((other) => other.record.raw === item.record.raw) === index);
  const nextRevision = Math.max(
    Number((revisionValue as SaveMetadataRecord | undefined)?.value) || 0,
    primary?.revision ?? 0,
    backup?.revision ?? 0
  ) + 1;
  const now = Date.now();

  try {
    for (const item of newCorrupt) archives.put(item);
    const mergedArchives = [...archiveValuesNow, ...newCorrupt];
    for (const slot of ['primary', 'backup'] as const) {
      const forSlot = mergedArchives.filter((item) => item.slot === slot);
      const unique = forSlot.filter((item, index, all) =>
        all.findIndex((candidate) => candidate.raw === item.raw) === index
      ).sort((a, b) => b.archivedAt - a.archivedAt).slice(0, INDEXEDDB_SAVE_ARCHIVE_LIMIT);
      forSlot.forEach((item) => {
        if (!unique.some((keep) => keep.id === item.id)) archives.delete(item.id);
      });
    }
  
    const previous = previousCandidates[0];
    if (previous) {
      snapshots.put({
        ...previous.record,
        slot: 'backup',
        revision: nextRevision,
        writerId: session.access.writerId,
        updatedAt: now,
      } satisfies IndexedDbSaveRecord);
    } else {
      snapshots.delete('backup');
    }
    snapshots.put({
      slot: 'primary',
      raw,
      savedAt,
      revision: nextRevision,
      writerId: session.access.writerId,
      updatedAt: now,
    } satisfies IndexedDbSaveRecord);
    metadata.put({ key: 'revision', value: nextRevision } satisfies SaveMetadataRecord);
    await done;
    session.access = { ...session.access, revision: nextRevision };
    session.channel?.postMessage({
      type: 'save-committed',
      writerId: session.access.writerId,
      revision: nextRevision,
      savedAt,
    });
    dispatchStorageEvent('bv:indexeddb-save-committed', {
      writerId: session.access.writerId,
      revision: nextRevision,
      savedAt,
    });
  } catch (error) {
    await abortFailedTransaction(transaction, done, error);
  }
}

async function clearDatabaseHistory(session: SaveStorageSession): Promise<void> {
  if (!session.db || !session.access.isWriter) return;
  const transaction = session.db.transaction(['snapshots', 'corruptArchives', 'metadata'], 'readwrite');
  const done = transactionResult(transaction);
  try {
    transaction.objectStore('snapshots').delete('backup');
    transaction.objectStore('corruptArchives').clear();
    transaction.objectStore('metadata').put({ key: 'revision', value: session.access.revision + 1 } satisfies SaveMetadataRecord);
    await done;
  } catch (error) {
    await abortFailedTransaction(transaction, done, error);
  }
  session.access = { ...session.access, revision: session.access.revision + 1 };
}

async function clearDatabaseAll(session: SaveStorageSession): Promise<void> {
  if (!session.db || !session.access.isWriter) return;
  const transaction = session.db.transaction(['snapshots', 'corruptArchives', 'metadata'], 'readwrite');
  const done = transactionResult(transaction);
  try {
    transaction.objectStore('snapshots').clear();
    transaction.objectStore('corruptArchives').clear();
    transaction.objectStore('metadata').clear();
    await done;
  } catch (error) {
    await abortFailedTransaction(transaction, done, error);
  }
  session.access = { ...session.access, revision: 0 };
}

function enqueueDatabaseOperation(operation: () => Promise<void>): void {
  persistenceQueue = persistenceQueue
    .catch(() => undefined)
    .then(operation)
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'Unknown IndexedDB save error.';
      dispatchStorageEvent('bv:indexeddb-save-error', { message, at: Date.now() });
      throw error;
    });
  void persistenceQueue.catch(() => undefined);
}

export function getSaveStorageAccess(): SaveStorageAccess {
  return activeSession?.access ?? {
    mode: 'localstorage-fallback',
    isWriter: true,
    writerId: 'legacy-uninitialized',
    revision: 0,
    message: 'IndexedDB has not been initialized yet; using the legacy local save path.',
  };
}

export async function initializeIndexedDbSaveStorage(options: IndexedDbSaveOptions): Promise<IndexedDbSaveInitialization> {
  const databaseName = options.databaseName ?? INDEXEDDB_SAVE_DATABASE;
  const writerId = createWriterId();
  let db: IDBDatabase | null = null;
  let access: SaveStorageAccess;
  let webLockRelease: (() => void) | null = null;
  let fallbackLease = false;

  try {
    db = await openSaveDatabase(databaseName);
    const webLock = await acquireWebLock();
    if (webLock.acquired) {
      webLockRelease = webLock.release;
      access = { mode: 'indexeddb', isWriter: true, writerId, revision: 0 };
    } else if (typeof navigator !== 'undefined' && 'locks' in navigator && !webLock.failed) {
      access = { mode: 'indexeddb', isWriter: false, writerId, revision: 0, message: 'Another tab is currently writing the empire save.' };
    } else {
      fallbackLease = await acquireIndexedDbLease(db, writerId);
      access = {
        mode: 'indexeddb',
        isWriter: fallbackLease,
        writerId,
        revision: 0,
        ...(!fallbackLease ? { message: 'Another tab is currently writing the empire save.' } : {}),
      };
    }
  } catch (error) {
    // When IndexedDB is unavailable, use Web Locks for the legacy localStorage writer too.
    // Only browsers without Web Locks use the best-effort expiring localStorage lease.
    const webLock = await acquireWebLock();
    webLockRelease = webLock.release;
    const lockApiAvailable = typeof navigator !== 'undefined' && Boolean(navigator.locks?.request);
    const lockBusy = lockApiAvailable && !webLock.acquired && !webLock.failed;
    const isWriter = webLock.acquired || (!lockBusy && acquireLocalStorageLease(options.storage, writerId));
    access = {
      mode: 'localstorage-fallback',
      isWriter,
      writerId,
      revision: 0,
      message: webLock.acquired
        ? (error instanceof Error ? error.message : 'IndexedDB unavailable; using localStorage with an exclusive writer lock.')
        : lockBusy
          ? 'Another tab owns the save writer lock.'
          : (error instanceof Error ? error.message : 'IndexedDB could not be opened; using the legacy localStorage path.'),
    };
    db = null;
  }

  const session: SaveStorageSession = {
    access,
    db,
    storage: options.storage,
    keys: options.keys,
    databaseName,
    parseSnapshot: options.parseSnapshot,
    channel: null,
    heartbeatId: null,
    webLockRelease,
    fallbackLease,
  };
  activeSession?.db?.close();
  activeSession = session;
  startSessionEvents(session);

  const localPrimary = safeGet(options.storage, options.keys.primary);
  const localBackup = safeGet(options.storage, options.keys.backup);
  const localPrimaryParsed = localPrimary ? options.parseSnapshot(localPrimary) : null;
  const localBackupParsed = localBackup ? options.parseSnapshot(localBackup) : null;

  if (!db) {
    return {
      access,
      primaryRaw: localPrimaryParsed ? localPrimary : null,
      backupRaw: localBackupParsed ? localBackup : null,
      recoveredFromBackup: !localPrimaryParsed && Boolean(localBackupParsed),
      migratedFromLocalStorage: false,
      corrupted: Boolean((localPrimary || localBackup) && !localPrimaryParsed && !localBackupParsed),
    };
  }

  let databaseSlots = await readDatabaseSlots(db);
  access = { ...access, revision: databaseSlots.revision };
  session.access = access;
  const indexedCandidates = [
    databaseSlots.primary && options.parseSnapshot(databaseSlots.primary.raw)
      ? { slot: 'primary' as const, raw: databaseSlots.primary.raw, savedAt: databaseSlots.primary.savedAt, revision: databaseSlots.primary.revision, source: 'indexeddb' as const }
      : null,
    databaseSlots.backup && options.parseSnapshot(databaseSlots.backup.raw)
      ? { slot: 'backup' as const, raw: databaseSlots.backup.raw, savedAt: databaseSlots.backup.savedAt, revision: databaseSlots.backup.revision, source: 'indexeddb' as const }
      : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);
  const localCandidates = [
    localPrimaryParsed && localPrimary ? { slot: 'primary' as const, raw: localPrimary, savedAt: localPrimaryParsed.savedAt, revision: 0, source: 'localstorage' as const } : null,
    localBackupParsed && localBackup ? { slot: 'backup' as const, raw: localBackup, savedAt: localBackupParsed.savedAt, revision: 0, source: 'localstorage' as const } : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);
  const candidates = getValidCandidates([...indexedCandidates, ...localCandidates], options.parseSnapshot);
  const corrupt: CorruptSaveArchiveRecord[] = [];
  if (databaseSlots.primary && !options.parseSnapshot(databaseSlots.primary.raw)) {
    addArchive(corrupt, 'primary', databaseSlots.primary.raw, 'indexeddb', 'invalid-envelope', databaseSlots.primary.updatedAt);
  }
  if (databaseSlots.backup && !options.parseSnapshot(databaseSlots.backup.raw)) {
    addArchive(corrupt, 'backup', databaseSlots.backup.raw, 'indexeddb', 'invalid-envelope', databaseSlots.backup.updatedAt);
  }
  if (localPrimary && !localPrimaryParsed) addArchive(corrupt, 'primary', localPrimary, 'localstorage', 'invalid-envelope');
  if (localBackup && !localBackupParsed) addArchive(corrupt, 'backup', localBackup, 'localstorage', 'invalid-envelope');
  const legacyPrimaryArchive = safeGet(options.storage, options.keys.corruptPrimary);
  const legacyBackupArchive = safeGet(options.storage, options.keys.corruptBackup);
  if (legacyPrimaryArchive) addArchive(corrupt, 'primary', legacyPrimaryArchive, 'legacy-archive', 'legacy-archive-import');
  if (legacyBackupArchive) addArchive(corrupt, 'backup', legacyBackupArchive, 'legacy-archive', 'legacy-archive-import');
  parseLocalArchive(safeGet(options.storage, options.keys.archive)).forEach((item) => {
    addArchive(corrupt, item.slot, item.raw, 'legacy-archive', 'legacy-archive-import', item.archivedAt);
  });

  const migratedFromLocalStorage = localCandidates.length > 0 && indexedCandidates.length === 0;
  if (access.isWriter) {
    const migrationNeeded = migratedFromLocalStorage || corrupt.length > 0 ||
      !databaseSlots.primary || candidates[0]?.raw !== databaseSlots.primary.raw;
    if (migrationNeeded) {
      const revision = await commitBootstrap(session, candidates, corrupt, migratedFromLocalStorage);
      access = { ...session.access, revision };
      session.access = access;
    }
  }

  databaseSlots = await readDatabaseSlots(db);
  const authoritativeCandidates = getValidCandidates([
    databaseSlots.primary ? { slot: 'primary' as const, raw: databaseSlots.primary.raw, savedAt: databaseSlots.primary.savedAt, revision: databaseSlots.primary.revision, source: 'indexeddb' as const } : null,
    databaseSlots.backup ? { slot: 'backup' as const, raw: databaseSlots.backup.raw, savedAt: databaseSlots.backup.savedAt, revision: databaseSlots.backup.revision, source: 'indexeddb' as const } : null,
    ...localCandidates,
  ].filter((item): item is NonNullable<typeof item> => item !== null), options.parseSnapshot);
  const primaryRaw = authoritativeCandidates[0]?.raw ?? null;
  const backupRaw = authoritativeCandidates[1]?.raw ?? null;

  if (primaryRaw) safeSet(options.storage, options.keys.primary, primaryRaw);
  if (backupRaw) safeSet(options.storage, options.keys.backup, backupRaw);

  return {
    access: session.access,
    primaryRaw,
    backupRaw,
    recoveredFromBackup: Boolean(!localPrimaryParsed && (localBackupParsed || authoritativeCandidates[0]?.slot === 'backup')),
    migratedFromLocalStorage,
    corrupted: Boolean((localPrimary || localBackup || databaseSlots.primary || databaseSlots.backup) && authoritativeCandidates.length === 0),
  };
}

export function enqueueIndexedDbSave(
  raw: string,
  savedAt: number,
  localCorrupt?: { primary?: string | null; backup?: string | null },
  localMirror?: { primary?: string | null; backup?: string | null }
): void {
  const session = activeSession;
  if (!session || session.access.mode !== 'indexeddb' || !session.access.isWriter || !session.db) return;
  enqueueDatabaseOperation(() => persistSnapshot(session, raw, savedAt, localCorrupt, localMirror));
}

export function enqueueIndexedDbHistoryClear(): void {
  const session = activeSession;
  if (!session || session.access.mode !== 'indexeddb' || !session.access.isWriter) return;
  enqueueDatabaseOperation(() => clearDatabaseHistory(session));
}

export function enqueueIndexedDbFullClear(): void {
  const session = activeSession;
  if (!session || session.access.mode !== 'indexeddb' || !session.access.isWriter) return;
  enqueueDatabaseOperation(() => clearDatabaseAll(session));
}

export function isSaveStorageWriter(): boolean {
  return activeSession?.access.isWriter ?? true;
}

export async function flushIndexedDbSaveQueue(): Promise<void> {
  await persistenceQueue;
}

export function releaseSaveStorageSession(): void {
  const session = activeSession;
  if (!session) return;
  if (session.heartbeatId !== null) window.clearInterval(session.heartbeatId);
  session.heartbeatId = null;

  // Do not release the writer lock or close IndexedDB while an atomic checkpoint is still queued.
  // pagehide runs after beforeunload, so the final synchronous localStorage mirror has already
  // been enqueued before this drain begins.
  activeSession = null;
  void persistenceQueue.catch(() => undefined).finally(() => {
    if (session.access.isWriter) {
      session.channel?.postMessage({ type: 'writer-released', writerId: session.access.writerId });
      if (session.webLockRelease) {
        session.webLockRelease();
        session.webLockRelease = null;
      }
      if (session.fallbackLease && session.db) {
        try {
          const transaction = session.db.transaction(['leases'], 'readwrite');
          const store = transaction.objectStore('leases');
          const request = store.get('save-writer');
          request.onsuccess = () => {
            const lease = request.result as SaveLeaseRecord | undefined;
            if (lease?.ownerId === session.access.writerId) store.delete('save-writer');
          };
        } catch {
          // Lease expiry provides crash recovery if a release transaction cannot run.
        }
      } else if (session.access.mode === 'localstorage-fallback') {
        try {
          const raw = session.storage.getItem(LOCAL_FALLBACK_LEASE_KEY);
          const lease = JSON.parse(raw ?? 'null') as { ownerId?: string } | null;
          if (lease?.ownerId === session.access.writerId) session.storage.removeItem(LOCAL_FALLBACK_LEASE_KEY);
        } catch {
          // Lease expires automatically.
        }
      }
    }
    session.channel?.close();
    session.channel = null;
    session.access = { ...session.access, isWriter: false };
    session.db?.close();
  });
}

export function requestSaveStorageRetry(): void {
  if (typeof window !== 'undefined') window.location.reload();
}
