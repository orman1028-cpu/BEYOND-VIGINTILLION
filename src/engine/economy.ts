import {
  add,
  div,
  fromNumber,
  geometricSeriesCost,
  getScaleName,
  gt,
  gte,
  isNegative,
  max,
  min,
  mul,
  mulScalar,
  pow,
  sub,
  subFloorZero,
  toNumberClamped,
  ZERO,
  ONE,
  type BigNum,
} from './bigNum';
import { computeBusinessEnvironment, BASE_BENCHMARK_INTEREST_RATE_PCT } from './businessReality';
import {
  computeCreditRating,
  createInitialCorporateState,
  getAggregateCreditLimit,
  getInterestExpensePerSec,
  getInvestmentIncomePerSec,
  getTotalDebt,
  getTotalInvestmentsValue,
} from './corporate';
import {
  ACQUISITION_MAP,
  ACQUISITION_TARGETS,
  CORPORATE_MERGER_MAP,
  CORPORATE_MERGERS,
  DEBT_FACILITIES,
  INVESTMENT_INSTRUMENTS,
} from './data/corporate';
import { EXPANSIONS } from './data/expansions';
import { BUSINESSES, SECTOR_MAP, SECTORS } from './data/industries';
import { resolveMilestoneById, WEALTH_MILESTONES } from './data/milestones';
import { calculateAchievementRewardMultipliers } from './AchievementIntelligence';
import { MARKETING_TIERS, PROCUREMENT_TIERS, STAFFING_LEVELS } from './data/supplyChain';
import { UPGRADES } from './data/upgrades';
import { RESEARCH_FACILITIES, RESEARCH_MATERIALS, RESEARCH_NODES, RESEARCH_NODE_MAP, RESEARCH_FACILITY_OPERATING_COST_PER_DAY } from './data/research';
import {
  evaluateRequirements,
  getSectorIndustryLevel,
  getSectorOwnedCompanyCount,
  getTotalBranchesCount,
  type RequirementContext,
} from './requirements';
import { computeEssentialServicesMetrics, getEssentialSupplyChainFactors } from './essentialServices';
import { allocateLegacyWorkforcePayroll, computeWorkforceMetrics, evaluateWorkforceHiring, getBusinessWorkforceMetrics } from './workforce';
import { getWorkforceScheduleFactor } from './workforceManagement';
import { calculateWorkforceStrategyEffects } from './workforceEnterprise';
import { getLegacyWorkforcePayrollCoverageFactor } from './workforcePayroll';
import { calculateAssetBookValue } from './capitalInvestment';
import { getBusinessAcquisitionReferencePrice, getCatalogInvestmentPrice } from './globalBusinessValuation';
import { calculateOrganizationEffects } from './organization';
import { computeParallelOperationsLiveRates } from './corporateRevenueCatalog';
import { ESSENTIAL_SERVICES } from './data/essentialServices';
import { evaluateSupplyChainMetrics } from './supplyChain';
import { getStrategyLabEffects } from './strategyLab';
import type {
  BusinessMetrics,
  CorporateFinanceMetrics,
  DebtFacilityId,
  EconomicSummary,
  GameState,
  InvestmentId,
  MarketingTier,
  PrestigeCurrencies,
  ProcurementTier,
  Requirement,
  RequirementEvaluation,
  SectorId,
  SectorMetrics,
  StaffingLevel,
  WealthMilestoneDef,
} from './types';

const SECTOR_INPUT_COST_EXPOSURE: Readonly<Record<SectorId, number>> = {
  food: 0.45,
  retail: 0.25,
  manufacturing: 0.65,
  logistics: 0.6,
  realestate: 0.15,
  finance: 0.1,
  tech: 0.35,
  energy: 0.7,
  healthcare: 0.35,
  frontier_biotech: 0.35,
  aerospace: 0.55,
  professional: 0.18,
  services: 0.32,
  utilities: 0.55,
  education_media: 0.22,
};

export function getPrestigeMultipliers(prestige: PrestigeCurrencies): {
  revenueMult: number;
  clickMult: number;
  synergyBonus: number;
  valuationMult: number;
} {
  const lp = Math.max(0, toNumberClamped(prestige.legacyPoints));
  const ct = Math.max(0, toNumberClamped(prestige.cosmicTokens));
  const inf = Math.max(0, toNumberClamped(prestige.infinityShards));
  const te = Math.max(0, toNumberClamped(prestige.transcendenceEnergy));

  const legacyMult = lp > 0 ? 1 + Math.min(1e12, lp * 0.25) : 1;
  const cosmicMult = ct > 0 ? 1 + Math.min(1e12, ct * 0.75) : 1;
  const infinityMult = inf > 0 ? 1 + Math.min(1e12, inf * 2.5) : 1;
  const transcendMult = te > 0 ? 1 + Math.min(1e12, te * 10) : 1;

  return {
    revenueMult: legacyMult * cosmicMult * infinityMult * transcendMult,
    clickMult: 1 + lp * 0.35 + ct * 0.5 + inf * 1.5 + te * 5,
    synergyBonus: 1 + ct * 0.15 + inf * 0.35,
    valuationMult: 1 + inf * 0.25 + te * 0.5,
  };
}

export function getBusinessUnitBasePrice(businessId: string): BigNum {
  return getBusinessAcquisitionReferencePrice(businessId);
}

/** Legacy price curve retained only to value pre-registry assets in old saves. */
export function getLegacyBusinessUnitCost(businessId: string, owned: number, qty = 1): BigNum {
  const def = BUSINESSES.find((b) => b.id === businessId);
  if (!def) return ZERO;
  return geometricSeriesCost(def.baseCost, def.costGrowth, owned, qty);
}

export function getBusinessUnitCost(
  businessId: string,
  owned: number,
  qty = 1
): BigNum {
  const def = BUSINESSES.find((b) => b.id === businessId);
  if (!def) return ZERO;
  return geometricSeriesCost(getBusinessUnitBasePrice(businessId), def.costGrowth, owned, qty);
}

export function getLegacyBusinessLevelCost(businessId: string, currentLevel: number): BigNum {
  const def = BUSINESSES.find((b) => b.id === businessId);
  if (!def) return ZERO;
  const lvl = Math.max(0, currentLevel - 1);
  return mul(def.levelCostBase, pow(fromNumber(def.levelCostGrowth), lvl));
}

export function getBusinessLevelCost(businessId: string, currentLevel: number): BigNum {
  const def = BUSINESSES.find((b) => b.id === businessId);
  if (!def) return ZERO;
  const lvl = Math.max(0, currentLevel - 1);
  return mul(mulScalar(getBusinessUnitBasePrice(businessId), 4), pow(fromNumber(def.levelCostGrowth), lvl));
}

export function getLegacyBusinessBranchCost(businessId: string, currentBranches: number): BigNum {
  const def = BUSINESSES.find((b) => b.id === businessId);
  if (!def) return ZERO;
  const br = Math.max(0, currentBranches - 1);
  return mul(def.baseBranchCost, pow(fromNumber(def.branchCostGrowth), br));
}

export function getBusinessBranchCost(businessId: string, currentBranches: number): BigNum {
  const def = BUSINESSES.find((b) => b.id === businessId);
  if (!def) return ZERO;
  const br = Math.max(0, currentBranches - 1);
  return mul(mulScalar(getBusinessUnitBasePrice(businessId), 8), pow(fromNumber(def.branchCostGrowth), br));
}

export function getHoldingMergerCost(sectorId: SectorId, mergedCount: number): BigNum {
  const sec = SECTOR_MAP[sectorId];
  const order = sec ? sec.order : 1;
  return pow(fromNumber(10), 4 + order * 1.5 + mergedCount * 0.6);
}

export function getHoldingMergerRequirements(sectorId: SectorId): Requirement[] {
  const shortName = SECTOR_MAP[sectorId]?.shortName ?? sectorId;
  return [
    {
      type: 'sector_owned_count',
      targetId: sectorId,
      value: 2,
      label: `${shortName} distinct companies`,
    },
    {
      type: 'industry_level',
      targetId: sectorId,
      value: 5,
      label: `${shortName} industry level`,
    },
    {
      type: 'operating_positive',
      value: 1,
      label: 'Profitable operations',
    },
  ];
}

/**
 * Comprehensive Dependency & Reference Integrity Validator:
 * Checks Sectors, Businesses, Upgrades, Expansions, all Requirement target IDs,
 * Circular Dependencies, and Topological Reachability.
 */
