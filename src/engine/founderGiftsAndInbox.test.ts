import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from './gameEngine';
import { toNumberClamped } from './bigNum';
import { getPersonalFundsBalance } from './finance/core';
import { serializeState, deserializeAndMigrateState } from './saveManager';
import {
  FOUNDER_GIFT_INTERVAL_MS,
  MAX_FOUNDER_GIFT_BATCH_PER_CHECK,
  findOpeningGift,
  getAvailableFounderGifts,
  redeemAllFounderGifts,
  redeemFounderGift,
} from './founderGifts';
import {
  archiveExecutiveMessage,
  composeExecutiveMessage,
  deleteExecutiveMessage,
  findGiftDispatchMessageId,
  getUnreadExecutiveMessageCount,
  markAllExecutiveMessagesRead,
  markExecutiveMessageRead,
  processIntegratedGiftAndInboxUpdates,
  pruneInboxMessages,
  replyToExecutiveMessage,
  resolveExecutiveContacts,
  toggleExecutiveMessageStar,
} from './executiveInbox';
import { computeEconomy } from './economy';
import { computeAchievementRequirementProgress } from './AchievementProgress';
import { ACHIEVEMENTS } from './data/milestones';
import { createNavigationHash, parseNavigationHash } from '../navigation/routes';
import { evaluateStrategicAdvice } from './strategicAdvisor';
import { fromNumber } from './bigNum';
import { openBankAccount } from './finance/banking';

function withFirstBankAccount(state: ReturnType<typeof createInitialState>) {
  const opened = openBankAccount(state.personalFinance, state.banking!, {
    idempotencyKey: 'founder-gift-test-first-account',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: state.createdAt + 1_000,
    consentAccepted: true,
  });
  assert.equal(opened.ok, true, opened.message);
  return { ...state, personalFinance: opened.personalFinance, banking: opened.banking };
}

test('initial state seeds an opening Founder Gift and linked Executive Mail correspondence', () => {
  const now = 1_760_000_000_000;
  const state = createInitialState(now);
  assert.ok(state.founderGifts);
  assert.ok(state.executiveInbox);
  assert.equal(state.founderGifts.items.length, 1);
  assert.equal(state.founderGifts.totalDelivered, 1);
  assert.equal(state.founderGifts.nextGiftAt, now + FOUNDER_GIFT_INTERVAL_MS);

  const openingGift = state.founderGifts.items[0];
  assert.ok(openingGift.name.length > 0);
  assert.ok(openingGift.description.length > 0);
  assert.ok(openingGift.acquisitionValueUsd > 0);
  assert.ok(openingGift.originalValueUsd > 0);
  assert.equal(openingGift.status, 'AVAILABLE');

  const dispatchMail = state.executiveInbox.messages.find((m) => m.relatedGiftId === openingGift.id && m.category === 'Gift Dispatch');
  assert.ok(dispatchMail, 'Opening gift should produce a linked Gift Dispatch message');
  assert.ok(getUnreadExecutiveMessageCount(state.executiveInbox) >= 2);
});

test('automatic 5-minute dispatch delivers new gifts and matching inbox notifications', () => {
  const start = 1_760_000_000_000;
  const state = createInitialState(start);

  // Before 5 minutes: no delivery and exact reference preserved (prevents idle save thrash)
  const early = processIntegratedGiftAndInboxUpdates(state, start + FOUNDER_GIFT_INTERVAL_MS - 1000);
  assert.equal(early.deliveredGifts.length, 0);
  assert.equal(early.state, state);
  assert.equal(early.state.founderGifts?.items.length, 1);

  // Exactly 5 minutes: 1 new gift + 1 new dispatch mail
  const onTime = processIntegratedGiftAndInboxUpdates(state, start + FOUNDER_GIFT_INTERVAL_MS);
  assert.equal(onTime.deliveredGifts.length, 1);
  assert.equal(onTime.state.founderGifts?.items.length, 2);
  const newGift = onTime.deliveredGifts[0];
  assert.ok(onTime.state.executiveInbox?.messages.some((m) => m.relatedGiftId === newGift.id));

  // Long absence: capped cleanly at MAX_FOUNDER_GIFT_BATCH_PER_CHECK
  const longLater = processIntegratedGiftAndInboxUpdates(onTime.state, start + FOUNDER_GIFT_INTERVAL_MS * 25);
  assert.equal(longLater.deliveredGifts.length, MAX_FOUNDER_GIFT_BATCH_PER_CHECK);
});

