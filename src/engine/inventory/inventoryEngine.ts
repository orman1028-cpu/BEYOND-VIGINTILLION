/**
 * BEYOND VIGINTILLION — UNIVERSAL INVENTORY & PHYSICAL LEDGER ENGINE
 *
 * Deterministic physical resource management with:
 *   - Multi-location & multi-actor ownership tracking
 *   - Batch/lot tracking, quality score, condition grades, & expiration quarantine
 *   - FEFO / FIFO picking
 *   - Stock reservation lifecycle (reserve -> commit / release)
 *   - In-transit custody tracking (dispatch -> transit -> receipt / loss)
 *   - Production batch transformation (inputs -> WIP / finished goods)
 *   - Separate Fixed Assets Register (whole-USD depreciation)
 *   - Replenishment policies & alerts
 *   - Double-entry physical ledger + immutable audit trail + strict conservation verification
 */

import { RESEARCH_MATERIALS } from '../data/research';
import { SUPPLY_CHAINS } from '../data/supplyChain';
import { toNumberClamped } from '../bigNum';
import type { GameState } from '../types';
import {
  convertUnitQuantity,
  getUniversalItemDef,
  INVENTORY_CATALOGUE_VERSION,
  normalizePhysicalQty,
  UNIVERSAL_ITEM_MAP,
} from './catalogue';
import type {
  FixedAssetRecord,
  InTransitShipment,
  InventoryAssetClass,
  InventoryAuditEntry,
  InventoryLedgerEntry,
  InventoryLot,
  InventoryMovementType,
  InventoryOriginType,
  InventoryOwnerType,
  InventoryValuationSummary,
  LotConditionGrade,
  ProductionTransformRequest,
  ReplenishmentAlert,
  ReplenishmentPolicy,
  StockReservation,
  StorageLocation,
  StorageLocationType,
  UnitOfMeasure,
  UniversalInventoryState,
} from './types';

export const MAX_INVENTORY_LEDGER_ENTRIES = 500;
export const MAX_INVENTORY_AUDIT_ENTRIES = 400;
export const MAX_PROCESSED_INVENTORY_KEYS = 600;
export const MAX_SHIPMENT_HISTORY = 250;
export const MAX_RESERVATION_HISTORY = 250;

const DAY_MS = 86_400_000;

export const CANONICAL_LOCATIONS = {
  PLAYER_LOCKER: 'loc:player:locker',
  HOUSEHOLD_PANTRY: 'loc:household:pantry',
  NPC_HARBOR_GROCER: 'loc:npc:harbor_grocer',
  RESTAURANT_KITCHEN: 'loc:restaurant:kitchen',
  FACTORY_FLOOR: 'loc:factory:floor',
  DISTRIBUTOR_HUB: 'loc:distributor:hub',
  RETAILER_STOREFRONT: 'loc:retailer:storefront',
  CONSTRUCTION_SITE: 'loc:construction:site_alpha',
  GOVERNMENT_DEPOT: 'loc:government:strategic_depot',
  CORP_WAREHOUSE: 'loc:corp:warehouse',
  RESEARCH_VAULT: 'loc:corp:research_vault',
  TRANSIT_CARRIER: 'loc:transit:carrier_pool',
} as const;

export interface InventoryActionOutcome<T = Record<string, unknown>> {
  ok: boolean;
  duplicate?: boolean;
  code: string;
  message: string;
  state: UniversalInventoryState;
  data?: T;
}

function stableHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function buildDefaultLocations(nowMs: number): Record<string, StorageLocation> {
  const ts = Math.max(0, Math.floor(nowMs));
  const specs: StorageLocation[] = [
    {
      locationId: CANONICAL_LOCATIONS.PLAYER_LOCKER,
      ownerId: 'player:primary',
      ownerType: 'PLAYER',
      label: 'Player Personal Storage Vault',
      locationType: 'PERSONAL_LOCKER',
      capacitySlots: 1_000,
      coldStorage: true,
      securityLevel: 90,
      active: true,
      createdAt: ts,
    },
    {
      locationId: CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY,
      ownerId: 'households:metro_collective',
      ownerType: 'HOUSEHOLD',
      label: 'Civilian Household Provision Depots',
      locationType: 'HOUSEHOLD_PANTRY',
      capacitySlots: 10_000,
      coldStorage: true,
      securityLevel: 70,
      active: true,
      createdAt: ts,
    },
    {
      locationId: CANONICAL_LOCATIONS.NPC_HARBOR_GROCER,
      ownerId: 'ent-harbor-grocer',
      ownerType: 'NPC',
      label: 'Harbor Grocer Co. Storeroom',
      locationType: 'RETAIL_SHELF',
      capacitySlots: 6_000,
      coldStorage: true,
      securityLevel: 75,
      active: true,
      createdAt: ts,
    },
    {
      locationId: CANONICAL_LOCATIONS.RESTAURANT_KITCHEN,
      ownerId: 'corp:restaurant_ops',
      ownerType: 'RESTAURANT',
      label: 'Commercial Restaurant Cold Kitchen',
      locationType: 'RESTAURANT_KITCHEN',
      capacitySlots: 4_000,
      coldStorage: true,
      securityLevel: 78,
      active: true,
      createdAt: ts,
    },
    {
      locationId: CANONICAL_LOCATIONS.FACTORY_FLOOR,
      ownerId: 'corp:manufacturing_ops',
      ownerType: 'FACTORY',
      label: 'Industrial Manufacturing Floor & Silos',
      locationType: 'FACTORY_FLOOR',
      capacitySlots: 25_000,
      coldStorage: false,
      securityLevel: 82,
      active: true,
      createdAt: ts,
    },
    {
      locationId: CANONICAL_LOCATIONS.DISTRIBUTOR_HUB,
      ownerId: 'corp:distribution_hub',
      ownerType: 'DISTRIBUTOR',
      label: 'Regional Cold-Chain Distribution Hub',
      locationType: 'DISTRIBUTION_HUB',
      capacitySlots: 30_000,
      coldStorage: true,
      securityLevel: 84,
      active: true,
      createdAt: ts,
    },
    {
      locationId: CANONICAL_LOCATIONS.RETAILER_STOREFRONT,
      ownerId: 'corp:retail_ops',
      ownerType: 'RETAILER',
      label: 'Retail Storefront Stockroom & Shelves',
      locationType: 'RETAIL_SHELF',
      capacitySlots: 15_000,
      coldStorage: true,
      securityLevel: 76,
      active: true,
      createdAt: ts,
    },
    {
      locationId: CANONICAL_LOCATIONS.CONSTRUCTION_SITE,
      ownerId: 'corp:construction_ops',
      ownerType: 'CONSTRUCTION',
      label: 'Active Construction Material Yard',
      locationType: 'CONSTRUCTION_SITE',
      capacitySlots: 40_000,
      coldStorage: false,
      securityLevel: 74,
      active: true,
      createdAt: ts,
    },
    {
      locationId: CANONICAL_LOCATIONS.GOVERNMENT_DEPOT,
      ownerId: 'gov:civil_reserves',
      ownerType: 'GOVERNMENT',
      label: 'Government Strategic Reserve Depot',
      locationType: 'GOVERNMENT_DEPOT',
      capacitySlots: 100_000,
      coldStorage: true,
      securityLevel: 98,
      active: true,
      createdAt: ts,
    },
    {
      locationId: CANONICAL_LOCATIONS.CORP_WAREHOUSE,
      ownerId: 'player-parent-entity',
      ownerType: 'CORPORATE_ENTITY',
      label: 'Corporate Central Supply Warehouse',
      locationType: 'WAREHOUSE',
      capacitySlots: 100_000,
      coldStorage: true,
      securityLevel: 88,
      active: true,
      createdAt: ts,
    },
    {
      locationId: CANONICAL_LOCATIONS.RESEARCH_VAULT,
      ownerId: 'player-parent-entity',
      ownerType: 'CORPORATE_ENTITY',
      label: 'R&D High-Purity Materials Vault',
      locationType: 'RESEARCH_VAULT',
      capacitySlots: 25_000,
      coldStorage: true,
      securityLevel: 95,
      active: true,
      createdAt: ts,
    },
    {
      locationId: CANONICAL_LOCATIONS.TRANSIT_CARRIER,
      ownerId: 'logistics:carrier_custody',
      ownerType: 'IN_TRANSIT',
      label: 'Active Carrier In-Transit Custody',
      locationType: 'IN_TRANSIT_CARRIER',
      capacitySlots: 250_000,
      coldStorage: true,
      securityLevel: 80,
      active: true,
      createdAt: ts,
    },
  ];
  return Object.fromEntries(specs.map((loc) => [loc.locationId, loc]));
}

export function createInitialUniversalInventoryState(nowMs = Date.now()): UniversalInventoryState {
  const ts = Math.max(0, Math.floor(nowMs));
  return {
    version: 1,
    catalogueVersion: INVENTORY_CATALOGUE_VERSION,
    nextSequence: 1,
    locations: buildDefaultLocations(ts),
    lots: {},
    reservations: {},
    shipments: {},
    replenishmentPolicies: {},
    fixedAssets: {},
    ledger: [],
    auditTrail: [],
    processedIdempotencyKeys: {},
    totalCumulativeReceivedUnits: 0,
    totalCumulativeConsumedUnits: 0,
    totalCumulativeSpoiledUnits: 0,
    lastEvaluatedAt: ts,
    lastDepreciatedDay: Math.floor(ts / DAY_MS),
  };
}

function cloneInventoryState(inv: UniversalInventoryState): UniversalInventoryState {
  return {
    ...inv,
    locations: { ...inv.locations },
    lots: Object.fromEntries(
      Object.entries(inv.lots).map(([k, v]) => [k, { ...v }])
    ),
    reservations: Object.fromEntries(
      Object.entries(inv.reservations).map(([k, v]) => [k, { ...v }])
    ),
    shipments: Object.fromEntries(
      Object.entries(inv.shipments).map(([k, v]) => [k, { ...v }])
    ),
    replenishmentPolicies: Object.fromEntries(
      Object.entries(inv.replenishmentPolicies).map(([k, v]) => [k, { ...v }])
    ),
    fixedAssets: Object.fromEntries(
      Object.entries(inv.fixedAssets).map(([k, v]) => [k, { ...v }])
    ),
    ledger: [...inv.ledger],
    auditTrail: [...inv.auditTrail],
    processedIdempotencyKeys: { ...inv.processedIdempotencyKeys },
  };
}

export function deriveLotCondition(qualityScore: number, expiresAt: number | null, nowMs: number): LotConditionGrade {
  if (expiresAt !== null && nowMs >= expiresAt) return 'EXPIRED';
  if (qualityScore >= 85) return 'OPTIMAL';
  if (qualityScore >= 60) return 'GOOD';
  if (qualityScore >= 30) return 'DEGRADED';
  return 'DAMAGED';
}

export function getLocationUsedSlots(inv: UniversalInventoryState, locationId: string): number {
  let used = 0;
  for (const lot of Object.values(inv.lots)) {
    if (lot.locationId !== locationId || lot.quantity <= 0) continue;
    const def = getUniversalItemDef(lot.itemId);
    const slotFactor = def?.unitStorageSlots ?? 1;
    used += lot.quantity * slotFactor;
  }
  return normalizePhysicalQty(used);
}

export function getLocationStockSummary(
  inv: UniversalInventoryState,
  locationId: string,
  itemId?: string
): {
  onHand: number;
  reserved: number;
  quarantined: number;
  available: number;
} {
  let onHand = 0;
  let reserved = 0;
  let quarantined = 0;
  let available = 0;
  for (const lot of Object.values(inv.lots)) {
    if (lot.locationId !== locationId) continue;
    if (itemId && lot.itemId !== itemId) continue;
    onHand += lot.quantity;
    reserved += lot.reservedQuantity;
    if (lot.quarantined || lot.condition === 'EXPIRED' || lot.condition === 'DAMAGED') {
      quarantined += lot.quantity;
    } else {
      available += Math.max(0, lot.quantity - lot.reservedQuantity);
    }
  }
  return {
    onHand: normalizePhysicalQty(onHand),
    reserved: normalizePhysicalQty(reserved),
    quarantined: normalizePhysicalQty(quarantined),
    available: normalizePhysicalQty(available),
  };
}

