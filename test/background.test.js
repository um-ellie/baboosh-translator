const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MAX_TRANSLATION_CHARS,
  MAX_TTS_CHUNKS,
  splitTextForTts,
  arrayBufferToDataUrl,
  createTranslator
} = require('../src/background/translator.js');

const silentLogger = { warn() {}, error() {} };

function jsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return JSON.stringify(payload);
    }
  };
}

function textResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return body;
    }
  };
}

function audioResponse(bytes, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async arrayBuffer() {
      return new Uint8Array(bytes).buffer;
    }
  };
}

test('splitTextForTts handles normal text, wrapping, empty input, and oversized words', () => {
  assert.deepEqual(splitTextForTts('   '), []);
  assert.deepEqual(splitTextForTts('Hello world this is a test'), ['Hello world this is a test']);

  const word = 'A'.repeat(100);
  assert.deepEqual(splitTextForTts(`${word} ${word}`), [word, word]);

  const longWord = 'B'.repeat(200);
  assert.deepEqual(splitTextForTts(`Start ${longWord} End`), [
    'Start',
    'B'.repeat(180),
    'B'.repeat(20),
    'End'
  ]);
});

test('translate validates empty and overly long text', async () => {
  const translator = createTranslator({
    fetchImpl: () => {
      throw new Error('fetch should not be called');
    },
    logger: silentLogger
  });

  const empty = await translator.translate('   ', 'fa');
  assert.equal(empty.success, false);
  assert.equal(empty.errorCode, 'errorNoText');

  const tooLong = await translator.translate('x'.repeat(MAX_TRANSLATION_CHARS + 1), 'fa');
  assert.equal(tooLong.success, false);
  assert.equal(tooLong.errorCode, 'errorTextTooLong');
});

test('translate applies reverse RTL rule and normalizes primary response', async () => {
  const seenUrls = [];
  const translator = createTranslator({
    fetchImpl: async url => {
      seenUrls.push(url);
      return jsonResponse([[['Hello ', null], ['world', null]], null, 'fa']);
    },
    logger: silentLogger
  });

  const result = await translator.translate('سلام دنیا', 'fa');
  assert.deepEqual(result, {
    success: true,
    translation: 'Hello world',
    sourceLang: 'fa',
    targetLang: 'en'
  });
  assert.match(seenUrls[0], /tl=en/);
});

test('translate fallback preserves sourceLang and targetLang (regression)', async () => {
  const seenUrls = [];
  const translator = createTranslator({
    fetchImpl: async url => {
      seenUrls.push(url);
      if (url.includes('translate.googleapis.com')) {
        return textResponse('<html>blocked</html>', 200);
      }
      return jsonResponse([[['سلام', null]], null, 'en']);
    },
    logger: silentLogger
  });

  const result = await translator.translate('Hello', 'fa');
  assert.equal(seenUrls.length, 2);
  assert.deepEqual(result, {
    success: true,
    translation: 'سلام',
    sourceLang: 'en',
    targetLang: 'fa'
  });
});

test('translate returns error when both endpoints fail', async () => {
  const translator = createTranslator({
    fetchImpl: async () => textResponse('error', 503),
    logger: silentLogger
  });

  const result = await translator.translate('Hello', 'fa');
  assert.equal(result.success, false);
  assert.equal(result.errorCode, 'errorTranslationFailed');
});

test('getAudio resolves accent for en, detects RTL when lang omitted, and falls back across endpoints', async () => {
  const seenUrls = [];
  const translator = createTranslator({
    fetchImpl: async url => {
      seenUrls.push(url);
      if (url.includes('translate.google.as')) {
        return audioResponse([], 500);
      }
      return audioResponse([72, 105]);
    },
    logger: silentLogger
  });

  const enResult = await translator.getAudio('Hello', 'en', 'en-gb');
  assert.equal(enResult.success, true);
  assert.equal(enResult.lang, 'en-gb');
  assert.equal(enResult.audioDataUrls[0], arrayBufferToDataUrl(new Uint8Array([72, 105]).buffer));
  assert.ok(seenUrls.some(url => url.includes('tl=en-gb')));
  assert.ok(seenUrls.some(url => url.includes('translate.google.com')));

  seenUrls.length = 0;
  const faResult = await translator.getAudio('سلام', null, 'en-us');
  assert.equal(faResult.success, true);
  assert.equal(faResult.lang, 'fa');
  assert.ok(seenUrls.every(url => url.includes('tl=fa')));
});

test('getAudio enforces empty and chunk-count limits', async () => {
  const translator = createTranslator({
    fetchImpl: async () => audioResponse([1]),
    logger: silentLogger
  });

  const empty = await translator.getAudio('', 'en', 'en-us');
  assert.equal(empty.success, false);
  assert.equal(empty.errorCode, 'errorNoText');

  const huge = Array.from({ length: MAX_TTS_CHUNKS + 1 }, () => 'word'.repeat(40)).join(' ');
  const tooMany = await translator.getAudio(huge, 'en', 'en-us');
  assert.equal(tooMany.success, false);
  assert.equal(tooMany.errorCode, 'errorTooManyChunks');
});
