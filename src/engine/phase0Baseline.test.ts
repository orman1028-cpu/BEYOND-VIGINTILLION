import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { toNumberClamped } from './bigNum';
import { BUSINESSES, BUSINESS_MAP, SECTORS } from './data/industries';
import { SUPPLY_CHAINS } from './data/supplyChain';
import {
  PHASE0_PORTFOLIO_IDS,
  buildLegacyV29SaveFixture,
  capturePhase0EconomySnapshot,
  type Phase0EconomySnapshot,
} from './fixtures/phase0Baseline';
import { GLOBAL_BUSINESS_VALUATION_REGISTRY } from './globalBusinessValuation';
import {
  SAVE_SCHEMA_VERSION,
  deserializeAndMigrateState,
  serializeState,
} from './saveManager';

const GOLDEN_PATH = new URL('./fixtures/phase0GoldenSnapshots.json', import.meta.url);
const GOLDEN_DATA = JSON.parse(fs.readFileSync(GOLDEN_PATH, 'utf8')) as {
  baselineDate: string;
  pinnedTimestampMs: number;
  saveSchemaVersion: number;
  sectorCount: number;
  businessCount: number;
  supplyChainCount: number;
  portfolios: Record<string, Phase0EconomySnapshot>;
};

const EXPECTED_SECTOR_ORDER = [
  'food',
  'retail',
  'services',
  'professional',
  'manufacturing',
  'education_media',
  'realestate',
  'logistics',
  'finance',
  'energy',
  'utilities',
  'tech',
  'healthcare',
  'aerospace',
  'frontier_biotech',
];

test('Phase 0 baseline pins save schema v29 and 15-sector v1.1 display order', () => {
  assert.ok(SAVE_SCHEMA_VERSION >= 29);
  assert.equal(GOLDEN_DATA.saveSchemaVersion, 29);
  assert.equal(SECTORS.length, 15);
  assert.deepEqual(
    SECTORS.map((s) => s.id),
    EXPECTED_SECTOR_ORDER
  );
  assert.equal(new Set(SECTORS.map((s) => s.id)).size, 15);
});

test('Phase 0 catalog contains 92 unique Business IDs with valid sector and valuation mappings', () => {
  assert.equal(BUSINESSES.length, 92);
  assert.equal(new Set(BUSINESSES.map((b) => b.id)).size, 92);

  const sectorIds = new Set(SECTORS.map((s) => s.id));
  for (const biz of BUSINESSES) {
    assert.ok(sectorIds.has(biz.sectorId), `Invalid sectorId ${biz.sectorId} for ${biz.id}`);
    assert.ok(
      GLOBAL_BUSINESS_VALUATION_REGISTRY.profiles[biz.id],
      `Missing valuation profile for ${biz.id}`
    );
  }

  // Confirm the 5 v1.1 primary-sector placements currently present
  assert.equal(BUSINESS_MAP.food_manufacturing.sectorId, 'manufacturing');
  assert.equal(BUSINESS_MAP.food_factory.sectorId, 'manufacturing');
  assert.equal(BUSINESS_MAP.global_marketplace.sectorId, 'tech');
  assert.equal(BUSINESS_MAP.subscription_media.sectorId, 'education_media');
  assert.equal(BUSINESS_MAP.biotechnology.sectorId, 'frontier_biotech');
  assert.equal(BUSINESS_MAP.advanced_research_center.sectorId, 'frontier_biotech');
});

test('Phase 0 supply chains reference only valid Business IDs', () => {
  assert.equal(SUPPLY_CHAINS.length, 8);
  assert.equal(new Set(SUPPLY_CHAINS.map((c) => c.id)).size, 8);
  for (const chain of SUPPLY_CHAINS) {
    for (const id of [
      ...chain.producerBusinessIds,
      ...chain.storageBusinessIds,
      ...chain.logisticsBusinessIds,
      ...chain.retailBusinessIds,
    ]) {
      assert.ok(BUSINESS_MAP[id], `Chain ${chain.id} references unknown business ${id}`);
    }
  }
});

