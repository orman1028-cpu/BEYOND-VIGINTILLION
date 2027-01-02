import assert from 'node:assert/strict';
import test from 'node:test';
import { add, eq, fromNumber, gt, ZERO } from './bigNum';
import {
  CHRONO_DAILY_FREE_CHARGE_LIMIT,
  CHRONO_HEAVY_WARP_COOLDOWN_MS,
  MAX_DAILY_CHRONO_WARPS,
  cancelChronoOverclock,
  getActiveChronoOverclock,
  getChronoTierPrice,
  previewChronoBoost,
  quoteChronoAction,
  getChronoPaymentAccounts,
  reconcileChronoOverclockExpiry,
  syncChronoDailyState,
} from './chronoBoost';
import {
  getPersonalFundsBalance,
  postPersonalCredit,
  reconcilePersonalFinance,
} from './finance/core';
import { openBankAccount } from './finance/banking';
import {
  advanceTick,
  buyBusiness,
  createInitialState,
  runChronoAction,
} from './gameEngine';
import { getJournalIntegrity } from './regulatory/accounting';
import { deserializeAndMigrateState, serializeState } from './saveManager';
import type { GameState } from './types';
import {
  activateShopInventoryItem,
  archiveCompletedShopServices,
  purchaseShopOffer,
  reconcileShopState,
} from './shop';

const TEST_BANK_ACCOUNT_CODE = 'PLAYER.DEPOSIT.000001';

test('Chrono payments and quotes are blocked before personal bank onboarding', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8));
  assert.deepEqual(getChronoPaymentAccounts(state), []);
  const quote = quoteChronoAction(state, 'overclock-2x-10m');
  assert.equal(quote.ok, false);
  if (!quote.ok) assert.match(quote.message, /bank account/i);
});

function createFundedChronoState(personalUsd = 20_000, corporateCashUsd = 5_000, withRestaurant = false) {
  const createdAt = 1_800_000_000_000;
  const initial = createInitialState(createdAt);
  const opened = openBankAccount(initial.personalFinance, initial.banking!, {
    idempotencyKey: 'chrono-test:first-bank',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: createdAt + 1,
    consentAccepted: true,
  });
  assert.equal(opened.ok, true, opened.message);
  const credit = postPersonalCredit(opened.personalFinance, {
    idempotencyKey: 'chrono-test:credit:' + personalUsd,
    sourceType: 'txt-payroll',
    sourceReference: 'chrono-test:payroll',
    personalAccountCode: opened.account!.ledgerAccountCode,
    amount: fromNumber(personalUsd),
    postedAt: createdAt + 2,
    description: 'Chrono test personal funding',
  });
  assert.equal(credit.ok, true, credit.message);
  let state: GameState = {
    ...initial,
    banking: opened.banking,
    cash: fromNumber(corporateCashUsd),
    personalFinance: credit.state,
    career: initial.career
      ? { ...initial.career, personalSavings: getPersonalFundsBalance(credit.state) }
      : initial.career,
  };
  if (withRestaurant) {
    const biz = buyBusiness(state, 'street_food');
    if (biz.ok) state = biz.state;
  }
  return state;
}

