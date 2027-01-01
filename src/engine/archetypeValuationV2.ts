import type {
  ValuationConfidenceV2,
  ValuationMethodV2,
} from './contracts/businessContracts';
import { BUSINESSES, BUSINESS_MAP } from './data/industries';
import type { SectorId } from './types';

export type ValuationMetricBasis =
  | 'SDE'
  | 'EBITDA'
  | 'REVENUE'
  | 'ARR'
  | 'NOI'
  | 'FCFF_DCF'
  | 'REGULATORY_NAV'
  | 'REPLACEMENT_COST'
  | 'RISK_ADJUSTED_NPV'
  | 'PROJECT_BACKLOG_EBITDA';

export interface ValuationBasisBreakdown {
  /** Operating business value before net debt. */
  enterpriseValue: number;
  /** Enterprise value less net debt (equals EV when net debt = 0). */
  equityValue: number;
  /** Historical cost basis of owned assets — NEVER rewritten by market valuation updates. */
  assetBookValue: number;
  /** Estimated current replacement cost of physical assets. */
  replacementCost: number;
  /** Net Asset Value for balance-sheet financial institutions. */
  nav: number;
  /** Observed/scenario transaction value when a deal reference exists. */
  transactionValue: number | null;
}

export interface ArchetypeValuationSnapshotV2 {
  businessId: string;
  method: ValuationMethodV2;
  metric: ValuationMetricBasis;
  currency: string;
  geography: string;
  period: string;
  source: string;
  confidence: ValuationConfidenceV2;
  adjustments: string[];
  values: ValuationBasisBreakdown;
  /** Explicit guarantee that valuation updates never overwrite assetBookValue. */
  bookValuePreserved: true;
}

export interface EvaluateArchetypeValuationInput {
  businessId: string;
  /** Historical accounting cost basis — preserved verbatim in output. */
  assetBookValue: number;
  sde?: number;
  ebitda?: number;
  revenue?: number;
  arr?: number;
  noi?: number;
  capRatePct?: number;
  projectedCashFlows?: number[];
  discountRatePct?: number;
  netAssets?: number;
  regulatoryCapital?: number;
  replacementCost?: number;
  /** Risk-adjusted pipeline milestones: expected future value * probability of success. */
  pipelineMilestones?: Array<{ value: number; probabilityOfSuccess: number }>;
  backlogProfit?: number;
  multiple?: number;
  netDebt?: number;
  transactionValue?: number;
  currency?: string;
  geography?: string;
  period?: string;
}

const SECTOR_DEFAULT_VALUATION_METHOD: Readonly<Record<SectorId, ValuationMethodV2>> = {
  food: 'SDE_MULTIPLE',
  retail: 'EBITDA_MULTIPLE',
  services: 'SDE_MULTIPLE',
  professional: 'EBITDA_MULTIPLE',
  manufacturing: 'EBITDA_MULTIPLE',
  education_media: 'REVENUE_MULTIPLE',
  realestate: 'NOI_CAP_RATE',
  logistics: 'EBITDA_MULTIPLE',
  finance: 'NAV',
  energy: 'DCF',
  utilities: 'DCF',
  tech: 'ARR_MULTIPLE',
  healthcare: 'EBITDA_MULTIPLE',
  aerospace: 'DCF',
  frontier_biotech: 'RISK_ADJUSTED_PIPELINE',
};

const BUSINESS_VALUATION_METHOD_OVERRIDES: Readonly<Record<string, ValuationMethodV2>> = {
  agri_plantation: 'EBITDA_MULTIPLE',
  food_factory: 'EBITDA_MULTIPLE',
  food_manufacturing: 'EBITDA_MULTIPLE',
  bakery: 'SDE_MULTIPLE',
  freight_forwarder: 'EBITDA_MULTIPLE',
  warehouse: 'NOI_CAP_RATE',
  global_marketplace: 'REVENUE_MULTIPLE',
  vertical_marketplace: 'REVENUE_MULTIPLE',
  global_financial_corp: 'EBITDA_MULTIPLE',
  asset_management: 'EBITDA_MULTIPLE',
  investment_management: 'EBITDA_MULTIPLE',
  pension_fund: 'NAV',
  insurance: 'NAV',
  insurance_agent: 'SDE_MULTIPLE',
  insurance_broker: 'EBITDA_MULTIPLE',
  construction_contractor: 'EBITDA_MULTIPLE',
  property_brokerage: 'EBITDA_MULTIPLE',
  biotechnology: 'RISK_ADJUSTED_PIPELINE',
  advanced_research_center: 'RISK_ADJUSTED_PIPELINE',
};

