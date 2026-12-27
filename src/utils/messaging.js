(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.BabooshMessaging = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const ACTIONS = Object.freeze({
    TRANSLATE: 'translate_text',
    GET_AUDIO: 'get_audio'
  });

  function getDefaultRuntime() {
    return typeof chrome !== 'undefined' && chrome.runtime ? chrome.runtime : null;
  }

  function createMessageClient(runtimeAdapter) {
    const getRuntime = () => runtimeAdapter || getDefaultRuntime();

    function isContextValid() {
      try {
        const runtime = getRuntime();
        return Boolean(runtime && runtime.id);
      } catch (e) {
        return false;
      }
    }

    function send(payload, fallbackError) {
      return new Promise(resolve => {
        const runtime = getRuntime();
        if (!runtime || typeof runtime.sendMessage !== 'function') {
          resolve({ success: false, error: 'Error connecting to extension.', invalidated: true });
          return;
        }
        try {
          runtime.sendMessage(payload, response => {
            const lastError = runtime.lastError;
            if (lastError) {
              resolve({
                success: false,
                error: lastError.message || fallbackError,
                invalidated: /context invalidated/i.test(lastError.message || '')
              });
              return;
            }
            if (!response || typeof response !== 'object') {
              resolve({ success: false, error: fallbackError });
              return;
            }
            resolve(response);
          });
        } catch (error) {
          resolve({
            success: false,
            error: 'Error connecting to extension.',
            invalidated: true
          });
        }
      });
    }

    function translateText(text, targetLang) {
      const payload = { action: ACTIONS.TRANSLATE, text };
      if (typeof targetLang === 'string' && targetLang) {
        payload.targetLang = targetLang;
      }
      return send(payload, 'Translation error.');
    }

    function getAudio(text, lang) {
      return send(
        { action: ACTIONS.GET_AUDIO, text, lang: lang || null },
        'Pronunciation is temporarily unavailable.'
      );
    }

    return {
      isContextValid,
      translateText,
      getAudio
    };
  }

  function attachMessageDispatcher(runtimeAdapter, handlers) {
    const runtime = runtimeAdapter || getDefaultRuntime();
    if (!runtime || !runtime.onMessage || typeof runtime.onMessage.addListener !== 'function') {
      return () => {};
    }

    const listener = (message, sender, sendResponse) => {
      if (!message || typeof message.text !== 'string') return false;

      if (message.action === ACTIONS.TRANSLATE && typeof handlers.translate === 'function') {
        const overrideLang =
          typeof message.targetLang === 'string' && message.targetLang ? message.targetLang : null;
        Promise.resolve()
          .then(() =>
            overrideLang !== null
              ? handlers.translate(message.text, overrideLang)
              : handlers.translate(message.text)
          )
          .then(sendResponse)
          .catch(() => sendResponse({ success: false, error: 'Translation error.' }));
        return true;
      }

      if (message.action === ACTIONS.GET_AUDIO && typeof handlers.getAudio === 'function') {
        Promise.resolve()
          .then(() => handlers.getAudio(message.text, message.lang || null))
          .then(sendResponse)
          .catch(() => sendResponse({ success: false, error: 'Pronunciation is temporarily unavailable.' }));
        return true;
      }

      return false;
    };

    runtime.onMessage.addListener(listener);
    return listener;
  }

  return {
    ACTIONS,
    createMessageClient,
    attachMessageDispatcher
  };
});
