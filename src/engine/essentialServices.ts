import {
  add,
  div,
  fromNumber,
  formatBN,
  gt,
  isValidBN,
  gte,
  mul,
  mulScalar,
  pow,
  subFloorZero,
  toNumberClamped,
  ZERO,
  type BigNum,
} from './bigNum';
import { BUSINESS_MAP, SECTORS } from './data/industries';
import { checkParentEntityCompliance } from './causal/compliance';
import { postCapitalInvestmentJournal, postSimpleJournal } from './regulatory/accounting';
import { computePopulationDynamics, getPopulationDemandNumber } from './population';
import {
  BUSINESS_ESSENTIAL_DEPENDENCIES,
  ESSENTIAL_SERVICE_MAP,
  ESSENTIAL_SERVICE_ORDER,
  ESSENTIAL_SERVICE_WELFARE,
  ESSENTIAL_SERVICES,
  PUBLIC_ADMINISTRATION_CONFIG,
} from './data/essentialServices';
import { getCatalogInvestmentPrice, isCatalogInvestmentCurrencyCompatible } from './globalBusinessValuation';
import { calculateAssetBookValue, type AssetLifecycleRecord } from './capitalInvestment';
import { computeWorldEconomyMetrics, createWorldBaselineFacilities, getWorldOpeningPublicReserve } from './worldEconomy';
import type {
  EssentialServiceId,
  EssentialServiceMetrics,
  EssentialServicesMetrics,
  EssentialServicesState,
  GameState,
  SectorId,
} from './types';

const DAY_SECONDS = 86_400;
const FUNDING_RUNWAY_DAYS = 7;

// Keep this list synchronized with the canonical sector catalog automatically.
const SECTOR_IDS: SectorId[] = SECTORS.map((sector) => sector.id);

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
const safeCount = (value: number): number => Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));

/** Book value of assets purchased at geometrically increasing replacement/construction cost. */
function geometricAssetValue(baseCost: BigNum, growth: number, count: number): BigNum {
  const units = safeCount(count);
  if (units === 0) return ZERO;
  if (!Number.isFinite(growth) || growth <= 0) return ZERO;
  if (growth === 1) return mulScalar(baseCost, units);
  const multiplier = pow(fromNumber(growth), units);
  const geometricFactor = div(
    subFloorZero(multiplier, fromNumber(1)),
    fromNumber(growth - 1)
  );
  return mul(baseCost, geometricFactor);
}

export function createInitialEssentialServicesState(enabled = false): EssentialServicesState {
  const facilities = {} as EssentialServicesState['facilities'];
  for (const def of ESSENTIAL_SERVICES) {
    facilities[def.id] = { facilities: 0, condition: 1, reserves: 0 };
  }
  return {
    enabled,
    population: fromNumber(10_000),
    populationLedger: {
      cumulativeBirths: ZERO,
      cumulativeDeaths: ZERO,
      cumulativeImmigration: ZERO,
      cumulativeEmigration: ZERO,
    },
    facilities,
    baselineFacilities: Object.fromEntries(ESSENTIAL_SERVICES.map((service) => [service.id, 0])) as Record<EssentialServiceId, number>,
    governmentBudget: ZERO,
    playerPublicTreasury: ZERO,
    administrationCenters: 1,
    taxRate: 0.02,
  };
}

/** Pure strategic trade-off for public tax policy: <1% trims admin efficiency, >10% softens household demand. */
export function getTaxPolicyEffects(taxRate: number): {
  adminEfficiencyFactor: number;
  demandFactor: number;
} {
  const safeRate = Math.max(0, Math.min(0.25, Number.isFinite(taxRate) ? taxRate : 0.02));
  const adminEfficiencyFactor = safeRate < 0.01 ? 0.8 + (safeRate / 0.01) * 0.2 : 1;
  const demandFactor = safeRate > 0.1 ? Math.max(0.85, 1 - (safeRate - 0.1) * 1.0) : 1;
  return { adminEfficiencyFactor, demandFactor };
}

/** Computes the exact rehabilitation cost to restore a player-built service's facilities to 100% condition. */
export function getEssentialFacilityRehabilitationCost(
  state: GameState,
  id: EssentialServiceId
): BigNum {
  const def = ESSENTIAL_SERVICE_MAP[id];
  const facility = state.essentialServices?.facilities?.[id];
  if (!def || !facility) return ZERO;
  const playerCount = safeCount(facility.facilities);
  const condition = clamp01(Number.isFinite(facility.condition) ? facility.condition : 1);
  if (playerCount <= 0 || condition >= 0.999) return ZERO;
  const missingFraction = Math.max(0, 1 - condition);
  return mulScalar(def.baseCapex, missingFraction * 0.15 * playerCount);
}

/** Resets player infrastructure & public treasury state on Ascension while preserving clean Zero-Origin parity. */
export function resetEssentialServicesForAscension(): EssentialServicesState {
  return createInitialEssentialServicesState(false);
}

export function validateEssentialServiceGraph(): {
  valid: boolean;
  cycles: string[];
  invalidRefs: string[];
  topologicalOrder: EssentialServiceId[];
} {
  const visited = new Set<EssentialServiceId>();
  const visiting = new Set<EssentialServiceId>();
  const order: EssentialServiceId[] = [];
  const cycles: string[] = [];
  const invalidRefs: string[] = [];

  const visit = (id: EssentialServiceId, path: EssentialServiceId[]) => {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      cycles.push(`Service cycle: ${[...path, id].join(' -> ')}`);
      return;
    }
    const def = ESSENTIAL_SERVICE_MAP[id];
    if (!def) {
      invalidRefs.push(`Unknown essential service "${id}"`);
      return;
    }
    visiting.add(id);
    for (const dep of def.dependencies) {
      if (!ESSENTIAL_SERVICE_MAP[dep.serviceId]) {
        invalidRefs.push(`Service "${id}" references unknown dependency "${dep.serviceId}"`);
      } else {
        visit(dep.serviceId, [...path, id]);
      }
    }
    visiting.delete(id);
    visited.add(id);
    order.push(id);
  };

  for (const def of ESSENTIAL_SERVICES) visit(def.id, []);
  return { valid: cycles.length === 0 && invalidRefs.length === 0, cycles, invalidRefs, topologicalOrder: order };
}

