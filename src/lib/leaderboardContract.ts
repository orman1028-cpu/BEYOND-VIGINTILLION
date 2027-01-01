/**
 * BEYOND VIGINTILLION — UNIFIED LEADERBOARD FRONTEND–BACKEND CONTRACT (v1.1)
 *
 * Owner: Gemini (Frontend Owner — Correction Pass)
 * Contract Version: unified-leaderboard-v1
 *
 * SECURITY & DETERMINISM GUARANTEES:
 * 1. Single authoritative scoring engine remains `src/engine/rivalLeague.ts` (`empire-power-v1`).
 * 2. Outbox command envelopes carry ZERO authoritative client score or rank writes.
 *    Server replay (`S(t+1) = F(S(t), A(t), R(v))`) MUST recompute scores server-side.
 * 3. `device_id` and `command_id` are strictly RFC-4122 UUIDs compatible with Supabase `uuid` columns.
 * 4. `payloadHash` is a local integrity fingerprint ONLY — never a credential or score authority.
 * 5. All acknowledgements, receipts, and global payloads FAIL CLOSED.
 *    - `received` / `accepted` map to `SUBMITTED` (NOT `CONFIRMED`).
 *    - `lastSyncedAt` only advances on authoritative `CONFIRMED` processing.
 * 6. Cursors remain decimal strings to prevent IEEE-754 int8 precision loss.
 */

import type { Json } from './database.types';
import type { SyncCommandInput, SyncDeviceInput } from './supabaseSync';
import {
  LEADERBOARD_HISTORY_INTERVAL_SECONDS,
  LEADERBOARD_RANKING_ALGORITHM_VERSION,
  type LeaderboardCategory,
} from '../engine/rivalLeague';

export const UNIFIED_LEADERBOARD_CONTRACT_VERSION = 'unified-leaderboard-v1';
export const UNIFIED_LEADERBOARD_SCHEMA_VERSION = 2;
export const UNIFIED_LEADERBOARD_COMMAND_TYPE = 'leaderboard.projection_checkpoint';
export const UNIFIED_LEADERBOARD_DEFAULT_SEASON_ID = 'season-1';
export const UNIFIED_LEADERBOARD_DEVICE_UUID_STORAGE_KEY = 'bv_leaderboard_device_uuid_v1';
export const UNIFIED_LEADERBOARD_CLIENT_VERSION = '1.0.0';
export const UNIFIED_LEADERBOARD_OUTBOX_MAX_ENTRIES = 500;
export const UNIFIED_LEADERBOARD_MAX_PROJECTIONS = 96;
export const UNIFIED_LEADERBOARD_MAX_PAGE_SIZE = 100;
export const UNIFIED_LEADERBOARD_DEFAULT_PAGE_SIZE = 25;
export const UNIFIED_LEADERBOARD_CACHE_TTL_MS = 5 * 60 * 1000;
export const UNIFIED_LEADERBOARD_GLOBAL_REFRESH_INTERVAL_MS = 60_000;
export const UNIFIED_LEADERBOARD_BACKEND_RECOVERY_INTERVAL_MS = 30_000;
export const UNIFIED_LEADERBOARD_MAX_BACKOFF_MS = 300_000;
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
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HEX_HASH_RE = /^[0-9a-f]{8,64}$/i;

export type LeaderboardSyncStatus =
  | 'LOCAL_LIVE'
  | 'AUTH_REQUIRED'
  | 'QUEUED_OFFLINE'
  | 'SUBMITTED'
  | 'SYNCING'
  | 'SYNCED'
  | 'BACKEND_PENDING'
  | 'CONFLICT'
  | 'DEGRADED'
  | 'STORAGE_ERROR';

export type LeaderboardOutboxEntryStatus =
  | 'PENDING_OFFLINE'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'CONFLICT'
  | 'FAILED';

export type LeaderboardServerProcessingStatus =
  | 'NONE'
  | 'RECEIVED'
  | 'ACCEPTED'
  | 'DUPLICATE_PENDING'
  | 'CONFIRMED'
  | 'CONFLICT'
  | 'REJECTED'
  | 'MALFORMED';

export type LeaderboardErrorCode =
  | 'RPC_MISSING'
  | 'OFFLINE'
  | 'UNAUTHENTICATED'
  | 'ACCOUNT_MISMATCH'
  | 'CONFLICT_IDEMPOTENCY'
  | 'MALFORMED_PAYLOAD'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'SCHEMA_MISMATCH'
  | 'STORAGE_ERROR'
  | 'STORAGE_QUOTA_EXCEEDED'
  | 'STORAGE_BLOCKED'
  | 'DEVICE_REGISTRATION_FAILED';

export interface LeaderboardCategoryEntryRecord {
  id: string;
  name: string;
  subtitle: string;
  kind: 'player' | 'ai';
  rank: number;
  score: number;
}

/**
 * Local Live Projection across all 9 canonical categories.
 * Stored in IndexedDB `projections` store and freely updated within the same 15m bucket.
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
  resetGeneration: number;
  hasRegisteredCompany: boolean;
  playerEligible: boolean;
  contentHash: string;
  rankings: Record<LeaderboardCategory, LeaderboardCategoryEntryRecord[]>;
}

/**
 * Non-authoritative checkpoint payload sent inside the command envelope.
 * Server MUST NOT trust this value as a score write; it is strictly for audit/divergence detection.
 */
