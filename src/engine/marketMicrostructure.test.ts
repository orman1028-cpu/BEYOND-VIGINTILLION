import test from 'node:test';
import assert from 'node:assert/strict';
import { add, eq, fromNumber, gt, ZERO } from './bigNum';
import { advanceCapitalMarkets, deserializeCapitalMarketsState, serializeCapitalMarketsState } from './capitalMarkets';
import { computeEconomy } from './economy';
import { createInitialState } from './gameEngine';
import {
  advanceMarketMicrostructure,
  cancelPlayerMarketOrder,
  clearMarketComplianceCase,
  getMarketDepth,
  submitMarketOrder,
} from './marketMicrostructure';

const NOW = 1_700_000_000_000;

test('market microstructure initializes institutional books, independent capital accounts and FX curves', () => {
  const state = createInitialState(NOW);
  const micro = state.capitalMarkets.microstructure;
  assert.equal(micro.institutionalPortfolios.length, 5);
  assert.equal(micro.fxRates.length, 7);
  assert.ok(micro.orderBook.length >= state.capitalMarkets.listings.length * 5);
  assert.ok(micro.institutionalPortfolios.every((account) => account.positions.length === state.capitalMarkets.listings.length));
  for (const listing of state.capitalMarkets.listings) {
    const depth = getMarketDepth(micro, listing.id);
    assert.ok(depth.bids.length > 0, listing.symbol + ' must have public bid depth');
    assert.ok(depth.asks.length > 0, listing.symbol + ' must have public ask depth');
    assert.ok(depth.bids[0].price.m > 0 && depth.asks[0].price.m > 0);
  }
});

test('market order consumes best opposite quotes and funds a balanced T+1 receivable', () => {
  const base = createInitialState(NOW);
  const state = { ...base, cash: fromNumber(1_000_000) };
  const listing = state.capitalMarkets.listings[0];
  const depthBefore = getMarketDepth(state.capitalMarkets.microstructure, listing.id);
  const result = submitMarketOrder(state, {
    listingId: listing.id,
    side: 'buy',
    orderType: 'market',
    shares: 100,
  });
  assert.equal(result.ok, true, result.message);
  assert.equal(result.filledShares, 100);
  assert.equal(result.remainingShares, 0);
  assert.ok(result.state.cash.m < state.cash.m || result.state.cash.e < state.cash.e);
  assert.equal(result.state.capitalMarkets.positions.length, 0, 'equity title transfers only at settlement');
  const settlement = result.state.capitalMarkets.microstructure.settlements.find((item) => item.status === 'held' || item.status === 'pending');
  assert.ok(settlement);
  assert.equal(settlement!.shares, 100);
  assert.ok(settlement!.settleAtSeconds >= 86_400);
  assert.equal(gt(result.state.capitalMarkets.microstructure.totalSettledNotionalUsd, ZERO), false);
  const journal = result.state.corporateRegistry.journalEntries.find((entry) => entry.transactionId === 'market-fill-buy:' + settlement!.id);
  assert.ok(journal, 'buyer cash reservation must be recorded in the corporate ledger');
  const debit = journal!.lines.reduce((total, line) => add(total, line.debit), ZERO);
  const credit = journal!.lines.reduce((total, line) => add(total, line.credit), ZERO);
  assert.equal(eq(debit, credit), true);
  assert.ok(journal!.lines.some((line) => line.accountCode === 'ASSET.MARKET_SETTLEMENT_RECEIVABLE'));
  assert.ok(depthBefore.asks.length > 0);
});

test('limit orders rest at their own price, remain reserved and can be cancelled', () => {
  const base = createInitialState(NOW);
  const state = { ...base, cash: fromNumber(1_000_000) };
  const listing = state.capitalMarkets.listings[0];
  const result = submitMarketOrder(state, {
    listingId: listing.id,
    side: 'buy',
    orderType: 'limit',
    shares: 250,
    limitPrice: fromNumber(1),
    timeInForce: 'GTC',
  });
  assert.equal(result.ok, true, result.message);
  assert.equal(result.filledShares, 0);
  assert.equal(result.remainingShares, 250);
  const resting = result.state.capitalMarkets.microstructure.orderBook.find((item) => item.participantKind === 'player' && item.remainingShares === 250);
  assert.ok(resting);
  const cancelled = cancelPlayerMarketOrder(result.state, resting!.id);
  assert.equal(cancelled.ok, true, cancelled.message);
  assert.equal(cancelled.state.capitalMarkets.microstructure.orderBook.some((item) => item.id === resting!.id), false);
});

