import {
  add,
  div,
  fromNumber,
  gt,
  isNegative,
  mul,
  mulScalar,
  pow,
  sub,
  ZERO,
  type BigNum,
} from './bigNum';
import { BUSINESSES, SECTORS } from './data/industries';
import { ACQUISITION_TARGETS, CORPORATE_MERGERS, INVESTMENT_INSTRUMENTS } from './data/corporate';
import { EXPANSIONS } from './data/expansions';
import { UPGRADES } from './data/upgrades';
import { ESSENTIAL_SERVICES, PUBLIC_ADMINISTRATION_CONFIG } from './data/essentialServices';
import { RESEARCH_FACILITIES, RESEARCH_MATERIALS, RESEARCH_NODES } from './data/research';
import type { BusinessDef, SectorId } from './types';

export const GLOBAL_VALUATION_SCHEMA_VERSION = 1;
export const GLOBAL_VALUATION_BASELINE_DATE = '2026-12-25';
export const GLOBAL_VALUATION_CURRENCY = 'USD';
export const GLOBAL_VALUATION_REGION = 'GLOBAL';

export type BusinessValuationMethod =
  | 'SDE_MULTIPLE'
  | 'EBITDA_MULTIPLE'
  | 'REVENUE_MULTIPLE'
  | 'NET_ASSET_VALUE'
  | 'NOI_CAP_RATE'
  | 'DISCOUNTED_CASH_FLOW'
  | 'REPLACEMENT_COST';

export type ValuationConfidence =
  | 'USER_PROVIDED_UNVERIFIED'
  | 'SIMULATED_BASELINE'
  | 'OBSERVED'
  | 'CONTRACTUAL'
  | 'APPRAISED'
  | 'UNASSESSED';

export type AssetIntelligenceCategory =
  | 'BUSINESS_ACQUISITION'
  | 'CORPORATE_ACQUISITION'
  | 'CORPORATE_MERGER'
  | 'HOLDING_SECTOR_MERGER'
  | 'FINANCIAL_INSTRUMENT'
  | 'EXPANSION'
  | 'UPGRADE'
  | 'ESSENTIAL_INFRASTRUCTURE'
  | 'RESEARCH_FACILITY'
  | 'RESEARCH_PROJECT'
  | 'RESEARCH_MATERIAL';

export type BusinessAssetArchetype =
  | 'HOSPITALITY'
  | 'RETAIL'
  | 'INDUSTRIAL'
  | 'LOGISTICS'
  | 'REAL_ESTATE'
  | 'ENERGY'
  | 'FINANCIAL'
  | 'DIGITAL'
  | 'HEALTHCARE'
  | 'AEROSPACE'
  | 'PROFESSIONAL_SERVICE'
  | 'LOCAL_SERVICE'
  | 'UTILITY'
  | 'EDUCATION_MEDIA';

export interface BusinessValuationProfile {
  businessId: string;
  businessName: string;
  sectorId: SectorId;
  archetype: BusinessAssetArchetype;
  primaryMethod: BusinessValuationMethod;
  currency: string;
  regionId: string;
  referenceEnterpriseValue: BigNum;
  referenceRevenueMultiple: number | null;
  referenceEarningsMultiple: number | null;
  capRate: number | null;
  calibrationElasticity: number;
  confidence: ValuationConfidence;
  source: string;
  effectiveDate: string;
  notes: string[];
}

export interface BusinessReferenceQuote {
  id: string;
  businessId: string;
  amount: BigNum;
  currency: string;
  regionId: string;
  quoteKind: 'REFERENCE' | 'MARKET' | 'TRANSACTION';
  confidence: ValuationConfidence;
  source: string;
  quoteDate: string;
  effectiveFrom: string;
  notes: string[];
}

export interface BusinessReferenceQuoteUpsertResult {
  ok: boolean;
  registry: GlobalBusinessValuationRegistry;
  quote: BusinessReferenceQuote | null;
  errors: string[];
}

export interface GlobalBusinessValuationRegistry {
  schemaVersion: 1;
  businessCatalogItemCount: number;
  totalCatalogItemCount: number;
  baselineDate: string;
  defaultCurrency: string;
  defaultRegion: string;
  profiles: Record<string, BusinessValuationProfile>;
  quotes: BusinessReferenceQuote[];
  businessCount: number;
  catalogInvestmentCount: number;
}

export interface BusinessValuationInput {
  method?: BusinessValuationMethod;
  annualRevenue?: BigNum;
  annualSde?: BigNum;
  annualEbitda?: BigNum;
  netOperatingIncome?: BigNum;
  fairValueAssets?: BigNum;
  totalLiabilities?: BigNum;
  netDebt?: BigNum;
  replacementCost?: BigNum;
  projectedFreeCashFlows?: ReadonlyArray<BigNum>;
  terminalValue?: BigNum;
  discountRatePct?: number;
  earningsMultiple?: number;
  revenueMultiple?: number;
  capRate?: number;
}

export interface BusinessValuationResult {
  ok: boolean;
  method: BusinessValuationMethod;
  currency: string;
  enterpriseValue: BigNum | null;
  equityValue: BigNum | null;
  netDebt: BigNum;
  confidence: ValuationConfidence;
  warnings: string[];
  errors: string[];
}

export interface PurchasePriceAllocationInput {
  consideration: BigNum;
  landAndBuildings: BigNum;
  plantAndEquipment: BigNum;
  inventory: BigNum;
  identifiableIntangibles: BigNum;
  receivablesAndOtherAssets: BigNum;
  assumedLiabilities: BigNum;
  deferredTaxLiability?: BigNum;
  nonControllingInterest?: BigNum;
  previouslyHeldInterest?: BigNum;
}

