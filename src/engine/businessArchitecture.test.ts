import assert from 'node:assert/strict';
import test from 'node:test';
import { BUSINESSES, SECTORS } from './data/industries';
import { JOB_ROLES } from './workforce';
import {
  BUSINESS_ARCHETYPE_ASSIGNMENTS,
  BUSINESS_ARCHETYPE_DEFINITIONS,
  BUSINESS_ARCHITECTURE_REGISTRY,
  LEGACY_NUMERIC_PARAMETER_PROVENANCE,
  PLANNED_PRODUCT_STAGE_CONTRACTS,
  PRODUCT_CATALOG,
  PRODUCT_FLOW_MEMBERSHIPS,
  PRODUCT_MAP,
  SECTOR_DEFAULT_ARCHETYPE,
  UNIT_ECONOMICS_PROFILES,
  VALUATION_PROFILES,
  WORKFORCE_PROFILES,
  validateBusinessArchitectureRegistry,
} from './data/businessArchitecture';

test('business architecture registry covers all 15 sectors and all 92 stable Business IDs', () => {
  const validation = validateBusinessArchitectureRegistry();
  assert.deepEqual(validation.issues, []);
  assert.equal(validation.valid, true);
  assert.equal(SECTORS.length, 15);
  assert.equal(new Set(SECTORS.map((sector) => sector.id)).size, 15);
  assert.equal(BUSINESSES.length, 92);
  assert.equal(new Set(BUSINESSES.map((business) => business.id)).size, 92);
  assert.equal(Object.keys(BUSINESS_ARCHITECTURE_REGISTRY).length, 92);
  assert.deepEqual(
    Object.keys(BUSINESS_ARCHETYPE_ASSIGNMENTS).sort(),
    BUSINESSES.map((business) => business.id).sort()
  );
});

test('every sector default and business archetype resolves to unit-economics, workforce and valuation contracts', () => {
  for (const sector of SECTORS) {
    const archetypeId = SECTOR_DEFAULT_ARCHETYPE[sector.id];
    assert.ok(BUSINESS_ARCHETYPE_DEFINITIONS[archetypeId], `Missing default archetype for ${sector.id}`);
  }

  for (const business of BUSINESSES) {
    const record = BUSINESS_ARCHITECTURE_REGISTRY[business.id];
    assert.ok(BUSINESS_ARCHETYPE_DEFINITIONS[record.archetypeId], business.id);
    assert.ok(UNIT_ECONOMICS_PROFILES[record.unitEconomicsProfileId], business.id);
    assert.ok(WORKFORCE_PROFILES[record.workforceProfileId], business.id);
    assert.ok(VALUATION_PROFILES[record.valuationProfileId], business.id);
    assert.equal(record.sectorId, business.sectorId);
  }

  assert.equal(Object.keys(UNIT_ECONOMICS_PROFILES).length, Object.keys(BUSINESS_ARCHETYPE_DEFINITIONS).length);
  assert.equal(Object.keys(WORKFORCE_PROFILES).length, Object.keys(BUSINESS_ARCHETYPE_DEFINITIONS).length);
  assert.equal(Object.keys(VALUATION_PROFILES).length, Object.keys(BUSINESS_ARCHETYPE_DEFINITIONS).length);
});

test('financial, marketplace and logistics archetypes keep distinct revenue bases', () => {
  assert.equal(BUSINESS_ARCHETYPE_DEFINITIONS.marketplace_platform.unitEconomicsTemplateId, 'GMV_TAKE_RATE');
  assert.equal(BUSINESS_ARCHETYPE_DEFINITIONS.asset_manager.unitEconomicsTemplateId, 'AUM_FEE');
  assert.equal(BUSINESS_ARCHETYPE_DEFINITIONS.commercial_bank.unitEconomicsTemplateId, 'NET_INTEREST_MARGIN');
  assert.equal(BUSINESS_ARCHETYPE_DEFINITIONS.insurer.unitEconomicsTemplateId, 'INSURANCE_PREMIUMS');
  assert.equal(BUSINESS_ARCHETYPE_DEFINITIONS.investment_bank.unitEconomicsTemplateId, 'UNDERWRITING_FEES');
  assert.equal(BUSINESS_ARCHETYPE_DEFINITIONS.freight_forwarder.unitEconomicsTemplateId, 'FREIGHT_VOLUME');
  assert.equal(BUSINESS_ARCHETYPE_DEFINITIONS.franchise_licensor.unitEconomicsTemplateId, 'ROYALTY');
  assert.equal(BUSINESS_ARCHETYPE_DEFINITIONS.property_operator.unitEconomicsTemplateId, 'RENTAL_NOI');
  assert.equal(BUSINESS_ARCHETYPE_DEFINITIONS.ecommerce_merchant.unitEconomicsTemplateId, 'PRODUCT_SALES');

  assert.equal(VALUATION_PROFILES.val_commercial_bank.method, 'NAV');
  assert.equal(VALUATION_PROFILES.val_asset_manager.method, 'EBITDA_MULTIPLE');
  assert.equal(VALUATION_PROFILES.val_investment_bank.method, 'EBITDA_MULTIPLE');
  assert.equal(VALUATION_PROFILES.val_biotech_pipeline.method, 'RISK_ADJUSTED_PIPELINE');
});

