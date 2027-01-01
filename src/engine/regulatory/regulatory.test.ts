import test from 'node:test';
import assert from 'node:assert/strict';
import { eq, fromNumber, ZERO } from '../bigNum';
import { appendBalancedJournal, postOperatingPeriodJournal, getTrialBalance, getIncomeStatement, getBalanceSheet, getJournalIntegrity } from './accounting';
import { issueTradeInvoice, settleTradeInvoice } from './trade';
import { calculateCorporateTaxEstimate, calculateEmployerLoadedCost, calculateSmallBusinessFinalTaxEstimate, calculateTaxableIncomeWithAddbacks, evaluatePillarTwoScope, evaluateRegulatoryTransaction } from './evaluator';
import { evaluateOwnershipGraph } from './ownership';
import { createInitialCorporateRegistryState, createExternalCounterpartyRecord, createSubsidiaryRecord, normalizeCorporateRegistryState, serializeCorporateRegistryState, deserializeCorporateRegistryState } from './registry';
import { getJurisdictionRule } from './rulebook';
import { createInitialState, createInternationalSubsidiary } from '../gameEngine';
import { deserializeAndMigrateState, serializeState } from '../saveManager';
import type { OwnershipEdge } from './types';

const registry = () => createInitialCorporateRegistryState(Date.parse('2026-12-25T00:00:00Z'));

test('versioned jurisdiction rules resolve by date and preserve six jurisdiction baselines', () => {
  assert.equal(getJurisdictionRule('ID', '2026-12-25')?.corporateTaxBands[0].rate, 0.22);
  assert.equal(getJurisdictionRule('SG', '2026-12-25')?.indirectTax.statutoryRate, 0.09);
  assert.equal(getJurisdictionRule('US', '2026-12-25')?.indirectTax.statutoryRate, null);
  assert.equal(getJurisdictionRule('IE', '2026-12-25')?.corporateTaxBands[0].rate, 0.125);
  assert.equal(getJurisdictionRule('AE', '2026-12-25')?.corporateTaxBands[1].rate, 0.09);
  assert.equal(getJurisdictionRule('CN', '2026-12-25')?.indirectTax.categoryRates.length, 3);
  assert.equal(getJurisdictionRule('ID', '2024-12-31'), null);
});

test('corporate tax estimate applies progressive UAE bands and validates currency', () => {
  const result = calculateCorporateTaxEstimate({
    jurisdictionId: 'AE', taxableIncome: fromNumber(500_000), incomeCategory: 'general',
    currency: 'AED', asOf: '2026-12-25',
  });
  assert.equal(result.status, 'CALCULATED');
  assert.equal(result.effectiveRate, 0.0225);
  assert.equal(eq(result.taxAmount!, fromNumber(11_250)), true);

  const wrongCurrency = calculateCorporateTaxEstimate({
    jurisdictionId: 'ID', taxableIncome: fromNumber(1_000_000), incomeCategory: 'general',
    currency: 'USD', asOf: '2026-12-25',
  });
  assert.equal(wrongCurrency.status, 'REVIEW_REQUIRED');
});

test('blocked indirect owners are recursively aggregated; voting control alone is not an automatic 50% block', () => {
  const initial = registry();
  const edges: OwnershipEdge[] = [
    { ownerId: 'blocked-person-a', ownerType: 'person', entityId: 'player-parent-entity', equityPct: 25, votingPct: 60, effectiveFrom: '2026-01-01', effectiveTo: null },
    { ownerId: 'blocked-person-b', ownerType: 'person', entityId: 'player-parent-entity', equityPct: 25, votingPct: 0, effectiveFrom: '2026-01-01', effectiveTo: null },
    { ownerId: 'clean-parent', ownerType: 'person', entityId: 'player-parent-entity', equityPct: 50, votingPct: 40, effectiveFrom: '2026-01-01', effectiveTo: null },
  ];
  const subsidiary = createSubsidiaryRecord({ ...initial, ownershipEdges: edges }, {
    id: 'sg-sub', legalName: 'Singapore Subsidiary Pte Ltd', jurisdictionId: 'SG',
    parentEntityId: 'player-parent-entity', now: Date.parse('2026-03-01T00:00:00Z'),
  });
  assert.equal(subsidiary.ok, true);
  const state = {
    ...subsidiary.registry,
    sanctionsScreening: {
      coverage: 'current' as const, provider: 'test', datasetVersion: 'fixture-v1',
      lastSyncedAt: Date.now(), blockedPartyIds: ['blocked-person-a', 'blocked-person-b'],
    },
  };
  const result = evaluateOwnershipGraph(state, 'sg-sub', '2026-12-25');
  assert.equal(result.blockedBy50PercentRule, true);
  assert.ok(result.blockedOwnershipPct >= 50);
});

