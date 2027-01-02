/**
 * BEYOND VIGINTILLION — UNIFIED LEADERBOARD & AUTOMATIC SYNC COORDINATOR
 *
 * Single unified leaderboard experience combining:
 *   1. Local Live Projection (always active offline & online via `rivalLeague.ts`)
 *   2. Transactional IndexedDB persistence + immutable owner-isolated outbox (`leaderboardStore.ts`)
 *   3. Read-only verified server global standings (`globalLeaderboard.ts`) with valid-cache retention
 *   4. Automatic Sync Coordinator running at app lifecycle level:
 *      - Startup flush of existing queued outbox items (when online & authenticated)
 *      - Auth session recovery / account isolation
 *      - Browser `online` / `offline`, `pageshow`, `focus`, `visibilitychange` (PWA resume)
 *      - Exponential backoff retries & backend recovery re-checks (no manual Sync button!)
 *      - Bounded background global ranking refresh + invalidation notification seam
 *
 * SECURITY:
 *   - ZERO authoritative client score submission RPCs.
 *   - Device ID & Command ID are strictly RFC-4122 UUIDs.
 *   - `bv_register_device` is invoked per authenticated owner before `bv_enqueue_command`.
 *   - Fail-closed ACK parsing: `received`/`accepted` => `SUBMITTED`, NEVER `CONFIRMED`.
 *   - `lastSyncedAt` only advances after authoritative server `CONFIRMED` processing.
 */

import {
  LEADERBOARD_HISTORY_INTERVAL_SECONDS,
  LEADERBOARD_RANKING_ALGORITHM_VERSION,
  buildLeaderboardEntries,
  rankLeaderboardEntries,
  type LeaderboardCategory,
  type LeaderboardEntry,
  type LocalRivalLeagueState,
} from '../engine/rivalLeague';
import type { EconomicSummary, GameState } from '../engine/types';
import {
  GLOBAL_LEADERBOARD_CACHE_TTL_MS,
  fetchGlobalLeaderboardPage,
  resolveGlobalLeaderboardConfig,
  type GlobalLeaderboardEntry,
  type GlobalLeaderboardPage,
} from './globalLeaderboard';
import {
  UNIFIED_LEADERBOARD_BACKEND_RECOVERY_INTERVAL_MS,
  UNIFIED_LEADERBOARD_CATEGORIES,
  UNIFIED_LEADERBOARD_CONTRACT_VERSION,
  UNIFIED_LEADERBOARD_DEFAULT_SEASON_ID,
  UNIFIED_LEADERBOARD_GLOBAL_REFRESH_INTERVAL_MS,
  UNIFIED_LEADERBOARD_SCHEMA_VERSION,
  buildDeviceRegistrationInput,
  buildProjectionId,
  canonicalizeForHash,
  classifyLeaderboardSyncError,
  computeProjectionBucket,
  computeRetryBackoffMs,
  createOutboxEntryFromProjection,
  getOrCreateLeaderboardDeviceUuid,
  isValidUuid,
  parseCommandAckResponse,
  parseCommandReceiptResponse,
  stableLeaderboardHash,
  toLeaderboardSyncCommand,
  type GlobalLeaderboardCacheRecord,
  type LeaderboardCategoryEntryRecord,
  type LeaderboardErrorCode,
  type LeaderboardOutboxEntry,
  type LeaderboardProjectionRecord,
  type LeaderboardSyncStatus,
} from './leaderboardContract';
import {
  getLeaderboardStoreBackend,
  type DurableStorageMode,
  type LeaderboardStoreBackend,
  type StorageFailureInfo,
} from './leaderboardStore';
import {
  enqueueSyncCommand,
  registerSyncDevice,
  type SyncCommandInput,
  type SyncDeviceInput,
} from './supabaseSync';
import {
  toSupabaseSyncCommand,
  type CausalSyncOutboxEntry,
} from '../engine/causal/syncOutboxBridge';
import {
  markLegacyCausalOutboxMigrated,
  readLegacyCausalOutboxForMigration,
} from '../engine/causal/offlineCausalStore';
import type { PlayerProfileSyncTransport } from './playerProfileSync';

export type UnifiedEntryProvenance =
  | 'local-live'
  | 'local-ai'
  | 'global-verified'
  | 'global-cached';

export type AutoSyncTrigger =
  | 'startup'
  | 'online'
  | 'auth_recovery'
  | 'pageshow'
  | 'visibilitychange'
  | 'focus'
  | 'checkpoint_enqueued'
  | 'scheduled_retry'
  | 'backend_recovery'
  | 'global_refresh'
  | 'invalidation';

export interface UnifiedLeaderboardEntry {
  id: string;
  name: string;
  subtitle: string;
  kind: 'player' | 'ai' | 'global';
  provenance: UnifiedEntryProvenance;
  rank: number;
  score: number;
  algorithmVersion: string;
  updatedAt: string | null;
  localEntry?: LeaderboardEntry;
}

export interface UnifiedLeaderboardSyncSnapshot {
  contractVersion: string;
  algorithmVersion: string;
  seasonId: string;
  deviceId: string;
  activeOwnerUserId: string | null;
  activeCategory: LeaderboardCategory;
  status: LeaderboardSyncStatus;
  storageMode: DurableStorageMode;
  storageDurable: boolean;
  storageError: StorageFailureInfo | null;
  online: boolean;
  authenticated: boolean;
  globalFeatureEnabled: boolean;
  resetGeneration: number;
  lastResetAt: number | null;
  pendingOutboxCount: number;
  submittedOutboxCount: number;
  failedOutboxCount: number;
  conflictOutboxCount: number;
  confirmedOutboxCount: number;
  totalOutboxCount: number;
  otherAccountQueuedCount: number;
  savedProjectionCount: number;
  lastCursor: string;
  lastProjectionAt: number | null;
  lastSubmittedAt: number | null;
  lastSyncedAt: number | null;
  lastGlobalFetchAt: number | null;
  lastGlobalUpdatedAt: string | null;
  lastErrorCode: LeaderboardErrorCode | null;
  lastErrorMessage: string | null;
  lastAutoSyncTrigger: AutoSyncTrigger | null;
  lastAutoSyncAt: number | null;
  latestProjection: LeaderboardProjectionRecord | null;
  projectionHistory: LeaderboardProjectionRecord[];
  globalPage: GlobalLeaderboardPage | null;
  globalCacheSource: 'none' | 'remote' | 'durable-cache';
  // v2 Domain Outbox & Storage Persistence readiness
  deviceIdPersistent: boolean;
  domainPendingCount: number;
  domainSubmittedCount: number;
  domainFailedCount: number;
  domainConflictCount: number;
  domainConfirmedCount: number;
  domainAnonymousCount: number;
  domainTotalCount: number;
  profilePendingCount: number;
}

export interface UnifiedLeaderboardTransport {
  registerDevice(input: SyncDeviceInput): Promise<unknown>;
  sendCheckpointCommand(input: SyncCommandInput): Promise<unknown>;
  /** Optional override for causal.* domain commands; defaults to sendCheckpointCommand. */
  sendDomainCommand?(input: SyncCommandInput): Promise<unknown>;
  fetchGlobalPage(
    category: LeaderboardCategory,
    seasonId: string,
    nowMs: number
  ): Promise<GlobalLeaderboardPage>;
  /** Optional seam for polling server-side processing receipts once backend exposes it. */
  fetchCommandReceipts?(commandIds: string[], ownerUserId: string): Promise<unknown[]>;
  /** Optional typed seam for future player profile sync backend (no undeployed RPC bound). */
  profileSync?: PlayerProfileSyncTransport;
}

export interface UnifiedLeaderboardControllerOptions {
  store?: LeaderboardStoreBackend;
  seasonId?: string;
  deviceId?: string;
  initialOwnerUserId?: string | null;
  transport?: UnifiedLeaderboardTransport;
  globalEnabledOverride?: boolean;
  isOnlineOverride?: () => boolean;
  isDocumentVisibleOverride?: () => boolean;
  nowMs?: () => number;
  cacheTtlMs?: number;
  globalRefreshIntervalMs?: number;
  backendRecoveryIntervalMs?: number;
  maxFlushBatch?: number;
  attachBrowserListeners?: boolean;
  enableBackgroundTimers?: boolean;
}

/**
 * Pure builder converting current GameState + EconomicSummary + LocalRivalLeagueState
 * into a deterministic, hashed `LeaderboardProjectionRecord` covering all 9 categories.
 * Always reuses `buildLeaderboardEntries` — zero duplicated ranking formulas.
 */
export function buildLocalLeaderboardProjection(
  playerState: GameState,
  economy: EconomicSummary,
  league: LocalRivalLeagueState,
  seasonId: string = UNIFIED_LEADERBOARD_DEFAULT_SEASON_ID,
  capturedAt: number = Date.now(),
  resetGeneration: number = 0
): LeaderboardProjectionRecord {
  const simulatedSeconds = Math.max(
    0,
    Math.floor(Number.isFinite(league.simulatedSeconds) ? league.simulatedSeconds : 0)
  );
  const bucket = computeProjectionBucket(simulatedSeconds);
  const safeCapturedAt =
    Number.isFinite(capturedAt) && capturedAt > 0 ? Math.floor(capturedAt) : Date.now();
  const safeGen = Math.max(0, Math.floor(resetGeneration));
  const id = buildProjectionId(seasonId, bucket, LEADERBOARD_RANKING_ALGORITHM_VERSION);
  const rankings = {} as Record<LeaderboardCategory, LeaderboardCategoryEntryRecord[]>;

  for (const cat of UNIFIED_LEADERBOARD_CATEGORIES) {
    rankings[cat] = buildLeaderboardEntries(playerState, economy, league, cat).map((entry) => ({
      id: entry.id.slice(0, 128),
      name: entry.name.slice(0, 120),
      subtitle: entry.subtitle.slice(0, 120),
      kind: entry.kind,
      rank: entry.rank,
      score: Number.isFinite(entry.score) ? Number(entry.score.toFixed(3)) : 0,
    }));
  }

  const contentHash = stableLeaderboardHash(
    JSON.stringify(
      canonicalizeForHash({
        seasonId,
        algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
        resetGeneration: safeGen,
        bucket,
        hasRegisteredCompany: economy.totalBusinessesOwned > 0,
        rankings,
      })
    )
  );

  return {
    id,
    schemaVersion: UNIFIED_LEADERBOARD_SCHEMA_VERSION,
    contractVersion: UNIFIED_LEADERBOARD_CONTRACT_VERSION,
    seasonId,
    algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
    bucket,
    simulatedSeconds,
    capturedAt: safeCapturedAt,
    resetGeneration: safeGen,
    hasRegisteredCompany: economy.totalBusinessesOwned > 0,
    playerEligible: economy.totalBusinessesOwned > 0,
    contentHash,
    rankings,
  };
}

