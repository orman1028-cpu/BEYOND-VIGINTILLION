import assert from 'node:assert/strict';
import test from 'node:test';
import { add, eq, fromNumber, gt, mulScalar, sub, ZERO } from './bigNum';
import { computeEconomy } from './economy';
import { createInitialState } from './gameEngine';
import {
  advanceParallelOperations,
  createParallelRevenueStream,
  deserializeParallelOperationsState,
  getParallelOperationsCapacity,
  setParallelRevenueStreamStatus,
} from './parallelOperations';
import { deserializeAndMigrateState, serializeState } from './saveManager';
import { getBusinessAcquisitionReferencePrice } from './globalBusinessValuation';
import type { ShopInventoryEntry, ShopState } from './types';
import {
  getPersonalFundsBalance,
  postPersonalCredit,
  postPersonalDebit,
} from './finance/core';
import { SHOP_STATE_VERSION } from './shop';
import { openBankAccount } from './finance/banking';


const TEST_PERSONAL_ACCOUNT_CODE = 'PLAYER.DEPOSIT.000001';

function createFundedPersonalAccount(base: ReturnType<typeof createInitialState>, key: string, amount: number, description: string) {
  const opened = openBankAccount(base.personalFinance, base.banking!, {
    idempotencyKey: key + ':first-bank',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: base.lastSavedTimestamp + 1,
    consentAccepted: true,
  });
  assert.equal(opened.ok, true, opened.message);
  const credit = postPersonalCredit(opened.personalFinance, {
    idempotencyKey: key,
    sourceType: 'txt-payroll',
    sourceReference: key,
    personalAccountCode: opened.account!.ledgerAccountCode,
    amount: fromNumber(amount),
    postedAt: base.lastSavedTimestamp + 2,
    description,
  });
  assert.equal(credit.ok, true, credit.message);
  return { ok: true as const, state: credit.state, banking: opened.banking, accountCode: opened.account!.ledgerAccountCode };
}

function createEntitledOperatingState() {
  const createdAt = 1_800_000_000_000;
  const initial = createInitialState(createdAt);
  const funded = createFundedPersonalAccount(initial, 'parallel-test:opening-payroll', 250, 'Parallel operations test payroll fixture');

  const purchaseId = 'parallel-engine-test-purchase';
  const debit = postPersonalDebit(funded.state, {
    idempotencyKey: 'shop-purchase:' + purchaseId,
    sourceType: 'shop-purchase',
    sourceReference: purchaseId,
    amount: fromNumber(90),
    postedAt: createdAt,
    description: 'Shop purchase: Corporate Revenue & Economics Engine',
    personalAccountCode: funded.accountCode,
    counterAccountCode: 'EXPENSE.PERSONAL_SHOP_PURCHASES',
  });
  assert.equal(debit.ok, true);
  assert.ok(debit.transaction);

  const item: ShopInventoryEntry = {
    id: 'shop-item:' + purchaseId,
    purchaseId,
    productId: 'corporate-revenue-economics-engine',
    offerId: 'offer-corporate-revenue-economics-engine',
    categoryId: 'corporate_capabilities',
    name: 'Corporate Revenue & Economics Engine',
    description: 'Player-wide permanent entitlement fixture.',
    kind: 'entitlement',
    acquiredAtWorldSeconds: 0,
    status: 'OWNED',
    entitlement: {
      effectId: 'corporate.revenue_engine',
      productVersion: 1,
      scope: 'PLAYER',
      license: 'PERMANENT',
      grantedAtWorldSeconds: 0,
    },
  };
  const receipt: ShopState['receipts'][number] = {
    purchaseId,
    idempotencyKey: 'shop-purchase:' + purchaseId,
    offerId: 'offer-corporate-revenue-economics-engine',
    productId: 'corporate-revenue-economics-engine',
    productName: 'Corporate Revenue & Economics Engine',
    quantity: 1,
    amount: fromNumber(90),
    currency: 'USD',
    payerAccountCode: funded.accountCode,
    paymentTransactionId: debit.transaction!.transactionId,
    purchasedAtWorldSeconds: 0,
    status: 'COMPLETED',
  };
  const shop: ShopState = {
    version: SHOP_STATE_VERSION,
    nextPurchaseSequence: 2,
    inventory: [item],
    receipts: [receipt],
    favoriteOfferIds: [],
  };

  return {
    ...initial,
    cash: fromNumber(1_000_000),
    businesses: { ...initial.businesses, restaurant: { owned: 1, level: 1, branches: 1 } },
    personalFinance: debit.state,
    banking: funded.banking,
    career: initial.career
      ? { ...initial.career, personalSavings: getPersonalFundsBalance(debit.state) }
      : initial.career,
    shop,
  };
}

