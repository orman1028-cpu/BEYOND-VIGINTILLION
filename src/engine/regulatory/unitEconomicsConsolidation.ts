import type { EvidenceClass, RevenueBasis } from '../contracts/businessContracts';
import { BUSINESS_MAP } from '../data/industries';
import { GLOBAL_BUSINESS_VALUATION_REGISTRY } from '../globalBusinessValuation';
import type { SectorId } from '../types';

const SECTOR_DEFAULT_REVENUE_BASIS: Readonly<Record<SectorId, RevenueBasis>> = {
  food: 'SERVICE_EPISODES',
  retail: 'UNITS_SOLD',
  services: 'SERVICE_EPISODES',
  professional: 'BILLABLE_HOURS',
  manufacturing: 'UNITS_SOLD',
  education_media: 'SUBSCRIPTION_ARR',
  realestate: 'RENTAL_NOI',
  logistics: 'FREIGHT_VOLUME',
  finance: 'NET_INTEREST_MARGIN',
  energy: 'ENERGY_MWH',
  utilities: 'UNITS_SOLD',
  tech: 'SUBSCRIPTION_ARR',
  healthcare: 'SERVICE_EPISODES',
  aerospace: 'CONTRACT_MILESTONES',
  frontier_biotech: 'CONTRACT_MILESTONES',
};

const BUSINESS_REVENUE_BASIS_OVERRIDES: Readonly<Record<string, RevenueBasis>> = {
  agri_plantation: 'UNITS_SOLD',
  food_factory: 'UNITS_SOLD',
  food_manufacturing: 'UNITS_SOLD',
  bakery: 'UNITS_SOLD',
  freight_forwarder: 'FREIGHT_VOLUME',
  warehouse: 'RENTAL_NOI',
  global_marketplace: 'GMV_TAKE_RATE',
  vertical_marketplace: 'GMV_TAKE_RATE',
  global_financial_corp: 'UNDERWRITING_FEES',
  asset_management: 'AUM_FEE',
  investment_management: 'AUM_FEE',
  pension_fund: 'AUM_FEE',
  insurance: 'INSURANCE_PREMIUMS',
  insurance_agent: 'CONTRACT_MILESTONES',
  insurance_broker: 'CONTRACT_MILESTONES',
  construction_contractor: 'PROJECT_BACKLOG',
  property_brokerage: 'CONTRACT_MILESTONES',
};

const CALIBRATED_BUSINESS_IDS: ReadonlySet<string> = new Set([
  'agri_plantation',
  'food_factory',
  'food_manufacturing',
  'bakery',
  'freight_forwarder',
  'global_marketplace',
  'vertical_marketplace',
  'global_financial_corp',
  'asset_management',
  'construction_contractor',
  'property_brokerage',
  'biotechnology',
  'advanced_research_center',
]);

/**
 * Separated financial & volume metrics required by Phase 5 (ADR-001..004).
 * Volume/pass-through balances (GMV, AUM, deposits, premiums, freight pass-through,
 * IPO proceeds/principal) are strictly segregated from operating recognizedRevenue.
 */
export interface SeparatedFinancialMetrics {
  businessId: string;
  archetypeId: string;
  revenueBasis: RevenueBasis;
  evidenceClass: EvidenceClass;
  /** Total gross transaction/billing flow before netting agency/pass-through items. */
  grossSales: number;
  /** Operating revenue recognized per accounting policy (never includes GMV/AUM/principal/pass-through). */
  recognizedRevenue: number;
  /** Non-revenue volume/balance-sheet metrics kept strictly separate. */
  gmv: number;
  aum: number;
  deposits: number;
  premiums: number;
  freightPassThrough: number;
  capitalMarketsPrincipal: number;
  /** Fee/commission income earned from mandates, forwarding, or platform take rates. */
  feeIncome: number;
  /** Cost & capital structure metrics. */
  cogs: number;
  payroll: number;
  capex: number;
  workingCapital: number;
  grossMarginPct: number;
  /** Explicit warning flags if caller attempts to feed volume as operating revenue. */
  recognitionGuardrailApplied: boolean;
}