test('Founder Gift claims are blocked until the player opens a personal bank account', () => {
  const now = 1_760_000_000_000;
  const state = createInitialState(now);
  const gift = state.founderGifts!.items[0];
  const one = redeemFounderGift(state, gift.id, now + 1000);
  const all = redeemAllFounderGifts(state, now + 1000);
  assert.equal(one.ok, false);
  assert.equal(one.state, state);
  assert.equal(all.ok, false);
  assert.equal(all.state, state);
  assert.equal(state.founderGifts!.items[0].status, 'AVAILABLE');
  assert.equal(state.personalFinance.transactions.length, 0);
});

test('redeeming a Founder Gift credits personal income ledger and blocks double redemption', () => {
  const now = 1_760_000_000_000;
  const state = withFirstBankAccount(createInitialState(now));
  const gift = state.founderGifts!.items[0];
  const initialPersonal = toNumberClamped(getPersonalFundsBalance(state.personalFinance));

  const redeemed = redeemFounderGift(state, gift.id, now + 5000);
  assert.equal(redeemed.ok, true);
  assert.equal(redeemed.redeemedCount, 1);
  assert.equal(redeemed.totalUsd, gift.originalValueUsd);

  const afterPersonal = toNumberClamped(getPersonalFundsBalance(redeemed.state.personalFinance));
  assert.ok(Math.abs(afterPersonal - (initialPersonal + gift.originalValueUsd)) < 0.01);
  assert.equal(toNumberClamped(redeemed.state.career!.personalSavings), afterPersonal);

  const tx = redeemed.state.personalFinance.transactions.find((t) => t.sourceType === 'founder-gift-redemption');
  assert.ok(tx, 'Expected founder-gift-redemption personal ledger transaction');
  assert.equal(tx?.direction, 'credit');
  assert.equal(redeemed.state.founderGifts?.items[0].status, 'REDEEMED');
  assert.equal(redeemed.state.founderGifts?.totalRedeemedCount, 1);

  // Double redemption is rejected
  const duplicate = redeemFounderGift(redeemed.state, gift.id, now + 9000);
  assert.equal(duplicate.ok, false);
  assert.equal(toNumberClamped(getPersonalFundsBalance(duplicate.state.personalFinance)), afterPersonal);
});

test('redeemAllFounderGifts settles every available gift into personal income atomically', () => {
  const start = 1_760_000_000_000;
  const base = withFirstBankAccount(createInitialState(start));
  const dispatched = processIntegratedGiftAndInboxUpdates(base, start + FOUNDER_GIFT_INTERVAL_MS * 2).state;
  const available = getAvailableFounderGifts(dispatched.founderGifts);
  assert.equal(available.length, 3);
  const expectedTotal = available.reduce((sum, item) => sum + item.originalValueUsd, 0);
  const beforePersonal = toNumberClamped(getPersonalFundsBalance(dispatched.personalFinance));

  const result = redeemAllFounderGifts(dispatched, start + FOUNDER_GIFT_INTERVAL_MS * 2 + 1000);
  assert.equal(result.ok, true);
  assert.equal(result.redeemedCount, 3);
  assert.equal(result.totalUsd, expectedTotal);
  assert.equal(getAvailableFounderGifts(result.state.founderGifts).length, 0);
  assert.ok(Math.abs(toNumberClamped(getPersonalFundsBalance(result.state.personalFinance)) - (beforePersonal + expectedTotal)) < 0.01);
});

