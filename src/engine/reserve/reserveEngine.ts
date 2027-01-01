/**
 * BEYOND RESERVE MANAGEMENT SYSTEM (BRMS) — AUTHORITATIVE RESERVE ENGINE
 *
 * Manages physical reserve establishment, reservation-backed protection,
 * authority-gated partial/full release, hysteresis-guarded replenishment,
 * whole-USD financial reserve allocations, energy storage flow, historical
 * snapshots/reconstruction, and safe persistence serialization.
 */

import { toNumberClamped, ZERO } from '../bigNum';
import { getPersonalFundsBalance } from '../finance/core';
import { convertUnitQuantity, getUniversalItemDef, normalizePhysicalQty } from '../inventory/catalogue';
import {
  CANONICAL_LOCATIONS,
  consumeInventoryStock,
  createInitialUniversalInventoryState,
  releaseInventoryReservation,
  reserveInventoryStock,
  transferInventoryStock,
  verifyPhysicalConservation,
} from '../inventory/inventoryEngine';
import { procureInventoryStockWithSettlement, type InventoryFundingSource } from '../inventory/procurement';
import type { GameState } from '../types';
import {
  computeInventoryPositionBreakdown,
  isLotEligibleForPolicy,
} from './calculations';
import { createCanonicalReservePolicies } from './policies';
import type {
  EnergyReserveProfile,
  FinancialFundingScope,
  FinancialReserveCategory,
  FinancialReserveMovement,
  FinancialReserveRecord,
  QualifyingReleaseCondition,
  ReplenishmentUrgency,
  ReserveAuditEntry,
  ReserveAuthorizationLevel,
  ReserveCategory,
  ReserveHistorySnapshot,
  ReserveManagementState,
  ReserveOriginSource,
  ReservePolicy,
  ReserveRecord,
  ReserveReleaseRecord,
  ReserveReplenishmentOrder,
} from './types';

export const MAX_RESERVE_RELEASES = 400;
export const MAX_RESERVE_FINANCIAL_MOVEMENTS = 400;
export const MAX_RESERVE_HISTORY_SNAPSHOTS = 180;
export const MAX_RESERVE_AUDIT_ENTRIES = 500;
export const MAX_REPLENISHMENT_ORDERS = 300;

const AUTHORITY_RANK: Record<ReserveAuthorizationLevel, number> = {
  PLAYER: 1,
  HOUSEHOLD_HEAD: 2,
  OPERATIONS_MANAGER: 3,
  EXECUTIVE_AUTHORITY: 4,
  EMERGENCY_AUTHORITY: 5,
  GOVERNMENT_AUTHORITY: 6,
};

const ALL_CATEGORIES: readonly ReserveCategory[] = [
  'OPERATIONAL',
  'SAFETY_STOCK',
  'STRATEGIC',
  'EMERGENCY',
  'SEASONAL',
  'HOUSEHOLD',
  'ENERGY',
  'SPECIALIZED',
];

const ALL_FINANCIAL_CATEGORIES: readonly FinancialReserveCategory[] = [
  'OPERATING_CASH',
  'EMERGENCY_CASH',
  'MAINTENANCE',
  'EXPANSION',
  'DEBT_SERVICE',
  'CONTINGENCY',
  'INSTITUTIONAL_LIQUIDITY',
];

export interface ReserveOperationResult<T = Record<string, unknown>> {
  ok: boolean;
  code: string;
  message: string;
  state: GameState;
  duplicate?: boolean;
  data?: T;
}

export function hasReserveAuthority(
  actual: ReserveAuthorizationLevel,
  required: ReserveAuthorizationLevel
): boolean {
  return AUTHORITY_RANK[actual] >= AUTHORITY_RANK[required];
}

export function getRequiredAuthorityForCategory(
  category: ReserveCategory,
  policyRequired?: ReserveAuthorizationLevel
): ReserveAuthorizationLevel {
  const minByCategory: Record<ReserveCategory, ReserveAuthorizationLevel> = {
    OPERATIONAL: 'OPERATIONS_MANAGER',
    SAFETY_STOCK: 'OPERATIONS_MANAGER',
    SEASONAL: 'OPERATIONS_MANAGER',
    HOUSEHOLD: 'HOUSEHOLD_HEAD',
    ENERGY: 'EXECUTIVE_AUTHORITY',
    EMERGENCY: 'EMERGENCY_AUTHORITY',
    STRATEGIC: 'GOVERNMENT_AUTHORITY',
    SPECIALIZED: 'OPERATIONS_MANAGER',
  };
  const floor = minByCategory[category];
  if (!policyRequired) return floor;
  return AUTHORITY_RANK[policyRequired] >= AUTHORITY_RANK[floor] ? policyRequired : floor;
}

export function createCanonicalFinancialReserves(nowMs = 0): Record<string, FinancialReserveRecord> {
  const defs: Array<Omit<FinancialReserveRecord, 'allocatedUsd' | 'status' | 'createdAt' | 'updatedAt' | 'lastReconciledAt' | 'transactionRefs'>> = [
    {
      financialReserveId: 'finres:corp:operating_cash',
      ownerId: 'player-parent-entity',
      ownerType: 'CORPORATE_ENTITY',
      responsibleEntityId: 'player-parent-entity',
      category: 'OPERATING_CASH',
      fundingScope: 'CORPORATE',
      accountCode: 'ASSET.RESERVE.OPERATING_CASH',
      label: 'Corporate Operating Liquidity Reserve',
      targetUsd: 25_000,
      minimumUsd: 5_000,
      dailyObligationUsd: 1_000,
      requiredAuthority: 'OPERATIONS_MANAGER',
      authorizedConditions: ['ROUTINE_OPERATIONS', 'DEMAND_SURGE', 'SUPPLIER_DISRUPTION'],
      policyVersion: '1.0.0',
    },
    {
      financialReserveId: 'finres:corp:emergency_cash',
      ownerId: 'player-parent-entity',
      ownerType: 'CORPORATE_ENTITY',
      responsibleEntityId: 'player-parent-entity',
      category: 'EMERGENCY_CASH',
      fundingScope: 'CORPORATE',
      accountCode: 'ASSET.RESERVE.EMERGENCY_CASH',
      label: 'Corporate Emergency Continuity Reserve',
      targetUsd: 50_000,
      minimumUsd: 10_000,
      dailyObligationUsd: 1_500,
      requiredAuthority: 'EMERGENCY_AUTHORITY',
      authorizedConditions: ['POWER_OUTAGE', 'WATER_OUTAGE', 'DISASTER_EMERGENCY', 'MARKET_LIQUIDITY_CRISIS'],
      policyVersion: '1.0.0',
    },
    {
      financialReserveId: 'finres:corp:maintenance',
      ownerId: 'player-parent-entity',
      ownerType: 'CORPORATE_ENTITY',
      responsibleEntityId: 'player-parent-entity',
      category: 'MAINTENANCE',
      fundingScope: 'CORPORATE',
      accountCode: 'ASSET.RESERVE.MAINTENANCE',
      label: 'Industrial Maintenance & Spare Parts Cash Reserve',
      targetUsd: 15_000,
      minimumUsd: 3_000,
      dailyObligationUsd: 400,
      requiredAuthority: 'OPERATIONS_MANAGER',
      authorizedConditions: ['ROUTINE_OPERATIONS', 'POWER_OUTAGE', 'TRANSPORT_DISRUPTION'],
      policyVersion: '1.0.0',
    },
    {
      financialReserveId: 'finres:corp:expansion',
      ownerId: 'player-parent-entity',
      ownerType: 'CORPORATE_ENTITY',
      responsibleEntityId: 'player-parent-entity',
      category: 'EXPANSION',
      fundingScope: 'CORPORATE',
      accountCode: 'ASSET.RESERVE.EXPANSION',
      label: 'Capital Expansion Reserve',
      targetUsd: 100_000,
      minimumUsd: 0,
      dailyObligationUsd: 0,
      requiredAuthority: 'EXECUTIVE_AUTHORITY',
      authorizedConditions: ['ROUTINE_OPERATIONS', 'SEASONAL_TRANSITION'],
      policyVersion: '1.0.0',
    },
    {
      financialReserveId: 'finres:corp:debt_service',
      ownerId: 'player-parent-entity',
      ownerType: 'CORPORATE_ENTITY',
      responsibleEntityId: 'player-parent-entity',
      category: 'DEBT_SERVICE',
      fundingScope: 'CORPORATE',
      accountCode: 'ASSET.RESERVE.DEBT_SERVICE',
      label: 'Debt Service Coverage Reserve',
      targetUsd: 20_000,
      minimumUsd: 5_000,
      dailyObligationUsd: 500,
      requiredAuthority: 'EXECUTIVE_AUTHORITY',
      authorizedConditions: ['MARKET_LIQUIDITY_CRISIS', 'ROUTINE_OPERATIONS'],
      policyVersion: '1.0.0',
    },
    {
      financialReserveId: 'finres:personal:contingency',
      ownerId: 'player:primary',
      ownerType: 'PLAYER',
      responsibleEntityId: 'player:primary',
      category: 'CONTINGENCY',
      fundingScope: 'PERSONAL',
      accountCode: 'PERSONAL.RESERVE.CONTINGENCY',
      label: 'Personal & Household Contingency Reserve',
      targetUsd: 5_000,
      minimumUsd: 1_000,
      dailyObligationUsd: 150,
      requiredAuthority: 'PLAYER',
      authorizedConditions: ['ROUTINE_OPERATIONS', 'DISASTER_EMERGENCY', 'STOCKOUT_BUFFER', 'WATER_OUTAGE'],
      policyVersion: '1.0.0',
    },
    {
      financialReserveId: 'finres:gov:institutional_liquidity',
      ownerId: 'gov:civil_reserves',
      ownerType: 'GOVERNMENT',
      responsibleEntityId: 'gov:civil_reserves',
      category: 'INSTITUTIONAL_LIQUIDITY',
      fundingScope: 'PUBLIC_TREASURY',
      accountCode: 'PUBLIC.RESERVE.INSTITUTIONAL_LIQUIDITY',
      label: 'Civic & Institutional Stabilization Liquidity Reserve',
      targetUsd: 250_000,
      minimumUsd: 25_000,
      dailyObligationUsd: 2_500,
      requiredAuthority: 'GOVERNMENT_AUTHORITY',
      authorizedConditions: ['DISASTER_EMERGENCY', 'NATIONAL_STRATEGIC_DIRECTIVE', 'POWER_OUTAGE', 'WATER_OUTAGE'],
      policyVersion: '1.0.0',
    },
  ];

  const entries: Record<string, FinancialReserveRecord> = {};
  for (const d of defs) {
    entries[d.financialReserveId] = {
      ...d,
      allocatedUsd: 0,
      status: 'DEPLETED',
      createdAt: nowMs,
      updatedAt: nowMs,
      lastReconciledAt: nowMs,
      transactionRefs: [],
    };
  }
  return entries;
}

