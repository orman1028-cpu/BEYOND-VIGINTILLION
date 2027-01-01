import {
  cmp,
  deserializeBN,
  eq,
  gt,
  gte,
  mulScalar,
  formatBN,
  sub,
  fromNumber,
  isValidBN,
  serializeBN,
  toNumberClamped,
  ZERO,
  type BigNum,
} from './bigNum';
import {
  getPersonalAccountAvailableBalance,
  getPersonalFundsBalance,
  postPersonalDebit,
  PERSONAL_FUNDS_ACCOUNT,
  PLAYER_CASH_ON_HAND_ACCOUNT,
  type PersonalFinanceState,
} from './finance/core';
import { resolvePrimaryReceivingAccountCode } from './finance/banking';
import { BUSINESS_MAP, SECTORS } from './data/industries';
import { getOrganizationRole, getOrganizationRoles, isExecutiveDeployed, normalizePlayerProfile, updatePlayerProfile } from './organization';
import { JOB_ROLES, getBusinessWorkforceMetrics } from './workforce';
import { RESEARCH_NODE_MAP } from './data/research';
import { advanceResearch, getResearchOperatingCostPerSec, getResearchPointsPerSecond } from './research';
import { postSimpleJournal } from './regulatory/accounting';
import { computeEconomy } from './economy';
import { computeEssentialServicesMetrics } from './essentialServices';
import { getEnterprise, investWorkforceTraining, sourceWorkforceCandidates, WORKFORCE_TRAINING_PROGRAMS } from './workforceEnterprise';
import { createInitialParallelOperationsState, reconcileAutonomousCorporateRevenue } from './parallelOperations';
import { getShopOfferPriceUsd, SHOP_PRICING_POLICY_VERSION } from './shopPricingEngine';
export { getCorporateRevenueEnginePriceUsd, getCorporateRevenueEngineIndicativePrice, getShopOfferPriceUsd, SHOP_PRICING_POLICY_VERSION } from './shopPricingEngine';
import { buildChronoSettlementFromDelta, previewChronoBoost, recordChronoSettlement } from './chronoBoost';
import type {
  ChronoSettlementRecord,
  GameState,
  NavTab,
  ShopInventoryEntry,
  ShopPurchaseReceipt,
  ShopReportSnapshot,
  ShopState,
  ShopTargetReference,
  ShopTargetType,
  ShopServiceRecord,
  ShopEntitlementGrant,
  SectorId,
  WorkforceTrainingProgramId,
} from './types';

export const SHOP_CATALOGUE_VERSION = '1.5.0';
export const SHOP_STATE_VERSION = 2 as const;
export const MAX_SHOP_INVENTORY_ITEMS = 5_000;
export const MAX_SHOP_RECEIPTS = 5_000;

export interface ShopContext {
  categoryId?: string;
  productId?: string;
  offerId?: string;
  targetType?: 'PLAYER' | 'COMPANY' | 'BUSINESS' | 'ROLE' | 'WORKFORCE_ROLE' | 'PROJECT' | 'SECTOR';
  targetId?: string;
  returnTo?: NavTab;
}

export interface ShopCategoryDefinition {
  id: string;
  name: string;
  description: string;
}

export type ShopReportKind =
  | 'portfolio'
  | 'executive'
  | 'workforce'
  | 'governance'
  | 'research'
  | 'operations'
  | 'resilience'
  | 'candidate_dossier'
  | 'sector';

export type ShopPayerPolicy = 'ANY_PERSONAL_ACCOUNT' | 'PERSONAL_SAVINGS';

export interface ShopProductDefinition {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  kind: 'report' | 'personal_asset' | 'service' | 'entitlement';
  releaseStatus?: 'AVAILABLE' | 'PREVIEW';
  payerPolicy?: ShopPayerPolicy;
  entitlement?: Omit<ShopEntitlementGrant, 'grantedAtWorldSeconds'>;
  featureHighlights?: readonly string[];
  reportKind?: ShopReportKind;
  effectId: string;
  targetPolicy?: 'role' | 'sector' | 'owned_sector' | 'business' | 'project' | 'company' | 'workforce_role';
  trainingProgramId?: WorkforceTrainingProgramId;
  cosmeticId?: string;
}

export interface ShopOfferDefinition {
  id: string;
  productId: string;
  featured: boolean;
  recommendation: string;
}

export interface ShopTargetOption {
  id: string;
  label: string;
}

export interface ShopPaymentAccount {
  accountCode: string;
  label: string;
  availableBalance: BigNum;
  isPrimary: boolean;
}

export interface ShopQuote {
  offerId: string;
  productId: string;
  accountCode: string;
  amount: BigNum;
  availableBalance: BigNum;
  remainingBalance: BigNum;
  currency: 'USD';
  catalogueVersion: string;
  pricingPolicyVersion: string;
  companyCost?: BigNum;
}

export type ShopQuoteResult =
  | { ok: true; quote: ShopQuote }
  | { ok: false; message: string; requiredAmount?: BigNum; availableBalance?: BigNum };

export interface ShopPurchaseResult {
  ok: boolean;
  duplicate: boolean;
  state: GameState;
  message: string;
  receipt?: ShopPurchaseReceipt;
  amount?: BigNum;
}

export const SHOP_CATEGORIES: readonly ShopCategoryDefinition[] = [
  { id: 'talent_acquisition', name: 'Talent & Workforce', description: 'Candidate readiness, staffing and people intelligence.' },
  { id: 'time_acceleration', name: 'Time & Acceleration', description: 'Bounded simulation-time conveniences.' },
  { id: 'automation_ai', name: 'Automation & AI', description: 'Governance visibility and incremental capability tools.' },
  { id: 'intelligence_strategy', name: 'Intelligence & Strategy', description: 'Portfolio, research and market intelligence.' },
  { id: 'training_productivity', name: 'Training & Productivity', description: 'Workforce development and performance support.' },
  { id: 'protection_resilience', name: 'Protection & Resilience', description: 'Operational continuity and risk visibility.' },
  { id: 'founder_assets', name: 'Founder Assets', description: 'Personal collectibles and founder legacy items.' },
  { id: 'corporate_capabilities', name: 'Corporate Capability Modules', description: 'Permanent player-owned capabilities for advanced corporate operations.' },
];

export const SHOP_PRODUCTS: readonly ShopProductDefinition[] = [
  {
    id: 'executive-readiness-brief',
    categoryId: 'talent_acquisition',
    name: 'Executive Readiness Brief',
    description: 'A point-in-time overview of appointed executives, deployment readiness and available candidates.',
    kind: 'report',
    reportKind: 'executive',
    effectId: 'report.executive_readiness',
  },
  {
    id: 'workforce-operations-brief',
    categoryId: 'talent_acquisition',
    name: 'Workforce Operations Brief',
    description: 'A snapshot of assigned workforce, open requisitions and active development programs.',
    kind: 'report',
    reportKind: 'workforce',
    effectId: 'report.workforce_operations',
  },
  {
    id: 'governance-activity-brief',
    categoryId: 'automation_ai',
    name: 'Governance Activity Brief',
    description: 'A review of autonomous, assisted and manual executive activity recorded by the governance engine.',
    kind: 'report',
    reportKind: 'governance',
    effectId: 'report.governance_activity',
  },
  {
    id: 'portfolio-intelligence-report',
    categoryId: 'intelligence_strategy',
    name: 'Founder Portfolio Intelligence',
    description: 'A saved snapshot of business ownership, operating scale, treasury and research progress.',
    kind: 'report',
    reportKind: 'portfolio',
    effectId: 'report.portfolio_intelligence',
  },
  {
    id: 'research-progress-brief',
    categoryId: 'intelligence_strategy',
    name: 'Research Progress Brief',
    description: 'A saved overview of completed research, current project and research facility capacity.',
    kind: 'report',
    reportKind: 'research',
    effectId: 'report.research_progress',
  },
  {
    id: 'operations-resilience-report',
    categoryId: 'protection_resilience',
    name: 'Operations Resilience Review',
    description: 'A snapshot of operating scale, workforce coverage and automation readiness.',
    kind: 'report',
    reportKind: 'resilience',
    effectId: 'report.operations_resilience',
  },
  {
    id: 'executive-candidate-dossier',
    categoryId: 'talent_acquisition',
    name: 'Executive Candidate Dossier',
    description: 'A saved assessment of candidates already present in the selected executive role shortlist. It does not generate or duplicate candidates.',
    kind: 'report',
    reportKind: 'candidate_dossier',
    effectId: 'executive.search_intelligence',
    targetPolicy: 'role',
  },
  {
    id: 'sector-outlook-report',
    categoryId: 'intelligence_strategy',
    name: 'Sector Outlook Report',
    description: 'A point-in-time sector analysis derived from the canonical economic engine.',
    kind: 'report',
    reportKind: 'sector',
    effectId: 'strategy.market_report',
    targetPolicy: 'sector',
  },
  {
    id: 'workforce-skill-program',
    categoryId: 'training_productivity',
    name: 'Workforce Development Program',
    description: 'Activates the existing Corporate Academy training program. The personal Shop fee and separate company training investment are both disclosed before confirmation.',
    kind: 'service',
    effectId: 'training.program',
    targetPolicy: 'business',
    trainingProgramId: 'corporate_academy',
  },
  {
    id: 'resilience-protocol',
    categoryId: 'protection_resilience',
    name: 'Operational Resilience Protocol',
    description: 'A three-day simulation-time service that adds up to five percentage points to the selected sector continuity while an infrastructure coverage gap remains.',
    kind: 'service',
    effectId: 'protection.resilience_protocol',
    targetPolicy: 'owned_sector',
  },
    {
    id: 'chrono-boost',
    categoryId: 'time_acceleration',
    name: 'Chrono Boost',
    description: 'A one-use 60-second simulation advance processed in normal two-second engine ticks. All revenue, expenses, payroll, supply-chain, market, interest, research and governance effects still run.',
    kind: 'service',
    effectId: 'time.chrono_advance',
  },
  {
    id: 'research-acceleration',
    categoryId: 'intelligence_strategy',
    name: 'R&D Acceleration',
    description: 'A one-use 15-minute lab-work voucher for the currently active project. Requires funded facilities and functioning utilities; it does not start a project or skip research prerequisites or materials.',
    kind: 'service',
    effectId: 'research.acceleration',
    targetPolicy: 'project',
  },
  {
    id: 'automation-capacity-license',
    categoryId: 'automation_ai',
    name: 'Automation Capacity License',
    description: 'A seven-day service license that increases eligible executive review cadence from six to three simulation hours. Existing deployment, autonomy, authority, budget and governance checks remain in force.',
    kind: 'service',
    effectId: 'automation.capacity_license',
    targetPolicy: 'company',
  },
  {
    id: 'workforce-scout-service',
    categoryId: 'talent_acquisition',
    name: 'Workforce Scout Service',
    description: 'Sources up to five additional candidates for an owned business role with an approved vacancy. Candidates enter the existing Workforce pipeline; assessment, offer, onboarding, payroll and hiring checks remain unchanged.',
    kind: 'service',
    effectId: 'workforce.scout_service',
    targetPolicy: 'workforce_role',
  },
  {
    id: 'founder-signature-asset',
    categoryId: 'founder_assets',
    name: 'Founder Signature Asset',
    description: 'A permanent personal collectible recorded in the founder inventory. It does not alter company valuation or output.',
    kind: 'personal_asset',
    effectId: 'founder.personal_collectible',
    cosmeticId: 'signature_crest',
  },
  {
    id: 'corporate-revenue-economics-engine',
    categoryId: 'corporate_capabilities',
    name: 'Corporate Revenue & Economics Engine',
    description: 'Complete Edition (100% Integrated): single permanent license unlocking all 16 revenue source groups (6 main economic + 10 special sector modules including Restaurant & Entertainment/Gaming), autonomous portfolio activation, 4-bucket accounting separation, and offline-first execution.',
    kind: 'entitlement',
    releaseStatus: 'AVAILABLE',
    payerPolicy: 'PERSONAL_SAVINGS',
    effectId: 'corporate.revenue_engine',
    entitlement: {
      effectId: 'corporate.revenue_engine',
      productVersion: 1,
      scope: 'PLAYER',
      license: 'PERMANENT',
    },
    featureHighlights: [
      '16 Integrated Groups: 6 Main Economic + 10 Special Sector Modules in 1 license',
      'Includes Restaurant (6 streams) & Entertainment/Gaming (8 streams) modules',
      'Zero extra DLCs, zero per-group fees, zero manual activation required',
      'Autonomous scan: evaluates economics, capital, capacity & regulation',
      '4-bucket accounting: Operating Rev, Non-Operating Rev, OpEx & Financial Exp',
      'Full offline-first parity & continuous portfolio optimization',
    ],
  },
];

