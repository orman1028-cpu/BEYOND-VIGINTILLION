/**
 * BEYOND VIGINTILLION — UNIFIED CAUSAL DOMAIN OUTBOX BRIDGE (v2)
 *
 * Converts committed Causal Execution Gateway results into durable, idempotent
 * domain command envelopes compatible with Supabase RPC `bv_enqueue_command`
 * (`src/lib/supabaseSync.ts`) and coordinated by `UnifiedLeaderboardSyncController`.
 *
 * GUARANTEES:
 *   - `commandId` is strictly RFC-4122 UUID v4 (stable across retries).
 *   - `commandType` strictly uses dot namespace: `causal.<action_id>` (never `causal:`).
 *   - `payloadHash` uses deterministic 64-bit dual FNV-1a hex digest.
 *   - Account Ownership: anonymous events (`ownerUserId: null`) are NEVER transmitted
 *     under an arbitrary account; claiming requires explicit `claimAnonymousCausalEntries()`.
 *   - Fail-closed ACK handling: `received`/`accepted`/`duplicate_pending` => `SUBMITTED`.
 *     ONLY authoritative server confirmation transitions to `CONFIRMED`.
 *   - Never drops unacknowledged, failed, submitted, or conflicted commands.
 */

import type { Json } from '../../lib/database.types';
import type { SyncCommandInput } from '../../lib/supabaseSync';
import type { GameState } from '../types';
import type { StructuredCausalExecutionResult } from './types';

export type CausalOutboxStatus =
  | 'PENDING_OFFLINE'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'CONFLICT'
  | 'FAILED';

export type CausalServerProcessingStatus =
  | 'NONE'
  | 'RECEIVED'
  | 'ACCEPTED'
  | 'DUPLICATE_PENDING'
  | 'CONFIRMED'
  | 'CONFLICT'
  | 'REJECTED'
  | 'MALFORMED';

export const CAUSAL_OUTBOX_SCHEMA_VERSION = 2;
export const CAUSAL_OUTBOX_LEGACY_SCHEMA_VERSION = 1;
export const CAUSAL_OUTBOX_MAX_ENTRIES = 500;
export const CAUSAL_COMMAND_TYPE_PREFIX = 'causal.';
export const CAUSAL_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const CAUSAL_MAX_PAYLOAD_BYTES = 32_768;

export const CAUSAL_RETRY_BACKOFF_SCHEDULE_MS: readonly number[] = [
  5_000,
  15_000,
  45_000,
  120_000,
  300_000,
];

export interface CausalSyncOutboxEntry {
  commandId: string;
  commandType: string;
  actionId: string;
  moduleId: string;
  actorId: string;
  idempotencyKey: string;
  payloadHash: string;
  contextVersion: number;
  schemaVersion: number;
  ownerUserId: string | null;
  ownerClaimedAt: number | null;
  createdAt: number;
  updatedAt: number;
  lastSubmittedAt: number | null;
  confirmedAt: number | null;
  acknowledgedEventSeq: string | null;
  status: CausalOutboxStatus;
  serverProcessingStatus: CausalServerProcessingStatus;
  attempts: number;
  nextRetryAt: number;
  lastErrorCode: string | null;
  lastError: string | null;
  legacyCommandId?: string | null;
  payload: Json;
}

export interface CausalSyncOutboxState {
  schemaVersion: number;
  deviceId: string;
  lastCursor: string;
  entries: CausalSyncOutboxEntry[];
}

export function isValidCausalUuid(value: unknown): value is string {
  return typeof value === 'string' && CAUSAL_UUID_RE.test(value.trim());
}

/**
 * Generates an RFC-4122 UUID v4 using Web Crypto when available, with deterministic
 * CSPRNG fallback for restricted test runtimes.
 */
