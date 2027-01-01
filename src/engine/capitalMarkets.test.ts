import test from 'node:test';
import assert from 'node:assert/strict';
import { add, eq, fromNumber, ZERO } from './bigNum';
import { advanceTick, claimOfflineProgress, createInitialState, launchCapitalMarketIpo } from './gameEngine';
import { calculateOfflineProgress } from './idle';
import { computeEconomy } from './economy';
import {
  advanceCapitalMarkets,
  createInitialCapitalMarketsState,
  deserializeCapitalMarketsState,
  executeCapitalMarketTrade,
  getCapitalMarketsPortfolioMetrics,
  getGlobalMarketCapitalizationUsd,
  serializeCapitalMarketsState,
} from './capitalMarkets';
import { deserializeAndMigrateState, serializeState } from './saveManager';
import { GLOBAL_CORPORATE_COMPANIES } from './globalCorporateUniverse';

test('initial market network defines five exchanges, fictional issuers and autonomous institutions', () => {
  const markets = createInitialCapitalMarketsState();
  assert.equal(new Set(markets.listings.map((listing) => listing.symbol)).size, markets.listings.length);
  assert.equal(markets.listings.length, 100);
  assert.equal(markets.investors.length, 5);
  assert.deepEqual(new Set(markets.listings.map((listing) => listing.exchangeId)), new Set(['nyse', 'nasdaq', 'lse', 'tse', 'idx']));
  assert.ok(markets.listings.every((listing) => listing.price.m > 0 && listing.sharesOutstanding > listing.floatShares));
  assert.ok(getGlobalMarketCapitalizationUsd(markets).m > 0);
});

test('all fictional listed company profiles map one-to-one to market securities', () => {
  const markets = createInitialCapitalMarketsState();
  const publicProfiles = GLOBAL_CORPORATE_COMPANIES.filter((company) => company.ownership === 'public');
  const profileIds = publicProfiles.map((company) => company.marketListingId);
  const listingIds = markets.listings.map((listing) => listing.id);
  assert.equal(publicProfiles.length, 100);
  assert.equal(markets.listings.length, 100);
  assert.equal(new Set(profileIds).size, 100);
  assert.deepEqual(new Set(profileIds), new Set(listingIds));
});

test('legacy market state adds new issuers without replacing saved prices or history', () => {
  const base = createInitialCapitalMarketsState();
  const legacyIds = new Set(base.listings.slice(0, 8).map((listing) => listing.id));
  const preservedPrice = fromNumber(321);
  const legacyListings = base.listings.slice(0, 8).map((listing, index) => {
    if (index === 0) return { ...listing, price: preservedPrice, fundamentalValue: preservedPrice };
    if (listing.id === 'seed-nusantara-infrastructure') return { ...listing, symbol: 'NUSA', issuerName: 'Nusantara Infrastructure Tbk' };
    return listing;
  });
  const legacy = serializeCapitalMarketsState({
    ...base,
    listings: legacyListings,
    microstructure: {
      ...base.microstructure,
      orderBook: base.microstructure.orderBook.filter((order) => legacyIds.has(order.listingId)),
      institutionalPortfolios: base.microstructure.institutionalPortfolios.map((account) => ({
        ...account,
        positions: account.positions.filter((position) => legacyIds.has(position.listingId)),
      })),
    },
  });
  const restored = deserializeCapitalMarketsState(legacy);
  assert.equal(restored.listings.length, 100);
  assert.equal(eq(restored.listings[0].price, preservedPrice), true);
  const migratedIdentity = restored.listings.find((listing) => listing.id === 'seed-nusantara-infrastructure');
  assert.equal(migratedIdentity?.symbol, 'SUND');
  assert.equal(migratedIdentity?.issuerName, 'Sundara Infrastructure Group');
  assert.ok(restored.listings.some((listing) => listing.id === 'seed-kestrel-precision'));
  assert.ok(restored.microstructure.orderBook.some((order) => order.listingId === 'seed-kestrel-precision'));
  assert.ok(restored.microstructure.institutionalPortfolios.every((account) => account.positions.some((position) => position.listingId === 'seed-kestrel-precision')));
  assert.ok(restored.microstructure.orderBook.some((order) => order.listingId === 'seed-kestrel-precision' && order.side === 'sell'));
  assert.equal(restored.transactions.length, 0);
});

test('market simulation is deterministic and updates institutional order flow', () => {
  const state = createInitialState(1_700_000_000_000);
  const economy = computeEconomy(state);
  const first = advanceCapitalMarkets(state.capitalMarkets, 2, economy, 100);
  const second = advanceCapitalMarkets(state.capitalMarkets, 2, economy, 100);
  assert.equal(first.state.simulationSeconds, 2);
  assert.deepEqual(first.state.investors, second.state.investors);
  assert.deepEqual(first.state.listings.map((listing) => listing.price), second.state.listings.map((listing) => listing.price));
  assert.ok(first.state.listings.every((listing) => listing.price.m > 0));
});