function recordAudit(
  inv: UniversalInventoryState,
  entry: Omit<InventoryAuditEntry, 'auditId'>
): void {
  const seq = inv.nextSequence;
  inv.nextSequence += 1;
  inv.auditTrail.push({
    ...entry,
    auditId: `iaud-${seq}-${stableHash(`${entry.idempotencyKey}:${entry.code}`)}`,
  });
  if (inv.auditTrail.length > MAX_INVENTORY_AUDIT_ENTRIES) {
    inv.auditTrail = inv.auditTrail.slice(-MAX_INVENTORY_AUDIT_ENTRIES);
  }
}

function recordLedger(
  inv: UniversalInventoryState,
  entry: Omit<InventoryLedgerEntry, 'entryId' | 'sequence'>
): InventoryLedgerEntry {
  const seq = inv.nextSequence;
  inv.nextSequence += 1;
  const full: InventoryLedgerEntry = {
    ...entry,
    entryId: `iled-${seq}-${stableHash(`${entry.idempotencyKey}:${entry.lotId}:${seq}`)}`,
    sequence: seq,
  };
  inv.ledger.push(full);
  if (inv.ledger.length > MAX_INVENTORY_LEDGER_ENTRIES) {
    inv.ledger = inv.ledger.slice(-MAX_INVENTORY_LEDGER_ENTRIES);
  }
  return full;
}

function markIdempotencyKey(inv: UniversalInventoryState, key: string, ref: string): void {
  inv.processedIdempotencyKeys[key] = ref;
  const keys = Object.keys(inv.processedIdempotencyKeys);
  if (keys.length > MAX_PROCESSED_INVENTORY_KEYS) {
    const trimmed: Record<string, string> = {};
    for (const k of keys.slice(-MAX_PROCESSED_INVENTORY_KEYS)) {
      trimmed[k] = inv.processedIdempotencyKeys[k];
    }
    inv.processedIdempotencyKeys = trimmed;
  }
}

function failOutcome<T = Record<string, unknown>>(
  inv: UniversalInventoryState,
  params: {
    action: string;
    actorId: string;
    code: string;
    message: string;
    correlationId: string;
    idempotencyKey: string;
    timestamp: number;
    itemId?: string;
    locationId?: string;
    quantity?: number;
  }
): InventoryActionOutcome<T> {
  const next = cloneInventoryState(inv);
  recordAudit(next, {
    timestamp: Math.floor(params.timestamp),
    action: params.action,
    actorId: params.actorId,
    ok: false,
    code: params.code,
    message: params.message,
    correlationId: params.correlationId,
    idempotencyKey: params.idempotencyKey,
    itemId: params.itemId,
    locationId: params.locationId,
    quantity: params.quantity,
  });
  return {
    ok: false,
    code: params.code,
    message: params.message,
    state: next,
  };
}

export function registerStorageLocation(
  inv: UniversalInventoryState,
  input: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    locationId: string;
    ownerId: string;
    ownerType: InventoryOwnerType;
    label: string;
    locationType: StorageLocationType;
    capacitySlots: number;
    coldStorage?: boolean;
    securityLevel?: number;
    timestamp: number;
  }
): InventoryActionOutcome<StorageLocation> {
  if (inv.processedIdempotencyKeys[input.idempotencyKey]) {
    return {
      ok: true,
      duplicate: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Storage location registration already processed.',
      state: inv,
      data: inv.locations[input.locationId],
    };
  }
  if (!Number.isFinite(input.capacitySlots) || input.capacitySlots <= 0) {
    return failOutcome(inv, {
      action: 'register_location',
      actorId: input.actorId,
      code: 'INVALID_CAPACITY',
      message: 'Storage capacity must be a positive number.',
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      locationId: input.locationId,
    });
  }

  const next = cloneInventoryState(inv);
  const existing = next.locations[input.locationId];
  const loc: StorageLocation = {
    locationId: input.locationId,
    ownerId: input.ownerId,
    ownerType: input.ownerType,
    label: input.label,
    locationType: input.locationType,
    capacitySlots: Math.floor(input.capacitySlots),
    coldStorage: input.coldStorage ?? existing?.coldStorage ?? false,
    securityLevel: Math.max(0, Math.min(100, Math.round(input.securityLevel ?? existing?.securityLevel ?? 75))),
    active: true,
    createdAt: existing?.createdAt ?? Math.floor(input.timestamp),
  };
  next.locations[input.locationId] = loc;
  markIdempotencyKey(next, input.idempotencyKey, loc.locationId);
  recordAudit(next, {
    timestamp: Math.floor(input.timestamp),
    action: 'register_location',
    actorId: input.actorId,
    ok: true,
    code: 'LOCATION_REGISTERED',
    message: `Registered storage location ${loc.label}.`,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    locationId: loc.locationId,
  });

  return { ok: true, code: 'LOCATION_REGISTERED', message: `Registered ${loc.label}.`, state: next, data: loc };
}

/**
 * Receives authorized physical stock into a storage location (never for FIXED_ASSET class).
 */
export function receiveAuthorizedStock(
  inv: UniversalInventoryState,
  input: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    itemId: string;
    locationId: string;
    quantity: number;
    unit?: UnitOfMeasure;
    unitCostUsd?: number;
    qualityScore?: number;
    batchCode?: string;
    originType: InventoryOriginType;
    originReference: string;
    timestamp: number;
    expiresAt?: number | null;
    causalOrigin?: string;
  }
): InventoryActionOutcome<InventoryLot> {
  if (inv.processedIdempotencyKeys[input.idempotencyKey]) {
    const existingLot = Object.values(inv.lots).find((l) => l.lotId === inv.processedIdempotencyKeys[input.idempotencyKey]);
    return {
      ok: true,
      duplicate: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Stock receipt already recorded.',
      state: inv,
      data: existingLot,
    };
  }

  const def = getUniversalItemDef(input.itemId);
  if (!def) {
    return failOutcome(inv, {
      action: 'receive_stock',
      actorId: input.actorId,
      code: 'UNKNOWN_ITEM',
      message: `Unknown catalogue item '${input.itemId}'.`,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: input.itemId,
      locationId: input.locationId,
    });
  }
  if (def.assetClass === 'FIXED_ASSET') {
    return failOutcome(inv, {
      action: 'receive_stock',
      actorId: input.actorId,
      code: 'FIXED_ASSET_MUST_BE_CAPITALIZED',
      message: `Fixed asset '${def.name}' must be registered via registerFixedAsset, not consumable inventory lots.`,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: input.itemId,
      locationId: input.locationId,
    });
  }

  const location = inv.locations[input.locationId];
  if (!location || !location.active) {
    return failOutcome(inv, {
      action: 'receive_stock',
      actorId: input.actorId,
      code: 'INVALID_LOCATION',
      message: `Target location '${input.locationId}' does not exist or is inactive.`,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: input.itemId,
      locationId: input.locationId,
    });
  }

  const conv = convertUnitQuantity(input.quantity, input.unit ?? def.baseUnit, def.baseUnit);
  if (!conv.ok || conv.quantity <= 0) {
    return failOutcome(inv, {
      action: 'receive_stock',
      actorId: input.actorId,
      code: 'INVALID_QUANTITY_OR_UNIT',
      message: conv.ok ? 'Received quantity must be positive.' : conv.reason,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: input.itemId,
      locationId: input.locationId,
      quantity: input.quantity,
    });
  }

  const qty = conv.quantity;
  const requiredSlots = normalizePhysicalQty(qty * def.unitStorageSlots);
  const usedSlots = getLocationUsedSlots(inv, location.locationId);
  if (usedSlots + requiredSlots > location.capacitySlots + 1e-6) {
    return failOutcome(inv, {
      action: 'receive_stock',
      actorId: input.actorId,
      code: 'STORAGE_CAPACITY_EXCEEDED',
      message: `Location '${location.label}' lacks capacity (${usedSlots + requiredSlots} > ${location.capacitySlots} slots).`,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: input.itemId,
      locationId: input.locationId,
      quantity: qty,
    });
  }

  const ts = Math.max(0, Math.floor(input.timestamp));
  const unitCostUsd = Math.max(0, Math.round(input.unitCostUsd ?? def.referenceUnitCostUsd));
  const qualityScore = Math.max(0, Math.min(100, Math.round(input.qualityScore ?? 100)));
  const expiresAt =
    input.expiresAt !== undefined
      ? input.expiresAt
      : def.perishable && def.defaultShelfLifeMs
        ? ts + def.defaultShelfLifeMs * (location.coldStorage ? 1.5 : 1)
        : null;
  const condition = deriveLotCondition(qualityScore, expiresAt, ts);
  const quarantined = condition === 'EXPIRED' || condition === 'DAMAGED';

  const next = cloneInventoryState(inv);
  const seq = next.nextSequence;
  const lotId = `lot-${seq}-${stableHash(`${input.itemId}:${location.locationId}:${input.idempotencyKey}`)}`;
  const batchCode = input.batchCode?.trim() || `B-${ts.toString(36).toUpperCase()}-${seq}`;

  const lot: InventoryLot = {
    lotId,
    itemId: def.itemId,
    locationId: location.locationId,
    ownerId: location.ownerId,
    ownerType: location.ownerType,
    assetClass: def.assetClass,
    batchCode,
    quantity: qty,
    reservedQuantity: 0,
    unitCostUsd,
    qualityScore,
    condition,
    originType: input.originType,
    originReference: input.originReference,
    manufacturedAt: ts,
    expiresAt: expiresAt !== null ? Math.floor(expiresAt) : null,
    quarantined,
    lastInspectedAt: ts,
    correlationId: input.correlationId,
  };

  next.lots[lotId] = lot;
  next.totalCumulativeReceivedUnits = normalizePhysicalQty(next.totalCumulativeReceivedUnits + qty);
  const afterSummary = getLocationStockSummary(next, location.locationId, def.itemId);

  recordLedger(next, {
    timestamp: ts,
    movementType: 'RECEIPT',
    itemId: def.itemId,
    assetClass: def.assetClass,
    lotId,
    fromLocationId: null,
    toLocationId: location.locationId,
    fromOwnerId: null,
    toOwnerId: location.ownerId,
    quantity: qty,
    unit: def.baseUnit,
    fromLocationAfterQty: 0,
    toLocationAfterQty: afterSummary.onHand,
    valuationUsd: Math.round(qty * unitCostUsd),
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    causalOrigin: input.causalOrigin ?? input.originType,
    actorId: input.actorId,
    notes: input.originReference,
  });
  markIdempotencyKey(next, input.idempotencyKey, lotId);
  recordAudit(next, {
    timestamp: ts,
    action: 'receive_stock',
    actorId: input.actorId,
    ok: true,
    code: 'STOCK_RECEIVED',
    message: `Received ${qty} ${def.baseUnit} of ${def.name} at ${location.label}.`,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    itemId: def.itemId,
    locationId: location.locationId,
    quantity: qty,
  });

  return {
    ok: true,
    code: 'STOCK_RECEIVED',
    message: `Received ${qty} ${def.baseUnit} of ${def.name} into ${location.label}.`,
    state: next,
    data: lot,
  };
}

function selectLotsFefo(
  inv: UniversalInventoryState,
  locationId: string,
  itemId: string
): InventoryLot[] {
  return Object.values(inv.lots)
    .filter(
      (lot) =>
        lot.locationId === locationId &&
        lot.itemId === itemId &&
        !lot.quarantined &&
        lot.condition !== 'EXPIRED' &&
        lot.condition !== 'DAMAGED' &&
        normalizePhysicalQty(lot.quantity - lot.reservedQuantity) > 0
    )
    .sort((a, b) => {
      if (a.expiresAt !== null && b.expiresAt !== null && a.expiresAt !== b.expiresAt) {
        return a.expiresAt - b.expiresAt;
      }
      if (a.expiresAt !== null && b.expiresAt === null) return -1;
      if (a.expiresAt === null && b.expiresAt !== null) return 1;
      if (a.manufacturedAt !== b.manufacturedAt) return a.manufacturedAt - b.manufacturedAt;
      return a.lotId.localeCompare(b.lotId);
    });
}