test('cross-border transaction does not silently pass missing sanctions, customs or tax schedules', () => {
  const initial = registry();
  const created = createSubsidiaryRecord(initial, {
    id: 'sg-sub', legalName: 'Singapore Subsidiary Pte Ltd', jurisdictionId: 'SG',
    parentEntityId: 'player-parent-entity', now: Date.parse('2026-03-01T00:00:00Z'),
  });
  const activeRegistry = {
    ...created.registry,
    entities: created.registry.entities.map((entity) => entity.id === 'sg-sub'
      ? { ...entity, status: 'active' as const, isActive: true }
      : entity),
  };
  const result = evaluateRegulatoryTransaction(activeRegistry, {
    transactionId: 'trade-001',
    sellerEntityId: 'player-parent-entity',
    buyerEntityId: 'sg-sub',
    transactionDate: '2026-12-25',
    flowType: 'GOODS',
    grossAmount: fromNumber(100_000),
    currency: 'SGD',
    isIntercompany: true,
    hsCode: '847130',
    originJurisdiction: 'ID',
    destinationJurisdiction: 'SG',
    incoterm: 'FOB',
    transferPricingMethod: 'TNMM',
    testedMarginPct: 4,
    armLengthLowerPct: 2,
    armLengthUpperPct: 8,
  });
  assert.equal(result.crossBorder, true);
  assert.equal(result.vatAmount !== null, true);
  assert.equal(eq(result.vatAmount!, fromNumber(9_000)), true);
  assert.equal(result.status, 'REVIEW');
  assert.ok(result.modules.some((item) => item.domain === 'customs' && item.status === 'REVIEW'));
  assert.ok(result.modules.some((item) => item.domain === 'sanctions' && item.status === 'REVIEW'));
  assert.ok(result.warnings.some((item) => item.includes('Incoterms')));
});

test('employer loaded cost remains review-required instead of inventing payroll rates', () => {
  const result = calculateEmployerLoadedCost('ID', fromNumber(10_000_000), 'IDR', '2026-12-25');
  assert.equal(result.status, 'REVIEW_REQUIRED');
  assert.equal(result.loadedCost, null);
});

test('Pillar Two scope requires threshold in at least two of four fiscal years', () => {
  assert.equal(evaluatePillarTwoScope([800_000_000, 760_000_000, 600_000_000, 400_000_000]).inScope, true);
  assert.equal(evaluatePillarTwoScope([800_000_000, 700_000_000, 600_000_000, 400_000_000]).inScope, false);
});

test('balanced journal posts once, rejects imbalance and prevents duplicate posting', () => {
  const initial = registry();
  const entry = {
    id: 'journal-test-1', transactionId: 'acquisition-test-1', postedAt: Date.now(),
    description: 'Test asset acquisition',
    lines: [
      { accountCode: 'ASSET.PPE', description: 'Asset', currency: 'IDR', debit: fromNumber(100), credit: ZERO },
      { accountCode: 'ASSET.CASH', description: 'Cash', currency: 'IDR', debit: ZERO, credit: fromNumber(100) },
    ],
  };
  const posted = appendBalancedJournal(initial, entry);
  assert.equal(posted.ok, true);
  assert.equal(posted.registry.journalEntries.length, 1);
  assert.equal(appendBalancedJournal(posted.registry, entry).ok, false);
  const unbalanced = appendBalancedJournal(initial, {
    ...entry, transactionId: 'bad-journal',
    lines: [
      { ...entry.lines[0], debit: fromNumber(100) },
      { ...entry.lines[1], credit: fromNumber(99) },
    ],
  });
  assert.equal(unbalanced.ok, false);
});

test('corporate registry normalization and save round-trip preserve entities and journals', () => {
  const journal = appendBalancedJournal(registry(), {
    id: 'journal-1', transactionId: 'roundtrip', postedAt: Date.now(), description: 'Round-trip test',
    lines: [
      { accountCode: 'ASSET.PPE', description: 'Asset', currency: 'IDR', debit: fromNumber(50), credit: ZERO },
      { accountCode: 'ASSET.CASH', description: 'Cash', currency: 'IDR', debit: ZERO, credit: fromNumber(50) },
    ],
  });
  assert.equal(journal.ok, true);
  const normalized = normalizeCorporateRegistryState(journal.registry);
  const restored = deserializeCorporateRegistryState(serializeCorporateRegistryState(normalized));
  assert.equal(restored.entities.length, 1);
  assert.equal(restored.sites.length, 1);
  assert.equal(restored.journalEntries.length, 1);
  assert.equal(eq(restored.journalEntries[0].lines[0].debit, fromNumber(50)), true);
});

