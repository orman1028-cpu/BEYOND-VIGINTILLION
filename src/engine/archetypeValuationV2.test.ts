import assert from 'node:assert/strict';
import test from 'node:test';
import { getValuationProfileV2 } from './contracts/businessContractRegistry';
import { BUSINESSES } from './data/industries';
import {
  evaluateArchetypeValuationV2,
  resolveValuationMethodV2,
  validateArchetypeValuationCatalog,
} from './globalBusinessValuation';

test('Phase 7 valuation catalog validates all 92 businesses with zero incompatible method assignments', () => {
  const res = validateArchetypeValuationCatalog();
  assert.equal(res.ok, true, `Valuation catalog errors: ${res.errors.join('; ')}`);
  assert.equal(res.businessCount, 92);

  // Confirm 100% parity with Phase 2 VALUATION_PROFILES_V2 contract registry
  for (const biz of BUSINESSES) {
    const contract = getValuationProfileV2(biz.id);
    assert.ok(contract, `Missing valuation contract for ${biz.id}`);
    const resolved = resolveValuationMethodV2(biz.id);
    assert.equal(resolved.method, contract.method, `Valuation method mismatch for ${biz.id}`);
  }
});

test('Phase 7 blocks NOI_CAP_RATE on contractors, brokerages, and marketplaces', () => {
  for (const id of ['construction_contractor', 'property_brokerage', 'global_marketplace', 'vertical_marketplace']) {
    assert.notEqual(resolveValuationMethodV2(id).method, 'NOI_CAP_RATE', `${id} must not use NOI_CAP_RATE`);
  }
  const contractor = evaluateArchetypeValuationV2({
    businessId: 'construction_contractor',
    assetBookValue: 250_000,
    backlogProfit: 100_000,
    multiple: 5,
    netDebt: 50_000,
  });
  assert.equal(contractor.metric, 'PROJECT_BACKLOG_EBITDA');
  assert.equal(contractor.values.enterpriseValue, 500_000);
  assert.equal(contractor.values.equityValue, 450_000);
  assert.equal(contractor.values.assetBookValue, 250_000);
  assert.equal(contractor.bookValuePreserved, true);
});

test('Phase 7 biotech R&D uses RISK_ADJUSTED_PIPELINE and never overwrites historical book value', () => {
  const bio = evaluateArchetypeValuationV2({
    businessId: 'biotechnology',
    assetBookValue: 1_200_000,
    pipelineMilestones: [
      { value: 10_000_000, probabilityOfSuccess: 0.25 },
      { value: 5_000_000, probabilityOfSuccess: 0.5 },
    ],
    netDebt: 1_000_000,
    transactionValue: 4_800_000,
  });
  assert.equal(bio.method, 'RISK_ADJUSTED_PIPELINE');
  assert.equal(bio.metric, 'RISK_ADJUSTED_NPV');
  assert.equal(bio.values.enterpriseValue, 5_000_000);
  assert.equal(bio.values.equityValue, 4_000_000);
  assert.equal(bio.values.assetBookValue, 1_200_000);
  assert.equal(bio.values.transactionValue, 4_800_000);
  assert.equal(bio.bookValuePreserved, true);
});

test('Phase 7 separates NOI property, NAV finance, DCF infrastructure, and ARR software methods', () => {
  const prop = evaluateArchetypeValuationV2({
    businessId: 'commercial_building',
    assetBookValue: 5_000_000,
    noi: 600_000,
    capRatePct: 6,
  });
  assert.equal(prop.method, 'NOI_CAP_RATE');
  assert.equal(prop.values.enterpriseValue, 10_000_000);
  assert.equal(prop.values.assetBookValue, 5_000_000);

  const bank = evaluateArchetypeValuationV2({
    businessId: 'banking',
    assetBookValue: 20_000_000,
    netAssets: 18_000_000,
    regulatoryCapital: 7_000_000,
  });
  assert.equal(bank.method, 'NAV');
  assert.equal(bank.values.nav, 25_000_000);
  assert.equal(bank.values.equityValue, 25_000_000);

  const solar = evaluateArchetypeValuationV2({
    businessId: 'solar_energy',
    assetBookValue: 4_000_000,
    projectedCashFlows: [1_000_000, 1_000_000],
    discountRatePct: 10,
  });
  assert.equal(solar.method, 'DCF');
  assert.ok(Math.abs(solar.values.enterpriseValue - (1_000_000 / 1.1 + 1_000_000 / 1.21)) < 1e-2);

  const saas = evaluateArchetypeValuationV2({
    businessId: 'saas_platform',
    assetBookValue: 300_000,
    arr: 2_000_000,
    multiple: 6,
  });
  assert.equal(saas.method, 'ARR_MULTIPLE');
  assert.equal(saas.values.enterpriseValue, 12_000_000);
  assert.equal(saas.values.assetBookValue, 300_000);
});