test('unentitled player cannot create a parallel revenue stream', () => {
  const initial = createInitialState(1_800_000_000_000);
  const state = { ...initial, cash: fromNumber(1_000_000), businesses: { ...initial.businesses, restaurant: { owned: 1, level: 1, branches: 1 } } };
  const result = createParallelRevenueStream(state, 'restaurant', 'SERVICE_CONTRACT');
  assert.equal(result.ok, false);
  assert.equal(result.state, state);
  assert.equal(result.state.parallelOperations?.streams.length ?? 0, 0);
});

test('launch uses Corporate Cash, requires a profitable owned business, and posts a launch journal', () => {
  const state = createEntitledOperatingState();
  const summary = computeEconomy(state);
  const business = summary.businesses.restaurant;
  assert.ok(business && gt(business.revenuePerSec, ZERO) && gt(business.netIncomePerSec, ZERO));
  const result = createParallelRevenueStream(state, 'restaurant', 'SERVICE_CONTRACT');
  assert.equal(result.ok, true, result.message);
  assert.ok(result.stream);
  const expectedLaunchCost = mulScalar(getBusinessAcquisitionReferencePrice('restaurant'), 0.01);
  assert.equal(eq(result.stream!.launchCost, expectedLaunchCost), true);
  assert.ok(gt(result.stream!.launchCost, ZERO));
  assert.ok(gt(sub(state.cash, result.state.cash), ZERO));
  assert.ok(result.state.corporateRegistry.journalEntries.some((entry) => entry.transactionId === 'parallel-operations-launch:' + result.stream?.id && entry.sourceType === 'parallel_operations'));
  assert.equal(getParallelOperationsCapacity(result.state).usedSlots, 1);
});

test('parallel operation accrues bounded revenue, costs, and balanced corporate journal entries', () => {
  const state = createEntitledOperatingState();
  const launched = createParallelRevenueStream(state, 'restaurant', 'SERVICE_CONTRACT');
  assert.equal(launched.ok, true, launched.message);
  const tickState = { ...launched.state, worldTime: { ...launched.state.worldTime, elapsedSeconds: 2 } };
  const advanced = advanceParallelOperations(tickState, computeEconomy(tickState), 2);
  assert.ok(gt(advanced.parallelOperations!.totalRevenue, ZERO));
  assert.ok(gt(advanced.parallelOperations!.totalOperatingCost, ZERO));
  assert.ok(gt(advanced.parallelOperations!.streams[0].cumulativeNetIncome, ZERO));
  assert.ok(gt(
    advanced.parallelOperations!.totalNetIncome,
    launched.state.parallelOperations!.totalNetIncome
  ));
  const close = advanced.corporateRegistry.journalEntries.find((entry) => entry.transactionId.startsWith('parallel-operations-close:'));
  assert.ok(close);
  const debit = close!.lines.reduce((sum, line) => add(sum, line.debit), ZERO);
  const credit = close!.lines.reduce((sum, line) => add(sum, line.credit), ZERO);
  assert.equal(sub(debit, credit).m, 0);
});

