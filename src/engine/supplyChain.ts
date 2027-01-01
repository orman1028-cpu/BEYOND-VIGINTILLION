import {
  add,
  div,
  fromNumber,
  gt,
  gte,
  min,
  mul,
  mulScalar,
  sub,
  subFloorZero,
  toNumberClamped,
  ZERO,
  type BigNum,
} from './bigNum';
import { BUSINESS_MAP } from './data/industries';
import {
  MARKETING_TIERS,
  PROCUREMENT_TIERS,
  STAFFING_LEVELS,
  SUPPLY_CHAINS,
} from './data/supplyChain';
import {
  DEFAULT_ECONOMIC_UNIT_PRICE_REGISTRY,
  getEconomicUnitBaselineRates,
  type EconomicUnitPriceRegistry,
} from './economicUnitPriceRegistry';
import type {
  BottleneckStatus,
  CorporateManagementState,
  GameState,
  SectorId,
  SupplyChainDef,
  SupplyChainId,
  SupplyChainMetrics,
  SupplyChainProductState,
} from './types';

export const LIQUIDATION_SALVAGE_RATE = 0.75; // 75% refund on prepaid procured units ($0 on unpaid factory units)
export const AUTO_PRODUCE_RESTOCK_THRESHOLD = 0.25;

export function emptyProductState(): SupplyChainProductState {
  return {
    warehouseInventory: ZERO,
    retailInventory: ZERO,
    warehousePaidUnits: ZERO,
    retailPaidUnits: ZERO,
    warehousePrepaidCostBasis: ZERO,
    warehouseUnpaidCostBasis: ZERO,
    retailPrepaidCostBasis: ZERO,
    retailUnpaidCostBasis: ZERO,
    cumulativeProduced: ZERO,
    cumulativeSold: ZERO,
    storageTier: 0,
  };
}

export function createInitialSupplyChainState(): Record<SupplyChainId, SupplyChainProductState> {
  const out = {} as Record<SupplyChainId, SupplyChainProductState>;
  for (const chain of SUPPLY_CHAINS) {
    out[chain.id] = emptyProductState();
  }
  return out;
}

export function createInitialManagementState(): CorporateManagementState {
  return {
    procurementTier: 'spot',
    staffingLevel: 'optimal',
    marketingTier: 'minimal',
    mergedSectors: [],
    subsidiaryCount: 0,
    totalInvestedCapital: ZERO,
    autoProduceEnabled: false,
  };
}

function sumPower(state: GameState, businessIds: string[]): number {
  let score = 0;
  for (const id of businessIds) {
    const bs = state.businesses[id];
    if (bs && bs.owned > 0) {
      // Operational output grows deterministically with units, levels, and branches
      score +=
        bs.owned *
        (1 + (Math.max(1, bs.level) - 1) * 0.45) *
        (1 + (Math.max(1, bs.branches) - 1) * 0.35);
    }
  }
  return score;
}

function hasAnyBusiness(state: GameState, businessIds: string[]): boolean {
  return businessIds.some((id) => (state.businesses[id]?.owned ?? 0) > 0);
}

function normalizeProductState(raw: SupplyChainProductState | undefined): SupplyChainProductState {
  if (!raw) return emptyProductState();
  const whInv = raw.warehouseInventory ?? ZERO;
  const rtInv = raw.retailInventory ?? ZERO;
  return {
    warehouseInventory: whInv,
    retailInventory: rtInv,
    warehousePaidUnits: min(raw.warehousePaidUnits ?? ZERO, whInv),
    retailPaidUnits: min(raw.retailPaidUnits ?? ZERO, rtInv),
    warehousePrepaidCostBasis: raw.warehousePrepaidCostBasis ?? ZERO,
    warehouseUnpaidCostBasis: raw.warehouseUnpaidCostBasis ?? ZERO,
    retailPrepaidCostBasis: raw.retailPrepaidCostBasis ?? ZERO,
    retailUnpaidCostBasis: raw.retailUnpaidCostBasis ?? ZERO,
    cumulativeProduced: raw.cumulativeProduced ?? ZERO,
    cumulativeSold: raw.cumulativeSold ?? ZERO,
    storageTier: Math.max(0, Math.floor(raw.storageTier ?? 0)),
  };
}

function getRecommendedSectorForChain(
  def: SupplyChainDef,
  bottleneck: BottleneckStatus,
  hasProducer: boolean
): SectorId | null {
  let candidates: string[] = [];
  if (bottleneck === 'no_retail') {
    candidates = def.retailBusinessIds;
  } else if (bottleneck === 'logistics_limited') {
    candidates = def.logisticsBusinessIds;
  } else if (bottleneck === 'warehouse_full') {
    candidates = def.storageBusinessIds;
  } else if (bottleneck === 'production_limited') {
    candidates = def.producerBusinessIds;
  } else if (bottleneck === 'empty_inventory') {
    candidates = hasProducer ? def.logisticsBusinessIds : def.producerBusinessIds;
  }
  for (const id of candidates) {
    const biz = BUSINESS_MAP[id];
    if (biz) return biz.sectorId;
  }
  return null;
}

/**
 * Computes exact proportional paid-unit transfer, guaranteeing zero floating-point dust
 * when a container is completely emptied or filled.
 */
function transferPaidUnits(available: BigNum, paidAvailable: BigNum, moved: BigNum): BigNum {
  if (!gt(available, ZERO) || !gt(paidAvailable, ZERO) || !gt(moved, ZERO)) {
    return ZERO;
  }
  if (gte(moved, available)) {
    return min(paidAvailable, available);
  }
  return min(paidAvailable, min(moved, mul(moved, div(paidAvailable, available))));
}

/**
 * Pure deterministic calculation of current supply chain capacities, rates, margins,
 * inventory valuations, partial-batch procurement costs, and bottleneck diagnostics.
 */