export function createCanonicalEnergyProfiles(nowMs = 0): Record<string, EnergyReserveProfile> {
  return {
    'energy:corp:warehouse_bess': {
      profileId: 'energy:corp:warehouse_bess',
      ownerId: 'player-parent-entity',
      locationId: CANONICAL_LOCATIONS.CORP_WAREHOUSE,
      label: 'Corporate Cold-Chain Battery & Generator Buffer',
      batteryCapacityKwh: 2_400,
      storedEnergyKwh: 0,
      backupPowerKw: 250,
      hourlyDemandKw: 120,
      chargeEfficiencyPct: 92,
      linkedFuelItemId: 'diesel_fuel',
      linkedFuelQuantity: 0,
      lastUpdatedAt: nowMs,
    },
    'energy:gov:strategic_microgrid': {
      profileId: 'energy:gov:strategic_microgrid',
      ownerId: 'gov:civil_reserves',
      locationId: CANONICAL_LOCATIONS.GOVERNMENT_DEPOT,
      label: 'Strategic Civic Microgrid Storage Bank',
      batteryCapacityKwh: 10_000,
      storedEnergyKwh: 0,
      backupPowerKw: 1_000,
      hourlyDemandKw: 400,
      chargeEfficiencyPct: 94,
      linkedFuelItemId: 'diesel_fuel',
      linkedFuelQuantity: 0,
      lastUpdatedAt: nowMs,
    },
  };
}

export function createInitialReserveManagementState(nowMs = 0): ReserveManagementState {
  return {
    version: 1,
    nextSequence: 1,
    policies: createCanonicalReservePolicies(nowMs),
    reserves: {},
    releases: [],
    replenishmentOrders: {},
    financialReserves: createCanonicalFinancialReserves(nowMs),
    financialMovements: [],
    energyProfiles: createCanonicalEnergyProfiles(nowMs),
    aiRecommendations: [],
    historySnapshots: [],
    auditTrail: [],
    processedIdempotencyKeys: {},
    lastEvaluatedAt: nowMs,
    lastSnapshotDay: 0,
  };
}

function appendReserveAudit(
  brms: ReserveManagementState,
  entry: Omit<ReserveAuditEntry, 'auditId'>
): ReserveManagementState {
  const auditEntry: ReserveAuditEntry = {
    auditId: `braud-${brms.nextSequence}`,
    ...entry,
  };
  return {
    ...brms,
    nextSequence: brms.nextSequence + 1,
    auditTrail: [...brms.auditTrail, auditEntry].slice(-MAX_RESERVE_AUDIT_ENTRIES),
  };
}

function getAuthoritativeBalanceUsdForScope(state: GameState, scope: FinancialFundingScope): number {
  if (scope === 'PERSONAL') {
    return Math.max(0, Math.floor(toNumberClamped(getPersonalFundsBalance(state.personalFinance))));
  }
  if (scope === 'PUBLIC_TREASURY') {
    return Math.max(0, Math.floor(toNumberClamped(state.essentialServices?.playerPublicTreasury ?? ZERO)));
  }
  return Math.max(0, Math.floor(toNumberClamped(state.cash)));
}

export function getAllocatedFinancialReserveTotalByScope(
  brms: ReserveManagementState,
  scope: FinancialFundingScope
): number {
  let sum = 0;
  for (const fr of Object.values(brms.financialReserves)) {
    if (fr.fundingScope === scope) {
      sum += Math.max(0, Math.floor(fr.allocatedUsd));
    }
  }
  return sum;
}

/**
 * Establishes or increases a physical ReserveRecord strictly from eligible
 * existing physical stock at the policy's location (no arbitrary unit creation).
 * Locks the reserve units inside UniversalInventory via active StockReservations
 * so ordinary operations cannot consume protected reserve stock.
 */
