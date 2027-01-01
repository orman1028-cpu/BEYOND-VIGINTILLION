import { LEADERBOARD_RANKING_ALGORITHM_VERSION, type LeaderboardCategory } from '../engine/rivalLeague';
import { runWithRuntimeFailSafe } from './onlineRuntime';
import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

export const GLOBAL_LEADERBOARD_SERVICE_ID = 'global_leaderboard';
export const DEFAULT_GLOBAL_LEADERBOARD_RPC_NAME = 'bv_get_global_leaderboard';
export const DEFAULT_GLOBAL_LEADERBOARD_SEASON_ID = 'season-1';
export const GLOBAL_LEADERBOARD_CACHE_TTL_MS = 5 * 60 * 1000;
export const GLOBAL_LEADERBOARD_MAX_PAGE_SIZE = 100;
export const GLOBAL_LEADERBOARD_DEFAULT_PAGE_SIZE = 25;

export const VALID_GLOBAL_LEADERBOARD_CATEGORIES: readonly LeaderboardCategory[] = [
  'overall',
  'wealth',
  'profitability',
  'industrial',
  'scale',
  'population',
  'innovation',
  'prestige',
  'mastery',
];

const VALID_CATEGORY_SET = new Set<string>(VALID_GLOBAL_LEADERBOARD_CATEGORIES);
const SAFE_RPC_NAME_RE = /^[a-z][a-z0-9_]{2,63}$/;
const SAFE_SEASON_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

export type GlobalLeaderboardStatus =
  | 'disabled_local_only'
  | 'not_configured'
  | 'offline'
  | 'backend_pending'
  | 'ready'
  | 'error';

export interface GlobalLeaderboardConfig {
  enabled: boolean;
  rpcName: string;
  seasonId: string;
  cacheTtlMs: number;
}

export interface GlobalLeaderboardEntry {
  entryKey: string;
  displayName: string;
  subtitle: string;
  rank: number;
  score: number;
  algorithmVersion: string;
  updatedAt: string | null;
}

export interface GlobalLeaderboardPage {
  status: GlobalLeaderboardStatus;
  source: 'local-only' | 'cache' | 'remote';
  seasonId: string;
  category: LeaderboardCategory;
  algorithmVersion: string;
  totalEntries: number;
  updatedAt: string | null;
  fetchedAt: number;
  entries: GlobalLeaderboardEntry[];
  message: string;
}

export interface FetchGlobalLeaderboardOptions {
  category?: LeaderboardCategory;
  limit?: number;
  offset?: number;
  config?: Partial<GlobalLeaderboardConfig>;
  nowMs?: number;
  offlineOverride?: boolean;
  /** Dependency-injection seam for deterministic unit testing without touching network. */
  rpcCaller?: (
    fn: string,
    args: { p_category: LeaderboardCategory; p_season_id: string; p_limit: number; p_offset: number }
  ) => PromiseLike<{ data: unknown; error: unknown }>;
  supabaseConfiguredOverride?: boolean;
}

interface CacheSlot {
  page: GlobalLeaderboardPage;
  expiresAt: number;
}

const pageCache = new Map<string, CacheSlot>();
const inFlightRequests = new Map<string, Promise<GlobalLeaderboardPage>>();

function readEnvString(key: string): string | undefined {
  const env = (import.meta as unknown as { env?: Record<string, unknown> }).env;
  const val = env?.[key];
  return typeof val === 'string' ? val.trim() : undefined;
}

/** Resolves non-secret client configuration; global leaderboard stays OFF unless explicitly enabled. */
export function resolveGlobalLeaderboardConfig(
  overrides?: Partial<GlobalLeaderboardConfig>
): GlobalLeaderboardConfig {
  const rawEnabled = overrides?.enabled ?? readEnvString('VITE_GLOBAL_LEADERBOARD_RPC_ENABLED') === 'true';
  const rawRpc = overrides?.rpcName ?? readEnvString('VITE_GLOBAL_LEADERBOARD_RPC_NAME') ?? DEFAULT_GLOBAL_LEADERBOARD_RPC_NAME;
  const rawSeason = overrides?.seasonId ?? DEFAULT_GLOBAL_LEADERBOARD_SEASON_ID;
  const rawTtl = overrides?.cacheTtlMs ?? GLOBAL_LEADERBOARD_CACHE_TTL_MS;

  return {
    enabled: Boolean(rawEnabled),
    rpcName: SAFE_RPC_NAME_RE.test(rawRpc) ? rawRpc : DEFAULT_GLOBAL_LEADERBOARD_RPC_NAME,
    seasonId: SAFE_SEASON_ID_RE.test(rawSeason) ? rawSeason : DEFAULT_GLOBAL_LEADERBOARD_SEASON_ID,
    cacheTtlMs: Number.isFinite(rawTtl) && rawTtl >= 0 ? rawTtl : GLOBAL_LEADERBOARD_CACHE_TTL_MS,
  };
}

export function clearGlobalLeaderboardCache(): void {
  pageCache.clear();
  inFlightRequests.clear();
}

