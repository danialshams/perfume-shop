import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyMenuDrag, menuProgress, settleMenuDrag } from '../lib/fertini-menu-gesture.ts';

test('waits for intent and ignores scrolling, outward edge drags and wrong-way closes', () => {
  assert.equal(classifyMenuDrag(-4, 3, false), 'pending');
  assert.equal(classifyMenuDrag(-24, 37, false), 'ignore');
  assert.equal(classifyMenuDrag(32, 1, false), 'ignore');
  assert.equal(classifyMenuDrag(-32, 1, true), 'ignore');
  assert.equal(classifyMenuDrag(-32, 4, false), 'drag');
  assert.equal(classifyMenuDrag(32, 4, true), 'drag');
});
test('tracks a right drawer from either direction and clamps at both ends', () => {
  assert.equal(menuProgress(-100, 400, false), .25);
  assert.equal(menuProgress(100, 400, true), .75);
  assert.equal(menuProgress(-700, 400, false), 1);
  assert.equal(menuProgress(700, 400, true), 0);
});
test('settles only after deliberate distance or a deliberate short flick', () => {
  assert.equal(settleMenuDrag(-32, 400, 180, false), false);
  assert.equal(settleMenuDrag(-145, 400, 500, false), true);
  assert.equal(settleMenuDrag(48, 400, 65, true), false);
  assert.equal(settleMenuDrag(20, 400, 25, true), true);
  assert.equal(settleMenuDrag(45, 600, 500, true), true);
});