export const SHOP_OFFERS: readonly ShopOfferDefinition[] = [
  { id: 'offer-executive-readiness-brief', productId: 'executive-readiness-brief', featured: true, recommendation: 'Useful before reviewing or appointing executive candidates.' },
  { id: 'offer-workforce-operations-brief', productId: 'workforce-operations-brief', featured: false, recommendation: 'Useful when reviewing staffing coverage and open requisitions.' },
  { id: 'offer-governance-activity-brief', productId: 'governance-activity-brief', featured: false, recommendation: 'Useful for reviewing delegated executive activity.' },
  { id: 'offer-portfolio-intelligence-report', productId: 'portfolio-intelligence-report', featured: true, recommendation: 'A consolidated snapshot of the current portfolio.' },
  { id: 'offer-research-progress-brief', productId: 'research-progress-brief', featured: false, recommendation: 'Useful for reviewing the current R&D portfolio.' },
  { id: 'offer-operations-resilience-report', productId: 'operations-resilience-report', featured: false, recommendation: 'Useful for reviewing operating and workforce readiness.' },
  { id: 'offer-executive-candidate-dossier', productId: 'executive-candidate-dossier', featured: true, recommendation: 'Inspect the existing candidate pool before an executive appointment.' },
  { id: 'offer-sector-outlook-report', productId: 'sector-outlook-report', featured: true, recommendation: 'Review sector operating performance from the simulation engine.' },
  { id: 'offer-workforce-skill-program', productId: 'workforce-skill-program', featured: false, recommendation: 'A personal coordination fee; the selected company separately funds the canonical training investment.' },
  { id: 'offer-resilience-protocol', productId: 'resilience-protocol', featured: false, recommendation: 'A bounded temporary continuity uplift for an owned sector with an active infrastructure coverage gap.' },
  { id: 'offer-founder-signature-asset', productId: 'founder-signature-asset', featured: true, recommendation: 'A personal cosmetic collectible with no company-stat multiplier.' },
  { id: 'offer-chrono-boost', productId: 'chrono-boost', featured: true, recommendation: 'Run a short, fully simulated interval without skipping engine costs or side effects.' },
  { id: 'offer-research-acceleration', productId: 'research-acceleration', featured: true, recommendation: 'Accelerate only the active, funded R&D project using the live research engine.' },
  { id: 'offer-automation-capacity-license', productId: 'automation-capacity-license', featured: false, recommendation: 'Temporarily double eligible executive review cadence without changing governance authority.' },
  { id: 'offer-workforce-scout-service', productId: 'workforce-scout-service', featured: false, recommendation: 'Add five sourced candidates to an existing approved role vacancy.' },
  { id: 'offer-corporate-revenue-economics-engine', productId: 'corporate-revenue-economics-engine', featured: true, recommendation: 'One permanent license: unlocks all 16 revenue groups & autonomous portfolio engine with zero extra fees.' },
];;

const productById = new Map(SHOP_PRODUCTS.map((product) => [product.id, product]));
const offerById = new Map(SHOP_OFFERS.map((offer) => [offer.id, offer]));

export function createInitialShopState(): ShopState {
  return {
    version: SHOP_STATE_VERSION,
    nextPurchaseSequence: 1,
    inventory: [],
    receipts: [],
    favoriteOfferIds: [],
  };
}

export function getShopProduct(productId: string): ShopProductDefinition | undefined {
  return productById.get(productId);
}

export function getShopPreviewProducts(): ShopProductDefinition[] {
  return SHOP_PRODUCTS.filter((product) => product.releaseStatus === 'PREVIEW');
}

export const CORPORATE_REVENUE_ENGINE_PRODUCT_ID = 'corporate-revenue-economics-engine';
export const CORPORATE_REVENUE_ENGINE_EFFECT_ID = 'corporate.revenue_engine';

export type CorporateRevenueEngineCapability =
  | 'parallel_business_operations'
  | 'supplementary_revenue_streams'
  | 'concurrent_business_development'
  | 'autonomous_operations_scheduling'
  | 'revenue_portfolio_management'
  | 'economic_coupling'
  | 'revenue_optimization';

export function hasShopEntitlement(state: GameState, productId: string): boolean {
  const product = getShopProduct(productId);
  if (!product?.entitlement) return false;
  return (state.shop?.inventory ?? []).some((item) =>
    item.kind === 'entitlement' &&
    item.status === 'OWNED' &&
    item.productId === product.id &&
    item.entitlement?.effectId === product.entitlement?.effectId &&
    item.entitlement?.productVersion === product.entitlement?.productVersion &&
    item.entitlement?.scope === 'PLAYER' &&
    item.entitlement?.license === 'PERMANENT'
  );
}

export function hasCorporateRevenueEngine(state: GameState): boolean {
  return hasShopEntitlement(state, CORPORATE_REVENUE_ENGINE_PRODUCT_ID);
}

export function hasCorporateRevenueEngineCapability(
  state: GameState,
  _capability: CorporateRevenueEngineCapability
): boolean {
  return hasCorporateRevenueEngine(state);
}

export function requireParallelBusinessOperations(
  state: GameState
): { ok: true } | { ok: false; code: 'PREMIUM_MODULE_REQUIRED'; productId: string; message: string } {
  if (hasCorporateRevenueEngine(state)) return { ok: true };
  return {
    ok: false,
    code: 'PREMIUM_MODULE_REQUIRED',
    productId: CORPORATE_REVENUE_ENGINE_PRODUCT_ID,
    message: 'Parallel Business Operations requires the permanent Corporate Revenue & Economics Engine module from Shop. Payment must use Personal Savings.',
  };
}

export function getShopOffer(offerId: string): ShopOfferDefinition | undefined {
  return offerById.get(offerId);
}