export function evaluateSupplyChainMetrics(
  state: GameState,
  revenueScaleFactor = 1,
  operationalFactors: Partial<Record<SupplyChainId, {
    production?: number;
    distribution?: number;
    retail?: number;
  }>> = {},
  customerDemandMultiplier: BigNum = fromNumber(1),
  inputCostMultiplier = 1,
  priceRegistry: EconomicUnitPriceRegistry = DEFAULT_ECONOMIC_UNIT_PRICE_REGISTRY
): Record<SupplyChainId, SupplyChainMetrics> {
  const proc = PROCUREMENT_TIERS[state.management.procurementTier];
  const staff = STAFFING_LEVELS[state.management.staffingLevel];
  const mkt = MARKETING_TIERS[state.management.marketingTier];
  const safeInputCostMultiplier = Math.max(0.5, Math.min(2, Number.isFinite(inputCostMultiplier) ? inputCostMultiplier : 1));

  const out = {} as Record<SupplyChainId, SupplyChainMetrics>;

  for (const def of SUPPLY_CHAINS) {
    const pState = normalizeProductState(state.supplyChain[def.id]);

    const producerPower = sumPower(state, def.producerBusinessIds);
    const storagePower = sumPower(state, def.storageBusinessIds);
    const logisticsPower = sumPower(state, def.logisticsBusinessIds);
    const retailPower = sumPower(state, def.retailBusinessIds);

    const hasProducer = hasAnyBusiness(state, def.producerBusinessIds);
    const hasLogistics = hasAnyBusiness(state, def.logisticsBusinessIds);
    const hasRetail = hasAnyBusiness(state, def.retailBusinessIds);
    const active = hasProducer || hasRetail;
    const operational = operationalFactors[def.id] ?? {};
    const productionFactor = Math.max(0, Math.min(1, operational.production ?? 1));
    const distributionFactor = Math.max(0, Math.min(1, operational.distribution ?? 1));
    const retailFactor = Math.max(0, Math.min(1, operational.retail ?? 1));

    const storageTier = Math.max(0, Math.floor(pState.storageTier ?? 0));
    const storageUpgradeGainUnits = Math.max(50, Math.round(def.baseWarehouseCapacity * 0.5));
    const warehouseCapacity = fromNumber(
      Math.max(
        def.baseWarehouseCapacity,
        def.baseWarehouseCapacity + storageTier * storageUpgradeGainUnits + storagePower * 180
      )
    );
    const retailCapacity = fromNumber(
      Math.max(def.baseRetailCapacity, def.baseRetailCapacity + retailPower * 45)
    );

    const productionRatePerSec = hasProducer
      ? fromNumber(producerPower * 3.2 * staff.productivityMult * productionFactor)
      : ZERO;

    const distributionCapacityPerSec = fromNumber(
      (hasLogistics
        ? def.baseDistributionRate + logisticsPower * 4.5
        : hasProducer || hasRetail
          ? def.baseDistributionRate
          : 0) * distributionFactor
    );

    // Unit economics and the canonical output quote are resolved before demand.
    // The empire-scale multiplier is applied only after consumer price elasticity.
    const unitScale = Math.max(1, Math.min(1e12, Math.sqrt(Math.max(1, revenueScaleFactor))));
    const unitBaseline = getEconomicUnitBaselineRates(priceRegistry, def.productId);
    const baseProductionCost = unitBaseline?.productionCost ?? def.unitProductionCost;
    const baseLogisticsCost = unitBaseline?.logisticsCost ?? def.unitLogisticsCost;
    const baseSellingPrice = unitBaseline?.outputReferencePrice ?? def.unitSellingPrice;

    // Price elasticity responds to the canonical reference quote, not empire scale.
    const referencePriceRatio = gt(def.unitSellingPrice, ZERO)
      ? toNumberClamped(div(baseSellingPrice, def.unitSellingPrice))
      : 1;
    const safeReferencePriceRatio = Math.max(0.25, Math.min(4, Number.isFinite(referencePriceRatio) ? referencePriceRatio : 1));
    const priceElasticity = Math.max(0, Math.min(3, Number.isFinite(def.priceElasticity) ? Number(def.priceElasticity) : 0.5));
    const priceDemandMultiplier = Math.max(
      0.2,
      Math.min(2.5, Math.pow(safeReferencePriceRatio, -priceElasticity))
    );
    const customerDemandPerSec = hasRetail
      ? mul(
          mul(fromNumber((def.baseDemandRate + retailPower * 2.2) * mkt.demandMult), customerDemandMultiplier),
          fromNumber(priceDemandMultiplier)
        )
      : ZERO;

    // Unit selling price scales after the consumer-response calculation.
    const unitProductionCost = mulScalar(
      baseProductionCost,
      proc.costMult * unitScale * safeInputCostMultiplier
    );
    const unitLogisticsCost = mulScalar(
      baseLogisticsCost,
      (hasLogistics ? 0.72 : 1.0) * unitScale * safeInputCostMultiplier
    );
    const unitSellingPrice = mulScalar(baseSellingPrice, unitScale);

    const warehouseFree = subFloorZero(warehouseCapacity, pState.warehouseInventory);
    const retailFree = subFloorZero(retailCapacity, pState.retailInventory);

    // Forecast the same production -> transport -> sale ordering used by a one-second simulation step.
    const producibleInventoryPerSec = min(productionRatePerSec, warehouseFree);
    const availableWarehousePerSec = add(pState.warehouseInventory, producibleInventoryPerSec);
    const transportRatePerSec = active
      ? min(availableWarehousePerSec, min(distributionCapacityPerSec, retailFree))
      : ZERO;

    // Stock transported this second is available to customers in the same simulation step.
    const availableRetailPerSec = add(pState.retailInventory, transportRatePerSec);
    const salesVolumePerSec = hasRetail
      ? mulScalar(min(customerDemandPerSec, availableRetailPerSec), retailFactor)
      : ZERO;

    const revenuePerSec = mul(salesVolumePerSec, unitSellingPrice);

    // Project the same one-second paid/unpaid inventory buckets used by the physical step:
    // new production is unpaid stock, while historical warehouse/retail cost basis is preserved.
    const warehousePaidAfterProduction = min(pState.warehousePaidUnits, availableWarehousePerSec);
    const warehouseUnpaidAfterProduction = subFloorZero(availableWarehousePerSec, warehousePaidAfterProduction);
    const warehouseUnpaidCostAfterProduction = add(
      pState.warehouseUnpaidCostBasis,
      mul(producibleInventoryPerSec, unitProductionCost)
    );
    const movedPaidUnits = transferPaidUnits(
      availableWarehousePerSec,
      warehousePaidAfterProduction,
      transportRatePerSec
    );
    const movedUnpaidUnits = subFloorZero(transportRatePerSec, movedPaidUnits);
    const movedPrepaidCostBasis = proportionalCostBasis(
      pState.warehousePrepaidCostBasis,
      movedPaidUnits,
      warehousePaidAfterProduction
    );
    const movedUnpaidCostBasis = proportionalCostBasis(
      warehouseUnpaidCostAfterProduction,
      movedUnpaidUnits,
      warehouseUnpaidAfterProduction
    );

    const projectedRetailPaidUnits = min(
      add(pState.retailPaidUnits, movedPaidUnits),
      availableRetailPerSec
    );
    const projectedRetailUnpaidUnits = subFloorZero(availableRetailPerSec, projectedRetailPaidUnits);
    const projectedRetailPrepaidCostBasis = add(
      pState.retailPrepaidCostBasis,
      movedPrepaidCostBasis
    );
    const projectedRetailUnpaidCostBasis = add(
      pState.retailUnpaidCostBasis,
      movedUnpaidCostBasis
    );

    const paidSoldRate = transferPaidUnits(
      availableRetailPerSec,
      projectedRetailPaidUnits,
      salesVolumePerSec
    );
    const unpaidRetailUnits = projectedRetailUnpaidUnits;
    const unpaidSoldRate = subFloorZero(salesVolumePerSec, paidSoldRate);
    const paidUnitCost = gt(projectedRetailPaidUnits, ZERO)
      ? div(projectedRetailPrepaidCostBasis, projectedRetailPaidUnits)
      : ZERO;
    const unpaidUnitCost = gt(unpaidRetailUnits, ZERO)
      ? div(projectedRetailUnpaidCostBasis, unpaidRetailUnits)
      : ZERO;
    const paidCogsPerSec = mul(paidSoldRate, paidUnitCost);
    const cashCogsPerSec = mul(unpaidSoldRate, unpaidUnitCost);
    const cogsPerSec = add(paidCogsPerSec, cashCogsPerSec);

    const grossProfitPerSec = sub(revenuePerSec, cogsPerSec);
    const distributionCostPerSec = mul(transportRatePerSec, unitLogisticsCost);
    const netProfitPerSec = sub(grossProfitPerSec, distributionCostPerSec);

    const grossMarginPct = gt(revenuePerSec, ZERO)
      ? Math.max(
          -100,
          Math.min(100, toNumberClamped(mulScalar(div(grossProfitPerSec, revenuePerSec), 100)))
        )
      : 0;

    const inventoryValue = add(
      add(pState.warehousePrepaidCostBasis, pState.warehouseUnpaidCostBasis),
      add(pState.retailPrepaidCostBasis, pState.retailUnpaidCostBasis)
    );
    const stockAvailabilityPct = gt(retailCapacity, ZERO)
      ? Math.max(
          0,
          Math.min(100, toNumberClamped(mulScalar(div(pState.retailInventory, retailCapacity), 100)))
        )
      : 0;

    // Partial-batch aware procurement cost: ONLY bills for units that actually fit in warehouse!
    const freeUnitsNum = Math.floor(toNumberClamped(warehouseFree));
    const procurementOrderUnits = Math.max(0, Math.min(def.procurementBatchUnits, freeUnitsNum));
    const procurementBatchCost = mulScalar(unitProductionCost, procurementOrderUnits);

    // Dedicated per-chain storage upgrade cost (accessible even before Sector 4 Logistics unlocks!)
    const nextStorageUpgradeCost = mulScalar(
      unitProductionCost,
      Math.max(40, def.procurementBatchUnits * 0.6) * Math.pow(1.65, storageTier)
    );

    // Refunds use original acquisition cost, never the current market/production price.
    const liquidatableUnits = hasRetail
      ? pState.warehouseInventory
      : add(pState.warehouseInventory, pState.retailInventory);
    const liquidatablePrepaidCostBasis = hasRetail
      ? pState.warehousePrepaidCostBasis
      : add(pState.warehousePrepaidCostBasis, pState.retailPrepaidCostBasis);
    const liquidatableInventoryCostBasis = hasRetail
      ? add(pState.warehousePrepaidCostBasis, pState.warehouseUnpaidCostBasis)
      : add(
          add(pState.warehousePrepaidCostBasis, pState.warehouseUnpaidCostBasis),
          add(pState.retailPrepaidCostBasis, pState.retailUnpaidCostBasis)
        );
    const liquidateRefundCash = mulScalar(liquidatablePrepaidCostBasis, LIQUIDATION_SALVAGE_RATE);
    const liquidateLoss = subFloorZero(liquidatableInventoryCostBasis, liquidateRefundCash);

    let bottleneck: BottleneckStatus = 'inactive';
    let bottleneckLabel = 'Inactive (own producer or retail)';
    if (active) {
      // A producer without any customer-facing outlet is structurally blocked from day one,
      // even before its warehouse fills. Do not report this state as balanced during warm-up.
      if (hasProducer && !hasRetail) {
        bottleneck = 'no_retail';
        bottleneckLabel = 'No retail outlet — open a customer-facing channel to convert production into sales';
      } else if (hasRetail && !gt(availableRetailPerSec, fromNumber(0.5))) {
        bottleneck = 'empty_inventory';
        bottleneckLabel = hasProducer
          ? 'Retail stock empty — check logistics flow'
          : 'No producer — order stock or build factory';
      } else if (
        hasProducer &&
        gt(productionRatePerSec, ZERO) &&
        !gt(warehouseFree, fromNumber(1))
      ) {
        bottleneck = 'warehouse_full';
        bottleneckLabel = 'Warehouse full — expand storage, clear surplus, or add logistics';
      } else if (
        gt(availableWarehousePerSec, ZERO) &&
        gt(customerDemandPerSec, distributionCapacityPerSec)
      ) {
        bottleneck = 'logistics_limited';
        bottleneckLabel = 'Logistics bottleneck — fleet below demand';
      } else if (hasRetail && gt(customerDemandPerSec, productionRatePerSec)) {
        bottleneck = 'production_limited';
        bottleneckLabel = hasProducer
          ? 'Production limited — output below demand'
          : 'No producer — sales depend on existing inventory';
      } else {
        bottleneck = 'balanced';
        bottleneckLabel = 'Balanced flow';
      }
    }

    const recommendedSectorId = getRecommendedSectorForChain(def, bottleneck, hasProducer);

    out[def.id] = {
      def,
      active,
      hasProducer,
      hasLogistics,
      hasRetail,
      warehouseInventory: pState.warehouseInventory,
      warehouseCapacity,
      retailInventory: pState.retailInventory,
      retailCapacity,
      productionRatePerSec,
      distributionCapacityPerSec,
      transportRatePerSec,
      customerDemandPerSec,
      priceDemandMultiplier,
      salesVolumePerSec,
      retailFactor,
      unitProductionCost,
      unitLogisticsCost,
      unitSellingPrice,
      revenuePerSec,
      cogsPerSec,
      cashCogsPerSec,
      grossProfitPerSec,
      distributionCostPerSec,
      netProfitPerSec,
      grossMarginPct,
      inventoryValue,
      stockAvailabilityPct,
      procurementOrderUnits,
      procurementBatchCost,
      storageTier,
      nextStorageUpgradeCost,
      storageUpgradeGainUnits,
      liquidatableUnits,
      liquidateRefundCash,
      liquidateLoss,
      recommendedSectorId,
      bottleneck,
      bottleneckLabel,
    };
  }

  return out;
}