function emptyServiceMetric(id: EssentialServiceId, enabled: boolean): EssentialServiceMetrics {
  const def = ESSENTIAL_SERVICE_MAP[id];
  return {
    def,
    facilities: 0,
    playerFacilities: 0,
    capacityPerDay: 0,
    productionPerDay: 0,
    playerProductionPerDay: 0,
    playerConsumptionPerDay: 0,
    supplyPerDay: 0,
    distributionLossesPerDay: 0,
    demandPerDay: 0,
    populationDemandPerDay: 0,
    businessDemandPerDay: 0,
    infrastructureDemandPerDay: 0,
    consumptionPerDay: 0,
    unmetDemandPerDay: 0,
    reserveUnits: 0,
    reserveCapacity: 0,
    reserveUsedPerDay: 0,
    coveragePct: enabled ? 0 : 100,
    populationCoveragePct: enabled ? 0 : 100,
    businessCoveragePct: enabled ? 0 : 100,
    infrastructureCoveragePct: enabled ? 0 : 100,
    dependencyCoveragePct: 100,
    qualityPct: enabled ? 0 : 100,
    conditionPct: enabled ? 0 : 100,
    reliabilityPct: enabled ? 0 : 100,
    downtimeSecondsPerDay: 0,
    available: !enabled,
    fundingPct: 100,
    operatingCostPerSec: ZERO,
    personnelRequired: 0,
    personnelCostPerSec: ZERO,
    maintenanceCostPerSec: ZERO,
    depreciationCostPerSec: ZERO,
    serviceRevenuePerSec: ZERO,
    nextFacilityCost: getCatalogInvestmentPrice('ESSENTIAL_INFRASTRUCTURE', id, mul(def.baseCapex, pow(fromNumber(def.capexGrowth), 0))),
    assetValue: ZERO,
  };
}

function emptyMetrics(
  state: EssentialServicesState,
  capitalAssets: ReadonlyArray<AssetLifecycleRecord> = []
): EssentialServicesMetrics {
  const services = {} as EssentialServicesMetrics['services'];
  let infrastructureAssets = ZERO;
  for (const def of ESSENTIAL_SERVICES) {
    const facility = state.facilities?.[def.id] ?? { facilities: 0, condition: 1, reserves: 0 };
    const metric = emptyServiceMetric(def.id, false);
    metric.facilities = safeCount(facility.facilities);
    metric.playerFacilities = metric.facilities;
    const facilityCondition = clamp01(Number.isFinite(facility.condition) ? facility.condition : 1);
    metric.conditionPct = facilityCondition * 100;
    metric.capacityPerDay = metric.facilities * def.capacityPerFacilityDay;
    metric.personnelRequired = metric.facilities * def.personnelPerFacility;
    metric.reserveUnits = Math.max(0, Number.isFinite(facility.reserves) ? facility.reserves : 0);
    metric.reserveCapacity = metric.capacityPerDay * def.reserveDays;
    metric.nextFacilityCost = getCatalogInvestmentPrice(
      'ESSENTIAL_INFRASTRUCTURE',
      def.id,
      mul(def.baseCapex, pow(fromNumber(def.capexGrowth), metric.facilities))
    );
    const registeredAssets = capitalAssets.filter(
      (asset) => asset.status !== 'DISPOSED' && asset.sourceTransactionId?.startsWith('essential-facility:' + def.id + ':')
    );
    const legacyFacilityCount = Math.max(0, metric.facilities - registeredAssets.length);
    const legacyAssetValue = mulScalar(
      geometricAssetValue(def.baseCapex, def.capexGrowth, legacyFacilityCount),
      facilityCondition
    );
    const registeredAssetValue = registeredAssets.reduce(
      (total, asset) => add(total, calculateAssetBookValue(asset)), ZERO
    );
    metric.assetValue = add(legacyAssetValue, registeredAssetValue);
    infrastructureAssets = add(infrastructureAssets, metric.assetValue);
    services[def.id] = metric;
  }
  const registeredAdministrationAssets = capitalAssets.filter(
    (asset) => asset.status !== 'DISPOSED' && asset.sourceTransactionId?.startsWith('government-administration-center:')
  );
  const legacyAdministrationCenters = Math.max(1, safeCount(state.administrationCenters) - registeredAdministrationAssets.length);
  const legacyAdministrationValue = geometricAssetValue(
    fromNumber(PUBLIC_ADMINISTRATION_CONFIG.baseConstructionCost),
    PUBLIC_ADMINISTRATION_CONFIG.constructionCostGrowth,
    legacyAdministrationCenters - 1
  );
  const registeredAdministrationValue = registeredAdministrationAssets.reduce(
    (total, asset) => add(total, calculateAssetBookValue(asset)), ZERO
  );
  infrastructureAssets = add(infrastructureAssets, add(legacyAdministrationValue, registeredAdministrationValue));
  const businessContinuity = {} as EssentialServicesMetrics['businessContinuity'];
  for (const id of SECTOR_IDS) businessContinuity[id] = 1;
  const populationDynamics = computePopulationDynamics(state.population, 100);
  return {
    enabled: false,
    population: state.population,
    welfarePct: 100,
    ...populationDynamics,
    services,
    businessContinuity,
    worldEconomy: computeWorldEconomyMetrics(state.population, 100),
    publicBudget: state.governmentBudget,
    playerPublicTreasury: state.playerPublicTreasury ?? ZERO,
    npcPublicReserve: subFloorZero(state.governmentBudget, state.playerPublicTreasury ?? ZERO),
    taxPolicyFactor: 1,
    taxRevenuePerSec: ZERO,
    playerTaxRevenuePerSec: ZERO,
    privateOperatingCostPerSec: ZERO,
    privateMaintenanceCostPerSec: ZERO,
    privateDepreciationCostPerSec: ZERO,
    publicOperatingCostPerSec: ZERO,
    publicMaintenanceCostPerSec: ZERO,
    publicDepreciationCostPerSec: ZERO,
    serviceRevenuePerSec: ZERO,
    infrastructureAssets,
    administrationCenters: state.administrationCenters,
    administrationPersonnelCount: 0,
    administrationEfficiencyPct: 100,
    permitCoveragePct: 100,
    environmentalCompliancePct: 100,
    landAdministrationPct: 100,
    disasterReadinessPct: 100,
  };
}

/**
 * Calculates a deterministic resource/service balance.
 * All quantities use per-day units; financial rates are converted to per-second BigNum.
 */
