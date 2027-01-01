const i18n = globalThis.BabooshI18n;
const settingsCatalog = globalThis.BabooshSettings;
const translation = globalThis.BabooshTranslation;
const settingsStore = settingsCatalog.createSettingsStore();
const messenger = globalThis.BabooshMessaging.createMessageClient();
const geometry = globalThis.BabooshGeometry;
const cardControllerFactory = globalThis.BabooshCardController;
const icons = globalThis.BabooshIcons;
const fonts = globalThis.BabooshFonts;

const ICON_STROKE = 1.75;

let shadowHost = null;
let shadowRoot = null;
let floatingIcon = null;
let translateBox = null;
let selectedTextGlobal = '';
let selectionDebounceTimer = null;
let selectionIconEnabled = true;
let activeCleanup = null;
let activeController = null;

function cardIcon(name) {
  return icons.createIcon(name, document, 'bt-icon-svg', { strokeWidth: ICON_STROKE });
}

const audioButtons = globalThis.BabooshAudioPlayer.createAudioButtonRegistry({
  activeClass: 'is-playing',
  renderIdleIcon: () => cardIcon('volume'),
  renderPlayingIcon: () => icons.createEqualizer(document)
});

function applySelectionIconSetting(enabled) {
  selectionIconEnabled = enabled !== false;
  if (!selectionIconEnabled) {
    clearTimeout(selectionDebounceTimer);
    removeAllPopups();
  }
}

settingsStore
  .load()
  .then(items => {
    applySelectionIconSetting(items.showSelectionIcon);
  })
  .catch(() => {});

settingsStore.subscribe((_items, patch) => {
  if ('showSelectionIcon' in patch) {
    applySelectionIconSetting(patch.showSelectionIcon);
  }
});

const audioPlayer = globalThis.BabooshAudioPlayer.createAudioPlayer({
  fetchAudio: (text, lang) => messenger.getAudio(text, lang),
  onStateChange: ({ playing, key }) => {
    audioButtons.setPlaying(key, playing);
  }
});

function initShadowRoot() {
  if (shadowHost) return;
  shadowHost = document.createElement('div');
  shadowHost.id = 'baboosh-translator-host';
  shadowHost.style.cssText =
    'position: absolute; top: 0; left: 0; width: 0; height: 0; overflow: visible; background: transparent; border: none; box-shadow: none; padding: 0; margin: 0; z-index: 2147483647; pointer-events: none;';
  document.body.appendChild(shadowHost);

  shadowRoot = shadowHost.attachShadow({ mode: 'open' });

  const styleLink = document.createElement('link');
  styleLink.rel = 'stylesheet';
  styleLink.href = chrome.runtime.getURL('src/content/style.css');
  shadowRoot.appendChild(styleLink);

  if (fonts && typeof fonts.ensureContentFonts === 'function') {
    fonts.ensureContentFonts(document);
  }
}

function getViewport() {
  return {
    width: window.innerWidth,
    height: window.innerHeight,
    scrollX: window.scrollX,
    scrollY: window.scrollY
  };
}

function getLangDisplayName(code) {
  return settingsCatalog.getLanguageDisplayName(code, (key, fallback) =>
    i18n.getMessage(key, fallback)
  );
}

function applyElementDirection(element, lang, fallbackText = '') {
  return translation.applyElementDirection(element, lang, fallbackText, i18n);
}

function getUiDirection() {
  const uiLang =
    typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getUILanguage === 'function'
      ? chrome.i18n.getUILanguage()
      : 'en';
  return i18n.getDirection(uiLang);
}

document.addEventListener('selectionchange', () => {
  if (!messenger.isContextValid() || !selectionIconEnabled) {
    clearTimeout(selectionDebounceTimer);
    removeAllPopups();
    return;
  }
  clearTimeout(selectionDebounceTimer);
  selectionDebounceTimer = setTimeout(handleSelection, 200);
});