/**
 * Portfolio-level flow ratios. Each ratio is calculated within an individual chain first,
 * then averaged across eligible chains. This avoids adding incomparable units such as crates,
 * MWh, engagements, and software passes into a misleading global physical throughput ratio.
 */
export interface SupplyChainPortfolioRatios {
  activeChainCount: number;
  demandDrivenChainCount: number;
  productionCoverageRatio: number;
  dispatchCoverageRatio: number;
  demandFulfillmentRatio: number;
  averageWarehouseFillRatio: number;
}

function boundedChainRatio(numerator: BigNum, denominator: BigNum): number {
  if (!gt(denominator, ZERO)) return 0;
  const ratio = toNumberClamped(div(numerator, denominator));
  return Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
}

export function getSupplyChainPortfolioRatios(
  metrics: Record<SupplyChainId, SupplyChainMetrics>
): SupplyChainPortfolioRatios {
  const activeChains = SUPPLY_CHAINS
    .map((definition) => metrics[definition.id])
    .filter((chain) => chain.active);
  const demandDrivenChains = activeChains.filter((chain) => gt(chain.customerDemandPerSec, ZERO));
  const average = (values: number[]) =>
    values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

  return {
    activeChainCount: activeChains.length,
    demandDrivenChainCount: demandDrivenChains.length,
    productionCoverageRatio: average(
      demandDrivenChains.map((chain) =>
        boundedChainRatio(chain.productionRatePerSec, chain.customerDemandPerSec)
      )
    ),
    dispatchCoverageRatio: average(
      demandDrivenChains.map((chain) =>
        boundedChainRatio(chain.distributionCapacityPerSec, chain.customerDemandPerSec)
      )
    ),
    demandFulfillmentRatio: average(
      demandDrivenChains.map((chain) =>
        boundedChainRatio(chain.salesVolumePerSec, chain.customerDemandPerSec)
      )
    ),
    averageWarehouseFillRatio: average(
      activeChains.map((chain) =>
        boundedChainRatio(chain.warehouseInventory, chain.warehouseCapacity)
      )
    ),
  };
}

