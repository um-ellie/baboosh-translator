(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.BabooshI18n = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const RTL_LANGUAGE_PREFIXES = ['fa', 'ar', 'he', 'ur'];
  const RTL_SCRIPT_REGEX = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

  function isRtlLanguage(lang) {
    if (typeof lang !== 'string') return false;
    const normalized = lang.trim().toLowerCase();
    return RTL_LANGUAGE_PREFIXES.some(
      prefix => normalized === prefix || normalized.startsWith(`${prefix}-`) || normalized.startsWith(`${prefix}_`)
    );
  }

  function isRtlText(text, sampleLength = 50) {
    if (typeof text !== 'string' || !text) return false;
    return RTL_SCRIPT_REGEX.test(text.substring(0, sampleLength));
  }

  function getDirection(lang) {
    return isRtlLanguage(lang) ? 'rtl' : 'ltr';
  }

  function getMessage(key, fallback = '', i18nAdapter = null) {
    const adapter =
      i18nAdapter || (typeof chrome !== 'undefined' && chrome.i18n ? chrome.i18n : null);
    if (!adapter || typeof adapter.getMessage !== 'function') {
      return fallback;
    }
    try {
      return adapter.getMessage(key) || fallback;
    } catch (e) {
      return fallback;
    }
  }

  function applyToDocument(doc, options = {}) {
    if (!doc) return;
    const i18nAdapter =
      options.i18nAdapter || (typeof chrome !== 'undefined' && chrome.i18n ? chrome.i18n : null);
    const version =
      options.version ||
      (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getManifest === 'function'
        ? chrome.runtime.getManifest().version
        : '');

    const elements = doc.querySelectorAll('[data-i18n]');
    for (const element of elements) {
      const messageId = element.getAttribute('data-i18n');
      const message = getMessage(messageId, '', i18nAdapter);
      if (!message) continue;

      if (element.tagName === 'INPUT' && element.type === 'button') {
        element.value = message;
      } else {
        element.textContent = message;
      }
    }

    const attrElements = doc.querySelectorAll('[data-i18n-title]');
    for (const element of attrElements) {
      const messageId = element.getAttribute('data-i18n-title');
      const message = getMessage(messageId, '', i18nAdapter);
      if (message) {
        element.setAttribute('title', message);
      }
    }

    const placeholderElements = doc.querySelectorAll('[data-i18n-placeholder]');
    for (const element of placeholderElements) {
      const messageId = element.getAttribute('data-i18n-placeholder');
      const message = getMessage(messageId, '', i18nAdapter);
      if (message) {
        element.setAttribute('placeholder', message);
      }
    }

    const ariaElements = doc.querySelectorAll('[data-i18n-aria-label]');
    for (const element of ariaElements) {
      const messageId = element.getAttribute('data-i18n-aria-label');
      const message = getMessage(messageId, '', i18nAdapter);
      if (message) {
        element.setAttribute('aria-label', message);
      }
    }

    if (version) {
      const versionElements = doc.querySelectorAll('[data-app-version]');
      for (const element of versionElements) {
        element.textContent = `v${version}`;
      }
    }

    if (i18nAdapter && typeof i18nAdapter.getUILanguage === 'function') {
      const uiLang = i18nAdapter.getUILanguage();
      const direction = getDirection(uiLang);
      if (doc.documentElement) {
        doc.documentElement.dir = direction;
        if (uiLang) doc.documentElement.lang = uiLang;
      }
      if (doc.body) {
        doc.body.dir = direction;
      }
    }
  }

  return {
    RTL_SCRIPT_REGEX,
    isRtlLanguage,
    isRtlText,
    getDirection,
    getMessage,
    applyToDocument
  };
});

if (
  typeof document !== 'undefined' &&
  document.currentScript &&
  document.currentScript.hasAttribute('data-i18n-auto')
) {
  document.addEventListener('DOMContentLoaded', () => {
    globalThis.BabooshI18n.applyToDocument(document);
  });
}
