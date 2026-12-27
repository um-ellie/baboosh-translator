const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ACTIONS,
  createMessageClient,
  attachMessageDispatcher
} = require('../src/utils/messaging.js');

function createFakeRuntime({ id = 'ext-id', lastError = null, respond = null } = {}) {
  let listener = null;
  return {
    id,
    lastError,
    onMessage: {
      addListener(fn) {
        listener = fn;
      }
    },
    sendMessage(payload, callback) {
      if (respond) {
        respond(payload, callback);
        return;
      }
      if (listener) {
        listener(payload, {}, callback);
      }
    }
  };
}

test('createMessageClient and attachMessageDispatcher exchange translate and audio messages', async () => {
  const runtime = createFakeRuntime();
  attachMessageDispatcher(runtime, {
    async translate(text) {
      return { success: true, translation: `tr:${text}`, sourceLang: 'en', targetLang: 'fa' };
    },
    async getAudio(text, lang) {
      return { success: true, audioDataUrls: [`url:${text}:${lang}`] };
    }
  });

  const client = createMessageClient(runtime);
  assert.equal(client.isContextValid(), true);

  const tr = await client.translateText('Hello');
  assert.deepEqual(tr, { success: true, translation: 'tr:Hello', sourceLang: 'en', targetLang: 'fa' });

  const audio = await client.getAudio('Hello', undefined);
  assert.deepEqual(audio, { success: true, audioDataUrls: ['url:Hello:null'] });
});

test('translateText forwards optional targetLang override to dispatcher', async () => {
  const runtime = createFakeRuntime();
  let received = null;
  attachMessageDispatcher(runtime, {
    async translate(text, targetLang) {
      received = { text, targetLang };
      return { success: true, translation: 'Bonjour', sourceLang: 'en', targetLang };
    }
  });

  const client = createMessageClient(runtime);
  const res = await client.translateText('Hello', 'fr');
  assert.deepEqual(received, { text: 'Hello', targetLang: 'fr' });
  assert.equal(res.targetLang, 'fr');
});

test('createMessageClient surfaces lastError, null response, and invalidated context', async () => {
  const errorRuntime = createFakeRuntime({
    lastError: { message: 'Extension context invalidated.' },
    respond: (_payload, cb) => cb(undefined)
  });
  const errResult = await createMessageClient(errorRuntime).translateText('Hello');
  assert.equal(errResult.success, false);
  assert.equal(errResult.invalidated, true);

  const emptyRuntime = createFakeRuntime({
    respond: (_payload, cb) => cb(null)
  });
  const emptyResult = await createMessageClient(emptyRuntime).translateText('Hello');
  assert.equal(emptyResult.success, false);

  const throwingRuntime = {
    get id() {
      throw new Error('invalidated');
    },
    sendMessage() {
      throw new Error('invalidated');
    }
  };
  const throwingClient = createMessageClient(throwingRuntime);
  assert.equal(throwingClient.isContextValid(), false);
  const thrown = await throwingClient.translateText('Hello');
  assert.equal(thrown.success, false);
  assert.equal(thrown.invalidated, true);
});

test('attachMessageDispatcher converts handler rejections into error responses', async () => {
  const runtime = createFakeRuntime();
  attachMessageDispatcher(runtime, {
    async translate() {
      throw new Error('boom');
    },
    async getAudio() {
      throw new Error('boom');
    }
  });

  const client = createMessageClient(runtime);
  const tr = await client.translateText('Hello');
  assert.equal(tr.success, false);
  const audio = await client.getAudio('Hello', 'en');
  assert.equal(audio.success, false);
  assert.equal(ACTIONS.TRANSLATE, 'translate_text');
  assert.equal(ACTIONS.GET_AUDIO, 'get_audio');
});