function transferLotsInternal(
  next: UniversalInventoryState,
  params: {
    movementType: InventoryMovementType;
    itemId: string;
    fromLocation: StorageLocation;
    toLocation: StorageLocation;
    quantity: number;
    correlationId: string;
    idempotencyKey: string;
    causalOrigin: string;
    actorId: string;
    timestamp: number;
    notes?: string;
  }
): { ok: true; destinationLots: InventoryLot[]; totalValuationUsd: number; weightedUnitCostUsd: number } | { ok: false; code: string; message: string } {
  const def = getUniversalItemDef(params.itemId);
  if (!def) {
    return { ok: false, code: 'UNKNOWN_ITEM', message: `Unknown item '${params.itemId}'.` };
  }

  const eligibleLots = selectLotsFefo(next, params.fromLocation.locationId, params.itemId);
  const availableTotal = eligibleLots.reduce(
    (sum, lot) => sum + normalizePhysicalQty(lot.quantity - lot.reservedQuantity),
    0
  );
  if (normalizePhysicalQty(availableTotal) + 1e-6 < params.quantity) {
    return {
      ok: false,
      code: 'INSUFFICIENT_AVAILABLE_STOCK',
      message: `Insufficient available ${def.name} at ${params.fromLocation.label} (${normalizePhysicalQty(availableTotal)} < ${params.quantity}).`,
    };
  }

  const usedDestSlots = getLocationUsedSlots(next, params.toLocation.locationId);
  const neededSlots = normalizePhysicalQty(params.quantity * def.unitStorageSlots);
  if (usedDestSlots + neededSlots > params.toLocation.capacitySlots + 1e-6) {
    return {
      ok: false,
      code: 'DESTINATION_CAPACITY_EXCEEDED',
      message: `Destination '${params.toLocation.label}' lacks storage capacity.`,
    };
  }

  let remaining = params.quantity;
  const destinationLots: InventoryLot[] = [];
  let totalValuationUsd = 0;

  for (const srcLot of eligibleLots) {
    if (remaining <= 1e-6) break;
    const lotAvailable = normalizePhysicalQty(srcLot.quantity - srcLot.reservedQuantity);
    if (lotAvailable <= 0) continue;
    const take = normalizePhysicalQty(Math.min(remaining, lotAvailable));
    remaining = normalizePhysicalQty(remaining - take);

    srcLot.quantity = normalizePhysicalQty(srcLot.quantity - take);
    if (srcLot.quantity <= 1e-6) {
      srcLot.quantity = 0;
    }

    const dstSeq = next.nextSequence;
    const dstLotId = `lot-${dstSeq}-${stableHash(`${params.idempotencyKey}:${srcLot.lotId}:${params.toLocation.locationId}`)}`;
    const dstLot: InventoryLot = {
      ...srcLot,
      lotId: dstLotId,
      locationId: params.toLocation.locationId,
      ownerId: params.toLocation.ownerId,
      ownerType: params.toLocation.ownerType,
      quantity: take,
      reservedQuantity: 0,
      originType: params.fromLocation.ownerType === 'IN_TRANSIT' ? srcLot.originType : 'INBOUND_TRANSFER',
      originReference: `${params.fromLocation.locationId}->${params.toLocation.locationId}`,
      lastInspectedAt: Math.floor(params.timestamp),
      correlationId: params.correlationId,
    };
    next.lots[dstLotId] = dstLot;
    destinationLots.push(dstLot);

    const lotValUsd = Math.round(take * srcLot.unitCostUsd);
    totalValuationUsd += lotValUsd;

    const fromAfter = getLocationStockSummary(next, params.fromLocation.locationId, def.itemId).onHand;
    const toAfter = getLocationStockSummary(next, params.toLocation.locationId, def.itemId).onHand;

    recordLedger(next, {
      timestamp: Math.floor(params.timestamp),
      movementType: params.movementType,
      itemId: def.itemId,
      assetClass: def.assetClass,
      lotId: dstLotId,
      fromLocationId: params.fromLocation.locationId,
      toLocationId: params.toLocation.locationId,
      fromOwnerId: params.fromLocation.ownerId,
      toOwnerId: params.toLocation.ownerId,
      quantity: take,
      unit: def.baseUnit,
      fromLocationAfterQty: fromAfter,
      toLocationAfterQty: toAfter,
      valuationUsd: lotValUsd,
      correlationId: params.correlationId,
      idempotencyKey: params.idempotencyKey,
      causalOrigin: params.causalOrigin,
      actorId: params.actorId,
      notes: params.notes,
    });
  }

  return {
    ok: true,
    destinationLots,
    totalValuationUsd,
    weightedUnitCostUsd: params.quantity > 0 ? Math.round(totalValuationUsd / params.quantity) : 0,
  };
}

/**
 * Conserved double-entry physical transfer across any two locations / owners.
 */
export function transferInventoryStock(
  inv: UniversalInventoryState,
  input: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    itemId: string;
    fromLocationId: string;
    toLocationId: string;
    quantity: number;
    unit?: UnitOfMeasure;
    timestamp: number;
    causalOrigin?: string;
    notes?: string;
  }
): InventoryActionOutcome<{ destinationLotIds: string[]; valuationUsd: number }> {
  if (inv.processedIdempotencyKeys[input.idempotencyKey]) {
    return {
      ok: true,
      duplicate: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Transfer already executed.',
      state: inv,
    };
  }
  const def = getUniversalItemDef(input.itemId);
  const fromLoc = inv.locations[input.fromLocationId];
  const toLoc = inv.locations[input.toLocationId];
  if (!def || !fromLoc || !toLoc || !fromLoc.active || !toLoc.active) {
    return failOutcome(inv, {
      action: 'transfer_stock',
      actorId: input.actorId,
      code: 'INVALID_TRANSFER_TARGET',
      message: 'Invalid item or storage location for transfer.',
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: input.itemId,
      locationId: input.fromLocationId,
    });
  }
  if (fromLoc.locationId === toLoc.locationId) {
    return failOutcome(inv, {
      action: 'transfer_stock',
      actorId: input.actorId,
      code: 'SAME_LOCATION_TRANSFER',
      message: 'Source and destination locations must be distinct.',
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: input.itemId,
      locationId: input.fromLocationId,
    });
  }

  const conv = convertUnitQuantity(input.quantity, input.unit ?? def.baseUnit, def.baseUnit);
  if (!conv.ok || conv.quantity <= 0) {
    return failOutcome(inv, {
      action: 'transfer_stock',
      actorId: input.actorId,
      code: 'INVALID_QUANTITY',
      message: conv.ok ? 'Transfer quantity must be positive.' : conv.reason,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: input.itemId,
      locationId: input.fromLocationId,
      quantity: input.quantity,
    });
  }

  const next = cloneInventoryState(inv);
  const res = transferLotsInternal(next, {
    movementType: 'TRANSFER',
    itemId: def.itemId,
    fromLocation: next.locations[fromLoc.locationId],
    toLocation: next.locations[toLoc.locationId],
    quantity: conv.quantity,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    causalOrigin: input.causalOrigin ?? 'transfer',
    actorId: input.actorId,
    timestamp: input.timestamp,
    notes: input.notes,
  });

  if (!res.ok) {
    return failOutcome(inv, {
      action: 'transfer_stock',
      actorId: input.actorId,
      code: res.code,
      message: res.message,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: def.itemId,
      locationId: fromLoc.locationId,
      quantity: conv.quantity,
    });
  }

  const lotIds = res.destinationLots.map((l) => l.lotId);
  markIdempotencyKey(next, input.idempotencyKey, lotIds.join(','));
  recordAudit(next, {
    timestamp: Math.floor(input.timestamp),
    action: 'transfer_stock',
    actorId: input.actorId,
    ok: true,
    code: 'STOCK_TRANSFERRED',
    message: `Transferred ${conv.quantity} ${def.baseUnit} of ${def.name} from ${fromLoc.label} to ${toLoc.label}.`,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    itemId: def.itemId,
    locationId: toLoc.locationId,
    quantity: conv.quantity,
  });

  return {
    ok: true,
    code: 'STOCK_TRANSFERRED',
    message: `Transferred ${conv.quantity} ${def.baseUnit} of ${def.name}.`,
    state: next,
    data: { destinationLotIds: lotIds, valuationUsd: res.totalValuationUsd },
  };
}

/**
 * Reserves stock for an active order, manufacturing job, or construction phase.
 */
export function reserveInventoryStock(
  inv: UniversalInventoryState,
  input: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    itemId: string;
    locationId: string;
    quantity: number;
    reservedForRef: string;
    purpose: string;
    timestamp: number;
    expiresAt?: number | null;
  }
): InventoryActionOutcome<StockReservation[]> {
  if (inv.processedIdempotencyKeys[input.idempotencyKey]) {
    return {
      ok: true,
      duplicate: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Stock reservation already recorded.',
      state: inv,
    };
  }
  const def = getUniversalItemDef(input.itemId);
  const loc = inv.locations[input.locationId];
  const qty = normalizePhysicalQty(input.quantity);
  if (!def || !loc || qty <= 0) {
    return failOutcome(inv, {
      action: 'reserve_stock',
      actorId: input.actorId,
      code: 'INVALID_RESERVATION_REQUEST',
      message: 'Valid item, location, and positive quantity are required to reserve stock.',
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: input.itemId,
      locationId: input.locationId,
      quantity: input.quantity,
    });
  }

  const next = cloneInventoryState(inv);
  const eligible = selectLotsFefo(next, loc.locationId, def.itemId);
  const available = eligible.reduce((s, l) => s + normalizePhysicalQty(l.quantity - l.reservedQuantity), 0);
  if (normalizePhysicalQty(available) + 1e-6 < qty) {
    return failOutcome(inv, {
      action: 'reserve_stock',
      actorId: input.actorId,
      code: 'INSUFFICIENT_AVAILABLE_FOR_RESERVATION',
      message: `Cannot reserve ${qty} ${def.baseUnit} of ${def.name}; only ${normalizePhysicalQty(available)} available.`,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: def.itemId,
      locationId: loc.locationId,
      quantity: qty,
    });
  }

  let remaining = qty;
  const created: StockReservation[] = [];
  const ts = Math.floor(input.timestamp);
  for (const lot of eligible) {
    if (remaining <= 1e-6) break;
    const avail = normalizePhysicalQty(lot.quantity - lot.reservedQuantity);
    const take = normalizePhysicalQty(Math.min(remaining, avail));
    if (take <= 0) continue;
    remaining = normalizePhysicalQty(remaining - take);
    lot.reservedQuantity = normalizePhysicalQty(lot.reservedQuantity + take);

    const seq = next.nextSequence;
    const reservationId = `res-${seq}-${stableHash(`${input.idempotencyKey}:${lot.lotId}`)}`;
    const reservation: StockReservation = {
      reservationId,
      lotId: lot.lotId,
      itemId: def.itemId,
      locationId: loc.locationId,
      ownerId: loc.ownerId,
      reservedForRef: input.reservedForRef,
      purpose: input.purpose,
      quantity: take,
      status: 'ACTIVE',
      createdAt: ts,
      updatedAt: ts,
      expiresAt: input.expiresAt ?? null,
      correlationId: input.correlationId,
    };
    next.reservations[reservationId] = reservation;
    created.push(reservation);

    recordLedger(next, {
      timestamp: ts,
      movementType: 'RESERVE',
      itemId: def.itemId,
      assetClass: def.assetClass,
      lotId: lot.lotId,
      fromLocationId: loc.locationId,
      toLocationId: loc.locationId,
      fromOwnerId: loc.ownerId,
      toOwnerId: loc.ownerId,
      quantity: take,
      unit: def.baseUnit,
      fromLocationAfterQty: getLocationStockSummary(next, loc.locationId, def.itemId).onHand,
      toLocationAfterQty: getLocationStockSummary(next, loc.locationId, def.itemId).onHand,
      valuationUsd: Math.round(take * lot.unitCostUsd),
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      causalOrigin: input.reservedForRef,
      actorId: input.actorId,
      notes: input.purpose,
    });
  }

  markIdempotencyKey(next, input.idempotencyKey, created.map((r) => r.reservationId).join(','));
  recordAudit(next, {
    timestamp: ts,
    action: 'reserve_stock',
    actorId: input.actorId,
    ok: true,
    code: 'STOCK_RESERVED',
    message: `Reserved ${qty} ${def.baseUnit} of ${def.name} for ${input.reservedForRef}.`,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    itemId: def.itemId,
    locationId: loc.locationId,
    quantity: qty,
  });

  return {
    ok: true,
    code: 'STOCK_RESERVED',
    message: `Reserved ${qty} ${def.baseUnit} of ${def.name}.`,
    state: next,
    data: created,
  };
}