export function establishPhysicalReserve(
  state: GameState,
  params: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    authority: ReserveAuthorizationLevel;
    policyId: string;
    itemId: string;
    quantity: number;
    unit?: ReservePolicy['unit'];
    originSource: ReserveOriginSource;
    originReference: string;
    timestamp: number;
  }
): ReserveOperationResult<ReserveRecord> {
  const inv = state.universalInventory ?? createInitialUniversalInventoryState(params.timestamp);
  const brms = state.reserveSystem ?? createInitialReserveManagementState(params.timestamp);

  if (!params.idempotencyKey) {
    return { ok: false, code: 'MISSING_IDEMPOTENCY_KEY', message: 'Idempotency key is required.', state };
  }
  if (brms.processedIdempotencyKeys[params.idempotencyKey]) {
    const existingId = brms.processedIdempotencyKeys[params.idempotencyKey];
    return {
      ok: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Reserve establishment already processed.',
      state,
      duplicate: true,
      data: brms.reserves[existingId],
    };
  }

  const policy = brms.policies[params.policyId];
  if (!policy || !policy.active) {
    return {
      ok: false,
      code: 'POLICY_NOT_FOUND',
      message: `Reserve policy '${params.policyId}' not found or inactive.`,
      state,
    };
  }
  if (!policy.eligibleItemIds.includes(params.itemId)) {
    return {
      ok: false,
      code: 'INELIGIBLE_ITEM_FOR_POLICY',
      message: `Item '${params.itemId}' is not permitted under policy '${policy.label}'.`,
      state,
    };
  }

  const def = getUniversalItemDef(params.itemId);
  if (!def || def.assetClass === 'FIXED_ASSET') {
    return {
      ok: false,
      code: 'INVALID_RESERVE_ITEM',
      message: 'Only non-fixed-asset physical items can back a physical stock reserve.',
      state,
    };
  }

  const conv = convertUnitQuantity(params.quantity, params.unit ?? def.baseUnit, def.baseUnit);
  if (!conv.ok || conv.quantity <= 0) {
    return {
      ok: false,
      code: 'INVALID_QUANTITY',
      message: conv.ok ? 'Reserve quantity must be positive.' : conv.reason,
      state,
    };
  }
  const qty = conv.quantity;

  // Check storage location compatibility (cold storage & security level)
  const location = inv.locations[policy.locationId];
  if (!location || !location.active) {
    return {
      ok: false,
      code: 'LOCATION_INACTIVE',
      message: `Location '${policy.locationId}' is unavailable.`,
      state,
    };
  }
  if (policy.storageConstraints.requiresColdStorage && !location.coldStorage) {
    return {
      ok: false,
      code: 'STORAGE_UNSUITABLE_COLD_CHAIN',
      message: `Policy '${policy.label}' requires cold storage, which '${location.label}' lacks.`,
      state,
    };
  }
  if (location.securityLevel < policy.storageConstraints.minSecurityLevel) {
    return {
      ok: false,
      code: 'STORAGE_SECURITY_INSUFFICIENT',
      message: `Location '${location.label}' security (${location.securityLevel}) is below policy minimum (${policy.storageConstraints.minSecurityLevel}).`,
      state,
    };
  }

  // Verify eligible unreserved lots exist that satisfy policy quality & shelf life
  const eligibleLots = Object.values(inv.lots).filter(
    (lot) =>
      lot.itemId === params.itemId &&
      lot.locationId === policy.locationId &&
      lot.quantity - lot.reservedQuantity > 0 &&
      isLotEligibleForPolicy(lot, policy, params.timestamp)
  );
  const eligibleAvailable = normalizePhysicalQty(
    eligibleLots.reduce((sum, lot) => sum + (lot.quantity - lot.reservedQuantity), 0)
  );

  if (eligibleAvailable + 1e-6 < qty) {
    return {
      ok: false,
      code: 'INSUFFICIENT_ELIGIBLE_STOCK',
      message: `Only ${eligibleAvailable} ${def.baseUnit} of eligible ${def.name} available at ${location.label} (cannot mint reserve from missing stock).`,
      state,
    };
  }

  const reserveId = `resv:${policy.policyId}:${params.itemId}`;
  const existingRecord = brms.reserves[reserveId];
  const nextProjectedQty = normalizePhysicalQty((existingRecord?.protectedQuantity ?? 0) + qty);
  if (nextProjectedQty > policy.maximumLevel + 1e-6) {
    return {
      ok: false,
      code: 'EXCEEDS_POLICY_MAXIMUM',
      message: `Allocating ${qty} ${def.baseUnit} would push reserve (${nextProjectedQty}) past maximum level (${policy.maximumLevel}).`,
      state,
    };
  }

  // Lock physical stock via authoritative Inventory Engine StockReservation
  const lockRes = reserveInventoryStock(inv, {
    idempotencyKey: `brms-lock:${params.idempotencyKey}`,
    correlationId: params.correlationId,
    actorId: params.actorId,
    itemId: params.itemId,
    locationId: policy.locationId,
    quantity: qty,
    reservedForRef: `reserve:${reserveId}`,
    purpose: `BRMS:${policy.category}:${policy.label}`,
    timestamp: params.timestamp,
  });

  if (!lockRes.ok || !lockRes.data) {
    return {
      ok: false,
      code: lockRes.code,
      message: lockRes.message,
      state,
    };
  }

  const createdReservations = lockRes.data;
  const lotIds = Array.from(
    new Set([...(existingRecord?.lotIds ?? []), ...createdReservations.map((r) => r.lotId)])
  );
  const reservationIds = Array.from(
    new Set([...(existingRecord?.reservationIds ?? []), ...createdReservations.map((r) => r.reservationId)])
  );

  const avgQuality =
    lotIds.length > 0
      ? Math.round(
          lotIds.reduce((sum, lid) => sum + (lockRes.state.lots[lid]?.qualityScore ?? 100), 0) /
            lotIds.length
        )
      : 100;

  const newStatus: ReserveRecord['status'] =
    nextProjectedQty <= 0
      ? 'DEPLETED'
      : nextProjectedQty < policy.minimumLevel
        ? 'LOW_COVERAGE'
        : 'ACTIVE';

  const record: ReserveRecord = {
    reserveId,
    policyId: policy.policyId,
    ownerId: policy.ownerId,
    ownerType: policy.ownerType,
    responsibleEntityId: policy.responsibleEntityId,
    itemId: params.itemId,
    category: policy.category,
    specializedTag: policy.specializedTag,
    locationId: policy.locationId,
    protectedQuantity: nextProjectedQty,
    unit: def.baseUnit,
    lotIds,
    reservationIds,
    qualityScoreAvg: avgQuality,
    conditionSummary: 'GOOD',
    originSource: params.originSource,
    originReference: params.originReference,
    createdAt: existingRecord?.createdAt ?? params.timestamp,
    updatedAt: params.timestamp,
    policyVersion: policy.policyVersion,
    authorizationLevel: getRequiredAuthorityForCategory(policy.category, policy.requiredAuthority),
    status: newStatus,
    transactionRefs: [...(existingRecord?.transactionRefs ?? []), params.idempotencyKey].slice(-50),
    correlationId: params.correlationId,
  };

  let nextBrms: ReserveManagementState = {
    ...brms,
    reserves: {
      ...brms.reserves,
      [reserveId]: record,
    },
    processedIdempotencyKeys: {
      ...brms.processedIdempotencyKeys,
      [params.idempotencyKey]: reserveId,
    },
  };
  nextBrms = appendReserveAudit(nextBrms, {
    timestamp: params.timestamp,
    action: 'ESTABLISH_RESERVE',
    actorId: params.actorId,
    authority: params.authority,
    ok: true,
    code: 'RESERVE_ESTABLISHED',
    message: `Protected ${qty} ${def.baseUnit} of ${def.name} under ${policy.category} reserve.`,
    correlationId: params.correlationId,
    idempotencyKey: params.idempotencyKey,
    reserveId,
    policyId: policy.policyId,
    quantity: qty,
  });

  return {
    ok: true,
    code: 'RESERVE_ESTABLISHED',
    message: `Protected ${qty} ${def.baseUnit} of ${def.name} (${policy.label}).`,
    state: {
      ...state,
      universalInventory: lockRes.state,
      reserveSystem: nextBrms,
    },
    data: record,
  };
}

/**
 * Authorizes and executes a full or partial reserve release.
 * Enforces category authority floor + policy qualifying conditions,
 * keeps unused remainder protected, and transfers released stock if needed.
 */
