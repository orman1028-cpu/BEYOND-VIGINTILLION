import test from 'node:test';
import assert from 'node:assert/strict';
import { fromNumber, toNumberClamped } from './bigNum';
import { BUSINESSES, SECTORS } from './data/industries';
import { computeEconomy, getBusinessBranchCost, getBusinessLevelCost, getBusinessUnitCost, getLegacyBusinessUnitCost } from './economy';
import { createInitialState } from './gameEngine';
import { postCapitalInvestmentJournal } from './regulatory/accounting';
import {
  calculateBusinessValuation,
  calculatePurchasePriceAllocation,
  calculateReplacementAssetCost,
  getBusinessAcquisitionReferencePrice,
  getBusinessValuationProfile,
  getCatalogInvestmentPrice,
  getCatalogInvestmentQuote,
  isCatalogInvestmentCurrencyCompatible,
  getBusinessReferenceCurrencyCompatible,
  resolveBusinessReferenceQuote,
  upsertBusinessReferenceQuote,
  validateGlobalAssetIntelligenceCatalog,
  validateGlobalBusinessValuationRegistry,
  GLOBAL_ASSET_INTELLIGENCE_CATALOG,
  GLOBAL_BUSINESS_VALUATION_REGISTRY,
} from './globalBusinessValuation';

test('global valuation registry covers all canonical businesses across all 15 sectors', () => {
  assert.equal(BUSINESSES.length, 92);
  assert.equal(SECTORS.length, 15);
  assert.equal(new Set(BUSINESSES.map((business) => business.id)).size, 92);
  assert.equal(GLOBAL_BUSINESS_VALUATION_REGISTRY.businessCount, 92);
  assert.equal(GLOBAL_BUSINESS_VALUATION_REGISTRY.quotes.length, 92);
  assert.deepEqual(validateGlobalBusinessValuationRegistry(), []);
});

test('global asset intelligence catalog covers 92 businesses and 117 additional pathways', () => {
  assert.equal(GLOBAL_BUSINESS_VALUATION_REGISTRY.catalogInvestmentCount, 117);
  assert.equal(GLOBAL_BUSINESS_VALUATION_REGISTRY.businessCatalogItemCount, 92);
  assert.equal(GLOBAL_BUSINESS_VALUATION_REGISTRY.totalCatalogItemCount, 209);
  assert.equal(GLOBAL_ASSET_INTELLIGENCE_CATALOG.length, 209);
  assert.equal(GLOBAL_ASSET_INTELLIGENCE_CATALOG.filter((item) => item.category === 'BUSINESS_ACQUISITION').length, 92);
  assert.equal(GLOBAL_ASSET_INTELLIGENCE_CATALOG.filter((item) => item.category === 'CORPORATE_ACQUISITION').length, 6);
  assert.equal(GLOBAL_ASSET_INTELLIGENCE_CATALOG.filter((item) => item.category === 'CORPORATE_MERGER').length, 4);
  assert.equal(GLOBAL_ASSET_INTELLIGENCE_CATALOG.filter((item) => item.category === 'HOLDING_SECTOR_MERGER').length, 15);
  assert.equal(GLOBAL_ASSET_INTELLIGENCE_CATALOG.filter((item) => item.category === 'FINANCIAL_INSTRUMENT').length, 5);
  assert.equal(GLOBAL_ASSET_INTELLIGENCE_CATALOG.filter((item) => item.category === 'ESSENTIAL_INFRASTRUCTURE').length, 13);
  assert.equal(GLOBAL_ASSET_INTELLIGENCE_CATALOG.filter((item) => item.category === 'UPGRADE').length, 34);
  assert.equal(GLOBAL_ASSET_INTELLIGENCE_CATALOG.filter((item) => item.category === 'EXPANSION').length, 8);
  assert.equal(GLOBAL_ASSET_INTELLIGENCE_CATALOG.filter((item) => item.category === 'RESEARCH_FACILITY').length, 3);
  assert.equal(GLOBAL_ASSET_INTELLIGENCE_CATALOG.filter((item) => item.category === 'RESEARCH_PROJECT').length, 21);
  assert.equal(GLOBAL_ASSET_INTELLIGENCE_CATALOG.filter((item) => item.category === 'RESEARCH_MATERIAL').length, 8);
  assert.deepEqual(validateGlobalAssetIntelligenceCatalog(), []);
});

