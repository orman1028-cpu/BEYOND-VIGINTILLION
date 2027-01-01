/**
 * BEYOND VIGINTILLION — UNIFIED LEADERBOARD ENGINE & SYNC CONTROLLER
 *
 * Unifies:
 *   1. Local Live Projection (always active offline & online via `rivalLeague.ts`)
 *   2. Durable IndexedDB persistence + transactional outbox (`leaderboardStore.ts`)
 *   3. Read-only verified Global Leaderboard standings (`globalLeaderboard.ts`)
 *   4. Automatic reconnect flush on browser `'online'` events with exponential backoff
 *
 * SECURITY:
 *   - ZERO authoritative client score submission RPCs.
 *   - Global verified rankings only enter view when validated from server RPC or durable cache.
 *   - Missing backend RPC (`PGRST202`) reports `BACKEND_PENDING` without dropping queued checkpoints.
 */

import {
  LEADERBOARD_RANKING_ALGORITHM_VERSION,
  buildLeaderboardEntries,
  rankLeaderboardEntries,
  type LeaderboardCategory,
  type LeaderboardEntry,
  type LocalRivalLeagueState,
} from '../engine/rivalLeague';
import type { EconomicSummary, GameState } from '../engine/types';
import { getOrCreateLocalDeviceId } from '../engine/causal/offlineCausalStore';
import {
  GLOBAL_LEADERBOARD_CACHE_TTL_MS,
  fetchGlobalLeaderboardPage,
  resolveGlobalLeaderboardConfig,
  type GlobalLeaderboardEntry,
  type GlobalLeaderboardPage,
} from './globalLeaderboard';
import {
  UNIFIED_LEADERBOARD_CATEGORIES,
  UNIFIED_LEADERBOARD_CONTRACT_VERSION,
  UNIFIED_LEADERBOARD_DEFAULT_SEASON_ID,
  UNIFIED_LEADERBOARD_SCHEMA_VERSION,
  buildProjectionId,
  canonicalizeForHash,
  classifyLeaderboardSyncError,
  computeProjectionBucket,
  computeRetryBackoffMs,
  createOutboxEntryFromProjection,
  parseCommandAckResponse,
  stableLeaderboardHash,
  toLeaderboardSyncCommand,
  type GlobalLeaderboardCacheRecord,
  type LeaderboardCategoryEntryRecord,
  type LeaderboardErrorCode,
  type LeaderboardOutboxEntry,
  type LeaderboardProjectionRecord,
  type LeaderboardSyncStateRecord,
  type LeaderboardSyncStatus,
  type UnifiedLeaderboardScope,
} from './leaderboardContract';
import {
  getLeaderboardStoreBackend,
  type DurableStorageMode,
  type LeaderboardStoreBackend,
} from './leaderboardStore';
import { enqueueSyncCommand, type SyncCommandInput } from './supabaseSync';

export type UnifiedEntryProvenance =
  | 'local-live'
  | 'local-ai'
  | 'global-verified'
  | 'global-cached';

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
  scope: UnifiedLeaderboardScope;
  status: LeaderboardSyncStatus;
  storageMode: DurableStorageMode;
  online: boolean;
  globalFeatureEnabled: boolean;
  pendingOutboxCount: number;
  failedOutboxCount: number;
  conflictOutboxCount: number;
  confirmedOutboxCount: number;
  durableProjectionCount: number;
  lastCursor: string;
  lastProjectionAt: number | null;
  lastSyncedAt: number | null;
  lastGlobalFetchAt: number | null;
  lastGlobalUpdatedAt: string | null;
  lastErrorCode: LeaderboardErrorCode | null;
  lastErrorMessage: string | null;
  latestProjection: LeaderboardProjectionRecord | null;
  durableHistory: LeaderboardProjectionRecord[];
  globalPage: GlobalLeaderboardPage | null;
  globalCacheSource: 'none' | 'remote' | 'durable-cache';
}

export interface UnifiedLeaderboardTransport {
  sendCheckpointCommand(input: SyncCommandInput): Promise<unknown>;
  fetchGlobalPage(category: LeaderboardCategory, seasonId: string, nowMs: number): Promise<GlobalLeaderboardPage>;
}

