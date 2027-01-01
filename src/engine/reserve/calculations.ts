/**
 * BEYOND RESERVE MANAGEMENT SYSTEM (BRMS) — PURE CALCULATION & POSITION ENGINE
 *
 * Implements explicit-unit, deterministic mathematical formulas for:
 *   - Reorder Point (ROP = Average Demand * Lead Time + Safety Stock)
 *   - Inventory Coverage (Eligible Available Quantity / Average Consumption Rate)
 *   - Non-negative Reserve Deficit & separate Reserve Surplus reporting
 *   - Bill-of-Materials Material Requirements (net of existing eligible inventory)
 *   - Financial Liquidity Coverage (unrestricted liquidity vs scheduled obligations)
 *   - Zero-Double-Counting Physical Inventory Position Breakdown
 */

import { convertUnitQuantity, getUniversalItemDef, normalizePhysicalQty } from '../inventory/catalogue';
import type {
  InventoryLot,
  LotConditionGrade,
  ProductionRecipeInput,
  UniversalInventoryState,
} from '../inventory/types';
import type {
  InventoryPositionBreakdown,
  ReserveManagementState,
  ReservePolicy,
} from './types';

const DAY_MS = 86_400_000;

const CONDITION_RANK: Record<LotConditionGrade, number> = {
  OPTIMAL: 4,
  GOOD: 3,
  DEGRADED: 2,
  DAMAGED: 1,
  EXPIRED: 0,
};

/**
 * Computes Reorder Point:
 * ROP = Average Daily Demand * Lead Time (days) + Safety Stock.
 */
export function computeReorderPoint(params: {
  averageDailyDemand: number;
  leadTimeDays: number;
  safetyStockUnits: number;
}): number {
  const demand = Math.max(0, Number.isFinite(params.averageDailyDemand) ? params.averageDailyDemand : 0);
  const lead = Math.max(0, Number.isFinite(params.leadTimeDays) ? params.leadTimeDays : 0);
  const safety = Math.max(0, Number.isFinite(params.safetyStockUnits) ? params.safetyStockUnits : 0);
  return normalizePhysicalQty(demand * lead + safety);
}

/**
 * Computes Inventory Coverage in days:
 * Coverage = Eligible Available Quantity / Average Consumption Rate (units/day).
 * Returns `null` when consumption rate is zero (undefined horizon rather than Infinity/NaN).
 */
export function computeInventoryCoverageDays(
  eligibleAvailableQuantity: number,
  averageConsumptionPerDay: number
): number | null {
  const qty = Math.max(0, Number.isFinite(eligibleAvailableQuantity) ? eligibleAvailableQuantity : 0);
  const rate = Number.isFinite(averageConsumptionPerDay) ? averageConsumptionPerDay : 0;
  if (rate <= 0) return null;
  return Math.round((qty / rate) * 100) / 100;
}

/**
 * Computes non-negative Reserve Deficit and separate Reserve Surplus:
 * Deficit = max(0, Target Reserve - Eligible Reserve Quantity)
 * Surplus = max(0, Eligible Reserve Quantity - Target Reserve)
 */
export function computeReserveGap(
  targetReserve: number,
  eligibleReserveQuantity: number
): { deficit: number; surplus: number } {
  const target = Math.max(0, Number.isFinite(targetReserve) ? targetReserve : 0);
  const actual = Math.max(0, Number.isFinite(eligibleReserveQuantity) ? eligibleReserveQuantity : 0);
  return {
    deficit: normalizePhysicalQty(Math.max(0, target - actual)),
    surplus: normalizePhysicalQty(Math.max(0, actual - target)),
  };
}

/**
 * Computes Material Requirements Planning (MRP) net of existing eligible inventory:
 * Required = Production Target * Consumption per Unit - Eligible Existing Inventory.
 */
