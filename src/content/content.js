const i18n = globalThis.BabooshI18n;
const settingsCatalog = globalThis.BabooshSettings;
const settingsStore = settingsCatalog.createSettingsStore();
const messenger = globalThis.BabooshMessaging.createMessageClient();
const geometry = globalThis.BabooshGeometry;
const icons = globalThis.BabooshIcons;
const fonts = globalThis.BabooshFonts;

const ICON_STROKE = 1.75;
const LANG_NAME_KEYS = Object.freeze({
  en: ['langNameEn', 'English'],
  fa: ['langNameFa', 'Persian'],
  it: ['langNameIt', 'Italian'],
  es: ['langNameEs', 'Spanish'],
  fr: ['langNameFr', 'French'],
  de: ['langNameDe', 'German'],
  'zh-CN': ['langNameZh', 'Chinese']
});

let shadowHost = null;
let shadowRoot = null;
let floatingIcon = null;
let translateBox = null;
let selectedTextGlobal = '';
let selectionDebounceTimer = null;
let activeCopyTimer = null;
let activeAnnounceTimer = null;
let selectionIconEnabled = true;
let activeCleanup = null;
let lastAnnouncement = '';
const audioButtons = new Map();

function cardIcon(name) {
  return icons.createIcon(name, document, 'bt-icon-svg', { strokeWidth: ICON_STROKE });
}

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

if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'sync') return;
    if (changes.showSelectionIcon) {
      applySelectionIconSetting(changes.showSelectionIcon.newValue);
    }
  });
}