export function clampLeaderboardLimit(limit?: number): number {
  const raw = typeof limit === 'number' && Number.isFinite(limit) ? Math.trunc(limit) : GLOBAL_LEADERBOARD_DEFAULT_PAGE_SIZE;
  return Math.max(1, Math.min(raw, GLOBAL_LEADERBOARD_MAX_PAGE_SIZE));
}

export function clampLeaderboardOffset(offset?: number): number {
  const raw = typeof offset === 'number' && Number.isFinite(offset) ? Math.trunc(offset) : 0;
  return Math.max(0, Math.min(raw, 10_000));
}

export function buildEmptyGlobalLeaderboardPage(params: {
  status: GlobalLeaderboardStatus;
  seasonId: string;
  category: LeaderboardCategory;
  nowMs?: number;
  message: string;
}): GlobalLeaderboardPage {
  return {
    status: params.status,
    source: 'local-only',
    seasonId: params.seasonId,
    category: params.category,
    algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
    totalEntries: 0,
    updatedAt: null,
    fetchedAt: params.nowMs ?? Date.now(),
    entries: [],
    message: params.message,
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeText(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function isValidIsoOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) return null;
  const ts = Date.parse(trimmed);
  return Number.isFinite(ts) ? new Date(ts).toISOString() : null;
}

/**
 * Deterministic competition ranking validator/normalizer (1, 1, 3) matching
 * rankLeaderboardEntries in src/engine/rivalLeague.ts.
 */
export function sortAndRankGlobalEntries(
  entries: ReadonlyArray<GlobalLeaderboardEntry>
): GlobalLeaderboardEntry[] {
  const sorted = [...entries].sort(
    (a, b) =>
      b.score - a.score ||
      (a.entryKey < b.entryKey ? -1 : a.entryKey > b.entryKey ? 1 : 0)
  );
  let prevScore: number | null = null;
  let currentRank = 0;
  return sorted.map((entry, idx) => {
    if (idx === 0 || entry.score !== prevScore) currentRank = idx + 1;
    prevScore = entry.score;
    return { ...entry, rank: currentRank };
  });
}

/**
 * Strictly validates the read-only payload returned by bv_get_global_leaderboard.
 * Malformed rows or out-of-range scores are rejected instead of coerced silently.
 */
export function parseGlobalLeaderboardRpcPayload(
  payload: unknown,
  expectedCategory: LeaderboardCategory,
  nowMs: number = Date.now()
): GlobalLeaderboardPage | null {
  if (!isPlainRecord(payload)) return null;

  const seasonId = sanitizeText(payload.seasonId, 64);
  const category = payload.category;
  const algorithmVersion = sanitizeText(payload.algorithmVersion, 80);
  const rawTotal = payload.totalEntries;
  const rawEntries = payload.entries;

  if (
    !seasonId ||
    !SAFE_SEASON_ID_RE.test(seasonId) ||
    typeof category !== 'string' ||
    !VALID_CATEGORY_SET.has(category) ||
    category !== expectedCategory ||
    !algorithmVersion ||
    typeof rawTotal !== 'number' ||
    !Number.isInteger(rawTotal) ||
    rawTotal < 0 ||
    rawTotal > 10_000_000 ||
    !Array.isArray(rawEntries) ||
    rawEntries.length > GLOBAL_LEADERBOARD_MAX_PAGE_SIZE
  ) {
    return null;
  }

  const seenKeys = new Set<string>();
  const validated: GlobalLeaderboardEntry[] = [];

  for (const candidate of rawEntries) {
    if (!isPlainRecord(candidate)) return null;
    const entryKey = sanitizeText(candidate.entryKey, 64);
    const displayName = sanitizeText(candidate.displayName, 60);
    const subtitle = sanitizeText(candidate.subtitle, 100) ?? 'Company Founder';
    const rank = candidate.rank;
    const score = candidate.score;
    const entryAlg = sanitizeText(candidate.algorithmVersion, 80) ?? algorithmVersion;
    const rawUpdatedAt = candidate.updatedAt;
    const parsedUpdatedAt = isValidIsoOrNull(rawUpdatedAt);

    if (
      !entryKey ||
      seenKeys.has(entryKey) ||
      !displayName ||
      typeof rank !== 'number' ||
      !Number.isInteger(rank) ||
      rank < 1 ||
      rank > 10_000_000 ||
      typeof score !== 'number' ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > 1000 ||
      (rawUpdatedAt !== null && rawUpdatedAt !== undefined && parsedUpdatedAt === null)
    ) {
      return null;
    }

    seenKeys.add(entryKey);
    validated.push({
      entryKey,
      displayName,
      subtitle,
      rank,
      score: Number(score.toFixed(3)),
      algorithmVersion: entryAlg,
      updatedAt: parsedUpdatedAt,
    });
  }

  // Re-verify deterministic ordering & keep server-reported rank only if non-empty.
  validated.sort(
    (a, b) =>
      a.rank - b.rank ||
      b.score - a.score ||
      (a.entryKey < b.entryKey ? -1 : a.entryKey > b.entryKey ? 1 : 0)
  );

  return {
    status: 'ready',
    source: 'remote',
    seasonId,
    category: expectedCategory,
    algorithmVersion,
    totalEntries: rawTotal,
    updatedAt: isValidIsoOrNull(payload.updatedAt),
    fetchedAt: nowMs,
    entries: validated,
    message: 'Verified server-computed global standings loaded.',
  };
}

function isRpcMissingError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  const msg = String((err as { message?: unknown }).message ?? '');
  return code === 'PGRST202' || code === '42883' || /could not find the function/i.test(msg);
}

