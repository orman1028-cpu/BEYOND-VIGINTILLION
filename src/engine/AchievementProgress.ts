import { max, ZERO } from './bigNum';
import { computeEconomy } from './economy';
import { evaluateRequirements, getTotalBranchesCount, type RequirementContext } from './requirements';
import type { AchievementDef, EconomicSummary, GameState, RequirementEvaluation, SectorId } from './types';

/**
 * Creates the same canonical requirement context used by achievement unlock synchronization.
 * Components can evaluate many achievements against one economy snapshot rather than recomputing it.
 */
export function buildAchievementRequirementContext(
  state: GameState,
  economy = computeEconomy(state)
): RequirementContext {
  const sectorUnlocked = Object.fromEntries(
    Object.entries(economy.sectors).map(([sectorId, metrics]) => [sectorId, metrics.unlocked])
  ) as Record<SectorId, boolean>;

  return {
    state,
    totalAssets: economy.totalAssets,
    netIncomePerSec: max(ZERO, economy.netIncomePerSec),
    sectorUnlocked,
    creditRating: economy.finance.creditRating,
    totalBranches: getTotalBranchesCount(state),
    isOperatingPositive: economy.netIncomePerSec.m > 0,
    availableWorkforceByEducation: economy.workforce.availableByEducation,
  };
}

export function computeAchievementRequirementProgress(
  state: GameState,
  achievements: ReadonlyArray<AchievementDef>,
  economy?: EconomicSummary
): Map<string, RequirementEvaluation> {
  const context = buildAchievementRequirementContext(state, economy);
  return new Map(achievements.map((achievement) => [
    achievement.id,
    evaluateRequirements(achievement.requirements, context),
  ]));
}