export function releaseInventoryReservation(
  inv: UniversalInventoryState,
  input: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    reservationId: string;
    timestamp: number;
  }
): InventoryActionOutcome<StockReservation> {
  if (inv.processedIdempotencyKeys[input.idempotencyKey]) {
    return {
      ok: true,
      duplicate: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Reservation release already processed.',
      state: inv,
      data: inv.reservations[input.reservationId],
    };
  }
  const existing = inv.reservations[input.reservationId];
  if (!existing || existing.status !== 'ACTIVE') {
    return failOutcome(inv, {
      action: 'release_reservation',
      actorId: input.actorId,
      code: 'RESERVATION_NOT_ACTIVE',
      message: `Reservation '${input.reservationId}' is not active.`,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
    });
  }

  const next = cloneInventoryState(inv);
  const res = next.reservations[input.reservationId];
  const lot = next.lots[res.lotId];
  const def = getUniversalItemDef(res.itemId);
  const ts = Math.floor(input.timestamp);
  if (lot) {
    lot.reservedQuantity = normalizePhysicalQty(Math.max(0, lot.reservedQuantity - res.quantity));
  }
  res.status = 'RELEASED';
  res.updatedAt = ts;

  if (def && lot) {
    const onHand = getLocationStockSummary(next, res.locationId, res.itemId).onHand;
    recordLedger(next, {
      timestamp: ts,
      movementType: 'RELEASE',
      itemId: res.itemId,
      assetClass: def.assetClass,
      lotId: lot.lotId,
      fromLocationId: res.locationId,
      toLocationId: res.locationId,
      fromOwnerId: res.ownerId,
      toOwnerId: res.ownerId,
      quantity: res.quantity,
      unit: def.baseUnit,
      fromLocationAfterQty: onHand,
      toLocationAfterQty: onHand,
      valuationUsd: Math.round(res.quantity * lot.unitCostUsd),
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      causalOrigin: res.reservedForRef,
      actorId: input.actorId,
    });
  }
  markIdempotencyKey(next, input.idempotencyKey, res.reservationId);
  recordAudit(next, {
    timestamp: ts,
    action: 'release_reservation',
    actorId: input.actorId,
    ok: true,
    code: 'RESERVATION_RELEASED',
    message: `Released reservation ${res.reservationId}.`,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    itemId: res.itemId,
    locationId: res.locationId,
    quantity: res.quantity,
  });
  return { ok: true, code: 'RESERVATION_RELEASED', message: 'Reservation released.', state: next, data: res };
}

export function commitInventoryReservation(
  inv: UniversalInventoryState,
  input: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    reservationId: string;
    timestamp: number;
    reason?: string;
  }
): InventoryActionOutcome<StockReservation> {
  if (inv.processedIdempotencyKeys[input.idempotencyKey]) {
    return {
      ok: true,
      duplicate: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Reservation commit already processed.',
      state: inv,
      data: inv.reservations[input.reservationId],
    };
  }
  const existing = inv.reservations[input.reservationId];
  if (!existing || existing.status !== 'ACTIVE') {
    return failOutcome(inv, {
      action: 'commit_reservation',
      actorId: input.actorId,
      code: 'RESERVATION_NOT_ACTIVE',
      message: `Reservation '${input.reservationId}' is not active.`,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
    });
  }

  const next = cloneInventoryState(inv);
  const res = next.reservations[input.reservationId];
  const lot = next.lots[res.lotId];
  const def = getUniversalItemDef(res.itemId);
  const ts = Math.floor(input.timestamp);
  if (!lot || !def || lot.quantity + 1e-6 < res.quantity) {
    return failOutcome(inv, {
      action: 'commit_reservation',
      actorId: input.actorId,
      code: 'RESERVATION_LOT_MISSING',
      message: 'Reserved lot stock is missing or insufficient.',
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
    });
  }

  lot.reservedQuantity = normalizePhysicalQty(Math.max(0, lot.reservedQuantity - res.quantity));
  lot.quantity = normalizePhysicalQty(Math.max(0, lot.quantity - res.quantity));
  next.totalCumulativeConsumedUnits = normalizePhysicalQty(next.totalCumulativeConsumedUnits + res.quantity);
  res.status = 'COMMITTED';
  res.updatedAt = ts;

  const afterQty = getLocationStockSummary(next, res.locationId, res.itemId).onHand;
  recordLedger(next, {
    timestamp: ts,
    movementType: 'RESERVATION_COMMIT',
    itemId: res.itemId,
    assetClass: def.assetClass,
    lotId: lot.lotId,
    fromLocationId: res.locationId,
    toLocationId: null,
    fromOwnerId: res.ownerId,
    toOwnerId: null,
    quantity: res.quantity,
    unit: def.baseUnit,
    fromLocationAfterQty: afterQty,
    toLocationAfterQty: 0,
    valuationUsd: Math.round(res.quantity * lot.unitCostUsd),
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    causalOrigin: res.reservedForRef,
    actorId: input.actorId,
    notes: input.reason ?? res.purpose,
  });
  markIdempotencyKey(next, input.idempotencyKey, res.reservationId);
  recordAudit(next, {
    timestamp: ts,
    action: 'commit_reservation',
    actorId: input.actorId,
    ok: true,
    code: 'RESERVATION_COMMITTED',
    message: `Committed reserved stock (${res.quantity} ${def.baseUnit} of ${def.name}).`,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    itemId: res.itemId,
    locationId: res.locationId,
    quantity: res.quantity,
  });

  return { ok: true, code: 'RESERVATION_COMMITTED', message: 'Reservation committed.', state: next, data: res };
}

/**
 * Dispatches physical stock from origin storage into In-Transit carrier custody.
 */
export function dispatchInventoryShipment(
  inv: UniversalInventoryState,
  input: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    itemId: string;
    sourceLocationId: string;
    destinationLocationId: string;
    carrierLocationId?: string;
    quantity: number;
    transitDurationMs: number;
    timestamp: number;
    notes?: string;
  }
): InventoryActionOutcome<InTransitShipment> {
  if (inv.processedIdempotencyKeys[input.idempotencyKey]) {
    const existing = inv.shipments[inv.processedIdempotencyKeys[input.idempotencyKey]];
    return {
      ok: true,
      duplicate: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Shipment dispatch already recorded.',
      state: inv,
      data: existing,
    };
  }

  const carrierLocId = input.carrierLocationId ?? CANONICAL_LOCATIONS.TRANSIT_CARRIER;
  const def = getUniversalItemDef(input.itemId);
  const srcLoc = inv.locations[input.sourceLocationId];
  const dstLoc = inv.locations[input.destinationLocationId];
  const carrierLoc = inv.locations[carrierLocId];
  const qty = normalizePhysicalQty(input.quantity);

  if (!def || !srcLoc || !dstLoc || !carrierLoc || qty <= 0) {
    return failOutcome(inv, {
      action: 'dispatch_shipment',
      actorId: input.actorId,
      code: 'INVALID_SHIPMENT_PARAMETERS',
      message: 'Invalid item, origin, destination, carrier, or quantity.',
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: input.itemId,
      locationId: input.sourceLocationId,
      quantity: input.quantity,
    });
  }

  const next = cloneInventoryState(inv);
  const ts = Math.floor(input.timestamp);
  const moved = transferLotsInternal(next, {
    movementType: 'TRANSIT_DISPATCH',
    itemId: def.itemId,
    fromLocation: next.locations[srcLoc.locationId],
    toLocation: next.locations[carrierLoc.locationId],
    quantity: qty,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    causalOrigin: 'logistics_dispatch',
    actorId: input.actorId,
    timestamp: ts,
    notes: input.notes ?? `${srcLoc.locationId} -> ${dstLoc.locationId}`,
  });

  if (!moved.ok) {
    return failOutcome(inv, {
      action: 'dispatch_shipment',
      actorId: input.actorId,
      code: moved.code,
      message: moved.message,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: ts,
      itemId: def.itemId,
      locationId: srcLoc.locationId,
      quantity: qty,
    });
  }

  // Consolidate transit lots if multiple FEFO lots were dispatched so shipment references a deterministic primary lot ID
  const primaryTransitLot = moved.destinationLots[0];
  if (moved.destinationLots.length > 1) {
    let totalQty = 0;
    let totalVal = 0;
    for (const l of moved.destinationLots) {
      totalQty += l.quantity;
      totalVal += l.quantity * l.unitCostUsd;
      if (l.lotId !== primaryTransitLot.lotId) {
        delete next.lots[l.lotId];
      }
    }
    primaryTransitLot.quantity = normalizePhysicalQty(totalQty);
    primaryTransitLot.unitCostUsd = totalQty > 0 ? Math.round(totalVal / totalQty) : primaryTransitLot.unitCostUsd;
  }

  const seq = next.nextSequence;
  next.nextSequence += 1;
  const shipmentId = `ship-${seq}-${stableHash(input.idempotencyKey)}`;
  const shipment: InTransitShipment = {
    shipmentId,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    itemId: def.itemId,
    sourceLocationId: srcLoc.locationId,
    sourceOwnerId: srcLoc.ownerId,
    destinationLocationId: dstLoc.locationId,
    destinationOwnerId: dstLoc.ownerId,
    carrierLocationId: carrierLoc.locationId,
    carrierOwnerId: carrierLoc.ownerId,
    transitLotId: primaryTransitLot.lotId,
    quantityDispatched: qty,
    quantityReceived: 0,
    quantityLostOrDamaged: 0,
    unitCostUsd: primaryTransitLot.unitCostUsd,
    dispatchedAt: ts,
    etaAt: ts + Math.max(0, Math.floor(input.transitDurationMs)),
    deliveredAt: null,
    status: 'IN_TRANSIT',
    notes: input.notes,
  };
  next.shipments[shipmentId] = shipment;
  markIdempotencyKey(next, input.idempotencyKey, shipmentId);
  recordAudit(next, {
    timestamp: ts,
    action: 'dispatch_shipment',
    actorId: input.actorId,
    ok: true,
    code: 'SHIPMENT_DISPATCHED',
    message: `Dispatched ${qty} ${def.baseUnit} of ${def.name} from ${srcLoc.label} to ${dstLoc.label}.`,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    itemId: def.itemId,
    locationId: srcLoc.locationId,
    quantity: qty,
  });

  return { ok: true, code: 'SHIPMENT_DISPATCHED', message: `Shipment ${shipmentId} dispatched.`, state: next, data: shipment };
}

/**
 * Completes receipt of an In-Transit shipment at destination, reconciling any transit loss/damage.
 */