test('pause stops accrual; resume is validated and state survives save migration', () => {
  const state = createEntitledOperatingState();
  const summary = computeEconomy(state);
  const launched = createParallelRevenueStream(state, 'restaurant', 'SERVICE_CONTRACT');
  assert.equal(launched.ok, true, launched.message);
  const streamId = launched.stream!.id;
  const paused = setParallelRevenueStreamStatus(launched.state, streamId, 'PAUSED');
  assert.equal(paused.ok, true);
  const tickState = { ...paused.state, worldTime: { ...paused.state.worldTime, elapsedSeconds: 10 } };
  const afterPausedTick = advanceParallelOperations(tickState, computeEconomy(tickState), 10);
  assert.equal(afterPausedTick.parallelOperations!.totalRevenue.m, 0);
  const resumed = setParallelRevenueStreamStatus(afterPausedTick, streamId, 'ACTIVE');
  assert.equal(resumed.ok, true);
  const restored = deserializeAndMigrateState(serializeState(resumed.state));
  assert.ok(restored);
  assert.equal(restored!.parallelOperations?.streams.length, 1);
  assert.equal(restored!.parallelOperations?.streams[0].status, 'ACTIVE');
});

test('a stream cannot be created twice for the same model and business', () => {
  const state = createEntitledOperatingState();
  const summary = computeEconomy(state);
  const first = createParallelRevenueStream(state, 'restaurant', 'SERVICE_CONTRACT');
  assert.equal(first.ok, true, first.message);
  const duplicate = createParallelRevenueStream(first.state, 'restaurant', 'SERVICE_CONTRACT');
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.state, first.state);
  assert.ok(summary.businesses.restaurant);
});

test('launch journal aligns to world time and summary reconciles stream net profit including launch cost', async () => {
  const {
    computeParallelOperationsSummary,
    getStreamNetProfitInclLaunch,
    previewParallelStreamLaunch,
  } = await import('./parallelOperations');
  const state = createEntitledOperatingState();
  const worldState = {
    ...state,
    worldTime: { ...state.worldTime, elapsedSeconds: 120 },
  };
  const expectedPostedAt = worldState.worldTime.epochTimestamp + 120 * 1000;
  const preview = previewParallelStreamLaunch(worldState, computeEconomy(worldState), 'restaurant', 'SERVICE_CONTRACT');
  assert.ok(gt(preview.estimatedNetPerSec, ZERO));
  assert.ok(preview.paybackSeconds !== null && preview.paybackSeconds > 0);

  const launched = createParallelRevenueStream(worldState, 'restaurant', 'SERVICE_CONTRACT');
  assert.equal(launched.ok, true, launched.message);
  const launchEntry = launched.state.corporateRegistry.journalEntries.find(
    (entry) => entry.transactionId === 'parallel-operations-launch:' + launched.stream!.id
  );
  assert.equal(launchEntry?.postedAt, expectedPostedAt);

  const tickState = { ...launched.state, worldTime: { ...launched.state.worldTime, elapsedSeconds: 125 } };
  const advanced = advanceParallelOperations(tickState, computeEconomy(tickState), 5);
  const opsSummary = computeParallelOperationsSummary(advanced, computeEconomy(advanced));
  const streamNet = getStreamNetProfitInclLaunch(advanced.parallelOperations!.streams[0]);
  assert.equal(eq(streamNet, opsSummary.reconciledNetProfitInclLaunch), true);
  assert.equal(eq(opsSummary.reconciledNetProfitInclLaunch, advanced.parallelOperations!.totalNetIncome), true);
  assert.ok(gt(opsSummary.liveNetIncomePerSec, ZERO));
});