export function getShopPaymentAccounts(state: GameState, payerPolicy: ShopPayerPolicy = 'ANY_PERSONAL_ACCOUNT'): ShopPaymentAccount[] {
  const finance = state.personalFinance;
  if (!finance) return [];

  const primaryCode = resolvePrimaryReceivingAccountCode(state.banking);
  const accounts: ShopPaymentAccount[] = [];
  const seen = new Set<string>();

  const addAccount = (accountCode: string, label: string) => {
    if (seen.has(accountCode)) return;
    seen.add(accountCode);
    accounts.push({
      accountCode,
      label,
      availableBalance: getPersonalAccountAvailableBalance(finance, accountCode),
      isPrimary: accountCode === primaryCode,
    });
  };

  for (const account of state.banking?.accounts ?? []) {
    if (account.status === 'ACTIVE') {
      addAccount(account.ledgerAccountCode, account.institutionNameSnapshot + ' · ' + account.productNameSnapshot);
    }
  }

  const personalFundsBalance = getPersonalAccountAvailableBalance(finance, PERSONAL_FUNDS_ACCOUNT);
  if (cmp(personalFundsBalance, ZERO) > 0 || accounts.length === 0) {
    addAccount(PERSONAL_FUNDS_ACCOUNT, 'Personal Funds Wallet');
  }

  const cashBalance = getPersonalAccountAvailableBalance(finance, PLAYER_CASH_ON_HAND_ACCOUNT);
  if (payerPolicy === 'ANY_PERSONAL_ACCOUNT' && cmp(cashBalance, ZERO) > 0) {
    addAccount(PLAYER_CASH_ON_HAND_ACCOUNT, 'Cash on Hand');
  }

  accounts.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  return accounts;
}

export function getDefaultShopPaymentAccountCode(state: GameState, payerPolicy: ShopPayerPolicy = 'ANY_PERSONAL_ACCOUNT'): string | null {
  const accounts = getShopPaymentAccounts(state, payerPolicy);
  return accounts.find((account) => account.isPrimary)?.accountCode ?? accounts[0]?.accountCode ?? null;
}

export function getShopTargetOptions(state: GameState, product: ShopProductDefinition): ShopTargetOption[] {
  switch (product.targetPolicy) {
    case 'role':
      return getOrganizationRoles()
        .filter((role) => (state.organization?.candidatePool ?? []).some((candidate) => candidate.roleId === role.id))
        .map((role) => ({ id: role.id, label: role.title }));
    case 'sector':
      return SECTORS.map((sector) => ({ id: sector.id, label: sector.name }));
    case 'owned_sector': {
      if (!state.essentialServices?.enabled) return [];
      const metrics = computeEssentialServicesMetrics(state);
      return SECTORS.filter((sector) =>
        Object.entries(state.businesses).some(([businessId, business]) =>
          business.owned > 0 && BUSINESS_MAP[businessId]?.sectorId === sector.id
        ) && (metrics.businessContinuity[sector.id] ?? 1) < 1
      ).map((sector) => ({ id: sector.id, label: sector.name }));
    }
    case 'business':
      return Object.entries(state.businesses)
        .filter(([businessId, business]) => business.owned > 0 && Boolean(BUSINESS_MAP[businessId]))
        .map(([businessId]) => ({ id: businessId, label: BUSINESS_MAP[businessId].name }));
    case 'project': {
      const active = state.research.activeResearch;
      if (!active || !RESEARCH_NODE_MAP[active.nodeId] ||
          !gt(getResearchPointsPerSecond(state, computeEconomy(state)), ZERO)) return [];
      return [{ id: active.nodeId, label: RESEARCH_NODE_MAP[active.nodeId].name }];
    }
    case 'company': {
      const organization = state.organization;
      if (!organization?.governance.autonomyEnabled ||
          !organization.appointments.some((appointment) =>
            isExecutiveDeployed(appointment) && appointment.autonomy !== 'manual'
          )) return [];
      return [{ id: 'player-parent-entity', label: 'Corporate Group' }];
    }
    case 'workforce_role': {
      const targets: ShopTargetOption[] = [];
      for (const [businessId, business] of Object.entries(state.businesses)) {
        if (business.owned <= 0 || !BUSINESS_MAP[businessId]) continue;
        const metrics = getBusinessWorkforceMetrics(state, businessId, business);
        for (const need of metrics.needs) {
          if (!gt(need.missing, ZERO) || !JOB_ROLES[need.roleId]) continue;
          targets.push({
            id: businessId + '::' + need.roleId,
            label: BUSINESS_MAP[businessId].name + ' · ' + JOB_ROLES[need.roleId].name,
          });
        }
      }
      return targets;
    }
    default:
      return [];
  }
}

export function getShopInventoryStatus(item: ShopInventoryEntry, worldSeconds: number): ShopInventoryEntry['status'] {
  // Explicit terminal states must win over time-derived expiry.
  if (item.status === 'CANCELLED' || item.status === 'ARCHIVED') return item.status;
  if (
    (item.service?.kind === 'resilience' || item.service?.kind === 'automation_capacity') &&
    worldSeconds >= item.service.expiresAtWorldSeconds
  ) return 'EXPIRED';
  return item.status;
}

export interface ShopCancellationResult {
  ok: boolean;
  state: GameState;
  message: string;
}

/**
 * Stops only timed services whose effects are consumed directly from the Shop
 * inventory by canonical domain engines. Cancellation is immediate and does
 * not reverse the already-posted purchase debit.
 */
export function cancelShopService(state: GameState, itemId: string): ShopCancellationResult {
  const shop = state.shop;
  const item = shop?.inventory.find((entry) => entry.id === itemId);
  const worldSeconds = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
  if (!shop || !item || item.kind !== 'service' ||
      (item.service?.kind !== 'resilience' && item.service?.kind !== 'automation_capacity') ||
      getShopInventoryStatus(item, worldSeconds) !== 'ACTIVE') {
    return {
      ok: false,
      state,
      message: 'Only an active timed service can be cancelled. Completed, expired, and one-use services cannot be reversed.',
    };
  }

  const inventory = shop.inventory.map((entry) => entry.id === itemId
    ? { ...entry, status: 'CANCELLED' as const }
    : entry);
  return {
    ok: true,
    state: { ...state, shop: { ...shop, inventory } },
    message: item.name + ' was stopped immediately. The purchase remains paid and is not refundable; the original receipt is retained in History.',
  };
}

export function quoteShopOffer(
  state: GameState,
  offerId: string,
  accountCode: string,
  targetId?: string
): ShopQuoteResult {
  const offer = getShopOffer(offerId);
  if (!offer) return { ok: false, message: 'This Shop offer is no longer available.' };
  const product = getShopProduct(offer.productId);
  if (!product) return { ok: false, message: 'The product definition for this offer is unavailable.' };
  if (!SHOP_CATEGORIES.some((category) => category.id === product.categoryId)) {
    return { ok: false, message: 'The product category is invalid.' };
  }
  if (product.releaseStatus === 'PREVIEW') {
    return { ok: false, message: 'This product is preview-only. Its indicative price is informational; no active Shop offer or checkout is available.' };
  }
  if (product.kind === 'entitlement' && (
    !product.entitlement ||
    product.entitlement.scope !== 'PLAYER' ||
    product.entitlement.license !== 'PERMANENT' ||
    product.payerPolicy !== 'PERSONAL_SAVINGS'
  )) {
    return { ok: false, message: 'The permanent entitlement definition or Personal Savings payer policy is incomplete.' };
  }
  if (
    (product.kind === 'personal_asset' || product.kind === 'entitlement') &&
    (state.shop?.inventory ?? []).some((item) => item.productId === product.id)
  ) {
    return {
      ok: false,
      message: product.kind === 'entitlement'
        ? 'This permanent player entitlement is already owned. It cannot be purchased again for another company.'
        : 'This permanent founder asset is already in your inventory.',
    };
  }
  const priceUsd = getShopOfferPriceUsd(product.id);
  if (priceUsd === null || !Number.isSafeInteger(priceUsd) || priceUsd <= 0) {
    return { ok: false, message: 'No valid price policy is registered for this product.' };
  }

  let companyCost: BigNum | undefined;
  if (product.targetPolicy) {
    if (!targetId) return { ok: false, message: 'Select a valid target before requesting a quote.' };
    const target = getShopTargetOptions(state, product).find((option) => option.id === targetId);
    if (!target) return { ok: false, message: 'The selected target is no longer eligible for this offer.' };
  }

  if (product.reportKind === 'candidate_dossier') {
    const candidates = (state.organization?.candidatePool ?? []).filter((candidate) => candidate.roleId === targetId);
    if (!candidates.length) return { ok: false, message: 'There are no existing candidates in this role shortlist. Generate candidates in Organization first.' };
  }

  if (product.id === 'research-acceleration') {
    const active = state.research.activeResearch;
    if (!active || active.nodeId !== targetId || !RESEARCH_NODE_MAP[targetId ?? '']) {
      return { ok: false, message: 'Select the currently active R&D project. Shop acceleration cannot start or replace a project.' };
    }
    const researchRate = getResearchPointsPerSecond(state, computeEconomy(state));
    if (!gt(researchRate, ZERO)) {
      return { ok: false, message: 'R&D acceleration requires funded laboratory capacity and functioning electricity, communications and clean-water services.' };
    }
    const labOperatingCost = mulScalar(getResearchOperatingCostPerSec(state), 900);
    if (!gte(state.cash, labOperatingCost)) {
      return { ok: false, message: 'Corporate Cash cannot fund the 15-minute laboratory operating cost for this acceleration.' };
    }
    companyCost = labOperatingCost;
  }

  if (product.id === 'automation-capacity-license') {
    const now = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
    const activeLicense = (state.shop?.inventory ?? []).some((item) =>
      item.status === 'ACTIVE' &&
      item.service?.kind === 'automation_capacity' &&
      now >= item.service.startsAtWorldSeconds &&
      now < item.service.expiresAtWorldSeconds
    );
    if (activeLicense) return { ok: false, message: 'An Automation Capacity License is already active for this corporate group.' };
  }

  if (product.id === 'workforce-scout-service') {
    const [businessId, roleId, extra] = (targetId ?? '').split('::');
    if (!businessId || !roleId || extra || !BUSINESS_MAP[businessId] ||
        !state.businesses[businessId]?.owned || !JOB_ROLES[roleId]) {
      return { ok: false, message: 'Select an owned business role with a valid staffing plan.' };
    }
    const expectedPurchaseId = 'shop-' + String((state.shop ?? createInitialShopState()).nextPurchaseSequence);
    const priorFulfilment = getEnterprise(state).candidates.filter((candidate) => candidate.sourcePurchaseId === expectedPurchaseId);
    if (priorFulfilment.length === 0 && getEnterprise(state).candidates.length + 5 > 200) {
      return { ok: false, message: 'The Workforce candidate pipeline is at its 200-candidate capacity. Resolve or close current candidates before sourcing more.' };
    }
  }

  if (product.kind === 'service' && product.trainingProgramId) {
    if (!targetId || !getShopTargetOptions(state, product).some((option) => option.id === targetId)) {
      return { ok: false, message: 'Select an owned business for the training program.' };
    }
    const expectedPurchaseId = 'shop-' + String((state.shop ?? createInitialShopState()).nextPurchaseSequence);
    const priorFulfilment = getEnterprise(state).trainingPrograms.find((record) => record.sourcePurchaseId === expectedPurchaseId);
    if (!priorFulfilment) {
      const preview = investWorkforceTraining(state, product.trainingProgramId, targetId);
      if (!preview.ok) return { ok: false, message: preview.message };
      companyCost = sub(state.cash, preview.state.cash);
    }
  }

  if (product.id === 'resilience-protocol') {
    if (!state.essentialServices?.enabled || !targetId) {
      return { ok: false, message: 'The essential infrastructure simulation must be enabled before resilience coverage can be purchased.' };
    }
    const continuity = computeEssentialServicesMetrics(state).businessContinuity[targetId as SectorId] ?? 1;
    if (continuity >= 1) return { ok: false, message: 'This sector has no active infrastructure continuity gap for this service to cover.' };
    const now = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
    const alreadyCovered = (state.shop?.inventory ?? []).some((item) =>
      item.status === 'ACTIVE' &&
      item.service?.kind === 'resilience' &&
      item.service.sectorId === targetId &&
      now >= item.service.startsAtWorldSeconds &&
      now < item.service.expiresAtWorldSeconds
    );
    if (alreadyCovered) return { ok: false, message: 'An active resilience protocol already covers this sector.' };
  }

  const account = getShopPaymentAccounts(state, product.payerPolicy).find((item) => item.accountCode === accountCode);
  if (!account) {
    return {
      ok: false,
      message: product.payerPolicy === 'PERSONAL_SAVINGS'
        ? 'Select an eligible Personal Savings account. Cash on Hand and Corporate Cash cannot fund this module.'
        : 'Select an active personal account before purchasing.',
    };
  }

  const amount = fromNumber(priceUsd);
  if (cmp(account.availableBalance, amount) < 0) {
    return {
      ok: false,
      message: 'Insufficient available funds in the selected personal account.',
      requiredAmount: amount,
      availableBalance: account.availableBalance,
    };
  }

  return {
    ok: true,
    quote: {
      offerId,
      productId: product.id,
      accountCode,
      amount,
      availableBalance: account.availableBalance,
      remainingBalance: sub(account.availableBalance, amount),
      currency: 'USD',
      catalogueVersion: SHOP_CATALOGUE_VERSION,
      pricingPolicyVersion: SHOP_PRICING_POLICY_VERSION,
      ...(companyCost ? { companyCost } : {}),
    },
  };
}