test('schema v12 save round-trip and legacy migration preserve the corporate registry', () => {
  const initial = createInitialState(Date.parse('2026-12-25T00:00:00Z'));
  const serialized = serializeState(initial);
  const restored = deserializeAndMigrateState(serialized);
  assert.ok(restored);
  assert.equal(restored.corporateRegistry.entities[0].taxResidencyJurisdiction, 'ID');
  assert.equal(restored.corporateRegistry.sites.length, 1);
  const legacy = { ...serialized, corporateRegistry: undefined, schemaVersion: 10 };
  const migrated = deserializeAndMigrateState(legacy);
  assert.ok(migrated);
  assert.equal(migrated.corporateRegistry.entities.length, 1);
  assert.equal(migrated.corporateRegistry.entities[0].status, 'active');
});

test('indirect tax refuses to calculate on an unconverted transaction currency', () => {
  const initial = registry();
  const created = createSubsidiaryRecord(initial, {
    id: 'sg-sub', legalName: 'Singapore Subsidiary Pte Ltd', jurisdictionId: 'SG',
    parentEntityId: 'player-parent-entity', now: Date.parse('2026-03-01T00:00:00Z'),
  });
  const result = evaluateRegulatoryTransaction({
    ...created.registry,
    entities: created.registry.entities.map((entity) => entity.id === 'sg-sub'
      ? { ...entity, status: 'active' as const, isActive: true }
      : entity),
  }, {
    transactionId: 'trade-ccy-001',
    sellerEntityId: 'player-parent-entity',
    buyerEntityId: 'sg-sub',
    transactionDate: '2026-12-25',
    flowType: 'GOODS',
    grossAmount: fromNumber(100_000),
    currency: 'IDR',
    isIntercompany: true,
    hsCode: '847130',
    originJurisdiction: 'ID',
    destinationJurisdiction: 'SG',
    incoterm: 'FOB',
  });
  assert.equal(result.vatAmount, null);
  assert.ok(result.modules.some((item) =>
    item.domain === 'indirectTax' &&
    item.status === 'REVIEW' &&
    item.messages.some((message) => message.includes('FX conversion'))
  ));
});

test('player-facing international subsidiary action creates a pending non-operational legal entity', () => {
  const initial = createInitialState(Date.parse('2026-12-25T00:00:00Z'));
  const result = createInternationalSubsidiary(
    initial,
    'Beyond Vigintillion Singapore Pte Ltd',
    'SG',
    ['ISIC-6201']
  );
  assert.equal(result.ok, true);
  const entity = result.state.corporateRegistry.entities.find((item) => item.legalName === 'Beyond Vigintillion Singapore Pte Ltd');
  assert.ok(entity);
  assert.equal(entity.status, 'pending');
  assert.equal(entity.isActive, false);
  assert.equal(entity.incorporationJurisdiction, 'SG');
  assert.ok(result.state.corporateRegistry.sites.some((site) => site.entityId === entity.id && site.jurisdictionId === 'SG'));
  assert.equal(result.state.cash, initial.cash);
});

test('UAE qualifying-free-zone 0% treatment requires explicit evidence', () => {
  const unverified = calculateCorporateTaxEstimate({
    jurisdictionId: 'AE',
    taxableIncome: fromNumber(1_000_000),
    incomeCategory: 'qualifying_free_zone',
    currency: 'AED',
    asOf: '2026-12-25',
  });
  assert.equal(unverified.status, 'REVIEW_REQUIRED');
  assert.equal(unverified.taxAmount, null);

  const verified = calculateCorporateTaxEstimate({
    jurisdictionId: 'AE',
    taxableIncome: fromNumber(1_000_000),
    incomeCategory: 'qualifying_free_zone',
    qualifyingFreeZoneEvidenceConfirmed: true,
    currency: 'AED',
    asOf: '2026-12-25',
  });
  assert.equal(verified.status, 'CALCULATED');
  assert.equal(eq(verified.taxAmount!, ZERO), true);
});