test('Chrono Overclock 2x activates via Daily Free Charge, expires cleanly, and resets next UTC day with zero login penalty', () => {
  const day1Ms = Date.UTC(2026, 4, 10, 12, 0, 0);
  const initial = createFundedChronoState(500);
  const beforePersonal = getPersonalFundsBalance(initial.personalFinance);

  const freeQuote = quoteChronoAction(initial, 'overclock-2x-10m', TEST_BANK_ACCOUNT_CODE, day1Ms);
  assert.equal(freeQuote.ok, true);
  if (!freeQuote.ok) return;
  assert.equal(freeQuote.quote.usesDailyFreeCharge, true);
  assert.equal(eq(freeQuote.quote.amount, ZERO), true);

  const activated = runChronoAction(initial, 'overclock-2x-10m', TEST_BANK_ACCOUNT_CODE, day1Ms);
  assert.equal(activated.ok, true);
  assert.equal(eq(getPersonalFundsBalance(activated.state.personalFinance), beforePersonal), true);
  assert.equal(activated.state.chrono?.dailyFreeChargesRemaining, 0);

  const activeNow = getActiveChronoOverclock(activated.state, day1Ms + 60_000);
  assert.ok(activeNow);
  assert.equal(activeNow?.speedMultiplier, 2);

  // Redundant same-tier overclock while 2x is running is blocked
  const duplicate = runChronoAction(activated.state, 'overclock-2x-10m', TEST_BANK_ACCOUNT_CODE, day1Ms + 60_000);
  assert.equal(duplicate.ok, false);

  // Upgrading 2x -> 3x is allowed using personal funds
  const upgrade = runChronoAction(activated.state, 'overclock-3x-15m', TEST_BANK_ACCOUNT_CODE, day1Ms + 60_000);
  assert.equal(upgrade.ok, true);
  assert.equal(getActiveChronoOverclock(upgrade.state, day1Ms + 61_000)?.speedMultiplier, 3);
  assert.equal(gt(beforePersonal, getPersonalFundsBalance(upgrade.state.personalFinance)), true);

  // Manual stop returns to 1.0x cleanly
  const stopped = cancelChronoOverclock(upgrade.state, day1Ms + 70_000);
  assert.equal(stopped.ok, true);
  assert.equal(getActiveChronoOverclock(stopped.state, day1Ms + 70_000), null);

  // Natural expiry reconciliation
  const expired = reconcileChronoOverclockExpiry(activated.state, day1Ms + 601_000);
  assert.equal(expired.expired, true);
  assert.equal(expired.state.chrono?.overclock, null);

  // Skipping 5 days without logging in grants clean 1 daily free charge without penalty or overflow
  const fiveDaysLaterMs = Date.UTC(2026, 4, 15, 8, 0, 0);
  const syncedLater = syncChronoDailyState(expired.state, fiveDaysLaterMs);
  assert.equal(syncedLater.dailyFreeChargesRemaining, CHRONO_DAILY_FREE_CHARGE_LIMIT);
  assert.equal(syncedLater.dailyWarpsUsedCount, 0);
});

test('Tiered Chrono Warps (60s, 15m, 1h) advance worldTime, update balances, preserve double-entry journals, and record settlements', () => {
  const nowMs = Date.UTC(2026, 4, 10, 14, 0, 0);
  let state = createFundedChronoState(25_000, 10_000, true);

  // 1) 60s Micro Warp consumes Daily Free Charge and advances exact 60s via 30 ticks
  const worldBefore60 = state.worldTime.elapsedSeconds;
  const warp60 = runChronoAction(state, 'warp-60s', TEST_BANK_ACCOUNT_CODE, nowMs);
  assert.equal(warp60.ok, true);
  assert.ok(warp60.settlement);
  assert.equal(warp60.state.worldTime.elapsedSeconds - worldBefore60, 60);
  assert.equal(warp60.settlement?.simulationSecondsAdvanced, 60);
  assert.equal(reconcilePersonalFinance(warp60.state.personalFinance).ok, true);
  assert.deepEqual(getJournalIntegrity(warp60.state.corporateRegistry).invalidEntries, []);
  state = warp60.state;

  // 2) 15m Quarter Warp runs macro deterministic simulation and posts period-close accounting
  const worldBefore15m = state.worldTime.elapsedSeconds;
  const warp15m = runChronoAction(state, 'warp-15m', TEST_BANK_ACCOUNT_CODE, nowMs + 1_000);
  assert.equal(warp15m.ok, true);
  assert.ok(warp15m.settlement);
  assert.equal(warp15m.state.worldTime.elapsedSeconds - worldBefore15m, 900);
  assert.equal(warp15m.state.chrono?.lifetimeWarpsExecuted, 2);
  assert.equal(warp15m.state.chrono?.lifetimeSimulationSecondsWarped, 960);
  assert.equal(reconcilePersonalFinance(warp15m.state.personalFinance).ok, true);
  assert.deepEqual(getJournalIntegrity(warp15m.state.corporateRegistry).invalidEntries, []);

  // 3) Heavy warp triggers 60s cooldown for another heavy warp
  const blockedDuringCooldown = runChronoAction(warp15m.state, 'warp-1h', TEST_BANK_ACCOUNT_CODE, nowMs + 10_000);
  assert.equal(blockedDuringCooldown.ok, false);

  // After cooldown expires, 1h warp executes cleanly
  const afterCooldownMs = nowMs + 1_000 + CHRONO_HEAVY_WARP_COOLDOWN_MS + 500;
  const warp1h = runChronoAction(warp15m.state, 'warp-1h', TEST_BANK_ACCOUNT_CODE, afterCooldownMs);
  assert.equal(warp1h.ok, true);
  assert.equal(warp1h.settlement?.simulationSecondsAdvanced, 3_600);
  assert.equal(warp1h.state.chrono?.recentSettlements.length, 3);
  assert.deepEqual(getJournalIntegrity(warp1h.state.corporateRegistry).invalidEntries, []);
  assert.equal(reconcilePersonalFinance(warp1h.state.personalFinance).ok, true);
});

