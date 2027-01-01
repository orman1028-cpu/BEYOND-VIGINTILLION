import { add, cmp, div, fromNumber, gt, gte, isNegative, max, mul, mulScalar, sub, toNumberClamped, ZERO } from './bigNum';
import { BUSINESS_ESSENTIAL_DEPENDENCIES } from './data/essentialServices';
import { SECTORS } from './data/industries';
import { RESEARCH_BRANCHES, RESEARCH_NODES } from './data/research';
import { MARKETING_TIERS, PROCUREMENT_TIERS, STAFFING_LEVELS } from './data/supplyChain';
import { UPGRADES } from './data/upgrades';
import { getHoldingMergerCost } from './economy';
import {
  getExecutiveHiringCost,
  getOrganizationRoles,
  getRoleEligibility,
  normalizeOrganizationState,
} from './organization';
import { calculatePrestigePreview } from './prestige';
import { buildEconomyRequirementContext, evaluateRequirements } from './requirements';
import { getCatalogInvestmentPrice } from './globalBusinessValuation';
import { getResearchNodeReadiness } from './research';
import { evaluateStrategyLabStatus } from './strategyLab';
import { getPersonalFundsBalance } from './finance/core';
import { getAvailableFounderGifts, getAvailableFounderGiftValue } from './founderGifts';
import { getTxtCareerAnalytics } from './career';
import { evaluateWorkforceHiring } from './workforce';
import type {
  BusinessCyclePhase,
  EconomicSummary,
  GameState,
  NavTab,
  RequirementEvaluation,
  ResearchBranchId,
  SectorId,
  SupplyChainId,
  SupplyChainMetrics,
} from './types';
import { formatMoney } from '../utils/format';

export type StrategicCategory =
  | 'Critical'
  | 'Continuity'
  | 'Blocked Chain'
  | 'Efficiency'
  | 'Consolidation'
  | 'Multiplier'
  | 'Research'
  | 'Expansion'
  | 'Leadership'
  | 'Capital'
  | 'Roadmap'
  | 'Growth';

export interface StrategicMetricChip {
  label: string;
  value: string;
  tone?: 'neutral' | 'positive' | 'warning' | 'danger';
}

export interface StrategicRecommendation {
  id: string;
  category: StrategicCategory;
  title: string;
  description: string;
  reason: string;
  metrics: StrategicMetricChip[];
  cta: string;
  target: NavTab;
  sectorTarget?: SectorId | null;
  researchBranchTarget?: ResearchBranchId | null;
  /** Opens Operations with the exact supply-chain pipeline selected. */
  chainTarget?: SupplyChainId | null;
  /** Scrolls to and highlights the exact business card inside EmpireView. */
  businessTarget?: string | null;
  /** Focuses the exact gift inside FounderGiftsView. */
  giftTarget?: string | null;
  /** Highlights the exact upgrade inside UpgradesView. */
  upgradeTarget?: string | null;
  /** Highlights the exact research node inside ResearchView. */
  researchNodeTarget?: string | null;
  /** Optional contextual section/sub-panel hint inside the destination module. */
  focusSection?: string | null;
  urgent: boolean;
  evalList?: RequirementEvaluation | null;
  priorityScore: number;
}

export interface StrategicSecondaryAction {
  label: string;
  target: NavTab;
  sectorTarget?: SectorId | null;
  businessTarget?: string | null;
  researchBranchTarget?: ResearchBranchId | null;
  chainTarget?: SupplyChainId | null;
  giftTarget?: string | null;
}

export interface StrategicAdviceReport {
  primary: StrategicRecommendation;
  queue: StrategicRecommendation[];
  secondaryAction: StrategicSecondaryAction;
  macroContext: {
    phase: BusinessCyclePhase;
    label: string;
    demandMultPct: number;
    costMultPct: number;
  };
}

const PHASE_LABELS: Record<BusinessCyclePhase, string> = {
  expansion: 'Expansion Cycle',
  peak: 'Cycle Peak',
  contraction: 'Contraction · Defensive',
  recovery: 'Recovery Cycle',
};

function formatDurationCompact(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'Instant';
  if (seconds < 60) return `~${Math.max(1, Math.round(seconds))}s`;
  if (seconds < 3600) return `~${Math.round(seconds / 60)}m`;
  if (seconds < 86_400) return `~${(seconds / 3600).toFixed(1)}h`;
  return `~${(seconds / 86_400).toFixed(1)}d`;
}

function sharePct(part: ReturnType<typeof add>, total: ReturnType<typeof add>): number {
  if (!gt(part, ZERO) || !gt(total, ZERO)) return 0;
  return Math.min(100, Math.max(0, Math.round(toNumberClamped(mulScalar(div(part, total), 100)))));
}

interface SupplyChainOpportunity {
  unservedUnitsPerSec: ReturnType<typeof add>;
  unservedRevenuePerSec: ReturnType<typeof add>;
  contributionAtRiskPerSec: ReturnType<typeof add>;
  impactScore: number;
}

/** Log-scaled so large economies remain comparable without overflowing Number. */
function magnitudeScore(value: ReturnType<typeof add>, factor: number, ceiling: number): number {
  const amount = Math.max(0, toNumberClamped(value));
  if (!Number.isFinite(amount)) return ceiling;
  return Math.min(ceiling, Math.log10(1 + amount) * factor);
}

function getSupplyChainOpportunity(sc: SupplyChainMetrics): SupplyChainOpportunity {
  const unservedUnitsPerSec = sc.hasRetail
    ? max(ZERO, sub(sc.customerDemandPerSec, sc.salesVolumePerSec))
    : ZERO;
  const unservedRevenuePerSec = mul(unservedUnitsPerSec, sc.unitSellingPrice);
  const unitContribution = max(
    ZERO,
    sub(sc.unitSellingPrice, add(sc.unitProductionCost, sc.unitLogisticsCost))
  );
  const contributionAtRiskPerSec = mul(unservedUnitsPerSec, unitContribution);
  const impactScore =
    magnitudeScore(contributionAtRiskPerSec, 14, 80) +
    magnitudeScore(unservedRevenuePerSec, 6, 30) +
    magnitudeScore(sc.inventoryValue, 5, 30);

  return {
    unservedUnitsPerSec,
    unservedRevenuePerSec,
    contributionAtRiskPerSec,
    impactScore: Math.min(140, impactScore),
  };
}

function getSupplyChainPriorityScore(sc: SupplyChainMetrics): number {
  const severityBase: Partial<Record<SupplyChainMetrics['bottleneck'], number>> = {
    empty_inventory: 875,
    warehouse_full: 850,
    no_retail: 840,
    logistics_limited: 780,
    production_limited: 770,
  };
  return Math.min(990, (severityBase[sc.bottleneck] ?? 0) + getSupplyChainOpportunity(sc).impactScore);
}

/**
 * Evaluates all active simulation layers (Corporate Finance, Supply Chains,
 * Essential Infrastructure, Workforce, Business Reality Cycle, Businesses,
 * Upgrades, R&D, Executive Organization, Capital Markets, and Sector DAG)
 * to produce a ranked, quantified, root-cause strategic advisory report.
 */
