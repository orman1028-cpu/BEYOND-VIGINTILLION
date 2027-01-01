import test from 'node:test';
import assert from 'node:assert/strict';
import {
  add,
  cmp,
  div,
  eq,
  formatBN,
  fromNumber,
  fromParts,
  fromString,
  geometricSeriesCost,
  gt,
  gte,
  isValidBN,
  lt,
  maxAffordableGeometric,
  mul,
  mulScalar,
  pow10,
  progressRatio,
  serializeBN,
  deserializeBN,
  sub,
  subFloorZero,
  toNumberClamped,
  ZERO,
} from './bigNum';
import { ACHIEVEMENTS, getDynamicMilestoneProgressIndex, getWealthMilestoneTimeline, WEALTH_MILESTONES } from './data/milestones';
import type { GameState } from './types';
import { SECTORS, BUSINESSES, BUSINESS_MAP } from './data/industries';
import { SUPPLY_CHAINS } from './data/supplyChain';
import { RESEARCH_NODES } from './data/research';
import { getNextWealthMilestone, resolveMilestoneById } from './data/milestones';
import { UPGRADES } from './data/upgrades';
import { computeEconomy, getBusinessUnitCost, getHoldingMergerCost, validateDependencyGraph } from './economy';
import { getMaxPurchasableBusinessQuantity } from './businessCardMetrics';
import {
  acquireCompany,
  adjustBusinessWorkforce,
  advanceTick,
  borrowFromFacility,
  buyBusiness,
  buyExpansion,
  buyInvestment,
  buyUpgrade,
  claimOfflineProgress,
  createInitialState,
  executeCorporateMerger,
  expandChainStorage,
  liquidateChainInventory,
  mergeSectorIntoHolding,
  orderProcurementBatch,
  performAscension,
  performClick,
  performClickBatch,
  repayToFacility,
  sellInvestment,
  setMarketingTier,
  setProcurementTier,
  setAutoProduceEnabled,
  setStaffingLevel,
  syncMilestonesAndAchievements,
  toggleDividendReinvest,
  upgradeBusinessLevel,
  openBusinessBranch,
  updateSettings,
} from './gameEngine';
import { calculateOfflineProgress } from './idle';
import { calculatePrestigePreview } from './prestige';
import { advanceWorldTime, createInitialWorldTimeState, getWorldTimeSnapshot } from './worldTime';
import { evaluateRequirement, evaluateRequirements } from './requirements';
import { buildAchievementRequirementContext, computeAchievementRequirementProgress } from './AchievementProgress';
import { advanceSupplyChains, LIQUIDATION_SALVAGE_RATE } from './supplyChain';
import {
  clearSaveHistory,
  clearSaveStorage,
  computeChecksum,
  deserializeAndMigrateState,
  encodeEnvelope,
  exportBackupCode,
  importBackupCode,
  loadGameFromStorage,
  PRIMARY_SAVE_KEY,
  BACKUP_SAVE_KEY,
  CORRUPT_PRIMARY_SAVE_KEY,
  CORRUPT_BACKUP_SAVE_KEY,
  CORRUPT_SAVE_ARCHIVE_KEY,
  SAVE_SCHEMA_VERSION,
  saveGameToStorage,
  type StorageLike,
} from './saveManager';

// In-memory mock storage for save manager unit tests
function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('BigNum handles small, Vigintillion (1e63), Googol (1e100), and beyond', () => {
  const a = fromNumber(1250);
  const b = fromNumber(750);
  assert.equal(formatBN(add(a, b), 'standard'), '2.00K');

  const vig = pow10(63);
  assert.equal(formatBN(vig, 'standard'), '1.00Vg');
  assert.equal(formatBN(vig, 'scientific'), '1.00e63');
  assert.equal(formatBN(vig, 'engineering'), '1.00e63');

  const googol = pow10(100);
  assert.equal(formatBN(googol, 'standard'), '1.00e100');
  assert.equal(formatBN(googol, 'scientific'), '1.00e100');
  assert.equal(formatBN(googol, 'engineering'), '10.0e99');

  const superGoogol = mul(googol, pow10(150)); // 1e250
  assert.equal(formatBN(superGoogol, 'scientific'), '1.00e250');
  assert.equal(gt(superGoogol, googol), true);
  assert.equal(eq(div(superGoogol, googol), pow10(150)), true);

  // Addition with extreme difference preserves larger magnitude cleanly
  assert.equal(eq(add(googol, fromNumber(42)), googol), true);
  assert.equal(eq(sub(googol, googol), ZERO), true);

  // Serialization round-trip
  const rt = deserializeBN(serializeBN(fromString('4.56e123')));
  assert.equal(cmp(rt, fromString('4.56e123')), 0);

  // Conversion at the top of the IEEE-754 range must never leak Infinity.
  assert.equal(toNumberClamped(fromParts(9.99, 308)), Number.MAX_VALUE);
  assert.equal(toNumberClamped(fromParts(-9.99, 308)), -Number.MAX_VALUE);
  assert.equal(Number.isFinite(toNumberClamped(fromParts(9.99, 308))), true);
});

test('Geometric cost and max affordable are exact and consistent', () => {
  const base = fromNumber(15);
  const cost1 = geometricSeriesCost(base, 1.15, 0, 1);
  assert.equal(formatBN(cost1, 'standard'), '15');

  const cost5 = geometricSeriesCost(base, 1.15, 0, 5);
  const maxN = maxAffordableGeometric(cost5, base, 1.15, 0, 100);
  assert.equal(maxN, 5);
  assert.equal(maxAffordableGeometric(sub(cost5, fromNumber(1)), base, 1.15, 0, 100), 4);
});

test('Dependency graph has 15 sectors, zero circular dependencies, and zero missing targets', () => {
  assert.equal(SECTORS.length, 15);
  assert.ok(BUSINESSES.length >= 90);
  const validation = validateDependencyGraph();
  assert.equal(
    validation.valid,
    true,
    `Cycles/refs: ${[...validation.cycles, ...validation.invalidRefs].join(', ')}`
  );
  assert.equal(validation.cycles.length, 0);
  assert.equal(validation.invalidRefs.length, 0);
  assert.equal(validation.topologicalOrder.length, 15);
  assert.equal(SUPPLY_CHAINS.length, 8);
  assert.equal(BUSINESSES.length, 92);
  for (const chain of SUPPLY_CHAINS) {
    for (const id of [
      ...chain.producerBusinessIds,
      ...chain.storageBusinessIds,
      ...chain.logisticsBusinessIds,
      ...chain.retailBusinessIds,
    ]) {
      assert.ok(Boolean(BUSINESS_MAP[id]), `Supply chain ${chain.id} references unknown business ${id}`);
    }
  }
});

test('Initial state strictly matches Zero-to-Empire starting specifications', () => {
  const state = createInitialState(1000);
  const econ = computeEconomy(state);
  assert.equal(eq(econ.cash, ZERO), true);
  assert.equal(eq(econ.clickIncome, fromNumber(1)), true);
  assert.equal(eq(econ.netIncomePerSec, ZERO), true);
  assert.equal(econ.clickMultiplier, 1);
  assert.equal(econ.totalBusinessesOwned, 0);
});

test('Batched Wealth Core inputs preserve click rewards and balances across achievement thresholds', () => {
  const initial = createInitialState(1000);
  let sequential = initial;
  for (let index = 0; index < 125; index += 1) {
    sequential = performClick(sequential).state;
  }

  const batched = performClickBatch(initial, 125);
  assert.equal(batched.ok, true);
  assert.equal(batched.state.totalClicks, 125);
  assert.equal(sequential.totalClicks, batched.state.totalClicks);
  assert.equal(eq(sequential.cash, batched.state.cash), true);
  assert.equal(eq(sequential.lifetimeEarned, batched.state.lifetimeEarned), true);
  assert.equal(eq(sequential.runEarned, batched.state.runEarned), true);
  assert.equal(eq(sequential.lifetimeNetProfit, batched.state.lifetimeNetProfit), true);
  assert.deepEqual(batched.state.achievements, sequential.achievements);
  assert.deepEqual(batched.state.claimedMilestones, sequential.claimedMilestones);
  assert.equal(batched.state.achievements.includes('ach_first_click'), true);
  assert.equal(batched.state.achievements.includes('ach_hundred_clicks'), true);
  assert.equal((batched.unlockedItems ?? []).filter((item) => item.includes('Steady Discipline')).length, 1);
});

test('Batched clicks preserve chronological ordering when wealth and click achievements unlock together', () => {
  const initial = createInitialState(1000);
  const nearMillion = {
    ...initial,
    totalClicks: 98,
    lifetimeEarned: fromNumber(999_999),
    achievements: ['ach_first_click'],
  };

  let sequential = nearMillion;
  for (let index = 0; index < 2; index += 1) {
    sequential = performClick(sequential).state;
  }
  const batched = performClickBatch(nearMillion, 2);

  assert.deepEqual(batched.state.achievements, sequential.achievements);
  assert.deepEqual(batched.state.claimedMilestones, sequential.claimedMilestones);
  assert.equal(
    batched.state.achievements.indexOf('ach_millionaire') <
      batched.state.achievements.indexOf('ach_hundred_clicks'),
    true
  );
  assert.equal(eq(batched.state.cash, sequential.cash), true);
  assert.equal(eq(batched.state.lifetimeEarned, sequential.lifetimeEarned), true);
});

test('Click, business purchase, level up, branch expansion, and net profit calculation work', () => {
  let state = createInitialState(1000);
  for (let i = 0; i < 15; i += 1) {
    state = performClick(state).state;
  }
  assert.equal(gte(state.cash, fromNumber(15)), true);
  assert.equal(state.totalClicks, 15);
  assert.equal(state.achievements.includes('ach_first_click'), true);

  state = { ...state, cash: fromNumber(300_000) };
  const cashBeforeBuy = state.cash;
  const buyRes = buyBusiness(state, 'restaurant', 1);
  assert.equal(buyRes.ok, true);
  state = buyRes.state;
  assert.equal(eq(state.cash, sub(cashBeforeBuy, getBusinessUnitCost('restaurant', 0, 1))), true);

  let econ = computeEconomy(state);
  assert.equal(econ.totalBusinessesOwned, 1);
  assert.equal(econ.activeSectorCount, 1);
  assert.equal(gt(econ.revenuePerSec, econ.expensesPerSec), true);
  assert.equal(eq(sub(econ.revenuePerSec, econ.expensesPerSec), econ.netIncomePerSec), true);
  // Total wealth separates cash + assets cleanly
  assert.equal(eq(econ.totalWealth, add(econ.cash, econ.totalAssets)), true);

  // Give capital and test leveling & branching
  state = { ...state, cash: fromNumber(10_000_000) };
  const lvlRes = upgradeBusinessLevel(state, 'restaurant');
  assert.equal(lvlRes.ok, true);
  const brRes = openBusinessBranch(lvlRes.state, 'restaurant');
  assert.equal(brRes.ok, true);
  const econAfter = computeEconomy(brRes.state);
  assert.equal(gt(econAfter.netIncomePerSec, econ.netIncomePerSec), true);
});

test('Buy Max matches the Empire UI quantity and only acquires affordable, staffable units', () => {
  const state = { ...createInitialState(1_000), cash: fromNumber(3_000_000) };
  const economy = computeEconomy(state);
  const expectedQuantity = getMaxPurchasableBusinessQuantity(state, economy, 'restaurant', 100);
  assert.ok(expectedQuantity > 0);

  const result = buyBusiness(state, 'restaurant', 'max');
  assert.equal(result.ok, true, result.message);
  assert.equal(result.state.businesses.restaurant.owned, expectedQuantity);
  assert.equal(
    eq(sub(state.cash, result.state.cash), getBusinessUnitCost('restaurant', 0, expectedQuantity)),
    true
  );
});

