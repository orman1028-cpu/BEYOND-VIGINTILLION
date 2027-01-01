import test from 'node:test';
import assert from 'node:assert/strict';
import { computeEconomy } from '../engine/economy';
import { buyBusiness, createInitialState, performClick } from '../engine/gameEngine';
import {
  appendNotification,
  countNotificationsByCategory,
  evaluateOnboardingSteps,
  filterCommandItems,
  filterNotifications,
  formatNotificationRelativeTime,
  inferNotificationCategory,
  inspectBackupText,
  markAllNotificationsRead,
  markNotificationRead,
  paginateItems,
  sortItems,
  type CommandItem,
  type NotificationItem,
} from './uiLogic';

test('filterCommandItems ranks exact and prefix matches across views and sectors', () => {
  const items: CommandItem[] = [
    { id: 'v-research', title: 'Research & Development', subtitle: 'R&D labs & tech tree', group: 'Views', keywords: ['science', 'tech'], tab: 'research' },
    { id: 's-tech', title: 'Technology & AI', subtitle: 'Sector #7', group: 'Sectors', keywords: ['software', 'compute'], tab: 'empire', sectorId: 'tech' },
    { id: 'a-save', title: 'Save Empire Now', subtitle: 'Write local checkpoint', group: 'Actions', keywords: ['checkpoint', 'backup'], actionId: 'save_now' },
  ];

  const techHits = filterCommandItems(items, 'tech');
  assert.equal(techHits.length, 2);
  assert.equal(techHits[0].id, 's-tech');

  const exactHits = filterCommandItems(items, 'research');
  assert.equal(exactHits[0].id, 'v-research');

  assert.equal(filterCommandItems(items, 'nonexistent-xyz').length, 0);
});

test('sortItems and paginateItems handle numeric sorting and page bounds safely', () => {
  const rows = [
    { name: 'Energy', net: 250 },
    { name: 'Food', net: 50 },
    { name: 'Aerospace', net: 900 },
  ];

  const desc = sortItems(rows, (r) => r.net, 'desc');
  assert.deepEqual(desc.map((r) => r.name), ['Aerospace', 'Energy', 'Food']);

  const asc = sortItems(rows, (r) => r.name, 'asc');
  assert.deepEqual(asc.map((r) => r.name), ['Aerospace', 'Energy', 'Food']);

  const page2 = paginateItems(desc, 2, 2);
  assert.equal(page2.totalPages, 2);
  assert.equal(page2.page, 2);
  assert.deepEqual(page2.items.map((r) => r.name), ['Food']);

  const clampedPage = paginateItems(desc, 99, 2);
  assert.equal(clampedPage.page, 2);
});

test('notification helpers bound history size, infer categories, and mark read', () => {
  assert.equal(inferNotificationCategory('Achievement unlocked: First Dollar'), 'milestone');
  assert.equal(inferNotificationCategory('Empire saved'), 'system');
  assert.equal(inferNotificationCategory('Treasury yield paid'), 'economy');

  let list: NotificationItem[] = [];
  for (let i = 1; i <= 5; i += 1) {
    list = appendNotification(
      list,
      {
        id: `n-${i}`,
        message: `Event ${i}`,
        category: i % 2 === 0 ? 'milestone' : 'system',
        tone: 'info',
        timestamp: i * 1000,
        read: false,
      },
      3
    );
  }
  assert.equal(list.length, 3);
  assert.equal(list[0].id, 'n-5');

  const duplicate = appendNotification(list, {
    id: 'n-5',
    message: 'Duplicate event',
    category: 'system',
    tone: 'info',
    timestamp: 6000,
    read: false,
  });
  assert.equal(duplicate.length, 3);
  assert.equal(duplicate[0].message, 'Event 5');

  const counts = countNotificationsByCategory(list);
  assert.deepEqual(counts, {
    all: 3,
    economy: 0,
    milestone: 1,
    system: 2,
    unread: 3,
  });

  const singleRead = markNotificationRead(list, 'n-5');
  assert.equal(singleRead[0].read, true);
  assert.equal(singleRead[1].read, false);
  assert.equal(filterNotifications(singleRead, 'all', true).length, 2);

  const milestones = filterNotifications(list, 'milestone');
  assert.equal(milestones.length, 1);

  const allRead = markAllNotificationsRead(list);
  assert.equal(allRead.every((n) => n.read), true);
  assert.equal(countNotificationsByCategory(allRead).unread, 0);

  assert.equal(formatNotificationRelativeTime(10_000, 35_000), 'Just now');
  assert.equal(formatNotificationRelativeTime(10_000, 10_000 + 4 * 60_000), '4m ago');
  assert.equal(formatNotificationRelativeTime(10_000, 10_000 + 3 * 3_600_000), '3h ago');
  assert.equal(formatNotificationRelativeTime(10_000, 10_000 + 2 * 86_400_000), '2d ago');
});

test('inspectBackupText detects empty, valid prefix, and malformed inputs', () => {
  assert.equal(inspectBackupText('').trimmedLength, 0);
  assert.equal(inspectBackupText('   ').looksFormatted, false);
  assert.equal(inspectBackupText('BV1:abc123').looksFormatted, true);
  assert.equal(inspectBackupText('eyJ2ZXJzaW9uIjozMSwiZGF0YSI6e319').looksFormatted, true);
  assert.equal(inspectBackupText('random-text').looksFormatted, false);
  assert.equal(inspectBackupText('random-text').charCount, 11);
});

test('evaluateOnboardingSteps reflects live game progression accurately', () => {
  const initial = createInitialState();
  const initialSteps = evaluateOnboardingSteps(initial, computeEconomy(initial));
  assert.equal(initialSteps.every((s) => !s.done), true);

  const clicked = performClick(initial).state;
  const afterClickSteps = evaluateOnboardingSteps(clicked, computeEconomy(clicked));
  assert.equal(afterClickSteps[0].done, true);
  assert.equal(afterClickSteps[1].done, false);

  const funded = { ...clicked, cash: { m: 3, e: 5 } };
  const buyRes = buyBusiness(funded, 'restaurant', 1);
  assert.equal(buyRes.ok, true);
  const afterBuySteps = evaluateOnboardingSteps(buyRes.state, computeEconomy(buyRes.state));
  assert.equal(afterBuySteps[1].done, true);
});