test('Restaurant reference price uses the supplied 2026 median, clearly marked unverified', () => {
  const quote = resolveBusinessReferenceQuote('restaurant');
  const profile = getBusinessValuationProfile('restaurant');
  assert.ok(quote);
  assert.ok(profile);
  assert.equal(toNumberClamped(quote.amount), 235_000);
  assert.equal(quote.currency, 'USD');
  assert.equal(quote.regionId, 'GLOBAL');
  assert.equal(quote.confidence, 'USER_PROVIDED_UNVERIFIED');
  assert.ok(quote.source.includes('not independently verified'));
});

test('all 92 business reference prices are positive and have explicit confidence and method', () => {
  for (const business of BUSINESSES) {
    const profile = getBusinessValuationProfile(business.id);
    const quote = getBusinessAcquisitionReferencePrice(business.id);
    assert.ok(profile, 'Missing profile: ' + business.id);
    assert.ok(quote.m > 0, 'Missing positive quote: ' + business.id);
    assert.ok(profile.source.length > 0, 'Missing provenance: ' + business.id);
    assert.ok(profile.primaryMethod.length > 0, 'Missing method: ' + business.id);
  }
});

test('regional resolver uses global quote fallback without implicit currency conversion', () => {
  const quote = resolveBusinessReferenceQuote('restaurant', 'ID');
  assert.ok(quote);
  assert.equal(quote.regionId, 'GLOBAL');
  assert.equal(quote.currency, 'USD');
  assert.equal(toNumberClamped(quote.amount), 235_000);
});

test('business acquisition, level and branch prices use the registry; legacy basis remains available', () => {
  assert.equal(toNumberClamped(getBusinessUnitCost('restaurant', 0, 1)), 235_000);
  assert.ok(Math.abs(toNumberClamped(getBusinessUnitCost('restaurant', 1, 1)) - 270_250) < 1e-8);
  assert.ok(Math.abs(toNumberClamped(getBusinessLevelCost('restaurant', 1)) - 940_000) < 1e-8);
  assert.ok(Math.abs(toNumberClamped(getBusinessBranchCost('restaurant', 1)) - 1_880_000) < 1e-8);
  assert.equal(toNumberClamped(getLegacyBusinessUnitCost('restaurant', 0, 1)), 15);
});

test('SDE, EBITDA and revenue methods require the corresponding evidence and return equity bridge', () => {
  const sde = calculateBusinessValuation({
    method: 'SDE_MULTIPLE',
    annualSde: fromNumber(100_000),
    netDebt: fromNumber(20_000),
  }, 'restaurant');
  assert.equal(sde.ok, true);
  assert.ok(Math.abs(toNumberClamped(sde.enterpriseValue ?? fromNumber(0)) - 239_000) < 1e-8);
  assert.ok(Math.abs(toNumberClamped(sde.equityValue ?? fromNumber(0)) - 219_000) < 1e-8);

  const missing = calculateBusinessValuation({ method: 'EBITDA_MULTIPLE' }, 'restaurant');
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((item) => item.includes('annual EBITDA')));
});

test('NAV and discounted cash flow methods support explicit signed forecast cash flows', () => {
  const nav = calculateBusinessValuation({
    method: 'NET_ASSET_VALUE',
    fairValueAssets: fromNumber(1_500_000),
    totalLiabilities: fromNumber(400_000),
    netDebt: fromNumber(200_000),
  });
  assert.equal(nav.ok, true);
  assert.equal(toNumberClamped(nav.enterpriseValue ?? fromNumber(0)), 1_300_000);
  assert.equal(toNumberClamped(nav.equityValue ?? fromNumber(0)), 1_100_000);

  const dcf = calculateBusinessValuation({
    method: 'DISCOUNTED_CASH_FLOW',
    projectedFreeCashFlows: [fromNumber(-100), fromNumber(250)],
    discountRatePct: 0,
  });
  assert.equal(dcf.ok, true);
  assert.equal(toNumberClamped(dcf.enterpriseValue ?? fromNumber(0)), 150);
});