export interface PurchasePriceAllocationResult {
  ok: boolean;
  identifiableAssets: BigNum;
  assumedLiabilities: BigNum;
  identifiableNetAssets: BigNum;
  totalDeemedConsideration: BigNum;
  goodwill: BigNum;
  bargainPurchaseGain: BigNum;
  errors: string[];
}

export interface ReplacementAssetCostInput {
  unitReplacementCost: BigNum;
  quantity: BigNum;
  engineeringAndInstallation: BigNum;
  logisticsAndPermits: BigNum;
  contingencyPct: number;
  conditionPct: number;
  obsolescencePct: number;
}

export interface ReplacementAssetCostResult {
  ok: boolean;
  grossReplacementCost: BigNum;
  contingency: BigNum;
  replacementCost: BigNum;
  conditionAdjustedValue: BigNum;
  errors: string[];
}

export interface CatalogInvestmentRecord {
  id: string;
  name: string;
  category: AssetIntelligenceCategory;
  currency: string;
  referenceCost: BigNum;
  confidence: ValuationConfidence;
  source: string;
  appraisalStatus: 'NOT_APPRAISED' | 'REFERENCE_ONLY';
}

export interface CatalogInvestmentQuote {
  id: string;
  category: AssetIntelligenceCategory;
  amount: BigNum;
  currency: string;
  regionId: string;
  confidence: ValuationConfidence;
  source: string;
  appraisalStatus: 'NOT_APPRAISED' | 'REFERENCE_ONLY';
  notes: string[];
}

interface SectorCalibration {
  anchorPrice: number;
  elasticity: number;
  archetype: BusinessAssetArchetype;
  method: BusinessValuationMethod;
  earningsMultiple: number | null;
  revenueMultiple: number | null;
  capRate: number | null;
  confidence: ValuationConfidence;
  source: string;
}

const SECTOR_CALIBRATION: Record<SectorId, SectorCalibration> = {
  food: {
    anchorPrice: 235_000, elasticity: 0.38, archetype: 'HOSPITALITY',
    method: 'SDE_MULTIPLE', earningsMultiple: 2.39, revenueMultiple: 0.4, capRate: null,
    confidence: 'USER_PROVIDED_UNVERIFIED',
    source: 'User-provided 2026 restaurant turnkey benchmark; not independently verified.',
  },
  retail: {
    anchorPrice: 180_000, elasticity: 0.34, archetype: 'RETAIL',
    method: 'EBITDA_MULTIPLE', earningsMultiple: 4.5, revenueMultiple: 0.4, capRate: null,
    confidence: 'SIMULATED_BASELINE', source: 'Internal sector calibration; not an observed market quote.',
  },
  manufacturing: {
    anchorPrice: 1_500_000, elasticity: 0.38, archetype: 'INDUSTRIAL',
    method: 'EBITDA_MULTIPLE', earningsMultiple: 5.5, revenueMultiple: null, capRate: null,
    confidence: 'SIMULATED_BASELINE', source: 'Internal industrial-sector calibration; not an observed market quote.',
  },
  logistics: {
    anchorPrice: 400_000, elasticity: 0.36, archetype: 'LOGISTICS',
    method: 'EBITDA_MULTIPLE', earningsMultiple: 5, revenueMultiple: null, capRate: null,
    confidence: 'SIMULATED_BASELINE', source: 'Internal logistics-sector calibration; not an observed market quote.',
  },
  realestate: {
    anchorPrice: 1_000_000, elasticity: 0.42, archetype: 'REAL_ESTATE',
    method: 'NOI_CAP_RATE', earningsMultiple: null, revenueMultiple: null, capRate: 0.06,
    confidence: 'SIMULATED_BASELINE', source: 'Internal real-estate calibration; property-level NOI and location are still required.',
  },
  finance: {
    anchorPrice: 1_500_000, elasticity: 0.34, archetype: 'FINANCIAL',
    method: 'NET_ASSET_VALUE', earningsMultiple: null, revenueMultiple: null, capRate: null,
    confidence: 'SIMULATED_BASELINE', source: 'Internal financial-sector calibration; regulatory capital and portfolio quality are not yet appraised.',
  },
  tech: {
    anchorPrice: 750_000, elasticity: 0.40, archetype: 'DIGITAL',
    method: 'REVENUE_MULTIPLE', earningsMultiple: null, revenueMultiple: 6, capRate: null,
    confidence: 'SIMULATED_BASELINE', source: 'Internal digital-sector calibration; ARR, churn and retention inputs are still required.',
  },
  energy: {
    anchorPrice: 5_000_000, elasticity: 0.42, archetype: 'ENERGY',
    method: 'DISCOUNTED_CASH_FLOW', earningsMultiple: null, revenueMultiple: null, capRate: null,
    confidence: 'SIMULATED_BASELINE', source: 'Internal energy-sector calibration; contracted generation and project cash flows are still required.',
  },
  healthcare: {
    anchorPrice: 1_200_000, elasticity: 0.42, archetype: 'HEALTHCARE',
    method: 'EBITDA_MULTIPLE', earningsMultiple: 7, revenueMultiple: null, capRate: null,
    confidence: 'SIMULATED_BASELINE', source: 'Internal healthcare calibration; licensing, reimbursement and facility evidence are still required.',
  },
  // Phase 1 compatibility; Phase 7 replaces this inherited anchor with dedicated archetype valuation.
  frontier_biotech: {
    anchorPrice: 1_200_000, elasticity: 0.42, archetype: 'HEALTHCARE',
    method: 'EBITDA_MULTIPLE', earningsMultiple: 7, revenueMultiple: null, capRate: null,
    confidence: 'SIMULATED_BASELINE', source: 'Inherited Life Sciences baseline; dedicated Frontier valuation is deferred to Phase 7.',
  },
  aerospace: {
    anchorPrice: 25_000_000, elasticity: 0.56, archetype: 'AEROSPACE',
    method: 'REPLACEMENT_COST', earningsMultiple: null, revenueMultiple: null, capRate: null,
    confidence: 'SIMULATED_BASELINE', source: 'Internal frontier-industry cost model; no public-company market comparable is asserted.',
  },
  professional: {
    anchorPrice: 75_000, elasticity: 0.34, archetype: 'PROFESSIONAL_SERVICE',
    method: 'SDE_MULTIPLE', earningsMultiple: 2.5, revenueMultiple: null, capRate: null,
    confidence: 'SIMULATED_BASELINE', source: 'Internal professional-services calibration; client concentration and owner dependence are not appraised.',
  },
  services: {
    anchorPrice: 60_000, elasticity: 0.34, archetype: 'LOCAL_SERVICE',
    method: 'SDE_MULTIPLE', earningsMultiple: 2.5, revenueMultiple: null, capRate: null,
    confidence: 'SIMULATED_BASELINE', source: 'Internal local-services calibration; owner dependence and transferable goodwill are not appraised.',
  },
  utilities: {
    anchorPrice: 2_000_000, elasticity: 0.42, archetype: 'UTILITY',
    method: 'DISCOUNTED_CASH_FLOW', earningsMultiple: null, revenueMultiple: null, capRate: null,
    confidence: 'SIMULATED_BASELINE', source: 'Internal utility calibration; tariff, concession and regulated-asset inputs are still required.',
  },
  education_media: {
    anchorPrice: 50_000, elasticity: 0.34, archetype: 'EDUCATION_MEDIA',
    method: 'EBITDA_MULTIPLE', earningsMultiple: 4, revenueMultiple: null, capRate: null,
    confidence: 'SIMULATED_BASELINE', source: 'Internal education/media calibration; enrollment, rights and recurring contracts are not appraised.',
  },
};

