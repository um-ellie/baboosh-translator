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
    { code: 'en-us', flag: '🇺🇸', messageKey: 'accentUS', label: 'American (US)' },
    { code: 'en-gb', flag: '🇬🇧', messageKey: 'accentUK', label: 'British (UK)' }
  ];

  const SUPPORTED_LANGUAGES = [
    { code: 'fa', messageKey: 'langFa', label: 'Persian · فارسی' },
    { code: 'it', messageKey: 'langIt', label: 'Italian (Italiano)' },
    { code: 'es', messageKey: 'langEs', label: 'Spanish (Español)' },
    { code: 'fr', messageKey: 'langFr', label: 'French (Français)' },
    { code: 'de', messageKey: 'langDe', label: 'German (Deutsch)' },
    { code: 'zh-CN', messageKey: 'langZh', label: 'Chinese (中文)' }
  ];

  const DEFAULT_SETTINGS = Object.freeze({
    audioPref: 'auto',
    accentPref: 'en-us',
    targetLang: 'fa',
    showOriginal: false,
    showSelectionIcon: true
  });

  const VALID_ACCENT_CODES = new Set(SUPPORTED_ACCENTS.map(item => item.code));
  const VALID_LANGUAGE_CODES = new Set(SUPPORTED_LANGUAGES.map(item => item.code));

  function normalizeSettings(raw) {
    const input = raw && typeof raw === 'object' ? raw : {};
    return {
      audioPref: VALID_AUDIO_PREFS.includes(input.audioPref) ? input.audioPref : DEFAULT_SETTINGS.audioPref,
      accentPref: VALID_ACCENT_CODES.has(input.accentPref) ? input.accentPref : DEFAULT_SETTINGS.accentPref,
      targetLang: VALID_LANGUAGE_CODES.has(input.targetLang) ? input.targetLang : DEFAULT_SETTINGS.targetLang,
      showOriginal: typeof input.showOriginal === 'boolean' ? input.showOriginal : DEFAULT_SETTINGS.showOriginal,
      showSelectionIcon:
        typeof input.showSelectionIcon === 'boolean'
          ? input.showSelectionIcon
          : DEFAULT_SETTINGS.showSelectionIcon
    };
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
      const sanitized = {};
      if (partial && typeof partial === 'object') {
        if (VALID_AUDIO_PREFS.includes(partial.audioPref)) sanitized.audioPref = partial.audioPref;
        if (VALID_ACCENT_CODES.has(partial.accentPref)) sanitized.accentPref = partial.accentPref;
        if (VALID_LANGUAGE_CODES.has(partial.targetLang)) sanitized.targetLang = partial.targetLang;
        if (typeof partial.showOriginal === 'boolean') sanitized.showOriginal = partial.showOriginal;
        if (typeof partial.showSelectionIcon === 'boolean') {
          sanitized.showSelectionIcon = partial.showSelectionIcon;
        }
      }
      if (Object.keys(sanitized).length > 0) {
        await adapter.set(sanitized);
      }
      return load();
    }

    return { load, save };
  }

  function populateLanguageSelect(selectEl, getMessage) {
    if (!selectEl) return;
    const translate = typeof getMessage === 'function' ? getMessage : (key, fallback) => fallback;
    selectEl.textContent = '';
    const doc = selectEl.ownerDocument;
    for (const lang of SUPPORTED_LANGUAGES) {
      const option = doc.createElement('option');
      option.value = lang.code;
      option.setAttribute('data-i18n', lang.messageKey);
      option.textContent = translate(lang.messageKey, lang.label);
      selectEl.appendChild(option);
    }
  }

  return {
    DEFAULT_SETTINGS,
    VALID_AUDIO_PREFS,
    SUPPORTED_ACCENTS,
    SUPPORTED_LANGUAGES,
    normalizeSettings,
    createChromeStorageAdapter,
    createSettingsStore,
    populateLanguageSelect
  };
});