test('purchase price allocation derives goodwill or bargain-purchase gain from fair-value evidence', () => {
  const result = calculatePurchasePriceAllocation({
    consideration: fromNumber(1_000_000),
    landAndBuildings: fromNumber(500_000),
    plantAndEquipment: fromNumber(300_000),
    inventory: fromNumber(100_000),
    identifiableIntangibles: fromNumber(200_000),
    receivablesAndOtherAssets: fromNumber(200_000),
    assumedLiabilities: fromNumber(100_000),
  });
  assert.equal(result.ok, true);
  assert.equal(toNumberClamped(result.identifiableNetAssets), 1_200_000);
  assert.equal(toNumberClamped(result.goodwill), 0);
  assert.ok(Math.abs(toNumberClamped(result.bargainPurchaseGain) - 200_000) < 1e-8);
});

test('replacement-cost model applies installation, logistics, contingency, condition and obsolescence', () => {
  const result = calculateReplacementAssetCost({
    unitReplacementCost: fromNumber(100),
    quantity: fromNumber(2),
    engineeringAndInstallation: fromNumber(10),
    logisticsAndPermits: fromNumber(5),
    contingencyPct: 10,
    conditionPct: 80,
    obsolescencePct: 10,
  });
  assert.equal(result.ok, true);
  assert.equal(toNumberClamped(result.grossReplacementCost), 215);
  assert.equal(toNumberClamped(result.contingency), 21.5);
  assert.ok(Math.abs(toNumberClamped(result.conditionAdjustedValue) - 170.28) < 1e-8);
});

test('unappraised catalog pathways preserve scenario prices and disclose provenance', () => {
  const amount = fromNumber(25_000);
  const quote = getCatalogInvestmentPrice('CORPORATE_ACQUISITION', 'acq_metro_grocers', amount);
  assert.equal(toNumberClamped(quote), 25_000);
  const catalogRecord = GLOBAL_ASSET_INTELLIGENCE_CATALOG.find((item) => item.id === 'corporate-acquisition:acq_metro_grocers');
  assert.ok(catalogRecord);
  assert.equal(catalogRecord.appraisalStatus, 'NOT_APPRAISED');
  assert.ok(catalogRecord.source.includes('not independently appraised'));
});

test('pre-registry holdings keep legacy asset basis while new purchases use registered acquisition cost', () => {
  const initial = createInitialState(1_766_000_000_000);
  const ownedState = {
    ...initial,
    businesses: {
      ...initial.businesses,
      restaurant: { owned: 1, level: 1, branches: 1 },
    },
  };
  const legacySummary = computeEconomy(ownedState);
  assert.ok(Math.abs(toNumberClamped(legacySummary.businesses.restaurant.assetValue) - 17.25) < 1e-8);

  const posted = postCapitalInvestmentJournal(initial.corporateRegistry, {
    transactionId: 'business-acquisition:restaurant:0:1:1',
    entityId: 'player-parent-entity',
    description: 'Restaurant acquisition at new registry price',
    postedAt: 1_766_000_000_000,
    currency: 'USD',
    amount: fromNumber(235_000),
    investmentType: 'ACQUISITION',
    costCategory: 'ACQUISITION',
    assetClass: 'BUSINESS_ACQUISITION',
    acquiredAtPeriod: '2026-12-25',
    capacityPerPeriod: fromNumber(BUSINESSES.find((business) => business.id === 'restaurant')!.baseCapacity),
  });
  assert.equal(posted.ok, true, posted.message);
  const registeredSummary = computeEconomy({ ...ownedState, corporateRegistry: posted.registry });
  assert.equal(toNumberClamped(registeredSummary.businesses.restaurant.assetValue), 235_000);
});

