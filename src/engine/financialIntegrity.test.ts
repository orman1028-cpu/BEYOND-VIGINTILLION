import test from 'node:test';
import assert from 'node:assert/strict';
import { div, eq, formatBN, fromNumber, gt, mulScalar, sub, subFloorZero, toNumberClamped, ZERO } from './bigNum';
import { computeEconomy } from './economy';
import {
  advanceTick,
  buyBusiness,
  buyInvestment,
  buyUpgrade,
  borrowFromFacility,
  createInitialState,
  liquidateChainInventory,
  openBusinessBranch,
  upgradeBusinessLevel,
  orderProcurementBatch,
  performClick,
  sellInvestment,
} from './gameEngine';
import { computeEssentialServicesMetrics, activateEssentialServices } from './essentialServices';
import { deserializeAndMigrateState, serializeState } from './saveManager';
import { calculateOfflineProgress } from './idle';
import { advanceSupplyChains } from './supplyChain';
import {
  advanceInvestmentCompounding,
  createInitialCorporateState,
  getFacilityAvailableCredit,
  getInterestExpensePerSec,
  getInvestmentIncomePerSec,
} from './corporate';
import type { DebtFacilityId, GameState } from './types';

test('a failed operating journal leaves the entire game tick unchanged', () => {
  const initial = {
    ...createInitialState(1_000),
    cash: fromNumber(3_000_000),
  };
  const acquisition = buyBusiness(initial, 'restaurant', 1);
  assert.equal(acquisition.ok, true, acquisition.message);

  const registry = acquisition.state.corporateRegistry;
  const parentEntity = registry.entities.find((entity) => entity.id === 'player-parent-entity');
  assert.ok(parentEntity);
  const periodKey = new Date(
    acquisition.state.worldTime.epochTimestamp +
    (acquisition.state.worldTime.elapsedSeconds + 1) * 1000
  ).toISOString().slice(0, 10);
  const lastEntry = registry.journalEntries.at(-1);
  assert.ok(lastEntry);

  // Force an id collision with a mismatched close period. The journal layer must reject it.
  const collidingEntry = {
    ...lastEntry,
    transactionId: 'operating-close:' + parentEntity.id + ':' + periodKey,
    periodKey: 'conflicting-period',
  };
  const blockedState: GameState = {
    ...acquisition.state,
    corporateRegistry: {
      ...registry,
      journalEntries: [...registry.journalEntries.slice(0, -1), collidingEntry],
    },
  };

  const blockedTick = advanceTick(blockedState, 1);
  assert.equal(
    blockedTick,
    blockedState,
    'Cash, inventory and simulation time must not advance when the operating journal cannot be posted'
  );
});

test('procured stock keeps its historical cost basis when the current economy reprices it', () => {
  const initial = createInitialState(1_000);
  const state: GameState = {
    ...initial,
    cash: fromNumber(5_000),
    businesses: {
      food_factory: { owned: 1, level: 1, branches: 1 },
      supermarket: { owned: 1, level: 1, branches: 1 },
    },
  };

  const ordered = orderProcurementBatch(state, 'food_staples');
  assert.equal(ordered.ok, true, ordered.message);
  assert.equal(eq(ordered.state.supplyChain.food_staples.warehousePrepaidCostBasis, fromNumber(960)), true);
  assert.equal(eq(ordered.state.management.totalInvestedCapital, fromNumber(960)), true);

  // A revenue multiplier changes today's production-price display, not the original purchase cost.
  const repriced: GameState = { ...ordered.state, expansions: ['exp_regional_hq'] };
  assert.equal(gt(computeEconomy(repriced).supplyChains.food_staples.unitProductionCost, fromNumber(8)), true);

  const liquidated = liquidateChainInventory(repriced, 'food_staples');
  assert.equal(liquidated.ok, true, liquidated.message);
  assert.equal(eq(liquidated.state.cash, fromNumber(4_760)), true);
  assert.equal(eq(liquidated.state.lifetimeNetProfit, fromNumber(-240)), true);
  assert.equal(eq(liquidated.state.supplyChain.food_staples.warehousePrepaidCostBasis, ZERO), true);
  assert.equal(eq(liquidated.state.supplyChain.food_staples.warehouseInventory, ZERO), true);
  const liquidationJournal = liquidated.state.corporateRegistry.journalEntries.find(
    (entry) => entry.transactionId.startsWith('inventory-liquidation:food_staples:')
  );
  assert.ok(liquidationJournal, 'Inventory liquidation must be recorded in the corporate ledger');
  assert.equal(liquidationJournal.sourceType, 'adjustment');
  assert.equal(
    eq(
      liquidationJournal.lines.find((line) => line.accountCode === 'ASSET.INVENTORY')?.credit ?? ZERO,
      fromNumber(960)
    ),
    true
  );
  assert.equal(
    eq(
      liquidationJournal.lines.find((line) => line.accountCode === 'ASSET.CASH')?.debit ?? ZERO,
      fromNumber(720)
    ),
    true
  );
  assert.equal(
    eq(
      liquidationJournal.lines.find((line) => line.accountCode === 'EXPENSE.INVENTORY_WRITE_OFF')?.debit ?? ZERO,
      fromNumber(240)
    ),
    true
  );
});