test('bulk pause/resume, archive pruning, and Ascension cleanup keep entitlement and historical totals intact', async () => {
  const {
    bulkSetParallelStreamStatus,
    pruneClosedParallelStreams,
    resetParallelOperationsForAscension,
  } = await import('./parallelOperations');
  const state = createEntitledOperatingState();
  const s1 = createParallelRevenueStream(state, 'restaurant', 'SERVICE_CONTRACT');
  assert.equal(s1.ok, true);
  const s2 = createParallelRevenueStream(s1.state, 'restaurant', 'ASSET_LEASING');
  assert.equal(s2.ok, true);

  const pausedAll = bulkSetParallelStreamStatus(s2.state, 'PAUSED');
  assert.equal(pausedAll.ok, true);
  assert.equal(pausedAll.state.parallelOperations!.streams.every((s) => s.status === 'PAUSED'), true);

  const resumedAll = bulkSetParallelStreamStatus(pausedAll.state, 'ACTIVE');
  assert.equal(resumedAll.ok, true);
  assert.equal(resumedAll.state.parallelOperations!.streams.every((s) => s.status === 'ACTIVE'), true);

  const cancelledOne = setParallelRevenueStreamStatus(resumedAll.state, s1.stream!.id, 'CANCELLED');
  assert.equal(cancelledOne.ok, true);
  const beforePruneTotal = cancelledOne.state.parallelOperations!.totalLaunchCost;
  const pruned = pruneClosedParallelStreams(cancelledOne.state);
  assert.equal(pruned.ok, true);
  assert.equal(pruned.state.parallelOperations!.streams.length, 1);
  assert.equal(eq(pruned.state.parallelOperations!.totalLaunchCost, beforePruneTotal), true);

  const afterAscension = resetParallelOperationsForAscension(pruned.state.parallelOperations);
  assert.equal(afterAscension.streams[0].status, 'CANCELLED');
  assert.equal(eq(afterAscension.totalLaunchCost, beforePruneTotal), true);
});

test('Complete Edition single-license purchase enables autonomous mode, scans owned companies, and maintains 4-bucket accounting separation', async () => {
  const {
    purchaseShopOffer,
    hasCorporateRevenueEngine,
  } = await import('./shop');
  const {
    computeParallelOperationsSummary,
    reconcileAutonomousCorporateRevenue,
    setAutonomousRevenueMode,
  } = await import('./parallelOperations');
  const { getJournalIntegrity } = await import('./regulatory/accounting');

  const base = createInitialState(1_800_000_000_000);
  const fundedPersonal = createFundedPersonalAccount(base, 'complete-edition:payroll-fund', 50_000, 'Founder savings for Complete Edition license');
  assert.equal(fundedPersonal.ok, true);

  // Player owns Restaurant (food) and Creator Studio (entertainment/media) + healthy Corporate Cash
  const corpCashStart = fromNumber(2_500_000);
  const readyState = {
    ...base,
    cash: corpCashStart,
    businesses: {
      ...base.businesses,
      restaurant: { owned: 2, level: 2, branches: 2 },
      creator_studio: { owned: 1, level: 1, branches: 1 },
    },
    personalFinance: fundedPersonal.state,
    banking: fundedPersonal.banking,
    career: base.career
      ? { ...base.career, personalSavings: getPersonalFundsBalance(fundedPersonal.state) }
      : base.career,
  };

  // Single purchase of $23,500 from Personal Savings unlocks all 16 groups & activates autonomous mode
  const purchased = purchaseShopOffer(readyState, 'offer-corporate-revenue-economics-engine', TEST_PERSONAL_ACCOUNT_CODE);
  assert.equal(purchased.ok, true, purchased.message);
  assert.equal(hasCorporateRevenueEngine(purchased.state), true);
  assert.equal(purchased.state.parallelOperations?.autonomousEnabled, true);
  assert.ok((purchased.state.parallelOperations?.streams.length ?? 0) >= 2);
  assert.equal(
    purchased.state.parallelOperations!.streams.every((s) => s.autonomous === true),
    true
  );

  // Verify Restaurant & Entertainment/Gaming sectoral groups were matched automatically
  const groupIds = new Set(purchased.state.parallelOperations!.streams.map((s) => s.groupId));
  assert.equal(groupIds.has('restaurant_culinary'), true);
  assert.equal(groupIds.has('entertainment_gaming'), true);

  // Advance simulation tick to post 4-bucket accounting entries
  const tickState = {
    ...purchased.state,
    worldTime: { ...purchased.state.worldTime, elapsedSeconds: 30 },
  };
  const ticked = advanceParallelOperations(tickState, computeEconomy(tickState), 30);
  const opsSummary = computeParallelOperationsSummary(ticked, computeEconomy(ticked));
  assert.equal(opsSummary.totalGroupsCount, 16);
  assert.equal(opsSummary.mainGroupsCount, 6);
  assert.equal(opsSummary.specialGroupsCount, 10);
  assert.ok(gt(opsSummary.totalOperatingRevenue, ZERO));
  assert.ok(gt(opsSummary.totalNonOperatingRevenue, ZERO));
  assert.ok(gt(opsSummary.totalOperatingCost, ZERO));
  assert.ok(gt(opsSummary.totalFinancialCost, ZERO));

  const closeJournal = ticked.corporateRegistry.journalEntries.find(
    (entry) => entry.transactionId.startsWith('parallel-operations-close:')
  );
  assert.ok(closeJournal);
  assert.equal(closeJournal!.lines.some((l) => l.accountCode === 'REVENUE.PARALLEL_OPERATIONS'), true);
  assert.equal(closeJournal!.lines.some((l) => l.accountCode === 'REVENUE.NON_OPERATING'), true);
  assert.equal(closeJournal!.lines.some((l) => l.accountCode === 'EXPENSE.OPERATING'), true);
  assert.equal(closeJournal!.lines.some((l) => l.accountCode === 'EXPENSE.FINANCIAL'), true);
  assert.equal(getJournalIntegrity(ticked.corporateRegistry).invalidEntries.length, 0);

  // Verify Personal Savings was only debited $23,500 (never mixed with Corporate Cash)
  assert.equal(
    eq(getPersonalFundsBalance(ticked.personalFinance), fromNumber(50_000 - 23_500)),
    true
  );

  // Pause and re-enable autonomous mode works cleanly
  const pausedMode = setAutonomousRevenueMode(ticked, false);
  assert.equal(pausedMode.ok, true);
  assert.equal(pausedMode.state.parallelOperations?.autonomousEnabled, false);
});