test('cross-border review holds T+1 delivery until the compliance case is acknowledged', () => {
  const base = createInitialState(NOW);
  const state = { ...base, cash: fromNumber(1_000_000) };
  const listing = state.capitalMarkets.listings[0];
  const result = submitMarketOrder(state, {
    listingId: listing.id,
    side: 'buy',
    orderType: 'market',
    shares: 100,
  });
  assert.equal(result.ok, true, result.message);
  const micro = result.state.capitalMarkets.microstructure;
  const settlement = micro.settlements.find((item) => item.status === 'held');
  assert.ok(settlement, 'cross-border counterparties without current screening must be placed on review hold');
  assert.ok(settlement!.complianceCaseId);
  const review = micro.complianceCases.find((item) => item.id === settlement!.complianceCaseId);
  assert.ok(review && review.status === 'open');
  const acknowledged = clearMarketComplianceCase(result.state, review!.id);
  const released = acknowledged.capitalMarkets.microstructure.settlements.find((item) => item.id === settlement!.id);
  assert.equal(released?.status, 'pending');
  assert.equal(acknowledged.capitalMarkets.microstructure.complianceCases.find((item) => item.id === review!.id)?.status, 'cleared');
});

test('T+1 settlement transfers securities, posts delivery accounting and releases seller proceeds', () => {
  const base = createInitialState(NOW);
  const state = { ...base, cash: fromNumber(1_000_000) };
  const listing = state.capitalMarkets.listings[0];
  const order = submitMarketOrder(state, {
    listingId: listing.id,
    side: 'buy',
    orderType: 'market',
    shares: 100,
  });
  assert.equal(order.ok, true, order.message);
  let preSettlement = order.state;
  const settlement = preSettlement.capitalMarkets.microstructure.settlements[0];
  if (settlement.status === 'held' && settlement.complianceCaseId) {
    preSettlement = clearMarketComplianceCase(preSettlement, settlement.complianceCaseId);
  }
  preSettlement = {
    ...preSettlement,
    capitalMarkets: { ...preSettlement.capitalMarkets, simulationSeconds: settlement.settleAtSeconds + 1 },
    worldTime: { ...preSettlement.worldTime, elapsedSeconds: settlement.settleAtSeconds + 1 },
  };
  const advanced = advanceMarketMicrostructure(preSettlement, 1, computeEconomy(preSettlement));
  const delivered = advanced.capitalMarkets.microstructure.settlements.find((item) => item.id === settlement.id);
  assert.equal(delivered?.status, 'settled');
  assert.equal(advanced.capitalMarkets.positions.find((item) => item.listingId === listing.id)?.shares, 100);
  assert.ok(gt(advanced.capitalMarkets.microstructure.totalSettledNotionalUsd, ZERO));
  const deliveryJournal = advanced.corporateRegistry.journalEntries.find((entry) => entry.transactionId === 'market-delivery:' + settlement.id);
  assert.ok(deliveryJournal);
  const debit = deliveryJournal!.lines.reduce((total, line) => add(total, line.debit), ZERO);
  const credit = deliveryJournal!.lines.reduce((total, line) => add(total, line.credit), ZERO);
  assert.equal(eq(debit, credit), true);
});

test('FX marks and long-horizon institutional decisions are deterministic and stateful', () => {
  const state = createInitialState(NOW);
  const economy = computeEconomy(state);
  const marketStep = advanceCapitalMarkets(state.capitalMarkets, 180, economy, 180);
  const prepared = { ...state, capitalMarkets: marketStep.state };
  const first = advanceMarketMicrostructure(prepared, 180, economy);
  const second = advanceMarketMicrostructure(prepared, 180, economy);
  assert.deepEqual(first.capitalMarkets.microstructure.fxRates, second.capitalMarkets.microstructure.fxRates);
  assert.deepEqual(first.capitalMarkets.microstructure.institutionalPortfolios, second.capitalMarkets.microstructure.institutionalPortfolios);
  assert.ok(first.capitalMarkets.microstructure.institutionalPortfolios.some((account) => account.ordersSubmitted > 0));
  assert.ok(first.capitalMarkets.microstructure.fxRates.some((rate) => rate.currency !== 'USD' && rate.spotToUsd !== rate.referenceSpotToUsd));
});

test('microstructure portfolios, open orders, FX marks and settlement queue survive save round-trip', () => {
  const state = createInitialState(NOW);
  const funded = { ...state, cash: fromNumber(1_000_000) };
  const listing = funded.capitalMarkets.listings[0];
  const submitted = submitMarketOrder(funded, {
    listingId: listing.id,
    side: 'buy',
    orderType: 'limit',
    shares: 75,
    limitPrice: fromNumber(1),
    timeInForce: 'GTC',
  });
  assert.equal(submitted.ok, true);
  const serialized = serializeCapitalMarketsState(submitted.state.capitalMarkets);
  const restored = deserializeCapitalMarketsState(serialized);
  assert.equal(restored.microstructure.institutionalPortfolios.length, 5);
  assert.equal(restored.microstructure.fxRates.length, 7);
  assert.ok(restored.microstructure.orderBook.some((order) => order.participantKind === 'player'));
  assert.equal(restored.microstructure.settlements.length, submitted.state.capitalMarkets.microstructure.settlements.length);
});
