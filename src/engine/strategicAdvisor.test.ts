import test from 'node:test';
import assert from 'node:assert/strict';
import { fromNumber } from './bigNum';
import { computeEconomy } from './economy';
import { createInitialState } from './gameEngine';
import { evaluateStrategicAdvice } from './strategicAdvisor';

test('fresh day-0 empire advises minting initial capital toward Food & Beverage', () => {
  const state = createInitialState(10_000);
  const economy = computeEconomy(state);
  const advice = evaluateStrategicAdvice(state, economy);

  assert.equal(advice.primary.urgent, false);
  assert.equal(advice.primary.target, 'empire');
  assert.equal(advice.primary.sectorTarget, 'food');
  assert.ok(advice.primary.metrics.length >= 2);
  assert.ok(advice.macroContext.label.length > 0);
});

test('operating deficit with active DRIP pinpoints Corporate DRIP trap first', () => {
  const state = createInitialState(10_000);
  state.corporate.investments.treasury_bills = fromNumber(5_000);
  state.corporate.debt.revolving_credit = fromNumber(50_000);
  state.corporate.dividendReinvest = true;
  const economy = computeEconomy(state);
  assert.equal(economy.finance.isOperatingLoss, true);

  const advice = evaluateStrategicAdvice(state, economy);
  assert.equal(advice.primary.id, 'deficit-drip');
  assert.equal(advice.primary.target, 'corporate');
  assert.equal(advice.primary.urgent, true);
  assert.ok(advice.primary.metrics.some((m) => m.label === 'Withheld Yield'));
});

test('essential infrastructure enabled without utilities pinpoints Continuity deficit instead of Operations', () => {
  const state = createInitialState(10_000);
  state.businesses.restaurant = { owned: 3, level: 1, branches: 1 };
  state.essentialServices.enabled = true;
  const economy = computeEconomy(state);
  assert.equal(economy.finance.isOperatingLoss, true);

  const advice = evaluateStrategicAdvice(state, economy);
  assert.equal(advice.primary.id, 'deficit-infra-outage');
  assert.equal(advice.primary.category, 'Continuity');
  assert.equal(advice.primary.target, 'infrastructure');
  assert.equal(advice.primary.urgent, true);
  assert.ok(advice.primary.description.includes('Energy & Electricity'));
});

test('operating deficit caused by elevated staffing/marketing targets Operations accurately', () => {
  const state = createInitialState(10_000);
  state.businesses.farm = { owned: 1, level: 1, branches: 1 };
  state.businesses.restaurant = { owned: 1, level: 1, branches: 1 };
  state.management.marketingTier = 'global';
  state.management.staffingLevel = 'executive';
  const economy = computeEconomy(state);

  if (economy.finance.isOperatingLoss) {
    const advice = evaluateStrategicAdvice(state, economy);
    assert.equal(advice.primary.urgent, true);
    assert.ok(
      advice.primary.id === 'deficit-overhead-tiers' || advice.primary.id === 'deficit-supply-chain',
      `Expected operations-focused root cause, got ${advice.primary.id}`
    );
  }
});

test('operating deficit with idle R&D lab and lean management does not falsely blame staffing/marketing tiers', () => {
  const state = createInitialState(10_000);
  state.cash = fromNumber(5);
  state.businesses.restaurant = { owned: 1, level: 1, branches: 1 };
  state.research.facilities.quantumLab = 1;
  const economy = computeEconomy(state);
  assert.equal(economy.finance.isOperatingLoss, true);

  const advice = evaluateStrategicAdvice(state, economy);
  assert.equal(advice.primary.urgent, true);
  assert.notEqual(advice.primary.id, 'deficit-overhead-tiers');
  assert.equal(advice.primary.id, 'deficit-rd-burn');
  assert.equal(advice.primary.target, 'research');
});