export function validateDependencyGraph(): {
  valid: boolean;
  cycles: string[];
  invalidRefs: string[];
  topologicalOrder: SectorId[];
} {
  const visited = new Set<SectorId>();
  const visiting = new Set<SectorId>();
  const order: SectorId[] = [];
  const cycles: string[] = [];
  const invalidRefs: string[] = [];

  const bizIdSet = new Set(BUSINESSES.map((b) => b.id));
  const upIdSet = new Set(UPGRADES.map((u) => u.id));
  const expIdSet = new Set(EXPANSIONS.map((e) => e.id));
  const validSectorIds = new Set(SECTORS.map((sector) => sector.id));
  const seenSectorIds = new Set<string>();
  const seenSectorOrders = new Set<number>();
  const validSynergyKinds = new Set(['revenue_mult', 'expense_reduction', 'capacity_mult', 'click_mult', 'valuation_mult']);

  // Runtime catalog checks complement compile-time SectorId constraints.
  for (const sector of SECTORS) {
    if (seenSectorIds.has(sector.id)) invalidRefs.push('Duplicate sector id: ' + sector.id);
    seenSectorIds.add(sector.id);
    if (!Number.isInteger(sector.order) || sector.order < 1) {
      invalidRefs.push('Sector has invalid order: ' + sector.id + ' (' + sector.order + ')');
    } else if (seenSectorOrders.has(sector.order)) {
      invalidRefs.push('Duplicate sector order: ' + sector.order);
    }
    seenSectorOrders.add(sector.order);
    const seenDependencies = new Set<string>();
    for (const dependencyId of sector.dependencies) {
      if (seenDependencies.has(dependencyId)) invalidRefs.push('Repeated dependency: ' + sector.id + ' -> ' + dependencyId);
      seenDependencies.add(dependencyId);
    }
    for (const synergy of sector.synergies) {
      if (synergy.targetSector !== 'all' && !validSectorIds.has(synergy.targetSector)) {
        invalidRefs.push('Unknown synergy target: ' + sector.id + ' -> ' + synergy.targetSector);
      }
      if (!validSynergyKinds.has(synergy.kind)) invalidRefs.push('Unknown synergy kind in sector: ' + sector.id);
      if (!Number.isFinite(synergy.perLevelBonus) || synergy.perLevelBonus < 0) {
        invalidRefs.push('Invalid synergy bonus in sector: ' + sector.id);
      }
      if (!synergy.description.trim()) invalidRefs.push('Missing synergy description in sector: ' + sector.id);
    }
  }

  for (const business of BUSINESSES) {
    if (!validSectorIds.has(business.sectorId)) {
      invalidRefs.push('Business has unknown sector: ' + business.id + ' -> ' + business.sectorId);
    }
  }

  function validateRequirements(owner: string, reqs: ReadonlyArray<Requirement>) {
    for (const r of reqs) {
      if ((r.type === 'business_owned' || r.type === 'business_level') && r.targetId) {
        if (!bizIdSet.has(r.targetId)) {
          invalidRefs.push(`${owner} references unknown business "${r.targetId}"`);
        }
      } else if (
        (r.type === 'sector_unlocked' ||
          r.type === 'sector_owned_count' ||
          r.type === 'industry_level') &&
        r.targetId
      ) {
        const isValidCompositeLifeSciences =
          (r.type === 'sector_owned_count' || r.type === 'industry_level') &&
          r.targetId === 'life_sciences';
        if (!(r.targetId in SECTOR_MAP) && !isValidCompositeLifeSciences) {
          invalidRefs.push(`${owner} references unknown sector "${r.targetId}"`);
        }
      } else if (r.type === 'previous_upgrade' && r.targetId) {
        if (!upIdSet.has(r.targetId)) {
          invalidRefs.push(`${owner} references unknown upgrade "${r.targetId}"`);
        }
      } else if (r.type === 'expansion_owned' && r.targetId) {
        if (!expIdSet.has(r.targetId)) {
          invalidRefs.push(`${owner} references unknown expansion "${r.targetId}"`);
        }
      } else if (r.type === 'acquisition_owned' && r.targetId) {
        if (!ACQUISITION_MAP[r.targetId]) {
          invalidRefs.push(`${owner} references unknown acquisition "${r.targetId}"`);
        }
      }
    }
  }

  function dfsSector(id: SectorId, path: SectorId[]) {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      cycles.push(`Sector cycle: ${[...path, id].join(' -> ')}`);
      return;
    }
    visiting.add(id);
    const sec = SECTOR_MAP[id];
    if (sec) {
      for (const dep of sec.dependencies) {
        if (!SECTOR_MAP[dep]) {
          invalidRefs.push(`Sector "${id}" depends on unknown sector "${dep}"`);
        } else {
          dfsSector(dep, [...path, id]);
        }
      }
    }
    visiting.delete(id);
    visited.add(id);
    order.push(id);
  }

  for (const s of SECTORS) {
    dfsSector(s.id, []);
    validateRequirements(`sector:${s.id}`, s.unlockRequirements);
  }

  // Validate Upgrades graph & references
  const upState = new Map<string, number>();
  const upMap = new Map(UPGRADES.map((u) => [u.id, u]));
  function dfsUpgrade(id: string) {
    const st = upState.get(id) ?? 0;
    if (st === 2) return;
    if (st === 1) {
      cycles.push(`Upgrade cycle detected at ${id}`);
      return;
    }
    upState.set(id, 1);
    const up = upMap.get(id);
    if (up) {
      for (const r of up.requirements) {
        if (r.type === 'previous_upgrade' && r.targetId && upMap.has(r.targetId)) {
          dfsUpgrade(r.targetId);
        }
      }
    }
    upState.set(id, 2);
  }
  for (const u of UPGRADES) {
    validateRequirements(`upgrade:${u.id}`, u.requirements);
    dfsUpgrade(u.id);
  }

  // Validate Expansions graph & references
  const expState = new Map<string, number>();
  const expMap = new Map(EXPANSIONS.map((e) => [e.id, e]));
  function dfsExpansion(id: string) {
    const st = expState.get(id) ?? 0;
    if (st === 2) return;
    if (st === 1) {
      cycles.push(`Expansion cycle detected at ${id}`);
      return;
    }
    expState.set(id, 1);
    const exp = expMap.get(id);
    if (exp) {
      for (const r of exp.requirements) {
        if (r.type === 'expansion_owned' && r.targetId && expMap.has(r.targetId)) {
          dfsExpansion(r.targetId);
        }
      }
    }
    expState.set(id, 2);
  }
  for (const e of EXPANSIONS) {
    validateRequirements(`expansion:${e.id}`, e.requirements);
    dfsExpansion(e.id);
  }

  // Validate Businesses graph & references
  const bizState = new Map<string, number>();
  const bizMap = new Map(BUSINESSES.map((b) => [b.id, b]));
  function dfsBiz(id: string) {
    const st = bizState.get(id) ?? 0;
    if (st === 2) return;
    if (st === 1) {
      cycles.push(`Business cycle detected at ${id}`);
      return;
    }
    bizState.set(id, 1);
    const biz = bizMap.get(id);
    if (biz) {
      for (const r of biz.unlockRequirements) {
        if ((r.type === 'business_owned' || r.type === 'business_level') && r.targetId && bizMap.has(r.targetId)) {
          dfsBiz(r.targetId);
        }
      }
    }
    bizState.set(id, 2);
  }
  for (const b of BUSINESSES) {
    validateRequirements(`business:${b.id}`, b.unlockRequirements);
    dfsBiz(b.id);
  }

  // Validate Phase 3 Rival Acquisitions & Cross-Sector Mergers catalog integrity
  const acqIdSet = new Set<string>();
  for (const acq of ACQUISITION_TARGETS) {
    if (acqIdSet.has(acq.id)) {
      invalidRefs.push(`Duplicate acquisition id "${acq.id}"`);
    }
    acqIdSet.add(acq.id);
    for (const sId of acq.sectorIds) {
      if (!(sId in SECTOR_MAP)) {
        invalidRefs.push(`acquisition:${acq.id} references unknown sector "${sId}"`);
      }
    }
    if (acq.unlockRequirements) {
      validateRequirements(`acquisition:${acq.id}`, acq.unlockRequirements);
    }
  }
  const mergerIdSet = new Set<string>();
  for (const m of CORPORATE_MERGERS) {
    if (mergerIdSet.has(m.id)) {
      invalidRefs.push(`Duplicate merger id "${m.id}"`);
    }
    mergerIdSet.add(m.id);
    for (const reqId of m.requiredAcquisitionIds) {
      if (!acqIdSet.has(reqId)) {
        invalidRefs.push(`merger:${m.id} references unknown acquisition "${reqId}"`);
      }
    }
    if (m.unlockRequirements) {
      validateRequirements(`merger:${m.id}`, m.unlockRequirements);
    }
  }
  for (const inv of INVESTMENT_INSTRUMENTS) {
    if (inv.unlockRequirements) {
      validateRequirements(`investment:${inv.id}`, inv.unlockRequirements);
    }
  }
  for (const fac of DEBT_FACILITIES) {
    if (fac.unlockRequirements) {
      validateRequirements(`debt:${fac.id}`, fac.unlockRequirements);
    }
  }
  for (const [tier, cfg] of Object.entries(PROCUREMENT_TIERS)) {
    validateRequirements(`procurement:${tier}`, cfg.unlockRequirements);
  }
  for (const [lvl, cfg] of Object.entries(STAFFING_LEVELS)) {
    validateRequirements(`staffing:${lvl}`, cfg.unlockRequirements);
  }
  for (const [tier, cfg] of Object.entries(MARKETING_TIERS)) {
    validateRequirements(`marketing:${tier}`, cfg.unlockRequirements);
  }

  return {
    valid: cycles.length === 0 && invalidRefs.length === 0,
    cycles,
    invalidRefs,
    topologicalOrder: order,
  };
}