test('actual supply-chain sales obey retail service coverage and consume historical COGS', () => {
  const initial = createInitialState(1_000);
  const state: GameState = {
    ...initial,
    businesses: { supermarket: { owned: 1, level: 1, branches: 1 } },
    supplyChain: {
      ...initial.supplyChain,
      food_staples: {
        ...initial.supplyChain.food_staples,
        retailInventory: fromNumber(20),
        retailPaidUnits: fromNumber(20),
        retailPrepaidCostBasis: fromNumber(100),
      },
    },
  };

  const step = advanceSupplyChains(state, 1, 1, { food_staples: { retail: 0.25 } });
  assert.ok(Math.abs(toNumberClamped(step.soldDelta) - 2.55) < 1e-8);
  assert.ok(Math.abs(toNumberClamped(step.accountingCogsDelta) - 12.75) < 1e-8);
  assert.equal(eq(step.cashCogsDelta, ZERO), true);
  assert.ok(Math.abs(toNumberClamped(step.nextSupplyChain.food_staples.retailInventory) - 17.45) < 1e-8);
  assert.ok(Math.abs(toNumberClamped(step.nextSupplyChain.food_staples.retailPrepaidCostBasis) - 87.25) < 1e-8);
});

test('schema v22 preserves historical inventory bases and migrates schema v6 saves safely', () => {
  const initial = createInitialState(1_000);
  const state: GameState = {
    ...initial,
    lifetimeNetProfit: fromNumber(123.5),
    supplyChain: {
      ...initial.supplyChain,
      food_staples: {
        ...initial.supplyChain.food_staples,
        warehouseInventory: fromNumber(5),
        warehousePaidUnits: fromNumber(2),
        warehousePrepaidCostBasis: fromNumber(7.5),
        warehouseUnpaidCostBasis: fromNumber(24),
      },
    },
  };

  const restored = deserializeAndMigrateState(serializeState(state));
  assert.ok(restored);
  assert.equal(eq(restored.lifetimeNetProfit, fromNumber(123.5)), true);
  assert.equal(eq(restored.supplyChain.food_staples.warehousePrepaidCostBasis, fromNumber(7.5)), true);
  assert.equal(eq(restored.supplyChain.food_staples.warehouseUnpaidCostBasis, fromNumber(24)), true);

  const legacy = JSON.parse(JSON.stringify(serializeState(state))) as Record<string, unknown>;
  legacy.schemaVersion = 6;
  delete legacy.lifetimeNetProfit;
  const legacyChain = (legacy.supplyChain as Record<string, Record<string, unknown>>).food_staples;
  delete legacyChain.warehousePrepaidCostBasis;
  delete legacyChain.warehouseUnpaidCostBasis;

  const migrated = deserializeAndMigrateState(legacy);
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, 31);
  assert.equal(eq(migrated.lifetimeNetProfit, ZERO), true);
  assert.equal(eq(migrated.supplyChain.food_staples.warehousePrepaidCostBasis, fromNumber(16)), true);
  assert.equal(eq(migrated.supplyChain.food_staples.warehouseUnpaidCostBasis, fromNumber(24)), true);
});