test('Executive Inbox supports read state, star, archive, reply, compose, delete and live CEO sync', () => {
  const now = 1_760_000_000_000;
  let state = createInitialState(now);
  const firstMsg = state.executiveInbox!.messages[0];

  const readRes = markExecutiveMessageRead(state, firstMsg.id, true, now);
  assert.equal(readRes.ok, true);
  state = readRes.state;
  assert.equal(state.executiveInbox!.messages.find((m) => m.id === firstMsg.id)?.read, true);

  const starRes = toggleExecutiveMessageStar(state, firstMsg.id, now);
  assert.equal(starRes.ok, true);
  state = starRes.state;

  const replyRes = replyToExecutiveMessage(state, firstMsg.id, 'Thank you, I have reviewed the piece.', now);
  assert.equal(replyRes.ok, true);
  state = replyRes.state;
  assert.equal(state.executiveInbox!.messages.find((m) => m.id === firstMsg.id)?.replies.length, 2);

  const composeRes = composeExecutiveMessage(state, 'cfo', 'Personal Holdings Check', 'Please keep all gift proceeds separate.', now);
  assert.equal(composeRes.ok, true);
  assert.ok(composeRes.createdMessageId);
  state = composeRes.state;

  const archRes = archiveExecutiveMessage(state, composeRes.createdMessageId!, true, now);
  assert.equal(archRes.ok, true);
  state = archRes.state;
  assert.equal(state.executiveInbox!.messages.find((m) => m.id === composeRes.createdMessageId)?.archived, true);

  const delRes = deleteExecutiveMessage(state, composeRes.createdMessageId!, now);
  assert.equal(delRes.ok, true);
  state = delRes.state;
  assert.equal(state.executiveInbox!.messages.some((m) => m.id === composeRes.createdMessageId), false);

  const allRead = markAllExecutiveMessagesRead(state, now);
  assert.equal(getUnreadExecutiveMessageCount(allRead.state.executiveInbox), 0);

  // CEO name live syncs when organization has an appointed group_ceo
  const syncedContacts = resolveExecutiveContacts({
    organization: {
      ...state.organization!,
      appointments: [
        {
          id: 'exec-1',
          roleId: 'group_ceo',
          title: 'Group Chief Executive Officer',
          name: 'Julian Ashford',
          specialization: 'Multi-Sector Operations',
          experienceYears: 18,
          background: 'Veteran industrial operator',
          personality: 'Disciplined',
          traits: { strategy: 90, execution: 88, finance: 85, leadership: 92, innovation: 84, riskControl: 86 },
          salaryRatio: 0.00024,
          signingCostRatio: 0.001,
          autonomy: 'supervised',
          appointedAt: now,
          lastReviewedAt: now,
        } as unknown as NonNullable<typeof state.organization>['appointments'][number],
      ],
    },
  });
  assert.equal(syncedContacts.find((c) => c.id === 'group-ceo')?.name, 'Julian Ashford');
});

test('save serialization round-trips founderGifts, executiveInbox, and gift redemption ledger entries', () => {
  const now = 1_760_000_000_000;
  const state = withFirstBankAccount(createInitialState(now));
  const gift = state.founderGifts!.items[0];
  const redeemed = redeemFounderGift(state, gift.id, now + 1000).state;
  const serialized = serializeState(redeemed);
  const restored = deserializeAndMigrateState(serialized);
  assert.ok(restored);
  assert.equal(restored!.founderGifts?.items[0].status, 'REDEEMED');
  assert.equal(restored!.founderGifts?.totalRedeemedUsd, gift.originalValueUsd);
  assert.ok(restored!.executiveInbox?.messages.length === redeemed.executiveInbox?.messages.length);
  assert.ok(restored!.personalFinance.transactions.some((t) => t.sourceType === 'founder-gift-redemption'));
});

