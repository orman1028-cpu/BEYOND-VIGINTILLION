/**
 * BEYOND VIGINTILLION — DURABLE INDEXEDDB LEADERBOARD STORE
 *
 * Zero-dependency transactional IndexedDB persistence for Unified Leaderboard:
 *   - `projections`  : Durable Local Live Projection snapshots (max 96 buckets)
 *   - `outbox`       : Idempotent transactional outbox queue (max 500 entries)
 *   - `global_cache` : Offline-readable cache of verified server global pages
 *   - `sync_meta`    : Last acknowledged cursor (string int8) and sync timestamps
 *
 * All multi-store mutations (`commitProjectionWithOutbox`) run in ONE atomic
 * `readwrite` IndexedDB transaction so partial writes cannot corrupt state.
 * Falls back cleanly to an in-memory transactional backend in restricted contexts
 * (private browsing, SSR, Node.js test runtime) without breaking gameplay.
 */

import {
  UNIFIED_LEADERBOARD_MAX_PROJECTIONS,
  UNIFIED_LEADERBOARD_OUTBOX_MAX_ENTRIES,
  createDefaultSyncState,
  validateGlobalCacheRecord,
  validateOutboxEntry,
  validateProjectionRecord,
  validateSyncStateRecord,
  type GlobalLeaderboardCacheRecord,
  type LeaderboardOutboxEntry,
  type LeaderboardProjectionRecord,
  type LeaderboardSyncStateRecord,
} from './leaderboardContract';

export const LEADERBOARD_IDB_NAME = 'bv_unified_leaderboard_v1';
export const LEADERBOARD_IDB_VERSION = 1;

const STORE_PROJECTIONS = 'projections';
const STORE_OUTBOX = 'outbox';
const STORE_GLOBAL_CACHE = 'global_cache';
const STORE_SYNC_META = 'sync_meta';

export type DurableStorageMode = 'indexeddb' | 'memory-fallback';

export interface CommitProjectionResult {
  committed: boolean;
  projectionStored: boolean;
  outboxOutcome: 'enqueued' | 'duplicate' | 'conflict' | 'skipped';
  entry: LeaderboardOutboxEntry | null;
  reason?: string;
}

export interface LeaderboardStoreBackend {
  readonly mode: DurableStorageMode;
  commitProjectionWithOutbox(
    projection: LeaderboardProjectionRecord,
    outboxEntry: LeaderboardOutboxEntry | null,
    metaPatch: Partial<LeaderboardSyncStateRecord>
  ): Promise<CommitProjectionResult>;
  listProjections(limit?: number): Promise<LeaderboardProjectionRecord[]>;
  getLatestProjection(): Promise<LeaderboardProjectionRecord | null>;
  listOutbox(): Promise<LeaderboardOutboxEntry[]>;
  updateOutboxEntryAndMeta(
    entry: LeaderboardOutboxEntry,
    metaPatch?: Partial<LeaderboardSyncStateRecord>
  ): Promise<void>;
  putGlobalCache(record: GlobalLeaderboardCacheRecord): Promise<void>;
  getGlobalCache(cacheKey: string): Promise<GlobalLeaderboardCacheRecord | null>;
  getSyncState(fallbackDeviceId?: string): Promise<LeaderboardSyncStateRecord>;
  patchSyncState(patch: Partial<LeaderboardSyncStateRecord>, fallbackDeviceId?: string): Promise<LeaderboardSyncStateRecord>;
  clearAll(): Promise<void>;
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed.'));
  });
}

function idbTransactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed.'));
  });
}

function canUseIndexedDB(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null && typeof indexedDB.open === 'function';
  } catch {
    return false;
  }
}

function openLeaderboardDatabase(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(LEADERBOARD_IDB_NAME, LEADERBOARD_IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTIONS)) {
        const store = db.createObjectStore(STORE_PROJECTIONS, { keyPath: 'id' });
        store.createIndex('by_bucket', 'bucket', { unique: false });
        store.createIndex('by_capturedAt', 'capturedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        const store = db.createObjectStore(STORE_OUTBOX, { keyPath: 'commandId' });
        store.createIndex('by_idempotencyKey', 'idempotencyKey', { unique: true });
        store.createIndex('by_status', 'status', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_GLOBAL_CACHE)) {
        db.createObjectStore(STORE_GLOBAL_CACHE, { keyPath: 'cacheKey' });
      }
      if (!db.objectStoreNames.contains(STORE_SYNC_META)) {
        db.createObjectStore(STORE_SYNC_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        try {
          db.close();
        } catch {
          // Ignore close errors during schema upgrade handoff.
        }
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error('Unable to open IndexedDB.'));
    req.onblocked = () => reject(new Error('IndexedDB open blocked by another tab.'));
  });
}

