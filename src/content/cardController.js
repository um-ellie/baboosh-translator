(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.BabooshCardController = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  function defaultClassifyTextLength(sourceText = '', translationText = '') {
    const src = typeof sourceText === 'string' ? sourceText.trim() : '';
    const tr = typeof translationText === 'string' ? translationText.trim() : '';
    if (src.length > 160 || tr.length > 220) return 'long';
    const srcWords = src ? src.split(/\s+/).length : 0;
    if (src.length <= 28 && srcWords <= 2 && !src.includes('\n') && !tr.includes('\n') && tr.length <= 60) {
      return 'word';
    }
    return 'sentence';
  }

  function defaultCanRetry(errorCode) {
    return errorCode !== 'errorTextTooLong' && errorCode !== 'errorNoText';
  }

  function createCardController(deps = {}) {
    const settingsStore = deps.settingsStore;
    const messenger = deps.messenger;
    const audioPlayer = deps.audioPlayer || { play() {}, stop() {} };
    const geometry = deps.geometry || { classifyTextLength: defaultClassifyTextLength };
    const canRetryError = deps.canRetryError || defaultCanRetry;
    const defaultErrorMessage = deps.defaultErrorMessage || 'Translation error.';
    const onStateChange = typeof deps.onStateChange === 'function' ? deps.onStateChange : () => {};
    const onClose = typeof deps.onClose === 'function' ? deps.onClose : () => {};

    let destroyed = false;
    let requestToken = 0;

    const state = {
      status: 'loading',
      sourceText: typeof deps.initialText === 'string' ? deps.initialText : '',
      targetText: '',
      detectedSourceLang: null,
      finalTargetLang: null,
      configuredTargetLang: deps.initialTargetLang || 'fa',
      errorMessage: '',
      errorCode: null,
      canRetry: false,
      cardMode: geometry.classifyTextLength(deps.initialText || '', ''),
      sourceExpanded: false,
      langMenuOpen: false,
      isPinned: false,
      hasCustomPosition: false,
      audioPref: 'manual'
    };

    function getState() {
      return { ...state };
    }

    function emit(reason = 'update') {
      if (destroyed) return;
      onStateChange(getState(), reason);
    }

    function syncCardMode() {
      const nextMode = geometry.classifyTextLength(state.sourceText, state.targetText);
      state.cardMode = nextMode;
      if (nextMode !== 'long' && state.isPinned) {
        state.isPinned = false;
      }
    }

    function translate(targetLangOverride = null, options = {}) {
      if (destroyed) return Promise.resolve(null);
      const token = ++requestToken;
      if (options.stopAudio !== false) {
        audioPlayer.stop();
      }
      state.status = 'loading';
      state.errorMessage = '';
      state.errorCode = null;
      state.canRetry = false;
      emit('loading');

      return Promise.resolve(messenger.translateText(state.sourceText, targetLangOverride)).then(
        response => {
          if (destroyed || token !== requestToken) return null;
          if (response && response.success) {
            state.status = 'success';
            state.targetText = response.translation;
            state.detectedSourceLang = response.sourceLang;
            state.finalTargetLang = response.targetLang;
            syncCardMode();
            emit('result');
          } else {
            const errorCode = response && response.errorCode ? response.errorCode : null;
            state.status = 'error';
            state.errorCode = errorCode;
            state.errorMessage =
              response && response.error ? response.error : defaultErrorMessage;
            state.canRetry = canRetryError(errorCode);
            emit('error');
          }
          return response;
        }
      );
    }

    function start() {
      if (destroyed) return Promise.resolve(null);
      return Promise.resolve(settingsStore.load())
        .then(items => {
          if (destroyed) return null;
          if (items && items.targetLang) {
            state.configuredTargetLang = items.targetLang;
          }
          if (items && items.audioPref) {
            state.audioPref = items.audioPref;
          }
          emit('settings');
          if (state.audioPref === 'auto') {
            audioPlayer.play(state.sourceText, null, 'source');
          }
          return translate(state.configuredTargetLang, { stopAudio: false });
        })
        .catch(() => {
          if (destroyed) return null;
          return translate(state.configuredTargetLang, { stopAudio: false });
        });
    }

    function retry() {
      return translate(state.configuredTargetLang);
    }

    function selectTargetLanguage(langCode) {
      if (destroyed || !langCode) return Promise.resolve(null);
      state.configuredTargetLang = langCode;
      state.finalTargetLang = null;
      state.langMenuOpen = false;
      emit('language');
      if (settingsStore && typeof settingsStore.save === 'function') {
        Promise.resolve(settingsStore.save({ targetLang: langCode })).catch(() => {});
      }
      return translate(langCode);
    }

    function applyExternalTargetLang(langCode) {
      if (destroyed || !langCode || langCode === state.configuredTargetLang) return;
      state.configuredTargetLang = langCode;
      emit('external-language');
    }

    function setSourceExpanded(expanded) {
      if (destroyed) return;
      state.sourceExpanded = Boolean(expanded);
      emit('source-expanded');
    }

    function toggleSourceExpanded() {
      setSourceExpanded(!state.sourceExpanded);
    }

    function setLangMenuOpen(open) {
      if (destroyed) return;
      state.langMenuOpen = Boolean(open);
      emit('lang-menu');
    }

    function toggleLangMenu() {
      setLangMenuOpen(!state.langMenuOpen);
    }

    function setPinned(pinned) {
      if (destroyed) return;
      state.isPinned = Boolean(pinned);
      emit('pin');
    }

    function togglePinned() {
      setPinned(!state.isPinned);
    }

    function markCustomPosition() {
      state.hasCustomPosition = true;
    }

    function handleEscape() {
      if (destroyed) return 'ignored';
      if (state.langMenuOpen) {
        setLangMenuOpen(false);
        return 'menu-closed';
      }
      onClose();
      return 'card-closed';
    }

    function handleOutsideClick() {
      if (destroyed || state.isPinned) return false;
      onClose();
      return true;
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      requestToken++;
      audioPlayer.stop();
    }

    return {
      start,
      translate,
      retry,
      selectTargetLanguage,
      applyExternalTargetLang,
      setSourceExpanded,
      toggleSourceExpanded,
      setLangMenuOpen,
      toggleLangMenu,
      setPinned,
      togglePinned,
      markCustomPosition,
      handleEscape,
      handleOutsideClick,
      getState,
      destroy
    };
  }

  return { createCardController };
});
