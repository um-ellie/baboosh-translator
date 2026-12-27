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

  function classifyTextLength(sourceText = '', translationText = '') {
    const src = typeof sourceText === 'string' ? sourceText.trim() : '';
    const tr = typeof translationText === 'string' ? translationText.trim() : '';
    const hasParagraphBreak = text => /\n\s*\n/.test(text) || (text.match(/\n/g) || []).length >= 3;

    if (src.length > 160 || tr.length > 220 || hasParagraphBreak(src) || hasParagraphBreak(tr)) {
      return 'long';
    }
    const srcWords = src ? src.split(/\s+/).length : 0;
    if (src.length <= 28 && srcWords <= 2 && !src.includes('\n') && !tr.includes('\n') && tr.length <= 60) {
      return 'word';
    }
    return 'sentence';
  }

  function clampDraggedPosition(left, top, overlaySize, viewport, margin = 12) {
    const maxLeft = Math.max(margin, viewport.width - overlaySize.width - margin);
    const maxTop = Math.max(margin, viewport.height - overlaySize.height - margin);
    return {
      left: Math.max(margin, Math.min(left, maxLeft)),
      top: Math.max(margin, Math.min(top, maxTop))
    };
  }

  function positionCardAvoidingSelection(selectionRect, overlaySize, viewport, options = {}) {
    const gapX = options.gapX ?? 10;
    const gapY = options.gapY ?? 10;
    const marginX = options.marginX ?? 12;
    const marginY = options.marginY ?? 12;
    const minHeight = options.minHeight ?? 110;

    const vw = viewport.width;
    const vh = viewport.height;
    const width = Math.min(overlaySize.width, Math.max(0, vw - marginX * 2));
    const height = overlaySize.height;

    const clampedLeft = Math.max(marginX, Math.min(selectionRect.left, Math.max(marginX, vw - width - marginX)));
    const spaceBelow = Math.max(0, vh - marginY - (selectionRect.bottom + gapY));
    const spaceAbove = Math.max(0, selectionRect.top - gapY - marginY);
    const spaceRight = Math.max(0, vw - marginX - (selectionRect.right + gapX));
    const spaceLeft = Math.max(0, selectionRect.left - gapX - marginX);

    if (height <= spaceBelow) {
      return {
        left: clampedLeft,
        top: selectionRect.bottom + gapY,
        maxHeight: Math.max(minHeight, spaceBelow),
        placement: 'below'
      };
    }

    if (height <= spaceAbove) {
      return {
        left: clampedLeft,
        top: selectionRect.top - gapY - height,
        maxHeight: Math.max(minHeight, spaceAbove),
        placement: 'above'
      };
    }

    if (width <= spaceRight || width <= spaceLeft) {
      const placeRight = spaceRight >= spaceLeft;
      const sideMaxHeight = Math.max(minHeight, vh - marginY * 2);
      const effectiveHeight = Math.min(height, sideMaxHeight);
      const sideTop = Math.max(marginY, Math.min(selectionRect.top, Math.max(marginY, vh - effectiveHeight - marginY)));
      return {
        left: placeRight ? selectionRect.right + gapX : selectionRect.left - gapX - width,
        top: sideTop,
        maxHeight: sideMaxHeight,
        placement: placeRight ? 'right' : 'left'
      };
    }

    if (spaceBelow >= spaceAbove) {
      const maxHeight = Math.max(0, spaceBelow);
      return {
        left: clampedLeft,
        top: selectionRect.bottom + gapY,
        maxHeight,
        placement: 'below'
      };
    }

    const maxHeight = Math.max(0, spaceAbove);
    const effectiveHeight = Math.min(height, maxHeight);
    return {
      left: clampedLeft,
      top: Math.max(marginY, selectionRect.top - gapY - effectiveHeight),
      maxHeight,
      placement: 'above'
    };
  }

  return {
    PLACEMENT_PRESETS,
    positionOverlay,
    classifyTextLength,
    clampDraggedPosition,
    positionCardAvoidingSelection
  };
});
