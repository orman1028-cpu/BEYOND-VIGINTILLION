import assert from 'node:assert/strict';
import test from 'node:test';
import { fromNumber, toNumberClamped } from './bigNum';
import { createInitialState } from './gameEngine';
import {
  LEGACY_FOOD_BUCKET_ID,
  LEGACY_HEALTHCARE_BUCKET_ID,
  migrateV29PayloadToV30,
} from './migrations/migrateV29ToV30';
import { serializeState } from './saveManager';
import {
  CANONICAL_PRODUCT_STAGES,
  CANONICAL_PRODUCT_STAGE_MAP,
  LEGACY_CHAIN_FLOW_KINDS,
  classifyBusinessFlowKind,
  evaluateLogisticsCapacityBreakdown,
  stepMultiStageFoodFlowV30,
  validateSupplyChainMemberships,
  type ProductStageDefinition,
} from './supplyChain';

function approxEqual(actual: number, expected: number, tolerance = 1e-6, label = ''): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label ? `${label}: ` : ''}expected ${expected}, got ${actual} (diff ${Math.abs(actual - expected)})`
  );
}

test('Phase 4 canonical food stages are distinct, unit-typed, and pass membership validation with zero errors', () => {
  const report = validateSupplyChainMemberships();
  assert.equal(report.ok, true, `Expected 0 canonical errors, got: ${JSON.stringify(report.canonicalErrors)}`);
  assert.equal(report.canonicalErrors.length, 0);

  // Known Phase 0 legacy v29 overlaps are surfaced transparently as non-blocking warnings
  assert.ok(report.legacyOverlapWarnings.length > 0);
  assert.ok(report.legacyOverlapWarnings.some((w) => w.businessId === 'freight_forwarder'));
  assert.ok(report.legacyOverlapWarnings.some((w) => w.businessId === 'orbital_infrastructure'));
  assert.ok(report.legacyOverlapWarnings.some((w) => w.businessId === 'energy_distribution'));

  // Distinct food stages and producers (ADR-003)
  assert.deepEqual(CANONICAL_PRODUCT_STAGE_MAP.raw_agri_commodities.producerBusinessIds, ['agri_plantation']);
  assert.equal(CANONICAL_PRODUCT_STAGE_MAP.raw_agri_commodities.unit, 'tonne');
  assert.deepEqual(CANONICAL_PRODUCT_STAGE_MAP.food_ingredients.producerBusinessIds, ['food_factory']);
  assert.equal(CANONICAL_PRODUCT_STAGE_MAP.food_ingredients.inputs[0].productId, 'raw_agri_commodities');
  assert.deepEqual(CANONICAL_PRODUCT_STAGE_MAP.packaged_food.producerBusinessIds, ['food_manufacturing']);
  assert.equal(CANONICAL_PRODUCT_STAGE_MAP.packaged_food.unit, 'case');
  assert.deepEqual(CANONICAL_PRODUCT_STAGE_MAP.bakery_products.producerBusinessIds, ['bakery']);
  assert.equal(CANONICAL_PRODUCT_STAGE_MAP.bakery_products.unit, 'tray');
  assert.equal(CANONICAL_PRODUCT_STAGE_MAP.bakery_products.stage, 'distinct_finished_good');

  // Every numeric stage definition has explicit evidence class
  for (const stage of CANONICAL_PRODUCT_STAGES) {
    assert.equal(stage.evidenceClass, 'BALANCE_PARAMETER');
    assert.ok(stage.yieldFactor > 0 && stage.yieldFactor <= 1);
  }
});

test('Phase 4 ADR-001: freight_forwarder adds coordination throughput only, never owned physical lift', () => {
  const s = createInitialState();
  s.businesses.freight_forwarder = { owned: 3, level: 2, branches: 1 };

  // Alone, even if accidentally passed inside ownedCarrierBusinessIds
  const alone = evaluateLogisticsCapacityBreakdown(
    s,
    'test_forwarder_alone',
    ['freight_forwarder'],
    ['freight_forwarder'],
    0
  );
  assert.equal(alone.ownedCarrierCapacityPerSec, 0);
  assert.equal(alone.contractedCarrierCapacityPerSec, 0);
  assert.ok(alone.forwarderCoordinationCapacityPerSec > 0);
  assert.equal(alone.effectiveDispatchCapacityPerSec, 0);
  assert.equal(alone.coordinationWithoutCarrierLift, true);

  // With contracted carrier capacity, forwarder unlocks min(contracted, coordination)
  const withContract = evaluateLogisticsCapacityBreakdown(
    s,
    'test_forwarder_contract',
    ['trucking_company'],
    ['freight_forwarder'],
    10
  );
  assert.equal(withContract.ownedCarrierCapacityPerSec, 0);
  assert.equal(withContract.contractedCarrierCapacityPerSec, 10);
  assert.equal(withContract.effectiveDispatchCapacityPerSec, 10);
  assert.equal(withContract.coordinationWithoutCarrierLift, false);

  // Adding owned carrier adds owned physical lift cleanly without touching forwarder coordination
  s.businesses.trucking_company = { owned: 2, level: 1, branches: 1 };
  const withOwned = evaluateLogisticsCapacityBreakdown(
    s,
    'test_forwarder_and_owned',
    ['trucking_company'],
    ['freight_forwarder'],
    10
  );
  approxEqual(withOwned.ownedCarrierCapacityPerSec, 9, 1e-6);
  approxEqual(withOwned.effectiveDispatchCapacityPerSec, 19, 1e-6);
});

test('Phase 4 classifies finance, advisory, healthcare, frontier, and digital businesses as non-physical flows', () => {
  assert.equal(classifyBusinessFlowKind('global_financial_corp'), 'service_contract');
  assert.equal(classifyBusinessFlowKind('management_consulting'), 'service_contract');
  assert.equal(classifyBusinessFlowKind('clinic'), 'service_contract');
  assert.equal(classifyBusinessFlowKind('biotechnology'), 'service_contract');
  assert.equal(classifyBusinessFlowKind('freight_forwarder'), 'service_contract');

  assert.equal(classifyBusinessFlowKind('subscription_media'), 'usage_stream');
  assert.equal(classifyBusinessFlowKind('saas_platform'), 'usage_stream');
  assert.equal(classifyBusinessFlowKind('solar_energy'), 'usage_stream');

  assert.equal(classifyBusinessFlowKind('agri_plantation'), 'physical_inventory');
  assert.equal(classifyBusinessFlowKind('food_factory'), 'physical_inventory');
  assert.equal(classifyBusinessFlowKind('food_manufacturing'), 'physical_inventory');

  assert.equal(LEGACY_CHAIN_FLOW_KINDS.advisory_talent, 'service_contract');
  assert.equal(LEGACY_CHAIN_FLOW_KINDS.healthcare_pharma, 'service_contract');
  assert.equal(LEGACY_CHAIN_FLOW_KINDS.knowledge_media, 'usage_stream');
  assert.equal(LEGACY_CHAIN_FLOW_KINDS.energy_compute, 'usage_stream');
});

test('Phase 4 membership validator rejects non-carrier capacity, overlaps, service-as-physical, and frontier-legacy mix', () => {
  const badStages: ProductStageDefinition[] = [
    {
      ...CANONICAL_PRODUCT_STAGE_MAP.raw_agri_commodities,
      producerBusinessIds: ['global_financial_corp', 'global_financial_corp'],
      ownedCarrierBusinessIds: ['freight_forwarder'],
      forwarderBusinessIds: ['freight_forwarder'],
      storageBusinessIds: ['warehouse'],
      customerBusinessIds: ['warehouse'],
    },
    {
      ...CANONICAL_PRODUCT_STAGE_MAP.frontier_biomedical,
      inputs: [{ productId: LEGACY_HEALTHCARE_BUCKET_ID, qtyPerOutputUnit: 1 }],
    },
  ];
  const report = validateSupplyChainMemberships(badStages, []);
  assert.equal(report.ok, false);
  const codes = new Set(report.canonicalErrors.map((e) => e.code));
  assert.ok(codes.has('duplicate_in_role'));
  assert.ok(codes.has('service_as_physical_inventory'));
  assert.ok(codes.has('non_carrier_physical_capacity'));
  assert.ok(codes.has('forwarder_counted_as_carrier'));
  assert.ok(codes.has('role_overlap'));
  assert.ok(codes.has('legacy_frontier_mix'));
});

test('Phase 4 multi-stage food step isolates legacy v29 buckets, keeps frontier zero, and conserves cost basis', () => {
  const s = createInitialState();
  s.businesses.agri_plantation = { owned: 2, level: 1, branches: 1 };
  s.businesses.food_factory = { owned: 1, level: 1, branches: 1 };
  s.businesses.food_manufacturing = { owned: 1, level: 1, branches: 1 };
  s.businesses.bakery = { owned: 1, level: 1, branches: 1 };
  s.businesses.biotechnology = { owned: 2, level: 2, branches: 1 };

  // Seed legacy v29 inventories before migration
  s.supplyChain.food_staples.warehouseInventory = fromNumber(800);
  s.supplyChain.food_staples.warehousePaidUnits = fromNumber(500);
  s.supplyChain.healthcare_pharma.warehouseInventory = fromNumber(450);

  const mig = migrateV29PayloadToV30(JSON.stringify(serializeState(s)), { timestampMs: 1735430400000 });
  assert.equal(mig.ok, true);
  if (!mig.ok) return;

  // Step 1: produce raw agri & propagate down stages
  const step1 = stepMultiStageFoodFlowV30(s, mig.candidate.supplyFlowV30, 5);
  assert.equal(step1.legacyFoodUntouched, true);
  assert.equal(step1.legacyHealthcareUntouched, true);
  assert.equal(step1.frontierRemainsZeroInventory, true);

  approxEqual(toNumberClamped(step1.nextFlowState.products[LEGACY_FOOD_BUCKET_ID].warehouseUnits), 800);
  approxEqual(toNumberClamped(step1.nextFlowState.products[LEGACY_HEALTHCARE_BUCKET_ID].warehouseUnits), 450);
  assert.equal(toNumberClamped(step1.nextFlowState.products.frontier_biomedical.warehouseUnits), 0);

  // Confirm multi-stage flow actually ran without negative inventory
  for (const pid of ['raw_agri_commodities', 'food_ingredients', 'packaged_food', 'bakery_products']) {
    const bucket = step1.nextFlowState.products[pid];
    assert.ok(toNumberClamped(bucket.warehouseUnits) >= 0, `${pid} warehouseUnits negative`);
    assert.ok(toNumberClamped(bucket.warehouseUnpaidCostBasis) >= 0, `${pid} cost basis negative`);
    assert.ok(toNumberClamped(bucket.cumulativeProduced) > 0, `${pid} should have produced positive units`);
  }

  // Cost basis conservation check across all 4 food stages:
  // Sum(ending cost basis) === Sum(processing cost added across stages)
  const totalEndingBasis = ['raw_agri_commodities', 'food_ingredients', 'packaged_food', 'bakery_products'].reduce(
    (sum, pid) =>
      sum +
      toNumberClamped(step1.nextFlowState.products[pid].warehousePrepaidCostBasis) +
      toNumberClamped(step1.nextFlowState.products[pid].warehouseUnpaidCostBasis),
    0
  );
  const totalProcCost = ['raw_agri_commodities', 'food_ingredients', 'packaged_food', 'bakery_products'].reduce(
    (sum, pid) => sum + toNumberClamped(step1.stageMetrics[pid].processingCostAdded),
    0
  );
  approxEqual(totalEndingBasis, totalProcCost, 1e-4, 'Total multi-stage cost basis conservation');
});

test('Phase 4 allocates scarce food_ingredients proportionally without negative stock or double-spend', () => {
  const s = createInitialState();
  s.businesses.food_manufacturing = { owned: 5, level: 2, branches: 1 };
  s.businesses.bakery = { owned: 5, level: 2, branches: 1 };

  const mig = migrateV29PayloadToV30(JSON.stringify(serializeState(s)));
  assert.equal(mig.ok, true);
  if (!mig.ok) return;

  const flow = mig.candidate.supplyFlowV30;
  // Seed only 1 tonne of prepaid food_ingredients ($100 basis), far below combined demand
  flow.products.food_ingredients.warehouseUnits = fromNumber(1);
  flow.products.food_ingredients.paidWarehouseUnits = fromNumber(1);
  flow.products.food_ingredients.warehousePrepaidCostBasis = fromNumber(100);

  const res = stepMultiStageFoodFlowV30(s, flow, 5);
  const consumedPackaged = toNumberClamped(res.stageMetrics.packaged_food.consumedInputUnits.food_ingredients);
  const consumedBakery = toNumberClamped(res.stageMetrics.bakery_products.consumedInputUnits.food_ingredients);
  approxEqual(consumedPackaged + consumedBakery, 1, 1e-6, 'Combined scarce ingredient consumption');
  assert.equal(res.stageMetrics.packaged_food.bottleneck, 'input_starved');
  assert.equal(res.stageMetrics.bakery_products.bottleneck, 'input_starved');
  approxEqual(toNumberClamped(res.nextFlowState.products.food_ingredients.warehouseUnits), 0, 1e-6);
  approxEqual(toNumberClamped(res.nextFlowState.products.food_ingredients.paidWarehouseUnits), 0, 1e-6);
  approxEqual(toNumberClamped(res.nextFlowState.products.food_ingredients.warehousePrepaidCostBasis), 0, 1e-6);

  // Transferred prepaid cost basis conserved exactly ($100 split across finished stages)
  const transferred =
    toNumberClamped(res.stageMetrics.packaged_food.transferredCostBasis) +
    toNumberClamped(res.stageMetrics.bakery_products.transferredCostBasis);
  approxEqual(transferred, 100, 1e-4, 'Transferred cost basis conserved');
});
