import test from 'node:test';
import assert from 'node:assert/strict';
import { fromNumber, toNumberClamped, ZERO } from './bigNum';
import {
  addEconomicPriceQuote,
  calculateEconomicUnitCost,
  calculateExpectedCreditLoss,
  createDefaultEconomicUnitPriceRegistry,
  createEconomicUnitPriceRegistry,
  getEconomicUnitBaselineRates,
  resolveEconomicPrice,
  type EconomicUnitDefinition,
} from './economicUnitPriceRegistry';
import { advanceTick, createInitialState } from './gameEngine';
import { computeEconomy } from './economy';
import { getJournalIntegrity } from './regulatory/accounting';
import { evaluateSupplyChainMetrics } from './supplyChain';
import { allocateLegacyWorkforcePayroll, getBusinessWorkforceDemand } from './workforce';

test('default price registry mirrors the eight legacy supply chains as simulated references', () => {
  const registry = createDefaultEconomicUnitPriceRegistry();
  assert.equal(registry.mode, 'SHADOW_ONLY');
  assert.equal(Object.keys(registry.definitions).length, 8);
  assert.equal(registry.quotes.length, 8);

  const quote = resolveEconomicPrice(registry, {
    economicUnitId: 'packaged_food',
    kind: 'REFERENCE',
    basis: 'OUTPUT',
    currency: 'CRD',
    regionId: 'ID',
    asOf: '2026-12-25',
  });
  assert.ok(quote);
  assert.equal(quote.confidence, 'SIMULATED_BASELINE');
  assert.equal(quote.regionId, 'GLOBAL');
  assert.equal(quote.source, 'legacy-supply-chain-config');
});

test('price resolution never substitutes market, contract or billing quotes for reference prices', () => {
  const registry = createDefaultEconomicUnitPriceRegistry();
  const marketQuote = resolveEconomicPrice(registry, {
    economicUnitId: 'packaged_food',
    kind: 'MARKET',
    basis: 'OUTPUT',
    currency: 'CRD',
    regionId: 'GLOBAL',
    asOf: '2026-12-25',
  });
  assert.equal(marketQuote, null);

  const fxMismatch = resolveEconomicPrice(registry, {
    economicUnitId: 'packaged_food',
    kind: 'REFERENCE',
    basis: 'OUTPUT',
    currency: 'USD',
    regionId: 'GLOBAL',
    asOf: '2026-12-25',
  });
  assert.equal(fxMismatch, null);
});

test('exact regional price quote takes precedence over a global reference quote', () => {
  const registry = createDefaultEconomicUnitPriceRegistry();
  const added = addEconomicPriceQuote(registry, {
    id: 'regional-packaged-food-id',
    economicUnitId: 'packaged_food',
    kind: 'REFERENCE',
    basis: 'OUTPUT',
    amount: fromNumber(30),
    currency: 'CRD',
    unitLabel: 'crates',
    regionId: 'ID',
    source: 'test-regional-schedule',
    confidence: 'ESTIMATED',
    quoteDate: '2026-12-01',
    effectiveFrom: '2026-12-01',
    taxTreatment: 'NOT_ASSESSED',
  });
  assert.equal(added.ok, true, added.errors.join('; '));

  const quote = resolveEconomicPrice(added.registry, {
    economicUnitId: 'packaged_food',
    kind: 'REFERENCE',
    basis: 'OUTPUT',
    currency: 'CRD',
    regionId: 'ID',
    asOf: '2026-12-25',
  });
  assert.ok(quote);
  assert.equal(toNumberClamped(quote.amount), 30);
});