export function computeEssentialServicesMetrics(
  state: GameState,
  taxableRevenuePerSec: BigNum = ZERO
): EssentialServicesMetrics {
  const essential = state.essentialServices;
  if (!essential?.enabled) return emptyMetrics(essential ?? createInitialEssentialServicesState(false), state.corporateRegistry.capitalAssets ?? []);

  const normalizedFacilities = {} as EssentialServicesState['facilities'];
  const baselineFacilities = {} as Record<EssentialServiceId, number>;
  const population = essential.population.m < 0 ? ZERO : essential.population;
  for (const def of ESSENTIAL_SERVICES) {
    baselineFacilities[def.id] = safeCount(essential.baselineFacilities?.[def.id] ?? 0);
    const raw = essential.facilities?.[def.id];
    normalizedFacilities[def.id] = {
      facilities: safeCount(raw?.facilities ?? 0),
      condition: clamp01(Number.isFinite(raw?.condition) ? raw.condition : 1),
      reserves: Math.max(0, Number.isFinite(raw?.reserves) ? raw.reserves : 0),
    };
  }

  const privateDailyCommitmentByPriority: Record<number, BigNum> = { 1: ZERO, 2: ZERO, 3: ZERO };
  const administrationCentersForBudget = Math.max(1, safeCount(essential.administrationCenters));
  let publicDailyCommitment = fromNumber(
    (
      PUBLIC_ADMINISTRATION_CONFIG.operatingCostPerCenterPerDay +
      PUBLIC_ADMINISTRATION_CONFIG.maintenanceCostPerCenterPerDay +
      PUBLIC_ADMINISTRATION_CONFIG.personnelCostPerCenterPerDay
    ) * administrationCentersForBudget
  );
  for (const def of ESSENTIAL_SERVICES) {
    const playerCount = normalizedFacilities[def.id].facilities;
    const baselineCount = baselineFacilities[def.id];
    const publicCount = def.publiclyFunded ? playerCount + baselineCount : 0;
    const privateCount = def.publiclyFunded ? 0 : playerCount;
    const dailyCost = add(add(def.operatingCostPerDay, def.maintenanceCostPerDay), def.personnelCostPerFacilityPerDay);
    if (publicCount > 0) publicDailyCommitment = add(publicDailyCommitment, mulScalar(dailyCost, publicCount));
    if (privateCount > 0) {
      privateDailyCommitmentByPriority[def.priority] = add(
        privateDailyCommitmentByPriority[def.priority] ?? ZERO,
        mulScalar(dailyCost, privateCount)
      );
    }
  }
  const publicFundingFactor = gt(publicDailyCommitment, ZERO)
    ? clamp01(toNumberClamped(div(essential.governmentBudget, mulScalar(publicDailyCommitment, FUNDING_RUNWAY_DAYS))))
    : 1;
  // Allocate available corporate cash to private services by priority (1 -> 2 -> 3)
  // so critical utilities stay funded before lower-priority economic/housing facilities.
  let remainingPrivateCash = state.cash;
  const privateFundingFactorByPriority: Record<number, number> = { 1: 1, 2: 1, 3: 1 };
  for (const priority of [1, 2, 3]) {
    const runwayRequired = mulScalar(privateDailyCommitmentByPriority[priority] ?? ZERO, FUNDING_RUNWAY_DAYS);
    if (gt(runwayRequired, ZERO)) {
      privateFundingFactorByPriority[priority] = clamp01(toNumberClamped(div(remainingPrivateCash, runwayRequired)));
      remainingPrivateCash = subFloorZero(remainingPrivateCash, runwayRequired);
    }
  }

  const populationDemand = {} as Record<EssentialServiceId, number>;
  const businessDemand = {} as Record<EssentialServiceId, number>;
  const infrastructureDemand = {} as Record<EssentialServiceId, number>;
  const infrastructureDemandByPriority = {} as Record<EssentialServiceId, Record<number, number>>;
  for (const def of ESSENTIAL_SERVICES) {
    populationDemand[def.id] = getPopulationDemandNumber(population, def.populationDemandPer1000PerDay);
    infrastructureDemandByPriority[def.id] = { 1: 0, 2: 0, 3: 0 };
    let businessLoad = 0;
    for (const [sectorId, perUnit] of Object.entries(def.businessDemandPerOwnedUnitPerDay)) {
      const sector = sectorId as SectorId;
      const sectorOwned = Object.entries(state.businesses ?? {}).reduce((sum, [businessId, business]) => {
        if (!business || business.owned <= 0) return sum;
        return sum + (BUSINESS_MAP[businessId]?.sectorId === sector ? business.owned : 0);
      }, 0);
      businessLoad += sectorOwned * perUnit;
    }
    // R&D facilities are real utility consumers, not a free parallel subsystem.
    const researchFacilities = state.research?.facilities;
    if (researchFacilities) {
      if (def.id === 'electricity') {
        businessLoad += researchFacilities.basicLab * 1_000
          + researchFacilities.advancedLab * 10_000
          + researchFacilities.quantumLab * 100_000;
      } else if (def.id === 'clean_water') {
        businessLoad += researchFacilities.basicLab * 100
          + researchFacilities.advancedLab * 1_000
          + researchFacilities.quantumLab * 10_000;
      } else if (def.id === 'communications') {
        businessLoad += researchFacilities.basicLab * 300
          + researchFacilities.advancedLab * 3_000
          + researchFacilities.quantumLab * 30_000;
      }
    }
    businessDemand[def.id] = businessLoad;
    infrastructureDemand[def.id] = 0;
  }

  for (const downstream of ESSENTIAL_SERVICES) {
    const count = normalizedFacilities[downstream.id].facilities + baselineFacilities[downstream.id];
    for (const input of downstream.dependencies) {
      const inputLoad = count * input.unitsPerFacilityDay;
      infrastructureDemand[input.serviceId] += inputLoad;
      infrastructureDemandByPriority[input.serviceId][downstream.priority] += inputLoad;
    }
  }

  const results = {} as EssentialServicesMetrics['services'];
  const infrastructurePriorityCoverage = {} as Record<EssentialServiceId, Record<number, number>>;
  let privateOperating = ZERO;
  let privateMaintenance = ZERO;
  let privateDepreciation = ZERO;
  let publicOperating = ZERO;
  let publicMaintenance = ZERO;
  let publicDepreciation = ZERO;
  let serviceRevenue = ZERO;
  let infrastructureAssets = ZERO;

  for (const id of ESSENTIAL_SERVICE_ORDER) {
    const def = ESSENTIAL_SERVICE_MAP[id];
    const facility = normalizedFacilities[id];
    const playerCount = facility.facilities;
    const baselineCount = baselineFacilities[id];
    const count = playerCount + baselineCount;
    const playerCapacity = playerCount * def.capacityPerFacilityDay;
    const baselineCapacity = baselineCount * def.capacityPerFacilityDay;
    const capacity = playerCapacity + baselineCapacity;
    const demand = populationDemand[id] + businessDemand[id] + infrastructureDemand[id];
    const dependencyFactor = def.dependencies.length > 0
      ? Math.min(...def.dependencies.map((dependency) =>
          clamp01(infrastructurePriorityCoverage[dependency.serviceId]?.[def.priority] ?? 0)
        ))
      : 1;

    const fundingFactor = playerCount === 0
      ? (def.publiclyFunded ? publicFundingFactor : 1)
      : def.publiclyFunded
        ? publicFundingFactor
        : (privateFundingFactorByPriority[def.priority] ?? 1);
    const baselineFundingFactor = def.publiclyFunded ? publicFundingFactor : 1;
    const playerProduction = playerCapacity * dependencyFactor * facility.condition * (playerCount > 0 ? fundingFactor : 1);
    const baselineProduction = baselineCapacity * dependencyFactor * baselineFundingFactor;
    const production = playerProduction + baselineProduction;
    const distributionLosses = production * clamp01(def.distributionLossPct / 100);
    const netProduction = Math.max(0, production - distributionLosses);
    const reserveCapacity = playerCapacity * def.reserveDays;
    const reserveUnits = Math.min(facility.reserves, reserveCapacity);
    const reserveUsed = Math.min(reserveUnits, Math.max(0, demand - netProduction));
    const supply = netProduction + reserveUsed;
    // Households are served first, then infrastructure facilities by configured priority
    // (1 = critical, 2 = essential, 3 = economic), then general business demand.
    const populationServed = Math.min(populationDemand[id], supply);
    let remainingSupply = Math.max(0, supply - populationServed);
    let infrastructureServed = 0;
    const priorityCoverage: Record<number, number> = {};
    for (const priority of [1, 2, 3]) {
      const priorityDemand = infrastructureDemandByPriority[id][priority] ?? 0;
      const priorityServed = Math.min(priorityDemand, remainingSupply);
      priorityCoverage[priority] = priorityDemand > 0 ? clamp01(priorityServed / priorityDemand) : 1;
      infrastructureServed += priorityServed;
      remainingSupply = Math.max(0, remainingSupply - priorityServed);
    }
    infrastructurePriorityCoverage[id] = priorityCoverage;
    const businessServed = Math.min(businessDemand[id], remainingSupply);
    const consumption = populationServed + infrastructureServed + businessServed;
    const unmet = Math.max(0, demand - consumption);
    const coverage = demand > 0 ? clamp01(consumption / demand) : production > 0 ? 1 : 0;
    const populationCoverage = populationDemand[id] > 0
      ? clamp01(populationServed / populationDemand[id])
      : 1;
    const infrastructureCoverage = infrastructureDemand[id] > 0
      ? clamp01(infrastructureServed / infrastructureDemand[id])
      : 1;
    const businessCoverage = businessDemand[id] > 0
      ? clamp01(businessServed / businessDemand[id])
      : 1;
    const reserveUsedActual = Math.max(0, consumption - netProduction);
    const playerOperatingCost = mulScalar(def.operatingCostPerDay, playerCount / DAY_SECONDS);
    const baselinePublicOperatingCost = def.publiclyFunded
      ? mulScalar(def.operatingCostPerDay, baselineCount / DAY_SECONDS) : ZERO;
    const operatingCost = add(playerOperatingCost, baselinePublicOperatingCost);
    const playerPersonnelCost = mulScalar(def.personnelCostPerFacilityPerDay, playerCount / DAY_SECONDS);
    const baselinePublicPersonnelCost = def.publiclyFunded
      ? mulScalar(def.personnelCostPerFacilityPerDay, baselineCount / DAY_SECONDS) : ZERO;
    const personnelCost = add(playerPersonnelCost, baselinePublicPersonnelCost);
    const personnelRequired = playerCount * def.personnelPerFacility;
    const playerMaintenanceCost = mulScalar(def.maintenanceCostPerDay, playerCount / DAY_SECONDS);
    const baselinePublicMaintenanceCost = def.publiclyFunded
      ? mulScalar(def.maintenanceCostPerDay, baselineCount / DAY_SECONDS) : ZERO;
    const maintenanceCost = add(playerMaintenanceCost, baselinePublicMaintenanceCost);
    const playerSupplyShare = production > 0 ? clamp01(playerProduction / production) : 0;
    const playerConsumption = consumption * playerSupplyShare;
    const fees = mulScalar(def.serviceFeePerUnit, playerConsumption / DAY_SECONDS);
    const registeredAssets = (state.corporateRegistry.capitalAssets ?? []).filter(
      (asset) => asset.status !== 'DISPOSED' && asset.sourceTransactionId?.startsWith('essential-facility:' + id + ':')
    );
    const legacyFacilityCount = Math.max(0, playerCount - registeredAssets.length);
    const legacyAssetValue = mulScalar(
      geometricAssetValue(def.baseCapex, def.capexGrowth, legacyFacilityCount),
      facility.condition
    );
    const registeredAssetValue = registeredAssets.reduce(
      (total, asset) => add(total, calculateAssetBookValue(asset)), ZERO
    );
    const assetValue = add(legacyAssetValue, registeredAssetValue);
    const playerDepreciationCost = mulScalar(assetValue, def.depreciationRatePerDay / DAY_SECONDS);
    const baselineAssetValue = def.publiclyFunded
      ? geometricAssetValue(def.baseCapex, def.capexGrowth, baselineCount)
      : ZERO;
    const baselineDepreciationCost = mulScalar(baselineAssetValue, def.depreciationRatePerDay / DAY_SECONDS);
    const depreciationCost = add(playerDepreciationCost, baselineDepreciationCost);
    const nextFacilityCost = getCatalogInvestmentPrice(
      'ESSENTIAL_INFRASTRUCTURE',
      id,
      mul(def.baseCapex, pow(fromNumber(def.capexGrowth), playerCount))
    );
    const fundedPlayerShare = playerCount > 0 ? fundingFactor : 1;
    const effectiveReliability = capacity > 0
      ? clamp01(dependencyFactor * (
          (baselineCapacity * baselineFundingFactor + playerCapacity * facility.condition * fundedPlayerShare) / capacity
        ))
      : 0;
    const conditionFactor = capacity > 0
      ? clamp01((baselineCapacity + playerCapacity * facility.condition) / capacity)
      : 0;
    const effectiveFundingPct = playerCount > 0 ? fundingFactor * 100 : baselineFundingFactor * 100;

    if (def.publiclyFunded) {
      publicOperating = add(publicOperating, add(operatingCost, personnelCost));
      publicMaintenance = add(publicMaintenance, maintenanceCost);
      publicDepreciation = add(publicDepreciation, depreciationCost);
    } else {
      privateOperating = add(privateOperating, add(operatingCost, personnelCost));
      privateMaintenance = add(privateMaintenance, maintenanceCost);
      privateDepreciation = add(privateDepreciation, depreciationCost);
      serviceRevenue = add(serviceRevenue, fees);
    }
    infrastructureAssets = add(infrastructureAssets, assetValue);

    results[id] = {
      def,
      facilities: count,
      playerFacilities: playerCount,
      capacityPerDay: capacity,
      productionPerDay: production,
      playerProductionPerDay: playerProduction,
      playerConsumptionPerDay: playerConsumption,
      supplyPerDay: supply,
      distributionLossesPerDay: distributionLosses,
      demandPerDay: demand,
      populationDemandPerDay: populationDemand[id],
      businessDemandPerDay: businessDemand[id],
      infrastructureDemandPerDay: infrastructureDemand[id],
      consumptionPerDay: consumption,
      unmetDemandPerDay: unmet,
      reserveUnits,
      reserveCapacity,
      reserveUsedPerDay: reserveUsedActual,
      coveragePct: coverage * 100,
      populationCoveragePct: populationCoverage * 100,
      businessCoveragePct: businessCoverage * 100,
      infrastructureCoveragePct: infrastructureCoverage * 100,
      dependencyCoveragePct: dependencyFactor * 100,
      qualityPct: effectiveReliability * 100,
      conditionPct: conditionFactor * 100,
      reliabilityPct: effectiveReliability * 100,
      downtimeSecondsPerDay: DAY_SECONDS * (1 - effectiveReliability),
      available: count > 0 && (production > 0 || reserveUnits > 0),
      fundingPct: effectiveFundingPct,
      operatingCostPerSec: operatingCost,
      personnelRequired,
      personnelCostPerSec: personnelCost,
      maintenanceCostPerSec: maintenanceCost,
      depreciationCostPerSec: depreciationCost,
      serviceRevenuePerSec: fees,
      nextFacilityCost,
      assetValue,
    };
  }

  const businessContinuity = {} as EssentialServicesMetrics['businessContinuity'];
  for (const sector of SECTOR_IDS) {
    const dependencies = BUSINESS_ESSENTIAL_DEPENDENCIES[sector];
    businessContinuity[sector] = dependencies.length > 0
      ? Math.min(...dependencies.map((id) => clamp01(results[id].businessCoveragePct / 100)))
      : 1;
  }

  // Shop resilience contracts are bounded, simulation-time entitlements.
  // They augment the canonical continuity metric consumed by computeEconomy;
  // they do not modify corporate cash, assets, or infrastructure capacity.
  const simulationSeconds = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
  for (const item of state.shop?.inventory ?? []) {
    const service = item.service;
    if (
      item.kind !== 'service' ||
      item.status !== 'ACTIVE' ||
      service?.kind !== 'resilience' ||
      simulationSeconds < service.startsAtWorldSeconds ||
      simulationSeconds >= service.expiresAtWorldSeconds ||
      !(service.sectorId in businessContinuity)
    ) continue;
    const sectorId = service.sectorId as keyof typeof businessContinuity;
    const bonus = Math.min(0.05, Math.max(0, service.continuityBonusPct / 100));
    businessContinuity[sectorId] = Math.min(1, businessContinuity[sectorId] + bonus);
  }

  let weightedWelfare = 0;
  let totalWeight = 0;
  for (const [id, weight] of Object.entries(ESSENTIAL_SERVICE_WELFARE.weights)) {
    const w = weight ?? 0;
    weightedWelfare += (results[id as EssentialServiceId]?.populationCoveragePct ?? 0) * w;
    totalWeight += w;
  }
  const welfarePct = totalWeight > 0 ? Math.max(0, Math.min(100, weightedWelfare / totalWeight)) : 100;
  const basePopulationDynamics = computePopulationDynamics(population, welfarePct, results.education.coveragePct);
  const worldEconomy = computeWorldEconomyMetrics(population, welfarePct);
  const taxPolicy = getTaxPolicyEffects(essential.taxRate);
  const populationDynamics = {
    ...basePopulationDynamics,
    customerDemandMultiplier: mulScalar(
      mul(basePopulationDynamics.customerDemandMultiplier, worldEconomy.householdDemandIndex),
      taxPolicy.demandFactor
    ),
  };

  const administrationCenters = Math.max(1, safeCount(essential.administrationCenters));
  const administrationEfficiency = Math.min(1, 0.6 + (administrationCenters - 1) * 0.08) * taxPolicy.adminEfficiencyFactor;
  const sanitationCoverage = clamp01(results.sanitation.coveragePct / 100);
  const housingCoverage = clamp01(results.housing.coveragePct / 100);
  const safetyCoverage = clamp01(results.public_safety.coveragePct / 100);
  const transportCoverage = clamp01(results.transportation.coveragePct / 100);
  const registeredAdministrationAssets = (state.corporateRegistry.capitalAssets ?? []).filter(
    (asset) => asset.status !== 'DISPOSED' && asset.sourceTransactionId?.startsWith('government-administration-center:')
  );
  const legacyAdministrationCenters = Math.max(1, administrationCenters - registeredAdministrationAssets.length);
  const legacyAdministrationAssets = geometricAssetValue(
    fromNumber(PUBLIC_ADMINISTRATION_CONFIG.baseConstructionCost),
    PUBLIC_ADMINISTRATION_CONFIG.constructionCostGrowth,
    legacyAdministrationCenters - 1
  );
  const registeredAdministrationValue = registeredAdministrationAssets.reduce(
    (total, asset) => add(total, calculateAssetBookValue(asset)), ZERO
  );
  infrastructureAssets = add(infrastructureAssets, add(legacyAdministrationAssets, registeredAdministrationValue));
  const administrationPersonnelCount = administrationCenters * PUBLIC_ADMINISTRATION_CONFIG.personnelPerCenter;
  const adminOperating = fromNumber(
    (
      PUBLIC_ADMINISTRATION_CONFIG.operatingCostPerCenterPerDay +
      PUBLIC_ADMINISTRATION_CONFIG.personnelCostPerCenterPerDay
    ) * administrationCenters / DAY_SECONDS
  );
  const adminMaintenance = fromNumber(
    PUBLIC_ADMINISTRATION_CONFIG.maintenanceCostPerCenterPerDay * administrationCenters / DAY_SECONDS
  );
  publicOperating = add(publicOperating, adminOperating);
  publicMaintenance = add(publicMaintenance, adminMaintenance);


  const serviceAndBusinessRevenue = add(taxableRevenuePerSec, serviceRevenue);
  const playerTaxRevenue = mulScalar(
    serviceAndBusinessRevenue,
    Math.max(0, Math.min(0.25, essential.taxRate)) * administrationEfficiency
  );
  const taxRevenue = add(worldEconomy.taxRevenuePerSec, playerTaxRevenue);

  const playerPublicTreasury = gte(essential.governmentBudget, essential.playerPublicTreasury ?? ZERO)
    ? (essential.playerPublicTreasury ?? ZERO)
    : essential.governmentBudget;
  const npcPublicReserve = subFloorZero(essential.governmentBudget, playerPublicTreasury);

  return {
    enabled: true,
    population,
    welfarePct,
    ...populationDynamics,
    services: results,
    businessContinuity,
    worldEconomy,
    publicBudget: essential.governmentBudget,
    playerPublicTreasury,
    npcPublicReserve,
    taxPolicyFactor: taxPolicy.adminEfficiencyFactor * taxPolicy.demandFactor,
    taxRevenuePerSec: taxRevenue,
    playerTaxRevenuePerSec: playerTaxRevenue,
    privateOperatingCostPerSec: privateOperating,
    privateMaintenanceCostPerSec: privateMaintenance,
    privateDepreciationCostPerSec: privateDepreciation,
    publicOperatingCostPerSec: publicOperating,
    publicMaintenanceCostPerSec: publicMaintenance,
    publicDepreciationCostPerSec: publicDepreciation,
    serviceRevenuePerSec: serviceRevenue,
    infrastructureAssets,
    administrationCenters,
    administrationPersonnelCount,
    administrationEfficiencyPct: administrationEfficiency * 100,
    permitCoveragePct: administrationEfficiency * 100,
    environmentalCompliancePct: sanitationCoverage * administrationEfficiency * 100,
    landAdministrationPct: housingCoverage * administrationEfficiency * 100,
    disasterReadinessPct: ((safetyCoverage + transportCoverage) / 2) * administrationEfficiency * 100,
  };
}

