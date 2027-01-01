const test = require('node:test');
const assert = require('node:assert/strict');
const { decodeDataUrlToBytes, createAudioPlayer, createAudioButtonRegistry } = require('../src/content/audioPlayer.js');

const silentLogger = { warn() {}, error() {} };

function createFakeAudio() {
  const listeners = new Map();
  return {
    paused: false,
    played: false,
    addEventListener(event, fn) {
      listeners.set(event, fn);
    },
    emit(event) {
      const fn = listeners.get(event);
      if (fn) fn();
    },
    play() {
      this.played = true;
      return Promise.resolve();
    },
    pause() {
      this.paused = true;
    }
  };
}

function flushMicrotasks() {
  return new Promise(resolve => setImmediate(resolve));
}

test('decodeDataUrlToBytes decodes base64 data URLs', () => {
  const dataUrl = `data:audio/mp3;base64,${btoa('Hi!')}`;
  assert.deepEqual(Array.from(decodeDataUrlToBytes(dataUrl)), [72, 105, 33]);
});

test('stale audio request does not clear playing state for newer request (regression)', async () => {
  const resolvers = [];
  const events = [];
  const createdAudios = [];

  const player = createAudioPlayer({
    fetchAudio: () =>
      new Promise(resolve => {
        resolvers.push(resolve);
      }),
    getAudioContextClass: () => null,
    createHtmlAudio: () => {
      const audio = createFakeAudio();
      createdAudios.push(audio);
      return audio;
    },
    onStateChange: event => events.push(event),
    logger: silentLogger
  });

  const first = player.play('first', 'en', 'source');
  const second = player.play('second', 'en', 'source');

  resolvers[0]({ success: true, audioDataUrls: ['data:audio/mp3;base64,AA=='] });
  const firstResult = await first;
  assert.deepEqual(firstResult, { cancelled: true });
  assert.equal(createdAudios.length, 0);
  // Newer request must still be marked playing.
  assert.equal(events[events.length - 1].playing, true);

  resolvers[1]({ success: true, audioDataUrls: ['data:audio/mp3;base64,AA==', 'data:audio/mp3;base64,AQ=='] });
  await second;
  assert.equal(createdAudios.length, 1);
  createdAudios[0].emit('ended');
  assert.equal(createdAudios.length, 2);
  createdAudios[1].emit('ended');
  assert.deepEqual(events[events.length - 1], { playing: false, key: 'source' });
});

test('stop() ignores errors from ended AudioBufferSourceNode and prevents stale decode start', async () => {
  let resolveDecode;
  let startedCount = 0;
  let stopCalled = 0;

  class FakeAudioContext {
    constructor() {
      this.state = 'running';
      this.destination = {};
    }
    resume() {
      return Promise.resolve();
    }
    decodeAudioData() {
      return new Promise(resolve => {
        resolveDecode = resolve;
      });
    }
    createBufferSource() {
      return {
        buffer: null,
        connect() {},
        addEventListener() {},
        start() {
          startedCount++;
        },
        stop() {
          stopCalled++;
          throw new Error('InvalidStateError');
        }
      };
    }
  }

  const player = createAudioPlayer({
    fetchAudio: async () => ({ success: true, audioDataUrls: ['data:audio/mp3;base64,AA=='] }),
    getAudioContextClass: () => FakeAudioContext,
    createHtmlAudio: createFakeAudio,
    logger: silentLogger
  });

  player.unlock();
  await player.play('hello', 'en', 'source');
  player.stop();
  resolveDecode({});
  await flushMicrotasks();

  assert.equal(startedCount, 0);
  assert.equal(stopCalled, 0);

  // Now verify stop() swallows InvalidStateError once source has actually started.
  await player.play('world', 'en', 'source');
  resolveDecode({});
  await flushMicrotasks();
  assert.equal(startedCount, 1);
  assert.doesNotThrow(() => player.stop());
  assert.equal(stopCalled, 1);
});

test('falls back to HTMLAudioElement when decodeAudioData fails', async () => {
  const createdAudios = [];

  class FailingAudioContext {
    constructor() {
      this.state = 'running';
    }
    resume() {
      return Promise.resolve();
    }
    decodeAudioData() {
      return Promise.reject(new Error('decode failed'));
    }
  }

  const player = createAudioPlayer({
    fetchAudio: async () => ({ success: true, audioDataUrls: ['data:audio/mp3;base64,AA=='] }),
    getAudioContextClass: () => FailingAudioContext,
    createHtmlAudio: () => {
      const audio = createFakeAudio();
      createdAudios.push(audio);
      return audio;
    },
    logger: silentLogger
  });

  player.unlock();
  await player.play('hello', 'en', 'source');
  await flushMicrotasks();

  assert.equal(createdAudios.length, 1);
  assert.equal(createdAudios[0].played, true);
});

test('createAudioButtonRegistry updates active state, ARIA labels, icon slot, and toggles stop', () => {
  const classes = new Set();
  const attrs = {};
  const replaced = [];
  const calls = [];

  const button = {
    title: '',
    classList: {
      toggle(name, force) {
        if (force) classes.add(name);
        else classes.delete(name);
      }
    },
    setAttribute(k, v) { attrs[k] = v; }
  };
  const iconSlot = {
    replaceChildren(node) { replaced.push(node); }
  };
  const player = {
    unlock: () => calls.push(['unlock']),
    play: (...args) => calls.push(['play', ...args]),
    stop: () => calls.push(['stop'])
  };

  const registry = createAudioButtonRegistry({
    activeClass: 'is-playing',
    renderIdleIcon: () => 'idle-icon',
    renderPlayingIcon: () => 'eq-icon'
  });

  registry.register('source', {
    button,
    iconSlot,
    playLabel: 'Listen',
    stopLabel: 'Stop'
  });

  // First click plays
  assert.equal(registry.toggleOrPlay('source', player, () => ({ text: 'Hello', lang: 'en' })), true);
  assert.deepEqual(calls, [['unlock'], ['play', 'Hello', 'en', 'source']]);

  // Simulate playing state update
  registry.setPlaying('source', true);
  assert.equal(classes.has('is-playing'), true);
  assert.equal(attrs['aria-pressed'], 'true');
  assert.equal(attrs['aria-label'], 'Stop');
  assert.equal(button.title, 'Stop');
  assert.equal(replaced.at(-1), 'eq-icon');

  // Second click stops instead of restarting
  assert.equal(registry.toggleOrPlay('source', player, () => ({ text: 'Hello', lang: 'en' })), false);
  assert.deepEqual(calls.at(-1), ['stop']);

  registry.setPlaying('source', false);
  assert.equal(classes.has('is-playing'), false);
  assert.equal(attrs['aria-pressed'], 'false');
  assert.equal(attrs['aria-label'], 'Listen');
  assert.equal(replaced.at(-1), 'idle-icon');
});

test('unlock swallows AudioContext construction errors', () => {
  class ThrowingAudioContext {
    constructor() {
      throw new Error('Blocked by policy');
    }
  }
  const player = createAudioPlayer({
    getAudioContextClass: () => ThrowingAudioContext,
    logger: silentLogger
  });
  assert.doesNotThrow(() => player.unlock());
});