test('over-capacity business surfaces Efficiency priority with exact sectorTarget and capacity metric', () => {
  const state = createInitialState(10_000);
  state.cash = fromNumber(10_000_000);
  state.businesses.restaurant = { owned: 25, level: 1, branches: 1 };
  state.businesses.bakery = { owned: 20, level: 2, branches: 2 };
  state.businesses.freight_forwarder = { owned: 10, level: 2, branches: 1 };
  state.supplyChain.food_staples.retailInventory = fromNumber(50);
  state.supplyChain.food_staples.warehouseInventory = fromNumber(50);
  const economy = computeEconomy(state);
  const advice = evaluateStrategicAdvice(state, economy);

  assert.equal(advice.primary.category, 'Efficiency');
  assert.equal(advice.primary.target, 'empire');
  assert.equal(advice.primary.sectorTarget, 'food');
  assert.ok(advice.primary.metrics.some((m) => m.label === 'Capacity'));
});

test('best-ROI ranking prefers fastest payback unlocked business and avoids duplicate secondary targets', () => {
  const state = createInitialState(10_000);
  state.cash = fromNumber(1_500);
  state.businesses.restaurant = { owned: 1, level: 1, branches: 1 };
  const economy = computeEconomy(state);
  const advice = evaluateStrategicAdvice(state, economy);

  assert.notEqual(advice.secondaryAction.target, advice.primary.target);
  const seenKeys = new Set([`${advice.primary.target}:${advice.primary.sectorTarget ?? ''}`]);
  for (const item of advice.queue) {
    const key = `${item.target}:${item.sectorTarget ?? ''}`;
    assert.equal(seenKeys.has(key), false, `Duplicate queued target ${key}`);
    seenKeys.add(key);
  }
});

test('fresh 0-company empire does not route secondaryAction prematurely into Strategy Lab', () => {
  const state = createInitialState(10_000);
  const economy = computeEconomy(state);
  const advice = evaluateStrategicAdvice(state, economy);

  assert.equal(economy.totalBusinessesOwned, 0);
  assert.notEqual(advice.secondaryAction.target, 'taxonomy');
});

test('1+ company empire surfaces Strategy Lab when doctrine unassigned or mandate claimable', () => {
  const state = createInitialState(10_000);
  state.businesses.restaurant = { owned: 1, level: 1, branches: 1 };
  state.businesses.bakery = { owned: 1, level: 1, branches: 1 };
  state.supplyChain.food_staples.retailInventory = fromNumber(500);
  state.supplyChain.food_staples.warehouseInventory = fromNumber(500);
  const economy = computeEconomy(state);
  const advice = evaluateStrategicAdvice(state, economy);

  assert.equal(advice.secondaryAction.target, 'taxonomy');
  assert.ok(advice.queue.some((q) => q.target === 'taxonomy') || advice.primary.target === 'taxonomy' || advice.secondaryAction.target === 'taxonomy');
});


test('retail stockout without a producer recommends procurement, focuses the chain, and exposes a producer alternative', () => {
  const state = createInitialState(10_000);
  state.cash = fromNumber(100_000);
  state.businesses.supermarket = { owned: 1, level: 1, branches: 1 };
  const economy = computeEconomy(state);
  const food = economy.supplyChains.food_staples;

  assert.equal(food.hasRetail, true);
  assert.equal(food.hasProducer, false);
  assert.equal(food.bottleneck, 'empty_inventory');

  const advice = evaluateStrategicAdvice(state, economy);
  const recommendation = [advice.primary, ...advice.queue].find(
    (item) => item.chainTarget === 'food_staples'
  );
  assert.ok(recommendation, 'Expected a recommendation targeted at the food supply chain');
  assert.equal(recommendation.urgent, true);
  assert.equal(recommendation.target, 'operations');
  assert.equal(recommendation.cta, 'Review Procurement');
  assert.notEqual(recommendation.reason, recommendation.description);
  assert.ok(recommendation.description.includes('No producer'));
  assert.ok(recommendation.metrics.some((metric) => metric.label === 'Demand Coverage'));
  assert.ok(recommendation.metrics.some((metric) => metric.label === 'Cash Readiness'));
  assert.equal(advice.secondaryAction.target, 'empire');
  assert.equal(advice.secondaryAction.sectorTarget, 'food');
  assert.match(advice.secondaryAction.label, /Producers/);
});

