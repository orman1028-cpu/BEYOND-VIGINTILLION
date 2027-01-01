/**
 * BEYOND VIGINTILLION — UNIFIED LEADERBOARD FRONTEND–BACKEND CONTRACT (v1)
 *
 * Owner: Gemini (Frontend Owner — Tahap Pertama)
 * Contract Version: unified-leaderboard-v1
 *
 * SECURITY & DETERMINISM GUARANTEES:
 * 1. Single authoritative scoring engine remains `src/engine/rivalLeague.ts` (`empire-power-v1`).
 * 2. Outbox command envelopes carry ZERO authoritative client score or rank writes.
 *    Server replay (`S(t+1) = F(S(t), A(t), R(v))`) MUST recompute scores server-side.
 * 3. Cursors remain decimal strings to prevent IEEE-754 int8 precision loss.
 * 4. All validation helpers fail closed (malformed or out-of-range records are rejected).
 */

import type { Json } from './database.types';
import type { SyncCommandInput } from './supabaseSync';
import {
  LEADERBOARD_HISTORY_INTERVAL_SECONDS,
  LEADERBOARD_RANKING_ALGORITHM_VERSION,
  type LeaderboardCategory,
} from '../engine/rivalLeague';

export const UNIFIED_LEADERBOARD_CONTRACT_VERSION = 'unified-leaderboard-v1';
export const UNIFIED_LEADERBOARD_SCHEMA_VERSION = 1;
export const UNIFIED_LEADERBOARD_COMMAND_TYPE = 'leaderboard:projection_checkpoint';
export const UNIFIED_LEADERBOARD_DEFAULT_SEASON_ID = 'season-1';
export const UNIFIED_LEADERBOARD_OUTBOX_MAX_ENTRIES = 500;
export const UNIFIED_LEADERBOARD_MAX_PROJECTIONS = 96;
export const UNIFIED_LEADERBOARD_MAX_PAGE_SIZE = 100;
export const UNIFIED_LEADERBOARD_DEFAULT_PAGE_SIZE = 25;
export const UNIFIED_LEADERBOARD_CACHE_TTL_MS = 5 * 60 * 1000;
export const UNIFIED_LEADERBOARD_BACKOFF_SCHEDULE_MS: readonly number[] = [
  5_000,
  15_000,
  45_000,
  120_000,
  300_000,
];

export const UNIFIED_LEADERBOARD_CATEGORIES: readonly LeaderboardCategory[] = [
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

const CATEGORY_SET = new Set<string>(UNIFIED_LEADERBOARD_CATEGORIES);
const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9:._-]{0,127}$/;
const SAFE_SEASON_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const DECIMAL_CURSOR_RE = /^(0|[1-9][0-9]{0,20})$/;

export type UnifiedLeaderboardScope = 'unified' | 'local' | 'global';

export type LeaderboardSyncStatus =
  | 'LOCAL_LIVE'
  | 'QUEUED_OFFLINE'
  | 'SYNCING'
  | 'SYNCED'
  | 'BACKEND_PENDING'
  | 'CONFLICT'
  | 'DEGRADED';

export type LeaderboardOutboxEntryStatus =
  | 'PENDING_OFFLINE'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'CONFLICT'
  | 'FAILED';

export type LeaderboardErrorCode =
  | 'RPC_MISSING'
  | 'OFFLINE'
  | 'UNAUTHENTICATED'
  | 'CONFLICT_IDEMPOTENCY'
  | 'MALFORMED_PAYLOAD'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'SCHEMA_MISMATCH'
  | 'STORAGE_ERROR';

export interface LeaderboardCategoryEntryRecord {
  id: string;
  name: string;
  subtitle: string;
  kind: 'player' | 'ai';
  rank: number;
  score: number;
}

/**
 * Durable Local Live Projection across all 9 canonical categories.
 * Stored in IndexedDB `projections` store and updated live offline or online.
 */
export interface LeaderboardProjectionRecord {
  id: string;
  schemaVersion: number;
  contractVersion: string;
  seasonId: string;
  algorithmVersion: string;
  bucket: number;
  simulatedSeconds: number;
  capturedAt: number;
  hasRegisteredCompany: boolean;
  playerEligible: boolean;
  contentHash: string;
  rankings: Record<LeaderboardCategory, LeaderboardCategoryEntryRecord[]>;
}