test('findOpeningGift, findGiftDispatchMessageId, and pruneInboxMessages protect gift records', () => {
  const now = 1_760_000_000_000;
  const state = createInitialState(now);
  const firstGift = state.founderGifts!.items[0];
  const secondGift = {
    ...firstGift,
    id: 'gift-2-later',
    deliveredAt: now + 5000,
  };
  // Even when newest is first or last, findOpeningGift selects the oldest by deliveredAt
  assert.equal(findOpeningGift([secondGift, firstGift])?.id, firstGift.id);
  assert.equal(findOpeningGift([firstGift, secondGift])?.id, firstGift.id);

  // Exact dispatch mail lookup
  const dispatchId = findGiftDispatchMessageId(state.executiveInbox, firstGift.id);
  assert.ok(dispatchId);

  // Pruning preserves starred messages and pending unredeemed gift dispatches
  const baseMsg = state.executiveInbox!.messages[0];
  const pendingMsg = {
    ...baseMsg,
    id: 'msg-pending-gift',
    category: 'Gift Dispatch' as const,
    relatedGiftId: firstGift.id,
    starred: false,
    sentAt: 1,
  };
  const starredMsg = {
    ...baseMsg,
    id: 'msg-starred-old',
    category: 'Founder' as const,
    relatedGiftId: undefined,
    starred: true,
    sentAt: 2,
  };
  const filler = Array.from({ length: 130 }, (_, idx) => ({
    ...baseMsg,
    id: `msg-filler-${idx}`,
    category: 'Executive' as const,
    relatedGiftId: undefined,
    starred: false,
    sentAt: 1000 + idx,
  }));
  const pruned = pruneInboxMessages([pendingMsg, starredMsg, ...filler], new Set([firstGift.id]));
  assert.ok(pruned.some((m) => m.id === pendingMsg.id), 'Pending unredeemed gift dispatch must survive pruning');
  assert.ok(pruned.some((m) => m.id === starredMsg.id), 'Starred message must survive pruning');
});

test('deep-link routes round-trip giftId, messageId, chainId, and businessId safely', () => {
  const giftRoute = { tab: 'gifts' as const, giftId: 'gift-1-1760000' };
  assert.deepEqual(parseNavigationHash(createNavigationHash(giftRoute)), giftRoute);

  const inboxRoute = { tab: 'inbox' as const, messageId: 'msg-dispatch-1' };
  assert.deepEqual(parseNavigationHash(createNavigationHash(inboxRoute)), inboxRoute);

  const chainRoute = { tab: 'operations' as const, chainId: 'food_staples' as const };
  assert.deepEqual(parseNavigationHash(createNavigationHash(chainRoute)), chainRoute);

  const bizRoute = { tab: 'empire' as const, sectorId: 'food' as const, businessId: 'restaurant' };
  assert.deepEqual(parseNavigationHash(createNavigationHash(bizRoute)), bizRoute);
});

test('strategic advisor separates personal funds from corporate cash, boosts bridging gifts for TXT career, and caches achievement progress', () => {
  const now = 1_760_000_000_000;
  const state = createInitialState(now);
  state.cash = fromNumber(500);
  const economy = computeEconomy(state);
  const advice = evaluateStrategicAdvice(state, economy);
  // Pre-career Day 0 keeps corporate-cash seed-wealth-core directive ahead of personal gifts
  assert.equal(advice.primary.id, 'seed-wealth-core');

  // Active TXT career: bridging gift value elevates Founder Gift directive above 710
  const careerState = {
    ...state,
    career: { ...state.career!, status: 'ACTIVE' as const },
  };
  const careerAdvice = evaluateStrategicAdvice(careerState, computeEconomy(careerState));
  const giftRec = [careerAdvice.primary, ...careerAdvice.queue].find((r) => r.target === 'gifts');
  assert.ok(giftRec, 'Expected Founder Gift recommendation in active TXT career');
  assert.ok(giftRec!.priorityScore >= 695);

  // Save migration deduplicates achievements array
  state.achievements = ['ach_first_click', 'ach_first_click'];
  const restored = deserializeAndMigrateState(serializeState(state));
  assert.deepEqual(restored?.achievements, ['ach_first_click']);

  // Passing precomputed economy returns identical requirement progress
  const fromStateOnly = computeAchievementRequirementProgress(state, ACHIEVEMENTS);
  const fromCached = computeAchievementRequirementProgress(state, ACHIEVEMENTS, economy);
  assert.equal(fromCached.size, fromStateOnly.size);
  for (const [id, result] of fromStateOnly.entries()) {
    assert.deepEqual(fromCached.get(id)?.items.map((i) => i.progress), result.items.map((i) => i.progress));
  }
});