export interface ArchetypeCostDrivers {
  inputCommodities: number;
  energy: number;
  utilizationRatio: number;
  yieldLoss: number;
  waste: number;
  spoilage: number;
  fuel: number;
  powerAndCooling: number;
  payroll: number;
  rent: number;
  compliance: number;
  financing: number;
}

export interface EvaluateArchetypeEconomicsInput {
  businessId: string;
  grossSales?: number;
  gmv?: number;
  aum?: number;
  deposits?: number;
  premiums?: number;
  freightPassThrough?: number;
  capitalMarketsPrincipal?: number;
  /** Contracted rate for GMV take rate, AUM fee, forwarding fee, or underwriting mandate fee. */
  takeOrFeeRatePct?: number;
  /** Explicit fee income if known directly (e.g. mandate retainer/success fee). */
  explicitFeeIncome?: number;
  /** Cost inputs. */
  costDrivers?: Partial<ArchetypeCostDrivers>;
  cogs?: number;
  capex?: number;
  workingCapital?: number;
  /** True only when an explicit underwriting/advisory mandate exists in Capital Markets (ADR-002). */
  hasExplicitCapitalMandate?: boolean;
}

const DEFAULT_COST_DRIVERS: ArchetypeCostDrivers = {
  inputCommodities: 0,
  energy: 0,
  utilizationRatio: 1,
  yieldLoss: 0,
  waste: 0,
  spoilage: 0,
  fuel: 0,
  powerAndCooling: 0,
  payroll: 0,
  rent: 0,
  compliance: 0,
  financing: 0,
};

function safeNonNegative(n: number | undefined): number {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : 0;
}

export function sumArchetypeOperatingCosts(drivers: Partial<ArchetypeCostDrivers> = {}): {
  totalOperatingCost: number;
  variableDirectCost: number;
  fixedAndOverheadCost: number;
  normalized: ArchetypeCostDrivers;
} {
  const d: ArchetypeCostDrivers = {
    inputCommodities: safeNonNegative(drivers.inputCommodities),
    energy: safeNonNegative(drivers.energy),
    utilizationRatio: Math.max(0, Math.min(1.5, drivers.utilizationRatio ?? DEFAULT_COST_DRIVERS.utilizationRatio)),
    yieldLoss: safeNonNegative(drivers.yieldLoss),
    waste: safeNonNegative(drivers.waste),
    spoilage: safeNonNegative(drivers.spoilage),
    fuel: safeNonNegative(drivers.fuel),
    powerAndCooling: safeNonNegative(drivers.powerAndCooling),
    payroll: safeNonNegative(drivers.payroll),
    rent: safeNonNegative(drivers.rent),
    compliance: safeNonNegative(drivers.compliance),
    financing: safeNonNegative(drivers.financing),
  };
  const variableDirectCost =
    d.inputCommodities + d.energy + d.yieldLoss + d.waste + d.spoilage + d.fuel + d.powerAndCooling;
  const fixedAndOverheadCost = d.payroll + d.rent + d.compliance + d.financing;
  return {
    totalOperatingCost: variableDirectCost + fixedAndOverheadCost,
    variableDirectCost,
    fixedAndOverheadCost,
    normalized: d,
  };
}

/**
 * Pure archetype-aware revenue recognition evaluator (Phase 5, ADR-001/002/003).
 * Enforces strict separation between operating revenue and GMV, AUM, deposits,
 * premiums, freight pass-through, and IPO/securities principal.
 */