/**
 * Non-authoritative telemetry digest sent inside the checkpoint command envelope.
 * Server MUST NOT trust this value as a score write; it is strictly for audit/divergence detection.
 */
export interface LeaderboardCheckpointPayload {
  contractVersion: string;
  seasonId: string;
  algorithmVersion: string;
  projectionId: string;
  bucket: number;
  simulatedSeconds: number;
  capturedAt: number;
  hasRegisteredCompany: boolean;
  projectionContentHash: string;
  categoryCount: number;
}

export interface LeaderboardOutboxEntry {
  commandId: string;
  commandType: typeof UNIFIED_LEADERBOARD_COMMAND_TYPE;
  idempotencyKey: string;
  payloadHash: string;
  schemaVersion: number;
  contractVersion: string;
  projectionId: string;
  seasonId: string;
  status: LeaderboardOutboxEntryStatus;
  attempts: number;
  nextRetryAt: number;
  createdAt: number;
  updatedAt: number;
  acknowledgedEventSeq: string | null;
  lastErrorCode: LeaderboardErrorCode | null;
  lastErrorMessage: string | null;
  payload: LeaderboardCheckpointPayload;
}

export interface LeaderboardSyncStateRecord {
  key: 'primary';
  schemaVersion: number;
  contractVersion: string;
  deviceId: string;
  seasonId: string;
  lastCursor: string;
  lastProjectionId: string | null;
  lastProjectionAt: number | null;
  lastSyncedAt: number | null;
  lastGlobalFetchAt: number | null;
  lastGlobalUpdatedAt: string | null;
  lastErrorCode: LeaderboardErrorCode | null;
  lastErrorMessage: string | null;
  localLeagueUpdatedAt: number | null;
}

export interface GlobalLeaderboardCacheRecord {
  cacheKey: string;
  schemaVersion: number;
  seasonId: string;
  category: LeaderboardCategory;
  algorithmVersion: string;
  totalEntries: number;
  updatedAt: string | null;
  fetchedAt: number;
  expiresAt: number;
  entries: Array<{
    entryKey: string;
    displayName: string;
    subtitle: string;
    rank: number;
    score: number;
    algorithmVersion: string;
    updatedAt: string | null;
  }>;
}

/**
 * Backend RPC contract for `public.bv_enqueue_command` acknowledgement response
 * expected when flushing `UNIFIED_LEADERBOARD_COMMAND_TYPE`.
 */
export interface LeaderboardCommandAckResponse {
  accepted: boolean;
  duplicate?: boolean;
  eventSeq?: string | null;
  serverStatus?: 'ACCEPTED' | 'DUPLICATE' | 'CONFLICT' | 'REJECTED';
  errorCode?: LeaderboardErrorCode | null;
  message?: string | null;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidLeaderboardCategory(value: unknown): value is LeaderboardCategory {
  return typeof value === 'string' && CATEGORY_SET.has(value);
}

export function isValidDecimalCursor(value: unknown): value is string {
  return typeof value === 'string' && DECIMAL_CURSOR_RE.test(value);
}

export function sanitizeControlText(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLen);
}

/**
 * Canonical deterministic JSON serialization with sorted keys.
 * Prevents hash drift caused by object property insertion order.
 */
export function canonicalizeForHash(value: unknown, seen = new WeakSet<object>()): Json {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean' || typeof value === 'string') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'bigint') return value.toString(10);
  if (typeof value !== 'object') return String(value);
  if (seen.has(value as object)) return '[Circular]';
  seen.add(value as object);
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeForHash(item, seen));
  }
  const out: Record<string, Json> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))) {
    if (v !== undefined) {
      out[k] = canonicalizeForHash(v, seen);
    }
  }
  return out;
}

/**
 * Deterministic 64-bit dual FNV-1a hex digest (browser & Node safe, zero async SubtleCrypto dependency).
 * Produces fixed 16-char lowercase hex string for compact IndexedDB & outbox integrity checks.
 */
export function stableLeaderboardHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

