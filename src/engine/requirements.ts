import { formatBN, fromNumber, gt, gte, progressRatio, ZERO, type BigNum, type NumberFormatMode } from './bigNum';
import { ACQUISITION_MAP } from './data/corporate';
import { RESEARCH_NODES } from './data/research';
import { SUPPLY_CHAINS } from './data/supplyChain';
import { EXPANSION_MAP } from './data/expansions';
import { BUSINESS_MAP, BUSINESSES, SECTOR_MAP } from './data/industries';
import { UPGRADE_MAP } from './data/upgrades';
import { computeEssentialServicesMetrics } from './essentialServices';
import { computeWorkforceIntelligence, getEnterprise } from './workforceEnterprise';
import type {
  CreditRating,
  EducationWorkforceLevel,
  EvaluatedRequirement,
  GameState,
  Requirement,
  RequirementEvaluation,
  SectorId,
} from './types';

export const CREDIT_RATING_RANK: Record<CreditRating, number> = {
  D: 0,
  BB: 1,
  BBB: 2,
  A: 3,
  AA: 4,
  AAA: 5,
};

export interface RequirementContext {
  state: GameState;
  totalAssets: BigNum;
  netIncomePerSec: BigNum;
  sectorUnlocked: Record<SectorId, boolean>;
  creditRating?: CreditRating;
  totalBranches?: number;
  isOperatingPositive?: boolean;
  formatMode?: NumberFormatMode;
  availableWorkforceByEducation?: Record<EducationWorkforceLevel, BigNum>;
}

function asBigNum(value: number | BigNum): BigNum {
  return typeof value === 'number' ? fromNumber(value) : value;
}

export function getSectorIndustryLevel(state: GameState, sectorId: SectorId): number {
  let sum = 0;
  for (const b of BUSINESSES) {
    if (b.sectorId === sectorId) {
      const bs = state.businesses[b.id];
      if (bs && bs.owned > 0) {
        sum += bs.level + Math.floor(bs.owned / 5);
      }
    }
  }
  return sum;
}

export function getSectorOwnedCompanyCount(state: GameState, sectorId: SectorId): number {
  let count = 0;
  for (const b of BUSINESSES) {
    if (b.sectorId === sectorId && (state.businesses[b.id]?.owned ?? 0) > 0) {
      count += 1;
    }
  }
  return count;
}

/** Combined legacy group used by pre-v1.1 Life Sciences requirements. */
export function getLifeSciencesIndustryLevel(state: GameState): number {
  return getSectorIndustryLevel(state, 'healthcare') + getSectorIndustryLevel(state, 'frontier_biotech');
}

export function getLifeSciencesOwnedCompanyCount(state: GameState): number {
  return getSectorOwnedCompanyCount(state, 'healthcare') + getSectorOwnedCompanyCount(state, 'frontier_biotech');
}

export function getActiveSectorCount(state: GameState): number {
  const sectors = new Set<SectorId>();
  for (const b of BUSINESSES) {
    if ((state.businesses[b.id]?.owned ?? 0) > 0) {
      sectors.add(b.sectorId);
    }
  }
  return sectors.size;
}

export function getCompaniesAtLevelCount(state: GameState, minLevel: number): number {
  let count = 0;
  for (const b of BUSINESSES) {
    const bs = state.businesses[b.id];
    if (bs && bs.owned > 0 && bs.level >= minLevel) {
      count += 1;
    }
  }
  return count;
}

export function getTotalBranchesCount(state: GameState): number {
  let total = 0;
  for (const b of BUSINESSES) {
    const bs = state.businesses[b.id];
    if (bs && bs.owned > 0) {
      total += Math.max(1, bs.branches);
    }
  }
  return total;
}