test('rulebook applies taxpayer-specific Indonesian UMKM allowance and bribery add-backs', () => {
  const eligible = calculateSmallBusinessFinalTaxEstimate({
    jurisdictionId: 'ID',
    annualGrossTurnover: fromNumber(1_500_000_000),
    currency: 'IDR',
    taxpayerKind: 'individual',
    eligibilityEvidenceConfirmed: true,
    excludedIncomePresent: false,
    asOf: '2026-12-25',
  });
  assert.equal(eligible.status, 'CALCULATED');
  assert.equal(eq(eligible.taxAmount!, fromNumber(5_000_000)), true);

  const ordinaryCompany = calculateSmallBusinessFinalTaxEstimate({
    jurisdictionId: 'ID',
    annualGrossTurnover: fromNumber(1_000_000_000),
    currency: 'IDR',
    taxpayerKind: 'ordinary_company',
    eligibilityEvidenceConfirmed: true,
    excludedIncomePresent: false,
    asOf: '2026-12-25',
  });
  assert.equal(ordinaryCompany.status, 'NOT_ELIGIBLE');

  const adjustment = calculateTaxableIncomeWithAddbacks('ID', fromNumber(100), [
    { category: 'bribe', amount: fromNumber(25) },
    { category: 'ordinary_business_expense', amount: fromNumber(10) },
  ], '2026-12-25');
  assert.equal(eq(adjustment.taxableIncomeBeforeOtherAdjustments, fromNumber(125)), true);
  assert.equal(eq(adjustment.addbacks, fromNumber(25)), true);
});

test('withholding rules are conditional by payer jurisdiction and payment facts', () => {
  const base = registry();
  const singapore = createExternalCounterpartyRecord(base, {
    id: 'sg-payee', legalName: 'Singapore Service Recipient Pte Ltd', jurisdictionId: 'SG',
  });
  const sgRequest = {
    transactionId: 'sg-service-wht',
    sellerEntityId: 'player-parent-entity',
    buyerEntityId: 'sg-payee',
    transactionDate: '2026-12-25',
    flowType: 'PHYSICAL_SERVICE' as const,
    grossAmount: fromNumber(10_000),
    currency: 'SGD',
    isIntercompany: false,
    originJurisdiction: 'ID' as const,
    destinationJurisdiction: 'SG' as const,
    withholdingJurisdictionId: 'SG' as const,
  };
  const unconfirmedLocation = evaluateRegulatoryTransaction(singapore.registry, sgRequest);
  assert.equal(unconfirmedLocation.withholdingRate, null);
  const confirmedLocation = evaluateRegulatoryTransaction(singapore.registry, {
    ...sgRequest, transactionId: 'sg-service-wht-confirmed', servicePerformedInPayerJurisdiction: true,
  });
  assert.equal(confirmedLocation.withholdingRate, 0.17);
  assert.equal(eq(confirmedLocation.withholdingAmount!, fromNumber(1_700)), true);

  const unitedStates = createExternalCounterpartyRecord(base, {
    id: 'us-payee', legalName: 'US Service Buyer Inc', jurisdictionId: 'US',
  });
  const usService = evaluateRegulatoryTransaction(unitedStates.registry, {
    ...sgRequest,
    transactionId: 'us-service-no-blanket-fdap',
    buyerEntityId: 'us-payee',
    destinationJurisdiction: 'US',
    withholdingJurisdictionId: 'US',
    currency: 'USD',
    servicePerformedInPayerJurisdiction: true,
  });
  assert.equal(usService.withholdingRate, null);

  const china = createExternalCounterpartyRecord(base, {
    id: 'cn-payee', legalName: 'China IP Licensee Co Ltd', jurisdictionId: 'CN',
  });
  const chinaRoyalty = evaluateRegulatoryTransaction(china.registry, {
    ...sgRequest,
    transactionId: 'cn-royalty-wht',
    buyerEntityId: 'cn-payee',
    flowType: 'ROYALTY_IP',
    destinationJurisdiction: 'CN',
    withholdingJurisdictionId: 'CN',
    currency: 'CNY',
  });
  assert.equal(chinaRoyalty.withholdingRate, 0.10);
  assert.equal(eq(chinaRoyalty.withholdingAmount!, fromNumber(1_000)), true);
});