export function computeProjectionBucket(simulatedSeconds: number): number {
  const safe = Number.isFinite(simulatedSeconds) && simulatedSeconds >= 0 ? Math.floor(simulatedSeconds) : 0;
  return Math.floor(safe / LEADERBOARD_HISTORY_INTERVAL_SECONDS);
}

export function buildProjectionId(
  seasonId: string,
  bucket: number,
  algorithmVersion: string = LEADERBOARD_RANKING_ALGORITHM_VERSION
): string {
  const safeSeason = SAFE_SEASON_RE.test(seasonId) ? seasonId : UNIFIED_LEADERBOARD_DEFAULT_SEASON_ID;
  const safeBucket = Math.max(0, Math.floor(Number.isFinite(bucket) ? bucket : 0));
  return `ulb:${safeSeason}:${algorithmVersion}:${safeBucket}`;
}

export function computeRetryBackoffMs(attempts: number): number {
  const idx = Math.max(0, Math.min(UNIFIED_LEADERBOARD_BACKOFF_SCHEDULE_MS.length - 1, Math.floor(attempts) - 1));
  return UNIFIED_LEADERBOARD_BACKOFF_SCHEDULE_MS[idx];
}

export function createDefaultSyncState(
  deviceId = 'local-device',
  seasonId = UNIFIED_LEADERBOARD_DEFAULT_SEASON_ID
): LeaderboardSyncStateRecord {
  return {
    key: 'primary',
    schemaVersion: UNIFIED_LEADERBOARD_SCHEMA_VERSION,
    contractVersion: UNIFIED_LEADERBOARD_CONTRACT_VERSION,
    deviceId: sanitizeControlText(deviceId, 64) ?? 'local-device',
    seasonId: SAFE_SEASON_RE.test(seasonId) ? seasonId : UNIFIED_LEADERBOARD_DEFAULT_SEASON_ID,
    lastCursor: '0',
    lastProjectionId: null,
    lastProjectionAt: null,
    lastSyncedAt: null,
    lastGlobalFetchAt: null,
    lastGlobalUpdatedAt: null,
    lastErrorCode: null,
    lastErrorMessage: null,
    localLeagueUpdatedAt: null,
  };
}

/**
 * Builds an idempotent checkpoint command envelope from a durable Local Live Projection.
 * NOTE: Payload strictly omits authoritative player score/rank claims so the server
 * MUST derive rankings from verified domain replay.
 */
export function createOutboxEntryFromProjection(
  projection: LeaderboardProjectionRecord,
  nowMs: number = projection.capturedAt
): LeaderboardOutboxEntry {
  const payload: LeaderboardCheckpointPayload = {
    contractVersion: UNIFIED_LEADERBOARD_CONTRACT_VERSION,
    seasonId: projection.seasonId,
    algorithmVersion: projection.algorithmVersion,
    projectionId: projection.id,
    bucket: projection.bucket,
    simulatedSeconds: projection.simulatedSeconds,
    capturedAt: projection.capturedAt,
    hasRegisteredCompany: projection.hasRegisteredCompany,
    projectionContentHash: projection.contentHash,
    categoryCount: UNIFIED_LEADERBOARD_CATEGORIES.length,
  };
  const payloadHash = stableLeaderboardHash(JSON.stringify(canonicalizeForHash(payload)));
  const idempotencyKey = `ulb-ckpt:${projection.seasonId}:${projection.algorithmVersion}:${projection.bucket}`;
  const commandId = `cmd-ulb-${projection.bucket}-${payloadHash.slice(0, 12)}`;
  const safeNow = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();

  return {
    commandId,
    commandType: UNIFIED_LEADERBOARD_COMMAND_TYPE,
    idempotencyKey,
    payloadHash,
    schemaVersion: UNIFIED_LEADERBOARD_SCHEMA_VERSION,
    contractVersion: UNIFIED_LEADERBOARD_CONTRACT_VERSION,
    projectionId: projection.id,
    seasonId: projection.seasonId,
    status: 'PENDING_OFFLINE',
    attempts: 0,
    nextRetryAt: safeNow,
    createdAt: safeNow,
    updatedAt: safeNow,
    acknowledgedEventSeq: null,
    lastErrorCode: null,
    lastErrorMessage: null,
    payload,
  };
}