const METHOD_DEFAULT_METRIC: Readonly<Record<ValuationMethodV2, ValuationMetricBasis>> = {
  SDE_MULTIPLE: 'SDE',
  EBITDA_MULTIPLE: 'EBITDA',
  REVENUE_MULTIPLE: 'REVENUE',
  ARR_MULTIPLE: 'ARR',
  NOI_CAP_RATE: 'NOI',
  DCF: 'FCFF_DCF',
  NAV: 'REGULATORY_NAV',
  REPLACEMENT_COST: 'REPLACEMENT_COST',
  RISK_ADJUSTED_PIPELINE: 'RISK_ADJUSTED_NPV',
};

const METHOD_DEFAULT_MULTIPLES: Readonly<Record<ValuationMethodV2, number>> = {
  SDE_MULTIPLE: 3.0,
  EBITDA_MULTIPLE: 6.5,
  REVENUE_MULTIPLE: 2.5,
  ARR_MULTIPLE: 5.5,
  NOI_CAP_RATE: 1, // uses capRatePct
  DCF: 1,
  NAV: 1.0,
  REPLACEMENT_COST: 1.0,
  RISK_ADJUSTED_PIPELINE: 1.0,
};

function safeNonNeg(n: number | undefined): number {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : 0;
}

export function resolveValuationMethodV2(businessId: string): {
  method: ValuationMethodV2;
  metric: ValuationMetricBasis;
  source: 'business_override' | 'sector_default';
} {
  const override = BUSINESS_VALUATION_METHOD_OVERRIDES[businessId];
  const biz = BUSINESS_MAP[businessId];
  const method: ValuationMethodV2 =
    override ?? (biz ? SECTOR_DEFAULT_VALUATION_METHOD[biz.sectorId] : 'EBITDA_MULTIPLE');
  const metric: ValuationMetricBasis =
    businessId === 'construction_contractor'
      ? 'PROJECT_BACKLOG_EBITDA'
      : METHOD_DEFAULT_METRIC[method];
  return { method, metric, source: override ? 'business_override' : 'sector_default' };
}

/**
 * Pure Phase 7 archetype-aware valuation calculator.
 * - Keeps enterpriseValue, equityValue, assetBookValue, replacementCost, nav, and transactionValue distinct.
 * - Never overwrites assetBookValue (historical cost basis).
 * - Blocks incompatible sector-level distortions (e.g., NOI on contractors/brokerages, EBITDA on biotech R&D).
 */