test('Corporate Revenue & Economics Engine activates immediately at 0 owned companies & $0 Corporate Cash and expands when founding a company', async () => {
  const { purchaseShopOffer, hasCorporateRevenueEngine } = await import('./shop');
  const { computeParallelOperationsSummary, reconcileAutonomousCorporateRevenue } = await import('./parallelOperations');
  const { calculateOfflineProgress } = await import('./idle');
  const { claimOfflineProgress } = await import('./gameEngine');
  const { getJournalIntegrity } = await import('./regulatory/accounting');

  const base = createInitialState(1_800_000_000_000);
  const fundedPersonal = createFundedPersonalAccount(base, 'zero-company:payroll-fund', 30_000, 'Founder savings for zero-company activation test');
  assert.equal(fundedPersonal.ok, true);

  // Explicit 0 owned companies and $0 Corporate Cash
  const zeroCompanyState = {
    ...base,
    cash: ZERO,
    businesses: {},
    personalFinance: fundedPersonal.state,
    banking: fundedPersonal.banking,
    career: base.career
      ? { ...base.career, personalSavings: getPersonalFundsBalance(fundedPersonal.state) }
      : base.career,
  };

  const purchased = purchaseShopOffer(zeroCompanyState, 'offer-corporate-revenue-economics-engine', TEST_PERSONAL_ACCOUNT_CODE);
  assert.equal(purchased.ok, true, purchased.message);
  assert.equal(hasCorporateRevenueEngine(purchased.state), true);
  assert.equal(purchased.state.parallelOperations?.autonomousEnabled, true);
  // Corporate Cash must remain $0 on purchase (strict segregation from Personal Savings)
  assert.equal(eq(purchased.state.cash, ZERO), true);
  // M1-M5 activate immediately on Sovereign Holding Base with 0 companies
  assert.equal(purchased.state.parallelOperations?.streams.length, 5);
  assert.equal(
    purchased.state.parallelOperations!.streams.every(
      (s) => s.businessId === 'player-holding' && s.autonomous === true && eq(s.launchCost, ZERO)
    ),
    true
  );

  // Online ticks accrue positive Operating & Non-Operating Revenue + balanced journals with 0 companies
  const tickState = {
    ...purchased.state,
    worldTime: { ...purchased.state.worldTime, elapsedSeconds: 30 },
  };
  const ticked = advanceParallelOperations(tickState, computeEconomy(tickState), 30);
  const opsSummary = computeParallelOperationsSummary(ticked, computeEconomy(ticked));
  assert.ok(gt(opsSummary.totalOperatingRevenue, ZERO));
  assert.ok(gt(opsSummary.totalNonOperatingRevenue, ZERO));
  assert.ok(gt(opsSummary.totalOperatingCost, ZERO));
  assert.ok(gt(opsSummary.totalFinancialCost, ZERO));
  assert.ok(gt(ticked.cash, ZERO));
  assert.equal(getJournalIntegrity(ticked.corporateRegistry).invalidEntries.length, 0);

  // Offline-first parity works seamlessly with 0 companies
  const offlineNow = ticked.lastSavedTimestamp + 60_000;
  const offlineReport = calculateOfflineProgress(ticked, offlineNow);
  assert.ok(offlineReport?.nextParallelOperations);
  assert.ok(gt(offlineReport!.nextParallelOperations!.totalRevenue, ticked.parallelOperations!.totalRevenue));
  const claimed = claimOfflineProgress(ticked, offlineReport!, offlineNow);
  assert.equal(getJournalIntegrity(claimed.corporateRegistry).invalidEntries.length, 0);

  // Founding a company later automatically expands active streams to include sectoral modules
  const withRestaurant = {
    ...claimed,
    cash: fromNumber(1_000_000),
    businesses: { ...claimed.businesses, restaurant: { owned: 1, level: 1, branches: 1 } },
  };
  const expanded = reconcileAutonomousCorporateRevenue(withRestaurant, computeEconomy(withRestaurant), {
    forceScan: true,
  });
  assert.ok(expanded.launchedCount >= 1);
  assert.equal(
    expanded.state.parallelOperations!.streams.some((s) => s.groupId === 'restaurant_culinary' && s.businessId === 'restaurant'),
    true
  );
});

