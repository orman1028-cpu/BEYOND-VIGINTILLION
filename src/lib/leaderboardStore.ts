/**
 * BEYOND VIGINTILLION — TRANSACTIONAL INDEXEDDB LEADERBOARD STORE
 *
 * Zero-dependency transactional IndexedDB persistence for Unified Leaderboard:
 *   - `projections`  : Local Live Projection snapshots (max 96 buckets; freely updatable per bucket)
 *   - `outbox`       : Immutable idempotent outbox queue (max 500 entries; owner-isolated)
 *   - `global_cache` : Offline-readable cache of verified server global pages
 *   - `sync_meta`    : Primary metadata + per-owner sync cursors & device registration flags
 *
 * DURABILITY GUARANTEE:
 *   - IndexedDB mode (`'indexeddb'`) ONLY resolves writes AFTER `tx.oncomplete`.
 *   - Memory fallback (`'memory-volatile'`) is EXPLICITLY labeled volatile (NOT durable).
 *   - Handles `QuotaExceededError`, `AbortError`, and `onblocked` explicitly.
 *   - `clearLocalProjectionsForReset()` NEVER clears pending/submitted/failed/conflict outbox,
 *     verified global cache, device UUID, or sync metadata.
 */

import {
  UNIFIED_LEADERBOARD_MAX_PROJECTIONS,
  UNIFIED_LEADERBOARD_OUTBOX_MAX_ENTRIES,
  buildOwnerMetaKey,
  createDefaultOwnerSyncState,
  createDefaultSyncState,
  validateGlobalCacheRecord,
  validateOutboxEntry,
  validateOwnerSyncStateRecord,
  validateProjectionRecord,
  validateSyncStateRecord,
  type GlobalLeaderboardCacheRecord,
  type LeaderboardErrorCode,
  type LeaderboardOutboxEntry,
  type LeaderboardOwnerSyncStateRecord,
  type LeaderboardProjectionRecord,
  type LeaderboardSyncStateRecord,
} from './leaderboardContract';

import {
  CAUSAL_OUTBOX_MAX_ENTRIES,
  claimAnonymousCausalEntries,
  validateCausalOutboxEntry,
  type CausalSyncOutboxEntry,
} from '../engine/causal/syncOutboxBridge';
import {
  validateAvatarMediaRecord,
  validateProfileSyncQueueEntry,
  type PlayerAvatarMediaRecord,
  type PlayerProfileSyncQueueEntry,
} from './playerProfileSync';

export const LEADERBOARD_IDB_NAME = 'bv_unified_leaderboard_v1';
export const LEADERBOARD_IDB_VERSION = 4;

const STORE_PROJECTIONS = 'projections';
const STORE_OUTBOX = 'outbox';
const STORE_GLOBAL_CACHE = 'global_cache';
const STORE_SYNC_META = 'sync_meta';
const STORE_DOMAIN_OUTBOX = 'domain_outbox';
const STORE_PROFILE_MEDIA = 'profile_media';
const STORE_PROFILE_OUTBOX = 'profile_outbox';

export type DurableStorageMode = 'indexeddb' | 'memory-volatile';

export interface StorageFailureInfo {
  code: LeaderboardErrorCode;
  message: string;
}

export interface CommitProjectionResult {
  committed: boolean;
  projectionStored: boolean;
  outboxOutcome: 'enqueued' | 'duplicate' | 'conflict' | 'skipped';
  entry: LeaderboardOutboxEntry | null;
  errorCode?: LeaderboardErrorCode;
  reason?: string;
}

export interface ResetProjectionsResult {
  committed: boolean;
  resetGeneration: number;
  lastResetAt: number;
  preservedOutboxCount: number;
  errorCode?: LeaderboardErrorCode;
  reason?: string;
}

export interface LeaderboardStoreBackend {
  readonly mode: DurableStorageMode;
  getLastStorageError(): StorageFailureInfo | null;
  saveProjectionOnly(
    projection: LeaderboardProjectionRecord,
    metaPatch?: Partial<LeaderboardSyncStateRecord>
  ): Promise<CommitProjectionResult>;
  commitProjectionWithOutbox(
    projection: LeaderboardProjectionRecord,
    outboxEntry: LeaderboardOutboxEntry | null,
    metaPatch: Partial<LeaderboardSyncStateRecord>
  ): Promise<CommitProjectionResult>;
  listProjections(limit?: number): Promise<LeaderboardProjectionRecord[]>;
  getLatestProjection(): Promise<LeaderboardProjectionRecord | null>;
  listOutbox(ownerFilter?: string | null): Promise<LeaderboardOutboxEntry[]>;
  updateOutboxEntryAndMeta(
    entry: LeaderboardOutboxEntry,
    metaPatch?: Partial<LeaderboardSyncStateRecord>,
    ownerPatch?: { ownerUserId: string; patch: Partial<LeaderboardOwnerSyncStateRecord> }
  ): Promise<void>;
  putGlobalCache(record: GlobalLeaderboardCacheRecord): Promise<void>;
  getGlobalCache(cacheKey: string): Promise<GlobalLeaderboardCacheRecord | null>;
  getSyncState(fallbackDeviceId?: string): Promise<LeaderboardSyncStateRecord>;
  patchSyncState(
    patch: Partial<LeaderboardSyncStateRecord>,
    fallbackDeviceId?: string
  ): Promise<LeaderboardSyncStateRecord>;
  getOwnerSyncState(
    ownerUserId: string,
    fallbackDeviceId?: string
  ): Promise<LeaderboardOwnerSyncStateRecord>;
  patchOwnerSyncState(
    ownerUserId: string,
    patch: Partial<LeaderboardOwnerSyncStateRecord>,
    fallbackDeviceId?: string
  ): Promise<LeaderboardOwnerSyncStateRecord>;
  clearLocalProjectionsForReset(resetAtMs?: number): Promise<ResetProjectionsResult>;
  // v3 durable domain outbox (causal.*)
  enqueueDomainOutboxEntry(
    entry: CausalSyncOutboxEntry
  ): Promise<{ committed: boolean; outcome: 'enqueued' | 'duplicate' | 'conflict' | 'rejected'; entry: CausalSyncOutboxEntry | null; errorCode?: LeaderboardErrorCode; reason?: string }>;
  listDomainOutbox(ownerFilter?: string | null): Promise<CausalSyncOutboxEntry[]>;
  updateDomainOutboxEntry(entry: CausalSyncOutboxEntry): Promise<void>;
  claimAnonymousDomainOutbox(ownerUserId: string, claimedAtMs?: number): Promise<number>;
  // v3 durable player avatar media (NEVER placed into domain RPC payloads)
  putProfileMedia(record: PlayerAvatarMediaRecord): Promise<boolean>;
  getProfileMedia(mediaId: string, ownerFilter?: string | null): Promise<PlayerAvatarMediaRecord | null>;
  deleteProfileMedia(mediaId: string): Promise<void>;
  listProfileMedia(): Promise<PlayerAvatarMediaRecord[]>;
  // v3 durable local-first profile revision sync queue
  putProfileOutboxEntry(entry: PlayerProfileSyncQueueEntry): Promise<void>;
  listProfileOutbox(ownerFilter?: string | null): Promise<PlayerProfileSyncQueueEntry[]>;
  clearAll(): Promise<void>;
}

