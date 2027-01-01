import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SAAS_MODEL,
  DEFAULT_SERVICE_MODEL,
  EMPIRICAL_SECTOR_GAP_MATRIX,
  FOUR_FATAL_TRAPS,
  ISIC_CATEGORIES,
  KBLI_AUDIT_SCENARIOS,
  MODERN_BUSINESS_MODELS,
  TIER_ENTRY_LADDER,
  TRIFECTA_SUBSECTORS,
  evaluateExecutionChecklist,
  findCrossoverMonth,
  runHybridLadderSimulation,
  simulateUnitEconomics,
} from './globalTaxonomy';
import { computeScarcityEraMultiplier, getEmpiricalSectorCalibration } from './businessReality';
import { createInitialState } from './gameEngine';
import { computeEconomy } from './economy';
import { SECTORS } from './data/industries';

test('global taxonomy contains all 21 ISIC Rev. 4 categories mapped cleanly to KBLI 2025 A–V', () => {
  assert.equal(ISIC_CATEGORIES.length, 21);
  const codes2020 = new Set(ISIC_CATEGORIES.map((c) => c.code2020));
  assert.equal(codes2020.size, 21);

  const byCode = new Map(ISIC_CATEGORIES.map((c) => [c.code2020, c]));
  assert.equal(byCode.get('J')?.code2025, 'J / K');
  assert.equal(byCode.get('K')?.code2025, 'L');
  assert.equal(byCode.get('L')?.code2025, 'M');
  assert.equal(byCode.get('M')?.code2025, 'N');
  assert.equal(byCode.get('N')?.code2025, 'O');
  assert.equal(byCode.get('E')?.horizonTiers.beyond, 'T4');
  assert.deepEqual(byCode.get('E')?.gameSectorIds, ['utilities']);
  assert.deepEqual(byCode.get('M')?.gameSectorIds, ['professional', 'frontier_biotech']);
  assert.deepEqual(byCode.get('N')?.gameSectorIds, ['services']);
  assert.deepEqual(byCode.get('S')?.gameSectorIds, ['services']);
  assert.deepEqual(byCode.get('P')?.gameSectorIds, ['education_media']);
  assert.deepEqual(byCode.get('R')?.gameSectorIds, ['education_media']);
  assert.deepEqual(byCode.get('C')?.gameSectorIds, ['manufacturing', 'aerospace', 'frontier_biotech']);
  assert.deepEqual(byCode.get('J')?.gameSectorIds, ['tech', 'education_media']);
  assert.deepEqual(byCode.get('Q')?.gameSectorIds, ['healthcare', 'frontier_biotech']);

  // Validate all mapped game sector IDs exist in canonical SECTORS catalog
  const validSectorIds = new Set(SECTORS.map((s) => s.id));
  for (const cat of ISIC_CATEGORIES) {
    for (const id of cat.gameSectorIds) {
      assert.ok(validSectorIds.has(id), `Invalid sectorId ${id} on ISIC ${cat.code2020}`);
    }
  }
});

test('trifecta sub-sectors, modern models, ladder stages, traps and audit scenarios match PDF benchmarks', () => {
  assert.equal(TRIFECTA_SUBSECTORS.length, 11);
  assert.equal(MODERN_BUSINESS_MODELS.length, 6);
  assert.equal(TIER_ENTRY_LADDER.length, 8);
  assert.equal(FOUR_FATAL_TRAPS.length, 4);
  assert.equal(KBLI_AUDIT_SCENARIOS.length, 5);
  assert.equal(EMPIRICAL_SECTOR_GAP_MATRIX.length, SECTORS.length);

  const broker = TRIFECTA_SUBSECTORS.find((s) => s.id === 'insurance-broker');
  assert.equal(broker?.statutoryCapitalIdr, 5_000_000_000);

  const creator = MODERN_BUSINESS_MODELS.find((m) => m.id === 'creator');
  assert.equal(creator?.powerLawRisk, 'extreme');
});

