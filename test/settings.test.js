const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_SETTINGS,
  SUPPORTED_ACCENTS,
  SUPPORTED_LANGUAGES,
  getLanguageDisplayName,
  normalizeSettings,
  createSettingsStore
} = require('../src/utils/settings.js');

function createMemoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    async get(defaults) {
      return { ...defaults, ...data };
    },
    async set(values) {
      Object.assign(data, values);
    }
  };
}

test('normalizeSettings applies defaults and rejects invalid values', () => {
  assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS);
  assert.equal(DEFAULT_SETTINGS.showSelectionIcon, true);
  assert.equal('showOriginal' in DEFAULT_SETTINGS, false);
  assert.deepEqual(
    normalizeSettings({
      audioPref: 'invalid',
      accentPref: 'en-au',
      targetLang: 'xx',
      showSelectionIcon: 'no'
    }),
    DEFAULT_SETTINGS
  );
  // Existing users without showSelectionIcon in storage keep it enabled by default
  assert.equal(
    normalizeSettings({ audioPref: 'manual', accentPref: 'en-gb', targetLang: 'it' }).showSelectionIcon,
    true
  );
  assert.deepEqual(
    normalizeSettings({
      audioPref: 'manual',
      accentPref: 'en-gb',
      targetLang: 'it',
      showSelectionIcon: false
    }),
    {
      audioPref: 'manual',
      accentPref: 'en-gb',
      targetLang: 'it',
      showSelectionIcon: false
    }
  );
});

test('createSettingsStore loads defaults and merges valid partial saves', async () => {
  const store = createSettingsStore(createMemoryStorage());
  assert.deepEqual(await store.load(), DEFAULT_SETTINGS);

  const afterAccent = await store.save({
    accentPref: 'en-gb',
    showSelectionIcon: false,
    unknown: 'ignored'
  });
  assert.deepEqual(afterAccent, {
    audioPref: 'auto',
    accentPref: 'en-gb',
    targetLang: 'fa',
    showSelectionIcon: false
  });

  const afterInvalid = await store.save({
    targetLang: 'nope',
    showSelectionIcon: 'invalid'
  });
  assert.equal(afterInvalid.targetLang, 'fa');
  assert.equal(afterInvalid.showSelectionIcon, false);
});

test('catalog entries have unique codes, locale keys, and display name lookup', () => {
  assert.equal(new Set(SUPPORTED_ACCENTS.map(a => a.code)).size, SUPPORTED_ACCENTS.length);
  assert.equal(new Set(SUPPORTED_LANGUAGES.map(l => l.code)).size, SUPPORTED_LANGUAGES.length);
  assert.equal(getLanguageDisplayName('en'), 'English');
  assert.equal(getLanguageDisplayName('fa'), 'Persian');
  assert.equal(getLanguageDisplayName('zh-CN'), 'Chinese');
  assert.equal(getLanguageDisplayName('en-US'), 'English');
  assert.equal(getLanguageDisplayName(''), 'Auto-detect');
  assert.equal(getLanguageDisplayName('ja'), 'JA');
});