export function evaluateStrategicAdvice(
  state: GameState,
  economy: EconomicSummary
): StrategicAdviceReport {
  const candidates: StrategicRecommendation[] = [];
  const fmt = (v: ReturnType<typeof add>) => formatMoney(v, state.settings);

  const env = economy.businessEnvironment;
  const macroContext = {
    phase: env.cyclePhase,
    label: PHASE_LABELS[env.cyclePhase],
    demandMultPct: Math.round((env.marketDemandMultiplier - 1) * 100),
    costMultPct: Math.round((env.inputCostMultiplier - 1) * 100),
  };

  const activeSupplyChains = Object.values(economy.supplyChains).filter((sc) => sc.active);
  const ownedBusinesses = Object.values(economy.businesses).filter((b) => b.state.owned > 0);
  const overCapBusinesses = ownedBusinesses
    .filter((b) => b.state.owned > b.capacityLimit)
    .sort((a, b) => cmp(b.revenuePerSec, a.revenuePerSec));

  // Identify top cost drivers when totalExpenses > 0
  const fin = economy.finance;
  const essentialPrivateCostPerSec = add(
    add(economy.essentialServices.privateOperatingCostPerSec, economy.essentialServices.privateMaintenanceCostPerSec),
    add(economy.essentialServices.privateDepreciationCostPerSec, economy.essentialServices.playerTaxRevenuePerSec)
  );
  const nonScBaseExpense = ownedBusinesses.reduce((acc, b) => add(acc, b.expensesPerSec), ZERO);

  const expenseDrivers = [
    { key: 'payroll', label: 'Payroll', amount: fin.totalPayrollPerSec },
    { key: 'marketing', label: 'Marketing', amount: fin.totalMarketingCostPerSec },
    { key: 'interest', label: 'Debt Interest', amount: fin.interestExpensePerSec },
    { key: 'cogs', label: 'COGS & Freight', amount: add(fin.totalCogsPerSec, fin.totalDistributionCostPerSec) },
    { key: 'infra', label: 'Infra & Taxes', amount: essentialPrivateCostPerSec },
    { key: 'rd', label: 'R&D Labs', amount: economy.researchOperatingCostPerSec },
    { key: 'unit_opex', label: 'Unit OpEx', amount: nonScBaseExpense },
  ]
    .filter((d) => gt(d.amount, ZERO))
    .sort((a, b) => cmp(b.amount, a.amount));

  const topDriver = expenseDrivers[0];
  const topDriverShare = topDriver ? sharePct(topDriver.amount, fin.totalExpensesPerSec) : 0;

  // Evaluate affordable business acquisitions & level-ups (ROI / Payback ranked)
  interface BizActionCandidate {
    kind: 'unit' | 'level';
    biz: (typeof economy.businesses)[string];
    cost: ReturnType<typeof add>;
    marginalNetPerSec: ReturnType<typeof add>;
    paybackSeconds: number;
    overCapAfter: boolean;
  }

  const bizCandidates: BizActionCandidate[] = [];
  for (const b of Object.values(economy.businesses)) {
    if (!b.unlocked) continue;

    // Option A: Buy 1 unit
    const unitCost = b.nextUnitCost;
    const baseUnitNet = sub(b.def.baseRevenue, b.def.baseExpenses);
    if (gt(baseUnitNet, ZERO) && gte(state.cash, unitCost)) {
      const currentOwned = Math.max(0, b.state.owned);
      const unitWorkforce = evaluateWorkforceHiring(
        state,
        b.def.id,
        {
          owned: currentOwned + 1,
          level: Math.max(1, b.state.level),
          branches: Math.max(1, b.state.branches),
        },
        economy.workforce.availableByEducation
      );
      if (unitWorkforce.met) {
        const effMult = b.state.owned > 0 ? Math.max(0.4, b.efficiencyMult) : 1;
        const expMult = b.state.owned > 0 ? Math.max(0.25, b.expenseMult) : 1;
        const levelMult = currentOwned > 0 ? 1 + (Math.max(1, b.state.level) - 1) * 0.35 : 1;
        const branchMult = currentOwned > 0 ? 1 + (Math.max(1, b.state.branches) - 1) * 0.22 : 1;
        const overCapAfter = currentOwned + 1 > b.capacityLimit;
        const unitScale = overCapAfter ? 0.4 : 1;
        const estRev = mulScalar(b.def.baseRevenue, unitScale * levelMult * branchMult * effMult);
        const estExp = mulScalar(b.def.baseExpenses, levelMult * branchMult * expMult);
        const marginalNet = sub(estRev, estExp);
        if (gt(marginalNet, ZERO)) {
          const payback = toNumberClamped(div(unitCost, marginalNet));
          bizCandidates.push({
            kind: 'unit',
            biz: b,
            cost: unitCost,
            marginalNetPerSec: marginalNet,
            paybackSeconds: payback,
            overCapAfter,
          });
        }
      }
    }

    // Option B: Level up existing business (+35% output on existing scale)
    if (b.state.owned >= 2 && !b.isLoss && gte(state.cash, b.nextLevelCost)) {
      const currentLevel = Math.max(1, b.state.level);
      const levelWorkforce = evaluateWorkforceHiring(
        state,
        b.def.id,
        {
          owned: b.state.owned,
          level: currentLevel + 1,
          branches: Math.max(1, b.state.branches),
        },
        economy.workforce.availableByEducation
      );
      if (levelWorkforce.met) {
        const levelStepRatio = 0.35 / (1 + (currentLevel - 1) * 0.35);
        const marginalNet = mulScalar(b.netIncomePerSec, levelStepRatio);
        if (gt(marginalNet, ZERO)) {
          const payback = toNumberClamped(div(b.nextLevelCost, marginalNet));
          bizCandidates.push({
            kind: 'level',
            biz: b,
            cost: b.nextLevelCost,
            marginalNetPerSec: marginalNet,
            paybackSeconds: payback,
            overCapAfter: false,
          });
        }
      }
    }
  }

  bizCandidates.sort((a, b) => {
    if (a.overCapAfter !== b.overCapAfter) return a.overCapAfter ? 1 : -1;
    return a.paybackSeconds - b.paybackSeconds;
  });

  const bestBizAction = bizCandidates[0] ?? null;

  // ---------------- 1. OPERATING DEFICIT ROOT-CAUSE DIAGNOSIS ----------------
  if (fin.isOperatingLoss) {
    const deficitPerSec = sub(fin.totalExpensesPerSec, fin.totalRevenuePerSec);
    const deficitMetrics: StrategicMetricChip[] = [
      { label: 'Net Deficit', value: `-${fmt(deficitPerSec)}/s`, tone: 'danger' },
      topDriver
        ? { label: `Top Cost · ${topDriver.label}`, value: `${fmt(topDriver.amount)}/s (${topDriverShare}%)`, tone: 'warning' }
        : { label: 'Revenue', value: `${fmt(fin.totalRevenuePerSec)}/s`, tone: 'warning' },
    ];

    // 1a. DRIP trapping Treasury yields during operating loss
    if (state.corporate.dividendReinvest && gt(fin.investmentIncomePerSec, ZERO)) {
      candidates.push({
        id: 'deficit-drip',
        category: 'Critical',
        title: 'Disable DRIP to Unlock Cash Yield',
        reason: 'Auto-Reinvest locks investment dividends inside holdings while cash flow is negative.',
        description: `Treasury Auto-Reinvest is withholding +${fmt(fin.investmentIncomePerSec)}/s from liquid cash. Switch DRIP off or liquidate reserve securities in Corporate Finance.`,
        metrics: [
          ...deficitMetrics,
          { label: 'Withheld Yield', value: `+${fmt(fin.investmentIncomePerSec)}/s`, tone: 'positive' },
        ],
        cta: 'Open Corporate',
        target: 'corporate',
        focusSection: 'drip',
        urgent: true,
        priorityScore: 1000,
      });
    }

    // 1b. Debt Interest Burden
    if (gt(fin.interestExpensePerSec, ZERO) && (gt(fin.interestExpensePerSec, fin.totalPayrollPerSec) || sharePct(fin.interestExpensePerSec, fin.totalExpensesPerSec) >= 25)) {
      candidates.push({
        id: 'deficit-debt-interest',
        category: 'Critical',
        title: 'Cut Debt Interest Drain',
        reason: 'Debt service exceeds payroll or represents ≥25% of total expenses.',
        description: `Loan interest consumes ${fmt(fin.interestExpensePerSec)}/s at ${env.benchmarkInterestRatePct.toFixed(1)}% benchmark rate. Repay principal or rebalance Treasury holdings.`,
        metrics: [
          ...deficitMetrics,
          { label: 'Total Debt', value: fmt(fin.totalDebt), tone: 'danger' },
        ],
        cta: 'Manage Debt',
        target: 'corporate',
        focusSection: 'debt',
        urgent: true,
        priorityScore: 980,
      });
    }

    // 1c. Essential Services Continuity / Utility Outage suppressing business revenue
    if (economy.essentialServices.enabled) {
      const constrainedServices = Object.values(economy.essentialServices.services)
        .filter((s) => s.demandPerDay > 0 && s.coveragePct < 80)
        .sort((a, b) => a.coveragePct - b.coveragePct);

      const impactedSector = Object.entries(economy.essentialServices.businessContinuity)
        .filter(([sectorId, mult]) => mult < 0.85 && economy.sectors[sectorId as SectorId]?.ownedCompanies > 0)
        .sort((a, b) => a[1] - b[1])[0];

      if (constrainedServices.length > 0 || impactedSector) {
        const contPct = impactedSector ? Math.round(impactedSector[1] * 100) : Math.round(constrainedServices[0].coveragePct);
        const impactedId = impactedSector?.[0] as SectorId | undefined;
        const impactedSectorDeps = impactedId
          ? BUSINESS_ESSENTIAL_DEPENDENCIES[impactedId]
              .map((depId) => economy.essentialServices.services[depId])
              .filter((srv) => srv && srv.coveragePct < 85)
          : constrainedServices;
        const missingList = (impactedSectorDeps.length > 0 ? impactedSectorDeps : constrainedServices)
          .slice(0, 3)
          .map((s) => `${s.def.name} (${Math.round(s.coveragePct)}%)`);
        const sectorLabel = impactedId ? economy.sectors[impactedId].def.shortName : 'active sectors';

        candidates.push({
          id: 'deficit-infra-outage',
          category: 'Continuity',
          title: `Restore Utility Continuity (${contPct}%)`,
          reason: `${sectorLabel} output is throttled to ${contPct}% by essential service shortages while fixed payroll & expenses keep accruing.`,
          description: `Missing dependencies: ${missingList.join(', ')}. Build or fund those facilities in Essential Infrastructure to restore full revenue.`,
          metrics: [
            ...deficitMetrics,
            { label: 'Continuity', value: `${contPct}%`, tone: 'danger' },
          ],
          cta: 'Fix Infrastructure',
          target: 'infrastructure',
          focusSection: (impactedSectorDeps[0] ?? constrainedServices[0])?.def.id,
          urgent: true,
          priorityScore: 965,
        });
      }
    }

    // 1d. Severe Workforce Shortage throttling output while payroll/expenses run
    if (ownedBusinesses.length > 0 && economy.workforce.coveragePct < 85 && gt(economy.workforce.requiredEmployees, ZERO)) {
      candidates.push({
        id: 'deficit-workforce-shortage',
        category: 'Critical',
        title: 'Resolve Workforce Shortage Throttling Output',
        reason: 'Under-staffed units yield reduced revenue while fixed operating costs stay at 100%.',
        description: `Workforce coverage is at ${economy.workforce.coveragePct.toFixed(0)}%. Adjust unit staffing allocations or strengthen education/healthcare in Essential Infrastructure.`,
        metrics: [
          ...deficitMetrics,
          { label: 'Staff Coverage', value: `${economy.workforce.coveragePct.toFixed(0)}%`, tone: 'warning' },
        ],
        cta: 'Inspect Workforce',
        target: 'workforce',
        focusSection: 'planning',
        urgent: true,
        priorityScore: 950,
      });
    }

    // 1e. Supply chain deadlock or loss-making active pipeline
    const brokenChainDuringLoss = activeSupplyChains
      .filter(
        (sc) =>
          sc.bottleneck === 'no_retail' ||
          sc.bottleneck === 'warehouse_full' ||
          sc.bottleneck === 'empty_inventory' ||
          isNegative(sc.netProfitPerSec)
      )
      .sort((a, b) => getSupplyChainPriorityScore(b) - getSupplyChainPriorityScore(a))[0];
    if (brokenChainDuringLoss) {
      const targetSector = brokenChainDuringLoss.bottleneck === 'no_retail' && brokenChainDuringLoss.recommendedSectorId
        ? brokenChainDuringLoss.recommendedSectorId
        : null;
      const isEmptyWithoutProducer =
        brokenChainDuringLoss.bottleneck === 'empty_inventory' && !brokenChainDuringLoss.hasProducer;
      const isActiveDrain =
        isNegative(brokenChainDuringLoss.netProfitPerSec) ||
        brokenChainDuringLoss.bottleneck === 'no_retail' ||
        brokenChainDuringLoss.bottleneck === 'warehouse_full' ||
        brokenChainDuringLoss.bottleneck === 'empty_inventory' ||
        gt(brokenChainDuringLoss.inventoryValue, ZERO);
      const chainOpportunity = getSupplyChainOpportunity(brokenChainDuringLoss);
      const wholesaleUnits = brokenChainDuringLoss.procurementOrderUnits;
      const wholesaleCost = brokenChainDuringLoss.procurementBatchCost;
      const fundingGap = max(ZERO, sub(wholesaleCost, state.cash));
      const supplyActionDescription = isEmptyWithoutProducer
        ? wholesaleUnits > 0
          ? `No producer is connected. A short-term wholesale order of ${wholesaleUnits.toLocaleString('en-US')} ${brokenChainDuringLoss.def.unitLabel} costs ${fmt(wholesaleCost)}. ${gt(fundingGap, ZERO) ? `The current funding gap is ${fmt(fundingGap)}.` : 'Current cash covers this order.'} Build a producer for long-term supply.`
          : 'No producer is connected and the warehouse has no procurement capacity. Expand storage or clear existing stock before ordering.'
        : brokenChainDuringLoss.bottleneck === 'no_retail'
          ? 'Inventory has no active retail outlet. Open a retail distribution channel to convert stock into customer sales.'
          : brokenChainDuringLoss.bottleneck === 'warehouse_full'
            ? 'Warehouse capacity is exhausted. Expand dedicated storage or clear stranded inventory before increasing production.'
            : brokenChainDuringLoss.bottleneck === 'empty_inventory'
              ? 'A producer exists, but retail inventory is depleted. Inspect production and logistics replenishment before expanding demand.'
              : `The pipeline is generating ${fmt(brokenChainDuringLoss.netProfitPerSec)}/s net. Review the identified operating constraint before adding more units.`;
      candidates.push({
        id: 'deficit-supply-chain',
        category: 'Blocked Chain',
        title: isEmptyWithoutProducer
          ? `Restore ${brokenChainDuringLoss.def.productName} Supply`
          : `Fix ${brokenChainDuringLoss.def.productName} Pipeline`,
        reason: isEmptyWithoutProducer
          ? 'No active producer is replenishing the retail channel.'
          : brokenChainDuringLoss.bottleneckLabel,
        description: supplyActionDescription,
        metrics: [
          ...deficitMetrics,
          { label: 'Inventory Carrying Value', value: fmt(brokenChainDuringLoss.inventoryValue), tone: 'warning' },
          { label: 'Unserved Demand Value', value: `${fmt(chainOpportunity.unservedRevenuePerSec)}/s`, tone: gt(chainOpportunity.unservedRevenuePerSec, ZERO) ? 'danger' : 'neutral' },
          {
            label: 'Cash Readiness',
            value: wholesaleUnits < 1
              ? 'Order unavailable'
              : gt(fundingGap, ZERO)
                ? `Short by ${fmt(fundingGap)}`
                : 'Fully funded',
            tone: wholesaleUnits < 1 ? 'warning' : gt(fundingGap, ZERO) ? 'danger' : 'positive',
          },
        ],
        cta: targetSector
          ? 'Open Retail Sector'
          : isEmptyWithoutProducer && wholesaleUnits > 0
            ? 'Review Procurement'
            : 'Review Supply Chain',
        target: targetSector ? 'empire' : 'operations',
        sectorTarget: targetSector,
        chainTarget: targetSector ? null : brokenChainDuringLoss.def.id,
        urgent: true,
        priorityScore: Math.min(999, (isActiveDrain ? 900 : 850) + chainOpportunity.impactScore),
      });
    }

    // 1f. Elevated Staffing or Marketing overhead when running a deficit
    if (state.management.marketingTier !== 'minimal' || state.management.staffingLevel !== 'lean') {
      const overheadSpend = add(fin.totalPayrollPerSec, fin.totalMarketingCostPerSec);
      const activeLevers = [
        state.management.staffingLevel !== 'lean' ? `Staffing: ${STAFFING_LEVELS[state.management.staffingLevel].label}` : null,
        state.management.marketingTier !== 'minimal' ? `Marketing: ${MARKETING_TIERS[state.management.marketingTier].label}` : null,
      ].filter(Boolean).join(' · ');

      candidates.push({
        id: 'deficit-overhead-tiers',
        category: 'Critical',
        title: 'Dial Back Staffing & Marketing Overhead',
        reason: 'Non-minimal corporate management tiers take a fixed % of gross revenue even when unit margins cannot sustain them.',
        description: `${activeLevers} is costing ${fmt(overheadSpend)}/s. Step down to Lean / Minimal in Operations until cash flow stabilizes.`,
        metrics: [
          ...deficitMetrics,
          { label: 'Mgmt Spend', value: `${fmt(overheadSpend)}/s`, tone: 'warning' },
        ],
        cta: 'Adjust Operations',
        target: 'operations',
        focusSection: 'overhead',
        urgent: true,
        priorityScore: 930,
      });
    }

    // 1g. Loss-making individual business units (over-capacity or cycle input stress)
    const worstLossBiz = ownedBusinesses
      .filter((b) => b.isLoss)
      .sort((a, b) => cmp(a.netIncomePerSec, b.netIncomePerSec))[0];

    if (worstLossBiz) {
      const isOverCap = worstLossBiz.state.owned > worstLossBiz.capacityLimit;
      candidates.push({
        id: 'deficit-unit-loss',
        category: 'Critical',
        title: isOverCap
          ? `Open Branch for Over-Capacity ${worstLossBiz.def.name}`
          : `Stabilize Loss-Making ${worstLossBiz.def.name}`,
        reason: isOverCap
          ? 'Units beyond branch capacity produce only 40% revenue while charging 100% expenses.'
          : 'Macro input inflation or under-utilization has pushed unit operating expenses above revenue.',
        description: isOverCap
          ? `${worstLossBiz.def.name} (${worstLossBiz.state.owned}/${worstLossBiz.capacityLimit} units) loses ${fmt(sub(ZERO, worstLossBiz.netIncomePerSec))}/s. Open a branch for ${fmt(worstLossBiz.nextBranchCost)} or apply sector upgrades.`
          : `${worstLossBiz.def.name} is burning ${fmt(sub(ZERO, worstLossBiz.netIncomePerSec))}/s (${macroContext.label}). Improve sector efficiency via Upgrades or R&D.`,
        metrics: [
          ...deficitMetrics,
          { label: 'Unit Net', value: `${fmt(worstLossBiz.netIncomePerSec)}/s`, tone: 'danger' },
        ],
        cta: isOverCap ? `Open ${worstLossBiz.def.name}` : 'Boost Efficiency',
        target: isOverCap ? 'empire' : 'upgrades',
        sectorTarget: isOverCap ? worstLossBiz.def.sectorId : null,
        businessTarget: isOverCap ? worstLossBiz.def.id : null,
        urgent: true,
        priorityScore: 920,
      });
    }

    // 1h. Idle R&D lab OpEx or Essential Infrastructure burn exceeding revenue
    if (gt(economy.researchOperatingCostPerSec, ZERO) && !state.research.activeResearch && (cmp(economy.researchOperatingCostPerSec, fin.totalRevenuePerSec) >= 0 || topDriver?.key === 'rd')) {
      candidates.push({
        id: 'deficit-rd-burn',
        category: 'Critical',
        title: 'Put Idle Research Labs to Work or Scale Income',
        reason: 'Commissioned research laboratories incur continuous daily OpEx even when idle.',
        description: `R&D facilities consume ${fmt(economy.researchOperatingCostPerSec)}/s (${topDriver?.key === 'rd' ? `${topDriverShare}% of total costs` : 'continuous burn'}) with no active project. Start a research node or expand cash-generating companies.`,
        metrics: [
          ...deficitMetrics,
          { label: 'Lab OpEx', value: `${fmt(economy.researchOperatingCostPerSec)}/s`, tone: 'warning' },
        ],
        cta: 'Open Research Lab',
        target: 'research',
        urgent: true,
        priorityScore: topDriver?.key === 'rd' ? 975 : 915,
      });
    }

    // 1i. Startup / Infra / Tax / Contraction deficit where staffing & marketing are ALREADY lean/minimal!
    // Give the true concrete recovery action (best profitable acquisition or minting capital) instead of fake Operations advice!
    if (bestBizAction && gt(bestBizAction.marginalNetPerSec, deficitPerSec)) {
      const bizName = bestBizAction.biz.def.name;
      candidates.push({
        id: 'deficit-outgrow-buy',
        category: 'Critical',
        title: `Scale Into ${bizName} to Turn Profitable`,
        reason: topDriver
          ? `${topDriver.label} (${fmt(topDriver.amount)}/s) currently outweighs gross revenue (${fmt(fin.totalRevenuePerSec)}/s).`
          : 'Current fixed overhead outweighs revenue; adding high-margin output restores surplus.',
        description: `Overhead tiers are already lean. Acquiring ${bizName} (${fmt(bestBizAction.cost)}) adds +${fmt(bestBizAction.marginalNetPerSec)}/s net profit and flips your ledger positive.`,
        metrics: [
          ...deficitMetrics,
          { label: 'Unit Impact', value: `+${fmt(bestBizAction.marginalNetPerSec)}/s`, tone: 'positive' },
        ],
        cta: `Acquire ${bizName}`,
        target: 'empire',
        sectorTarget: bestBizAction.biz.def.sectorId,
        businessTarget: bestBizAction.biz.def.id,
        urgent: true,
        priorityScore: 905,
      });
    } else if (candidates.length === 0) {
      const isInfraTop = topDriver?.key === 'infra';
      const targetTab: NavTab = isInfraTop ? 'infrastructure' : bestBizAction ? 'empire' : 'upgrades';
      const fallbackDesc = isInfraTop
        ? `Public/private infrastructure maintenance & fees (${fmt(essentialPrivateCostPerSec)}/s) exceed current business income (${fmt(fin.totalRevenuePerSec)}/s). Adjust tax/budget or acquire higher-yield companies.`
        : `Fixed overhead (${fmt(fin.totalExpensesPerSec)}/s, led by ${topDriver?.label ?? 'OpEx'}) currently exceeds revenue (${fmt(fin.totalRevenuePerSec)}/s). Generate operating cash on the Wealth Core or acquire profitable units in ${ownedBusinesses[0]?.def.sectorId ? economy.sectors[ownedBusinesses[0].def.sectorId].def.shortName : 'Food & Beverage'}.`;

      candidates.push({
        id: 'deficit-exact-fallback',
        category: 'Critical',
        title: isInfraTop ? 'Rebalance Infrastructure Overhead' : 'Outgrow Fixed Overhead With Core Capital',
        reason: `${topDriver?.label ?? 'Fixed expenses'} currently exceeds earned revenue per second.`,
        description: fallbackDesc,
        metrics: [
          ...deficitMetrics,
          { label: 'Gross Rev', value: `${fmt(fin.totalRevenuePerSec)}/s`, tone: 'neutral' },
        ],
        cta: isInfraTop ? 'Adjust Infrastructure' : bestBizAction ? `Open ${bestBizAction.biz.def.name}` : 'Open Upgrades',
        target: targetTab,
        focusSection: isInfraTop ? 'public-budget' : undefined,
        sectorTarget: targetTab === 'empire' ? (bestBizAction?.biz.def.sectorId ?? 'food') : null,
        businessTarget: targetTab === 'empire' ? (bestBizAction?.biz.def.id ?? null) : null,
        urgent: true,
        priorityScore: 895,
      });
    }
  }

  // ---------------- 2. NON-DEFICIT INFRASTRUCTURE & WORKFORCE GUARDRAILS ----------------
  if (economy.essentialServices.enabled) {
    const lowService = Object.values(economy.essentialServices.services)
      .filter((s) => s.demandPerDay > 0 && s.coveragePct < 82)
      .sort((a, b) => a.coveragePct - b.coveragePct)[0];

    if (lowService && !candidates.some((c) => c.id === 'deficit-infra-outage')) {
      candidates.push({
        id: 'infra-constraint',
        category: 'Continuity',
        title: `Expand ${lowService.def.name} Capacity`,
        reason: 'Low essential service coverage caps workforce growth and sector continuity.',
        description: `${lowService.def.name} is at ${Math.round(lowService.coveragePct)}% coverage. Construct or fund facilities before scaling energy-intensive sectors.`,
        metrics: [
          { label: 'Coverage', value: `${Math.round(lowService.coveragePct)}%`, tone: 'warning' },
          { label: 'Next Capex', value: fmt(lowService.nextFacilityCost), tone: 'neutral' },
        ],
        cta: 'Open Infrastructure',
        target: 'infrastructure',
        focusSection: lowService.def.id,
        urgent: true,
        priorityScore: 860,
      });
    }
  }

  // ---------------- 3. OVER-CAPACITY BRANCHES ----------------
  if (overCapBusinesses.length > 0) {
    const topOver = overCapBusinesses[0];
    const extraUnits = topOver.state.owned - topOver.capacityLimit;
    const branchAffordable = gte(state.cash, topOver.nextBranchCost);
    candidates.push({
      id: `overcap-${topOver.def.id}`,
      category: 'Efficiency',
      title: `Open Branch for ${topOver.def.name}`,
      reason: `${extraUnits} unit(s) exceed capacity (${topOver.capacityLimit}) and only generate 40% revenue.`,
      description: `Expanding branches restores full 100% yield on overflow units and adds +22% network scale (${branchAffordable ? 'cash ready now' : `needs ${fmt(topOver.nextBranchCost)}`}).`,
      metrics: [
        { label: 'Capacity', value: `${topOver.state.owned}/${topOver.capacityLimit}`, tone: 'warning' },
        { label: 'Branch Cost', value: fmt(topOver.nextBranchCost), tone: branchAffordable ? 'positive' : 'neutral' },
      ],
      cta: 'Manage Capacity',
      target: 'empire',
      sectorTarget: topOver.def.sectorId,
      businessTarget: topOver.def.id,
      urgent: true,
      priorityScore: branchAffordable ? 840 : 760,
    });
  }

  // ---------------- 4. SUPPLY CHAIN BOTTLENECKS & ECONOMIC EXPOSURE ----------------
  const topBottleneckChain = activeSupplyChains
    .filter((sc) => sc.bottleneck !== 'balanced')
    .sort((a, b) => getSupplyChainPriorityScore(b) - getSupplyChainPriorityScore(a))[0];

  if (topBottleneckChain && !candidates.some((c) => c.id === 'deficit-supply-chain')) {
    const opportunity = getSupplyChainOpportunity(topBottleneckChain);
    const isStockout = topBottleneckChain.bottleneck === 'empty_inventory';
    const isStructuralBlock =
      isStockout ||
      topBottleneckChain.bottleneck === 'no_retail' ||
      topBottleneckChain.bottleneck === 'warehouse_full';
    const jumpSector =
      topBottleneckChain.bottleneck === 'no_retail' && topBottleneckChain.recommendedSectorId
        ? topBottleneckChain.recommendedSectorId
        : null;
    const procurementAvailable = topBottleneckChain.procurementOrderUnits > 0;
    const procurementAffordable =
      procurementAvailable && gte(state.cash, topBottleneckChain.procurementBatchCost);
    const fundingGap = max(ZERO, sub(topBottleneckChain.procurementBatchCost, state.cash));
    const demandCoveragePct = sharePct(
      topBottleneckChain.salesVolumePerSec,
      topBottleneckChain.customerDemandPerSec
    );
    const stockTone =
      topBottleneckChain.stockAvailabilityPct < 25
        ? 'danger'
        : topBottleneckChain.stockAvailabilityPct < 80
          ? 'warning'
          : 'positive';
    const chainDescription =
      topBottleneckChain.bottleneck === 'empty_inventory' && !topBottleneckChain.hasProducer
        ? procurementAvailable
          ? `No producer is connected. A short-term wholesale order of ${topBottleneckChain.procurementOrderUnits.toLocaleString('en-US')} ${topBottleneckChain.def.unitLabel} costs ${fmt(topBottleneckChain.procurementBatchCost)}. ${procurementAffordable ? 'Current cash covers this order.' : `The current funding gap is ${fmt(fundingGap)}.`} Build a producer for long-term supply.`
          : 'No producer is connected and no wholesale order can currently fit in the warehouse. Expand storage or clear existing stock before ordering.'
        : topBottleneckChain.bottleneck === 'empty_inventory'
          ? 'A producer is active, but retail inventory is depleted. Inspect upstream production and logistics replenishment before increasing demand.'
          : topBottleneckChain.bottleneck === 'no_retail'
            ? `Inventory has no active retail outlet. Open a retail distribution channel in ${jumpSector ? SECTORS.find((sector) => sector.id === jumpSector)?.shortName ?? 'the recommended sector' : 'the recommended sector'} to convert stock into sales.`
            : topBottleneckChain.bottleneck === 'warehouse_full'
              ? `Warehouse capacity is exhausted. Expand storage or clear stranded inventory. Current salvage proceeds are ${fmt(topBottleneckChain.liquidateRefundCash)}.`
              : topBottleneckChain.bottleneck === 'logistics_limited'
                ? 'Customer demand exceeds the current logistics throughput. Inspect fleet capacity and distribution coverage.'
                : 'Current production capacity is below modeled customer demand. Evaluate producer capacity before expanding retail demand.';
    const isNoProducerStockout =
      topBottleneckChain.bottleneck === 'empty_inventory' && !topBottleneckChain.hasProducer;

    candidates.push({
      id: `sc-${topBottleneckChain.def.id}`,
      category: isStructuralBlock ? 'Blocked Chain' : 'Efficiency',
      title: isNoProducerStockout
        ? `Restore ${topBottleneckChain.def.productName} Supply`
        : `Resolve ${topBottleneckChain.def.productName} Bottleneck`,
      reason: topBottleneckChain.bottleneckLabel,
      description: chainDescription,
      metrics: [
        { label: 'Retail Shelf Fill', value: `${Math.round(topBottleneckChain.stockAvailabilityPct)}%`, tone: stockTone },
        { label: 'Demand Coverage', value: `${demandCoveragePct}%`, tone: demandCoveragePct < 50 ? 'danger' : demandCoveragePct < 90 ? 'warning' : 'positive' },
        { label: 'Contribution at Risk', value: `${fmt(opportunity.contributionAtRiskPerSec)}/s`, tone: gt(opportunity.contributionAtRiskPerSec, ZERO) ? 'danger' : 'neutral' },
        { label: 'Inventory Carrying Value', value: fmt(topBottleneckChain.inventoryValue), tone: 'neutral' },
        {
          label: 'Wholesale Order',
          value: procurementAvailable
            ? `${topBottleneckChain.procurementOrderUnits.toLocaleString('en-US')} · ${fmt(topBottleneckChain.procurementBatchCost)}`
            : 'No warehouse capacity',
          tone: procurementAvailable ? 'neutral' : 'warning',
        },
        {
          label: 'Cash Readiness',
          value: !procurementAvailable
            ? 'Order unavailable'
            : procurementAffordable
              ? 'Fully funded'
              : `Short by ${fmt(fundingGap)}`,
          tone: !procurementAvailable ? 'warning' : procurementAffordable ? 'positive' : 'danger',
        },
      ],
      cta: jumpSector
        ? 'Open Retail Sector'
        : isNoProducerStockout && procurementAffordable
          ? 'Review Procurement'
          : topBottleneckChain.bottleneck === 'warehouse_full'
            ? 'Review Storage'
            : topBottleneckChain.bottleneck === 'logistics_limited'
              ? 'Inspect Logistics'
              : topBottleneckChain.bottleneck === 'production_limited'
                ? 'Inspect Production'
                : 'Review Supply Chain',
      target: jumpSector ? 'empire' : 'operations',
      sectorTarget: jumpSector,
      chainTarget: jumpSector ? null : topBottleneckChain.def.id,
      urgent: isStructuralBlock,
      priorityScore: getSupplyChainPriorityScore(topBottleneckChain),
    });
  }

  // ---------------- 5. READY HOLDING SECTOR MERGER ----------------
  const readyMergerSector = Object.values(economy.sectors)
    .filter((sm) => {
      if (sm.isMerged) return false;
      const ev = fin.holdingMergerEvals[sm.def.id];
      const cost = getCatalogInvestmentPrice('HOLDING_SECTOR_MERGER', sm.def.id, getHoldingMergerCost(sm.def.id, state.management.mergedSectors.length));
      return ev?.met && gte(state.cash, cost);
    })
    .sort((a, b) => cmp(b.revenuePerSec, a.revenuePerSec))[0];

  if (readyMergerSector) {
    const mergerCost = getCatalogInvestmentPrice('HOLDING_SECTOR_MERGER', readyMergerSector.def.id, getHoldingMergerCost(readyMergerSector.def.id, state.management.mergedSectors.length));
    const estGain = mulScalar(readyMergerSector.revenuePerSec, 0.18);
    candidates.push({
      id: `merger-${readyMergerSector.def.id}`,
      category: 'Consolidation',
      title: `Merge ${readyMergerSector.def.name} Into Holding`,
      reason: 'Permanent subsidiary consolidation boosts sector revenue +18% and cuts expenses -8%.',
      description: `All subsidiary criteria are satisfied for ${readyMergerSector.def.shortName}. Consolidate now to unlock +${fmt(estGain)}/s permanent synergy.`,
      metrics: [
        { label: 'Charter Cost', value: fmt(mergerCost), tone: 'neutral' },
        { label: 'Est. Boost', value: `+${fmt(estGain)}/s`, tone: 'positive' },
      ],
      cta: 'Merge Sector',
      target: 'operations',
      focusSection: 'merger',
      urgent: false,
      priorityScore: 790,
    });
  }

  // ---------------- 5b. FREE PROCUREMENT TIER COGS REDUCTION ----------------
  const totalScCogsAndDist = add(fin.totalCogsPerSec, fin.totalDistributionCostPerSec);
  if (activeSupplyChains.length > 0 && gt(totalScCogsAndDist, ZERO)) {
    const nextProcTier =
      state.management.procurementTier === 'spot'
        ? 'contract'
        : state.management.procurementTier === 'contract'
          ? 'sovereign'
          : null;
    if (nextProcTier && economy.finance.procurementEvals[nextProcTier]?.met) {
      const procCfg = PROCUREMENT_TIERS[nextProcTier];
      const currentCfg = PROCUREMENT_TIERS[state.management.procurementTier];
      const netSavingsRate = Math.max(0, currentCfg.costMult - procCfg.costMult);
      const estSavingsPerSec = mulScalar(fin.totalCogsPerSec, netSavingsRate);
      candidates.push({
        id: `procurement-${nextProcTier}`,
        category: 'Efficiency',
        title: `Upgrade Procurement to ${procCfg.label}`,
        reason: 'Your holding already meets all requirements for a lower-cost supplier contract.',
        description: `${procCfg.description} Switching saves ~${fmt(estSavingsPerSec)}/s in recurring COGS immediately.`,
        metrics: [
          { label: 'Est. Savings', value: `+${fmt(estSavingsPerSec)}/s`, tone: 'positive' },
          { label: 'Cost Factor', value: `${Math.round(procCfg.costMult * 100)}%`, tone: 'positive' },
        ],
        cta: 'Switch Procurement',
        target: 'operations',
        focusSection: 'procurement',
        urgent: false,
        priorityScore: 805,
      });
    }
  }

  // ---------------- 6. AFFORDABLE UPGRADE (RANKED BY IMPACT) ----------------
  const reqCtx = buildEconomyRequirementContext(state, economy);
  const researchManagedUpgradeIds = new Set(
    RESEARCH_NODES.flatMap((node) => node.legacyUpgradeIds ?? [])
  );
  const affordableUpgrades = UPGRADES.map((up) => ({
    up,
    cost: getCatalogInvestmentPrice('UPGRADE', up.id, up.cost),
  }))
    .filter(
      ({ up, cost }) =>
        !researchManagedUpgradeIds.has(up.id) &&
        !state.upgrades.includes(up.id) &&
        gte(state.cash, cost) &&
        evaluateRequirements(up.requirements, reqCtx).met
    )
    .sort((a, b) => {
      const typeScore = (up: (typeof UPGRADES)[number]) => {
        if (up.effect.type === 'unlock_auto_clicker' || up.effect.type === 'auto_clicker_speed') return 5;
        if (up.effect.type === 'global_revenue_mult' || up.effect.type === 'global_expense_mult') return 4;
        if (up.effect.type === 'sector_revenue_mult' || up.effect.type === 'sector_expense_mult' || up.effect.type === 'synergy_power_mult') return 3;
        if (up.effect.type === 'business_revenue_mult' || up.effect.type === 'business_expense_mult') return 2;
        return 1;
      };
      const diff = typeScore(b.up) - typeScore(a.up);
      return diff !== 0 ? diff : cmp(a.cost, b.cost);
    });

  if (affordableUpgrades[0]) {
    const { up, cost } = affordableUpgrades[0];
    candidates.push({
      id: `upgrade-${up.id}`,
      category: 'Multiplier',
      title: `Unlock ${up.name}`,
      reason: 'Permanent upgrades compound across units without recurring payroll or OpEx.',
      description: `${up.description} Zero ongoing overhead.`,
      metrics: [
        { label: 'Upgrade Cost', value: fmt(cost), tone: 'positive' },
        { label: 'Ready Pool', value: `${affordableUpgrades.length} available`, tone: 'neutral' },
      ],
      cta: 'Open Upgrades',
      target: 'upgrades',
      upgradeTarget: up.id,
      urgent: false,
      priorityScore: up.effect.type === 'unlock_auto_clicker' || up.effect.type === 'global_revenue_mult' ? 750 : 690,
    });
  }

  // ---------------- 7. BEST-ROI BUSINESS ACQUISITION OR LEVEL-UP ----------------
  if (bestBizAction && !fin.isOperatingLoss) {
    const isLevel = bestBizAction.kind === 'level';
    const b = bestBizAction.biz;
    const paybackStr = formatDurationCompact(bestBizAction.paybackSeconds);
    candidates.push({
      id: `biz-${bestBizAction.kind}-${b.def.id}`,
      category: 'Expansion',
      title: isLevel ? `Upgrade ${b.def.name} to Lv ${b.state.level + 1}` : `Acquire ${b.def.name}`,
      reason: isLevel
        ? `Fastest capital payback (${paybackStr}) via +35% output on your ${b.state.owned} existing units.`
        : `Highest immediate ROI among unlocked units (${paybackStr} payback).`,
      description: isLevel
        ? `Raising ${b.def.name} level in ${economy.sectors[b.def.sectorId].def.name} adds +${fmt(bestBizAction.marginalNetPerSec)}/s without consuming extra branch capacity.`
        : `Purchase in ${economy.sectors[b.def.sectorId].def.name} for ${fmt(bestBizAction.cost)} to add +${fmt(bestBizAction.marginalNetPerSec)}/s net income.`,
      metrics: [
        { label: isLevel ? 'Level Cost' : 'Unit Cost', value: fmt(bestBizAction.cost), tone: 'neutral' },
        { label: 'Est. Impact', value: `+${fmt(bestBizAction.marginalNetPerSec)}/s`, tone: 'positive' },
        { label: 'Payback', value: paybackStr, tone: 'positive' },
      ],
      cta: isLevel ? `Upgrade ${b.def.name}` : `Buy ${b.def.name}`,
      target: 'empire',
      sectorTarget: b.def.sectorId,
      businessTarget: b.def.id,
      urgent: false,
      priorityScore: bestBizAction.paybackSeconds <= 60 ? 730 : 660,
    });
  }

  // ---------------- 8. READY RESEARCH PROJECT ----------------
  if (!state.research.activeResearch) {
    const readyNode = RESEARCH_NODES.find((node) => getResearchNodeReadiness(state, node.id, economy).ready);
    if (readyNode) {
      const branchName = RESEARCH_BRANCHES.find((br) => br.id === readyNode.branch)?.name ?? 'R&D';
      const rdCost = getCatalogInvestmentPrice('RESEARCH_PROJECT', readyNode.id, readyNode.cashCost);
      candidates.push({
        id: `rd-ready-${readyNode.id}`,
        category: 'Research',
        title: `Start R&D: ${readyNode.name}`,
        reason: 'Your research labs are idle while a funded technology node is ready to launch.',
        description: `${branchName} · ${readyNode.description}`,
        metrics: [
          { label: 'Cash Cost', value: fmt(rdCost), tone: 'neutral' },
          { label: 'Branch', value: branchName, tone: 'positive' },
        ],
        cta: 'Start Research',
        target: 'research',
        researchBranchTarget: readyNode.branch,
        researchNodeTarget: readyNode.id,
        urgent: false,
        priorityScore: 675,
      });
    }
  }

  // ---------------- 9. ORGANIZATION LEADERSHIP & SUSPENDED EXECUTIVES ----------------
  // Only recommend Organization when the player owns at least one company (otherwise route guard redirects to Profile).
  if (economy.totalBusinessesOwned > 0) {
    const org = normalizeOrganizationState(state.organization);
    const suspendedExec = org.appointments.find((item) => item.deploymentStatus === 'suspended');
    if (suspendedExec) {
      candidates.push({
        id: `exec-suspended-${suspendedExec.id}`,
        category: 'Leadership',
        title: `Restore Suspended ${suspendedExec.title}`,
        reason: suspendedExec.deploymentReason ?? 'Reporting chain or portfolio prerequisites are currently unmet.',
        description: `${suspendedExec.name} is appointed but suspended, so bonuses and autonomous reviews are paused until resolved.`,
        metrics: [
          { label: 'Executive', value: suspendedExec.name, tone: 'warning' },
          { label: 'Status', value: 'Suspended', tone: 'danger' },
        ],
        cta: 'Inspect Leadership',
        target: 'organization',
        focusSection: 'leadership',
        urgent: true,
        priorityScore: 765,
      });
    } else if (gt(economy.netIncomePerSec, ZERO)) {
      const roles = getOrganizationRoles();
      const fundedShortlistRole = roles.find((role) => {
        const elig = getRoleEligibility(state, economy, role.id, org);
        if (!elig.available) return false;
        const candidate = org.candidatePool.find((c) => c.roleId === role.id);
        if (!candidate) return false;
        return gte(state.cash, getExecutiveHiringCost(economy, candidate));
      });
      const firstOpenRole =
        fundedShortlistRole ??
        (org.appointments.length === 0
          ? roles.find((role) => getRoleEligibility(state, economy, role.id, org).available)
          : undefined);
      if (firstOpenRole) {
        const hasFundedShortlist = Boolean(fundedShortlistRole);
        candidates.push({
          id: `exec-${firstOpenRole.id}`,
          category: 'Leadership',
          title: hasFundedShortlist
            ? `Appoint ${firstOpenRole.shortTitle}`
            : `Recruit Your First ${firstOpenRole.shortTitle}`,
          reason: 'Qualified leadership multiplies empire revenue, reduces overhead, and unlocks board governance.',
          description: hasFundedShortlist
            ? `${firstOpenRole.title} (${firstOpenRole.department}) has a funded candidate ready for appointment.`
            : `${firstOpenRole.title} (${firstOpenRole.department}) is now unlocked. Open Recruitment to generate a shortlist.`,
          metrics: [
            { label: 'Layer', value: firstOpenRole.layer.toUpperCase(), tone: 'neutral' },
            { label: 'Net Margin', value: `${fin.operatingMarginPct.toFixed(1)}%`, tone: 'positive' },
          ],
          cta: hasFundedShortlist ? 'Open Recruitment' : 'Recruit Leadership',
          target: 'organization',
          focusSection: 'recruitment',
          urgent: false,
          priorityScore: hasFundedShortlist ? 705 : 670,
        });
      }
    }
  }

  // ---------------- 9b. STRATEGY LAB DOCTRINES, KBLI AUDITS & MANDATES ----------------
  const labReport = evaluateStrategyLabStatus(state, economy);
  if (economy.totalBusinessesOwned >= 1) {
    if (labReport.claimableMandateCount > 0) {
      const nextClaimable = labReport.mandates.find((m) => m.claimable);
      candidates.push({
        id: 'strategy-mandate-claim',
        category: 'Growth',
        title: `Claim Strategy Mandate Reward${nextClaimable ? `: ${nextClaimable.def.title}` : ''}`,
        reason: 'Completed Strategic Mandates award treasury cash and a permanent +2% compounding revenue boost.',
        description: `${labReport.claimableMandateCount} Strategic Mandate(s) ready in Strategy Lab. Collect cash grant & global multiplier now.`,
        metrics: [
          { label: 'Ready Grants', value: `${labReport.claimableMandateCount} mandate(s)`, tone: 'positive' },
          { label: 'Bonus', value: '+2% Global Rev', tone: 'positive' },
        ],
        cta: 'Open Strategy Lab',
        target: 'taxonomy',
        focusSection: 'mandates',
        urgent: false,
        priorityScore: 810,
      });
    } else if (!labReport.state.activeDoctrine) {
      candidates.push({
        id: 'strategy-doctrine-activate',
        category: 'Growth',
        title: 'Activate Your First Corporate Doctrine',
        reason: 'Selecting a Strategy Doctrine applies free sector revenue, cost, and click boosts immediately.',
        description: 'Open Strategy Lab and activate Bootstrap Cash Engine to boost Food, Retail & Core tap yield.',
        metrics: [
          { label: 'Active Doctrine', value: 'None', tone: 'warning' },
          { label: 'Cost', value: 'Free ($0)', tone: 'positive' },
        ],
        cta: 'Choose Doctrine',
        target: 'taxonomy',
        focusSection: 'doctrines',
        urgent: false,
        priorityScore: 685,
      });
    } else if (labReport.readyAuditCount > 0) {
      candidates.push({
        id: 'strategy-audit-ready',
        category: 'Consolidation',
        title: `Certify ${labReport.readyAuditCount} KBLI 2025 Audit${labReport.readyAuditCount > 1 ? 's' : ''}`,
        reason: 'Each certified audit permanently cuts regulatory assurance overhead by 8% and adds +3% valuation.',
        description: 'Resolve eligible KBLI 2025 compliance checks in Strategy Lab to lift portfolio net margins.',
        metrics: [
          { label: 'Ready Audits', value: `${labReport.readyAuditCount}`, tone: 'positive' },
          { label: 'Assurance Cut', value: '−8% / audit', tone: 'positive' },
        ],
        cta: 'Run Audits',
        target: 'taxonomy',
        focusSection: 'audits',
        urgent: false,
        priorityScore: 635,
      });
    }
  }

  // ---------------- 9c. UNCLAIMED FOUNDER GIFTS (PERSONAL INCOME) ----------------
  const personalFunds = getPersonalFundsBalance(state.personalFinance);
  const availableGifts = getAvailableFounderGifts(state.founderGifts);
  const availableGiftValueUsd = getAvailableFounderGiftValue(state.founderGifts);
  const firstFoodForGap = economy.businesses.restaurant ?? Object.values(economy.businesses).find((b) => b.unlocked);
  const isActiveTxtEmployee = economy.totalBusinessesOwned === 0 && state.career?.status === 'ACTIVE';
  const restaurantGapNum =
    isActiveTxtEmployee && firstFoodForGap
      ? Math.max(0, toNumberClamped(sub(firstFoodForGap.nextUnitCost, personalFunds)))
      : 0;
  const giftsBridgeFirstRestaurant =
    isActiveTxtEmployee &&
    availableGiftValueUsd > 0 &&
    restaurantGapNum > 0 &&
    availableGiftValueUsd >= restaurantGapNum * 0.25;

  if (availableGifts.length > 0) {
    const firstGift = availableGifts[0];
    const formattedValue = fmt(fromNumber(availableGiftValueUsd));
    const coversAll = giftsBridgeFirstRestaurant && availableGiftValueUsd >= restaurantGapNum;
    candidates.push({
      id: `founder-gift-${firstGift.id}`,
      category: 'Capital',
      title: coversAll
        ? `Redeem ${availableGifts.length} Gift${availableGifts.length > 1 ? 's' : ''} (${formattedValue}) to Fund First ${firstFoodForGap?.def.name ?? 'Business'}`
        : availableGifts.length === 1
          ? `Redeem Gift: ${firstGift.name}`
          : `Redeem ${availableGifts.length} Founder Gifts (${formattedValue})`,
      reason: coversAll
        ? 'Unredeemed Founder Gifts already cover the remaining Personal Savings gap for your TXT transition — zero corporate debt.'
        : 'Authenticated Founder gifts convert into personal funds without affecting corporate cash or debt.',
      description: `Open your Founder Gift Vault to inspect "${firstGift.name}" and redeem ${formattedValue} into Personal Income.`,
      metrics: [
        { label: 'Redeemable', value: formattedValue, tone: 'positive' },
        { label: 'Destination', value: 'Personal Income', tone: 'neutral' },
      ],
      cta: 'Open Gift Vault',
      target: 'gifts',
      giftTarget: firstGift.id,
      urgent: coversAll,
      priorityScore: coversAll ? 790 : giftsBridgeFirstRestaurant ? 735 : 695,
    });
  }

  // ---------------- 9d. ACTIVE TXT CAREER PROGRESSION (PRE-OWNERSHIP) ----------------
  if (isActiveTxtEmployee) {
    const careerAnalytics = getTxtCareerAnalytics(state);
    const { shiftProgress, capital } = careerAnalytics;
    const careerTitle = capital.canResignAndBuy
      ? 'Ready to Launch Your First Restaurant'
      : shiftProgress.canClockOut
        ? 'Clock Out Shift to Collect TXT Payroll'
        : shiftProgress.active
          ? 'Active TXT Shift in Progress'
          : 'Continue TXT Career to Build Personal Savings';
    const careerDesc = capital.canResignAndBuy
      ? `Personal Savings reached ${fmt(personalFunds)} (${capital.capitalReadinessPct.toFixed(0)}% of target). Open TXT Career to transition into ownership.`
      : shiftProgress.canClockOut
        ? 'Your scheduled shift is complete. Clock out in TXT Career to credit payroll directly into Personal Savings.'
        : `Personal Savings: ${fmt(personalFunds)} (${capital.capitalReadinessPct.toFixed(1)}% of first Restaurant). Complete shifts and missions to close the ${fmt(capital.capitalGap)} gap.`;
    candidates.push({
      id: capital.canResignAndBuy ? 'career-ready-resign' : shiftProgress.canClockOut ? 'career-clock-out' : 'career-active-shift',
      category: capital.canResignAndBuy ? 'Expansion' : 'Growth',
      title: careerTitle,
      reason: 'As an active TWENTY 8 employee, shifts and missions grow your personal startup capital.',
      description: careerDesc,
      metrics: [
        { label: 'Personal Savings', value: fmt(personalFunds), tone: capital.canResignAndBuy ? 'positive' : 'neutral' },
        { label: 'Readiness', value: `${capital.capitalReadinessPct.toFixed(1)}%`, tone: capital.canResignAndBuy ? 'positive' : 'neutral' },
      ],
      cta: 'Open Career',
      target: 'career',
      urgent: capital.canResignAndBuy || shiftProgress.canClockOut,
      priorityScore: capital.canResignAndBuy ? 820 : shiftProgress.canClockOut ? 760 : 700,
    });
  }

  // ---------------- 9e. PERSONAL BANKING ONBOARDING ----------------
  if (
    (state.banking?.accounts.length ?? 0) === 0 &&
    (gt(personalFunds, ZERO) || state.career?.status === 'ACTIVE' || availableGifts.length > 0)
  ) {
    candidates.push({
      id: 'personal-banking-open-account',
      category: 'Capital',
      title: 'Open Your First Personal Bank Account',
      reason: 'An active primary account organizes TXT payroll, freelance payouts, Creator Economy earnings, and Founder Gift redemptions on a double-entry ledger.',
      description: 'Open a simulated personal account (free $0 opening fee) to migrate existing Personal Savings and route future personal income cleanly.',
      metrics: [
        { label: 'Personal Funds', value: fmt(personalFunds), tone: gt(personalFunds, ZERO) ? 'positive' : 'neutral' },
        { label: 'Opening Fee', value: '$0', tone: 'positive' },
      ],
      cta: 'Open Banking',
      target: 'banking',
      urgent: false,
      priorityScore: 665,
    });
  }

  // ---------------- 10. IDLE CAPITAL DEPLOYMENT (TREASURY / CAPITAL MARKETS) ----------------
  const idleCashThreshold = fromNumber(50_000);
  const hasUrgentCandidate = candidates.some((c) => c.urgent);
  if (gte(state.cash, idleCashThreshold) && gt(economy.netIncomePerSec, ZERO) && !hasUrgentCandidate) {
    candidates.push({
      id: 'capital-deploy',
      category: 'Capital',
      title: 'Deploy Idle Treasury Into Capital Markets',
      reason: 'Uninvested liquid cash loses compounding opportunity while market securities pay steady yield.',
      description: `Put ${fmt(state.cash)} to work across equities, sovereign bonds, or corporate acquisitions in Global Capital Markets.`,
      metrics: [
        { label: 'Liquid Cash', value: fmt(state.cash), tone: 'positive' },
        { label: 'Credit Rating', value: fin.creditRating, tone: 'neutral' },
      ],
      cta: 'Open Markets',
      target: 'markets',
      urgent: false,
      priorityScore: 580,
    });
  }

  // ---------------- 11. PRESTIGE ASCENSION READINESS ----------------
  const prestigePreview = calculatePrestigePreview(state, economy);
  if (prestigePreview.eligible) {
    candidates.push({
      id: 'prestige-ready',
      category: 'Consolidation',
      title: 'Ascend & Compound Permanent Legacy',
      reason: 'Ascension locks in permanent multipliers across all future empire runs.',
      description: `Ascending multiplies base revenue multiplier from ${prestigePreview.currentRevMult.toFixed(2)}× to ${prestigePreview.projectedRevMult.toFixed(2)}×.`,
      metrics: [
        { label: 'Projected Mult', value: `${prestigePreview.projectedRevMult.toFixed(2)}×`, tone: 'positive' },
        { label: 'Cycles', value: `${state.prestigeCount}`, tone: 'neutral' },
      ],
      cta: 'Review Ascension',
      target: 'prestige',
      urgent: false,
      priorityScore: 560,
    });
  }

  // ---------------- 12. NEXT LOCKED SECTOR ROADMAP ----------------
  const nextLockedSector = Object.values(economy.sectors)
    .sort((a, b) => a.def.order - b.def.order)
    .find((s) => !s.unlocked);
  if (nextLockedSector) {
    const metCount = nextLockedSector.unlockEval.items.filter((it) => it.met).length;
    const totalReq = nextLockedSector.unlockEval.items.length;
    candidates.push({
      id: `unlock-sector-${nextLockedSector.def.id}`,
      category: 'Roadmap',
      title: `Unlock ${nextLockedSector.def.name}`,
      reason: `Unlocks Sector ${nextLockedSector.def.order} (${nextLockedSector.def.tier} tier) and downstream DAG synergies.`,
      description: `Satisfy the prerequisites below to open ${nextLockedSector.def.name}:`,
      metrics: [
        { label: 'Progress', value: `${metCount}/${totalReq} checks`, tone: metCount > 0 ? 'positive' : 'neutral' },
        { label: 'Tier', value: nextLockedSector.def.tier.toUpperCase(), tone: 'neutral' },
      ],
      cta: 'View Industries',
      target: 'industries',
      sectorTarget: nextLockedSector.def.id,
      urgent: false,
      evalList: nextLockedSector.unlockEval,
      priorityScore: 500,
    });
  }

  // ---------------- 13. EARLY-GAME SEED CAPITAL / FALLBACK ----------------
  const firstFood = economy.businesses.restaurant ?? Object.values(economy.businesses).find((b) => b.unlocked);
  const seedNeedAmount = firstFood ? sub(firstFood.nextUnitCost, state.cash) : fromNumber(15);
  if (
    candidates.length === 0 ||
    (economy.totalBusinessesOwned === 0 && firstFood && gt(seedNeedAmount, ZERO) && !fin.isOperatingLoss)
  ) {
    if (firstFood && gt(seedNeedAmount, ZERO) && !fin.isOperatingLoss) {
      candidates.push({
        id: 'seed-wealth-core',
        category: 'Growth',
        title: `Build ${fmt(seedNeedAmount)} for Your First ${firstFood.def.name}`,
        reason: 'Establish your first recurring cash-flow asset in Food & Beverage before scaling overhead.',
        description: `Tap the Wealth Core (+${fmt(economy.clickIncome)}/click) until corporate cash reaches ${fmt(firstFood.nextUnitCost)}, or inspect the ${firstFood.def.name} card directly.`,
        metrics: [
          { label: 'Target Cash', value: fmt(firstFood.nextUnitCost), tone: 'neutral' },
          { label: 'Click Yield', value: `+${fmt(economy.clickIncome)}`, tone: 'positive' },
        ],
        cta: `View ${firstFood.def.name}`,
        target: 'empire',
        sectorTarget: firstFood.def.sectorId,
        businessTarget: firstFood.def.id,
        urgent: false,
        priorityScore: 710,
      });
    }
  }

  if (candidates.length === 0) {
    candidates.push({
      id: 'growth-strategy-lab',
      category: 'Growth',
      title: 'Scale Multi-Sector Moat & Global Footprint',
      reason: 'All core operations are stable; focus on compounders, sovereign jurisdictions, and market expansion.',
      description: 'Review sector BEP margins in Global Strategy Lab, expand sovereign trade corridors on the World Map, or fund Upgrades.',
      metrics: [
        { label: 'Active Sectors', value: `${economy.activeSectorCount}/${SECTORS.length}`, tone: 'positive' },
        { label: 'Net Margin', value: `${fin.operatingMarginPct.toFixed(1)}%`, tone: 'neutral' },
      ],
      cta: 'Open Strategy Lab',
      target: 'taxonomy',
      urgent: false,
      priorityScore: 100,
    });
  }

  const sorted = candidates.sort((a, b) => b.priorityScore - a.priorityScore);
  const primary = sorted[0];

  const destinationKey = (r: StrategicRecommendation) =>
    [
      r.target,
      r.sectorTarget ?? '',
      r.businessTarget ?? '',
      r.chainTarget ?? '',
      r.researchBranchTarget ?? '',
      r.upgradeTarget ?? '',
      r.giftTarget ?? '',
      r.focusSection ?? '',
    ].join(':');

  // Pick up to 2 distinct queued follow-up actions (never duplicating primary or each other)
  const queue: StrategicRecommendation[] = [];
  const seenDestinations = new Set<string>([destinationKey(primary)]);
  for (const item of sorted.slice(1)) {
    if (queue.length >= 2) break;
    if (item.id === primary.id) continue;
    const key = destinationKey(item);
    if (seenDestinations.has(key)) continue;
    seenDestinations.add(key);
    queue.push(item);
  }

  // Pick a smart contextual secondary button (never duplicate primary target!)
  // For Day-0 starters (0 owned businesses), avoid sending players into Strategy Lab prematurely.
  let secondaryAction: StrategicSecondaryAction;
  if (fin.isOperatingLoss && bestBizAction && primary.target !== 'empire') {
    const isLevel = bestBizAction.kind === 'level';
    secondaryAction = {
      label: isLevel
        ? `Upgrade ${bestBizAction.biz.def.name}`
        : `Buy ${bestBizAction.biz.def.name}`,
      target: 'empire',
      sectorTarget: bestBizAction.biz.def.sectorId,
      businessTarget: bestBizAction.biz.def.id,
    };
  } else if (primary.target !== 'upgrades' && affordableUpgrades.length > 0) {
    secondaryAction = { label: `Upgrades (${affordableUpgrades.length})`, target: 'upgrades' };
  } else if (economy.totalBusinessesOwned === 0) {
    secondaryAction =
      primary.target !== 'industries'
        ? { label: 'Sector Roadmap', target: 'industries' }
        : { label: 'Upgrades', target: 'upgrades' };
  } else if (
    primary.target !== 'taxonomy' &&
    (labReport.claimableMandateCount > 0 || !labReport.state.activeDoctrine || labReport.readyAuditCount > 0)
  ) {
    const badge = labReport.claimableMandateCount > 0 ? ` (${labReport.claimableMandateCount})` : '';
    secondaryAction = { label: `Strategy Lab${badge}`, target: 'taxonomy' };
  } else if (primary.target !== 'industries') {
    secondaryAction = { label: 'Sector Roadmap', target: 'industries' };
  } else {
    secondaryAction = { label: 'Upgrades', target: 'upgrades' };
  }

  if (primary.chainTarget) {
    const focusedChain = economy.supplyChains[primary.chainTarget];
    if (!focusedChain.hasProducer && focusedChain.recommendedSectorId) {
      const sectorLabel =
        SECTORS.find((sector) => sector.id === focusedChain.recommendedSectorId)?.shortName ?? 'Producer';
      secondaryAction = {
        label: `Explore ${sectorLabel} Producers`,
        target: 'empire',
        sectorTarget: focusedChain.recommendedSectorId,
      };
    } else if (
      focusedChain.recommendedSectorId &&
      (focusedChain.bottleneck === 'logistics_limited' || focusedChain.bottleneck === 'production_limited')
    ) {
      secondaryAction = {
        label: focusedChain.bottleneck === 'logistics_limited' ? 'Expand Logistics' : 'Expand Production',
        target: 'empire',
        sectorTarget: focusedChain.recommendedSectorId,
      };
    }
  }

  return {
    primary,
    queue,
    secondaryAction,
    macroContext,
  };
}
