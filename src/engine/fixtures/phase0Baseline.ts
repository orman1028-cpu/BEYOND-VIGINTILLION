import { fromNumber, toNumberClamped, type BigNum } from '../bigNum';
import { BUSINESSES, BUSINESS_MAP, SECTORS } from '../data/industries';
import { SUPPLY_CHAINS } from '../data/supplyChain';
import { computeEconomy } from '../economy';
import { createInitialState } from '../gameEngine';
import type { GameState, SectorId, SupplyChainId } from '../types';

export const PHASE0_PINNED_TIMESTAMP_MS = 1735430400000; // 2024-12-29T00:00:00.000Z

export type Phase0PortfolioId =
  | 'single_business'
  | 'multi_sector'
  | 'food_chain'
  | 'finance'
  | 'healthcare'
  | 'aerospace'
  | 'corporate_holding'
  | 'full_portfolio';

export interface Phase0SectorSnapshot {
  unlocked: boolean;
  industryLevel: number;
  ownedCompanies: number;
  totalUnits: number;
  revenuePerSec: string;
  expensesPerSec: string;
  assetValue: string;
  valuation: string;
}

export interface Phase0SupplyChainSnapshot {
  active: boolean;
  warehouseInventory: string;
  retailInventory: string;
  revenuePerSec: string;
  cogsPerSec: string;
  grossProfitPerSec: string;
  inventoryValue: string;
  bottleneck: string;
}

export interface Phase0EconomySnapshot {
  portfolioId: Phase0PortfolioId;
  schemaVersion: number;
  cash: string;
  totalAssets: string;
  totalWealth: string;
  totalValuation: string;
  revenuePerSec: string;
  expensesPerSec: string;
  netIncomePerSec: string;
  totalPayrollPerSec: string;
  totalCogsPerSec: string;
  supplyChainRevenuePerSec: string;
  activeSectorCount: number;
  totalBusinessesOwned: number;
  totalUnitsOwned: number;
  workforceRequired: string;
  workforceAssigned: string;
  workforceCoveragePct: number;
  sectors: Record<SectorId, Phase0SectorSnapshot>;
  supplyChains: Record<SupplyChainId, Phase0SupplyChainSnapshot>;
}

function bnKey(value: BigNum): string {
  const num = toNumberClamped(value);
  if (Number.isFinite(num) && Math.abs(num) < 1e15) {
    return String(Number(num.toPrecision(12)));
  }
  return `${value.m.toPrecision(12)}e${value.e}`;
}

function cloneBaseState(cashAmount: number): GameState {
  const state = createInitialState();
  state.createdAt = PHASE0_PINNED_TIMESTAMP_MS;
  state.lastSavedTimestamp = PHASE0_PINNED_TIMESTAMP_MS;
  state.highestTimestampSeen = PHASE0_PINNED_TIMESTAMP_MS;
  state.cash = fromNumber(cashAmount);
  state.lifetimeEarned = fromNumber(cashAmount);
  state.runEarned = fromNumber(cashAmount);
  state.essentialServices.enabled = false;
  return state;
}

function ownBusiness(
  state: GameState,
  businessId: string,
  owned: number,
  level: number,
  branches = 1
): void {
  if (!BUSINESS_MAP[businessId]) {
    throw new Error(`Unknown Business ID in Phase 0 fixture: ${businessId}`);
  }
  state.businesses[businessId] = {
    owned,
    level,
    branches,
  };
}

function seedChainInventory(
  state: GameState,
  chainId: SupplyChainId,
  warehouseUnits: number,
  warehousePaidUnits: number,
  retailUnits: number,
  retailPaidUnits: number,
  unitCost: number,
  storageTier = 1
): void {
  const chain = state.supplyChain[chainId];
  chain.warehouseInventory = fromNumber(warehouseUnits);
  chain.warehousePaidUnits = fromNumber(warehousePaidUnits);
  chain.warehousePrepaidCostBasis = fromNumber(warehousePaidUnits * unitCost);
  chain.warehouseUnpaidCostBasis = fromNumber(Math.max(0, warehouseUnits - warehousePaidUnits) * unitCost);
  chain.retailInventory = fromNumber(retailUnits);
  chain.retailPaidUnits = fromNumber(retailPaidUnits);
  chain.retailPrepaidCostBasis = fromNumber(retailPaidUnits * unitCost);
  chain.retailUnpaidCostBasis = fromNumber(Math.max(0, retailUnits - retailPaidUnits) * unitCost);
  chain.cumulativeProduced = fromNumber(warehouseUnits + retailUnits);
  chain.cumulativeSold = fromNumber(Math.round(retailUnits * 0.25));
  chain.storageTier = storageTier;
}