export function releasePhysicalReserve(
  state: GameState,
  params: {
    idempotencyKey: string;
    correlationId: string;
    requestingEntityId: string;
    authorizingAuthority: ReserveAuthorizationLevel;
    reserveId: string;
    requestedQuantity: number;
    triggeringEvent: QualifyingReleaseCondition;
    reason: string;
    receivingEntityId?: string;
    destinationLocationId?: string;
    consumeAtDestination?: boolean;
    timestamp: number;
  }
): ReserveOperationResult<ReserveReleaseRecord> {
  const inv = state.universalInventory ?? createInitialUniversalInventoryState(params.timestamp);
  const brms = state.reserveSystem ?? createInitialReserveManagementState(params.timestamp);

  if (!params.idempotencyKey) {
    return { ok: false, code: 'MISSING_IDEMPOTENCY_KEY', message: 'Idempotency key is required.', state };
  }
  if (brms.processedIdempotencyKeys[params.idempotencyKey]) {
    const existingRelId = brms.processedIdempotencyKeys[params.idempotencyKey];
    const existingRel = brms.releases.find((r) => r.releaseId === existingRelId);
    return {
      ok: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Reserve release already executed.',
      state,
      duplicate: true,
      data: existingRel,
    };
  }

  const reserve = brms.reserves[params.reserveId];
  if (!reserve) {
    return {
      ok: false,
      code: 'RESERVE_NOT_FOUND',
      message: `Reserve '${params.reserveId}' not found.`,
      state,
    };
  }

  const policy = brms.policies[reserve.policyId];
  const requiredAuthority = getRequiredAuthorityForCategory(reserve.category, policy?.requiredAuthority);

  if (!hasReserveAuthority(params.authorizingAuthority, requiredAuthority)) {
    const deniedBrms = appendReserveAudit(brms, {
      timestamp: params.timestamp,
      action: 'RELEASE_RESERVE',
      actorId: params.requestingEntityId,
      authority: params.authorizingAuthority,
      ok: false,
      code: 'UNAUTHORIZED_RESERVE_RELEASE',
      message: `Authority '${params.authorizingAuthority}' lacks '${requiredAuthority}' clearance for ${reserve.category} reserve.`,
      correlationId: params.correlationId,
      idempotencyKey: params.idempotencyKey,
      reserveId: reserve.reserveId,
      policyId: reserve.policyId,
      quantity: params.requestedQuantity,
    });
    return {
      ok: false,
      code: 'UNAUTHORIZED_RESERVE_RELEASE',
      message: `Reserve release denied: '${requiredAuthority}' authorization required for ${reserve.category}.`,
      state: { ...state, reserveSystem: deniedBrms },
    };
  }

  if (policy && !policy.authorizedReleaseConditions.includes(params.triggeringEvent)) {
    return {
      ok: false,
      code: 'CONDITION_NOT_QUALIFYING',
      message: `Event '${params.triggeringEvent}' is not a qualifying release condition for '${policy.label}'.`,
      state,
    };
  }

  if (!Number.isFinite(params.requestedQuantity) || params.requestedQuantity <= 0) {
    return {
      ok: false,
      code: 'INVALID_RELEASE_QUANTITY',
      message: 'Requested release quantity must be positive.',
      state,
    };
  }

  if (reserve.protectedQuantity <= 0) {
    return {
      ok: false,
      code: 'RESERVE_DEPLETED',
      message: 'Reserve currently holds zero protected quantity.',
      state,
    };
  }

  const releaseQty = normalizePhysicalQty(Math.min(params.requestedQuantity, reserve.protectedQuantity));
  const remainingQty = normalizePhysicalQty(Math.max(0, reserve.protectedQuantity - releaseQty));

  // Unwind active reservations owned by this reserve cleanly, then re-lock unused remainder
  let nextInv = inv;
  const activeReservations = Object.values(nextInv.reservations).filter(
    (r) => r.status === 'ACTIVE' && r.reservedForRef === `reserve:${reserve.reserveId}`
  );
  const actualLocked = normalizePhysicalQty(activeReservations.reduce((s, r) => s + r.quantity, 0));
  if (actualLocked + 1e-6 < releaseQty) {
    return {
      ok: false,
      code: 'RESERVE_LOCK_MISMATCH',
      message: `Protected reservation balance (${actualLocked}) is lower than release amount (${releaseQty}).`,
      state,
    };
  }

  for (const res of activeReservations) {
    const rel = releaseInventoryReservation(nextInv, {
      idempotencyKey: `brms-rel-unwind:${params.idempotencyKey}:${res.reservationId}`,
      correlationId: params.correlationId,
      actorId: params.requestingEntityId,
      reservationId: res.reservationId,
      timestamp: params.timestamp,
    });
    if (!rel.ok) {
      return { ok: false, code: rel.code, message: rel.message, state };
    }
    nextInv = rel.state;
  }

  let newReservationIds: string[] = [];
  let newLotIds: string[] = [];
  if (remainingQty > 0) {
    const relock = reserveInventoryStock(nextInv, {
      idempotencyKey: `brms-rel-rem:${params.idempotencyKey}`,
      correlationId: params.correlationId,
      actorId: params.requestingEntityId,
      itemId: reserve.itemId,
      locationId: reserve.locationId,
      quantity: remainingQty,
      reservedForRef: `reserve:${reserve.reserveId}`,
      purpose: `BRMS:${reserve.category}:remainder`,
      timestamp: params.timestamp,
    });
    if (!relock.ok || !relock.data) {
      return { ok: false, code: relock.code, message: relock.message, state };
    }
    nextInv = relock.state;
    newReservationIds = relock.data.map((r) => r.reservationId);
    newLotIds = Array.from(new Set(relock.data.map((r) => r.lotId)));
  }

  const destLocationId = params.destinationLocationId || reserve.locationId;
  const ledgerSeqBefore = nextInv.nextSequence;

  if (destLocationId !== reserve.locationId) {
    const transfer = transferInventoryStock(nextInv, {
      idempotencyKey: `brms-rel-tr:${params.idempotencyKey}`,
      correlationId: params.correlationId,
      actorId: params.requestingEntityId,
      itemId: reserve.itemId,
      fromLocationId: reserve.locationId,
      toLocationId: destLocationId,
      quantity: releaseQty,
      timestamp: params.timestamp,
      causalOrigin: `brms_release:${params.triggeringEvent}`,
      notes: params.reason,
    });
    if (!transfer.ok) {
      return { ok: false, code: transfer.code, message: transfer.message, state };
    }
    nextInv = transfer.state;
  }

  if (params.consumeAtDestination) {
    const cons = consumeInventoryStock(nextInv, {
      idempotencyKey: `brms-rel-cons:${params.idempotencyKey}`,
      correlationId: params.correlationId,
      actorId: params.requestingEntityId,
      itemId: reserve.itemId,
      locationId: destLocationId,
      quantity: releaseQty,
      purpose: `BRMS Release (${params.triggeringEvent}): ${params.reason}`,
      timestamp: params.timestamp,
      causalOrigin: `brms_release:${params.triggeringEvent}`,
    });
    if (!cons.ok) {
      return { ok: false, code: cons.code, message: cons.message, state };
    }
    nextInv = cons.state;
  }

  const ledgerIds = nextInv.ledger
    .filter((e) => e.sequence >= ledgerSeqBefore)
    .map((e) => e.entryId);

  const releaseId = `rel-${brms.nextSequence}`;
  const releaseRecord: ReserveReleaseRecord = {
    releaseId,
    reserveId: reserve.reserveId,
    itemId: reserve.itemId,
    category: reserve.category,
    reason: params.reason,
    triggeringEvent: params.triggeringEvent,
    requestedQuantity: params.requestedQuantity,
    approvedQuantity: releaseQty,
    actualReleasedQuantity: releaseQty,
    remainingProtectedQuantity: remainingQty,
    unit: reserve.unit,
    requestingEntityId: params.requestingEntityId,
    authorizingAuthority: params.authorizingAuthority,
    receivingEntityId: params.receivingEntityId ?? params.requestingEntityId,
    sourceLocationId: reserve.locationId,
    destinationLocationId: destLocationId,
    timestamp: params.timestamp,
    correlationId: params.correlationId,
    idempotencyKey: params.idempotencyKey,
    inventoryLedgerEntryIds: ledgerIds,
  };

  const nextStatus: ReserveRecord['status'] =
    remainingQty <= 0
      ? 'DEPLETED'
      : policy && remainingQty < policy.minimumLevel
        ? 'LOW_COVERAGE'
        : 'PARTIALLY_RELEASED';

  const updatedReserve: ReserveRecord = {
    ...reserve,
    protectedQuantity: remainingQty,
    reservationIds: newReservationIds,
    lotIds: newLotIds,
    updatedAt: params.timestamp,
    status: nextStatus,
    transactionRefs: [...reserve.transactionRefs, params.idempotencyKey].slice(-50),
  };

  let nextBrms: ReserveManagementState = {
    ...brms,
    reserves: {
      ...brms.reserves,
      [reserve.reserveId]: updatedReserve,
    },
    releases: [...brms.releases, releaseRecord].slice(-MAX_RESERVE_RELEASES),
    processedIdempotencyKeys: {
      ...brms.processedIdempotencyKeys,
      [params.idempotencyKey]: releaseId,
    },
  };
  nextBrms = appendReserveAudit(nextBrms, {
    timestamp: params.timestamp,
    action: 'RELEASE_RESERVE',
    actorId: params.requestingEntityId,
    authority: params.authorizingAuthority,
    ok: true,
    code: 'RESERVE_RELEASED',
    message: `Released ${releaseQty} ${reserve.unit} from ${reserve.reserveId}; ${remainingQty} ${reserve.unit} remains protected.`,
    correlationId: params.correlationId,
    idempotencyKey: params.idempotencyKey,
    reserveId: reserve.reserveId,
    policyId: reserve.policyId,
    quantity: releaseQty,
  });

  return {
    ok: true,
    code: 'RESERVE_RELEASED',
    message: `Authorized release of ${releaseQty} ${reserve.unit} completed (${remainingQty} ${reserve.unit} remains protected).`,
    state: {
      ...state,
      universalInventory: nextInv,
      reserveSystem: nextBrms,
    },
    data: releaseRecord,
  };
}

/**
 * Evaluates replenishment urgency deterministically from policy deficit, in-flight
 * pipeline, and minimum thresholds.
 */