test('international invoices post balanced subledger entries and settle with realised FX gain', () => {
  const initial = registry();
  const counterparty = createExternalCounterpartyRecord(initial, {
    id: 'sg-customer', legalName: 'Singapore Customer Pte Ltd', jurisdictionId: 'SG',
  });
  assert.equal(counterparty.ok, true);
  const regulatory = evaluateRegulatoryTransaction(counterparty.registry, {
    transactionId: 'sg-sale-eval',
    sellerEntityId: 'player-parent-entity',
    buyerEntityId: 'sg-customer',
    transactionDate: '2026-12-25',
    flowType: 'GOODS',
    grossAmount: fromNumber(1_000),
    currency: 'SGD',
    isIntercompany: false,
    originJurisdiction: 'ID',
    destinationJurisdiction: 'SG',
    hsCode: '847130',
    incoterm: 'FOB',
  });
  assert.equal(eq(regulatory.vatAmount!, fromNumber(90)), true);
  const issued = issueTradeInvoice(counterparty.registry, {
    id: 'sg-invoice-001',
    invoiceNumber: 'SG-001',
    entityId: 'player-parent-entity',
    counterpartyId: 'sg-customer',
    counterpartyName: 'Singapore Customer Pte Ltd',
    counterpartyJurisdiction: 'SG',
    direction: 'receivable',
    flowType: 'GOODS',
    issuedAt: Date.parse('2026-12-25T00:00:00Z'),
    dueAt: Date.parse('2027-01-24T00:00:00Z'),
    currency: 'SGD',
    functionalCurrency: 'USD',
    netAmount: fromNumber(1_000),
    indirectTaxAmount: fromNumber(90),
    indirectTaxRate: 0.09,
    withholdingRate: null,
    fxRateToFunctional: 0.74,
    fxRateToUSD: 0.74,
    regulatoryResult: regulatory,
    complianceAcknowledged: true,
    isIntercompany: false,
  });
  assert.equal(issued.ok, true, issued.message);
  assert.equal(issued.registry.tradeInvoices.length, 1);
  const settlement = settleTradeInvoice(issued.registry, {
    invoiceId: 'sg-invoice-001',
    transactionId: 'sg-settlement-001',
    settledAt: Date.parse('2026-12-26T00:00:00Z'),
    foreignAmount: fromNumber(1_090),
    withholdingAmount: ZERO,
    fxRateToFunctional: 0.75,
    fxRateToUSD: 0.75,
  });
  assert.equal(settlement.ok, true, settlement.message);
  assert.equal(eq(settlement.cashDeltaUSD, fromNumber(817.5)), true);
  assert.equal(eq(settlement.fxGainLoss, fromNumber(10.9)), true);
  const settledInvoice = settlement.registry.tradeInvoices[0];
  assert.equal(settledInvoice.status, 'settled');
  assert.equal(eq(settledInvoice.outstandingForeignAmount, ZERO), true);
  assert.equal(getJournalIntegrity(settlement.registry).invalidEntries.length, 0);
  assert.equal(settlement.registry.journalEntries.length, 2);
});

test('operating close creates an entity trial balance, income statement and balanced balance sheet', () => {
  const initial = registry();
  const posted = postOperatingPeriodJournal(initial, {
    nonScRevenue: fromNumber(100),
    supplyRevenue: ZERO,
    automationRevenue: ZERO,
    reinvestedInvestmentIncome: ZERO,
    nonScAccrualExpense: fromNumber(20),
    nonScCashExpense: fromNumber(15),
    supplyAccountingCogs: ZERO,
    supplyCashExpense: ZERO,
    distributionExpense: ZERO,
    prepaidCogs: ZERO,
    depreciation: fromNumber(5),
    periodKey: '2026-12-25',
    postedAt: Date.parse('2026-12-25T12:00:00Z'),
    entityId: 'player-parent-entity',
    currency: 'USD',
  });
  assert.equal(posted.ok, true, posted.message);
  assert.equal(getJournalIntegrity(posted.registry).invalidEntries.length, 0);
  const trialBalance = getTrialBalance(posted.registry, 'player-parent-entity');
  assert.ok(trialBalance.some((item) => item.accountCode === 'ASSET.CASH'));
  const income = getIncomeStatement(posted.registry, 'player-parent-entity');
  assert.equal(eq(income.find((item) => item.currency === 'USD')!.netIncome, fromNumber(80)), true);
  const balanceSheet = getBalanceSheet(posted.registry, 'player-parent-entity');
  assert.equal(balanceSheet.find((item) => item.currency === 'USD')!.balanced, true);
  const merged = postOperatingPeriodJournal(posted.registry, {
    nonScRevenue: fromNumber(50),
    supplyRevenue: ZERO,
    automationRevenue: ZERO,
    reinvestedInvestmentIncome: ZERO,
    nonScAccrualExpense: ZERO,
    nonScCashExpense: ZERO,
    supplyAccountingCogs: ZERO,
    supplyCashExpense: ZERO,
    distributionExpense: ZERO,
    prepaidCogs: ZERO,
    depreciation: ZERO,
    periodKey: '2026-12-25',
    postedAt: Date.parse('2026-12-25T13:00:00Z'),
    entityId: 'player-parent-entity',
    currency: 'USD',
  });
  assert.equal(merged.ok, true);
  assert.equal(merged.registry.journalEntries.length, 1);
  assert.equal(getJournalIntegrity(merged.registry).invalidEntries.length, 0);
});