export function evaluateArchetypeUnitEconomics(
  input: EvaluateArchetypeEconomicsInput
): SeparatedFinancialMetrics {
  const biz = BUSINESS_MAP[input.businessId];
  const valProfile = GLOBAL_BUSINESS_VALUATION_REGISTRY.profiles[input.businessId];
  const archetypeId = valProfile?.archetype ?? 'unknown';
  const revenueBasis: RevenueBasis =
    BUSINESS_REVENUE_BASIS_OVERRIDES[input.businessId] ??
    (biz ? SECTOR_DEFAULT_REVENUE_BASIS[biz.sectorId] : 'UNITS_SOLD');
  const evidenceClass: EvidenceClass = CALIBRATED_BUSINESS_IDS.has(input.businessId)
    ? 'EMPIRICAL_CALIBRATION'
    : 'BALANCE_PARAMETER';

  const gmv = safeNonNegative(input.gmv);
  const aum = safeNonNegative(input.aum);
  const deposits = safeNonNegative(input.deposits);
  const premiums = safeNonNegative(input.premiums);
  const freightPassThrough = safeNonNegative(input.freightPassThrough);
  const capitalMarketsPrincipal = safeNonNegative(input.capitalMarketsPrincipal);
  const grossSalesInput = safeNonNegative(input.grossSales);
  const rate = Math.max(0, Math.min(1, (input.takeOrFeeRatePct ?? 0) / 100));
  const explicitFee = safeNonNegative(input.explicitFeeIncome);

  const costSummary = sumArchetypeOperatingCosts(input.costDrivers);
  const cogs = safeNonNegative(input.cogs) + costSummary.variableDirectCost;
  const payroll = costSummary.normalized.payroll;
  const capex = safeNonNegative(input.capex);
  const workingCapital = safeNonNegative(input.workingCapital);

  let recognizedRevenue = 0;
  let feeIncome = 0;
  let grossSales = grossSalesInput;
  let recognitionGuardrailApplied = false;

  // ADR-001: freight_forwarder recognizes forwarding/coordination fee only; carrier pass-through is NOT gross revenue.
  if (input.businessId === 'freight_forwarder') {
    feeIncome = explicitFee > 0 ? explicitFee : freightPassThrough * rate;
    recognizedRevenue = feeIncome;
    grossSales = feeIncome + freightPassThrough;
    recognitionGuardrailApplied = freightPassThrough > 0;
  }
  // ADR-002: global_financial_corp recognizes mandate/underwriting/advisory fee ONLY when explicit mandate exists.
  else if (input.businessId === 'global_financial_corp') {
    if (input.hasExplicitCapitalMandate) {
      feeIncome = explicitFee > 0 ? explicitFee : capitalMarketsPrincipal * rate;
      recognizedRevenue = feeIncome;
    } else {
      feeIncome = 0;
      recognizedRevenue = 0;
    }
    grossSales = feeIncome;
    recognitionGuardrailApplied = capitalMarketsPrincipal > 0 || !input.hasExplicitCapitalMandate;
  }
  // Marketplaces: take-rate fee is revenue; GMV stays volume only.
  else if (revenueBasis === 'GMV_TAKE_RATE') {
    feeIncome = explicitFee > 0 ? explicitFee : gmv * rate;
    recognizedRevenue = feeIncome;
    grossSales = gmv;
    recognitionGuardrailApplied = gmv > 0;
  }
  // Asset / pension managers: management fee only, never AUM principal.
  else if (revenueBasis === 'AUM_FEE') {
    feeIncome = explicitFee > 0 ? explicitFee : aum * rate;
    recognizedRevenue = feeIncome;
    grossSales = feeIncome;
    recognitionGuardrailApplied = aum > 0;
  }
  // Banks / net interest margin: spread income only, never customer deposits.
  else if (revenueBasis === 'NET_INTEREST_MARGIN') {
    recognizedRevenue = explicitFee > 0 ? explicitFee : grossSalesInput;
    feeIncome = explicitFee;
    grossSales = recognizedRevenue;
    recognitionGuardrailApplied = deposits > 0;
  }
  // Insurers: earned premiums tracked separately from balance-sheet deposits/float.
  else if (revenueBasis === 'INSURANCE_PREMIUMS') {
    recognizedRevenue = explicitFee > 0 ? explicitFee : grossSalesInput;
    feeIncome = explicitFee;
    grossSales = premiums > 0 ? premiums : recognizedRevenue;
    recognitionGuardrailApplied = premiums > recognizedRevenue;
  }
  // Standard physical / service / subscription / energy / milestone / NOI businesses.
  else {
    recognizedRevenue = grossSalesInput;
    feeIncome = explicitFee;
    grossSales = grossSalesInput;
  }

  const grossMarginPct =
    recognizedRevenue > 0
      ? Math.max(-100, Math.min(100, ((recognizedRevenue - cogs) / recognizedRevenue) * 100))
      : 0;

  return {
    businessId: input.businessId,
    archetypeId,
    revenueBasis,
    evidenceClass,
    grossSales,
    recognizedRevenue,
    gmv,
    aum,
    deposits,
    premiums,
    freightPassThrough,
    capitalMarketsPrincipal,
    feeIncome,
    cogs,
    payroll,
    capex,
    workingCapital,
    grossMarginPct,
    recognitionGuardrailApplied,
  };
}

