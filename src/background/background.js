if (typeof importScripts === 'function' && !globalThis.BabooshTranslator) {
  importScripts(
    '../utils/i18n.js',
    '../utils/settings.js',
    '../utils/translation.js',
    '../utils/messaging.js',
    './translator.js'
  );
}

const i18n = globalThis.BabooshI18n;
const settingsStore = globalThis.BabooshSettings.createSettingsStore();
const translator = globalThis.BabooshTranslator.createTranslator({
  isRtlText: i18n.isRtlText,
  getMessage: key => i18n.getMessage(key, '')
});

globalThis.BabooshMessaging.attachMessageDispatcher(chrome.runtime, {
  async translate(text, targetLang) {
    const settings = await settingsStore.load();
    return translator.translate(text, targetLang || settings.targetLang);
  },
  async getAudio(text, lang) {
    const settings = await settingsStore.load();
    return translator.getAudio(text, lang, settings.accentPref);
  }
});

// "About Baboosh Translate" appears in the extension action's context menu
// (contexts: ["action"]), not as a page right-click item. The try/catch
// makes creation idempotent on extension reload — Chrome throws if the ID
// already exists, Firefox silently ignores the duplicate.
chrome.runtime.onInstalled.addListener(() => {
  try {
    chrome.contextMenus.create(
      {
        id: 'about_baboosh',
        title: i18n.getMessage('aboutTitle', 'About Baboosh Translate'),
        contexts: ['action']
      },
      () => {
        // Consume lastError in Chrome MV3 when the item already exists after reload.
        void chrome.runtime.lastError;
      }
    );
  } catch (e) {
    // Item already exists (e.g. after a dev reload); safe to ignore.
  }
});

chrome.contextMenus.onClicked.addListener(info => {
  if (info.menuItemId === 'about_baboosh') {
    chrome.tabs.create({
      url: chrome.runtime.getURL('src/about/about.html')
    });
  }
});