function getCompletedResearchCount(state: GameState): number {
  const completed = new Set(state.research?.completedResearch ?? []);
  for (const node of RESEARCH_NODES) {
    if (node.legacyUpgradeIds?.some((upgradeId) => state.upgrades.includes(upgradeId))) {
      completed.add(node.id);
    }
  }
  return RESEARCH_NODES.filter((node) => completed.has(node.id)).length;
}

export function hasCompletedResearchNode(state: GameState, nodeId: string): boolean {
  if (!nodeId) return false;
  if (state.research?.completedResearch?.includes(nodeId)) return true;
  const node = RESEARCH_NODES.find((n) => n.id === nodeId);
  return Boolean(node?.legacyUpgradeIds?.some((upgradeId) => state.upgrades.includes(upgradeId)));
}

export function hasUpgradeOrResearchEquivalent(state: GameState, upgradeId: string): boolean {
  if (!upgradeId) return false;
  if (state.upgrades.includes(upgradeId)) return true;
  const completedResearch = state.research?.completedResearch ?? [];
  if (completedResearch.length === 0) return false;
  return RESEARCH_NODES.some(
    (node) =>
      completedResearch.includes(node.id) &&
      Boolean(node.legacyUpgradeIds?.includes(upgradeId))
  );
}

/**
 * Canonical RequirementContext builder shared across engine transactions, advisor, and UI views
 * so lock evaluations never drift between displays and purchase execution.
 */
export function buildEconomyRequirementContext(
  state: GameState,
  economy: {
    totalAssets: BigNum;
    netIncomePerSec: BigNum;
    sectors: Record<SectorId, { unlocked: boolean }>;
    finance: { creditRating: CreditRating };
    workforce: { availableByEducation: Record<EducationWorkforceLevel, BigNum> };
  }
): RequirementContext {
  const sectorUnlocked = Object.fromEntries(
    Object.entries(economy.sectors).map(([k, v]) => [k, v.unlocked])
  ) as Record<SectorId, boolean>;
  return {
    state,
    totalAssets: economy.totalAssets,
    netIncomePerSec: gt(economy.netIncomePerSec, ZERO) ? economy.netIncomePerSec : ZERO,
    sectorUnlocked,
    creditRating: economy.finance.creditRating,
    totalBranches: getTotalBranchesCount(state),
    isOperatingPositive: gt(economy.netIncomePerSec, ZERO),
    availableWorkforceByEducation: economy.workforce.availableByEducation,
    formatMode: state.settings.numberFormat,
  };
}

function getActiveSupplyChainCount(state: GameState): number {
  return SUPPLY_CHAINS.filter((chain) =>
    gt(state.supplyChain?.[chain.id]?.cumulativeSold ?? ZERO, ZERO)
  ).length;
}

function getInstalledEssentialServiceCount(state: GameState): number {
  return Object.values(state.essentialServices?.facilities ?? {}).filter((facility) =>
    Number.isFinite(facility.facilities) && facility.facilities > 0
  ).length;
}

function getPlayerMarketListingCount(state: GameState): number {
  return (state.capitalMarkets?.listings ?? []).filter((listing) =>
    listing.status === 'active' &&
    listing.businessId !== null &&
    (state.businesses[listing.businessId]?.owned ?? 0) > 0
  ).length;
}

function getCrossBorderTradeInvoices(state: GameState): GameState['corporateRegistry']['tradeInvoices'] {
  const jurisdictionByEntity = new Map(
    state.corporateRegistry.entities.map((entity) => [entity.id, entity.incorporationJurisdiction])
  );
  return state.corporateRegistry.tradeInvoices.filter((invoice) => {
    if (invoice.status === 'void') return false;
    const entityJurisdiction = jurisdictionByEntity.get(invoice.entityId);
    return entityJurisdiction !== undefined && entityJurisdiction !== invoice.counterpartyJurisdiction;
  });
}

