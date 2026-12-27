const test = require('node:test');
const assert = require('node:assert/strict');
const { createCardController } = require('../src/content/cardController.js');
const geometry = require('../src/content/geometry.js');

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('cardController ignores stale translation responses', async () => {
  const first = deferred();
  const second = deferred();
  const calls = [first.promise, second.promise];
  const reasons = [];

  const controller = createCardController({
    initialText: 'Hello',
    settingsStore: { load: async () => ({ targetLang: 'fa', audioPref: 'manual' }) },
    messenger: { translateText: () => calls.shift() },
    geometry,
    onStateChange: (_state, reason) => reasons.push(reason)
  });

  const p1 = controller.translate('fa');
  const p2 = controller.translate('fr');

  second.resolve({ success: true, translation: 'Bonjour', sourceLang: 'en', targetLang: 'fr' });
  await p2;
  first.resolve({ success: true, translation: 'سلام', sourceLang: 'en', targetLang: 'fa' });
  await p1;

  const finalState = controller.getState();
  assert.equal(finalState.targetText, 'Bonjour');
  assert.equal(finalState.finalTargetLang, 'fr');
  assert.equal(reasons.filter(r => r === 'result').length, 1);
});

test('cardController enforces Escape precedence and pin guard on outside click', () => {
  let closed = 0;
  const controller = createCardController({
    initialText: 'a'.repeat(180),
    settingsStore: { load: async () => ({ targetLang: 'fa', audioPref: 'manual' }) },
    messenger: { translateText: async () => ({ success: true, translation: 'ok', sourceLang: 'en', targetLang: 'fa' }) },
    geometry,
    onClose: () => closed++
  });

  // Escape closes language menu before dismissing card
  controller.setLangMenuOpen(true);
  assert.equal(controller.handleEscape(), 'menu-closed');
  assert.equal(controller.getState().langMenuOpen, false);
  assert.equal(closed, 0);

  // Second Escape closes the card
  assert.equal(controller.handleEscape(), 'card-closed');
  assert.equal(closed, 1);

  // Pinned card resists outside click
  controller.setPinned(true);
  assert.equal(controller.handleOutsideClick(), false);
  assert.equal(closed, 1);

  controller.setPinned(false);
  assert.equal(controller.handleOutsideClick(), true);
  assert.equal(closed, 2);
});

test('cardController persists language switches, auto-unpins short cards, and checks retry eligibility', async () => {
  const saved = [];
  const audioCalls = [];
  let response = { success: false, errorCode: 'errorTextTooLong', error: 'Too long' };

  const controller = createCardController({
    initialText: 'Hello',
    settingsStore: {
      load: async () => ({ targetLang: 'fa', audioPref: 'auto' }),
      save: async partial => saved.push(partial)
    },
    messenger: { translateText: async () => response },
    audioPlayer: {
      play: (...args) => audioCalls.push(['play', ...args]),
      stop: () => audioCalls.push(['stop'])
    },
    geometry
  });

  await controller.start();
  assert.equal(controller.getState().status, 'error');
  assert.equal(controller.getState().canRetry, false);
  assert.deepEqual(audioCalls[0], ['play', 'Hello', null, 'source']);

  // Pinning is cleared when a short translation result arrives
  controller.setPinned(true);
  response = { success: true, translation: 'Ciao', sourceLang: 'en', targetLang: 'it' };
  await controller.selectTargetLanguage('it');

  assert.deepEqual(saved, [{ targetLang: 'it' }]);
  assert.equal(controller.getState().configuredTargetLang, 'it');
  assert.equal(controller.getState().finalTargetLang, 'it');
  assert.equal(controller.getState().cardMode, 'word');
  assert.equal(controller.getState().isPinned, false);

  // Destroy stops audio and ignores subsequent late updates
  const late = deferred();
  response = late.promise;
  controller.destroy();
  late.resolve({ success: true, translation: 'Should ignore', sourceLang: 'en', targetLang: 'de' });
  await Promise.resolve();
  assert.equal(controller.getState().targetText, 'Ciao');
});

test('cardController marks transient errors retryable', async () => {
  const controller = createCardController({
    initialText: 'Hello',
    settingsStore: { load: async () => ({ targetLang: 'fa', audioPref: 'manual' }) },
    messenger: { translateText: async () => ({ success: false, errorCode: 'errorTranslationFailed', error: 'Oops' }) },
    geometry
  });

  await controller.start();
  assert.equal(controller.getState().status, 'error');
  assert.equal(controller.getState().canRetry, true);
  assert.equal(controller.getState().errorMessage, 'Oops');
});