test('invalid and duplicate price quotes are rejected without mutating the registry', () => {
  const registry = createDefaultEconomicUnitPriceRegistry();
  const invalid = addEconomicPriceQuote(registry, {
    id: 'legacy-reference:food_staples',
    economicUnitId: 'packaged_food',
    kind: 'MARKET',
    basis: 'OUTPUT',
    amount: fromNumber(-1),
    currency: 'USD',
    unitLabel: 'wrong-unit',
    regionId: '',
    source: '',
    confidence: 'OBSERVED',
    quoteDate: 'not-a-date',
    effectiveFrom: '2026-12-01',
    taxTreatment: 'NOT_ASSESSED',
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.registry, registry);
  assert.ok(invalid.errors.length >= 4);
});

test('unit cost includes variable inputs, loaded labor, fixed cost and depreciation after capacity realization', () => {
  const definition: EconomicUnitDefinition = {
    id: 'specialist-service',
    name: 'Specialist Service',
    unitLabel: 'engagements',
    archetype: 'LABOR_EXPERTISE',
    currency: 'CRD',
    periodLabel: 'month',
    activityClassifications: [],
    costModel: {
      variableInputs: [{
        id: 'consumables',
        category: 'MATERIAL',
        label: 'Consumables',
        amountPerUnit: fromNumber(2),
        currency: 'CRD',
      }],
      loadedLaborCostPerPeriod: fromNumber(40),
      fixedOperatingCostPerPeriod: fromNumber(20),
      depreciationPerPeriod: fromNumber(10),
      financingCostPerPeriod: ZERO,
      expectedRiskLossPerPeriod: ZERO,
    },
  };

  const result = calculateEconomicUnitCost(definition, {
    demandUnitsPerPeriod: fromNumber(20),
    nominalCapacityPerPeriod: fromNumber(20),
    uptimePct: 100,
    utilizationPct: 50,
    yieldPct: 100,
    inputCoveragePct: 100,
    workforceCoveragePct: 100,
  });

  assert.equal(result.status, 'CALCULATED');
  assert.equal(toNumberClamped(result.effectiveOutput), 10);
  assert.equal(toNumberClamped(result.variableCostPerUnit), 2);
  assert.equal(toNumberClamped(result.loadedLaborCostPerUnit), 4);
  assert.equal(toNumberClamped(result.fixedOperatingCostPerUnit), 2);
  assert.equal(toNumberClamped(result.depreciationCostPerUnit), 1);
  assert.equal(toNumberClamped(result.fullCostPerUnit), 9);
  assert.equal(toNumberClamped(result.totalPeriodCost), 90);
  assert.equal(result.capacityUtilizationPct, 50);
});

test('workforce and uptime bottlenecks raise unit cost; zero output does not divide by zero', () => {
  const definition: EconomicUnitDefinition = {
    id: 'capacity-test',
    name: 'Capacity Test',
    unitLabel: 'units',
    archetype: 'CAPACITY_BOUND',
    currency: 'CRD',
    periodLabel: 'period',
    activityClassifications: [],
    costModel: {
      variableInputs: [{
        id: 'input',
        category: 'MATERIAL',
        label: 'Input',
        amountPerUnit: fromNumber(2),
        currency: 'CRD',
      }],
      loadedLaborCostPerPeriod: fromNumber(40),
      fixedOperatingCostPerPeriod: fromNumber(20),
      depreciationPerPeriod: fromNumber(10),
      financingCostPerPeriod: ZERO,
      expectedRiskLossPerPeriod: ZERO,
    },
  };

  const constrained = calculateEconomicUnitCost(definition, {
    demandUnitsPerPeriod: fromNumber(20),
    nominalCapacityPerPeriod: fromNumber(20),
    uptimePct: 100,
    utilizationPct: 50,
    yieldPct: 100,
    inputCoveragePct: 100,
    workforceCoveragePct: 50,
  });
  assert.equal(toNumberClamped(constrained.effectiveOutput), 5);
  assert.ok(Math.abs(toNumberClamped(constrained.fullCostPerUnit) - 16) < 1e-8);

  const stopped = calculateEconomicUnitCost(definition, {
    demandUnitsPerPeriod: ZERO,
    nominalCapacityPerPeriod: fromNumber(20),
  });
  assert.equal(stopped.status, 'NO_OUTPUT');
  assert.equal(stopped.fullCostPerUnit.m, 0);
});


test('supply chain reads registry base rates and applies unchanged legacy price modifiers', () => {
  const base = createDefaultEconomicUnitPriceRegistry();
  const quote = base.quotes.find((item) => item.economicUnitId === 'packaged_food');
  assert.ok(quote);
  const custom = createEconomicUnitPriceRegistry(Object.values(base.definitions), [{
    ...quote,
    id: 'custom-reference-packaged-food',
    amount: fromNumber(31),
    source: 'test-price-registry',
  }]);
  const rates = getEconomicUnitBaselineRates(custom, 'packaged_food');
  assert.ok(rates);
  assert.equal(toNumberClamped(rates.productionCost ?? ZERO), 8);
  assert.equal(toNumberClamped(rates.logisticsCost ?? ZERO), 2.5);
  assert.equal(toNumberClamped(rates.outputReferencePrice ?? ZERO), 31);

  const metrics = evaluateSupplyChainMetrics(createInitialState(), 1, {}, fromNumber(1), 1, custom);
  assert.equal(toNumberClamped(metrics.food_staples.unitProductionCost), 8);
  assert.equal(toNumberClamped(metrics.food_staples.unitLogisticsCost), 2.5);
  assert.equal(toNumberClamped(metrics.food_staples.unitSellingPrice), 31);
});

test('workforce payroll allocates existing cost pool by assigned role weight without inventing wage schedules', () => {
  const businessState = { owned: 1, level: 1, branches: 1 };
  const assigned = getBusinessWorkforceDemand('restaurant', businessState);
  const state = {
    ...createInitialState(),
    businesses: { restaurant: businessState },
    workforce: { assignments: { restaurant: assigned } },
  };
  const payroll = allocateLegacyWorkforcePayroll(state, fromNumber(250));
  assert.equal(payroll.basis, 'LEGACY_REVENUE_DERIVED_POOL');
  assert.ok(payroll.roleAllocations.length > 0);
  assert.ok(Math.abs(toNumberClamped(payroll.allocatedLoadedCostPerSec) - 250) < 1e-8);
  assert.equal(payroll.grossWagesPerSec, null);
  assert.equal(payroll.employerOnCostPerSec, null);

  const unstaffed = allocateLegacyWorkforcePayroll(createInitialState(), fromNumber(125));
  assert.equal(toNumberClamped(unstaffed.unallocatedPayrollPoolPerSec), 125);
});


test('normal operating tick posts payroll once as a separate balanced journal account', () => {
  const businessState = { owned: 1, level: 1, branches: 1 };
  const assignments = getBusinessWorkforceDemand('restaurant', businessState);
  const state = {
    ...createInitialState(1_766_000_000_000),
    cash: fromNumber(1_000_000),
    businesses: { restaurant: businessState },
    workforce: { assignments: { restaurant: assignments } },
  };
  const summary = computeEconomy(state);
  assert.ok(toNumberClamped(summary.finance.totalPayrollPerSec) > 0);

  const next = advanceTick(state, 1);
  const close = next.corporateRegistry.journalEntries.find((entry) => entry.sourceType === 'operating_close');
  assert.ok(close);
  const payrollLine = close.lines.find((line) => line.accountCode === 'EXPENSE.PAYROLL' && line.debit.m > 0);
  assert.ok(payrollLine);
  assert.ok(Math.abs(toNumberClamped(payrollLine.debit) - toNumberClamped(summary.finance.totalPayrollPerSec)) < 1e-8);
  assert.deepEqual(getJournalIntegrity(next.corporateRegistry).invalidEntries, []);
});

test('expected credit loss follows PD × LGD × EAD and rejects invalid probability inputs', () => {
  const valid = calculateExpectedCreditLoss(0.02, 0.5, fromNumber(1000));
  assert.equal(valid.ok, true);
  assert.equal(toNumberClamped(valid.amount), 10);

  const invalid = calculateExpectedCreditLoss(1.2, 0.5, fromNumber(1000));
  assert.equal(invalid.ok, false);
  assert.equal(invalid.amount.m, 0);
});