export function computeMaterialRequirements(params: {
  productionTargetUnits: number;
  inputs: ProductionRecipeInput[];
  inv: UniversalInventoryState;
  locationId: string;
}): Array<{
  itemId: string;
  unit: string;
  grossRequired: number;
  eligibleOnHand: number;
  netProcurementRequired: number;
}> {
  const target = Math.max(0, Number.isFinite(params.productionTargetUnits) ? params.productionTargetUnits : 0);
  return params.inputs.map((inp) => {
    const def = getUniversalItemDef(inp.itemId);
    const baseUnit = def?.baseUnit ?? 'unit';
    const conv = convertUnitQuantity(
      Math.max(0, inp.quantityPerOutputUnit) * target,
      inp.unit ?? baseUnit,
      baseUnit
    );
    const grossRequired = conv.ok ? conv.quantity : 0;
    const eligibleOnHand = Object.values(params.inv.lots)
      .filter(
        (lot) =>
          lot.itemId === inp.itemId &&
          lot.locationId === params.locationId &&
          !lot.quarantined &&
          lot.condition !== 'EXPIRED' &&
          lot.condition !== 'DAMAGED' &&
          lot.quantity > lot.reservedQuantity
      )
      .reduce((sum, lot) => sum + (lot.quantity - lot.reservedQuantity), 0);

    const safeEligible = normalizePhysicalQty(eligibleOnHand);
    const netProcurementRequired = normalizePhysicalQty(Math.max(0, grossRequired - safeEligible));
    return {
      itemId: inp.itemId,
      unit: baseUnit,
      grossRequired,
      eligibleOnHand: safeEligible,
      netProcurementRequired,
    };
  });
}

/**
 * Evaluates whether a physical lot satisfies a reserve policy's quality and shelf-life thresholds.
 */
export function isLotEligibleForPolicy(
  lot: InventoryLot,
  policy: ReservePolicy,
  nowMs: number
): boolean {
  if (lot.quantity <= 0) return false;
  if (lot.quarantined) return false;
  if (lot.condition === 'EXPIRED' || lot.condition === 'DAMAGED') return false;
  if (lot.qualityScore < policy.qualityRequirements.minQualityScore) return false;
  if (CONDITION_RANK[lot.condition] < CONDITION_RANK[policy.qualityRequirements.minCondition]) {
    return false;
  }
  if (lot.expiresAt !== null && policy.qualityRequirements.minRemainingShelfLifeDays > 0) {
    const remainingDays = (lot.expiresAt - nowMs) / DAY_MS;
    if (remainingDays < policy.qualityRequirements.minRemainingShelfLifeDays) {
      return false;
    }
  }
  return true;
}

/**
 * Computes zero-double-counting Physical Stock Position Breakdown for an item at a location.
 * Strictly distinguishes:
 *   - Physical Stock (on-hand at location)
 *   - Eligible Stock (meets quality/non-quarantined rules)
 *   - Available Stock (Eligible Stock minus protected BRMS & other active reservations)
 *   - Protected Reserve (sum of active BRMS reserve records for item+location)
 *   - In-Transit Stock (never counted as physically received on-hand stock)
 *   - Replenishment Pipeline (open authorized replenishment orders)
 */