/**
 * Pure transactional in-memory backend (used both as fallback in restricted browsers
 * and as a deterministic restart-surviving store in automated tests).
 */
export function createMemoryLeaderboardBackend(): LeaderboardStoreBackend {
  const projections = new Map<string, LeaderboardProjectionRecord>();
  const outbox = new Map<string, LeaderboardOutboxEntry>();
  const globalCache = new Map<string, GlobalLeaderboardCacheRecord>();
  let syncMeta: LeaderboardSyncStateRecord = createDefaultSyncState();

  function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
  }

  return {
    mode: 'memory-fallback',

    async commitProjectionWithOutbox(projection, outboxEntry, metaPatch) {
      const validProjection = validateProjectionRecord(projection);
      if (!validProjection) {
        return {
          committed: false,
          projectionStored: false,
          outboxOutcome: 'skipped',
          entry: null,
          reason: 'Invalid projection record rejected.',
        };
      }

      // Check idempotency conflict BEFORE mutating any store (atomic all-or-nothing).
      let outboxOutcome: CommitProjectionResult['outboxOutcome'] = 'skipped';
      let resultEntry: LeaderboardOutboxEntry | null = null;
      if (outboxEntry) {
        const validEntry = validateOutboxEntry(outboxEntry);
        if (!validEntry) {
          return {
            committed: false,
            projectionStored: false,
            outboxOutcome: 'skipped',
            entry: null,
            reason: 'Invalid outbox entry rejected.',
          };
        }
        const existingByKey = [...outbox.values()].find(
          (item) => item.idempotencyKey === validEntry.idempotencyKey
        );
        if (existingByKey) {
          if (existingByKey.payloadHash !== validEntry.payloadHash) {
            return {
              committed: false,
              projectionStored: false,
              outboxOutcome: 'conflict',
              entry: clone(existingByKey),
              reason: `Idempotency hash conflict for key '${validEntry.idempotencyKey}'.`,
            };
          }
          outboxOutcome = 'duplicate';
          resultEntry = clone(existingByKey);
        } else {
          outboxOutcome = 'enqueued';
          resultEntry = clone(validEntry);
        }
      }

      projections.set(validProjection.id, clone(validProjection));
      if (projections.size > UNIFIED_LEADERBOARD_MAX_PROJECTIONS) {
        const sorted = [...projections.values()].sort(
          (a, b) => a.simulatedSeconds - b.simulatedSeconds || a.capturedAt - b.capturedAt
        );
        const dropCount = sorted.length - UNIFIED_LEADERBOARD_MAX_PROJECTIONS;
        for (let i = 0; i < dropCount; i += 1) {
          projections.delete(sorted[i].id);
        }
      }

      if (outboxOutcome === 'enqueued' && resultEntry) {
        outbox.set(resultEntry.commandId, clone(resultEntry));
        if (outbox.size > UNIFIED_LEADERBOARD_OUTBOX_MAX_ENTRIES) {
          const sorted = [...outbox.values()].sort((a, b) => a.createdAt - b.createdAt);
          const dropCount = sorted.length - UNIFIED_LEADERBOARD_OUTBOX_MAX_ENTRIES;
          let dropped = 0;
          for (const item of sorted) {
            if (dropped >= dropCount) break;
            if (item.status === 'CONFIRMED') {
              outbox.delete(item.commandId);
              dropped += 1;
            }
          }
        }
      }

      syncMeta = validateSyncStateRecord({
        ...syncMeta,
        ...metaPatch,
        key: 'primary',
        schemaVersion: syncMeta.schemaVersion,
        lastProjectionId: validProjection.id,
        lastProjectionAt: validProjection.capturedAt,
      }, syncMeta.deviceId);

      return {
        committed: true,
        projectionStored: true,
        outboxOutcome,
        entry: resultEntry,
      };
    },

    async listProjections(limit = UNIFIED_LEADERBOARD_MAX_PROJECTIONS) {
      const safeLimit = Math.max(1, Math.min(UNIFIED_LEADERBOARD_MAX_PROJECTIONS, Math.trunc(limit)));
      return [...projections.values()]
        .sort((a, b) => b.simulatedSeconds - a.simulatedSeconds || b.capturedAt - a.capturedAt)
        .slice(0, safeLimit)
        .map(clone);
    },

    async getLatestProjection() {
      const list = await this.listProjections(1);
      return list[0] ?? null;
    },

    async listOutbox() {
      return [...outbox.values()]
        .sort((a, b) => a.createdAt - b.createdAt)
        .map(clone);
    },

    async updateOutboxEntryAndMeta(entry, metaPatch) {
      const valid = validateOutboxEntry(entry);
      if (!valid) {
        throw new Error('Cannot persist malformed leaderboard outbox entry.');
      }
      outbox.set(valid.commandId, clone(valid));
      if (metaPatch) {
        syncMeta = validateSyncStateRecord({
          ...syncMeta,
          ...metaPatch,
          key: 'primary',
          schemaVersion: syncMeta.schemaVersion,
        }, syncMeta.deviceId);
      }
    },

    async putGlobalCache(record) {
      const valid = validateGlobalCacheRecord(record);
      if (!valid) return;
      globalCache.set(valid.cacheKey, clone(valid));
    },

    async getGlobalCache(cacheKey) {
      const raw = globalCache.get(cacheKey);
      return raw ? validateGlobalCacheRecord(raw) : null;
    },

    async getSyncState(fallbackDeviceId = 'local-device') {
      return clone(validateSyncStateRecord(syncMeta, fallbackDeviceId));
    },

    async patchSyncState(patch, fallbackDeviceId = 'local-device') {
      syncMeta = validateSyncStateRecord({
        ...syncMeta,
        ...patch,
        key: 'primary',
        schemaVersion: syncMeta.schemaVersion,
      }, fallbackDeviceId);
      return clone(syncMeta);
    },

    async clearAll() {
      projections.clear();
      outbox.clear();
      globalCache.clear();
      syncMeta = createDefaultSyncState(syncMeta.deviceId, syncMeta.seasonId);
    },
  };
}

