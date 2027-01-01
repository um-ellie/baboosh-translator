document.addEventListener('DOMContentLoaded', () => {
  const i18n = globalThis.BabooshI18n;
  const settings = globalThis.BabooshSettings;
  const translation = globalThis.BabooshTranslation;
  const icons = globalThis.BabooshIcons;
  const geometry = globalThis.BabooshGeometry;
  const cardControllerFactory = globalThis.BabooshCardController;
  const MAX_CHARS = translation.MAX_TRANSLATION_CHARS;
  const MAX_CHARS_LABEL = MAX_CHARS.toLocaleString('en-US');
  const store = settings.createSettingsStore();
  const messenger = globalThis.BabooshMessaging.createMessageClient();

  const statusDot = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');
  const streamArea = document.getElementById('streamArea');
  const emptyState = document.getElementById('emptyState');
  const sourceMsg = document.getElementById('sourceMsg');
  const sourceBubbleText = document.getElementById('sourceBubbleText');
  const sourceLangTag = document.getElementById('sourceLangTag');
  const sourceCharCount = document.getElementById('sourceCharCount');
  const sourceAudioBtn = document.getElementById('sourceAudioBtn');
  const sourceAudioIcon = document.getElementById('sourceAudioIcon');
  const sourceCopyBtn = document.getElementById('sourceCopyBtn');
  const sourceCopyIcon = document.getElementById('sourceCopyIcon');

  const targetMsg = document.getElementById('targetMsg');
  const replyAvatar = document.getElementById('replyAvatar');
  const loadingState = document.getElementById('loadingState');
  const errorState = document.getElementById('errorState');
  const errorText = document.getElementById('errorText');
  const retryBtn = document.getElementById('retryBtn');
  const targetTextEl = document.getElementById('targetText');
  const targetActions = document.getElementById('targetActions');
  const targetLangTag = document.getElementById('targetLangTag');
  const targetAudioBtn = document.getElementById('targetAudioBtn');
  const targetAudioIcon = document.getElementById('targetAudioIcon');
  const copyBtn = document.getElementById('copyBtn');
  const copyIcon = document.getElementById('copyIcon');
  const copyLabel = document.getElementById('copyLabel');
  const swapBtn = document.getElementById('swapBtn');

  const composerInput = document.getElementById('composerInput');
  const translateBtn = document.getElementById('translateBtn');
  const langSelect = document.getElementById('popupLangSelect');
  const audioModeBtn = document.getElementById('audioModeBtn');
  const audioModeIcon = document.getElementById('audioModeIcon');
  const audioModeLabel = document.getElementById('audioModeLabel');
  const btnUS = document.getElementById('btnAccentUS');
  const btnUK = document.getElementById('btnAccentUK');
  const selectionIconToggle = document.getElementById('selectionIconToggle');
  const optionsLink = document.getElementById('openOptions');
  const aboutLink = document.getElementById('openAbout');

  const msg = (key, fallback) => i18n.getMessage(key, fallback);

  function populateLanguageSelect(selectEl) {
    if (!selectEl) return;
    selectEl.textContent = '';
    for (const lang of settings.SUPPORTED_LANGUAGES) {
      const option = document.createElement('option');
      option.value = lang.code;
      option.setAttribute('data-i18n', lang.messageKey);
      option.textContent = msg(lang.messageKey, lang.label);
      selectEl.appendChild(option);
    }
  }

  populateLanguageSelect(langSelect);
  i18n.applyToDocument(document);
  icons.hydrateIcons(document);

  let currentSettings = { ...settings.DEFAULT_SETTINGS };

  const audioButtons = globalThis.BabooshAudioPlayer.createAudioButtonRegistry({
    activeClass: 'is-active',
    renderIdleIcon: () => icons.createIcon('volume', document),
    renderPlayingIcon: () => icons.createEqualizer(document)
  });

  audioButtons.register('source', {
    button: sourceAudioBtn,
    iconSlot: sourceAudioIcon,
    playLabel: msg('listenOriginal', 'Listen to original'),
    stopLabel: msg('stopAudio', 'Stop audio')
  });
  audioButtons.register('target', {
    button: targetAudioBtn,
    iconSlot: targetAudioIcon,
    playLabel: msg('listenTranslation', 'Listen to translation'),
    stopLabel: msg('stopAudio', 'Stop audio')
  });

  const audioPlayer = globalThis.BabooshAudioPlayer.createAudioPlayer({
    fetchAudio: (text, lang) => messenger.getAudio(text, lang),
    onStateChange: ({ playing, key }) => {
      audioButtons.setPlaying(key, playing);
    }
  });

  const sourceCopyFeedback = translation.createCopyFeedback({
    delayMs: 1400,
    onResult: ok => {
      if (ok) {
        sourceCopyBtn.classList.add('is-active');
        sourceCopyIcon.replaceChildren(icons.createIcon('check', document));
        sourceCopyBtn.title = msg('copied', 'Copied!');
        sourceCopyBtn.setAttribute('aria-label', msg('copied', 'Copied!'));
      } else {
        sourceCopyBtn.title = msg('copyFailed', 'Copy failed');
        sourceCopyBtn.setAttribute('aria-label', msg('copyFailed', 'Copy failed'));
      }
    },
    onReset: () => {
      sourceCopyBtn.classList.remove('is-active');
      sourceCopyIcon.replaceChildren(icons.createIcon('copy', document));
      const label = msg('copyOriginal', 'Copy original text');
      sourceCopyBtn.title = label;
      sourceCopyBtn.setAttribute('aria-label', label);
    }
  });

  const copyFeedback = translation.createCopyFeedback({
    delayMs: 1400,
    onResult: ok => {
      if (ok) {
        copyBtn.classList.add('is-success');
        copyIcon.replaceChildren(icons.createIcon('check', document));
        copyLabel.textContent = msg('copied', 'Copied!');
      } else {
        copyLabel.textContent = msg('copyFailed', 'Copy failed');
      }
    },
    onReset: () => {
      copyBtn.classList.remove('is-success');
      copyIcon.replaceChildren(icons.createIcon('copy', document));
      copyLabel.textContent = msg('copy', 'Copy');
    }
  });

  const applyDirection = (el, lang, text) =>
    translation.applyElementDirection(el, lang, text, i18n);

  function setStatus(text, mode = 'normal') {
    statusText.textContent = text;
    statusDot.classList.toggle('is-reverse', mode === 'reverse');
    statusDot.classList.toggle('is-error', mode === 'error');
  }

  function autoResizeInput() {
    composerInput.style.height = 'auto';
    composerInput.style.height = `${Math.min(composerInput.scrollHeight, 82)}px`;
  }

  function updateAccentUI(accent) {
    btnUS.classList.toggle('active', accent === 'en-us');
    btnUK.classList.toggle('active', accent === 'en-gb');
  }

  function updateAudioModeUI(audioPref) {
    const isAuto = audioPref === 'auto';
    audioModeBtn.classList.toggle('is-orange', isAuto);
    audioModeBtn.setAttribute('aria-pressed', String(isAuto));
    audioModeIcon.replaceChildren(icons.createIcon(isAuto ? 'volume' : 'volumeOff', document));
    audioModeLabel.textContent = isAuto ? msg('autoChip', 'Auto') : msg('manualChip', 'Manual');
  }

  function syncSettingsUI(items) {
    currentSettings = items;
    updateAudioModeUI(items.audioPref);
    updateAccentUI(items.accentPref);
    langSelect.value = items.targetLang;
    selectionIconToggle.checked = items.showSelectionIcon;
  }

  function updateSourceBubble(state) {
    sourceBubbleText.textContent = state.sourceText;
    applyDirection(sourceBubbleText, state.detectedSourceLang, state.sourceText);
    sourceCharCount.textContent = `${state.sourceText.length.toLocaleString('en-US')} / ${MAX_CHARS_LABEL}`;
    sourceCharCount.classList.toggle('is-warn', state.sourceText.length > MAX_CHARS);
    sourceAudioBtn.disabled = state.errorCode === 'errorTextTooLong';
  }

  function showEmpty() {
    emptyState.hidden = false;
    sourceMsg.hidden = true;
    targetMsg.hidden = true;
    sourceAudioBtn.disabled = false;
    setStatus(msg('autoDetect', 'Auto-detect'), 'normal');
  }

  function showLoading(state) {
    emptyState.hidden = true;
    sourceMsg.hidden = false;
    targetMsg.hidden = false;
    targetMsg.classList.remove('is-error');
    replyAvatar.classList.remove('is-error');
    replyAvatar.classList.add('bt-cat-bob');

    updateSourceBubble(state);
    sourceLangTag.textContent = i18n.isRtlText(state.sourceText) ? 'FA' : 'AUTO';

    loadingState.hidden = false;
    errorState.hidden = true;
    targetTextEl.hidden = true;
    targetActions.hidden = true;
    setStatus(msg('loadingLabel', 'Baboosh is translating…'), 'normal');
    streamArea.scrollTop = streamArea.scrollHeight;
  }

  function showError(state) {
    replyAvatar.classList.remove('bt-cat-bob');
    replyAvatar.classList.add('is-error');
    targetMsg.classList.add('is-error');
    updateSourceBubble(state);
    loadingState.hidden = true;
    targetTextEl.hidden = true;
    targetActions.hidden = true;
    errorState.hidden = false;
    errorText.textContent = state.errorMessage;
    retryBtn.hidden = !state.canRetry;
    setStatus(msg('errorTranslationFailed', 'Translation error.'), 'error');
    streamArea.scrollTop = streamArea.scrollHeight;
  }

  function showResult(state) {
    replyAvatar.classList.remove('bt-cat-bob', 'is-error');
    targetMsg.classList.remove('is-error');
    loadingState.hidden = true;
    errorState.hidden = true;
    targetTextEl.hidden = false;
    targetActions.hidden = false;

    updateSourceBubble(state);
    sourceLangTag.textContent = translation.formatLangCode(state.detectedSourceLang);

    targetLangTag.textContent = translation.formatLangCode(state.finalTargetLang);
    targetTextEl.textContent = state.targetText;
    applyDirection(targetTextEl, state.finalTargetLang, state.targetText);

    const isReversed = translation.isAutoReversed(
      currentSettings.targetLang,
      state.detectedSourceLang,
      state.finalTargetLang,
      state.overrideTargetLang,
      i18n.isRtlLanguage
    );
    const pair = `${translation.formatLangCode(state.detectedSourceLang)} → ${translation.formatLangCode(state.finalTargetLang)}`;
    setStatus(
      isReversed ? `${pair} · ${msg('reverseTag', 'Auto-reversed')}` : pair,
      isReversed ? 'reverse' : 'normal'
    );
    streamArea.scrollTop = streamArea.scrollHeight;
  }

  const controller = cardControllerFactory.createCardController({
    initialText: '',
    settingsStore: store,
    messenger,
    audioPlayer,
    geometry,
    canRetryError: translation.canRetryTranslationError,
    maxChars: MAX_CHARS,
    defaultErrorMessage: msg('errorTranslationFailed', 'Translation error.'),
    tooLongMessage: msg('errorTextTooLong', 'Please select 5,000 characters or fewer.'),
    onStateChange: (state, reason) => {
      if (reason === 'empty') showEmpty();
      else if (reason === 'loading') showLoading(state);
      else if (reason === 'result') showResult(state);
      else if (reason === 'error') showError(state);
    }
  });

  function submitComposer() {
    const text = composerInput.value.trim();
    if (!text) {
      controller.reset();
      return;
    }
    audioPlayer.unlock();
    controller.submitText(text, null);
    composerInput.value = '';
    autoResizeInput();
  }

  function saveSetting(partial) {
    syncSettingsUI({ ...currentSettings, ...partial });
    controller.applySettings(currentSettings);
    store
      .save(partial)
      .then(saved => {
        syncSettingsUI(saved);
        controller.applySettings(saved);
      })
      .catch(() => {});
  }

  syncSettingsUI(currentSettings);

  store
    .load()
    .then(items => {
      syncSettingsUI(items);
      controller.applySettings(items);
    })
    .catch(() => {});

  const unsubscribeSettings = store.subscribe((items, patch) => {
    syncSettingsUI(items);
    if (patch.targetLang) {
      controller.applyExternalTargetLang(patch.targetLang);
    } else {
      controller.applySettings(items);
    }
  });

  window.addEventListener('unload', () => {
    unsubscribeSettings();
    sourceCopyFeedback.dispose();
    copyFeedback.dispose();
    controller.destroy();
  });

  composerInput.addEventListener('input', autoResizeInput);
  composerInput.addEventListener('keydown', e => {
    if (e.isComposing || e.keyCode === 229) return;
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      submitComposer();
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitComposer();
    }
  });

  translateBtn.addEventListener('click', submitComposer);

  retryBtn.addEventListener('click', () => {
    audioPlayer.unlock();
    controller.retry();
  });

  sourceAudioBtn.addEventListener('click', () => {
    const state = controller.getState();
    audioButtons.toggleOrPlay('source', audioPlayer, () => ({
      text: state.sourceText,
      lang: state.detectedSourceLang
    }));
  });

  targetAudioBtn.addEventListener('click', () => {
    const state = controller.getState();
    audioButtons.toggleOrPlay('target', audioPlayer, () => ({
      text: state.targetText,
      lang: state.finalTargetLang
    }));
  });

  sourceCopyBtn.addEventListener('click', () => {
    const text = controller.getState().sourceText;
    if (!text) return;
    sourceCopyFeedback.copy(text);
  });

  copyBtn.addEventListener('click', () => {
    const text = controller.getState().targetText;
    if (!text) return;
    copyFeedback.copy(text);
  });

  swapBtn.addEventListener('click', () => {
    controller.swap();
  });

  audioModeBtn.addEventListener('click', () => {
    const nextPref = currentSettings.audioPref === 'auto' ? 'manual' : 'auto';
    saveSetting({ audioPref: nextPref });
  });

  btnUS.addEventListener('click', () => {
    saveSetting({ accentPref: 'en-us' });
  });

  btnUK.addEventListener('click', () => {
    saveSetting({ accentPref: 'en-gb' });
  });

  langSelect.addEventListener('change', () => {
    const nextLang = langSelect.value;
    syncSettingsUI({ ...currentSettings, targetLang: nextLang });
    controller.selectTargetLanguage(nextLang);
  });

  selectionIconToggle.addEventListener('change', () => {
    saveSetting({ showSelectionIcon: selectionIconToggle.checked });
  });

  optionsLink.addEventListener('click', e => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });

  aboutLink.addEventListener('click', e => {
    e.preventDefault();
    chrome.tabs.create({ url: chrome.runtime.getURL('src/about/about.html') });
  });
});
