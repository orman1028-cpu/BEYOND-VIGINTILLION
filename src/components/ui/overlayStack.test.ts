import test from 'node:test';
import assert from 'node:assert/strict';
import { OverlayStack, type OverlayStackEntryInput } from './overlayStack';

function entry(id: string, blocking = false): OverlayStackEntryInput {
  return {
    id,
    close: () => undefined,
    isBlocking: () => blocking,
    getContainer: () => null,
  };
}

test('the most recently registered overlay is topmost', () => {
  const stack = new OverlayStack();
  const first = stack.register(entry('first'));
  const second = stack.register(entry('second'));

  assert.equal(stack.getTopmost()?.id, 'second');
  assert.equal(stack.isTopmost('second'), true);
  assert.equal(stack.isTopmost('first'), false);

  second.unregister();
  assert.equal(stack.getTopmost()?.id, 'first');
  first.unregister();
  assert.equal(stack.getTopmost(), null);
});

test('the highest blocking overlay owns focus trapping beneath non-blocking layers', () => {
  const stack = new OverlayStack();
  stack.register(entry('modal-one', true));
  stack.register(entry('menu', false));
  stack.register(entry('modal-two', true));

  assert.equal(stack.getTopmost()?.id, 'modal-two');
  assert.equal(stack.getTopmostBlocking()?.id, 'modal-two');
  assert.equal(stack.hasBlocking(), true);
});

test('removing a lower overlay does not change the active top layer', () => {
  const stack = new OverlayStack();
  const lower = stack.register(entry('lower', true));
  stack.register(entry('upper', true));

  lower.unregister();
  assert.equal(stack.getTopmost()?.id, 'upper');
  assert.equal(stack.getBlockingSnapshot(), true);
});
