(function (root, factory) {
  const geometryModule =
    (root && root.BabooshGeometry) ||
    (typeof require === 'function' ? require('./geometry.js') : null);
  const translationModule =
    (root && root.BabooshTranslation) ||
    (typeof require === 'function' ? require('../utils/translation.js') : null);
  const api = factory(geometryModule, translationModule);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.BabooshCardController = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, (geometryModule, translationModule) => {
  function createCardController(deps = {}) {
    const settingsStore = deps.settingsStore;
    const messenger = deps.messenger;
    const audioPlayer = deps.audioPlayer || { play() {}, stop() {} };
    const geometry = deps.geometry || geometryModule;
    const canRetryError =
      deps.canRetryError ||
      (translationModule && translationModule.canRetryTranslationError);
    const maxChars =
      deps.maxChars || (translationModule ? translationModule.MAX_TRANSLATION_CHARS : 5000);
    const defaultErrorMessage = deps.defaultErrorMessage || 'Translation error.';
    const tooLongMessage = deps.tooLongMessage || 'Please select 5,000 characters or fewer.';
    const onStateChange = typeof deps.onStateChange === 'function' ? deps.onStateChange : () => {};
    const onClose = typeof deps.onClose === 'function' ? deps.onClose : () => {};

    let destroyed = false;
    let requestToken = 0;

    const initialText = typeof deps.initialText === 'string' ? deps.initialText : '';

    const state = {
      status: initialText ? 'loading' : 'empty',
      sourceText: initialText,
      targetText: '',
      detectedSourceLang: null,
      finalTargetLang: null,
      overrideTargetLang: null,
      configuredTargetLang: 'fa',
      errorMessage: '',
      errorCode: null,
      canRetry: false,
      cardMode: geometry.classifyTextLength(initialText, ''),
      sourceExpanded: false,
      langMenuOpen: false,
      isPinned: false,
      hasCustomPosition: false,
      audioPref: 'auto'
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

    function applySettings(items) {
      if (destroyed || !items) return;
      if (items.targetLang) {
        state.configuredTargetLang = items.targetLang;
      }
      if (items.audioPref) {
        state.audioPref = items.audioPref;
      }
      emit('settings');
    }

    function setError(errorCode, errorMessage) {
      state.status = 'error';
      state.errorCode = errorCode || null;
      state.errorMessage = errorMessage || defaultErrorMessage;
      state.canRetry = canRetryError(state.errorCode);
      emit('error');
    }

    function reset() {
      if (destroyed) return;
      requestToken++;
      audioPlayer.stop();
      state.status = 'empty';
      state.sourceText = '';
      state.targetText = '';
      state.detectedSourceLang = null;
      state.finalTargetLang = null;
      state.overrideTargetLang = null;
      state.errorMessage = '';
      state.errorCode = null;
      state.canRetry = false;
      state.sourceExpanded = false;
      state.isPinned = false;
      state.cardMode = geometry.classifyTextLength('', '');
      emit('empty');
    }

    function translate(targetLangOverride = null, options = {}) {
      if (destroyed) return Promise.resolve(null);
      const token = ++requestToken;
      if (options.stopAudio !== false) {
        audioPlayer.stop();
      }
      state.overrideTargetLang = options.isOverride === false ? null : targetLangOverride;
      state.status = 'loading';
      state.errorMessage = '';
      state.errorCode = null;
      state.canRetry = false;
      emit('loading');

      if (state.sourceText.length > maxChars) {
        setError('errorTextTooLong', tooLongMessage);
        return Promise.resolve({
          success: false,
          errorCode: 'errorTextTooLong',
          error: tooLongMessage
        });
      }

      return Promise.resolve()
        .then(() => messenger.translateText(state.sourceText, targetLangOverride))
        .then(response => {
          if (destroyed || token !== requestToken) return null;
          if (response && response.success) {
            state.status = 'success';
            state.targetText = response.translation;
            state.detectedSourceLang = response.sourceLang;
            state.finalTargetLang = response.targetLang;
            syncCardMode();
            emit('result');
            if (options.playAutoAudio && state.audioPref === 'auto') {
              audioPlayer.play(state.sourceText, state.detectedSourceLang, 'source');
            }
          } else {
            const errorCode = response && response.errorCode ? response.errorCode : null;
            setError(errorCode, response && response.error ? response.error : defaultErrorMessage);
          }
          return response;
        })
        .catch(() => {
          if (destroyed || token !== requestToken) return null;
          setError('errorTranslationFailed', defaultErrorMessage);
          return {
            success: false,
            errorCode: 'errorTranslationFailed',
            error: defaultErrorMessage
          };
        });
    }

    function submitText(rawText, overrideTargetLang = null) {
      if (destroyed) return Promise.resolve(null);
      const text = typeof rawText === 'string' ? rawText.trim() : '';
      if (!text) {
        reset();
        return Promise.resolve(null);
      }
      state.sourceText = text;
      state.targetText = '';
      state.detectedSourceLang = null;
      state.finalTargetLang = null;
      state.cardMode = geometry.classifyTextLength(text, '');
      return translate(overrideTargetLang, { playAutoAudio: true });
    }

    function start() {
      if (destroyed) return Promise.resolve(null);
      return Promise.resolve(settingsStore.load())
        .then(items => {
          if (destroyed) return null;
          applySettings(items);
          return translate(state.configuredTargetLang, { playAutoAudio: true });
        })
        .catch(() => {
          if (destroyed) return null;
          return translate(state.configuredTargetLang, { playAutoAudio: true });
        });
    }

    function retry() {
      if (destroyed || !state.sourceText) return Promise.resolve(null);
      const target =
        state.overrideTargetLang !== null ? state.overrideTargetLang : state.configuredTargetLang;
      return translate(target, { playAutoAudio: false });
    }

    function swap() {
      if (destroyed || !state.targetText || !state.detectedSourceLang) return;
      audioPlayer.stop();
      const prevSource = state.sourceText;
      const prevSourceLang = state.detectedSourceLang;
      const prevTarget = state.targetText;
      const prevTargetLang = state.finalTargetLang;
      state.status = 'success';
      state.sourceText = prevTarget;
      state.targetText = prevSource;
      state.detectedSourceLang = prevTargetLang;
      state.finalTargetLang = prevSourceLang;
      state.overrideTargetLang = prevSourceLang;
      state.errorMessage = '';
      state.errorCode = null;
      state.canRetry = false;
      syncCardMode();
      emit('result');
    }

    function selectTargetLanguage(langCode, options = {}) {
      if (destroyed || !langCode) return Promise.resolve(null);
      state.configuredTargetLang = langCode;
      state.finalTargetLang = null;
      state.overrideTargetLang = null;
      state.langMenuOpen = false;
      emit('language');
      if (settingsStore && typeof settingsStore.save === 'function') {
        Promise.resolve(settingsStore.save({ targetLang: langCode })).catch(() => {});
      }
      if (options.skipTranslate || !state.sourceText) {
        return Promise.resolve(null);
      }
      return translate(langCode, { playAutoAudio: false, isOverride: false });
    }

    function applyExternalTargetLang(langCode) {
      if (destroyed || !langCode || langCode === state.configuredTargetLang) return;
      state.configuredTargetLang = langCode;
      state.overrideTargetLang = null;
      emit('external-language');
      if (state.sourceText && state.status !== 'loading') {
        translate(langCode, { playAutoAudio: false, isOverride: false });
      }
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
      submitText,
      translate,
      retry,
      swap,
      reset,
      applySettings,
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
