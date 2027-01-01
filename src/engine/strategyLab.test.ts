import test from 'node:test';
import assert from 'node:assert/strict';
import { cmp, fromNumber, gt, sub, toNumberClamped } from './bigNum';
import { computeEconomy } from './economy';
import {
  certifyStrategyAudit,
  claimStrategyMandate,
  createInitialState,
  performAscension,
  setHybridReinvestTarget,
  setStrategyDoctrine,
} from './gameEngine';
import { deserializeAndMigrateState, serializeState } from './saveManager';
import { evaluateStrategyLabStatus, getStrategyLabEffects, normalizeStrategyLabState } from './strategyLab';

test('fresh Day-0 empire keeps Strategy Lab modifiers neutral and preserves exact base math', () => {
  const state = createInitialState(10_000);
  const effects = getStrategyLabEffects(state);
  assert.equal(effects.activeDoctrineDef, null);
  assert.equal(effects.clickMult, 1);
  assert.equal(effects.globalRevMult, 1);
  assert.equal(effects.globalExpMult, 1);
  assert.equal(effects.valuationMult, 1);
  assert.equal(effects.assuranceDiscount, 0);
  assert.equal(effects.compliancePct, 0);

  const economy = computeEconomy(state);
  assert.equal(cmp(economy.clickIncome, fromNumber(1)), 0);
  const report = evaluateStrategyLabStatus(state, economy);
  assert.equal(report.doctrines.every((d) => !d.unlocked), true);
  assert.equal(report.claimableMandateCount, 0);
  assert.equal(report.readyAuditCount, 0);
});

test('bootstrap_cash doctrine unlocks after 1 company and boosts click, Food revenue, valuation, and lowers Food expense', () => {
  const base = createInitialState(10_000);
  const lockedTry = setStrategyDoctrine(base, 'bootstrap_cash');
  assert.equal(lockedTry.ok, false);

  base.businesses.restaurant = { owned: 1, level: 1, branches: 1 };
  const beforeEcon = computeEconomy(base);

  const activated = setStrategyDoctrine(base, 'bootstrap_cash');
  assert.equal(activated.ok, true);
  assert.equal(normalizeStrategyLabState(activated.state.strategyLab).activeDoctrine, 'bootstrap_cash');

  const afterEcon = computeEconomy(activated.state);
  assert.ok(gt(afterEcon.clickIncome, beforeEcon.clickIncome), 'Click income should rise +18%');
  assert.ok(
    gt(afterEcon.sectors.food.revenuePerSec, beforeEcon.sectors.food.revenuePerSec),
    'Food sector revenue should increase under Bootstrap Cash'
  );
  assert.ok(
    gt(beforeEcon.sectors.food.expensesPerSec, afterEcon.sectors.food.expensesPerSec),
    'Food sector expenses should fall under Bootstrap Cash'
  );
  assert.ok(
    gt(afterEcon.businesses.restaurant.valuation, beforeEcon.businesses.restaurant.valuation),
    'Valuation bonus should lift company valuation'
  );
});

test('Hybrid M->J target scales Tech & AI bonus when trifecta_hybrid doctrine is active', () => {
  const state = createInitialState(10_000);
  state.businesses.restaurant = { owned: 1, level: 1, branches: 1 };
  state.businesses.coffee_shop = { owned: 1, level: 1, branches: 1 };
  state.businesses.management_consulting = { owned: 1, level: 1, branches: 1 };
  state.businesses.saas_platform = { owned: 1, level: 1, branches: 1 };

  const docRes = setStrategyDoctrine(state, 'trifecta_hybrid');
  assert.equal(docRes.ok, true, docRes.message);

  const targetDefault = setHybridReinvestTarget(docRes.state, 50);
  const defaultTechRev = computeEconomy(targetDefault.state).sectors.tech.revenuePerSec;

  const targetHigh = setHybridReinvestTarget(targetDefault.state, 95);
  assert.equal(targetHigh.ok, true);
  assert.equal(normalizeStrategyLabState(targetHigh.state.strategyLab).hybridReinvestTargetPct, 95);
  const highTechRev = computeEconomy(targetHigh.state).sectors.tech.revenuePerSec;

  assert.ok(gt(highTechRev, defaultTechRev), 'Higher M->J allocation target should amplify Tech sector revenue');
});