test('Phase 0 golden economy snapshots are deterministic across all 8 representative portfolios', () => {
  for (const portfolioId of PHASE0_PORTFOLIO_IDS) {
    const expected = GOLDEN_DATA.portfolios[portfolioId];
    assert.ok(expected, `Missing golden snapshot for ${portfolioId}`);
    const actual = capturePhase0EconomySnapshot(portfolioId);

    // Core non-workforce economic invariants must match the immutable Phase 0 golden snapshot exactly
    assert.equal(actual.portfolioId, expected.portfolioId);
    assert.equal(actual.cash, expected.cash, `cash drifted for ${portfolioId}`);
    assert.equal(actual.totalAssets, expected.totalAssets, `totalAssets drifted for ${portfolioId}`);
    assert.equal(actual.totalWealth, expected.totalWealth, `totalWealth drifted for ${portfolioId}`);
    assert.equal(actual.totalValuation, expected.totalValuation, `totalValuation drifted for ${portfolioId}`);
    assert.equal(actual.revenuePerSec, expected.revenuePerSec, `revenuePerSec drifted for ${portfolioId}`);
    assert.equal(actual.totalCogsPerSec, expected.totalCogsPerSec, `totalCogsPerSec drifted for ${portfolioId}`);
    assert.equal(
      actual.supplyChainRevenuePerSec,
      expected.supplyChainRevenuePerSec,
      `supplyChainRevenuePerSec drifted for ${portfolioId}`
    );
    assert.equal(actual.activeSectorCount, expected.activeSectorCount, `activeSectorCount drifted for ${portfolioId}`);
    assert.equal(actual.totalBusinessesOwned, expected.totalBusinessesOwned, `totalBusinessesOwned drifted for ${portfolioId}`);
    assert.equal(actual.totalUnitsOwned, expected.totalUnitsOwned, `totalUnitsOwned drifted for ${portfolioId}`);
    assert.equal(actual.workforceAssigned, expected.workforceAssigned, `workforceAssigned drifted for ${portfolioId}`);

    // Determinism check: repeated captures must produce identical snapshots
    const replay = capturePhase0EconomySnapshot(portfolioId);
    assert.deepEqual(replay, actual, `Snapshot non-deterministic for ${portfolioId}`);

    // Note: workforceRequired/coverage/payroll intentionally recalibrated by workforceProfilesV2;
    // verify they remain finite, non-negative, and economically bounded without mutating the v29 fixture.
    assert.ok(Number(actual.workforceRequired) >= 0 && Number.isFinite(Number(actual.workforceRequired)));
    assert.ok(actual.workforceCoveragePct >= 0 && actual.workforceCoveragePct <= 100);
    assert.ok(Number.isFinite(Number(actual.totalPayrollPerSec)) && Number(actual.totalPayrollPerSec) >= 0);
  }
});

test('Phase 0 legacy v29 save fixture round-trips losslessly through serialize/deserialize', () => {
  const original = buildLegacyV29SaveFixture();
  const payload = serializeState(original);
  const restored = deserializeAndMigrateState(payload);
  assert.ok(restored, 'Expected valid restored v29 state');

  assert.equal(restored.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(toNumberClamped(restored.cash), toNumberClamped(original.cash));
  assert.ok(restored.upgrades.includes('corp_health_genomics'));
  assert.deepEqual(restored.corporate.acquisitions, original.corporate.acquisitions);
  assert.deepEqual(restored.corporate.mergers, original.corporate.mergers);
  assert.equal(restored.essentialServices.enabled, true);

  for (const chainId of ['food_staples', 'healthcare_pharma'] as const) {
    assert.equal(
      toNumberClamped(restored.supplyChain[chainId].warehouseInventory),
      toNumberClamped(original.supplyChain[chainId].warehouseInventory)
    );
    assert.equal(
      toNumberClamped(restored.supplyChain[chainId].retailInventory),
      toNumberClamped(original.supplyChain[chainId].retailInventory)
    );
    assert.equal(
      toNumberClamped(restored.supplyChain[chainId].warehousePaidUnits),
      toNumberClamped(original.supplyChain[chainId].warehousePaidUnits)
    );
    assert.equal(
      toNumberClamped(restored.supplyChain[chainId].retailPaidUnits),
      toNumberClamped(original.supplyChain[chainId].retailPaidUnits)
    );
    assert.equal(
      toNumberClamped(restored.supplyChain[chainId].warehousePrepaidCostBasis),
      toNumberClamped(original.supplyChain[chainId].warehousePrepaidCostBasis)
    );
    assert.equal(
      toNumberClamped(restored.supplyChain[chainId].warehouseUnpaidCostBasis),
      toNumberClamped(original.supplyChain[chainId].warehouseUnpaidCostBasis)
    );
    assert.equal(
      restored.supplyChain[chainId].storageTier,
      original.supplyChain[chainId].storageTier
    );
  }

  for (const bizId of [
    'restaurant',
    'food_factory',
    'food_manufacturing',
    'freight_forwarder',
    'global_financial_corp',
    'biotechnology',
    'advanced_research_center',
  ]) {
    assert.equal(restored.businesses[bizId].owned, original.businesses[bizId].owned);
    assert.equal(restored.businesses[bizId].level, original.businesses[bizId].level);
    assert.equal(restored.businesses[bizId].branches, original.businesses[bizId].branches);
    assert.deepEqual(
      Object.keys(restored.workforce.assignments[bizId] ?? {}).sort(),
      Object.keys(original.workforce.assignments[bizId] ?? {}).sort()
    );
  }
});
