import test from 'node:test';
import assert from 'node:assert/strict';
import { add, toNumberClamped } from './bigNum';
import {
  deriveBusinessDecisionMetrics,
  deriveCorporateReportingSummary,
  getBusinessMetadata,
  getPlayerBusinessClassification,
  getPlayerSectorOverviewText,
} from './businessCardMetrics';
import { BUSINESSES, SECTORS } from './data/industries';
import { computeEconomy } from './economy';
import { createInitialState } from './gameEngine';

test('Phase 9: ADR-001/002/003 metadata and player communication align across forwarder, investment bank, and food stages', () => {
  const ffMeta = getBusinessMetadata('freight_forwarder');
  assert.equal(ffMeta.isicCode, 'H-523');
  assert.equal(ffMeta.kbli2025Code, '52311');
  assert.equal(ffMeta.formatTag, 'Freight Forwarder');
  assert.equal(ffMeta.assetTenure, 'Asset-Light · Retainer');
  assert.notEqual(ffMeta.formatTag, 'Port Terminal');

  const ffPlayer = getPlayerBusinessClassification('freight_forwarder');
  assert.equal(ffPlayer.flowKind, 'service_contract');
  assert.equal(ffPlayer.flowKindLabel, 'Service Contract');
  assert.equal(ffPlayer.revenueMetricLabel, 'Forwarding Fee (Pass-Through Excl.)');
  assert.equal(ffPlayer.hasVolumeExclusion, true);

  const ibMeta = getBusinessMetadata('global_financial_corp');
  assert.equal(ibMeta.isicCode, 'K-6619');
  assert.equal(ibMeta.kbli2025Code, '66196');
  assert.equal(ibMeta.formatTag, 'Investment Bank');

  const ibPlayer = getPlayerBusinessClassification('global_financial_corp');
  assert.equal(ibPlayer.revenueMetricLabel, 'Mandate & Advisory Fees');
  assert.equal(ibPlayer.hasVolumeExclusion, true);

  const foodIngMeta = getBusinessMetadata('food_factory');
  const foodPkgMeta = getBusinessMetadata('food_manufacturing');
  assert.equal(foodIngMeta.formatTag, 'Bulk Ingredients');
  assert.equal(foodPkgMeta.formatTag, 'Packaged Foods');
});

test('Phase 9: All 15 sectors and 92 businesses expose clean player-facing descriptors without ISIC/KBLI jargon', () => {
  assert.equal(SECTORS.length, 15);
  assert.equal(BUSINESSES.length, 92);

  for (const sector of SECTORS) {
    const overview = getPlayerSectorOverviewText(sector.id);
    assert.ok(overview.length > 10, `Missing overview for ${sector.id}`);
    assert.equal(/\bISIC\b|\bKBLI\b/i.test(overview), false, `ISIC/KBLI leaked in ${sector.id} overview: ${overview}`);
  }

  const state = createInitialState();
  const economy = computeEconomy(state);
  for (const biz of BUSINESSES) {
    const dm = deriveBusinessDecisionMetrics(state, economy, biz.id, 1);
    assert.ok(dm, `Missing metrics for ${biz.id}`);
    assert.ok(dm.flowKindLabel.length > 0);
    assert.ok(dm.revenueMetricLabel.length > 0);
    assert.equal(/\bISIC\b|\bKBLI\b/i.test(dm.revenueMetricLabel), false);
  }
});

test('Phase 9: deriveCorporateReportingSummary reconciles recognized external revenue into product/service vs fee/spread streams', () => {
  const base = createInitialState();
  const seeded = {
    ...base,
    businesses: {
      ...base.businesses,
      restaurant: { owned: 2, level: 1, branches: 1 },
      freight_forwarder: { owned: 1, level: 1, branches: 1 },
      global_marketplace: { owned: 1, level: 1, branches: 1 },
    },
  };
  const economy = computeEconomy(seeded);
  const summary = deriveCorporateReportingSummary(seeded, economy);

  const combined = toNumberClamped(
    add(summary.standardOperatingRevenuePerSec, summary.feeAndSpreadRevenuePerSec)
  );
  const totalRev = toNumberClamped(summary.recognizedOperatingRevenuePerSec);

  assert.ok(Math.abs(combined - totalRev) < 1e-6, `Expected ${combined} to reconcile with ${totalRev}`);
  assert.equal(summary.activeVolumeExclusionBusinesses.length, 2);
  assert.ok(summary.activeVolumeExclusionBusinesses.some((s) => s.includes('Freight Forwarding')));
  assert.ok(summary.activeVolumeExclusionBusinesses.some((s) => s.includes('Global Marketplace')));
});