test('Population-backed workforce is recruited, qualified, persisted in operations, and validated on expansion', () => {
  let state = { ...createInitialState(1000), cash: fromNumber(3_000_000) };
  const bought = buyBusiness(state, 'restaurant', 1);
  assert.equal(bought.ok, true, bought.message);
  state = bought.state;

  const staffedEconomy = computeEconomy(state);
  const restaurant = staffedEconomy.businesses.restaurant;
  assert.equal(restaurant.workforceCoveragePct, 100);
  assert.equal(gt(restaurant.workforceAssigned, ZERO), true);
  assert.equal(gt(staffedEconomy.workforce.availableWorkers, ZERO), true);

  const cookNeed = restaurant.workforceNeeds.find((need) => need.roleId === 'cook');
  assert.ok(cookNeed);
  assert.equal(eq(cookNeed.assigned, cookNeed.required), true);
  assert.equal(adjustBusinessWorkforce(state, 'restaurant', 'physician', 1).ok, false);
  assert.equal(adjustBusinessWorkforce(state, 'restaurant', 'cook', 1).ok, false);

  const layoff = adjustBusinessWorkforce(state, 'restaurant', 'cook', -1);
  assert.equal(layoff.ok, true, layoff.message);
  const underStaffed = computeEconomy(layoff.state).businesses.restaurant;
  assert.equal(underStaffed.workforceCoveragePct < 100, true);
  assert.equal(gt(restaurant.revenuePerSec, underStaffed.revenuePerSec), true);

  const recruitment = adjustBusinessWorkforce(layoff.state, 'restaurant', 'cook', 1);
  assert.equal(recruitment.ok, true, recruitment.message);
  assert.equal(computeEconomy(recruitment.state).businesses.restaurant.workforceCoveragePct, 100);

  const branch = openBusinessBranch(recruitment.state, 'restaurant');
  assert.equal(branch.ok, true, branch.message);
  const branchMetrics = computeEconomy(branch.state).businesses.restaurant;
  assert.equal(branchMetrics.workforceCoveragePct, 100);
  assert.equal(branchMetrics.workforceNeeds.some((need) => need.roleId === 'branch_manager'), true);

  const noPopulation = createInitialState(2000);
  const noLaborState = {
    ...noPopulation,
    cash: fromNumber(1000),
    essentialServices: {
      ...noPopulation.essentialServices,
      population: ZERO,
    },
  };
  const blocked = buyBusiness(noLaborState, 'restaurant', 1);
  assert.equal(blocked.ok, false);
  assert.match(blocked.message ?? '', /workforce|qualified/i);
});

test('Deterministic upgrade validation blocks unmet AND conditions and allows complete conditions', () => {
  let state = createInitialState(1000);
  state = { ...state, cash: pow10(15) }; // Plenty of cash, but zero prerequisites met!

  // Global Business Expansion requires 5 sectors, 3 companies lvl 10+, Delivery Company, Net Income >= 1M, Assets >= 100M
  const blocked = buyUpgrade(state, 'global_business_expansion');
  assert.equal(blocked.ok, false);

  // Satisfy click upgrade requirements cleanly
  for (let i = 0; i < 10; i += 1) {
    state = performClick(state).state;
  }
  const okClick = buyUpgrade(state, 'click_polished_ledger');
  assert.equal(okClick.ok, true);
  assert.equal(computeEconomy(okClick.state).clickMultiplier >= 2, true);

  // Cannot buy duplicate upgrade
  const dup = buyUpgrade(okClick.state, 'click_polished_ledger');
  assert.equal(dup.ok, false);

  // Satisfy Global Business Expansion AND requirements
  const fullState = {
    ...okClick.state,
    cash: pow10(15),
    businesses: {
      restaurant: { owned: 10, level: 10, branches: 2 },
      coffee_shop: { owned: 5, level: 5, branches: 1 },
      convenience_store: { owned: 10, level: 10, branches: 2 },
      supermarket: { owned: 5, level: 5, branches: 1 },
      food_factory: { owned: 10, level: 10, branches: 2 },
      delivery_company: { owned: 10, level: 10, branches: 2 },
      residential_property: { owned: 10, level: 10, branches: 2 },
      mega_infrastructure: { owned: 5, level: 5, branches: 1 },
    },
  };
  const allowed = buyUpgrade(fullState, 'global_business_expansion');
  assert.equal(allowed.ok, true, allowed.message);
  assert.equal(allowed.state.upgrades.includes('global_business_expansion'), true);
});

test('All upgrades have unique IDs and non-negative finite costs', () => {
  const ids = new Set<string>();
  for (const u of UPGRADES) {
    assert.equal(ids.has(u.id), false, `Duplicate upgrade id: ${u.id}`);
    ids.add(u.id);
    assert.equal(gte(u.cost, ZERO), true);
  }
});



test('Save Manager recovers Auto Produce state when only the backup slot remains', () => {
  const storage = makeMemoryStorage();
  const base = createInitialState(8_000);
  const initial = {
    ...base,
    management: { ...base.management, autoProduceEnabled: true },
  };
  assert.equal(saveGameToStorage(initial, storage).ok, true);

  const updated = {
    ...initial,
    cash: fromNumber(12_345),
  };
  assert.equal(saveGameToStorage(updated, storage).ok, true);

  storage.removeItem(PRIMARY_SAVE_KEY);
  const recovered = loadGameFromStorage(storage);
  assert.equal(recovered.corrupted, false);
  assert.equal(recovered.recoveredFromBackup, true);
  assert.ok(recovered.state);
  assert.equal(recovered.state.management.autoProduceEnabled, true);
});

test('Offline progression calculates deterministically, guards rollback, and prevents double claim', () => {
  let state = createInitialState(10_000);
  state = {
    ...state,
    cash: fromNumber(100),
    businesses: { restaurant: { owned: 5, level: 2, branches: 1 } },
    lastSavedTimestamp: 10_000,
    highestTimestampSeen: 10_000,
  };

  // Clock rollback detected
  const rollback = calculateOfflineProgress(state, 5_000);
  assert.ok(rollback);
  assert.equal(rollback.clockRollbackDetected, true);
  assert.equal(eq(rollback.totalEarned, ZERO), true);

  // Normal 10 minutes offline
  const tenMinLater = 10_000 + 600_000;
  const report = calculateOfflineProgress(state, tenMinLater);
  assert.ok(report);
  assert.equal(report.clockRollbackDetected, false);
  assert.equal(report.durationSeconds, 600);
  assert.equal(gt(report.totalEarned, ZERO), true);

  // Claim advances timestamp atomically so re-running produces null (no double-count)
  const claimed = claimOfflineProgress(state, report, tenMinLater);
  assert.equal(calculateOfflineProgress(claimed, tenMinLater), null);
});



test('Save Manager never writes a timestamp older than highestTimestampSeen', () => {
  const storage = makeMemoryStorage();
  const futureTimestamp = Date.now() + 60_000_000;
  const state = {
    ...createInitialState(futureTimestamp - 5_000),
    lastSavedTimestamp: futureTimestamp - 1_000,
    highestTimestampSeen: futureTimestamp,
  };

  const saved = saveGameToStorage(state, storage);
  assert.equal(saved.ok, true);
  assert.equal(saved.savedAt, futureTimestamp);

  const restored = loadGameFromStorage(storage);
  assert.ok(restored.state);
  assert.equal(restored.state.lastSavedTimestamp, futureTimestamp);
  assert.equal(restored.state.highestTimestampSeen, futureTimestamp);
});

test('Save Manager prefers the newest valid snapshot when both save slots can be parsed', () => {
  const storage = makeMemoryStorage();
  const primaryState = {
    ...createInitialState(1_000),
    cash: fromNumber(100),
    lastSavedTimestamp: 2_000,
    highestTimestampSeen: 2_000,
  };
  const newerBackupState = {
    ...createInitialState(1_000),
    cash: fromNumber(250),
    management: { ...createInitialState(1_000).management, autoProduceEnabled: true },
    lastSavedTimestamp: 3_000,
    highestTimestampSeen: 3_000,
  };

  storage.setItem(PRIMARY_SAVE_KEY, encodeEnvelope(primaryState));
  storage.setItem(BACKUP_SAVE_KEY, encodeEnvelope(newerBackupState));

  const loaded = loadGameFromStorage(storage);
  assert.equal(loaded.recoveredFromBackup, true);
  assert.ok(loaded.state);
  assert.equal(eq(loaded.state.cash, fromNumber(250)), true);
  assert.equal(loaded.state.management.autoProduceEnabled, true);
});



test('Save Manager preserves the newest backup if the primary checkpoint write fails', () => {
  const storage = makeMemoryStorage();
  const now = Date.now();
  const oldPrimary = {
    ...createInitialState(now - 2_000),
    cash: fromNumber(100),
    lastSavedTimestamp: now - 2_000,
    highestTimestampSeen: now - 2_000,
  };
  const newerBackup = {
    ...createInitialState(now - 1_000),
    cash: fromNumber(250),
    management: { ...createInitialState(now - 1_000).management, autoProduceEnabled: true },
    lastSavedTimestamp: now - 1_000,
    highestTimestampSeen: now - 1_000,
  };
  // Seed both snapshots directly so saveGameToStorage cannot overwrite the fixture
  // timestamps while preparing the interrupted write scenario.
  storage.setItem(PRIMARY_SAVE_KEY, encodeEnvelope(oldPrimary));
  storage.setItem(BACKUP_SAVE_KEY, encodeEnvelope(newerBackup));

  const failPrimaryWrite: StorageLike = {
    getItem: (key) => storage.getItem(key),
    setItem: (key, value) => {
      if (key === PRIMARY_SAVE_KEY) throw new Error('Simulated interrupted primary write');
      storage.setItem(key, value);
    },
    removeItem: (key) => storage.removeItem(key),
  };
  const failed = saveGameToStorage({
    ...newerBackup,
    cash: fromNumber(500),
  }, failPrimaryWrite);
  assert.equal(failed.ok, false);

  const recovered = loadGameFromStorage(storage);
  assert.equal(recovered.recoveredFromBackup, true);
  assert.ok(recovered.state);
  assert.equal(eq(recovered.state.cash, fromNumber(250)), true);
  assert.equal(recovered.state.management.autoProduceEnabled, true);
});

test('Save Manager clears backup and corrupt history without deleting the new primary save', () => {
  const storage = makeMemoryStorage();
  const fresh = createInitialState(5_000);

  storage.setItem(PRIMARY_SAVE_KEY, encodeEnvelope(fresh));
  storage.setItem(BACKUP_SAVE_KEY, encodeEnvelope({ ...fresh, cash: fromNumber(99) }));
  storage.setItem(CORRUPT_PRIMARY_SAVE_KEY, 'corrupt-primary');
  storage.setItem(CORRUPT_BACKUP_SAVE_KEY, 'corrupt-backup');

  assert.equal(clearSaveHistory(storage), true);
  assert.ok(storage.getItem(PRIMARY_SAVE_KEY));
  assert.equal(storage.getItem(BACKUP_SAVE_KEY), null);
  assert.equal(storage.getItem(CORRUPT_PRIMARY_SAVE_KEY), null);
  assert.equal(storage.getItem(CORRUPT_BACKUP_SAVE_KEY), null);
  assert.equal(storage.getItem(CORRUPT_SAVE_ARCHIVE_KEY), null);

  clearSaveStorage(storage);
  assert.equal(storage.getItem(PRIMARY_SAVE_KEY), null);
});