export interface LeaderboardCheckpointPayload {
  contractVersion: string;
  seasonId: string;
  algorithmVersion: string;
  projectionId: string;
  bucket: number;
  revision: number;
  resetGeneration: number;
  simulatedSeconds: number;
  capturedAt: number;
  hasRegisteredCompany: boolean;
  projectionContentHash: string;
  categoryCount: number;
}

/**
 * Immutable outbox checkpoint entry.
 * Once created, `commandId` (UUID), `idempotencyKey`, `payloadHash`, and `payload` MUST NEVER change on retry.
 */
export interface LeaderboardOutboxEntry {
  commandId: string;
  commandType: typeof UNIFIED_LEADERBOARD_COMMAND_TYPE;
  idempotencyKey: string;
  payloadHash: string;
  ownerUserId: string | null;
  revision: number;
  resetGeneration: number;
  schemaVersion: number;
  contractVersion: string;
  projectionId: string;
  seasonId: string;
  status: LeaderboardOutboxEntryStatus;
  serverProcessingStatus: LeaderboardServerProcessingStatus;
  attempts: number;
  nextRetryAt: number;
  createdAt: number;
  updatedAt: number;
  lastSubmittedAt: number | null;
  confirmedAt: number | null;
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
  activeOwnerUserId: string | null;
  resetGeneration: number;
  lastResetAt: number | null;
  lastCursor: string;
  lastProjectionId: string | null;
  lastProjectionAt: number | null;
  lastSubmittedAt: number | null;
  lastSyncedAt: number | null;
  lastGlobalFetchAt: number | null;
  lastGlobalUpdatedAt: string | null;
  lastErrorCode: LeaderboardErrorCode | null;
  lastErrorMessage: string | null;
  localLeagueUpdatedAt: number | null;
}

export interface LeaderboardOwnerSyncStateRecord {
  key: string; // `owner:${ownerUserId}`
  schemaVersion: number;
  ownerUserId: string;
  deviceId: string;
  deviceRegistered: boolean;
  deviceRegisteredAt: number | null;
  lastCursor: string;
  lastSubmittedAt: number | null;
  lastSyncedAt: number | null;
  lastErrorCode: LeaderboardErrorCode | null;
  lastErrorMessage: string | null;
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
 * Fail-closed parsed acknowledgement from `public.bv_enqueue_command`.
 */
export interface LeaderboardCommandAckResponse {
  accepted: boolean;
  outcome: 'SUBMITTED' | 'CONFIRMED' | 'CONFLICT' | 'REJECTED' | 'MALFORMED';
  duplicate: boolean;
  duplicateHashVerified: boolean;
  shouldAdvanceSyncedAt: boolean;
  eventSeq: string | null;
  serverStatus: LeaderboardServerProcessingStatus;
  errorCode: LeaderboardErrorCode | null;
  message: string | null;
  reportedPayloadHash: string | null;
}

/**
 * Fail-closed receipt contract for server-side replay/processing completion status.
 */
export interface LeaderboardCommandReceipt {
  commandId: string;
  outcome: 'SUBMITTED' | 'CONFIRMED' | 'CONFLICT' | 'REJECTED';
  serverStatus: LeaderboardServerProcessingStatus;
  eventSeq: string | null;
  payloadHash: string | null;
  processedAt: number | null;
  errorCode: LeaderboardErrorCode | null;
  message: string | null;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim());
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

function isValidIsoOrNull(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) return false;
  return Number.isFinite(Date.parse(trimmed));
}

/**
 * Generates an RFC-4122 UUID v4 using Web Crypto (`crypto.randomUUID` / `crypto.getRandomValues`).
 */