test('autonomous Corporate Revenue & Economics Engine maintains offline-first deterministic parity with owned companies', async () => {
  const { calculateOfflineProgress } = await import('./idle');
  const { claimOfflineProgress } = await import('./gameEngine');
  const { getJournalIntegrity } = await import('./regulatory/accounting');

  const entitled = createEntitledOperatingState();
  const withAuto = {
    ...entitled,
    cash: fromNumber(2_500_000),
    parallelOperations: {
      ...entitled.parallelOperations!,
      autonomousEnabled: true,
    },
  };
  const offlineNow = withAuto.lastSavedTimestamp + 60_000;
  const report = calculateOfflineProgress(withAuto, offlineNow);
  assert.ok(report);
  assert.ok(report!.nextParallelOperations);
  assert.ok((report!.nextParallelOperations?.streams.length ?? 0) >= 1);
  assert.ok(gt(report!.nextParallelOperations!.totalRevenue, ZERO));

  const claimed = claimOfflineProgress(withAuto, report!, offlineNow);
  assert.ok(gt(claimed.parallelOperations!.totalRevenue, ZERO));
  assert.equal(claimed.parallelOperations!.streams.length, report!.nextParallelOperations!.streams.length);
  assert.equal(getJournalIntegrity(claimed.corporateRegistry).invalidEntries.length, 0);
});

