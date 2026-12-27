document.addEventListener('DOMContentLoaded', () => {
  const MAX_CHARS = 5000;
  const i18n = globalThis.BabooshI18n;
  const settings = globalThis.BabooshSettings;
  const icons = globalThis.BabooshIcons;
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

  settings.populateLanguageSelect(langSelect, msg);
  i18n.applyToDocument(document);
  icons.hydrateIcons(document);

  let currentSettings = { ...settings.DEFAULT_SETTINGS };
  let activeSourceText = '';
  let activeTargetText = '';
  let activeSourceLang = null;
  let activeTargetLang = null;
  let activeOverrideTarget = null;
  let requestToken = 0;
  let copyTimer = null;

  const audioPlayer = globalThis.BabooshAudioPlayer.createAudioPlayer({
    fetchAudio: (text, lang) => messenger.getAudio(text, lang),
    onStateChange: ({ playing, key }) => {
      if (key === 'source') {
        sourceAudioBtn.classList.toggle('is-active', playing);
        sourceAudioBtn.replaceChildren(playing ? icons.createEqualizer(document) : icons.createIcon('volume', document));
      } else if (key === 'target') {
        targetAudioBtn.classList.toggle('is-active', playing);
        targetAudioIcon.replaceChildren(playing ? icons.createEqualizer(document) : icons.createIcon('volume', document));
      }
    }
  });

  function formatLangCode(code) {
    if (!code) return 'AUTO';
    return code.split('-')[0].toUpperCase();
  }

  function applyDirection(el, lang, text) {
    const dir = lang ? i18n.getDirection(lang) : i18n.isRtlText(text) ? 'rtl' : 'ltr';
    el.dir = dir;
    el.classList.toggle('bt-fa', dir === 'rtl');
  }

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

  function showEmpty() {
    audioPlayer.stop();
    activeSourceText = '';
    activeTargetText = '';
    activeSourceLang = null;
    activeTargetLang = null;
    activeOverrideTarget = null;
    emptyState.hidden = false;
    sourceMsg.hidden = true;
    targetMsg.hidden = true;
    setStatus(msg('autoDetect', 'Auto-detect'), 'normal');
  }

  function showLoading(text) {
    emptyState.hidden = true;
    sourceMsg.hidden = false;
    targetMsg.hidden = false;
    targetMsg.classList.remove('is-error');
    replyAvatar.classList.remove('is-error');
    replyAvatar.classList.add('bt-cat-bob');

    sourceBubbleText.textContent = text;
    applyDirection(sourceBubbleText, null, text);
    sourceLangTag.textContent = i18n.isRtlText(text) ? 'FA' : 'AUTO';
    sourceCharCount.textContent = `${text.length.toLocaleString('en-US')} / 5,000`;
    sourceCharCount.classList.toggle('is-warn', text.length > MAX_CHARS);

    loadingState.hidden = false;
    errorState.hidden = true;
    targetTextEl.hidden = true;
    targetActions.hidden = true;
    setStatus(msg('loadingLabel', 'Baboosh is translating…'), 'normal');
    streamArea.scrollTop = streamArea.scrollHeight;
  }

  function showError(message, textLength = activeSourceText.length) {
    replyAvatar.classList.remove('bt-cat-bob');
    replyAvatar.classList.add('is-error');
    targetMsg.classList.add('is-error');
    loadingState.hidden = true;
    targetTextEl.hidden = true;
    targetActions.hidden = true;
    errorState.hidden = false;
    errorText.textContent = message;
    retryBtn.hidden = textLength > MAX_CHARS || textLength === 0;
    setStatus(msg('errorTranslationFailed', 'Translation error.'), 'error');
    streamArea.scrollTop = streamArea.scrollHeight;
  }

  function showResult(response) {
    activeTargetText = response.translation;
    activeSourceLang = response.sourceLang;
    activeTargetLang = response.targetLang;

    replyAvatar.classList.remove('bt-cat-bob', 'is-error');
    targetMsg.classList.remove('is-error');
    loadingState.hidden = true;
    errorState.hidden = true;
    targetTextEl.hidden = false;
    targetActions.hidden = false;

    sourceLangTag.textContent = formatLangCode(activeSourceLang);
    applyDirection(sourceBubbleText, activeSourceLang, activeSourceText);

    targetLangTag.textContent = formatLangCode(activeTargetLang);
    targetTextEl.textContent = activeTargetText;
    applyDirection(targetTextEl, activeTargetLang, activeTargetText);

    const isReversed =
      !activeOverrideTarget &&
      currentSettings.targetLang === 'fa' &&
      activeSourceLang &&
      i18n.isRtlLanguage(activeSourceLang) &&
      activeTargetLang === 'en';
    const pair = `${formatLangCode(activeSourceLang)} → ${formatLangCode(activeTargetLang)}`;
    setStatus(
      isReversed ? `${pair} · ${msg('reverseTag', 'Auto-reversed')}` : pair,
      isReversed ? 'reverse' : 'normal'
    );
    streamArea.scrollTop = streamArea.scrollHeight;
  }

  async function runTranslation(rawText, overrideTargetLang = null) {
    const text = typeof rawText === 'string' ? rawText.trim() : '';
    if (!text) {
      showEmpty();
      return;
    }

    audioPlayer.stop();
    activeSourceText = text;
    activeOverrideTarget = overrideTargetLang;
    const token = ++requestToken;

    showLoading(text);

    if (text.length > MAX_CHARS) {
      showError(msg('errorTextTooLong', 'Please select 5,000 characters or fewer.'), text.length);
      return;
    }

    const response = await messenger.translateText(text, overrideTargetLang);
    if (token !== requestToken) return;

    if (response && response.success) {
      showResult(response);
      if (currentSettings.audioPref === 'auto') {
        audioPlayer.play(activeSourceText, activeSourceLang, 'source');
      }
    } else {
      showError(
        response && response.error
          ? response.error
          : msg('errorTranslationFailed', 'Translation error.')
      );
    }
  }

  function submitComposer() {
    const text = composerInput.value.trim();
    if (!text) {
      showEmpty();
      return;
    }
    audioPlayer.unlock();
    runTranslation(text, null);
    composerInput.value = '';
    autoResizeInput();
  }

  updateAudioModeUI(currentSettings.audioPref);
  updateAccentUI(currentSettings.accentPref);
  langSelect.value = currentSettings.targetLang;
  selectionIconToggle.checked = currentSettings.showSelectionIcon;

  store.load().then(items => {
    currentSettings = items;
    updateAudioModeUI(items.audioPref);
    updateAccentUI(items.accentPref);
    langSelect.value = items.targetLang;
    selectionIconToggle.checked = items.showSelectionIcon;
  });

  composerInput.addEventListener('input', autoResizeInput);
  composerInput.addEventListener('keydown', e => {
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
    if (activeSourceText) {
      audioPlayer.unlock();
      runTranslation(activeSourceText, activeOverrideTarget);
    }
  });

  sourceAudioBtn.addEventListener('click', () => {
    if (!activeSourceText) return;
    audioPlayer.unlock();
    audioPlayer.play(activeSourceText, activeSourceLang, 'source');
  });

  targetAudioBtn.addEventListener('click', () => {
    if (!activeTargetText) return;
    audioPlayer.unlock();
    audioPlayer.play(activeTargetText, activeTargetLang, 'target');
  });

  copyBtn.addEventListener('click', () => {
    if (!activeTargetText || !navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
      return;
    }
    navigator.clipboard.writeText(activeTargetText).then(() => {
      clearTimeout(copyTimer);
      copyBtn.classList.add('is-success');
      copyIcon.replaceChildren(icons.createIcon('check', document));
      copyLabel.textContent = msg('copied', 'Copied!');
      copyTimer = setTimeout(() => {
        copyBtn.classList.remove('is-success');
        copyIcon.replaceChildren(icons.createIcon('copy', document));
        copyLabel.textContent = msg('copy', 'Copy');
      }, 1400);
    }).catch(() => {});
  });

  swapBtn.addEventListener('click', () => {
    if (!activeTargetText || !activeSourceLang) return;
    audioPlayer.stop();
    const prevSource = activeSourceText;
    const prevSourceLang = activeSourceLang;
    const prevTarget = activeTargetText;
    const prevTargetLang = activeTargetLang;
    activeSourceText = prevTarget;
    activeOverrideTarget = prevSourceLang;
    sourceBubbleText.textContent = prevTarget;
    sourceCharCount.textContent = `${prevTarget.length.toLocaleString('en-US')} / 5,000`;
    sourceCharCount.classList.toggle('is-warn', prevTarget.length > MAX_CHARS);
    showResult({
      translation: prevSource,
      sourceLang: prevTargetLang,
      targetLang: prevSourceLang
    });
  });

  audioModeBtn.addEventListener('click', () => {
    const nextPref = currentSettings.audioPref === 'auto' ? 'manual' : 'auto';
    currentSettings = { ...currentSettings, audioPref: nextPref };
    updateAudioModeUI(nextPref);
    store.save({ audioPref: nextPref });
  });

  btnUS.addEventListener('click', () => {
    currentSettings = { ...currentSettings, accentPref: 'en-us' };
    updateAccentUI('en-us');
    store.save({ accentPref: 'en-us' });
  });

  btnUK.addEventListener('click', () => {
    currentSettings = { ...currentSettings, accentPref: 'en-gb' };
    updateAccentUI('en-gb');
    store.save({ accentPref: 'en-gb' });
  });

  langSelect.addEventListener('change', () => {
    const nextLang = langSelect.value;
    currentSettings = { ...currentSettings, targetLang: nextLang };
    store.save({ targetLang: nextLang });
    if (activeSourceText) {
      runTranslation(activeSourceText, null);
    }
  });

  selectionIconToggle.addEventListener('change', () => {
    const enabled = selectionIconToggle.checked;
    currentSettings = { ...currentSettings, showSelectionIcon: enabled };
    store.save({ showSelectionIcon: enabled });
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
