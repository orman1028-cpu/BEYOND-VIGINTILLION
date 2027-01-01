import test from 'node:test';
import assert from 'node:assert/strict';
import { clampFloatingPosition, getAnchoredFloatingPosition, getNextFocusIndex, isEditableTarget } from './overlayA11y';

test('isEditableTarget protects inputs, textareas, selects, and contenteditable nodes', () => {
  assert.equal(isEditableTarget({ tagName: 'INPUT' }), true);
  assert.equal(isEditableTarget({ tagName: 'input' }), true);
  assert.equal(isEditableTarget({ tagName: 'TEXTAREA' }), true);
  assert.equal(isEditableTarget({ tagName: 'SELECT' }), true);
  assert.equal(isEditableTarget({ tagName: 'DIV', isContentEditable: true }), true);

  assert.equal(isEditableTarget({ tagName: 'BUTTON', isContentEditable: false }), false);
  assert.equal(isEditableTarget({ tagName: 'DIV' }), false);
  assert.equal(isEditableTarget(null), false);
});

test('getNextFocusIndex wraps cleanly across focusable items', () => {
  assert.equal(getNextFocusIndex(0, 0, 'next'), -1);
  assert.equal(getNextFocusIndex(-1, 4, 'next'), 0);
  assert.equal(getNextFocusIndex(-1, 4, 'prev'), 3);
  assert.equal(getNextFocusIndex(3, 4, 'next'), 0);
  assert.equal(getNextFocusIndex(0, 4, 'prev'), 3);
  assert.equal(getNextFocusIndex(2, 5, 'first'), 0);
  assert.equal(getNextFocusIndex(2, 5, 'last'), 4);
});

test('clampFloatingPosition prevents floating overlays from escaping viewport boundaries', () => {
  assert.deepEqual(
    clampFloatingPosition(450, 820, 224, 180, 390, 844, 8),
    { left: 158, top: 656 }
  );
  assert.deepEqual(
    clampFloatingPosition(-12, 2, 224, 180, 1440, 900, 8),
    { left: 8, top: 8 }
  );
});


test('getAnchoredFloatingPosition flips and clamps to the visual viewport', () => {
  const viewport = { left: 0, top: 0, width: 390, height: 700 };
  const nearBottom = { top: 630, right: 350, bottom: 660, left: 310 };
  assert.deepEqual(
    getAnchoredFloatingPosition(nearBottom, { width: 280, height: 190 }, viewport, {
      side: 'bottom', align: 'end', gap: 8, margin: 8,
    }),
    { left: 70, top: 432, side: 'top' }
  );

  const nearTop = { top: 12, right: 30, bottom: 40, left: 10 };
  assert.deepEqual(
    getAnchoredFloatingPosition(nearTop, { width: 250, height: 160 }, {
      left: 0, top: 0, width: 320, height: 560,
    }, { side: 'top', align: 'center', gap: 8, margin: 8 }),
    { left: 8, top: 48, side: 'bottom' }
  );

  assert.deepEqual(
    getAnchoredFloatingPosition(
      { top: 240, right: 380, bottom: 270, left: 340 },
      { width: 300, height: 140 },
      { left: 12, top: 80, width: 360, height: 500 },
      { side: 'bottom', align: 'end', margin: 8 }
    ),
    { left: 64, top: 278, side: 'bottom' }
  );
});