test('certifying KBLI 2025 audits deducts filing fee, posts balanced journal, and cuts assurance drag', () => {
  const state = createInitialState(10_000);
  state.cash = fromNumber(5_000);
  state.businesses.restaurant = { owned: 1, level: 1, branches: 1 };
  state.businesses.convenience_store = { owned: 1, level: 1, branches: 1 };

  const freeAudit = certifyStrategyAudit(state, 'oss_core_alignment');
  assert.equal(freeAudit.ok, true);
  assert.equal(cmp(freeAudit.state.cash, fromNumber(5_000)), 0);

  const duplicateTry = certifyStrategyAudit(freeAudit.state, 'oss_core_alignment');
  assert.equal(duplicateTry.ok, false);

  const beforeJournalCount = freeAudit.state.corporateRegistry.journalEntries.length;
  const paidAudit = certifyStrategyAudit(freeAudit.state, 'marketplace_vs_retail');
  assert.equal(paidAudit.ok, true);
  assert.equal(cmp(paidAudit.state.cash, fromNumber(4_750)), 0);
  assert.equal(paidAudit.state.corporateRegistry.journalEntries.length, beforeJournalCount + 1);

  const effects = getStrategyLabEffects(paidAudit.state);
  assert.ok(Math.abs(effects.assuranceDiscount - 0.16) < 1e-6);
  assert.ok(Math.abs(effects.valuationMult - 1.06) < 1e-6);
});

test('claiming Strategic Mandates grants treasury cash, compounding +2% global revenue, and blocks double claim', () => {
  const state = createInitialState(10_000);
  state.businesses.restaurant = { owned: 1, level: 1, branches: 1 };
  const docRes = setStrategyDoctrine(state, 'bootstrap_cash');
  assert.equal(docRes.ok, true);

  const beforeEcon = computeEconomy(docRes.state);
  const cashBefore = docRes.state.cash;

  const claimed = claimStrategyMandate(docRes.state, 'mandate_first_doctrine');
  assert.equal(claimed.ok, true);
  assert.equal(cmp(sub(claimed.state.cash, cashBefore), fromNumber(150)), 0);
  assert.equal(
    normalizeStrategyLabState(claimed.state.strategyLab).claimedMandates.includes('mandate_first_doctrine'),
    true
  );

  const afterEcon = computeEconomy(claimed.state);
  const revRatio =
    toNumberClamped(afterEcon.sectors.food.revenuePerSec) /
    Math.max(1e-9, toNumberClamped(beforeEcon.sectors.food.revenuePerSec));
  assert.ok(revRatio > 1.019 && revRatio < 1.021, `Expected +2% global rev boost, got ratio ${revRatio}`);

  const doubleClaim = claimStrategyMandate(claimed.state, 'mandate_first_doctrine');
  assert.equal(doubleClaim.ok, false);
});

test('save serialization roundtrip and ascension preserve expected Strategy Lab state', () => {
  const state = createInitialState(10_000);
  state.businesses.restaurant = { owned: 1, level: 1, branches: 1 };
  let working = setStrategyDoctrine(state, 'bootstrap_cash').state;
  working = certifyStrategyAudit(working, 'oss_core_alignment').state;
  working = claimStrategyMandate(working, 'mandate_first_doctrine').state;
  working = setHybridReinvestTarget(working, 80).state;

  const serialized = serializeState(working);
  assert.equal(serialized.strategyLab?.activeDoctrine, 'bootstrap_cash');
  assert.deepEqual(serialized.strategyLab?.certifiedAudits, ['oss_core_alignment']);
  assert.deepEqual(serialized.strategyLab?.claimedMandates, ['mandate_first_doctrine']);
  assert.equal(serialized.strategyLab?.hybridReinvestTargetPct, 80);

  const restored = deserializeAndMigrateState(serialized);
  assert.ok(restored);
  assert.deepEqual(normalizeStrategyLabState(restored.strategyLab), normalizeStrategyLabState(working.strategyLab));

  // Legacy v14 payload without strategyLab normalizes cleanly
  const legacyPayload = { ...serialized };
  delete legacyPayload.strategyLab;
  const legacyRestored = deserializeAndMigrateState(legacyPayload);
  assert.ok(legacyRestored);
  assert.equal(normalizeStrategyLabState(legacyRestored.strategyLab).activeDoctrine, null);
  assert.equal(normalizeStrategyLabState(legacyRestored.strategyLab).hybridReinvestTargetPct, 65);

  // Ascension resets active doctrine/audits/mandates while preserving M->J preference
  working.lifetimeEarned = fromNumber(2e12);
  working.runEarned = fromNumber(2e12);
  working.businesses.coffee_shop = { owned: 1, level: 1, branches: 1 };
  working.businesses.convenience_store = { owned: 1, level: 1, branches: 1 };
  working.businesses.management_consulting = { owned: 1, level: 1, branches: 1 };
  const ascended = performAscension(working, true);
  assert.equal(ascended.ok, true, ascended.message);
  const ascendedLab = normalizeStrategyLabState(ascended.state.strategyLab);
  assert.equal(ascendedLab.activeDoctrine, null);
  assert.deepEqual(ascendedLab.certifiedAudits, []);
  assert.deepEqual(ascendedLab.claimedMandates, []);
  assert.equal(ascendedLab.hybridReinvestTargetPct, 80);
});