export function evaluateArchetypeValuationV2(
  input: EvaluateArchetypeValuationInput
): ArchetypeValuationSnapshotV2 {
  const { method, metric, source } = resolveValuationMethodV2(input.businessId);
  const bookValue = safeNonNeg(input.assetBookValue);
  const netDebt = Number.isFinite(input.netDebt) ? Number(input.netDebt) : 0;
  const replacementCost = safeNonNeg(input.replacementCost ?? bookValue);
  const adjustments: string[] = [];

  let enterpriseValue = 0;
  let nav = safeNonNeg(input.netAssets ?? input.regulatoryCapital);

  if (method === 'SDE_MULTIPLE') {
    const mult = input.multiple ?? METHOD_DEFAULT_MULTIPLES.SDE_MULTIPLE;
    enterpriseValue = safeNonNeg(input.sde ?? input.ebitda) * mult;
    adjustments.push(`sde_multiple_${mult}x`);
  } else if (method === 'EBITDA_MULTIPLE') {
    const mult = input.multiple ?? METHOD_DEFAULT_MULTIPLES.EBITDA_MULTIPLE;
    const base =
      input.businessId === 'construction_contractor'
        ? safeNonNeg(input.backlogProfit ?? input.ebitda)
        : safeNonNeg(input.ebitda ?? input.sde);
    enterpriseValue = base * mult;
    adjustments.push(`${metric.toLowerCase()}_${mult}x`);
  } else if (method === 'REVENUE_MULTIPLE') {
    const mult = input.multiple ?? METHOD_DEFAULT_MULTIPLES.REVENUE_MULTIPLE;
    enterpriseValue = safeNonNeg(input.revenue) * mult;
    adjustments.push(`revenue_multiple_${mult}x`);
  } else if (method === 'ARR_MULTIPLE') {
    const mult = input.multiple ?? METHOD_DEFAULT_MULTIPLES.ARR_MULTIPLE;
    enterpriseValue = safeNonNeg(input.arr ?? input.revenue) * mult;
    adjustments.push(`arr_multiple_${mult}x`);
  } else if (method === 'NOI_CAP_RATE') {
    const capRate = Math.max(0.02, Math.min(0.25, (input.capRatePct ?? 7.5) / 100));
    enterpriseValue = safeNonNeg(input.noi) / capRate;
    adjustments.push(`cap_rate_${(capRate * 100).toFixed(2)}pct`);
  } else if (method === 'DCF') {
    const discountRate = Math.max(0.03, Math.min(0.3, (input.discountRatePct ?? 9) / 100));
    const flows = input.projectedCashFlows ?? [];
    enterpriseValue = flows.reduce(
      (sum, cf, idx) => sum + (Number.isFinite(cf) ? cf : 0) / Math.pow(1 + discountRate, idx + 1),
      0
    );
    adjustments.push(`dcf_wacc_${(discountRate * 100).toFixed(2)}pct`);
  } else if (method === 'NAV') {
    const baseNav = safeNonNeg(input.netAssets) + safeNonNeg(input.regulatoryCapital);
    nav = baseNav;
    enterpriseValue = baseNav;
    adjustments.push('regulatory_nav_basis');
  } else if (method === 'RISK_ADJUSTED_PIPELINE') {
    const milestones = input.pipelineMilestones ?? [];
    enterpriseValue = milestones.reduce((sum, m) => {
      const val = safeNonNeg(m.value);
      const prob = Math.max(0, Math.min(1, Number.isFinite(m.probabilityOfSuccess) ? m.probabilityOfSuccess : 0));
      return sum + val * prob;
    }, 0);
    adjustments.push('risk_adjusted_clinical_pipeline');
  } else {
    enterpriseValue = replacementCost;
    adjustments.push('replacement_cost_basis');
  }

  const equityValue = method === 'NAV' ? nav : Math.max(0, enterpriseValue - netDebt);

  return {
    businessId: input.businessId,
    method,
    metric,
    currency: input.currency ?? 'USD',
    geography: input.geography ?? 'GLOBAL',
    period: input.period ?? '2026',
    source: source === 'business_override' ? 'archetype_override_v2' : 'sector_default_v2',
    confidence: 'SIMULATED_BASELINE',
    adjustments,
    values: {
      enterpriseValue,
      equityValue,
      assetBookValue: bookValue,
      replacementCost,
      nav,
      transactionValue: input.transactionValue !== undefined ? safeNonNeg(input.transactionValue) : null,
    },
    bookValuePreserved: true,
  };
}

export function validateArchetypeValuationCatalog(): { ok: boolean; businessCount: number; errors: string[] } {
  const errors: string[] = [];
  for (const biz of BUSINESSES) {
    const { method } = resolveValuationMethodV2(biz.id);
    if (
      (biz.id === 'construction_contractor' ||
        biz.id === 'property_brokerage' ||
        biz.id === 'global_marketplace' ||
        biz.id === 'vertical_marketplace') &&
      method === 'NOI_CAP_RATE'
    ) {
      errors.push(`${biz.id} must not use NOI_CAP_RATE`);
    }
    if (
      (biz.id === 'biotechnology' || biz.id === 'advanced_research_center') &&
      method !== 'RISK_ADJUSTED_PIPELINE'
    ) {
      errors.push(`${biz.id} must use RISK_ADJUSTED_PIPELINE, got ${method}`);
    }
    if (
      (biz.id === 'banking' || biz.id === 'insurance' || biz.id === 'pension_fund') &&
      method !== 'NAV'
    ) {
      errors.push(`${biz.id} must use NAV valuation, got ${method}`);
    }
  }
  return { ok: errors.length === 0, businessCount: BUSINESSES.length, errors };
}