function buildReport(kind: ShopReportKind, state: GameState, targetId?: string): ShopReportSnapshot {
  const businesses = Object.values(state.businesses).filter((business) => business.owned > 0);
  const businessUnits = businesses.reduce((total, business) => total + Math.max(0, Math.floor(business.owned)), 0);
  const appointments = state.organization?.appointments ?? [];
  const activeAppointments = appointments.filter((appointment) =>
    appointment.deploymentStatus === undefined || appointment.deploymentStatus === 'active'
  );
  const workforceAssignments = Object.values(state.workforce.assignments);
  const workforceRoleAssignments = workforceAssignments.reduce((total, roles) => total + Object.keys(roles).length, 0);
  const workforceAssigned = workforceAssignments.reduce((total, roles) =>
    total + Object.values(roles).reduce((roleTotal, value) => roleTotal + toNumberClamped(value), 0), 0
  );
  const openRequisitions = (state.workforceManagement?.requisitions ?? [])
    .filter((requisition) => requisition.status === 'open').length;
  const researchFacilities = Object.values(state.research.facilities)
    .reduce((total, facilities) => total + Math.max(0, Math.floor(facilities)), 0);
  const worldSeconds = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);

  let title = 'Portfolio Intelligence';
  let summary = 'A point-in-time snapshot generated from the current saved game state.';
  let facts: Array<{ label: string; value: string }> = [];

  switch (kind) {
    case 'portfolio':
      title = 'Founder Portfolio Intelligence';
      summary = 'A consolidated view of owned businesses, operating scale, corporate treasury and technology progress.';
      facts = [
        { label: 'Owned business entities', value: String(businesses.length) },
        { label: 'Operating business units', value: String(businessUnits) },
        { label: 'Corporate treasury', value: formatBN(state.cash) + ' game units' },
        { label: 'Research completed', value: String(state.research.completedResearch.length) },
        { label: 'Prestige cycles', value: String(state.prestigeCount) },
      ];
      break;
    case 'executive':
      title = 'Executive Readiness Brief';
      summary = 'A snapshot of executive appointments, deployments and the current candidate pool.';
      facts = [
        { label: 'Appointed executives', value: String(appointments.length) },
        { label: 'Active deployments', value: String(activeAppointments.length) },
        { label: 'Candidates in current pool', value: String(state.organization?.candidatePool.length ?? 0) },
        { label: 'Recorded governance decisions', value: String(state.organization?.decisionLog.length ?? 0) },
      ];
      break;
    case 'workforce':
      title = 'Workforce Operations Brief';
      summary = 'A snapshot of assigned staffing, role coverage and open recruitment demand.';
      facts = [
        { label: 'Businesses with assignments', value: String(workforceAssignments.length) },
        { label: 'Assigned role groups', value: String(workforceRoleAssignments) },
        { label: 'Assigned workforce', value: String(Math.floor(workforceAssigned)) },
        { label: 'Open requisitions', value: String(openRequisitions) },
        { label: 'Training programs', value: String(state.workforceManagement?.enterprise?.trainingPrograms.length ?? 0) },
      ];
      break;
    case 'governance':
      title = 'Governance Activity Brief';
      summary = 'A snapshot of executive delegation modes and the activity log maintained by corporate governance.';
      facts = [
        { label: 'Autonomous executives', value: String(appointments.filter((item) => item.autonomy === 'autonomous').length) },
        { label: 'Assisted executives', value: String(appointments.filter((item) => item.autonomy === 'assisted').length) },
        { label: 'Manual executives', value: String(appointments.filter((item) => item.autonomy === 'manual').length) },
        { label: 'Executed decisions', value: String(state.organization?.decisionLog.filter((item) => item.executionStatus === 'executed').length ?? 0) },
      ];
      break;
    case 'research':
      title = 'Research Progress Brief';
      summary = 'A snapshot of technology progression, active work and installed research facilities.';
      facts = [
        { label: 'Completed research nodes', value: String(state.research.completedResearch.length) },
        { label: 'Active project', value: state.research.activeResearch?.nodeId ?? 'No active project' },
        { label: 'Research points', value: formatBN(state.research.points) },
        { label: 'Research facilities', value: String(researchFacilities) },
      ];
      break;
    case 'operations':
      title = 'Operations Resilience Review';
      summary = 'A snapshot of operating scale, workforce assignments and the current automation setting.';
      facts = [
        { label: 'Owned business entities', value: String(businesses.length) },
        { label: 'Operating business units', value: String(businessUnits) },
        { label: 'Assigned workforce', value: String(Math.floor(workforceAssigned)) },
        { label: 'Auto Produce', value: state.management.autoProduceEnabled ? 'Enabled' : 'Disabled' },
        { label: 'Active executive deployments', value: String(activeAppointments.length) },
      ];
      break;
    case 'candidate_dossier': {
      const role = getOrganizationRole(targetId ?? '');
      const candidates = (state.organization?.candidatePool ?? [])
        .filter((candidate) => candidate.roleId === targetId)
        .slice()
        .sort((a, b) => b.traits.competence - a.traits.competence)
        .slice(0, 3);
      title = 'Executive Candidate Dossier';
      summary = 'An assessment of candidates already present in the canonical role shortlist. No new candidate records were generated.';
      facts = [
        { label: 'Role', value: role?.title ?? targetId ?? 'Unknown role' },
        { label: 'Shortlist size', value: String((state.organization?.candidatePool ?? []).filter((candidate) => candidate.roleId === targetId).length) },
        ...candidates.map((candidate, index) => ({
          label: 'Candidate ' + (index + 1),
          value: candidate.name + ' · ' + candidate.traits.competence + ' competence · ' + candidate.experienceYears + ' years · ' + (candidate.tierId ?? 'unclassified') + ' tier',
        })),
      ];
      break;
    }
    case 'sector': {
      const sector = SECTORS.find((item) => item.id === targetId);
      const metric = targetId ? computeEconomy(state).sectors[targetId as SectorId] : undefined;
      title = (sector?.name ?? 'Sector') + ' Outlook Report';
      summary = 'A point-in-time operating snapshot derived from the current sector economy metrics.';
      facts = metric ? [
        { label: 'Owned companies', value: String(metric.ownedCompanies) },
        { label: 'Operating units', value: String(metric.totalUnits) },
        { label: 'Industry level', value: String(metric.industryLevel) },
        { label: 'Revenue / sec', value: formatBN(metric.revenuePerSec) },
        { label: 'Expenses / sec', value: formatBN(metric.expensesPerSec) },
        { label: 'Net income / sec', value: formatBN(metric.netIncomePerSec) },
        { label: 'Asset value', value: formatBN(metric.assetValue) },
        { label: 'Sector valuation', value: formatBN(metric.valuation) },
      ] : [{ label: 'Status', value: 'Sector metrics are currently unavailable.' }];
      break;
    }
    case 'resilience':
      title = 'Operations Resilience Review';
      summary = 'A saved view of business scale, staffing and executive deployment coverage.';
      facts = [
        { label: 'Operating business units', value: String(businessUnits) },
        { label: 'Businesses with workforce data', value: String(workforceAssignments.length) },
        { label: 'Assigned workforce', value: String(Math.floor(workforceAssigned)) },
        { label: 'Active executive deployments', value: String(activeAppointments.length) },
        { label: 'Simulation time', value: Math.floor(worldSeconds).toLocaleString() + ' seconds' },
      ];
      break;
  }

  return {
    title,
    generatedAtWorldSeconds: worldSeconds,
    summary,
    facts,
  };
}

