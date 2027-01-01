import { ACHIEVEMENTS } from './data/milestones';
import { SECTORS } from './data/industries';
import type { AchievementDef } from './types';

export const ACHIEVEMENT_REVENUE_REWARD_SOFT_CAP = 3;

export interface AchievementRewardMultipliers {
  globalRevenueMultiplier: number;
  clickIncomeMultiplier: number;
  rawGlobalRevenueBonus: number;
  effectiveGlobalRevenueBonus: number;
}

export function calculateAchievementRewardMultipliers(
  achievementIds: ReadonlyArray<string>
): AchievementRewardMultipliers {
  const unlocked = new Set(achievementIds);
  let rawGlobalRevenueBonus = 0;
  let clickIncomeMultiplier = 1;

  for (const achievement of ACHIEVEMENTS) {
    if (!unlocked.has(achievement.id)) continue;
    if (achievement.rewardGlobalRevMult && achievement.rewardGlobalRevMult > 1) {
      rawGlobalRevenueBonus += achievement.rewardGlobalRevMult - 1;
    }
    if (achievement.rewardClickMult && achievement.rewardClickMult > 1) {
      clickIncomeMultiplier *= achievement.rewardClickMult;
    }
  }

  const effectiveGlobalRevenueBonus = rawGlobalRevenueBonus > 0
    ? ACHIEVEMENT_REVENUE_REWARD_SOFT_CAP * rawGlobalRevenueBonus /
      (ACHIEVEMENT_REVENUE_REWARD_SOFT_CAP + rawGlobalRevenueBonus)
    : 0;

  return {
    globalRevenueMultiplier: 1 + effectiveGlobalRevenueBonus,
    clickIncomeMultiplier,
    rawGlobalRevenueBonus,
    effectiveGlobalRevenueBonus,
  };
}

export type AchievementProgressionTier = AchievementDef['progressionTier'];

export const ACHIEVEMENT_TIER_LABELS: Record<AchievementProgressionTier, string> = {
  foundation: 'Foundation',
  growth: 'Growth',
  advanced: 'Advanced',
  institutional: 'Institutional',
  sovereign: 'Sovereign',
  omega: 'Omega',
};

export function sortAchievementsByProgression(
  achievements: ReadonlyArray<AchievementDef>
): AchievementDef[] {
  return [...achievements].sort((a, b) =>
    a.progressionOrder - b.progressionOrder || a.id.localeCompare(b.id)
  );
}

export interface AchievementProfileMastery {
  unlockedCount: number;
  totalCount: number;
  categoryCount: number;
  strategistUnlocked: boolean;
  laureateUnlocked: boolean;
  omegaArchitectUnlocked: boolean;
  nextTitle: string;
}

export function getAchievementProfileMastery(
  achievementIds: ReadonlyArray<string>
): AchievementProfileMastery {
  const unlocked = new Set(achievementIds);
  const unlockedDefinitions = ACHIEVEMENTS.filter((achievement) => unlocked.has(achievement.id));
  const unlockedCount = unlockedDefinitions.length;
  const categoryCount = new Set(unlockedDefinitions.map((achievement) => achievement.category)).size;
  const strategistUnlocked = unlockedCount >= 6 && categoryCount >= 3;
  const laureateUnlocked = unlockedCount >= 12 && categoryCount >= 6;
  const omegaArchitectUnlocked = unlockedCount >= 20 && categoryCount >= 8;

  return {
    unlockedCount,
    totalCount: ACHIEVEMENTS.length,
    categoryCount,
    strategistUnlocked,
    laureateUnlocked,
    omegaArchitectUnlocked,
    nextTitle: !strategistUnlocked
      ? 'Achievement Strategist'
      : !laureateUnlocked
        ? 'Empire Laureate'
        : !omegaArchitectUnlocked
          ? 'Omega Achievement Architect'
          : 'All achievement titles unlocked',
  };
}

export interface SharedAchievementMasteryMetrics {
  sectors: number;
  researchCompleted: number;
  prestigeCount: number;
}

export interface SharedAchievementMasteryResult {
  reachedCount: number;
  totalCount: number;
  score: number;
  reachedMilestones: string[];
}

/**
 * Fair player-versus-rival mastery signal.
 * It uses only dimensions that exist in both player and rival state:
 * sector breadth, completed research, and ascension count.
 */
export function calculateSharedAchievementMastery(
  metrics: SharedAchievementMasteryMetrics
): SharedAchievementMasteryResult {
  const sectors = Number.isFinite(metrics.sectors) ? Math.max(0, metrics.sectors) : 0;
  const research = Number.isFinite(metrics.researchCompleted) ? Math.max(0, metrics.researchCompleted) : 0;
  const prestige = Number.isFinite(metrics.prestigeCount) ? Math.max(0, metrics.prestigeCount) : 0;
  const sectorTarget = Math.min(10, SECTORS.length);
  const milestones = [
    { id: 'ach_three_sectors', reached: sectors >= 3 },
    { id: 'ach_five_sectors', reached: sectors >= 5 },
    { id: 'ach_ten_sectors', reached: sectors >= sectorTarget },
    { id: 'ach_first_research', reached: research >= 1 },
    { id: 'ach_research_portfolio', reached: research >= 5 },
    { id: 'ach_first_ascension', reached: prestige >= 1 },
  ];
  const reachedMilestones = milestones.filter((item) => item.reached).map((item) => item.id);
  const reachedCount = reachedMilestones.length;

  return {
    reachedCount,
    totalCount: milestones.length,
    score: milestones.length > 0 ? reachedCount / milestones.length * 1000 : 0,
    reachedMilestones,
  };
}