function proportionalCostBasis(totalCost: BigNum, movedUnits: BigNum, availableUnits: BigNum): BigNum {
  if (!gt(totalCost, ZERO) || !gt(movedUnits, ZERO) || !gt(availableUnits, ZERO)) return ZERO;
  if (gte(movedUnits, availableUnits)) return totalCost;
  return mul(totalCost, div(movedUnits, availableUnits));
}

export interface SupplyChainStepResult {
  nextSupplyChain: Record<SupplyChainId, SupplyChainProductState>;
  netCashDelta: BigNum;
  revenueDelta: BigNum;
  accountingCogsDelta: BigNum;
  cashCogsDelta: BigNum;
  distributionCostDelta: BigNum;
  expenseDelta: BigNum; // cash expenses incurred during step (cashCogs + distributionCost)
  accountingExpenseDelta: BigNum; // accrual expenses (accountingCogs + distributionCost)
  producedDelta: BigNum;
  soldDelta: BigNum;
  unitsProcuredDelta?: BigNum;
  procurementCashSpent?: BigNum;
  procurementByChain?: Partial<Record<SupplyChainId, { units: BigNum; cashSpent: BigNum }>>;
  netCashByChain?: Partial<Record<SupplyChainId, BigNum>>;
}

function bnNearlyEqual(a: BigNum, b: BigNum): boolean {
  if (a.m === 0 && b.m === 0) return true;
  if (a.m === 0 || b.m === 0) return false;
  if (a.e === b.e) return Math.abs(a.m - b.m) <= 1e-11;
  if (a.e === b.e + 1) return Math.abs(a.m * 10 - b.m) <= 1e-10;
  if (b.e === a.e + 1) return Math.abs(b.m * 10 - a.m) <= 1e-10;
  return false;
}

interface SingleChainStepResult {
  nextState: SupplyChainProductState;
  rev: BigNum;
  accountingCogs: BigNum;
  cashCogs: BigNum;
  distCost: BigNum;
  produced: BigNum;
  sold: BigNum;
}