/**
 * Fetches read-only server-computed global leaderboard standings.
 *
 * SECURITY CONTRACT:
 * - This module exposes NO score-submission or ranking-mutation RPC.
 * - All writes to global rankings MUST happen server-side via verified command replay.
 * - Offline, unconfigured, or disabled states degrade cleanly to local-only mode.
 */
export async function fetchGlobalLeaderboardPage(
  options: FetchGlobalLeaderboardOptions = {}
): Promise<GlobalLeaderboardPage> {
  const category: LeaderboardCategory =
    options.category && VALID_CATEGORY_SET.has(options.category) ? options.category : 'overall';
  const config = resolveGlobalLeaderboardConfig(options.config);
  const limit = clampLeaderboardLimit(options.limit);
  const offset = clampLeaderboardOffset(options.offset);
  const nowMs = options.nowMs ?? Date.now();

  if (!config.enabled) {
    return buildEmptyGlobalLeaderboardPage({
      status: 'disabled_local_only',
      seasonId: config.seasonId,
      category,
      nowMs,
      message: 'Global cross-account leaderboard is disabled; using local historical simulation.',
    });
  }

  const offline = options.offlineOverride ?? (typeof navigator !== 'undefined' && navigator.onLine === false);
  if (offline) {
    return buildEmptyGlobalLeaderboardPage({
      status: 'offline',
      seasonId: config.seasonId,
      category,
      nowMs,
      message: 'Offline mode active; local simulation standings remain available.',
    });
  }

  const configured = options.supabaseConfiguredOverride ?? isSupabaseConfigured();
  if (!configured && !options.rpcCaller) {
    return buildEmptyGlobalLeaderboardPage({
      status: 'not_configured',
      seasonId: config.seasonId,
      category,
      nowMs,
      message: 'Cloud backend is not configured; using local simulation standings.',
    });
  }

  const cacheKey = `${config.seasonId}:${category}:${limit}:${offset}`;
  const cached = pageCache.get(cacheKey);
  if (cached && nowMs < cached.expiresAt) {
    return { ...cached.page, source: 'cache' };
  }

  const pending = inFlightRequests.get(cacheKey);
  if (pending) return pending;

  const task = (async (): Promise<GlobalLeaderboardPage> => {
    let missingBackend = false;

    try {
      const outcome = await runWithRuntimeFailSafe<GlobalLeaderboardPage>({
        serviceId: GLOBAL_LEADERBOARD_SERVICE_ID,
        nowMs,
        offlineOverride: options.offlineOverride,
        remoteCall: async () => {
          const caller =
            options.rpcCaller ??
            (() => {
              const client = getSupabaseClient();
              return client.rpc.bind(client) as unknown as NonNullable<FetchGlobalLeaderboardOptions['rpcCaller']>;
            })();

          const { data, error } = await caller(config.rpcName, {
            p_category: category,
            p_season_id: config.seasonId,
            p_limit: limit,
            p_offset: offset,
          });

          if (error) {
            if (isRpcMissingError(error)) {
              missingBackend = true;
            }
            throw error;
          }

          const parsed = parseGlobalLeaderboardRpcPayload(data, category, nowMs);
          if (!parsed) {
            throw new Error('Malformed global leaderboard payload rejected.');
          }
          return parsed;
        },
        localFallback: (reason) => {
          if (missingBackend) {
            return buildEmptyGlobalLeaderboardPage({
              status: 'backend_pending',
              seasonId: config.seasonId,
              category,
              nowMs,
              message: 'Global leaderboard backend RPC is not yet deployed; local simulation stays active.',
            });
          }
          if (reason === 'OFFLINE') {
            return buildEmptyGlobalLeaderboardPage({
              status: 'offline',
              seasonId: config.seasonId,
              category,
              nowMs,
              message: 'Offline mode active; local simulation standings remain available.',
            });
          }
          return buildEmptyGlobalLeaderboardPage({
            status: 'error',
            seasonId: config.seasonId,
            category,
            nowMs,
            message: 'Unable to fetch global leaderboard right now; local simulation remains active.',
          });
        },
      });

      const resolved = outcome.value;
      if (resolved.status === 'ready' || resolved.status === 'backend_pending') {
        pageCache.set(cacheKey, {
          page: resolved,
          expiresAt: nowMs + config.cacheTtlMs,
        });
      }
      return resolved;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, task);
  return task;
}
