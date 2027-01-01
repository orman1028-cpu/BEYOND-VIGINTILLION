import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS } from './data/milestones';
import {
  ACHIEVEMENT_REVENUE_REWARD_SOFT_CAP,
  calculateSharedAchievementMastery,
  calculateAchievementRewardMultipliers,
  getAchievementProfileMastery,
  sortAchievementsByProgression,
} from './AchievementIntelligence';

test('achievement reward aggregation is monotonic and applies a bounded global revenue soft cap', () => {
  const empty = calculateAchievementRewardMultipliers([]);
  assert.equal(empty.globalRevenueMultiplier, 1);
  assert.equal(empty.clickIncomeMultiplier, 1);

  const early = calculateAchievementRewardMultipliers(['ach_first_business']);
  const larger = calculateAchievementRewardMultipliers([
    'ach_first_business',
    'ach_three_sectors',
    'ach_vigintillion',
  ]);
  const complete = calculateAchievementRewardMultipliers(ACHIEVEMENTS.map((item) => item.id));
  const rawMultiplicative = ACHIEVEMENTS.reduce((total, item) =>
    item.rewardGlobalRevMult ? total * item.rewardGlobalRevMult : total, 1);

  assert.ok(early.globalRevenueMultiplier > empty.globalRevenueMultiplier);
  assert.ok(larger.globalRevenueMultiplier > early.globalRevenueMultiplier);
  assert.ok(complete.globalRevenueMultiplier > larger.globalRevenueMultiplier);
  assert.ok(complete.globalRevenueMultiplier <= 1 + ACHIEVEMENT_REVENUE_REWARD_SOFT_CAP);
  assert.ok(complete.globalRevenueMultiplier < rawMultiplicative);
  assert.equal(complete.clickIncomeMultiplier, 1.2075);
  assert.ok(complete.rawGlobalRevenueBonus > complete.effectiveGlobalRevenueBonus);
});

test('progression catalogue has 37 unique, explicitly ordered achievements across six difficulty tiers', () => {
  const ordered = sortAchievementsByProgression(ACHIEVEMENTS);
  assert.equal(ordered.length, 37);
  assert.deepEqual(ordered.map((item) => item.progressionOrder), Array.from({ length: 37 }, (_, index) => index + 1));
  assert.equal(new Set(ordered.map((item) => item.id)).size, 37);
  const tierCounts = ordered.reduce<Record<string, number>>((counts, item) => {
    counts[item.progressionTier] = (counts[item.progressionTier] ?? 0) + 1;
    return counts;
  }, {});
  assert.deepEqual(tierCounts, {
    foundation: 8,
    growth: 10,
    advanced: 11,
    institutional: 5,
    sovereign: 2,
    omega: 1,
  });
});

test('Executive Profile achievement honors reward breadth as well as achievement count', () => {
  const narrow = getAchievementProfileMastery([
    'ach_first_click', 'ach_hundred_clicks', 'ach_first_business',
    'ach_millionaire', 'ach_trillionaire', 'ach_first_ascension',
  ]);
  assert.equal(narrow.unlockedCount, 6);
  assert.equal(narrow.categoryCount, 4);
  assert.equal(narrow.strategistUnlocked, true);
  assert.equal(narrow.laureateUnlocked, false);

  const broad = getAchievementProfileMastery(ACHIEVEMENTS.slice(0, 20).map((item) => item.id));
  assert.equal(broad.omegaArchitectUnlocked, true);
});

test('shared Achievement Mastery gives identical scores to players and AI with identical comparable progress', () => {
  const early = calculateSharedAchievementMastery({ sectors: 2, researchCompleted: 0, prestigeCount: 0 });
  const advanced = calculateSharedAchievementMastery({ sectors: 5, researchCompleted: 5, prestigeCount: 1 });
  const maximum = calculateSharedAchievementMastery({ sectors: 14, researchCompleted: 99, prestigeCount: 20 });

  assert.equal(early.score, 0);
  assert.equal(advanced.reachedCount, 5);
  assert.equal(advanced.score, 5 / 6 * 1000);
  assert.equal(maximum.score, 1000);
  assert.equal(advanced.score, calculateSharedAchievementMastery({
    sectors: 5, researchCompleted: 5, prestigeCount: 1,
  }).score);
});

test('fresh zero-staff empire unlocks zero achievements including workforce excellence and compliance', async () => {
  const { createInitialState } = await import('./gameEngine');
  const { computeEconomy } = await import('./economy');
  const { evaluateRequirements } = await import('./requirements');
  const state = createInitialState(10_000);
  const economy = computeEconomy(state);
  const sectorUnlocked = Object.fromEntries(
    Object.entries(economy.sectors).map(([id, sector]) => [id, sector.unlocked])
  ) as Record<keyof typeof economy.sectors, boolean>;
  const ctx = {
    state,
    totalAssets: economy.totalAssets,
    netIncomePerSec: economy.netIncomePerSec,
    sectorUnlocked,
  };
  const unlocked = ACHIEVEMENTS.filter((ach) => evaluateRequirements(ach.requirements, ctx).met);
  assert.deepEqual(unlocked.map((a) => a.id), []);
});