function classifyStorageError(err: unknown): StorageFailureInfo {
  const rec = err && typeof err === 'object' ? (err as { name?: unknown; message?: unknown }) : {};
  const name = typeof rec.name === 'string' ? rec.name : '';
  const msg = typeof rec.message === 'string' ? rec.message.trim() : '';
  if (name === 'QuotaExceededError' || /quota/i.test(msg)) {
    return {
      code: 'STORAGE_QUOTA_EXCEEDED',
      message: msg || 'IndexedDB storage quota exceeded.',
    };
  }
  if (/blocked/i.test(msg)) {
    return {
      code: 'STORAGE_BLOCKED',
      message: msg || 'IndexedDB database is blocked by another open tab.',
    };
  }
  return {
    code: 'STORAGE_ERROR',
    message: msg || name || 'IndexedDB transaction failed.',
  };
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
    let settled = false;
    const req = indexedDB.open(LEADERBOARD_IDB_NAME, LEADERBOARD_IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const upgradeTx = req.transaction;
      if (!db.objectStoreNames.contains(STORE_PROJECTIONS)) {
        const store = db.createObjectStore(STORE_PROJECTIONS, { keyPath: 'id' });
        store.createIndex('by_bucket', 'bucket', { unique: false });
        store.createIndex('by_capturedAt', 'capturedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        const store = db.createObjectStore(STORE_OUTBOX, { keyPath: 'commandId' });
        store.createIndex('by_idempotencyKey', 'idempotencyKey', { unique: true });
        store.createIndex('by_status', 'status', { unique: false });
        store.createIndex('by_ownerUserId', 'ownerUserId', { unique: false });
      } else if (upgradeTx) {
        const outboxStore = upgradeTx.objectStore(STORE_OUTBOX);
        if (!outboxStore.indexNames.contains('by_ownerUserId')) {
          outboxStore.createIndex('by_ownerUserId', 'ownerUserId', { unique: false });
        }
      }
      if (!db.objectStoreNames.contains(STORE_GLOBAL_CACHE)) {
        db.createObjectStore(STORE_GLOBAL_CACHE, { keyPath: 'cacheKey' });
      }
      if (!db.objectStoreNames.contains(STORE_SYNC_META)) {
        db.createObjectStore(STORE_SYNC_META, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_DOMAIN_OUTBOX)) {
        const domainStore = db.createObjectStore(STORE_DOMAIN_OUTBOX, { keyPath: 'commandId' });
        domainStore.createIndex('by_idempotencyKey', 'idempotencyKey', { unique: true });
        domainStore.createIndex('by_status', 'status', { unique: false });
        domainStore.createIndex('by_ownerUserId', 'ownerUserId', { unique: false });
        domainStore.createIndex('by_createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_PROFILE_MEDIA)) {
        const mediaStore = db.createObjectStore(STORE_PROFILE_MEDIA, { keyPath: 'mediaId' });
        mediaStore.createIndex('by_owner_mediaId', ['ownerUserId', 'mediaId'], { unique: false });
      } else if (upgradeTx) {
        const mediaStore = upgradeTx.objectStore(STORE_PROFILE_MEDIA);
        if (!mediaStore.indexNames.contains('by_owner_mediaId')) {
          mediaStore.createIndex('by_owner_mediaId', ['ownerUserId', 'mediaId'], { unique: false });
        }
      }
      if (!db.objectStoreNames.contains(STORE_PROFILE_OUTBOX)) {
        const profileStore = db.createObjectStore(STORE_PROFILE_OUTBOX, { keyPath: 'revisionId' });
        profileStore.createIndex('by_status', 'status', { unique: false });
        profileStore.createIndex('by_ownerUserId', 'ownerUserId', { unique: false });
      }
    };
    req.onsuccess = () => {
      if (settled) {
        try {
          req.result.close();
        } catch {
          // Ignore close errors.
        }
        return;
      }
      settled = true;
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
    req.onerror = () => {
      if (settled) return;
      settled = true;
      reject(req.error ?? new Error('Unable to open IndexedDB.'));
    };
    req.onblocked = () => {
      if (settled) return;
      settled = true;
      reject(new Error('IndexedDB open blocked by another tab.'));
    };
  });
}

function pruneProjectionsMap(projections: Map<string, LeaderboardProjectionRecord>): void {
  if (projections.size <= UNIFIED_LEADERBOARD_MAX_PROJECTIONS) return;
  const sorted = [...projections.values()].sort(
    (a, b) => a.simulatedSeconds - b.simulatedSeconds || a.capturedAt - b.capturedAt
  );
  const dropCount = sorted.length - UNIFIED_LEADERBOARD_MAX_PROJECTIONS;
  for (let i = 0; i < dropCount; i += 1) {
    projections.delete(sorted[i].id);
  }
}

/**
 * Pure transactional in-memory backend (explicitly labeled `'memory-volatile'`, NOT durable).
 * Used as fallback when IndexedDB is unavailable/blocked and in automated unit tests.
 */
export function createMemoryLeaderboardBackend(
  initialError: StorageFailureInfo | null = null
): LeaderboardStoreBackend {
  const projections = new Map<string, LeaderboardProjectionRecord>();
  const outbox = new Map<string, LeaderboardOutboxEntry>();
  const globalCache = new Map<string, GlobalLeaderboardCacheRecord>();
  const ownerMeta = new Map<string, LeaderboardOwnerSyncStateRecord>();
  const domainOutbox = new Map<string, CausalSyncOutboxEntry>();
  const profileMedia = new Map<string, PlayerAvatarMediaRecord>();
  const profileOutbox = new Map<string, PlayerProfileSyncQueueEntry>();
  let syncMeta: LeaderboardSyncStateRecord = createDefaultSyncState();
  let lastStorageError: StorageFailureInfo | null = initialError;

  function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
  }

  return {
    mode: 'memory-volatile',

    getLastStorageError() {
      return lastStorageError ? { ...lastStorageError } : null;
    },

    async saveProjectionOnly(projection, metaPatch = {}) {
      const validProjection = validateProjectionRecord(projection);
      if (!validProjection) {
        return {
          committed: false,
          projectionStored: false,
          outboxOutcome: 'skipped',
          entry: null,
          errorCode: 'MALFORMED_PAYLOAD',
          reason: 'Invalid projection record rejected.',
        };
      }
      projections.set(validProjection.id, clone(validProjection));
      pruneProjectionsMap(projections);
      syncMeta = validateSyncStateRecord(
        {
          ...syncMeta,
          ...metaPatch,
          key: 'primary',
          lastProjectionId: validProjection.id,
          lastProjectionAt: validProjection.capturedAt,
        },
        syncMeta.deviceId
      );
      return {
        committed: true,
        projectionStored: true,
        outboxOutcome: 'skipped',
        entry: null,
      };
    },

    async commitProjectionWithOutbox(projection, outboxEntry, metaPatch) {
      const validProjection = validateProjectionRecord(projection);
      if (!validProjection) {
        return {
          committed: false,
          projectionStored: false,
          outboxOutcome: 'skipped',
          entry: null,
          errorCode: 'MALFORMED_PAYLOAD',
          reason: 'Invalid projection record rejected.',
        };
      }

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
            errorCode: 'MALFORMED_PAYLOAD',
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
              errorCode: 'CONFLICT_IDEMPOTENCY',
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
      pruneProjectionsMap(projections);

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

      syncMeta = validateSyncStateRecord(
        {
          ...syncMeta,
          ...metaPatch,
          key: 'primary',
          lastProjectionId: validProjection.id,
          lastProjectionAt: validProjection.capturedAt,
        },
        syncMeta.deviceId
      );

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

    async listOutbox(ownerFilter) {
      const all = [...outbox.values()].sort((a, b) => a.createdAt - b.createdAt);
      if (ownerFilter === undefined) return all.map(clone);
      const normalized = ownerFilter === null ? null : ownerFilter.trim().toLowerCase();
      return all.filter((item) => item.ownerUserId === normalized).map(clone);
    },

    async updateOutboxEntryAndMeta(entry, metaPatch, ownerPatch) {
      const valid = validateOutboxEntry(entry);
      if (!valid) {
        throw new Error('Cannot persist malformed leaderboard outbox entry.');
      }
      outbox.set(valid.commandId, clone(valid));
      if (metaPatch) {
        syncMeta = validateSyncStateRecord(
          {
            ...syncMeta,
            ...metaPatch,
            key: 'primary',
          },
          syncMeta.deviceId
        );
      }
      if (ownerPatch) {
        const key = buildOwnerMetaKey(ownerPatch.ownerUserId);
        const existing =
          ownerMeta.get(key) ?? createDefaultOwnerSyncState(ownerPatch.ownerUserId, syncMeta.deviceId);
        ownerMeta.set(
          key,
          validateOwnerSyncStateRecord(
            { ...existing, ...ownerPatch.patch, key, ownerUserId: existing.ownerUserId },
            existing.ownerUserId,
            syncMeta.deviceId
          )
        );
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

    async getSyncState(fallbackDeviceId) {
      return clone(validateSyncStateRecord(syncMeta, fallbackDeviceId ?? syncMeta.deviceId));
    },

    async patchSyncState(patch, fallbackDeviceId) {
      syncMeta = validateSyncStateRecord(
        {
          ...syncMeta,
          ...patch,
          key: 'primary',
        },
        fallbackDeviceId ?? syncMeta.deviceId
      );
      return clone(syncMeta);
    },

    async getOwnerSyncState(ownerUserId, fallbackDeviceId) {
      const key = buildOwnerMetaKey(ownerUserId);
      const raw = ownerMeta.get(key);
      return clone(
        validateOwnerSyncStateRecord(raw, ownerUserId, fallbackDeviceId ?? syncMeta.deviceId)
      );
    },

    async patchOwnerSyncState(ownerUserId, patch, fallbackDeviceId) {
      const key = buildOwnerMetaKey(ownerUserId);
      const existing = ownerMeta.get(key);
      const next = validateOwnerSyncStateRecord(
        {
          ...(existing ?? createDefaultOwnerSyncState(ownerUserId, fallbackDeviceId ?? syncMeta.deviceId)),
          ...patch,
          key,
          ownerUserId: ownerUserId.trim().toLowerCase(),
        },
        ownerUserId,
        fallbackDeviceId ?? syncMeta.deviceId
      );
      ownerMeta.set(key, clone(next));
      return clone(next);
    },

    async clearLocalProjectionsForReset(resetAtMs = Date.now()) {
      projections.clear();
      const nextGeneration = syncMeta.resetGeneration + 1;
      syncMeta = validateSyncStateRecord(
        {
          ...syncMeta,
          resetGeneration: nextGeneration,
          lastResetAt: resetAtMs,
          lastProjectionId: null,
          lastProjectionAt: null,
          localLeagueUpdatedAt: null,
        },
        syncMeta.deviceId
      );
      return {
        committed: true,
        resetGeneration: nextGeneration,
        lastResetAt: resetAtMs,
        preservedOutboxCount: outbox.size,
      };
    },

    async enqueueDomainOutboxEntry(entry) {
      const valid = validateCausalOutboxEntry(entry);
      if (!valid) {
        return { committed: false, outcome: 'rejected', entry: null, errorCode: 'MALFORMED_PAYLOAD', reason: 'Invalid domain outbox entry.' };
      }
      const existing = [...domainOutbox.values()].find((item) => item.idempotencyKey === valid.idempotencyKey);
      if (existing) {
        if (existing.payloadHash !== valid.payloadHash) {
          return { committed: false, outcome: 'conflict', entry: clone(existing), errorCode: 'CONFLICT_IDEMPOTENCY', reason: `Idempotency hash conflict for '${valid.idempotencyKey}'.` };
        }
        return { committed: true, outcome: 'duplicate', entry: clone(existing) };
      }
      domainOutbox.set(valid.commandId, clone(valid));
      if (domainOutbox.size > CAUSAL_OUTBOX_MAX_ENTRIES) {
        const sorted = [...domainOutbox.values()].sort((a, b) => a.createdAt - b.createdAt);
        let drop = sorted.length - CAUSAL_OUTBOX_MAX_ENTRIES;
        for (const item of sorted) {
          if (drop <= 0) break;
          if (item.status === 'CONFIRMED') {
            domainOutbox.delete(item.commandId);
            drop -= 1;
          }
        }
      }
      return { committed: true, outcome: 'enqueued', entry: clone(valid) };
    },

    async listDomainOutbox(ownerFilter) {
      const all = [...domainOutbox.values()].sort((a, b) => a.createdAt - b.createdAt || a.contextVersion - b.contextVersion);
      if (ownerFilter === undefined) return all.map(clone);
      const normalized = ownerFilter === null ? null : ownerFilter.trim().toLowerCase();
      return all.filter((item) => item.ownerUserId === normalized).map(clone);
    },

    async updateDomainOutboxEntry(entry) {
      const valid = validateCausalOutboxEntry(entry);
      if (!valid) throw new Error('Cannot persist malformed domain outbox entry.');
      domainOutbox.set(valid.commandId, clone(valid));
    },

    async claimAnonymousDomainOutbox(ownerUserId, claimedAtMs = Date.now()) {
      const result = claimAnonymousCausalEntries([...domainOutbox.values()], ownerUserId, claimedAtMs);
      if (result.claimedCount > 0) {
        for (const item of result.entries) {
          domainOutbox.set(item.commandId, clone(item));
        }
      }
      return result.claimedCount;
    },

    async putProfileMedia(record) {
      const valid = validateAvatarMediaRecord(record);
      if (!valid) return false;
      profileMedia.set(valid.mediaId, clone(valid));
      return true;
    },

    async getProfileMedia(mediaId, ownerFilter) {
      const found = profileMedia.get(mediaId);
      if (ownerFilter !== undefined) {
        const expectedOwner = ownerFilter === null ? null : ownerFilter.trim().toLowerCase();
        if ((found?.ownerUserId?.trim().toLowerCase() ?? null) !== expectedOwner) return null;
      }
      return found ? clone(found) : null;
    },

    async deleteProfileMedia(mediaId) {
      profileMedia.delete(mediaId);
    },

    async listProfileMedia() {
      return [...profileMedia.values()].map(clone);
    },

    async putProfileOutboxEntry(entry) {
      const valid = validateProfileSyncQueueEntry(entry);
      if (!valid) throw new Error('Cannot persist malformed profile outbox entry.');
      profileOutbox.set(valid.revisionId, clone(valid));
    },

    async listProfileOutbox(ownerFilter) {
      const all = [...profileOutbox.values()].sort((a, b) => a.profileVersion - b.profileVersion || a.createdAt - b.createdAt);
      if (ownerFilter === undefined) return all.map(clone);
      const normalized = ownerFilter === null ? null : ownerFilter.trim().toLowerCase();
      return all.filter((item) => item.ownerUserId === normalized).map(clone);
    },

    async clearAll() {
      projections.clear();
      outbox.clear();
      globalCache.clear();
      ownerMeta.clear();
      domainOutbox.clear();
      profileMedia.clear();
      profileOutbox.clear();
      syncMeta = createDefaultSyncState(syncMeta.deviceId, syncMeta.seasonId);
      lastStorageError = null;
    },
  };
}

function createIndexedDbBackend(getDb: () => Promise<IDBDatabase>): LeaderboardStoreBackend {
  let lastStorageError: StorageFailureInfo | null = null;

  return {
    mode: 'indexeddb',

    getLastStorageError() {
      return lastStorageError ? { ...lastStorageError } : null;
    },

    async saveProjectionOnly(projection, metaPatch = {}) {
      const validProjection = validateProjectionRecord(projection);
      if (!validProjection) {
        return {
          committed: false,
          projectionStored: false,
          outboxOutcome: 'skipped',
          entry: null,
          errorCode: 'MALFORMED_PAYLOAD',
          reason: 'Invalid projection record rejected.',
        };
      }

      try {
        const db = await getDb();
        const tx = db.transaction([STORE_PROJECTIONS, STORE_SYNC_META], 'readwrite');
        const projStore = tx.objectStore(STORE_PROJECTIONS);
        const metaStore = tx.objectStore(STORE_SYNC_META);
        const done = idbTransactionDone(tx);

        projStore.put(validProjection);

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

        const existingMetaRaw = await idbRequest(metaStore.get('primary'));
        const existingMeta = validateSyncStateRecord(existingMetaRaw);
        metaStore.put(
          validateSyncStateRecord(
            {
              ...existingMeta,
              ...metaPatch,
              key: 'primary',
              lastProjectionId: validProjection.id,
              lastProjectionAt: validProjection.capturedAt,
            },
            existingMeta.deviceId
          )
        );

        await done;
        lastStorageError = null;
        return {
          committed: true,
          projectionStored: true,
          outboxOutcome: 'skipped',
          entry: null,
        };
      } catch (err) {
        const info = classifyStorageError(err);
        lastStorageError = info;
        return {
          committed: false,
          projectionStored: false,
          outboxOutcome: 'skipped',
          entry: null,
          errorCode: info.code,
          reason: info.message,
        };
      }
    },

    async commitProjectionWithOutbox(projection, outboxEntry, metaPatch) {
      const validProjection = validateProjectionRecord(projection);
      if (!validProjection) {
        return {
          committed: false,
          projectionStored: false,
          outboxOutcome: 'skipped',
          entry: null,
          errorCode: 'MALFORMED_PAYLOAD',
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
          errorCode: 'MALFORMED_PAYLOAD',
          reason: 'Invalid outbox entry rejected.',
        };
      }

      try {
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
                errorCode: 'CONFLICT_IDEMPOTENCY',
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

        // Only prune oldest CONFIRMED outbox records; NEVER drop pending/submitted/failed/conflict.
        const allOutboxRaw = await idbRequest(outboxStore.getAll());
        if (allOutboxRaw.length > UNIFIED_LEADERBOARD_OUTBOX_MAX_ENTRIES) {
          const dropCount = allOutboxRaw.length - UNIFIED_LEADERBOARD_OUTBOX_MAX_ENTRIES;
          const confirmed = allOutboxRaw
            .map((item) => validateOutboxEntry(item))
            .filter(
              (item): item is LeaderboardOutboxEntry => item !== null && item.status === 'CONFIRMED'
            )
            .sort((a, b) => a.createdAt - b.createdAt);
          for (let i = 0; i < Math.min(dropCount, confirmed.length); i += 1) {
            outboxStore.delete(confirmed[i].commandId);
          }
        }

        const existingMetaRaw = await idbRequest(metaStore.get('primary'));
        const existingMeta = validateSyncStateRecord(existingMetaRaw);
        metaStore.put(
          validateSyncStateRecord(
            {
              ...existingMeta,
              ...metaPatch,
              key: 'primary',
              lastProjectionId: validProjection.id,
              lastProjectionAt: validProjection.capturedAt,
            },
            existingMeta.deviceId
          )
        );

        await done;
        lastStorageError = null;
        return {
          committed: true,
          projectionStored: true,
          outboxOutcome,
          entry: resultEntry,
        };
      } catch (err) {
        const info = classifyStorageError(err);
        lastStorageError = info;
        return {
          committed: false,
          projectionStored: false,
          outboxOutcome: 'skipped',
          entry: null,
          errorCode: info.code,
          reason: info.message,
        };
      }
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

    async listOutbox(ownerFilter) {
      const db = await getDb();
      const tx = db.transaction(STORE_OUTBOX, 'readonly');
      const raw = await idbRequest(tx.objectStore(STORE_OUTBOX).getAll());
      const valid = raw
        .map((item) => validateOutboxEntry(item))
        .filter((item): item is LeaderboardOutboxEntry => item !== null)
        .sort((a, b) => a.createdAt - b.createdAt);
      if (ownerFilter === undefined) return valid;
      const normalized = ownerFilter === null ? null : ownerFilter.trim().toLowerCase();
      return valid.filter((item) => item.ownerUserId === normalized);
    },

    async updateOutboxEntryAndMeta(entry, metaPatch, ownerPatch) {
      const valid = validateOutboxEntry(entry);
      if (!valid) {
        throw new Error('Cannot persist malformed leaderboard outbox entry.');
      }
      try {
        const db = await getDb();
        const stores = metaPatch || ownerPatch ? [STORE_OUTBOX, STORE_SYNC_META] : [STORE_OUTBOX];
        const tx = db.transaction(stores, 'readwrite');
        const done = idbTransactionDone(tx);
        tx.objectStore(STORE_OUTBOX).put(valid);
        if (metaPatch || ownerPatch) {
          const metaStore = tx.objectStore(STORE_SYNC_META);
          const existingRaw = await idbRequest(metaStore.get('primary'));
          const existing = validateSyncStateRecord(existingRaw);
          if (metaPatch) {
            metaStore.put(
              validateSyncStateRecord(
                { ...existing, ...metaPatch, key: 'primary' },
                existing.deviceId
              )
            );
          }
          if (ownerPatch) {
            const ownerKey = buildOwnerMetaKey(ownerPatch.ownerUserId);
            const existingOwnerRaw = await idbRequest(metaStore.get(ownerKey));
            const existingOwner = validateOwnerSyncStateRecord(
              existingOwnerRaw,
              ownerPatch.ownerUserId,
              existing.deviceId
            );
            metaStore.put(
              validateOwnerSyncStateRecord(
                { ...existingOwner, ...ownerPatch.patch, key: ownerKey },
                ownerPatch.ownerUserId,
                existing.deviceId
              )
            );
          }
        }
        await done;
        lastStorageError = null;
      } catch (err) {
        lastStorageError = classifyStorageError(err);
        throw err;
      }
    },

    async putGlobalCache(record) {
      const valid = validateGlobalCacheRecord(record);
      if (!valid) return;
      try {
        const db = await getDb();
        const tx = db.transaction(STORE_GLOBAL_CACHE, 'readwrite');
        const done = idbTransactionDone(tx);
        tx.objectStore(STORE_GLOBAL_CACHE).put(valid);
        await done;
        lastStorageError = null;
      } catch (err) {
        lastStorageError = classifyStorageError(err);
        throw err;
      }
    },

    async getGlobalCache(cacheKey) {
      const db = await getDb();
      const tx = db.transaction(STORE_GLOBAL_CACHE, 'readonly');
      const raw = await idbRequest(tx.objectStore(STORE_GLOBAL_CACHE).get(cacheKey));
      return validateGlobalCacheRecord(raw);
    },

    async getSyncState(fallbackDeviceId) {
      const db = await getDb();
      const tx = db.transaction(STORE_SYNC_META, 'readonly');
      const raw = await idbRequest(tx.objectStore(STORE_SYNC_META).get('primary'));
      return validateSyncStateRecord(raw, fallbackDeviceId);
    },

    async patchSyncState(patch, fallbackDeviceId) {
      try {
        const db = await getDb();
        const tx = db.transaction(STORE_SYNC_META, 'readwrite');
        const done = idbTransactionDone(tx);
        const metaStore = tx.objectStore(STORE_SYNC_META);
        const existingRaw = await idbRequest(metaStore.get('primary'));
        const existing = validateSyncStateRecord(existingRaw, fallbackDeviceId);
        const next = validateSyncStateRecord(
          { ...existing, ...patch, key: 'primary' },
          existing.deviceId
        );
        metaStore.put(next);
        await done;
        lastStorageError = null;
        return next;
      } catch (err) {
        lastStorageError = classifyStorageError(err);
        throw err;
      }
    },

    async getOwnerSyncState(ownerUserId, fallbackDeviceId) {
      const db = await getDb();
      const tx = db.transaction(STORE_SYNC_META, 'readonly');
      const metaStore = tx.objectStore(STORE_SYNC_META);
      const [primaryRaw, ownerRaw] = await Promise.all([
        idbRequest(metaStore.get('primary')),
        idbRequest(metaStore.get(buildOwnerMetaKey(ownerUserId))),
      ]);
      const primary = validateSyncStateRecord(primaryRaw, fallbackDeviceId);
      return validateOwnerSyncStateRecord(ownerRaw, ownerUserId, primary.deviceId);
    },

    async patchOwnerSyncState(ownerUserId, patch, fallbackDeviceId) {
      try {
        const db = await getDb();
        const tx = db.transaction(STORE_SYNC_META, 'readwrite');
        const done = idbTransactionDone(tx);
        const metaStore = tx.objectStore(STORE_SYNC_META);
        const ownerKey = buildOwnerMetaKey(ownerUserId);
        const [primaryRaw, ownerRaw] = await Promise.all([
          idbRequest(metaStore.get('primary')),
          idbRequest(metaStore.get(ownerKey)),
        ]);
        const primary = validateSyncStateRecord(primaryRaw, fallbackDeviceId);
        const existing = validateOwnerSyncStateRecord(ownerRaw, ownerUserId, primary.deviceId);
        const next = validateOwnerSyncStateRecord(
          { ...existing, ...patch, key: ownerKey },
          ownerUserId,
          primary.deviceId
        );
        metaStore.put(next);
        await done;
        lastStorageError = null;
        return next;
      } catch (err) {
        lastStorageError = classifyStorageError(err);
        throw err;
      }
    },

    async clearLocalProjectionsForReset(resetAtMs = Date.now()) {
      try {
        const db = await getDb();
        const tx = db.transaction([STORE_PROJECTIONS, STORE_OUTBOX, STORE_SYNC_META], 'readwrite');
        const done = idbTransactionDone(tx);
        const projStore = tx.objectStore(STORE_PROJECTIONS);
        const outboxStore = tx.objectStore(STORE_OUTBOX);
        const metaStore = tx.objectStore(STORE_SYNC_META);

        const [existingMetaRaw, outboxCount] = await Promise.all([
          idbRequest(metaStore.get('primary')),
          idbRequest(outboxStore.count()),
        ]);
        const existingMeta = validateSyncStateRecord(existingMetaRaw);
        const nextGeneration = existingMeta.resetGeneration + 1;

        // Clear ONLY local game projections; preserve outbox, global_cache, device UUID, and cursors.
        projStore.clear();
        metaStore.put(
          validateSyncStateRecord(
            {
              ...existingMeta,
              resetGeneration: nextGeneration,
              lastResetAt: resetAtMs,
              lastProjectionId: null,
              lastProjectionAt: null,
              localLeagueUpdatedAt: null,
            },
            existingMeta.deviceId
          )
        );
        await done;
        lastStorageError = null;
        return {
          committed: true,
          resetGeneration: nextGeneration,
          lastResetAt: resetAtMs,
          preservedOutboxCount: outboxCount,
        };
      } catch (err) {
        const info = classifyStorageError(err);
        lastStorageError = info;
        return {
          committed: false,
          resetGeneration: 0,
          lastResetAt: resetAtMs,
          preservedOutboxCount: 0,
          errorCode: info.code,
          reason: info.message,
        };
      }
    },

    async enqueueDomainOutboxEntry(entry) {
      const valid = validateCausalOutboxEntry(entry);
      if (!valid) {
        return { committed: false, outcome: 'rejected', entry: null, errorCode: 'MALFORMED_PAYLOAD', reason: 'Invalid domain outbox entry.' };
      }
      try {
        const db = await getDb();
        const tx = db.transaction(STORE_DOMAIN_OUTBOX, 'readwrite');
        const store = tx.objectStore(STORE_DOMAIN_OUTBOX);
        const done = idbTransactionDone(tx);
        const existingRaw = await idbRequest(store.index('by_idempotencyKey').get(valid.idempotencyKey));
        const existing = validateCausalOutboxEntry(existingRaw);
        if (existing) {
          await done;
          if (existing.payloadHash !== valid.payloadHash) {
            return { committed: false, outcome: 'conflict', entry: existing, errorCode: 'CONFLICT_IDEMPOTENCY', reason: `Idempotency hash conflict for '${valid.idempotencyKey}'.` };
          }
          return { committed: true, outcome: 'duplicate', entry: existing };
        }
        store.put(valid);
        const allRaw = await idbRequest(store.getAll());
        if (allRaw.length > CAUSAL_OUTBOX_MAX_ENTRIES) {
          const dropCount = allRaw.length - CAUSAL_OUTBOX_MAX_ENTRIES;
          const confirmed = allRaw
            .map((item) => validateCausalOutboxEntry(item))
            .filter((item): item is CausalSyncOutboxEntry => item !== null && item.status === 'CONFIRMED')
            .sort((a, b) => a.createdAt - b.createdAt);
          for (let i = 0; i < Math.min(dropCount, confirmed.length); i += 1) {
            store.delete(confirmed[i].commandId);
          }
        }
        await done;
        lastStorageError = null;
        return { committed: true, outcome: 'enqueued', entry: valid };
      } catch (err) {
        const info = classifyStorageError(err);
        lastStorageError = info;
        return { committed: false, outcome: 'rejected', entry: null, errorCode: info.code, reason: info.message };
      }
    },

    async listDomainOutbox(ownerFilter) {
      const db = await getDb();
      const tx = db.transaction(STORE_DOMAIN_OUTBOX, 'readonly');
      const raw = await idbRequest(tx.objectStore(STORE_DOMAIN_OUTBOX).getAll());
      const valid = raw
        .map((item) => validateCausalOutboxEntry(item))
        .filter((item): item is CausalSyncOutboxEntry => item !== null)
        .sort((a, b) => a.createdAt - b.createdAt || a.contextVersion - b.contextVersion);
      if (ownerFilter === undefined) return valid;
      const normalized = ownerFilter === null ? null : ownerFilter.trim().toLowerCase();
      return valid.filter((item) => item.ownerUserId === normalized);
    },

    async updateDomainOutboxEntry(entry) {
      const valid = validateCausalOutboxEntry(entry);
      if (!valid) throw new Error('Cannot persist malformed domain outbox entry.');
      try {
        const db = await getDb();
        const tx = db.transaction(STORE_DOMAIN_OUTBOX, 'readwrite');
        const done = idbTransactionDone(tx);
        tx.objectStore(STORE_DOMAIN_OUTBOX).put(valid);
        await done;
        lastStorageError = null;
      } catch (err) {
        lastStorageError = classifyStorageError(err);
        throw err;
      }
    },

    async claimAnonymousDomainOutbox(ownerUserId, claimedAtMs = Date.now()) {
      try {
        const db = await getDb();
        const tx = db.transaction(STORE_DOMAIN_OUTBOX, 'readwrite');
        const store = tx.objectStore(STORE_DOMAIN_OUTBOX);
        const done = idbTransactionDone(tx);
        const raw = await idbRequest(store.getAll());
        const valid = raw
          .map((item) => validateCausalOutboxEntry(item))
          .filter((item): item is CausalSyncOutboxEntry => item !== null);
        const claimed = claimAnonymousCausalEntries(valid, ownerUserId, claimedAtMs);
        if (claimed.claimedCount > 0) {
          for (const item of claimed.entries) {
            if (item.ownerUserId === ownerUserId.trim().toLowerCase() && item.ownerClaimedAt === Math.floor(claimedAtMs)) {
              store.put(item);
            }
          }
        }
        await done;
        lastStorageError = null;
        return claimed.claimedCount;
      } catch (err) {
        lastStorageError = classifyStorageError(err);
        throw err;
      }
    },

    async putProfileMedia(record) {
      const valid = validateAvatarMediaRecord(record);
      if (!valid) return false;
      try {
        const db = await getDb();
        const tx = db.transaction(STORE_PROFILE_MEDIA, 'readwrite');
        const done = idbTransactionDone(tx);
        tx.objectStore(STORE_PROFILE_MEDIA).put(valid);
        await done;
        lastStorageError = null;
        return true;
      } catch (err) {
        lastStorageError = classifyStorageError(err);
        return false;
      }
    },

    async getProfileMedia(mediaId, ownerFilter) {
      const db = await getDb();
      const tx = db.transaction(STORE_PROFILE_MEDIA, 'readonly');
      const store = tx.objectStore(STORE_PROFILE_MEDIA);
      const raw =
        typeof ownerFilter === 'string'
          ? await idbRequest(store.index('by_owner_mediaId').get([ownerFilter.trim().toLowerCase(), mediaId]))
          : await idbRequest(store.get(mediaId));
      const valid = validateAvatarMediaRecord(raw);
      if (ownerFilter === undefined) return valid;
      const expectedOwner = ownerFilter === null ? null : ownerFilter.trim().toLowerCase();
      return valid && (valid.ownerUserId?.trim().toLowerCase() ?? null) === expectedOwner ? valid : null;
    },

    async deleteProfileMedia(mediaId) {
      const db = await getDb();
      const tx = db.transaction(STORE_PROFILE_MEDIA, 'readwrite');
      const done = idbTransactionDone(tx);
      tx.objectStore(STORE_PROFILE_MEDIA).delete(mediaId);
      await done;
    },

    async listProfileMedia() {
      const db = await getDb();
      const tx = db.transaction(STORE_PROFILE_MEDIA, 'readonly');
      const raw = await idbRequest(tx.objectStore(STORE_PROFILE_MEDIA).getAll());
      return raw
        .map((item) => validateAvatarMediaRecord(item))
        .filter((item): item is PlayerAvatarMediaRecord => item !== null);
    },

    async putProfileOutboxEntry(entry) {
      const valid = validateProfileSyncQueueEntry(entry);
      if (!valid) throw new Error('Cannot persist malformed profile outbox entry.');
      try {
        const db = await getDb();
        const tx = db.transaction(STORE_PROFILE_OUTBOX, 'readwrite');
        const done = idbTransactionDone(tx);
        tx.objectStore(STORE_PROFILE_OUTBOX).put(valid);
        await done;
        lastStorageError = null;
      } catch (err) {
        lastStorageError = classifyStorageError(err);
        throw err;
      }
    },

    async listProfileOutbox(ownerFilter) {
      const db = await getDb();
      const tx = db.transaction(STORE_PROFILE_OUTBOX, 'readonly');
      const store = tx.objectStore(STORE_PROFILE_OUTBOX);
      const normalized = ownerFilter === undefined || ownerFilter === null
        ? ownerFilter
        : ownerFilter.trim().toLowerCase();
      const raw =
        typeof normalized === 'string'
          ? await idbRequest(store.index('by_ownerUserId').getAll(normalized))
          : await idbRequest(store.getAll());
      const valid = raw
        .map((item) => validateProfileSyncQueueEntry(item))
        .filter((item): item is PlayerProfileSyncQueueEntry => item !== null)
        .sort((a, b) => a.profileVersion - b.profileVersion || a.createdAt - b.createdAt);
      if (normalized === undefined) return valid;
      return valid.filter((item) => item.ownerUserId === normalized);
    },

    async clearAll() {
      const db = await getDb();
      const tx = db.transaction(
        [
          STORE_PROJECTIONS,
          STORE_OUTBOX,
          STORE_GLOBAL_CACHE,
          STORE_SYNC_META,
          STORE_DOMAIN_OUTBOX,
          STORE_PROFILE_MEDIA,
          STORE_PROFILE_OUTBOX,
        ],
        'readwrite'
      );
      const done = idbTransactionDone(tx);
      tx.objectStore(STORE_PROJECTIONS).clear();
      tx.objectStore(STORE_OUTBOX).clear();
      tx.objectStore(STORE_GLOBAL_CACHE).clear();
      tx.objectStore(STORE_SYNC_META).clear();
      tx.objectStore(STORE_DOMAIN_OUTBOX).clear();
      tx.objectStore(STORE_PROFILE_MEDIA).clear();
      tx.objectStore(STORE_PROFILE_OUTBOX).clear();
      await done;
      lastStorageError = null;
    },
  };
}

let singletonPromise: Promise<LeaderboardStoreBackend> | null = null;
let cachedFallback: LeaderboardStoreBackend | null = null;

/**
 * Resolves the authoritative leaderboard store backend.
 * Uses IndexedDB (`'indexeddb'`) when available; otherwise degrades explicitly to
 * `'memory-volatile'` (never falsely reported as durable).
 */
export async function getLeaderboardStoreBackend(): Promise<LeaderboardStoreBackend> {
  if (!canUseIndexedDB()) {
    if (!cachedFallback) {
      cachedFallback = createMemoryLeaderboardBackend({
        code: 'STORAGE_ERROR',
        message: 'IndexedDB is unavailable; using volatile in-memory storage.',
      });
    }
    return cachedFallback;
  }

  if (!singletonPromise) {
    singletonPromise = (async () => {
      try {
        let dbInstance = await openLeaderboardDatabase();
        const getDb = async (): Promise<IDBDatabase> => {
          try {
            // Reopen cleanly if closed during a versionchange event.
            const _ = dbInstance.name;
            void _;
            return dbInstance;
          } catch {
            dbInstance = await openLeaderboardDatabase();
            return dbInstance;
          }
        };
        return createIndexedDbBackend(getDb);
      } catch (err) {
        const info = classifyStorageError(err);
        if (!cachedFallback) {
          cachedFallback = createMemoryLeaderboardBackend(info);
        }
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