export function evaluateRequirement(
  req: Requirement,
  ctx: RequirementContext
): EvaluatedRequirement {
  const mode = ctx.formatMode ?? ctx.state.settings.numberFormat;
  const targetNum = typeof req.value === 'number' ? req.value : 0;

  switch (req.type) {
    case 'business_owned': {
      const bizId = req.targetId ?? '';
      const bizName = BUSINESS_MAP[bizId]?.name ?? bizId;
      const actual = ctx.state.businesses[bizId]?.owned ?? 0;
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? `${bizName} units`,
        actualFormatted: `${actual} ${actual === 1 ? 'unit' : 'units'}`,
        targetFormatted: `${targetNum}`,
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'business_level': {
      const bizId = req.targetId ?? '';
      const bizName = BUSINESS_MAP[bizId]?.name ?? bizId;
      const bs = ctx.state.businesses[bizId];
      const actual = bs && bs.owned > 0 ? Math.max(1, bs.level) : 0;
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? `${bizName} Level`,
        actualFormatted: `Lv ${actual}`,
        targetFormatted: `Lv ${targetNum}`,
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'sector_unlocked': {
      const secId = (req.targetId ?? 'food') as SectorId;
      const secName = SECTOR_MAP[secId]?.name ?? secId;
      const unlocked = Boolean(ctx.sectorUnlocked[secId]);
      return {
        requirement: req,
        label: req.label ?? `Unlock ${secName}`,
        actualFormatted: unlocked ? 'Unlocked' : 'Locked',
        targetFormatted: 'Unlocked',
        progress: unlocked ? 1 : 0,
        met: unlocked,
      };
    }

    case 'sector_owned_count': {
      const isLifeSciences = req.targetId === 'life_sciences';
      const secId = (req.targetId ?? 'food') as SectorId;
      const secName = isLifeSciences ? 'Life Sciences' : SECTOR_MAP[secId]?.shortName ?? secId;
      const actual = isLifeSciences
        ? getLifeSciencesOwnedCompanyCount(ctx.state)
        : getSectorOwnedCompanyCount(ctx.state, secId);
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? `${secName} distinct companies`,
        actualFormatted: `${actual}`,
        targetFormatted: `${targetNum}`,
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'sector_count': {
      const actual = getActiveSectorCount(ctx.state);
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? 'Active sectors',
        actualFormatted: `${actual}`,
        targetFormatted: `${targetNum}`,
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'company_count_at_level': {
      const minLvl = Math.max(1, Number(req.targetId ?? '10'));
      const actual = getCompaniesAtLevelCount(ctx.state, minLvl);
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? `Distinct companies at Lv ${minLvl}+`,
        actualFormatted: `${actual}`,
        targetFormatted: `${targetNum}`,
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'industry_level': {
      const isLifeSciences = req.targetId === 'life_sciences';
      const secId = (req.targetId ?? 'food') as SectorId;
      const secName = isLifeSciences ? 'Life Sciences' : SECTOR_MAP[secId]?.shortName ?? secId;
      const actual = isLifeSciences
        ? getLifeSciencesIndustryLevel(ctx.state)
        : getSectorIndustryLevel(ctx.state, secId);
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? `${secName} industry level`,
        actualFormatted: `Lv ${actual}`,
        targetFormatted: `Lv ${targetNum}`,
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'total_assets': {
      const targetBN = asBigNum(req.value);
      const met = gte(ctx.totalAssets, targetBN);
      const sym =
        ctx.state.settings.currencyDisplay === 'CRD'
          ? '₵'
          : ctx.state.settings.currencyDisplay === 'GLD'
            ? 'Au '
            : '$';
      return {
        requirement: req,
        label: req.label ?? 'Total assets',
        actualFormatted: formatBN(ctx.totalAssets, mode, { currencySymbol: sym }),
        targetFormatted: formatBN(targetBN, mode, { currencySymbol: sym }),
        progress: progressRatio(ctx.totalAssets, targetBN, true),
        met,
      };
    }

    case 'net_income': {
      const targetBN = asBigNum(req.value);
      const met = gte(ctx.netIncomePerSec, targetBN);
      const sym =
        ctx.state.settings.currencyDisplay === 'CRD'
          ? '₵'
          : ctx.state.settings.currencyDisplay === 'GLD'
            ? 'Au '
            : '$';
      return {
        requirement: req,
        label: req.label ?? 'Net income / sec',
        actualFormatted: `${formatBN(ctx.netIncomePerSec, mode, { currencySymbol: sym })}/s`,
        targetFormatted: `${formatBN(targetBN, mode, { currencySymbol: sym })}/s`,
        progress: progressRatio(ctx.netIncomePerSec, targetBN, true),
        met,
      };
    }

    case 'lifetime_earned': {
      const targetBN = asBigNum(req.value);
      const met = gte(ctx.state.lifetimeEarned, targetBN);
      const sym =
        ctx.state.settings.currencyDisplay === 'CRD'
          ? '₵'
          : ctx.state.settings.currencyDisplay === 'GLD'
            ? 'Au '
            : '$';
      return {
        requirement: req,
        label: req.label ?? 'Lifetime wealth earned',
        actualFormatted: formatBN(ctx.state.lifetimeEarned, mode, { currencySymbol: sym }),
        targetFormatted: formatBN(targetBN, mode, { currencySymbol: sym }),
        progress: progressRatio(ctx.state.lifetimeEarned, targetBN, true),
        met,
      };
    }

    case 'total_clicks': {
      const actual = ctx.state.totalClicks;
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? 'Manual core clicks',
        actualFormatted: actual.toLocaleString('en-US'),
        targetFormatted: targetNum.toLocaleString('en-US'),
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'previous_upgrade': {
      const upId = req.targetId ?? '';
      const upName = UPGRADE_MAP[upId]?.name ?? upId;
      const owned = hasUpgradeOrResearchEquivalent(ctx.state, upId);
      return {
        requirement: req,
        label: req.label ?? `Upgrade: ${upName}`,
        actualFormatted: owned ? 'Unlocked' : 'Missing',
        targetFormatted: 'Unlocked',
        progress: owned ? 1 : 0,
        met: owned,
      };
    }

    case 'expansion_owned': {
      const exId = req.targetId ?? '';
      const exName = EXPANSION_MAP[exId]?.name ?? exId;
      const owned = ctx.state.expansions.includes(exId);
      return {
        requirement: req,
        label: req.label ?? `Expansion: ${exName}`,
        actualFormatted: owned ? 'Completed' : 'Pending',
        targetFormatted: 'Completed',
        progress: owned ? 1 : 0,
        met: owned,
      };
    }

    case 'prestige_count': {
      const actual = ctx.state.prestigeCount;
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? 'Ascensions completed',
        actualFormatted: `${actual}`,
        targetFormatted: `${targetNum}`,
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'subsidiary_count': {
      const actual = ctx.state.management.subsidiaryCount;
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? 'Holding subsidiaries',
        actualFormatted: `${actual}`,
        targetFormatted: `${targetNum}`,
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'credit_rating': {
      const targetRating = (req.targetId ?? 'BBB') as CreditRating;
      const actualRating = ctx.creditRating ?? 'AAA';
      const actualRank = CREDIT_RATING_RANK[actualRating] ?? 0;
      const targetRank = CREDIT_RATING_RANK[targetRating] ?? 0;
      const met = actualRank >= targetRank;
      return {
        requirement: req,
        label: req.label ?? `Credit rating ${targetRating}+`,
        actualFormatted: actualRating,
        targetFormatted: `${targetRating}+`,
        progress: targetRank > 0 ? Math.min(1, actualRank / targetRank) : 1,
        met,
      };
    }

    case 'acquisition_owned': {
      const acqId = req.targetId ?? '';
      const acqName = ACQUISITION_MAP[acqId]?.name ?? acqId;
      const owned = Boolean(ctx.state.corporate?.acquisitions.includes(acqId));
      return {
        requirement: req,
        label: req.label ?? `Acquire ${acqName}`,
        actualFormatted: owned ? 'Owned' : 'Missing',
        targetFormatted: 'Owned',
        progress: owned ? 1 : 0,
        met: owned,
      };
    }

    case 'total_branches': {
      const actual = ctx.totalBranches ?? getTotalBranchesCount(ctx.state);
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? 'Total branches opened',
        actualFormatted: `${actual}`,
        targetFormatted: `${targetNum}`,
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'workforce_available': {
      const education = (req.targetId ?? 'basic') as EducationWorkforceLevel;
      const actual = ctx.availableWorkforceByEducation?.[education] ?? ZERO;
      const target = asBigNum(req.value);
      const met = gte(actual, target);
      return {
        requirement: req,
        label: req.label ?? `Available ${education}-qualified workforce`,
        actualFormatted: formatBN(actual, mode),
        targetFormatted: formatBN(target, mode),
        progress: progressRatio(actual, target, true),
        met,
      };
    }

    case 'operating_positive': {
      const met =
        ctx.isOperatingPositive !== undefined
          ? ctx.isOperatingPositive
          : ctx.netIncomePerSec.m > 0;
      return {
        requirement: req,
        label: req.label ?? 'Positive net income',
        actualFormatted: met ? 'Positive' : '≤ $0',
        targetFormatted: '> $0/s',
        progress: met ? 1 : 0,
        met,
      };
    }

    case 'research_completed': {
      const actual = getCompletedResearchCount(ctx.state);
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? 'Completed R&D projects',
        actualFormatted: actual.toLocaleString('en-US'),
        targetFormatted: targetNum.toLocaleString('en-US'),
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'research_node_completed': {
      const nodeId = req.targetId ?? '';
      const nodeName = RESEARCH_NODES.find((n) => n.id === nodeId)?.name ?? nodeId;
      const met = hasCompletedResearchNode(ctx.state, nodeId);
      return {
        requirement: req,
        label: req.label ?? `Research node: ${nodeName}`,
        actualFormatted: met ? 'Completed' : 'Incomplete',
        targetFormatted: nodeName,
        progress: met ? 1 : 0,
        met,
      };
    }

    case 'active_supply_chains': {
      const actual = getActiveSupplyChainCount(ctx.state);
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? 'Supply chains with recorded sales',
        actualFormatted: actual.toLocaleString('en-US'),
        targetFormatted: targetNum.toLocaleString('en-US'),
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'essential_service_facilities': {
      const actual = getInstalledEssentialServiceCount(ctx.state);
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? 'Essential-service types with facilities',
        actualFormatted: actual.toLocaleString('en-US'),
        targetFormatted: targetNum.toLocaleString('en-US'),
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'essential_welfare_pct': {
      const active = Boolean(ctx.state.essentialServices?.enabled);
      const playerCount = getInstalledEssentialServiceCount(ctx.state);
      const metrics = active ? computeEssentialServicesMetrics(ctx.state) : null;
      const actual = metrics ? metrics.welfarePct : 0;
      const eligible = active && playerCount > 0;
      return {
        requirement: req,
        label: req.label ?? 'Household welfare index',
        actualFormatted: eligible ? `${actual.toFixed(1)}%` : 'Inactive / no facilities',
        targetFormatted: `${targetNum.toFixed(0)}%`,
        progress: eligible && targetNum > 0 ? Math.min(1, actual / targetNum) : 0,
        met: eligible && actual >= targetNum,
      };
    }

    case 'essential_admin_efficiency_pct': {
      const active = Boolean(ctx.state.essentialServices?.enabled);
      const metrics = active ? computeEssentialServicesMetrics(ctx.state) : null;
      const actual = metrics ? metrics.administrationEfficiencyPct : 0;
      return {
        requirement: req,
        label: req.label ?? 'Public administration efficiency',
        actualFormatted: active ? `${actual.toFixed(1)}%` : 'Inactive',
        targetFormatted: `${targetNum.toFixed(0)}%`,
        progress: active && targetNum > 0 ? Math.min(1, actual / targetNum) : 0,
        met: active && actual >= targetNum,
      };
    }

    case 'essential_healthy_services': {
      const active = Boolean(ctx.state.essentialServices?.enabled);
      const playerCount = getInstalledEssentialServiceCount(ctx.state);
      const metrics = active ? computeEssentialServicesMetrics(ctx.state) : null;
      const actual = metrics
        ? Object.values(metrics.services).filter((s) => s.coveragePct >= 95 && s.facilities > 0).length
        : 0;
      const eligible = active && playerCount > 0;
      return {
        requirement: req,
        label: req.label ?? 'Essential services at ≥95% coverage',
        actualFormatted: eligible ? `${actual}/12` : '0/12 (inactive)',
        targetFormatted: `${targetNum}/12`,
        progress: eligible && targetNum > 0 ? Math.min(1, actual / targetNum) : 0,
        met: eligible && actual >= targetNum,
      };
    }

    case 'executive_appointments': {
      const actual = ctx.state.organization?.appointments.length ?? 0;
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? 'Appointed executive positions',
        actualFormatted: actual.toLocaleString('en-US'),
        targetFormatted: targetNum.toLocaleString('en-US'),
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'player_market_listings': {
      const actual = getPlayerMarketListingCount(ctx.state);
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? 'Active player-owned public listings',
        actualFormatted: actual.toLocaleString('en-US'),
        targetFormatted: targetNum.toLocaleString('en-US'),
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'market_trades': {
      const actual = Math.max(0, Math.floor(ctx.state.capitalMarkets?.totalTradesExecuted ?? 0));
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? 'Executed market transactions',
        actualFormatted: actual.toLocaleString('en-US'),
        targetFormatted: targetNum.toLocaleString('en-US'),
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'cross_border_invoices': {
      const actual = getCrossBorderTradeInvoices(ctx.state).length;
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? 'Valid cross-border invoices issued',
        actualFormatted: actual.toLocaleString('en-US'),
        targetFormatted: targetNum.toLocaleString('en-US'),
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'cross_border_settlements': {
      const actual = getCrossBorderTradeInvoices(ctx.state).reduce(
        (total, invoice) => total + invoice.settlements.length,
        0
      );
      const met = actual >= targetNum;
      return {
        requirement: req,
        label: req.label ?? 'Cross-border invoice settlements',
        actualFormatted: actual.toLocaleString('en-US'),
        targetFormatted: targetNum.toLocaleString('en-US'),
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met,
      };
    }

    case 'workforce_headcount': {
      const actual = computeWorkforceIntelligence(ctx.state).totalAssigned;
      return {
        requirement: req,
        label: req.label ?? 'Assigned employees',
        actualFormatted: Math.round(actual).toLocaleString('en-US'),
        targetFormatted: Math.round(targetNum).toLocaleString('en-US'),
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met: actual >= targetNum,
      };
    }

    case 'workforce_maturity_tier': {
      const actual = computeWorkforceIntelligence(ctx.state).maturityTier.tier;
      return {
        requirement: req,
        label: req.label ?? 'HR maturity tier',
        actualFormatted: `Tier ${actual}`,
        targetFormatted: `Tier ${targetNum}`,
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met: actual >= targetNum,
      };
    }

    case 'workforce_training_programs': {
      const actual = getEnterprise(ctx.state).trainingPrograms.length;
      return {
        requirement: req,
        label: req.label ?? 'Completed training programs',
        actualFormatted: actual.toLocaleString('en-US'),
        targetFormatted: targetNum.toLocaleString('en-US'),
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met: actual >= targetNum,
      };
    }

    case 'workforce_retention_pct': {
      const wf = computeWorkforceIntelligence(ctx.state);
      const actual = wf.wellbeing.retentionPct;
      const hasStaff = wf.totalAssigned > 0;
      return {
        requirement: req,
        label: req.label ?? 'Employee retention %',
        actualFormatted: hasStaff ? `${actual.toFixed(1)}%` : '0.0% (no staff)',
        targetFormatted: `${targetNum.toFixed(1)}%`,
        progress: hasStaff ? (targetNum > 0 ? Math.min(1, actual / targetNum) : 1) : 0,
        met: hasStaff && actual >= targetNum,
      };
    }

    case 'workforce_compliance_score': {
      const wf = computeWorkforceIntelligence(ctx.state);
      const actual = wf.complianceScore;
      const hasStaff = wf.totalAssigned > 0;
      return {
        requirement: req,
        label: req.label ?? 'Labor compliance score',
        actualFormatted: hasStaff ? `${actual}/100` : '0/100 (no staff)',
        targetFormatted: `${targetNum}/100`,
        progress: hasStaff ? (targetNum > 0 ? Math.min(1, actual / targetNum) : 1) : 0,
        met: hasStaff && actual >= targetNum,
      };
    }

    case 'workforce_zero_incidents_days': {
      const wf = computeWorkforceIntelligence(ctx.state);
      const actual = wf.daysWithoutIncident;
      const hasStaff = wf.totalAssigned > 0;
      return {
        requirement: req,
        label: req.label ?? 'Days without incident',
        actualFormatted: hasStaff ? `${actual}d` : '0d (no staff)',
        targetFormatted: `${targetNum}d`,
        progress: hasStaff ? (targetNum > 0 ? Math.min(1, actual / targetNum) : 1) : 0,
        met: hasStaff && actual >= targetNum,
      };
    }

    case 'workforce_global_talent': {
      const ent = getEnterprise(ctx.state);
      const actual = ent.activeStrategies.includes('global_talent') ? 1 : 0;
      return {
        requirement: req,
        label: req.label ?? 'Global Talent Strategy active',
        actualFormatted: actual > 0 ? 'Active' : 'Inactive',
        targetFormatted: 'Active',
        progress: actual >= targetNum ? 1 : 0,
        met: actual >= targetNum,
      };
    }

    case 'workforce_payroll_settled_runs': {
      const actual = computeWorkforceIntelligence(ctx.state).settledPayrollRuns;
      return {
        requirement: req,
        label: req.label ?? 'Settled monthly payroll runs',
        actualFormatted: actual.toLocaleString('en-US'),
        targetFormatted: targetNum.toLocaleString('en-US'),
        progress: targetNum > 0 ? Math.min(1, actual / targetNum) : 1,
        met: actual >= targetNum,
      };
    }

    case 'workforce_excellence_score': {
      const wf = computeWorkforceIntelligence(ctx.state);
      const actual = wf.excellenceScore;
      const hasStaff = wf.totalAssigned > 0;
      return {
        requirement: req,
        label: req.label ?? 'Workforce excellence score',
        actualFormatted: hasStaff ? `${actual}/100` : '0/100 (no staff)',
        targetFormatted: `${targetNum}/100`,
        progress: hasStaff ? (targetNum > 0 ? Math.min(1, actual / targetNum) : 1) : 0,
        met: hasStaff && actual >= targetNum,
      };
    }
  }
}

/**
 * Evaluates all requirements using strict AND semantics.
 * Every single requirement must evaluate to `met: true`.
 */
export function evaluateRequirements(
  requirements: ReadonlyArray<Requirement>,
  ctx: RequirementContext
): RequirementEvaluation {
  if (requirements.length === 0) {
    return { met: true, items: [] };
  }
  const items = requirements.map((req) => evaluateRequirement(req, ctx));
  return {
    met: items.every((i) => i.met),
    items,
  };
}
