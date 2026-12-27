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

  function createSettingsStore(storageAdapter) {
    const adapter = storageAdapter || createChromeStorageAdapter();

    async function load() {
      const items = await adapter.get({ ...DEFAULT_SETTINGS });
      return normalizeSettings(items);
    }

    async function save(partial) {
      const sanitized = sanitizeSettingsPatch(partial);
      if (Object.keys(sanitized).length > 0) {
        await adapter.set(sanitized);
      }
      return load();
    }

    return { load, save };
  }

  return {
    DEFAULT_SETTINGS,
    VALID_AUDIO_PREFS,
    SUPPORTED_ACCENTS,
    SUPPORTED_LANGUAGES,
    LANGUAGE_DISPLAY_NAMES,
    getLanguageDisplayName,
    normalizeSettings,
    createChromeStorageAdapter,
    createSettingsStore
  };
});
