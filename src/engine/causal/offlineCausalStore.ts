/**
 * BEYOND VIGINTILLION — OFFLINE-FIRST CAUSAL OUTBOX STORE
 *
 * Safe, deterministic localStorage persistence for `CausalSyncOutboxState`.
 * Handles restricted storage contexts, quota failures, and corrupted JSON
 * fail-closed without crashing gameplay or dropping active in-memory state.
 */

import {
  CAUSAL_OUTBOX_MAX_ENTRIES,
  CAUSAL_OUTBOX_SCHEMA_VERSION,
  createInitialCausalSyncOutbox,
  type CausalSyncOutboxEntry,
  type CausalSyncOutboxState,
} from './syncOutboxBridge';

export const CAUSAL_OUTBOX_STORAGE_KEY = 'bv_causal_outbox_v1';
export const CAUSAL_DEVICE_ID_KEY = 'bv_causal_device_id_v1';

export interface CausalStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function resolveDefaultStorage(): CausalStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function isValidEntry(value: unknown): value is CausalSyncOutboxEntry {
  if (!value || typeof value !== 'object') return false;
  const e = value as Partial<CausalSyncOutboxEntry>;
  return (
    typeof e.commandId === 'string' &&
    typeof e.actionId === 'string' &&
    typeof e.moduleId === 'string' &&
    typeof e.actorId === 'string' &&
    typeof e.idempotencyKey === 'string' &&
    typeof e.payloadHash === 'string' &&
    typeof e.contextVersion === 'number' &&
    Number.isFinite(e.contextVersion) &&
    typeof e.createdAt === 'number' &&
    Number.isFinite(e.createdAt) &&
    typeof e.updatedAt === 'number' &&
    Number.isFinite(e.updatedAt) &&
    typeof e.attempts === 'number' &&
    Number.isFinite(e.attempts) &&
    (e.status === 'PENDING_OFFLINE' ||
      e.status === 'SUBMITTED' ||
      e.status === 'CONFIRMED' ||
      e.status === 'CONFLICT' ||
      e.status === 'FAILED')
  );
}

export function getOrCreateLocalDeviceId(storage: CausalStorageLike | null = resolveDefaultStorage()): string {
  if (!storage) return 'local-device';
  try {
    const existing = storage.getItem(CAUSAL_DEVICE_ID_KEY);
    if (existing && existing.length >= 6 && existing.length <= 64) {
      return existing;
    }
    const generated = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    storage.setItem(CAUSAL_DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return 'local-device';
  }
}

export function loadCausalSyncOutbox(
  storage: CausalStorageLike | null = resolveDefaultStorage()
): CausalSyncOutboxState {
  const deviceId = getOrCreateLocalDeviceId(storage);
  if (!storage) return createInitialCausalSyncOutbox(deviceId);
  try {
    const raw = storage.getItem(CAUSAL_OUTBOX_STORAGE_KEY);
    if (!raw) return createInitialCausalSyncOutbox(deviceId);
    const parsed = JSON.parse(raw) as Partial<CausalSyncOutboxState>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.schemaVersion !== CAUSAL_OUTBOX_SCHEMA_VERSION ||
      !Array.isArray(parsed.entries)
    ) {
      return createInitialCausalSyncOutbox(deviceId);
    }
    const validEntries = parsed.entries.filter(isValidEntry).slice(-CAUSAL_OUTBOX_MAX_ENTRIES);
    return {
      schemaVersion: CAUSAL_OUTBOX_SCHEMA_VERSION,
      deviceId: typeof parsed.deviceId === 'string' && parsed.deviceId.length > 0 ? parsed.deviceId : deviceId,
      lastCursor: typeof parsed.lastCursor === 'string' ? parsed.lastCursor : '0',
      entries: validEntries,
    };
  } catch {
    return createInitialCausalSyncOutbox(deviceId);
  }
}

export function saveCausalSyncOutbox(
  outbox: CausalSyncOutboxState,
  storage: CausalStorageLike | null = resolveDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    const bounded: CausalSyncOutboxState = {
      ...outbox,
      entries: outbox.entries.slice(-CAUSAL_OUTBOX_MAX_ENTRIES),
    };
    storage.setItem(CAUSAL_OUTBOX_STORAGE_KEY, JSON.stringify(bounded));
    return true;
  } catch {
    return false;
  }
}

export function clearCausalSyncOutbox(
  storage: CausalStorageLike | null = resolveDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.removeItem(CAUSAL_OUTBOX_STORAGE_KEY);
  } catch {
    // Ignore storage removal failures in restricted environments.
  }
}

export function getOutboxSummary(outbox: CausalSyncOutboxState): {
  total: number;
  pendingOffline: number;
  failed: number;
  confirmed: number;
  conflicts: number;
} {
  let pendingOffline = 0;
  let failed = 0;
  let confirmed = 0;
  let conflicts = 0;
  for (const entry of outbox.entries) {
    if (entry.status === 'PENDING_OFFLINE') pendingOffline += 1;
    else if (entry.status === 'FAILED') failed += 1;
    else if (entry.status === 'CONFIRMED') confirmed += 1;
    else if (entry.status === 'CONFLICT') conflicts += 1;
  }
  return {
    total: outbox.entries.length,
    pendingOffline,
    failed,
    confirmed,
    conflicts,
  };
}
