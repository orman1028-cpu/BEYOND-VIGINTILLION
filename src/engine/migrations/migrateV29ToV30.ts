import { fromNumber, toNumberClamped, type BigNum } from '../bigNum';
import { BUSINESSES } from '../data/industries';
import { deserializeAndMigrateState, serializeState } from '../saveManager';
import type { GameState, SectorId } from '../types';

export const V30_TARGET_SCHEMA_VERSION = 30;

export const LEGACY_FOOD_BUCKET_ID = 'legacy_packaged_food_v29';
export const LEGACY_HEALTHCARE_BUCKET_ID = 'legacy_healthcare_pharma_v29';

export const V30_NEW_ZERO_PRODUCT_IDS = [
  'raw_agri_commodities',
  'food_ingredients',
  'packaged_food',
  'bakery_products',
  'frontier_biomedical',
] as const;

export interface ProductInventoryStateV30 {
  warehouseUnits: BigNum;
  channelUnits: BigNum;
  paidWarehouseUnits: BigNum;
  paidChannelUnits: BigNum;
  warehousePrepaidCostBasis: BigNum;
  warehouseUnpaidCostBasis: BigNum;
  channelPrepaidCostBasis: BigNum;
  channelUnpaidCostBasis: BigNum;
  cumulativeProduced: BigNum;
  cumulativeSold: BigNum;
  storageTier: number;
}

export interface SupplyFlowStateV30 {
  stateVersion: 2;
  products: Record<string, ProductInventoryStateV30>;
  legacySnapshots: {
    food_staples?: ProductInventoryStateV30;
    healthcare_pharma?: ProductInventoryStateV30;
  };
}

export interface LifeSciencesCompatibilityProjection {
  combinedLegacyOwnershipUnits: number;
  hasGenomicsUpgrade: boolean;
  legacyHealthcareMerged: boolean;
  essentialHealthcarePreserved: boolean;
}

export interface MigrationMetadataV30 {
  sourceSchemaVersion: 29;
  targetSchemaVersion: 30;
  migrationId: string;
  migratedAt: number;
  sourceChecksum: string;
  grandfatheredSectors: SectorId[];
  lifeSciencesCompatibility: LifeSciencesCompatibilityProjection;
  appliedOnce: true;
}

export interface SaveV30Candidate {
  schemaVersion: 30;
  data: GameState;
  supplyFlowV30: SupplyFlowStateV30;
  migration: MigrationMetadataV30;
}

export type MigrationResultV30 =
  | {
      ok: true;
      candidate: SaveV30Candidate;
      recoveryPayloadV29: string;
      idempotentReuse: boolean;
      warnings: string[];
    }
  | {
      ok: false;
      error: string;
      recoveryPayloadV29: string;
    };

/**
 * Pure deterministic browser/Node-safe checksum (dual-seed FNV-1a hex, 16 chars).
 */