function assignRole(state: GameState, businessId: string, roleId: string, count: number): void {
  if (!state.workforce.assignments[businessId]) {
    state.workforce.assignments[businessId] = {};
  }
  state.workforce.assignments[businessId][roleId] = fromNumber(count);
}

export function buildPhase0PortfolioState(portfolioId: Phase0PortfolioId): GameState {
  switch (portfolioId) {
    case 'single_business': {
      const state = cloneBaseState(1_000_000);
      ownBusiness(state, 'restaurant', 1, 1, 1);
      assignRole(state, 'restaurant', 'general_manager', 1);
      assignRole(state, 'restaurant', 'chef', 1);
      assignRole(state, 'restaurant', 'cook', 3);
      return state;
    }

    case 'multi_sector': {
      const state = cloneBaseState(250_000_000);
      ownBusiness(state, 'restaurant', 3, 2, 1);
      ownBusiness(state, 'convenience_store', 2, 2, 1);
      ownBusiness(state, 'bpo_call_center', 2, 1, 1);
      ownBusiness(state, 'management_consulting', 1, 2, 1);
      ownBusiness(state, 'food_factory', 1, 2, 1);
      ownBusiness(state, 'saas_platform', 1, 2, 1);
      assignRole(state, 'restaurant', 'general_manager', 2);
      assignRole(state, 'management_consulting', 'general_manager', 1);
      return state;
    }

    case 'food_chain': {
      const state = cloneBaseState(500_000_000);
      ownBusiness(state, 'agri_plantation', 2, 2, 1);
      ownBusiness(state, 'food_factory', 2, 2, 1);
      ownBusiness(state, 'food_manufacturing', 2, 2, 1);
      ownBusiness(state, 'bakery', 2, 2, 1);
      ownBusiness(state, 'warehouse', 2, 2, 1);
      ownBusiness(state, 'trucking_company', 2, 2, 1);
      ownBusiness(state, 'freight_forwarder', 1, 2, 1);
      ownBusiness(state, 'supermarket', 2, 2, 1);
      ownBusiness(state, 'restaurant', 3, 2, 2);
      seedChainInventory(state, 'food_staples', 1200, 800, 450, 300, 4.5, 2);
      assignRole(state, 'food_manufacturing', 'general_manager', 2);
      assignRole(state, 'food_manufacturing', 'production_operator', 8);
      assignRole(state, 'food_manufacturing', 'quality_controller', 2);
      return state;
    }

    case 'finance': {
      const state = cloneBaseState(5_000_000_000);
      for (const b of BUSINESSES.filter((item) => item.sectorId === 'finance')) {
        ownBusiness(state, b.id, 1, 2, 1);
      }
      state.corporate.investments.treasury_bills = fromNumber(25_000_000);
      state.corporate.investments.corporate_bonds = fromNumber(15_000_000);
      state.corporate.debt.revolving_credit = fromNumber(5_000_000);
      return state;
    }

    case 'healthcare': {
      const state = cloneBaseState(2_000_000_000);
      for (const b of BUSINESSES.filter(
        (item) => item.sectorId === 'healthcare' || item.sectorId === 'frontier_biotech'
      )) {
        ownBusiness(state, b.id, 2, 2, 1);
      }
      if (!state.upgrades.includes('corp_health_genomics')) {
        state.upgrades.push('corp_health_genomics');
      }
      seedChainInventory(state, 'healthcare_pharma', 600, 400, 220, 150, 18.0, 2);
      assignRole(state, 'biotechnology', 'general_manager', 1);
      assignRole(state, 'advanced_research_center', 'general_manager', 1);
      state.essentialServices.enabled = true;
      return state;
    }

    case 'aerospace': {
      const state = cloneBaseState(50_000_000_000);
      for (const b of BUSINESSES.filter((item) => item.sectorId === 'aerospace')) {
        ownBusiness(state, b.id, 1, 2, 1);
      }
      seedChainInventory(state, 'orbital_aerospace', 90, 60, 24, 16, 450, 1);
      return state;
    }

    case 'corporate_holding': {
      const state = cloneBaseState(10_000_000_000);
      ownBusiness(state, 'restaurant', 4, 3, 2);
      ownBusiness(state, 'supermarket', 3, 3, 2);
      ownBusiness(state, 'warehouse', 2, 2, 1);
      ownBusiness(state, 'trucking_company', 2, 2, 1);
      ownBusiness(state, 'freight_forwarder', 2, 2, 1);
      ownBusiness(state, 'global_financial_corp', 1, 2, 1);
      ownBusiness(state, 'cloud_computing', 2, 2, 1);
      state.corporate.acquisitions = ['acq_metro_grocers', 'acq_pacific_freight', 'acq_helios_biopharma'];
      state.corporate.mergers = ['merger_consumer_supply'];
      state.corporate.investments.industrial_etf = fromNumber(50_000_000);
      state.corporate.investments.sovereign_infrastructure = fromNumber(100_000_000);
      state.corporate.debt.syndicated_loan = fromNumber(20_000_000);
      if (!state.upgrades.includes('corp_health_genomics')) {
        state.upgrades.push('corp_health_genomics');
      }
      state.research.points = fromNumber(250);
      state.research.lifetimePoints = fromNumber(500);
      return state;
    }

    case 'full_portfolio': {
      const state = cloneBaseState(1e15);
      for (const b of BUSINESSES) {
        ownBusiness(state, b.id, 2, 3, 2);
      }
      for (const chain of SUPPLY_CHAINS) {
        seedChainInventory(
          state,
          chain.id,
          500,
          320,
          180,
          110,
          toNumberClamped(chain.unitProductionCost),
          2
        );
      }
      state.corporate.acquisitions = [
        'acq_metro_grocers',
        'acq_pacific_freight',
        'acq_atlas_properties',
        'acq_vanguard_silicon',
        'acq_helios_biopharma',
        'acq_aegis_orbital',
      ];
      state.corporate.mergers = ['merger_consumer_supply', 'merger_capital_estate'];
      if (!state.upgrades.includes('corp_health_genomics')) {
        state.upgrades.push('corp_health_genomics');
      }
      state.corporate.investments.treasury_bills = fromNumber(500_000_000);
      state.corporate.investments.orbital_trust = fromNumber(200_000_000);
      state.essentialServices.enabled = true;
      return state;
    }
  }
}