test('Save Manager handles save/load, checksum corruption recovery, v1 migration, and export/import', () => {
  const storage = makeMemoryStorage();
  let state = createInitialState(5000);
  state = {
    ...state,
    cash: fromString('9.87e85'),
    lifetimeEarned: fromString('1.23e105'),
    businesses: { restaurant: { owned: 4, level: 3, branches: 2 } },
    playerProfile: { ...state.playerProfile!, displayName: 'Sovereign Founder' },
    management: { ...state.management, autoProduceEnabled: true },
    organization: {
      ...state.organization!,
      governance: { ...state.organization!.governance, riskAppetite: 'aggressive' },
    },
  };

  const saved = saveGameToStorage(state, storage);
  assert.equal(saved.ok, true);

  // Save a second time so backup exists
  const state2 = { ...state, cash: fromString('1.11e90') };
  saveGameToStorage(state2, storage);

  const loaded = loadGameFromStorage(storage);
  assert.equal(loaded.corrupted, false);
  assert.ok(loaded.state);
  assert.equal(formatBN(loaded.state.cash, 'scientific'), '1.11e90');
  assert.equal(loaded.state.playerProfile?.displayName, 'Sovereign Founder');
  assert.equal(loaded.state.management.autoProduceEnabled, true, 'Auto Produce preference must survive save/load');
  assert.equal(loaded.state.organization?.governance.riskAppetite, 'aggressive');

  // Corrupt primary save -> should recover from backup cleanly
  storage.setItem(PRIMARY_SAVE_KEY, '{"version":2,"checksum":"deadbeef","data":{}}');
  const recovered = loadGameFromStorage(storage);
  assert.equal(recovered.recoveredFromBackup, true);
  assert.ok(recovered.state);
  assert.equal(formatBN(recovered.state.cash, 'scientific'), '9.87e85');
  assert.equal(recovered.state.playerProfile?.displayName, 'Sovereign Founder');
  assert.equal(recovered.state.organization?.governance.riskAppetite, 'aggressive');

  // Verify v1 legacy numeric migration
  const v1Save = {
    cash: 25000,
    lifetimeEarned: 50000,
    businesses: { restaurant: 3 },
  };
  const migrated = deserializeAndMigrateState(v1Save);
  assert.ok(migrated);
  assert.equal(eq(migrated.cash, fromNumber(25000)), true);
  assert.equal(migrated.businesses.restaurant.owned, 3);
  assert.equal(migrated.businesses.restaurant.level, 1);
  assert.equal(migrated.playerProfile?.displayName, 'Founder');
  assert.equal(migrated.organization?.appointments.length, 0);

  // Verify export/import round-trip
  const code = exportBackupCode(state);
  const imported = importBackupCode(code);
  assert.ok(imported);
  assert.equal(formatBN(imported.lifetimeEarned, 'scientific'), '1.23e105');

  // Verify checksum changes when tampered
  const envStr = encodeEnvelope(state);
  const parsed = JSON.parse(envStr);
  assert.equal(parsed.checksum, computeChecksum(JSON.stringify(parsed.data)));
});

test('Prestige & Ascension validates thresholds, requires confirmation, preserves permanent data, and logs history', () => {
  let state = createInitialState(1000);
  // Not eligible at start
  const unconfirmedFail = performAscension(state, false);
  assert.equal(unconfirmedFail.ok, false);

  state = {
    ...state,
    lifetimeEarned: pow10(25),
    runEarned: pow10(25),
    achievements: ['ach_first_click'],
    claimedMilestones: ['ms_million'],
    businesses: {
      restaurant: { owned: 5, level: 2, branches: 1 },
      convenience_store: { owned: 5, level: 2, branches: 1 },
      food_factory: { owned: 5, level: 2, branches: 1 },
    },
  };

  const preview = calculatePrestigePreview(state, computeEconomy(state));
  assert.equal(preview.eligible, true);
  assert.equal(gt(preview.earned.legacyPoints, ZERO), true);
  assert.equal(gt(preview.earned.cosmicTokens, ZERO), true);

  // Unconfirmed must fail
  assert.equal(performAscension(state, false).ok, false);

  // Confirmed executes clean reset while keeping permanent progress
  const asc = performAscension(state, true, 99999);
  assert.equal(asc.ok, true);
  assert.equal(eq(asc.state.cash, ZERO), true);
  assert.equal(Object.keys(asc.state.businesses).length, 0);
  assert.equal(asc.state.prestigeCount, 1);
  assert.equal(asc.state.prestigeHistory.length, 1);
  assert.equal(asc.state.achievements.includes('ach_first_click'), true);
  assert.equal(asc.state.claimedMilestones.includes('ms_million'), true);
  assert.ok(computeEconomy(asc.state).prestigeRevenueMult > 1);
});

test('Expansion purchases and tick advancement update state cleanly', () => {
  let state = createInitialState(1000);
  state = {
    ...state,
    cash: fromNumber(100000),
    businesses: {
      restaurant: { owned: 10, level: 3, branches: 1 },
      coffee_shop: { owned: 10, level: 2, branches: 1 },
      fast_food_chain: { owned: 10, level: 2, branches: 1 },
    },
  };
  const ex = buyExpansion(state, 'exp_regional_hq');
  assert.equal(ex.ok, true, ex.message);
  const before = ex.state.cash;
  const after = advanceTick(ex.state, 1);
  assert.equal(gt(after.cash, before), true);
});

test('Dynamic Omega Horizon milestones scale O(1) beyond index 50 and past IEEE-754 float limits', () => {
  const next1 = getNextWealthMilestone(pow10(200));
  assert.equal(next1.id, 'ms_omega_1');
  assert.equal(eq(next1.target, pow10(230)), true);

  const next2 = getNextWealthMilestone(pow10(235));
  assert.equal(next2.id, 'ms_omega_2');
  assert.equal(eq(next2.target, pow10(260)), true);

  const resolved = resolveMilestoneById('ms_omega_3');
  assert.ok(resolved);
  assert.equal(eq(resolved.target, pow10(290)), true);

  // Jump past old 50-milestone cap (index 75 => 10^(200 + 75*30) = 10^2450)
  let state = createInitialState(1000);
  state = {
    ...state,
    lifetimeEarned: pow10(2450),
    businesses: { restaurant: { owned: 1, level: 1, branches: 1 } },
  };
  const synced75 = syncMilestonesAndAchievements(state);
  assert.equal(synced75.state.highestDynamicMilestoneIndex, 75);
  assert.equal(getNextWealthMilestone(synced75.state.lifetimeEarned).id, 'ms_omega_76');
  const econ75 = computeEconomy(synced75.state);
  assert.equal(isValidBN(econ75.revenuePerSec), true);
  assert.equal(gt(econ75.revenuePerSec, pow10(25)), true);

  // Jump to index 900 (2.5^900 overflows JS number, must stay valid in BigNum!)
  const synced900 = syncMilestonesAndAchievements({
    ...synced75.state,
    lifetimeEarned: pow10(200 + 900 * 30),
  });
  assert.equal(synced900.state.highestDynamicMilestoneIndex, 900);
  const econ900 = computeEconomy(synced900.state);
  assert.equal(isValidBN(econ900.revenuePerSec), true);
  assert.equal(econ900.revenuePerSec.e > 350, true);
});

test('Offline progression respects maxOfflineHours, silent award path, and applies consistent signed operating losses', () => {
  let state = createInitialState(10_000);
  state = updateSettings(state, { maxOfflineHours: 4, showOfflineReport: false });
  assert.equal(state.settings.maxOfflineHours, 4);
  state = {
    ...state,
    cash: fromNumber(500),
    businesses: { restaurant: { owned: 5, level: 2, branches: 1 } },
    lastSavedTimestamp: 10_000,
    highestTimestampSeen: 10_000,
  };

  // 10 hours elapsed -> clamped to 4 hours (14400s)
  const tenHoursLater = 10_000 + 10 * 3600 * 1000;
  const report = calculateOfflineProgress(state, tenHoursLater);
  assert.ok(report);
  assert.equal(report.capped, true);
  assert.equal(report.durationSeconds, 4 * 3600);
  assert.equal(report.isLoss, false);
  assert.equal(gt(report.totalEarned, ZERO), true);

  // Silent credit (showOfflineReport=false) still awards cash & updates timestamp atomically
  const claimed = claimOfflineProgress(state, report, tenHoursLater);
  assert.equal(gt(claimed.cash, state.cash), true);
  assert.equal(calculateOfflineProgress(claimed, tenHoursLater), null);

  // Over-staffed + excessive marketing with empty retail causes negative cash flow offline too (floored at $0)
  const lossState = {
    ...createInitialState(10_000),
    cash: fromNumber(1000),
    businesses: { restaurant: { owned: 100, level: 1, branches: 1 } },
    management: {
      ...createInitialState(10_000).management,
      staffingLevel: 'executive' as const,
      marketingTier: 'global' as const,
    },
    lastSavedTimestamp: 10_000,
    highestTimestampSeen: 10_000,
  };
  const lossEcon = computeEconomy(lossState);
  assert.equal(lossEcon.finance.isOperatingLoss, true);
  const lossOffline = calculateOfflineProgress(lossState, 10_000 + 600_000);
  assert.ok(lossOffline);
  assert.equal(lossOffline.isLoss, true);
  assert.equal(lt(lossOffline.totalEarned, ZERO), true);
  const afterLoss = claimOfflineProgress(lossState, lossOffline, 10_000 + 600_000);
  assert.equal(lt(afterLoss.cash, lossState.cash), true);
  // Liquid cash must never go below $0 (no debt in Phase 2.1)
  assert.equal(gte(afterLoss.cash, ZERO), true);
});

test('Terminology distinguishes operational units, distinct companies, and companies at level+', () => {
  let state = createInitialState(1000);
  state = {
    ...state,
    businesses: {
      restaurant: { owned: 10, level: 5, branches: 1 },
      coffee_shop: { owned: 4, level: 2, branches: 1 },
    },
  };
  const ctx = {
    state,
    totalAssets: fromNumber(1000),
    netIncomePerSec: fromNumber(10),
    sectorUnlocked: computeEconomy(state).sectors
      ? (Object.fromEntries(
          Object.entries(computeEconomy(state).sectors).map(([k, v]) => [k, v.unlocked])
        ) as Record<keyof ReturnType<typeof computeEconomy>['sectors'], boolean>)
      : ({} as Record<keyof ReturnType<typeof computeEconomy>['sectors'], boolean>),
  };

  const unitsEval = evaluateRequirement(
    { type: 'business_owned', targetId: 'restaurant', value: 10 },
    ctx
  );
  assert.equal(unitsEval.met, true);
  assert.equal(unitsEval.actualFormatted, '10 units');

  const distinctEval = evaluateRequirement(
    { type: 'sector_owned_count', targetId: 'food', value: 2 },
    ctx
  );
  assert.equal(distinctEval.met, true);
  assert.equal(distinctEval.actualFormatted, '2');

  const atLvlEval = evaluateRequirement(
    { type: 'company_count_at_level', targetId: '5', value: 2 },
    ctx
  );
  assert.equal(atLvlEval.met, false);
  assert.equal(atLvlEval.actualFormatted, '1');
});

test('Supply chain flows deterministically: production -> warehouse -> logistics -> retail -> sales', () => {
  let state = createInitialState(1000);
  state = {
    ...state,
    cash: fromNumber(1_000_000),
    businesses: {
      food_factory: { owned: 2, level: 2, branches: 1 },
      warehouse: { owned: 1, level: 1, branches: 1 },
      delivery_company: { owned: 2, level: 1, branches: 1 },
      supermarket: { owned: 2, level: 1, branches: 1 },
    },
  };

  // Empty stored inventory still forecasts the next second's production, transport and sales.
  const initialEcon = computeEconomy(state);
  assert.equal(initialEcon.supplyChains.food_staples.active, true);
  assert.equal(eq(state.supplyChain.food_staples.retailInventory, ZERO), true);
  assert.equal(gt(initialEcon.supplyChains.food_staples.salesVolumePerSec, ZERO), true);
  assert.equal(gt(initialEcon.supplyChains.food_staples.cogsPerSec, ZERO), true);

  // Order a procurement batch -> deducts cash and fills warehouse
  const cashBeforeOrder = state.cash;
  const orderRes = orderProcurementBatch(state, 'food_staples');
  assert.equal(orderRes.ok, true, orderRes.message);
  state = orderRes.state;
  assert.equal(lt(state.cash, cashBeforeOrder), true);
  assert.equal(gt(state.supplyChain.food_staples.warehouseInventory, ZERO), true);

  // Advance simulation ticks -> logistics moves stock from warehouse to retail, then sales occur
  for (let i = 0; i < 6; i += 1) {
    state = advanceTick(state, 1);
  }
  const afterEcon = computeEconomy(state);
  const food = afterEcon.supplyChains.food_staples;
  assert.equal(gt(state.supplyChain.food_staples.cumulativeProduced, ZERO), true);
  assert.equal(gt(state.supplyChain.food_staples.cumulativeSold, ZERO), true);
  assert.equal(gt(food.retailInventory, ZERO), true);
  assert.equal(gt(food.salesVolumePerSec, ZERO), true);
  assert.equal(eq(sub(food.revenuePerSec, food.cogsPerSec), food.grossProfitPerSec), true);
});



test('Auto Produce restocks low-inventory retail chains without double-counting factory output', () => {
  const initial = {
    ...createInitialState(1000),
    cash: fromNumber(1_000_000),
    businesses: {
      supermarket: { owned: 2, level: 1, branches: 1 },
    },
  };

  const withoutAutomation = advanceTick(initial, 1);
  const enabled = setAutoProduceEnabled(initial, true);
  assert.equal(enabled.ok, true);
  const withAutomation = advanceTick(enabled.state, 1);

  assert.equal(withAutomation.management.autoProduceEnabled, true);
  assert.equal(lt(withAutomation.cash, withoutAutomation.cash), true);
  assert.equal(gt(withAutomation.management.totalInvestedCapital, ZERO), true);
  assert.equal(eq(withAutomation.supplyChain.food_staples.cumulativeProduced, ZERO), true);
  assert.equal(gt(withAutomation.supplyChain.food_staples.cumulativeSold, ZERO), true);
});