/** Service-specific operational multipliers for the pre-existing physical supply chains. */
export function getEssentialSupplyChainFactors(metrics: EssentialServicesMetrics) {
  const sector = (id: SectorId) => clamp01(metrics.businessContinuity[id] ?? 1);
  const service = (id: EssentialServiceId) => clamp01(metrics.services[id]?.coveragePct / 100);
  const distribution = Math.min(sector('logistics'), service('logistics'), service('transportation'));
  return {
    food_staples: { production: sector('food'), distribution, retail: sector('retail') },
    hardware_retail: { production: sector('manufacturing'), distribution, retail: sector('retail') },
    energy_compute: { production: sector('energy'), distribution, retail: sector('tech') },
    healthcare_pharma: { production: sector('healthcare'), distribution, retail: sector('healthcare') },
    orbital_aerospace: { production: sector('aerospace'), distribution, retail: sector('aerospace') },
  };
}

/** Advances population, reserve stocks, facility condition and the public treasury. */
export function advanceEssentialServicesState(
  state: GameState,
  metrics: EssentialServicesMetrics,
  dtSeconds: number
): EssentialServicesState {
  const current = state.essentialServices;
  if (!current || dtSeconds <= 0) return current;

  // Population is a world system, not an infrastructure unlock. The welfare model also runs
  // with neutral conditions before essential services are activated.
  const dayFraction = dtSeconds / DAY_SECONDS;
  const populationDelta = mulScalar(metrics.populationGrowthPerDay, dayFraction);
  const populationRaw = add(current.population, populationDelta);
  const nextPopulation = populationRaw.m < 0 ? ZERO : populationRaw;
  const ledger = current.populationLedger ?? {
    cumulativeBirths: ZERO,
    cumulativeDeaths: ZERO,
    cumulativeImmigration: ZERO,
    cumulativeEmigration: ZERO,
  };
  const nextPopulationLedger = {
    cumulativeBirths: add(ledger.cumulativeBirths, mulScalar(metrics.birthsPerDay, dayFraction)),
    cumulativeDeaths: add(ledger.cumulativeDeaths, mulScalar(metrics.deathsPerDay, dayFraction)),
    cumulativeImmigration: add(ledger.cumulativeImmigration, mulScalar(metrics.immigrationPerDay, dayFraction)),
    cumulativeEmigration: add(ledger.cumulativeEmigration, mulScalar(metrics.emigrationPerDay, dayFraction)),
  };

  if (!current.enabled || !metrics.enabled) {
    return { ...current, population: nextPopulation, populationLedger: nextPopulationLedger };
  }

  const facilities = { ...current.facilities };
  for (const def of ESSENTIAL_SERVICES) {
    const before = current.facilities[def.id] ?? { facilities: 0, condition: 1, reserves: 0 };
    const metric = metrics.services[def.id];
    const playerReserveDelta = (
      metric.playerProductionPerDay * (1 - clamp01(def.distributionLossPct / 100))
      - metric.playerConsumptionPerDay
    ) * dtSeconds / DAY_SECONDS;
    const reserveDelta = playerReserveDelta;
    const nextReserve = Math.max(0, Math.min(metric.reserveCapacity, before.reserves + reserveDelta));
    const maintenanceFactor = clamp01(metric.fundingPct / 100);
    const conditionDelta = (
      (2 * def.depreciationRatePerDay * maintenanceFactor) - def.depreciationRatePerDay
    ) * dtSeconds / DAY_SECONDS;
    facilities[def.id] = {
      facilities: safeCount(before.facilities),
      condition: clamp01(before.condition + conditionDelta),
      reserves: nextReserve,
    };
  }

  // Depreciation is an accrual expense, not a cash payment from the public treasury.
  const publicDailyOutflow = add(metrics.publicOperatingCostPerSec, metrics.publicMaintenanceCostPerSec);
  const budgetDelta = mulScalar(metrics.taxRevenuePerSec, dtSeconds);
  const publicCosts = mulScalar(publicDailyOutflow, dtSeconds);
  const nextBudget = subFloorZero(add(current.governmentBudget, budgetDelta), publicCosts);
  const currentPlayerTreasury = current.playerPublicTreasury ?? ZERO;
  const nextPlayerTreasury = gte(nextBudget, currentPlayerTreasury) ? currentPlayerTreasury : nextBudget;
  return {
    ...current,
    population: nextPopulation,
    populationLedger: nextPopulationLedger,
    facilities,
    governmentBudget: nextBudget,
    playerPublicTreasury: nextPlayerTreasury,
  };
}

