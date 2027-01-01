document.addEventListener('DOMContentLoaded', () => {
  const i18n = globalThis.BabooshI18n;
  const settings = globalThis.BabooshSettings;
  const icons = globalThis.BabooshIcons;
  const store = settings.createSettingsStore();

  const langChipsWrap = document.getElementById('targetLangChips');
  const audioButtons = Array.from(document.querySelectorAll('[data-audio-pref]'));
  const accentButtons = Array.from(document.querySelectorAll('[data-accent-pref]'));
  const selectionIconToggle = document.getElementById('showSelectionIconToggle');
  const statusEl = document.getElementById('status');
  const statusText = document.getElementById('statusText');

  const msg = (key, fallback) => i18n.getMessage(key, fallback);

  i18n.applyToDocument(document);
  icons.hydrateIcons(document);

  let currentSettings = { ...settings.DEFAULT_SETTINGS };
  let statusTimer = null;

  function renderLanguageChips() {
    langChipsWrap.replaceChildren();
    for (const lang of settings.SUPPORTED_LANGUAGES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bt-pill-btn lang-chip';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('data-lang-code', lang.code);
      btn.setAttribute('aria-checked', String(currentSettings.targetLang === lang.code));
      btn.classList.toggle('is-active', currentSettings.targetLang === lang.code);
      btn.textContent = msg(lang.messageKey, lang.label);
      btn.addEventListener('click', () => {
        savePartial({ targetLang: lang.code });
      });
      langChipsWrap.appendChild(btn);
    }
  }

  function syncSelectionUI() {
    for (const btn of langChipsWrap.querySelectorAll('[data-lang-code]')) {
      const active = btn.getAttribute('data-lang-code') === currentSettings.targetLang;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', String(active));
    }
    for (const btn of audioButtons) {
      const active = btn.getAttribute('data-audio-pref') === currentSettings.audioPref;
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-checked', String(active));
    }
    for (const btn of accentButtons) {
      const active = btn.getAttribute('data-accent-pref') === currentSettings.accentPref;
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-checked', String(active));
    }
    selectionIconToggle.checked = currentSettings.showSelectionIcon;
  }

  function flashSaved() {
    statusText.textContent = msg('savedMessage', 'Saved!');
    statusEl.classList.add('show');
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => statusEl.classList.remove('show'), 2000);
  }

  function savePartial(partial) {
    currentSettings = { ...currentSettings, ...partial };
    syncSelectionUI();
    store
      .save(partial)
      .then(saved => {
        currentSettings = saved;
        syncSelectionUI();
        flashSaved();
      })
      .catch(() => {});
  }

  renderLanguageChips();
  syncSelectionUI();
  store
    .load()
    .then(items => {
      currentSettings = items;
      syncSelectionUI();
    })
    .catch(() => {});

  const unsubscribe = store.subscribe(items => {
    currentSettings = items;
    syncSelectionUI();
  });

  window.addEventListener('unload', () => {
    unsubscribe();
    clearTimeout(statusTimer);
  });

  for (const btn of audioButtons) {
    btn.addEventListener('click', () => {
      savePartial({ audioPref: btn.getAttribute('data-audio-pref') });
    });
  }

  for (const btn of accentButtons) {
    btn.addEventListener('click', () => {
      savePartial({ accentPref: btn.getAttribute('data-accent-pref') });
    });
  }

  selectionIconToggle.addEventListener('change', () => {
    savePartial({ showSelectionIcon: selectionIconToggle.checked });
  });
});