test('catalog quotes retain dynamic amounts, disclose confidence and block implicit FX', () => {
  const quote = getCatalogInvestmentQuote('ESSENTIAL_INFRASTRUCTURE', 'electricity', fromNumber(225_000));
  assert.equal(toNumberClamped(quote.amount), 225_000);
  assert.equal(quote.confidence, 'SIMULATED_BASELINE');
  assert.equal(quote.appraisalStatus, 'NOT_APPRAISED');
  assert.equal(isCatalogInvestmentCurrencyCompatible('ESSENTIAL_INFRASTRUCTURE', 'electricity', fromNumber(225_000), 'USD'), true);
  assert.equal(isCatalogInvestmentCurrencyCompatible('ESSENTIAL_INFRASTRUCTURE', 'electricity', fromNumber(225_000), 'IDR'), false);
  assert.equal(getBusinessReferenceCurrencyCompatible('restaurant', 'USD'), true);
  assert.equal(getBusinessReferenceCurrencyCompatible('restaurant', 'IDR'), false);
});

test('regional business quotes upsert with source, effective date and explicit local currency', () => {
  const result = upsertBusinessReferenceQuote(GLOBAL_BUSINESS_VALUATION_REGISTRY, {
    id: 'restaurant-turnkey-ID-2026-12-25',
    businessId: 'restaurant',
    amount: fromNumber(3_500_000_000),
    currency: 'idr',
    regionId: 'id',
    quoteKind: 'MARKET',
    confidence: 'OBSERVED',
    source: 'Example regional broker evidence (test fixture only).',
    quoteDate: '2026-12-25',
    effectiveFrom: '2026-12-25',
    notes: ['Regional sample quote; test fixture only.'],
  });
  assert.equal(result.ok, true);
  assert.equal(result.quote?.currency, 'IDR');
  assert.equal(validateGlobalBusinessValuationRegistry(result.registry).length, 0);

  const localQuote = resolveBusinessReferenceQuote('restaurant', 'ID', result.registry.quotes);
  assert.ok(localQuote);
  assert.equal(localQuote.id, 'restaurant-turnkey-ID-2026-12-25');
  assert.equal(toNumberClamped(getBusinessAcquisitionReferencePrice('restaurant', 'ID', result.registry.quotes)), 3_500_000_000);
  assert.equal(getBusinessReferenceCurrencyCompatible('restaurant', 'IDR', 'ID', result.registry.quotes), true);
  assert.equal(getBusinessReferenceCurrencyCompatible('restaurant', 'USD', 'ID', result.registry.quotes), false);

  const replaced = upsertBusinessReferenceQuote(result.registry, {
    ...result.quote!,
    amount: fromNumber(3_750_000_000),
  });
  assert.equal(replaced.ok, true);
  assert.equal(replaced.registry.quotes.filter((quote) => quote.id === 'restaurant-turnkey-ID-2026-12-25').length, 1);
  assert.equal(toNumberClamped(resolveBusinessReferenceQuote('restaurant', 'ID', replaced.registry.quotes)?.amount ?? fromNumber(0)), 3_750_000_000);
});

test('regional quote upsert rejects invalid currency, dates, source and unknown business', () => {
  const result = upsertBusinessReferenceQuote(GLOBAL_BUSINESS_VALUATION_REGISTRY, {
    id: 'bad-quote',
    businessId: 'unknown-business',
    amount: fromNumber(0),
    currency: 'US DOLLAR',
    regionId: 'ID',
    quoteKind: 'MARKET',
    confidence: 'OBSERVED',
    source: '',
    quoteDate: '2026-02-30',
    effectiveFrom: 'not-a-date',
    notes: [],
  });
  assert.equal(result.ok, false);
  assert.equal(result.registry, GLOBAL_BUSINESS_VALUATION_REGISTRY);
  assert.ok(result.errors.length >= 5);
});