test('Auto Produce applies the same prepaid restock accounting during offline simulation', () => {
  const initial = setAutoProduceEnabled({
    ...createInitialState(1000),
    cash: fromNumber(1_000_000),
    businesses: {
      supermarket: { owned: 2, level: 1, branches: 1 },
    },
    lastSavedTimestamp: 1000,
    highestTimestampSeen: 1000,
  }, true).state;

  const report = calculateOfflineProgress(initial, 16_000);
  assert.ok(report);
  assert.equal(gt(report.nextManagement?.totalInvestedCapital ?? ZERO, ZERO), true);
  assert.equal(eq(report.nextSupplyChain.food_staples.cumulativeProduced, ZERO), true);

  const claimed = claimOfflineProgress(initial, report, 16_000);
  assert.equal(claimed.management.autoProduceEnabled, true);
  assert.equal(gt(claimed.management.totalInvestedCapital, ZERO), true);
});

test('Corporate management levers and sector holding mergers enforce requirements and affect real financials', () => {
  let state = createInitialState(1000);
  state = {
    ...state,
    cash: fromNumber(10_000_000),
    businesses: {
      restaurant: { owned: 10, level: 2, branches: 1 },
      coffee_shop: { owned: 5, level: 2, branches: 1 },
      convenience_store: { owned: 5, level: 2, branches: 1 },
      supermarket: { owned: 5, level: 2, branches: 1 },
      food_factory: { owned: 5, level: 2, branches: 1 },
    },
  };

  const spotEcon = computeEconomy(state);
  const procRes = setProcurementTier(state, 'contract');
  assert.equal(procRes.ok, true, procRes.message);
  const contractEcon = computeEconomy(procRes.state);
  assert.equal(
    lt(contractEcon.supplyChains.food_staples.unitProductionCost, spotEcon.supplyChains.food_staples.unitProductionCost),
    true
  );

  // Workforce & marketing levers adjust real payroll and marketing spend
  state = setStaffingLevel(procRes.state, 'executive').state;
  state = setMarketingTier(state, 'global').state;
  const heavyEcon = computeEconomy(state);
  assert.equal(gt(heavyEcon.finance.totalPayrollPerSec, spotEcon.finance.totalPayrollPerSec), true);
  assert.equal(gt(heavyEcon.finance.totalMarketingCostPerSec, ZERO), true);
  assert.equal(
    heavyEcon.supplyChains.food_staples.customerDemandPerSec.m > 0 &&
      gt(
        heavyEcon.supplyChains.food_staples.customerDemandPerSec,
        spotEcon.supplyChains.food_staples.customerDemandPerSec
      ),
    true
  );

  // Sector merger requires 2+ distinct companies and boosts sector revenue / reduces expenses
  const failMerge = mergeSectorIntoHolding(state, 'tech');
  assert.equal(failMerge.ok, false);

  const mergerCost = getHoldingMergerCost('food', 0);
  const beforeMergeEcon = computeEconomy(state);
  const okMerge = mergeSectorIntoHolding(state, 'food');
  assert.equal(okMerge.ok, true, okMerge.message);
  assert.equal(eq(okMerge.state.cash, sub(state.cash, mergerCost)), true);
  const afterMergeEcon = computeEconomy(okMerge.state);
  assert.equal(afterMergeEcon.sectors.food.isMerged, true);
  assert.equal(gt(afterMergeEcon.sectors.food.revenuePerSec, beforeMergeEcon.sectors.food.revenuePerSec), true);
});

test('Save Manager migrates legacy v2/v3/v4/v5/v6 saves into current schema without losing financial history', () => {
  assert.equal(SAVE_SCHEMA_VERSION, 31);
  const v2Legacy = {
    schemaVersion: 2,
    cash: { m: 5, e: 6 },
    lifetimeEarned: { m: 2, e: 7 },
    runEarned: { m: 2, e: 7 },
    totalClicks: 120,
    totalPlaySeconds: 360,
    businesses: { restaurant: { owned: 12, level: 3, branches: 2 } },
    upgrades: ['click_polished_ledger'],
    expansions: [],
    achievements: ['ach_first_click'],
    claimedMilestones: ['ms_million'],
    prestigeCount: 0,
    prestige: {
      legacyPoints: { m: 0, e: 0 },
      cosmicTokens: { m: 0, e: 0 },
      infinityShards: { m: 0, e: 0 },
      transcendenceEnergy: { m: 0, e: 0 },
    },
    prestigeHistory: [],
    settings: { showOfflineReport: true, maxOfflineHours: 24 },
  };
  const migrated = deserializeAndMigrateState(v2Legacy);
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.ok(migrated.research);
  assert.equal(migrated.research.facilities.basicLab, 0);
  assert.equal(formatBN(migrated.cash, 'standard'), '5.00M');
  assert.equal(migrated.businesses.restaurant.owned, 12);
  assert.equal(migrated.upgrades.includes('click_polished_ledger'), true);
  assert.equal(migrated.achievements.includes('ach_first_click'), true);
  assert.ok(migrated.supplyChain.food_staples);
  assert.ok(migrated.corporate);
  assert.equal(eq(migrated.corporate.debt.revolving_credit, ZERO), true);
  assert.equal(migrated.corporate.acquisitions.length, 0);
  assert.equal(eq(migrated.supplyChain.food_staples.warehousePaidUnits, ZERO), true);
  assert.equal(eq(migrated.supplyChain.food_staples.retailPaidUnits, ZERO), true);
  assert.equal(migrated.management.procurementTier, 'spot');
  assert.equal(migrated.settings.maxOfflineHours, 24);

  // Legacy claimedMilestones with ms_omega_5 migrates cleanly into O(1) highestDynamicMilestoneIndex
  const omegaLegacy = deserializeAndMigrateState({
    ...v2Legacy,
    claimedMilestones: ['ms_million', 'ms_omega_5'],
  });
  assert.ok(omegaLegacy);
  assert.equal(omegaLegacy.highestDynamicMilestoneIndex, 5);
});

test('Procurement has zero double-charge and partial-batch orders bill only received units', () => {
  // Use supermarket only (no factory) so every single unit sold came from procurement!
  let state = createInitialState(1000);
  const startCash = 100_000;
  state = {
    ...state,
    cash: fromNumber(startCash),
    businesses: {
      supermarket: { owned: 1, level: 1, branches: 1 },
    },
  };

  const preEcon = computeEconomy(state);
  const foodMeta = preEcon.supplyChains.food_staples;
  const whCap = toNumberClamped(foodMeta.warehouseCapacity);
  const unitProdCost = toNumberClamped(foodMeta.unitProductionCost);
  const unitLogCost = toNumberClamped(foodMeta.unitLogisticsCost);
  const unitSellPrice = toNumberClamped(foodMeta.unitSellingPrice);

  // Fill warehouse so only 40 units of space remain (less than 120-unit full batch!)
  const partialFree = 40;
  state = {
    ...state,
    supplyChain: {
      ...state.supplyChain,
      food_staples: {
        ...state.supplyChain.food_staples,
        warehouseInventory: fromNumber(whCap - partialFree),
        warehousePaidUnits: fromNumber(whCap - partialFree),
      },
    },
  };

  const partialEcon = computeEconomy(state);
  assert.equal(partialEcon.supplyChains.food_staples.procurementOrderUnits, partialFree);
  const expectedPartialCost = unitProdCost * partialFree;
  const actualPartialCost = toNumberClamped(
    partialEcon.supplyChains.food_staples.procurementBatchCost
  );
  assert.ok(
    Math.abs(actualPartialCost - expectedPartialCost) < 1e-3,
    `Expected partial cost ${expectedPartialCost}, got ${actualPartialCost}`
  );

  const buyRes = orderProcurementBatch(state, 'food_staples');
  assert.equal(buyRes.ok, true, buyRes.message);
  assert.equal(
    Math.abs(toNumberClamped(sub(state.cash, buyRes.state.cash)) - expectedPartialCost) < 1e-3,
    true
  );

  // Verify warehouse full rejects further orders
  const fullBuy = orderProcurementBatch(buyRes.state, 'food_staples');
  assert.equal(fullBuy.ok, false);

  // Now isolate a fresh 50-unit procured batch and verify ZERO double-charge across full buy -> ship -> sell
  let cleanState: GameState = {
    ...createInitialState(1000),
    cash: fromNumber(50_000),
    businesses: { supermarket: { owned: 1, level: 1, branches: 1 } },
  };
  const preBuyCash = toNumberClamped(cleanState.cash);
  const cleanOrder = orderProcurementBatch(cleanState, 'food_staples');
  assert.equal(cleanOrder.ok, true);
  const orderedUnits = computeEconomy(cleanState).supplyChains.food_staples.procurementOrderUnits;
  cleanState = cleanOrder.state;
  assert.equal(
    Math.abs(toNumberClamped(cleanState.supplyChain.food_staples.warehousePaidUnits) - orderedUnits) < 1e-6,
    true
  );

  // Drain all procured units through logistics & sales via advanceSupplyChains directly
  let totalRev = 0;
  let totalCashCogs = 0;
  let totalAcctCogs = 0;
  let totalDist = 0;
  let totalSold = 0;
  for (let i = 0; i < 60; i += 1) {
    const step = advanceSupplyChains(cleanState, 1, 1);
    cleanState = { ...cleanState, supplyChain: step.nextSupplyChain };
    totalRev += toNumberClamped(step.revenueDelta);
    totalCashCogs += toNumberClamped(step.cashCogsDelta);
    totalAcctCogs += toNumberClamped(step.accountingCogsDelta);
    totalDist += toNumberClamped(step.distributionCostDelta);
    totalSold += toNumberClamped(step.soldDelta);
  }

  assert.equal(totalSold > 0, true);
  // ZERO cash COGS on sale for already-paid procured inventory!
  assert.ok(totalCashCogs < 1e-6, `Expected 0 cash COGS on procured stock, got ${totalCashCogs}`);
  // Accounting COGS still strictly reflects full cost of goods sold
  assert.ok(Math.abs(totalAcctCogs - totalSold * unitProdCost) < 1e-2);
  // Exact accounting identity: net cash change == Gross Profit - Logistics Cost
  const totalCashAfter =
    toNumberClamped(cleanState.cash) + totalRev - totalCashCogs - totalDist;
  const boughtValue = totalSold * unitProdCost;
  const remainingUnSoldCost = (orderedUnits - totalSold) * unitProdCost;
  const realizedNetCash = totalCashAfter - preBuyCash + remainingUnSoldCost;
  const expectedNet = totalSold * (unitSellPrice - unitProdCost) - totalDist;
  assert.ok(
    Math.abs(realizedNetCash - expectedNet) < 0.05,
    `Accounting mismatch: realized ${realizedNetCash} vs expected ${expectedNet}`
  );
  assert.ok(boughtValue > 0);
});