function stepSingleChain(
  prev: SupplyChainProductState,
  m: SupplyChainMetrics,
  dt: number
): SingleChainStepResult {
  if (!m.active) {
    return {
      nextState: prev,
      rev: ZERO,
      accountingCogs: ZERO,
      cashCogs: ZERO,
      distCost: ZERO,
      produced: ZERO,
      sold: ZERO,
    };
  }

  // 1. Produce into warehouse (bounded by remaining warehouse space)
  const whFree = subFloorZero(m.warehouseCapacity, prev.warehouseInventory);
  const produced = min(mulScalar(m.productionRatePerSec, dt), whFree);
  const whAfterProd = add(prev.warehouseInventory, produced);
  // Factory output carries production cost at the time it was made; cash COGS is paid on sale.
  const whPaidAfterProd = min(prev.warehousePaidUnits, whAfterProd);
  const whUnpaidAfterProd = subFloorZero(whAfterProd, whPaidAfterProd);
  const whPrepaidCostAfterProd = prev.warehousePrepaidCostBasis;
  const whUnpaidCostAfterProd = add(prev.warehouseUnpaidCostBasis, mul(produced, m.unitProductionCost));

  // 2. Transport from warehouse to retail via logistics fleet
  const retailFree = subFloorZero(m.retailCapacity, prev.retailInventory);
  const maxLift = mulScalar(m.distributionCapacityPerSec, dt);
  const transported = min(whAfterProd, min(maxLift, retailFree));
  const movedPaid = transferPaidUnits(whAfterProd, whPaidAfterProd, transported);
  const movedUnpaid = subFloorZero(transported, movedPaid);
  const movedPrepaidCost = proportionalCostBasis(whPrepaidCostAfterProd, movedPaid, whPaidAfterProd);
  const movedUnpaidCost = proportionalCostBasis(whUnpaidCostAfterProd, movedUnpaid, whUnpaidAfterProd);

  const whFinal = subFloorZero(whAfterProd, transported);
  const whPaidFinal = subFloorZero(whPaidAfterProd, movedPaid);
  const whPrepaidCostFinal = subFloorZero(whPrepaidCostAfterProd, movedPrepaidCost);
  const whUnpaidCostFinal = subFloorZero(whUnpaidCostAfterProd, movedUnpaidCost);

  const retailAfterDrop = add(prev.retailInventory, transported);
  const retailPaidAfterDrop = min(add(prev.retailPaidUnits, movedPaid), retailAfterDrop);
  const retailPrepaidCostAfterDrop = add(prev.retailPrepaidCostBasis, movedPrepaidCost);
  const retailUnpaidCostAfterDrop = add(prev.retailUnpaidCostBasis, movedUnpaidCost);

  // 3. Deterministic retail sales: min(demand * dt, available retail inventory)
  const demandQty = mulScalar(m.customerDemandPerSec, dt);
  const sold = m.hasRetail ? mulScalar(min(demandQty, retailAfterDrop), m.retailFactor) : ZERO;
  const soldPaid = transferPaidUnits(retailAfterDrop, retailPaidAfterDrop, sold);
  const unpaidSold = subFloorZero(sold, soldPaid);
  const retailUnpaidUnitsAfterDrop = subFloorZero(retailAfterDrop, retailPaidAfterDrop);
  const soldPrepaidCost = proportionalCostBasis(retailPrepaidCostAfterDrop, soldPaid, retailPaidAfterDrop);
  const soldUnpaidCost = proportionalCostBasis(retailUnpaidCostAfterDrop, unpaidSold, retailUnpaidUnitsAfterDrop);

  const retailFinal = subFloorZero(retailAfterDrop, sold);
  const retailPaidFinal = subFloorZero(retailPaidAfterDrop, soldPaid);
  const retailPrepaidCostFinal = subFloorZero(retailPrepaidCostAfterDrop, soldPrepaidCost);
  const retailUnpaidCostFinal = subFloorZero(retailUnpaidCostAfterDrop, soldUnpaidCost);

  // 4. Revenue and COGS remove the exact historical cost from the inventory buckets.
  const rev = mul(sold, m.unitSellingPrice);
  const accountingCogs = add(soldPrepaidCost, soldUnpaidCost);
  const cashCogs = soldUnpaidCost;
  const distCost = mul(transported, m.unitLogisticsCost);

  return {
    nextState: {
      warehouseInventory: whFinal,
      retailInventory: retailFinal,
      warehousePaidUnits: whPaidFinal,
      retailPaidUnits: retailPaidFinal,
      warehousePrepaidCostBasis: whPrepaidCostFinal,
      warehouseUnpaidCostBasis: whUnpaidCostFinal,
      retailPrepaidCostBasis: retailPrepaidCostFinal,
      retailUnpaidCostBasis: retailUnpaidCostFinal,
      cumulativeProduced: add(prev.cumulativeProduced, produced),
      cumulativeSold: add(prev.cumulativeSold, sold),
      storageTier: prev.storageTier ?? 0,
    },
    rev,
    accountingCogs,
    cashCogs,
    distCost,
    produced,
    sold,
  };
}

/**
 * Single deterministic step advancing a supply chain snapshot using precomputed metrics.
 * Shared identically by online ticks and stepped offline simulation so both obey exact parity.
 */
function stepSupplyChainSnapshot(
  prevMap: Record<SupplyChainId, SupplyChainProductState>,
  metrics: Record<SupplyChainId, SupplyChainMetrics>,
  dt: number
): SupplyChainStepResult {
  const nextSupplyChain = { ...prevMap };

  let totalRevenueDelta = ZERO;
  let totalAccountingCogsDelta = ZERO;
  let totalCashCogsDelta = ZERO;
  let totalDistCostDelta = ZERO;
  let totalProduced = ZERO;
  let totalSold = ZERO;

  for (const def of SUPPLY_CHAINS) {
    const m = metrics[def.id];
    const prev = normalizeProductState(prevMap[def.id]);
    const step = stepSingleChain(prev, m, dt);

    totalRevenueDelta = add(totalRevenueDelta, step.rev);
    totalAccountingCogsDelta = add(totalAccountingCogsDelta, step.accountingCogs);
    totalCashCogsDelta = add(totalCashCogsDelta, step.cashCogs);
    totalDistCostDelta = add(totalDistCostDelta, step.distCost);
    totalProduced = add(totalProduced, step.produced);
    totalSold = add(totalSold, step.sold);
    nextSupplyChain[def.id] = step.nextState;
  }

  const cashExpenseDelta = add(totalCashCogsDelta, totalDistCostDelta);
  const accountingExpenseDelta = add(totalAccountingCogsDelta, totalDistCostDelta);

  return {
    nextSupplyChain,
    netCashDelta: sub(totalRevenueDelta, cashExpenseDelta),
    revenueDelta: totalRevenueDelta,
    accountingCogsDelta: totalAccountingCogsDelta,
    cashCogsDelta: totalCashCogsDelta,
    distributionCostDelta: totalDistCostDelta,
    expenseDelta: cashExpenseDelta,
    accountingExpenseDelta,
    producedDelta: totalProduced,
    soldDelta: totalSold,
  };
}