test('computeEconomy live cashFlowPerSec reflects active Corporate Revenue Engine streams and advanceTick reduces business shortfall without double-counting', async () => {
  const { purchaseShopOffer } = await import('./shop');
  const { advanceTick } = await import('./gameEngine');
  const { deriveBusinessDecisionMetrics } = await import('./businessCardMetrics');

  const base = createInitialState(1_800_000_000_000);
  const fundedPersonal = createFundedPersonalAccount(base, 'hud-cashflow:payroll-fund', 30_000, 'Founder savings for HUD cashflow test');
  assert.equal(fundedPersonal.ok, true);

  const initialZeroBiz = {
    ...base,
    cash: ZERO,
    businesses: {},
    personalFinance: fundedPersonal.state,
    banking: fundedPersonal.banking,
    career: base.career
      ? { ...base.career, personalSavings: getPersonalFundsBalance(fundedPersonal.state) }
      : base.career,
  };

  const purchased = purchaseShopOffer(
    initialZeroBiz,
    'offer-corporate-revenue-economics-engine',
    TEST_PERSONAL_ACCOUNT_CODE
  );
  assert.equal(purchased.ok, true, purchased.message);

  const beforeEcon = computeEconomy(purchased.state);
  assert.ok(gt(beforeEcon.finance.parallelNetIncomePerSec ?? ZERO, ZERO));
  assert.ok(gt(beforeEcon.finance.cashFlowPerSec, ZERO));
  assert.ok(gt(beforeEcon.netIncomePerSec, ZERO));

  const beforeRestaurant = deriveBusinessDecisionMetrics(purchased.state, beforeEcon, 'restaurant', 1);
  assert.ok(beforeRestaurant);
  assert.equal(beforeRestaurant.isCashMet, false);

  // Advance 10 seconds through full canonical advanceTick and verify exact parity (zero double-counting)
  let ticked = purchased.state;
  for (let i = 0; i < 10; i += 1) {
    ticked = advanceTick(ticked, 1);
  }
  const afterEcon = computeEconomy(ticked);
  const afterRestaurant = deriveBusinessDecisionMetrics(ticked, afterEcon, 'restaurant', 1);
  assert.ok(afterRestaurant);

  assert.ok(gt(ticked.cash, fromNumber(5)), 'Holding Stage engine should generate meaningful real cash flow per second');
  assert.ok(
    gt(sub(beforeRestaurant.cashShortfall, afterRestaurant.cashShortfall), fromNumber(5)),
    'Target business cashShortfall must steadily decrease as engine earns cash'
  );
  // 1s tick cash delta must match pre-step cashFlowPerSec without double counting
  const oneTickBefore = computeEconomy(ticked);
  const oneTickAfter = advanceTick(ticked, 1);
  const cashDelta1s = sub(oneTickAfter.cash, ticked.cash);
  const drift = Math.abs(
    Number(sub(cashDelta1s, oneTickBefore.finance.cashFlowPerSec).m) *
      Math.pow(10, sub(cashDelta1s, oneTickBefore.finance.cashFlowPerSec).e)
  );
  assert.ok(drift < 0.05, `Expected no double-counting drift between cashFlowPerSec and advanceTick, got drift=${drift}`);
});

test('deserializeParallelOperationsState preserves Holding-stage streams with zero launch cost and rejects non-holding zero launch cost', async () => {
  const { purchaseShopOffer } = await import('./shop');
  const base = createInitialState(1_800_000_000_000);
  const funded = createFundedPersonalAccount(base, 'deserialize-holding:fund', 30_000, 'Holding stage serialization fixture');
  assert.equal(funded.ok, true);
  const purchased = purchaseShopOffer(
    {
      ...base,
      cash: ZERO,
      businesses: {},
      personalFinance: funded.state,
      banking: funded.banking,
      career: base.career
        ? { ...base.career, personalSavings: getPersonalFundsBalance(funded.state) }
        : base.career,
    },
    'offer-corporate-revenue-economics-engine',
    TEST_PERSONAL_ACCOUNT_CODE
  );
  assert.equal(purchased.ok, true);
  assert.ok(purchased.state.parallelOperations);
  const streamCount = purchased.state.parallelOperations.streams.length;
  assert.ok(streamCount >= 1);

  const restored = deserializeParallelOperationsState(JSON.parse(JSON.stringify(purchased.state.parallelOperations)));
  assert.ok(restored, 'Holding-stage parallel operations state must deserialize without wiping streams');
  assert.equal(restored.streams.length, streamCount);

  const tampered = JSON.parse(JSON.stringify(purchased.state.parallelOperations));
  tampered.streams[0].businessId = 'restaurant';
  tampered.streams[0].launchCost = { m: 0, e: 0 };
  assert.equal(
    deserializeParallelOperationsState(tampered),
    null,
    'Non-holding company stream with zero launch cost must still fail deserialization'
  );
});
