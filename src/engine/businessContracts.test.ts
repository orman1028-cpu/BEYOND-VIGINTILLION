import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUSINESS_ARCHITECTURE_RECORDS,
  PRODUCT_DEFINITIONS_V2,
  UNIT_ECONOMICS_PROFILES,
  VALUATION_PROFILES_V2,
  WORKFORCE_PROFILE_CONTRACTS,
  getBusinessArchitectureRecord,
  getUnitEconomicsProfile,
  getValuationProfileV2,
  getWorkforceProfileContract,
  validateBusinessContracts,
} from './contracts/businessContractRegistry';
import { SAVE_SCHEMA_VERSION } from './saveManager';

test('Phase 2 business contract registry validates all 92 businesses with zero errors', () => {
  const result = validateBusinessContracts();
  assert.equal(result.ok, true, `Contract validation errors: ${result.errors.join('; ')}`);
  assert.equal(result.recordCount, 92);
  assert.equal(result.errors.length, 0);
  assert.ok(SAVE_SCHEMA_VERSION >= 29, 'Save schema version must not downgrade below v29');
});

test('Phase 2 contract records satisfy ADR identity, revenue basis, and valuation guardrails', () => {
  const forwarder = getBusinessArchitectureRecord('freight_forwarder');
  assert.ok(forwarder);
  assert.deepEqual(forwarder.flowRoles, ['FORWARDER']);
  assert.equal(getUnitEconomicsProfile('freight_forwarder')?.quantityUnit, 'shipment_coordinated');

  const ibank = getBusinessArchitectureRecord('global_financial_corp');
  assert.ok(ibank);
  assert.equal(getUnitEconomicsProfile('global_financial_corp')?.revenueBasis, 'UNDERWRITING_FEES');

  assert.equal(getUnitEconomicsProfile('global_marketplace')?.revenueBasis, 'GMV_TAKE_RATE');
  assert.equal(getUnitEconomicsProfile('vertical_marketplace')?.revenueBasis, 'GMV_TAKE_RATE');
  assert.equal(getUnitEconomicsProfile('asset_management')?.revenueBasis, 'AUM_FEE');
  assert.equal(getUnitEconomicsProfile('banking')?.revenueBasis, 'NET_INTEREST_MARGIN');

  assert.deepEqual(getBusinessArchitectureRecord('agri_plantation')?.outputProductIds, ['raw_agri_commodities']);
  assert.deepEqual(getBusinessArchitectureRecord('food_factory')?.inputProductIds, ['raw_agri_commodities']);
  assert.deepEqual(getBusinessArchitectureRecord('food_factory')?.outputProductIds, ['food_ingredients']);
  assert.deepEqual(getBusinessArchitectureRecord('food_manufacturing')?.inputProductIds, ['food_ingredients']);
  assert.deepEqual(getBusinessArchitectureRecord('food_manufacturing')?.outputProductIds, ['packaged_food']);
  assert.deepEqual(getBusinessArchitectureRecord('bakery')?.outputProductIds, ['bakery_products']);
  assert.deepEqual(getBusinessArchitectureRecord('restaurant')?.outputProductIds, []);

  assert.notEqual(getValuationProfileV2('construction_contractor')?.method, 'NOI_CAP_RATE');
  assert.notEqual(getValuationProfileV2('property_brokerage')?.method, 'NOI_CAP_RATE');
  assert.equal(getValuationProfileV2('biotechnology')?.method, 'RISK_ADJUSTED_PIPELINE');
  assert.equal(getValuationProfileV2('advanced_research_center')?.method, 'RISK_ADJUSTED_PIPELINE');

  assert.ok(getWorkforceProfileContract('food_manufacturing'));
});

test('Phase 2 contracts are purely JSON-serializable with explicit evidence classes', () => {
  const roundTripped = JSON.parse(JSON.stringify(BUSINESS_ARCHITECTURE_RECORDS));
  assert.deepEqual(roundTripped, BUSINESS_ARCHITECTURE_RECORDS);

  for (const profile of Object.values(UNIT_ECONOMICS_PROFILES)) {
    assert.ok(
      ['EMPIRICAL_CALIBRATION', 'BALANCE_PARAMETER', 'UNVERIFIED'].includes(
        profile.simulationCalibration.evidenceClass
      )
    );
  }
  assert.equal(Object.keys(WORKFORCE_PROFILE_CONTRACTS).length, 92);
  assert.equal(Object.keys(VALUATION_PROFILES_V2).length, 92);
});

test('Phase 2 validator rejects duplicate IDs, duplicate food outputs, and forbidden roles', () => {
  const base = BUSINESS_ARCHITECTURE_RECORDS[0];
  const dupIdResult = validateBusinessContracts([base, base]);
  assert.equal(dupIdResult.ok, false);
  assert.ok(dupIdResult.errors.some((e) => e.includes('Duplicate businessId')));

  const dupProductResult = validateBusinessContracts(BUSINESS_ARCHITECTURE_RECORDS, [
    ...PRODUCT_DEFINITIONS_V2,
    PRODUCT_DEFINITIONS_V2[0],
  ]);
  assert.equal(dupProductResult.ok, false);
  assert.ok(dupProductResult.errors.some((e) => e.includes('Duplicate productId')));

  const badForwarder = {
    ...getBusinessArchitectureRecord('freight_forwarder')!,
    flowRoles: ['CARRIER' as const],
  };
  const badForwarderResult = validateBusinessContracts([badForwarder]);
  assert.equal(badForwarderResult.ok, false);
  assert.ok(badForwarderResult.errors.some((e) => e.includes('freight_forwarder must use FORWARDER')));

  const dupStageProducer = {
    ...getBusinessArchitectureRecord('bakery')!,
    outputProductIds: ['packaged_food'],
  };
  const dupStageResult = validateBusinessContracts([
    getBusinessArchitectureRecord('food_manufacturing')!,
    dupStageProducer,
  ]);
  assert.equal(dupStageResult.ok, false);
  assert.ok(dupStageResult.errors.some((e) => e.includes('Duplicate canonical output producer')));
});
