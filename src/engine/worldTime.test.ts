import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceWorldTime, createInitialWorldTimeState, getDeviceWorldTimeSnapshot } from './worldTime';

test('world clock follows the supplied device wall clock instead of a stale simulation tick', () => {
  const startedAt = new Date(2026, 11, 26, 8, 0, 0).getTime();
  const deviceNow = new Date(2026, 11, 26, 8, 51, 7).getTime();
  const state = {
    ...createInitialWorldTimeState(startedAt),
    elapsedSeconds: 3,
  };

  const snapshot = getDeviceWorldTimeSnapshot(state, deviceNow);

  assert.equal(snapshot.calendarTimestamp, deviceNow);
  assert.equal(snapshot.hour, 8);
  assert.equal(snapshot.minute, 51);
  assert.equal(snapshot.second, 7);
  assert.equal(snapshot.dayNumber, 1);
});

test('device clock advances while simulation state is unchanged or the app is offline', () => {
  const startedAt = new Date(2026, 11, 26, 8, 0, 0).getTime();
  const state = createInitialWorldTimeState(startedAt);
  const before = new Date(2026, 11, 26, 8, 51, 7).getTime();
  const after = before + 1000;

  const first = getDeviceWorldTimeSnapshot(state, before);
  const second = getDeviceWorldTimeSnapshot(state, after);

  assert.equal(first.second, 7);
  assert.equal(second.second, 8);
  assert.equal(second.calendarTimestamp - first.calendarTimestamp, 1000);
});

test('device-local clock crosses midnight without advancing the simulation day by itself', () => {
  const startedAt = new Date(2026, 11, 26, 23, 50, 0).getTime();
  const deviceNow = new Date(2026, 11, 27, 0, 10, 0).getTime();
  const snapshot = getDeviceWorldTimeSnapshot(createInitialWorldTimeState(startedAt), deviceNow);

  assert.equal(snapshot.dayNumber, 1);
  assert.equal(snapshot.hour, 0);
  assert.equal(snapshot.minute, 10);
});

test('simulation world day still advances from deterministic elapsed time', () => {
  const startedAt = new Date(2026, 11, 26, 8, 0, 0).getTime();
  const state = advanceWorldTime(createInitialWorldTimeState(startedAt), 86_400);
  const deviceNow = new Date(2026, 11, 27, 8, 0, 0).getTime();
  const snapshot = getDeviceWorldTimeSnapshot(state, deviceNow);

  assert.equal(snapshot.dayNumber, 2);
  assert.equal(snapshot.hour, 8);
});

test('day and night cycle uses the device-local hour boundaries', () => {
  const startedAt = new Date(2026, 11, 26, 0, 0, 0).getTime();
  const state = createInitialWorldTimeState(startedAt);
  const at = (hour: number) => getDeviceWorldTimeSnapshot(
    state,
    new Date(2026, 11, 26, hour, 0, 0).getTime()
  ).phase;

  assert.equal(at(4), 'night');
  assert.equal(at(5), 'dawn');
  assert.equal(at(7), 'day');
  assert.equal(at(17), 'dusk');
  assert.equal(at(19), 'night');
});