/**
 * Merges Local Live Projection entries (`local-live`, `local-ai`) with verified or cached
 * Global entries (`global-verified`, `global-cached`) into ONE Unified Leaderboard.
 * Preserves canonical deterministic competition ranking (1, 1, 3).
 */
export function buildUnifiedLeaderboardEntries(params: {
  localEntries: ReadonlyArray<LeaderboardEntry>;
  globalEntries?: ReadonlyArray<GlobalLeaderboardEntry>;
  globalSource?: 'none' | 'remote' | 'durable-cache';
}): UnifiedLeaderboardEntry[] {
  const { localEntries, globalEntries = [], globalSource = 'none' } = params;
  const globalProv: UnifiedEntryProvenance =
    globalSource === 'remote' ? 'global-verified' : 'global-cached';

  const mappedLocal: UnifiedLeaderboardEntry[] = localEntries.map((entry) => ({
    id: entry.id,
    name: entry.name,
    subtitle: entry.subtitle,
    kind: entry.kind,
    provenance: entry.kind === 'player' ? 'local-live' : 'local-ai',
    rank: entry.rank,
    score: Number.isFinite(entry.score) ? Number(entry.score.toFixed(3)) : 0,
    algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
    updatedAt: null,
    localEntry: entry,
  }));

  const mappedGlobal: UnifiedLeaderboardEntry[] = globalEntries.map((entry) => ({
    id: `global:${entry.entryKey}`,
    name: entry.displayName,
    subtitle: entry.subtitle,
    kind: 'global',
    provenance: globalProv,
    rank: entry.rank,
    score: Number.isFinite(entry.score) ? Number(entry.score.toFixed(3)) : 0,
    algorithmVersion: entry.algorithmVersion,
    updatedAt: entry.updatedAt,
  }));

  return rankLeaderboardEntries([...mappedLocal, ...mappedGlobal]);
}

function deriveSyncStatus(params: {
  online: boolean;
  authenticated: boolean;
  syncing: boolean;
  globalFeatureEnabled: boolean;
  storageError: StorageFailureInfo | null;
  pendingCount: number;
  submittedCount: number;
  failedCount: number;
  conflictCount: number;
  lastErrorCode: LeaderboardErrorCode | null;
  lastSyncedAt: number | null;
  globalPage: GlobalLeaderboardPage | null;
}): LeaderboardSyncStatus {
  if (
    params.storageError &&
    (params.storageError.code === 'STORAGE_QUOTA_EXCEEDED' ||
      params.storageError.code === 'STORAGE_BLOCKED')
  ) {
    return 'STORAGE_ERROR';
  }
  if (params.conflictCount > 0 || params.lastErrorCode === 'CONFLICT_IDEMPOTENCY') return 'CONFLICT';
  if (params.syncing) return 'SYNCING';
  if (!params.online) {
    return params.pendingCount > 0 || params.failedCount > 0 || params.submittedCount > 0
      ? 'QUEUED_OFFLINE'
      : 'LOCAL_LIVE';
  }
  if (
    !params.globalFeatureEnabled ||
    params.lastErrorCode === 'RPC_MISSING' ||
    params.globalPage?.status === 'backend_pending'
  ) {
    return 'BACKEND_PENDING';
  }
  if (!params.authenticated) {
    return params.pendingCount > 0 || params.failedCount > 0 ? 'AUTH_REQUIRED' : 'LOCAL_LIVE';
  }
  if (
    params.failedCount > 0 ||
    (params.lastErrorCode &&
      params.lastErrorCode !== 'OFFLINE' &&
      params.lastErrorCode !== 'UNAUTHENTICATED')
  ) {
    return 'DEGRADED';
  }
  if (params.pendingCount > 0) return 'QUEUED_OFFLINE';
  if (params.submittedCount > 0) return 'SUBMITTED';
  if (params.lastSyncedAt !== null && (params.globalPage?.status === 'ready' || params.globalPage === null)) {
    return 'SYNCED';
  }
  return 'LOCAL_LIVE';
}