/** Builds one facility. Public facilities consume the public treasury; private ones consume cash. */
export function buildEssentialFacility(
  state: GameState,
  id: EssentialServiceId
): { state: GameState; ok: boolean; message?: string } {
  const essential = state.essentialServices;
  const def = ESSENTIAL_SERVICE_MAP[id];
  if (!essential) return { state, ok: false, message: 'Essential-services state is unavailable' };
  if (!def) return { state, ok: false, message: 'Unknown essential service' };
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };

  const before = essential.facilities[id] ?? { facilities: 0, condition: 1, reserves: 0 };
  const count = safeCount(before.facilities);
  const cost = getCatalogInvestmentPrice('ESSENTIAL_INFRASTRUCTURE', id, mul(def.baseCapex, pow(fromNumber(def.capexGrowth), count)));
  const funds = def.publiclyFunded ? essential.governmentBudget : state.cash;
  if (!gte(funds, cost)) {
    return {
      state,
      ok: false,
      message: def.publiclyFunded
        ? 'Insufficient public budget. Transfer funds into the government budget first.'
        : 'Insufficient cash to construct this facility.',
    };
  }

  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity')
    ?? state.corporateRegistry.entities[0];
  if (!entity) return { state, ok: false, message: 'Parent legal entity not found.' };
  if (!isCatalogInvestmentCurrencyCompatible('ESSENTIAL_INFRASTRUCTURE', id, cost, entity.functionalCurrency)) return { state, ok: false, message: 'Investment quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  const postedAt = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const transactionId = 'essential-facility:' + id + ':' + count + ':' + state.corporateRegistry.nextJournalSequence;
  const fundingAccount = def.publiclyFunded ? 'ASSET.PUBLIC_TREASURY' : 'ASSET.CASH';
  const journal = postCapitalInvestmentJournal(state.corporateRegistry, {
    transactionId,
    entityId: entity.id,
    description: 'Essential infrastructure construction — ' + def.name,
    postedAt,
    currency: entity.functionalCurrency,
    amount: cost,
    investmentType: 'FACILITY_EXPANSION',
    costCategory: 'CONSTRUCTION',
    assetClass: 'ESSENTIAL_INFRASTRUCTURE:' + id,
    acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
    assetAccountCode: 'ASSET.FACILITIES',
    fundingSources: [{ accountCode: fundingAccount, amount: cost }],
  });
  if (!journal.ok) return { state, ok: false, message: journal.message };
  const nextEssential: EssentialServicesState = {
    ...essential,
    facilities: {
      ...essential.facilities,
      [id]: {
        facilities: count + 1,
        condition: count > 0
          ? ((count * before.condition) + 1) / (count + 1)
          : 1,
        reserves: before.reserves,
      },
    },
    governmentBudget: def.publiclyFunded
      ? subFloorZero(essential.governmentBudget, cost)
      : essential.governmentBudget,
    playerPublicTreasury: def.publiclyFunded
      ? subFloorZero(essential.playerPublicTreasury ?? ZERO, cost)
      : (essential.playerPublicTreasury ?? ZERO),
  };
  return {
    state: {
      ...state,
      corporateRegistry: journal.registry,
      cash: def.publiclyFunded ? state.cash : subFloorZero(state.cash, cost),
      management: { ...state.management, totalInvestedCapital: add(state.management.totalInvestedCapital, cost) },
      essentialServices: nextEssential,
    },
    ok: true,
    message: `${def.name} facility constructed`,
  };
}