test('procurement recommendation explains a funding gap instead of implying the order is affordable', () => {
  const state = createInitialState(10_000);
  state.cash = fromNumber(1);
  state.businesses.supermarket = { owned: 1, level: 1, branches: 1 };
  const economy = computeEconomy(state);
  const advice = evaluateStrategicAdvice(state, economy);
  const recommendation = [advice.primary, ...advice.queue].find(
    (item) => item.chainTarget === 'food_staples'
  );

  assert.ok(recommendation);
  const readiness = recommendation.metrics.find((metric) => metric.label === 'Cash Readiness');
  assert.ok(readiness);
  assert.match(readiness.value, /Short by/);
  assert.match(recommendation.description, /funding gap/i);
});

test('supply-chain recommendation priority increases with modeled unserved economic demand', () => {
  const lowImpact = createInitialState(10_000);
  lowImpact.cash = fromNumber(100_000);
  lowImpact.businesses.supermarket = { owned: 1, level: 1, branches: 1 };

  const highImpact = createInitialState(10_000);
  highImpact.cash = fromNumber(100_000);
  highImpact.businesses.supermarket = { owned: 5, level: 1, branches: 1 };

  const lowEconomy = computeEconomy(lowImpact);
  const highEconomy = computeEconomy(highImpact);
  const lowReport = evaluateStrategicAdvice(lowImpact, lowEconomy);
  const highReport = evaluateStrategicAdvice(highImpact, highEconomy);
  const lowRecommendation = [lowReport.primary, ...lowReport.queue]
    .find((item) => item.chainTarget === 'food_staples');
  const highRecommendation = [highReport.primary, ...highReport.queue]
    .find((item) => item.chainTarget === 'food_staples');

  assert.ok(lowRecommendation);
  assert.ok(highRecommendation);
  assert.ok(
    highRecommendation.priorityScore > lowRecommendation.priorityScore,
    'Higher modeled unserved demand should increase the supply-chain priority score'
  );
});

test('0-company empire with $500 cash still recommends seed-wealth-core targeting restaurant card', () => {
  const state = createInitialState(10_000);
  state.cash = fromNumber(500);
  const economy = computeEconomy(state);
  const advice = evaluateStrategicAdvice(state, economy);

  assert.equal(economy.totalBusinessesOwned, 0);
  assert.equal(advice.primary.id, 'seed-wealth-core');
  assert.equal(advice.primary.target, 'empire');
  assert.equal(advice.primary.sectorTarget, 'food');
  assert.equal(advice.primary.businessTarget, 'restaurant');
});

test('queued directives never duplicate the primary destination key', () => {
  const state = createInitialState(10_000);
  state.cash = fromNumber(500_000);
  const economy = computeEconomy(state);
  const advice = evaluateStrategicAdvice(state, economy);

  const keyOf = (r: typeof advice.primary) =>
    [
      r.target,
      r.sectorTarget ?? '',
      r.businessTarget ?? '',
      r.chainTarget ?? '',
      r.researchBranchTarget ?? '',
      r.upgradeTarget ?? '',
      r.giftTarget ?? '',
    ].join(':');

  const seen = new Set<string>([keyOf(advice.primary)]);
  for (const item of advice.queue) {
    const key = keyOf(item);
    assert.equal(seen.has(key), false, `Queued directive duplicated destination ${key}`);
    seen.add(key);
  }
});

test('unclaimed Founder Gift surfaces with gifts target and exact giftTarget ID', () => {
  const state = createInitialState(10_000);
  const economy = computeEconomy(state);
  const advice = evaluateStrategicAdvice(state, economy);
  const giftRec = [advice.primary, ...advice.queue].find((r) => r.target === 'gifts');

  assert.ok(giftRec, 'Expected unclaimed Founder Gift recommendation');
  assert.ok(giftRec.giftTarget, 'Expected exact giftTarget ID');
  assert.equal(giftRec.metrics.some((m) => m.value === 'Personal Income'), true);
});