export interface UnifiedLeaderboardControllerOptions {
  store?: LeaderboardStoreBackend;
  seasonId?: string;
  deviceId?: string;
  transport?: UnifiedLeaderboardTransport;
  globalEnabledOverride?: boolean;
  isOnlineOverride?: () => boolean;
  nowMs?: () => number;
  cacheTtlMs?: number;
  maxFlushBatch?: number;
  attachBrowserListeners?: boolean;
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
  capturedAt: number = Date.now()
): LeaderboardProjectionRecord {
  const simulatedSeconds = Math.max(0, Math.floor(Number.isFinite(league.simulatedSeconds) ? league.simulatedSeconds : 0));
  const bucket = computeProjectionBucket(simulatedSeconds);
  const safeCapturedAt = Number.isFinite(capturedAt) && capturedAt > 0 ? Math.floor(capturedAt) : Date.now();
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
    hasRegisteredCompany: economy.totalBusinessesOwned > 0,
    playerEligible: economy.totalBusinessesOwned > 0,
    contentHash,
    rankings,
  };
}

/**
 * Merges Local Live Projection entries with optional verified Global entries
 * according to the active Unified Leaderboard scope (`unified` | `local` | `global`).
 * Deterministic competition ranking (1, 1, 3) is preserved identically across all modes.
 */
export function buildUnifiedLeaderboardEntries(params: {
  scope: UnifiedLeaderboardScope;
  localEntries: ReadonlyArray<LeaderboardEntry>;
  globalEntries?: ReadonlyArray<GlobalLeaderboardEntry>;
  globalSource?: 'none' | 'remote' | 'durable-cache';
}): UnifiedLeaderboardEntry[] {
  const { scope, localEntries, globalEntries = [], globalSource = 'none' } = params;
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

  if (scope === 'local') {
    return rankLeaderboardEntries(mappedLocal);
  }

  if (scope === 'global') {
    return rankLeaderboardEntries(mappedGlobal);
  }

  // Unified scope: combine Local Live Projection with verified global standings (if available)
  // without dropping the player's offline live projection or AI rivals.
  const combined = [...mappedLocal, ...mappedGlobal];
  return rankLeaderboardEntries(combined);
}

function deriveSyncStatus(params: {
  online: boolean;
  syncing: boolean;
  globalFeatureEnabled: boolean;
  pendingCount: number;
  failedCount: number;
  conflictCount: number;
  lastErrorCode: LeaderboardErrorCode | null;
  lastSyncedAt: number | null;
  globalPage: GlobalLeaderboardPage | null;
}): LeaderboardSyncStatus {
  if (params.conflictCount > 0 || params.lastErrorCode === 'CONFLICT_IDEMPOTENCY') return 'CONFLICT';
  if (params.syncing) return 'SYNCING';
  if (!params.online) {
    return params.pendingCount > 0 || params.failedCount > 0 ? 'QUEUED_OFFLINE' : 'LOCAL_LIVE';
  }
  if (!params.globalFeatureEnabled || params.lastErrorCode === 'RPC_MISSING' || params.globalPage?.status === 'backend_pending') {
    return 'BACKEND_PENDING';
  }
  if (params.failedCount > 0 || (params.lastErrorCode && params.lastErrorCode !== 'OFFLINE')) {
    return 'DEGRADED';
  }
  if (params.pendingCount > 0) return 'QUEUED_OFFLINE';
  if (params.lastSyncedAt !== null && (params.globalPage?.status === 'ready' || params.globalPage === null)) {
    return 'SYNCED';
  }
  return 'LOCAL_LIVE';
}