test('listed-company fundamentals are independent of player-owned sector performance', () => {
  const state = createInitialState(1_700_000_000_000);
  const economy = computeEconomy(state);
  const energy = economy.sectors.energy;
  const stressedPlayerEconomy = {
    ...economy,
    businessEnvironment: {
      ...economy.businessEnvironment,
      sectorDemandMultipliers: { ...economy.businessEnvironment.sectorDemandMultipliers, energy: 9 },
    },
    sectors: {
      ...economy.sectors,
      energy: { ...energy, revenuePerSec: fromNumber(100), netIncomePerSec: fromNumber(500) },
    },
  };
  const normal = advanceCapitalMarkets(state.capitalMarkets, 120, economy, 100);
  const stressed = advanceCapitalMarkets(state.capitalMarkets, 120, stressedPlayerEconomy, 100);
  const normalIssuer = normal.state.listings.find((listing) => listing.id === 'seed-aether-energy');
  const stressedIssuer = stressed.state.listings.find((listing) => listing.id === 'seed-aether-energy');
  assert.ok(normalIssuer && stressedIssuer);
  assert.equal(eq(normalIssuer!.fundamentalValue, stressedIssuer!.fundamentalValue), true);
});
test('buy orders debit cash, establish portfolio cost basis and post balanced journals', () => {
  const base = createInitialState(1_700_000_000_000);
  const state = { ...base, cash: fromNumber(1_000_000) };
  const listing = state.capitalMarkets.listings[0];
  const result = executeCapitalMarketTrade(state, listing.id, 'buy', 10);
  assert.equal(result.ok, true, result.message);
  assert.equal(result.state.capitalMarkets.positions[0].shares, 10);
  assert.ok(result.state.cash.m < state.cash.m || result.state.cash.e < state.cash.e);
  const entry = result.state.corporateRegistry.journalEntries.at(-1);
  assert.ok(entry);
  const debit = entry!.lines.reduce((sum, line) => add(sum, line.debit), ZERO);
  const credit = entry!.lines.reduce((sum, line) => add(sum, line.credit), ZERO);
  assert.equal(eq(debit, credit), true);
  assert.equal(result.state.capitalMarkets.totalTradesExecuted, 1);
});

test('sell orders release cash, reduce holdings and record realized P/L without breaking the ledger', () => {
  const base = createInitialState(1_700_000_000_000);
  const funded = { ...base, cash: fromNumber(1_000_000) };
  const listing = funded.capitalMarkets.listings[0];
  const bought = executeCapitalMarketTrade(funded, listing.id, 'buy', 20);
  assert.equal(bought.ok, true);
  const sold = executeCapitalMarketTrade(bought.state, listing.id, 'sell', 7);
  assert.equal(sold.ok, true, sold.message);
  assert.equal(sold.state.capitalMarkets.positions[0].shares, 13);
  assert.equal(sold.state.capitalMarkets.totalTradesExecuted, 2);
  const entry = sold.state.corporateRegistry.journalEntries.at(-1)!;
  const debit = entry.lines.reduce((sum, line) => add(sum, line.debit), ZERO);
  const credit = entry.lines.reduce((sum, line) => add(sum, line.credit), ZERO);
  assert.equal(eq(debit, credit), true);
  assert.equal(getCapitalMarketsPortfolioMetrics(sold.state.capitalMarkets).positionCount, 1);
});

test('market engine rejects insufficient cash, invalid quantities and overselling', () => {
  const base = createInitialState(1_700_000_000_000);
  const listing = base.capitalMarkets.listings[0];
  const noCash = executeCapitalMarketTrade(base, listing.id, 'buy', 1000);
  assert.equal(noCash.ok, false);
  const invalid = executeCapitalMarketTrade({ ...base, cash: fromNumber(1_000_000) }, listing.id, 'buy', 0);
  assert.equal(invalid.ok, false);
  const oversell = executeCapitalMarketTrade({ ...base, cash: fromNumber(1_000_000) }, listing.id, 'sell', 1);
  assert.equal(oversell.ok, false);
});

test('capital market save serialization round-trips and migrates legacy saves without replacing existing data', () => {
  const base = createInitialState(1_700_000_000_000);
  const markets = serializeCapitalMarketsState(base.capitalMarkets);
  const restoredMarkets = deserializeCapitalMarketsState(markets);
  assert.equal(restoredMarkets.listings.length, 100);
  assert.equal(restoredMarkets.listings[0].symbol, base.capitalMarkets.listings[0].symbol);

  const serialized = serializeState({ ...base, cash: fromNumber(123456) });
  const restored = deserializeAndMigrateState(serialized);
  assert.ok(restored);
  assert.equal(restored!.capitalMarkets.listings.length, 100);
  assert.equal(restored!.cash.m, fromNumber(123456).m);
  const legacy = { ...serialized, capitalMarkets: undefined };
  const migrated = deserializeAndMigrateState(legacy);
  assert.ok(migrated);
  assert.equal(migrated!.capitalMarkets.listings.length, 100);
  assert.equal(migrated!.cash.m, fromNumber(123456).m);
});

test('live game ticks advance market prices and institutional simulation clock', () => {
  const state = createInitialState(1_700_000_000_000);
  const next = advanceTick(state, 2);
  assert.equal(next.capitalMarkets.simulationSeconds, 2);
  assert.equal(next.worldTime.elapsedSeconds, state.worldTime.elapsedSeconds + 2);
});

test('offline progression advances markets and claims dividends/market state atomically', () => {
  const now = 1_700_000_000_000;
  const state = { ...createInitialState(now), lastSavedTimestamp: now, highestTimestampSeen: now };
  const report = calculateOfflineProgress(state, now + 30_000);
  assert.ok(report);
  assert.equal(report!.durationSeconds, 30);
  assert.ok(report!.nextCapitalMarkets);
  assert.equal(report!.nextCapitalMarkets!.simulationSeconds, 30);
  const claimed = claimOfflineProgress(state, report!, now + 30_000);
  assert.equal(claimed.capitalMarkets.simulationSeconds, 30);
  assert.equal(claimed.worldTime.elapsedSeconds, state.worldTime.elapsedSeconds + 30);
});

test('IPO action rejects issuers that are not owned and operational', () => {
  const state = createInitialState(1_700_000_000_000);
  const result = launchCapitalMarketIpo(state, 'unknown-business-id', 'idx');
  assert.equal(result.ok, false);
  assert.equal(result.state, state);
});
