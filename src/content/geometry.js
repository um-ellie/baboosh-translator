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
    icon: { anchorX: 'right', gapX: 5, gapY: 5, marginX: 10, marginY: 10 }
  });

  function snapshotDocRect(rect, viewport = {}) {
    const scrollX = viewport.scrollX || 0;
    const scrollY = viewport.scrollY || 0;
    return {
      left: rect.left + scrollX,
      right: rect.right + scrollX,
      top: rect.top + scrollY,
      bottom: rect.bottom + scrollY
    };
  }

  function docRectToViewportRect(docRect, viewport = {}) {
    const scrollX = viewport.scrollX || 0;
    const scrollY = viewport.scrollY || 0;
    return {
      left: docRect.left - scrollX,
      right: docRect.right - scrollX,
      top: docRect.top - scrollY,
      bottom: docRect.bottom - scrollY
    };
  }

  function positionOverlay(anchorRect, overlaySize, viewport, presetOrOptions = 'icon') {
    const config =
      typeof presetOrOptions === 'string'
        ? PLACEMENT_PRESETS[presetOrOptions] || PLACEMENT_PRESETS.icon
        : { ...PLACEMENT_PRESETS.icon, ...presetOrOptions };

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

  function computeCardLayout({
    anchorDocRect,
    overlayWidth,
    naturalHeight,
    scrollHeight = naturalHeight,
    viewport,
    cardMode = 'sentence',
    sourceExpanded = false,
    hasCustomPosition = false,
    currentLeft = 12,
    currentTop = 12,
    options = {}
  }) {
    const marginX = options.marginX ?? 12;
    const marginY = options.marginY ?? 12;
    const gapX = options.gapX ?? 10;
    const gapY = options.gapY ?? 10;
    const minHeight = options.minHeight ?? 110;

    if (hasCustomPosition) {
      const maxAllowed = Math.max(120, viewport.height - marginY * 2);
      const constrained = scrollHeight > maxAllowed + 1;
      const effectiveHeight = Math.min(naturalHeight, maxAllowed);
      const clamped = clampDraggedPosition(
        currentLeft,
        currentTop,
        { width: overlayWidth, height: effectiveHeight },
        viewport,
        marginX
      );
      return {
        left: clamped.left,
        top: clamped.top,
        maxHeight: maxAllowed,
        constrained,
        placement: 'custom'
      };
    }

    const maxViewportHeight = Math.max(0, viewport.height - marginY * 2);
    const capHeight = sourceExpanded
      ? maxViewportHeight
      : cardMode === 'long'
        ? Math.max(220, Math.min(viewport.height * 0.62, 460))
        : naturalHeight;
    const desiredHeight = Math.min(naturalHeight, capHeight);
    const selectionRect = docRectToViewportRect(anchorDocRect, viewport);
    const pos = positionCardAvoidingSelection(
      selectionRect,
      { width: overlayWidth, height: desiredHeight },
      viewport,
      { gapX, gapY, marginX, marginY, minHeight }
    );
    if (sourceExpanded && pos.maxHeight < desiredHeight) {
      const width = Math.min(overlayWidth, Math.max(0, viewport.width - marginX * 2));
      const left = Math.max(marginX, Math.min(pos.left, Math.max(marginX, viewport.width - width - marginX)));
      const maxTop = Math.max(marginY, viewport.height - desiredHeight - marginY);
      const top = Math.max(marginY, Math.min(pos.top, maxTop));
      return {
        left,
        top,
        maxHeight: maxViewportHeight,
        constrained: naturalHeight > maxViewportHeight + 1,
        placement: pos.placement
      };
    }
    const maxAllowed = Math.min(pos.maxHeight, capHeight);
    return {
      left: pos.left,
      top: pos.top,
      maxHeight: maxAllowed,
      constrained: naturalHeight > maxAllowed + 1,
      placement: pos.placement
    };
  }

  return {
    PLACEMENT_PRESETS,
    snapshotDocRect,
    docRectToViewportRect,
    positionOverlay,
    classifyTextLength,
    clampDraggedPosition,
    positionCardAvoidingSelection,
    computeCardLayout
  };
});