test('workforce profile role references resolve to existing stable engine role IDs', () => {
  const knownRoleIds = new Set(Object.keys(JOB_ROLES));
  for (const profile of Object.values(WORKFORCE_PROFILES)) {
    for (const roleId of profile.roleIds) {
      assert.ok(knownRoleIds.has(roleId), `Unknown workforce role ${roleId} in ${profile.id}`);
    }
    for (const roleId of profile.criticalRoleIds) {
      assert.ok(profile.roleIds.includes(roleId), `Critical role ${roleId} is not in ${profile.id}`);
    }
    assert.deepEqual(profile.numericAssumptions, [], 'Phase 2 must not introduce uncalibrated workforce quantities');
  }
});

test('legacy product memberships and planned Phase 4 food stages remain distinct', () => {
  assert.equal(PRODUCT_CATALOG.length, 11);
  assert.equal(new Set(PRODUCT_CATALOG.map((product) => product.productId)).size, 11);
  assert.equal(Object.keys(PRODUCT_MAP).length, 11);
  assert.equal(PRODUCT_CATALOG.filter((product) => product.lifecycle === 'LEGACY_ACTIVE').length, 8);
  assert.equal(PRODUCT_CATALOG.filter((product) => product.lifecycle === 'PLANNED_PHASE4').length, 3);
  assert.equal(PLANNED_PRODUCT_STAGE_CONTRACTS.length, 4);
  assert.ok(PRODUCT_FLOW_MEMBERSHIPS.length > 0);

  for (const membership of PRODUCT_FLOW_MEMBERSHIPS) {
    assert.equal(membership.lifecycle, 'LEGACY_ACTIVE');
    assert.ok(PRODUCT_MAP[membership.productId]);
    assert.ok(BUSINESS_ARCHITECTURE_REGISTRY[membership.businessId]);
    if (membership.businessId === 'freight_forwarder') assert.equal(membership.role, 'FORWARDER');
    if (membership.role === 'CARRIER') assert.notEqual(membership.businessId, 'freight_forwarder');
  }
  assert.ok(PRODUCT_FLOW_MEMBERSHIPS.some((membership) => membership.businessId === 'freight_forwarder'));
  assert.ok(PRODUCT_FLOW_MEMBERSHIPS.every((membership) => membership.businessId !== 'freight_forwarder' || membership.role === 'FORWARDER'));
  for (const stage of PLANNED_PRODUCT_STAGE_CONTRACTS) {
    assert.equal(stage.activationPhase, 'PHASE_4');
    assert.ok(PRODUCT_MAP[stage.outputProductId]);
    assert.ok(BUSINESS_ARCHITECTURE_REGISTRY[stage.businessId]);
  }

  assert.equal(PRODUCT_MAP.raw_agri_commodities.lifecycle, 'PLANNED_PHASE4');
  assert.equal(PRODUCT_MAP.food_ingredients.lifecycle, 'PLANNED_PHASE4');
  assert.equal(PRODUCT_MAP.bakery_products.lifecycle, 'PLANNED_PHASE4');
  assert.equal(PRODUCT_MAP.packaged_food.lifecycle, 'LEGACY_ACTIVE');
});

test('business-level activity codes remain pending until source and effective date are verified', () => {
  for (const record of Object.values(BUSINESS_ARCHITECTURE_REGISTRY)) {
    assert.equal(record.classificationStatus, 'PENDING_SOURCE_VERIFICATION');
    assert.deepEqual(record.classifications, []);
  }
});

test('legacy economic parameter provenance does not relabel balance inputs as empirical observations', () => {
  assert.equal(LEGACY_NUMERIC_PARAMETER_PROVENANCE.businessCatalog.evidenceClass, 'BALANCE_PARAMETER');
  assert.equal(LEGACY_NUMERIC_PARAMETER_PROVENANCE.workforce.evidenceClass, 'BALANCE_PARAMETER');
  assert.equal(LEGACY_NUMERIC_PARAMETER_PROVENANCE.valuation.evidenceClass, 'BALANCE_PARAMETER');
  assert.equal(LEGACY_NUMERIC_PARAMETER_PROVENANCE.sectorBenchmarks.evidenceClass, 'UNVERIFIED');
  for (const profile of Object.values(VALUATION_PROFILES)) {
    assert.equal(profile.confidence, 'UNASSESSED');
  }
  for (const profile of Object.values(UNIT_ECONOMICS_PROFILES)) {
    assert.equal(profile.simulationCalibration.evidenceClass, 'UNVERIFIED');
  }
});