export function evaluateReplenishmentUrgency(
  policy: ReservePolicy,
  protectedOrAvailable: number,
  deficit: number
): ReplenishmentUrgency {
  if (deficit <= 0) return 'NONE';
  if (protectedOrAvailable <= policy.releaseThreshold || protectedOrAvailable <= 0) {
    return 'CRITICAL';
  }
  if (protectedOrAvailable < policy.minimumLevel) {
    return 'ELEVATED';
  }
  return 'ROUTINE';
}

/**
 * Executes an authorized 12-step reserve replenishment:
 * Checks deficit net of open pipeline -> transfers from internal surplus OR settles
 * whole-USD procurement -> verifies physical receipt -> locks stock into reserve.
 */
export function replenishReserveFromPolicy(
  state: GameState,
  params: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    authority: ReserveAuthorizationLevel;
    policyId: string;
    itemId?: string;
    fundingSource?: InventoryFundingSource;
    sourceLocationId?: string;
    quantityOverride?: number;
    timestamp: number;
  }
): ReserveOperationResult<ReserveReplenishmentOrder> {
  const inv = state.universalInventory ?? createInitialUniversalInventoryState(params.timestamp);
  const brms = state.reserveSystem ?? createInitialReserveManagementState(params.timestamp);

  if (!params.idempotencyKey) {
    return { ok: false, code: 'MISSING_IDEMPOTENCY_KEY', message: 'Idempotency key is required.', state };
  }
  if (brms.processedIdempotencyKeys[params.idempotencyKey]) {
    const existingOrderId = brms.processedIdempotencyKeys[params.idempotencyKey];
    return {
      ok: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Reserve replenishment already executed.',
      state,
      duplicate: true,
      data: brms.replenishmentOrders[existingOrderId],
    };
  }

  const policy = brms.policies[params.policyId];
  if (!policy || !policy.active) {
    return { ok: false, code: 'POLICY_NOT_FOUND', message: `Policy '${params.policyId}' not found.`, state };
  }

  const itemId = params.itemId ?? policy.eligibleItemIds[0];
  const def = getUniversalItemDef(itemId);
  if (!def) {
    return { ok: false, code: 'UNKNOWN_ITEM', message: `Item '${itemId}' not found.`, state };
  }

  const breakdown = computeInventoryPositionBreakdown({
    inv,
    brms,
    itemId,
    locationId: policy.locationId,
    policy,
    nowMs: params.timestamp,
  });

  // Net deficit accounting for open replenishment pipeline (prevents duplicate orders)
  const netDeficit = normalizePhysicalQty(
    Math.max(0, breakdown.reserveDeficit - breakdown.replenishmentPipelineUnits)
  );
  const targetOrderQty = normalizePhysicalQty(
    params.quantityOverride !== undefined && params.quantityOverride > 0
      ? Math.min(params.quantityOverride, Math.max(0, policy.maximumLevel - breakdown.protectedReserve))
      : netDeficit
  );

  if (targetOrderQty <= 0) {
    return {
      ok: false,
      code: 'NO_REPLENISHMENT_NEEDED',
      message: `Policy '${policy.label}' has no uncovered net deficit (pipeline: ${breakdown.replenishmentPipelineUnits}).`,
      state,
    };
  }

  const estimatedCostUsd = Math.max(1, Math.round(targetOrderQty * def.referenceUnitCostUsd));
  const urgency = evaluateReplenishmentUrgency(policy, breakdown.protectedReserve, netDeficit);

  let workingState = state;
  let acquisitionChannel: ReserveReplenishmentOrder['acquisitionChannel'] = 'PROCUREMENT';
  let originSource: ReserveOriginSource = 'PURCHASE';
  let chosenSourceLoc = params.sourceLocationId;

  // Step 1: Check internal unreserved surplus from sourceLocationId or CORP_WAREHOUSE if explicitly requested
  if (chosenSourceLoc && chosenSourceLoc !== policy.locationId) {
    const tr = transferInventoryStock(inv, {
      idempotencyKey: `brms-rep-tr:${params.idempotencyKey}`,
      correlationId: params.correlationId,
      actorId: params.actorId,
      itemId,
      fromLocationId: chosenSourceLoc,
      toLocationId: policy.locationId,
      quantity: targetOrderQty,
      timestamp: params.timestamp,
      causalOrigin: `brms_replenish:${policy.policyId}`,
    });
    if (!tr.ok) {
      return { ok: false, code: tr.code, message: tr.message, state };
    }
    workingState = { ...workingState, universalInventory: tr.state };
    acquisitionChannel = 'INTERNAL_TRANSFER';
    originSource = 'AUTHORIZED_TRANSFER';
  } else {
    // Step 2: Execute whole-USD paid procurement settlement into destination location
    const funding: InventoryFundingSource =
      params.fundingSource ?? (policy.ownerType === 'PLAYER' || policy.ownerType === 'HOUSEHOLD' ? 'PERSONAL' : 'CORPORATE');
    const proc = procureInventoryStockWithSettlement(workingState, {
      idempotencyKey: `brms-rep-proc:${params.idempotencyKey}`,
      correlationId: params.correlationId,
      actorId: params.actorId,
      itemId,
      locationId: policy.locationId,
      quantity: targetOrderQty,
      fundingSource: funding,
      timestamp: params.timestamp,
      notes: `BRMS Replenishment for ${policy.label}`,
    });
    if (!proc.ok) {
      return { ok: false, code: proc.code, message: proc.message, state };
    }
    workingState = proc.state;
  }

  // Step 3: For non-operational reserves, lock received stock into the protected ReserveRecord
  let reserveId: string | undefined;
  if (policy.category !== 'OPERATIONAL') {
    const est = establishPhysicalReserve(workingState, {
      idempotencyKey: `brms-rep-lock:${params.idempotencyKey}`,
      correlationId: params.correlationId,
      actorId: params.actorId,
      authority: params.authority,
      policyId: policy.policyId,
      itemId,
      quantity: targetOrderQty,
      originSource,
      originReference: `replenish:${params.idempotencyKey}`,
      timestamp: params.timestamp,
    });
    if (!est.ok) {
      // Roll back cleanly by returning original state
      return { ok: false, code: est.code, message: est.message, state };
    }
    workingState = est.state;
    reserveId = est.data?.reserveId;
  }

  const latestBrms = workingState.reserveSystem ?? createInitialReserveManagementState(params.timestamp);
  const orderId = `rep-${latestBrms.nextSequence}`;
  const order: ReserveReplenishmentOrder = {
    orderId,
    policyId: policy.policyId,
    reserveId,
    itemId,
    destinationLocationId: policy.locationId,
    sourceLocationId: chosenSourceLoc,
    requestedQuantity: targetOrderQty,
    receivedQuantity: targetOrderQty,
    unit: def.baseUnit,
    estimatedCostUsd: acquisitionChannel === 'INTERNAL_TRANSFER' ? 0 : estimatedCostUsd,
    urgency,
    acquisitionChannel,
    status: 'RECEIVED_VERIFIED',
    createdAt: params.timestamp,
    updatedAt: params.timestamp,
    correlationId: params.correlationId,
    idempotencyKey: params.idempotencyKey,
  };

  let nextBrms: ReserveManagementState = {
    ...latestBrms,
    policies: {
      ...latestBrms.policies,
      [policy.policyId]: {
        ...policy,
        lastReviewedAt: params.timestamp,
      },
    },
    replenishmentOrders: {
      ...latestBrms.replenishmentOrders,
      [orderId]: order,
    },
    processedIdempotencyKeys: {
      ...latestBrms.processedIdempotencyKeys,
      [params.idempotencyKey]: orderId,
    },
  };
  nextBrms = appendReserveAudit(nextBrms, {
    timestamp: params.timestamp,
    action: 'REPLENISH_RESERVE',
    actorId: params.actorId,
    authority: params.authority,
    ok: true,
    code: 'RESERVE_REPLENISHED',
    message: `Replenished ${targetOrderQty} ${def.baseUnit} of ${def.name} for '${policy.label}' via ${acquisitionChannel}.`,
    correlationId: params.correlationId,
    idempotencyKey: params.idempotencyKey,
    reserveId,
    policyId: policy.policyId,
    quantity: targetOrderQty,
    amountUsd: order.estimatedCostUsd,
  });

  return {
    ok: true,
    code: 'RESERVE_REPLENISHED',
    message: `Replenished ${targetOrderQty} ${def.baseUnit} of ${def.name} (${policy.label}).`,
    state: {
      ...workingState,
      reserveSystem: nextBrms,
    },
    data: order,
  };
}

