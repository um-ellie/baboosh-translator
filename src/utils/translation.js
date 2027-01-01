(function (root, factory) {
  const i18nModule =
    (root && root.BabooshI18n) ||
    (typeof require === 'function' ? require('./i18n.js') : null);
  const api = factory(i18nModule);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.BabooshTranslation = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, i18nModule => {
  const MAX_TRANSLATION_CHARS = 5000;

  function checkRtlText(text, isRtlTextFn) {
    if (typeof isRtlTextFn === 'function') return isRtlTextFn(text);
    return i18nModule.isRtlText(text);
  }

  function formatLangCode(code) {
    if (!code) return 'AUTO';
    return String(code).split('-')[0].toUpperCase();
  }

  function resolveTargetLanguage(text, targetLang, isRtlTextFn) {
    if (targetLang === 'fa' && checkRtlText(text, isRtlTextFn)) {
      return 'en';
    }
    return targetLang || 'fa';
  }

  function isAutoReversed(configuredTargetLang, sourceLang, targetLang, overrideTarget, isRtlLanguageFn) {
    if (overrideTarget || configuredTargetLang !== 'fa' || targetLang !== 'en' || !sourceLang) {
      return false;
    }
    if (typeof isRtlLanguageFn === 'function') {
      return isRtlLanguageFn(sourceLang);
    }
    return String(sourceLang).toLowerCase().startsWith('fa');
  }

  function canRetryTranslationError(errorCode) {
    return errorCode !== 'errorTextTooLong' && errorCode !== 'errorNoText';
  }

  function applyElementDirection(element, lang, fallbackText = '', i18n) {
    if (!element) return 'ltr';
    const isRtlLang = i18n && typeof i18n.getDirection === 'function'
      ? i18n.getDirection(lang)
      : 'ltr';
    const isRtlTxt = i18n && typeof i18n.isRtlText === 'function'
      ? i18n.isRtlText(fallbackText)
      : i18nModule.isRtlText(fallbackText);
    const direction = lang ? isRtlLang : isRtlTxt ? 'rtl' : 'ltr';
    element.dir = direction;
    if (element.classList && typeof element.classList.toggle === 'function') {
      element.classList.toggle('bt-fa', direction === 'rtl');
    }
    if (lang) {
      element.lang = lang;
    } else if (typeof element.removeAttribute === 'function') {
      element.removeAttribute('lang');
    }
    return direction;
  }

  function legacyCopy(text, doc = typeof document !== 'undefined' ? document : null) {
    if (!doc || !doc.body || typeof doc.createElement !== 'function') return false;
    const previousFocus = doc.activeElement;
    const field = doc.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
    doc.body.append(field);
    field.select();
    try {
      return typeof doc.execCommand === 'function' ? doc.execCommand('copy') : false;
    } catch {
      return false;
    } finally {
      field.remove();
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus({ preventScroll: true });
      }
    }
  }

  async function copyTextWithFallback(text, deps = {}) {
    if (!text) return false;
    const clipboard = deps.clipboard !== undefined
      ? deps.clipboard
      : typeof navigator !== 'undefined' ? navigator.clipboard : null;
    const doc = deps.document !== undefined
      ? deps.document
      : typeof document !== 'undefined' ? document : null;

    try {
      if (clipboard && typeof clipboard.writeText === 'function') {
        await clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fall back to execCommand below
    }
    return legacyCopy(text, doc);
  }

  function createCopyFeedback({ onResult, onReset, delayMs = 1400, copyFn = copyTextWithFallback }) {
    let timer = null;
    let token = 0;
    let disposed = false;

    function cancel() {
      token++;
      clearTimeout(timer);
      timer = null;
    }

    function dispose() {
      disposed = true;
      cancel();
    }

    async function copy(text) {
      if (disposed || !text) return false;
      const current = ++token;
      const ok = await copyFn(text);
      if (disposed || current !== token) return false;
      clearTimeout(timer);
      if (typeof onResult === 'function') onResult(ok);
      timer = setTimeout(() => {
        timer = null;
        if (!disposed && current === token && typeof onReset === 'function') {
          onReset();
        }
      }, delayMs);
      return ok;
    }

    return { copy, cancel, dispose };
  }

  return {
    MAX_TRANSLATION_CHARS,
    formatLangCode,
    resolveTargetLanguage,
    isAutoReversed,
    canRetryTranslationError,
    applyElementDirection,
    legacyCopy,
    copyTextWithFallback,
    createCopyFeedback
  };
});