export function purchaseShopOffer(
  state: GameState,
  offerId: string,
  accountCode: string,
  targetId?: string
): ShopPurchaseResult {
  const quoteResult = quoteShopOffer(state, offerId, accountCode, targetId);
  if (!quoteResult.ok) {
    return { ok: false, duplicate: false, state, message: quoteResult.message };
  }

  const offer = getShopOffer(offerId)!;
  const product = getShopProduct(offer.productId)!;
  const shop = state.shop ?? createInitialShopState();
  if (shop.receipts.length >= MAX_SHOP_RECEIPTS || shop.inventory.length >= MAX_SHOP_INVENTORY_ITEMS) {
    return {
      ok: false,
      duplicate: false,
      state,
      message: 'Shop history capacity reached. Archive or retain history safely before another purchase.',
    };
  }

  const purchaseId = 'shop-' + String(shop.nextPurchaseSequence);
  const idempotencyKey = 'shop-purchase:' + purchaseId;
  if (shop.receipts.some((receipt) => receipt.purchaseId === purchaseId)) {
    return { ok: false, duplicate: false, state, message: 'This purchase sequence has already been recorded.' };
  }

  // Run source-domain fulfilment against an immutable draft before accepting payment.
  // If either the source-domain command or Financial Core rejects, the original state is returned.
  let effectState = state;
  let service: ShopServiceRecord | undefined;
  if (product.trainingProgramId && targetId) {
    const training = investWorkforceTraining(state, product.trainingProgramId, targetId, purchaseId);
    if (!training.ok) return { ok: false, duplicate: false, state, message: training.message };
    effectState = training.state;
    const record = getEnterprise(effectState).trainingPrograms.find((entry) => entry.sourcePurchaseId === purchaseId);
    if (!record) return { ok: false, duplicate: false, state, message: 'Training fulfilment could not be verified; no personal payment was committed.' };
    service = {
      kind: 'training',
      businessId: targetId,
      programId: product.trainingProgramId,
      workforceRecordId: record.id,
      corporateCostUsd: Math.max(0, toNumberClamped(record.cost)),
    };
  } else if (product.id === 'resilience-protocol' && targetId) {
    const startsAtWorldSeconds = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
    service = {
      kind: 'resilience',
      sectorId: targetId as SectorId,
      continuityBonusPct: 5,
      startsAtWorldSeconds,
      expiresAtWorldSeconds: startsAtWorldSeconds + 3 * 24 * 60 * 60,
    };
  } else if (product.id === 'chrono-boost') {
    service = {
      kind: 'chrono_boost',
      simulationSeconds: 60,
    };
  } else if (product.id === 'research-acceleration' && targetId) {
    service = {
      kind: 'research_acceleration',
      projectId: targetId,
      bonusLabSeconds: 900,
      corporateCostUsd: Math.max(0, toNumberClamped(quoteResult.quote.companyCost ?? ZERO)),
    };
  } else if (product.id === 'automation-capacity-license') {
    const startsAtWorldSeconds = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
    service = {
      kind: 'automation_capacity',
      startsAtWorldSeconds,
      expiresAtWorldSeconds: startsAtWorldSeconds + 7 * 24 * 60 * 60,
      reviewIntervalSeconds: 10_800,
    };
  } else if (product.id === 'workforce-scout-service' && targetId) {
    const [businessId, roleId] = targetId.split('::');
    const sourcing = sourceWorkforceCandidates(state, businessId, roleId, 5, purchaseId);
    if (!sourcing.ok) return { ok: false, duplicate: false, state, message: sourcing.message };
    effectState = sourcing.state;
    const candidates = getEnterprise(effectState).candidates.filter((candidate) => candidate.sourcePurchaseId === purchaseId);
    if (candidates.length !== 5) {
      return { ok: false, duplicate: false, state, message: 'Workforce Scout fulfilment could not be verified; no personal payment was committed.' };
    }
    service = {
      kind: 'workforce_sourcing',
      businessId,
      roleId,
      candidateIds: candidates.map((candidate) => candidate.id),
    };
  }

  const payment = postPersonalDebit(state.personalFinance, {
    idempotencyKey,
    sourceType: 'shop-purchase',
    sourceReference: purchaseId,
    amount: quoteResult.quote.amount,
    postedAt: Math.max(0, Math.floor(state.lastSavedTimestamp || Date.now())),
    description: 'Shop purchase: ' + product.name,
    personalAccountCode: accountCode,
    counterAccountCode: 'EXPENSE.PERSONAL_SHOP_PURCHASES',
  });

  if (!payment.ok || !payment.transaction) {
    return { ok: false, duplicate: payment.duplicate, state, message: payment.message };
  }

  const acquiredAtWorldSeconds = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
  const itemId = 'shop-item:' + purchaseId;
  const targetType: ShopTargetType | undefined = product.targetPolicy === 'role'
    ? 'ROLE'
    : product.targetPolicy === 'workforce_role'
      ? 'WORKFORCE_ROLE'
      : product.targetPolicy === 'business'
        ? 'BUSINESS'
      : product.targetPolicy === 'sector' || product.targetPolicy === 'owned_sector'
        ? 'SECTOR'
        : product.targetPolicy === 'project'
          ? 'PROJECT'
          : product.targetPolicy === 'company'
            ? 'COMPANY'
            : undefined;
  const inventoryItem: ShopInventoryEntry = {
    id: itemId,
    purchaseId,
    productId: product.id,
    offerId: offer.id,
    categoryId: product.categoryId,
    name: product.name,
    description: product.description,
    kind: product.kind,
    acquiredAtWorldSeconds,
    status: product.kind === 'entitlement'
      ? 'OWNED'
      : service?.kind === 'resilience' || service?.kind === 'automation_capacity'
      ? 'ACTIVE'
      : service?.kind === 'training' || service?.kind === 'workforce_sourcing'
        ? 'COMPLETED'
        : 'AVAILABLE',
    ...(targetId && targetType ? { target: { type: targetType, id: targetId } } : {}),
    ...(product.reportKind ? { report: buildReport(product.reportKind, state, targetId) } : {}),
    ...(service ? { service } : {}),
    ...(product.cosmeticId ? { cosmeticId: product.cosmeticId } : {}),
    ...(product.entitlement ? { entitlement: { ...product.entitlement, grantedAtWorldSeconds: acquiredAtWorldSeconds } } : {}),
  };
  const receipt: ShopPurchaseReceipt = {
    purchaseId,
    idempotencyKey,
    offerId: offer.id,
    productId: product.id,
    productName: product.name,
    quantity: 1,
    amount: quoteResult.quote.amount,
    currency: 'USD',
    payerAccountCode: accountCode,
    paymentTransactionId: payment.transaction.transactionId,
    purchasedAtWorldSeconds: acquiredAtWorldSeconds,
    pricingPolicyVersion: quoteResult.quote.pricingPolicyVersion,
    status: 'COMPLETED',
  };
  const nextShop: ShopState = {
    ...shop,
    nextPurchaseSequence: shop.nextPurchaseSequence + 1,
    inventory: [...shop.inventory, inventoryItem],
    receipts: [...shop.receipts, receipt],
  };
  const nextCareer = state.career
    ? { ...state.career, personalSavings: getPersonalFundsBalance(payment.state) }
    : state.career;
  const baseNextState: GameState = {
    ...effectState,
    personalFinance: payment.state,
    shop: nextShop,
    ...(nextCareer ? { career: nextCareer } : {}),
  };

  let finalState = baseNextState;
  let autonomousLaunched = 0;
  if (!payment.duplicate && product.id === CORPORATE_REVENUE_ENGINE_PRODUCT_ID) {
    const baseParallel = baseNextState.parallelOperations ?? createInitialParallelOperationsState();
    const stateWithAuto: GameState = {
      ...baseNextState,
      parallelOperations: {
        ...baseParallel,
        autonomousEnabled: true,
      },
    };
    const scanResult = reconcileAutonomousCorporateRevenue(stateWithAuto, computeEconomy(stateWithAuto), {
      maxLaunches: 40,
      forceScan: true,
    });
    finalState = scanResult.state;
    autonomousLaunched = scanResult.launchedCount;
  }

  return {
    ok: true,
    duplicate: payment.duplicate,
    state: finalState,
    message: payment.duplicate
      ? product.name + ' purchase was restored from its original financial posting.'
      : product.id === CORPORATE_REVENUE_ENGINE_PRODUCT_ID
        ? autonomousLaunched > 0
          ? `${product.name} Complete Edition activated: all 16 revenue groups unlocked and ${autonomousLaunched} autonomous stream${autonomousLaunched > 1 ? 's' : ''} launched.`
          : `${product.name} Complete Edition activated: all 16 revenue groups unlocked and autonomous portfolio scanning enabled.`
        : service?.kind === 'training'
          ? product.name + ' activated. The Shop fee was paid personally and the selected company funded the canonical training program.'
          : service?.kind === 'resilience'
            ? product.name + ' activated for three simulation days. Sector continuity is capped at 100%.'
            : service?.kind === 'automation_capacity'
              ? product.name + ' is active for seven simulation days. Executive authority and governance checks are unchanged.'
              : service?.kind === 'workforce_sourcing'
                ? product.name + ' added five candidates to the canonical Workforce pipeline. Hiring remains subject to existing assessment and onboarding rules.'
                : product.name + ' purchased and added to Shop inventory.',
    receipt,
    amount: quoteResult.quote.amount,
  };
}