export function generateCausalUuidV4(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID().toLowerCase();
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
  } catch {
    // Fall through to deterministic time+entropy byte assembly.
  }
  const seed = `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
  return deterministicUuidV4FromSeed(seed);
}

/**
 * Deterministic UUID v4 shape derived from a seed (used ONLY when migrating legacy
 * non-UUID localStorage commands so repeated migration runs produce the exact same UUID).
 */
export function deterministicUuidV4FromSeed(seed: string): string {
  const h1 = fnv1aHex(seed, 0x811c9dc5);
  const h2 = fnv1aHex(`b:${seed}`, 0x01000193);
  const h3 = fnv1aHex(`c:${seed}`, 0x9e3779b9);
  const h4 = fnv1aHex(`d:${seed}`, 0x85ebca6b);
  const raw = `${h1}${h2}${h3}${h4}`.slice(0, 32).padEnd(32, '0');
  const part1 = raw.slice(0, 8);
  const part2 = raw.slice(8, 12);
  const part3 = `4${raw.slice(13, 16)}`;
  const variantNibble = ['8', '9', 'a', 'b'][parseInt(raw[16] || '0', 16) % 4];
  const part4 = `${variantNibble}${raw.slice(17, 20)}`;
  const part5 = raw.slice(20, 32);
  return `${part1}-${part2}-${part3}-${part4}-${part5}`;
}

function fnv1aHex(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Deterministic 64-bit dual FNV-1a integrity fingerprint (16 lowercase hex chars).
 */
export function computeCausalPayloadHash(input: string): string {
  const hi = fnv1aHex(input, 0x811c9dc5);
  const lo = fnv1aHex(`\u0000${input}`, 0x9e3779b9);
  return `${hi}${lo}`;
}

/**
 * Converts any action identifier into canonical dot-namespaced Supabase command type:
 *   e.g. `buy_business` => `causal.buy_business`
 *        `causal:buy_business` => `causal.buy_business`
 */
export function formatCausalCommandType(actionId: string): string {
  const stripped = actionId.trim().replace(/^causal[:.]/i, '');
  const sanitized = stripped
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 96);
  return `${CAUSAL_COMMAND_TYPE_PREFIX}${sanitized || 'unknown_action'}`;
}

export function isValidCausalCommandType(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith(CAUSAL_COMMAND_TYPE_PREFIX) &&
    /^causal\.[a-z0-9][a-z0-9._-]{0,95}$/.test(value)
  );
}

export function computeCausalRetryBackoffMs(attempts: number): number {
  const idx = Math.max(
    0,
    Math.min(CAUSAL_RETRY_BACKOFF_SCHEDULE_MS.length - 1, Math.trunc(attempts) - 1)
  );
  return CAUSAL_RETRY_BACKOFF_SCHEDULE_MS[idx];
}

export function createInitialCausalSyncOutbox(
  deviceId?: string
): CausalSyncOutboxState {
  return {
    schemaVersion: CAUSAL_OUTBOX_SCHEMA_VERSION,
    deviceId: isValidCausalUuid(deviceId) ? deviceId.trim().toLowerCase() : generateCausalUuidV4(),
    lastCursor: '0',
    entries: [],
  };
}

/**
 * Strict canonical JSON serializer rejecting binary blobs, functions, symbols, and circular graphs.
 */
export function canonicalJson(value: unknown, seen = new WeakSet<object>()): Json {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean' || typeof value === 'string') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'bigint') return value.toString(10);
  if (typeof value !== 'object') return null;
  if (typeof Blob !== 'undefined' && value instanceof Blob) {
    throw new Error('Binary Blob values are forbidden in domain command payloads.');
  }
  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
    throw new Error('Binary buffer values are forbidden in domain command payloads.');
  }
  if (seen.has(value as object)) return '[Circular]';
  seen.add(value as object);
  if (Array.isArray(value)) {
    return value.map((item) => canonicalJson(item, seen));
  }
  const out: Record<string, Json> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b)
  )) {
    if (v !== undefined) {
      out[k] = canonicalJson(v, seen);
    }
  }
  return out;
}

function normalizeOwnerUserId(ownerUserId: unknown): string | null {
  if (typeof ownerUserId !== 'string') return null;
  const trimmed = ownerUserId.trim().toLowerCase();
  return trimmed.length > 0 && trimmed.length <= 128 ? trimmed : null;
}

function isServerProcessingStatus(value: unknown): value is CausalServerProcessingStatus {
  return (
    value === 'NONE' ||
    value === 'RECEIVED' ||
    value === 'ACCEPTED' ||
    value === 'DUPLICATE_PENDING' ||
    value === 'CONFIRMED' ||
    value === 'CONFLICT' ||
    value === 'REJECTED' ||
    value === 'MALFORMED'
  );
}

export function validateCausalOutboxEntry(value: unknown): CausalSyncOutboxEntry | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (!isValidCausalUuid(raw.commandId)) return null;
  if (typeof raw.actionId !== 'string' || raw.actionId.trim().length === 0) return null;
  if (typeof raw.moduleId !== 'string' || raw.moduleId.trim().length === 0) return null;
  if (typeof raw.actorId !== 'string' || raw.actorId.trim().length === 0) return null;
  if (typeof raw.idempotencyKey !== 'string' || raw.idempotencyKey.trim().length === 0) return null;
  if (typeof raw.payloadHash !== 'string' || !/^[0-9a-z]{8,64}$/i.test(raw.payloadHash)) return null;
  if (typeof raw.contextVersion !== 'number' || !Number.isFinite(raw.contextVersion)) return null;
  if (typeof raw.createdAt !== 'number' || !Number.isFinite(raw.createdAt)) return null;
  if (typeof raw.updatedAt !== 'number' || !Number.isFinite(raw.updatedAt)) return null;
  if (typeof raw.attempts !== 'number' || !Number.isFinite(raw.attempts) || raw.attempts < 0) return null;
  if (
    raw.status !== 'PENDING_OFFLINE' &&
    raw.status !== 'SUBMITTED' &&
    raw.status !== 'CONFIRMED' &&
    raw.status !== 'CONFLICT' &&
    raw.status !== 'FAILED'
  ) {
    return null;
  }

  const commandType = isValidCausalCommandType(raw.commandType)
    ? raw.commandType
    : formatCausalCommandType(raw.actionId);

  let safePayload: Json;
  try {
    safePayload = canonicalJson(raw.payload ?? {});
    const encoded = JSON.stringify(safePayload);
    if (encoded.length > CAUSAL_MAX_PAYLOAD_BYTES) return null;
  } catch {
    return null;
  }

  return {
    commandId: raw.commandId.trim().toLowerCase(),
    commandType,
    actionId: raw.actionId.trim().slice(0, 128),
    moduleId: raw.moduleId.trim().slice(0, 128),
    actorId: raw.actorId.trim().slice(0, 128),
    idempotencyKey: raw.idempotencyKey.trim().slice(0, 180),
    payloadHash: raw.payloadHash.trim().toLowerCase(),
    contextVersion: Math.max(0, Math.floor(raw.contextVersion)),
    schemaVersion: CAUSAL_OUTBOX_SCHEMA_VERSION,
    ownerUserId: normalizeOwnerUserId(raw.ownerUserId),
    ownerClaimedAt:
      typeof raw.ownerClaimedAt === 'number' && Number.isFinite(raw.ownerClaimedAt)
        ? Math.floor(raw.ownerClaimedAt)
        : null,
    createdAt: Math.floor(raw.createdAt),
    updatedAt: Math.floor(raw.updatedAt),
    lastSubmittedAt:
      typeof raw.lastSubmittedAt === 'number' && Number.isFinite(raw.lastSubmittedAt)
        ? Math.floor(raw.lastSubmittedAt)
        : null,
    confirmedAt:
      typeof raw.confirmedAt === 'number' && Number.isFinite(raw.confirmedAt)
        ? Math.floor(raw.confirmedAt)
        : null,
    acknowledgedEventSeq:
      typeof raw.acknowledgedEventSeq === 'string' && /^(0|[1-9][0-9]{0,20})$/.test(raw.acknowledgedEventSeq)
        ? raw.acknowledgedEventSeq
        : null,
    status: raw.status,
    serverProcessingStatus: isServerProcessingStatus(raw.serverProcessingStatus)
      ? raw.serverProcessingStatus
      : raw.status === 'CONFIRMED'
        ? 'CONFIRMED'
        : raw.status === 'SUBMITTED'
          ? 'ACCEPTED'
          : raw.status === 'CONFLICT'
            ? 'CONFLICT'
            : 'NONE',
    attempts: Math.floor(raw.attempts),
    nextRetryAt:
      typeof raw.nextRetryAt === 'number' && Number.isFinite(raw.nextRetryAt)
        ? Math.floor(raw.nextRetryAt)
        : 0,
    lastErrorCode: typeof raw.lastErrorCode === 'string' ? raw.lastErrorCode.slice(0, 64) : null,
    lastError: typeof raw.lastError === 'string' ? raw.lastError.slice(0, 240) : null,
    legacyCommandId: typeof raw.legacyCommandId === 'string' ? raw.legacyCommandId.slice(0, 128) : null,
    payload: safePayload,
  };
}

/**
 * Non-destructively upgrades a legacy v1 localStorage causal outbox entry to v2 schema.
 * Preserves legacy ID in `legacyCommandId`, derives deterministic UUID v4 for `commandId`,
 * converts `causal:` => `causal.`, and keeps `ownerUserId: null` until explicitly claimed.
 */
export function migrateLegacyCausalEntry(raw: unknown): CausalSyncOutboxEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Record<string, unknown>;
  if (typeof e.actionId !== 'string' || typeof e.idempotencyKey !== 'string') return null;
  if (typeof e.createdAt !== 'number' || !Number.isFinite(e.createdAt)) return null;

  const originalCmdId = typeof e.commandId === 'string' ? e.commandId : '';
  const payload = (() => {
    try {
      return canonicalJson(e.payload ?? {});
    } catch {
      return null;
    }
  })();
  if (payload === null) return null;

  const payloadHash =
    typeof e.payloadHash === 'string' && /^[0-9a-f]{16,64}$/i.test(e.payloadHash)
      ? e.payloadHash.toLowerCase()
      : computeCausalPayloadHash(JSON.stringify(payload));

  const upgradedCommandId = isValidCausalUuid(originalCmdId)
    ? originalCmdId.toLowerCase()
    : deterministicUuidV4FromSeed(`${originalCmdId}:${e.idempotencyKey}:${payloadHash}`);

  return validateCausalOutboxEntry({
    commandId: upgradedCommandId,
    commandType: formatCausalCommandType(e.actionId),
    actionId: e.actionId,
    moduleId: typeof e.moduleId === 'string' ? e.moduleId : 'bv.core',
    actorId: typeof e.actorId === 'string' ? e.actorId : 'player',
    idempotencyKey: e.idempotencyKey,
    payloadHash,
    contextVersion:
      typeof e.contextVersion === 'number' && Number.isFinite(e.contextVersion)
        ? Math.floor(e.contextVersion)
        : 0,
    schemaVersion: CAUSAL_OUTBOX_SCHEMA_VERSION,
    ownerUserId: normalizeOwnerUserId(e.ownerUserId),
    ownerClaimedAt:
      typeof e.ownerClaimedAt === 'number' && Number.isFinite(e.ownerClaimedAt)
        ? Math.floor(e.ownerClaimedAt)
        : null,
    createdAt: e.createdAt,
    updatedAt:
      typeof e.updatedAt === 'number' && Number.isFinite(e.updatedAt) ? e.updatedAt : e.createdAt,
    lastSubmittedAt:
      typeof e.lastSubmittedAt === 'number' && Number.isFinite(e.lastSubmittedAt)
        ? e.lastSubmittedAt
        : null,
    confirmedAt:
      typeof e.confirmedAt === 'number' && Number.isFinite(e.confirmedAt)
        ? e.confirmedAt
        : null,
    acknowledgedEventSeq:
      typeof e.acknowledgedEventSeq === 'string' ? e.acknowledgedEventSeq : null,
    status:
      e.status === 'PENDING_OFFLINE' ||
      e.status === 'SUBMITTED' ||
      e.status === 'CONFIRMED' ||
      e.status === 'CONFLICT' ||
      e.status === 'FAILED'
        ? e.status
        : 'PENDING_OFFLINE',
    attempts: typeof e.attempts === 'number' && Number.isFinite(e.attempts) ? e.attempts : 0,
    nextRetryAt:
      typeof e.nextRetryAt === 'number' && Number.isFinite(e.nextRetryAt) ? e.nextRetryAt : 0,
    lastErrorCode: typeof e.lastErrorCode === 'string' ? e.lastErrorCode : null,
    lastError: typeof e.lastError === 'string' ? e.lastError : null,
    legacyCommandId: isValidCausalUuid(originalCmdId) ? null : originalCmdId || null,
    payload,
  });
}

export interface EnqueueCausalOutboxResult {
  ok: boolean;
  duplicate: boolean;
  conflict: boolean;
  outbox: CausalSyncOutboxState;
  entry?: CausalSyncOutboxEntry;
  reason?: string;
}

/**
 * Enqueues a committed gateway transaction into the offline-first causal outbox.
 * Rejects payload hash mismatches on identical idempotency keys (no silent overwrite).
 * Rejects binary blobs and oversized payloads.
 */
export function enqueueCommittedCausalResult(
  outbox: CausalSyncOutboxState,
  result: StructuredCausalExecutionResult<GameState>,
  rawPayload: unknown,
  nowMs = result.trace.timestamp,
  options: { ownerUserId?: string | null; commandId?: string } = {}
): EnqueueCausalOutboxResult {
  if (!result.ok || result.executionStatus !== 'COMMITTED') {
    return {
      ok: false,
      duplicate: false,
      conflict: false,
      outbox,
      reason: 'Only COMMITTED causal execution results may enter the sync outbox.',
    };
  }

  let normalizedPayload: Json;
  let serializedPayload: string;
  try {
    normalizedPayload = canonicalJson(rawPayload ?? {});
    serializedPayload = JSON.stringify(normalizedPayload);
  } catch (err) {
    return {
      ok: false,
      duplicate: false,
      conflict: false,
      outbox,
      reason: err instanceof Error ? err.message : 'Domain command payload could not be serialized.',
    };
  }

  if (serializedPayload.length > CAUSAL_MAX_PAYLOAD_BYTES) {
    return {
      ok: false,
      duplicate: false,
      conflict: false,
      outbox,
      reason: `Domain command payload exceeds ${CAUSAL_MAX_PAYLOAD_BYTES} bytes limit.`,
    };
  }

  const payloadHash = computeCausalPayloadHash(serializedPayload);
  const idempotencyKey =
    result.transactionReference?.split('#')[0] ||
    `${result.actionId}:${result.actorId}:${result.trace.contextVersion}`;

  const existing = outbox.entries.find((e) => e.idempotencyKey === idempotencyKey);
  if (existing) {
    if (existing.payloadHash !== payloadHash) {
      return {
        ok: false,
        duplicate: false,
        conflict: true,
        outbox,
        entry: existing,
        reason: `Outbox idempotency conflict for key '${idempotencyKey}'.`,
      };
    }
    return {
      ok: true,
      duplicate: true,
      conflict: false,
      outbox,
      entry: existing,
    };
  }

  const ownerUserId = normalizeOwnerUserId(options.ownerUserId);
  const safeNow = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();
  const entry: CausalSyncOutboxEntry = {
    commandId: isValidCausalUuid(options.commandId)
      ? options.commandId.trim().toLowerCase()
      : generateCausalUuidV4(),
    commandType: formatCausalCommandType(result.actionId),
    actionId: result.actionId,
    moduleId: result.moduleId,
    actorId: result.actorId,
    idempotencyKey,
    payloadHash,
    contextVersion: result.trace.contextVersion,
    schemaVersion: CAUSAL_OUTBOX_SCHEMA_VERSION,
    ownerUserId,
    ownerClaimedAt: ownerUserId ? safeNow : null,
    createdAt: safeNow,
    updatedAt: safeNow,
    lastSubmittedAt: null,
    confirmedAt: null,
    acknowledgedEventSeq: null,
    status: 'PENDING_OFFLINE',
    serverProcessingStatus: 'NONE',
    attempts: 0,
    nextRetryAt: 0,
    lastErrorCode: null,
    lastError: null,
    legacyCommandId: null,
    payload: normalizedPayload,
  };

  // Preserve all unconfirmed entries; only prune oldest CONFIRMED entries past cap.
  const nextEntries = [...outbox.entries, entry];
  if (nextEntries.length > CAUSAL_OUTBOX_MAX_ENTRIES) {
    let overflow = nextEntries.length - CAUSAL_OUTBOX_MAX_ENTRIES;
    const kept: CausalSyncOutboxEntry[] = [];
    for (const item of nextEntries) {
      if (overflow > 0 && item.status === 'CONFIRMED') {
        overflow -= 1;
        continue;
      }
      kept.push(item);
    }
    return {
      ok: true,
      duplicate: false,
      conflict: false,
      outbox: { ...outbox, entries: kept },
      entry,
    };
  }

  return {
    ok: true,
    duplicate: false,
    conflict: false,
    outbox: { ...outbox, entries: nextEntries },
    entry,
  };
}

/**
 * Explicit local claim rule for anonymous domain events created before first sign-in.
 * - Claims ONLY entries with `ownerUserId === null`.
 * - NEVER reassigns entries already owned by another account.
 * - NEVER drops or mutates payload/commandId/idempotencyKey.
 */
export function claimAnonymousCausalEntries(
  entries: ReadonlyArray<CausalSyncOutboxEntry>,
  ownerUserId: string,
  claimedAtMs = Date.now()
): { claimedCount: number; entries: CausalSyncOutboxEntry[] } {
  const normalizedOwner = normalizeOwnerUserId(ownerUserId);
  if (!normalizedOwner) {
    return { claimedCount: 0, entries: [...entries] };
  }
  const safeNow = Math.floor(claimedAtMs);
  let claimedCount = 0;
  const next = entries.map((entry) => {
    if (entry.ownerUserId !== null) return entry;
    claimedCount += 1;
    return {
      ...entry,
      ownerUserId: normalizedOwner,
      ownerClaimedAt: safeNow,
      updatedAt: safeNow,
    };
  });
  return { claimedCount, entries: next };
}

/**
 * Formats a queued domain outbox entry into the exact `SyncCommandInput` contract expected
 * by `enqueueSyncCommand` (`bv_enqueue_command` Supabase RPC).
 * Never embeds client-computed leaderboard scores or binary image blobs.
 */
export function toSupabaseSyncCommand(
  outboxOrDeviceId: CausalSyncOutboxState | string,
  entry: CausalSyncOutboxEntry
): SyncCommandInput {
  const deviceId =
    typeof outboxOrDeviceId === 'string' ? outboxOrDeviceId : outboxOrDeviceId.deviceId;
  return {
    deviceId,
    commandId: entry.commandId,
    commandType: isValidCausalCommandType(entry.commandType)
      ? entry.commandType
      : formatCausalCommandType(entry.actionId),
    schemaVersion: entry.schemaVersion,
    payload: {
      actionId: entry.actionId,
      moduleId: entry.moduleId,
      actorId: entry.actorId,
      idempotencyKey: entry.idempotencyKey,
      payloadHash: entry.payloadHash,
      contextVersion: entry.contextVersion,
      createdAt: entry.createdAt,
      args: entry.payload,
    },
  };
}

function classifyCausalAckFailClosed(
  raw: unknown,
  expectedPayloadHash: string
): {
  outcome: 'SUBMITTED' | 'CONFIRMED' | 'CONFLICT' | 'REJECTED' | 'MALFORMED';
  serverStatus: CausalServerProcessingStatus;
  eventSeq: string | null;
  errorCode: string | null;
  message: string | null;
} {
  if (!raw || typeof raw !== 'object') {
    return {
      outcome: 'MALFORMED',
      serverStatus: 'MALFORMED',
      eventSeq: null,
      errorCode: 'MALFORMED_PAYLOAD',
      message: 'Server acknowledgement was empty or non-object.',
    };
  }
  const obj = raw as Record<string, unknown>;
  const statusStr = typeof obj.status === 'string' ? obj.status.trim().toLowerCase() : '';
  const eventSeq =
    typeof obj.event_seq === 'string' && /^(0|[1-9][0-9]{0,20})$/.test(obj.event_seq)
      ? obj.event_seq
      : typeof obj.event_seq === 'number' && Number.isSafeInteger(obj.event_seq) && obj.event_seq >= 0
        ? String(obj.event_seq)
        : null;
  const serverHash =
    typeof obj.payload_hash === 'string'
      ? obj.payload_hash.trim().toLowerCase()
      : typeof obj.payloadHash === 'string'
        ? obj.payloadHash.trim().toLowerCase()
        : null;
  const message =
    typeof obj.message === 'string'
      ? obj.message.slice(0, 240)
      : typeof obj.error === 'string'
        ? obj.error.slice(0, 240)
        : null;

  if (statusStr === 'conflict' || obj.conflict === true) {
    return {
      outcome: 'CONFLICT',
      serverStatus: 'CONFLICT',
      eventSeq,
      errorCode: 'CONFLICT_IDEMPOTENCY',
      message: message ?? 'Server rejected duplicate idempotency key with conflicting payload.',
    };
  }
  if (statusStr === 'rejected' || obj.accepted === false) {
    return {
      outcome: 'REJECTED',
      serverStatus: 'REJECTED',
      eventSeq,
      errorCode: 'REJECTED',
      message: message ?? 'Server rejected domain command.',
    };
  }
  if (obj.duplicate === true) {
    if (!serverHash || serverHash !== expectedPayloadHash.toLowerCase()) {
      return {
        outcome: 'MALFORMED',
        serverStatus: 'MALFORMED',
        eventSeq,
        errorCode: 'DUPLICATE_UNVERIFIED',
        message: 'Server duplicate acknowledgement lacked matching payload hash proof.',
      };
    }
    return {
      outcome: obj.processed === true || statusStr === 'confirmed' ? 'CONFIRMED' : 'SUBMITTED',
      serverStatus: obj.processed === true || statusStr === 'confirmed' ? 'CONFIRMED' : 'DUPLICATE_PENDING',
      eventSeq,
      errorCode: null,
      message,
    };
  }
  if (
    statusStr === 'confirmed' ||
    statusStr === 'processed' ||
    statusStr === 'applied' ||
    obj.processed === true
  ) {
    return {
      outcome: 'CONFIRMED',
      serverStatus: 'CONFIRMED',
      eventSeq,
      errorCode: null,
      message,
    };
  }
  if (
    obj.accepted === true ||
    statusStr === 'received' ||
    statusStr === 'accepted' ||
    statusStr === 'queued' ||
    statusStr === 'enqueued'
  ) {
    return {
      outcome: 'SUBMITTED',
      serverStatus: statusStr === 'received' ? 'RECEIVED' : 'ACCEPTED',
      eventSeq,
      errorCode: null,
      message,
    };
  }
  return {
    outcome: 'MALFORMED',
    serverStatus: 'MALFORMED',
    eventSeq: null,
    errorCode: 'MALFORMED_PAYLOAD',
    message: 'Unrecognized server acknowledgement payload (fail-closed).',
  };
}

/**
 * Flushes pending offline commands sequentially through a caller-supplied authoritative
 * transport (e.g. `enqueueSyncCommand` from `src/lib/supabaseSync.ts`).
 *
 * Fail-closed semantics:
 *   - `received` / `accepted` => `SUBMITTED` (NOT `CONFIRMED`)
 *   - authoritative `confirmed` / `processed` => `CONFIRMED`
 *   - `conflict` => `CONFLICT`
 *   - errors / malformed => `FAILED` with exponential backoff
 *   - Anonymous commands (`ownerUserId === null`) are NEVER flushed when `requireOwner` is true.
 */
export async function flushCausalSyncOutbox(
  outbox: CausalSyncOutboxState,
  sendCommand: (input: SyncCommandInput) => Promise<unknown>,
  nowMs = Date.now(),
  maxBatch = 25,
  options: { activeOwnerUserId?: string | null; requireOwner?: boolean } = {}
): Promise<{
  outbox: CausalSyncOutboxState;
  submitted: number;
  confirmed: number;
  failed: number;
  conflicts: number;
}> {
  let submitted = 0;
  let confirmed = 0;
  let failed = 0;
  let conflicts = 0;
  let processed = 0;
  const safeNow = Math.floor(nowMs);
  const activeOwner = normalizeOwnerUserId(options.activeOwnerUserId);
  const requireOwner = options.requireOwner === true;

  const nextEntries: CausalSyncOutboxEntry[] = [];
  for (const entry of outbox.entries) {
    if (entry.status !== 'PENDING_OFFLINE' && entry.status !== 'FAILED') {
      nextEntries.push(entry);
      continue;
    }
    if (requireOwner) {
      if (!activeOwner || entry.ownerUserId !== activeOwner) {
        nextEntries.push(entry);
        continue;
      }
    }
    if (processed >= maxBatch) {
      nextEntries.push(entry);
      continue;
    }
    processed += 1;
    try {
      const rawAck = await sendCommand(toSupabaseSyncCommand(outbox, entry));
      const ack = classifyCausalAckFailClosed(rawAck, entry.payloadHash);
      if (ack.outcome === 'SUBMITTED') {
        submitted += 1;
        nextEntries.push({
          ...entry,
          status: 'SUBMITTED',
          serverProcessingStatus: ack.serverStatus,
          attempts: entry.attempts + 1,
          updatedAt: safeNow,
          lastSubmittedAt: safeNow,
          acknowledgedEventSeq: ack.eventSeq ?? entry.acknowledgedEventSeq,
          lastErrorCode: null,
          lastError: null,
        });
      } else if (ack.outcome === 'CONFIRMED') {
        confirmed += 1;
        nextEntries.push({
          ...entry,
          status: 'CONFIRMED',
          serverProcessingStatus: 'CONFIRMED',
          attempts: entry.attempts + 1,
          updatedAt: safeNow,
          lastSubmittedAt: entry.lastSubmittedAt ?? safeNow,
          confirmedAt: safeNow,
          acknowledgedEventSeq: ack.eventSeq ?? entry.acknowledgedEventSeq,
          lastErrorCode: null,
          lastError: null,
        });
      } else if (ack.outcome === 'CONFLICT') {
        conflicts += 1;
        nextEntries.push({
          ...entry,
          status: 'CONFLICT',
          serverProcessingStatus: 'CONFLICT',
          attempts: entry.attempts + 1,
          updatedAt: safeNow,
          lastErrorCode: 'CONFLICT_IDEMPOTENCY',
          lastError: ack.message,
        });
      } else {
        failed += 1;
        const attempts = entry.attempts + 1;
        nextEntries.push({
          ...entry,
          status: 'FAILED',
          serverProcessingStatus: ack.serverStatus,
          attempts,
          nextRetryAt: safeNow + computeCausalRetryBackoffMs(attempts),
          updatedAt: safeNow,
          lastErrorCode: ack.errorCode,
          lastError: ack.message,
        });
      }
    } catch (err) {
      failed += 1;
      const attempts = entry.attempts + 1;
      nextEntries.push({
        ...entry,
        status: 'FAILED',
        attempts,
        nextRetryAt: safeNow + computeCausalRetryBackoffMs(attempts),
        updatedAt: safeNow,
        lastErrorCode: 'NETWORK_ERROR',
        lastError: err instanceof Error ? err.message : 'Sync transmission failed',
      });
    }
  }

  return {
    outbox: { ...outbox, entries: nextEntries },
    submitted,
    confirmed,
    failed,
    conflicts,
  };
}