test('active TXT Career pre-ownership surfaces career directive and never emits organization', () => {
  const state = createInitialState(10_000);
  assert.ok(state.career, 'Expected initial state to include career object');
  state.career.status = 'ACTIVE';
  const economy = computeEconomy(state);
  const advice = evaluateStrategicAdvice(state, economy);
  const all = [advice.primary, ...advice.queue];

  assert.ok(all.some((r) => r.target === 'career'), 'Expected TXT Career recommendation');
  assert.equal(all.some((r) => r.target === 'organization'), false, 'Must not recommend organization without ownership');
});

test('suspended executive triggers urgent Organization leadership directive', async () => {
  const { createInitialOrganizationState, generateCandidatesForRole } = await import('./organization');
  const state = createInitialState(10_000);
  state.cash = fromNumber(100_000);
  state.businesses.restaurant = { owned: 2, level: 2, branches: 1 };
  state.businesses.bakery = { owned: 1, level: 2, branches: 1 };
  state.supplyChain.food_staples.retailInventory = fromNumber(500);
  state.supplyChain.food_staples.warehouseInventory = fromNumber(500);

  const org = generateCandidatesForRole(createInitialOrganizationState(), 'group_ceo', 42);
  const suspendedCeo = {
    ...org.candidatePool[0],
    autonomy: 'assisted' as const,
    deploymentStatus: 'suspended' as const,
    deploymentReason: 'Awaiting governance review.',
    appointedAt: 1000,
    lastReviewedAt: 1000,
  };
  state.organization = { ...org, appointments: [suspendedCeo] };

  const economy = computeEconomy(state);
  const advice = evaluateStrategicAdvice(state, economy);
  const rec = [advice.primary, ...advice.queue].find((r) => r.id.startsWith('exec-suspended-'));
  assert.ok(rec, 'Expected suspended executive directive');
  assert.equal(rec.target, 'organization');
  assert.equal(rec.focusSection, 'leadership');
  assert.equal(rec.urgent, true);
});

test('profitable company with zero executives and empty shortlist prompts recruiting first Group CEO', () => {
  const state = createInitialState(10_000);
  state.cash = fromNumber(500_000);
  state.businesses.restaurant = { owned: 2, level: 2, branches: 1 };
  state.businesses.bakery = { owned: 2, level: 2, branches: 1 };
  state.supplyChain.food_staples.retailInventory = fromNumber(1_000);
  state.supplyChain.food_staples.warehouseInventory = fromNumber(1_000);
  if (state.strategyLab) {
    state.strategyLab.activeDoctrine = 'bootstrap_cash';
  }
  if (state.founderGifts) {
    state.founderGifts.items = [];
  }

  const economy = computeEconomy(state);
  assert.ok(economy.netIncomePerSec.m > 0);

  const advice = evaluateStrategicAdvice(state, economy);
  const rec = [advice.primary, ...advice.queue].find((r) => r.target === 'organization');
  assert.ok(rec, 'Expected Organization recruitment directive when eligible and shortlist is empty');
  assert.equal(rec.focusSection, 'recruitment');
});

test('strategic advisor excludes NPC world taxes from player deficit and links infra outage to worst service', async () => {
  const { activateEssentialServices } = await import('./gameEngine');
  const initial = createInitialState(10_000);
  const activated = activateEssentialServices(initial);
  assert.equal(activated.ok, true);

  const state = activated.state;
  const economy = computeEconomy(state);
  const advice = evaluateStrategicAdvice(state, economy);
  const all = [advice.primary, ...advice.queue];
  const outage = all.find((r) => r.id === 'deficit-infra-outage' || r.id === 'infra-constraint');
  if (outage) {
    assert.equal(outage.target, 'infrastructure');
    assert.ok(outage.focusSection, 'Expected infrastructure recommendation to include focusSection');
  }
  assert.equal(
    economy.essentialServices.playerTaxRevenuePerSec.m,
    0,
    'Day-1 activated state with zero player businesses should have zero player tax outflow'
  );
  assert.ok(
    economy.essentialServices.taxRevenuePerSec.m > 0,
    'NPC world economy should still contribute NPC tax revenue separately'
  );
});