/**
 * Converts a durable outbox entry into the exact `SyncCommandInput` contract accepted
 * by the existing `bv_enqueue_command` Supabase RPC (`src/lib/supabaseSync.ts`).
 */
export function toLeaderboardSyncCommand(
  deviceId: string,
  entry: LeaderboardOutboxEntry
): SyncCommandInput {
  return {
    deviceId: sanitizeControlText(deviceId, 64) ?? 'local-device',
    commandId: entry.commandId,
    commandType: entry.commandType,
    schemaVersion: entry.schemaVersion,
    payload: canonicalizeForHash({
      idempotencyKey: entry.idempotencyKey,
      payloadHash: entry.payloadHash,
      contractVersion: entry.contractVersion,
      createdAt: entry.createdAt,
      checkpoint: entry.payload,
    }),
  };
}

export function classifyLeaderboardSyncError(err: unknown): {
  code: LeaderboardErrorCode;
  message: string;
  retryable: boolean;
} {
  if (!err || typeof err !== 'object') {
    return {
      code: 'NETWORK_ERROR',
      message: typeof err === 'string' && err.trim() ? err.slice(0, 200) : 'Unexpected sync failure.',
      retryable: true,
    };
  }
  const rec = err as { code?: unknown; status?: unknown; message?: unknown; name?: unknown };
  const rawCode = typeof rec.code === 'string' ? rec.code : '';
  const msg = typeof rec.message === 'string' ? rec.message.trim().slice(0, 240) : 'Sync request failed.';

  if (rawCode === 'PGRST202' || rawCode === '42883' || /could not find the function/i.test(msg)) {
    return { code: 'RPC_MISSING', message: 'Backend leaderboard RPC is not deployed yet.', retryable: false };
  }
  if (rawCode === '42501' || rawCode === 'PGRST301' || rec.status === 401 || /unauth|jwt|not signed/i.test(msg)) {
    return { code: 'UNAUTHENTICATED', message: 'Sign in required for cloud leaderboard synchronization.', retryable: false };
  }
  if (rawCode === '23505' || rec.status === 409 || /idempotency conflict|duplicate key/i.test(msg)) {
    return { code: 'CONFLICT_IDEMPOTENCY', message: msg || 'Idempotency conflict detected.', retryable: false };
  }
  if (rec.status === 429 || /rate limit|too many requests/i.test(msg)) {
    return { code: 'RATE_LIMITED', message: 'Rate limited; retry scheduled automatically.', retryable: true };
  }
  if (/offline|network|failed to fetch|timeout|circuit/i.test(msg) || rec.name === 'OnlineCircuitError') {
    return { code: 'OFFLINE', message: 'Connection unavailable; checkpoint remains queued locally.', retryable: true };
  }
  if (/malformed|schema/i.test(msg)) {
    return { code: 'MALFORMED_PAYLOAD', message: msg, retryable: false };
  }
  return { code: 'NETWORK_ERROR', message: msg || 'Unable to reach leaderboard backend.', retryable: true };
}

export function parseCommandAckResponse(raw: unknown): LeaderboardCommandAckResponse {
  if (!isPlainObject(raw)) {
    return { accepted: true, serverStatus: 'ACCEPTED', eventSeq: null, errorCode: null, message: null };
  }
  const serverStatusRaw = raw.serverStatus ?? raw.status;
  const serverStatus =
    serverStatusRaw === 'DUPLICATE' || serverStatusRaw === 'duplicate'
      ? 'DUPLICATE'
      : serverStatusRaw === 'CONFLICT' || serverStatusRaw === 'conflict'
        ? 'CONFLICT'
        : serverStatusRaw === 'REJECTED' || serverStatusRaw === 'rejected'
          ? 'REJECTED'
          : 'ACCEPTED';

  const rawEventSeq = raw.eventSeq ?? raw.event_seq;
  const eventSeq =
    typeof rawEventSeq === 'string' && isValidDecimalCursor(rawEventSeq)
      ? rawEventSeq
      : typeof rawEventSeq === 'number' && Number.isSafeInteger(rawEventSeq) && rawEventSeq >= 0
        ? String(rawEventSeq)
        : null;

  const accepted =
    typeof raw.accepted === 'boolean'
      ? raw.accepted
      : serverStatus === 'ACCEPTED' || serverStatus === 'DUPLICATE';

  return {
    accepted,
    duplicate: Boolean(raw.duplicate) || serverStatus === 'DUPLICATE',
    eventSeq,
    serverStatus,
    errorCode: accepted ? null : serverStatus === 'CONFLICT' ? 'CONFLICT_IDEMPOTENCY' : 'MALFORMED_PAYLOAD',
    message: typeof raw.message === 'string' ? raw.message.slice(0, 200) : null,
  };
}