export function receiveInventoryShipment(
  inv: UniversalInventoryState,
  input: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    shipmentId: string;
    damagedOrLostQuantity?: number;
    timestamp: number;
  }
): InventoryActionOutcome<InTransitShipment> {
  if (inv.processedIdempotencyKeys[input.idempotencyKey]) {
    return {
      ok: true,
      duplicate: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Shipment receipt already processed.',
      state: inv,
      data: inv.shipments[input.shipmentId],
    };
  }

  const existingShipment = inv.shipments[input.shipmentId];
  if (!existingShipment || existingShipment.status !== 'IN_TRANSIT') {
    return failOutcome(inv, {
      action: 'receive_shipment',
      actorId: input.actorId,
      code: 'SHIPMENT_NOT_IN_TRANSIT',
      message: `Shipment '${input.shipmentId}' is not currently in transit.`,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
    });
  }

  const def = getUniversalItemDef(existingShipment.itemId);
  const dstLoc = inv.locations[existingShipment.destinationLocationId];
  const transitLot = inv.lots[existingShipment.transitLotId];
  if (!def || !dstLoc || !transitLot || transitLot.quantity <= 0) {
    return failOutcome(inv, {
      action: 'receive_shipment',
      actorId: input.actorId,
      code: 'SHIPMENT_CARGO_MISSING',
      message: 'In-transit cargo lot or destination is invalid.',
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
    });
  }

  const lostQty = normalizePhysicalQty(
    Math.max(0, Math.min(existingShipment.quantityDispatched, input.damagedOrLostQuantity ?? 0))
  );
  const receivedQty = normalizePhysicalQty(existingShipment.quantityDispatched - lostQty);
  const usedDestSlots = getLocationUsedSlots(inv, dstLoc.locationId);
  const neededSlots = normalizePhysicalQty(receivedQty * def.unitStorageSlots);
  if (usedDestSlots + neededSlots > dstLoc.capacitySlots + 1e-6) {
    return failOutcome(inv, {
      action: 'receive_shipment',
      actorId: input.actorId,
      code: 'DESTINATION_CAPACITY_EXCEEDED',
      message: `Destination '${dstLoc.label}' lacks storage capacity for shipment ${existingShipment.shipmentId}.`,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: def.itemId,
      locationId: dstLoc.locationId,
      quantity: receivedQty,
    });
  }

  const next = cloneInventoryState(inv);
  const shipment = next.shipments[input.shipmentId];
  const lot = next.lots[shipment.transitLotId];
  const ts = Math.floor(input.timestamp);

  if (lostQty > 0) {
    lot.quantity = normalizePhysicalQty(Math.max(0, lot.quantity - lostQty));
    next.totalCumulativeSpoiledUnits = normalizePhysicalQty(next.totalCumulativeSpoiledUnits + lostQty);
    recordLedger(next, {
      timestamp: ts,
      movementType: 'TRANSIT_LOSS',
      itemId: def.itemId,
      assetClass: def.assetClass,
      lotId: lot.lotId,
      fromLocationId: shipment.carrierLocationId,
      toLocationId: null,
      fromOwnerId: shipment.carrierOwnerId,
      toOwnerId: null,
      quantity: lostQty,
      unit: def.baseUnit,
      fromLocationAfterQty: getLocationStockSummary(next, shipment.carrierLocationId, def.itemId).onHand,
      toLocationAfterQty: 0,
      valuationUsd: Math.round(lostQty * lot.unitCostUsd),
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      causalOrigin: `shipment:${shipment.shipmentId}`,
      actorId: input.actorId,
      notes: 'Transit loss/damage reconciled on arrival',
    });
  }

  if (receivedQty > 0) {
    lot.quantity = normalizePhysicalQty(Math.max(0, lot.quantity - receivedQty));
    const dstSeq = next.nextSequence;
    const dstLotId = `lot-${dstSeq}-${stableHash(`${shipment.shipmentId}:${dstLoc.locationId}`)}`;
    next.lots[dstLotId] = {
      ...lot,
      lotId: dstLotId,
      locationId: dstLoc.locationId,
      ownerId: dstLoc.ownerId,
      ownerType: dstLoc.ownerType,
      quantity: receivedQty,
      reservedQuantity: 0,
      originType: 'INBOUND_TRANSFER',
      originReference: `shipment:${shipment.shipmentId}`,
      lastInspectedAt: ts,
      correlationId: input.correlationId,
    };

    recordLedger(next, {
      timestamp: ts,
      movementType: 'TRANSIT_RECEIVE',
      itemId: def.itemId,
      assetClass: def.assetClass,
      lotId: dstLotId,
      fromLocationId: shipment.carrierLocationId,
      toLocationId: dstLoc.locationId,
      fromOwnerId: shipment.carrierOwnerId,
      toOwnerId: dstLoc.ownerId,
      quantity: receivedQty,
      unit: def.baseUnit,
      fromLocationAfterQty: getLocationStockSummary(next, shipment.carrierLocationId, def.itemId).onHand,
      toLocationAfterQty: getLocationStockSummary(next, dstLoc.locationId, def.itemId).onHand,
      valuationUsd: Math.round(receivedQty * lot.unitCostUsd),
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      causalOrigin: `shipment:${shipment.shipmentId}`,
      actorId: input.actorId,
    });
  }

  shipment.quantityReceived = receivedQty;
  shipment.quantityLostOrDamaged = lostQty;
  shipment.deliveredAt = ts;
  shipment.status = lostQty > 0 ? 'PARTIAL_LOSS' : 'DELIVERED';

  markIdempotencyKey(next, input.idempotencyKey, shipment.shipmentId);
  recordAudit(next, {
    timestamp: ts,
    action: 'receive_shipment',
    actorId: input.actorId,
    ok: true,
    code: shipment.status === 'DELIVERED' ? 'SHIPMENT_DELIVERED' : 'SHIPMENT_PARTIAL_LOSS',
    message: `Received ${receivedQty} ${def.baseUnit} of ${def.name} at ${dstLoc.label} (${lostQty} lost/damaged).`,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    itemId: def.itemId,
    locationId: dstLoc.locationId,
    quantity: receivedQty,
  });

  return { ok: true, code: 'SHIPMENT_DELIVERED', message: `Shipment ${shipment.shipmentId} received.`, state: next, data: shipment };
}

/**
 * Deterministic multi-input production batch transform:
 * Consumes validated input lots (FEFO/FIFO) and produces WIP or Finished Goods lot
 * with exact transferred cost basis + processing cost.
 */
export function executeProductionTransform(
  inv: UniversalInventoryState,
  req: ProductionTransformRequest
): InventoryActionOutcome<InventoryLot> {
  if (inv.processedIdempotencyKeys[req.idempotencyKey]) {
    const lot = Object.values(inv.lots).find((l) => l.lotId === inv.processedIdempotencyKeys[req.idempotencyKey]);
    return {
      ok: true,
      duplicate: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Production batch already recorded.',
      state: inv,
      data: lot,
    };
  }

  const outDef = getUniversalItemDef(req.outputItemId);
  const facilityLoc = inv.locations[req.facilityLocationId];
  const outQty = normalizePhysicalQty(req.outputQuantity);
  if (!outDef || outDef.assetClass === 'FIXED_ASSET' || !facilityLoc || !facilityLoc.active || outQty <= 0) {
    return failOutcome(inv, {
      action: 'production_transform',
      actorId: req.actorId,
      code: 'INVALID_PRODUCTION_REQUEST',
      message: 'Invalid output item, facility location, or output quantity.',
      correlationId: req.correlationId,
      idempotencyKey: req.idempotencyKey,
      timestamp: req.timestamp,
      itemId: req.outputItemId,
      locationId: req.facilityLocationId,
      quantity: req.outputQuantity,
    });
  }

  const next = cloneInventoryState(inv);
  const ts = Math.floor(req.timestamp);
  let totalInputCostUsd = 0;

  // Validate and consume every required input via FEFO
  for (const inp of req.inputs) {
    const inpDef = getUniversalItemDef(inp.itemId);
    if (!inpDef) {
      return failOutcome(inv, {
        action: 'production_transform',
        actorId: req.actorId,
        code: 'UNKNOWN_RECIPE_INPUT',
        message: `Unknown production input '${inp.itemId}'.`,
        correlationId: req.correlationId,
        idempotencyKey: req.idempotencyKey,
        timestamp: ts,
        itemId: inp.itemId,
        locationId: req.facilityLocationId,
      });
    }
    const conv = convertUnitQuantity(
      inp.quantityPerOutputUnit * outQty,
      inp.unit ?? inpDef.baseUnit,
      inpDef.baseUnit
    );
    if (!conv.ok || conv.quantity <= 0) {
      return failOutcome(inv, {
        action: 'production_transform',
        actorId: req.actorId,
        code: 'INVALID_INPUT_QUANTITY',
        message: conv.ok ? 'Recipe input quantity must be positive.' : conv.reason,
        correlationId: req.correlationId,
        idempotencyKey: req.idempotencyKey,
        timestamp: ts,
        itemId: inp.itemId,
        locationId: req.facilityLocationId,
      });
    }

    const needed = conv.quantity;
    const lots = selectLotsFefo(next, facilityLoc.locationId, inpDef.itemId);
    const available = lots.reduce((s, l) => s + normalizePhysicalQty(l.quantity - l.reservedQuantity), 0);
    if (normalizePhysicalQty(available) + 1e-6 < needed) {
      return failOutcome(inv, {
        action: 'production_transform',
        actorId: req.actorId,
        code: 'INPUT_SHORTAGE',
        message: `Insufficient ${inpDef.name} at ${facilityLoc.label} (${normalizePhysicalQty(available)} < ${needed}).`,
        correlationId: req.correlationId,
        idempotencyKey: req.idempotencyKey,
        timestamp: ts,
        itemId: inpDef.itemId,
        locationId: facilityLoc.locationId,
        quantity: needed,
      });
    }

    let remaining = needed;
    for (const lot of lots) {
      if (remaining <= 1e-6) break;
      const avail = normalizePhysicalQty(lot.quantity - lot.reservedQuantity);
      const take = normalizePhysicalQty(Math.min(remaining, avail));
      if (take <= 0) continue;
      remaining = normalizePhysicalQty(remaining - take);
      lot.quantity = normalizePhysicalQty(lot.quantity - take);
      next.totalCumulativeConsumedUnits = normalizePhysicalQty(next.totalCumulativeConsumedUnits + take);

      const inputValUsd = Math.round(take * lot.unitCostUsd);
      totalInputCostUsd += inputValUsd;

      recordLedger(next, {
        timestamp: ts,
        movementType: 'PRODUCTION_CONSUME',
        itemId: inpDef.itemId,
        assetClass: inpDef.assetClass,
        lotId: lot.lotId,
        fromLocationId: facilityLoc.locationId,
        toLocationId: null,
        fromOwnerId: facilityLoc.ownerId,
        toOwnerId: null,
        quantity: take,
        unit: inpDef.baseUnit,
        fromLocationAfterQty: getLocationStockSummary(next, facilityLoc.locationId, inpDef.itemId).onHand,
        toLocationAfterQty: 0,
        valuationUsd: inputValUsd,
        correlationId: req.correlationId,
        idempotencyKey: req.idempotencyKey,
        causalOrigin: req.causalOrigin ?? 'production_batch',
        actorId: req.actorId,
        notes: `Consumed for ${outDef.itemId}`,
      });
    }
  }

  // Check destination capacity after inputs consumed
  const usedAfterInputs = getLocationUsedSlots(next, facilityLoc.locationId);
  const outputSlots = normalizePhysicalQty(outQty * outDef.unitStorageSlots);
  if (usedAfterInputs + outputSlots > facilityLoc.capacitySlots + 1e-6) {
    return failOutcome(inv, {
      action: 'production_transform',
      actorId: req.actorId,
      code: 'FACILITY_STORAGE_FULL',
      message: `Facility '${facilityLoc.label}' lacks storage capacity for ${outQty} ${outDef.baseUnit} of ${outDef.name}.`,
      correlationId: req.correlationId,
      idempotencyKey: req.idempotencyKey,
      timestamp: ts,
      itemId: outDef.itemId,
      locationId: facilityLoc.locationId,
      quantity: outQty,
    });
  }

  const totalCostUsd = Math.max(0, Math.round(totalInputCostUsd + Math.max(0, req.processingCostUsd)));
  const unitCostUsd = outQty > 0 ? Math.max(1, Math.round(totalCostUsd / outQty)) : outDef.referenceUnitCostUsd;
  const outSeq = next.nextSequence;
  const outLotId = `lot-${outSeq}-${stableHash(`${req.idempotencyKey}:${outDef.itemId}`)}`;
  const expiresAt =
    outDef.perishable && outDef.defaultShelfLifeMs
      ? ts + outDef.defaultShelfLifeMs * (facilityLoc.coldStorage ? 1.5 : 1)
      : null;

  const outputLot: InventoryLot = {
    lotId: outLotId,
    itemId: outDef.itemId,
    locationId: facilityLoc.locationId,
    ownerId: req.ownerId,
    ownerType: req.ownerType,
    assetClass: outDef.assetClass,
    batchCode: `PROD-${ts.toString(36).toUpperCase()}-${outSeq}`,
    quantity: outQty,
    reservedQuantity: 0,
    unitCostUsd,
    qualityScore: 100,
    condition: deriveLotCondition(100, expiresAt, ts),
    originType: 'PRODUCTION_OUTPUT',
    originReference: `batch:${req.idempotencyKey}`,
    manufacturedAt: ts,
    expiresAt: expiresAt !== null ? Math.floor(expiresAt) : null,
    quarantined: false,
    lastInspectedAt: ts,
    correlationId: req.correlationId,
  };

  next.lots[outLotId] = outputLot;
  next.totalCumulativeReceivedUnits = normalizePhysicalQty(next.totalCumulativeReceivedUnits + outQty);

  recordLedger(next, {
    timestamp: ts,
    movementType: 'PRODUCTION_OUTPUT',
    itemId: outDef.itemId,
    assetClass: outDef.assetClass,
    lotId: outLotId,
    fromLocationId: null,
    toLocationId: facilityLoc.locationId,
    fromOwnerId: null,
    toOwnerId: req.ownerId,
    quantity: outQty,
    unit: outDef.baseUnit,
    fromLocationAfterQty: 0,
    toLocationAfterQty: getLocationStockSummary(next, facilityLoc.locationId, outDef.itemId).onHand,
    valuationUsd: totalCostUsd,
    correlationId: req.correlationId,
    idempotencyKey: req.idempotencyKey,
    causalOrigin: req.causalOrigin ?? 'production_batch',
    actorId: req.actorId,
  });

  markIdempotencyKey(next, req.idempotencyKey, outLotId);
  recordAudit(next, {
    timestamp: ts,
    action: 'production_transform',
    actorId: req.actorId,
    ok: true,
    code: 'PRODUCTION_BATCH_COMPLETED',
    message: `Produced ${outQty} ${outDef.baseUnit} of ${outDef.name} at ${facilityLoc.label}.`,
    correlationId: req.correlationId,
    idempotencyKey: req.idempotencyKey,
    itemId: outDef.itemId,
    locationId: facilityLoc.locationId,
    quantity: outQty,
  });

  return { ok: true, code: 'PRODUCTION_BATCH_COMPLETED', message: `Produced ${outQty} ${outDef.baseUnit} of ${outDef.name}.`, state: next, data: outputLot };
}