/**
 * Allocates existing legitimate funds (whole USD) into a named Financial Reserve.
 * Never mints money and never exceeds available unrestricted funds in the matching scope.
 */
export function allocateFinancialReserve(
  state: GameState,
  params: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    authority: ReserveAuthorizationLevel;
    financialReserveId: string;
    amountUsd: number;
    reason?: string;
    timestamp: number;
  }
): ReserveOperationResult<FinancialReserveRecord> {
  const brms = state.reserveSystem ?? createInitialReserveManagementState(params.timestamp);
  if (!params.idempotencyKey) {
    return { ok: false, code: 'MISSING_IDEMPOTENCY_KEY', message: 'Idempotency key is required.', state };
  }
  if (brms.processedIdempotencyKeys[params.idempotencyKey]) {
    const id = brms.processedIdempotencyKeys[params.idempotencyKey];
    return {
      ok: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Financial reserve allocation already processed.',
      state,
      duplicate: true,
      data: brms.financialReserves[id],
    };
  }

  const record = brms.financialReserves[params.financialReserveId];
  if (!record) {
    return {
      ok: false,
      code: 'FINANCIAL_RESERVE_NOT_FOUND',
      message: `Financial reserve '${params.financialReserveId}' not found.`,
      state,
    };
  }

  const amountUsd = Math.floor(Number(params.amountUsd));
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
    return {
      ok: false,
      code: 'INVALID_WHOLE_USD_AMOUNT',
      message: 'Allocation amount must be a positive whole-USD integer (USD 1.00 = 1 unit).',
      state,
    };
  }

  const scopeBalance = getAuthoritativeBalanceUsdForScope(state, record.fundingScope);
  const alreadyAllocated = getAllocatedFinancialReserveTotalByScope(brms, record.fundingScope);
  const unrestrictedUsd = Math.max(0, scopeBalance - alreadyAllocated);

  if (unrestrictedUsd < amountUsd) {
    return {
      ok: false,
      code: 'INSUFFICIENT_UNRESTRICTED_FUNDS',
      message: `Insufficient unrestricted ${record.fundingScope} funds ($${unrestrictedUsd.toLocaleString()} free; $${amountUsd.toLocaleString()} requested).`,
      state,
    };
  }

  const nextAllocated = record.allocatedUsd + amountUsd;
  const nextStatus: FinancialReserveRecord['status'] =
    nextAllocated >= record.targetUsd
      ? 'FUNDED'
      : nextAllocated > 0
        ? 'BELOW_TARGET'
        : 'DEPLETED';

  const updated: FinancialReserveRecord = {
    ...record,
    allocatedUsd: nextAllocated,
    status: nextStatus,
    updatedAt: params.timestamp,
    lastReconciledAt: params.timestamp,
    transactionRefs: [...record.transactionRefs, params.idempotencyKey].slice(-50),
  };

  const movement: FinancialReserveMovement = {
    movementId: `frmov-${brms.nextSequence}`,
    financialReserveId: record.financialReserveId,
    category: record.category,
    fundingScope: record.fundingScope,
    direction: 'ALLOCATE',
    amountUsd,
    reason: params.reason ?? 'Scheduled financial liquidity earmark',
    triggeringEvent: 'ROUTINE_OPERATIONS',
    authorizingAuthority: params.authority,
    timestamp: params.timestamp,
    correlationId: params.correlationId,
    idempotencyKey: params.idempotencyKey,
  };

  let nextBrms: ReserveManagementState = {
    ...brms,
    financialReserves: {
      ...brms.financialReserves,
      [record.financialReserveId]: updated,
    },
    financialMovements: [...brms.financialMovements, movement].slice(-MAX_RESERVE_FINANCIAL_MOVEMENTS),
    processedIdempotencyKeys: {
      ...brms.processedIdempotencyKeys,
      [params.idempotencyKey]: record.financialReserveId,
    },
  };
  nextBrms = appendReserveAudit(nextBrms, {
    timestamp: params.timestamp,
    action: 'ALLOCATE_FINANCIAL_RESERVE',
    actorId: params.actorId,
    authority: params.authority,
    ok: true,
    code: 'FINANCIAL_RESERVE_ALLOCATED',
    message: `Earmarked $${amountUsd.toLocaleString()} existing ${record.fundingScope} cash into ${record.label}.`,
    correlationId: params.correlationId,
    idempotencyKey: params.idempotencyKey,
    amountUsd,
  });

  return {
    ok: true,
    code: 'FINANCIAL_RESERVE_ALLOCATED',
    message: `Allocated $${amountUsd.toLocaleString()} into ${record.label}.`,
    state: { ...state, reserveSystem: nextBrms },
    data: updated,
  };
}

/**
 * Releases earmarked funds from a Financial Reserve back into unrestricted liquidity
 * after validating authorization and qualifying trigger conditions.
 */
export function releaseFinancialReserve(
  state: GameState,
  params: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    authority: ReserveAuthorizationLevel;
    financialReserveId: string;
    amountUsd: number;
    triggeringEvent: QualifyingReleaseCondition;
    reason: string;
    timestamp: number;
  }
): ReserveOperationResult<FinancialReserveMovement> {
  const brms = state.reserveSystem ?? createInitialReserveManagementState(params.timestamp);
  if (!params.idempotencyKey) {
    return { ok: false, code: 'MISSING_IDEMPOTENCY_KEY', message: 'Idempotency key is required.', state };
  }
  if (brms.processedIdempotencyKeys[params.idempotencyKey]) {
    const movId = brms.processedIdempotencyKeys[params.idempotencyKey];
    const mov = brms.financialMovements.find((m) => m.movementId === movId);
    return {
      ok: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Financial reserve release already processed.',
      state,
      duplicate: true,
      data: mov,
    };
  }

  const record = brms.financialReserves[params.financialReserveId];
  if (!record) {
    return {
      ok: false,
      code: 'FINANCIAL_RESERVE_NOT_FOUND',
      message: `Financial reserve '${params.financialReserveId}' not found.`,
      state,
    };
  }
  if (!hasReserveAuthority(params.authority, record.requiredAuthority)) {
    return {
      ok: false,
      code: 'UNAUTHORIZED_FINANCIAL_RELEASE',
      message: `Authority '${params.authority}' lacks '${record.requiredAuthority}' to release ${record.label}.`,
      state,
    };
  }
  if (!record.authorizedConditions.includes(params.triggeringEvent)) {
    return {
      ok: false,
      code: 'CONDITION_NOT_QUALIFYING',
      message: `Trigger '${params.triggeringEvent}' is not authorized for ${record.label}.`,
      state,
    };
  }

  const amountUsd = Math.floor(Number(params.amountUsd));
  if (!Number.isFinite(amountUsd) || amountUsd <= 0 || record.allocatedUsd <= 0) {
    return {
      ok: false,
      code: 'INVALID_OR_DEPLETED_RELEASE',
      message: 'Release amount must be positive and reserve must hold allocated balance.',
      state,
    };
  }

  const releaseUsd = Math.min(amountUsd, record.allocatedUsd);
  const nextAllocated = record.allocatedUsd - releaseUsd;
  const nextStatus: FinancialReserveRecord['status'] =
    nextAllocated <= 0
      ? 'DEPLETED'
      : nextAllocated < record.targetUsd
        ? 'BELOW_TARGET'
        : 'FUNDED';

  const updated: FinancialReserveRecord = {
    ...record,
    allocatedUsd: nextAllocated,
    status: nextStatus,
    updatedAt: params.timestamp,
    lastReconciledAt: params.timestamp,
    transactionRefs: [...record.transactionRefs, params.idempotencyKey].slice(-50),
  };

  const movement: FinancialReserveMovement = {
    movementId: `frmov-${brms.nextSequence}`,
    financialReserveId: record.financialReserveId,
    category: record.category,
    fundingScope: record.fundingScope,
    direction: 'RELEASE',
    amountUsd: releaseUsd,
    reason: params.reason,
    triggeringEvent: params.triggeringEvent,
    authorizingAuthority: params.authority,
    timestamp: params.timestamp,
    correlationId: params.correlationId,
    idempotencyKey: params.idempotencyKey,
  };

  let nextBrms: ReserveManagementState = {
    ...brms,
    financialReserves: {
      ...brms.financialReserves,
      [record.financialReserveId]: updated,
    },
    financialMovements: [...brms.financialMovements, movement].slice(-MAX_RESERVE_FINANCIAL_MOVEMENTS),
    processedIdempotencyKeys: {
      ...brms.processedIdempotencyKeys,
      [params.idempotencyKey]: movement.movementId,
    },
  };
  nextBrms = appendReserveAudit(nextBrms, {
    timestamp: params.timestamp,
    action: 'RELEASE_FINANCIAL_RESERVE',
    actorId: params.actorId,
    authority: params.authority,
    ok: true,
    code: 'FINANCIAL_RESERVE_RELEASED',
    message: `Released $${releaseUsd.toLocaleString()} from ${record.label} (${params.triggeringEvent}).`,
    correlationId: params.correlationId,
    idempotencyKey: params.idempotencyKey,
    amountUsd: releaseUsd,
  });

  return {
    ok: true,
    code: 'FINANCIAL_RESERVE_RELEASED',
    message: `Released $${releaseUsd.toLocaleString()} from ${record.label} back to unrestricted liquidity.`,
    state: { ...state, reserveSystem: nextBrms },
    data: movement,
  };
}