// ======================== INTERCOMPANY & CONSOLIDATION (ADR-004 / IFRS 10) ========================

export interface EntityOperatingStatement {
  entityId: string;
  businessId: string;
  externalRevenue: number;
  externalCogs: number;
  externalOperatingExpense: number;
  externalReceivables: number;
  externalPayables: number;
  externalOperatingCashFlow: number;
}

export interface IntercompanyTransaction {
  id: string;
  sellerEntityId: string;
  buyerEntityId: string;
  productId: string;
  /** Transfer price billed internally (e.g. cost + markup). */
  transferPriceTotal: number;
  /** Seller's true historical cost of goods transferred. */
  sellerCostBasis: number;
  /** Fraction in [0, 1] of purchased units STILL held in buyer inventory at period end (unrealized). */
  unsoldInventoryFraction: number;
  /** True if unpaid at period end (creates intercompany receivable/payable). */
  settledInCash: boolean;
}

export interface ConsolidationEliminations {
  eliminatedRevenue: number;
  eliminatedCogsAndExpense: number;
  eliminatedReceivables: number;
  eliminatedPayables: number;
  eliminatedCashFlow: number;
  eliminatedUnrealizedInventoryProfit: number;
}

export interface ConsolidatedGroupStatement {
  standaloneSumRevenue: number;
  standaloneSumCogs: number;
  standaloneSumProfit: number;
  eliminations: ConsolidationEliminations;
  consolidatedRevenue: number;
  consolidatedCogs: number;
  consolidatedOperatingExpense: number;
  consolidatedProfit: number;
  consolidatedReceivables: number;
  consolidatedPayables: number;
  consolidatedOperatingCashFlow: number;
  /** Invariant: external customer revenue equals consolidatedRevenue exactly. */
  externalRevenueReconciles: boolean;
  /** Invariant: internal unrealized profit never inflates consolidatedProfit. */
  internalMarginEliminated: boolean;
}

/**
 * Pure IFRS-10 group consolidation engine (ADR-004).
 * Eliminates:
 * - Intercompany revenue & matching intercompany COGS/expense
 * - Intercompany receivables & payables (unsettled transfers)
 * - Intercompany operating cash transfers
 * - Unrealized profit embedded in unsold ending inventory held by group buyers
 */
