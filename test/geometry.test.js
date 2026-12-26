const test = require('node:test');
const assert = require('node:assert/strict');
const { positionOverlay } = require('../src/content/geometry.js');

test('positionOverlay places icon below-right of selection and accounts for scroll', () => {
  const pos = positionOverlay(
    { left: 100, right: 160, top: 40, bottom: 60 },
    { width: 36, height: 36 },
    { width: 800, height: 600, scrollX: 20, scrollY: 100 },
    'icon'
  );
  assert.deepEqual(pos, { left: 185, top: 165 });
});

test('positionOverlay clamps overflow on right and flips above when overflowing bottom', () => {
  const pos = positionOverlay(
    { left: 700, right: 790, top: 550, bottom: 580 },
    { width: 280, height: 140 },
    { width: 800, height: 600, scrollX: 0, scrollY: 0 },
    'box'
  );
  assert.deepEqual(pos, { left: 504, top: 402 });
});

test('positionOverlay clamps negative left and top inside viewport margins', () => {
  const pos = positionOverlay(
    { left: -40, right: -10, top: -90, bottom: -80 },
    { width: 200, height: 100 },
    { width: 800, height: 600, scrollX: 0, scrollY: 50 },
    'box'
  );
  assert.deepEqual(pos, { left: 16, top: 58 });
});
