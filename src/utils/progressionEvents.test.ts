import test from 'node:test';
import assert from 'node:assert/strict';
import { collectProgressionEvents } from './progressionEvents';

test('collects every progression family in deterministic priority order', () => {
  const events = collectProgressionEvents({
    unlockedSectors: ['food', 'energy'],
    completedResearch: ['automation'],
    addedAchievements: ['first-empire', 'global-reach'],
    addedMilestones: ['million', 'billion'],
  });

  assert.deepEqual(
    events.map(({ type, entityId }) => [type, entityId]),
    [
      ['sector_unlocked', 'food'],
      ['sector_unlocked', 'energy'],
      ['research_completed', 'automation'],
      ['achievement_unlocked', 'first-empire'],
      ['achievement_unlocked', 'global-reach'],
      ['wealth_milestone_reached', 'million'],
      ['wealth_milestone_reached', 'billion'],
    ]
  );
});

test('deduplicates IDs within each progression family without dropping other families', () => {
  const events = collectProgressionEvents({
    unlockedSectors: ['food', 'food', ''],
    completedResearch: ['automation', 'automation'],
    addedAchievements: ['first-empire', 'first-empire'],
    addedMilestones: ['million', 'million'],
  });

  assert.deepEqual(
    events.map((event) => event.id),
    [
      'sector-unlocked:food',
      'research-completed:automation',
      'achievement-unlocked:first-empire',
      'wealth-milestone:million',
    ]
  );
});

test('returns an empty list when a state transition has no progression delta', () => {
  assert.deepEqual(collectProgressionEvents({}), []);
});