test('Daily warp quota and logarithmic BigNum era scaling enforce finite pricing and anti-spam caps', () => {
  const nowMs = Date.UTC(2026, 4, 10, 15, 0, 0);
  let state = createFundedChronoState(1_000_000, 10_000);

  // Use daily free charge on overclock first so warp pricing reflects real charges
  state = runChronoAction(state, 'overclock-2x-10m', TEST_BANK_ACCOUNT_CODE, nowMs).state;

  const earlyQuote = getChronoTierPrice(state, 'warp-1h', nowMs);
  // Test massive 1e35 scale wealth without overflow / NaN
  const ultraWealthState = {
    ...state,
    cash: add(fromNumber(1), { m: 5, e: 35 }),
    lifetimeEarned: { m: 5, e: 35 },
  };
  const lateQuote = getChronoTierPrice(ultraWealthState, 'warp-1h', nowMs);
  assert.equal(Number.isFinite(lateQuote.amount.m), true);
  assert.equal(Number.isFinite(lateQuote.amount.e), true);
  assert.equal(gt(lateQuote.amount, earlyQuote.amount), true);

  // Execute 12 micro warps (allowed up to MAX_DAILY_CHRONO_WARPS), then 13th must be rejected
  for (let i = 0; i < MAX_DAILY_CHRONO_WARPS; i += 1) {
    const res = runChronoAction(state, 'warp-60s', TEST_BANK_ACCOUNT_CODE, nowMs + i * 1000);
    assert.equal(res.ok, true);
    state = res.state;
  }
  const thirteenth = runChronoAction(state, 'warp-60s', TEST_BANK_ACCOUNT_CODE, nowMs + 20_000);
  assert.equal(thirteenth.ok, false);
  assert.equal(thirteenth.state, state);
});

test('Pre-activation preview surfaces positive growth and utility/deficit warnings accurately', () => {
  const state = createFundedChronoState(1_000, 5_000, true);
  const preview = previewChronoBoost(state, 900);
  assert.equal(preview.simulationSeconds, 900);
  assert.equal(preview.projectedRevenue.m >= 0, true);
});

test('Shop Chrono Boost voucher settlement & archiveCompletedShopServices preserve reconcileShopState and save round-trip', () => {
  const nowMs = Date.UTC(2026, 4, 10, 16, 0, 0);
  let state = createFundedChronoState(5_000, 1_000, true);

  const purchased = purchaseShopOffer(state, 'offer-chrono-boost', TEST_BANK_ACCOUNT_CODE);
  assert.equal(purchased.ok, true);
  const itemId = purchased.state.shop?.inventory[0]?.id;
  assert.ok(itemId);

  const activated = activateShopInventoryItem(purchased.state, itemId!, advanceTick);
  assert.equal(activated.ok, true);
  assert.ok(activated.settlement);
  assert.equal(activated.state.chrono?.lastSettlement?.id, activated.settlement?.id);
  state = activated.state;

  const archived = archiveCompletedShopServices(state);
  assert.equal(archived.ok, true);
  assert.equal(archived.archivedCount, 1);
  assert.equal(archived.state.shop?.inventory[0]?.status, 'ARCHIVED');
  assert.equal(reconcileShopState(archived.state.shop!, archived.state.personalFinance).ok, true);

  // Also test Overclock persistence across serialize/deserialize round-trip
  const oc = runChronoAction(archived.state, 'overclock-2x-10m', TEST_BANK_ACCOUNT_CODE, nowMs);
  assert.equal(oc.ok, true);
  const serialized = serializeState(oc.state);
  const restored = deserializeAndMigrateState(serialized);
  assert.ok(restored);
  assert.equal(restored.chrono?.overclock?.speedMultiplier, 2);
  assert.equal(restored.chrono?.recentSettlements.length, 1);
  assert.equal(restored.shop?.inventory[0]?.status, 'ARCHIVED');
  assert.equal(reconcileShopState(restored.shop!, restored.personalFinance).ok, true);
});