/**
 * Consumes stock for households, restaurant meals, construction projects, R&D labs,
 * or government emergency distribution. Uses FEFO picking and refuses negative stock.
 */
export function consumeInventoryStock(
  inv: UniversalInventoryState,
  input: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    itemId: string;
    locationId: string;
    quantity: number;
    unit?: UnitOfMeasure;
    purpose: string;
    timestamp: number;
    causalOrigin?: string;
  }
): InventoryActionOutcome<{ consumedQuantity: number; costBasisUsd: number }> {
  if (inv.processedIdempotencyKeys[input.idempotencyKey]) {
    return {
      ok: true,
      duplicate: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Consumption already processed.',
      state: inv,
    };
  }
  const def = getUniversalItemDef(input.itemId);
  const loc = inv.locations[input.locationId];
  if (!def || !loc) {
    return failOutcome(inv, {
      action: 'consume_stock',
      actorId: input.actorId,
      code: 'INVALID_CONSUMPTION_TARGET',
      message: 'Unknown item or location.',
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: input.itemId,
      locationId: input.locationId,
    });
  }
  const conv = convertUnitQuantity(input.quantity, input.unit ?? def.baseUnit, def.baseUnit);
  if (!conv.ok || conv.quantity <= 0) {
    return failOutcome(inv, {
      action: 'consume_stock',
      actorId: input.actorId,
      code: 'INVALID_QUANTITY',
      message: conv.ok ? 'Consumption quantity must be positive.' : conv.reason,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: def.itemId,
      locationId: loc.locationId,
      quantity: input.quantity,
    });
  }

  const next = cloneInventoryState(inv);
  const lots = selectLotsFefo(next, loc.locationId, def.itemId);
  const available = lots.reduce((s, l) => s + normalizePhysicalQty(l.quantity - l.reservedQuantity), 0);
  if (normalizePhysicalQty(available) + 1e-6 < conv.quantity) {
    return failOutcome(inv, {
      action: 'consume_stock',
      actorId: input.actorId,
      code: 'INSUFFICIENT_STOCK_FOR_CONSUMPTION',
      message: `Insufficient ${def.name} at ${loc.label} (${normalizePhysicalQty(available)} < ${conv.quantity}).`,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: def.itemId,
      locationId: loc.locationId,
      quantity: conv.quantity,
    });
  }

  const ts = Math.floor(input.timestamp);
  let remaining = conv.quantity;
  let costBasisUsd = 0;

  for (const lot of lots) {
    if (remaining <= 1e-6) break;
    const avail = normalizePhysicalQty(lot.quantity - lot.reservedQuantity);
    const take = normalizePhysicalQty(Math.min(remaining, avail));
    if (take <= 0) continue;
    remaining = normalizePhysicalQty(remaining - take);
    lot.quantity = normalizePhysicalQty(lot.quantity - take);
    next.totalCumulativeConsumedUnits = normalizePhysicalQty(next.totalCumulativeConsumedUnits + take);

    const val = Math.round(take * lot.unitCostUsd);
    costBasisUsd += val;

    recordLedger(next, {
      timestamp: ts,
      movementType: 'CONSUMPTION',
      itemId: def.itemId,
      assetClass: def.assetClass,
      lotId: lot.lotId,
      fromLocationId: loc.locationId,
      toLocationId: null,
      fromOwnerId: loc.ownerId,
      toOwnerId: null,
      quantity: take,
      unit: def.baseUnit,
      fromLocationAfterQty: getLocationStockSummary(next, loc.locationId, def.itemId).onHand,
      toLocationAfterQty: 0,
      valuationUsd: val,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      causalOrigin: input.causalOrigin ?? input.purpose,
      actorId: input.actorId,
      notes: input.purpose,
    });
  }

  markIdempotencyKey(next, input.idempotencyKey, `${loc.locationId}:${def.itemId}`);
  recordAudit(next, {
    timestamp: ts,
    action: 'consume_stock',
    actorId: input.actorId,
    ok: true,
    code: 'STOCK_CONSUMED',
    message: `Consumed ${conv.quantity} ${def.baseUnit} of ${def.name} (${input.purpose}).`,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    itemId: def.itemId,
    locationId: loc.locationId,
    quantity: conv.quantity,
  });

  return {
    ok: true,
    code: 'STOCK_CONSUMED',
    message: `Consumed ${conv.quantity} ${def.baseUnit} of ${def.name}.`,
    state: next,
    data: { consumedQuantity: conv.quantity, costBasisUsd },
  };
}

/**
 * Evaluates perishable lot quality decay & expiration quarantine deterministically.
 * Cold storage reduces spoilage decay; power outage increases decay.
 */
export function evaluatePerishableSpoilage(
  inv: UniversalInventoryState,
  nowMs: number,
  options: { powerAvailable?: boolean; correlationId?: string } = {}
): {
  state: UniversalInventoryState;
  newlyExpiredLotIds: string[];
  degradedLotIds: string[];
} {
  const ts = Math.floor(nowMs);
  if (ts <= inv.lastEvaluatedAt) {
    return { state: inv, newlyExpiredLotIds: [], degradedLotIds: [] };
  }
  const elapsedMs = ts - inv.lastEvaluatedAt;
  const elapsedDays = elapsedMs / DAY_MS;
  const powerOk = options.powerAvailable ?? true;
  const correlationId = options.correlationId ?? `spoil-${ts}`;

  let changed = false;
  const next = cloneInventoryState(inv);
  next.lastEvaluatedAt = ts;
  const newlyExpiredLotIds: string[] = [];
  const degradedLotIds: string[] = [];

  for (const lot of Object.values(next.lots)) {
    if (lot.quantity <= 0) continue;
    const def = getUniversalItemDef(lot.itemId);
    if (!def?.perishable) continue;

    const loc = next.locations[lot.locationId];
    const effectiveCold = Boolean(loc?.coldStorage) && powerOk;
    // Ambient perishable loses ~10 quality points per day; active cold storage loses ~2.5/day; blackout without cold loses ~25/day
    const decayRatePerDay = effectiveCold ? 2.5 : !powerOk ? 25 : 10;
    const decay = Math.floor(elapsedDays * decayRatePerDay);

    const prevCondition = lot.condition;
    const nextQuality = Math.max(0, lot.qualityScore - decay);
    const nextCondition = deriveLotCondition(nextQuality, lot.expiresAt, ts);

    if (nextQuality !== lot.qualityScore || nextCondition !== prevCondition) {
      changed = true;
      lot.qualityScore = nextQuality;
      lot.condition = nextCondition;
      lot.lastInspectedAt = ts;

      if ((nextCondition === 'EXPIRED' || nextCondition === 'DAMAGED') && !lot.quarantined) {
        lot.quarantined = true;
        newlyExpiredLotIds.push(lot.lotId);
        // Record spoilage quarantine on physical ledger (quarantined stock remains physically tracked until disposed)
        recordAudit(next, {
          timestamp: ts,
          action: 'spoilage_quarantine',
          actorId: 'system:quality_inspector',
          ok: true,
          code: 'LOT_QUARANTINED',
          message: `Lot ${lot.batchCode} (${def.name}) quarantined (${nextCondition}).`,
          correlationId,
          idempotencyKey: `quarantine:${lot.lotId}:${ts}`,
          itemId: lot.itemId,
          locationId: lot.locationId,
          quantity: lot.quantity,
        });
      } else if (nextCondition === 'DEGRADED' && prevCondition !== 'DEGRADED') {
        degradedLotIds.push(lot.lotId);
      }
    }
  }

  return {
    state: changed ? next : { ...inv, lastEvaluatedAt: ts },
    newlyExpiredLotIds,
    degradedLotIds,
  };
}

/**
 * Permanently disposes quarantined expired/damaged stock from physical storage,
 * keeping exact physical conservation accounting intact.
 */
export function disposeQuarantinedLot(
  inv: UniversalInventoryState,
  input: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    lotId: string;
    timestamp: number;
  }
): InventoryActionOutcome<{ disposedQuantity: number; writeOffUsd: number }> {
  if (inv.processedIdempotencyKeys[input.idempotencyKey]) {
    return { ok: true, duplicate: true, code: 'DUPLICATE_REPLAY', message: 'Disposal already processed.', state: inv };
  }
  const lot = inv.lots[input.lotId];
  const def = lot ? getUniversalItemDef(lot.itemId) : undefined;
  if (!lot || !def || !lot.quarantined || lot.quantity <= 0) {
    return failOutcome(inv, {
      action: 'dispose_quarantined',
      actorId: input.actorId,
      code: 'LOT_NOT_QUARANTINED',
      message: 'Only non-empty quarantined lots can be written off.',
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: lot?.itemId,
      locationId: lot?.locationId,
    });
  }

  const next = cloneInventoryState(inv);
  const target = next.lots[input.lotId];
  const disposedQty = normalizePhysicalQty(Math.max(0, target.quantity - target.reservedQuantity));
  if (disposedQty <= 0) {
    return failOutcome(inv, {
      action: 'dispose_quarantined',
      actorId: input.actorId,
      code: 'LOT_RESERVED_CANNOT_DISPOSE',
      message: 'Release reservations before disposing quarantined stock.',
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
    });
  }

  const ts = Math.floor(input.timestamp);
  const writeOffUsd = Math.round(disposedQty * target.unitCostUsd);
  target.quantity = normalizePhysicalQty(target.quantity - disposedQty);
  next.totalCumulativeSpoiledUnits = normalizePhysicalQty(next.totalCumulativeSpoiledUnits + disposedQty);

  recordLedger(next, {
    timestamp: ts,
    movementType: 'SPOILAGE',
    itemId: target.itemId,
    assetClass: target.assetClass,
    lotId: target.lotId,
    fromLocationId: target.locationId,
    toLocationId: null,
    fromOwnerId: target.ownerId,
    toOwnerId: null,
    quantity: disposedQty,
    unit: def.baseUnit,
    fromLocationAfterQty: getLocationStockSummary(next, target.locationId, target.itemId).onHand,
    toLocationAfterQty: 0,
    valuationUsd: writeOffUsd,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    causalOrigin: 'spoilage_disposal',
    actorId: input.actorId,
  });
  markIdempotencyKey(next, input.idempotencyKey, target.lotId);
  recordAudit(next, {
    timestamp: ts,
    action: 'dispose_quarantined',
    actorId: input.actorId,
    ok: true,
    code: 'QUARANTINED_STOCK_DISPOSED',
    message: `Disposed ${disposedQty} ${def.baseUnit} of spoiled/damaged ${def.name}.`,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    itemId: target.itemId,
    locationId: target.locationId,
    quantity: disposedQty,
  });

  return {
    ok: true,
    code: 'QUARANTINED_STOCK_DISPOSED',
    message: `Disposed ${disposedQty} ${def.baseUnit} of ${def.name}.`,
    state: next,
    data: { disposedQuantity: disposedQty, writeOffUsd },
  };
}

