/**
 * BEYOND VIGINTILLION BANKING & PAYMENTS ECOSYSTEM (BPE)
 * Offline-First Pending Outbox & Idempotent Sync Adapter.
 *
 * Offline commands remain strictly `PENDING_OFFLINE` until validated by the server
 * via existing Supabase RPCs (`bv_enqueue_command`, `bv_pull_sync_events`, `bv_ack_sync_events`).
 * Prevents double-spending while offline via conservative local reservation tracking.
 */

import type { Json } from '../../lib/database.types';
import {
  acknowledgeSyncEvents,
  enqueueSyncCommand,
  pullSyncEvents,
} from '../../lib/supabaseSync';
import { isCurrencyCode, parseMinorUnits, type CurrencyCode, type MinorUnits } from './money';

export type OutboxCommandStatus = 'PENDING_OFFLINE' | 'SUBMITTED' | 'CONFIRMED' | 'FAILED';

export interface BpeOutboxCommand {
  commandId: string;
  idempotencyKey: string;
  commandType: string;
  payloadHash: string;
  accountCode: string;
  reservedAmountMinor: MinorUnits;
  currencyCode: CurrencyCode;
  status: OutboxCommandStatus;
  createdAt: number;
  updatedAt: number;
  attempts: number;
  lastError: string | null;
  payload: Record<string, string | number | boolean | null>;
}

export interface SerializedBpeOutboxCommand extends Omit<BpeOutboxCommand, 'reservedAmountMinor'> {
  reservedAmountMinor: string;
}

export interface BpeOutboxState {
  commands: BpeOutboxCommand[];
  lastCursor: string;
}

export interface SerializedBpeOutboxState {
  commands: SerializedBpeOutboxCommand[];
  lastCursor: string;
}

export const BPE_OUTBOX_MAX_COMMANDS = 250;

export function createInitialOutboxState(): BpeOutboxState {
  return { commands: [], lastCursor: '0' };
}

export function serializeOutboxState(state: BpeOutboxState): SerializedBpeOutboxState {
  return {
    lastCursor: state.lastCursor,
    commands: state.commands.map((c) => ({
      ...c,
      reservedAmountMinor: c.reservedAmountMinor.toString(10),
    })),
  };
}

export function deserializeOutboxState(raw: unknown): BpeOutboxState {
  if (!raw || typeof raw !== 'object') return createInitialOutboxState();
  const obj = raw as Record<string, unknown>;
  const commands: BpeOutboxCommand[] = [];
  if (Array.isArray(obj.commands)) {
    for (const item of obj.commands.slice(0, BPE_OUTBOX_MAX_COMMANDS)) {
      if (!item || typeof item !== 'object') continue;
      const c = item as Record<string, unknown>;
      const reserved = parseMinorUnits(c.reservedAmountMinor as string);
      if (
        reserved === null ||
        reserved < 0n ||
        typeof c.commandId !== 'string' ||
        typeof c.idempotencyKey !== 'string' ||
        typeof c.commandType !== 'string' ||
        typeof c.payloadHash !== 'string' ||
        !isCurrencyCode(c.currencyCode)
      ) continue;
      commands.push({
        commandId: c.commandId,
        idempotencyKey: c.idempotencyKey,
        commandType: c.commandType,
        payloadHash: c.payloadHash,
        accountCode: typeof c.accountCode === 'string' ? c.accountCode : '',
        reservedAmountMinor: reserved,
        currencyCode: c.currencyCode,
        status:
          c.status === 'SUBMITTED' || c.status === 'CONFIRMED' || c.status === 'FAILED'
            ? c.status
            : 'PENDING_OFFLINE',
        createdAt: typeof c.createdAt === 'number' ? c.createdAt : 0,
        updatedAt: typeof c.updatedAt === 'number' ? c.updatedAt : 0,
        attempts: typeof c.attempts === 'number' ? Math.max(0, Math.floor(c.attempts)) : 0,
        lastError: typeof c.lastError === 'string' ? c.lastError : null,
        payload: c.payload && typeof c.payload === 'object'
          ? (c.payload as Record<string, string | number | boolean | null>)
          : {},
      });
    }
  }
  return {
    commands,
    lastCursor: typeof obj.lastCursor === 'string' && /^\d+$/.test(obj.lastCursor) ? obj.lastCursor : '0',
  };
}

