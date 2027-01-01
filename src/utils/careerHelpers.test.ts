import test from 'node:test';
import assert from 'node:assert/strict';
import { fromNumber } from '../engine/bigNum';
import type { CareerPayrollEntry } from '../engine/types';
import {
  filterPayrollEntries,
  formatShiftDuration,
  getSuggestedTabForAction,
  paginatePayrollEntries,
} from './careerHelpers';

function makeEntry(id: number, overrides: Partial<CareerPayrollEntry> = {}): CareerPayrollEntry {
  return {
    id: `entry-${id}`,
    dayNumber: id,
    event: 'base-shift',
    description: `Shift ${id}`,
    amount: fromNumber(100 * id),
    timestamp: Date.UTC(2026, 0, id),
    attendanceStatus: id % 2 === 0 ? 'on-time' : 'late',
    overtime: id % 3 === 0,
    ...overrides,
  };
}

test('filterPayrollEntries reverses chronological order and filters accurately', () => {
  const entries = [makeEntry(1), makeEntry(2), makeEntry(3), makeEntry(4)];
  const all = filterPayrollEntries(entries, 'all');
  assert.deepEqual(all.map((e) => e.dayNumber), [4, 3, 2, 1]);

  const onTime = filterPayrollEntries(entries, 'on-time');
  assert.deepEqual(onTime.map((e) => e.dayNumber), [4, 2]);

  const late = filterPayrollEntries(entries, 'late');
  assert.deepEqual(late.map((e) => e.dayNumber), [3, 1]);

  const overtime = filterPayrollEntries(entries, 'overtime');
  assert.deepEqual(overtime.map((e) => e.dayNumber), [3]);
});

test('paginatePayrollEntries clamps out-of-range pages and bounds page items', () => {
  const entries = Array.from({ length: 14 }, (_, idx) => makeEntry(idx + 1));
  const p1 = paginatePayrollEntries(entries, 1, 6);
  assert.equal(p1.totalPages, 3);
  assert.equal(p1.items.length, 6);
  assert.equal(p1.startIndex, 0);
  assert.equal(p1.endIndex, 6);

  const p3 = paginatePayrollEntries(entries, 99, 6);
  assert.equal(p3.page, 3);
  assert.equal(p3.items.length, 2);
  assert.equal(p3.startIndex, 12);
  assert.equal(p3.endIndex, 14);

  const empty = paginatePayrollEntries([], 2, 6);
  assert.equal(empty.page, 1);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.items.length, 0);
});

test('formatShiftDuration formats hours and minutes cleanly', () => {
  assert.equal(formatShiftDuration(0), '0m 00s');
  assert.equal(formatShiftDuration(65), '1m 05s');
  assert.equal(formatShiftDuration(3660), '1h 01m');
  assert.equal(formatShiftDuration(8 * 3600), '8h 00m');
});

test('getSuggestedTabForAction maps blocker action to progression and shift actions to floor', () => {
  assert.equal(getSuggestedTabForAction('resolve-blocker'), 'progression');
  assert.equal(getSuggestedTabForAction('claim-missions'), 'floor');
  assert.equal(getSuggestedTabForAction('clock-in'), 'floor');
});