export interface ShopActivationResult {
  ok: boolean;
  state: GameState;
  message: string;
  settlement?: ChronoSettlementRecord;
}

/**
 * Activates single-use simulation services from the canonical Shop inventory.
 * Chrono uses the normal engine tick callback; R&D uses the research engine and
 * posts the consumed lab operating cost to the corporate accounting journal.
 */
export function activateShopInventoryItem(
  state: GameState,
  itemId: string,
  advanceSimulation?: (current: GameState, dtSeconds: number) => GameState
): ShopActivationResult {
  const shop = state.shop;
  const itemIndex = shop?.inventory.findIndex((entry) => entry.id === itemId) ?? -1;
  const item = itemIndex >= 0 ? shop?.inventory[itemIndex] : undefined;
  if (!shop || !item || item.kind !== 'service' || item.status !== 'AVAILABLE' || !item.service) {
    return { ok: false, state, message: 'This Shop service is not available for activation.' };
  }

  const activatedAtWorldSeconds = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
  let nextState = state;
  let nextService: ShopServiceRecord;
  let message: string;

  let settlement: ChronoSettlementRecord | undefined;

  if (item.service.kind === 'chrono_boost') {
    if (!advanceSimulation || item.service.simulationSeconds !== 60) {
      return { ok: false, state, message: 'Chrono Boost requires the normal simulation engine and a valid 60-second voucher.' };
    }
    const preview = previewChronoBoost(state, item.service.simulationSeconds);
    let simulated = state;
    const totalSeconds = item.service.simulationSeconds;
    const tickSeconds = 2;
    for (let elapsed = 0; elapsed < totalSeconds; elapsed += tickSeconds) {
      const before = simulated.worldTime.elapsedSeconds;
      const advanced = advanceSimulation(simulated, tickSeconds);
      const actualDelta = advanced.worldTime.elapsedSeconds - before;
      if (advanced === simulated || !Number.isFinite(actualDelta) || Math.abs(actualDelta - tickSeconds) > 1e-6) {
        return {
          ok: false,
          state,
          message: 'Chrono Boost was not committed because a normal simulation tick did not complete. No partial boost was saved.',
        };
      }
      simulated = advanced;
    }
    nextService = {
      ...item.service,
      activatedAtWorldSeconds,
      secondsAdvanced: totalSeconds,
    };
    settlement = buildChronoSettlementFromDelta({
      id: 'shop-chrono-' + item.purchaseId,
      label: 'Chrono Boost · 60s Voucher',
      before: state,
      after: simulated,
      simulationSecondsAdvanced: totalSeconds,
      warning: preview.warningMessage ?? undefined,
    });
    nextState = recordChronoSettlement(simulated, settlement, Date.now());
    message = 'Chrono Boost completed: 60 simulation seconds advanced through 30 normal engine ticks, including their costs and side effects.';
  } else if (item.service.kind === 'research_acceleration') {
    const active = state.research.activeResearch;
    if (!active || active.nodeId !== item.service.projectId ||
        !RESEARCH_NODE_MAP[item.service.projectId]) {
      return { ok: false, state, message: 'The R&D project has changed. This voucher remains unused; select the matching active project to activate it.' };
    }
    if (item.service.bonusLabSeconds !== 900 ||
        !gt(getResearchPointsPerSecond(state, computeEconomy(state)), ZERO)) {
      return { ok: false, state, message: 'R&D acceleration requires the same active project, funded laboratory runway and functioning utilities used by normal research ticks.' };
    }

    const economy = computeEconomy(state);
    const operatingCost = mulScalar(getResearchOperatingCostPerSec(state), item.service.bonusLabSeconds);
    if (!gte(state.cash, operatingCost)) {
      return { ok: false, state, message: 'Corporate Cash is insufficient for the additional 15-minute laboratory operating cost.' };
    }
    const entity = state.corporateRegistry.entities.find((entry) => entry.id === 'player-parent-entity')
      ?? state.corporateRegistry.entities[0];
    if (!entity) return { ok: false, state, message: 'Parent legal entity not found; the R&D voucher remains unused.' };

    const chargedCash = sub(state.cash, operatingCost);
    const chargedState = { ...state, cash: chargedCash };
    const nextResearch = advanceResearch(chargedState, economy, item.service.bonusLabSeconds);
    const originalProgress = active.progress;
    const progressed = nextResearch.activeResearch?.nodeId === active.nodeId
      ? cmp(nextResearch.activeResearch.progress, originalProgress) > 0
      : nextResearch.completedResearch.includes(active.nodeId);
    if (!progressed) {
      return { ok: false, state, message: 'The active project did not receive validated research output. The voucher and company funds were left unchanged.' };
    }

    const journal = gt(operatingCost, ZERO)
      ? postSimpleJournal(state.corporateRegistry, {
          transactionId: 'shop-rnd-acceleration:' + item.purchaseId,
          entityId: entity.id,
          description: 'Research laboratory operating cost — Shop R&D Acceleration',
          postedAt: state.worldTime.epochTimestamp + activatedAtWorldSeconds * 1000,
          sourceType: 'operating_close',
          debitAccount: 'EXPENSE.OPERATING',
          creditAccount: 'ASSET.CASH',
          amount: operatingCost,
          currency: entity.functionalCurrency,
          reference: item.purchaseId,
        })
      : { ok: true, registry: state.corporateRegistry, message: 'No laboratory operating cost.' };
    if (!journal.ok) {
      return { ok: false, state, message: 'R&D operating cost could not be journaled. The voucher remains unused.' };
    }

    nextService = {
      ...item.service,
      activatedAtWorldSeconds,
      corporateCostUsd: Math.max(0, toNumberClamped(operatingCost)),
    };
    nextState = {
      ...chargedState,
      corporateRegistry: journal.registry,
      lifetimeNetProfit: sub(state.lifetimeNetProfit, operatingCost),
      research: nextResearch,
    };
    message = 'R&D Acceleration completed: 15 minutes of the active laboratory workload were processed. Research prerequisites, materials, utilities and funding checks remained in force.';
  } else {
    return { ok: false, state, message: 'This service is activated automatically or has no manual activation action.' };
  }

  const nextShop = nextState.shop ?? shop;
  const inventory = nextShop.inventory.map((entry) => entry.id === itemId
    ? { ...entry, status: 'COMPLETED' as const, service: nextService }
    : entry);
  return {
    ok: true,
    state: { ...nextState, shop: { ...nextShop, inventory } },
    message,
    ...(settlement ? { settlement } : {}),
  };
}

export function archiveCompletedShopServices(state: GameState): {
  ok: boolean;
  state: GameState;
  archivedCount: number;
  message: string;
} {
  const shop = state.shop;
  if (!shop) return { ok: false, state, archivedCount: 0, message: 'Shop inventory is empty.' };
  const worldSeconds = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
  let archivedCount = 0;
  const inventory = shop.inventory.map((item) => {
    if (item.kind !== 'service') return item;
    const status = getShopInventoryStatus(item, worldSeconds);
    if (status === 'COMPLETED' || status === 'EXPIRED' || status === 'CANCELLED') {
      archivedCount += 1;
      return { ...item, status: 'ARCHIVED' as const };
    }
    return item;
  });
  if (archivedCount === 0) {
    return { ok: false, state, archivedCount: 0, message: 'No completed or expired service items to archive.' };
  }
  return {
    ok: true,
    state: { ...state, shop: { ...shop, inventory } },
    archivedCount,
    message: `Archived ${archivedCount} completed or expired service item${archivedCount > 1 ? 's' : ''}. Receipts remain preserved.`,
  };
}

export function toggleShopFavorite(state: GameState, offerId: string): GameState {
  if (!getShopOffer(offerId)) return state;
  const shop = state.shop ?? createInitialShopState();
  const favorites = new Set(shop.favoriteOfferIds);
  if (favorites.has(offerId)) favorites.delete(offerId);
  else favorites.add(offerId);
  return {
    ...state,
    shop: { ...shop, favoriteOfferIds: [...favorites] },
  };
}