/** Transfers a configurable share of corporate cash into the public infrastructure budget. */
export function fundGovernmentBudget(
  state: GameState,
  fraction = 0.1
): { state: GameState; ok: boolean; message?: string } {
  const safeFraction = Math.max(0, Math.min(0.9, Number.isFinite(fraction) ? fraction : 0));
  const amount = mulScalar(state.cash, safeFraction);
  if (!gt(amount, ZERO)) return { state, ok: false, message: 'No cash available to transfer' };
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const entity = compliance.entity!;
  const journal = postSimpleJournal(state.corporateRegistry, {
    transactionId: 'public-budget-transfer:' + state.corporateRegistry.nextJournalSequence,
    entityId: entity.id,
    description: 'Transfer from corporate treasury to public infrastructure budget',
    postedAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
    sourceType: 'adjustment',
    debitAccount: 'ASSET.PUBLIC_TREASURY',
    creditAccount: 'ASSET.CASH',
    amount,
    currency: entity.functionalCurrency,
  });
  if (!journal.ok) return { state, ok: false, message: journal.message };
  return {
    state: {
      ...state,
      corporateRegistry: journal.registry,
      cash: subFloorZero(state.cash, amount),
      essentialServices: {
        ...state.essentialServices,
        governmentBudget: add(state.essentialServices.governmentBudget, amount),
        playerPublicTreasury: add(state.essentialServices.playerPublicTreasury ?? ZERO, amount),
      },
    },
    ok: true,
    message: `Transferred ${Math.round(safeFraction * 100)}% of available cash to the public budget`,
  };
}