export function generateUuidV4(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.randomUUID === 'function') {
    return c.randomUUID().toLowerCase();
  }
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(bytes);
  } else {
    throw new Error('Secure Web Crypto API is required to generate RFC-4122 UUIDs.');
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export interface StorageKeyValueLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

let inProcessFallbackDeviceUuid: string | null = null;

/**
 * Returns a stable, persistent RFC-4122 UUID v4 for this browser/device.
 * Never falls back to non-UUID strings like `'local-device'` or `'dev-...'`.
 */
export function getOrCreateLeaderboardDeviceUuid(storage?: StorageKeyValueLike | null): string {
  const resolvedStorage =
    storage !== undefined
      ? storage
      : (() => {
          try {
            return typeof window !== 'undefined' ? window.localStorage : null;
          } catch {
            return null;
          }
        })();

  if (resolvedStorage) {
    try {
      const existing = resolvedStorage.getItem(UNIFIED_LEADERBOARD_DEVICE_UUID_STORAGE_KEY);
      if (isValidUuid(existing)) {
        return existing.trim().toLowerCase();
      }
      const created = generateUuidV4();
      resolvedStorage.setItem(UNIFIED_LEADERBOARD_DEVICE_UUID_STORAGE_KEY, created);
      return created;
    } catch {
      // Fall through to in-process stable UUID if storage is restricted/full.
    }
  }

  if (!inProcessFallbackDeviceUuid) {
    inProcessFallbackDeviceUuid = generateUuidV4();
  }
  return inProcessFallbackDeviceUuid;
}

export function buildOwnerMetaKey(ownerUserId: string): string {
  return `owner:${ownerUserId.trim().toLowerCase()}`;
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
 * Deterministic 64-bit dual FNV-1a hex digest (browser & Node safe).
 * Strictly a local integrity fingerprint — NOT a credential or score authority.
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
  return Math.min(UNIFIED_LEADERBOARD_MAX_BACKOFF_MS, UNIFIED_LEADERBOARD_BACKOFF_SCHEDULE_MS[idx]);
}

export function createDefaultSyncState(
  deviceId?: string,
  seasonId = UNIFIED_LEADERBOARD_DEFAULT_SEASON_ID
): LeaderboardSyncStateRecord {
  const validDeviceId = isValidUuid(deviceId)
    ? deviceId.trim().toLowerCase()
    : getOrCreateLeaderboardDeviceUuid();
  return {
    key: 'primary',
    schemaVersion: UNIFIED_LEADERBOARD_SCHEMA_VERSION,
    contractVersion: UNIFIED_LEADERBOARD_CONTRACT_VERSION,
    deviceId: validDeviceId,
    seasonId: SAFE_SEASON_RE.test(seasonId) ? seasonId : UNIFIED_LEADERBOARD_DEFAULT_SEASON_ID,
    activeOwnerUserId: null,
    resetGeneration: 0,
    lastResetAt: null,
    lastCursor: '0',
    lastProjectionId: null,
    lastProjectionAt: null,
    lastSubmittedAt: null,
    lastSyncedAt: null,
    lastGlobalFetchAt: null,
    lastGlobalUpdatedAt: null,
    lastErrorCode: null,
    lastErrorMessage: null,
    localLeagueUpdatedAt: null,
  };
}

export function createDefaultOwnerSyncState(
  ownerUserId: string,
  deviceId: string
): LeaderboardOwnerSyncStateRecord {
  const normalizedOwner = ownerUserId.trim().toLowerCase();
  const validDeviceId = isValidUuid(deviceId)
    ? deviceId.trim().toLowerCase()
    : getOrCreateLeaderboardDeviceUuid();
  return {
    key: buildOwnerMetaKey(normalizedOwner),
    schemaVersion: UNIFIED_LEADERBOARD_SCHEMA_VERSION,
    ownerUserId: normalizedOwner,
    deviceId: validDeviceId,
    deviceRegistered: false,
    deviceRegisteredAt: null,
    lastCursor: '0',
    lastSubmittedAt: null,
    lastSyncedAt: null,
    lastErrorCode: null,
    lastErrorMessage: null,
  };
}

export function buildCheckpointIdempotencyKey(params: {
  ownerUserId: string | null;
  seasonId: string;
  algorithmVersion: string;
  bucket: number;
  revision: number;
  resetGeneration?: number;
}): string {
  const ownerTag = params.ownerUserId ? params.ownerUserId.trim().toLowerCase() : 'local';
  const gen = Math.max(0, Math.floor(params.resetGeneration ?? 0));
  const rev = Math.max(1, Math.floor(params.revision));
  const bucket = Math.max(0, Math.floor(params.bucket));
  return `ulb-ckpt:${ownerTag}:${params.seasonId}:${params.algorithmVersion}:g${gen}:b${bucket}:r${rev}`;
}

/**
 * Builds an immutable outbox checkpoint command with a stable RFC-4122 UUID `commandId`.
 * Payload strictly omits authoritative player score/rank claims.
 */
export function createOutboxEntryFromProjection(
  projection: LeaderboardProjectionRecord,
  options: {
    nowMs?: number;
    ownerUserId?: string | null;
    revision?: number;
    commandId?: string;
    idempotencyKey?: string;
  } | number = {}
): LeaderboardOutboxEntry {
  const opts = typeof options === 'number' ? { nowMs: options } : options;
  const nowMs = opts.nowMs ?? projection.capturedAt;
  const ownerUserId = opts.ownerUserId ? opts.ownerUserId.trim().toLowerCase() : null;
  const revision = Math.max(1, Math.floor(opts.revision ?? 1));
  const resetGeneration = Math.max(0, Math.floor(projection.resetGeneration ?? 0));

  const payload: LeaderboardCheckpointPayload = {
    contractVersion: UNIFIED_LEADERBOARD_CONTRACT_VERSION,
    seasonId: projection.seasonId,
    algorithmVersion: projection.algorithmVersion,
    projectionId: projection.id,
    bucket: projection.bucket,
    revision,
    resetGeneration,
    simulatedSeconds: projection.simulatedSeconds,
    capturedAt: projection.capturedAt,
    hasRegisteredCompany: projection.hasRegisteredCompany,
    projectionContentHash: projection.contentHash,
    categoryCount: UNIFIED_LEADERBOARD_CATEGORIES.length,
  };
  const payloadHash = stableLeaderboardHash(JSON.stringify(canonicalizeForHash(payload)));
  const idempotencyKey =
    opts.idempotencyKey ??
    buildCheckpointIdempotencyKey({
      ownerUserId,
      seasonId: projection.seasonId,
      algorithmVersion: projection.algorithmVersion,
      bucket: projection.bucket,
      revision,
      resetGeneration,
    });
  const commandId =
    opts.commandId && isValidUuid(opts.commandId)
      ? opts.commandId.trim().toLowerCase()
      : generateUuidV4();
  const safeNow = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();

  return {
    commandId,
    commandType: UNIFIED_LEADERBOARD_COMMAND_TYPE,
    idempotencyKey,
    payloadHash,
    ownerUserId,
    revision,
    resetGeneration,
    schemaVersion: UNIFIED_LEADERBOARD_SCHEMA_VERSION,
    contractVersion: UNIFIED_LEADERBOARD_CONTRACT_VERSION,
    projectionId: projection.id,
    seasonId: projection.seasonId,
    status: 'PENDING_OFFLINE',
    serverProcessingStatus: 'NONE',
    attempts: 0,
    nextRetryAt: safeNow,
    createdAt: safeNow,
    updatedAt: safeNow,
    lastSubmittedAt: null,
    confirmedAt: null,
    acknowledgedEventSeq: null,
    lastErrorCode: null,
    lastErrorMessage: null,
    payload,
  };
}

/**
 * Builds the `bv_register_device` request payload with a strictly validated UUID `deviceId`.
 */
export function buildDeviceRegistrationInput(deviceId: string): SyncDeviceInput {
  if (!isValidUuid(deviceId)) {
    throw new Error('Leaderboard device_id must be a valid RFC-4122 UUID before registration.');
  }
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const platformRaw = nav?.platform || 'web';
  const platform = sanitizeControlText(platformRaw, 48) ?? 'web';
  return {
    deviceId: deviceId.trim().toLowerCase(),
    deviceName: 'Beyond Vigintillion Web Client',
    platform,
    clientVersion: UNIFIED_LEADERBOARD_CLIENT_VERSION,
  };
}

/**
 * Converts an immutable outbox entry into the exact `SyncCommandInput` contract accepted
 * by `public.bv_enqueue_command` (`src/lib/supabaseSync.ts`).
 * Strictly verifies UUID `deviceId` and UUID `commandId` before returning.
 */
export function toLeaderboardSyncCommand(
  deviceId: string,
  entry: LeaderboardOutboxEntry
): SyncCommandInput {
  if (!isValidUuid(deviceId)) {
    throw new Error('Sync command rejected: deviceId must be a valid RFC-4122 UUID.');
  }
  if (!isValidUuid(entry.commandId)) {
    throw new Error('Sync command rejected: commandId must be a valid RFC-4122 UUID.');
  }
  return {
    deviceId: deviceId.trim().toLowerCase(),
    commandId: entry.commandId.trim().toLowerCase(),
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

  if (rec.name === 'QuotaExceededError' || /quota/i.test(msg)) {
    return { code: 'STORAGE_QUOTA_EXCEEDED', message: 'Browser storage quota exceeded.', retryable: false };
  }
  if (rawCode === 'PGRST202' || rawCode === '42883' || /could not find the function/i.test(msg)) {
    return { code: 'RPC_MISSING', message: 'Backend leaderboard RPC is not deployed yet.', retryable: true };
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

function parseOptionalEventSeq(raw: Record<string, unknown>): string | null {
  const rawEventSeq = raw.eventSeq ?? raw.event_seq;
  if (rawEventSeq === undefined || rawEventSeq === null) return null;
  if (typeof rawEventSeq === 'string' && isValidDecimalCursor(rawEventSeq)) {
    return rawEventSeq;
  }
  if (typeof rawEventSeq === 'number' && Number.isSafeInteger(rawEventSeq) && rawEventSeq >= 0) {
    return String(rawEventSeq);
  }
  return null;
}

function buildMalformedAck(message: string): LeaderboardCommandAckResponse {
  return {
    accepted: false,
    outcome: 'MALFORMED',
    duplicate: false,
    duplicateHashVerified: false,
    shouldAdvanceSyncedAt: false,
    eventSeq: null,
    serverStatus: 'MALFORMED',
    errorCode: 'MALFORMED_PAYLOAD',
    message,
    reportedPayloadHash: null,
  };
}

/**
 * STRICT FAIL-CLOSED acknowledgement parser for `public.bv_enqueue_command`.
 *
 * Rules:
 * - `null`, non-object, empty object, missing/unknown status => `MALFORMED` (rejected).
 * - `received` / `accepted` / `queued` / `pending` => `SUBMITTED` (`shouldAdvanceSyncedAt = false`).
 * - `duplicate` => ONLY idempotent success if server proves matching `payloadHash`
 *   using the SAME algorithm (client FNV-1a 64-bit is NOT compared as equal to server SHA-256).
 *   If missing hash => `MALFORMED`. If hash mismatches => `CONFLICT`.
 *   If hash algorithm differs (e.g. 64-char SHA-256 vs 16-char FNV-1a):
 *     - Accept only when server explicitly attests `idempotency_verified === true` / `payloadVerified === true`.
 *     - Otherwise fail closed as `MALFORMED` (never equate FNV-1a with SHA-256).
 * - `confirmed` / `processed` / `completed` / `applied` => `CONFIRMED` (`shouldAdvanceSyncedAt = true`).
 * - `conflict` => `CONFLICT`.
 * - `rejected` => `REJECTED`.
 */
export function parseCommandAckResponse(
  raw: unknown,
  expectedPayloadHash?: string
): LeaderboardCommandAckResponse {
  if (!isPlainObject(raw)) {
    return buildMalformedAck('Malformed acknowledgement: response is not an object.');
  }

  const rawStatus = raw.serverStatus ?? raw.status;
  if (typeof rawStatus !== 'string' || !rawStatus.trim()) {
    return buildMalformedAck('Malformed acknowledgement: missing status field.');
  }
  const normalizedStatus = rawStatus.trim().toLowerCase();

  // Reject invalid eventSeq if provided as garbage type/value.
  const hasEventSeqField = raw.eventSeq !== undefined || raw.event_seq !== undefined;
  const eventSeq = parseOptionalEventSeq(raw);
  if (hasEventSeqField && (raw.eventSeq ?? raw.event_seq) !== null && eventSeq === null) {
    return buildMalformedAck('Malformed acknowledgement: invalid event_seq format.');
  }

  const rawReportedHash = raw.payloadHash ?? raw.payload_hash;
  const reportedPayloadHash =
    typeof rawReportedHash === 'string' && HEX_HASH_RE.test(rawReportedHash.trim())
      ? rawReportedHash.trim().toLowerCase()
      : null;

  const message = typeof raw.message === 'string' ? sanitizeControlText(raw.message, 200) : null;

  if (normalizedStatus === 'conflict') {
    return {
      accepted: false,
      outcome: 'CONFLICT',
      duplicate: false,
      duplicateHashVerified: false,
      shouldAdvanceSyncedAt: false,
      eventSeq,
      serverStatus: 'CONFLICT',
      errorCode: 'CONFLICT_IDEMPOTENCY',
      message: message ?? 'Server reported idempotency conflict.',
      reportedPayloadHash,
    };
  }

  if (normalizedStatus === 'rejected') {
    return {
      accepted: false,
      outcome: 'REJECTED',
      duplicate: false,
      duplicateHashVerified: false,
      shouldAdvanceSyncedAt: false,
      eventSeq,
      serverStatus: 'REJECTED',
      errorCode: 'MALFORMED_PAYLOAD',
      message: message ?? 'Server rejected command.',
      reportedPayloadHash,
    };
  }

  if (normalizedStatus === 'received') {
    if (raw.accepted === false) {
      return buildMalformedAck('Malformed acknowledgement: contradictory received + accepted=false.');
    }
    return {
      accepted: true,
      outcome: 'SUBMITTED',
      duplicate: false,
      duplicateHashVerified: false,
      shouldAdvanceSyncedAt: false,
      eventSeq,
      serverStatus: 'RECEIVED',
      errorCode: null,
      message,
      reportedPayloadHash,
    };
  }

  if (normalizedStatus === 'accepted' || normalizedStatus === 'queued' || normalizedStatus === 'pending') {
    if (raw.accepted === false) {
      return buildMalformedAck('Malformed acknowledgement: contradictory accepted status.');
    }
    return {
      accepted: true,
      outcome: 'SUBMITTED',
      duplicate: false,
      duplicateHashVerified: false,
      shouldAdvanceSyncedAt: false,
      eventSeq,
      serverStatus: 'ACCEPTED',
      errorCode: null,
      message,
      reportedPayloadHash,
    };
  }

  if (normalizedStatus === 'duplicate') {
    const rawAlgo =
      typeof raw.payload_hash_algorithm === 'string'
        ? raw.payload_hash_algorithm.trim().toLowerCase()
        : typeof raw.payloadHashAlgorithm === 'string'
          ? raw.payloadHashAlgorithm.trim().toLowerCase()
          : '';
    const serverExplicitlyVerified =
      raw.idempotency_verified === true || raw.payloadVerified === true;

    if (!expectedPayloadHash || !reportedPayloadHash) {
      if (serverExplicitlyVerified) {
        const processingRaw = raw.processingStatus ?? raw.processing_status;
        const processingStatus =
          typeof processingRaw === 'string' ? processingRaw.trim().toLowerCase() : '';
        const replayConfirmed =
          raw.replayCompleted === true ||
          raw.replay_completed === true ||
          processingStatus === 'confirmed' ||
          processingStatus === 'completed' ||
          processingStatus === 'processed' ||
          processingStatus === 'applied';
        return {
          accepted: true,
          outcome: replayConfirmed ? 'CONFIRMED' : 'SUBMITTED',
          duplicate: true,
          duplicateHashVerified: true,
          shouldAdvanceSyncedAt: replayConfirmed,
          eventSeq,
          serverStatus: replayConfirmed ? 'CONFIRMED' : 'DUPLICATE_PENDING',
          errorCode: null,
          message,
          reportedPayloadHash,
        };
      }
      return buildMalformedAck(
        'Malformed duplicate acknowledgement: server did not return payloadHash proof.'
      );
    }

    const expectedNormalized = expectedPayloadHash.trim().toLowerCase();
    const isLikelySha256VsFnv1a =
      (rawAlgo.includes('sha') && expectedNormalized.length === 16) ||
      (reportedPayloadHash.length === 64 && expectedNormalized.length === 16) ||
      (reportedPayloadHash.length === 16 && expectedNormalized.length === 64);

    if (isLikelySha256VsFnv1a) {
      if (!serverExplicitlyVerified) {
        return buildMalformedAck(
          'Hash algorithm mismatch: server SHA-256 digest cannot be compared directly to client FNV-1a-64 fingerprint without server verification flag.'
        );
      }
    } else if (reportedPayloadHash !== expectedNormalized) {
      return {
        accepted: false,
        outcome: 'CONFLICT',
        duplicate: true,
        duplicateHashVerified: false,
        shouldAdvanceSyncedAt: false,
        eventSeq,
        serverStatus: 'CONFLICT',
        errorCode: 'CONFLICT_IDEMPOTENCY',
        message: message ?? 'Duplicate command payloadHash does not match local command.',
        reportedPayloadHash,
      };
    }

    const processingRaw = raw.processingStatus ?? raw.processing_status;
    const processingStatus =
      typeof processingRaw === 'string' ? processingRaw.trim().toLowerCase() : '';
    const replayConfirmed =
      raw.replayCompleted === true ||
      raw.replay_completed === true ||
      processingStatus === 'confirmed' ||
      processingStatus === 'completed' ||
      processingStatus === 'processed' ||
      processingStatus === 'applied';

    return {
      accepted: true,
      outcome: replayConfirmed ? 'CONFIRMED' : 'SUBMITTED',
      duplicate: true,
      duplicateHashVerified: true,
      shouldAdvanceSyncedAt: replayConfirmed,
      eventSeq,
      serverStatus: replayConfirmed ? 'CONFIRMED' : 'DUPLICATE_PENDING',
      errorCode: null,
      message,
      reportedPayloadHash,
    };
  }

  if (
    normalizedStatus === 'confirmed' ||
    normalizedStatus === 'processed' ||
    normalizedStatus === 'completed' ||
    normalizedStatus === 'applied'
  ) {
    if (raw.accepted === false) {
      return buildMalformedAck('Malformed acknowledgement: contradictory confirmed + accepted=false.');
    }
    return {
      accepted: true,
      outcome: 'CONFIRMED',
      duplicate: Boolean(raw.duplicate),
      duplicateHashVerified: Boolean(
        raw.duplicate &&
          expectedPayloadHash &&
          reportedPayloadHash &&
          reportedPayloadHash === expectedPayloadHash.trim().toLowerCase()
      ),
      shouldAdvanceSyncedAt: true,
      eventSeq,
      serverStatus: 'CONFIRMED',
      errorCode: null,
      message,
      reportedPayloadHash,
    };
  }

  return buildMalformedAck(`Malformed acknowledgement: unrecognized status '${normalizedStatus.slice(0, 40)}'.`);
}

/**
 * Fail-closed parser for future server processing receipt/status endpoint responses.
 */
export function parseCommandReceiptResponse(raw: unknown): LeaderboardCommandReceipt | null {
  if (!isPlainObject(raw)) return null;
  const rawId = raw.commandId ?? raw.command_id;
  if (!isValidUuid(rawId)) return null;
  const rawStatus = raw.processingStatus ?? raw.processing_status ?? raw.status;
  if (typeof rawStatus !== 'string' || !rawStatus.trim()) return null;
  const s = rawStatus.trim().toLowerCase();

  let outcome: LeaderboardCommandReceipt['outcome'];
  let serverStatus: LeaderboardServerProcessingStatus;
  if (s === 'confirmed' || s === 'processed' || s === 'completed' || s === 'applied') {
    outcome = 'CONFIRMED';
    serverStatus = 'CONFIRMED';
  } else if (s === 'conflict') {
    outcome = 'CONFLICT';
    serverStatus = 'CONFLICT';
  } else if (s === 'rejected' || s === 'failed') {
    outcome = 'REJECTED';
    serverStatus = 'REJECTED';
  } else if (s === 'received' || s === 'accepted' || s === 'queued' || s === 'pending' || s === 'processing') {
    outcome = 'SUBMITTED';
    serverStatus = s === 'received' ? 'RECEIVED' : 'ACCEPTED';
  } else {
    return null;
  }

  const eventSeq = parseOptionalEventSeq(raw);
  const rawHash = raw.payloadHash ?? raw.payload_hash;
  const payloadHash =
    typeof rawHash === 'string' && HEX_HASH_RE.test(rawHash.trim())
      ? rawHash.trim().toLowerCase()
      : null;

  let processedAt: number | null = null;
  const rawProcessed = raw.processedAt ?? raw.processed_at;
  if (typeof rawProcessed === 'number' && Number.isFinite(rawProcessed) && rawProcessed > 0) {
    processedAt = Math.floor(rawProcessed);
  } else if (typeof rawProcessed === 'string') {
    const parsed = Date.parse(rawProcessed);
    if (Number.isFinite(parsed) && parsed > 0) processedAt = parsed;
  }

  const errorCode: LeaderboardErrorCode | null =
    outcome === 'CONFLICT'
      ? 'CONFLICT_IDEMPOTENCY'
      : outcome === 'REJECTED'
        ? 'MALFORMED_PAYLOAD'
        : null;

  return {
    commandId: rawId.trim().toLowerCase(),
    outcome,
    serverStatus,
    eventSeq,
    payloadHash,
    processedAt,
    errorCode,
    message: typeof raw.message === 'string' ? sanitizeControlText(raw.message, 200) : null,
  };
}

export function validateProjectionRecord(value: unknown): LeaderboardProjectionRecord | null {
  if (!isPlainObject(value)) return null;
  if (
    (value.schemaVersion !== UNIFIED_LEADERBOARD_SCHEMA_VERSION && value.schemaVersion !== 1) ||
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
    contractVersion:
      typeof value.contractVersion === 'string'
        ? value.contractVersion
        : UNIFIED_LEADERBOARD_CONTRACT_VERSION,
    seasonId: value.seasonId,
    algorithmVersion: value.algorithmVersion,
    bucket: value.bucket,
    simulatedSeconds: value.simulatedSeconds,
    capturedAt: value.capturedAt,
    resetGeneration:
      typeof value.resetGeneration === 'number' && Number.isInteger(value.resetGeneration) && value.resetGeneration >= 0
        ? value.resetGeneration
        : 0,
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
    !isValidUuid(value.commandId) ||
    value.commandType !== UNIFIED_LEADERBOARD_COMMAND_TYPE ||
    typeof value.idempotencyKey !== 'string' ||
    !value.idempotencyKey.trim() ||
    value.idempotencyKey.length > 220 ||
    typeof value.payloadHash !== 'string' ||
    !HEX_HASH_RE.test(value.payloadHash) ||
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

  const ownerUserId =
    value.ownerUserId === null || value.ownerUserId === undefined
      ? null
      : typeof value.ownerUserId === 'string' && value.ownerUserId.trim()
        ? value.ownerUserId.trim().toLowerCase()
        : null;
  if (ownerUserId !== null && !SAFE_ID_RE.test(ownerUserId)) {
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

  const revision =
    typeof p.revision === 'number' && Number.isInteger(p.revision) && p.revision >= 1
      ? p.revision
      : typeof value.revision === 'number' && Number.isInteger(value.revision) && value.revision >= 1
        ? value.revision
        : 1;
  const resetGeneration =
    typeof p.resetGeneration === 'number' && Number.isInteger(p.resetGeneration) && p.resetGeneration >= 0
      ? p.resetGeneration
      : typeof value.resetGeneration === 'number' && Number.isInteger(value.resetGeneration) && value.resetGeneration >= 0
        ? value.resetGeneration
        : 0;

  const sp = value.serverProcessingStatus;
  const serverProcessingStatus: LeaderboardServerProcessingStatus =
    sp === 'NONE' ||
    sp === 'RECEIVED' ||
    sp === 'ACCEPTED' ||
    sp === 'DUPLICATE_PENDING' ||
    sp === 'CONFIRMED' ||
    sp === 'CONFLICT' ||
    sp === 'REJECTED' ||
    sp === 'MALFORMED'
      ? sp
      : 'NONE';

  return {
    commandId: value.commandId.trim().toLowerCase(),
    commandType: UNIFIED_LEADERBOARD_COMMAND_TYPE,
    idempotencyKey: value.idempotencyKey,
    payloadHash: value.payloadHash.toLowerCase(),
    ownerUserId,
    revision,
    resetGeneration,
    schemaVersion: UNIFIED_LEADERBOARD_SCHEMA_VERSION,
    contractVersion:
      typeof value.contractVersion === 'string'
        ? value.contractVersion
        : UNIFIED_LEADERBOARD_CONTRACT_VERSION,
    projectionId: value.projectionId,
    seasonId: value.seasonId,
    status,
    serverProcessingStatus,
    attempts: value.attempts,
    nextRetryAt: value.nextRetryAt,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    lastSubmittedAt:
      typeof value.lastSubmittedAt === 'number' && Number.isFinite(value.lastSubmittedAt)
        ? value.lastSubmittedAt
        : null,
    confirmedAt:
      typeof value.confirmedAt === 'number' && Number.isFinite(value.confirmedAt)
        ? value.confirmedAt
        : null,
    acknowledgedEventSeq: isValidDecimalCursor(value.acknowledgedEventSeq)
      ? value.acknowledgedEventSeq
      : null,
    lastErrorCode:
      typeof value.lastErrorCode === 'string'
        ? (value.lastErrorCode as LeaderboardErrorCode)
        : null,
    lastErrorMessage:
      typeof value.lastErrorMessage === 'string' ? value.lastErrorMessage.slice(0, 240) : null,
    payload: {
      contractVersion:
        typeof p.contractVersion === 'string'
          ? p.contractVersion
          : UNIFIED_LEADERBOARD_CONTRACT_VERSION,
      seasonId: p.seasonId,
      algorithmVersion: p.algorithmVersion,
      projectionId: p.projectionId,
      bucket: p.bucket,
      revision,
      resetGeneration,
      simulatedSeconds: p.simulatedSeconds,
      capturedAt: p.capturedAt,
      hasRegisteredCompany: p.hasRegisteredCompany,
      projectionContentHash: p.projectionContentHash,
      categoryCount: p.categoryCount,
    },
  };
}

export function validateSyncStateRecord(
  value: unknown,
  fallbackDeviceId?: string
): LeaderboardSyncStateRecord {
  const safeFallbackDeviceId = isValidUuid(fallbackDeviceId)
    ? fallbackDeviceId.trim().toLowerCase()
    : getOrCreateLeaderboardDeviceUuid();

  if (!isPlainObject(value)) {
    return createDefaultSyncState(safeFallbackDeviceId);
  }
  const resolvedDeviceId = isValidUuid(value.deviceId)
    ? value.deviceId.trim().toLowerCase()
    : safeFallbackDeviceId;
  const base = createDefaultSyncState(
    resolvedDeviceId,
    typeof value.seasonId === 'string' ? value.seasonId : UNIFIED_LEADERBOARD_DEFAULT_SEASON_ID
  );
  const activeOwnerUserId =
    typeof value.activeOwnerUserId === 'string' && SAFE_ID_RE.test(value.activeOwnerUserId.trim())
      ? value.activeOwnerUserId.trim().toLowerCase()
      : null;

  return {
    ...base,
    activeOwnerUserId,
    resetGeneration:
      typeof value.resetGeneration === 'number' && Number.isInteger(value.resetGeneration) && value.resetGeneration >= 0
        ? value.resetGeneration
        : 0,
    lastResetAt:
      typeof value.lastResetAt === 'number' && Number.isFinite(value.lastResetAt)
        ? value.lastResetAt
        : null,
    lastCursor: isValidDecimalCursor(value.lastCursor) ? value.lastCursor : '0',
    lastProjectionId: typeof value.lastProjectionId === 'string' ? value.lastProjectionId : null,
    lastProjectionAt:
      typeof value.lastProjectionAt === 'number' && Number.isFinite(value.lastProjectionAt)
        ? value.lastProjectionAt
        : null,
    lastSubmittedAt:
      typeof value.lastSubmittedAt === 'number' && Number.isFinite(value.lastSubmittedAt)
        ? value.lastSubmittedAt
        : null,
    lastSyncedAt:
      typeof value.lastSyncedAt === 'number' && Number.isFinite(value.lastSyncedAt)
        ? value.lastSyncedAt
        : null,
    lastGlobalFetchAt:
      typeof value.lastGlobalFetchAt === 'number' && Number.isFinite(value.lastGlobalFetchAt)
        ? value.lastGlobalFetchAt
        : null,
    lastGlobalUpdatedAt:
      typeof value.lastGlobalUpdatedAt === 'string' ? value.lastGlobalUpdatedAt : null,
    lastErrorCode:
      typeof value.lastErrorCode === 'string'
        ? (value.lastErrorCode as LeaderboardErrorCode)
        : null,
    lastErrorMessage:
      typeof value.lastErrorMessage === 'string' ? value.lastErrorMessage.slice(0, 240) : null,
    localLeagueUpdatedAt:
      typeof value.localLeagueUpdatedAt === 'number' && Number.isFinite(value.localLeagueUpdatedAt)
        ? value.localLeagueUpdatedAt
        : null,
  };
}

export function validateOwnerSyncStateRecord(
  value: unknown,
  ownerUserId: string,
  fallbackDeviceId: string
): LeaderboardOwnerSyncStateRecord {
  const base = createDefaultOwnerSyncState(ownerUserId, fallbackDeviceId);
  if (!isPlainObject(value) || value.ownerUserId !== base.ownerUserId) {
    return base;
  }
  return {
    ...base,
    deviceId: isValidUuid(value.deviceId) ? value.deviceId.trim().toLowerCase() : base.deviceId,
    deviceRegistered: value.deviceRegistered === true,
    deviceRegisteredAt:
      typeof value.deviceRegisteredAt === 'number' && Number.isFinite(value.deviceRegisteredAt)
        ? value.deviceRegisteredAt
        : null,
    lastCursor: isValidDecimalCursor(value.lastCursor) ? value.lastCursor : '0',
    lastSubmittedAt:
      typeof value.lastSubmittedAt === 'number' && Number.isFinite(value.lastSubmittedAt)
        ? value.lastSubmittedAt
        : null,
    lastSyncedAt:
      typeof value.lastSyncedAt === 'number' && Number.isFinite(value.lastSyncedAt)
        ? value.lastSyncedAt
        : null,
    lastErrorCode:
      typeof value.lastErrorCode === 'string'
        ? (value.lastErrorCode as LeaderboardErrorCode)
        : null,
    lastErrorMessage:
      typeof value.lastErrorMessage === 'string' ? value.lastErrorMessage.slice(0, 240) : null,
  };
}

/**
 * STRICT FAIL-CLOSED global cache validator.
 * Rejects the ENTIRE cache record if ANY row is malformed, duplicated, or out of bounds.
 */
export function validateGlobalCacheRecord(value: unknown): GlobalLeaderboardCacheRecord | null {
  if (!isPlainObject(value)) return null;
  if (
    (value.schemaVersion !== UNIFIED_LEADERBOARD_SCHEMA_VERSION && value.schemaVersion !== 1) ||
    typeof value.cacheKey !== 'string' ||
    !value.cacheKey.trim() ||
    typeof value.seasonId !== 'string' ||
    !SAFE_SEASON_RE.test(value.seasonId) ||
    !isValidLeaderboardCategory(value.category) ||
    typeof value.algorithmVersion !== 'string' ||
    !value.algorithmVersion.trim() ||
    typeof value.totalEntries !== 'number' ||
    !Number.isInteger(value.totalEntries) ||
    value.totalEntries < 0 ||
    typeof value.fetchedAt !== 'number' ||
    !Number.isFinite(value.fetchedAt) ||
    typeof value.expiresAt !== 'number' ||
    !Number.isFinite(value.expiresAt) ||
    !isValidIsoOrNull(value.updatedAt) ||
    !Array.isArray(value.entries) ||
    value.entries.length > UNIFIED_LEADERBOARD_MAX_PAGE_SIZE
  ) {
    return null;
  }

  const seen = new Set<string>();
  const entries: GlobalLeaderboardCacheRecord['entries'] = [];
  for (const item of value.entries) {
    if (!isPlainObject(item)) return null;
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
      item.score > 1000 ||
      !isValidIsoOrNull(item.updatedAt)
    ) {
      return null;
    }
    seen.add(entryKey);
    entries.push({
      entryKey,
      displayName,
      subtitle,
      rank: item.rank,
      score: Number(item.score.toFixed(3)),
      algorithmVersion: sanitizeControlText(item.algorithmVersion, 80) ?? value.algorithmVersion,
      updatedAt: typeof item.updatedAt === 'string' ? new Date(Date.parse(item.updatedAt)).toISOString() : null,
    });
  }

  return {
    cacheKey: value.cacheKey,
    schemaVersion: UNIFIED_LEADERBOARD_SCHEMA_VERSION,
    seasonId: value.seasonId,
    category: value.category,
    algorithmVersion: value.algorithmVersion,
    totalEntries: value.totalEntries,
    updatedAt: typeof value.updatedAt === 'string' ? new Date(Date.parse(value.updatedAt)).toISOString() : null,
    fetchedAt: value.fetchedAt,
    expiresAt: value.expiresAt,
    entries,
  };
}
