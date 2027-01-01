const test = require('node:test');
const assert = require('node:assert/strict');
const {
  snapshotDocRect,
  docRectToViewportRect,
  positionOverlay,
  classifyTextLength,
  clampDraggedPosition,
  positionCardAvoidingSelection,
  computeCardLayout
} = require('../src/content/geometry.js');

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
    { anchorX: 'left', gapX: 0, gapY: 8, marginX: 16, marginY: 8 }
  );
  assert.deepEqual(pos, { left: 504, top: 402 });
});

test('positionOverlay clamps negative left and top inside viewport margins', () => {
  const pos = positionOverlay(
    { left: -40, right: -10, top: -90, bottom: -80 },
    { width: 200, height: 100 },
    { width: 800, height: 600, scrollX: 0, scrollY: 50 },
    { anchorX: 'left', gapX: 0, gapY: 8, marginX: 16, marginY: 8 }
  );
  assert.deepEqual(pos, { left: 16, top: 58 });
});

test('snapshotDocRect and docRectToViewportRect round-trip scroll offsets', () => {
  const rect = { left: 100, right: 200, top: 50, bottom: 80 };
  const vp = { width: 800, height: 600, scrollX: 40, scrollY: 300 };
  const docRect = snapshotDocRect(rect, vp);
  assert.deepEqual(docRect, { left: 140, right: 240, top: 350, bottom: 380 });
  assert.deepEqual(docRectToViewportRect(docRect, vp), rect);
});

test('computeCardLayout caps long cards and clamps custom dragged positions', () => {
  const vp = { width: 800, height: 600, scrollX: 0, scrollY: 100 };
  const anchorDocRect = { left: 100, right: 240, top: 180, bottom: 204 };

  const longLayout = computeCardLayout({
    anchorDocRect,
    overlayWidth: 380,
    naturalHeight: 700,
    viewport: vp,
    cardMode: 'long'
  });
  assert.equal(longLayout.constrained, true);
  assert.ok(longLayout.maxHeight <= 460);
  assert.ok(longLayout.maxHeight >= 220);

  const customLayout = computeCardLayout({
    anchorDocRect,
    overlayWidth: 320,
    naturalHeight: 650,
    scrollHeight: 650,
    viewport: vp,
    hasCustomPosition: true,
    currentLeft: -50,
    currentTop: 900
  });
  assert.equal(customLayout.placement, 'custom');
  assert.equal(customLayout.constrained, true);
  assert.equal(customLayout.left, 12);
  assert.equal(customLayout.maxHeight, 576);
  assert.equal(customLayout.top, 12);
});

test('computeCardLayout lets expanded source grow to viewport bounds without 460px cap', () => {
  const vp = { width: 1280, height: 800, scrollX: 0, scrollY: 0 };

  // Fits cleanly below selection even when taller than the collapsed 460px cap
  const fitsBelow = computeCardLayout({
    anchorDocRect: { left: 100, right: 500, top: 40, bottom: 70 },
    overlayWidth: 456,
    naturalHeight: 580,
    viewport: vp,
    cardMode: 'long',
    sourceExpanded: true
  });
  assert.equal(fitsBelow.constrained, false);
  assert.equal(fitsBelow.placement, 'below');
  assert.ok(fitsBelow.maxHeight >= 580);
  assert.ok(fitsBelow.top + 580 <= vp.height - 12);

  // Wide middle selection -> shifts inside viewport so expanded text fits without clipping
  const wideMiddle = computeCardLayout({
    anchorDocRect: { left: 80, right: 1200, top: 280, bottom: 420 },
    overlayWidth: 456,
    naturalHeight: 560,
    viewport: vp,
    cardMode: 'long',
    sourceExpanded: true
  });
  assert.equal(wideMiddle.constrained, false);
  assert.equal(wideMiddle.maxHeight, vp.height - 24);
  assert.ok(wideMiddle.top >= 12);
  assert.ok(wideMiddle.top + 560 <= vp.height - 12);
  assert.ok(wideMiddle.left >= 12);
  assert.ok(wideMiddle.left + 456 <= vp.width - 12);

  // Taller than viewport -> constrains strictly inside viewport margins
  const oversized = computeCardLayout({
    anchorDocRect: { left: 80, right: 1200, top: 280, bottom: 420 },
    overlayWidth: 456,
    naturalHeight: 1400,
    viewport: vp,
    cardMode: 'long',
    sourceExpanded: true
  });
  assert.equal(oversized.constrained, true);
  assert.equal(oversized.maxHeight, vp.height - 24);
  assert.equal(oversized.top, 12);

  // Tiny viewport never produces a maxHeight larger than viewport minus margins
  const tiny = computeCardLayout({
    anchorDocRect: { left: 10, right: 200, top: 20, bottom: 40 },
    overlayWidth: 456,
    naturalHeight: 300,
    viewport: { width: 320, height: 100, scrollX: 0, scrollY: 0 },
    cardMode: 'long',
    sourceExpanded: true
  });
  assert.equal(tiny.constrained, true);
  assert.equal(tiny.maxHeight, 76);
  assert.equal(tiny.top, 12);

  // Collapsed and dragged cards on tiny viewports also stay inside viewport margins
  const tinyCollapsed = computeCardLayout({
    anchorDocRect: { left: 10, right: 120, top: 20, bottom: 40 },
    overlayWidth: 160,
    naturalHeight: 300,
    viewport: { width: 600, height: 100, scrollX: 0, scrollY: 0 },
    cardMode: 'long',
    sourceExpanded: false
  });
  assert.equal(tinyCollapsed.constrained, true);
  assert.equal(tinyCollapsed.maxHeight, 76);

  const tinyCustom = computeCardLayout({
    anchorDocRect: { left: 10, right: 120, top: 20, bottom: 40 },
    overlayWidth: 160,
    naturalHeight: 300,
    scrollHeight: 300,
    viewport: { width: 600, height: 100, scrollX: 0, scrollY: 0 },
    hasCustomPosition: true,
    currentLeft: 20,
    currentTop: 20
  });
  assert.equal(tinyCustom.constrained, true);
  assert.equal(tinyCustom.maxHeight, 76);
});

