const test = require('node:test');
const assert = require('node:assert/strict');
const { FONT_SPECS, ensureContentFonts } = require('../src/utils/fonts.js');

test('FONT_SPECS bundles Inter and Vazirmatn woff2 files', () => {
  const paths = FONT_SPECS.map(s => s.path);
  assert.ok(paths.includes('src/assets/fonts/inter-latin-vf.woff2'));
  assert.ok(paths.includes('src/assets/fonts/vazirmatn-arabic-vf.woff2'));
  assert.ok(paths.includes('src/assets/fonts/vazirmatn-latin-vf.woff2'));
});

test('ensureContentFonts loads ArrayBuffer FontFaces once per document and handles errors gracefully', async () => {
  const added = [];
  const doc = { fonts: { add: face => added.push(face) } };
  const calls = [];

  class FakeFontFace {
    constructor(family, source, descriptors) {
      this.family = family;
      this.source = source;
      this.descriptors = descriptors;
      this.loaded = false;
    }
    async load() {
      this.loaded = true;
      return this;
    }
  }

  const first = await ensureContentFonts(doc, {
    getUrl: p => `moz-extension://test/${p}`,
    fetchImpl: async url => {
      calls.push(url);
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
    },
    FontFaceCtor: FakeFontFace,
    logger: { warn() {} }
  });

  assert.equal(first.skipped, false);
  assert.equal(first.loaded, FONT_SPECS.length);
  assert.equal(added.length, FONT_SPECS.length);
  assert.ok(added.every(f => f.loaded && f.source instanceof ArrayBuffer));
  assert.ok(calls.every(u => u.startsWith('moz-extension://test/')));

  const second = await ensureContentFonts(doc, {
    getUrl: p => `moz-extension://test/${p}`,
    fetchImpl: async () => {
      throw new Error('Should not refetch');
    },
    FontFaceCtor: FakeFontFace
  });
  assert.equal(second.skipped, true);
  assert.equal(second.loaded, 0);

  const failingDoc = { fonts: { add: () => {} } };
  const failed = await ensureContentFonts(failingDoc, {
    getUrl: p => `chrome-extension://test/${p}`,
    fetchImpl: async () => ({ ok: false, status: 404 }),
    FontFaceCtor: FakeFontFace,
    logger: { warn() {} }
  });
  assert.equal(failed.skipped, false);
  assert.equal(failed.loaded, 0);

  // Document whose initial font loads all failed can retry cleanly
  const retry = await ensureContentFonts(failingDoc, {
    getUrl: p => `chrome-extension://test/${p}`,
    fetchImpl: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }),
    FontFaceCtor: FakeFontFace,
    logger: { warn() {} }
  });
  assert.equal(retry.skipped, false);
  assert.equal(retry.loaded, FONT_SPECS.length);
});
