import assert from 'node:assert/strict';
import test from 'node:test';
import { fromNumber, toNumberClamped } from '../bigNum';
import { BUSINESSES } from '../data/industries';
import { buildLegacyV29SaveFixture } from '../fixtures/phase0Baseline';
import { createInitialState } from '../gameEngine';
import { SAVE_SCHEMA_VERSION, serializeState } from '../saveManager';
import {
  LEGACY_FOOD_BUCKET_ID,
  LEGACY_HEALTHCARE_BUCKET_ID,
  V30_NEW_ZERO_PRODUCT_IDS,
  computePayloadChecksum,
  migrateV29PayloadToV30,
  restoreV30Candidate,
  serializeV30Candidate,
} from './migrateV29ToV30';

test('M-EMPTY: default v29 migrates to valid v30 candidate with all new product buckets zero', () => {
  assert.ok(SAVE_SCHEMA_VERSION >= 29, 'Save schema version must remain >= v29');
  const raw = JSON.stringify(serializeState(createInitialState()));
  const res = migrateV29PayloadToV30(raw, { timestampMs: 1735430400000 });
  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.candidate.schemaVersion, 30);
  assert.equal(res.candidate.migration.sourceSchemaVersion, 29);
  assert.equal(res.candidate.migration.targetSchemaVersion, 30);
  assert.equal(res.recoveryPayloadV29, raw);
  for (const id of V30_NEW_ZERO_PRODUCT_IDS) {
    assert.equal(toNumberClamped(res.candidate.supplyFlowV30.products[id].warehouseUnits), 0);
    assert.equal(toNumberClamped(res.candidate.supplyFlowV30.products[id].channelUnits), 0);
  }
});

test('M-FOOD-PAID & M-FOOD-MIXED: food_staples copies verbatim with no guessed stage allocation', () => {
  const s = createInitialState();
  s.supplyChain.food_staples.warehouseInventory = fromNumber(1000);
  s.supplyChain.food_staples.warehousePaidUnits = fromNumber(650);
  s.supplyChain.food_staples.warehousePrepaidCostBasis = fromNumber(3250);
  s.supplyChain.food_staples.warehouseUnpaidCostBasis = fromNumber(1750);
  s.supplyChain.food_staples.retailInventory = fromNumber(400);
  s.supplyChain.food_staples.retailPaidUnits = fromNumber(250);
  s.supplyChain.food_staples.retailPrepaidCostBasis = fromNumber(1250);
  s.supplyChain.food_staples.retailUnpaidCostBasis = fromNumber(750);
  s.supplyChain.food_staples.cumulativeProduced = fromNumber(5000);
  s.supplyChain.food_staples.cumulativeSold = fromNumber(3600);
  s.supplyChain.food_staples.storageTier = 3;

  const res = migrateV29PayloadToV30(JSON.stringify(serializeState(s)));
  assert.equal(res.ok, true);
  if (!res.ok) return;

  const legacyFood = res.candidate.supplyFlowV30.products[LEGACY_FOOD_BUCKET_ID];
  assert.equal(toNumberClamped(legacyFood.warehouseUnits), 1000);
  assert.equal(toNumberClamped(legacyFood.paidWarehouseUnits), 650);
  assert.equal(toNumberClamped(legacyFood.warehousePrepaidCostBasis), 3250);
  assert.equal(toNumberClamped(legacyFood.warehouseUnpaidCostBasis), 1750);
  assert.equal(toNumberClamped(legacyFood.channelUnits), 400);
  assert.equal(toNumberClamped(legacyFood.paidChannelUnits), 250);
  assert.equal(toNumberClamped(legacyFood.cumulativeProduced), 5000);
  assert.equal(toNumberClamped(legacyFood.cumulativeSold), 3600);
  assert.equal(legacyFood.storageTier, 3);

  for (const stage of ['raw_agri_commodities', 'food_ingredients', 'packaged_food', 'bakery_products']) {
    assert.equal(toNumberClamped(res.candidate.supplyFlowV30.products[stage].warehouseUnits), 0);
  }
});