function handleSelection() {
  if (!selectionIconEnabled) {
    removeAllPopups();
    return;
  }
  const selection = window.getSelection();
  const text = selection ? selection.toString().trim() : '';

  if (!text) {
    if (!translateBox && floatingIcon) {
      floatingIcon.remove();
      floatingIcon = null;
    }
    return;
  }

  if (!selection || selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0);
  const rects = range.getClientRects();
  if (rects.length === 0) return;

  selectedTextGlobal = text;
  const lastRect = rects[rects.length - 1];
  const fullRect = range.getBoundingClientRect();
  if (translateBox) return;

  initShadowRoot();

  if (!floatingIcon) {
    floatingIcon = document.createElement('button');
    floatingIcon.id = 'baboosh-floating-icon';
    floatingIcon.type = 'button';
    floatingIcon.title = i18n.getMessage('extName', 'Baboosh Translate');
    floatingIcon.setAttribute('aria-label', i18n.getMessage('translateAction', 'Translate'));

    const iconImg = document.createElement('img');
    iconImg.src = chrome.runtime.getURL('src/assets/icon128.png');
    iconImg.alt = '';
    floatingIcon.appendChild(iconImg);

    shadowRoot.appendChild(floatingIcon);

    floatingIcon.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
      audioPlayer.unlock();
      showTranslationBox(fullRect);
    });

    floatingIcon.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      audioPlayer.unlock();
      showTranslationBox(fullRect);
    });
  }

  floatingIcon._babooshFullRect = fullRect;
  const pos = geometry.positionOverlay(lastRect, { width: 38, height: 38 }, getViewport(), 'icon');
  floatingIcon.style.left = `${pos.left}px`;
  floatingIcon.style.top = `${pos.top}px`;
}