function defaultOnlineCheck(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

function defaultDocumentVisibleCheck(): boolean {
  return typeof document === 'undefined' ? true : !document.hidden;
}

function createDefaultTransport(): UnifiedLeaderboardTransport {
  return {
    registerDevice: (input) => registerSyncDevice(input),
    sendCheckpointCommand: (input) => enqueueSyncCommand(input),
    fetchGlobalPage: (category, seasonId, nowMs) =>
      fetchGlobalLeaderboardPage({
        category,
        config: { seasonId },
        nowMs,
      }),
  };
}

export class UnifiedLeaderboardSyncController {
  private readonly seasonId: string;
  private readonly deviceId: string;
  private readonly transport: UnifiedLeaderboardTransport;
  private readonly globalEnabledOverride?: boolean;
  private readonly isOnlineFn: () => boolean;
  private readonly isDocumentVisibleFn: () => boolean;
  private readonly nowMsFn: () => number;
  private readonly cacheTtlMs: number;
  private readonly globalRefreshIntervalMs: number;
  private readonly backendRecoveryIntervalMs: number;
  private readonly maxFlushBatch: number;
  private readonly attachBrowserListeners: boolean;
  private readonly enableBackgroundTimers: boolean;

  private storePromise: Promise<LeaderboardStoreBackend> | null = null;
  private storeInstance: LeaderboardStoreBackend | null = null;
  private activeOwnerUserId: string | null = null;
  private initialized = false;
  private started = false;
  private disposed = false;
  private initPromise: Promise<void> | null = null;

  // Single-flight coordinator lock & coalescing flags
  private syncRunPromise: Promise<void> | null = null;
  private pendingRerunOptions: { ignoreBackoff?: boolean; forceGlobal?: boolean; trigger: AutoSyncTrigger } | null = null;
  private isSyncing = false;

  private listeners = new Set<(snapshot: UnifiedLeaderboardSyncSnapshot) => void>();
  private cleanupBrowserListeners: (() => void) | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private backendRecoveryTimer: ReturnType<typeof setTimeout> | null = null;
  private globalRefreshTimer: ReturnType<typeof setInterval> | null = null;

  private snapshot: UnifiedLeaderboardSyncSnapshot;

  constructor(options: UnifiedLeaderboardControllerOptions = {}) {
    this.seasonId = options.seasonId ?? UNIFIED_LEADERBOARD_DEFAULT_SEASON_ID;
    this.deviceId =
      options.deviceId && isValidUuid(options.deviceId)
        ? options.deviceId.trim().toLowerCase()
        : getOrCreateLeaderboardDeviceUuid();
    this.activeOwnerUserId = options.initialOwnerUserId
      ? options.initialOwnerUserId.trim().toLowerCase()
      : null;
    this.transport = options.transport ?? createDefaultTransport();
    this.globalEnabledOverride = options.globalEnabledOverride;
    this.isOnlineFn = options.isOnlineOverride ?? defaultOnlineCheck;
    this.isDocumentVisibleFn = options.isDocumentVisibleOverride ?? defaultDocumentVisibleCheck;
    this.nowMsFn = options.nowMs ?? (() => Date.now());
    this.cacheTtlMs = options.cacheTtlMs ?? GLOBAL_LEADERBOARD_CACHE_TTL_MS;
    this.globalRefreshIntervalMs =
      options.globalRefreshIntervalMs ?? UNIFIED_LEADERBOARD_GLOBAL_REFRESH_INTERVAL_MS;
    this.backendRecoveryIntervalMs =
      options.backendRecoveryIntervalMs ?? UNIFIED_LEADERBOARD_BACKEND_RECOVERY_INTERVAL_MS;
    this.maxFlushBatch = Math.max(1, Math.min(50, Math.trunc(options.maxFlushBatch ?? 15)));
    this.attachBrowserListeners =
      options.attachBrowserListeners ?? typeof window !== 'undefined';
    this.enableBackgroundTimers =
      options.enableBackgroundTimers ?? this.attachBrowserListeners;

    if (options.store) {
      this.storeInstance = options.store;
      this.storePromise = Promise.resolve(options.store);
    }

    const globalEnabled = this.resolveGlobalEnabled();
    const storageMode: DurableStorageMode = options.store?.mode ?? 'memory-volatile';
    this.snapshot = {
      contractVersion: UNIFIED_LEADERBOARD_CONTRACT_VERSION,
      algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
      seasonId: this.seasonId,
      deviceId: this.deviceId,
      activeOwnerUserId: this.activeOwnerUserId,
      activeCategory: 'overall',
      status: globalEnabled ? 'LOCAL_LIVE' : 'BACKEND_PENDING',
      storageMode,
      storageDurable: storageMode === 'indexeddb',
      storageError: options.store?.getLastStorageError() ?? null,
      online: this.isOnlineFn(),
      authenticated: this.activeOwnerUserId !== null,
      globalFeatureEnabled: globalEnabled,
      resetGeneration: 0,
      lastResetAt: null,
      pendingOutboxCount: 0,
      submittedOutboxCount: 0,
      failedOutboxCount: 0,
      conflictOutboxCount: 0,
      confirmedOutboxCount: 0,
      totalOutboxCount: 0,
      otherAccountQueuedCount: 0,
      savedProjectionCount: 0,
      lastCursor: '0',
      lastProjectionAt: null,
      lastSubmittedAt: null,
      lastSyncedAt: null,
      lastGlobalFetchAt: null,
      lastGlobalUpdatedAt: null,
      lastErrorCode: null,
      lastErrorMessage: null,
      lastAutoSyncTrigger: null,
      lastAutoSyncAt: null,
      latestProjection: null,
      projectionHistory: [],
      globalPage: null,
      globalCacheSource: 'none',
      deviceIdPersistent: storageMode === 'indexeddb',
      domainPendingCount: 0,
      domainSubmittedCount: 0,
      domainFailedCount: 0,
      domainConflictCount: 0,
      domainConfirmedCount: 0,
      domainAnonymousCount: 0,
      domainTotalCount: 0,
      profilePendingCount: 0,
    };
  }

  private resolveGlobalEnabled(): boolean {
    if (typeof this.globalEnabledOverride === 'boolean') return this.globalEnabledOverride;
    return resolveGlobalLeaderboardConfig().enabled;
  }

  private async getStore(): Promise<LeaderboardStoreBackend> {
    if (this.storeInstance) return this.storeInstance;
    if (!this.storePromise) {
      this.storePromise = getLeaderboardStoreBackend().then((store) => {
        this.storeInstance = store;
        return store;
      });
    }
    return this.storePromise;
  }

  private emit(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.snapshot);
      } catch {
        // UI listeners must never disrupt background sync coordination.
      }
    }
  }

  private updateSnapshot(partial: Partial<UnifiedLeaderboardSyncSnapshot>): void {
    const merged: UnifiedLeaderboardSyncSnapshot = {
      ...this.snapshot,
      ...partial,
    };
    merged.storageDurable = merged.storageMode === 'indexeddb';
    merged.deviceIdPersistent = merged.storageMode === 'indexeddb';
    merged.authenticated = merged.activeOwnerUserId !== null;
    merged.status = deriveSyncStatus({
      online: merged.online,
      authenticated: merged.authenticated,
      syncing: this.isSyncing,
      globalFeatureEnabled: merged.globalFeatureEnabled,
      storageError: merged.storageError,
      pendingCount: merged.pendingOutboxCount,
      submittedCount: merged.submittedOutboxCount,
      failedCount: merged.failedOutboxCount,
      conflictCount: merged.conflictOutboxCount,
      lastErrorCode: merged.lastErrorCode,
      lastSyncedAt: merged.lastSyncedAt,
      globalPage: merged.globalPage,
    });
    this.snapshot = merged;
    this.emit();
  }

  public getSnapshot(): UnifiedLeaderboardSyncSnapshot {
    return this.snapshot;
  }

  public subscribe(listener: (snapshot: UnifiedLeaderboardSyncSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setActiveCategory(category: LeaderboardCategory): void {
    if (this.snapshot.activeCategory === category) return;
    this.updateSnapshot({ activeCategory: category });
    if (this.isOnlineFn() && this.resolveGlobalEnabled()) {
      void this.refreshGlobal(category);
    }
  }

  /**
   * Hydrates state from IndexedDB and attaches automatic lifecycle listeners once.
   */
  public async init(): Promise<UnifiedLeaderboardSyncSnapshot> {
    if (this.initialized) return this.snapshot;
    if (this.initPromise) {
      await this.initPromise;
      return this.snapshot;
    }

    this.initPromise = (async () => {
      const store = await this.getStore();
      await this.migrateLegacyCausalOutboxOnce(store);

      const profileOutbox = this.activeOwnerUserId
        ? store.listProfileOutbox(this.activeOwnerUserId)
        : Promise.resolve([]);
      const [syncState, projections, allOutbox, allDomainOutbox, allProfileOutbox] = await Promise.all([
        store.getSyncState(this.deviceId),
        store.listProjections(96),
        store.listOutbox(),
        store.listDomainOutbox(),
        profileOutbox,
      ]);

      // Persist the canonical UUID device ID if store was fresh or held a legacy non-UUID value.
      if (!isValidUuid(syncState.deviceId) || syncState.deviceId !== this.deviceId) {
        await store.patchSyncState({ deviceId: this.deviceId }, this.deviceId);
      }

      const ownerState = this.activeOwnerUserId
        ? await store.getOwnerSyncState(this.activeOwnerUserId, this.deviceId)
        : null;

      const counts = countOutboxForOwner(allOutbox, this.activeOwnerUserId);
      const domainCounts = countDomainOutboxForOwner(allDomainOutbox, this.activeOwnerUserId);
      const cachedPage = await store.getGlobalCache(
        `${this.seasonId}:${this.snapshot.activeCategory}`
      );
      const hydratedGlobal: GlobalLeaderboardPage | null = cachedPage
        ? cacheRecordToGlobalPage(cachedPage)
        : null;

      this.attachLifecycleListeners();
      this.startBackgroundRefreshLoop();

      this.initialized = true;
      this.updateSnapshot({
        deviceId: this.deviceId,
        activeOwnerUserId: this.activeOwnerUserId,
        storageMode: store.mode,
        deviceIdPersistent: store.mode === 'indexeddb',
        storageError: store.getLastStorageError(),
        online: this.isOnlineFn(),
        globalFeatureEnabled: this.resolveGlobalEnabled(),
        resetGeneration: syncState.resetGeneration,
        lastResetAt: syncState.lastResetAt,
        pendingOutboxCount: counts.pending,
        submittedOutboxCount: counts.submitted,
        failedOutboxCount: counts.failed,
        conflictOutboxCount: counts.conflict,
        confirmedOutboxCount: counts.confirmed,
        totalOutboxCount: allOutbox.length,
        otherAccountQueuedCount: counts.otherAccountQueued,
        savedProjectionCount: projections.length,
        latestProjection: projections[0] ?? null,
        projectionHistory: projections,
        lastCursor: ownerState?.lastCursor ?? syncState.lastCursor,
        lastProjectionAt: syncState.lastProjectionAt,
        lastSubmittedAt: ownerState?.lastSubmittedAt ?? syncState.lastSubmittedAt,
        lastSyncedAt: ownerState?.lastSyncedAt ?? syncState.lastSyncedAt,
        lastGlobalFetchAt: syncState.lastGlobalFetchAt,
        lastGlobalUpdatedAt: syncState.lastGlobalUpdatedAt,
        lastErrorCode: ownerState?.lastErrorCode ?? syncState.lastErrorCode,
        lastErrorMessage: ownerState?.lastErrorMessage ?? syncState.lastErrorMessage,
        globalPage: hydratedGlobal,
        globalCacheSource: hydratedGlobal ? 'durable-cache' : 'none',
        domainPendingCount: domainCounts.pending,
        domainSubmittedCount: domainCounts.submitted,
        domainFailedCount: domainCounts.failed,
        domainConflictCount: domainCounts.conflict,
        domainConfirmedCount: domainCounts.confirmed,
        domainAnonymousCount: domainCounts.anonymous,
        domainTotalCount: allDomainOutbox.length,
        profilePendingCount: allProfileOutbox.filter((p) => p.status === 'PENDING_LOCAL' || p.status === 'FAILED').length,
      });
    })();

    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
    return this.snapshot;
  }

  /**
   * Starts the Automatic Sync Coordinator once at app lifecycle level.
   * Reads IndexedDB and immediately flushes eligible queued outbox entries when online & authenticated.
   */
  public async start(): Promise<UnifiedLeaderboardSyncSnapshot> {
    this.disposed = false;
    await this.init();
    if (!this.started) {
      this.started = true;
      if (this.isOnlineFn() && this.resolveGlobalEnabled()) {
        await this.requestAutoSync('startup', { ignoreBackoff: true });
      }
    }
    return this.snapshot;
  }

  private attachLifecycleListeners(): void {
    if (!this.attachBrowserListeners || typeof window === 'undefined' || this.cleanupBrowserListeners) {
      return;
    }
    const onOnline = () => {
      this.updateSnapshot({ online: true });
      void this.requestAutoSync('online', { ignoreBackoff: true, forceGlobal: true });
    };
    const onOffline = () => {
      this.clearScheduledTimers();
      this.updateSnapshot({ online: false });
    };
    const onPageShow = () => {
      if (this.isOnlineFn()) {
        void this.requestAutoSync('pageshow', { ignoreBackoff: true });
      }
    };
    const onFocus = () => {
      if (this.isOnlineFn()) {
        void this.requestAutoSync('focus');
      }
    };
    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden && this.isOnlineFn()) {
        void this.requestAutoSync('visibilitychange', { ignoreBackoff: true });
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('focus', onFocus);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    this.cleanupBrowserListeners = () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('focus', onFocus);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }

  private startBackgroundRefreshLoop(): void {
    if (
      !this.enableBackgroundTimers ||
      typeof setInterval === 'undefined' ||
      this.globalRefreshTimer ||
      this.globalRefreshIntervalMs <= 0
    ) {
      return;
    }
    this.globalRefreshTimer = setInterval(() => {
      if (this.disposed) return;
      if (!this.isOnlineFn() || !this.isDocumentVisibleFn() || !this.resolveGlobalEnabled()) {
        return;
      }
      void this.requestAutoSync('global_refresh');
    }, this.globalRefreshIntervalMs);
  }

  /**
   * Updates the authenticated Supabase user identity and isolates cloud queues strictly per account.
   * Never sends Account A's commands under Account B's session.
   */
  public async setAuthSession(session: { userId: string | null } | null): Promise<void> {
    const nextUserId = session?.userId ? session.userId.trim().toLowerCase() : null;
    if (this.initialized && nextUserId === this.activeOwnerUserId) {
      if (nextUserId && this.isOnlineFn() && this.resolveGlobalEnabled()) {
        void this.requestAutoSync('auth_recovery', { ignoreBackoff: true });
      }
      return;
    }

    this.activeOwnerUserId = nextUserId;
    await this.init();
    const store = await this.getStore();
    await store.patchSyncState({ activeOwnerUserId: nextUserId }, this.deviceId);
    await this.refreshCountersFromStore(store);

    if (nextUserId && this.isOnlineFn() && this.resolveGlobalEnabled()) {
      await this.requestAutoSync('auth_recovery', { ignoreBackoff: true, forceGlobal: true });
    }
  }

  /**
   * Seam for backend invalidation/realtime push notifications.
   * Triggers a bounded automatic global refresh through the single-flight coordinator.
   */
  public notifyGlobalInvalidation(category?: LeaderboardCategory): void {
    if (category) {
      this.snapshot = { ...this.snapshot, activeCategory: category };
    }
    if (this.isOnlineFn() && this.resolveGlobalEnabled()) {
      void this.requestAutoSync('invalidation', { forceGlobal: true });
    }
  }

  /**
   * Single-flight Automatic Sync Coordinator entry point.
   * Coalesces overlapping lifecycle events so concurrent sync loops never collide.
   */
  public async requestAutoSync(
    trigger: AutoSyncTrigger,
    options: { ignoreBackoff?: boolean; forceGlobal?: boolean } = {}
  ): Promise<void> {
    if (this.disposed) return;
    await this.init();

    if (this.syncRunPromise) {
      this.pendingRerunOptions = {
        trigger,
        ignoreBackoff: Boolean(this.pendingRerunOptions?.ignoreBackoff || options.ignoreBackoff),
        forceGlobal: Boolean(this.pendingRerunOptions?.forceGlobal || options.forceGlobal),
      };
      await this.syncRunPromise;
      return;
    }

    this.isSyncing = true;
    let currentTrigger = trigger;
    let currentOptions = { ...options };

    const run = (async () => {
      try {
        while (!this.disposed) {
          this.updateSnapshot({
            online: this.isOnlineFn(),
            globalFeatureEnabled: this.resolveGlobalEnabled(),
            lastAutoSyncTrigger: currentTrigger,
            lastAutoSyncAt: this.nowMsFn(),
          });

          if (!this.isOnlineFn()) {
            this.updateSnapshot({ online: false });
          } else if (!this.resolveGlobalEnabled()) {
            this.updateSnapshot({ globalFeatureEnabled: false });
          } else {
            if (this.activeOwnerUserId) {
              await this.flushDomainOutboxInternal({ ignoreBackoff: currentOptions.ignoreBackoff });
              await this.flushOutboxInternal({ ignoreBackoff: currentOptions.ignoreBackoff });
              await this.pollSubmittedReceiptsInternal();
            }

            await this.refreshGlobalInternal(this.snapshot.activeCategory, {
              force: currentOptions.forceGlobal,
            });
          }

          if (!this.pendingRerunOptions || this.disposed) {
            break;
          }
          const next = this.pendingRerunOptions;
          this.pendingRerunOptions = null;
          currentTrigger = next.trigger;
          currentOptions = {
            ignoreBackoff: next.ignoreBackoff,
            forceGlobal: next.forceGlobal,
          };
        }
      } finally {
        this.isSyncing = false;
        const store = await this.getStore();
        await this.refreshCountersFromStore(store);
      }
    })();

    this.syncRunPromise = run;
    try {
      await run;
    } finally {
      this.syncRunPromise = null;
    }
  }

  private async refreshCountersFromStore(store: LeaderboardStoreBackend): Promise<{
    projections: LeaderboardProjectionRecord[];
    allOutbox: LeaderboardOutboxEntry[];
  }> {
    const profileOutbox = this.activeOwnerUserId
      ? store.listProfileOutbox(this.activeOwnerUserId)
      : Promise.resolve([]);
    const [projections, allOutbox, allDomainOutbox, allProfileOutbox, syncState] = await Promise.all([
      store.listProjections(96),
      store.listOutbox(),
      store.listDomainOutbox(),
      profileOutbox,
      store.getSyncState(this.deviceId),
    ]);
    const ownerState = this.activeOwnerUserId
      ? await store.getOwnerSyncState(this.activeOwnerUserId, this.deviceId)
      : null;
    const counts = countOutboxForOwner(allOutbox, this.activeOwnerUserId);
    const domainCounts = countDomainOutboxForOwner(allDomainOutbox, this.activeOwnerUserId);

    this.updateSnapshot({
      deviceId: this.deviceId,
      activeOwnerUserId: this.activeOwnerUserId,
      storageMode: store.mode,
      deviceIdPersistent: store.mode === 'indexeddb',
      storageError: store.getLastStorageError(),
      resetGeneration: syncState.resetGeneration,
      lastResetAt: syncState.lastResetAt,
      pendingOutboxCount: counts.pending,
      submittedOutboxCount: counts.submitted,
      failedOutboxCount: counts.failed,
      conflictOutboxCount: counts.conflict,
      confirmedOutboxCount: counts.confirmed,
      totalOutboxCount: allOutbox.length,
      otherAccountQueuedCount: counts.otherAccountQueued,
      savedProjectionCount: projections.length,
      latestProjection: projections[0] ?? null,
      projectionHistory: projections,
      lastCursor: ownerState?.lastCursor ?? syncState.lastCursor,
      lastProjectionAt: syncState.lastProjectionAt,
      lastSubmittedAt: ownerState?.lastSubmittedAt ?? syncState.lastSubmittedAt,
      lastSyncedAt: ownerState?.lastSyncedAt ?? syncState.lastSyncedAt,
      lastGlobalFetchAt: syncState.lastGlobalFetchAt,
      lastGlobalUpdatedAt: syncState.lastGlobalUpdatedAt,
      lastErrorCode: ownerState?.lastErrorCode ?? syncState.lastErrorCode,
      lastErrorMessage: ownerState?.lastErrorMessage ?? syncState.lastErrorMessage,
      domainPendingCount: domainCounts.pending,
      domainSubmittedCount: domainCounts.submitted,
      domainFailedCount: domainCounts.failed,
      domainConflictCount: domainCounts.conflict,
      domainConfirmedCount: domainCounts.confirmed,
      domainAnonymousCount: domainCounts.anonymous,
      domainTotalCount: allDomainOutbox.length,
      profilePendingCount: allProfileOutbox.filter((p) => p.status === 'PENDING_LOCAL' || p.status === 'FAILED').length,
    });
    return { projections, allOutbox };
  }

  private async migrateLegacyCausalOutboxOnce(store: LeaderboardStoreBackend): Promise<void> {
    if (typeof window === 'undefined' || !this.attachBrowserListeners) return;
    try {
      const legacy = readLegacyCausalOutboxForMigration();
      if (!legacy.hasLegacyData || legacy.alreadyMigrated) return;
      let allCommitted = true;
      for (const entry of legacy.entries) {
        const res = await store.enqueueDomainOutboxEntry(entry);
        if (!res.committed && res.outcome !== 'duplicate' && res.outcome !== 'conflict') {
          allCommitted = false;
        }
      }
      if (allCommitted) {
        markLegacyCausalOutboxMigrated();
      }
    } catch {
      // Never lose legacy data if migration encounters transient storage error.
    }
  }

  /**
   * Enqueues a committed causal.* domain command into durable IndexedDB `domain_outbox`.
   * Automatically assigns current authenticated owner if signed in; otherwise keeps `ownerUserId: null`
   * until the player explicitly claims anonymous local events.
   */
  public async enqueueDomainCommand(
    entry: CausalSyncOutboxEntry
  ): Promise<{ committed: boolean; outcome: 'enqueued' | 'duplicate' | 'conflict' | 'rejected'; entry: CausalSyncOutboxEntry | null }> {
    await this.init();
    const store = await this.getStore();
    const boundEntry: CausalSyncOutboxEntry =
      entry.ownerUserId === null && this.activeOwnerUserId
        ? { ...entry, ownerUserId: this.activeOwnerUserId, ownerClaimedAt: this.nowMsFn() }
        : entry;
    const res = await store.enqueueDomainOutboxEntry(boundEntry);
    await this.refreshCountersFromStore(store);

    if (
      res.outcome === 'enqueued' &&
      boundEntry.ownerUserId &&
      boundEntry.ownerUserId === this.activeOwnerUserId &&
      this.isOnlineFn() &&
      this.resolveGlobalEnabled()
    ) {
      void this.requestAutoSync('checkpoint_enqueued');
    }
    return { committed: res.committed, outcome: res.outcome, entry: res.entry };
  }

  /**
   * Explicit, durable first-account claim for anonymous local domain events.
   * NEVER reassigns events already bound to another account.
   */
  public async claimAnonymousDomainEvents(ownerUserId?: string): Promise<number> {
    await this.init();
    const targetOwner = (ownerUserId ?? this.activeOwnerUserId ?? '').trim().toLowerCase();
    if (!targetOwner) return 0;
    const store = await this.getStore();
    const claimed = await store.claimAnonymousDomainOutbox(targetOwner, this.nowMsFn());
    await this.refreshCountersFromStore(store);
    if (claimed > 0 && targetOwner === this.activeOwnerUserId && this.isOnlineFn() && this.resolveGlobalEnabled()) {
      void this.requestAutoSync('auth_recovery', { ignoreBackoff: true });
    }
    return claimed;
  }

  private async flushDomainOutboxInternal(options: { ignoreBackoff?: boolean } = {}): Promise<{
    submitted: number;
    confirmed: number;
    failed: number;
    conflicts: number;
  }> {
    if (!this.isOnlineFn() || !this.resolveGlobalEnabled() || !this.activeOwnerUserId) {
      return { submitted: 0, confirmed: 0, failed: 0, conflicts: 0 };
    }
    const ownerUserId = this.activeOwnerUserId;
    const store = await this.getStore();
    const nowMs = this.nowMsFn();
    // Strict account isolation: ONLY flush causal.* events explicitly owned by activeOwnerUserId.
    const ownerEntries = await store.listDomainOutbox(ownerUserId);
    const eligible = ownerEntries.filter((entry) => {
      if (entry.ownerUserId !== ownerUserId) return false;
      if (entry.status !== 'PENDING_OFFLINE' && entry.status !== 'FAILED') return false;
      return options.ignoreBackoff ? true : nowMs >= entry.nextRetryAt;
    });
    if (eligible.length === 0) {
      return { submitted: 0, confirmed: 0, failed: 0, conflicts: 0 };
    }

    const registration = await this.ensureDeviceRegistered(store, ownerUserId, nowMs);
    if (!registration.ok) {
      if (registration.errorCode === 'RPC_MISSING') {
        this.scheduleBackendRecovery();
      } else if (registration.errorCode !== 'UNAUTHENTICATED') {
        this.scheduleRetryIfNeeded(nowMs + computeRetryBackoffMs(1));
      }
      return { submitted: 0, confirmed: 0, failed: 0, conflicts: 0 };
    }

    const sender = this.transport.sendDomainCommand ?? this.transport.sendCheckpointCommand;
    let submitted = 0;
    let confirmed = 0;
    let failed = 0;
    let conflicts = 0;
    let earliestRetryAt: number | null = null;

    for (const entry of eligible.slice(0, this.maxFlushBatch)) {
      if (this.activeOwnerUserId !== ownerUserId) break;
      try {
        const rawAck = await sender(toSupabaseSyncCommand(this.deviceId, entry));
        const ack = parseCommandAckResponse(rawAck, entry.payloadHash);
        if (ack.outcome === 'CONFLICT') {
          conflicts += 1;
          await store.updateDomainOutboxEntry({
            ...entry,
            status: 'CONFLICT',
            serverProcessingStatus: 'CONFLICT',
            attempts: entry.attempts + 1,
            updatedAt: nowMs,
            lastErrorCode: 'CONFLICT_IDEMPOTENCY',
            lastError: ack.message ?? 'Domain command idempotency conflict.',
          });
        } else if (ack.outcome === 'SUBMITTED') {
          submitted += 1;
          await store.updateDomainOutboxEntry({
            ...entry,
            status: 'SUBMITTED',
            serverProcessingStatus: ack.serverStatus,
            attempts: entry.attempts + 1,
            updatedAt: nowMs,
            lastSubmittedAt: nowMs,
            acknowledgedEventSeq: ack.eventSeq ?? entry.acknowledgedEventSeq,
            lastErrorCode: null,
            lastError: null,
          });
        } else if (ack.outcome === 'CONFIRMED') {
          confirmed += 1;
          const ownerState = await store.getOwnerSyncState(ownerUserId, this.deviceId);
          const nextCursor = pickHigherDecimalCursor(ownerState.lastCursor, ack.eventSeq);
          await store.updateDomainOutboxEntry({
            ...entry,
            status: 'CONFIRMED',
            serverProcessingStatus: 'CONFIRMED',
            attempts: entry.attempts + 1,
            updatedAt: nowMs,
            lastSubmittedAt: entry.lastSubmittedAt ?? nowMs,
            confirmedAt: nowMs,
            acknowledgedEventSeq: ack.eventSeq ?? entry.acknowledgedEventSeq,
            lastErrorCode: null,
            lastError: null,
          });
          await store.patchOwnerSyncState(
            ownerUserId,
            { lastCursor: nextCursor, lastSyncedAt: nowMs, lastErrorCode: null, lastErrorMessage: null },
            this.deviceId
          );
          await store.patchSyncState(
            { lastCursor: nextCursor, lastSyncedAt: nowMs, lastErrorCode: null, lastErrorMessage: null },
            this.deviceId
          );
        } else {
          failed += 1;
          const attempts = entry.attempts + 1;
          const nextRetryAt = nowMs + computeRetryBackoffMs(attempts);
          earliestRetryAt = earliestRetryAt === null ? nextRetryAt : Math.min(earliestRetryAt, nextRetryAt);
          await store.updateDomainOutboxEntry({
            ...entry,
            status: 'FAILED',
            serverProcessingStatus: ack.serverStatus,
            attempts,
            nextRetryAt,
            updatedAt: nowMs,
            lastErrorCode: ack.errorCode ?? 'MALFORMED_PAYLOAD',
            lastError: ack.message ?? 'Server acknowledgement rejected (fail-closed).',
          });
        }
      } catch (err) {
        const classified = classifyLeaderboardSyncError(err);
        if (classified.code === 'RPC_MISSING') {
          await store.patchSyncState({ lastErrorCode: 'RPC_MISSING', lastErrorMessage: classified.message }, this.deviceId);
          this.scheduleBackendRecovery();
          break;
        }
        failed += 1;
        const attempts = entry.attempts + 1;
        const nextRetryAt = nowMs + computeRetryBackoffMs(attempts);
        earliestRetryAt = earliestRetryAt === null ? nextRetryAt : Math.min(earliestRetryAt, nextRetryAt);
        await store.updateDomainOutboxEntry({
          ...entry,
          status: 'FAILED',
          attempts,
          nextRetryAt,
          updatedAt: nowMs,
          lastErrorCode: classified.code,
          lastError: classified.message,
        });
        if (classified.code === 'OFFLINE' || classified.code === 'UNAUTHENTICATED') {
          break;
        }
      }
    }

    this.scheduleRetryIfNeeded(earliestRetryAt);
    return { submitted, confirmed, failed, conflicts };
  }

  /**
   * Separates Local Live Projection updates from immutable Outbox Checkpoints.
   *
   * - Local Live Projection ALWAYS updates freely within the same 15-minute bucket.
   * - Immutable Outbox Checkpoint only creates a new revisioned command (fresh UUID `commandId`)
   *   when the projection content hash actually changes inside the bucket.
   * - Retries ALWAYS reuse the exact same immutable `commandId`, `idempotencyKey`, and `payload`.
   */
  public async recordLocalProjection(
    playerState: GameState,
    economy: EconomicSummary,
    league: LocalRivalLeagueState,
    options: { enqueueOutbox?: boolean; forceOutbox?: boolean; capturedAt?: number } = {}
  ): Promise<{ projection: LeaderboardProjectionRecord; outboxOutcome: string; projectionStored: boolean }> {
    await this.init();
    const store = await this.getStore();
    const nowMs = options.capturedAt ?? this.nowMsFn();
    const syncState = await store.getSyncState(this.deviceId);
    const projection = buildLocalLeaderboardProjection(
      playerState,
      economy,
      league,
      this.seasonId,
      nowMs,
      syncState.resetGeneration
    );

    const shouldConsiderOutbox =
      options.forceOutbox === true ||
      (options.enqueueOutbox !== false &&
        projection.playerEligible &&
        league.simulatedSeconds >= LEADERBOARD_HISTORY_INTERVAL_SECONDS);

    let outboxOutcome = 'skipped';
    let projectionStored = false;

    if (!shouldConsiderOutbox) {
      const saved = await store.saveProjectionOnly(projection, {
        deviceId: this.deviceId,
        seasonId: this.seasonId,
        localLeagueUpdatedAt: league.lastUpdatedAt,
      });
      projectionStored = saved.projectionStored;
      outboxOutcome = saved.outboxOutcome;
    } else {
      const ownerOutbox = await store.listOutbox(this.activeOwnerUserId);
      const bucketEntries = ownerOutbox.filter(
        (item) =>
          item.seasonId === projection.seasonId &&
          item.resetGeneration === projection.resetGeneration &&
          item.payload.algorithmVersion === projection.algorithmVersion &&
          item.payload.bucket === projection.bucket
      );

      // Deduplicate strictly by contentHash inside the same bucket & reset generation.
      const matchingContent = bucketEntries.find(
        (item) => item.payload.projectionContentHash === projection.contentHash
      );

      if (matchingContent) {
        // Projection content unchanged — still update latest capturedAt snapshot cleanly!
        const saved = await store.saveProjectionOnly(projection, {
          deviceId: this.deviceId,
          seasonId: this.seasonId,
          localLeagueUpdatedAt: league.lastUpdatedAt,
        });
        projectionStored = saved.projectionStored;
        outboxOutcome = 'duplicate';
      } else {
        const maxRevision = bucketEntries.reduce((max, item) => Math.max(max, item.revision), 0);
        const outboxEntry = createOutboxEntryFromProjection(projection, {
          nowMs,
          ownerUserId: this.activeOwnerUserId,
          revision: maxRevision + 1,
        });

        const commitResult = await store.commitProjectionWithOutbox(projection, outboxEntry, {
          deviceId: this.deviceId,
          seasonId: this.seasonId,
          localLeagueUpdatedAt: league.lastUpdatedAt,
        });
        outboxOutcome = commitResult.outboxOutcome;
        projectionStored = commitResult.projectionStored;

        // Guarantee Local Live Projection ALWAYS persists even if an outbox edge case conflicted.
        if (!projectionStored) {
          const fallbackSave = await store.saveProjectionOnly(projection, {
            deviceId: this.deviceId,
            seasonId: this.seasonId,
            localLeagueUpdatedAt: league.lastUpdatedAt,
          });
          projectionStored = fallbackSave.projectionStored;
        }
      }
    }

    await this.refreshCountersFromStore(store);

    if (
      outboxOutcome === 'enqueued' &&
      this.activeOwnerUserId &&
      this.isOnlineFn() &&
      this.resolveGlobalEnabled()
    ) {
      void this.requestAutoSync('checkpoint_enqueued');
    }

    return { projection, outboxOutcome, projectionStored };
  }

  /**
   * Public flush wrapper that routes cleanly through the single-flight coordinator.
   */
  public async flushOutbox(options: { ignoreBackoff?: boolean } = {}): Promise<{
    submitted: number;
    confirmed: number;
    failed: number;
    conflicts: number;
    skippedReason: LeaderboardErrorCode | null;
  }> {
    await this.init();
    if (this.syncRunPromise) {
      await this.syncRunPromise;
      return { submitted: 0, confirmed: 0, failed: 0, conflicts: 0, skippedReason: null };
    }
    this.isSyncing = true;
    const store = await this.getStore();
    try {
      return await this.flushOutboxInternal(options);
    } finally {
      this.isSyncing = false;
      await this.refreshCountersFromStore(store);
    }
  }

  private async ensureDeviceRegistered(
    store: LeaderboardStoreBackend,
    ownerUserId: string,
    nowMs: number
  ): Promise<{ ok: boolean; errorCode: LeaderboardErrorCode | null; message: string | null }> {
    const ownerState = await store.getOwnerSyncState(ownerUserId, this.deviceId);
    if (ownerState.deviceRegistered) {
      return { ok: true, errorCode: null, message: null };
    }

    try {
      const registrationInput = buildDeviceRegistrationInput(this.deviceId);
      await this.transport.registerDevice(registrationInput);
      await store.patchOwnerSyncState(
        ownerUserId,
        {
          deviceId: this.deviceId,
          deviceRegistered: true,
          deviceRegisteredAt: nowMs,
          lastErrorCode: null,
          lastErrorMessage: null,
        },
        this.deviceId
      );
      return { ok: true, errorCode: null, message: null };
    } catch (err) {
      const classified = classifyLeaderboardSyncError(err);
      const code =
        classified.code === 'RPC_MISSING' ||
        classified.code === 'OFFLINE' ||
        classified.code === 'UNAUTHENTICATED'
          ? classified.code
          : 'DEVICE_REGISTRATION_FAILED';
      await store.patchOwnerSyncState(
        ownerUserId,
        {
          deviceRegistered: false,
          lastErrorCode: code,
          lastErrorMessage: classified.message,
        },
        this.deviceId
      );
      await store.patchSyncState(
        { lastErrorCode: code, lastErrorMessage: classified.message },
        this.deviceId
      );
      return { ok: false, errorCode: code, message: classified.message };
    }
  }

  private async flushOutboxInternal(options: { ignoreBackoff?: boolean } = {}): Promise<{
    submitted: number;
    confirmed: number;
    failed: number;
    conflicts: number;
    skippedReason: LeaderboardErrorCode | null;
  }> {
    if (!this.isOnlineFn()) {
      this.updateSnapshot({ online: false });
      return { submitted: 0, confirmed: 0, failed: 0, conflicts: 0, skippedReason: 'OFFLINE' };
    }
    if (!this.resolveGlobalEnabled()) {
      this.updateSnapshot({ globalFeatureEnabled: false });
      return { submitted: 0, confirmed: 0, failed: 0, conflicts: 0, skippedReason: 'RPC_MISSING' };
    }
    const ownerUserId = this.activeOwnerUserId;
    if (!ownerUserId) {
      return {
        submitted: 0,
        confirmed: 0,
        failed: 0,
        conflicts: 0,
        skippedReason: 'UNAUTHENTICATED',
      };
    }

    const store = await this.getStore();
    const nowMs = this.nowMsFn();
    // Account Isolation: ONLY read & transmit commands belonging to the currently signed-in owner.
    const ownerOutbox = await store.listOutbox(ownerUserId);
    const eligible = ownerOutbox.filter((entry) => {
      if (entry.ownerUserId !== ownerUserId) return false;
      if (entry.status !== 'PENDING_OFFLINE' && entry.status !== 'FAILED') return false;
      return options.ignoreBackoff ? true : nowMs >= entry.nextRetryAt;
    });

    if (eligible.length === 0) {
      return { submitted: 0, confirmed: 0, failed: 0, conflicts: 0, skippedReason: null };
    }

    // Ensure device UUID is registered for this account before sending any command.
    const registration = await this.ensureDeviceRegistered(store, ownerUserId, nowMs);
    if (!registration.ok) {
      if (registration.errorCode === 'RPC_MISSING') {
        this.scheduleBackendRecovery();
      } else if (registration.errorCode !== 'UNAUTHENTICATED') {
        this.scheduleRetryIfNeeded(nowMs + computeRetryBackoffMs(1));
      }
      return {
        submitted: 0,
        confirmed: 0,
        failed: 0,
        conflicts: 0,
        skippedReason: registration.errorCode,
      };
    }

    let submitted = 0;
    let confirmed = 0;
    let failed = 0;
    let conflicts = 0;
    let skippedReason: LeaderboardErrorCode | null = null;
    let earliestRetryAt: number | null = null;

    for (const entry of eligible.slice(0, this.maxFlushBatch)) {
      // Defensive guard: abort immediately if auth session switched mid-flush.
      if (this.activeOwnerUserId !== ownerUserId) {
        skippedReason = 'ACCOUNT_MISMATCH';
        break;
      }

      try {
        const rawAck = await this.transport.sendCheckpointCommand(
          toLeaderboardSyncCommand(this.deviceId, entry)
        );
        const ack = parseCommandAckResponse(rawAck, entry.payloadHash);

        if (ack.outcome === 'CONFLICT') {
          conflicts += 1;
          await store.updateOutboxEntryAndMeta(
            {
              ...entry,
              status: 'CONFLICT',
              serverProcessingStatus: 'CONFLICT',
              attempts: entry.attempts + 1,
              updatedAt: nowMs,
              lastErrorCode: 'CONFLICT_IDEMPOTENCY',
              lastErrorMessage:
                ack.message ?? 'Server rejected duplicate key with mismatched payload hash.',
            },
            {
              lastErrorCode: 'CONFLICT_IDEMPOTENCY',
              lastErrorMessage:
                ack.message ?? 'Server rejected duplicate key with mismatched payload hash.',
            },
            {
              ownerUserId,
              patch: {
                lastErrorCode: 'CONFLICT_IDEMPOTENCY',
                lastErrorMessage:
                  ack.message ?? 'Server rejected duplicate key with mismatched payload hash.',
              },
            }
          );
          continue;
        }

        if (ack.outcome === 'MALFORMED' || ack.outcome === 'REJECTED') {
          failed += 1;
          const attempts = entry.attempts + 1;
          const nextRetryAt = nowMs + computeRetryBackoffMs(attempts);
          if (ack.outcome === 'MALFORMED') {
            earliestRetryAt =
              earliestRetryAt === null ? nextRetryAt : Math.min(earliestRetryAt, nextRetryAt);
          }
          const errCode = ack.errorCode ?? 'MALFORMED_PAYLOAD';
          const errMsg = ack.message ?? 'Server acknowledgement rejected (fail-closed).';
          await store.updateOutboxEntryAndMeta(
            {
              ...entry,
              status: 'FAILED',
              serverProcessingStatus: ack.serverStatus,
              attempts,
              nextRetryAt,
              updatedAt: nowMs,
              lastErrorCode: errCode,
              lastErrorMessage: errMsg,
            },
            { lastErrorCode: errCode, lastErrorMessage: errMsg },
            { ownerUserId, patch: { lastErrorCode: errCode, lastErrorMessage: errMsg } }
          );
          continue;
        }

        if (ack.outcome === 'SUBMITTED') {
          // Received / Accepted / Duplicate pending replay => SUBMITTED (NOT CONFIRMED).
          // NEVER advance `lastSyncedAt` until authoritative replay confirmation.
          submitted += 1;
          await store.updateOutboxEntryAndMeta(
            {
              ...entry,
              status: 'SUBMITTED',
              serverProcessingStatus: ack.serverStatus,
              attempts: entry.attempts + 1,
              updatedAt: nowMs,
              lastSubmittedAt: nowMs,
              acknowledgedEventSeq: ack.eventSeq ?? entry.acknowledgedEventSeq,
              lastErrorCode: null,
              lastErrorMessage: null,
            },
            {
              lastSubmittedAt: nowMs,
              lastErrorCode: null,
              lastErrorMessage: null,
            },
            {
              ownerUserId,
              patch: {
                lastSubmittedAt: nowMs,
                lastErrorCode: null,
                lastErrorMessage: null,
              },
            }
          );
          continue;
        }

        // Authoritative CONFIRMED replay processing.
        confirmed += 1;
        const ownerState = await store.getOwnerSyncState(ownerUserId, this.deviceId);
        const nextCursor = pickHigherDecimalCursor(ownerState.lastCursor, ack.eventSeq);
        await store.updateOutboxEntryAndMeta(
          {
            ...entry,
            status: 'CONFIRMED',
            serverProcessingStatus: 'CONFIRMED',
            attempts: entry.attempts + 1,
            updatedAt: nowMs,
            lastSubmittedAt: entry.lastSubmittedAt ?? nowMs,
            confirmedAt: nowMs,
            acknowledgedEventSeq: ack.eventSeq ?? entry.acknowledgedEventSeq,
            lastErrorCode: null,
            lastErrorMessage: null,
          },
          {
            lastCursor: nextCursor,
            lastSubmittedAt: entry.lastSubmittedAt ?? nowMs,
            lastSyncedAt: nowMs,
            lastErrorCode: null,
            lastErrorMessage: null,
          },
          {
            ownerUserId,
            patch: {
              lastCursor: nextCursor,
              lastSubmittedAt: entry.lastSubmittedAt ?? nowMs,
              lastSyncedAt: nowMs,
              lastErrorCode: null,
              lastErrorMessage: null,
            },
          }
        );
      } catch (err) {
        const classified = classifyLeaderboardSyncError(err);
        if (classified.code === 'RPC_MISSING') {
          skippedReason = 'RPC_MISSING';
          await store.patchSyncState(
            { lastErrorCode: 'RPC_MISSING', lastErrorMessage: classified.message },
            this.deviceId
          );
          await store.patchOwnerSyncState(
            ownerUserId,
            { lastErrorCode: 'RPC_MISSING', lastErrorMessage: classified.message },
            this.deviceId
          );
          this.scheduleBackendRecovery();
          break;
        }
        if (classified.code === 'CONFLICT_IDEMPOTENCY') {
          conflicts += 1;
          await store.updateOutboxEntryAndMeta(
            {
              ...entry,
              status: 'CONFLICT',
              serverProcessingStatus: 'CONFLICT',
              attempts: entry.attempts + 1,
              updatedAt: nowMs,
              lastErrorCode: classified.code,
              lastErrorMessage: classified.message,
            },
            { lastErrorCode: classified.code, lastErrorMessage: classified.message },
            {
              ownerUserId,
              patch: { lastErrorCode: classified.code, lastErrorMessage: classified.message },
            }
          );
          continue;
        }

        failed += 1;
        const attempts = entry.attempts + 1;
        const nextRetryAt = nowMs + computeRetryBackoffMs(attempts);
        earliestRetryAt =
          earliestRetryAt === null ? nextRetryAt : Math.min(earliestRetryAt, nextRetryAt);
        await store.updateOutboxEntryAndMeta(
          {
            ...entry,
            status: 'FAILED',
            attempts,
            nextRetryAt,
            updatedAt: nowMs,
            lastErrorCode: classified.code,
            lastErrorMessage: classified.message,
          },
          { lastErrorCode: classified.code, lastErrorMessage: classified.message },
          {
            ownerUserId,
            patch: { lastErrorCode: classified.code, lastErrorMessage: classified.message },
          }
        );

        if (classified.code === 'OFFLINE' || classified.code === 'UNAUTHENTICATED') {
          skippedReason = classified.code;
          break;
        }
      }
    }

    this.scheduleRetryIfNeeded(earliestRetryAt);
    return { submitted, confirmed, failed, conflicts, skippedReason };
  }

  /**
   * Optional adapter for future server processing receipts: promotes `SUBMITTED`
   * commands to `CONFIRMED` ONLY when server confirms replay completion.
   */
  private async pollSubmittedReceiptsInternal(): Promise<void> {
    if (!this.transport.fetchCommandReceipts || !this.activeOwnerUserId || !this.isOnlineFn()) {
      return;
    }
    const ownerUserId = this.activeOwnerUserId;
    const store = await this.getStore();
    const [submittedEntries, submittedDomainEntries] = await Promise.all([
      store.listOutbox(ownerUserId).then((items) => items.filter((item) => item.status === 'SUBMITTED')),
      store.listDomainOutbox(ownerUserId).then((items) => items.filter((item) => item.status === 'SUBMITTED')),
    ]);
    if (submittedEntries.length === 0 && submittedDomainEntries.length === 0) return;

    try {
      const requestedIds = [
        ...submittedDomainEntries.map((e) => e.commandId),
        ...submittedEntries.map((e) => e.commandId),
      ].slice(0, this.maxFlushBatch);
      const rawReceipts = await this.transport.fetchCommandReceipts(requestedIds, ownerUserId);
      if (!Array.isArray(rawReceipts)) return;
      const nowMs = this.nowMsFn();
      const entryById = new Map(submittedEntries.map((e) => [e.commandId, e]));
      const domainById = new Map(submittedDomainEntries.map((e) => [e.commandId, e]));

      for (const raw of rawReceipts) {
        const receipt = parseCommandReceiptResponse(raw);
        if (!receipt) continue;
        const domainEntry = domainById.get(receipt.commandId);
        if (domainEntry && domainEntry.ownerUserId === ownerUserId) {
          if (receipt.payloadHash && receipt.payloadHash !== domainEntry.payloadHash) {
            await store.updateDomainOutboxEntry({
              ...domainEntry,
              status: 'CONFLICT',
              serverProcessingStatus: 'CONFLICT',
              updatedAt: nowMs,
              lastErrorCode: 'CONFLICT_IDEMPOTENCY',
              lastError: 'Receipt payloadHash mismatch detected.',
            });
          } else if (receipt.outcome === 'CONFIRMED') {
            const ownerState = await store.getOwnerSyncState(ownerUserId, this.deviceId);
            const nextCursor = pickHigherDecimalCursor(ownerState.lastCursor, receipt.eventSeq);
            const confirmedAt = receipt.processedAt ?? nowMs;
            await store.updateDomainOutboxEntry({
              ...domainEntry,
              status: 'CONFIRMED',
              serverProcessingStatus: 'CONFIRMED',
              updatedAt: nowMs,
              confirmedAt,
              acknowledgedEventSeq: receipt.eventSeq ?? domainEntry.acknowledgedEventSeq,
              lastErrorCode: null,
              lastError: null,
            });
            await store.patchOwnerSyncState(ownerUserId, { lastCursor: nextCursor, lastSyncedAt: confirmedAt, lastErrorCode: null, lastErrorMessage: null }, this.deviceId);
            await store.patchSyncState({ lastCursor: nextCursor, lastSyncedAt: confirmedAt, lastErrorCode: null, lastErrorMessage: null }, this.deviceId);
          } else if (receipt.outcome === 'CONFLICT' || receipt.outcome === 'REJECTED') {
            await store.updateDomainOutboxEntry({
              ...domainEntry,
              status: receipt.outcome === 'CONFLICT' ? 'CONFLICT' : 'FAILED',
              serverProcessingStatus: receipt.serverStatus,
              updatedAt: nowMs,
              lastErrorCode: receipt.errorCode ?? 'MALFORMED_PAYLOAD',
              lastError: receipt.message ?? 'Server rejected domain command during replay.',
            });
          }
          continue;
        }
        const entry = entryById.get(receipt.commandId);
        if (!entry || entry.ownerUserId !== ownerUserId) continue;

        if (
          receipt.payloadHash &&
          receipt.payloadHash !== entry.payloadHash
        ) {
          await store.updateOutboxEntryAndMeta(
            {
              ...entry,
              status: 'CONFLICT',
              serverProcessingStatus: 'CONFLICT',
              updatedAt: nowMs,
              lastErrorCode: 'CONFLICT_IDEMPOTENCY',
              lastErrorMessage: 'Receipt payloadHash mismatch detected.',
            },
            {
              lastErrorCode: 'CONFLICT_IDEMPOTENCY',
              lastErrorMessage: 'Receipt payloadHash mismatch detected.',
            },
            {
              ownerUserId,
              patch: {
                lastErrorCode: 'CONFLICT_IDEMPOTENCY',
                lastErrorMessage: 'Receipt payloadHash mismatch detected.',
              },
            }
          );
          continue;
        }

        if (receipt.outcome === 'CONFIRMED') {
          const ownerState = await store.getOwnerSyncState(ownerUserId, this.deviceId);
          const nextCursor = pickHigherDecimalCursor(ownerState.lastCursor, receipt.eventSeq);
          const confirmedAt = receipt.processedAt ?? nowMs;
          await store.updateOutboxEntryAndMeta(
            {
              ...entry,
              status: 'CONFIRMED',
              serverProcessingStatus: 'CONFIRMED',
              updatedAt: nowMs,
              confirmedAt,
              acknowledgedEventSeq: receipt.eventSeq ?? entry.acknowledgedEventSeq,
              lastErrorCode: null,
              lastErrorMessage: null,
            },
            {
              lastCursor: nextCursor,
              lastSyncedAt: confirmedAt,
              lastErrorCode: null,
              lastErrorMessage: null,
            },
            {
              ownerUserId,
              patch: {
                lastCursor: nextCursor,
                lastSyncedAt: confirmedAt,
                lastErrorCode: null,
                lastErrorMessage: null,
              },
            }
          );
        } else if (receipt.outcome === 'CONFLICT' || receipt.outcome === 'REJECTED') {
          await store.updateOutboxEntryAndMeta(
            {
              ...entry,
              status: receipt.outcome === 'CONFLICT' ? 'CONFLICT' : 'FAILED',
              serverProcessingStatus: receipt.serverStatus,
              updatedAt: nowMs,
              lastErrorCode: receipt.errorCode ?? 'MALFORMED_PAYLOAD',
              lastErrorMessage: receipt.message ?? 'Server rejected command during replay.',
            },
            {
              lastErrorCode: receipt.errorCode ?? 'MALFORMED_PAYLOAD',
              lastErrorMessage: receipt.message ?? 'Server rejected command during replay.',
            }
          );
        }
      }
    } catch {
      // Receipt polling failure never drops already-submitted outbox entries.
    }
  }

  private scheduleRetryIfNeeded(nextRetryAt: number | null): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (!this.enableBackgroundTimers || typeof setTimeout === 'undefined' || this.disposed) return;
    if (nextRetryAt === null || !this.isOnlineFn()) return;
    const delayMs = Math.max(1_000, nextRetryAt - this.nowMsFn());
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.disposed && this.isOnlineFn()) {
        void this.requestAutoSync('scheduled_retry');
      }
    }, delayMs);
  }

  private scheduleBackendRecovery(): void {
    if (this.backendRecoveryTimer) return;
    if (!this.enableBackgroundTimers || typeof setTimeout === 'undefined' || this.disposed) return;
    if (!this.isOnlineFn()) return;
    this.backendRecoveryTimer = setTimeout(() => {
      this.backendRecoveryTimer = null;
      if (!this.disposed && this.isOnlineFn() && this.resolveGlobalEnabled()) {
        void this.requestAutoSync('backend_recovery', { ignoreBackoff: true, forceGlobal: true });
      }
    }, this.backendRecoveryIntervalMs);
  }

  private clearScheduledTimers(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.backendRecoveryTimer) {
      clearTimeout(this.backendRecoveryTimer);
      this.backendRecoveryTimer = null;
    }
  }

  public async refreshGlobal(
    category: LeaderboardCategory,
    options: { force?: boolean } = {}
  ): Promise<GlobalLeaderboardPage | null> {
    await this.init();
    return this.refreshGlobalInternal(category, options);
  }

  private async refreshGlobalInternal(
    category: LeaderboardCategory,
    options: { force?: boolean } = {}
  ): Promise<GlobalLeaderboardPage | null> {
    const store = await this.getStore();
    const nowMs = this.nowMsFn();
    const cacheKey = `${this.seasonId}:${category}`;

    if (!options.force) {
      const cached = await store.getGlobalCache(cacheKey);
      if (cached && nowMs < cached.expiresAt) {
        const page = cacheRecordToGlobalPage(cached);
        this.updateSnapshot({
          globalPage: page,
          globalCacheSource: 'durable-cache',
          lastGlobalFetchAt: cached.fetchedAt,
          lastGlobalUpdatedAt: cached.updatedAt,
        });
        return page;
      }
    }

    if (!this.isOnlineFn()) {
      const cached = await store.getGlobalCache(cacheKey);
      const page = cached ? cacheRecordToGlobalPage(cached) : null;
      this.updateSnapshot({
        online: false,
        globalPage: page,
        globalCacheSource: page ? 'durable-cache' : 'none',
      });
      return page;
    }

    if (!this.resolveGlobalEnabled()) {
      const cached = await store.getGlobalCache(cacheKey);
      const page = cached ? cacheRecordToGlobalPage(cached) : null;
      this.updateSnapshot({
        globalFeatureEnabled: false,
        globalPage: page,
        globalCacheSource: page ? 'durable-cache' : 'none',
      });
      return page;
    }

    let page: GlobalLeaderboardPage;
    try {
      page = await this.transport.fetchGlobalPage(category, this.seasonId, nowMs);
    } catch (err) {
      const classified = classifyLeaderboardSyncError(err);
      const cached = await store.getGlobalCache(cacheKey);
      const fallbackPage = cached ? cacheRecordToGlobalPage(cached) : null;
      this.updateSnapshot({
        globalPage: fallbackPage,
        globalCacheSource: fallbackPage ? 'durable-cache' : 'none',
        lastErrorCode: classified.code,
        lastErrorMessage: classified.message,
      });
      if (classified.code === 'RPC_MISSING') {
        this.scheduleBackendRecovery();
      }
      return fallbackPage;
    }

    if (page.status === 'ready') {
      const record: GlobalLeaderboardCacheRecord = {
        cacheKey,
        schemaVersion: UNIFIED_LEADERBOARD_SCHEMA_VERSION,
        seasonId: page.seasonId,
        category: page.category,
        algorithmVersion: page.algorithmVersion,
        totalEntries: page.totalEntries,
        updatedAt: page.updatedAt,
        fetchedAt: nowMs,
        expiresAt: nowMs + this.cacheTtlMs,
        entries: page.entries,
      };
      // Validate strictly whole-page before caching; never replace valid cache with malformed data.
      await store.putGlobalCache(record);
      await store.patchSyncState(
        {
          lastGlobalFetchAt: nowMs,
          lastGlobalUpdatedAt: page.updatedAt,
          lastErrorCode: null,
          lastErrorMessage: null,
        },
        this.deviceId
      );
      this.updateSnapshot({
        globalPage: page,
        globalCacheSource: 'remote',
        lastGlobalFetchAt: nowMs,
        lastGlobalUpdatedAt: page.updatedAt,
        lastErrorCode: null,
        lastErrorMessage: null,
      });
      return page;
    }

    // Preserve last valid cached global page when remote returns error/offline/backend_pending.
    const cached = await store.getGlobalCache(cacheKey);
    const fallbackPage = cached ? cacheRecordToGlobalPage(cached) : page;
    const errorCode: LeaderboardErrorCode | null =
      page.status === 'backend_pending'
        ? 'RPC_MISSING'
        : page.status === 'offline'
          ? 'OFFLINE'
          : page.status === 'error'
            ? 'MALFORMED_PAYLOAD'
            : null;
    this.updateSnapshot({
      globalPage: fallbackPage,
      globalCacheSource: cached ? 'durable-cache' : 'none',
      lastErrorCode: errorCode,
      lastErrorMessage: page.message,
    });
    if (errorCode === 'RPC_MISSING') {
      this.scheduleBackendRecovery();
    }
    return fallbackPage;
  }

  /**
   * Safe Hard Empire Reset: clears ONLY local game projections.
   * Preserves ALL outbox entries (pending/submitted/failed/conflict/confirmed),
   * verified global cache, persistent device UUID, and owner sync metadata.
   */
  public async resetLocalProjections(): Promise<{
    committed: boolean;
    resetGeneration: number;
    preservedOutboxCount: number;
  }> {
    await this.init();
    const store = await this.getStore();
    const result = await store.clearLocalProjectionsForReset(this.nowMsFn());
    await this.refreshCountersFromStore(store);
    return {
      committed: result.committed,
      resetGeneration: result.resetGeneration,
      preservedOutboxCount: result.preservedOutboxCount,
    };
  }

  public dispose(): void {
    this.disposed = true;
    this.clearScheduledTimers();
    if (this.globalRefreshTimer) {
      clearInterval(this.globalRefreshTimer);
      this.globalRefreshTimer = null;
    }
    this.cleanupBrowserListeners?.();
    this.cleanupBrowserListeners = null;
    this.listeners.clear();
  }
}

