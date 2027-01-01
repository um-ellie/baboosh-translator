const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { isRtlLanguage, isRtlText, getDirection, applyToDocument } = require('../src/utils/i18n.js');
const { SUPPORTED_ACCENTS, SUPPORTED_LANGUAGES } = require('../src/utils/settings.js');

const root = path.resolve(__dirname, '..');

test('direction helpers classify RTL languages and scripts consistently', () => {
  assert.equal(isRtlLanguage('fa'), true);
  assert.equal(isRtlLanguage('fa-IR'), true);
  assert.equal(isRtlLanguage('ar'), true);
  assert.equal(isRtlLanguage('en-us'), false);
  assert.equal(getDirection('fa'), 'rtl');
  assert.equal(getDirection('en'), 'ltr');

  assert.equal(isRtlText('سلام دنیا'), true);
  assert.equal(isRtlText('שלום עולם'), true);
  assert.equal(isRtlText('Hello world'), false);
  assert.equal(isRtlText(''), false);
});

test('applyToDocument updates documentElement lang/dir and body dir', () => {
  const doc = {
    documentElement: { dir: 'ltr', lang: 'en' },
    body: { dir: 'ltr' },
    querySelectorAll() {
      return [];
    }
  };
  applyToDocument(doc, {
    i18nAdapter: {
      getMessage: key => key,
      getUILanguage: () => 'fa'
    },
    version: '3.1.0'
  });
  assert.equal(doc.documentElement.dir, 'rtl');
  assert.equal(doc.documentElement.lang, 'fa');
  assert.equal(doc.body.dir, 'rtl');
});

test('en and fa locale files have identical keys and non-empty messages', () => {
  const en = JSON.parse(fs.readFileSync(path.join(root, '_locales/en/messages.json'), 'utf8'));
  const fa = JSON.parse(fs.readFileSync(path.join(root, '_locales/fa/messages.json'), 'utf8'));

  assert.deepEqual(Object.keys(en).sort(), Object.keys(fa).sort());
  for (const [key, entry] of Object.entries(en)) {
    assert.ok(entry.message && entry.message.trim(), `en missing message for ${key}`);
    assert.ok(fa[key].message && fa[key].message.trim(), `fa missing message for ${key}`);
  }
});

test('all data-i18n attributes and catalog keys exist in locales', () => {
  const en = JSON.parse(fs.readFileSync(path.join(root, '_locales/en/messages.json'), 'utf8'));
  const htmlFiles = [
    'src/popup/popup.html',
    'src/options/options.html',
    'src/about/about.html'
  ];

  for (const rel of htmlFiles) {
    const content = fs.readFileSync(path.join(root, rel), 'utf8');
    for (const match of content.matchAll(/data-i18n="([^"]+)"/g)) {
      assert.ok(en[match[1]], `${rel}: unknown data-i18n key "${match[1]}"`);
    }
    assert.doesNotMatch(content, />v\d+\.\d+\.\d+</, `${rel}: hardcoded version string found`);
  }

  for (const item of [...SUPPORTED_ACCENTS, ...SUPPORTED_LANGUAGES]) {
    assert.ok(en[item.messageKey], `missing locale key "${item.messageKey}"`);
  }

  // Popup emojis must not be placed inside [data-i18n] elements.
  const popupHtml = fs.readFileSync(path.join(root, 'src/popup/popup.html'), 'utf8');
  for (const match of popupHtml.matchAll(/data-i18n="[^"]+">([^<]*)</g)) {
    assert.doesNotMatch(match[1], /[🔊🇺🇸🇬🇧⚙️ℹ️]/, `popup.html puts emoji inside data-i18n: ${match[1]}`);
  }
});