test('1-hour online simulation and 1-hour offline simulation produce identical economy & inventory conservation', () => {
  const t0 = 1_000_000;
  // Pre-claim milestones/achievements within the 1h revenue band so multipliers stay constant across both runs
  const seed: GameState = {
    ...createInitialState(t0),
    cash: fromNumber(500_000),
    lifetimeEarned: fromNumber(1e12),
    runEarned: fromNumber(1e12),
    claimedMilestones: WEALTH_MILESTONES.filter((m) => m.target.e <= 12).map((m) => m.id),
    // Freeze all Achievement rewards across both paths; this test isolates economic parity,
    // not the timing of newly-added cross-system achievement unlocks.
    achievements: ACHIEVEMENTS.filter((a) =>
      a.category === 'workforce' || [
        'ach_three_sectors',
        'ach_millionaire',
        'ach_trillionaire',
        'ach_first_research',
        'ach_research_portfolio',
        'ach_first_supply_chain',
        'ach_supply_network',
        'ach_public_service_foundation',
        'ach_public_service_network',
        'ach_executive_bench',
        'ach_institutional_leadership',
        'ach_public_market_entry',
        'ach_market_participant',
        'ach_cross_border_operator',
        'ach_global_settlements',
      ].includes(a.id)
    ).map((a) => a.id),
    businesses: {
      food_factory: { owned: 1, level: 1, branches: 1 },
      warehouse: { owned: 1, level: 1, branches: 1 },
      delivery_company: { owned: 1, level: 1, branches: 1 },
      supermarket: { owned: 2, level: 1, branches: 1 },
    },
    lastSavedTimestamp: t0,
    highestTimestampSeen: t0,
  };

  // Run 1 hour (3,600s) online tick-by-tick
  let online = seed;
  for (let s = 0; s < 3600; s += 1) {
    online = advanceTick(online, 1);
  }

  // Run 1 hour (3,600s) offline deterministically
  const offlineReport = calculateOfflineProgress(seed, t0 + 3600 * 1000);
  assert.ok(offlineReport);
  assert.equal(offlineReport.durationSeconds, 3600);
  const offline = claimOfflineProgress(seed, offlineReport, t0 + 3600 * 1000);

  // Verify tight parity on cash, inventory, produced, and sold quantities
  const cashOnline = toNumberClamped(online.cash);
  const cashOffline = toNumberClamped(offline.cash);
  const cashRelDiff = Math.abs(cashOnline - cashOffline) / Math.max(1, cashOnline);
  assert.ok(
    cashRelDiff < 1e-4,
    `Cash mismatch online=${cashOnline} vs offline=${cashOffline} (rel=${cashRelDiff})`
  );

  const onlineFood = online.supplyChain.food_staples;
  const offlineFood = offline.supplyChain.food_staples;
  assert.ok(
    Math.abs(
      toNumberClamped(subFloorZero(onlineFood.cumulativeProduced, offlineFood.cumulativeProduced))
    ) < 1e-3
  );
  assert.ok(
    Math.abs(
      toNumberClamped(subFloorZero(onlineFood.cumulativeSold, offlineFood.cumulativeSold))
    ) < 1e-3
  );
  assert.ok(
    Math.abs(
      toNumberClamped(subFloorZero(onlineFood.retailInventory, offlineFood.retailInventory))
    ) < 1e-3
  );

  // Conservation invariant: NO producer + 50 initial retail units => NEVER sells > 50 units over 24h offline!
  const scarceState = {
    ...createInitialState(t0),
    cash: fromNumber(10_000),
    businesses: { supermarket: { owned: 2, level: 1, branches: 1 } },
    supplyChain: {
      ...createInitialState(t0).supplyChain,
      food_staples: {
        warehouseInventory: ZERO,
        retailInventory: fromNumber(50),
        warehousePaidUnits: ZERO,
        retailPaidUnits: fromNumber(50),
        warehousePrepaidCostBasis: ZERO,
        warehouseUnpaidCostBasis: ZERO,
        retailPrepaidCostBasis: fromNumber(400),
        retailUnpaidCostBasis: ZERO,
        cumulativeProduced: ZERO,
        cumulativeSold: ZERO,
      },
    },
    lastSavedTimestamp: t0,
    highestTimestampSeen: t0,
  };
  const scarceOffline = calculateOfflineProgress(scarceState, t0 + 24 * 3600 * 1000);
  assert.ok(scarceOffline);
  assert.ok(
    toNumberClamped(scarceOffline.unitsSold) <= 50 + 1e-6,
    `Sold ${toNumberClamped(scarceOffline.unitsSold)} units exceeding 50 available!`
  );
  assert.equal(eq(scarceOffline.unitsProduced, ZERO), true);
  assert.equal(eq(scarceOffline.nextSupplyChain.food_staples.retailInventory, ZERO), true);
  // Sanity: suppress unused mulScalar warning check
  assert.equal(gt(mulScalar(fromNumber(1), 2), ZERO), true);
});

test('Phase 3 Treasury investments preserve Total Wealth and Net Equity while paying deterministic yield', () => {
  let state = createInitialState(1000);
  state = {
    ...state,
    cash: fromNumber(10_000),
    businesses: { restaurant: { owned: 5, level: 2, branches: 1 } },
  };
  const before = computeEconomy(state);
  const buy = buyInvestment(state, 'treasury_bills', 4); // 4 × $500 = $2,000
  assert.equal(buy.ok, true, buy.message);
  const afterBuy = computeEconomy(buy.state);

  // Buying at par converts Cash -> Investment Assets with ZERO phantom wealth/equity change!
  assert.ok(
    Math.abs(toNumberClamped(sub(afterBuy.totalWealth, before.totalWealth))) < 1e-4
  );
  assert.ok(
    Math.abs(toNumberClamped(sub(afterBuy.finance.netEquity, before.finance.netEquity))) < 1e-4
  );
  assert.equal(gt(afterBuy.finance.investmentIncomePerSec, ZERO), true);

  // Yield increases cash online & offline consistently
  const afterTick = advanceTick(buy.state, 1);
  assert.equal(gt(afterTick.cash, buy.state.cash), true);

  // Selling all converts back to Cash cleanly
  const sold = sellInvestment(buy.state, 'treasury_bills', true);
  assert.equal(sold.ok, true);
  assert.equal(eq(sold.state.cash, state.cash), true);
  assert.equal(eq(computeEconomy(sold.state).finance.totalInvestmentsValue, ZERO), true);
});

test('Phase 3 Corporate Financing preserves Net Equity on borrow/repay, adjusts Credit Rating, and charges real interest', () => {
  const t0 = 5_000_000;
  let state: GameState = {
    ...createInitialState(t0),
    cash: fromNumber(50_000),
    businesses: {
      restaurant: { owned: 10, level: 2, branches: 1 },
      convenience_store: { owned: 10, level: 2, branches: 1 },
      food_factory: { owned: 10, level: 2, branches: 1 },
      delivery_company: { owned: 10, level: 2, branches: 1 },
      residential_property: { owned: 10, level: 2, branches: 1 },
    },
    lastSavedTimestamp: t0,
    highestTimestampSeen: t0,
  };
  const baseEcon = computeEconomy(state);
  assert.equal(baseEcon.finance.creditRating, 'AAA');
  assert.equal(eq(baseEcon.finance.interestExpensePerSec, ZERO), true);

  // Borrow heavily from Sovereign Bond (up to 60% of assets) -> rating drops & interest rises
  const draw1 = borrowFromFacility(state, 'sovereign_bond', baseEcon.finance.creditLimit);
  assert.equal(draw1.ok, true, draw1.message);
  const debtEcon = computeEconomy(draw1.state);

  // Borrowing adds Cash AND Debt equally -> Net Equity strictly invariant!
  assert.ok(
    Math.abs(toNumberClamped(sub(debtEcon.finance.netEquity, baseEcon.finance.netEquity))) /
      Math.max(1, toNumberClamped(baseEcon.finance.netEquity)) <
      1e-5
  );
  assert.equal(gt(debtEcon.finance.totalDebt, ZERO), true);
  assert.equal(gt(debtEcon.finance.interestExpensePerSec, ZERO), true);
  assert.notEqual(debtEcon.finance.creditRating, 'AAA');

  // Interest expense reduces netIncomePerSec cleanly
  assert.equal(lt(debtEcon.netIncomePerSec, baseEcon.netIncomePerSec), true);

  // Full repay returns rating to AAA and zero interest
  const repaid = repayToFacility(draw1.state, 'sovereign_bond', true);
  assert.equal(repaid.ok, true, repaid.message);
  const repaidEcon = computeEconomy(repaid.state);
  assert.equal(eq(repaidEcon.finance.totalDebt, ZERO), true);
  assert.equal(repaidEcon.finance.creditRating, 'AAA');
  assert.equal(eq(repaidEcon.finance.interestExpensePerSec, ZERO), true);
});

test('Phase 3 Rival Acquisitions and Cross-Sector Mergers enforce prerequisites and stack global bonuses', () => {
  let state: GameState = {
    ...createInitialState(1000),
    cash: fromNumber(100_000_000),
    businesses: {
      restaurant: { owned: 5, level: 2, branches: 1 },
      coffee_shop: { owned: 5, level: 2, branches: 1 },
      convenience_store: { owned: 5, level: 2, branches: 1 },
      food_factory: { owned: 5, level: 2, branches: 1 },
      delivery_company: { owned: 5, level: 2, branches: 1 },
    },
  };

  // Merger blocked before prerequisite acquisitions and sector consolidation
  const earlyMerger = executeCorporateMerger(state, 'merger_consumer_supply');
  assert.equal(earlyMerger.ok, false);

  const preEcon = computeEconomy(state);
  const acq1 = acquireCompany(state, 'acq_metro_grocers');
  assert.equal(acq1.ok, true, acq1.message);
  const acq2 = acquireCompany(acq1.state, 'acq_pacific_freight');
  assert.equal(acq2.ok, true, acq2.message);
  state = acq2.state;

  // Duplicate acquisition blocked
  assert.equal(acquireCompany(state, 'acq_metro_grocers').ok, false);

  // Consolidate food sector into holding subsidiary
  const secMerge = mergeSectorIntoHolding(state, 'food');
  assert.equal(secMerge.ok, true, secMerge.message);
  state = secMerge.state;

  // Now cross-sector corporate merger succeeds!
  const beforeMega = computeEconomy(state);
  const mega = executeCorporateMerger(state, 'merger_consumer_supply');
  assert.equal(mega.ok, true, mega.message);
  const afterMega = computeEconomy(mega.state);

  assert.equal(afterMega.finance.acquisitionsOwned, 2);
  assert.equal(afterMega.finance.mergersCompleted, 1);
  assert.equal(gt(afterMega.totalAssets, preEcon.totalAssets), true);
  assert.equal(gt(afterMega.revenuePerSec, beforeMega.revenuePerSec), true);
  assert.equal(gt(afterMega.netIncomePerSec, beforeMega.netIncomePerSec), true);
  assert.ok(afterMega.globalExpenseMult < beforeMega.globalExpenseMult);
  assert.ok(afterMega.finance.operatingMarginPct > beforeMega.finance.operatingMarginPct);
});

test('Phase 3.1 EV is strictly invariant on Treasury allocation and Corporate Valuation includes acquisitions', () => {
  let state: GameState = {
    ...createInitialState(1000),
    cash: fromNumber(100_000),
    businesses: {
      restaurant: { owned: 5, level: 2, branches: 1 },
      coffee_shop: { owned: 5, level: 2, branches: 1 },
      convenience_store: { owned: 2, level: 2, branches: 1 },
    },
  };
  const before = computeEconomy(state);
  const bought = buyInvestment(state, 'treasury_bills', 10); // $5,000 -> Treasury Bills
  assert.equal(bought.ok, true, bought.message);
  const afterBuy = computeEconomy(bought.state);

  // Buying Treasury leaves Total Wealth, Net Equity, AND Enterprise Value strictly invariant
  assert.ok(Math.abs(toNumberClamped(sub(afterBuy.totalWealth, before.totalWealth))) < 1e-4);
  assert.ok(Math.abs(toNumberClamped(sub(afterBuy.finance.netEquity, before.finance.netEquity))) < 1e-4);
  assert.ok(Math.abs(toNumberClamped(sub(afterBuy.finance.enterpriseValue, before.finance.enterpriseValue))) < 1e-4);

  // Corporate Valuation matches EV formula basis (includes acquired rival assets)
  const acq = acquireCompany(bought.state, 'acq_metro_grocers');
  assert.equal(acq.ok, true, acq.message);
  const afterAcq = computeEconomy(acq.state);
  const expectedEv = sub(
    add(afterAcq.totalValuation, afterAcq.finance.totalDebt),
    add(acq.state.cash, afterAcq.finance.totalInvestmentsValue)
  );
  assert.ok(Math.abs(toNumberClamped(sub(afterAcq.finance.enterpriseValue, expectedEv))) < 1e-4);
  assert.equal(gt(afterAcq.totalValuation, afterBuy.totalValuation), true);
});

