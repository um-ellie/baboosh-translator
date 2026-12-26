const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_SETTINGS,
  SUPPORTED_ACCENTS,
  SUPPORTED_LANGUAGES,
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
  assert.deepEqual(
    normalizeSettings({ audioPref: 'invalid', accentPref: 'en-au', targetLang: 'xx' }),
    DEFAULT_SETTINGS
  );
  assert.deepEqual(
    normalizeSettings({ audioPref: 'manual', accentPref: 'en-gb', targetLang: 'it' }),
    { audioPref: 'manual', accentPref: 'en-gb', targetLang: 'it' }
  );
});

test('createSettingsStore loads defaults and merges valid partial saves', async () => {
  const store = createSettingsStore(createMemoryStorage());
  assert.deepEqual(await store.load(), DEFAULT_SETTINGS);

  const afterAccent = await store.save({ accentPref: 'en-gb', unknown: 'ignored' });
  assert.deepEqual(afterAccent, {
    audioPref: 'auto',
    accentPref: 'en-gb',
    targetLang: 'fa'
  });

  const afterInvalid = await store.save({ targetLang: 'nope' });
  assert.equal(afterInvalid.targetLang, 'fa');
});

test('catalog entries have unique codes and locale keys', () => {
  assert.equal(new Set(SUPPORTED_ACCENTS.map(a => a.code)).size, SUPPORTED_ACCENTS.length);
  assert.equal(new Set(SUPPORTED_LANGUAGES.map(l => l.code)).size, SUPPORTED_LANGUAGES.length);
});