/**
 * Advances all 8 supply chains deterministically for `dt` seconds (clamped <= 2s for online ticks).
 */
export function advanceSupplyChains(
  state: GameState,
  dt: number,
  revenueScaleFactor = 1,
  operationalFactors: Partial<Record<SupplyChainId, {
    production?: number;
    distribution?: number;
    retail?: number;
  }>> = {},
  customerDemandMultiplier: BigNum = fromNumber(1),
  inputCostMultiplier = 1,
  priceRegistry: EconomicUnitPriceRegistry = DEFAULT_ECONOMIC_UNIT_PRICE_REGISTRY
): SupplyChainStepResult {
  const safeDt = Math.max(0, Math.min(dt, 2));
  const metrics = evaluateSupplyChainMetrics(
    state,
    revenueScaleFactor,
    operationalFactors,
    customerDemandMultiplier,
    inputCostMultiplier,
    priceRegistry
  );
  return stepSupplyChainSnapshot(state.supplyChain, metrics, safeDt);
}

function advanceSingleChainByOneSecondSteps(
  initial: SupplyChainProductState,
  m: SupplyChainMetrics,
  seconds: number
): SingleChainStepResult {
  if (!m.active || seconds <= 0) {
    return {
      nextState: initial,
      rev: ZERO,
      accountingCogs: ZERO,
      cashCogs: ZERO,
      distCost: ZERO,
      produced: ZERO,
      sold: ZERO,
    };
  }

  let cur = initial;
  let rev = ZERO;
  let accountingCogs = ZERO;
  let cashCogs = ZERO;
  let distCost = ZERO;
  let produced = ZERO;
  let sold = ZERO;

  for (let s = 0; s < seconds; s += 1) {
    const step = stepSingleChain(cur, m, 1);
    const next = step.nextState;

    rev = add(rev, step.rev);
    accountingCogs = add(accountingCogs, step.accountingCogs);
    cashCogs = add(cashCogs, step.cashCogs);
    distCost = add(distCost, step.distCost);
    produced = add(produced, step.produced);
    sold = add(sold, step.sold);

    const remaining = seconds - (s + 1);
    if (
      remaining > 0 &&
      next.warehousePaidUnits.m === 0 &&
      next.retailPaidUnits.m === 0 &&
      next.warehousePrepaidCostBasis.m === 0 &&
      next.retailPrepaidCostBasis.m === 0 &&
      bnNearlyEqual(next.warehouseInventory, cur.warehouseInventory) &&
      bnNearlyEqual(next.retailInventory, cur.retailInventory) &&
      bnNearlyEqual(next.warehouseUnpaidCostBasis, cur.warehouseUnpaidCostBasis) &&
      bnNearlyEqual(next.retailUnpaidCostBasis, cur.retailUnpaidCostBasis)
    ) {
      const remProduced = mulScalar(step.produced, remaining);
      const remSold = mulScalar(step.sold, remaining);
      rev = add(rev, mulScalar(step.rev, remaining));
      accountingCogs = add(accountingCogs, mulScalar(step.accountingCogs, remaining));
      cashCogs = add(cashCogs, mulScalar(step.cashCogs, remaining));
      distCost = add(distCost, mulScalar(step.distCost, remaining));
      produced = add(produced, remProduced);
      sold = add(sold, remSold);
      cur = {
        ...next,
        cumulativeProduced: add(next.cumulativeProduced, remProduced),
        cumulativeSold: add(next.cumulativeSold, remSold),
      };
      break;
    }

    cur = next;
  }

  return { nextState: cur, rev, accountingCogs, cashCogs, distCost, produced, sold };
}

function buildMacroChunkDurations(totalSeconds: number): number[] {
  const safeTotal = Math.max(0, Math.floor(totalSeconds));
  if (safeTotal === 0) return [];
  // Short windows (<= 60s) execute exact 1s steps for 1:1 online tick parity.
  if (safeTotal <= 60) {
    return Array.from({ length: safeTotal }, () => 1);
  }

  const chunks: number[] = [];
  // Resolve the first minute in 6x10s steps so early shelf replenishment settles crisply.
  const warmupBudget = Math.min(safeTotal, 60);
  const warmupChunks = 6;
  const baseWarmup = Math.floor(warmupBudget / warmupChunks);
  let extraWarmup = warmupBudget % warmupChunks;
  for (let i = 0; i < warmupChunks; i += 1) {
    const dt = baseWarmup + (extraWarmup > 0 ? 1 : 0);
    if (extraWarmup > 0) extraWarmup -= 1;
    if (dt > 0) chunks.push(dt);
  }

  const remaining = safeTotal - warmupBudget;
  if (remaining > 0) {
    const macroCount = Math.min(remaining, 24);
    const baseChunk = Math.floor(remaining / macroCount);
    let extra = remaining % macroCount;
    for (let i = 0; i < macroCount; i += 1) {
      const dt = baseChunk + (extra > 0 ? 1 : 0);
      if (extra > 0) extra -= 1;
      if (dt > 0) chunks.push(dt);
    }
  }
  return chunks;
}

export interface SupplyChainAutoRestockOptions {
  isEnabled: () => boolean;
  getAvailableCash: () => BigNum;
  getExternalNetCashPerSec: () => BigNum;
}