export function activateEssentialServices(
  state: GameState
): { state: GameState; ok: boolean; message?: string } {
  if (state.essentialServices.enabled) return { state, ok: false, message: 'Essential services are already active' };
  const population = state.essentialServices.population;
  const generatedBaseline = createWorldBaselineFacilities(population);
  const baselineFacilities = Object.fromEntries(ESSENTIAL_SERVICES.map((service) => [
    service.id,
    Math.max(
      safeCount(state.essentialServices.baselineFacilities?.[service.id] ?? 0),
      generatedBaseline[service.id]
    ),
  ])) as Record<EssentialServiceId, number>;
  const administrationCenters = Math.max(1, state.essentialServices.administrationCenters);
  const openingReserve = getWorldOpeningPublicReserve(
    baselineFacilities,
    administrationCenters,
    state.essentialServices.facilities
  );
  const governmentBudget = gte(state.essentialServices.governmentBudget, openingReserve)
    ? state.essentialServices.governmentBudget
    : openingReserve;

  return {
    state: {
      ...state,
      essentialServices: {
        ...createInitialEssentialServicesState(true),
        population,
        populationLedger: state.essentialServices.populationLedger,
        facilities: state.essentialServices.facilities,
        baselineFacilities,
        governmentBudget,
        playerPublicTreasury: state.essentialServices.playerPublicTreasury ?? ZERO,
        administrationCenters,
        taxRate: state.essentialServices.taxRate,
      },
    },
    ok: true,
    message: 'Essential-services simulation activated with NPC baseline infrastructure and an opening public reserve.',
  };
}

