import { add, gt, ZERO, type BigNum } from './bigNum';
import { getBusinessBranchCost, getBusinessLevelCost, getBusinessUnitCost } from './economy';
import { EXPANSIONS } from './data/expansions';
import { BUSINESSES } from './data/industries';
import { UPGRADES } from './data/upgrades';
import {
  calculateInvestmentCost,
  type InvestmentCostBreakdown,
  type InvestmentCostCategory,
  type InvestmentType,
} from './capitalInvestment';
import { createDefaultEconomicUnitPriceRegistry, type EconomicUnitPriceRegistry } from './economicUnitPriceRegistry';
import { GLOBAL_ASSET_INTELLIGENCE_CATALOG, GLOBAL_BUSINESS_VALUATION_REGISTRY, GLOBAL_VALUATION_CURRENCY, type CatalogInvestmentRecord, type GlobalBusinessValuationRegistry } from './globalBusinessValuation';
import type { BusinessState, GameState } from './types';

export interface GlobalCapitalShadowCandidate {
  id: string;
  name: string;
  investmentType: InvestmentType;
  targetId: string;
  currency: string;
  referenceCost: BigNum;
  shadowCostBreakdown: InvestmentCostBreakdown;
  legacyEffectSummary: string;
  appraisalStatus: 'NOT_APPRAISED';
  source: 'GLOBAL_ASSET_INTELLIGENCE';
}

export interface EconomicShadowSnapshot {
  mode: 'SHADOW_ONLY';
  doesMutateGameState: false;
  generatedAt: number;
  sourceGameSchemaVersion: number;
  sourceCurrency: 'MIXED';
  valuationCurrency: string;
  businessValuationRegistry: GlobalBusinessValuationRegistry;
  assetCatalog: ReadonlyArray<CatalogInvestmentRecord>;
  priceRegistry: EconomicUnitPriceRegistry;
  capitalCandidates: GlobalCapitalShadowCandidate[];
  candidateCount: number;
  aggregateIndicativeFunding: BigNum;
  warnings: string[];
}

function getBusinessState(state: GameState, businessId: string): BusinessState {
  return state.businesses[businessId] ?? { owned: 0, level: 0, branches: 0 };
}

function buildCandidate(
  id: string,
  name: string,
  investmentType: InvestmentType,
  targetId: string,
  cost: BigNum,
  category: InvestmentCostCategory,
  effectSummary: string
): GlobalCapitalShadowCandidate | null {
  if (!gt(cost, ZERO)) return null;
  const result = calculateInvestmentCost({
    currency: GLOBAL_VALUATION_CURRENCY,
    items: [{
      id: id + ':legacy-cost',
      category,
      description: 'Registry or existing scenario reference price; no independent market appraisal or project-level cost breakdown has been applied.',
      amount: cost,
    }],
    contingencyPct: 0,
    initialWorkingCapital: ZERO,
  });
  if (!result.ok) return null;
  return {
    id,
    name,
    investmentType,
    targetId,
    currency: GLOBAL_VALUATION_CURRENCY,
    referenceCost: cost,
    shadowCostBreakdown: result.breakdown,
    legacyEffectSummary: effectSummary,
    appraisalStatus: 'NOT_APPRAISED',
    source: 'GLOBAL_ASSET_INTELLIGENCE',
  };
}

/**
 * Produces a read-only mirror of existing acquisition, level, branch, upgrade and
 * expansion prices. It does not evaluate unlocks, deduct cash, or change game state.
 */
export function buildEconomicShadowSnapshot(
  state: GameState,
  generatedAt = Date.now()
): EconomicShadowSnapshot {
  const capitalCandidates: GlobalCapitalShadowCandidate[] = [];

  for (const business of BUSINESSES) {
    const current = getBusinessState(state, business.id);
    const acquisition = buildCandidate(
      'acquisition:' + business.id,
      'Acquire ' + business.name,
      'ACQUISITION',
      business.id,
      getBusinessUnitCost(business.id, Math.max(0, current.owned), 1),
      'ACQUISITION',
      'Global business reference quote; unlock and workforce checks remain owned by the current game engine.'
    );
    if (acquisition) capitalCandidates.push(acquisition);

    if (current.owned > 0) {
      const level = buildCandidate(
        'level:' + business.id,
        'Upgrade ' + business.name + ' to level ' + (current.level + 1),
        'LEVEL_UPGRADE',
        business.id,
        getBusinessLevelCost(business.id, current.level),
        'EQUIPMENT',
        'Registry-backed level-up reference price; the existing level multiplier is not interpreted as a cash-flow forecast.'
      );
      if (level) capitalCandidates.push(level);

      const branch = buildCandidate(
        'branch:' + business.id,
        'Open another ' + business.name + ' branch',
        'BRANCH_EXPANSION',
        business.id,
        getBusinessBranchCost(business.id, Math.max(1, current.branches)),
        'CONSTRUCTION',
        'Registry-backed branch reference price; land, construction, staffing and commissioning are not yet independently re-estimated.'
      );
      if (branch) capitalCandidates.push(branch);
    }
  }

  const ownedUpgrades = new Set(state.upgrades);
  for (const upgrade of UPGRADES) {
    if (ownedUpgrades.has(upgrade.id)) continue;
    const candidate = buildCandidate(
      'upgrade:' + upgrade.id,
      upgrade.name,
      'TECHNICAL_UPGRADE',
      upgrade.id,
      upgrade.cost,
      'EQUIPMENT',
      upgrade.effectSummary
    );
    if (candidate) capitalCandidates.push(candidate);
  }

  const ownedExpansions = new Set(state.expansions);
  for (const expansion of EXPANSIONS) {
    if (ownedExpansions.has(expansion.id)) continue;
    const candidate = buildCandidate(
      'expansion:' + expansion.id,
      expansion.name,
      'FACILITY_EXPANSION',
      expansion.id,
      expansion.cost,
      'CONSTRUCTION',
      expansion.effectSummary
    );
    if (candidate) capitalCandidates.push(candidate);
  }

  const aggregateIndicativeFunding = capitalCandidates.reduce(
    (total, candidate) => add(total, candidate.referenceCost),
    ZERO
  );

  return {
    mode: 'SHADOW_ONLY',
    doesMutateGameState: false,
    generatedAt,
    sourceGameSchemaVersion: state.schemaVersion,
    sourceCurrency: 'MIXED',
    valuationCurrency: GLOBAL_VALUATION_CURRENCY,
    businessValuationRegistry: GLOBAL_BUSINESS_VALUATION_REGISTRY,
    assetCatalog: GLOBAL_ASSET_INTELLIGENCE_CATALOG,
    priceRegistry: createDefaultEconomicUnitPriceRegistry(),
    capitalCandidates,
    candidateCount: capitalCandidates.length,
    aggregateIndicativeFunding,
    warnings: [
      'Reference prices are indicative only; candidates are not automatically unlocked, affordable or independently appraised.',
      'No candidate has been given an assumed ROI, payback period, NPV or IRR.',
      'The aggregate indicative funding total is a catalogue sum, not a recommended portfolio budget.',
      'The active game economy, accounting journals and saved state are unchanged.',
      'Business and asset valuation candidates use USD reference amounts; supply-chain shadow quotes retain CRD. No implicit FX conversion is applied.'
    ],
  };
}