function validNonNegative(value: BigNum): boolean {
  return Number.isFinite(value.m) && Number.isFinite(value.e) && !isNegative(value);
}

function sum(values: ReadonlyArray<BigNum>): BigNum {
  return values.reduce((total, value) => add(total, value), ZERO);
}

function firstBusinessBySector(): Partial<Record<SectorId, BusinessDef>> {
  const first: Partial<Record<SectorId, BusinessDef>> = {};
  for (const business of BUSINESSES) {
    if (!first[business.sectorId]) first[business.sectorId] = business;
  }
  return first;
}

const FIRST_BUSINESS = firstBusinessBySector();

function buildBusinessProfile(business: BusinessDef): BusinessValuationProfile {
  const calibration = SECTOR_CALIBRATION[business.sectorId];
  const first = FIRST_BUSINESS[business.sectorId];
  const legacyAnchor = first?.baseCost ?? business.baseCost;
  const relativeLegacyScale = div(business.baseCost, legacyAnchor);
  const tierScale = pow(relativeLegacyScale, calibration.elasticity);
  const referenceEnterpriseValue = mulScalar(tierScale, calibration.anchorPrice);
  const isDirectRestaurantBenchmark = business.id === 'restaurant';
  const confidence: ValuationConfidence = calibration.confidence === 'USER_PROVIDED_UNVERIFIED' && !isDirectRestaurantBenchmark
    ? 'SIMULATED_BASELINE'
    : calibration.confidence;
  const source = isDirectRestaurantBenchmark
    ? calibration.source
    : calibration.confidence === 'USER_PROVIDED_UNVERIFIED'
      ? 'Derived simulation baseline from the user-provided Restaurant anchor using compressed legacy sector-tier scale; not an observed market quote.'
      : calibration.source;
  return {
    businessId: business.id,
    businessName: business.name,
    sectorId: business.sectorId,
    archetype: calibration.archetype,
    primaryMethod: calibration.method,
    currency: GLOBAL_VALUATION_CURRENCY,
    regionId: GLOBAL_VALUATION_REGION,
    referenceEnterpriseValue,
    referenceRevenueMultiple: calibration.revenueMultiple,
    referenceEarningsMultiple: calibration.earningsMultiple,
    capRate: calibration.capRate,
    calibrationElasticity: calibration.elasticity,
    confidence,
    source,
    effectiveDate: GLOBAL_VALUATION_BASELINE_DATE,
    notes: [
      'Reference price is a deterministic simulation calibration, not an independently verified business-market transaction.',
      'Country-specific valuation requires a regional comparable, functional currency, tax and legal-jurisdiction inputs.',
      'The legacy sector-tier scale is compressed and retained only as a relative progression index.',
    ],
  };
}

export function createGlobalBusinessValuationRegistry(): GlobalBusinessValuationRegistry {
  const profiles: Record<string, BusinessValuationProfile> = {};
  const quotes: BusinessReferenceQuote[] = [];
  for (const business of BUSINESSES) {
    const profile = buildBusinessProfile(business);
    profiles[business.id] = profile;
    quotes.push({
      id: 'business-reference:' + business.id + ':GLOBAL:USD',
      businessId: business.id,
      amount: profile.referenceEnterpriseValue,
      currency: profile.currency,
      regionId: profile.regionId,
      quoteKind: 'REFERENCE',
      confidence: profile.confidence,
      source: profile.source,
      quoteDate: GLOBAL_VALUATION_BASELINE_DATE,
      effectiveFrom: GLOBAL_VALUATION_BASELINE_DATE,
      notes: profile.notes,
    });
  }
  const catalogInvestmentCount =
    ACQUISITION_TARGETS.length +
    CORPORATE_MERGERS.length +
    SECTORS.length +
    INVESTMENT_INSTRUMENTS.length +
    EXPANSIONS.length +
    UPGRADES.length +
    ESSENTIAL_SERVICES.length +
    RESEARCH_FACILITIES.length +
    RESEARCH_NODES.length +
    RESEARCH_MATERIALS.length +
    1; // Public administration center.
  return {
    schemaVersion: GLOBAL_VALUATION_SCHEMA_VERSION,
    baselineDate: GLOBAL_VALUATION_BASELINE_DATE,
    defaultCurrency: GLOBAL_VALUATION_CURRENCY,
    defaultRegion: GLOBAL_VALUATION_REGION,
    profiles,
    quotes,
    businessCount: Object.keys(profiles).length,
    businessCatalogItemCount: Object.keys(profiles).length,
    catalogInvestmentCount,
    totalCatalogItemCount: Object.keys(profiles).length + catalogInvestmentCount,
  };
}

