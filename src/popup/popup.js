document.addEventListener('DOMContentLoaded', () => {
  const i18n = globalThis.BabooshI18n;
  const settings = globalThis.BabooshSettings;
  const store = settings.createSettingsStore();

  const audioToggle = document.getElementById('instantAudioToggle');
  const btnUS = document.getElementById('btnAccentUS');
  const btnUK = document.getElementById('btnAccentUK');
  const langSelect = document.getElementById('popupLangSelect');
  const optionsLink = document.getElementById('openOptions');
  const aboutLink = document.getElementById('openAbout');

  settings.populateLanguageSelect(langSelect, (key, fallback) => i18n.getMessage(key, fallback));
  i18n.applyToDocument(document);

  const updateAccentUI = accent => {
    btnUS.classList.toggle('active', accent === 'en-us');
    btnUK.classList.toggle('active', accent === 'en-gb');
  };

  store.load().then(items => {
    audioToggle.checked = items.audioPref === 'auto';
    updateAccentUI(items.accentPref);
    langSelect.value = items.targetLang;
  });

  audioToggle.addEventListener('change', () => {
    store.save({ audioPref: audioToggle.checked ? 'auto' : 'manual' });
  });

  btnUS.addEventListener('click', () => {
    store.save({ accentPref: 'en-us' });
    updateAccentUI('en-us');
  });

  btnUK.addEventListener('click', () => {
    store.save({ accentPref: 'en-gb' });
    updateAccentUI('en-gb');
  });

  langSelect.addEventListener('change', () => {
    store.save({ targetLang: langSelect.value });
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