export function equipShopCosmetic(state: GameState, itemId: string | null): GameState {
  const shop = state.shop ?? createInitialShopState();
  if (itemId === null) {
    if (!shop.equippedCosmeticId) return state;
    const restored = updatePlayerProfile(state, { emblem: shop.previousEmblem ?? 'crown' });
    return {
      ...restored,
      shop: { ...shop, equippedCosmeticId: undefined, previousEmblem: undefined },
    };
  }
  const item = shop.inventory.find((entry) => entry.id === itemId);
  if (!item || item.kind !== 'personal_asset' || !item.cosmeticId) return state;
  if (shop.equippedCosmeticId === item.cosmeticId) return state;
  const currentProfile = normalizePlayerProfile(state.playerProfile, state.createdAt);
  const previousEmblem = shop.previousEmblem ?? currentProfile.emblem;
  const updated = updatePlayerProfile(state, { emblem: item.cosmeticId });
  return {
    ...updated,
    shop: { ...shop, equippedCosmeticId: item.cosmeticId, previousEmblem },
  };
}

export function serializeShopState(state: ShopState) {
  return {
    version: SHOP_STATE_VERSION,
    nextPurchaseSequence: state.nextPurchaseSequence,
    inventory: state.inventory.map((item) => ({
      ...item,
      ...(item.target ? { target: { ...item.target } } : {}),
      ...(item.service ? { service: { ...item.service } } : {}),
      ...(item.report ? { report: { ...item.report, facts: item.report.facts.map((fact) => ({ ...fact })) } } : {}),
    })),
    receipts: state.receipts.map((receipt) => ({
      ...receipt,
      amount: serializeBN(receipt.amount),
    })),
    favoriteOfferIds: [...state.favoriteOfferIds],
    ...(state.equippedCosmeticId ? { equippedCosmeticId: state.equippedCosmeticId } : {}),
    ...(state.previousEmblem ? { previousEmblem: state.previousEmblem } : {}),
  };
}

export function deserializeShopState(raw: unknown): ShopState | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if ((value.version !== 1 && value.version !== SHOP_STATE_VERSION) ||
      !Number.isSafeInteger(value.nextPurchaseSequence) || Number(value.nextPurchaseSequence) < 1 ||
      !Array.isArray(value.inventory) || !Array.isArray(value.receipts) ||
      !Array.isArray(value.favoriteOfferIds) ||
      value.inventory.length > MAX_SHOP_INVENTORY_ITEMS ||
      value.receipts.length > MAX_SHOP_RECEIPTS) return null;

  const inventory: ShopInventoryEntry[] = [];
  const inventoryIds = new Set<string>();
  for (const rawItem of value.inventory) {
    if (!rawItem || typeof rawItem !== 'object') return null;
    const item = rawItem as Record<string, unknown>;
    if (typeof item.id !== 'string' || !item.id || item.id.length > 160 ||
        typeof item.purchaseId !== 'string' || item.purchaseId.length > 160 ||
        typeof item.productId !== 'string' || item.productId.length > 128 ||
        typeof item.offerId !== 'string' || item.offerId.length > 128 ||
        typeof item.categoryId !== 'string' || item.categoryId.length > 128 ||
        typeof item.name !== 'string' || item.name.length > 120 ||
        typeof item.description !== 'string' || item.description.length > 500 ||
        (item.kind !== 'report' && item.kind !== 'personal_asset' && item.kind !== 'service' && item.kind !== 'entitlement') ||
        !['AVAILABLE', 'ACTIVE', 'COMPLETED', 'EXPIRED', 'CANCELLED', 'ARCHIVED', 'OWNED'].includes(String(item.status)) ||
        !Number.isFinite(Number(item.acquiredAtWorldSeconds)) || Number(item.acquiredAtWorldSeconds) < 0 ||
        inventoryIds.has(item.id)) return null;

    let report: ShopReportSnapshot | undefined;
    if (item.report !== undefined) {
      if (!item.report || typeof item.report !== 'object') return null;
      const rawReport = item.report as Record<string, unknown>;
      if (typeof rawReport.title !== 'string' || rawReport.title.length > 120 ||
          typeof rawReport.summary !== 'string' || rawReport.summary.length > 600 ||
          !Number.isFinite(Number(rawReport.generatedAtWorldSeconds)) ||
          !Array.isArray(rawReport.facts) || rawReport.facts.length > 30) return null;
      const facts = rawReport.facts.flatMap((rawFact) => {
        if (!rawFact || typeof rawFact !== 'object') return [];
        const fact = rawFact as Record<string, unknown>;
        if (typeof fact.label !== 'string' || fact.label.length > 120 ||
            typeof fact.value !== 'string' || fact.value.length > 240) return [];
        return [{ label: fact.label, value: fact.value }];
      });
      if (facts.length !== rawReport.facts.length) return null;
      report = {
        title: rawReport.title,
        summary: rawReport.summary,
        generatedAtWorldSeconds: Math.max(0, Number(rawReport.generatedAtWorldSeconds)),
        facts,
      };
    }
    if (item.kind === 'report' && !report) return null;
    let target: ShopTargetReference | undefined;
    if (item.target !== undefined) {
      if (!item.target || typeof item.target !== 'object') return null;
      const rawTarget = item.target as Record<string, unknown>;
      if (!['ROLE', 'WORKFORCE_ROLE', 'SECTOR', 'BUSINESS', 'PROJECT', 'COMPANY'].includes(String(rawTarget.type)) ||
          typeof rawTarget.id !== 'string' || !rawTarget.id || rawTarget.id.length > 120) return null;
      target = { type: rawTarget.type as ShopTargetType, id: rawTarget.id };
    }
    let service: ShopServiceRecord | undefined;
    if (item.service !== undefined) {
      if (!item.service || typeof item.service !== 'object') return null;
      const rawService = item.service as Record<string, unknown>;
      if (rawService.kind === 'training') {
        if (typeof rawService.businessId !== 'string' || rawService.businessId.length > 120 ||
            typeof rawService.programId !== 'string' || rawService.programId.length > 80 ||
            !WORKFORCE_TRAINING_PROGRAMS.some((program) => program.id === rawService.programId) ||
            typeof rawService.workforceRecordId !== 'string' || rawService.workforceRecordId.length > 120 ||
            !Number.isFinite(Number(rawService.corporateCostUsd)) || Number(rawService.corporateCostUsd) < 0) return null;
        service = {
          kind: 'training',
          businessId: rawService.businessId,
          programId: rawService.programId as WorkforceTrainingProgramId,
          workforceRecordId: rawService.workforceRecordId,
          corporateCostUsd: Number(rawService.corporateCostUsd),
        };
      } else if (rawService.kind === 'resilience') {
        if (typeof rawService.sectorId !== 'string' || !SECTORS.some((sector) => sector.id === rawService.sectorId) ||
            !Number.isFinite(Number(rawService.continuityBonusPct)) ||
            Number(rawService.continuityBonusPct) < 0 || Number(rawService.continuityBonusPct) > 5 ||
            !Number.isFinite(Number(rawService.startsAtWorldSeconds)) ||
            !Number.isFinite(Number(rawService.expiresAtWorldSeconds)) ||
            Number(rawService.expiresAtWorldSeconds) <= Number(rawService.startsAtWorldSeconds)) return null;
        service = {
          kind: 'resilience',
          sectorId: rawService.sectorId as SectorId,
          continuityBonusPct: Number(rawService.continuityBonusPct),
          startsAtWorldSeconds: Math.max(0, Number(rawService.startsAtWorldSeconds)),
          expiresAtWorldSeconds: Math.max(0, Number(rawService.expiresAtWorldSeconds)),
        };
      } else if (rawService.kind === 'chrono_boost') {
        if (!Number.isFinite(Number(rawService.simulationSeconds)) ||
            Number(rawService.simulationSeconds) !== 60 ||
            (rawService.activatedAtWorldSeconds !== undefined && !Number.isFinite(Number(rawService.activatedAtWorldSeconds))) ||
            (rawService.secondsAdvanced !== undefined && (!Number.isFinite(Number(rawService.secondsAdvanced)) || Number(rawService.secondsAdvanced) < 0 || Number(rawService.secondsAdvanced) > 60))) return null;
        service = {
          kind: 'chrono_boost',
          simulationSeconds: 60,
          ...(rawService.activatedAtWorldSeconds !== undefined ? { activatedAtWorldSeconds: Math.max(0, Number(rawService.activatedAtWorldSeconds)) } : {}),
          ...(rawService.secondsAdvanced !== undefined ? { secondsAdvanced: Number(rawService.secondsAdvanced) } : {}),
        };
      } else if (rawService.kind === 'research_acceleration') {
        if (typeof rawService.projectId !== 'string' || !RESEARCH_NODE_MAP[rawService.projectId] ||
            !Number.isFinite(Number(rawService.bonusLabSeconds)) || Number(rawService.bonusLabSeconds) !== 900 ||
            !Number.isFinite(Number(rawService.corporateCostUsd)) || Number(rawService.corporateCostUsd) < 0 ||
            (rawService.activatedAtWorldSeconds !== undefined && !Number.isFinite(Number(rawService.activatedAtWorldSeconds)))) return null;
        service = {
          kind: 'research_acceleration',
          projectId: rawService.projectId,
          bonusLabSeconds: 900,
          corporateCostUsd: Number(rawService.corporateCostUsd),
          ...(rawService.activatedAtWorldSeconds !== undefined ? { activatedAtWorldSeconds: Math.max(0, Number(rawService.activatedAtWorldSeconds)) } : {}),
        };
      } else if (rawService.kind === 'automation_capacity') {
        if (!Number.isFinite(Number(rawService.startsAtWorldSeconds)) ||
            !Number.isFinite(Number(rawService.expiresAtWorldSeconds)) ||
            Number(rawService.expiresAtWorldSeconds) <= Number(rawService.startsAtWorldSeconds) ||
            Number(rawService.expiresAtWorldSeconds) - Number(rawService.startsAtWorldSeconds) > 7 * 24 * 60 * 60 ||
            !Number.isFinite(Number(rawService.reviewIntervalSeconds)) ||
            Number(rawService.reviewIntervalSeconds) < 10_800 || Number(rawService.reviewIntervalSeconds) > 21_600) return null;
        service = {
          kind: 'automation_capacity',
          startsAtWorldSeconds: Math.max(0, Number(rawService.startsAtWorldSeconds)),
          expiresAtWorldSeconds: Math.max(0, Number(rawService.expiresAtWorldSeconds)),
          reviewIntervalSeconds: Number(rawService.reviewIntervalSeconds),
        };
      } else if (rawService.kind === 'workforce_sourcing') {
        if (typeof rawService.businessId !== 'string' || !BUSINESS_MAP[rawService.businessId] ||
            typeof rawService.roleId !== 'string' || !JOB_ROLES[rawService.roleId] ||
            !Array.isArray(rawService.candidateIds) || rawService.candidateIds.length !== 5 ||
            rawService.candidateIds.some((id) => typeof id !== 'string' || !id || id.length > 80) ||
            new Set(rawService.candidateIds).size !== rawService.candidateIds.length) return null;
        service = {
          kind: 'workforce_sourcing',
          businessId: rawService.businessId,
          roleId: rawService.roleId,
          candidateIds: [...rawService.candidateIds] as string[],
        };
      } else return null;
    }
    if ((item.kind === 'service') !== Boolean(service)) return null;
    let entitlement: ShopEntitlementGrant | undefined;
    if (item.entitlement !== undefined) {
      if (!item.entitlement || typeof item.entitlement !== 'object') return null;
      const rawEntitlement = item.entitlement as Record<string, unknown>;
      if (typeof rawEntitlement.effectId !== 'string' || !rawEntitlement.effectId ||
          rawEntitlement.effectId.length > 120 ||
          !Number.isInteger(rawEntitlement.productVersion) || Number(rawEntitlement.productVersion) < 1 ||
          rawEntitlement.scope !== 'PLAYER' || rawEntitlement.license !== 'PERMANENT' ||
          !Number.isFinite(Number(rawEntitlement.grantedAtWorldSeconds)) ||
          Number(rawEntitlement.grantedAtWorldSeconds) < 0) return null;
      entitlement = {
        effectId: rawEntitlement.effectId,
        productVersion: Number(rawEntitlement.productVersion),
        scope: 'PLAYER',
        license: 'PERMANENT',
        grantedAtWorldSeconds: Number(rawEntitlement.grantedAtWorldSeconds),
      };
    }
    if ((item.kind === 'entitlement') !== Boolean(entitlement) ||
        (item.kind === 'entitlement' && item.status !== 'OWNED') ||
        (item.kind !== 'entitlement' && item.status === 'OWNED')) return null;
    const cosmeticId = typeof item.cosmeticId === 'string' && item.cosmeticId.length <= 80 ? item.cosmeticId : undefined;
    if (item.cosmeticId !== undefined && !cosmeticId) return null;
    inventoryIds.add(item.id);
    inventory.push({
      id: item.id,
      purchaseId: item.purchaseId,
      productId: item.productId,
      offerId: item.offerId,
      categoryId: item.categoryId,
      name: item.name,
      description: item.description,
      kind: item.kind as ShopInventoryEntry['kind'],
      acquiredAtWorldSeconds: Math.max(0, Number(item.acquiredAtWorldSeconds)),
      status: item.status as ShopInventoryEntry['status'],
      ...(target ? { target } : {}),
      ...(report ? { report } : {}),
      ...(service ? { service } : {}),
      ...(cosmeticId ? { cosmeticId } : {}),
      ...(entitlement ? { entitlement } : {}),
    });
  }

  const receipts: ShopPurchaseReceipt[] = [];
  const receiptIds = new Set<string>();
  for (const rawReceipt of value.receipts) {
    if (!rawReceipt || typeof rawReceipt !== 'object') return null;
    const receipt = rawReceipt as Record<string, unknown>;
    const amount = deserializeBN(receipt.amount, ZERO);
    if (typeof receipt.purchaseId !== 'string' || !receipt.purchaseId || receipt.purchaseId.length > 160 ||
        typeof receipt.idempotencyKey !== 'string' || receipt.idempotencyKey.length > 200 ||
        typeof receipt.offerId !== 'string' || receipt.offerId.length > 128 ||
        typeof receipt.productId !== 'string' || receipt.productId.length > 128 ||
        typeof receipt.productName !== 'string' || receipt.productName.length > 120 ||
        !Number.isInteger(receipt.quantity) || Number(receipt.quantity) !== 1 ||
        !isValidBN(amount) || cmp(amount, ZERO) <= 0 ||
        receipt.currency !== 'USD' ||
        typeof receipt.payerAccountCode !== 'string' || receipt.payerAccountCode.length > 120 ||
        typeof receipt.paymentTransactionId !== 'string' || receipt.paymentTransactionId.length > 200 ||
        !Number.isFinite(Number(receipt.purchasedAtWorldSeconds)) || Number(receipt.purchasedAtWorldSeconds) < 0 ||
        receipt.status !== 'COMPLETED' ||
        (receipt.pricingPolicyVersion !== undefined && (typeof receipt.pricingPolicyVersion !== 'string' || receipt.pricingPolicyVersion.length > 40)) ||
        receiptIds.has(receipt.purchaseId)) return null;
    receiptIds.add(receipt.purchaseId);
    receipts.push({
      purchaseId: receipt.purchaseId,
      idempotencyKey: receipt.idempotencyKey,
      offerId: receipt.offerId,
      productId: receipt.productId,
      productName: receipt.productName,
      quantity: 1,
      amount,
      currency: 'USD',
      payerAccountCode: receipt.payerAccountCode,
      paymentTransactionId: receipt.paymentTransactionId,
      purchasedAtWorldSeconds: Math.max(0, Number(receipt.purchasedAtWorldSeconds)),
      ...(typeof receipt.pricingPolicyVersion === 'string' ? { pricingPolicyVersion: receipt.pricingPolicyVersion } : {}),
      status: 'COMPLETED',
    });
  }

  const favoriteOfferIds = value.favoriteOfferIds
    .filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 128);
  if (favoriteOfferIds.length !== value.favoriteOfferIds.length ||
      new Set(favoriteOfferIds).size !== favoriteOfferIds.length) return null;

  const equippedCosmeticId = typeof value.equippedCosmeticId === 'string' && value.equippedCosmeticId.length <= 80
    ? value.equippedCosmeticId
    : undefined;
  const previousEmblem = typeof value.previousEmblem === 'string' && value.previousEmblem.length <= 80
    ? value.previousEmblem
    : undefined;
  if (value.previousEmblem !== undefined && !previousEmblem) return null;
  if (value.equippedCosmeticId !== undefined &&
      (!equippedCosmeticId || !inventory.some((item) => item.cosmeticId === equippedCosmeticId) || !previousEmblem)) return null;
  if (value.previousEmblem !== undefined && !equippedCosmeticId) return null;

  return {
    version: SHOP_STATE_VERSION,
    nextPurchaseSequence: Number(value.nextPurchaseSequence),
    inventory,
    receipts,
    favoriteOfferIds,
    ...(equippedCosmeticId ? { equippedCosmeticId } : {}),
    ...(previousEmblem ? { previousEmblem } : {}),
  };
}