test('classifyTextLength separates word, sentence, and long text', () => {
  assert.equal(classifyTextLength('Hello', 'سلام'), 'word');
  assert.equal(classifyTextLength('Good morning', 'صبح بخیر'), 'word');
  assert.equal(
    classifyTextLength('The quick brown fox jumps over the lazy dog.', 'روباه قهوه‌ای سریع.'),
    'sentence'
  );
  assert.equal(classifyTextLength('a'.repeat(161), 'short'), 'long');
  assert.equal(classifyTextLength('short', 'b'.repeat(221)), 'long');
  assert.equal(classifyTextLength('Line one\n\nLine two', 'خط یک\n\nخط دو'), 'long');
});

test('clampDraggedPosition keeps card inside viewport margins', () => {
  const vp = { width: 800, height: 600 };
  assert.deepEqual(clampDraggedPosition(-20, -10, { width: 300, height: 200 }, vp, 12), {
    left: 12,
    top: 12
  });
  assert.deepEqual(clampDraggedPosition(700, 500, { width: 300, height: 200 }, vp, 12), {
    left: 488,
    top: 388
  });
  assert.deepEqual(clampDraggedPosition(200, 150, { width: 300, height: 200 }, vp, 12), {
    left: 200,
    top: 150
  });
});

test('positionCardAvoidingSelection places below, flips above, or shrinks without covering selection', () => {
  const vp = { width: 800, height: 600 };

  // Plenty of space below
  const below = positionCardAvoidingSelection(
    { left: 100, right: 200, top: 80, bottom: 104 },
    { width: 320, height: 150 },
    vp
  );
  assert.equal(below.placement, 'below');
  assert.ok(below.top >= 104 + 10);
  assert.ok(below.top + 150 <= 600 - 12);

  // Near bottom -> flips above without covering selection
  const above = positionCardAvoidingSelection(
    { left: 100, right: 200, top: 480, bottom: 510 },
    { width: 320, height: 150 },
    vp
  );
  assert.equal(above.placement, 'above');
  assert.ok(above.top + 150 <= 480 - 10);

  // Middle selection + very tall card (e.g. expanded list) -> places to side instead of covering
  const side = positionCardAvoidingSelection(
    { left: 120, right: 320, top: 220, bottom: 380 },
    { width: 360, height: 420 },
    vp
  );
  assert.equal(side.placement, 'right');
  assert.ok(side.left >= 320 + 10);
  assert.ok(side.left + 360 <= 800 - 12);

  // Full-width middle selection + tall card -> clamps maxHeight to largest vertical gap
  const tight = positionCardAvoidingSelection(
    { left: 20, right: 780, top: 280, bottom: 360 },
    { width: 400, height: 420 },
    vp
  );
  assert.equal(tight.placement, 'above');
  assert.ok(tight.top >= 12);
  assert.ok(tight.maxHeight <= 280 - 10 - 12);
});
