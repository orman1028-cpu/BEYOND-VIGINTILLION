/**
 * BEYOND VIGINTILLION — OFFLINE-FIRST CAUSAL OUTBOX STORE (LEGACY ADAPTER + v2 MIGRATION)
 *
 * Durable primary persistence lives in IndexedDB (`bv_unified_leaderboard_v1` v3 `domain_outbox`).
 * This module preserves full backward-compatible reading & non-destructive migration from legacy
 * localStorage (`bv_causal_outbox_v1`) and guarantees valid RFC-4122 UUID device IDs.
 */

import {
  CAUSAL_OUTBOX_LEGACY_SCHEMA_VERSION,
  CAUSAL_OUTBOX_MAX_ENTRIES,
  CAUSAL_OUTBOX_SCHEMA_VERSION,
  CAUSAL_UUID_RE,
  createInitialCausalSyncOutbox,
  deterministicUuidV4FromSeed,
  generateCausalUuidV4,
  isValidCausalUuid,
  migrateLegacyCausalEntry,
  validateCausalOutboxEntry,
  type CausalSyncOutboxEntry,
  type CausalSyncOutboxState,
} from './syncOutboxBridge';

export const CAUSAL_OUTBOX_STORAGE_KEY = 'bv_causal_outbox_v1';
export const CAUSAL_OUTBOX_MIGRATED_FLAG_KEY = 'bv_causal_outbox_v2_migrated';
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

export function getOrCreateLocalDeviceId(
  storage: CausalStorageLike | null = resolveDefaultStorage()
): string {
  if (!storage) return generateCausalUuidV4();
  try {
    const existing = storage.getItem(CAUSAL_DEVICE_ID_KEY);
    const trimmedExisting = typeof existing === 'string' ? existing.trim() : '';
    if (CAUSAL_UUID_RE.test(trimmedExisting)) {
      return trimmedExisting.toLowerCase();
    }
    const upgraded =
      trimmedExisting.length > 0
        ? deterministicUuidV4FromSeed(`device:${trimmedExisting}`)
        : generateCausalUuidV4();
    storage.setItem(CAUSAL_DEVICE_ID_KEY, upgraded);
    return upgraded;
  } catch {
    return generateCausalUuidV4();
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
      (parsed.schemaVersion !== CAUSAL_OUTBOX_SCHEMA_VERSION &&
        parsed.schemaVersion !== CAUSAL_OUTBOX_LEGACY_SCHEMA_VERSION) ||
      !Array.isArray(parsed.entries)
    ) {
      return createInitialCausalSyncOutbox(deviceId);
    }

    const migratedEntries: CausalSyncOutboxEntry[] = [];
    for (const item of parsed.entries) {
      const entry =
        parsed.schemaVersion === CAUSAL_OUTBOX_SCHEMA_VERSION
          ? validateCausalOutboxEntry(item) ?? migrateLegacyCausalEntry(item)
          : migrateLegacyCausalEntry(item);
      if (entry) {
        migratedEntries.push(entry);
      }
    }

    const resolvedDeviceId = isValidCausalUuid(parsed.deviceId)
      ? parsed.deviceId.trim().toLowerCase()
      : deviceId;

    return {
      schemaVersion: CAUSAL_OUTBOX_SCHEMA_VERSION,
      deviceId: resolvedDeviceId,
      lastCursor: typeof parsed.lastCursor === 'string' ? parsed.lastCursor : '0',
      entries: migratedEntries.slice(-CAUSAL_OUTBOX_MAX_ENTRIES),
    };
  } catch {
    return createInitialCausalSyncOutbox(deviceId);
  }
}

/**
 * Reads any legacy localStorage causal outbox entries for one-time non-destructive migration
 * into durable IndexedDB (`domain_outbox`). Never deletes legacy data here — caller must call
 * `markLegacyCausalOutboxMigrated()` ONLY after IndexedDB transaction commits successfully.
 */
export function readLegacyCausalOutboxForMigration(
  storage: CausalStorageLike | null = resolveDefaultStorage()
): { hasLegacyData: boolean; alreadyMigrated: boolean; entries: CausalSyncOutboxEntry[] } {
  if (!storage) return { hasLegacyData: false, alreadyMigrated: false, entries: [] };
  try {
    const alreadyMigrated = storage.getItem(CAUSAL_OUTBOX_MIGRATED_FLAG_KEY) === '1';
    const raw = storage.getItem(CAUSAL_OUTBOX_STORAGE_KEY);
    if (!raw) return { hasLegacyData: false, alreadyMigrated, entries: [] };
    const loaded = loadCausalSyncOutbox(storage);
    return {
      hasLegacyData: loaded.entries.length > 0,
      alreadyMigrated,
      entries: loaded.entries,
    };
  } catch {
    return { hasLegacyData: false, alreadyMigrated: false, entries: [] };
  }
}

export function markLegacyCausalOutboxMigrated(
  storage: CausalStorageLike | null = resolveDefaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(CAUSAL_OUTBOX_MIGRATED_FLAG_KEY, '1');
  } catch {
    // Non-fatal; migration is strictly idempotent by idempotencyKey/commandId.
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
      schemaVersion: CAUSAL_OUTBOX_SCHEMA_VERSION,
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
  submitted: number;
  failed: number;
  confirmed: number;
  conflicts: number;
  anonymous: number;
} {
  let pendingOffline = 0;
  let submitted = 0;
  let failed = 0;
  let confirmed = 0;
  let conflicts = 0;
  let anonymous = 0;
  for (const entry of outbox.entries) {
    if (entry.ownerUserId === null && entry.status !== 'CONFIRMED') {
      anonymous += 1;
    }
    if (entry.status === 'PENDING_OFFLINE') pendingOffline += 1;
    else if (entry.status === 'SUBMITTED') submitted += 1;
    else if (entry.status === 'FAILED') failed += 1;
    else if (entry.status === 'CONFIRMED') confirmed += 1;
    else if (entry.status === 'CONFLICT') conflicts += 1;
  }
  return {
    total: outbox.entries.length,
    pendingOffline,
    submitted,
    failed,
    confirmed,
    conflicts,
    anonymous,
  };
}