export const PHASE0_PORTFOLIO_IDS: ReadonlyArray<Phase0PortfolioId> = [
  'single_business',
  'multi_sector',
  'food_chain',
  'finance',
  'healthcare',
  'aerospace',
  'corporate_holding',
  'full_portfolio',
];

/**
 * Legacy v29 save fixture containing every field category protected by the v29 -> v30 migration plan.
 */
export function buildLegacyV29SaveFixture(): GameState {
  const state = buildPhase0PortfolioState('full_portfolio');
  state.cash = fromNumber(750_000_000);
  state.lifetimeEarned = fromNumber(9_500_000_000);
  state.runEarned = fromNumber(4_200_000_000);
  state.totalClicks = 420;
  state.totalPlaySeconds = 18_000;

  // Distinct non-zero paid/unpaid inventory & cost basis for legacy buckets
  seedChainInventory(state, 'food_staples', 2400, 1500, 850, 520, 6.25, 3);
  seedChainInventory(state, 'healthcare_pharma', 920, 640, 310, 190, 22.5, 2);

  // Explicit workforce role assignments across split/ADR businesses
  assignRole(state, 'restaurant', 'general_manager', 2);
  assignRole(state, 'restaurant', 'chef', 2);
  assignRole(state, 'food_factory', 'production_operator', 6);
  assignRole(state, 'food_manufacturing', 'quality_controller', 2);
  assignRole(state, 'freight_forwarder', 'general_manager', 1);
  assignRole(state, 'global_financial_corp', 'general_manager', 1);
  assignRole(state, 'biotechnology', 'general_manager', 2);
  assignRole(state, 'advanced_research_center', 'general_manager', 1);

  // Research & capital-market baseline state
  state.research.points = fromNumber(1200);
  state.research.lifetimePoints = fromNumber(3400);
  state.capitalMarkets.totalTradesExecuted = 12;
  state.capitalMarkets.totalSharesTraded = 5400;
  state.capitalMarkets.totalFeesCollectedUsd = fromNumber(14_250);

  return state;
}