test('Phase 3.1 DRIP auto-reinvest compounds deterministically with 1h online/offline parity and 72h BigNum safety', () => {
  const t0 = 2_000_000;
  let base: GameState = {
    ...createInitialState(t0),
    cash: fromNumber(10_000),
    lastSavedTimestamp: t0,
    highestTimestampSeen: t0,
  };
  // Pure Treasury portfolio (zero businesses) isolates DRIP compounding exactly
  const buy = buyInvestment(base, 'treasury_bills', 4); // $2,000 at 0.05%/s
  assert.equal(buy.ok, true, buy.message);
  const dripOff = buy.state;
  const dripOn = toggleDividendReinvest(dripOff);

  assert.equal(dripOn.corporate.dividendReinvest, true);
  const offEcon = computeEconomy(dripOff);
  const onEcon = computeEconomy(dripOn);
  assert.equal(eq(offEcon.finance.reinvestedYieldPerSec, ZERO), true);
  assert.equal(eq(onEcon.finance.reinvestedYieldPerSec, onEcon.finance.investmentIncomePerSec), true);
  assert.equal(eq(onEcon.finance.cashFlowPerSec, ZERO), true);
  assert.equal(gt(onEcon.netIncomePerSec, ZERO), true);

  // Online 1s tick with DRIP OFF pays cash, principal unchanged
  const offAfter1 = advanceTick(dripOff, 1);
  assert.equal(gt(offAfter1.cash, dripOff.cash), true);
  assert.equal(eq(offAfter1.corporate.investments.treasury_bills, dripOff.corporate.investments.treasury_bills), true);

  // Online 1h (3,600 × 1s ticks) with DRIP ON keeps cash flat and compounds principal
  let online = dripOn;
  for (let s = 0; s < 3600; s += 1) {
    online = advanceTick(online, 1);
  }
  assert.equal(eq(online.cash, dripOn.cash), true);
  assert.equal(gt(online.corporate.investments.treasury_bills, dripOn.corporate.investments.treasury_bills), true);

  // Offline 1h report with DRIP ON matches online principal & cash tightly
  const offlineReport = calculateOfflineProgress(dripOn, t0 + 3600 * 1000);
  assert.ok(offlineReport);
  assert.ok(offlineReport.reinvestedDividends && gt(offlineReport.reinvestedDividends, ZERO));
  assert.equal(eq(offlineReport.totalEarned, ZERO), true);
  const offline = claimOfflineProgress(dripOn, offlineReport, t0 + 3600 * 1000);

  const onHeld = toNumberClamped(online.corporate.investments.treasury_bills);
  const offHeld = toNumberClamped(offline.corporate.investments.treasury_bills);
  const relDiff = Math.abs(onHeld - offHeld) / Math.max(1, onHeld);
  assert.ok(relDiff < 1e-4, `DRIP 1h mismatch online=${onHeld} vs offline=${offHeld} (rel=${relDiff})`);

  // Liquidation returns full compounded balance to cash cleanly
  const liquidated = sellInvestment(offline, 'treasury_bills', true);
  assert.equal(liquidated.ok, true);
  assert.ok(Math.abs(toNumberClamped(liquidated.state.cash) - (8000 + offHeld)) < 0.01);
  assert.equal(eq(liquidated.state.corporate.investments.treasury_bills, ZERO), true);

  // 72h offline compounding with max-rate Orbital Trust (0.25%/s) stays finite & valid in BigNum
  const orbitalSeed: GameState = {
    ...createInitialState(t0),
    settings: { ...createInitialState(t0).settings, maxOfflineHours: 72 },
    corporate: {
      ...createInitialState(t0).corporate,
      dividendReinvest: true,
      investments: {
        ...createInitialState(t0).corporate.investments,
        orbital_trust: pow10(9),
      },
    },
    lastSavedTimestamp: t0,
    highestTimestampSeen: t0,
  };
  const orbit72h = calculateOfflineProgress(orbitalSeed, t0 + 72 * 3600 * 1000);
  assert.ok(orbit72h);
  assert.ok(orbit72h.nextCorporate);
  assert.equal(isValidBN(orbit72h.nextCorporate.investments.orbital_trust), true);
  assert.equal(gt(orbit72h.nextCorporate.investments.orbital_trust, pow10(9)), true);
  assert.ok(orbit72h.nextCorporate.investments.orbital_trust.e < 20);
});

test('Phase 3.2 strict-AND prerequisites block blind buys, Day-1 levers, low-rating debt, and cross-sector skips', () => {
  // 1. Dependency graph passes cleanly across all catalogs (including Phase 3.2 corporate & lever reqs)
  const graph = validateDependencyGraph();
  assert.equal(graph.valid, true, JSON.stringify({ cycles: graph.cycles, invalidRefs: graph.invalidRefs }));

  // 2. Buying 1 restaurant does NOT unlock coffee_shop (requires 3 units + Lv 2)
  let s = createInitialState(1000);
  s = { ...s, cash: fromNumber(5_000_000), lifetimeEarned: fromNumber(100_000) };
  const buy1 = buyBusiness(s, 'restaurant', 1);
  assert.equal(buy1.ok, true, buy1.message);
  assert.equal(computeEconomy(buy1.state).businesses.coffee_shop.unlocked, false);
  assert.equal(buyBusiness(buy1.state, 'coffee_shop', 1).ok, false);

  // Bringing restaurant to 3 units + Lv 2 unlocks coffee_shop
  const buy2More = buyBusiness(buy1.state, 'restaurant', 2);
  assert.equal(buy2More.ok, true);
  assert.equal(computeEconomy(buy2More.state).businesses.coffee_shop.unlocked, false);
  const lvlUp = upgradeBusinessLevel(buy2More.state, 'restaurant');
  assert.equal(lvlUp.ok, true);
  assert.equal(computeEconomy(lvlUp.state).businesses.coffee_shop.unlocked, true);

  // 3. Retail sector requires food >= 2 distinct cos + food industry Lv 4 + lifetime >= $2,500
  assert.equal(computeEconomy(lvlUp.state).sectors.retail.unlocked, false);
  const buyCoffee = buyBusiness(lvlUp.state, 'coffee_shop', 1);
  assert.equal(buyCoffee.ok, true);
  assert.equal(computeEconomy(buyCoffee.state).sectors.retail.unlocked, false); // Ind Lv is 3 < 4
  const lvlCoffee = upgradeBusinessLevel(buyCoffee.state, 'coffee_shop');
  assert.equal(lvlCoffee.ok, true);
  assert.equal(computeEconomy(lvlCoffee.state).sectors.retail.unlocked, true);

  // 4. Day-1 operational levers & unprofitable/low-level holding merger are blocked
  const day1 = { ...createInitialState(1000), cash: fromNumber(100_000) };
  assert.equal(setProcurementTier(day1, 'contract').ok, false);
  assert.equal(setProcurementTier(day1, 'sovereign').ok, false);
  assert.equal(setStaffingLevel(day1, 'accelerated').ok, false);
  assert.equal(setStaffingLevel(day1, 'executive').ok, false);
  assert.equal(setMarketingTier(day1, 'growth').ok, false);
  assert.equal(setMarketingTier(day1, 'global').ok, false);
  assert.equal(mergeSectorIntoHolding(day1, 'food').ok, false);

  // Holding merger still blocked when 2 companies are only Lv 1 (Ind Lv 2 < 5)
  const weakFood: GameState = {
    ...day1,
    businesses: {
      restaurant: { owned: 1, level: 1, branches: 1 },
      coffee_shop: { owned: 1, level: 1, branches: 1 },
    },
  };
  assert.equal(mergeSectorIntoHolding(weakFood, 'food').ok, false);

  // Holding merger blocked during operating deficit even with high industry level
  const lossFood: GameState = {
    ...day1,
    cash: fromNumber(1_000_000),
    businesses: {
      restaurant: { owned: 100, level: 1, branches: 1 },
      coffee_shop: { owned: 100, level: 4, branches: 1 },
    },
    management: {
      ...day1.management,
      staffingLevel: 'executive',
      marketingTier: 'global',
    },
  };
  assert.equal(computeEconomy(lossFood).finance.isOperatingLoss, true);
  assert.equal(mergeSectorIntoHolding(lossFood, 'food').ok, false);

  // 5. Rival acquisition requires owning companies in EVERY target sector
  const foodOnlyWealthy: GameState = {
    ...createInitialState(1000),
    cash: fromNumber(10_000_000),
    businesses: {
      restaurant: { owned: 5, level: 2, branches: 1 },
      coffee_shop: { owned: 5, level: 2, branches: 1 },
    },
  };
  assert.equal(acquireCompany(foodOnlyWealthy, 'acq_metro_grocers').ok, false);

  // 6. Debt underwriting blocks sovereign_bond when credit rating < A, while Repay remains allowed
  const distressedBase: GameState = {
    ...createInitialState(1000),
    cash: fromNumber(100_000_000),
    businesses: {
      restaurant: { owned: 10, level: 2, branches: 1 },
      convenience_store: { owned: 10, level: 2, branches: 1 },
      food_factory: { owned: 10, level: 2, branches: 1 },
      delivery_company: { owned: 10, level: 2, branches: 1 },
      residential_property: { owned: 10, level: 2, branches: 1 },
    },
  };
  const distressed: GameState = {
    ...distressedBase,
    corporate: {
      ...distressedBase.corporate,
      debt: {
        revolving_credit: ZERO,
        syndicated_loan: ZERO,
        sovereign_bond: mulScalar(computeEconomy(distressedBase).totalAssets, 0.5),
      },
    },
  };
  const distressedEcon = computeEconomy(distressed);
  assert.notEqual(distressedEcon.finance.creditRating, 'AAA');
  assert.notEqual(distressedEcon.finance.creditRating, 'AA');
  assert.notEqual(distressedEcon.finance.creditRating, 'A');
  assert.equal(borrowFromFacility(distressed, 'sovereign_bond').ok, false);
  assert.equal(repayToFacility(distressed, 'sovereign_bond', true).ok, true);
});

