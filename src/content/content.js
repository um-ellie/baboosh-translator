const i18n = globalThis.BabooshI18n;
const settingsStore = globalThis.BabooshSettings.createSettingsStore();
const messenger = globalThis.BabooshMessaging.createMessageClient();
const geometry = globalThis.BabooshGeometry;

let shadowHost = null;
let shadowRoot = null;
let floatingIcon = null;
let translateBox = null;
let selectedTextGlobal = '';
let selectionDebounceTimer = null;
const audioButtons = new Map();

const audioPlayer = globalThis.BabooshAudioPlayer.createAudioPlayer({
  fetchAudio: (text, lang) => messenger.getAudio(text, lang),
  onStateChange: ({ playing, key }) => {
    const btn = audioButtons.get(key);
    if (btn) {
      btn.classList.toggle('btPlaying', playing);
    }
  }
});

function initShadowRoot() {
  if (shadowHost) return;
  shadowHost = document.createElement('div');
  shadowHost.id = 'baboosh-translator-host';
  shadowHost.style.cssText =
    'position: absolute; top: 0; left: 0; width: 0; height: 0; overflow: visible; z-index: 2147483647; pointer-events: none;';
  document.body.appendChild(shadowHost);

  shadowRoot = shadowHost.attachShadow({ mode: 'open' });

  const styleLink = document.createElement('link');
  styleLink.rel = 'stylesheet';
  styleLink.href = chrome.runtime.getURL('src/content/style.css');
  shadowRoot.appendChild(styleLink);

  const localStyle = document.createElement('style');
  localStyle.textContent = '#baboosh-floating-icon, #baboosh-main-box { pointer-events: auto; }';
  shadowRoot.appendChild(localStyle);
}

function getViewport() {
  return {
    width: window.innerWidth,
    height: window.innerHeight,
    scrollX: window.scrollX,
    scrollY: window.scrollY
  };
}

function applyElementDirection(element, lang) {
  const direction = i18n.getDirection(lang);
  element.style.setProperty('direction', direction, 'important');
  element.style.setProperty('text-align', direction === 'rtl' ? 'right' : 'left', 'important');
}

document.addEventListener('selectionchange', () => {
  if (!messenger.isContextValid()) {
    removeAllPopups();
    return;
  }

  clearTimeout(selectionDebounceTimer);
  selectionDebounceTimer = setTimeout(handleSelection, 200);
});

function handleSelection() {
  const selection = window.getSelection();
  const text = selection ? selection.toString().trim() : '';

  if (!text) {
    if (!translateBox && floatingIcon) {
      floatingIcon.remove();
      floatingIcon = null;
    }
    return;
  }

  if (!selection || selection.rangeCount === 0) {
    return;
  }

  selectedTextGlobal = text;
  const range = selection.getRangeAt(0);
  const rects = range.getClientRects();
  if (rects.length === 0) return;

  const lastRect = rects[rects.length - 1];
  if (translateBox) return;

  initShadowRoot();

  if (!floatingIcon) {
    floatingIcon = document.createElement('img');
    floatingIcon.id = 'baboosh-floating-icon';
    floatingIcon.src = chrome.runtime.getURL('src/assets/icon48.png');
    shadowRoot.appendChild(floatingIcon);

    floatingIcon.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
      audioPlayer.unlock();
      showTranslationBox(lastRect);
    });
  }

  const pos = geometry.positionOverlay(lastRect, { width: 36, height: 36 }, getViewport(), 'icon');
  floatingIcon.style.left = `${pos.left}px`;
  floatingIcon.style.top = `${pos.top}px`;
}

function createAudioButton(key, listenLabel) {
  const button = document.createElement('button');
  button.className = 'baboosh-icon-btn';
  button.textContent = '🔊';
  button.title = listenLabel;
  button.setAttribute('aria-label', listenLabel);
  audioButtons.set(key, button);
  return button;
}