const audioPlayer = globalThis.BabooshAudioPlayer.createAudioPlayer({
  fetchAudio: (text, lang) => messenger.getAudio(text, lang),
  onStateChange: ({ playing, key }) => {
    const entry = audioButtons.get(key);
    if (!entry) return;
    entry.playing = playing;
    entry.btn.classList.toggle('is-playing', playing);
    entry.btn.setAttribute('aria-pressed', String(playing));
    const label = playing ? entry.stopLabel : entry.playLabel;
    entry.btn.setAttribute('aria-label', label);
    entry.btn.title = label;
    entry.iconSlot.replaceChildren(
      playing ? icons.createEqualizer(document) : cardIcon('volume')
    );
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

function formatLangCode(code) {
  if (!code) return 'AUTO';
  return code.split('-')[0].toUpperCase();
}

function getLangDisplayName(code) {
  if (!code) return i18n.getMessage('autoDetect', 'Auto-detect');
  const exact = LANG_NAME_KEYS[code];
  if (exact) return i18n.getMessage(exact[0], exact[1]);
  const base = code.split('-')[0];
  const fallback = LANG_NAME_KEYS[base];
  if (fallback) return i18n.getMessage(fallback[0], fallback[1]);
  return code.toUpperCase();
}

function applyElementDirection(element, lang, fallbackText = '') {
  const direction = lang
    ? i18n.getDirection(lang)
    : i18n.isRtlText(fallbackText)
      ? 'rtl'
      : 'ltr';
  element.dir = direction;
  element.classList.toggle('bt-fa', direction === 'rtl');
  if (lang) {
    element.lang = lang;
  } else {
    element.removeAttribute('lang');
  }
}

function getUiDirection() {
  const uiLang =
    typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getUILanguage === 'function'
      ? chrome.i18n.getUILanguage()
      : 'en';
  return i18n.getDirection(uiLang);
}

function legacyCopy(text) {
  const previousFocus = document.activeElement;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    if (previousFocus && typeof previousFocus.focus === 'function') {
      previousFocus.focus({ preventScroll: true });
    }
  }
}

function snapshotDocRect(rect) {
  const scrollX = window.scrollX || 0;
  const scrollY = window.scrollY || 0;
  return {
    left: rect.left + scrollX,
    right: rect.right + scrollX,
    top: rect.top + scrollY,
    bottom: rect.bottom + scrollY
  };
}

function docRectToViewportRect(docRect) {
  const scrollX = window.scrollX || 0;
  const scrollY = window.scrollY || 0;
  return {
    left: docRect.left - scrollX,
    right: docRect.right - scrollX,
    top: docRect.top - scrollY,
    bottom: docRect.bottom - scrollY
  };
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
  const anchorDocRect = snapshotDocRect(anchorRect);

  const labels = {
    extName: i18n.getMessage('extName', 'Baboosh Translate'),
    listenOriginal: i18n.getMessage('listenOriginal', 'Listen to original'),
    listenTranslation: i18n.getMessage('listenTranslation', 'Listen to translation'),
    stopAudio: i18n.getMessage('stopAudio', 'Stop audio'),
    copyTranslation: i18n.getMessage('copyTranslation', 'Copy translation'),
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

  let currentSourceText = selectedText;
  let currentTargetText = '';
  let detectedSourceLang = null;
  let finalTargetLang = null;
  let configuredTargetLang = 'fa';
  let sourceExpanded = false;
  let langMenuOpen = false;
  let isPinned = false;
  let hasCustomPosition = false;
  let cardMode = geometry.classifyTextLength(selectedText, '');
  let translateRequestToken = 0;
  let resizeRaf = 0;
  let sourceOverflowObserver = null;

  translateBox = document.createElement('div');
  translateBox.id = 'baboosh-main-box';
  translateBox.dir = getUiDirection();
  translateBox.tabIndex = -1;
  translateBox.setAttribute('role', 'dialog');
  translateBox.setAttribute('aria-label', labels.extName);
  translateBox.classList.add(`kind-${cardMode}`);

  // Polite live region for screen reader announcements (drag, copy)
  const liveRegion = document.createElement('div');
  liveRegion.className = 'bt-sr-only';
  liveRegion.setAttribute('role', 'status');
  liveRegion.setAttribute('aria-live', 'polite');

  function announce(message) {
    clearTimeout(activeAnnounceTimer);
    let next = message;
    if (next === lastAnnouncement) next += '\u00A0';
    lastAnnouncement = next;
    liveRegion.textContent = '';
    requestAnimationFrame(() => {
      if (liveRegion) liveRegion.textContent = next;
    });
    activeAnnounceTimer = setTimeout(() => {
      if (liveRegion) liveRegion.textContent = '';
    }, 1800);
  }

  // Long text only: centered drag handle + Pin + Close
  const chromeRow = document.createElement('div');
  chromeRow.className = 'baboosh-chrome';
  chromeRow.hidden = cardMode !== 'long';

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
  sourcePlain.textContent = currentSourceText;
  applyElementDirection(sourcePlain, null, currentSourceText);

  const sourceToggle = document.createElement('button');
  sourceToggle.type = 'button';
  sourceToggle.className = 'baboosh-source-toggle bt-bidi bt-scroller';
  sourceToggle.hidden = true;
  sourceToggle.textContent = currentSourceText;
  sourceToggle.title = labels.expandOriginal;
  sourceToggle.setAttribute('aria-label', labels.expandOriginal);
  sourceToggle.setAttribute('aria-expanded', 'false');
  applyElementDirection(sourceToggle, null, currentSourceText);

  sourceBody.appendChild(sourcePlain);
  sourceBody.appendChild(sourceToggle);

  const sourceAudioBtn = document.createElement('button');
  sourceAudioBtn.type = 'button';
  sourceAudioBtn.className = 'baboosh-icon-btn';
  sourceAudioBtn.title = labels.listenOriginal;
  sourceAudioBtn.setAttribute('aria-label', labels.listenOriginal);
  sourceAudioBtn.setAttribute('aria-pressed', 'false');
  const sourceAudioIcon = document.createElement('span');
  sourceAudioIcon.appendChild(cardIcon('volume'));
  sourceAudioBtn.appendChild(sourceAudioIcon);
  audioButtons.set('source', {
    btn: sourceAudioBtn,
    iconSlot: sourceAudioIcon,
    playLabel: labels.listenOriginal,
    stopLabel: labels.stopAudio,
    playing: false
  });

  sourceRow.appendChild(sourceBody);
  sourceRow.appendChild(sourceAudioBtn);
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
  audioButtons.set('target', {
    btn: targetAudioBtn,
    iconSlot: targetAudioIcon,
    playLabel: labels.listenTranslation,
    stopLabel: labels.stopAudio,
    playing: false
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
      selectTargetLanguage(lang.code);
    });
    langOptionButtons.push(opt);
    langList.appendChild(opt);
  }

  bottomRow.appendChild(dirTrigger);
  bottomRow.appendChild(langList);
  translateBox.appendChild(bottomRow);
  translateBox.appendChild(liveRegion);

  function syncCardMode() {
    const nextMode = geometry.classifyTextLength(currentSourceText, currentTargetText);
    cardMode = nextMode;
    translateBox.classList.remove('kind-word', 'kind-sentence', 'kind-long');
    translateBox.classList.add(`kind-${cardMode}`);
    chromeRow.hidden = cardMode !== 'long';
    if (cardMode !== 'long' && isPinned) {
      setPinned(false);
    }
  }

  function syncSourceOverflow() {
    if (!translateBox) return;
    if (sourceExpanded) {
      sourcePlain.hidden = true;
      sourceToggle.hidden = false;
      sourceToggle.classList.add('is-expanded');
      sourceToggle.setAttribute('aria-expanded', 'true');
      sourceToggle.setAttribute('aria-label', labels.collapseOriginal);
      sourceToggle.title = labels.collapseOriginal;
      sourceRow.classList.add('is-expanded');
      return;
    }

    sourceRow.classList.remove('is-expanded');
    sourceToggle.classList.remove('is-expanded');
    sourceToggle.setAttribute('aria-expanded', 'false');
    sourceToggle.setAttribute('aria-label', labels.expandOriginal);
    sourceToggle.title = labels.expandOriginal;

    // Measure overflow against the single-line plain span.
    sourcePlain.hidden = false;
    sourceToggle.hidden = true;
    const isOverflowing =
      sourcePlain.scrollWidth > sourcePlain.clientWidth + 1 || currentSourceText.includes('\n');

    if (isOverflowing) {
      sourcePlain.hidden = true;
      sourceToggle.hidden = false;
    }
  }

  function syncDirectionUI() {
    const fallbackSrcCode = i18n.isRtlText(currentSourceText) ? 'FA' : 'AUTO';
    const srcCode = detectedSourceLang ? formatLangCode(detectedSourceLang) : fallbackSrcCode;
    const previewTarget =
      configuredTargetLang === 'fa' && i18n.isRtlText(currentSourceText)
        ? 'en'
        : configuredTargetLang;
    const tgtCode = finalTargetLang || previewTarget;
    const tgtName = getLangDisplayName(tgtCode);

    dirSourceCode.textContent = srcCode;
    dirTargetName.textContent = tgtName;
    dirTrigger.setAttribute('aria-label', `${srcCode} → ${tgtName}. ${labels.changeTargetLang}`);

    for (const opt of langOptionButtons) {
      const selected = opt.getAttribute('data-lang-code') === configuredTargetLang;
      opt.setAttribute('aria-selected', String(selected));
    }
  }

  function setLangMenuOpen(open, restoreFocus = false) {
    langMenuOpen = Boolean(open);
    langList.hidden = !langMenuOpen;
    dirTrigger.setAttribute('aria-expanded', String(langMenuOpen));
    repositionCard();
    if (langMenuOpen) {
      const activeOpt =
        langOptionButtons.find(opt => opt.getAttribute('data-lang-code') === configuredTargetLang) ||
        langOptionButtons[0];
      if (activeOpt) {
        requestAnimationFrame(() => activeOpt.focus({ preventScroll: true }));
      }
    } else if (restoreFocus) {
      dirTrigger.focus({ preventScroll: true });
    }
  }

  function setPinned(nextPinned) {
    isPinned = Boolean(nextPinned);
    pinBtn.classList.toggle('is-pinned', isPinned);
    pinBtn.setAttribute('aria-pressed', String(isPinned));
    const label = isPinned ? labels.unpinCard : labels.pinCard;
    pinBtn.title = label;
    pinBtn.setAttribute('aria-label', label);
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
        runTranslate(configuredTargetLang);
      });
      box.appendChild(retryBtn);
    }

    translationMain.replaceChildren(box);
    targetAudioBtn.disabled = true;
    copyBtn.disabled = true;
    repositionCard();
  }

  function renderTranslationResult() {
    const targetTextEl = document.createElement('div');
    targetTextEl.className = 'baboosh-target-text bt-bidi bt-scroller';
    targetTextEl.textContent = currentTargetText;
    applyElementDirection(targetTextEl, finalTargetLang, currentTargetText);
    translationMain.replaceChildren(targetTextEl);

    sourcePlain.textContent = currentSourceText;
    sourceToggle.textContent = currentSourceText;
    applyElementDirection(sourcePlain, detectedSourceLang, currentSourceText);
    applyElementDirection(sourceToggle, detectedSourceLang, currentSourceText);

    syncCardMode();
    syncDirectionUI();
    targetAudioBtn.disabled = false;
    copyBtn.disabled = false;

    requestAnimationFrame(() => {
      syncSourceOverflow();
      repositionCard();
    });
  }

  function runTranslate(targetLangOverride = null, options = {}) {
    const token = ++translateRequestToken;
    if (options.stopAudio !== false) {
      audioPlayer.stop();
    }
    renderLoading();
    syncDirectionUI();
    repositionCard();

    messenger.translateText(currentSourceText, targetLangOverride).then(response => {
      if (!translateBox || token !== translateRequestToken) return;
      if (response && response.success) {
        currentTargetText = response.translation;
        detectedSourceLang = response.sourceLang;
        finalTargetLang = response.targetLang;
        renderTranslationResult();
      } else {
        const errorCode = response && response.errorCode;
        const canRetry = errorCode !== 'errorTextTooLong' && errorCode !== 'errorNoText';
        renderError(
          response && response.error ? response.error : labels.errorTranslationFailed,
          canRetry
        );
      }
    });
  }

  function selectTargetLanguage(langCode) {
    configuredTargetLang = langCode;
    finalTargetLang = null;
    syncDirectionUI();
    setLangMenuOpen(false, true);
    settingsStore.save({ targetLang: langCode }).catch(() => {});
    runTranslate(langCode);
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

  function repositionCard() {
    if (!translateBox) return;
    const vp = getViewport();
    if (hasCustomPosition) {
      const currentLeft = parseFloat(translateBox.style.left) || 12;
      const currentTop = parseFloat(translateBox.style.top) || 12;
      const maxAllowed = Math.max(120, vp.height - 24);
      translateBox.style.maxHeight = `${maxAllowed}px`;
      translateBox.classList.toggle('is-constrained', translateBox.scrollHeight > maxAllowed + 1);
      applyClampedPosition(currentLeft, currentTop);
      return;
    }

    // Temporarily lift maxHeight so we measure the card's desired natural height.
    translateBox.style.maxHeight = '';
    translateBox.classList.remove('is-constrained');
    const naturalHeight = translateBox.offsetHeight;
    const capHeight =
      cardMode === 'long'
        ? Math.max(220, Math.min(vp.height * 0.62, 460))
        : naturalHeight;
    const desiredHeight = Math.min(naturalHeight, capHeight);
    const selectionRect = docRectToViewportRect(anchorDocRect);
    const pos = geometry.positionCardAvoidingSelection(
      selectionRect,
      { width: translateBox.offsetWidth, height: desiredHeight },
      vp,
      { gapX: 10, gapY: 10, marginX: 12, marginY: 12, minHeight: 110 }
    );
    const maxAllowed = Math.min(pos.maxHeight, capHeight);
    translateBox.classList.toggle('is-constrained', naturalHeight > maxAllowed + 1);
    translateBox.style.maxHeight = `${maxAllowed}px`;
    translateBox.style.left = `${pos.left}px`;
    translateBox.style.top = `${pos.top}px`;
  }

  // Mount card & initialize UI
  syncDirectionUI();
  renderLoading();
  shadowRoot.appendChild(translateBox);
  repositionCard();
  syncSourceOverflow();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (translateBox) {
        syncSourceOverflow();
        repositionCard();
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
    setPinned(!isPinned);
  });

  sourceToggle.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    sourceExpanded = !sourceExpanded;
    syncSourceOverflow();
    repositionCard();
  });

  sourceAudioBtn.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    const entry = audioButtons.get('source');
    if (entry && entry.playing) {
      audioPlayer.stop();
      return;
    }
    audioPlayer.unlock();
    audioPlayer.play(currentSourceText, detectedSourceLang, 'source');
  });

  targetAudioBtn.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    const entry = audioButtons.get('target');
    if (entry && entry.playing) {
      audioPlayer.stop();
      return;
    }
    if (!currentTargetText) return;
    audioPlayer.unlock();
    audioPlayer.play(currentTargetText, finalTargetLang, 'target');
  });

  copyBtn.addEventListener('click', async e => {
    e.preventDefault();
    e.stopPropagation();
    if (!currentTargetText) return;
    let ok = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(currentTargetText);
        ok = true;
      } else {
        ok = legacyCopy(currentTargetText);
      }
    } catch {
      ok = legacyCopy(currentTargetText);
    }

    clearTimeout(activeCopyTimer);
    if (ok) {
      copyBtn.classList.add('is-active');
      copyIconSlot.replaceChildren(cardIcon('check'));
      copyBtn.title = labels.copied;
      copyBtn.setAttribute('aria-label', labels.copied);
      announce(labels.copied);
    } else {
      copyBtn.title = labels.copyFailed;
      copyBtn.setAttribute('aria-label', labels.copyFailed);
      announce(labels.copyFailed);
    }

    activeCopyTimer = setTimeout(() => {
      copyBtn.classList.remove('is-active');
      copyIconSlot.replaceChildren(cardIcon('copy'));
      copyBtn.title = labels.copyTranslation;
      copyBtn.setAttribute('aria-label', labels.copyTranslation);
    }, 1600);
  });

  dirTrigger.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    setLangMenuOpen(!langMenuOpen, false);
  });

  langList.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setLangMenuOpen(false, true);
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

  dragHandle.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !translateBox) return;
    e.preventDefault();
    e.stopPropagation();
    const boxRect = translateBox.getBoundingClientRect();
    dragOffsetX = e.clientX - boxRect.left;
    dragOffsetY = e.clientY - boxRect.top;
    dragHandle.setPointerCapture(e.pointerId);
    dragHandle.classList.add('is-dragging');
  });

  dragHandle.addEventListener('pointermove', e => {
    if (!dragHandle.hasPointerCapture(e.pointerId) || !translateBox) return;
    hasCustomPosition = true;
    applyClampedPosition(e.clientX - dragOffsetX, e.clientY - dragOffsetY);
  });

  const endDrag = () => {
    dragHandle.classList.remove('is-dragging');
  };
  dragHandle.addEventListener('lostpointercapture', endDrag);
  dragHandle.addEventListener('pointerup', () => {
    endDrag();
    if (hasCustomPosition) announce(labels.cardMoved);
  });
  dragHandle.addEventListener('pointercancel', endDrag);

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
    hasCustomPosition = true;
    applyClampedPosition(boxRect.left + dx, boxRect.top + dy);
    announce(labels.cardMoved);
  });

  // Document listeners active only while card is open
  const onDocKeydown = e => {
    if (e.key !== 'Escape' || !translateBox) return;
    e.preventDefault();
    e.stopPropagation();
    if (langMenuOpen) {
      setLangMenuOpen(false, true);
    } else {
      removeAllPopups();
    }
  };

  const onDocMousedown = e => {
    if (!translateBox) return;
    if (shadowHost && e.composedPath().includes(shadowHost)) return;
    if (isPinned) return;
    removeAllPopups();
  };

  const scheduleReposition = () => {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      if (!translateBox) return;
      syncSourceOverflow();
      repositionCard();
    });
  };

  const onStorageChanged = (changes, areaName) => {
    if (areaName !== 'sync' || !changes.targetLang || !translateBox) return;
    const nextLang = changes.targetLang.newValue;
    if (nextLang && nextLang !== configuredTargetLang) {
      configuredTargetLang = nextLang;
      syncDirectionUI();
    }
  };

  document.addEventListener('keydown', onDocKeydown, true);
  document.addEventListener('mousedown', onDocMousedown);
  window.addEventListener('resize', scheduleReposition);
  window.addEventListener('scroll', scheduleReposition, true);
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener(onStorageChanged);
  }

  if (typeof ResizeObserver === 'function') {
    sourceOverflowObserver = new ResizeObserver(() => {
      if (translateBox && !sourceExpanded) {
        syncSourceOverflow();
      }
    });
    sourceOverflowObserver.observe(sourceBody);
  }

  activeCleanup = () => {
    document.removeEventListener('keydown', onDocKeydown, true);
    document.removeEventListener('mousedown', onDocMousedown);
    window.removeEventListener('resize', scheduleReposition);
    window.removeEventListener('scroll', scheduleReposition, true);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.removeListener(onStorageChanged);
    }
    if (sourceOverflowObserver) {
      sourceOverflowObserver.disconnect();
      sourceOverflowObserver = null;
    }
    if (resizeRaf) {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = 0;
    }
  };

  // Load saved settings (targetLang + auto audio) then translate
  settingsStore
    .load()
    .then(items => {
      if (!translateBox) return;
      configuredTargetLang = items.targetLang;
      syncDirectionUI();
      if (items.audioPref === 'auto') {
        audioPlayer.play(selectedText, null, 'source');
      }
      runTranslate(configuredTargetLang, { stopAudio: false });
    })
    .catch(() => {
      if (translateBox) runTranslate(configuredTargetLang, { stopAudio: false });
    });
}

function removeAllPopups() {
  clearTimeout(activeCopyTimer);
  clearTimeout(activeAnnounceTimer);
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