/** Deterministic FNV-1a 32-bit hex digest for payload idempotency conflict checks. */
export function computePayloadHash(payload: Record<string, unknown>): string {
  const canonicalEntries = Object.keys(payload)
    .sort()
    .map((k) => [k, payload[k] === undefined ? null : payload[k]]);
  const sorted = JSON.stringify(canonicalEntries);
  let hash = 0x811c9dc5;
  for (let i = 0; i < sorted.length; i += 1) {
    hash ^= sorted.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function getPendingReservedMinor(
  outbox: BpeOutboxState,
  accountCode: string,
  currencyCode: CurrencyCode = 'USD'
): MinorUnits {
  let total = 0n;
  for (const cmd of outbox.commands) {
    if (
      (cmd.status === 'PENDING_OFFLINE' || cmd.status === 'SUBMITTED') &&
      cmd.accountCode === accountCode &&
      cmd.currencyCode === currencyCode
    ) {
      total += cmd.reservedAmountMinor;
    }
  }
  return total;
}

export function queueOfflineCommand(params: {
  outbox: BpeOutboxState;
  idempotencyKey: string;
  commandType: string;
  accountCode: string;
  reservedAmountMinor: MinorUnits;
  currencyCode: CurrencyCode;
  availableMinor: MinorUnits;
  payload: Record<string, string | number | boolean | null>;
  nowMs: number;
}): { ok: boolean; duplicate: boolean; outbox: BpeOutboxState; command?: BpeOutboxCommand; reasonCode?: string; message: string } {
  const payloadHash = computePayloadHash(params.payload);
  const existing = params.outbox.commands.find((c) => c.idempotencyKey === params.idempotencyKey);
  if (existing) {
    if (existing.payloadHash !== payloadHash) {
      return {
        ok: false,
        duplicate: false,
        outbox: params.outbox,
        reasonCode: 'IDEMPOTENCY_CONFLICT',
        message: 'Idempotency key already used with different transaction data.',
      };
    }
    return {
      ok: true,
      duplicate: true,
      outbox: params.outbox,
      command: existing,
      message: 'Command is already queued.',
    };
  }

  const alreadyReserved = getPendingReservedMinor(params.outbox, params.accountCode, params.currencyCode);
  const projectedAvailable = params.availableMinor - alreadyReserved;
  if (params.reservedAmountMinor > 0n && projectedAvailable < params.reservedAmountMinor) {
    return {
      ok: false,
      duplicate: false,
      outbox: params.outbox,
      reasonCode: 'OFFLINE_DOUBLE_SPEND_BLOCKED',
      message: 'Insufficient projected balance after pending offline reservations.',
    };
  }

  const keySuffix = computePayloadHash({ k: params.idempotencyKey });
  const cmd: BpeOutboxCommand = {
    commandId: `bpe-cmd-${params.nowMs}-${keySuffix}`,
    idempotencyKey: params.idempotencyKey,
    commandType: params.commandType,
    payloadHash,
    accountCode: params.accountCode,
    reservedAmountMinor: params.reservedAmountMinor < 0n ? 0n : params.reservedAmountMinor,
    currencyCode: params.currencyCode,
    status: 'PENDING_OFFLINE',
    createdAt: params.nowMs,
    updatedAt: params.nowMs,
    attempts: 0,
    lastError: null,
    payload: { ...params.payload },
  };

  return {
    ok: true,
    duplicate: false,
    outbox: {
      ...params.outbox,
      commands: [cmd, ...params.outbox.commands].slice(0, BPE_OUTBOX_MAX_COMMANDS),
    },
    command: cmd,
    message: 'Queued offline as pending until server validation.',
  };
}

/** Flushes queued offline commands via existing Supabase RPCs without blocking gameplay when offline. */
export async function flushBpeOutboxOnline(params: {
  outbox: BpeOutboxState;
  deviceId: string;
  nowMs: number;
}): Promise<{ outbox: BpeOutboxState; flushedCount: number; failedCount: number }> {
  let flushedCount = 0;
  let failedCount = 0;
  const nextCommands: BpeOutboxCommand[] = [];

  for (const cmd of params.outbox.commands) {
    if (cmd.status !== 'PENDING_OFFLINE') {
      nextCommands.push(cmd);
      continue;
    }
    try {
      await enqueueSyncCommand({
        deviceId: params.deviceId,
        commandId: cmd.commandId,
        commandType: cmd.commandType,
        schemaVersion: 1,
        payload: {
          ...cmd.payload,
          idempotencyKey: cmd.idempotencyKey,
          reservedAmountMinor: cmd.reservedAmountMinor.toString(10),
          currencyCode: cmd.currencyCode,
        } as Json,
      });
      flushedCount += 1;
      nextCommands.push({
        ...cmd,
        status: 'SUBMITTED',
        attempts: cmd.attempts + 1,
        updatedAt: params.nowMs,
        lastError: null,
      });
    } catch (error) {
      failedCount += 1;
      nextCommands.push({
        ...cmd,
        status: 'PENDING_OFFLINE',
        attempts: cmd.attempts + 1,
        updatedAt: params.nowMs,
        lastError: error instanceof Error ? error.message : 'Sync deferred',
      });
    }
  }

  let nextCursor = params.outbox.lastCursor;
  try {
    const events = await pullSyncEvents({
      deviceId: params.deviceId,
      afterEventSeq: params.outbox.lastCursor,
      limit: 50,
    });
    if (events && typeof events === 'object' && 'next_cursor' in events) {
      const candidate = String((events as Record<string, unknown>).next_cursor ?? nextCursor);
      if (/^\d+$/.test(candidate) && BigInt(candidate) > BigInt(nextCursor)) {
        await acknowledgeSyncEvents(params.deviceId, candidate);
        nextCursor = candidate;
      }
    }
  } catch {
    // Stay strictly offline-safe; retry next reconnect window with zero penalty.
  }

  return {
    outbox: { commands: nextCommands, lastCursor: nextCursor },
    flushedCount,
    failedCount,
  };
}