test('manual clicks add to tracked net profit without changing gross milestone accounting', () => {
  const initial = createInitialState(1_000);
  const beforeGross = initial.lifetimeEarned;
  const result = performClick(initial);
  assert.equal(result.ok, true);
  assert.equal(eq(result.state.lifetimeNetProfit, fromNumber(1)), true);
  assert.equal(eq(result.state.lifetimeEarned, fromNumber(1)), true);
  assert.equal(eq(beforeGross, ZERO), true);
});

test('ROA is annualized over 365 days and private infrastructure depreciation enters expenses', () => {
  const initial = createInitialState(1_000);
  const state: GameState = {
    ...initial,
    cash: fromNumber(100_000_000),
    businesses: { restaurant: { owned: 5, level: 2, branches: 2 } },
  };
  const economy = computeEconomy(state);
  const annualized = mulScalar(economy.netIncomePerSec, 365 * 24 * 60 * 60);
  const rawExpectedRoa = toNumberClamped(mulScalar(div(annualized, economy.totalAssets), 100));
  const expectedRoa = Math.max(-999, Math.min(99_999, rawExpectedRoa));
  assert.ok(Math.abs(economy.finance.returnOnAssetsPct - expectedRoa) < 1e-6);

  const activated = activateEssentialServices(initial).state;
  const withElectricity: GameState = {
    ...activated,
    cash: fromNumber(1_000_000),
    essentialServices: {
      ...activated.essentialServices,
      population: ZERO,
      facilities: {
        ...activated.essentialServices.facilities,
        electricity: { facilities: 1, condition: 1, reserves: 0 },
      },
    },
  };
  const metrics = computeEssentialServicesMetrics(withElectricity);
  assert.equal(gt(metrics.privateDepreciationCostPerSec, ZERO), true);
  assert.equal(gt(computeEconomy(withElectricity).expensesPerSec, computeEconomy(initial).expensesPerSec), true);
});

test('online idle accrual advances tracked net profit using signed operating results', () => {
  const initial = createInitialState(1_000);
  const lossState: GameState = {
    ...initial,
    cash: fromNumber(100),
    businesses: { restaurant: { owned: 1, level: 1, branches: 1 } },
    management: { ...initial.management, staffingLevel: 'executive', marketingTier: 'global' },
  };
  const summary = computeEconomy(lossState);
  const next = advanceTick(lossState, 1);
  const expectedDelta = summary.netIncomePerSec;
  assert.equal(eq(next.lifetimeNetProfit, expectedDelta), true);
});

test('business acquisition, level, branch and upgrade costs are represented on the balance sheet', () => {
  const initial = createInitialState(1_000);
  const funded: GameState = { ...initial, cash: fromNumber(10_000_000), totalClicks: 10 };
  const beforeBuy = computeEconomy(funded);

  const bought = buyBusiness(funded, 'restaurant', 2);
  assert.equal(bought.ok, true, bought.message);
  const afterBuy = computeEconomy(bought.state);
  const businessPurchaseCash = sub(funded.cash, bought.state.cash);
  const businessAssetDelta = sub(afterBuy.totalAssets, beforeBuy.totalAssets);
  // Newly registered acquisitions are carried at the actual historical capitalized cost; no synthetic 15% premium is added.
  assert.equal(eq(businessAssetDelta, businessPurchaseCash), true);

  const beforeLevel = computeEconomy(bought.state);
  const levelled = upgradeBusinessLevel(bought.state, 'restaurant');
  assert.equal(levelled.ok, true, levelled.message);
  const afterLevel = computeEconomy(levelled.state);
  const levelCost = sub(bought.state.cash, levelled.state.cash);
  assert.equal(eq(sub(afterLevel.totalAssets, beforeLevel.totalAssets), levelCost), true);

  const beforeBranch = computeEconomy(levelled.state);
  const branched = openBusinessBranch(levelled.state, 'restaurant');
  assert.equal(branched.ok, true, branched.message);
  const afterBranch = computeEconomy(branched.state);
  const branchCost = sub(levelled.state.cash, branched.state.cash);
  assert.equal(eq(sub(afterBranch.totalAssets, beforeBranch.totalAssets), branchCost), true);

  const beforeUpgrade = computeEconomy(branched.state);
  const upgraded = buyUpgrade(branched.state, 'click_polished_ledger');
  assert.equal(upgraded.ok, true, upgraded.message);
  const afterUpgrade = computeEconomy(upgraded.state);
  const upgradeCost = sub(branched.state.cash, upgraded.state.cash);
  assert.equal(eq(sub(afterUpgrade.intangibleAssets, beforeUpgrade.intangibleAssets), upgradeCost), true);
  assert.equal(eq(sub(afterUpgrade.totalWealth, beforeUpgrade.totalWealth), ZERO), true);
});