function showTranslationBox(rect) {
  if (floatingIcon) {
    floatingIcon.remove();
    floatingIcon = null;
  }

  if (!translateBox) {
    const selectedText = selectedTextGlobal;
    const listenLabel = i18n.getMessage('listen', 'Listen');

    translateBox = document.createElement('div');
    translateBox.id = 'baboosh-main-box';

    const header = document.createElement('div');
    header.className = 'baboosh-header';

    const headerTitleWrapper = document.createElement('div');
    headerTitleWrapper.className = 'baboosh-header-title-wrapper';

    const headerIcon = document.createElement('img');
    headerIcon.className = 'baboosh-header-icon';
    headerIcon.src = chrome.runtime.getURL('src/assets/icon48.png');

    const headerText = document.createElement('span');
    headerText.textContent = i18n.getMessage('extName', 'Baboosh Translate');

    headerTitleWrapper.appendChild(headerIcon);
    headerTitleWrapper.appendChild(headerText);
    header.appendChild(headerTitleWrapper);

    const headerActions = document.createElement('div');
    headerActions.style.display = 'flex';
    headerActions.style.alignItems = 'center';
    headerActions.style.gap = '4px';

    const closeBtn = document.createElement('button');
    closeBtn.className = 'baboosh-close-btn';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      removeAllPopups();
    });
    headerActions.appendChild(closeBtn);
    header.appendChild(headerActions);
    translateBox.appendChild(header);

    // SOURCE TEXT ROW
    const sourceRow = document.createElement('div');
    sourceRow.className = 'baboosh-text-row';

    const sourceTextEl = document.createElement('div');
    sourceTextEl.className = 'baboosh-source-text';
    sourceTextEl.textContent = selectedText;
    sourceRow.appendChild(sourceTextEl);

    const sourceAudioBtn = createAudioButton('source', listenLabel);
    sourceRow.appendChild(sourceAudioBtn);
    translateBox.appendChild(sourceRow);

    const divider = document.createElement('hr');
    divider.className = 'baboosh-divider';
    translateBox.appendChild(divider);

    // TARGET TEXT ROW
    const targetRow = document.createElement('div');
    targetRow.className = 'baboosh-text-row';

    const targetTextEl = document.createElement('div');
    targetTextEl.className = 'baboosh-target-text';
    const spinner = document.createElement('div');
    spinner.className = 'baboosh-loading';
    targetTextEl.appendChild(spinner);
    targetRow.appendChild(targetTextEl);

    const targetAudioBtn = createAudioButton('target', listenLabel);
    targetAudioBtn.style.display = 'none';
    targetRow.appendChild(targetAudioBtn);
    translateBox.appendChild(targetRow);

    shadowRoot.appendChild(translateBox);

    translateBox.addEventListener('mousedown', e => {
      e.stopPropagation();
    });

    let detectedSourceLang = null;
    let finalTargetLang = null;
    let translatedTextStr = null;

    settingsStore
      .load()
      .then(items => {
        if (items.audioPref === 'auto' && translateBox) {
          audioPlayer.play(selectedText, null, 'source');
        }
      })
      .catch(err => {
        console.warn('Auto-play preference check failed:', err);
      });

    sourceAudioBtn.addEventListener('click', e => {
      e.preventDefault();
      audioPlayer.unlock();
      audioPlayer.play(selectedText, detectedSourceLang, 'source');
    });

    targetAudioBtn.addEventListener('click', e => {
      e.preventDefault();
      audioPlayer.unlock();
      if (translatedTextStr) {
        audioPlayer.play(translatedTextStr, finalTargetLang, 'target');
      }
    });

    messenger.translateText(selectedText).then(response => {
      if (!translateBox) return;
      targetTextEl.textContent = '';
      if (response && response.success) {
        translatedTextStr = response.translation;
        detectedSourceLang = response.sourceLang;
        finalTargetLang = response.targetLang;
        targetTextEl.textContent = translatedTextStr;
        applyElementDirection(targetTextEl, finalTargetLang);
        applyElementDirection(sourceTextEl, detectedSourceLang);
        targetAudioBtn.style.display = 'inline-flex';
      } else {
        targetTextEl.textContent =
          response && response.error ? response.error : i18n.getMessage('errorTranslationFailed', 'Translation error.');
      }
      repositionBox(rect);
    });
  }

  repositionBox(rect);
}

function repositionBox(rect) {
  if (!translateBox) return;
  const pos = geometry.positionOverlay(
    rect,
    { width: translateBox.offsetWidth, height: translateBox.offsetHeight },
    getViewport(),
    'box'
  );
  translateBox.style.left = `${pos.left}px`;
  translateBox.style.top = `${pos.top}px`;
}

document.addEventListener('mousedown', e => {
  if (shadowHost && e.composedPath().includes(shadowHost)) {
    return;
  }
  removeAllPopups();
});

function removeAllPopups() {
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