/**
 * Registers a depreciable Fixed Asset strictly separate from tradable inventory lots.
 */
export function registerFixedAsset(
  inv: UniversalInventoryState,
  input: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    itemId: string;
    locationId: string;
    ownerId?: string;
    ownerType?: InventoryOwnerType;
    acquisitionCostUsd?: number;
    usefulLifeDays?: number;
    serialNumber?: string;
    timestamp: number;
  }
): InventoryActionOutcome<FixedAssetRecord> {
  if (inv.processedIdempotencyKeys[input.idempotencyKey]) {
    const existing = inv.fixedAssets[inv.processedIdempotencyKeys[input.idempotencyKey]];
    return {
      ok: true,
      duplicate: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Fixed asset registration already processed.',
      state: inv,
      data: existing,
    };
  }

  const def = getUniversalItemDef(input.itemId);
  const loc = inv.locations[input.locationId];
  if (!def || def.assetClass !== 'FIXED_ASSET' || !loc) {
    return failOutcome(inv, {
      action: 'register_fixed_asset',
      actorId: input.actorId,
      code: 'INVALID_FIXED_ASSET',
      message: 'Item must belong to FIXED_ASSET class and target a valid location.',
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      timestamp: input.timestamp,
      itemId: input.itemId,
      locationId: input.locationId,
    });
  }

  const next = cloneInventoryState(inv);
  const ts = Math.floor(input.timestamp);
  const seq = next.nextSequence;
  const assetId = `fa-${seq}-${stableHash(input.idempotencyKey)}`;
  const costUsd = Math.max(1, Math.round(input.acquisitionCostUsd ?? def.referenceUnitCostUsd));
  const usefulLifeDays = Math.max(30, Math.floor(input.usefulLifeDays ?? 1_825));

  const record: FixedAssetRecord = {
    assetId,
    itemId: def.itemId,
    ownerId: input.ownerId ?? loc.ownerId,
    ownerType: input.ownerType ?? loc.ownerType,
    locationId: loc.locationId,
    serialNumber: input.serialNumber ?? `SN-${ts.toString(36).toUpperCase()}-${seq}`,
    acquisitionCostUsd: costUsd,
    accumulatedDepreciationUsd: 0,
    netBookValueUsd: costUsd,
    conditionScore: 100,
    operationalStatus: 'ACTIVE',
    acquiredAt: ts,
    usefulLifeDays,
    lastDepreciatedDay: Math.floor(ts / DAY_MS),
    correlationId: input.correlationId,
  };

  next.fixedAssets[assetId] = record;
  recordLedger(next, {
    timestamp: ts,
    movementType: 'FIXED_ASSET_CAPITALIZE',
    itemId: def.itemId,
    assetClass: 'FIXED_ASSET',
    lotId: assetId,
    fromLocationId: null,
    toLocationId: loc.locationId,
    fromOwnerId: null,
    toOwnerId: record.ownerId,
    quantity: 1,
    unit: 'unit',
    fromLocationAfterQty: 0,
    toLocationAfterQty: 1,
    valuationUsd: costUsd,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    causalOrigin: 'capex_registration',
    actorId: input.actorId,
  });
  markIdempotencyKey(next, input.idempotencyKey, assetId);
  recordAudit(next, {
    timestamp: ts,
    action: 'register_fixed_asset',
    actorId: input.actorId,
    ok: true,
    code: 'FIXED_ASSET_REGISTERED',
    message: `Capitalized fixed asset ${def.name} (${record.serialNumber}) at ${loc.label}.`,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    itemId: def.itemId,
    locationId: loc.locationId,
    quantity: 1,
  });

  return { ok: true, code: 'FIXED_ASSET_REGISTERED', message: `Registered fixed asset ${def.name}.`, state: next, data: record };
}

export function depreciateFixedAssets(
  inv: UniversalInventoryState,
  nowMs: number
): { state: UniversalInventoryState; depreciationUsd: number } {
  const currentDay = Math.floor(nowMs / DAY_MS);
  if (currentDay <= inv.lastDepreciatedDay || Object.keys(inv.fixedAssets).length === 0) {
    return { state: inv, depreciationUsd: 0 };
  }

  const next = cloneInventoryState(inv);
  next.lastDepreciatedDay = currentDay;
  let totalDepUsd = 0;

  for (const asset of Object.values(next.fixedAssets)) {
    if (asset.operationalStatus === 'DECOMMISSIONED' || asset.netBookValueUsd <= 0) continue;
    const daysElapsed = Math.max(0, currentDay - asset.lastDepreciatedDay);
    if (daysElapsed <= 0) continue;
    const dailyDep = Math.max(1, Math.floor(asset.acquisitionCostUsd / Math.max(1, asset.usefulLifeDays)));
    const dep = Math.min(asset.netBookValueUsd, dailyDep * daysElapsed);
    if (dep > 0) {
      asset.accumulatedDepreciationUsd += dep;
      asset.netBookValueUsd = Math.max(0, asset.acquisitionCostUsd - asset.accumulatedDepreciationUsd);
      asset.lastDepreciatedDay = currentDay;
      totalDepUsd += dep;
      recordLedger(next, {
        timestamp: Math.floor(nowMs),
        movementType: 'FIXED_ASSET_DEPRECIATE',
        itemId: asset.itemId,
        assetClass: 'FIXED_ASSET',
        lotId: asset.assetId,
        fromLocationId: asset.locationId,
        toLocationId: asset.locationId,
        fromOwnerId: asset.ownerId,
        toOwnerId: asset.ownerId,
        quantity: 0,
        unit: 'unit',
        fromLocationAfterQty: 1,
        toLocationAfterQty: 1,
        valuationUsd: dep,
        correlationId: asset.correlationId,
        idempotencyKey: `dep:${asset.assetId}:d${currentDay}`,
        causalOrigin: 'fixed_asset_depreciation',
        actorId: 'system:depreciation',
      });
    }
  }

  return { state: totalDepUsd > 0 ? next : inv, depreciationUsd: totalDepUsd };
}

export function upsertReplenishmentPolicy(
  inv: UniversalInventoryState,
  policy: ReplenishmentPolicy
): UniversalInventoryState {
  const next = cloneInventoryState(inv);
  next.replenishmentPolicies[policy.policyId] = { ...policy };
  return next;
}

export function evaluateReplenishmentTriggers(inv: UniversalInventoryState): ReplenishmentAlert[] {
  const alerts: ReplenishmentAlert[] = [];
  for (const policy of Object.values(inv.replenishmentPolicies)) {
    const summary = getLocationStockSummary(inv, policy.locationId, policy.itemId);
    if (summary.available <= policy.minThreshold) {
      const gap = Math.max(policy.reorderQuantity, policy.targetParLevel - summary.available);
      alerts.push({
        policyId: policy.policyId,
        locationId: policy.locationId,
        ownerId: policy.ownerId,
        itemId: policy.itemId,
        availableQuantity: summary.available,
        minThreshold: policy.minThreshold,
        recommendedOrderQuantity: normalizePhysicalQty(gap),
        preferredSupplierLocationId: policy.preferredSupplierLocationId,
      });
    }
  }
  return alerts.sort((a, b) => a.policyId.localeCompare(b.policyId));
}

export function getInventoryValuationSummary(inv: UniversalInventoryState): InventoryValuationSummary {
  const byAssetClass: Record<InventoryAssetClass, { units: number; valueUsd: number }> = {
    RAW_MATERIAL: { units: 0, valueUsd: 0 },
    WORK_IN_PROGRESS: { units: 0, valueUsd: 0 },
    FINISHED_GOOD: { units: 0, valueUsd: 0 },
    CONSUMABLE: { units: 0, valueUsd: 0 },
    FIXED_ASSET: { units: 0, valueUsd: 0 },
  };
  const byOwnerType: Partial<Record<InventoryOwnerType, { units: number; valueUsd: number }>> = {};

  let totalOnHandUnits = 0;
  let totalReservedUnits = 0;
  let totalAvailableUnits = 0;
  let totalQuarantinedUnits = 0;
  let totalInventoryValueUsd = 0;

  for (const lot of Object.values(inv.lots)) {
    if (lot.quantity <= 0) continue;
    const lotValueUsd = Math.round(lot.quantity * lot.unitCostUsd);
    totalOnHandUnits += lot.quantity;
    totalReservedUnits += lot.reservedQuantity;
    if (lot.quarantined || lot.condition === 'EXPIRED' || lot.condition === 'DAMAGED') {
      totalQuarantinedUnits += lot.quantity;
    } else {
      totalAvailableUnits += Math.max(0, lot.quantity - lot.reservedQuantity);
      totalInventoryValueUsd += lotValueUsd;
    }

    byAssetClass[lot.assetClass].units = normalizePhysicalQty(byAssetClass[lot.assetClass].units + lot.quantity);
    byAssetClass[lot.assetClass].valueUsd += lotValueUsd;

    const ownerBucket = byOwnerType[lot.ownerType] ?? { units: 0, valueUsd: 0 };
    ownerBucket.units = normalizePhysicalQty(ownerBucket.units + lot.quantity);
    ownerBucket.valueUsd += lotValueUsd;
    byOwnerType[lot.ownerType] = ownerBucket;
  }

  let totalFixedAssetNetBookValueUsd = 0;
  for (const asset of Object.values(inv.fixedAssets)) {
    if (asset.operationalStatus === 'DECOMMISSIONED') continue;
    byAssetClass.FIXED_ASSET.units += 1;
    byAssetClass.FIXED_ASSET.valueUsd += asset.netBookValueUsd;
    totalFixedAssetNetBookValueUsd += asset.netBookValueUsd;
  }

  return {
    totalOnHandUnits: normalizePhysicalQty(totalOnHandUnits),
    totalReservedUnits: normalizePhysicalQty(totalReservedUnits),
    totalAvailableUnits: normalizePhysicalQty(totalAvailableUnits),
    totalQuarantinedUnits: normalizePhysicalQty(totalQuarantinedUnits),
    totalInventoryValueUsd,
    totalFixedAssetNetBookValueUsd,
    byAssetClass,
    byOwnerType,
  };
}

/**
 * Verifies strict physical inventory conservation and invariant integrity:
 *   1. No negative or non-finite lot quantities
 *   2. Reserved quantity never exceeds lot quantity
 *   3. Total active reservations match lot reserved quantities
 *   4. Location slot usage does not exceed storage capacity
 *   5. Sum(all lot quantities) === Received - Consumed - SpoiledDisposed
 */
