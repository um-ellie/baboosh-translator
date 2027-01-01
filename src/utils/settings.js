(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.BabooshSettings = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const VALID_AUDIO_PREFS = ['auto', 'manual'];

  const SUPPORTED_ACCENTS = [
    { code: 'en-us', messageKey: 'accentUS', label: 'American (US)' },
    { code: 'en-gb', messageKey: 'accentUK', label: 'British (UK)' }
  ];

  const SUPPORTED_LANGUAGES = [
    { code: 'fa', messageKey: 'langFa', label: 'Persian · فارسی', nameKey: 'langNameFa', nameLabel: 'Persian' },
    { code: 'it', messageKey: 'langIt', label: 'Italian (Italiano)', nameKey: 'langNameIt', nameLabel: 'Italian' },
    { code: 'es', messageKey: 'langEs', label: 'Spanish (Español)', nameKey: 'langNameEs', nameLabel: 'Spanish' },
    { code: 'fr', messageKey: 'langFr', label: 'French (Français)', nameKey: 'langNameFr', nameLabel: 'French' },
    { code: 'de', messageKey: 'langDe', label: 'German (Deutsch)', nameKey: 'langNameDe', nameLabel: 'German' },
    { code: 'zh-CN', messageKey: 'langZh', label: 'Chinese (中文)', nameKey: 'langNameZh', nameLabel: 'Chinese' }
  ];

  const LANGUAGE_DISPLAY_NAMES = Object.freeze({
    en: ['langNameEn', 'English'],
    ...Object.fromEntries(SUPPORTED_LANGUAGES.map(lang => [lang.code, [lang.nameKey, lang.nameLabel]]))
  });

  const DEFAULT_SETTINGS = Object.freeze({
    audioPref: 'auto',
    accentPref: 'en-us',
    targetLang: 'fa',
    showSelectionIcon: true
  });

  const VALID_ACCENT_CODES = new Set(SUPPORTED_ACCENTS.map(item => item.code));
  const VALID_LANGUAGE_CODES = new Set(SUPPORTED_LANGUAGES.map(item => item.code));

  const SETTING_VALIDATORS = Object.freeze({
    audioPref: value => VALID_AUDIO_PREFS.includes(value),
    accentPref: value => VALID_ACCENT_CODES.has(value),
    targetLang: value => VALID_LANGUAGE_CODES.has(value),
    showSelectionIcon: value => typeof value === 'boolean'
  });

  function sanitizeSettingsPatch(raw) {
    const sanitized = {};
    if (!raw || typeof raw !== 'object') return sanitized;
    for (const [key, isValid] of Object.entries(SETTING_VALIDATORS)) {
      if (isValid(raw[key])) {
        sanitized[key] = raw[key];
      }
    }
    return sanitized;
  }

  function normalizeSettings(raw) {
    return {
      ...DEFAULT_SETTINGS,
      ...sanitizeSettingsPatch(raw)
    };
  }

  function getLanguageDisplayName(code, getMessage) {
    const translate = typeof getMessage === 'function' ? getMessage : (_key, fallback) => fallback;
    if (!code) return translate('autoDetect', 'Auto-detect');
    const exact = LANGUAGE_DISPLAY_NAMES[code];
    if (exact) return translate(exact[0], exact[1]);
    const base = String(code).split('-')[0];
    const fallback = LANGUAGE_DISPLAY_NAMES[base];
    if (fallback) return translate(fallback[0], fallback[1]);
    return String(code).toUpperCase();
  }

  function createChromeStorageAdapter(storageArea) {
    const area = storageArea || (typeof chrome !== 'undefined' && chrome.storage ? chrome.storage.sync : null);
    return {
      get(defaults) {
        return new Promise((resolve, reject) => {
          if (!area) {
            resolve({ ...defaults });
            return;
          }
          try {
            area.get(defaults, items => {
              const lastError =
                typeof chrome !== 'undefined' && chrome.runtime ? chrome.runtime.lastError : null;
              if (lastError) {
                reject(new Error(lastError.message || 'Storage read failed'));
                return;
              }
              resolve(items || { ...defaults });
            });
          } catch (error) {
            reject(error);
          }
        });
      },
      set(values) {
        return new Promise((resolve, reject) => {
          if (!area) {
            resolve();
            return;
          }
          try {
            area.set(values, () => {
              const lastError =
                typeof chrome !== 'undefined' && chrome.runtime ? chrome.runtime.lastError : null;
              if (lastError) {
                reject(new Error(lastError.message || 'Storage write failed'));
                return;
              }
              resolve();
            });
          } catch (error) {
            reject(error);
          }
        });
      }
    };
  }

  function createSettingsStore(storageAdapter, options = {}) {
    const adapter = storageAdapter || createChromeStorageAdapter();
    const storageEvents =
      options.onChanged !== undefined
        ? options.onChanged
        : typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged
          ? chrome.storage.onChanged
          : null;

    let revision = 0;
    let cached = null;
    const listeners = new Set();
    let attached = false;

    function notify(changedPatch) {
      const snapshot = { ...(cached || DEFAULT_SETTINGS) };
      for (const listener of listeners) {
        listener(snapshot, changedPatch);
      }
    }

    const handleStorageChange = (changes, areaName) => {
      if (areaName !== 'sync' || !changes || typeof changes !== 'object') return;
      const rawPatch = {};
      for (const [key, change] of Object.entries(changes)) {
        if (change && 'newValue' in change) {
          rawPatch[key] = change.newValue;
        }
      }
      const sanitized = sanitizeSettingsPatch(rawPatch);
      if (Object.keys(sanitized).length === 0) return;
      revision++;
      cached = normalizeSettings({ ...(cached || DEFAULT_SETTINGS), ...sanitized });
      notify(sanitized);
    };

    function ensureSubscribed() {
      if (attached || !storageEvents || typeof storageEvents.addListener !== 'function') return;
      storageEvents.addListener(handleStorageChange);
      attached = true;
    }

    function detachIfIdle() {
      if (
        !attached ||
        listeners.size > 0 ||
        !storageEvents ||
        typeof storageEvents.removeListener !== 'function'
      ) {
        return;
      }
      storageEvents.removeListener(handleStorageChange);
      attached = false;
    }

    async function load() {
      const reqRev = revision;
      const items = await adapter.get({ ...DEFAULT_SETTINGS });
      const normalized = normalizeSettings(items);
      if (reqRev === revision) {
        cached = normalized;
      }
      return { ...(cached || normalized) };
    }

    async function save(partial) {
      const sanitized = sanitizeSettingsPatch(partial);
      if (Object.keys(sanitized).length > 0) {
        revision++;
        cached = normalizeSettings({ ...(cached || DEFAULT_SETTINGS), ...sanitized });
        await adapter.set(sanitized);
      }
      return { ...(cached || (await load())) };
    }

    function subscribe(listener) {
      if (typeof listener !== 'function') return () => {};
      listeners.add(listener);
      ensureSubscribed();
      return () => {
        listeners.delete(listener);
        detachIfIdle();
      };
    }

    return { load, save, subscribe };
  }

  return {
    DEFAULT_SETTINGS,
    SUPPORTED_ACCENTS,
    SUPPORTED_LANGUAGES,
    getLanguageDisplayName,
    normalizeSettings,
    createSettingsStore
  };
});