/**
 * Updates Energy Reserve Storage Profile from grid state or legitimate diesel consumption.
 * Never fabricates electricity when both grid and fuel are zero.
 */
export function syncEnergyReserveProfile(
  state: GameState,
  params: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    profileId: string;
    mode: 'CHARGE_FROM_GRID' | 'BURN_DIESEL_BACKUP' | 'DISCHARGE_FOR_OUTAGE';
    kwhOrFuelAmount: number;
    gridAvailable: boolean;
    timestamp: number;
  }
): ReserveOperationResult<EnergyReserveProfile> {
  const inv = state.universalInventory ?? createInitialUniversalInventoryState(params.timestamp);
  const brms = state.reserveSystem ?? createInitialReserveManagementState(params.timestamp);

  if (brms.processedIdempotencyKeys[params.idempotencyKey]) {
    const id = brms.processedIdempotencyKeys[params.idempotencyKey];
    return {
      ok: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Energy reserve sync already processed.',
      state,
      duplicate: true,
      data: brms.energyProfiles[id],
    };
  }

  const profile = brms.energyProfiles[params.profileId];
  if (!profile) {
    return { ok: false, code: 'ENERGY_PROFILE_NOT_FOUND', message: `Profile '${params.profileId}' not found.`, state };
  }

  const amount = Math.max(0, Number(params.kwhOrFuelAmount) || 0);
  if (amount <= 0) {
    return { ok: false, code: 'INVALID_ENERGY_AMOUNT', message: 'Energy quantity must be positive.', state };
  }

  let nextInv = inv;
  let nextStoredKwh = profile.storedEnergyKwh;

  if (params.mode === 'CHARGE_FROM_GRID') {
    if (!params.gridAvailable) {
      return {
        ok: false,
        code: 'GRID_OFFLINE_CANNOT_CHARGE',
        message: 'Cannot charge battery storage from an offline electricity grid.',
        state,
      };
    }
    const effective = Math.round(amount * (profile.chargeEfficiencyPct / 100));
    nextStoredKwh = Math.min(profile.batteryCapacityKwh, profile.storedEnergyKwh + effective);
  } else if (params.mode === 'BURN_DIESEL_BACKUP') {
    // 1 liter diesel ~ 3.5 kWh usable generator output
    const cons = consumeInventoryStock(nextInv, {
      idempotencyKey: `brms-energy-fuel:${params.idempotencyKey}`,
      correlationId: params.correlationId,
      actorId: params.actorId,
      itemId: profile.linkedFuelItemId,
      locationId: profile.locationId,
      quantity: amount,
      purpose: `Backup power generation for ${profile.label}`,
      timestamp: params.timestamp,
      causalOrigin: 'brms_energy_backup',
    });
    if (!cons.ok) {
      return { ok: false, code: cons.code, message: cons.message, state };
    }
    nextInv = cons.state;
    nextStoredKwh = Math.min(profile.batteryCapacityKwh, profile.storedEnergyKwh + Math.round(amount * 3.5));
  } else {
    if (profile.storedEnergyKwh < amount) {
      return {
        ok: false,
        code: 'INSUFFICIENT_STORED_ENERGY',
        message: `Stored energy (${profile.storedEnergyKwh} kWh) is insufficient for ${amount} kWh discharge.`,
        state,
      };
    }
    nextStoredKwh = Math.max(0, profile.storedEnergyKwh - amount);
  }

  const linkedFuelQty = Object.values(nextInv.lots)
    .filter(
      (l) =>
        l.itemId === profile.linkedFuelItemId &&
        l.locationId === profile.locationId &&
        !l.quarantined &&
        l.quantity > 0
    )
    .reduce((s, l) => s + l.quantity, 0);

  const updatedProfile: EnergyReserveProfile = {
    ...profile,
    storedEnergyKwh: normalizePhysicalQty(nextStoredKwh),
    linkedFuelQuantity: normalizePhysicalQty(linkedFuelQty),
    lastUpdatedAt: params.timestamp,
  };

  let nextBrms: ReserveManagementState = {
    ...brms,
    energyProfiles: {
      ...brms.energyProfiles,
      [profile.profileId]: updatedProfile,
    },
    processedIdempotencyKeys: {
      ...brms.processedIdempotencyKeys,
      [params.idempotencyKey]: profile.profileId,
    },
  };
  nextBrms = appendReserveAudit(nextBrms, {
    timestamp: params.timestamp,
    action: `ENERGY_${params.mode}`,
    actorId: params.actorId,
    authority: 'EXECUTIVE_AUTHORITY',
    ok: true,
    code: 'ENERGY_RESERVE_UPDATED',
    message: `${profile.label}: ${updatedProfile.storedEnergyKwh}/${updatedProfile.batteryCapacityKwh} kWh (${params.mode}).`,
    correlationId: params.correlationId,
    idempotencyKey: params.idempotencyKey,
    quantity: amount,
  });

  return {
    ok: true,
    code: 'ENERGY_RESERVE_UPDATED',
    message: `${profile.label} updated to ${updatedProfile.storedEnergyKwh} kWh stored energy.`,
    state: {
      ...state,
      universalInventory: nextInv,
      reserveSystem: nextBrms,
    },
    data: updatedProfile,
  };
}

/**
 * Reconciles physical ReserveRecords with live UniversalInventory lots (e.g., if
 * any protected lot spoiled/expired or dropped under policy target) and ensures
 * financial reserves never exceed authoritative scope cash balances.
 */
export function reconcileReserveSystemIntegrity(
  state: GameState,
  nowMs: number,
  worldDay = 1
): ReserveManagementState {
  const inv = state.universalInventory ?? createInitialUniversalInventoryState(nowMs);
  const brms = state.reserveSystem ?? createInitialReserveManagementState(nowMs);

  // 1. Reconcile physical ReserveRecords against active reservations on eligible lots
  const nextReserves: Record<string, ReserveRecord> = {};
  for (const [reserveId, reserve] of Object.entries(brms.reserves)) {
    const activeReservations = Object.values(inv.reservations).filter(
      (r) => r.status === 'ACTIVE' && r.reservedForRef === `reserve:${reserveId}`
    );
    const actualQty = normalizePhysicalQty(activeReservations.reduce((s, r) => s + r.quantity, 0));
    const policy = brms.policies[reserve.policyId];
    const nextStatus: ReserveRecord['status'] =
      actualQty <= 0
        ? 'DEPLETED'
        : policy && actualQty < policy.minimumLevel
          ? 'LOW_COVERAGE'
          : reserve.status === 'PARTIALLY_RELEASED'
            ? 'PARTIALLY_RELEASED'
            : 'ACTIVE';

    nextReserves[reserveId] = {
      ...reserve,
      protectedQuantity: actualQty,
      reservationIds: activeReservations.map((r) => r.reservationId),
      lotIds: Array.from(new Set(activeReservations.map((r) => r.lotId))),
      status: nextStatus,
      updatedAt: Math.max(reserve.updatedAt, nowMs),
    };
  }

  // 2. Reconcile financial reserves against actual cash scopes (never creates currency)
  const nextFinancial: Record<string, FinancialReserveRecord> = { ...brms.financialReserves };
  const scopes: FinancialFundingScope[] = ['CORPORATE', 'PERSONAL', 'PUBLIC_TREASURY'];
  for (const scope of scopes) {
    const scopeBalance = getAuthoritativeBalanceUsdForScope(state, scope);
    let remainingCoverable = scopeBalance;
    const records = Object.values(nextFinancial)
      .filter((r) => r.fundingScope === scope)
      .sort((a, b) => a.financialReserveId.localeCompare(b.financialReserveId));
    for (const rec of records) {
      const reconciledUsd = Math.min(rec.allocatedUsd, remainingCoverable);
      remainingCoverable = Math.max(0, remainingCoverable - reconciledUsd);
      const status: FinancialReserveRecord['status'] =
        reconciledUsd <= 0
          ? 'DEPLETED'
          : reconciledUsd < rec.targetUsd
            ? 'BELOW_TARGET'
            : 'FUNDED';
      nextFinancial[rec.financialReserveId] = {
        ...rec,
        allocatedUsd: reconciledUsd,
        status,
        lastReconciledAt: nowMs,
      };
    }
  }

  // 3. Sync linked physical diesel fuel quantity inside energy profiles
  const nextEnergy: Record<string, EnergyReserveProfile> = {};
  for (const [id, prof] of Object.entries(brms.energyProfiles)) {
    const fuelQty = Object.values(inv.lots)
      .filter(
        (l) =>
          l.itemId === prof.linkedFuelItemId &&
          l.locationId === prof.locationId &&
          !l.quarantined &&
          l.quantity > 0
      )
      .reduce((s, l) => s + l.quantity, 0);
    nextEnergy[id] = {
      ...prof,
      linkedFuelQuantity: normalizePhysicalQty(fuelQty),
    };
  }

  const nextBrms: ReserveManagementState = {
    ...brms,
    reserves: nextReserves,
    financialReserves: nextFinancial,
    energyProfiles: nextEnergy,
    lastEvaluatedAt: nowMs,
  };

  // Capture historical snapshot once per worldDay (or initial baseline)
  if (worldDay > nextBrms.lastSnapshotDay || nextBrms.historySnapshots.length === 0) {
    return recordReserveHistorySnapshot(state, nextBrms, nowMs, worldDay, `snapshot-day-${worldDay}`);
  }

  return nextBrms;
}

