/**
 * BEYOND VIGINTILLION — UNIFIED CAUSAL COMMAND OUTBOX BRIDGE (Phase 3 Foundation)
 *
 * Converts committed Causal Execution Gateway results into durable, idempotent
 * command envelopes compatible with Supabase RPC `bv_enqueue_command`
 * (`src/lib/supabaseSync.ts`). Offline-first: commands remain queued locally
 * until an authoritative online sync adapter flushes and confirms them.
 */

import type { Json } from '../../lib/database.types';
import type { SyncCommandInput } from '../../lib/supabaseSync';
import type { GameState } from '../types';
import type { StructuredCausalExecutionResult } from './types';

export type CausalOutboxStatus = 'PENDING_OFFLINE' | 'SUBMITTED' | 'CONFIRMED' | 'CONFLICT' | 'FAILED';

export const CAUSAL_OUTBOX_SCHEMA_VERSION = 1;
export const CAUSAL_OUTBOX_MAX_ENTRIES = 500;

export interface CausalSyncOutboxEntry {
  commandId: string;
  actionId: string;
  moduleId: string;
  actorId: string;
  idempotencyKey: string;
  payloadHash: string;
  contextVersion: number;
  createdAt: number;
  updatedAt: number;
  status: CausalOutboxStatus;
  attempts: number;
  lastError: string | null;
  payload: Json;
}

export interface CausalSyncOutboxState {
  schemaVersion: number;
  deviceId: string;
  lastCursor: string;
  entries: CausalSyncOutboxEntry[];
}

export function createInitialCausalSyncOutbox(deviceId = 'local-device'): CausalSyncOutboxState {
  return {
    schemaVersion: CAUSAL_OUTBOX_SCHEMA_VERSION,
    deviceId,
    lastCursor: '0',
    entries: [],
  };
}

function stableHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function canonicalJson(value: unknown, seen = new WeakSet<object>()): Json {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean' || typeof value === 'string') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'bigint') return value.toString(10);
  if (typeof value !== 'object') return String(value);
  if (seen.has(value as object)) return '[Circular]';
  seen.add(value as object);
  if (Array.isArray(value)) {
    return value.map((item) => canonicalJson(item, seen));
  }
  const out: Record<string, Json> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b))) {
    if (v !== undefined) {
      out[k] = canonicalJson(v, seen);
    }
  }
  return out;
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
 */
export function enqueueCommittedCausalResult(
  outbox: CausalSyncOutboxState,
  result: StructuredCausalExecutionResult<GameState>,
  rawPayload: unknown,
  nowMs = result.trace.timestamp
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

  const normalizedPayload = canonicalJson(rawPayload ?? {});
  const payloadHash = stableHash(JSON.stringify(normalizedPayload));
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

  const entry: CausalSyncOutboxEntry = {
    commandId: `cmd-${result.trace.contextVersion}-${stableHash(`${idempotencyKey}:${payloadHash}`)}`,
    actionId: result.actionId,
    moduleId: result.moduleId,
    actorId: result.actorId,
    idempotencyKey,
    payloadHash,
    contextVersion: result.trace.contextVersion,
    createdAt: Math.floor(nowMs),
    updatedAt: Math.floor(nowMs),
    status: 'PENDING_OFFLINE',
    attempts: 0,
    lastError: null,
    payload: normalizedPayload,
  };

  return {
    ok: true,
    duplicate: false,
    conflict: false,
    outbox: {
      ...outbox,
      entries: [...outbox.entries, entry].slice(-CAUSAL_OUTBOX_MAX_ENTRIES),
    },
    entry,
  };
}

/**
 * Formats a queued outbox entry into the exact `SyncCommandInput` contract expected
 * by `enqueueSyncCommand` (`bv_enqueue_command` Supabase RPC).
 */
export function toSupabaseSyncCommand(
  outbox: CausalSyncOutboxState,
  entry: CausalSyncOutboxEntry
): SyncCommandInput {
  return {
    deviceId: outbox.deviceId,
    commandId: entry.commandId,
    commandType: `causal:${entry.actionId}`,
    schemaVersion: outbox.schemaVersion,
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

/**
 * Flushes pending offline commands sequentially through a caller-supplied authoritative
 * transport (e.g. `enqueueSyncCommand` from `src/lib/supabaseSync.ts`).
 * Never drops failed entries; records retry attempts and lastError deterministically.
 */
export async function flushCausalSyncOutbox(
  outbox: CausalSyncOutboxState,
  sendCommand: (input: SyncCommandInput) => Promise<unknown>,
  nowMs = Date.now(),
  maxBatch = 25
): Promise<{ outbox: CausalSyncOutboxState; confirmed: number; failed: number }> {
  let confirmed = 0;
  let failed = 0;
  let processed = 0;

  const nextEntries: CausalSyncOutboxEntry[] = [];
  for (const entry of outbox.entries) {
    if (entry.status !== 'PENDING_OFFLINE' && entry.status !== 'FAILED') {
      nextEntries.push(entry);
      continue;
    }
    if (processed >= maxBatch) {
      nextEntries.push(entry);
      continue;
    }
    processed += 1;
    try {
      await sendCommand(toSupabaseSyncCommand(outbox, entry));
      confirmed += 1;
      nextEntries.push({
        ...entry,
        status: 'CONFIRMED',
        attempts: entry.attempts + 1,
        updatedAt: Math.floor(nowMs),
        lastError: null,
      });
    } catch (err) {
      failed += 1;
      nextEntries.push({
        ...entry,
        status: 'FAILED',
        attempts: entry.attempts + 1,
        updatedAt: Math.floor(nowMs),
        lastError: err instanceof Error ? err.message : 'Sync transmission failed',
      });
    }
  }

  return {
    outbox: { ...outbox, entries: nextEntries },
    confirmed,
    failed,
  };
}