test('Phase 3.3 eliminates warehouse_full deadlocks, prevents liquidation exploits, detects no_retail, and aligns credit limits', () => {
  // 1. Producer-only (no retail) fills warehouse & retail -> reports 'no_retail' (not 'warehouse_full')
  let prodOnly: GameState = {
    ...createInitialState(1000),
    cash: fromNumber(100_000),
    businesses: {
      food_factory: { owned: 4, level: 2, branches: 1 },
    },
  };
  const dayZeroProducerOnly = computeEconomy(prodOnly).supplyChains.food_staples;
  assert.equal(dayZeroProducerOnly.hasProducer, true);
  assert.equal(dayZeroProducerOnly.hasRetail, false);
  assert.equal(
    dayZeroProducerOnly.bottleneck,
    'no_retail',
    'A producer without a retail outlet must be flagged immediately, not marked balanced during warehouse warm-up'
  );
  assert.equal(orderProcurementBatch(prodOnly, 'food_staples').ok, false);

  const thinBufferLogisticsState: GameState = {
    ...createInitialState(1000),
    cash: fromNumber(100_000),
    businesses: {
      food_factory: { owned: 5, level: 2, branches: 1 },
      supermarket: { owned: 5, level: 1, branches: 1 },
    },
    supplyChain: {
      ...createInitialState(1000).supplyChain,
      food_staples: {
        ...createInitialState(1000).supplyChain.food_staples,
        warehouseInventory: fromNumber(1),
      },
    },
  };
  const thinBufferFood = computeEconomy(thinBufferLogisticsState).supplyChains.food_staples;
  assert.ok(gt(thinBufferFood.customerDemandPerSec, thinBufferFood.distributionCapacityPerSec));
  assert.ok(gt(thinBufferFood.productionRatePerSec, thinBufferFood.customerDemandPerSec));
  assert.equal(
    thinBufferFood.bottleneck,
    'logistics_limited',
    'A small positive warehouse buffer must still expose throughput below customer demand'
  );

  for (let i = 0; i < 120; i += 1) {
    prodOnly = advanceTick(prodOnly, 1);
  }
  const prodOnlyEcon = computeEconomy(prodOnly);
  const prodFood = prodOnlyEcon.supplyChains.food_staples;
  assert.equal(prodFood.hasProducer, true);
  assert.equal(prodFood.hasRetail, false);
  assert.equal(prodFood.bottleneck, 'no_retail');
  assert.ok(prodFood.recommendedSectorId);
  assert.ok(gt(prodFood.liquidatableUnits, ZERO));
  // Zero-exploit check: unpaid factory stock refunds EXACTLY $0 when cleared!
  assert.equal(eq(prodFood.liquidateRefundCash, ZERO), true);

  const cashBeforeUnpaidClear = prodOnly.cash;
  const clearedUnpaid = liquidateChainInventory(prodOnly, 'food_staples');
  assert.equal(clearedUnpaid.ok, true, clearedUnpaid.message);
  assert.equal(eq(clearedUnpaid.state.cash, cashBeforeUnpaidClear), true);
  assert.equal(eq(clearedUnpaid.state.supplyChain.food_staples.warehouseInventory, ZERO), true);
  assert.equal(eq(clearedUnpaid.state.supplyChain.food_staples.retailInventory, ZERO), true);
  assert.equal(eq(clearedUnpaid.state.supplyChain.food_staples.warehousePaidUnits, ZERO), true);
  assert.equal(eq(clearedUnpaid.state.supplyChain.food_staples.retailPaidUnits, ZERO), true);

  // 2. Prepaid procured stock refunds exactly 75% salvage and re-opens procurement orders
  let retailChain: GameState = {
    ...createInitialState(1000),
    cash: fromNumber(500_000),
    businesses: {
      supermarket: { owned: 1, level: 1, branches: 1 },
    },
  };
  const preWhCap = computeEconomy(retailChain).supplyChains.food_staples.warehouseCapacity;
  const unitCost = toNumberClamped(
    computeEconomy(retailChain).supplyChains.food_staples.unitProductionCost
  );
  // Fill warehouse completely via procurement orders
  for (let i = 0; i < 20; i += 1) {
    const res = orderProcurementBatch(retailChain, 'food_staples');
    if (!res.ok) break;
    retailChain = res.state;
  }
  const fullEcon = computeEconomy(retailChain);
  assert.equal(fullEcon.supplyChains.food_staples.procurementOrderUnits, 0);
  assert.equal(orderProcurementBatch(retailChain, 'food_staples').ok, false);

  const paidInWh = toNumberClamped(retailChain.supplyChain.food_staples.warehousePaidUnits);
  assert.ok(paidInWh > 0);
  const expectedRefund = paidInWh * unitCost * LIQUIDATION_SALVAGE_RATE;
  const actualRefund = toNumberClamped(fullEcon.supplyChains.food_staples.liquidateRefundCash);
  assert.ok(
    Math.abs(actualRefund - expectedRefund) < 0.05,
    `Expected salvage refund ${expectedRefund}, got ${actualRefund}`
  );

  // Expand storage directly unblocks warehouse_full without needing Sector 4 Logistics!
  const gainUnits = fullEcon.supplyChains.food_staples.storageUpgradeGainUnits;
  const expCost = fullEcon.supplyChains.food_staples.nextStorageUpgradeCost;
  const expanded = expandChainStorage(retailChain, 'food_staples');
  assert.equal(expanded.ok, true, expanded.message);
  assert.equal(expanded.state.supplyChain.food_staples.storageTier, 1);
  assert.ok(
    Math.abs(
      toNumberClamped(sub(retailChain.cash, expanded.state.cash)) - toNumberClamped(expCost)
    ) < 0.05
  );
  const expandedEcon = computeEconomy(expanded.state);
  assert.ok(
    Math.abs(
      toNumberClamped(sub(expandedEcon.supplyChains.food_staples.warehouseCapacity, preWhCap)) -
        gainUnits
    ) < 0.05
  );
  assert.ok(expandedEcon.supplyChains.food_staples.procurementOrderUnits > 0);

  // Storage tier persists cleanly through save/load round-trip
  const rtStorage = makeMemoryStorage();
  saveGameToStorage(expanded.state, rtStorage);
  const loaded = loadGameFromStorage(rtStorage);
  assert.ok(loaded.state);
  assert.equal(loaded.state.supplyChain.food_staples.storageTier, 1);

  // Liquidate prepaid stock -> exact salvage cash credited & warehouse emptied
  const preLiqCash = expanded.state.cash;
  const liqPaid = liquidateChainInventory(expanded.state, 'food_staples');
  assert.equal(liqPaid.ok, true, liqPaid.message);
  assert.ok(
    Math.abs(toNumberClamped(sub(liqPaid.state.cash, preLiqCash)) - expectedRefund) < 0.05
  );
  assert.equal(eq(liqPaid.state.supplyChain.food_staples.warehouseInventory, ZERO), true);
  assert.equal(eq(liqPaid.state.supplyChain.food_staples.warehousePaidUnits, ZERO), true);

  // 3. Warehouse full bottleneck on active producer+retail triggers 'warehouse_full' & sector jump
  let whFullState: GameState = {
    ...createInitialState(1000),
    cash: fromNumber(500_000),
    businesses: {
      food_factory: { owned: 2, level: 1, branches: 1 },
      supermarket: { owned: 1, level: 1, branches: 1 },
    },
    supplyChain: {
      ...createInitialState(1000).supplyChain,
      food_staples: {
        ...createInitialState(1000).supplyChain.food_staples,
        warehouseInventory: preWhCap,
        retailInventory: fromNumber(10),
      },
    },
  };
  const whFullEcon = computeEconomy(whFullState);
  assert.equal(whFullEcon.supplyChains.food_staples.bottleneck, 'warehouse_full');
  assert.equal(whFullEcon.supplyChains.food_staples.recommendedSectorId, 'logistics');

  // 4. Credit ceiling strictly respects underwriting (zero phantom credit when rating < threshold)
  const distressedBase: GameState = {
    ...createInitialState(1000),
    cash: fromNumber(10_000_000),
    businesses: {
      restaurant: { owned: 10, level: 2, branches: 1 },
      convenience_store: { owned: 10, level: 2, branches: 1 },
      food_factory: { owned: 10, level: 2, branches: 1 },
      delivery_company: { owned: 10, level: 2, branches: 1 },
      residential_property: { owned: 10, level: 2, branches: 1 },
    },
  };
  const assets = computeEconomy(distressedBase).totalAssets;
  // Push debt to 85% of assets -> rating plunges below BB+ so NO facility passes underwriting!
  const distressedAllBlocked: GameState = {
    ...distressedBase,
    corporate: {
      ...distressedBase.corporate,
      debt: {
        revolving_credit: mulScalar(assets, 0.85),
        syndicated_loan: ZERO,
        sovereign_bond: ZERO,
      },
    },
  };
  const blockedEcon = computeEconomy(distressedAllBlocked);
  assert.equal(eq(blockedEcon.finance.creditLimit, ZERO), true);
  assert.equal(eq(blockedEcon.finance.availableCredit, ZERO), true);
});





test('world clock advances deterministically through the local calendar and day/night cycle', () => {
  const initial = createInitialWorldTimeState(Date.UTC(2026, 0, 1, 5, 59, 58));
  assert.equal(getWorldTimeSnapshot(initial).phase, 'dawn');

  const atSix = advanceWorldTime(initial, 2);
  const dawn = getWorldTimeSnapshot(atSix);
  assert.equal(dawn.hour, 6);
  assert.equal(dawn.minute, 0);
  assert.equal(dawn.phase, 'dawn');

  const daytime = getWorldTimeSnapshot(advanceWorldTime(atSix, 60 * 60));
  assert.equal(daytime.phase, 'day');

  const nextDay = getWorldTimeSnapshot(advanceWorldTime(initial, 24 * 60 * 60));
  assert.equal(nextDay.dayNumber, 2);
});

test('online simulation ticks advance the persistent world clock by the same simulated seconds', () => {
  const initial = createInitialState(1_000);
  const advanced = advanceTick(initial, 1);
  assert.equal(advanced.worldTime.elapsedSeconds, 1);
});


test('72-hour offline supply-chain throughput stays consistent with a 6-hour session', () => {
  const t0 = 2_000_000;
  const initial = createInitialState(t0);
  const seed: GameState = {
    ...initial,
    cash: fromNumber(500_000),
    lifetimeEarned: fromNumber(1e12),
    runEarned: fromNumber(1e12),
    settings: { ...initial.settings, maxOfflineHours: 72 },
    businesses: {
      food_factory: { owned: 2, level: 1, branches: 1 },
      warehouse: { owned: 2, level: 1, branches: 1 },
      delivery_company: { owned: 2, level: 1, branches: 1 },
      supermarket: { owned: 2, level: 1, branches: 1 },
    },
    lastSavedTimestamp: t0,
    highestTimestampSeen: t0,
  };

  const sixHours = calculateOfflineProgress(seed, t0 + 6 * 60 * 60 * 1000);
  const seventyTwoHours = calculateOfflineProgress(seed, t0 + 72 * 60 * 60 * 1000);
  assert.ok(sixHours);
  assert.ok(seventyTwoHours);
  assert.equal(sixHours.durationSeconds, 6 * 60 * 60);
  assert.equal(seventyTwoHours.durationSeconds, 72 * 60 * 60);

  const sixHourRate = toNumberClamped(sixHours.unitsSold) / sixHours.durationSeconds;
  const longSessionRate = toNumberClamped(seventyTwoHours.unitsSold) / seventyTwoHours.durationSeconds;
  const relativeDifference = Math.abs(longSessionRate - sixHourRate) / Math.max(1, sixHourRate);

  assert.ok(
    relativeDifference < 0.03,
    `Average supply-chain sales drifted by ${(relativeDifference * 100).toFixed(2)}%: 6h=${sixHourRate}/s, 72h=${longSessionRate}/s`
  );
});


test('Prestige requirement uses current-run earnings after the first ascension', () => {
  const base = createInitialState(1_000);
  const state: GameState = {
    ...base,
    prestigeCount: 1,
    lifetimeEarned: pow10(25),
    runEarned: ZERO,
    businesses: {
      restaurant: { owned: 5, level: 2, branches: 1 },
      convenience_store: { owned: 5, level: 2, branches: 1 },
      food_factory: { owned: 5, level: 2, branches: 1 },
    },
  };
  const summary = computeEconomy(state);
  assert.equal(summary.activeSectorCount, 3);

  const subsequentPreview = calculatePrestigePreview(state, summary);
  assert.equal(subsequentPreview.requirements.items[0].met, false);
  assert.equal(subsequentPreview.eligible, false);
  assert.equal(eq(subsequentPreview.earned.legacyPoints, ZERO), true);

  // The first ascension retains the lifetime-earnings requirement.
  const firstAscensionState = { ...state, prestigeCount: 0 };
  const firstPreview = calculatePrestigePreview(firstAscensionState, computeEconomy(firstAscensionState));
  assert.equal(firstPreview.requirements.items[0].met, true);
  assert.equal(firstPreview.eligible, true);
});

test('corrupt primary and backup saves are archived before a new game can overwrite them', () => {
  const storage = makeMemoryStorage();
  const corruptPrimary = '{"truncated":"primary';
  const corruptBackup = '{"truncated":"backup';

  storage.setItem(PRIMARY_SAVE_KEY, corruptPrimary);
  storage.setItem(BACKUP_SAVE_KEY, corruptBackup);

  const fresh = { ...createInitialState(7_000), cash: fromNumber(250) };
  const firstSave = saveGameToStorage(fresh, storage);
  assert.equal(firstSave.ok, true);
  let archives = JSON.parse(storage.getItem(CORRUPT_SAVE_ARCHIVE_KEY) ?? '[]') as Array<{slot:string;raw:string}>;
  assert.ok(archives.some((item) => item.slot === 'primary' && item.raw === corruptPrimary));
  assert.ok(archives.some((item) => item.slot === 'backup' && item.raw === corruptBackup));

  // A later autosave may replace the active backup, but it must not erase the quarantined bytes.
  const secondSave = saveGameToStorage({ ...fresh, cash: fromNumber(500) }, storage);
  assert.equal(secondSave.ok, true);
  archives = JSON.parse(storage.getItem(CORRUPT_SAVE_ARCHIVE_KEY) ?? '[]') as Array<{slot:string;raw:string}>;
  assert.ok(archives.some((item) => item.slot === 'primary' && item.raw === corruptPrimary));
  assert.ok(archives.some((item) => item.slot === 'backup' && item.raw === corruptBackup));

  const loaded = loadGameFromStorage(storage);
  assert.ok(loaded.state);
  assert.equal(eq(loaded.state.cash, fromNumber(500)), true);
  assert.equal(loaded.corrupted, false);
});