function createIndexedDbBackend(getDb: () => Promise<IDBDatabase>): LeaderboardStoreBackend {
  return {
    mode: 'indexeddb',

    async commitProjectionWithOutbox(projection, outboxEntry, metaPatch) {
      const validProjection = validateProjectionRecord(projection);
      if (!validProjection) {
        return {
          committed: false,
          projectionStored: false,
          outboxOutcome: 'skipped',
          entry: null,
          reason: 'Invalid projection record rejected.',
        };
      }

      const validEntry = outboxEntry ? validateOutboxEntry(outboxEntry) : null;
      if (outboxEntry && !validEntry) {
        return {
          committed: false,
          projectionStored: false,
          outboxOutcome: 'skipped',
          entry: null,
          reason: 'Invalid outbox entry rejected.',
        };
      }

      const db = await getDb();
      const tx = db.transaction([STORE_PROJECTIONS, STORE_OUTBOX, STORE_SYNC_META], 'readwrite');
      const projStore = tx.objectStore(STORE_PROJECTIONS);
      const outboxStore = tx.objectStore(STORE_OUTBOX);
      const metaStore = tx.objectStore(STORE_SYNC_META);
      const done = idbTransactionDone(tx);

      let outboxOutcome: CommitProjectionResult['outboxOutcome'] = 'skipped';
      let resultEntry: LeaderboardOutboxEntry | null = null;

      if (validEntry) {
        const idempIdx = outboxStore.index('by_idempotencyKey');
        const existingRaw = await idbRequest(idempIdx.get(validEntry.idempotencyKey));
        const existing = validateOutboxEntry(existingRaw);
        if (existing) {
          if (existing.payloadHash !== validEntry.payloadHash) {
            tx.abort();
            await done.catch(() => {});
            return {
              committed: false,
              projectionStored: false,
              outboxOutcome: 'conflict',
              entry: existing,
              reason: `Idempotency hash conflict for key '${validEntry.idempotencyKey}'.`,
            };
          }
          outboxOutcome = 'duplicate';
          resultEntry = existing;
        } else {
          outboxOutcome = 'enqueued';
          resultEntry = validEntry;
          outboxStore.put(validEntry);
        }
      }

      projStore.put(validProjection);

      // Prune projections beyond 96 rolling buckets atomically.
      const allProjRaw = await idbRequest(projStore.getAll());
      const validAllProj = allProjRaw
        .map((item) => validateProjectionRecord(item))
        .filter((item): item is LeaderboardProjectionRecord => item !== null)
        .sort((a, b) => a.simulatedSeconds - b.simulatedSeconds || a.capturedAt - b.capturedAt);
      if (validAllProj.length > UNIFIED_LEADERBOARD_MAX_PROJECTIONS) {
        const dropCount = validAllProj.length - UNIFIED_LEADERBOARD_MAX_PROJECTIONS;
        for (let i = 0; i < dropCount; i += 1) {
          projStore.delete(validAllProj[i].id);
        }
      }

      // Prune oldest CONFIRMED outbox records if over cap (never drop pending/failed/conflict!).
      const allOutboxRaw = await idbRequest(outboxStore.getAll());
      if (allOutboxRaw.length > UNIFIED_LEADERBOARD_OUTBOX_MAX_ENTRIES) {
        const dropCount = allOutboxRaw.length - UNIFIED_LEADERBOARD_OUTBOX_MAX_ENTRIES;
        const confirmed = allOutboxRaw
          .map((item) => validateOutboxEntry(item))
          .filter((item): item is LeaderboardOutboxEntry => item !== null && item.status === 'CONFIRMED')
          .sort((a, b) => a.createdAt - b.createdAt);
        for (let i = 0; i < Math.min(dropCount, confirmed.length); i += 1) {
          outboxStore.delete(confirmed[i].commandId);
        }
      }

      const existingMetaRaw = await idbRequest(metaStore.get('primary'));
      const existingMeta = validateSyncStateRecord(existingMetaRaw);
      const nextMeta = validateSyncStateRecord({
        ...existingMeta,
        ...metaPatch,
        key: 'primary',
        schemaVersion: existingMeta.schemaVersion,
        lastProjectionId: validProjection.id,
        lastProjectionAt: validProjection.capturedAt,
      }, existingMeta.deviceId);
      metaStore.put(nextMeta);

      await done;

      return {
        committed: true,
        projectionStored: true,
        outboxOutcome,
        entry: resultEntry,
      };
    },

    async listProjections(limit = UNIFIED_LEADERBOARD_MAX_PROJECTIONS) {
      const safeLimit = Math.max(1, Math.min(UNIFIED_LEADERBOARD_MAX_PROJECTIONS, Math.trunc(limit)));
      const db = await getDb();
      const tx = db.transaction(STORE_PROJECTIONS, 'readonly');
      const raw = await idbRequest(tx.objectStore(STORE_PROJECTIONS).getAll());
      return raw
        .map((item) => validateProjectionRecord(item))
        .filter((item): item is LeaderboardProjectionRecord => item !== null)
        .sort((a, b) => b.simulatedSeconds - a.simulatedSeconds || b.capturedAt - a.capturedAt)
        .slice(0, safeLimit);
    },

    async getLatestProjection() {
      const list = await this.listProjections(1);
      return list[0] ?? null;
    },

    async listOutbox() {
      const db = await getDb();
      const tx = db.transaction(STORE_OUTBOX, 'readonly');
      const raw = await idbRequest(tx.objectStore(STORE_OUTBOX).getAll());
      return raw
        .map((item) => validateOutboxEntry(item))
        .filter((item): item is LeaderboardOutboxEntry => item !== null)
        .sort((a, b) => a.createdAt - b.createdAt);
    },

    async updateOutboxEntryAndMeta(entry, metaPatch) {
      const valid = validateOutboxEntry(entry);
      if (!valid) {
        throw new Error('Cannot persist malformed leaderboard outbox entry.');
      }
      const db = await getDb();
      const stores = metaPatch ? [STORE_OUTBOX, STORE_SYNC_META] : [STORE_OUTBOX];
      const tx = db.transaction(stores, 'readwrite');
      const done = idbTransactionDone(tx);
      tx.objectStore(STORE_OUTBOX).put(valid);
      if (metaPatch) {
        const metaStore = tx.objectStore(STORE_SYNC_META);
        const existingRaw = await idbRequest(metaStore.get('primary'));
        const existing = validateSyncStateRecord(existingRaw);
        metaStore.put(
          validateSyncStateRecord(
            { ...existing, ...metaPatch, key: 'primary', schemaVersion: existing.schemaVersion },
            existing.deviceId
          )
        );
      }
      await done;
    },

    async putGlobalCache(record) {
      const valid = validateGlobalCacheRecord(record);
      if (!valid) return;
      const db = await getDb();
      const tx = db.transaction(STORE_GLOBAL_CACHE, 'readwrite');
      const done = idbTransactionDone(tx);
      tx.objectStore(STORE_GLOBAL_CACHE).put(valid);
      await done;
    },

    async getGlobalCache(cacheKey) {
      const db = await getDb();
      const tx = db.transaction(STORE_GLOBAL_CACHE, 'readonly');
      const raw = await idbRequest(tx.objectStore(STORE_GLOBAL_CACHE).get(cacheKey));
      return validateGlobalCacheRecord(raw);
    },

    async getSyncState(fallbackDeviceId = 'local-device') {
      const db = await getDb();
      const tx = db.transaction(STORE_SYNC_META, 'readonly');
      const raw = await idbRequest(tx.objectStore(STORE_SYNC_META).get('primary'));
      return validateSyncStateRecord(raw, fallbackDeviceId);
    },

    async patchSyncState(patch, fallbackDeviceId = 'local-device') {
      const db = await getDb();
      const tx = db.transaction(STORE_SYNC_META, 'readwrite');
      const done = idbTransactionDone(tx);
      const metaStore = tx.objectStore(STORE_SYNC_META);
      const existingRaw = await idbRequest(metaStore.get('primary'));
      const existing = validateSyncStateRecord(existingRaw, fallbackDeviceId);
      const next = validateSyncStateRecord(
        { ...existing, ...patch, key: 'primary', schemaVersion: existing.schemaVersion },
        existing.deviceId
      );
      metaStore.put(next);
      await done;
      return next;
    },

    async clearAll() {
      const db = await getDb();
      const tx = db.transaction(
        [STORE_PROJECTIONS, STORE_OUTBOX, STORE_GLOBAL_CACHE, STORE_SYNC_META],
        'readwrite'
      );
      const done = idbTransactionDone(tx);
      tx.objectStore(STORE_PROJECTIONS).clear();
      tx.objectStore(STORE_OUTBOX).clear();
      tx.objectStore(STORE_GLOBAL_CACHE).clear();
      tx.objectStore(STORE_SYNC_META).clear();
      await done;
    },
  };
}