test('workforce assignments survive save migration without breaking legacy business staffing', () => {
  const initial = { ...createInitialState(1_000), cash: fromNumber(300_000) };
  const bought = buyBusiness(initial, 'restaurant', 1);
  assert.equal(bought.ok, true, bought.message);

  const serialized = serializeState(bought.state);
  const restored = deserializeAndMigrateState(serialized);
  assert.ok(restored);
  assert.equal(
    eq(
      restored.workforce.assignments.restaurant.cook,
      bought.state.workforce.assignments.restaurant.cook
    ),
    true
  );

  const legacyPayload = { ...serialized, workforce: undefined, schemaVersion: 8 };
  const migratedLegacy = deserializeAndMigrateState(legacyPayload);
  assert.ok(migratedLegacy);
  assert.equal(gt(migratedLegacy.workforce.assignments.restaurant.cook, ZERO), true);
  assert.equal(computeEconomy(migratedLegacy).businesses.restaurant.workforceCoveragePct, 100);
});

test('private infrastructure depreciation affects accrual profit but not actual cash outflow', () => {
  const initial = createInitialState(1_000);
  const activated = activateEssentialServices(initial).state;
  const state: GameState = {
    ...activated,
    cash: fromNumber(1_000_000),
    essentialServices: {
      ...activated.essentialServices,
      population: ZERO,
      facilities: {
        ...activated.essentialServices.facilities,
        electricity: { facilities: 1, condition: 1, reserves: 0 },
      },
    },
  };
  const before = computeEconomy(state);
  assert.equal(gt(before.essentialServices.privateDepreciationCostPerSec, ZERO), true);
  const next = advanceTick(state, 1);
  const actualCashDelta = sub(next.cash, state.cash);
  assert.ok(Math.abs(toNumberClamped(sub(actualCashDelta, before.finance.cashFlowPerSec))) < 1e-6);
  assert.equal(eq(sub(before.finance.cashFlowPerSec, before.netIncomePerSec), before.essentialServices.privateDepreciationCostPerSec), true);
});


test('DRIP compounding remains bounded across a 72-hour offline window', () => {
  const initial = createInitialCorporateState();
  const state = {
    ...initial,
    dividendReinvest: true,
    investments: {
      ...initial.investments,
      treasury_bills: fromNumber(500),
    },
  };

  const result = advanceInvestmentCompounding(state, 72 * 60 * 60);
  const principal = toNumberClamped(result.nextCorporate.investments.treasury_bills);

  assert.ok(principal > 500, 'DRIP should still compound positive yield');
  assert.ok(principal < 650, `72-hour Treasury principal should remain controlled, received $${principal}`);
  assert.ok(toNumberClamped(result.reinvestedDelta) < 150);
});


test('unpaid debt interest capitalizes online and offline, and Treasury yield cannot arbitrage borrowing', () => {
  const t0 = 10_000;
  const initialCorporate = createInitialCorporateState();
  const portfolio = {
    ...initialCorporate,
    investments: {
      ...initialCorporate.investments,
      treasury_bills: fromNumber(500),
    },
    debt: {
      ...initialCorporate.debt,
      revolving_credit: fromNumber(500),
    },
  };

  const yieldPerSec = getInvestmentIncomePerSec(portfolio);
  const interestPerSec = getInterestExpensePerSec(portfolio, 'D');
  assert.ok(gt(interestPerSec, yieldPerSec), 'Borrowing interest must exceed Treasury yield');

  const state: GameState = {
    ...createInitialState(t0),
    cash: ZERO,
    corporate: portfolio,
    lastSavedTimestamp: t0,
    highestTimestampSeen: t0,
  };
  const beforeDebt = state.corporate.debt.revolving_credit;
  const summary = computeEconomy(state);
  const online = advanceTick(state, 1);

  assert.equal(eq(online.cash, ZERO), true);
  assert.ok(gt(online.corporate.debt.revolving_credit, beforeDebt));
  const onlineDebtDelta = sub(online.corporate.debt.revolving_credit, beforeDebt);
  const expectedUnpaid = sub(summary.finance.interestExpensePerSec, yieldPerSec);
  assert.ok(Math.abs(toNumberClamped(sub(onlineDebtDelta, expectedUnpaid))) < 1e-8);

  const offline = calculateOfflineProgress(state, t0 + 60_000);
  assert.ok(offline, 'Offline interest accrual must create a settlement report');
  assert.ok(offline.nextCorporate);
  assert.ok(gt(offline.nextCorporate.debt.revolving_credit, beforeDebt));
});