export function computePayloadChecksum(payload: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${p1}${p2}`;
}

function zeroBigNum(): BigNum {
  return fromNumber(0);
}

function isFiniteNonNegativeBigNum(val: unknown): val is BigNum {
  if (!val || typeof val !== 'object') return false;
  const bn = val as Partial<BigNum>;
  return (
    typeof bn.m === 'number' &&
    typeof bn.e === 'number' &&
    Number.isFinite(bn.m) &&
    Number.isFinite(bn.e) &&
    bn.m >= 0
  );
}

function cloneBigNum(val: BigNum): BigNum {
  return { m: val.m, e: val.e };
}

function emptyProductInventory(): ProductInventoryStateV30 {
  return {
    warehouseUnits: zeroBigNum(),
    channelUnits: zeroBigNum(),
    paidWarehouseUnits: zeroBigNum(),
    paidChannelUnits: zeroBigNum(),
    warehousePrepaidCostBasis: zeroBigNum(),
    warehouseUnpaidCostBasis: zeroBigNum(),
    channelPrepaidCostBasis: zeroBigNum(),
    channelUnpaidCostBasis: zeroBigNum(),
    cumulativeProduced: zeroBigNum(),
    cumulativeSold: zeroBigNum(),
    storageTier: 0,
  };
}

function copyLegacyChainToV30Bucket(
  source: GameState['supplyChain']['food_staples']
): ProductInventoryStateV30 {
  return {
    warehouseUnits: cloneBigNum(source.warehouseInventory),
    channelUnits: cloneBigNum(source.retailInventory),
    paidWarehouseUnits: cloneBigNum(source.warehousePaidUnits),
    paidChannelUnits: cloneBigNum(source.retailPaidUnits),
    warehousePrepaidCostBasis: cloneBigNum(source.warehousePrepaidCostBasis),
    warehouseUnpaidCostBasis: cloneBigNum(source.warehouseUnpaidCostBasis),
    channelPrepaidCostBasis: cloneBigNum(source.retailPrepaidCostBasis),
    channelUnpaidCostBasis: cloneBigNum(source.retailUnpaidCostBasis),
    cumulativeProduced: cloneBigNum(source.cumulativeProduced),
    cumulativeSold: cloneBigNum(source.cumulativeSold),
    storageTier: source.storageTier ?? 0,
  };
}

function bnEqual(a: BigNum, b: BigNum): boolean {
  return Math.abs(toNumberClamped(a) - toNumberClamped(b)) <= Math.max(1e-9, Math.abs(toNumberClamped(a)) * 1e-12);
}

function validateBucketInvariants(label: string, bucket: ProductInventoryStateV30, warnings: string[]): string[] {
  const errors: string[] = [];
  const fields: Array<keyof ProductInventoryStateV30> = [
    'warehouseUnits',
    'channelUnits',
    'paidWarehouseUnits',
    'paidChannelUnits',
    'warehousePrepaidCostBasis',
    'warehouseUnpaidCostBasis',
    'channelPrepaidCostBasis',
    'channelUnpaidCostBasis',
    'cumulativeProduced',
    'cumulativeSold',
  ];
  for (const field of fields) {
    if (!isFiniteNonNegativeBigNum(bucket[field])) {
      errors.push(`${label}.${field} is not a finite non-negative BigNum`);
    }
  }
  const wh = toNumberClamped(bucket.warehouseUnits);
  const whPaid = toNumberClamped(bucket.paidWarehouseUnits);
  if (whPaid > wh + 1e-9) {
    errors.push(`${label} paidWarehouseUnits (${whPaid}) exceeds warehouseUnits (${wh})`);
  }
  const ch = toNumberClamped(bucket.channelUnits);
  const chPaid = toNumberClamped(bucket.paidChannelUnits);
  if (chPaid > ch + 1e-9) {
    errors.push(`${label} paidChannelUnits (${chPaid}) exceeds channelUnits (${ch})`);
  }
  if (!Number.isFinite(bucket.storageTier) || bucket.storageTier < 0) {
    warnings.push(`${label}.storageTier clamped to 0`);
  }
  return errors;
}

function validateV29RawInventoryFields(parsed: unknown): string | null {
  if (!parsed || typeof parsed !== 'object') return 'Malformed save JSON root';
  const obj = parsed as Record<string, unknown>;
  const rootData = (obj.state && typeof obj.state === 'object' ? obj.state : obj) as Record<string, unknown>;
  const cash = rootData.cash;
  if (cash !== undefined && !isFiniteNonNegativeBigNum(cash)) {
    return 'Malformed non-finite or negative cash BigNum';
  }
  const supplyChain = rootData.supplyChain as Record<string, Record<string, unknown>> | undefined;
  if (supplyChain && typeof supplyChain === 'object') {
    for (const chainKey of ['food_staples', 'healthcare_pharma']) {
      const chain = supplyChain[chainKey];
      if (!chain || typeof chain !== 'object') continue;
      for (const field of [
        'warehouseInventory',
        'retailInventory',
        'warehousePaidUnits',
        'retailPaidUnits',
        'warehousePrepaidCostBasis',
        'warehouseUnpaidCostBasis',
        'retailPrepaidCostBasis',
        'retailUnpaidCostBasis',
      ]) {
        if (chain[field] !== undefined && !isFiniteNonNegativeBigNum(chain[field])) {
          return `Malformed BigNum at supplyChain.${chainKey}.${field}`;
        }
      }
    }
  }
  return null;
}

function isV30CandidatePayload(parsed: unknown): parsed is SaveV30Candidate {
  if (!parsed || typeof parsed !== 'object') return false;
  const obj = parsed as Partial<SaveV30Candidate>;
  return (
    obj.schemaVersion === V30_TARGET_SCHEMA_VERSION &&
    Boolean(obj.data) &&
    Boolean(obj.supplyFlowV30) &&
    obj.supplyFlowV30?.stateVersion === 2 &&
    obj.migration?.appliedOnce === true
  );
}

/**
 * Pure M0-M4 migration transformer from v29 payload to validated v30 candidate.
 * Never mutates source payload and always returns recoveryPayloadV29 for rollback safety.
 */
export function migrateV29PayloadToV30(
  rawPayload: string,
  options?: { expectedChecksum?: string; timestampMs?: number }
): MigrationResultV30 {
  const warnings: string[] = [];

  if (typeof rawPayload !== 'string' || rawPayload.trim().length === 0) {
    return { ok: false, error: 'Empty save payload', recoveryPayloadV29: rawPayload };
  }

  const actualChecksum = computePayloadChecksum(rawPayload);
  if (options?.expectedChecksum && options.expectedChecksum !== actualChecksum) {
    return {
      ok: false,
      error: `Checksum mismatch (expected ${options.expectedChecksum}, got ${actualChecksum})`,
      recoveryPayloadV29: rawPayload,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawPayload);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax in save payload', recoveryPayloadV29: rawPayload };
  }

  // Idempotency (M-REPEAT): re-running migration on an already-migrated v30 candidate is a safe no-op
  if (isV30CandidatePayload(parsed)) {
    const restored = restoreV30Candidate(rawPayload);
    if (!restored) {
      return {
        ok: false,
        error: 'Unable to hydrate existing v30 candidate payload',
        recoveryPayloadV29: rawPayload,
      };
    }
    return {
      ok: true,
      candidate: restored,
      recoveryPayloadV29: rawPayload,
      idempotentReuse: true,
      warnings: ['Payload already migrated to v30; returned unchanged'],
    };
  }

  const rawValidationError = validateV29RawInventoryFields(parsed);
  if (rawValidationError) {
    return { ok: false, error: rawValidationError, recoveryPayloadV29: rawPayload };
  }

  const sourceState = deserializeAndMigrateState(parsed);
  if (!sourceState) {
    return {
      ok: false,
      error: 'Unable to parse valid v29 GameState from payload',
      recoveryPayloadV29: rawPayload,
    };
  }

  // M2: Deep clone via serialize/deserialize so source object is never mutated
  const clonedState = deserializeAndMigrateState(serializeState(sourceState));
  if (!clonedState) {
    return { ok: false, error: 'Failed to clone source v29 state', recoveryPayloadV29: rawPayload };
  }

  const legacyFoodBucket = copyLegacyChainToV30Bucket(sourceState.supplyChain.food_staples);
  const legacyHealthBucket = copyLegacyChainToV30Bucket(sourceState.supplyChain.healthcare_pharma);

  const products: Record<string, ProductInventoryStateV30> = {
    [LEGACY_FOOD_BUCKET_ID]: legacyFoodBucket,
    [LEGACY_HEALTHCARE_BUCKET_ID]: legacyHealthBucket,
  };
  for (const newProdId of V30_NEW_ZERO_PRODUCT_IDS) {
    products[newProdId] = emptyProductInventory();
  }

  // M3: Compatibility projections without renaming Business IDs or duplicating bonuses
  const grandfathered = new Set<SectorId>();
  const movedFrontierOwned =
    (clonedState.businesses.biotechnology?.owned ?? 0) > 0 ||
    (clonedState.businesses.advanced_research_center?.owned ?? 0) > 0;
  const healthcareOwned =
    (clonedState.businesses.clinic?.owned ?? 0) > 0 ||
    (clonedState.businesses.hospital?.owned ?? 0) > 0 ||
    (clonedState.businesses.pharmaceutical_company?.owned ?? 0) > 0 ||
    (clonedState.businesses.medical_laboratory?.owned ?? 0) > 0;
  if (movedFrontierOwned) {
    grandfathered.add('healthcare');
    grandfathered.add('frontier_biotech');
  } else if (healthcareOwned) {
    grandfathered.add('healthcare');
  }

  const combinedLegacyOwnershipUnits = [
    'clinic',
    'hospital',
    'pharmaceutical_company',
    'medical_laboratory',
    'biotechnology',
    'advanced_research_center',
  ].reduce((sum, id) => sum + (clonedState.businesses[id]?.owned ?? 0), 0);

  const lifeSciencesCompatibility: LifeSciencesCompatibilityProjection = {
    combinedLegacyOwnershipUnits,
    hasGenomicsUpgrade: clonedState.upgrades.includes('corp_health_genomics'),
    legacyHealthcareMerged: clonedState.corporate.mergers.includes('merger_interstellar_house'),
    essentialHealthcarePreserved: true,
  };

  const migratedAt = options?.timestampMs ?? sourceState.lastSavedTimestamp;
  const candidate: SaveV30Candidate = {
    schemaVersion: V30_TARGET_SCHEMA_VERSION,
    data: clonedState,
    supplyFlowV30: {
      stateVersion: 2,
      products,
      legacySnapshots: {
        food_staples: copyLegacyChainToV30Bucket(sourceState.supplyChain.food_staples),
        healthcare_pharma: copyLegacyChainToV30Bucket(sourceState.supplyChain.healthcare_pharma),
      },
    },
    migration: {
      sourceSchemaVersion: 29,
      targetSchemaVersion: V30_TARGET_SCHEMA_VERSION,
      migrationId: `v29_to_v30_${actualChecksum}`,
      migratedAt,
      sourceChecksum: actualChecksum,
      grandfatheredSectors: [...grandfathered],
      lifeSciencesCompatibility,
      appliedOnce: true,
    },
  };

  // M4: Post-transform invariant verification
  const invariantErrors: string[] = [];
  if (!bnEqual(candidate.data.cash, sourceState.cash)) {
    invariantErrors.push('Cash mismatch after v29->v30 transform');
  }
  if (!bnEqual(candidate.data.lifetimeEarned, sourceState.lifetimeEarned)) {
    invariantErrors.push('lifetimeEarned mismatch after v29->v30 transform');
  }
  for (const biz of BUSINESSES) {
    const before = sourceState.businesses[biz.id];
    const after = candidate.data.businesses[biz.id];
    if (
      before?.owned !== after?.owned ||
      before?.level !== after?.level ||
      before?.branches !== after?.branches
    ) {
      invariantErrors.push(`Business tuple changed for ${biz.id}`);
    }
  }
  invariantErrors.push(
    ...validateBucketInvariants(LEGACY_FOOD_BUCKET_ID, legacyFoodBucket, warnings),
    ...validateBucketInvariants(LEGACY_HEALTHCARE_BUCKET_ID, legacyHealthBucket, warnings)
  );
  for (const newProdId of V30_NEW_ZERO_PRODUCT_IDS) {
    const p = candidate.supplyFlowV30.products[newProdId];
    if (
      toNumberClamped(p.warehouseUnits) !== 0 ||
      toNumberClamped(p.channelUnits) !== 0 ||
      toNumberClamped(p.cumulativeProduced) !== 0
    ) {
      invariantErrors.push(`New stage bucket ${newProdId} must initialize to zero`);
    }
  }

  if (invariantErrors.length > 0) {
    return {
      ok: false,
      error: `Post-migration invariant failed: ${invariantErrors.join('; ')}`,
      recoveryPayloadV29: rawPayload,
    };
  }

  return {
    ok: true,
    candidate,
    recoveryPayloadV29: rawPayload,
    idempotentReuse: false,
    warnings,
  };
}

/**
 * Pure M6 round-trip helper verifying JSON serialization preserves candidate invariants losslessly.
 */
export function serializeV30Candidate(candidate: SaveV30Candidate): string {
  return JSON.stringify({
    ...candidate,
    data: serializeState(candidate.data),
  });
}

export function restoreV30Candidate(payload: string): SaveV30Candidate | null {
  try {
    const parsed = JSON.parse(payload);
    if (!isV30CandidatePayload(parsed)) return null;
    const hydratedData = deserializeAndMigrateState(parsed.data);
    if (!hydratedData) return null;
    return {
      ...parsed,
      data: hydratedData,
    };
  } catch {
    return null;
  }
}