function countOutboxForOwner(
  allOutbox: ReadonlyArray<LeaderboardOutboxEntry>,
  activeOwnerUserId: string | null
): {
  pending: number;
  submitted: number;
  failed: number;
  conflict: number;
  confirmed: number;
  otherAccountQueued: number;
} {
  let pending = 0;
  let submitted = 0;
  let failed = 0;
  let conflict = 0;
  let confirmed = 0;
  let otherAccountQueued = 0;

  for (const item of allOutbox) {
    const belongsToActive = item.ownerUserId === activeOwnerUserId;
    if (!belongsToActive) {
      if (
        item.status === 'PENDING_OFFLINE' ||
        item.status === 'SUBMITTED' ||
        item.status === 'FAILED'
      ) {
        otherAccountQueued += 1;
      }
      continue;
    }
    if (item.status === 'PENDING_OFFLINE') pending += 1;
    else if (item.status === 'SUBMITTED') submitted += 1;
    else if (item.status === 'FAILED') failed += 1;
    else if (item.status === 'CONFLICT') conflict += 1;
    else if (item.status === 'CONFIRMED') confirmed += 1;
  }

  return { pending, submitted, failed, conflict, confirmed, otherAccountQueued };
}

function countDomainOutboxForOwner(
  allDomainOutbox: ReadonlyArray<CausalSyncOutboxEntry>,
  activeOwnerUserId: string | null
): {
  pending: number;
  submitted: number;
  failed: number;
  conflict: number;
  confirmed: number;
  anonymous: number;
} {
  let pending = 0;
  let submitted = 0;
  let failed = 0;
  let conflict = 0;
  let confirmed = 0;
  let anonymous = 0;

  for (const item of allDomainOutbox) {
    if (item.ownerUserId === null && item.status !== 'CONFIRMED') {
      anonymous += 1;
      continue;
    }
    if (item.ownerUserId !== activeOwnerUserId) {
      continue;
    }
    if (item.status === 'PENDING_OFFLINE') pending += 1;
    else if (item.status === 'SUBMITTED') submitted += 1;
    else if (item.status === 'FAILED') failed += 1;
    else if (item.status === 'CONFLICT') conflict += 1;
    else if (item.status === 'CONFIRMED') confirmed += 1;
  }
  return { pending, submitted, failed, conflict, confirmed, anonymous };
}

function cacheRecordToGlobalPage(record: GlobalLeaderboardCacheRecord): GlobalLeaderboardPage {
  return {
    status: 'ready',
    source: 'cache',
    seasonId: record.seasonId,
    category: record.category,
    algorithmVersion: record.algorithmVersion,
    totalEntries: record.totalEntries,
    updatedAt: record.updatedAt,
    fetchedAt: record.fetchedAt,
    entries: record.entries,
    message: 'Loaded from verified offline cache.',
  };
}

function pickHigherDecimalCursor(current: string, candidate: string | null | undefined): string {
  if (!candidate || !/^(0|[1-9][0-9]{0,20})$/.test(candidate)) return current;
  try {
    return BigInt(candidate) > BigInt(current) ? candidate : current;
  } catch {
    return current;
  }
}

let sharedController: UnifiedLeaderboardSyncController | null = null;

export function getUnifiedLeaderboardController(): UnifiedLeaderboardSyncController {
  if (!sharedController) {
    sharedController = new UnifiedLeaderboardSyncController();
  }
  return sharedController;
}

export function resetUnifiedLeaderboardControllerForTests(): void {
  sharedController?.dispose();
  sharedController = null;
}