test('borrow facility uses the same eligible collateral basis as the displayed credit limit', () => {
  const initial = createInitialState(20_000);
  const state: GameState = {
    ...initial,
    cash: fromNumber(1e9),
    businesses: { restaurant: { owned: 50, level: 1, branches: 1 } },
    essentialServices: {
      ...initial.essentialServices,
      enabled: true,
      governmentBudget: fromNumber(1e9),
      playerPublicTreasury: fromNumber(1e9),
    },
  };
  const summary = computeEconomy(state);
  assert.ok(gt(summary.essentialServices.publicBudget, ZERO));
  assert.equal(summary.activeSectorCount, 1);
  assert.equal(summary.finance.debtEvals.revolving_credit.met, true);
  assert.ok(gt(summary.finance.availableCredit, ZERO));

  const borrowed = borrowFromFacility(state, 'revolving_credit', fromNumber(1e30));
  assert.equal(borrowed.ok, true, borrowed.message);
  assert.equal(
    eq(borrowed.state.corporate.debt.revolving_credit, summary.finance.availableCredit),
    true
  );

  const unlockedFacilityIds = (Object.keys(summary.finance.debtEvals) as DebtFacilityId[]).filter(
    (id) => summary.finance.debtEvals[id]?.met
  );
  const eligibleAssets = subFloorZero(summary.totalAssets, summary.essentialServices.playerPublicTreasury);
  const facilityAvail = getFacilityAvailableCredit(
    'revolving_credit',
    state.corporate,
    eligibleAssets,
    summary.activeSectorCount,
    unlockedFacilityIds
  );
  assert.equal(eq(facilityAvail, summary.finance.availableCredit), true);
});

test('formatBN carries rounding overflow to the next magnitude without rendering 1000.0K or 10.00e5', () => {
  assert.equal(formatBN(fromNumber(999_990), 'standard'), '1.00M');
  assert.equal(formatBN(fromNumber(999_990), 'scientific'), '1.00e6');
  assert.equal(formatBN(fromNumber(999_990), 'engineering'), '1.00e6');
  assert.equal(formatBN(fromNumber(999.99), 'standard'), '1.00K');
  assert.equal(formatBN(fromNumber(999.999), 'scientific'), '1.00e3');
  assert.equal(formatBN({ m: 9.999, e: 5 }, 'scientific'), '1.00e6');
  assert.equal(formatBN({ m: 9.9999, e: 65 }, 'standard'), '1.00e66');
});

test('selling investments restores totalInvestedCapital so round-trip trading does not deflate ROIC', () => {
  const base = createInitialState(1_000);
  const seeded: GameState = {
    ...base,
    cash: fromNumber(50_000),
    businesses: { restaurant: { owned: 5, level: 2, branches: 1 } },
  };
  const beforeRoi = computeEconomy(seeded).finance.returnOnInvestmentPct;

  const bought = buyInvestment(seeded, 'treasury_bills', 10);
  assert.equal(bought.ok, true, bought.message);
  assert.equal(eq(bought.state.management.totalInvestedCapital, fromNumber(5_000)), true);

  const sold = sellInvestment(bought.state, 'treasury_bills', true);
  assert.equal(sold.ok, true, sold.message);
  assert.equal(eq(sold.state.management.totalInvestedCapital, ZERO), true);
  assert.equal(computeEconomy(sold.state).finance.returnOnInvestmentPct, beforeRoi);
});