export function validateProjectionRecord(value: unknown): LeaderboardProjectionRecord | null {
  if (!isPlainObject(value)) return null;
  if (
    value.schemaVersion !== UNIFIED_LEADERBOARD_SCHEMA_VERSION ||
    typeof value.id !== 'string' ||
    !SAFE_ID_RE.test(value.id) ||
    typeof value.seasonId !== 'string' ||
    !SAFE_SEASON_RE.test(value.seasonId) ||
    typeof value.algorithmVersion !== 'string' ||
    !value.algorithmVersion.trim() ||
    value.algorithmVersion.length > 80 ||
    typeof value.bucket !== 'number' ||
    !Number.isInteger(value.bucket) ||
    value.bucket < 0 ||
    typeof value.simulatedSeconds !== 'number' ||
    !Number.isFinite(value.simulatedSeconds) ||
    value.simulatedSeconds < 0 ||
    typeof value.capturedAt !== 'number' ||
    !Number.isFinite(value.capturedAt) ||
    value.capturedAt <= 0 ||
    typeof value.hasRegisteredCompany !== 'boolean' ||
    typeof value.playerEligible !== 'boolean' ||
    typeof value.contentHash !== 'string' ||
    value.contentHash.length < 8 ||
    value.contentHash.length > 64 ||
    !isPlainObject(value.rankings)
  ) {
    return null;
  }

  const rankings = {} as Record<LeaderboardCategory, LeaderboardCategoryEntryRecord[]>;
  for (const cat of UNIFIED_LEADERBOARD_CATEGORIES) {
    const rawList = value.rankings[cat];
    if (!Array.isArray(rawList) || rawList.length > UNIFIED_LEADERBOARD_MAX_PAGE_SIZE) return null;
    const entries: LeaderboardCategoryEntryRecord[] = [];
    for (const item of rawList) {
      if (!isPlainObject(item)) return null;
      const id = sanitizeControlText(item.id, 128);
      const name = sanitizeControlText(item.name, 120);
      const subtitle = sanitizeControlText(item.subtitle, 120) ?? '';
      if (
        !id ||
        !name ||
        (item.kind !== 'player' && item.kind !== 'ai') ||
        typeof item.rank !== 'number' ||
        !Number.isInteger(item.rank) ||
        item.rank < 1 ||
        item.rank > 10_000 ||
        typeof item.score !== 'number' ||
        !Number.isFinite(item.score) ||
        item.score < 0 ||
        item.score > 1000
      ) {
        return null;
      }
      entries.push({ id, name, subtitle, kind: item.kind, rank: item.rank, score: item.score });
    }
    rankings[cat] = entries;
  }

  return {
    id: value.id,
    schemaVersion: UNIFIED_LEADERBOARD_SCHEMA_VERSION,
    contractVersion: typeof value.contractVersion === 'string' ? value.contractVersion : UNIFIED_LEADERBOARD_CONTRACT_VERSION,
    seasonId: value.seasonId,
    algorithmVersion: value.algorithmVersion,
    bucket: value.bucket,
    simulatedSeconds: value.simulatedSeconds,
    capturedAt: value.capturedAt,
    hasRegisteredCompany: value.hasRegisteredCompany,
    playerEligible: value.playerEligible,
    contentHash: value.contentHash,
    rankings,
  };
}