test('corrupt save archives rotate while preserving recent recovery material', () => {
  const storage = makeMemoryStorage();
  const previousArchive = '{broken-previous-archive';
  storage.setItem(CORRUPT_PRIMARY_SAVE_KEY, previousArchive);

  for (let index = 0; index < 7; index += 1) {
    storage.setItem(PRIMARY_SAVE_KEY, '{broken-current-' + index);
    const saved = saveGameToStorage(createInitialState(8_000 + index), storage);
    assert.equal(saved.ok, true);
  }

  const archives = JSON.parse(storage.getItem(CORRUPT_SAVE_ARCHIVE_KEY) ?? '[]') as Array<{slot:string;raw:string}>;
  const primaryArchives = archives.filter((item) => item.slot === 'primary');
  assert.equal(primaryArchives.length, 5);
  assert.ok(primaryArchives.some((item) => item.raw === '{broken-current-6'));
  assert.ok(primaryArchives.some((item) => item.raw === '{broken-current-5'));
  assert.equal(primaryArchives.some((item) => item.raw === previousArchive), false, 'oldest archives rotate out after the five-record retention limit');
  assert.ok(storage.getItem(PRIMARY_SAVE_KEY));
  assert.ok(loadGameFromStorage(storage).state);
});

test('dynamic Omega Horizon timeline exposes recent history and the next tier beyond 10^200', () => {
  const at200 = getWealthMilestoneTimeline(pow10(200));
  assert.equal(at200[at200.length - 1].id, 'ms_omega_1');
  const at230 = getWealthMilestoneTimeline(pow10(230)).filter(milestone => milestone.dynamicIndex !== undefined);
  assert.deepEqual(at230.map(milestone => milestone.dynamicIndex), [1, 2]);

  const exponent = 200 + 251 * 30;
  assert.equal(getDynamicMilestoneProgressIndex(pow10(exponent)), 251);
  const dynamicHistory = getWealthMilestoneTimeline(pow10(exponent)).filter(milestone => milestone.dynamicIndex !== undefined);
  assert.equal(dynamicHistory.length, 201);
  assert.equal(dynamicHistory[0].dynamicIndex, 52);
  assert.equal(dynamicHistory[200].dynamicIndex, 252);
});

test('Complete Ecosystem achievement describes its current sector target accurately', () => {
  const achievement = ACHIEVEMENTS.find(item => item.id === 'ach_ten_sectors');
  assert.ok(achievement);
  assert.equal(achievement.requirements[0].value, Math.min(10, SECTORS.length));
  assert.equal(achievement.description,
    `Operate active businesses across at least ${Math.min(10, SECTORS.length)} of the ${SECTORS.length} industry sectors.`);
});

test('locked achievement progress uses the same canonical evaluator as unlock synchronization', () => {
  const initial = createInitialState(15_000);
  const firstClickAchievement = ACHIEVEMENTS.find((item) => item.id === 'ach_first_click');
  assert.ok(firstClickAchievement);

  const before = computeAchievementRequirementProgress(initial, [firstClickAchievement]).get(firstClickAchievement.id);
  assert.ok(before);
  assert.equal(before.met, false);
  assert.equal(before.items.length, 1);
  assert.equal(before.items[0].actualFormatted, '0');
  assert.equal(before.items[0].targetFormatted, '1');
  assert.equal(before.items[0].progress, 0);

  const afterClick = { ...initial, totalClicks: 1 };
  const context = buildAchievementRequirementContext(afterClick);
  const after = evaluateRequirements(firstClickAchievement.requirements, context);
  assert.equal(after.met, true);
  assert.equal(after.items[0].actualFormatted, '1');
});


test('expanded cross-system achievement catalog tracks real player subsystem progress', () => {
  const initial = createInitialState(25_000);
  const expandedAchievements = ACHIEVEMENTS.filter((achievement) =>
    ['innovation', 'supply_chain', 'infrastructure', 'governance', 'markets', 'international_trade']
      .includes(achievement.category)
  );
  assert.equal(expandedAchievements.length, 15);
  assert.equal(new Set(expandedAchievements.map((achievement) => achievement.id)).size, 15);

  const initialProgress = computeAchievementRequirementProgress(initial, expandedAchievements);
  assert.equal(initialProgress.get('ach_first_research')?.items[0].actualFormatted, '0');
  // The exchange is seeded with external public companies; those must not count as the player's IPO.
  assert.equal(initialProgress.get('ach_public_market_entry')?.items[0].actualFormatted, '0');
  assert.equal(initialProgress.get('ach_cross_border_operator')?.items[0].actualFormatted, '0');
  const untouched = syncMilestonesAndAchievements(initial).state;
  for (const achievement of expandedAchievements) {
    assert.equal(untouched.achievements.includes(achievement.id), false, achievement.id);
  }

  const supplyChain = { ...initial.supplyChain };
  for (const chain of SUPPLY_CHAINS.slice(0, 4)) {
    supplyChain[chain.id] = {
      ...supplyChain[chain.id],
      cumulativeSold: fromNumber(100),
    };
  }

  const serviceFacilities = { ...initial.essentialServices.facilities };
  const serviceIds = Object.keys(serviceFacilities) as Array<keyof typeof serviceFacilities>;
  for (const serviceId of serviceIds) {
    serviceFacilities[serviceId] = {
      ...serviceFacilities[serviceId],
      facilities: 10,
      condition: 1,
    };
  }

  const appointments = Array.from({ length: 8 }, (_, index) => ({
    id: 'achievement-executive-' + index,
    name: 'Executive ' + index,
    roleId: 'group_ceo',
    title: 'Group Chief Executive Officer',
    specialization: 'Operations',
    background: 'Enterprise leadership',
    personality: 'Disciplined',
    experienceYears: 12,
    traits: {
      competence: 0.85,
      leadership: 0.85,
      integrity: 0.9,
      loyalty: 0.8,
      adaptability: 0.8,
      riskTolerance: 0.4,
      strategicIntelligence: 0.85,
    },
    salaryRatio: 0.0001,
    autonomy: 'manual' as const,
    appointedAt: 25_000,
    lastReviewedAt: 25_000,
  }));

  const playerEntity = initial.corporateRegistry.entities.find((entity) =>
    entity.id === 'player-parent-entity'
  ) ?? initial.corporateRegistry.entities[0];
  assert.ok(playerEntity, 'initial state must contain the parent legal entity');
  const otherJurisdiction = playerEntity.incorporationJurisdiction === 'US' ? 'SG' : 'US';
  const crossBorderInvoice = {
    id: 'achievement-cross-border-invoice',
    entityId: playerEntity.id,
    counterpartyJurisdiction: otherJurisdiction,
    status: 'partially_paid',
    settlements: Array.from({ length: 5 }, (_, index) => ({ id: 'achievement-settlement-' + index })),
  } as unknown as GameState['corporateRegistry']['tradeInvoices'][number];

  const seedListing = initial.capitalMarkets.listings[0];
  assert.ok(seedListing);
  const playerListing = {
    ...seedListing,
    id: 'ipo-restaurant',
    symbol: 'RESTX',
    issuerName: 'Restaurant Holdings',
    businessId: 'restaurant',
  };

  const evolved: GameState = {
    ...initial,
    businesses: {
      ...initial.businesses,
      restaurant: { owned: 1, level: 1, branches: 1 },
    },
    research: {
      ...initial.research,
      completedResearch: RESEARCH_NODES.slice(0, 5).map((node) => node.id),
    },
    supplyChain,
    cash: fromNumber(1_000_000_000),
    essentialServices: {
      ...initial.essentialServices,
      enabled: true,
      governmentBudget: fromNumber(1_000_000_000),
      playerPublicTreasury: fromNumber(1_000_000_000),
      administrationCenters: 10,
      taxRate: 0.05,
      facilities: serviceFacilities,
    },
    organization: {
      ...initial.organization!,
      appointments,
    },
    capitalMarkets: {
      ...initial.capitalMarkets,
      listings: [...initial.capitalMarkets.listings, playerListing],
      totalTradesExecuted: 25,
    },
    corporateRegistry: {
      ...initial.corporateRegistry,
      tradeInvoices: [crossBorderInvoice],
    },
  };

  const evolvedProgress = computeAchievementRequirementProgress(evolved, expandedAchievements);
  for (const achievement of expandedAchievements) {
    const evaluation = evolvedProgress.get(achievement.id);
    assert.ok(evaluation, achievement.id);
    assert.equal(evaluation.met, true, achievement.id);
  }

  const synced = syncMilestonesAndAchievements(evolved).state;
  for (const achievement of expandedAchievements) {
    assert.equal(synced.achievements.includes(achievement.id), true, achievement.id);
  }
});

test('offline Auto Produce restocks continuously over 6525s, reconciles cash & unitsProcured, and attributes supply chain in topBusinesses', () => {
  const t0 = 1_700_000_000_000;
  const seeded = setAutoProduceEnabled({
    ...createInitialState(t0),
    cash: fromNumber(75_000),
    businesses: {
      restaurant: { owned: 1, level: 1, branches: 1 },
    },
    lastSavedTimestamp: t0,
    highestTimestampSeen: t0,
  }, true).state;

  const durationSec = 6525; // 1h 48m 45s
  const report = calculateOfflineProgress(seeded, t0 + durationSec * 1000);
  assert.ok(report);
  assert.equal(gt(report.unitsProcured ?? ZERO, fromNumber(20_000)), true, 'Must continuously restock over 6525s rather than throttling to 30 chunks');
  assert.equal(gt(report.unitsSold, fromNumber(20_000)), true);
  assert.equal(gt(report.procurementCashSpent ?? ZERO, ZERO), true);

  // Exact cash reconciliation: Revenue + AutoClick - Expenses - Stock Restock Purchases == Total Net Earnings
  const expectedNetCash = sub(
    add(report.revenueEarned, report.autoClickEarned),
    add(report.expensesPaid, report.procurementCashSpent ?? ZERO)
  );
  const cashDiff = Math.abs(toNumberClamped(sub(report.totalEarned, expectedNetCash)));
  assert.ok(cashDiff < 0.05, `Offline cash reconciliation drift=${cashDiff}`);

  // Consolidated procurement journal should stay compact (1 entry for food_staples, not 650+ entries)
  const procJournals = (report.nextCorporateRegistry?.journalEntries ?? []).filter(
    (e) => e.sourceType === 'procurement'
  );
  assert.equal(procJournals.length, 1);

  // Top Performers includes both Restaurant and Food Supply Chain
  assert.equal(report.topBusinesses.some((item) => item.name === 'Food Supply Chain'), true);
  assert.equal(report.topBusinesses.some((item) => item.name === 'Restaurant'), true);

  const claimed = claimOfflineProgress(seeded, report, t0 + durationSec * 1000);
  assert.equal(gt(claimed.cash, seeded.cash), true);
  assert.equal(gt(claimed.management.totalInvestedCapital, ZERO), true);
});

test('live cashFlowPerSec accounts for recurring Auto Produce procurement when active', () => {
  const base = {
    ...createInitialState(1_000),
    cash: fromNumber(50_000),
    businesses: {
      restaurant: { owned: 1, level: 1, branches: 1 },
    },
  };
  const stocked: GameState = {
    ...base,
    supplyChain: {
      ...base.supplyChain,
      food_staples: {
        ...base.supplyChain.food_staples,
        retailInventory: fromNumber(100),
        retailPaidUnits: fromNumber(100),
        retailPrepaidCostBasis: fromNumber(800),
      },
    },
  };
  const autoOffEcon = computeEconomy(stocked);
  const autoOnState = setAutoProduceEnabled(stocked, true).state;
  const autoOnEcon = computeEconomy(autoOnState);

  assert.equal(gt(autoOffEcon.finance.cashFlowPerSec, autoOnEcon.finance.cashFlowPerSec), true);
  const diff = toNumberClamped(sub(autoOffEcon.finance.cashFlowPerSec, autoOnEcon.finance.cashFlowPerSec));
  const expectedRestockCostPerSec = toNumberClamped(
    mul(autoOnEcon.supplyChains.food_staples.salesVolumePerSec, autoOnEcon.supplyChains.food_staples.unitProductionCost)
  );
  assert.ok(Math.abs(diff - expectedRestockCostPerSec) < 1e-6);
});

test('progressRatio computes linear proportion within 3 orders of magnitude and log scale for huge targets', () => {
  const linear = progressRatio(fromNumber(788_500), fromNumber(1_000_000), false);
  assert.ok(Math.abs(linear - 0.7885) < 1e-6, `Expected linear 0.7885, got ${linear}`);
  const giant = progressRatio(fromNumber(1_000), pow10(63), false);
  assert.ok(giant > 0.04 && giant < 0.06, `Expected log progress around 3/63 (~0.0476), got ${giant}`);
});