function defaultOnlineCheck(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

function createDefaultTransport(): UnifiedLeaderboardTransport {
  return {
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
  private readonly deviceIdOverride?: string;
  private readonly transport: UnifiedLeaderboardTransport;
  private readonly globalEnabledOverride?: boolean;
  private readonly isOnlineFn: () => boolean;
  private readonly nowMsFn: () => number;
  private readonly cacheTtlMs: number;
  private readonly maxFlushBatch: number;
  private readonly attachBrowserListeners: boolean;

  private storePromise: Promise<LeaderboardStoreBackend> | null = null;
  private storeInstance: LeaderboardStoreBackend | null = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private flushing = false;
  private listeners = new Set<(snapshot: UnifiedLeaderboardSyncSnapshot) => void>();
  private cleanupBrowserListeners: (() => void) | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  private snapshot: UnifiedLeaderboardSyncSnapshot;

  constructor(options: UnifiedLeaderboardControllerOptions = {}) {
    this.seasonId = options.seasonId ?? UNIFIED_LEADERBOARD_DEFAULT_SEASON_ID;
    this.deviceIdOverride = options.deviceId;
    this.transport = options.transport ?? createDefaultTransport();
    this.globalEnabledOverride = options.globalEnabledOverride;
    this.isOnlineFn = options.isOnlineOverride ?? defaultOnlineCheck;
    this.nowMsFn = options.nowMs ?? (() => Date.now());
    this.cacheTtlMs = options.cacheTtlMs ?? GLOBAL_LEADERBOARD_CACHE_TTL_MS;
    this.maxFlushBatch = Math.max(1, Math.min(50, Math.trunc(options.maxFlushBatch ?? 15)));
    this.attachBrowserListeners = options.attachBrowserListeners ?? (typeof window !== 'undefined');

    if (options.store) {
      this.storeInstance = options.store;
      this.storePromise = Promise.resolve(options.store);
    }

    const globalEnabled = this.resolveGlobalEnabled();
    this.snapshot = {
      contractVersion: UNIFIED_LEADERBOARD_CONTRACT_VERSION,
      algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
      seasonId: this.seasonId,
      scope: 'unified',
      status: globalEnabled ? 'LOCAL_LIVE' : 'BACKEND_PENDING',
      storageMode: options.store?.mode ?? 'memory-fallback',
      online: this.isOnlineFn(),
      globalFeatureEnabled: globalEnabled,
      pendingOutboxCount: 0,
      failedOutboxCount: 0,
      conflictOutboxCount: 0,
      confirmedOutboxCount: 0,
      durableProjectionCount: 0,
      lastCursor: '0',
      lastProjectionAt: null,
      lastSyncedAt: null,
      lastGlobalFetchAt: null,
      lastGlobalUpdatedAt: null,
      lastErrorCode: null,
      lastErrorMessage: null,
      latestProjection: null,
      durableHistory: [],
      globalPage: null,
      globalCacheSource: 'none',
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

  private resolveDeviceId(): string {
    return this.deviceIdOverride ?? getOrCreateLocalDeviceId();
  }

  private emit(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.snapshot);
      } catch {
        // UI listeners must never disrupt leaderboard sync execution.
      }
    }
  }

  private updateSnapshot(partial: Partial<UnifiedLeaderboardSyncSnapshot>): void {
    const merged: UnifiedLeaderboardSyncSnapshot = {
      ...this.snapshot,
      ...partial,
    };
    merged.status = deriveSyncStatus({
      online: merged.online,
      syncing: this.flushing,
      globalFeatureEnabled: merged.globalFeatureEnabled,
      pendingCount: merged.pendingOutboxCount,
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

  public setScope(scope: UnifiedLeaderboardScope): void {
    if (this.snapshot.scope === scope) return;
    this.updateSnapshot({ scope });
  }

  /**
   * Hydrates durable state from IndexedDB and attaches automatic reconnect listeners once.
   */
  public async init(): Promise<UnifiedLeaderboardSyncSnapshot> {
    if (this.initialized) return this.snapshot;
    if (this.initPromise) {
      await this.initPromise;
      return this.snapshot;
    }

    this.initPromise = (async () => {
      const store = await this.getStore();
      const deviceId = this.resolveDeviceId();
      const [syncState, projections, outbox] = await Promise.all([
        store.getSyncState(deviceId),
        store.listProjections(96),
        store.listOutbox(),
      ]);

      const counts = countOutbox(outbox);
      const cachedOverall = await store.getGlobalCache(`${this.seasonId}:overall`);
      const hydratedGlobal: GlobalLeaderboardPage | null = cachedOverall
        ? cacheRecordToGlobalPage(cachedOverall)
        : null;

      if (this.attachBrowserListeners && typeof window !== 'undefined' && !this.cleanupBrowserListeners) {
        const onOnline = () => {
          this.updateSnapshot({ online: true });
          void this.handleReconnect();
        };
        const onOffline = () => {
          if (this.retryTimer) {
            clearTimeout(this.retryTimer);
            this.retryTimer = null;
          }
          this.updateSnapshot({ online: false });
        };
        window.addEventListener('online', onOnline);
        window.addEventListener('offline', onOffline);
        this.cleanupBrowserListeners = () => {
          window.removeEventListener('online', onOnline);
          window.removeEventListener('offline', onOffline);
        };
      }

      this.initialized = true;
      this.updateSnapshot({
        storageMode: store.mode,
        online: this.isOnlineFn(),
        globalFeatureEnabled: this.resolveGlobalEnabled(),
        pendingOutboxCount: counts.pending,
        failedOutboxCount: counts.failed,
        conflictOutboxCount: counts.conflict,
        confirmedOutboxCount: counts.confirmed,
        durableProjectionCount: projections.length,
        latestProjection: projections[0] ?? null,
        durableHistory: projections,
        lastCursor: syncState.lastCursor,
        lastProjectionAt: syncState.lastProjectionAt,
        lastSyncedAt: syncState.lastSyncedAt,
        lastGlobalFetchAt: syncState.lastGlobalFetchAt,
        lastGlobalUpdatedAt: syncState.lastGlobalUpdatedAt,
        lastErrorCode: syncState.lastErrorCode,
        lastErrorMessage: syncState.lastErrorMessage,
        globalPage: hydratedGlobal,
        globalCacheSource: hydratedGlobal ? 'durable-cache' : 'none',
      });
    })();

    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
    return this.snapshot;
  }

  private async refreshCountersFromStore(store: LeaderboardStoreBackend): Promise<{
    projections: LeaderboardProjectionRecord[];
    outbox: LeaderboardOutboxEntry[];
    syncState: LeaderboardSyncStateRecord;
  }> {
    const [projections, outbox, syncState] = await Promise.all([
      store.listProjections(96),
      store.listOutbox(),
      store.getSyncState(this.resolveDeviceId()),
    ]);
    const counts = countOutbox(outbox);
    this.updateSnapshot({
      storageMode: store.mode,
      pendingOutboxCount: counts.pending,
      failedOutboxCount: counts.failed,
      conflictOutboxCount: counts.conflict,
      confirmedOutboxCount: counts.confirmed,
      durableProjectionCount: projections.length,
      latestProjection: projections[0] ?? null,
      durableHistory: projections,
      lastCursor: syncState.lastCursor,
      lastProjectionAt: syncState.lastProjectionAt,
      lastSyncedAt: syncState.lastSyncedAt,
      lastGlobalFetchAt: syncState.lastGlobalFetchAt,
      lastGlobalUpdatedAt: syncState.lastGlobalUpdatedAt,
      lastErrorCode: syncState.lastErrorCode,
      lastErrorMessage: syncState.lastErrorMessage,
    });
    return { projections, outbox, syncState };
  }

  /**
   * Atomically persists a Local Live Projection and (optionally) enqueues its
   * idempotent checkpoint command in the transactional outbox.
   */
  public async recordLocalProjection(
    playerState: GameState,
    economy: EconomicSummary,
    league: LocalRivalLeagueState,
    options: { enqueueOutbox?: boolean; forceOutbox?: boolean; capturedAt?: number } = {}
  ): Promise<{ projection: LeaderboardProjectionRecord; outboxOutcome: string }> {
    await this.init();
    const store = await this.getStore();
    const nowMs = options.capturedAt ?? this.nowMsFn();
    const projection = buildLocalLeaderboardProjection(playerState, economy, league, this.seasonId, nowMs);

    const shouldEnqueue =
      options.forceOutbox === true ||
      (options.enqueueOutbox !== false &&
        projection.playerEligible &&
        league.simulatedSeconds >= 900);

    const outboxEntry = shouldEnqueue ? createOutboxEntryFromProjection(projection, nowMs) : null;

    const commitResult = await store.commitProjectionWithOutbox(projection, outboxEntry, {
      deviceId: this.resolveDeviceId(),
      seasonId: this.seasonId,
      localLeagueUpdatedAt: league.lastUpdatedAt,
    });

    if (commitResult.outboxOutcome === 'conflict') {
      await store.patchSyncState(
        {
          lastErrorCode: 'CONFLICT_IDEMPOTENCY',
          lastErrorMessage: commitResult.reason ?? 'Outbox idempotency conflict detected.',
        },
        this.resolveDeviceId()
      );
    }

    await this.refreshCountersFromStore(store);

    if (
      commitResult.outboxOutcome === 'enqueued' &&
      this.isOnlineFn() &&
      this.resolveGlobalEnabled()
    ) {
      void this.flushOutbox();
    }

    return { projection, outboxOutcome: commitResult.outboxOutcome };
  }

  /**
   * Flushes pending/retryable outbox checkpoints through the authoritative transport.
   * Preserves failed entries with exponential backoff; halts batch cleanly when backend RPC is missing or offline.
   */
  public async flushOutbox(options: { ignoreBackoff?: boolean } = {}): Promise<{
    confirmed: number;
    failed: number;
    conflicts: number;
    skippedReason: LeaderboardErrorCode | null;
  }> {
    await this.init();
    if (this.flushing) {
      return { confirmed: 0, failed: 0, conflicts: 0, skippedReason: null };
    }

    const online = this.isOnlineFn();
    if (!online) {
      this.updateSnapshot({ online: false });
      return { confirmed: 0, failed: 0, conflicts: 0, skippedReason: 'OFFLINE' };
    }

    const store = await this.getStore();
    if (!this.resolveGlobalEnabled()) {
      this.updateSnapshot({
        globalFeatureEnabled: false,
        lastErrorCode: null,
        lastErrorMessage: null,
      });
      return { confirmed: 0, failed: 0, conflicts: 0, skippedReason: 'RPC_MISSING' };
    }

    const nowMs = this.nowMsFn();
    const outbox = await store.listOutbox();
    const eligible = outbox.filter((entry) => {
      if (entry.status !== 'PENDING_OFFLINE' && entry.status !== 'FAILED') return false;
      return options.ignoreBackoff ? true : nowMs >= entry.nextRetryAt;
    });

    if (eligible.length === 0) {
      return { confirmed: 0, failed: 0, conflicts: 0, skippedReason: null };
    }

    this.flushing = true;
    this.updateSnapshot({ online: true });

    let confirmed = 0;
    let failed = 0;
    let conflicts = 0;
    let skippedReason: LeaderboardErrorCode | null = null;
    let earliestRetryAt: number | null = null;
    const deviceId = this.resolveDeviceId();

    try {
      for (const entry of eligible.slice(0, this.maxFlushBatch)) {
        try {
          const rawAck = await this.transport.sendCheckpointCommand(
            toLeaderboardSyncCommand(deviceId, entry)
          );
          const ack = parseCommandAckResponse(rawAck);

          if (!ack.accepted && ack.serverStatus === 'CONFLICT') {
            conflicts += 1;
            await store.updateOutboxEntryAndMeta(
              {
                ...entry,
                status: 'CONFLICT',
                attempts: entry.attempts + 1,
                updatedAt: nowMs,
                lastErrorCode: 'CONFLICT_IDEMPOTENCY',
                lastErrorMessage: ack.message ?? 'Server rejected duplicate key with mismatched payload.',
              },
              {
                lastErrorCode: 'CONFLICT_IDEMPOTENCY',
                lastErrorMessage: ack.message ?? 'Server rejected duplicate key with mismatched payload.',
              }
            );
            continue;
          }

          if (!ack.accepted) {
            failed += 1;
            const attempts = entry.attempts + 1;
            const nextRetryAt = nowMs + computeRetryBackoffMs(attempts);
            earliestRetryAt = earliestRetryAt === null ? nextRetryAt : Math.min(earliestRetryAt, nextRetryAt);
            await store.updateOutboxEntryAndMeta(
              {
                ...entry,
                status: 'FAILED',
                attempts,
                nextRetryAt,
                updatedAt: nowMs,
                lastErrorCode: ack.errorCode ?? 'MALFORMED_PAYLOAD',
                lastErrorMessage: ack.message ?? 'Checkpoint rejected by server.',
              },
              {
                lastErrorCode: ack.errorCode ?? 'MALFORMED_PAYLOAD',
                lastErrorMessage: ack.message ?? 'Checkpoint rejected by server.',
              }
            );
            continue;
          }

          confirmed += 1;
          const nextCursor = pickHigherDecimalCursor(
            (await store.getSyncState(deviceId)).lastCursor,
            ack.eventSeq
          );
          await store.updateOutboxEntryAndMeta(
            {
              ...entry,
              status: 'CONFIRMED',
              attempts: entry.attempts + 1,
              updatedAt: nowMs,
              acknowledgedEventSeq: ack.eventSeq ?? null,
              lastErrorCode: null,
              lastErrorMessage: null,
            },
            {
              lastCursor: nextCursor,
              lastSyncedAt: nowMs,
              lastErrorCode: null,
              lastErrorMessage: null,
            }
          );
        } catch (err) {
          const classified = classifyLeaderboardSyncError(err);
          if (classified.code === 'RPC_MISSING') {
            skippedReason = 'RPC_MISSING';
            await store.patchSyncState(
              {
                lastErrorCode: 'RPC_MISSING',
                lastErrorMessage: classified.message,
              },
              deviceId
            );
            break;
          }
          if (classified.code === 'CONFLICT_IDEMPOTENCY') {
            conflicts += 1;
            await store.updateOutboxEntryAndMeta(
              {
                ...entry,
                status: 'CONFLICT',
                attempts: entry.attempts + 1,
                updatedAt: nowMs,
                lastErrorCode: classified.code,
                lastErrorMessage: classified.message,
              },
              {
                lastErrorCode: classified.code,
                lastErrorMessage: classified.message,
              }
            );
            continue;
          }

          failed += 1;
          const attempts = entry.attempts + 1;
          const nextRetryAt = nowMs + computeRetryBackoffMs(attempts);
          earliestRetryAt = earliestRetryAt === null ? nextRetryAt : Math.min(earliestRetryAt, nextRetryAt);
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
            {
              lastErrorCode: classified.code,
              lastErrorMessage: classified.message,
            }
          );

          if (classified.code === 'OFFLINE' || classified.code === 'UNAUTHENTICATED') {
            skippedReason = classified.code;
            break;
          }
        }
      }
    } finally {
      this.flushing = false;
      await this.refreshCountersFromStore(store);
      this.scheduleRetryIfNeeded(earliestRetryAt);
    }

    return { confirmed, failed, conflicts, skippedReason };
  }

  private scheduleRetryIfNeeded(nextRetryAt: number | null): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (!this.attachBrowserListeners || typeof setTimeout === 'undefined') return;
    if (nextRetryAt === null || !this.isOnlineFn()) return;
    const delayMs = Math.max(1_000, nextRetryAt - this.nowMsFn());
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.isOnlineFn()) {
        void this.flushOutbox();
      }
    }, delayMs);
  }

  /**
   * Loads read-only verified global standings for the selected category, persisting
   * valid server responses in IndexedDB `global_cache` for seamless offline continuity.
   */
  public async refreshGlobal(
    category: LeaderboardCategory,
    options: { force?: boolean } = {}
  ): Promise<GlobalLeaderboardPage | null> {
    await this.init();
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

    const page = await this.transport.fetchGlobalPage(category, this.seasonId, nowMs);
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
      await store.putGlobalCache(record);
      await store.patchSyncState(
        {
          lastGlobalFetchAt: nowMs,
          lastGlobalUpdatedAt: page.updatedAt,
          lastErrorCode: null,
          lastErrorMessage: null,
        },
        this.resolveDeviceId()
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

    // Degrade gracefully to durable cache if remote returned error/offline/backend_pending.
    const cached = await store.getGlobalCache(cacheKey);
    const fallbackPage = cached ? cacheRecordToGlobalPage(cached) : page;
    this.updateSnapshot({
      globalPage: fallbackPage,
      globalCacheSource: cached ? 'durable-cache' : 'none',
      lastErrorCode: page.status === 'backend_pending' ? 'RPC_MISSING' : page.status === 'offline' ? 'OFFLINE' : null,
      lastErrorMessage: page.message,
    });
    return fallbackPage;
  }

  /**
   * Automatic reconnect handler: flushes queued checkpoints then refreshes global standings.
   */
  public async handleReconnect(category: LeaderboardCategory = 'overall'): Promise<void> {
    await this.flushOutbox({ ignoreBackoff: true });
    await this.refreshGlobal(category, { force: true });
  }

  public async clearLocalStore(): Promise<void> {
    const store = await this.getStore();
    await store.clearAll();
    await this.refreshCountersFromStore(store);
    this.updateSnapshot({
      globalPage: null,
      globalCacheSource: 'none',
    });
  }

  public dispose(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.cleanupBrowserListeners?.();
    this.cleanupBrowserListeners = null;
    this.listeners.clear();
  }
}

function countOutbox(outbox: ReadonlyArray<LeaderboardOutboxEntry>): {
  pending: number;
  failed: number;
  conflict: number;
  confirmed: number;
} {
  let pending = 0;
  let failed = 0;
  let conflict = 0;
  let confirmed = 0;
  for (const item of outbox) {
    if (item.status === 'PENDING_OFFLINE' || item.status === 'SUBMITTED') pending += 1;
    else if (item.status === 'FAILED') failed += 1;
    else if (item.status === 'CONFLICT') conflict += 1;
    else if (item.status === 'CONFIRMED') confirmed += 1;
  }
  return { pending, failed, conflict, confirmed };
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
    message: 'Loaded from durable offline cache.',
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
