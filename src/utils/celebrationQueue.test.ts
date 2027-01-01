import test from 'node:test';
import assert from 'node:assert/strict';
import { appendUniqueQueueItem, removeQueueHead } from './celebrationQueue';

test('celebration queue appends in FIFO order', () => {
  const first = { id: 'event-1', title: 'First' };
  const second = { id: 'event-2', title: 'Second' };
  const queue = appendUniqueQueueItem(appendUniqueQueueItem([], first), second);

  assert.deepEqual(queue, [first, second]);
});

test('celebration queue ignores a duplicate ID without replacing the queued item', () => {
  const original = { id: 'event-1', title: 'Original' };
  const duplicate = { id: 'event-1', title: 'Duplicate' };
  const queue = appendUniqueQueueItem([original], duplicate);

  assert.deepEqual(queue, [original]);
});

test('dismissing a celebration removes only the head item', () => {
  const queue = [
    { id: 'event-1', title: 'First' },
    { id: 'event-2', title: 'Second' },
    { id: 'event-3', title: 'Third' },
  ];

  assert.deepEqual(removeQueueHead(queue), [queue[1], queue[2]]);
  assert.deepEqual(removeQueueHead([]), []);
});
