import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from './gameEngine';
import {
  deserializeAndMigrateState,
  SAVE_SCHEMA_VERSION,
  serializeState,
} from './saveManager';
import type { GameNotification } from './types';

const validNotification: GameNotification = {
  id: 'notif-persist-1',
  message: 'Achievement: First Enterprise',
  category: 'milestone',
  tone: 'success',
  timestamp: 1_800_000_000_000,
  read: false,
  actionLabel: 'Open achievements',
  targetTab: 'achievements',
};

test('notification history round-trips with read state and action target', () => {
  const initial = {
    ...createInitialState(1_800_000_000_000),
    notificationHistory: [validNotification, { ...validNotification, id: 'notif-persist-2', read: true }],
  };
  const serialized = serializeState(initial);
  const restored = deserializeAndMigrateState(serialized);

  assert.ok(restored);
  assert.deepEqual(restored.notificationHistory, initial.notificationHistory);
  assert.equal(serialized.schemaVersion, SAVE_SCHEMA_VERSION);
});

test('legacy save without notificationHistory migrates without changing save validity', () => {
  const serialized = serializeState(createInitialState(1_800_000_000_000));
  delete serialized.notificationHistory;
  serialized.schemaVersion = SAVE_SCHEMA_VERSION - 1;

  const restored = deserializeAndMigrateState(serialized);
  assert.ok(restored);
  assert.deepEqual(restored.notificationHistory, []);
  assert.equal(restored.cash.m, 0);
  assert.equal(restored.totalClicks, 0);
});

test('notification migration drops invalid and duplicate entries and enforces bounded retention', () => {
  const serialized = serializeState(createInitialState(1_800_000_000_000));
  const fortyFive = Array.from({ length: 45 }, (_, index): GameNotification => ({
    ...validNotification,
    id: 'notif-' + index,
    timestamp: 1_800_000_000_000 + index,
  }));
  const rawHistory: unknown[] = [
    validNotification,
    { ...validNotification, message: 'Duplicate ID must not be restored twice' },
    { ...validNotification, id: 'bad-category', category: 'other' },
    { ...validNotification, id: 'bad-tone', tone: 'neutral' },
    { ...validNotification, id: 'bad-timestamp', timestamp: Number.NaN },
    { ...validNotification, id: 'bad-target', targetTab: 'not-a-module' },
    ...fortyFive,
  ];
  const restored = deserializeAndMigrateState({
    ...serialized,
    notificationHistory: rawHistory,
  });

  assert.ok(restored);
  assert.equal(restored.notificationHistory?.length, 40);
  assert.equal(new Set(restored.notificationHistory?.map((item) => item.id)).size, 40);
  assert.equal(restored.notificationHistory?.some((item) => item.id === 'bad-category'), false);
  assert.equal(restored.notificationHistory?.some((item) => item.id === 'bad-tone'), false);
  assert.equal(restored.notificationHistory?.some((item) => item.id === 'bad-timestamp'), false);
  const invalidTargetRecord = restored.notificationHistory?.find((item) => item.id === 'bad-target');
  assert.ok(invalidTargetRecord);
  assert.equal(invalidTargetRecord.targetTab, undefined);
  assert.equal(restored.notificationHistory?.filter((item) => item.id === validNotification.id).length, 1);
  assert.equal(restored.notificationHistory?.some((item) => item.targetTab === ('not-a-module' as never)), false);
});