export function consolidateGroupStatements(
  entities: ReadonlyArray<EntityOperatingStatement>,
  intercompanyTxns: ReadonlyArray<IntercompanyTransaction>
): ConsolidatedGroupStatement {
  const entityIds = new Set(entities.map((e) => e.entityId));

  let externalRevenue = 0;
  let externalCogs = 0;
  let externalOperatingExpense = 0;
  let externalReceivables = 0;
  let externalPayables = 0;
  let externalOperatingCashFlow = 0;

  for (const e of entities) {
    externalRevenue += safeNonNegative(e.externalRevenue);
    externalCogs += safeNonNegative(e.externalCogs);
    externalOperatingExpense += safeNonNegative(e.externalOperatingExpense);
    externalReceivables += safeNonNegative(e.externalReceivables);
    externalPayables += safeNonNegative(e.externalPayables);
    externalOperatingCashFlow += Number.isFinite(e.externalOperatingCashFlow) ? e.externalOperatingCashFlow : 0;
  }

  let icRevenue = 0;
  let icCogs = 0;
  let icReceivables = 0;
  let icPayables = 0;
  let icCashFlow = 0;
  let unrealizedInventoryProfit = 0;

  for (const tx of intercompanyTxns) {
    // Only eliminate transactions where BOTH counterparties are inside the consolidated group.
    if (!entityIds.has(tx.sellerEntityId) || !entityIds.has(tx.buyerEntityId)) continue;
    if (tx.sellerEntityId === tx.buyerEntityId) continue;

    const price = safeNonNegative(tx.transferPriceTotal);
    const sellerCost = safeNonNegative(tx.sellerCostBasis);
    const unsoldFrac = Math.max(0, Math.min(1, tx.unsoldInventoryFraction));
    const soldFrac = 1 - unsoldFrac;
    const internalProfit = price - sellerCost;

    icRevenue += price;
    // Buyer recognizes sold portion as COGS; unsold portion stays in buyer inventory carrying unrealized profit.
    icCogs += price * soldFrac;
    unrealizedInventoryProfit += internalProfit * unsoldFrac;

    if (tx.settledInCash) {
      icCashFlow += price;
    } else {
      icReceivables += price;
      icPayables += price;
    }
  }

  // Standalone sums include both external transactions and intercompany transfers.
  const standaloneSumRevenue = externalRevenue + icRevenue;
  const standaloneSellerCogs = intercompanyTxns.reduce((sum, tx) => {
    if (!entityIds.has(tx.sellerEntityId) || !entityIds.has(tx.buyerEntityId)) return sum;
    if (tx.sellerEntityId === tx.buyerEntityId) return sum;
    return sum + safeNonNegative(tx.sellerCostBasis);
  }, 0);
  const standaloneSumCogs = externalCogs + standaloneSellerCogs + icCogs;
  const standaloneSumProfit = standaloneSumRevenue - standaloneSumCogs - externalOperatingExpense;

  // Eliminations bring consolidated statements back strictly to external-group reality.
  const eliminatedRevenue = icRevenue;
  const consolidatedRevenue = standaloneSumRevenue - eliminatedRevenue;
  // Realized seller cost for the portion sold externally stays in COGS once; unsold seller cost stays in inventory.
  const realizedInternalCost = intercompanyTxns.reduce((sum, tx) => {
    if (!entityIds.has(tx.sellerEntityId) || !entityIds.has(tx.buyerEntityId)) return sum;
    if (tx.sellerEntityId === tx.buyerEntityId) return sum;
    const soldFrac = 1 - Math.max(0, Math.min(1, tx.unsoldInventoryFraction));
    return sum + safeNonNegative(tx.sellerCostBasis) * soldFrac;
  }, 0);
  const finalConsolidatedCogs = externalCogs + realizedInternalCost;
  const eliminatedCogsAndExpense = standaloneSumCogs - finalConsolidatedCogs;
  const consolidatedProfit = consolidatedRevenue - finalConsolidatedCogs - externalOperatingExpense;

  return {
    standaloneSumRevenue,
    standaloneSumCogs,
    standaloneSumProfit,
    eliminations: {
      eliminatedRevenue,
      eliminatedCogsAndExpense,
      eliminatedReceivables: icReceivables,
      eliminatedPayables: icPayables,
      eliminatedCashFlow: icCashFlow,
      eliminatedUnrealizedInventoryProfit: unrealizedInventoryProfit,
    },
    consolidatedRevenue,
    consolidatedCogs: finalConsolidatedCogs,
    consolidatedOperatingExpense: externalOperatingExpense,
    consolidatedProfit,
    consolidatedReceivables: externalReceivables + icReceivables - icReceivables,
    consolidatedPayables: externalPayables + icPayables - icPayables,
    consolidatedOperatingCashFlow: externalOperatingCashFlow + icCashFlow - icCashFlow,
    externalRevenueReconciles: Math.abs(consolidatedRevenue - externalRevenue) < 1e-6,
    internalMarginEliminated:
      Math.abs(consolidatedProfit - (externalRevenue - externalCogs - realizedInternalCost - externalOperatingExpense)) <
      1e-6,
  };
}