export function capturePhase0EconomySnapshot(portfolioId: Phase0PortfolioId): Phase0EconomySnapshot {
  const state = buildPhase0PortfolioState(portfolioId);
  const econ = computeEconomy(state);

  let supplyChainRevenue = 0;
  const supplyChains = {} as Record<SupplyChainId, Phase0SupplyChainSnapshot>;
  for (const chainDef of SUPPLY_CHAINS) {
    const cs = econ.supplyChains[chainDef.id];
    supplyChainRevenue += toNumberClamped(cs.revenuePerSec);
    supplyChains[chainDef.id] = {
      active: cs.active,
      warehouseInventory: bnKey(cs.warehouseInventory),
      retailInventory: bnKey(cs.retailInventory),
      revenuePerSec: bnKey(cs.revenuePerSec),
      cogsPerSec: bnKey(cs.cogsPerSec),
      grossProfitPerSec: bnKey(cs.grossProfitPerSec),
      inventoryValue: bnKey(cs.inventoryValue),
      bottleneck: cs.bottleneck,
    };
  }

  const sectors = {} as Record<SectorId, Phase0SectorSnapshot>;
  for (const sectorDef of SECTORS) {
    const ss = econ.sectors[sectorDef.id];
    sectors[sectorDef.id] = {
      unlocked: ss.unlocked,
      industryLevel: ss.industryLevel,
      ownedCompanies: ss.ownedCompanies,
      totalUnits: ss.totalUnits,
      revenuePerSec: bnKey(ss.revenuePerSec),
      expensesPerSec: bnKey(ss.expensesPerSec),
      assetValue: bnKey(ss.assetValue),
      valuation: bnKey(ss.valuation),
    };
  }

  let totalAssigned = 0;
  for (const roles of Object.values(state.workforce.assignments)) {
    for (const count of Object.values(roles)) {
      totalAssigned += toNumberClamped(count);
    }
  }

  return {
    portfolioId,
    schemaVersion: state.schemaVersion,
    cash: bnKey(econ.cash),
    totalAssets: bnKey(econ.totalAssets),
    totalWealth: bnKey(econ.totalWealth),
    totalValuation: bnKey(econ.totalValuation),
    revenuePerSec: bnKey(econ.revenuePerSec),
    expensesPerSec: bnKey(econ.expensesPerSec),
    netIncomePerSec: bnKey(econ.netIncomePerSec),
    totalPayrollPerSec: bnKey(econ.finance.totalPayrollPerSec),
    totalCogsPerSec: bnKey(econ.finance.totalCogsPerSec),
    supplyChainRevenuePerSec: String(Number(supplyChainRevenue.toPrecision(12))),
    activeSectorCount: econ.activeSectorCount,
    totalBusinessesOwned: econ.totalBusinessesOwned,
    totalUnitsOwned: econ.totalUnitsOwned,
    workforceRequired: bnKey(econ.workforce.requiredEmployees),
    workforceAssigned: String(Number(totalAssigned.toPrecision(12))),
    workforceCoveragePct: Number(econ.workforce.coveragePct.toFixed(4)),
    sectors,
    supplyChains,
  };
}
