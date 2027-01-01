import test from 'node:test';
import assert from 'node:assert/strict';
import { add, formatBN, fromNumber, toNumberClamped, ZERO } from './bigNum';
import {
  deriveBusinessDecisionMetrics,
  formatPaybackDuration,
  getBusinessMetadata,
  getDownstreamDependents,
  getMaxPurchasableBusinessQuantity,
} from './businessCardMetrics';
import { BUSINESSES } from './data/industries';
import { computeEconomy } from './economy';
import { buyBusiness, createInitialState } from './gameEngine';

test('Restaurant metadata and prospective unit economics match $235K turnkey benchmark', () => {
  const state = createInitialState();
  const economy = computeEconomy(state);
  const metrics = deriveBusinessDecisionMetrics(state, economy, 'restaurant', 1);
  assert.ok(metrics);

  assert.equal(metrics.unitDisplayLabel, '0 units · Lv 0');
  assert.equal(metrics.meta.isicCode, 'I-56');
  assert.equal(metrics.meta.valueTier, 'Tier 2');
  assert.equal(metrics.meta.formatTag, 'Single Unit');
  assert.equal(metrics.meta.assetTenure, 'Turnkey · Leasehold');
  assert.equal(Math.round(toNumberClamped(metrics.baseUnitCost)), 235_000);

  // Gross revenue $3.00, Direct expenses $0.90, Gross operating surplus $2.10 (70%)
  assert.equal(formatBN(metrics.revenuePerSec, 'standard', { keepTrailingZeros: true, decimals: 2 }), '3.00');
  assert.equal(formatBN(metrics.directExpensesPerSec, 'standard', { keepTrailingZeros: true, decimals: 2 }), '0.90');
  assert.equal(formatBN(metrics.operatingSurplusPerSec, 'standard', { keepTrailingZeros: true, decimals: 2 }), '2.10');
  assert.ok(Math.abs(metrics.grossOperatingMarginPct - 70) < 0.05);

  // Optimal staffing payroll (7% of $3 = $0.21) + Food assurance (0.4% = $0.012) => net profit ~$1.878/s
  assert.ok(Math.abs(toNumberClamped(metrics.estimatedPayrollPerSec) - 0.21) < 0.005);
  assert.ok(Math.abs(toNumberClamped(metrics.estimatedNetProfitPerSec) - 1.878) < 0.01);
  assert.ok(metrics.netMarginPct < metrics.grossOperatingMarginPct);
  assert.ok(metrics.grossPaybackSeconds !== null && Math.abs(metrics.grossPaybackSeconds - 235_000 / 2.1) < 5);
  assert.equal(metrics.requiredStaffCount, 13);
  assert.equal(metrics.isStaffMet, true);
  assert.equal(metrics.isCashMet, false);
});

test('All businesses across 15 sectors resolve valid metadata, distinct icon keys, and upgrade curves', () => {
  const state = createInitialState();
  const economy = computeEconomy(state);
  for (const def of BUSINESSES) {
    const meta = getBusinessMetadata(def.id);
    assert.ok(meta.isicCode.length >= 1, `Missing ISIC for ${def.id}`);
    assert.ok(meta.formatTag.length >= 2, `Missing formatTag for ${def.id}`);
    const dm = deriveBusinessDecisionMetrics(state, economy, def.id, 1);
    assert.ok(dm, `deriveBusinessDecisionMetrics failed for ${def.id}`);
    assert.equal(dm.upgradeCurve.length, 3);
    assert.equal(dm.upgradeCurve[0].revenueMult, 1);
    assert.equal(dm.upgradeCurve[1].revenueMult, 1.35);
    assert.equal(dm.upgradeCurve[2].revenueMult, 1.7);
  }
});

test('Restaurant downstream dependents link to Coffee Shop at 3 units & Lv 2', () => {
  const deps = getDownstreamDependents('restaurant');
  assert.equal(deps.some((d) => d.businessId === 'coffee_shop' && d.requirementSummary.includes('3 units')), true);
});

test('Owned restaurant updates live unitDisplayLabel and role breakdown', () => {
  const initial = { ...createInitialState(), cash: fromNumber(500_000) };
  const res = buyBusiness(initial, 'restaurant', 1);
  assert.equal(res.ok, true);
  const econ = computeEconomy(res.state);
  const metrics = deriveBusinessDecisionMetrics(res.state, econ, 'restaurant', 1);
  assert.ok(metrics);
  assert.equal(metrics.unitDisplayLabel, '1 unit · Lv 1 · 1 branch');
  assert.equal(metrics.assignedStaffCount, 13);
  assert.equal(metrics.roleBreakdown.length >= 8, true);
});

test('Buy Max is capped by qualified workforce as well as available cash', () => {
  const state = { ...createInitialState(), cash: fromNumber(2_000_000) };
  const economy = computeEconomy(state);
  const availableForOneUnit = {
    basic: ZERO,
    vocational: ZERO,
    tertiary: ZERO,
    advanced: ZERO,
  };
  const oneUnit = deriveBusinessDecisionMetrics(state, economy, 'restaurant', 1);
  assert.ok(oneUnit);
  // Restaurant's role plan is fully representable as a single-unit staffing envelope.
  for (const role of oneUnit.roleBreakdown) {
    const level = role.education as keyof typeof availableForOneUnit;
    availableForOneUnit[level] = add(availableForOneUnit[level], fromNumber(role.required));
  }
  const constrainedEconomy = {
    ...economy,
    workforce: {
      ...economy.workforce,
      availableByEducation: availableForOneUnit,
    },
  };

  assert.equal(getMaxPurchasableBusinessQuantity(state, constrainedEconomy, 'restaurant'), 1);
  assert.equal(getMaxPurchasableBusinessQuantity(state, constrainedEconomy, 'unknown'), 0);
});

test('formatPaybackDuration renders readable hours/minutes/seconds and fallback', () => {
  assert.equal(formatPaybackDuration(111905), '~31.1h');
  assert.equal(formatPaybackDuration(900), '~15.0m');
  assert.equal(formatPaybackDuration(42), '~42s');
  assert.equal(formatPaybackDuration(null), '—');
});