function showTranslationBox(rect) {
  const anchorRect =
    floatingIcon && floatingIcon._babooshFullRect ? floatingIcon._babooshFullRect : rect;
  if (floatingIcon) {
    floatingIcon.remove();
    floatingIcon = null;
  }
  if (translateBox) {
    return;
  }

  const selectedText = selectedTextGlobal;
  const anchorDocRect = geometry.snapshotDocRect(anchorRect, getViewport());

  const labels = {
    extName: i18n.getMessage('extName', 'Baboosh Translate'),
    listenOriginal: i18n.getMessage('listenOriginal', 'Listen to original'),
    listenTranslation: i18n.getMessage('listenTranslation', 'Listen to translation'),
    stopAudio: i18n.getMessage('stopAudio', 'Stop audio'),
    copyTranslation: i18n.getMessage('copyTranslation', 'Copy translation'),
    copyOriginal: i18n.getMessage('copyOriginal', 'Copy original text'),
    copied: i18n.getMessage('copied', 'Copied!'),
    copyFailed: i18n.getMessage('copyFailed', 'Copy failed'),
    expandOriginal: i18n.getMessage('expandOriginal', 'Expand original text'),
    collapseOriginal: i18n.getMessage('collapseOriginal', 'Collapse original text'),
    pinCard: i18n.getMessage('pinCard', 'Pin card'),
    unpinCard: i18n.getMessage('unpinCard', 'Unpin card'),
    closeLabel: i18n.getMessage('closeLabel', 'Close'),
    retry: i18n.getMessage('retry', 'Try again'),
    dragHandle: i18n.getMessage('dragHandle', 'Drag card. Use arrow keys to move.'),
    changeTargetLang: i18n.getMessage('changeTargetLang', 'Change target language'),
    targetLangMenu: i18n.getMessage('targetLangMenu', 'Target language'),
    cardMoved: i18n.getMessage('cardMoved', 'Card moved'),
    errorTranslationFailed: i18n.getMessage('errorTranslationFailed', 'Translation error.')
  };

  let resizeRaf = 0;
  let announceRaf = 0;
  let langFocusRaf = 0;
  let announceTimer = null;
  let lastAnnouncement = '';
  let sourceOverflowObserver = null;
  let settingsLoaded = false;

  const initialMode = geometry.classifyTextLength(selectedText, '');

  translateBox = document.createElement('div');
  translateBox.id = 'baboosh-main-box';
  translateBox.dir = getUiDirection();
  translateBox.tabIndex = -1;
  translateBox.setAttribute('role', 'dialog');
  translateBox.setAttribute('aria-label', labels.extName);
  translateBox.classList.add(`kind-${initialMode}`, 'bt-scroller');

  // Polite live region for screen reader announcements (drag, copy)
  const liveRegion = document.createElement('div');
  liveRegion.className = 'bt-sr-only';
  liveRegion.setAttribute('role', 'status');
  liveRegion.setAttribute('aria-live', 'polite');

  function announce(message) {
    clearTimeout(announceTimer);
    if (announceRaf) {
      cancelAnimationFrame(announceRaf);
      announceRaf = 0;
    }
    let next = message;
    if (next === lastAnnouncement) next += '\u00A0';
    lastAnnouncement = next;
    liveRegion.textContent = '';
    announceRaf = requestAnimationFrame(() => {
      announceRaf = 0;
      if (translateBox) liveRegion.textContent = next;
    });
    announceTimer = setTimeout(() => {
      announceTimer = null;
      if (translateBox) liveRegion.textContent = '';
    }, 1800);
  }

  // Long text only: centered drag handle + Pin + Close
  const chromeRow = document.createElement('div');
  chromeRow.className = 'baboosh-chrome';
  chromeRow.hidden = initialMode !== 'long';

  const dragHandle = document.createElement('button');
  dragHandle.type = 'button';
  dragHandle.className = 'baboosh-drag-handle';
  dragHandle.title = labels.dragHandle;
  dragHandle.setAttribute('aria-label', labels.dragHandle);
  dragHandle.appendChild(cardIcon('grip'));

  const chromeActions = document.createElement('div');
  chromeActions.className = 'baboosh-chrome-actions';

  const pinBtn = document.createElement('button');
  pinBtn.type = 'button';
  pinBtn.className = 'baboosh-icon-btn';
  pinBtn.title = labels.pinCard;
  pinBtn.setAttribute('aria-label', labels.pinCard);
  pinBtn.setAttribute('aria-pressed', 'false');
  pinBtn.appendChild(cardIcon('pin'));

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'baboosh-icon-btn';
  closeBtn.title = labels.closeLabel;
  closeBtn.setAttribute('aria-label', labels.closeLabel);
  closeBtn.appendChild(cardIcon('close'));

  chromeActions.appendChild(pinBtn);
  chromeActions.appendChild(closeBtn);
  chromeRow.appendChild(dragHandle);
  chromeRow.appendChild(chromeActions);
  translateBox.appendChild(chromeRow);

  // Row 1: Source row (small, muted, single-line ellipsis -> expand on click + speaker)
  const sourceRow = document.createElement('div');
  sourceRow.className = 'baboosh-source-row';

  const sourceBody = document.createElement('div');
  sourceBody.className = 'baboosh-source-body';

  const sourcePlain = document.createElement('span');
  sourcePlain.className = 'baboosh-source-plain bt-bidi';
  sourcePlain.textContent = selectedText;
  applyElementDirection(sourcePlain, null, selectedText);

  const sourceToggle = document.createElement('button');
  sourceToggle.type = 'button';
  sourceToggle.className = 'baboosh-source-toggle bt-bidi';
  sourceToggle.hidden = true;
  sourceToggle.textContent = selectedText;
  sourceToggle.title = labels.expandOriginal;
  sourceToggle.setAttribute('aria-label', labels.expandOriginal);
  sourceToggle.setAttribute('aria-expanded', 'false');
  applyElementDirection(sourceToggle, null, selectedText);

  sourceBody.appendChild(sourcePlain);
  sourceBody.appendChild(sourceToggle);

  const sourceActions = document.createElement('div');
  sourceActions.className = 'baboosh-source-actions';

  const sourceAudioBtn = document.createElement('button');
  sourceAudioBtn.type = 'button';
  sourceAudioBtn.className = 'baboosh-icon-btn';
  sourceAudioBtn.title = labels.listenOriginal;
  sourceAudioBtn.setAttribute('aria-label', labels.listenOriginal);
  sourceAudioBtn.setAttribute('aria-pressed', 'false');
  const sourceAudioIcon = document.createElement('span');
  sourceAudioIcon.appendChild(cardIcon('volume'));
  sourceAudioBtn.appendChild(sourceAudioIcon);
  audioButtons.register('source', {
    button: sourceAudioBtn,
    iconSlot: sourceAudioIcon,
    playLabel: labels.listenOriginal,
    stopLabel: labels.stopAudio
  });

  const sourceCopyBtn = document.createElement('button');
  sourceCopyBtn.type = 'button';
  sourceCopyBtn.className = 'baboosh-icon-btn';
  sourceCopyBtn.title = labels.copyOriginal;
  sourceCopyBtn.setAttribute('aria-label', labels.copyOriginal);
  const sourceCopyIconSlot = document.createElement('span');
  sourceCopyIconSlot.appendChild(cardIcon('copy'));
  sourceCopyBtn.appendChild(sourceCopyIconSlot);

  sourceActions.appendChild(sourceAudioBtn);
  sourceActions.appendChild(sourceCopyBtn);
  sourceRow.appendChild(sourceBody);
  sourceRow.appendChild(sourceActions);
  translateBox.appendChild(sourceRow);

  // Row 2: Translation row (main largest text + speaker + copy)
  const translationRow = document.createElement('div');
  translationRow.className = 'baboosh-translation-row';

  const translationMain = document.createElement('div');
  translationMain.className = 'baboosh-translation-main';

  const translationActions = document.createElement('div');
  translationActions.className = 'baboosh-translation-actions';

  const targetAudioBtn = document.createElement('button');
  targetAudioBtn.type = 'button';
  targetAudioBtn.className = 'baboosh-icon-btn';
  targetAudioBtn.disabled = true;
  targetAudioBtn.title = labels.listenTranslation;
  targetAudioBtn.setAttribute('aria-label', labels.listenTranslation);
  targetAudioBtn.setAttribute('aria-pressed', 'false');
  const targetAudioIcon = document.createElement('span');
  targetAudioIcon.appendChild(cardIcon('volume'));
  targetAudioBtn.appendChild(targetAudioIcon);
  audioButtons.register('target', {
    button: targetAudioBtn,
    iconSlot: targetAudioIcon,
    playLabel: labels.listenTranslation,
    stopLabel: labels.stopAudio
  });

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'baboosh-icon-btn';
  copyBtn.disabled = true;
  copyBtn.title = labels.copyTranslation;
  copyBtn.setAttribute('aria-label', labels.copyTranslation);
  const copyIconSlot = document.createElement('span');
  copyIconSlot.appendChild(cardIcon('copy'));
  copyBtn.appendChild(copyIconSlot);

  translationActions.appendChild(targetAudioBtn);
  translationActions.appendChild(copyBtn);
  translationRow.appendChild(translationMain);
  translationRow.appendChild(translationActions);
  translateBox.appendChild(translationRow);

  // Row 3: Bottom direction trigger + expandable target language list
  const bottomRow = document.createElement('div');
  bottomRow.className = 'baboosh-bottom';

  const dirTrigger = document.createElement('button');
  dirTrigger.type = 'button';
  dirTrigger.className = 'baboosh-dir-trigger';
  dirTrigger.title = labels.changeTargetLang;
  dirTrigger.setAttribute('aria-expanded', 'false');
  dirTrigger.setAttribute('aria-controls', 'baboosh-lang-list');

  const dirPair = document.createElement('span');
  dirPair.className = 'baboosh-dir-pair';
  const dirSourceCode = document.createElement('span');
  const dirArrow = document.createElement('span');
  dirArrow.className = 'baboosh-dir-arrow';
  dirArrow.setAttribute('aria-hidden', 'true');
  dirArrow.textContent = '→';
  const dirTargetName = document.createElement('span');
  dirPair.appendChild(dirSourceCode);
  dirPair.appendChild(dirArrow);
  dirPair.appendChild(dirTargetName);

  const dirChevron = document.createElement('span');
  dirChevron.className = 'baboosh-dir-chevron';
  dirChevron.appendChild(cardIcon('chevronDown'));

  dirTrigger.appendChild(dirPair);
  dirTrigger.appendChild(dirChevron);

  const langList = document.createElement('div');
  langList.id = 'baboosh-lang-list';
  langList.className = 'baboosh-lang-list bt-scroller';
  langList.setAttribute('role', 'listbox');
  langList.setAttribute('aria-label', labels.targetLangMenu);
  langList.hidden = true;

  const langOptionButtons = [];
  for (const lang of settingsCatalog.SUPPORTED_LANGUAGES) {
    const opt = document.createElement('button');
    opt.type = 'button';
    opt.className = 'baboosh-lang-option';
    opt.setAttribute('role', 'option');
    opt.setAttribute('data-lang-code', lang.code);
    const displayLabel = i18n.getMessage(lang.messageKey, lang.label);
    opt.setAttribute('aria-selected', 'false');
    opt.title = displayLabel;

    const textSpan = document.createElement('span');
    textSpan.textContent = displayLabel;
    const checkSpan = document.createElement('span');
    checkSpan.className = 'baboosh-lang-check';
    checkSpan.appendChild(cardIcon('check'));

    opt.appendChild(textSpan);
    opt.appendChild(checkSpan);
    opt.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      controller.selectTargetLanguage(lang.code);
      dirTrigger.focus({ preventScroll: true });
    });
    langOptionButtons.push(opt);
    langList.appendChild(opt);
  }

  bottomRow.appendChild(dirTrigger);
  bottomRow.appendChild(langList);
  translateBox.appendChild(bottomRow);
  translateBox.appendChild(liveRegion);

  function syncCardMode(state) {
    translateBox.classList.remove('kind-word', 'kind-sentence', 'kind-long');
    translateBox.classList.add(`kind-${state.cardMode}`);
    chromeRow.hidden = state.cardMode !== 'long';
  }

  function syncSourceOverflow(state) {
    if (!translateBox) return;
    if (state.sourceExpanded) {
      translateBox.classList.add('is-source-expanded');
      sourcePlain.hidden = true;
      sourceToggle.hidden = false;
      sourceToggle.classList.add('is-expanded');
      sourceToggle.setAttribute('aria-expanded', 'true');
      sourceToggle.setAttribute('aria-label', labels.collapseOriginal);
      sourceToggle.title = labels.collapseOriginal;
      sourceRow.classList.add('is-expanded');
      return;
    }

    translateBox.classList.remove('is-source-expanded');
    sourceRow.classList.remove('is-expanded');
    sourceToggle.classList.remove('is-expanded');
    sourceToggle.setAttribute('aria-expanded', 'false');
    sourceToggle.setAttribute('aria-label', labels.expandOriginal);
    sourceToggle.title = labels.expandOriginal;

    // Measure overflow against the single-line plain span.
    sourcePlain.hidden = false;
    sourceToggle.hidden = true;
    const isOverflowing =
      sourcePlain.scrollWidth > sourcePlain.clientWidth + 1 || state.sourceText.includes('\n');

    if (isOverflowing) {
      sourcePlain.hidden = true;
      sourceToggle.hidden = false;
    }
  }

  function syncDirectionUI(state) {
    if (!settingsLoaded && state.status === 'loading') {
      dirSourceCode.textContent = '';
      dirTargetName.textContent = '';
      dirArrow.hidden = true;
      return;
    }
    dirArrow.hidden = false;
    const fallbackSrcCode = i18n.isRtlText(state.sourceText) ? 'FA' : 'AUTO';
    const srcCode = state.detectedSourceLang
      ? translation.formatLangCode(state.detectedSourceLang)
      : fallbackSrcCode;
    const previewTarget = translation.resolveTargetLanguage(
      state.sourceText,
      state.configuredTargetLang,
      i18n.isRtlText
    );
    const tgtCode = state.finalTargetLang || previewTarget;
    const tgtName = getLangDisplayName(tgtCode);

    dirSourceCode.textContent = srcCode;
    dirTargetName.textContent = tgtName;
    dirTrigger.setAttribute('aria-label', `${srcCode} → ${tgtName}. ${labels.changeTargetLang}`);

    for (const opt of langOptionButtons) {
      const selected = opt.getAttribute('data-lang-code') === state.configuredTargetLang;
      opt.setAttribute('aria-selected', String(selected));
    }
  }

  function syncPinUI(state) {
    pinBtn.classList.toggle('is-pinned', state.isPinned);
    pinBtn.setAttribute('aria-pressed', String(state.isPinned));
    const label = state.isPinned ? labels.unpinCard : labels.pinCard;
    pinBtn.title = label;
    pinBtn.setAttribute('aria-label', label);
  }

  function syncLangMenuUI(state) {
    langList.hidden = !state.langMenuOpen;
    dirTrigger.setAttribute('aria-expanded', String(state.langMenuOpen));
  }

  function renderLoading() {
    const box = document.createElement('div');
    box.className = 'baboosh-loading';

    const catImg = document.createElement('img');
    catImg.className = 'baboosh-loading-cat';
    catImg.src = chrome.runtime.getURL('src/assets/icon48.png');
    catImg.alt = '';

    const col = document.createElement('div');
    col.className = 'baboosh-sk-col';
    const sk1 = document.createElement('div');
    sk1.className = 'baboosh-sk wide';
    const sk2 = document.createElement('div');
    sk2.className = 'baboosh-sk mid';
    col.appendChild(sk1);
    col.appendChild(sk2);

    box.appendChild(catImg);
    box.appendChild(col);
    translationMain.replaceChildren(box);

    targetAudioBtn.disabled = true;
    copyBtn.disabled = true;
  }

  function renderError(message, canRetry) {
    const box = document.createElement('div');
    box.className = 'baboosh-error';

    const p = document.createElement('p');
    p.className = 'baboosh-error-text';
    p.textContent = message;
    box.appendChild(p);

    if (canRetry) {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'baboosh-retry-btn';
      retryBtn.title = labels.retry;
      retryBtn.setAttribute('aria-label', labels.retry);
      retryBtn.appendChild(cardIcon('retry'));
      const rtSpan = document.createElement('span');
      rtSpan.textContent = labels.retry;
      retryBtn.appendChild(rtSpan);
      retryBtn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        controller.retry();
      });
      box.appendChild(retryBtn);
    }

    translationMain.replaceChildren(box);
    targetAudioBtn.disabled = true;
    copyBtn.disabled = true;
    repositionCard();
  }

  function renderTranslationResult(state) {
    const targetTextEl = document.createElement('div');
    targetTextEl.className = 'baboosh-target-text bt-bidi bt-scroller';
    targetTextEl.textContent = state.targetText;
    applyElementDirection(targetTextEl, state.finalTargetLang, state.targetText);
    translationMain.replaceChildren(targetTextEl);

    sourcePlain.textContent = state.sourceText;
    sourceToggle.textContent = state.sourceText;
    applyElementDirection(sourcePlain, state.detectedSourceLang, state.sourceText);
    applyElementDirection(sourceToggle, state.detectedSourceLang, state.sourceText);

    syncCardMode(state);
    syncPinUI(state);
    syncDirectionUI(state);
    targetAudioBtn.disabled = false;
    copyBtn.disabled = false;

    requestAnimationFrame(() => {
      if (!translateBox) return;
      const latest = controller.getState();
      syncSourceOverflow(latest);
      repositionCard(latest);
    });
  }

  function applyClampedPosition(left, top) {
    if (!translateBox) return;
    const clamped = geometry.clampDraggedPosition(
      left,
      top,
      { width: translateBox.offsetWidth, height: translateBox.offsetHeight },
      getViewport(),
      12
    );
    translateBox.style.left = `${clamped.left}px`;
    translateBox.style.top = `${clamped.top}px`;
  }

  function repositionCard(state = controller.getState()) {
    if (!translateBox) return;
    const vp = getViewport();
    // Temporarily lift maxHeight so we measure the card's true natural height.
    translateBox.style.maxHeight = '';
    translateBox.classList.remove('is-constrained');
    const layout = geometry.computeCardLayout({
      anchorDocRect,
      overlayWidth: translateBox.offsetWidth,
      naturalHeight: translateBox.offsetHeight,
      scrollHeight: translateBox.scrollHeight,
      viewport: vp,
      cardMode: state.cardMode,
      sourceExpanded: state.sourceExpanded,
      hasCustomPosition: state.hasCustomPosition,
      currentLeft: parseFloat(translateBox.style.left) || 12,
      currentTop: parseFloat(translateBox.style.top) || 12,
      options: { gapX: 10, gapY: 10, marginX: 12, marginY: 12, minHeight: 110 }
    });
    translateBox.classList.toggle('is-constrained', layout.constrained);
    translateBox.style.maxHeight = `${layout.maxHeight}px`;
    translateBox.style.left = `${layout.left}px`;
    translateBox.style.top = `${layout.top}px`;
  }

  const controller = cardControllerFactory.createCardController({
    initialText: selectedText,
    settingsStore,
    messenger,
    audioPlayer,
    geometry,
    canRetryError: translation.canRetryTranslationError,
    defaultErrorMessage: labels.errorTranslationFailed,
    onClose: removeAllPopups,
    onStateChange: (state, reason) => {
      if (!translateBox) return;
      if (reason === 'loading') {
        renderLoading();
        syncDirectionUI(state);
        repositionCard(state);
      } else if (reason === 'result') {
        settingsLoaded = true;
        renderTranslationResult(state);
      } else if (reason === 'error') {
        renderError(state.errorMessage, state.canRetry);
      } else if (reason === 'settings') {
        settingsLoaded = true;
        syncDirectionUI(state);
        syncLangMenuUI(state);
      } else if (reason === 'external-language' || reason === 'language') {
        syncDirectionUI(state);
        syncLangMenuUI(state);
      } else if (reason === 'source-expanded') {
        syncSourceOverflow(state);
        repositionCard(state);
      } else if (reason === 'lang-menu') {
        syncLangMenuUI(state);
        repositionCard(state);
        if (langFocusRaf) {
          cancelAnimationFrame(langFocusRaf);
          langFocusRaf = 0;
        }
        if (state.langMenuOpen) {
          const activeOpt =
            langOptionButtons.find(
              opt => opt.getAttribute('data-lang-code') === state.configuredTargetLang
            ) || langOptionButtons[0];
          if (activeOpt) {
            langFocusRaf = requestAnimationFrame(() => {
              langFocusRaf = 0;
              if (translateBox && controller.getState().langMenuOpen) {
                activeOpt.focus({ preventScroll: true });
              }
            });
          }
        }
      } else if (reason === 'pin') {
        syncPinUI(state);
      }
    }
  });
  activeController = controller;

  // Mount card & initialize UI
  const initialState = controller.getState();
  syncDirectionUI(initialState);
  renderLoading();
  shadowRoot.appendChild(translateBox);
  repositionCard(initialState);
  syncSourceOverflow(initialState);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (translateBox) {
        const latest = controller.getState();
        syncSourceOverflow(latest);
        repositionCard(latest);
      }
    }).catch(() => {});
  }
  translateBox.focus({ preventScroll: true });

  // Events
  translateBox.addEventListener('mousedown', e => e.stopPropagation());

  closeBtn.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    removeAllPopups();
  });

  pinBtn.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    controller.togglePinned();
  });

  sourceToggle.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    controller.toggleSourceExpanded();
  });

  sourceAudioBtn.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    const state = controller.getState();
    audioButtons.toggleOrPlay('source', audioPlayer, () => ({
      text: state.sourceText,
      lang: state.detectedSourceLang
    }));
  });

  targetAudioBtn.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    const state = controller.getState();
    audioButtons.toggleOrPlay('target', audioPlayer, () => ({
      text: state.targetText,
      lang: state.finalTargetLang
    }));
  });

  function createCardCopyFeedback(button, iconSlot, defaultLabel) {
    return translation.createCopyFeedback({
      delayMs: 1600,
      onResult: ok => {
        if (ok) {
          button.classList.add('is-active');
          iconSlot.replaceChildren(cardIcon('check'));
          button.title = labels.copied;
          button.setAttribute('aria-label', labels.copied);
          announce(labels.copied);
        } else {
          button.title = labels.copyFailed;
          button.setAttribute('aria-label', labels.copyFailed);
          announce(labels.copyFailed);
        }
      },
      onReset: () => {
        button.classList.remove('is-active');
        iconSlot.replaceChildren(cardIcon('copy'));
        button.title = defaultLabel;
        button.setAttribute('aria-label', defaultLabel);
      }
    });
  }

  const sourceCopyFeedback = createCardCopyFeedback(
    sourceCopyBtn,
    sourceCopyIconSlot,
    labels.copyOriginal
  );
  const copyFeedback = createCardCopyFeedback(copyBtn, copyIconSlot, labels.copyTranslation);

  sourceCopyBtn.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    const text = controller.getState().sourceText;
    if (!text) return;
    sourceCopyFeedback.copy(text);
  });

  copyBtn.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    const text = controller.getState().targetText;
    if (!text) return;
    copyFeedback.copy(text);
  });

  dirTrigger.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    controller.toggleLangMenu();
  });

  langList.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      controller.setLangMenuOpen(false);
      dirTrigger.focus({ preventScroll: true });
      return;
    }
    const idx = langOptionButtons.indexOf(shadowRoot.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = langOptionButtons[(idx + 1 + langOptionButtons.length) % langOptionButtons.length];
      if (next) next.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = langOptionButtons[(idx - 1 + langOptionButtons.length) % langOptionButtons.length];
      if (prev) prev.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      langOptionButtons[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      langOptionButtons[langOptionButtons.length - 1]?.focus();
    }
  });

  // Drag handle: pointer drag + arrow key movement
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragMoved = false;

  dragHandle.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !translateBox) return;
    e.preventDefault();
    e.stopPropagation();
    const boxRect = translateBox.getBoundingClientRect();
    dragOffsetX = e.clientX - boxRect.left;
    dragOffsetY = e.clientY - boxRect.top;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragMoved = false;
    dragHandle.setPointerCapture(e.pointerId);
    dragHandle.classList.add('is-dragging');
  });

  dragHandle.addEventListener('pointermove', e => {
    if (!dragHandle.hasPointerCapture(e.pointerId) || !translateBox) return;
    if (!dragMoved && Math.abs(e.clientX - dragStartX) < 1 && Math.abs(e.clientY - dragStartY) < 1) {
      return;
    }
    dragMoved = true;
    controller.markCustomPosition();
    applyClampedPosition(e.clientX - dragOffsetX, e.clientY - dragOffsetY);
  });

  const endDrag = () => {
    dragHandle.classList.remove('is-dragging');
  };
  dragHandle.addEventListener('lostpointercapture', endDrag);
  dragHandle.addEventListener('pointerup', () => {
    endDrag();
    if (dragMoved) {
      dragMoved = false;
      announce(labels.cardMoved);
    }
  });
  dragHandle.addEventListener('pointercancel', () => {
    dragMoved = false;
    endDrag();
  });

  dragHandle.addEventListener('keydown', e => {
    if (!translateBox) return;
    const step = e.shiftKey ? 48 : 16;
    const boxRect = translateBox.getBoundingClientRect();
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;

    e.preventDefault();
    e.stopPropagation();
    controller.markCustomPosition();
    applyClampedPosition(boxRect.left + dx, boxRect.top + dy);
    announce(labels.cardMoved);
  });

  // Document listeners active only while card is open
  const onDocKeydown = e => {
    if (e.key !== 'Escape' || !translateBox) return;
    e.preventDefault();
    e.stopPropagation();
    if (controller.handleEscape() === 'menu-closed') {
      dirTrigger.focus({ preventScroll: true });
    }
  };

  const onDocMousedown = e => {
    if (!translateBox) return;
    if (shadowHost && e.composedPath().includes(shadowHost)) return;
    controller.handleOutsideClick();
  };

  let pendingOverflowSync = false;
  const scheduleReposition = e => {
    if (
      e &&
      e.type === 'scroll' &&
      shadowHost &&
      (e.target === shadowHost ||
        (typeof e.composedPath === 'function' && e.composedPath().includes(shadowHost)))
    ) {
      return;
    }
    if (e && e.type === 'resize') {
      pendingOverflowSync = true;
    }
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      if (!translateBox) return;
      const latest = controller.getState();
      if (pendingOverflowSync) {
        pendingOverflowSync = false;
        syncSourceOverflow(latest);
      }
      repositionCard(latest);
    });
  };

  const unsubscribeCardSettings = settingsStore.subscribe((_items, patch) => {
    if (!translateBox || !patch.targetLang) return;
    controller.applyExternalTargetLang(patch.targetLang);
  });

  document.addEventListener('keydown', onDocKeydown, true);
  document.addEventListener('mousedown', onDocMousedown);
  window.addEventListener('resize', scheduleReposition);
  window.addEventListener('scroll', scheduleReposition, true);

  if (typeof ResizeObserver === 'function') {
    sourceOverflowObserver = new ResizeObserver(() => {
      if (translateBox && !controller.getState().sourceExpanded) {
        syncSourceOverflow(controller.getState());
      }
    });
    sourceOverflowObserver.observe(sourceBody);
  }

  activeCleanup = () => {
    clearTimeout(announceTimer);
    sourceCopyFeedback.dispose();
    copyFeedback.dispose();
    unsubscribeCardSettings();
    document.removeEventListener('keydown', onDocKeydown, true);
    document.removeEventListener('mousedown', onDocMousedown);
    window.removeEventListener('resize', scheduleReposition);
    window.removeEventListener('scroll', scheduleReposition, true);
    if (sourceOverflowObserver) {
      sourceOverflowObserver.disconnect();
      sourceOverflowObserver = null;
    }
    if (resizeRaf) {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = 0;
    }
    if (announceRaf) {
      cancelAnimationFrame(announceRaf);
      announceRaf = 0;
    }
    if (langFocusRaf) {
      cancelAnimationFrame(langFocusRaf);
      langFocusRaf = 0;
    }
  };

  // Load saved settings (targetLang + auto audio) then translate
  controller.start();
}

function removeAllPopups() {
  if (activeController) {
    activeController.destroy();
    activeController = null;
  }
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
  audioPlayer.stop();
  audioButtons.clear();
  if (floatingIcon) {
    floatingIcon.remove();
    floatingIcon = null;
  }
  if (translateBox) {
    translateBox.remove();
    translateBox = null;
  }
}