export function verifyPhysicalConservation(inv: UniversalInventoryState): {
  ok: boolean;
  totalLotUnits: number;
  expectedLotUnits: number;
  reasons: string[];
} {
  const reasons: string[] = [];
  let totalLotUnits = 0;
  const reservedByLot: Record<string, number> = {};

  for (const res of Object.values(inv.reservations)) {
    if (res.status === 'ACTIVE') {
      reservedByLot[res.lotId] = normalizePhysicalQty((reservedByLot[res.lotId] ?? 0) + res.quantity);
    }
  }

  for (const lot of Object.values(inv.lots)) {
    if (!Number.isFinite(lot.quantity) || lot.quantity < 0) {
      reasons.push(`Lot '${lot.lotId}' has negative or invalid quantity (${lot.quantity}).`);
    }
    if (!Number.isFinite(lot.reservedQuantity) || lot.reservedQuantity < 0) {
      reasons.push(`Lot '${lot.lotId}' has invalid reservedQuantity (${lot.reservedQuantity}).`);
    }
    if (lot.reservedQuantity > lot.quantity + 1e-6) {
      reasons.push(`Lot '${lot.lotId}' reserved (${lot.reservedQuantity}) exceeds quantity (${lot.quantity}).`);
    }
    const expectedRes = reservedByLot[lot.lotId] ?? 0;
    if (Math.abs(lot.reservedQuantity - expectedRes) > 1e-5) {
      reasons.push(`Lot '${lot.lotId}' reservation mismatch (${lot.reservedQuantity} != ${expectedRes}).`);
    }
    if (!UNIVERSAL_ITEM_MAP[lot.itemId]) {
      reasons.push(`Lot '${lot.lotId}' references unknown item '${lot.itemId}'.`);
    }
    totalLotUnits += Math.max(0, lot.quantity);
  }

  for (const loc of Object.values(inv.locations)) {
    const used = getLocationUsedSlots(inv, loc.locationId);
    if (used > loc.capacitySlots + 1e-5) {
      reasons.push(`Location '${loc.locationId}' exceeded capacity (${used} > ${loc.capacitySlots}).`);
    }
  }

  totalLotUnits = normalizePhysicalQty(totalLotUnits);
  const expectedLotUnits = normalizePhysicalQty(
    inv.totalCumulativeReceivedUnits - inv.totalCumulativeConsumedUnits - inv.totalCumulativeSpoiledUnits
  );
  if (Math.abs(totalLotUnits - expectedLotUnits) > 1e-3) {
    reasons.push(
      `Physical conservation drift: on-hand ${totalLotUnits} !== expected ${expectedLotUnits} (received ${inv.totalCumulativeReceivedUnits} - consumed ${inv.totalCumulativeConsumedUnits} - spoiled ${inv.totalCumulativeSpoiledUnits}).`
    );
  }

  return {
    ok: reasons.length === 0,
    totalLotUnits,
    expectedLotUnits,
    reasons,
  };
}

/**
 * Advances due In-Transit shipments and evaluates perishable spoilage during simulation ticks.
 */
export function advanceUniversalInventoryTick(
  inv: UniversalInventoryState,
  nowMs: number,
  options: { powerAvailable?: boolean; logisticsAvailable?: boolean } = {}
): UniversalInventoryState {
  let current = inv;
  const logisticsUp = options.logisticsAvailable ?? true;

  // 1. Auto-arrive due shipments when logistics network is online
  if (logisticsUp) {
    const dueShipments = Object.values(current.shipments)
      .filter((s) => s.status === 'IN_TRANSIT' && s.etaAt <= nowMs)
      .sort((a, b) => a.etaAt - b.etaAt || a.shipmentId.localeCompare(b.shipmentId));

    for (const shipment of dueShipments) {
      const res = receiveInventoryShipment(current, {
        idempotencyKey: `auto-arrive:${shipment.shipmentId}`,
        correlationId: shipment.correlationId,
        actorId: 'system:logistics_arrival',
        shipmentId: shipment.shipmentId,
        damagedOrLostQuantity: 0,
        timestamp: nowMs,
      });
      if (res.ok) {
        current = res.state;
      }
    }
  }

  // 2. Evaluate perishable spoilage & expiration quarantine
  const spoilage = evaluatePerishableSpoilage(current, nowMs, {
    powerAvailable: options.powerAvailable,
  });
  current = spoilage.state;

  // 3. Depreciate fixed assets daily
  const dep = depreciateFixedAssets(current, nowMs);
  current = dep.state;

  return current;
}

/**
 * Synchronizes delta changes from legacy `supplyChain` and `research.materials`
 * into the authoritative Universal Inventory ledger without ever double-counting
 * or breaking legacy saves.
 */
export function syncLegacyStateToUniversalInventory(
  state: GameState,
  nowMs: number
): UniversalInventoryState {
  let inv = state.universalInventory ?? createInitialUniversalInventoryState(nowMs);

  const syncLocationItemDelta = (params: {
    itemId: string;
    locationId: string;
    targetQty: number;
    unitCostUsd?: number;
    originRef: string;
    consumePurpose: string;
    minStep: number;
    actorId: string;
    correlationId: string;
  }) => {
    const def = getUniversalItemDef(params.itemId);
    const loc = inv.locations[params.locationId];
    if (!def || !loc) return;
    const summary = getLocationStockSummary(inv, params.locationId, params.itemId);
    const delta = normalizePhysicalQty(params.targetQty - summary.onHand);
    if (delta >= params.minStep) {
      const usedSlots = getLocationUsedSlots(inv, params.locationId);
      const remainingSlots = Math.max(0, loc.capacitySlots - usedSlots);
      const maxAddable = Math.floor(remainingSlots / Math.max(1, def.unitStorageSlots));
      const qtyToAdd = normalizePhysicalQty(Math.min(delta, maxAddable));
      if (qtyToAdd >= params.minStep) {
        const res = receiveAuthorizedStock(inv, {
          idempotencyKey: `sync-in:${params.itemId}:${params.locationId}:${inv.nextSequence}:${Math.round(qtyToAdd)}`,
          correlationId: params.correlationId,
          actorId: params.actorId,
          itemId: params.itemId,
          locationId: params.locationId,
          quantity: qtyToAdd,
          unitCostUsd: params.unitCostUsd,
          originType: 'MIGRATION_SYNC',
          originReference: params.originRef,
          timestamp: nowMs,
        });
        if (res.ok) inv = res.state;
      }
    } else if (delta <= -params.minStep) {
      const qtyToConsume = normalizePhysicalQty(Math.min(-delta, summary.available));
      if (qtyToConsume >= params.minStep) {
        const res = consumeInventoryStock(inv, {
          idempotencyKey: `sync-out:${params.itemId}:${params.locationId}:${inv.nextSequence}:${Math.round(qtyToConsume)}`,
          correlationId: params.correlationId,
          actorId: params.actorId,
          itemId: params.itemId,
          locationId: params.locationId,
          quantity: qtyToConsume,
          purpose: params.consumePurpose,
          timestamp: nowMs,
        });
        if (res.ok) inv = res.state;
      }
    }
  };

  // Sync Research Materials into loc:corp:research_vault
  for (const mat of RESEARCH_MATERIALS) {
    const legacyQty = Math.max(0, Math.floor(toNumberClamped(state.research?.materials?.[mat.id])));
    syncLocationItemDelta({
      itemId: mat.id,
      locationId: CANONICAL_LOCATIONS.RESEARCH_VAULT,
      targetQty: legacyQty,
      originRef: `research.materials.${mat.id}`,
      consumePurpose: 'research_material_usage',
      minStep: 0.001,
      actorId: 'system:inventory_sync',
      correlationId: `sync-rm:${mat.id}`,
    });
  }

  // Sync physical Supply Chain warehouse & retail stocks for chains mapped in catalogue
  for (const chain of SUPPLY_CHAINS) {
    if (!getUniversalItemDef(chain.productId)) continue;
    const scState = state.supplyChain?.[chain.id];
    if (!scState) continue;
    const unitCostUsd = Math.max(1, Math.round(toNumberClamped(chain.unitProductionCost)));

    syncLocationItemDelta({
      itemId: chain.productId,
      locationId: CANONICAL_LOCATIONS.CORP_WAREHOUSE,
      targetQty: Math.max(0, normalizePhysicalQty(toNumberClamped(scState.warehouseInventory))),
      unitCostUsd,
      originRef: `supplyChain.${chain.id}.warehouse`,
      consumePurpose: 'supply_chain_dispatch_or_liquidation',
      minStep: 1,
      actorId: 'system:supply_chain_sync',
      correlationId: `sync-sc:${chain.id}`,
    });

    syncLocationItemDelta({
      itemId: chain.productId,
      locationId: CANONICAL_LOCATIONS.RETAILER_STOREFRONT,
      targetQty: Math.max(0, normalizePhysicalQty(toNumberClamped(scState.retailInventory))),
      unitCostUsd,
      originRef: `supplyChain.${chain.id}.retail`,
      consumePurpose: 'supply_chain_retail_sale',
      minStep: 1,
      actorId: 'system:supply_chain_sync',
      correlationId: `sync-sc:${chain.id}`,
    });
  }

  return inv;
}

export function serializeUniversalInventoryState(
  inv: UniversalInventoryState | undefined
): UniversalInventoryState | undefined {
  if (!inv) return undefined;
  const recentReservations = Object.values(inv.reservations)
    .slice(-MAX_RESERVATION_HISTORY)
    .reduce<Record<string, StockReservation>>((acc, r) => {
      acc[r.reservationId] = r;
      return acc;
    }, {});
  const recentShipments = Object.values(inv.shipments)
    .slice(-MAX_SHIPMENT_HISTORY)
    .reduce<Record<string, InTransitShipment>>((acc, s) => {
      acc[s.shipmentId] = s;
      return acc;
    }, {});
  return {
    ...inv,
    reservations: recentReservations,
    shipments: recentShipments,
    ledger: inv.ledger.slice(-MAX_INVENTORY_LEDGER_ENTRIES),
    auditTrail: inv.auditTrail.slice(-MAX_INVENTORY_AUDIT_ENTRIES),
  };
}

export function deserializeUniversalInventoryState(
  raw: unknown,
  fallbackNowMs = Date.now()
): UniversalInventoryState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<UniversalInventoryState>;
  const defaults = createInitialUniversalInventoryState(fallbackNowMs);
  return {
    version: 1,
    catalogueVersion: typeof obj.catalogueVersion === 'string' ? obj.catalogueVersion : INVENTORY_CATALOGUE_VERSION,
    nextSequence: Math.max(1, Math.floor(Number(obj.nextSequence) || 1)),
    locations:
      obj.locations && typeof obj.locations === 'object'
        ? { ...defaults.locations, ...obj.locations }
        : defaults.locations,
    lots: obj.lots && typeof obj.lots === 'object' ? obj.lots : {},
    reservations: obj.reservations && typeof obj.reservations === 'object' ? obj.reservations : {},
    shipments: obj.shipments && typeof obj.shipments === 'object' ? obj.shipments : {},
    replenishmentPolicies:
      obj.replenishmentPolicies && typeof obj.replenishmentPolicies === 'object'
        ? obj.replenishmentPolicies
        : {},
    fixedAssets: obj.fixedAssets && typeof obj.fixedAssets === 'object' ? obj.fixedAssets : {},
    ledger: Array.isArray(obj.ledger) ? obj.ledger.slice(-MAX_INVENTORY_LEDGER_ENTRIES) : [],
    auditTrail: Array.isArray(obj.auditTrail) ? obj.auditTrail.slice(-MAX_INVENTORY_AUDIT_ENTRIES) : [],
    processedIdempotencyKeys:
      obj.processedIdempotencyKeys && typeof obj.processedIdempotencyKeys === 'object'
        ? obj.processedIdempotencyKeys
        : {},
    totalCumulativeReceivedUnits: normalizePhysicalQty(Number(obj.totalCumulativeReceivedUnits) || 0),
    totalCumulativeConsumedUnits: normalizePhysicalQty(Number(obj.totalCumulativeConsumedUnits) || 0),
    totalCumulativeSpoiledUnits: normalizePhysicalQty(Number(obj.totalCumulativeSpoiledUnits) || 0),
    lastEvaluatedAt: Math.max(0, Math.floor(Number(obj.lastEvaluatedAt) || fallbackNowMs)),
    lastDepreciatedDay: Math.max(0, Math.floor(Number(obj.lastDepreciatedDay) || defaults.lastDepreciatedDay)),
  };
}