export const GLOBAL_BUSINESS_VALUATION_REGISTRY = createGlobalBusinessValuationRegistry();

export function getBusinessValuationProfile(businessId: string): BusinessValuationProfile | null {
  return GLOBAL_BUSINESS_VALUATION_REGISTRY.profiles[businessId] ?? null;
}

function isIsoCalendarDate(value: string): boolean {
  if (value.length !== 10 || value[4] !== '-' || value[7] !== '-') return false;
  const digits = value.slice(0, 4) + value.slice(5, 7) + value.slice(8, 10);
  if (!/^[0-9]{8}$/.test(digits)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysPerMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= daysPerMonth[month - 1];
}

function isCurrencyCode(value: string): boolean {
  return /^[A-Z]{3}$/.test(value);
}

export function resolveBusinessReferenceQuote(
  businessId: string,
  regionId = GLOBAL_VALUATION_REGION,
  regionalQuotes: ReadonlyArray<BusinessReferenceQuote> = GLOBAL_BUSINESS_VALUATION_REGISTRY.quotes
): BusinessReferenceQuote | null {
  const profile = getBusinessValuationProfile(businessId);
  if (!profile) return null;
  const requestedRegion = regionId.trim().toUpperCase() || GLOBAL_VALUATION_REGION;
  const candidates = regionalQuotes.filter((quote) => quote.businessId === businessId);
  const compareRecency = (a: BusinessReferenceQuote, b: BusinessReferenceQuote) =>
    b.effectiveFrom.localeCompare(a.effectiveFrom) ||
    b.quoteDate.localeCompare(a.quoteDate) ||
    ({ TRANSACTION: 3, MARKET: 2, REFERENCE: 1 }[b.quoteKind] -
      { TRANSACTION: 3, MARKET: 2, REFERENCE: 1 }[a.quoteKind]);
  const exact = candidates
    .filter((quote) => quote.regionId.toUpperCase() === requestedRegion)
    .sort(compareRecency)[0];
  const global = candidates
    .filter((quote) => quote.regionId === GLOBAL_VALUATION_REGION)
    .sort(compareRecency)[0];
  return exact ?? global ?? null;
}

export function getBusinessAcquisitionReferencePrice(
  businessId: string,
  regionId = GLOBAL_VALUATION_REGION,
  regionalQuotes: ReadonlyArray<BusinessReferenceQuote> = GLOBAL_BUSINESS_VALUATION_REGISTRY.quotes
): BigNum {
  return resolveBusinessReferenceQuote(businessId, regionId, regionalQuotes)?.amount ?? ZERO;
}

export function upsertBusinessReferenceQuote(
  registry: GlobalBusinessValuationRegistry,
  input: BusinessReferenceQuote
): BusinessReferenceQuoteUpsertResult {
  const errors: string[] = [];
  const business = BUSINESSES.find((item) => item.id === input.businessId);
  const normalized: BusinessReferenceQuote = {
    ...input,
    id: input.id.trim(),
    businessId: input.businessId.trim(),
    currency: input.currency.trim().toUpperCase(),
    regionId: input.regionId.trim().toUpperCase(),
    source: input.source.trim(),
    quoteDate: input.quoteDate.trim(),
    effectiveFrom: input.effectiveFrom.trim(),
    notes: input.notes.map((note) => note.trim()).filter(Boolean),
  };

  if (!business) errors.push('Quote references an unknown business.');
  if (!normalized.id || normalized.id.length > 128) errors.push('Quote ID must contain 1–128 characters.');
  if (!validNonNegative(normalized.amount) || !gt(normalized.amount, ZERO)) errors.push('Quote amount must be finite and greater than zero.');
  if (!isCurrencyCode(normalized.currency)) errors.push('Quote currency must be a three-letter ISO-style code.');
  if (!/^[A-Z0-9][A-Z0-9_-]{1,15}$/.test(normalized.regionId)) errors.push('Quote region must be a 2–16 character uppercase region code.');
  if (!normalized.source || normalized.source.length > 500) errors.push('Quote source must contain 1–500 characters.');
  if (!isIsoCalendarDate(normalized.quoteDate)) errors.push('Quote date must be a valid YYYY-MM-DD calendar date.');
  if (!isIsoCalendarDate(normalized.effectiveFrom)) errors.push('Quote effective-from date must be a valid YYYY-MM-DD calendar date.');
  if (!['REFERENCE', 'MARKET', 'TRANSACTION'].includes(normalized.quoteKind)) errors.push('Unsupported business quote kind.');
  if (!['USER_PROVIDED_UNVERIFIED', 'SIMULATED_BASELINE', 'OBSERVED', 'CONTRACTUAL', 'APPRAISED', 'UNASSESSED'].includes(normalized.confidence)) errors.push('Unsupported quote confidence level.');

  if (errors.length) return { ok: false, registry, quote: null, errors };

  // Upsert is deterministic by quote ID. A correction replaces only the same
  // source/region quote; all independent source records remain in the history.
  const nextRegistry: GlobalBusinessValuationRegistry = {
    ...registry,
    quotes: [
      ...registry.quotes.filter((quote) => quote.id !== normalized.id),
      normalized,
    ],
  };
  const registryErrors = validateGlobalBusinessValuationRegistry(nextRegistry);
  if (registryErrors.length) {
    return { ok: false, registry, quote: null, errors: registryErrors };
  }
  return { ok: true, registry: nextRegistry, quote: normalized, errors: [] };
}

export function getBusinessReferenceCurrencyCompatible(
  businessId: string,
  transactionCurrency: string,
  regionId = GLOBAL_VALUATION_REGION,
  regionalQuotes: ReadonlyArray<BusinessReferenceQuote> = GLOBAL_BUSINESS_VALUATION_REGISTRY.quotes
): boolean {
  return (resolveBusinessReferenceQuote(businessId, regionId, regionalQuotes)?.currency ?? '').toUpperCase()
    === transactionCurrency.trim().toUpperCase();
}

export function validateGlobalBusinessValuationRegistry(
  registry: GlobalBusinessValuationRegistry = GLOBAL_BUSINESS_VALUATION_REGISTRY
): string[] {
  const errors: string[] = [];
  const businessIds = new Set(BUSINESSES.map((business) => business.id));
  if (registry.schemaVersion !== GLOBAL_VALUATION_SCHEMA_VERSION) errors.push('Unsupported valuation registry schema version.');
  if (registry.businessCount !== BUSINESSES.length) errors.push('Registry business count does not match the canonical business catalogue.');
  if (Object.keys(registry.profiles).length !== BUSINESSES.length) errors.push('Every canonical business must have exactly one valuation profile.');
  for (const id of businessIds) {
    const profile = registry.profiles[id];
    if (!profile) {
      errors.push('Missing valuation profile: ' + id);
      continue;
    }
    if (profile.businessId !== id || profile.currency !== GLOBAL_VALUATION_CURRENCY) errors.push('Business profile identity or currency mismatch: ' + id);
    if (!validNonNegative(profile.referenceEnterpriseValue) || !gt(profile.referenceEnterpriseValue, ZERO)) errors.push('Invalid reference enterprise value: ' + id);
    if (!SECTOR_CALIBRATION[profile.sectorId]) errors.push('Missing sector calibration: ' + id);
  }
  const quoteIds = new Set<string>();
  for (const quote of registry.quotes) {
    if (quoteIds.has(quote.id)) errors.push('Duplicate business quote ID: ' + quote.id);
    quoteIds.add(quote.id);
    if (!businessIds.has(quote.businessId)) errors.push('Quote references unknown business: ' + quote.id);
    if (!validNonNegative(quote.amount) || !gt(quote.amount, ZERO)) errors.push('Invalid business quote amount: ' + quote.id);
    if (!isCurrencyCode(quote.currency)) errors.push('Invalid quote currency code: ' + quote.id);
    if (!/^[A-Z0-9][A-Z0-9_-]{1,15}$/.test(quote.regionId)) errors.push('Invalid quote region code: ' + quote.id);
    if (!quote.source.trim()) errors.push('Missing quote provenance: ' + quote.id);
    if (!isIsoCalendarDate(quote.quoteDate) || !isIsoCalendarDate(quote.effectiveFrom)) errors.push('Invalid quote date: ' + quote.id);
  }
  return errors;
}

function discountedCashFlow(cashFlows: ReadonlyArray<BigNum>, terminalValue: BigNum, discountRatePct: number): BigNum {
  const discount = discountRatePct / 100;
  let total = ZERO;
  for (let index = 0; index < cashFlows.length; index += 1) {
    total = add(total, div(cashFlows[index], pow(fromNumber(1 + discount), index + 1)));
  }
  if (gt(terminalValue, ZERO)) {
    total = add(total, div(terminalValue, pow(fromNumber(1 + discount), cashFlows.length)));
  }
  return total;
}

export function calculateBusinessValuation(
  input: BusinessValuationInput,
  profileOrBusinessId?: BusinessValuationProfile | string
): BusinessValuationResult {
  const profile = typeof profileOrBusinessId === 'string'
    ? getBusinessValuationProfile(profileOrBusinessId)
    : profileOrBusinessId;
  const method = input.method ?? profile?.primaryMethod ?? 'EBITDA_MULTIPLE';
  const currency = profile?.currency ?? GLOBAL_VALUATION_CURRENCY;
  const errors: string[] = [];
  const warnings: string[] = [];
  const netDebt = input.netDebt ?? ZERO;
  if (!Number.isFinite(netDebt.m) || !Number.isFinite(netDebt.e)) errors.push('Net debt must be finite.');
  const nonNegativeInputs = [
    input.annualRevenue,
    input.fairValueAssets,
    input.totalLiabilities,
    input.replacementCost,
    input.terminalValue,
  ].filter((value): value is BigNum => value !== undefined);
  const signedOperatingInputs = [
    input.annualSde,
    input.annualEbitda,
    input.netOperatingIncome,
    ...(input.projectedFreeCashFlows ?? []),
  ].filter((value): value is BigNum => value !== undefined);
  if (nonNegativeInputs.some((value) => !validNonNegative(value))) errors.push('Asset, revenue and terminal-value inputs must be finite and non-negative.');
  if (signedOperatingInputs.some((value) => !Number.isFinite(value.m) || !Number.isFinite(value.e))) errors.push('Earnings and forecast cash-flow inputs must be finite.');
  let enterpriseValue: BigNum | null = null;
  let directEquityValue: BigNum | null = null;

  if (method === 'SDE_MULTIPLE') {
    if (!input.annualSde) errors.push('SDE valuation requires annual seller discretionary earnings.');
    else {
      const multiple = input.earningsMultiple ?? profile?.referenceEarningsMultiple ?? 2.39;
      if (!Number.isFinite(multiple) || multiple <= 0) errors.push('SDE multiple must be positive.');
      else enterpriseValue = mulScalar(input.annualSde, multiple);
    }
  } else if (method === 'EBITDA_MULTIPLE') {
    if (!input.annualEbitda) errors.push('EBITDA valuation requires annual EBITDA.');
    else {
      const multiple = input.earningsMultiple ?? profile?.referenceEarningsMultiple ?? 5;
      if (!Number.isFinite(multiple) || multiple <= 0) errors.push('EBITDA multiple must be positive.');
      else enterpriseValue = mulScalar(input.annualEbitda, multiple);
    }
  } else if (method === 'REVENUE_MULTIPLE') {
    if (!input.annualRevenue) errors.push('Revenue-multiple valuation requires annual revenue.');
    else {
      const multiple = input.revenueMultiple ?? profile?.referenceRevenueMultiple;
      if (!multiple || !Number.isFinite(multiple) || multiple <= 0) errors.push('A positive revenue multiple is required.');
      else enterpriseValue = mulScalar(input.annualRevenue, multiple);
    }
  } else if (method === 'NET_ASSET_VALUE') {
    if (!input.fairValueAssets || !input.totalLiabilities) errors.push('NAV valuation requires fair-value assets and total liabilities.');
    else {
      directEquityValue = sub(input.fairValueAssets, input.totalLiabilities);
      enterpriseValue = add(directEquityValue, netDebt);
    }
  } else if (method === 'NOI_CAP_RATE') {
    if (!input.netOperatingIncome) errors.push('Capitalization-rate valuation requires stabilized net operating income.');
    else {
      const capRate = input.capRate ?? profile?.capRate;
      if (!capRate || !Number.isFinite(capRate) || capRate <= 0 || capRate > 1) errors.push('A valid capitalization rate between 0 and 100% is required.');
      else enterpriseValue = div(input.netOperatingIncome, fromNumber(capRate));
    }
  } else if (method === 'DISCOUNTED_CASH_FLOW') {
    const rate = input.discountRatePct;
    if (!input.projectedFreeCashFlows?.length) errors.push('DCF valuation requires projected free cash flows.');
    if (rate === undefined || !Number.isFinite(rate) || rate <= -100) errors.push('DCF valuation requires a discount rate greater than -100%.');
    if (!errors.length) enterpriseValue = discountedCashFlow(input.projectedFreeCashFlows ?? [], input.terminalValue ?? ZERO, rate as number);
  } else if (method === 'REPLACEMENT_COST') {
    if (!input.replacementCost) errors.push('Replacement-cost valuation requires an evidenced replacement-cost estimate.');
    else enterpriseValue = input.replacementCost;
  }

  if (profile?.confidence === 'SIMULATED_BASELINE' || profile?.confidence === 'USER_PROVIDED_UNVERIFIED') {
    warnings.push('The profile reference is a simulation baseline or user-provided unverified benchmark, not an observed appraisal.');
  }
  if (!profile) warnings.push('No sector-specific valuation profile was supplied; the selected method uses explicit inputs only.');
  if (enterpriseValue && isNegative(enterpriseValue)) warnings.push('Enterprise value is negative; review liabilities, cash flows and going-concern assumptions.');
  if (errors.length || !enterpriseValue) {
    return { ok: false, method, currency, enterpriseValue: null, equityValue: null, netDebt, confidence: 'UNASSESSED', warnings, errors };
  }
  return {
    ok: true,
    method,
    currency,
    enterpriseValue,
    equityValue: directEquityValue ?? sub(enterpriseValue, netDebt),
    netDebt,
    confidence: profile?.confidence ?? 'UNASSESSED',
    warnings,
    errors: [],
  };
}

export function calculatePurchasePriceAllocation(input: PurchasePriceAllocationInput): PurchasePriceAllocationResult {
  const assetValues = [
    input.landAndBuildings,
    input.plantAndEquipment,
    input.inventory,
    input.identifiableIntangibles,
    input.receivablesAndOtherAssets,
  ];
  const liabilities = [
    input.assumedLiabilities,
    input.deferredTaxLiability ?? ZERO,
  ];
  const allAmounts = [input.consideration, ...assetValues, ...liabilities, input.nonControllingInterest ?? ZERO, input.previouslyHeldInterest ?? ZERO];
  const errors: string[] = [];
  if (allAmounts.some((value) => !validNonNegative(value))) errors.push('Purchase-price allocation inputs must be finite and non-negative.');
  const identifiableAssets = sum(assetValues);
  const assumedLiabilities = sum(liabilities);
  const identifiableNetAssets = sub(identifiableAssets, assumedLiabilities);
  const totalDeemedConsideration = sum([input.consideration, input.nonControllingInterest ?? ZERO, input.previouslyHeldInterest ?? ZERO]);
  const difference = sub(totalDeemedConsideration, identifiableNetAssets);
  const goodwill = gt(difference, ZERO) ? difference : ZERO;
  const bargainPurchaseGain = isNegative(difference) ? sub(ZERO, difference) : ZERO;
  return {
    ok: errors.length === 0,
    identifiableAssets,
    assumedLiabilities,
    identifiableNetAssets,
    totalDeemedConsideration,
    goodwill,
    bargainPurchaseGain,
    errors,
  };
}

export function calculateReplacementAssetCost(input: ReplacementAssetCostInput): ReplacementAssetCostResult {
  const errors: string[] = [];
  if (!validNonNegative(input.unitReplacementCost) || !validNonNegative(input.quantity) ||
      !validNonNegative(input.engineeringAndInstallation) || !validNonNegative(input.logisticsAndPermits)) {
    errors.push('Replacement cost, quantity, installation and logistics amounts must be finite and non-negative.');
  }
  if (!Number.isFinite(input.contingencyPct) || input.contingencyPct < 0 || input.contingencyPct > 100) errors.push('Contingency must be between 0 and 100%.');
  if (!Number.isFinite(input.conditionPct) || input.conditionPct < 0 || input.conditionPct > 100) errors.push('Asset condition must be between 0 and 100%.');
  if (!Number.isFinite(input.obsolescencePct) || input.obsolescencePct < 0 || input.obsolescencePct > 100) errors.push('Obsolescence must be between 0 and 100%.');
  const coreReplacement = mul(input.unitReplacementCost, input.quantity);
  const grossReplacementCost = add(add(coreReplacement, input.engineeringAndInstallation), input.logisticsAndPermits);
  const contingency = mulScalar(grossReplacementCost, input.contingencyPct / 100);
  const replacementCost = add(grossReplacementCost, contingency);
  const conditionAdjustedValue = mulScalar(
    mulScalar(replacementCost, input.conditionPct / 100),
    1 - input.obsolescencePct / 100
  );
  return {
    ok: errors.length === 0,
    grossReplacementCost,
    contingency,
    replacementCost,
    conditionAdjustedValue,
    errors,
  };
}

export function buildGlobalAssetIntelligenceCatalog(): CatalogInvestmentRecord[] {
  const entries: CatalogInvestmentRecord[] = [];
  for (const business of BUSINESSES) {
    const quote = getBusinessAcquisitionReferencePrice(business.id);
    const profile = getBusinessValuationProfile(business.id);
    entries.push({
      id: 'business:' + business.id,
      name: business.name,
      category: 'BUSINESS_ACQUISITION',
      currency: GLOBAL_VALUATION_CURRENCY,
      referenceCost: quote,
      confidence: profile?.confidence ?? 'UNASSESSED',
      source: profile?.source ?? 'No valuation profile.',
      appraisalStatus: 'REFERENCE_ONLY',
    });
  }
  for (const item of ACQUISITION_TARGETS) entries.push({
    id: 'corporate-acquisition:' + item.id, name: item.name, category: 'CORPORATE_ACQUISITION',
    currency: GLOBAL_VALUATION_CURRENCY, referenceCost: item.cost, confidence: 'SIMULATED_BASELINE',
    source: 'Existing strategic acquisition scenario price; not independently appraised.', appraisalStatus: 'NOT_APPRAISED',
  });
  for (const item of CORPORATE_MERGERS) entries.push({
    id: 'corporate-merger:' + item.id, name: item.name, category: 'CORPORATE_MERGER',
    currency: GLOBAL_VALUATION_CURRENCY, referenceCost: item.cost, confidence: 'SIMULATED_BASELINE',
    source: 'Existing strategic integration scenario cost; not a business goodwill appraisal.', appraisalStatus: 'NOT_APPRAISED',
  });
  for (const sector of SECTORS) entries.push({
    id: 'holding-sector-merger:' + sector.id, name: sector.name + ' Holding Merger', category: 'HOLDING_SECTOR_MERGER',
    currency: GLOBAL_VALUATION_CURRENCY,
    referenceCost: fromNumber(Math.pow(10, 4 + sector.order * 1.5)),
    confidence: 'SIMULATED_BASELINE',
    source: 'Existing holding-governance progression cost; not a business acquisition valuation.', appraisalStatus: 'NOT_APPRAISED',
  });
  for (const item of INVESTMENT_INSTRUMENTS) entries.push({
    id: 'financial-instrument:' + item.id, name: item.name, category: 'FINANCIAL_INSTRUMENT',
    currency: GLOBAL_VALUATION_CURRENCY, referenceCost: item.unitSize, confidence: 'SIMULATED_BASELINE',
    source: 'Nominal investment lot size, not an independent valuation or live security quote.', appraisalStatus: 'REFERENCE_ONLY',
  });
  for (const item of EXPANSIONS) entries.push({
    id: 'expansion:' + item.id, name: item.name, category: 'EXPANSION',
    currency: GLOBAL_VALUATION_CURRENCY, referenceCost: item.cost, confidence: 'SIMULATED_BASELINE',
    source: 'Existing strategic expansion scenario cost; project cost drivers are not yet evidenced.', appraisalStatus: 'NOT_APPRAISED',
  });
  for (const item of UPGRADES) entries.push({
    id: 'upgrade:' + item.id, name: item.name, category: 'UPGRADE',
    currency: GLOBAL_VALUATION_CURRENCY, referenceCost: item.cost, confidence: 'SIMULATED_BASELINE',
    source: 'Existing technology or capability unlock scenario cost; not an independent asset appraisal.', appraisalStatus: 'NOT_APPRAISED',
  });
  for (const item of ESSENTIAL_SERVICES) entries.push({
    id: 'essential-service:' + item.id, name: item.name, category: 'ESSENTIAL_INFRASTRUCTURE',
    currency: GLOBAL_VALUATION_CURRENCY, referenceCost: item.baseCapex, confidence: 'SIMULATED_BASELINE',
    source: 'Existing service-facility CAPEX baseline; local capacity and engineering bill of quantities are not yet evidenced.', appraisalStatus: 'NOT_APPRAISED',
  });
  entries.push({
    id: 'essential-service:public_administration_center',
    name: 'Public Administration Center',
    category: 'ESSENTIAL_INFRASTRUCTURE',
    currency: GLOBAL_VALUATION_CURRENCY,
    referenceCost: fromNumber(PUBLIC_ADMINISTRATION_CONFIG.baseConstructionCost),
    confidence: 'SIMULATED_BASELINE',
    source: 'Existing public administration construction scenario cost; not a local engineering estimate.',
    appraisalStatus: 'NOT_APPRAISED',
  });
  for (const item of RESEARCH_FACILITIES) entries.push({
    id: 'research-facility:' + item.id, name: item.name, category: 'RESEARCH_FACILITY',
    currency: GLOBAL_VALUATION_CURRENCY, referenceCost: item.cost, confidence: 'SIMULATED_BASELINE',
    source: 'Existing research facility scenario cost; construction and equipment quotes are not yet evidenced.', appraisalStatus: 'NOT_APPRAISED',
  });
  for (const item of RESEARCH_NODES) entries.push({
    id: 'research-project:' + item.id, name: item.name, category: 'RESEARCH_PROJECT',
    currency: GLOBAL_VALUATION_CURRENCY, referenceCost: item.cashCost, confidence: 'SIMULATED_BASELINE',
    source: 'Existing R&D development scenario cost; labor, IP and material costs require project-level evidence.', appraisalStatus: 'NOT_APPRAISED',
  });
  for (const item of RESEARCH_MATERIALS) entries.push({
    id: 'research-material:' + item.id, name: item.name, category: 'RESEARCH_MATERIAL',
    currency: GLOBAL_VALUATION_CURRENCY, referenceCost: item.unitPrice, confidence: 'SIMULATED_BASELINE',
    source: 'Existing simulated unit price; supplier, grade, delivery basis and effective date are not observed.', appraisalStatus: 'NOT_APPRAISED',
  });
  return entries;
}

export const GLOBAL_ASSET_INTELLIGENCE_CATALOG = buildGlobalAssetIntelligenceCatalog();

export function validateGlobalAssetIntelligenceCatalog(
  catalog: ReadonlyArray<CatalogInvestmentRecord> = GLOBAL_ASSET_INTELLIGENCE_CATALOG
): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const item of catalog) {
    if (!item.id || ids.has(item.id)) errors.push('Catalog IDs must be non-empty and unique: ' + item.id);
    ids.add(item.id);
    if (!validNonNegative(item.referenceCost)) errors.push('Catalog reference cost is invalid: ' + item.id);
    if (!item.name.trim() || !item.source.trim()) errors.push('Catalog item provenance is incomplete: ' + item.id);
  }
  return errors;
}

