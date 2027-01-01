export type ProgressionEventType =
  | 'sector_unlocked'
  | 'research_completed'
  | 'achievement_unlocked'
  | 'wealth_milestone_reached';

export interface ProgressionEvent {
  id: string;
  type: ProgressionEventType;
  entityId: string;
}

export interface ProgressionEventDelta {
  unlockedSectors?: readonly string[];
  completedResearch?: readonly string[];
  addedAchievements?: readonly string[];
  addedMilestones?: readonly string[];
}

function uniqueIds(values: readonly string[] | undefined): string[] {
  return [...new Set((values ?? []).filter((value) => value.length > 0))];
}

/**
 * Converts every progression delta from one engine state transition into
 * deterministic presentation events. This helper does not mutate game state.
 */
export function collectProgressionEvents(delta: ProgressionEventDelta): ProgressionEvent[] {
  const groups: ReadonlyArray<{
    type: ProgressionEventType;
    prefix: string;
    ids: readonly string[] | undefined;
  }> = [
    { type: 'sector_unlocked', prefix: 'sector-unlocked', ids: delta.unlockedSectors },
    { type: 'research_completed', prefix: 'research-completed', ids: delta.completedResearch },
    { type: 'achievement_unlocked', prefix: 'achievement-unlocked', ids: delta.addedAchievements },
    { type: 'wealth_milestone_reached', prefix: 'wealth-milestone', ids: delta.addedMilestones },
  ];

  return groups.flatMap(({ type, prefix, ids }) =>
    uniqueIds(ids).map((entityId) => ({
      id: `${prefix}:${entityId}`,
      type,
      entityId,
    }))
  );
}
