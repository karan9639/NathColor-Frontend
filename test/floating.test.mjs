import test from 'node:test';
import assert from 'node:assert/strict';
import { placePanel } from '../src/utils/floating.js';

const view = (width, height) => ({ left: 0, top: 0, width, height }), button = (left, top) => ({ left, top, width: 80, height: 36 }), menu = { width: 330, height: 460 };

test('a dropdown is always completely inside the window, on every screen and for every place of its button', () => {
  for (const [w, h] of [[1360, 900], [1024, 768], [768, 1024], [390, 844], [320, 568], [844, 390]])
    for (let left = 0; left <= w - 80; left += 40) for (let top = 0; top <= h - 36; top += 40) {
      const at = placePanel(button(left, top), menu, view(w, h)), height = Math.min(menu.height, at.maxHeight), where = JSON.stringify([w, h, left, top, at]);
      assert.ok(at.left >= 8 && at.left + at.width <= w - 8, where);
      assert.ok(at.top >= 8 && at.top + height <= h - 8 + 1, where);
      assert.ok(at.maxHeight >= 120, where);
    }
});
test('it opens under its button and in line with it; without room below it opens above', () => {
  assert.deepEqual(placePanel(button(300, 100), menu, view(1360, 900)), { left: 300, top: 142, width: 330, maxHeight: 750 });
  assert.equal(placePanel(button(1200, 100), menu, view(1360, 900)).left, 1200 + 80 - 330);
  const up = placePanel(button(300, 800), menu, view(1360, 900));
  assert.equal(up.top + menu.height, 800 - 6);
});
test('a phone keyboard counts as space that is not there', () => {
  const at = placePanel(button(20, 200), menu, { left: 0, top: 120, width: 390, height: 400 });
  assert.ok(at.top >= 128 && at.top + Math.min(menu.height, at.maxHeight) <= 512);
});