test('simulateUnitEconomics reproduces Model A (Jasa Retainer) steady-state cash BEP benchmarks', () => {
  const res = simulateUnitEconomics(DEFAULT_SERVICE_MODEL);
  assert.equal(res.isUnitEconomicsViable, true);
  assert.equal(res.grossProfitPerAccountIdr, 9_000_000);
  assert.equal(res.operationalBepAccounts, 4);
  assert.equal(res.steadyStateCashBepAccounts, 5);
  assert.equal(res.steadyStateCashBepExact, 4.35);
  assert.equal(res.ltvToCac, 12.5);
  assert.equal(res.cacPaybackMonths, 2);
  assert.ok(res.peakCashValleyIdr < -150_000_000 && res.peakCashValleyIdr > -250_000_000);
  assert.ok(res.firstMonthlyPositiveMonth !== null && res.firstMonthlyPositiveMonth <= 8);
  assert.ok(res.cumulativeBreakevenMonth !== null && res.cumulativeBreakevenMonth <= 17);
});

test('simulateUnitEconomics reproduces Model B (SaaS B2B) and AI compute GM 58% stress test', () => {
  const base = simulateUnitEconomics(DEFAULT_SAAS_MODEL);
  assert.equal(base.isUnitEconomicsViable, true);
  assert.equal(base.grossProfitPerAccountIdr, 1_125_000);
  assert.equal(base.operationalBepAccounts, 120);
  assert.equal(base.steadyStateCashBepAccounts, 150);
  assert.equal(base.ltvToCac, 5);
  assert.equal(base.cacPaybackMonths, 8);
  assert.ok(base.peakCashValleyIdr < -2_400_000_000 && base.peakCashValleyIdr > -3_400_000_000);
  assert.ok(base.firstMonthlyPositiveMonth !== null && base.firstMonthlyPositiveMonth <= 23);
  assert.ok(base.cumulativeBreakevenMonth !== null && base.cumulativeBreakevenMonth <= 50);

  const stressed = simulateUnitEconomics({
    ...DEFAULT_SAAS_MODEL,
    grossMarginPct: 58,
  });
  assert.equal(stressed.steadyStateCashBepAccounts, 210);
});

test('simulateUnitEconomics guards non-viable unit economics when churn CAC exceeds gross profit', () => {
  const broken = simulateUnitEconomics({
    ...DEFAULT_SAAS_MODEL,
    grossMarginPct: 10, // GP = 150k/mo < 2.5% * 9M = 225k/mo
  });
  assert.equal(broken.isUnitEconomicsViable, false);
  assert.equal(broken.steadyStateCashBepAccounts, Infinity);
});

test('findCrossoverMonth detects SaaS overtaking Jasa monthly net profit and hybrid ladder funds MVP', () => {
  const serviceSim = simulateUnitEconomics(DEFAULT_SERVICE_MODEL);
  const saasSim = simulateUnitEconomics(DEFAULT_SAAS_MODEL);
  const profitCross = findCrossoverMonth(serviceSim.points, saasSim.points, 'monthlyNetProfitIdr');
  assert.ok(profitCross !== null && profitCross >= 30 && profitCross <= 38);

  const hybrid = runHybridLadderSimulation(DEFAULT_SERVICE_MODEL, DEFAULT_SAAS_MODEL, 65);
  assert.ok(hybrid.monthsUntilSaasMvpFunded !== null && hybrid.monthsUntilSaasMvpFunded > 0);
  assert.ok(hybrid.combinedPeakValleyIdr > saasSim.peakCashValleyIdr);
});

test('evaluateExecutionChecklist returns 7 synced items for initial GameState', () => {
  const state = createInitialState();
  const economy = computeEconomy(state);
  const items = evaluateExecutionChecklist(state, economy);
  assert.equal(items.length, 7);
  assert.deepEqual(
    items.map((i) => i.step),
    [1, 2, 3, 4, 5, 6, 7]
  );
  assert.ok(items.every((i) => i.progressPct >= 0 && i.progressPct <= 100));
});

test('empirical calibration and bounded scarcity era multiplier stay within safe bounds', () => {
  assert.equal(getEmpiricalSectorCalibration('retail').empiricalGrossMarginPct, 5.48);
  assert.equal(getEmpiricalSectorCalibration('realestate').empiricalGrossMarginPct, 37.12);
  assert.equal(computeScarcityEraMultiplier('energy', 0), 1);
  assert.ok(computeScarcityEraMultiplier('energy', 1e9) <= 1.06);
  assert.ok(computeScarcityEraMultiplier('retail', 1e9) >= 0.95);
});