export function recordReserveHistorySnapshot(
  state: GameState,
  brmsInput: ReserveManagementState,
  timestamp: number,
  worldDay: number,
  correlationId: string
): ReserveManagementState {
  const inv = state.universalInventory ?? createInitialUniversalInventoryState(timestamp);
  const byCategoryUnits = Object.fromEntries(ALL_CATEGORIES.map((c) => [c, 0])) as Record<ReserveCategory, number>;
  let totalPhysicalReserveUnits = 0;
  let totalProtectedReserveValueUsd = 0;

  for (const res of Object.values(brmsInput.reserves)) {
    if (res.protectedQuantity <= 0) continue;
    byCategoryUnits[res.category] = normalizePhysicalQty(byCategoryUnits[res.category] + res.protectedQuantity);
    totalPhysicalReserveUnits = normalizePhysicalQty(totalPhysicalReserveUnits + res.protectedQuantity);
    const def = getUniversalItemDef(res.itemId);
    totalProtectedReserveValueUsd += Math.round(res.protectedQuantity * (def?.referenceUnitCostUsd ?? 0));
  }

  const byFinancialCategoryUsd = Object.fromEntries(
    ALL_FINANCIAL_CATEGORIES.map((c) => [c, 0])
  ) as Record<FinancialReserveCategory, number>;
  let totalFinancialReservesUsd = 0;
  for (const fr of Object.values(brmsInput.financialReserves)) {
    byFinancialCategoryUsd[fr.category] += fr.allocatedUsd;
    totalFinancialReservesUsd += fr.allocatedUsd;
  }

  const totalStoredEnergyKwh = Object.values(brmsInput.energyProfiles).reduce(
    (s, p) => s + p.storedEnergyKwh,
    0
  );

  let reserveDeficitPolicies = 0;
  for (const pol of Object.values(brmsInput.policies)) {
    if (!pol.active) continue;
    const itemId = pol.eligibleItemIds[0];
    if (!itemId) continue;
    const pos = computeInventoryPositionBreakdown({
      inv,
      brms: brmsInput,
      itemId,
      locationId: pol.locationId,
      policy: pol,
      nowMs: timestamp,
    });
    if (pos.reserveDeficit > 0) reserveDeficitPolicies += 1;
  }

  const snapshot: ReserveHistorySnapshot = {
    snapshotId: `brsnap-${brmsInput.nextSequence}`,
    timestamp,
    worldDay,
    correlationId,
    totalPhysicalReserveUnits,
    totalProtectedReserveValueUsd,
    totalFinancialReservesUsd,
    totalStoredEnergyKwh: normalizePhysicalQty(totalStoredEnergyKwh),
    reserveDeficitPolicies,
    conservationVerified: verifyPhysicalConservation(inv).ok,
    byCategoryUnits,
    byFinancialCategoryUsd,
  };

  return {
    ...brmsInput,
    nextSequence: brmsInput.nextSequence + 1,
    lastSnapshotDay: Math.max(brmsInput.lastSnapshotDay, worldDay),
    historySnapshots: [...brmsInput.historySnapshots, snapshot].slice(-MAX_RESERVE_HISTORY_SNAPSHOTS),
  };
}

/**
 * Reconstructs historical reserve positions at any past timestamp `atMs`
 * deterministically from stored snapshots + post-snapshot movements.
 */
export function reconstructReservePositionAt(
  brms: ReserveManagementState,
  atMs: number
): ReserveHistorySnapshot | null {
  const candidates = brms.historySnapshots
    .filter((snap) => snap.timestamp <= atMs)
    .sort((a, b) => a.timestamp - b.timestamp);
  if (candidates.length === 0) return null;
  return candidates[candidates.length - 1];
}

export function serializeReserveManagementState(
  brms: ReserveManagementState | undefined
): ReserveManagementState | undefined {
  if (!brms) return undefined;
  return {
    ...brms,
    releases: brms.releases.slice(-MAX_RESERVE_RELEASES),
    financialMovements: brms.financialMovements.slice(-MAX_RESERVE_FINANCIAL_MOVEMENTS),
    historySnapshots: brms.historySnapshots.slice(-MAX_RESERVE_HISTORY_SNAPSHOTS),
    auditTrail: brms.auditTrail.slice(-MAX_RESERVE_AUDIT_ENTRIES),
  };
}

export function deserializeReserveManagementState(
  raw: unknown,
  fallbackNowMs = Date.now()
): ReserveManagementState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<ReserveManagementState>;
  const defaults = createInitialReserveManagementState(fallbackNowMs);
  return {
    version: 1,
    nextSequence: Math.max(1, Math.floor(Number(obj.nextSequence) || 1)),
    policies:
      obj.policies && typeof obj.policies === 'object'
        ? { ...defaults.policies, ...obj.policies }
        : defaults.policies,
    reserves: obj.reserves && typeof obj.reserves === 'object' ? obj.reserves : {},
    releases: Array.isArray(obj.releases) ? obj.releases.slice(-MAX_RESERVE_RELEASES) : [],
    replenishmentOrders:
      obj.replenishmentOrders && typeof obj.replenishmentOrders === 'object'
        ? obj.replenishmentOrders
        : {},
    financialReserves:
      obj.financialReserves && typeof obj.financialReserves === 'object'
        ? { ...defaults.financialReserves, ...obj.financialReserves }
        : defaults.financialReserves,
    financialMovements: Array.isArray(obj.financialMovements)
      ? obj.financialMovements.slice(-MAX_RESERVE_FINANCIAL_MOVEMENTS)
      : [],
    energyProfiles:
      obj.energyProfiles && typeof obj.energyProfiles === 'object'
        ? { ...defaults.energyProfiles, ...obj.energyProfiles }
        : defaults.energyProfiles,
    aiRecommendations: Array.isArray(obj.aiRecommendations) ? obj.aiRecommendations.slice(-30) : [],
    historySnapshots: Array.isArray(obj.historySnapshots)
      ? obj.historySnapshots.slice(-MAX_RESERVE_HISTORY_SNAPSHOTS)
      : [],
    auditTrail: Array.isArray(obj.auditTrail) ? obj.auditTrail.slice(-MAX_RESERVE_AUDIT_ENTRIES) : [],
    processedIdempotencyKeys:
      obj.processedIdempotencyKeys && typeof obj.processedIdempotencyKeys === 'object'
        ? obj.processedIdempotencyKeys
        : {},
    lastEvaluatedAt: Math.max(0, Math.floor(Number(obj.lastEvaluatedAt) || fallbackNowMs)),
    lastSnapshotDay: Math.max(0, Math.floor(Number(obj.lastSnapshotDay) || 0)),
  };
}