// Compute topological sector order once from live SECTORS definition (never hardcoded)
const SECTOR_TOPOLOGICAL_ORDER: SectorId[] = validateDependencyGraph().topologicalOrder;

function getHoldingTierName(subsidiaryCount: number, activeSectors: number): string {
  if (subsidiaryCount >= 8) return 'Sovereign Mega-Conglomerate';
  if (subsidiaryCount >= 5) return 'Multinational Holding Group';
  if (subsidiaryCount >= 3) return 'Integrated Parent Corporation';
  if (subsidiaryCount >= 1) return 'Regional Holding Company';
  if (activeSectors >= 3) return 'Diversified Enterprise';
  return 'Independent Venture';
}

export function computeEconomy(state: GameState): EconomicSummary {
  const businessEnvironment = computeBusinessEnvironment(state.worldTime);
  const strategyEffects = getStrategyLabEffects(state);
  let clickFlatBonus = ZERO;
  let clickMult = strategyEffects.clickMult;
  let globalRevenueMult = strategyEffects.globalRevMult;
  let globalExpenseMult = strategyEffects.globalExpMult;
  let globalCapacityMult = 1;
  let synergyPowerMult = 1;
  let autoClickRate = 0;
  let autoClickUnlocked = false;
  let valuationBonusMult = strategyEffects.valuationMult;

  const effectiveDemandMult =
    businessEnvironment.cyclePhase === 'contraction' && strategyEffects.contractionBuffer > 0
      ? 1 - (1 - businessEnvironment.marketDemandMultiplier) * (1 - strategyEffects.contractionBuffer)
      : businessEnvironment.marketDemandMultiplier;
  const effectiveInputCostMult =
    businessEnvironment.cyclePhase === 'contraction' && strategyEffects.contractionBuffer > 0
      ? 1 + (businessEnvironment.inputCostMultiplier - 1) * (1 - strategyEffects.contractionBuffer)
      : businessEnvironment.inputCostMultiplier;

  const bizRevMult: Record<string, number> = {};
  const bizExpMult: Record<string, number> = {};
  const secRevMult: Partial<Record<SectorId, number>> = { ...strategyEffects.sectorRevMults };
  const secExpMult: Partial<Record<SectorId, number>> = { ...strategyEffects.sectorExpMults };

  for (const upId of state.upgrades) {
    const up = UPGRADES.find((u) => u.id === upId);
    if (!up) continue;
    const ef = up.effect;
    switch (ef.type) {
      case 'click_flat':
        clickFlatBonus = add(clickFlatBonus, ef.value);
        break;
      case 'click_mult':
        clickMult *= ef.value;
        break;
      case 'business_revenue_mult':
        bizRevMult[ef.businessId] = (bizRevMult[ef.businessId] ?? 1) * ef.value;
        break;
      case 'business_expense_mult':
        bizExpMult[ef.businessId] = (bizExpMult[ef.businessId] ?? 1) * ef.value;
        break;
      case 'sector_revenue_mult': {
        const targets: SectorId[] = ef.sectorId === 'healthcare' ? ['healthcare', 'frontier_biotech'] : [ef.sectorId];
        for (const target of targets) secRevMult[target] = (secRevMult[target] ?? 1) * ef.value;
        break;
      }
      case 'sector_expense_mult': {
        const targets: SectorId[] = ef.sectorId === 'healthcare' ? ['healthcare', 'frontier_biotech'] : [ef.sectorId];
        for (const target of targets) secExpMult[target] = (secExpMult[target] ?? 1) * ef.value;
        break;
      }
      case 'global_revenue_mult':
        globalRevenueMult *= ef.value;
        break;
      case 'global_expense_mult':
        globalExpenseMult *= ef.value;
        break;
      case 'global_capacity_mult':
        globalCapacityMult *= ef.value;
        break;
      case 'global_auto_mult':
        globalRevenueMult *= ef.value;
        break;
      case 'unlock_auto_clicker':
        autoClickUnlocked = true;
        autoClickRate = Math.max(autoClickRate, ef.clicksPerSecond);
        break;
      case 'auto_clicker_speed':
        autoClickUnlocked = true;
        autoClickRate = Math.max(autoClickRate, ef.clicksPerSecond);
        break;
      case 'synergy_power_mult':
        synergyPowerMult *= ef.value;
        break;
    }
  }

  // Completed R&D projects feed the same economic ledger as existing upgrades.
  // Legacy upgrade IDs remain authoritative and are not re-applied here.
  for (const researchId of state.research?.completedResearch ?? []) {
    const node = RESEARCH_NODE_MAP[researchId];
    if (!node) continue;
    const effect = node.effect;
    switch (effect.type) {
      case 'click_mult':
        clickMult *= effect.value;
        break;
      case 'auto_clicker_speed':
        autoClickUnlocked = true;
        autoClickRate = Math.max(autoClickRate, effect.clicksPerSecond);
        break;
      case 'global_revenue_mult':
        globalRevenueMult *= effect.value;
        break;
      case 'global_expense_mult':
        globalExpenseMult *= effect.value;
        break;
      case 'sector_revenue_mult': {
        const targets: SectorId[] = effect.sectorId === 'healthcare' ? ['healthcare', 'frontier_biotech'] : [effect.sectorId];
        for (const target of targets) secRevMult[target] = (secRevMult[target] ?? 1) * effect.value;
        break;
      }
      case 'sector_expense_mult': {
        const targets: SectorId[] = effect.sectorId === 'healthcare' ? ['healthcare', 'frontier_biotech'] : [effect.sectorId];
        for (const target of targets) secExpMult[target] = (secExpMult[target] ?? 1) * effect.value;
        break;
      }
    }
  }

  let expansionAssets = ZERO;
  const capitalAssetRegister = state.corporateRegistry.capitalAssets ?? [];
  for (const exId of state.expansions) {
    const ex = EXPANSIONS.find((e) => e.id === exId);
    if (!ex) continue;
    const registeredExpansionAssets = capitalAssetRegister.filter(
      (asset) => asset.status !== 'DISPOSED' && asset.sourceTransactionId?.startsWith('expansion-buy:' + exId + ':')
    );
    const expansionCarryingValue = registeredExpansionAssets.length
      ? registeredExpansionAssets.reduce((total, asset) => add(total, calculateAssetBookValue(asset)), ZERO)
      : ex.assetValue; // Grandfathered legacy saves retain their historical simulation basis.
    expansionAssets = add(expansionAssets, expansionCarryingValue);
    globalRevenueMult *= ex.globalRevenueBonus;
    globalExpenseMult *= 1 - ex.globalExpenseReduction;
    globalCapacityMult *= ex.capacityBonus;
    valuationBonusMult *= ex.valuationBonus;
  }

  // Static milestones from claimedMilestones (ignore legacy ms_omega_k IDs which are tracked O(1) below)
  for (const msId of state.claimedMilestones) {
    if (msId.startsWith('ms_omega_')) continue;
    const ms = resolveMilestoneById(msId);
    if (!ms) continue;
    if (ms.rewardClickMult) clickMult *= ms.rewardClickMult;
    if (ms.rewardGlobalRevMult) globalRevenueMult *= ms.rewardGlobalRevMult;
  }
  // Unbounded O(1) dynamic Omega Horizon bonus using BigNum (never overflows IEEE-754 float or hits a 50-cap)
  const dynamicRevMultBN =
    state.highestDynamicMilestoneIndex > 0
      ? pow(fromNumber(2.5), state.highestDynamicMilestoneIndex)
      : ONE;
  const achievementRewards = calculateAchievementRewardMultipliers(state.achievements);
  clickMult *= achievementRewards.clickIncomeMultiplier;
  globalRevenueMult *= achievementRewards.globalRevenueMultiplier;

  const prestigeMods = getPrestigeMultipliers(state.prestige);
  synergyPowerMult *= prestigeMods.synergyBonus;
  valuationBonusMult *= prestigeMods.valuationMult;
  const organizationEffects = calculateOrganizationEffects(state.organization);
  globalRevenueMult *= organizationEffects.revenueMultiplier;
  globalExpenseMult *= organizationEffects.expenseMultiplier;

  // Parent Holding merged sector bonus (+18% revenue / -8% expense).
  // Healthcare + Frontier are one legacy Life Sciences consolidation group; apply once to both.
  const isLifeSciencesMerged = state.management.mergedSectors.some(
    (sectorId) => sectorId === 'healthcare' || sectorId === 'frontier_biotech'
  );
  for (const mergedSec of state.management.mergedSectors) {
    if (mergedSec === 'healthcare' || mergedSec === 'frontier_biotech') continue;
    secRevMult[mergedSec] = (secRevMult[mergedSec] ?? 1) * 1.18;
    secExpMult[mergedSec] = (secExpMult[mergedSec] ?? 1) * 0.92;
  }
  if (isLifeSciencesMerged) {
    for (const sectorId of ['healthcare', 'frontier_biotech'] as const) {
      secRevMult[sectorId] = (secRevMult[sectorId] ?? 1) * 1.18;
      secExpMult[sectorId] = (secExpMult[sectorId] ?? 1) * 0.92;
    }
  }

  // Phase 3: Rival Acquisitions & Cross-Sector Corporate Mergers
  const corp = state.corporate ?? createInitialCorporateState();
  let acquisitionAssets = ZERO;
  for (const acqId of corp.acquisitions) {
    const acq = ACQUISITION_MAP[acqId];
    if (!acq) continue;
    const registeredTargetAssets = capitalAssetRegister.filter(
      (asset) => asset.status !== 'DISPOSED' && asset.sourceTransactionId?.startsWith('company-acquisition:' + acqId + ':')
    );
    const acquisitionCarryingValue = registeredTargetAssets.length
      ? registeredTargetAssets.reduce((total, asset) => add(total, calculateAssetBookValue(asset)), ZERO)
      : acq.assetValue; // Existing pre-register acquisitions are intentionally not rewritten.
    acquisitionAssets = add(acquisitionAssets, acquisitionCarryingValue);
    valuationBonusMult *= 1 + acq.valuationBonusPct / 100;
    if (acq.globalRevenueBonusPct) {
      globalRevenueMult *= 1 + acq.globalRevenueBonusPct / 100;
    }
    for (const sId of acq.sectorIds) {
      secRevMult[sId] = (secRevMult[sId] ?? 1) * (1 + acq.revenueBonusPct / 100);
      secExpMult[sId] = (secExpMult[sId] ?? 1) * (1 - acq.expenseReductionPct / 100);
    }
  }
  for (const mergerId of corp.mergers) {
    const merger = CORPORATE_MERGER_MAP[mergerId];
    if (!merger) continue;
    globalRevenueMult *= 1 + merger.globalRevenueBonusPct / 100;
    globalExpenseMult *= 1 - merger.globalExpenseReductionPct / 100;
    valuationBonusMult *= 1 + merger.valuationBonusPct / 100;
  }

  // Universal essential-services continuity is neutral for legacy saves until activated.
  const essentialServicesPre = computeEssentialServicesMetrics(state);
  const infrastructureEmployeeCount = essentialServicesPre.enabled
    ? ESSENTIAL_SERVICES.reduce(
        (sum, service) => sum + essentialServicesPre.services[service.id].personnelRequired,
        essentialServicesPre.administrationPersonnelCount
      )
    : 0;
  // The NPC employment estimate occupies labor-market capacity before new player
  // hiring. Existing player employees and service staff are excluded from the
  // NPC reservation here because computeWorkforceMetrics subtracts them itself.
  const playerAssignedEmployees = BUSINESSES.reduce((total, business) => {
    const businessState = state.businesses[business.id];
    if (!businessState || businessState.owned <= 0) return total;
    return add(total, getBusinessWorkforceMetrics(state, business.id, businessState).assignedEmployees);
  }, ZERO);
  const knownPlayerAndInfrastructureEmployees = add(
    playerAssignedEmployees,
    fromNumber(infrastructureEmployeeCount)
  );
  const npcEmploymentToReserve = essentialServicesPre.enabled
    ? subFloorZero(essentialServicesPre.worldEconomy.employedPopulation, knownPlayerAndInfrastructureEmployees)
    : ZERO;
  const workforceMetrics = computeWorkforceMetrics(
    state,
    essentialServicesPre.laborForceByEducation,
    fromNumber(infrastructureEmployeeCount),
    npcEmploymentToReserve
  );

  // Corporate Management Levers (Staffing productivity & payroll, Marketing demand & spend)
  const staff = STAFFING_LEVELS[state.management.staffingLevel];
  const mkt = MARKETING_TIERS[state.management.marketingTier];
  const workforceStrategyEffects = calculateWorkforceStrategyEffects(state);

  const industryLevels: Record<SectorId, number> = {} as Record<SectorId, number>;
  for (const s of SECTORS) {
    industryLevels[s.id] = getSectorIndustryLevel(state, s.id);
  }

  const synRevAdd: Record<SectorId, number> = {
    food: 0, retail: 0, manufacturing: 0, logistics: 0, realestate: 0,
    finance: 0, tech: 0, energy: 0, healthcare: 0, aerospace: 0,
    professional: 0, services: 0, utilities: 0, education_media: 0, frontier_biotech: 0,
  };
  const synExpRed: Record<SectorId, number> = {
    food: 0, retail: 0, manufacturing: 0, logistics: 0, realestate: 0,
    finance: 0, tech: 0, energy: 0, healthcare: 0, aerospace: 0,
    professional: 0, services: 0, utilities: 0, education_media: 0, frontier_biotech: 0,
  };
  const synCapAdd: Record<SectorId, number> = {
    food: 0, retail: 0, manufacturing: 0, logistics: 0, realestate: 0,
    finance: 0, tech: 0, energy: 0, healthcare: 0, aerospace: 0,
    professional: 0, services: 0, utilities: 0, education_media: 0, frontier_biotech: 0,
  };
  let synClickAdd = 0;
  let synValAdd = 0;

  for (const s of SECTORS) {
    // The former Healthcare synergy source now spans both Healthcare and Frontier businesses.
    // Frontier has no duplicate legacy synergy definitions, so each inherited bonus is applied once.
    const lvl = s.id === 'healthcare'
      ? industryLevels.healthcare + industryLevels.frontier_biotech
      : industryLevels[s.id];
    if (lvl <= 0) continue;
    for (const syn of s.synergies) {
      const amt = syn.perLevelBonus * lvl * synergyPowerMult;
      const targets: SectorId[] =
        syn.targetSector === 'all' ? SECTORS.map((x) => x.id) : [syn.targetSector];
      if (syn.kind === 'revenue_mult') {
        for (const t of targets) synRevAdd[t] += amt;
      } else if (syn.kind === 'expense_reduction') {
        for (const t of targets) synExpRed[t] += amt;
      } else if (syn.kind === 'capacity_mult') {
        for (const t of targets) synCapAdd[t] += amt;
      } else if (syn.kind === 'click_mult') {
        synClickAdd += amt;
      } else if (syn.kind === 'valuation_mult') {
        synValAdd += amt;
      }
    }
  }

  valuationBonusMult *= 1 + synValAdd;
  const totalClickMult = clickMult * (1 + synClickAdd) * prestigeMods.clickMult;
  const baseClick = add(ONE, clickFlatBonus);
  const clickIncome = mulScalar(baseClick, totalClickMult);

  const businesses: Record<string, BusinessMetrics> = {};
  let baseTotalRevenue = ZERO;
  let basePayrollBasis = ZERO;
  let baseTotalExpenses = ZERO;
  let assuranceCostPerSec = ZERO;
  let totalBusinessAssets = ZERO;
  let totalValuation = ZERO;
  let totalBusinessesOwned = 0;
  let totalUnitsOwned = 0;
  let employeeCount = ZERO;

  for (const def of BUSINESSES) {
    const bs = state.businesses[def.id] ?? { owned: 0, level: 0, branches: 0 };
    const effectiveLevel = bs.owned > 0 ? Math.max(1, bs.level) : 0;
    const effectiveBranches = bs.owned > 0 ? Math.max(1, bs.branches) : 0;
    const businessWorkforce = getBusinessWorkforceMetrics(state, def.id, bs);

    const capacityLimit = Math.max(
      def.baseCapacity,
      Math.floor(
        def.baseCapacity *
          Math.max(1, effectiveBranches) *
          globalCapacityMult *
          (1 + synCapAdd[def.sectorId])
      )
    );

    const utilizationRatio = bs.owned > 0 ? Math.min(1, capacityLimit / Math.max(1, bs.owned)) : 1;
    const levelMult = effectiveLevel > 0 ? 1 + (effectiveLevel - 1) * 0.35 : 0;
    const branchMult = effectiveBranches > 0 ? 1 + (effectiveBranches - 1) * 0.22 : 0;
    const baseEffMult =
      (bizRevMult[def.id] ?? 1) *
      (secRevMult[def.sectorId] ?? 1) *
      (1 + synRevAdd[def.sectorId]) *
      globalRevenueMult *
      prestigeMods.revenueMult *
      staff.productivityMult *
      workforceStrategyEffects.productivityMult;
    // A new catalog sector must not lose all revenue because an optional continuity map is stale.
    const continuityFactor = essentialServicesPre.businessContinuity[def.sectorId] ?? 1;
    const effMult = baseEffMult * continuityFactor;

    const rawExpReduction = Math.min(0.75, synExpRed[def.sectorId]);
    const sectorInputCostMultiplier =
      1 + (effectiveInputCostMult - 1) * SECTOR_INPUT_COST_EXPOSURE[def.sectorId];
    const expMult = Math.max(
      0.15,
      (bizExpMult[def.id] ?? 1) *
        (secExpMult[def.sectorId] ?? 1) *
        globalExpenseMult *
        (1 - rawExpReduction) *
        sectorInputCostMultiplier
    );

    let revenuePerSec = ZERO;
    let expensesPerSec = ZERO;
    let assetValue = ZERO;
    let valuation = ZERO;

    if (bs.owned > 0) {
      totalBusinessesOwned += 1;
      totalUnitsOwned += bs.owned;
      // Headcount now comes from filled job roles; uncovered critical roles throttle output.
      employeeCount = add(employeeCount, businessWorkforce.assignedEmployees);

      const scheduleCapacityFactor = getWorkforceScheduleFactor(state, def.id);
      const effectiveUnits =
        (bs.owned <= capacityLimit ? bs.owned : capacityLimit + (bs.owned - capacityLimit) * 0.4) *
        businessWorkforce.staffingCoverage *
        scheduleCapacityFactor;

      revenuePerSec = mul(
        mulScalar(def.baseRevenue, effectiveUnits * levelMult * branchMult * effMult),
        dynamicRevMultBN
      );
      revenuePerSec = mul(revenuePerSec, essentialServicesPre.customerDemandMultiplier);
      revenuePerSec = mulScalar(
        revenuePerSec,
        effectiveDemandMult * businessEnvironment.sectorDemandMultipliers[def.sectorId]
      );
      // True un-clamped economic expense: active shift extensions increase utility/facility OpEx realistically.
      const shiftExpenseFactor = scheduleCapacityFactor <= 1
        ? scheduleCapacityFactor
        : 1 + (scheduleCapacityFactor - 1) * 0.65;
      expensesPerSec = mulScalar(
        def.baseExpenses,
        bs.owned * levelMult * branchMult * expMult * shiftExpenseFactor
      );
      const assuranceExpense = mulScalar(
        revenuePerSec,
        businessEnvironment.sectorAssuranceCostRates[def.sectorId] * (1 - strategyEffects.assuranceDiscount)
      );
      expensesPerSec = add(expensesPerSec, assuranceExpense);
      assuranceCostPerSec = add(assuranceCostPerSec, assuranceExpense);

      const netTmp = sub(revenuePerSec, expensesPerSec);
      // Keep historical acquisitions at their original book basis. Only purchases made
      // through the capital register use the new global reference-price basis.
      const registeredAssets = (state.corporateRegistry.capitalAssets ?? []).filter(
        (asset) => asset.status !== 'DISPOSED' && asset.sourceTransactionId
      );
      const acquisitionPrefix = 'business-acquisition:' + def.id + ':';
      const levelPrefix = 'business-level-upgrade:' + def.id + ':';
      const branchPrefix = 'business-branch-expansion:' + def.id + ':';
      const registeredAcquisitions = registeredAssets.filter((asset) => asset.sourceTransactionId?.startsWith(acquisitionPrefix));
      const registeredLevels = registeredAssets.filter((asset) => asset.sourceTransactionId?.startsWith(levelPrefix));
      const registeredBranches = registeredAssets.filter((asset) => asset.sourceTransactionId?.startsWith(branchPrefix));
      const registeredUnitCapacity = registeredAcquisitions.reduce((total, asset) => add(total, asset.capacityPerPeriod), ZERO);
      const registeredUnitCount = Math.min(
        bs.owned,
        Math.max(0, Math.round(toNumberClamped(div(registeredUnitCapacity, fromNumber(Math.max(1, def.baseCapacity))))))
      );
      const legacyUnitCount = Math.max(0, bs.owned - registeredUnitCount);
      const legacyUnitBasis = legacyUnitCount > 0
        ? mulScalar(getLegacyBusinessUnitCost(def.id, 0, legacyUnitCount), 1.15)
        : ZERO;
      const registeredUnitBasis = registeredAcquisitions.reduce(
        (total, asset) => add(total, calculateAssetBookValue(asset)), ZERO
      );
      const legacyLevelCount = Math.max(0, effectiveLevel - 1 - registeredLevels.length);
      const legacyLevelBasis = legacyLevelCount > 0
        ? geometricSeriesCost(def.levelCostBase, def.levelCostGrowth, 0, legacyLevelCount)
        : ZERO;
      const registeredLevelBasis = registeredLevels.reduce(
        (total, asset) => add(total, calculateAssetBookValue(asset)), ZERO
      );
      const legacyBranchCount = Math.max(0, effectiveBranches - 1 - registeredBranches.length);
      const legacyBranchBasis = legacyBranchCount > 0
        ? geometricSeriesCost(def.baseBranchCost, def.branchCostGrowth, 0, legacyBranchCount)
        : ZERO;
      const registeredBranchBasis = registeredBranches.reduce(
        (total, asset) => add(total, calculateAssetBookValue(asset)), ZERO
      );
      assetValue = add(
        add(legacyUnitBasis, registeredUnitBasis),
        add(add(legacyLevelBasis, registeredLevelBasis), add(legacyBranchBasis, registeredBranchBasis))
      );
      const earningsValuation = gt(netTmp, ZERO)
        ? mulScalar(netTmp, 18 * valuationBonusMult)
        : ZERO;
      valuation = add(mulScalar(assetValue, valuationBonusMult), earningsValuation);

      const unthrottledRev = mul(
        mulScalar(def.baseRevenue, bs.owned * levelMult * branchMult * baseEffMult * scheduleCapacityFactor),
        dynamicRevMultBN
      );
      baseTotalRevenue = add(baseTotalRevenue, revenuePerSec);
      basePayrollBasis = add(
        basePayrollBasis,
        mulScalar(
          unthrottledRev,
          businessWorkforce.payrollCoverage *
            effectiveDemandMult *
            businessEnvironment.sectorDemandMultipliers[def.sectorId]
        )
      );
      baseTotalExpenses = add(baseTotalExpenses, expensesPerSec);
      totalBusinessAssets = add(totalBusinessAssets, assetValue);
      totalValuation = add(totalValuation, valuation);
    }

    const bizNet = sub(revenuePerSec, expensesPerSec);

    const purchaseTargetState = {
      owned: bs.owned + 1,
      level: Math.max(1, bs.level),
      branches: Math.max(1, bs.branches),
    };
    const purchaseWorkforce = evaluateWorkforceHiring(
      state,
      def.id,
      purchaseTargetState,
      workforceMetrics.availableByEducation
    );
    const displayedWorkforce = bs.owned > 0
      ? businessWorkforce
      : getBusinessWorkforceMetrics(state, def.id, purchaseTargetState);

    businesses[def.id] = {
      def,
      state: bs,
      unlocked: false,
      unlockEval: { met: false, items: [] },
      capacityLimit,
      utilizationRatio,
      nextUnitCost: getBusinessUnitCost(def.id, bs.owned, 1),
      nextLevelCost: getBusinessLevelCost(def.id, Math.max(1, bs.level)),
      nextBranchCost: getBusinessBranchCost(def.id, Math.max(1, bs.branches)),
      revenuePerSec,
      expensesPerSec,
      netIncomePerSec: bizNet,
      assetValue,
      valuation,
      efficiencyMult: effMult,
      expenseMult: expMult,
      isLoss: bs.owned > 0 && isNegative(bizNet),
      workforceRequired: displayedWorkforce.requiredEmployees,
      workforceAssigned: displayedWorkforce.assignedEmployees,
      workforceCoveragePct: bs.owned > 0 ? businessWorkforce.staffingCoverage * 100 : 0,
      workforceNeeds: displayedWorkforce.needs,
      workforceEval: purchaseWorkforce.evaluation,
    };
  }

  // Evaluate operational Supply Chains (Production -> Warehouse -> Logistics -> Retail -> Sales)
  const scScaleFactor = Math.max(1, globalRevenueMult * prestigeMods.revenueMult);
  const supplyChains = evaluateSupplyChainMetrics(
    state,
    scScaleFactor,
    getEssentialSupplyChainFactors(essentialServicesPre),
    mulScalar(essentialServicesPre.customerDemandMultiplier, effectiveDemandMult),
    effectiveInputCostMult
  );

  let scRevenue = ZERO;
  let scCogs = ZERO;
  let scCashCogs = ZERO;
  let scGrossProfit = ZERO;
  let scDistCost = ZERO;
  let totalInventoryValue = ZERO;
  let totalProductionVol = ZERO;
  let totalDistCap = ZERO;
  let totalSalesVol = ZERO;

  for (const sc of Object.values(supplyChains)) {
    scRevenue = add(scRevenue, sc.revenuePerSec);
    scCogs = add(scCogs, sc.cogsPerSec);
    scCashCogs = add(scCashCogs, sc.cashCogsPerSec);
    scGrossProfit = add(scGrossProfit, sc.grossProfitPerSec);
    scDistCost = add(scDistCost, sc.distributionCostPerSec);
    totalInventoryValue = add(totalInventoryValue, sc.inventoryValue);
    totalProductionVol = add(totalProductionVol, sc.productionRatePerSec);
    totalDistCap = add(totalDistCap, sc.distributionCapacityPerSec);
    totalSalesVol = add(totalSalesVol, sc.salesVolumePerSec);
  }

  // Service fees, taxes and infrastructure overheads join the existing corporate ledger.
  const essentialServices = computeEssentialServicesMetrics(state, add(baseTotalRevenue, scRevenue));
  // Corporate Payroll & Marketing overheads (strictly on operating revenue — never on bond interest!)
  // Payroll scales with total staffed units (so over-expansion without branches costs real wages)
  const operatingGrossRev = add(add(baseTotalRevenue, scRevenue), essentialServices.serviceRevenuePerSec);
  // Businesses on named monthly payroll are excluded from the revenue-derived legacy pool.
  // Their gross wages and employer contributions are accrued by the monthly payroll engine instead.
  const workforcePayrollPerSec = mulScalar(
    mulScalar(basePayrollBasis, staff.payrollRate * workforceStrategyEffects.payrollCostMult),
    getLegacyWorkforcePayrollCoverageFactor(state)
  );
  const executivePayrollPerSec = mulScalar(operatingGrossRev, organizationEffects.payrollRatio);
  const totalPayrollPerSec = add(workforcePayrollPerSec, executivePayrollPerSec);
  const workforcePayrollAllocation = allocateLegacyWorkforcePayroll(state, workforcePayrollPerSec);
  const totalMarketingCostPerSec = mulScalar(operatingGrossRev, mkt.budgetRate);

  // Phase 3: Investments & Debt balance sheet
  const totalInvestmentsValue = getTotalInvestmentsValue(corp);
  const investmentIncomePerSec = getInvestmentIncomePerSec(corp);
  const totalDebt = getTotalDebt(corp);

  // R&D materials remain current assets until consumed; commissioned laboratories
  // are capitalized at construction cost plus their installed material inputs.
  const researchMaterialsValue = RESEARCH_MATERIALS.reduce(
    (value, material) => add(value, mul(getCatalogInvestmentPrice('RESEARCH_MATERIAL', material.id, material.unitPrice), state.research.materials[material.id] ?? ZERO)),
    ZERO
  );
  // Registered acquisitions use book value. Older saves retain their previous scenario basis.
  let intangibleAssets = ZERO;
  for (const upgradeId of state.upgrades) {
    const upgrade = UPGRADES.find((item) => item.id === upgradeId);
    if (!upgrade) continue;
    const registered = capitalAssetRegister.filter(
      (asset) => asset.status !== 'DISPOSED' && asset.sourceTransactionId?.startsWith('upgrade-buy:' + upgradeId + ':')
    );
    const carryingValue = registered.length
      ? registered.reduce((total, asset) => add(total, calculateAssetBookValue(asset)), ZERO)
      : getCatalogInvestmentPrice('UPGRADE', upgradeId, upgrade.cost);
    intangibleAssets = add(intangibleAssets, carryingValue);
  }
  for (const mergerId of corp.mergers) {
    const merger = CORPORATE_MERGER_MAP[mergerId];
    if (!merger) continue;
    const registered = capitalAssetRegister.filter(
      (asset) => asset.status !== 'DISPOSED' && asset.sourceTransactionId?.startsWith('corporate-merger:' + mergerId + ':')
    );
    const carryingValue = registered.length
      ? registered.reduce((total, asset) => add(total, calculateAssetBookValue(asset)), ZERO)
      : getCatalogInvestmentPrice('CORPORATE_MERGER', mergerId, merger.cost);
    intangibleAssets = add(intangibleAssets, carryingValue);
  }
  for (const [index, sectorId] of state.management.mergedSectors.entries()) {
    const registered = capitalAssetRegister.filter(
      (asset) => asset.status !== 'DISPOSED' && asset.sourceTransactionId?.startsWith('sector-merger:' + sectorId + ':')
    );
    const carryingValue = registered.length
      ? registered.reduce((total, asset) => add(total, calculateAssetBookValue(asset)), ZERO)
      : getHoldingMergerCost(sectorId, index);
    intangibleAssets = add(intangibleAssets, carryingValue);
  }
  const recognizedResearchIds = new Set(state.research.completedResearch);
  if (state.research.activeResearch?.nodeId) recognizedResearchIds.add(state.research.activeResearch.nodeId);
  for (const researchId of recognizedResearchIds) {
    const node = RESEARCH_NODE_MAP[researchId];
    if (!node) continue;
    const registered = capitalAssetRegister.filter(
      (asset) => asset.status !== 'DISPOSED' && asset.sourceTransactionId?.startsWith('research-project-start:' + researchId + ':')
    );
    if (registered.length) {
      intangibleAssets = add(intangibleAssets, registered.reduce(
        (total, asset) => add(total, calculateAssetBookValue(asset)), ZERO
      ));
      continue;
    }
    const materialBasis = Object.entries(node.materials).reduce((value, [materialId, quantity]) => {
      const material = RESEARCH_MATERIALS.find((item) => item.id === materialId);
      return material ? add(value, mulScalar(getCatalogInvestmentPrice('RESEARCH_MATERIAL', materialId, material.unitPrice), quantity)) : value;
    }, ZERO);
    intangibleAssets = add(intangibleAssets, add(getCatalogInvestmentPrice('RESEARCH_PROJECT', researchId, node.cashCost), materialBasis));
  }
  let researchFacilityAssets = ZERO;
  for (const facility of RESEARCH_FACILITIES) {
    const owned = state.research.facilities[facility.id] ?? 0;
    if (owned <= 0) continue;
    const registered = capitalAssetRegister.filter(
      (asset) => asset.status !== 'DISPOSED' && asset.sourceTransactionId?.startsWith('research-facility-build:' + facility.id + ':')
    );
    if (registered.length) {
      researchFacilityAssets = add(researchFacilityAssets, registered.reduce(
        (total, asset) => add(total, calculateAssetBookValue(asset)), ZERO
      ));
      continue;
    }
    const materialValuePerFacility = Object.entries(facility.requirements.materials).reduce(
      (value, [materialId, quantity]) => {
        const material = RESEARCH_MATERIALS.find((item) => item.id === materialId);
        return material ? add(value, mulScalar(getCatalogInvestmentPrice('RESEARCH_MATERIAL', materialId, material.unitPrice), quantity)) : value;
      },
      ZERO
    );
    for (let index = 0; index < owned; index += 1) {
      const constructionCost = mulScalar(getCatalogInvestmentPrice('RESEARCH_FACILITY', facility.id, facility.cost), Math.pow(1.65, index));
      researchFacilityAssets = add(researchFacilityAssets, add(constructionCost, materialValuePerFacility));
    }
  }

  const baseAssetsForCredit = add(
    add(
      add(add(totalBusinessAssets, expansionAssets), add(totalInventoryValue, acquisitionAssets)),
      add(totalInvestmentsValue, essentialServices.infrastructureAssets)
    ),
    add(add(researchFacilityAssets, researchMaterialsValue), intangibleAssets)
  );
  const creditInfo = computeCreditRating(totalDebt, baseAssetsForCredit);
  const interestExpensePerSec = mulScalar(
    getInterestExpensePerSec(corp, creditInfo.rating),
    businessEnvironment.benchmarkInterestRatePct / BASE_BENCHMARK_INTEREST_RATE_PCT
  );

  const researchDailyOperatingCost = state.research.facilities.basicLab * RESEARCH_FACILITY_OPERATING_COST_PER_DAY.basicLab
    + state.research.facilities.advancedLab * RESEARCH_FACILITY_OPERATING_COST_PER_DAY.advancedLab
    + state.research.facilities.quantumLab * RESEARCH_FACILITY_OPERATING_COST_PER_DAY.quantumLab;
  const researchOperatingCostPerSec = div(fromNumber(researchDailyOperatingCost), fromNumber(86_400));
  const autoClickIncomePerSec =
    autoClickUnlocked && state.settings.autoClickerEnabled
      ? mulScalar(clickIncome, autoClickRate)
      : ZERO;
  const parallelLive = computeParallelOperationsLiveRates(state, {
    businesses,
    clickIncome,
    autoClickIncomePerSec,
    investmentIncomePerSec,
    benchmarkInterestRatePct: businessEnvironment.benchmarkInterestRatePct,
  });
  const totalRevenue = add(add(operatingGrossRev, investmentIncomePerSec), parallelLive.revenuePerSec);
  const essentialPrivateCosts = add(
    add(
      add(essentialServices.privateOperatingCostPerSec, essentialServices.privateMaintenanceCostPerSec),
      essentialServices.privateDepreciationCostPerSec
    ),
    essentialServices.playerTaxRevenuePerSec
  );
  const totalExpenses = add(
    add(
      add(
        add(add(baseTotalExpenses, add(scCogs, scDistCost)), add(totalPayrollPerSec, totalMarketingCostPerSec)),
        interestExpensePerSec
      ),
      add(essentialPrivateCosts, researchOperatingCostPerSec)
    ),
    parallelLive.expensesPerSec
  );
  const netIncomePerSec = sub(totalRevenue, totalExpenses);
  const totalAssets = add(baseAssetsForCredit, essentialServices.playerPublicTreasury);
  // Asset register is a subledger mirror; do not add it again to totalAssets.
  const registeredCapitalAssets = state.corporateRegistry.capitalAssets ?? [];
  const registeredCapitalAssetHistoricalCost = registeredCapitalAssets.reduce(
    (total, asset) => add(total, asset.capitalizedCost), ZERO
  );
  const registeredCapitalAssetBookValue = registeredCapitalAssets.reduce(
    (total, asset) => add(total, calculateAssetBookValue(asset)), ZERO
  );
  const unassessedCapitalAssetCount = registeredCapitalAssets.filter(
    (asset) => asset.fairMarketValueStatus === 'UNASSESSED'
  ).length;

  // Corporate Finance KPIs
  const operatingMarginPct = gt(totalRevenue, ZERO)
    ? Math.max(-999, Math.min(100, toNumberClamped(mulScalar(div(netIncomePerSec, totalRevenue), 100))))
    : 0;
  const grossMarginPct = gt(scRevenue, ZERO)
    ? Math.max(-100, Math.min(100, toNumberClamped(mulScalar(div(scGrossProfit, scRevenue), 100))))
    : gt(totalRevenue, ZERO)
      ? Math.max(-100, Math.min(100, toNumberClamped(mulScalar(div(sub(baseTotalRevenue, baseTotalExpenses), totalRevenue), 100))))
      : 0;
  // Net income is a per-second rate; annualize using a 365-day financial year.
  const annualizedNet = mulScalar(netIncomePerSec, 365 * 24 * 60 * 60);
  const returnOnAssetsPct = gt(totalAssets, ZERO)
    ? Math.max(-999, Math.min(99999, toNumberClamped(mulScalar(div(annualizedNet, totalAssets), 100))))
    : 0;
  const investedBasis = gt(state.management.totalInvestedCapital, ZERO)
    ? state.management.totalInvestedCapital
    : totalBusinessAssets;
  const returnOnInvestmentPct = gt(investedBasis, ZERO)
    ? Math.max(-999, Math.min(99999, toNumberClamped(mulScalar(div(annualizedNet, investedBasis), 100))))
    : 0;

  // Evaluate Sector DAG unlock states strictly in derived topological order
  const sectorUnlocked: Record<SectorId, boolean> = {
    food: false,
    retail: false,
    manufacturing: false,
    logistics: false,
    realestate: false,
    finance: false,
    tech: false,
    energy: false,
    healthcare: false,
    aerospace: false,
    professional: false,
    services: false,
    utilities: false,
    education_media: false,
    frontier_biotech: false,
  };

  const reqCtx: RequirementContext = {
    state,
    totalAssets,
    netIncomePerSec: max(ZERO, netIncomePerSec),
    sectorUnlocked,
    creditRating: creditInfo.rating,
    totalBranches: getTotalBranchesCount(state),
    isOperatingPositive: gt(netIncomePerSec, ZERO),
    availableWorkforceByEducation: workforceMetrics.availableByEducation,
    formatMode: state.settings.numberFormat,
  };

  for (const sId of SECTOR_TOPOLOGICAL_ORDER) {
    const sDef = SECTOR_MAP[sId];
    const ownedInSector = getSectorOwnedCompanyCount(state, sId);
    const depsMet = sDef.dependencies.every((d) => sectorUnlocked[d]);
    const ev = evaluateRequirements(sDef.unlockRequirements, reqCtx);
    sectorUnlocked[sId] = ownedInSector > 0 || sDef.dependencies.length === 0 || (depsMet && ev.met);
  }

  const sectors: Record<SectorId, SectorMetrics> = {} as Record<SectorId, SectorMetrics>;
  const sortedSectors = [...SECTORS].sort((a, b) => a.order - b.order);
  let activeSectorCount = 0;

  for (const sDef of sortedSectors) {
    const sId = sDef.id;
    let sRev = ZERO;
    let sExp = ZERO;
    let sAssets = ZERO;
    let sVal = ZERO;
    let sOwned = 0;
    let sUnits = 0;
    let sBranches = 0;

    for (const def of BUSINESSES) {
      if (def.sectorId !== sId) continue;
      const bm = businesses[def.id];
      const bizReqEval = evaluateRequirements(def.unlockRequirements, reqCtx);
      bm.unlocked = bm.state.owned > 0 || (sectorUnlocked[sId] && bizReqEval.met);
      bm.unlockEval = sectorUnlocked[sId]
        ? bizReqEval
        : {
            met: false,
            items: [
              {
                requirement: { type: 'sector_unlocked', targetId: sId, value: 1 },
                label: `Unlock ${sDef.name} sector`,
                actualFormatted: 'Locked',
                targetFormatted: 'Unlocked',
                progress: 0,
                met: false,
              },
              ...bizReqEval.items,
            ],
          };

      if (bm.state.owned > 0) {
        sOwned += 1;
        sUnits += bm.state.owned;
        sBranches += Math.max(1, bm.state.branches);
        sRev = add(sRev, bm.revenuePerSec);
        sExp = add(sExp, bm.expensesPerSec);
        sAssets = add(sAssets, bm.assetValue);
        sVal = add(sVal, bm.valuation);
      }
    }

    if (sOwned > 0) activeSectorCount += 1;
    const ev = evaluateRequirements(sDef.unlockRequirements, reqCtx);
    sectors[sId] = {
      def: sDef,
      unlocked: sectorUnlocked[sId],
      unlockEval: ev,
      industryLevel: industryLevels[sId],
      ownedCompanies: sOwned,
      totalUnits: sUnits,
      totalBranches: sBranches,
      revenuePerSec: sRev,
      expensesPerSec: sExp,
      netIncomePerSec: sub(sRev, sExp),
      assetValue: sAssets,
      valuation: sVal,
      synergySummary: sDef.synergies.map((sy) => sy.description),
      isMerged: state.management.mergedSectors.includes(sId) ||
        ((sId === 'healthcare' || sId === 'frontier_biotech') && isLifeSciencesMerged),
    };
  }

  const totalWealth = add(state.cash, totalAssets);
  const totalCombinedPerSec = add(netIncomePerSec, autoClickIncomePerSec);

  // Evaluate strict-AND prerequisites for all management levers, holdings, treasury, debt & M&A
  const debtEvals = {} as Record<DebtFacilityId, RequirementEvaluation>;
  const unlockedFacilityIds: DebtFacilityId[] = [];
  for (const fac of DEBT_FACILITIES) {
    const ev = evaluateRequirements(fac.unlockRequirements ?? [], reqCtx);
    debtEvals[fac.id] = ev;
    if (ev.met) unlockedFacilityIds.push(fac.id);
  }

  const creditLimit = getAggregateCreditLimit(baseAssetsForCredit, activeSectorCount, unlockedFacilityIds);
  const availableCredit = gt(creditLimit, totalDebt) ? sub(creditLimit, totalDebt) : ZERO;
  const legalPayroll = state.workforceManagement?.legalCompliance;
  const totalPayrollLiabilities = add(
    add(legalPayroll?.payrollPayable ?? ZERO, legalPayroll?.monthlyNetPayable ?? ZERO),
    add(legalPayroll?.pph21Payable ?? ZERO, legalPayroll?.bpjsPayable ?? ZERO)
  );
  const netEquity = sub(totalWealth, add(totalDebt, totalPayrollLiabilities));
  const fullValuation = add(
    add(add(totalValuation, expansionAssets), acquisitionAssets),
    add(essentialServices.infrastructureAssets, add(add(researchFacilityAssets, researchMaterialsValue), intangibleAssets))
  );
  // Standard corporate finance: EV = Valuation + Total Debt - (Cash + Marketable Treasury Securities)
  // Keeping Treasury inside marketable securities makes EV strictly invariant when allocating cash to Treasury.
  const enterpriseValue = sub(add(fullValuation, totalDebt), add(state.cash, totalInvestmentsValue));
  const reinvestedYieldPerSec = corp.dividendReinvest ? investmentIncomePerSec : ZERO;
  // When Auto Produce is active, recurring wholesale restocks replace prepaid inventory at unitProductionCost.
  let autoProduceReplacementCashPerSec = ZERO;
  if (state.management.autoProduceEnabled === true) {
    for (const sc of Object.values(supplyChains)) {
      if (
        !sc.active ||
        !sc.hasRetail ||
        (sc.hasProducer && gte(sc.productionRatePerSec, sc.customerDemandPerSec))
      ) {
        continue;
      }
      const shortfallSalesPerSec = min(
        sc.salesVolumePerSec,
        subFloorZero(sc.customerDemandPerSec, sc.productionRatePerSec)
      );
      const prepaidRestockPerSec = min(
        subFloorZero(sc.cogsPerSec, sc.cashCogsPerSec),
        mul(shortfallSalesPerSec, sc.unitProductionCost)
      );
      autoProduceReplacementCashPerSec = add(autoProduceReplacementCashPerSec, prepaidRestockPerSec);
    }
  }
  // Add back prepaid inventory COGS not scheduled for immediate Auto Produce replacement, plus non-cash depreciation.
  const cashFlowPerSec = sub(
    add(
      add(sub(totalCombinedPerSec, reinvestedYieldPerSec), sub(scCogs, scCashCogs)),
      essentialServices.privateDepreciationCostPerSec
    ),
    autoProduceReplacementCashPerSec
  );

  const holdingMergerEvals = {} as Record<SectorId, RequirementEvaluation>;
  for (const s of SECTORS) {
    holdingMergerEvals[s.id] = evaluateRequirements(getHoldingMergerRequirements(s.id), reqCtx);
  }
  const investmentEvals = {} as Record<InvestmentId, RequirementEvaluation>;
  for (const inv of INVESTMENT_INSTRUMENTS) {
    investmentEvals[inv.id] = evaluateRequirements(inv.unlockRequirements ?? [], reqCtx);
  }
  const acquisitionEvals: Record<string, RequirementEvaluation> = {};
  for (const acq of ACQUISITION_TARGETS) {
    acquisitionEvals[acq.id] = evaluateRequirements(acq.unlockRequirements ?? [], reqCtx);
  }
  const mergerEvals: Record<string, RequirementEvaluation> = {};
  for (const m of CORPORATE_MERGERS) {
    mergerEvals[m.id] = evaluateRequirements(m.unlockRequirements ?? [], reqCtx);
  }
  const procurementEvals = {} as Record<ProcurementTier, RequirementEvaluation>;
  for (const tier of Object.keys(PROCUREMENT_TIERS) as ProcurementTier[]) {
    procurementEvals[tier] = evaluateRequirements(PROCUREMENT_TIERS[tier].unlockRequirements, reqCtx);
  }
  const staffingEvals = {} as Record<StaffingLevel, RequirementEvaluation>;
  for (const lvl of Object.keys(STAFFING_LEVELS) as StaffingLevel[]) {
    staffingEvals[lvl] = evaluateRequirements(STAFFING_LEVELS[lvl].unlockRequirements, reqCtx);
  }
  const marketingEvals = {} as Record<MarketingTier, RequirementEvaluation>;
  for (const tier of Object.keys(MARKETING_TIERS) as MarketingTier[]) {
    marketingEvals[tier] = evaluateRequirements(MARKETING_TIERS[tier].unlockRequirements, reqCtx);
  }

  // JPMorgan-style cash buffer days: liquid cash divided by daily cash outflows.
  // Accrued depreciation is excluded because it is non-cash; this remains a
  // liquidity diagnostic, not a survival probability or a solvency opinion.
  const estimatedCashOperatingOutflowPerSec = subFloorZero(
    totalExpenses,
    essentialServices.privateDepreciationCostPerSec
  );
  const cashBufferDays = gt(estimatedCashOperatingOutflowPerSec, ZERO)
    ? Math.max(0, toNumberClamped(div(
        state.cash,
        mulScalar(estimatedCashOperatingOutflowPerSec, 86_400)
      )))
    : null;

  const finance: CorporateFinanceMetrics = {
    cashFlowPerSec,
    cashBufferDays,
    totalRevenuePerSec: totalRevenue,
    totalExpensesPerSec: totalExpenses,
    parallelRevenuePerSec: parallelLive.revenuePerSec,
    parallelOperatingRevenuePerSec: parallelLive.operatingRevenuePerSec,
    parallelNonOperatingRevenuePerSec: parallelLive.nonOperatingRevenuePerSec,
    parallelExpensesPerSec: parallelLive.expensesPerSec,
    parallelNetIncomePerSec: parallelLive.netIncomePerSec,
    totalCogsPerSec: scCogs,
    totalGrossProfitPerSec: scGrossProfit,
    totalPayrollPerSec,
    totalMarketingCostPerSec,
    totalDistributionCostPerSec: scDistCost,
    assuranceCostPerSec,
    operatingMarginPct,
    grossMarginPct,
    returnOnAssetsPct,
    returnOnInvestmentPct,
    totalInventoryValue,
    totalProductionVolumePerSec: totalProductionVol,
    totalDistributionCapacityPerSec: totalDistCap,
    totalSalesVolumePerSec: totalSalesVol,
    employeeCount: toNumberClamped(add(employeeCount, workforceMetrics.infrastructureEmployees)),
    isOperatingLoss: isNegative(netIncomePerSec),
    holdingTierName: getHoldingTierName(state.management.subsidiaryCount, activeSectorCount),
    totalInvestmentsValue,
    investmentIncomePerSec,
    reinvestedYieldPerSec,
    totalDebt,
    totalPayrollLiabilities,
    creditLimit,
    availableCredit,
    interestExpensePerSec,
    debtToAssetRatioPct: creditInfo.ratioPct,
    creditRating: creditInfo.rating,
    netEquity,
    enterpriseValue,
    acquisitionsOwned: corp.acquisitions.length,
    mergersCompleted: corp.mergers.length,
    holdingMergerEvals,
    investmentEvals,
    debtEvals,
    acquisitionEvals,
    mergerEvals,
    procurementEvals,
    staffingEvals,
    marketingEvals,
  };

  let visualTier: WealthMilestoneDef['visualTier'] = 'obsidian';
  for (const ms of WEALTH_MILESTONES) {
    if (gte(state.lifetimeEarned, ms.target)) {
      visualTier = ms.visualTier;
    }
  }

  return {
    cash: state.cash,
    businessEnvironment,
    totalAssets,
    registeredCapitalAssetCount: registeredCapitalAssets.length,
    registeredCapitalAssetHistoricalCost,
    registeredCapitalAssetBookValue,
    unassessedCapitalAssetCount,
    totalWealth,
    totalValuation: fullValuation,
    revenuePerSec: totalRevenue,
    expensesPerSec: totalExpenses,
    netIncomePerSec,
    researchOperatingCostPerSec,
    researchFacilityAssets,
    researchMaterialsValue,
    intangibleAssets,
    clickIncome,
    clickMultiplier: totalClickMult,
    autoClickRate,
    autoClickUnlocked,
    autoClickIncomePerSec,
    totalCombinedPerSec,
    activeSectorCount,
    totalBusinessesOwned,
    totalUnitsOwned,
    globalRevenueMult,
    globalExpenseMult: Math.max(0.15, globalExpenseMult),
    globalCapacityMult,
    prestigeRevenueMult: prestigeMods.revenueMult,
    prestigeClickMult: prestigeMods.clickMult,
    synergyPowerMult,
    businesses,
    sectors,
    supplyChains,
    essentialServices,
    workforce: workforceMetrics,
    workforcePayrollAllocation,
    finance,
    visualTier,
    currentScaleName: getScaleName(max(totalWealth, state.lifetimeEarned)),
  };
}