export function computeInventoryPositionBreakdown(params: {
  inv: UniversalInventoryState;
  brms: ReserveManagementState;
  itemId: string;
  locationId: string;
  policy?: ReservePolicy;
  nowMs: number;
}): InventoryPositionBreakdown {
  const { inv, brms, itemId, locationId, policy, nowMs } = params;
  const def = getUniversalItemDef(itemId);
  const unit = def?.baseUnit ?? policy?.unit ?? 'unit';

  let physicalStock = 0;
  let eligibleStock = 0;
  let quarantinedOrDamagedStock = 0;
  let totalReservedInLots = 0;
  let eligibleAvailableRaw = 0;

  for (const lot of Object.values(inv.lots)) {
    if (lot.itemId !== itemId || lot.locationId !== locationId || lot.quantity <= 0) continue;
    physicalStock += lot.quantity;
    totalReservedInLots += lot.reservedQuantity;

    const isQuarantinedOrBad =
      lot.quarantined || lot.condition === 'EXPIRED' || lot.condition === 'DAMAGED';
    if (isQuarantinedOrBad) {
      quarantinedOrDamagedStock += lot.quantity;
      continue;
    }

    const meetsPolicy = policy ? isLotEligibleForPolicy(lot, policy, nowMs) : true;
    if (meetsPolicy) {
      eligibleStock += lot.quantity;
      eligibleAvailableRaw += Math.max(0, lot.quantity - lot.reservedQuantity);
    }
  }

  // Sum BRMS protected reserves for this item + location (deduplicated per reserve record)
  let protectedReserve = 0;
  for (const reserve of Object.values(brms.reserves)) {
    if (
      reserve.itemId === itemId &&
      reserve.locationId === locationId &&
      reserve.protectedQuantity > 0
    ) {
      protectedReserve += reserve.protectedQuantity;
    }
  }
  protectedReserve = normalizePhysicalQty(protectedReserve);

  const otherReservedStock = normalizePhysicalQty(Math.max(0, totalReservedInLots - protectedReserve));
  const availableStock = normalizePhysicalQty(eligibleAvailableRaw);

  // In-transit inbound stock MUST stay strictly separated from received on-hand stock
  let inTransitInboundStock = 0;
  for (const ship of Object.values(inv.shipments)) {
    if (
      ship.status === 'IN_TRANSIT' &&
      ship.itemId === itemId &&
      ship.destinationLocationId === locationId
    ) {
      inTransitInboundStock += ship.quantityDispatched;
    }
  }

  // Open replenishment orders (avoid duplicate orders by accounting for pipeline)
  let replenishmentPipelineUnits = 0;
  for (const ord of Object.values(brms.replenishmentOrders)) {
    if (
      ord.itemId === itemId &&
      ord.destinationLocationId === locationId &&
      (ord.status === 'PROPOSED' || ord.status === 'AUTHORIZED' || ord.status === 'IN_TRANSIT')
    ) {
      replenishmentPipelineUnits += Math.max(0, ord.requestedQuantity - ord.receivedQuantity);
    }
  }

  const target = policy?.targetLevel ?? 0;
  // Measure reserve gap against protectedReserve (for non-operational) or eligibleStock + protected
  const reserveBaseline =
    policy?.category === 'OPERATIONAL' ? normalizePhysicalQty(eligibleStock) : protectedReserve;
  const { deficit, surplus } = computeReserveGap(target, reserveBaseline);

  const reorderPoint = policy
    ? computeReorderPoint({
        averageDailyDemand: policy.averageDailyDemand,
        leadTimeDays: policy.leadTimeDays,
        safetyStockUnits: policy.minimumLevel,
      })
    : 0;

  const coverageQty =
    policy?.category === 'OPERATIONAL'
      ? availableStock
      : normalizePhysicalQty(availableStock + protectedReserve);

  return {
    itemId,
    locationId,
    unit,
    physicalStock: normalizePhysicalQty(physicalStock),
    eligibleStock: normalizePhysicalQty(eligibleStock),
    availableStock,
    protectedReserve,
    otherReservedStock,
    quarantinedOrDamagedStock: normalizePhysicalQty(quarantinedOrDamagedStock),
    inTransitInboundStock: normalizePhysicalQty(inTransitInboundStock),
    replenishmentPipelineUnits: normalizePhysicalQty(replenishmentPipelineUnits),
    reserveDeficit: deficit,
    reserveSurplus: surplus,
    coverageDays: computeInventoryCoverageDays(coverageQty, policy?.averageDailyDemand ?? 0),
    reorderPoint,
  };
}

/**
 * Computes Financial Liquidity Coverage in days, respecting earmarked reserve allocations
 * and scheduled contractual daily obligations.
 */
export function computeFinancialCoverage(params: {
  authoritativeBalanceUsd: number;
  allocatedReservesUsd: number;
  dailyObligationsUsd: number;
  restrictedObligationsUsd?: number;
}): {
  authoritativeBalanceUsd: number;
  allocatedReservesUsd: number;
  unrestrictedLiquidityUsd: number;
  coverageDays: number | null;
  posture: 'SOLVENT' | 'TIGHT' | 'ILLIQUID';
} {
  const balance = Math.max(0, Math.round(params.authoritativeBalanceUsd));
  const allocated = Math.max(0, Math.round(params.allocatedReservesUsd));
  const restricted = Math.max(0, Math.round(params.restrictedObligationsUsd ?? 0));
  const unrestricted = Math.max(0, balance - allocated - restricted);
  const dailyOutflow = Math.max(0, Math.round(params.dailyObligationsUsd));

  const coverageDays =
    dailyOutflow > 0 ? Math.round((unrestricted / dailyOutflow) * 10) / 10 : null;

  const posture: 'SOLVENT' | 'TIGHT' | 'ILLIQUID' =
    unrestricted <= 0 && dailyOutflow > 0
      ? 'ILLIQUID'
      : coverageDays !== null && coverageDays < 7
        ? 'TIGHT'
        : 'SOLVENT';

  return {
    authoritativeBalanceUsd: balance,
    allocatedReservesUsd: allocated,
    unrestrictedLiquidityUsd: unrestricted,
    coverageDays,
    posture,
  };
}