let singletonPromise: Promise<LeaderboardStoreBackend> | null = null;
let cachedFallback: LeaderboardStoreBackend | null = null;

/**
 * Resolves the authoritative durable leaderboard store backend.
 * Uses IndexedDB when available; gracefully falls back to memory if unavailable or blocked.
 */
export async function getLeaderboardStoreBackend(): Promise<LeaderboardStoreBackend> {
  if (!canUseIndexedDB()) {
    if (!cachedFallback) cachedFallback = createMemoryLeaderboardBackend();
    return cachedFallback;
  }

  if (!singletonPromise) {
    singletonPromise = (async () => {
      try {
        let dbInstance = await openLeaderboardDatabase();
        // Verify schema integrity once on open.
        const getDb = async (): Promise<IDBDatabase> => {
          try {
            // If database was closed during versionchange, reopen cleanly.
            const _ = dbInstance.name;
            void _;
            return dbInstance;
          } catch {
            dbInstance = await openLeaderboardDatabase();
            return dbInstance;
          }
        };
        return createIndexedDbBackend(getDb);
      } catch {
        if (!cachedFallback) cachedFallback = createMemoryLeaderboardBackend();
        return cachedFallback;
      }
    })();
  }

  return singletonPromise;
}

export function resetLeaderboardStoreSingletonForTests(): void {
  singletonPromise = null;
  cachedFallback = null;
}