const CATALOG_PREFIX: Record<AssetIntelligenceCategory, string> = {
  BUSINESS_ACQUISITION: 'business',
  CORPORATE_ACQUISITION: 'corporate-acquisition',
  CORPORATE_MERGER: 'corporate-merger',
  HOLDING_SECTOR_MERGER: 'holding-sector-merger',
  FINANCIAL_INSTRUMENT: 'financial-instrument',
  EXPANSION: 'expansion',
  UPGRADE: 'upgrade',
  ESSENTIAL_INFRASTRUCTURE: 'essential-service',
  RESEARCH_FACILITY: 'research-facility',
  RESEARCH_PROJECT: 'research-project',
  RESEARCH_MATERIAL: 'research-material',
};

export function getCatalogInvestmentQuote(
  category: AssetIntelligenceCategory,
  id: string,
  referenceAmount: BigNum,
  currency = GLOBAL_VALUATION_CURRENCY,
  regionId = GLOBAL_VALUATION_REGION
): CatalogInvestmentQuote {
  const item = GLOBAL_ASSET_INTELLIGENCE_CATALOG.find(
    (candidate) => candidate.id === CATALOG_PREFIX[category] + ':' + id
  );
  const resolvedCurrency = item?.currency ?? currency.toUpperCase();
  return {
    id: CATALOG_PREFIX[category] + ':' + id + ':' + regionId.toUpperCase() + ':' + resolvedCurrency,
    category,
    // Keep dynamic progression (for example the nth infrastructure facility) while routing
    // every amount through a catalog record with explicit provenance.
    amount: referenceAmount,
    currency: resolvedCurrency,
    regionId: item ? GLOBAL_VALUATION_REGION : regionId.toUpperCase(),
    confidence: item?.confidence ?? 'UNASSESSED',
    source: item?.source ?? 'No catalog record found; caller supplied the scenario amount without an appraisal.',
    appraisalStatus: item?.appraisalStatus ?? 'NOT_APPRAISED',
    notes: [
      'This quote retains the caller-supplied scenario amount and dynamic progression until supported market, contract or project-cost evidence is supplied.',
      'No currency conversion is applied. Quote and transaction currencies must match.',
    ],
  };
}

export function isCatalogInvestmentCurrencyCompatible(
  category: AssetIntelligenceCategory,
  id: string,
  referenceAmount: BigNum,
  transactionCurrency: string
): boolean {
  return getCatalogInvestmentQuote(category, id, referenceAmount).currency.toUpperCase() === transactionCurrency.trim().toUpperCase();
}

export function getCatalogInvestmentPrice(
  category: AssetIntelligenceCategory,
  id: string,
  referenceAmount: BigNum,
  currency = GLOBAL_VALUATION_CURRENCY,
  regionId = GLOBAL_VALUATION_REGION
): BigNum {
  return getCatalogInvestmentQuote(category, id, referenceAmount, currency, regionId).amount;
}

export {
  evaluateArchetypeValuationV2,
  resolveValuationMethodV2,
  validateArchetypeValuationCatalog,
  type ArchetypeValuationSnapshotV2,
  type EvaluateArchetypeValuationInput,
  type ValuationBasisBreakdown,
  type ValuationMetricBasis,
} from './archetypeValuationV2';