/**
 * Steps supply chains deterministically over an arbitrary offline duration (e.g. 1s to 72h):
 * - Advances physical inventory, transport and sales at exact 1-second resolution (with steady-state fast-forward).
 * - Evaluates Auto Produce restocks at 1-second resolution so high-throughput retail chains stay stocked offline.
 * - Refreshes economy/service metrics at bounded adaptive checkpoints (<= 60 evaluations) so 72h offline runs in milliseconds.
 */
export function simulateSupplyChainsWithMetrics(
  initialChain: Record<SupplyChainId, SupplyChainProductState>,
  metrics: Record<SupplyChainId, SupplyChainMetrics>,
  totalSeconds: number,
  onStep?: (stepDt: number, stepResult: SupplyChainStepResult) => void,
  metricsProvider?: (
    currentChain: Record<SupplyChainId, SupplyChainProductState>
  ) => Record<SupplyChainId, SupplyChainMetrics>,
  beforeStep?: (
    currentChain: Record<SupplyChainId, SupplyChainProductState>,
    currentMetrics: Record<SupplyChainId, SupplyChainMetrics>,
    stepSeconds: number
  ) => Record<SupplyChainId, SupplyChainProductState>,
  autoRestock?: SupplyChainAutoRestockOptions
): SupplyChainStepResult {
  let current: Record<SupplyChainId, SupplyChainProductState> = { ...initialChain };
  for (const def of SUPPLY_CHAINS) {
    current[def.id] = normalizeProductState(current[def.id]);
  }

  let totalRevenue = ZERO;
  let totalAccountingCogs = ZERO;
  let totalCashCogs = ZERO;
  let totalDistCost = ZERO;
  let totalProduced = ZERO;
  let totalSold = ZERO;
  let totalUnitsProcured = ZERO;
  let totalProcurementCashSpent = ZERO;
  const totalProcurementByChain: Partial<Record<SupplyChainId, { units: BigNum; cashSpent: BigNum }>> = {};
  const totalNetCashByChain: Partial<Record<SupplyChainId, BigNum>> = {};

  const chunkDurations = buildMacroChunkDurations(totalSeconds);
  for (const dt of chunkDurations) {
    let currentMetrics = metricsProvider?.(current) ?? metrics;
    if (beforeStep) {
      const preparedChain = beforeStep(current, currentMetrics, dt);
      if (preparedChain !== current) {
        current = preparedChain;
        currentMetrics = metricsProvider?.(current) ?? currentMetrics;
      }
    }
    const nextMap = { ...current };
    let chunkRev = ZERO;
    let chunkAccountingCogs = ZERO;
    let chunkCashCogs = ZERO;
    let chunkDistCost = ZERO;
    let chunkProduced = ZERO;
    let chunkSold = ZERO;
    let chunkUnitsProcured = ZERO;
    let chunkProcurementCashSpent = ZERO;
    const chunkProcurementByChain: Partial<Record<SupplyChainId, { units: BigNum; cashSpent: BigNum }>> = {};
    const chunkNetCashByChain: Partial<Record<SupplyChainId, BigNum>> = {};

    const autoProduceActive = autoRestock?.isEnabled() === true;
    const eligibleChains: SupplyChainDef[] = [];
    const standardChains: SupplyChainDef[] = [];

    for (const def of SUPPLY_CHAINS) {
      const m = currentMetrics[def.id];
      const totalCapacity = add(m.warehouseCapacity, m.retailCapacity);
      const isAutoEligible =
        autoProduceActive &&
        m.active &&
        m.hasRetail &&
        !(m.hasProducer && gte(m.productionRatePerSec, m.customerDemandPerSec)) &&
        gt(totalCapacity, ZERO);
      if (isAutoEligible) {
        eligibleChains.push(def);
      } else {
        standardChains.push(def);
      }
    }

    let nonEligibleNetCashDelta = ZERO;
    for (const def of standardChains) {
      const m = currentMetrics[def.id];
      const chainRes = advanceSingleChainByOneSecondSteps(current[def.id], m, dt);
      nextMap[def.id] = chainRes.nextState;
      chunkRev = add(chunkRev, chainRes.rev);
      chunkAccountingCogs = add(chunkAccountingCogs, chainRes.accountingCogs);
      chunkCashCogs = add(chunkCashCogs, chainRes.cashCogs);
      chunkDistCost = add(chunkDistCost, chainRes.distCost);
      chunkProduced = add(chunkProduced, chainRes.produced);
      chunkSold = add(chunkSold, chainRes.sold);
      const chainNetCash = sub(chainRes.rev, add(chainRes.cashCogs, chainRes.distCost));
      chunkNetCashByChain[def.id] = chainNetCash;
      nonEligibleNetCashDelta = add(nonEligibleNetCashDelta, chainNetCash);
    }

    if (eligibleChains.length > 0 && autoRestock) {
      let projectedCash = autoRestock.getAvailableCash();
      const externalNetCashPerSec = autoRestock.getExternalNetCashPerSec();
      const nonEligiblePerSec = dt > 0 ? mulScalar(nonEligibleNetCashDelta, 1 / dt) : ZERO;
      const steadyExternalPerSec = add(externalNetCashPerSec, nonEligiblePerSec);

      for (let s = 0; s < dt; s += 1) {
        for (const def of eligibleChains) {
          const m = currentMetrics[def.id];
          const pState = nextMap[def.id];
          const totalCapacity = add(m.warehouseCapacity, m.retailCapacity);
          const totalInventory = add(pState.warehouseInventory, pState.retailInventory);
          const inventoryRatio = toNumberClamped(div(totalInventory, totalCapacity));
          if (!Number.isFinite(inventoryRatio) || inventoryRatio >= AUTO_PRODUCE_RESTOCK_THRESHOLD) {
            continue;
          }
          const warehouseFree = subFloorZero(m.warehouseCapacity, pState.warehouseInventory);
          const orderUnits = Math.max(
            0,
            Math.min(def.procurementBatchUnits, Math.floor(toNumberClamped(warehouseFree)))
          );
          if (orderUnits < 1) continue;
          const batchCost = mulScalar(m.unitProductionCost, orderUnits);
          if (!gte(projectedCash, batchCost)) continue;

          projectedCash = sub(projectedCash, batchCost);
          const batchQty = fromNumber(orderUnits);
          nextMap[def.id] = {
            ...pState,
            warehouseInventory: add(pState.warehouseInventory, batchQty),
            warehousePaidUnits: add(pState.warehousePaidUnits, batchQty),
            warehousePrepaidCostBasis: add(pState.warehousePrepaidCostBasis, batchCost),
          };
          chunkUnitsProcured = add(chunkUnitsProcured, batchQty);
          chunkProcurementCashSpent = add(chunkProcurementCashSpent, batchCost);
          const prevProc = chunkProcurementByChain[def.id];
          chunkProcurementByChain[def.id] = prevProc
            ? {
                units: add(prevProc.units, batchQty),
                cashSpent: add(prevProc.cashSpent, batchCost),
              }
            : { units: batchQty, cashSpent: batchCost };
        }

        let eligibleNetCashThisSec = ZERO;
        for (const def of eligibleChains) {
          const m = currentMetrics[def.id];
          const step = stepSingleChain(nextMap[def.id], m, 1);
          nextMap[def.id] = step.nextState;
          chunkRev = add(chunkRev, step.rev);
          chunkAccountingCogs = add(chunkAccountingCogs, step.accountingCogs);
          chunkCashCogs = add(chunkCashCogs, step.cashCogs);
          chunkDistCost = add(chunkDistCost, step.distCost);
          chunkProduced = add(chunkProduced, step.produced);
          chunkSold = add(chunkSold, step.sold);
          const chainNet = sub(step.rev, add(step.cashCogs, step.distCost));
          eligibleNetCashThisSec = add(eligibleNetCashThisSec, chainNet);
          chunkNetCashByChain[def.id] = add(chunkNetCashByChain[def.id] ?? ZERO, chainNet);
        }

        const rawProjected = add(projectedCash, add(eligibleNetCashThisSec, steadyExternalPerSec));
        projectedCash = rawProjected.m < 0 ? ZERO : rawProjected;
      }
    }

    current = nextMap;
    const chunkCashExpense = add(chunkCashCogs, chunkDistCost);
    const chunkAccountingExpense = add(chunkAccountingCogs, chunkDistCost);
    const chunkResult: SupplyChainStepResult = {
      nextSupplyChain: current,
      netCashDelta: sub(chunkRev, chunkCashExpense),
      revenueDelta: chunkRev,
      accountingCogsDelta: chunkAccountingCogs,
      cashCogsDelta: chunkCashCogs,
      distributionCostDelta: chunkDistCost,
      expenseDelta: chunkCashExpense,
      accountingExpenseDelta: chunkAccountingExpense,
      producedDelta: chunkProduced,
      soldDelta: chunkSold,
      unitsProcuredDelta: chunkUnitsProcured,
      procurementCashSpent: chunkProcurementCashSpent,
      procurementByChain: chunkProcurementByChain,
      netCashByChain: chunkNetCashByChain,
    };

    totalRevenue = add(totalRevenue, chunkRev);
    totalAccountingCogs = add(totalAccountingCogs, chunkAccountingCogs);
    totalCashCogs = add(totalCashCogs, chunkCashCogs);
    totalDistCost = add(totalDistCost, chunkDistCost);
    totalProduced = add(totalProduced, chunkProduced);
    totalSold = add(totalSold, chunkSold);
    totalUnitsProcured = add(totalUnitsProcured, chunkUnitsProcured);
    totalProcurementCashSpent = add(totalProcurementCashSpent, chunkProcurementCashSpent);
    for (const [chainId, entry] of Object.entries(chunkProcurementByChain) as Array<
      [SupplyChainId, { units: BigNum; cashSpent: BigNum }]
    >) {
      const prevTotal = totalProcurementByChain[chainId];
      totalProcurementByChain[chainId] = prevTotal
        ? {
            units: add(prevTotal.units, entry.units),
            cashSpent: add(prevTotal.cashSpent, entry.cashSpent),
          }
        : entry;
    }
    for (const [chainId, netCash] of Object.entries(chunkNetCashByChain) as Array<[SupplyChainId, BigNum]>) {
      totalNetCashByChain[chainId] = add(totalNetCashByChain[chainId] ?? ZERO, netCash);
    }
    onStep?.(dt, chunkResult);
  }

  const cashExpenseDelta = add(totalCashCogs, totalDistCost);
  const accountingExpenseDelta = add(totalAccountingCogs, totalDistCost);

  return {
    nextSupplyChain: current,
    netCashDelta: sub(totalRevenue, cashExpenseDelta),
    revenueDelta: totalRevenue,
    accountingCogsDelta: totalAccountingCogs,
    cashCogsDelta: totalCashCogs,
    distributionCostDelta: totalDistCost,
    expenseDelta: cashExpenseDelta,
    accountingExpenseDelta,
    producedDelta: totalProduced,
    soldDelta: totalSold,
    unitsProcuredDelta: totalUnitsProcured,
    procurementCashSpent: totalProcurementCashSpent,
    procurementByChain: totalProcurementByChain,
    netCashByChain: totalNetCashByChain,
  };
}

export function getSupplyChainDef(id: SupplyChainId): SupplyChainDef | undefined {
  return SUPPLY_CHAINS.find((c) => c.id === id);
}

export {
  CANONICAL_PRODUCT_STAGES,
  CANONICAL_PRODUCT_STAGE_MAP,
  FORWARDER_BUSINESS_IDS,
  LEGACY_CHAIN_FLOW_KINDS,
  OWNED_CARRIER_BUSINESS_IDS,
  classifyBusinessFlowKind,
  evaluateLogisticsCapacityBreakdown,
  getFlowRolesForBusiness,
  stepMultiStageFoodFlowV30,
  validateSupplyChainMemberships,
  type LogisticsCapacityBreakdown,
  type MembershipValidationIssue,
  type MembershipValidationReport,
  type MultiStageFoodStepResult,
  type ProductFlowKind,
  type ProductFlowStageStepMetrics,
  type ProductRecipeInput,
  type ProductStageDefinition,
  type ProductStageKind,
} from './supplyChainProductFlow';