test('M-HEALTH & M-LIFE-SCIENCE: healthcare stock copied verbatim, frontier starts zero, genomics preserved once', () => {
  const s = createInitialState();
  s.businesses.biotechnology = { owned: 2, level: 3, branches: 1 };
  s.businesses.clinic = { owned: 1, level: 2, branches: 1 };
  s.upgrades.push('corp_health_genomics');
  s.corporate.mergers.push('merger_interstellar_house');
  s.supplyChain.healthcare_pharma.warehouseInventory = fromNumber(500);
  s.supplyChain.healthcare_pharma.warehousePaidUnits = fromNumber(300);

  const res = migrateV29PayloadToV30(JSON.stringify(serializeState(s)));
  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(
    toNumberClamped(res.candidate.supplyFlowV30.products[LEGACY_HEALTHCARE_BUCKET_ID].warehouseUnits),
    500
  );
  assert.equal(
    toNumberClamped(res.candidate.supplyFlowV30.products.frontier_biomedical.warehouseUnits),
    0
  );
  assert.ok(res.candidate.migration.grandfatheredSectors.includes('healthcare'));
  assert.ok(res.candidate.migration.grandfatheredSectors.includes('frontier_biotech'));
  assert.equal(res.candidate.migration.lifeSciencesCompatibility.hasGenomicsUpgrade, true);
  assert.equal(res.candidate.migration.lifeSciencesCompatibility.legacyHealthcareMerged, true);
  assert.equal(res.candidate.migration.lifeSciencesCompatibility.essentialHealthcarePreserved, true);
  assert.equal(res.candidate.migration.lifeSciencesCompatibility.combinedLegacyOwnershipUnits, 3);
  assert.equal(
    res.candidate.data.upgrades.filter((u) => u === 'corp_health_genomics').length,
    1
  );
});

test('M-WORKFORCE, M-FULL-REGISTRY, M-REPEAT & M-ROUNDTRIP preserve all 92 businesses and remain idempotent', () => {
  const original = buildLegacyV29SaveFixture();
  const raw = JSON.stringify(serializeState(original));
  const checksum = computePayloadChecksum(raw);

  const first = migrateV29PayloadToV30(raw, { expectedChecksum: checksum });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.idempotentReuse, false);

  for (const biz of BUSINESSES) {
    assert.deepEqual(first.candidate.data.businesses[biz.id], original.businesses[biz.id]);
  }
  for (const [bizId, roles] of Object.entries(original.workforce.assignments)) {
    for (const [roleId, count] of Object.entries(roles)) {
      assert.equal(
        toNumberClamped(first.candidate.data.workforce.assignments[bizId]?.[roleId] ?? fromNumber(0)),
        toNumberClamped(count),
        `Workforce assignment drifted for ${bizId}.${roleId}`
      );
    }
  }
  assert.equal(
    toNumberClamped(first.candidate.data.capitalMarkets.totalFeesCollectedUsd),
    toNumberClamped(original.capitalMarkets.totalFeesCollectedUsd)
  );

  // M-REPEAT: re-running migration on serialized v30 candidate is a lossless no-op
  const serializedV30 = serializeV30Candidate(first.candidate);
  const second = migrateV29PayloadToV30(serializedV30);
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.equal(second.idempotentReuse, true);
  assert.deepEqual(second.candidate, first.candidate);

  // M-ROUNDTRIP: deserialize and compare
  const restored = restoreV30Candidate(serializedV30);
  assert.ok(restored);
  assert.equal(restored.schemaVersion, 30);
  assert.ok(
    Math.abs(toNumberClamped(restored.supplyFlowV30.products[LEGACY_FOOD_BUCKET_ID].warehouseUnits) - 2400) < 1e-9,
    'LEGACY_FOOD_BUCKET_ID warehouseUnits should preserve 2400 within float tolerance'
  );
  assert.ok(
    Math.abs(toNumberClamped(restored.supplyFlowV30.products[LEGACY_HEALTHCARE_BUCKET_ID].warehouseUnits) - 920) < 1e-9,
    'LEGACY_HEALTHCARE_BUCKET_ID warehouseUnits should preserve 920 within float tolerance'
  );
});

test('M-FAIL: malformed JSON, non-finite BigNum, checksum mismatch, and paid>inventory fail closed', () => {
  const badJson = '{not valid json';
  const r1 = migrateV29PayloadToV30(badJson);
  assert.equal(r1.ok, false);
  assert.equal(r1.recoveryPayloadV29, badJson);

  const valid = JSON.stringify(serializeState(createInitialState()));
  const r2 = migrateV29PayloadToV30(valid, { expectedChecksum: '0000000000000000' });
  assert.equal(r2.ok, false);
  assert.equal(r2.recoveryPayloadV29, valid);

  const badBigNum = JSON.parse(valid);
  badBigNum.cash = { m: -10, e: 2 };
  const r3 = migrateV29PayloadToV30(JSON.stringify(badBigNum));
  assert.equal(r3.ok, false);

  const overPaid = createInitialState();
  overPaid.supplyChain.food_staples.warehouseInventory = fromNumber(10);
  overPaid.supplyChain.food_staples.warehousePaidUnits = fromNumber(25);
  const r4 = migrateV29PayloadToV30(JSON.stringify(serializeState(overPaid)));
  assert.equal(r4.ok, false);
  assert.ok(!r4.ok && r4.error.includes('paidWarehouseUnits'));
});