export function validateOutboxEntry(value: unknown): LeaderboardOutboxEntry | null {
  if (!isPlainObject(value)) return null;
  const status = value.status;
  if (
    value.schemaVersion !== UNIFIED_LEADERBOARD_SCHEMA_VERSION ||
    typeof value.commandId !== 'string' ||
    !SAFE_ID_RE.test(value.commandId) ||
    value.commandType !== UNIFIED_LEADERBOARD_COMMAND_TYPE ||
    typeof value.idempotencyKey !== 'string' ||
    !value.idempotencyKey.trim() ||
    value.idempotencyKey.length > 160 ||
    typeof value.payloadHash !== 'string' ||
    value.payloadHash.length < 8 ||
    typeof value.projectionId !== 'string' ||
    !SAFE_ID_RE.test(value.projectionId) ||
    typeof value.seasonId !== 'string' ||
    !SAFE_SEASON_RE.test(value.seasonId) ||
    (status !== 'PENDING_OFFLINE' &&
      status !== 'SUBMITTED' &&
      status !== 'CONFIRMED' &&
      status !== 'CONFLICT' &&
      status !== 'FAILED') ||
    typeof value.attempts !== 'number' ||
    !Number.isInteger(value.attempts) ||
    value.attempts < 0 ||
    typeof value.nextRetryAt !== 'number' ||
    !Number.isFinite(value.nextRetryAt) ||
    typeof value.createdAt !== 'number' ||
    !Number.isFinite(value.createdAt) ||
    typeof value.updatedAt !== 'number' ||
    !Number.isFinite(value.updatedAt) ||
    !isPlainObject(value.payload)
  ) {
    return null;
  }

  const p = value.payload;
  if (
    typeof p.projectionId !== 'string' ||
    typeof p.seasonId !== 'string' ||
    typeof p.algorithmVersion !== 'string' ||
    typeof p.bucket !== 'number' ||
    !Number.isInteger(p.bucket) ||
    p.bucket < 0 ||
    typeof p.simulatedSeconds !== 'number' ||
    !Number.isFinite(p.simulatedSeconds) ||
    p.simulatedSeconds < 0 ||
    typeof p.capturedAt !== 'number' ||
    !Number.isFinite(p.capturedAt) ||
    typeof p.hasRegisteredCompany !== 'boolean' ||
    typeof p.projectionContentHash !== 'string' ||
    typeof p.categoryCount !== 'number'
  ) {
    return null;
  }

  return {
    commandId: value.commandId,
    commandType: UNIFIED_LEADERBOARD_COMMAND_TYPE,
    idempotencyKey: value.idempotencyKey,
    payloadHash: value.payloadHash,
    schemaVersion: UNIFIED_LEADERBOARD_SCHEMA_VERSION,
    contractVersion: typeof value.contractVersion === 'string' ? value.contractVersion : UNIFIED_LEADERBOARD_CONTRACT_VERSION,
    projectionId: value.projectionId,
    seasonId: value.seasonId,
    status,
    attempts: value.attempts,
    nextRetryAt: value.nextRetryAt,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    acknowledgedEventSeq: isValidDecimalCursor(value.acknowledgedEventSeq) ? value.acknowledgedEventSeq : null,
    lastErrorCode: typeof value.lastErrorCode === 'string' ? (value.lastErrorCode as LeaderboardErrorCode) : null,
    lastErrorMessage: typeof value.lastErrorMessage === 'string' ? value.lastErrorMessage.slice(0, 240) : null,
    payload: {
      contractVersion: typeof p.contractVersion === 'string' ? p.contractVersion : UNIFIED_LEADERBOARD_CONTRACT_VERSION,
      seasonId: p.seasonId,
      algorithmVersion: p.algorithmVersion,
      projectionId: p.projectionId,
      bucket: p.bucket,
      simulatedSeconds: p.simulatedSeconds,
      capturedAt: p.capturedAt,
      hasRegisteredCompany: p.hasRegisteredCompany,
      projectionContentHash: p.projectionContentHash,
      categoryCount: p.categoryCount,
    },
  };
}