export function reconcileShopState(shop: ShopState, finance: PersonalFinanceState): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const inventoryByPurchase = new Map<string, ShopInventoryEntry[]>();
  for (const item of shop.inventory) {
    const rows = inventoryByPurchase.get(item.purchaseId) ?? [];
    rows.push(item);
    inventoryByPurchase.set(item.purchaseId, rows);
  }

  for (const receipt of shop.receipts) {
    const transaction = finance.transactions.find((item) => item.transactionId === receipt.paymentTransactionId);
    const inventory = inventoryByPurchase.get(receipt.purchaseId) ?? [];
    if (!transaction ||
        transaction.sourceType !== 'shop-purchase' ||
        transaction.direction !== 'debit' ||
        transaction.idempotencyKey !== receipt.idempotencyKey ||
        transaction.sourceReference !== receipt.purchaseId ||
        transaction.accountCode !== receipt.payerAccountCode ||
        !eq(transaction.amount, receipt.amount) ||
        inventory.length !== 1 ||
        inventory[0].productId !== receipt.productId ||
        inventory[0].offerId !== receipt.offerId ||
        (getShopProduct(receipt.productId)?.payerPolicy === 'PERSONAL_SAVINGS' &&
          transaction.accountCode === PLAYER_CASH_ON_HAND_ACCOUNT)) {
      errors.push('receipt-reconciliation:' + receipt.purchaseId);
    }
  }
  for (const item of shop.inventory) {
    if (!shop.receipts.some((receipt) => receipt.purchaseId === item.purchaseId)) {
      errors.push('orphan-inventory:' + item.id);
    }
    if (item.kind === 'entitlement') {
      const product = getShopProduct(item.productId);
      if (!item.entitlement || item.status !== 'OWNED' ||
          (product?.entitlement && (
            product.entitlement.effectId !== item.entitlement.effectId ||
            product.entitlement.productVersion !== item.entitlement.productVersion ||
            product.entitlement.scope !== item.entitlement.scope ||
            product.entitlement.license !== item.entitlement.license
          ))) errors.push('invalid-entitlement:' + item.id);
    } else if (item.entitlement) {
      errors.push('unexpected-entitlement:' + item.id);
    }
  }
  return { ok: errors.length === 0, errors };
}
