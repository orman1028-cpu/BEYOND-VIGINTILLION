import test from 'node:test';
import assert from 'node:assert/strict';
import { eq, fromNumber, gt, toNumberClamped, ZERO } from './bigNum';
import { computeEconomy } from './economy';
import { BUSINESS_CYCLE_LENGTH_SECONDS, computeBusinessEnvironment } from './businessReality';
import { createInitialState } from './gameEngine';
import { advanceWorldTime } from './worldTime';
import type { GameState } from './types';

test('business environment is deterministic, bounded and repeats on the configured world calendar', () => {
  const initial = createInitialState(1_000);
  const baseline = computeBusinessEnvironment(initial.worldTime);
  const same = computeBusinessEnvironment(initial.worldTime);
  const nextCycle = computeBusinessEnvironment(
    advanceWorldTime(initial.worldTime, BUSINESS_CYCLE_LENGTH_SECONDS)
  );

  assert.deepEqual(same, baseline);
  assert.equal(baseline.cyclePhase, 'expansion');
  assert.ok(baseline.marketDemandMultiplier >= 0.96 && baseline.marketDemandMultiplier <= 1.04);
  assert.ok(baseline.inputCostMultiplier >= 1 && baseline.inputCostMultiplier <= 1.036);
  assert.ok(baseline.benchmarkInterestRatePct >= 3.25 && baseline.benchmarkInterestRatePct <= 5.25);
  assert.ok(baseline.marketConfidencePct >= 54 && baseline.marketConfidencePct <= 82);
  assert.ok(Math.abs(baseline.marketDemandMultiplier - nextCycle.marketDemandMultiplier) < 1e-10);
  assert.ok(Math.abs(baseline.inputCostMultiplier - nextCycle.inputCostMultiplier) < 1e-10);
});

test('macroeconomic conditions change real business revenue, input costs and financing costs', () => {
  const initial = createInitialState(1_000);
  const seed: GameState = {
    ...initial,
    cash: fromNumber(100_000),
    businesses: { restaurant: { owned: 1, level: 1, branches: 1 } },
    corporate: {
      ...initial.corporate,
      debt: { ...initial.corporate.debt, revolving_credit: fromNumber(1_000) },
    },
  };

  const baseline = computeEconomy(seed);
  const peakState = {
    ...seed,
    worldTime: advanceWorldTime(seed.worldTime, 30 * 24 * 60 * 60),
  };
  const peak = computeEconomy(peakState);
  const recoveryState = {
    ...seed,
    worldTime: advanceWorldTime(seed.worldTime, 90 * 24 * 60 * 60),
  };
  const recovery = computeEconomy(recoveryState);

  assert.equal(peak.businessEnvironment.cyclePhase, 'peak');
  assert.equal(recovery.businessEnvironment.cyclePhase, 'recovery');
  assert.ok(gt(peak.businesses.restaurant.revenuePerSec, baseline.businesses.restaurant.revenuePerSec));
  assert.ok(peak.businessEnvironment.inputCostMultiplier > baseline.businessEnvironment.inputCostMultiplier);
  assert.ok(gt(peak.finance.assuranceCostPerSec, ZERO));
  assert.ok(gt(baseline.finance.interestExpensePerSec, peak.finance.interestExpensePerSec));
  assert.ok(recovery.businessEnvironment.marketDemandMultiplier < baseline.businessEnvironment.marketDemandMultiplier);
  assert.ok(recovery.businessEnvironment.inputCostMultiplier > baseline.businessEnvironment.inputCostMultiplier);
  assert.ok(toNumberClamped(recovery.finance.assuranceCostPerSec) > 0);
  assert.equal(eq(baseline.finance.assuranceCostPerSec, ZERO), false);
});

test('unowned sectors do not create assurance expenses and existing zero-business saves remain neutral', () => {
  const initial = createInitialState(1_000);
  const economy = computeEconomy(initial);

  assert.equal(eq(economy.finance.assuranceCostPerSec, ZERO), true);
  assert.equal(eq(economy.netIncomePerSec, ZERO), true);
});