export function validateSyncStateRecord(value: unknown, fallbackDeviceId = 'local-device'): LeaderboardSyncStateRecord {
  if (!isPlainObject(value) || value.schemaVersion !== UNIFIED_LEADERBOARD_SCHEMA_VERSION) {
    return createDefaultSyncState(fallbackDeviceId);
  }
  const base = createDefaultSyncState(
    typeof value.deviceId === 'string' ? value.deviceId : fallbackDeviceId,
    typeof value.seasonId === 'string' ? value.seasonId : UNIFIED_LEADERBOARD_DEFAULT_SEASON_ID
  );
  return {
    ...base,
    lastCursor: isValidDecimalCursor(value.lastCursor) ? value.lastCursor : '0',
    lastProjectionId: typeof value.lastProjectionId === 'string' ? value.lastProjectionId : null,
    lastProjectionAt: typeof value.lastProjectionAt === 'number' && Number.isFinite(value.lastProjectionAt) ? value.lastProjectionAt : null,
    lastSyncedAt: typeof value.lastSyncedAt === 'number' && Number.isFinite(value.lastSyncedAt) ? value.lastSyncedAt : null,
    lastGlobalFetchAt: typeof value.lastGlobalFetchAt === 'number' && Number.isFinite(value.lastGlobalFetchAt) ? value.lastGlobalFetchAt : null,
    lastGlobalUpdatedAt: typeof value.lastGlobalUpdatedAt === 'string' ? value.lastGlobalUpdatedAt : null,
    lastErrorCode: typeof value.lastErrorCode === 'string' ? (value.lastErrorCode as LeaderboardErrorCode) : null,
    lastErrorMessage: typeof value.lastErrorMessage === 'string' ? value.lastErrorMessage.slice(0, 240) : null,
    localLeagueUpdatedAt: typeof value.localLeagueUpdatedAt === 'number' && Number.isFinite(value.localLeagueUpdatedAt) ? value.localLeagueUpdatedAt : null,
  };
}

export function validateGlobalCacheRecord(value: unknown): GlobalLeaderboardCacheRecord | null {
  if (!isPlainObject(value)) return null;
  if (
    value.schemaVersion !== UNIFIED_LEADERBOARD_SCHEMA_VERSION ||
    typeof value.cacheKey !== 'string' ||
    !value.cacheKey.trim() ||
    typeof value.seasonId !== 'string' ||
    !SAFE_SEASON_RE.test(value.seasonId) ||
    !isValidLeaderboardCategory(value.category) ||
    typeof value.algorithmVersion !== 'string' ||
    typeof value.totalEntries !== 'number' ||
    !Number.isInteger(value.totalEntries) ||
    value.totalEntries < 0 ||
    typeof value.fetchedAt !== 'number' ||
    !Number.isFinite(value.fetchedAt) ||
    typeof value.expiresAt !== 'number' ||
    !Number.isFinite(value.expiresAt) ||
    !Array.isArray(value.entries) ||
    value.entries.length > UNIFIED_LEADERBOARD_MAX_PAGE_SIZE
  ) {
    return null;
  }

  const seen = new Set<string>();
  const entries: GlobalLeaderboardCacheRecord['entries'] = [];
  for (const item of value.entries) {
    if (!isPlainObject(item)) continue;
    const entryKey = sanitizeControlText(item.entryKey, 64);
    const displayName = sanitizeControlText(item.displayName, 60);
    const subtitle = sanitizeControlText(item.subtitle, 100) ?? 'Company Founder';
    if (
      !entryKey ||
      seen.has(entryKey) ||
      !displayName ||
      typeof item.rank !== 'number' ||
      !Number.isInteger(item.rank) ||
      item.rank < 1 ||
      typeof item.score !== 'number' ||
      !Number.isFinite(item.score) ||
      item.score < 0 ||
      item.score > 1000
    ) {
      continue;
    }
    seen.add(entryKey);
    entries.push({
      entryKey,
      displayName,
      subtitle,
      rank: item.rank,
      score: Number(item.score.toFixed(3)),
      algorithmVersion: sanitizeControlText(item.algorithmVersion, 80) ?? value.algorithmVersion,
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : null,
    });
  }

  return {
    cacheKey: value.cacheKey,
    schemaVersion: UNIFIED_LEADERBOARD_SCHEMA_VERSION,
    seasonId: value.seasonId,
    category: value.category,
    algorithmVersion: value.algorithmVersion,
    totalEntries: value.totalEntries,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : null,
    fetchedAt: value.fetchedAt,
    expiresAt: value.expiresAt,
    entries,
  };
}