export function getAdministrationCenterCost(currentCenters: number) {
  const scenarioCost = mul(
    fromNumber(PUBLIC_ADMINISTRATION_CONFIG.baseConstructionCost),
    pow(fromNumber(PUBLIC_ADMINISTRATION_CONFIG.constructionCostGrowth), Math.max(0, safeCount(currentCenters) - 1))
  );
  return getCatalogInvestmentPrice('ESSENTIAL_INFRASTRUCTURE', 'public_administration_center', scenarioCost);
}

/** Adds administrative capacity for permits, taxation, land records and disaster coordination. */
export function buildAdministrationCenter(
  state: GameState
): { state: GameState; ok: boolean; message?: string } {
  const essential = state.essentialServices;
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const cost = getAdministrationCenterCost(essential.administrationCenters);
  if (!gte(essential.governmentBudget, cost)) {
    return { state, ok: false, message: 'Insufficient public budget for an administration center' };
  }
  const entity = compliance.entity!;
  if (!isCatalogInvestmentCurrencyCompatible('ESSENTIAL_INFRASTRUCTURE', 'public_administration_center', cost, entity.functionalCurrency)) return { state, ok: false, message: 'Investment quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  const postedAt = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const journal = postCapitalInvestmentJournal(state.corporateRegistry, {
    transactionId: 'government-administration-center:' + essential.administrationCenters + ':' + state.corporateRegistry.nextJournalSequence,
    entityId: entity.id,
    description: 'Government administration center construction',
    postedAt,
    currency: entity.functionalCurrency,
    amount: cost,
    investmentType: 'FACILITY_EXPANSION',
    costCategory: 'CONSTRUCTION',
    assetClass: 'PUBLIC_ADMINISTRATION_CENTER',
    acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
    assetAccountCode: 'ASSET.ADMINISTRATION_CENTERS',
    fundingSources: [{ accountCode: 'ASSET.PUBLIC_TREASURY', amount: cost }],
  });
  if (!journal.ok) return { state, ok: false, message: journal.message };
  return {
    state: {
      ...state,
      corporateRegistry: journal.registry,
      essentialServices: {
        ...essential,
        administrationCenters: essential.administrationCenters + 1,
        governmentBudget: subFloorZero(essential.governmentBudget, cost),
        playerPublicTreasury: subFloorZero(essential.playerPublicTreasury ?? ZERO, cost),
      },
      management: { ...state.management, totalInvestedCapital: add(state.management.totalInvestedCapital, cost) },
    },
    ok: true,
    message: 'Government administration center constructed',
  };
}

export function setEssentialServicesPopulation(
  state: GameState,
  population: number | BigNum
): { state: GameState; ok: boolean; message?: string } {
  const nextPopulation = typeof population === 'number'
    ? (Number.isFinite(population) ? fromNumber(Math.max(0, Math.floor(population))) : null)
    : (isValidBN(population) && population.m >= 0 ? population : null);
  if (!nextPopulation) {
    return { state, ok: false, message: 'Population must be a valid non-negative number' };
  }
  if (gt(nextPopulation, state.essentialServices.population)) {
    return {
      state,
      ok: false,
      message: 'Population grows automatically through births and migration; manual increases are disabled.',
    };
  }
  return {
    state: {
      ...state,
      essentialServices: { ...state.essentialServices, population: nextPopulation },
    },
    ok: true,
    message: `Population updated to ${formatBN(nextPopulation, 'standard', { compact: true })}`,
  };
}

export function setEssentialServicesTaxRate(
  state: GameState,
  taxRate: number
): { state: GameState; ok: boolean; message?: string } {
  const nextRate = Math.max(0, Math.min(0.25, Number.isFinite(taxRate) ? taxRate : 0));
  return {
    state: { ...state, essentialServices: { ...state.essentialServices, taxRate: nextRate } },
    ok: true,
    message: `Public tax rate set to ${(nextRate * 100).toFixed(1)}%`,
  };
}

/** Restores player-built facilities of one service category back to 100% condition with audited ledger posting. */
export function rehabilitateEssentialFacility(
  state: GameState,
  id: EssentialServiceId
): { state: GameState; ok: boolean; message?: string } {
  const essential = state.essentialServices;
  const def = ESSENTIAL_SERVICE_MAP[id];
  if (!essential || !def) return { state, ok: false, message: 'Essential service is unavailable.' };
  const before = essential.facilities[id];
  const playerCount = safeCount(before?.facilities ?? 0);
  if (playerCount <= 0) return { state, ok: false, message: 'No player-owned facilities to rehabilitate.' };
  if (before.condition >= 0.999) return { state, ok: false, message: `${def.name} facilities are already at 100% condition.` };

  const cost = getEssentialFacilityRehabilitationCost(state, id);
  const funds = def.publiclyFunded ? essential.governmentBudget : state.cash;
  if (!gte(funds, cost)) {
    return {
      state,
      ok: false,
      message: def.publiclyFunded
        ? 'Insufficient public budget to rehabilitate these facilities.'
        : 'Insufficient corporate cash to rehabilitate these facilities.',
    };
  }
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity')
    ?? state.corporateRegistry.entities[0];
  if (!entity) return { state, ok: false, message: 'Parent legal entity not found.' };

  const creditAccount = def.publiclyFunded ? 'ASSET.PUBLIC_TREASURY' : 'ASSET.CASH';
  const journal = postSimpleJournal(state.corporateRegistry, {
    transactionId: `essential-rehab:${id}:${state.corporateRegistry.nextJournalSequence}`,
    entityId: entity.id,
    description: `Facility rehabilitation & maintenance overhaul — ${def.name}`,
    postedAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
    sourceType: 'asset_upgrade',
    debitAccount: 'EXPENSE.OPERATING',
    creditAccount,
    amount: cost,
    currency: entity.functionalCurrency,
  });
  if (!journal.ok) return { state, ok: false, message: journal.message };

  return {
    state: {
      ...state,
      corporateRegistry: journal.registry,
      cash: def.publiclyFunded ? state.cash : subFloorZero(state.cash, cost),
      essentialServices: {
        ...essential,
        governmentBudget: def.publiclyFunded ? subFloorZero(essential.governmentBudget, cost) : essential.governmentBudget,
        playerPublicTreasury: def.publiclyFunded
          ? subFloorZero(essential.playerPublicTreasury ?? ZERO, cost)
          : (essential.playerPublicTreasury ?? ZERO),
        facilities: {
          ...essential.facilities,
          [id]: { ...before, condition: 1 },
        },
      },
    },
    ok: true,
    message: `${def.name} rehabilitated to 100% condition.`,
  };
}
