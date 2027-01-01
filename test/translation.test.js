const test = require('node:test');
const assert = require('node:assert/strict');
const i18n = require('../src/utils/i18n.js');
const {
  MAX_TRANSLATION_CHARS,
  formatLangCode,
  resolveTargetLanguage,
  isAutoReversed,
  canRetryTranslationError,
  applyElementDirection,
  copyTextWithFallback,
  createCopyFeedback
} = require('../src/utils/translation.js');

test('MAX_TRANSLATION_CHARS is 5000 and formatLangCode normalizes codes', () => {
  assert.equal(MAX_TRANSLATION_CHARS, 5000);
  assert.equal(formatLangCode(''), 'AUTO');
  assert.equal(formatLangCode(null), 'AUTO');
  assert.equal(formatLangCode('en-us'), 'EN');
  assert.equal(formatLangCode('zh-CN'), 'ZH');
});

test('resolveTargetLanguage reverses fa -> en for RTL input', () => {
  assert.equal(resolveTargetLanguage('سلام دنیا', 'fa', i18n.isRtlText), 'en');
  assert.equal(resolveTargetLanguage('Hello', 'fa', i18n.isRtlText), 'fa');
  assert.equal(resolveTargetLanguage('سلام', 'fr', i18n.isRtlText), 'fr');
  assert.equal(resolveTargetLanguage('Hello', '', i18n.isRtlText), 'fa');
});

test('isAutoReversed detects automatic fa-to-en reversal only without override', () => {
  assert.equal(isAutoReversed('fa', 'fa', 'en', null, i18n.isRtlLanguage), true);
  assert.equal(isAutoReversed('fa', 'fa', 'en', 'en', i18n.isRtlLanguage), false);
  assert.equal(isAutoReversed('en', 'fa', 'en', null, i18n.isRtlLanguage), false);
  assert.equal(isAutoReversed('fa', 'en', 'fa', null, i18n.isRtlLanguage), false);
});

test('canRetryTranslationError rejects empty and too-long errors', () => {
  assert.equal(canRetryTranslationError('errorTextTooLong'), false);
  assert.equal(canRetryTranslationError('errorNoText'), false);
  assert.equal(canRetryTranslationError('errorTranslationFailed'), true);
  assert.equal(canRetryTranslationError(null), true);
});

test('applyElementDirection sets dir, bt-fa class, and lang attribute', () => {
  const classes = new Set();
  const attrs = {};
  const el = {
    dir: '',
    lang: '',
    classList: {
      toggle(name, force) {
        if (force) classes.add(name);
        else classes.delete(name);
      }
    },
    removeAttribute(name) {
      delete attrs[name];
      if (name === 'lang') el.lang = '';
    }
  };

  assert.equal(applyElementDirection(el, 'fa', 'سلام', i18n), 'rtl');
  assert.equal(el.dir, 'rtl');
  assert.equal(el.lang, 'fa');
  assert.equal(classes.has('bt-fa'), true);

  assert.equal(applyElementDirection(el, null, 'Hello', i18n), 'ltr');
  assert.equal(el.dir, 'ltr');
  assert.equal(el.lang, '');
  assert.equal(classes.has('bt-fa'), false);
});

test('copyTextWithFallback prefers Clipboard API and falls back to legacyCopy', async () => {
  let copied = '';
  const ok1 = await copyTextWithFallback('hello', {
    clipboard: { writeText: async t => { copied = t; } },
    document: null
  });
  assert.equal(ok1, true);
  assert.equal(copied, 'hello');

  let removed = false;
  const fakeDoc = {
    activeElement: null,
    body: { append() {} },
    createElement() {
      return {
        style: {},
        setAttribute() {},
        select() {},
        remove() { removed = true; }
      };
    },
    execCommand(cmd) {
      return cmd === 'copy';
    }
  };

  const ok2 = await copyTextWithFallback('fallback', {
    clipboard: { writeText: async () => { throw new Error('blocked'); } },
    document: fakeDoc
  });
  assert.equal(ok2, true);
  assert.equal(removed, true);
  assert.equal(await copyTextWithFallback('', { clipboard: null, document: null }), false);
});

test('createCopyFeedback fires result/reset and cancels cleanly on dispose', async () => {
  const events = [];
  const feedback = createCopyFeedback({
    delayMs: 15,
    copyFn: async () => true,
    onResult: ok => events.push(['result', ok]),
    onReset: () => events.push(['reset'])
  });

  await feedback.copy('hello');
  assert.deepEqual(events, [['result', true]]);
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.deepEqual(events, [['result', true], ['reset']]);

  let resolveSlow;
  const slowFeedback = createCopyFeedback({
    delayMs: 10,
    copyFn: () => new Promise(resolve => { resolveSlow = resolve; }),
    onResult: ok => events.push(['slow', ok]),
    onReset: () => events.push(['slow-reset'])
  });
  const pending = slowFeedback.copy('late');
  slowFeedback.dispose();
  resolveSlow(true);
  await pending;
  assert.deepEqual(events, [['result', true], ['reset']]);
});
