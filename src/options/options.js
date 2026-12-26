document.addEventListener('DOMContentLoaded', () => {
  const i18n = globalThis.BabooshI18n;
  const settings = globalThis.BabooshSettings;
  const store = settings.createSettingsStore();

  const audioRadios = document.getElementsByName('audioPref');
  const accentRadios = document.getElementsByName('accentPref');
  const langSelect = document.getElementById('targetLangSelect');
  const statusEl = document.getElementById('status');

  settings.populateLanguageSelect(langSelect, (key, fallback) => i18n.getMessage(key, fallback));
  i18n.applyToDocument(document);

  store.load().then(items => {
    for (const radio of audioRadios) {
      radio.checked = radio.value === items.audioPref;
    }
    for (const radio of accentRadios) {
      radio.checked = radio.value === items.accentPref;
    }
    langSelect.value = items.targetLang;
  });

  const getSelectedValue = (radios, fallback) => {
    for (const radio of radios) {
      if (radio.checked) return radio.value;
    }
    return fallback;
  };

  let statusTimer = null;
  const saveOptions = () => {
    const partial = {
      audioPref: getSelectedValue(audioRadios, settings.DEFAULT_SETTINGS.audioPref),
      accentPref: getSelectedValue(accentRadios, settings.DEFAULT_SETTINGS.accentPref),
      targetLang: langSelect.value
    };

    store.save(partial).then(() => {
      statusEl.textContent = i18n.getMessage('savedMessage', 'Saved!');
      statusEl.classList.add('show');
      clearTimeout(statusTimer);
      statusTimer = setTimeout(() => statusEl.classList.remove('show'), 2000);
    });
  };

  for (const radio of audioRadios) {
    radio.addEventListener('change', saveOptions);
  }
  for (const radio of accentRadios) {
    radio.addEventListener('change', saveOptions);
  }
  langSelect.addEventListener('change', saveOptions);
});
