(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.BabooshGeometry = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const PLACEMENT_PRESETS = Object.freeze({
    icon: { anchorX: 'right', gapX: 5, gapY: 5, marginX: 10, marginY: 10 },
    box: { anchorX: 'left', gapX: 0, gapY: 8, marginX: 16, marginY: 8 }
  });

  function positionOverlay(anchorRect, overlaySize, viewport, presetOrOptions = 'box') {
    const config =
      typeof presetOrOptions === 'string'
        ? PLACEMENT_PRESETS[presetOrOptions] || PLACEMENT_PRESETS.box
        : { ...PLACEMENT_PRESETS.box, ...presetOrOptions };

    const scrollX = viewport.scrollX || 0;
    const scrollY = viewport.scrollY || 0;
    const viewportRight = scrollX + viewport.width;
    const viewportBottom = scrollY + viewport.height;

    let left =
      config.anchorX === 'right'
        ? anchorRect.right + scrollX + config.gapX
        : anchorRect.left + scrollX + config.gapX;
    let top = anchorRect.bottom + scrollY + config.gapY;

    if (top + overlaySize.height > viewportBottom) {
      top = anchorRect.top + scrollY - overlaySize.height - config.gapY;
    }

    if (left + overlaySize.width > viewportRight) {
      left = viewportRight - overlaySize.width - config.marginX;
    }
    if (left < scrollX) {
      left = scrollX + config.marginX;
    }

    if (top < scrollY) {
      top = scrollY + config.marginY;
    }

    return { left, top };
  }

  return {
    PLACEMENT_PRESETS,
    positionOverlay
  };
});
