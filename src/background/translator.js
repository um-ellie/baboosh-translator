(function (root, factory) {
  const translationPolicy =
    (root && root.BabooshTranslation) ||
    (typeof require === 'function' ? require('../utils/translation.js') : null);
  const api = factory(translationPolicy);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.BabooshTranslator = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, translationPolicy => {
  const MAX_TRANSLATION_CHARS = translationPolicy ? translationPolicy.MAX_TRANSLATION_CHARS : 5000;
  const MAX_TTS_CHUNKS = 30;
  const MAX_TTS_CHUNK_CHARS = 180;
  const DEFAULT_RTL_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

  const TRANSLATION_ENDPOINTS = [
    {
      name: 'primary',
      buildUrl: (text, targetLang) =>
        `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`
    },
    {
      name: 'fallback',
      buildUrl: (text, targetLang) =>
        `https://translate.google.as/translate_a/single?client=at&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`
    }
  ];

  const TTS_ENDPOINTS = [
    (text, lang) =>
      `https://translate.google.as/translate_tts?ie=UTF-8&tl=${encodeURIComponent(lang)}&client=tw-ob&q=${encodeURIComponent(text)}`,
    (text, lang) =>
      `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(lang)}&client=tw-ob&q=${encodeURIComponent(text)}`
  ];

  const DEFAULT_MESSAGES = {
    errorNoText: 'No text selected.',
    errorTextTooLong: 'Please select 5,000 characters or fewer.',
    errorTranslationFailed: 'Translation error.',
    errorTooManyChunks: 'Please select a shorter passage for pronunciation.',
    errorTtsUnavailable: 'Pronunciation is temporarily unavailable.'
  };

  function defaultIsRtlText(text) {
    return DEFAULT_RTL_REGEX.test(text.substring(0, 50));
  }

  function splitTextForTts(text, maxLength = MAX_TTS_CHUNK_CHARS) {
    const trimmed = typeof text === 'string' ? text.trim() : '';
    if (!trimmed) return [];

    const words = trimmed.split(/\s+/);
    const chunks = [];
    let chunk = '';

    for (const word of words) {
      if (word.length > maxLength) {
        if (chunk) {
          chunks.push(chunk);
          chunk = '';
        }
        for (let i = 0; i < word.length; i += maxLength) {
          chunks.push(word.slice(i, i + maxLength));
        }
        continue;
      }

      const candidate = chunk ? `${chunk} ${word}` : word;
      if (candidate.length > maxLength) {
        chunks.push(chunk);
        chunk = word;
      } else {
        chunk = candidate;
      }
    }
    if (chunk) chunks.push(chunk);
    return chunks;
  }

  // Convert an ArrayBuffer to a base64-encoded audio/mp3 data URL so the
  // content script can play it without page CSP or CORS restrictions.
  function arrayBufferToDataUrl(buffer) {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return `data:audio/mp3;base64,${btoa(binary)}`;
  }

  function parseTranslationPayload(rawText, finalTargetLang, endpointName) {
    if (rawText.trim().startsWith('<')) {
      throw new Error(`Received non-JSON response from ${endpointName} endpoint`);
    }
    const data = JSON.parse(rawText);
    if (!Array.isArray(data) || !Array.isArray(data[0])) {
      throw new Error(`Unexpected response shape from ${endpointName} endpoint`);
    }
    const translation = data[0]
      .map(segment => (Array.isArray(segment) && typeof segment[0] === 'string' ? segment[0] : ''))
      .join('');
    const sourceLang = typeof data[2] === 'string' && data[2] ? data[2] : 'en';
    return {
      success: true,
      translation,
      sourceLang,
      targetLang: finalTargetLang
    };
  }

  function createTranslator(options = {}) {
    const fetchImpl = options.fetchImpl || ((...args) => globalThis.fetch(...args));
    const isRtlText = options.isRtlText || defaultIsRtlText;
    const getMessage = options.getMessage || (key => DEFAULT_MESSAGES[key] || '');
    const logger = options.logger || console;

    function resolveMessage(key) {
      return getMessage(key) || DEFAULT_MESSAGES[key] || key;
    }

    function resolveTargetLanguage(text, targetLang) {
      if (translationPolicy && typeof translationPolicy.resolveTargetLanguage === 'function') {
        return translationPolicy.resolveTargetLanguage(text, targetLang, isRtlText);
      }
      if (targetLang === 'fa' && isRtlText(text)) {
        return 'en';
      }
      return targetLang || 'fa';
    }

    function resolveTtsLanguage(text, requestedLang, accentPref) {
      const preferredAccent = accentPref || 'en-us';
      if (!requestedLang) {
        return isRtlText(text) ? 'fa' : preferredAccent;
      }
      if (requestedLang === 'en') {
        return preferredAccent;
      }
      return requestedLang;
    }

    async function fetchAndParseTranslation(endpoint, text, finalTargetLang) {
      const response = await fetchImpl(endpoint.buildUrl(text, finalTargetLang));
      const rawText = await response.text();
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} from ${endpoint.name} endpoint`);
      }
      return parseTranslationPayload(rawText, finalTargetLang, endpoint.name);
    }

    async function translate(text, targetLang) {
      const normalizedText = typeof text === 'string' ? text.trim() : '';
      if (!normalizedText) {
        return { success: false, errorCode: 'errorNoText', error: resolveMessage('errorNoText') };
      }
      if (normalizedText.length > MAX_TRANSLATION_CHARS) {
        return { success: false, errorCode: 'errorTextTooLong', error: resolveMessage('errorTextTooLong') };
      }

      const finalTargetLang = resolveTargetLanguage(normalizedText, targetLang);
      let lastError;
      for (const endpoint of TRANSLATION_ENDPOINTS) {
        try {
          return await fetchAndParseTranslation(endpoint, normalizedText, finalTargetLang);
        } catch (error) {
          lastError = error;
          if (endpoint.name === 'primary' && logger && logger.warn) {
            logger.warn('Primary translation endpoint failed, trying fallback:', error);
          }
        }
      }

      if (logger && logger.error) {
        logger.error('Translation failed on all endpoints:', lastError);
      }
      return {
        success: false,
        errorCode: 'errorTranslationFailed',
        error: resolveMessage('errorTranslationFailed')
      };
    }

    async function fetchAudioChunk(chunkText, lang) {
      let lastError;
      for (const buildUrl of TTS_ENDPOINTS) {
        try {
          const response = await fetchImpl(buildUrl(chunkText, lang));
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          return arrayBufferToDataUrl(await response.arrayBuffer());
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError;
    }

    async function getAudio(text, requestedLang, accentPref) {
      const chunks = splitTextForTts(text);
      if (!chunks.length) {
        return { success: false, errorCode: 'errorNoText', error: resolveMessage('errorNoText') };
      }
      if (chunks.length > MAX_TTS_CHUNKS) {
        return { success: false, errorCode: 'errorTooManyChunks', error: resolveMessage('errorTooManyChunks') };
      }

      const langToUse = resolveTtsLanguage(text, requestedLang, accentPref);
      try {
        const audioDataUrls = await Promise.all(chunks.map(chunk => fetchAudioChunk(chunk, langToUse)));
        return { success: true, audioDataUrls, lang: langToUse };
      } catch (error) {
        if (logger && logger.error) {
          logger.error('TTS fetch failed:', error);
        }
        return {
          success: false,
          errorCode: 'errorTtsUnavailable',
          error: resolveMessage('errorTtsUnavailable')
        };
      }
    }

    return { translate, getAudio };
  }

  return {
    MAX_TRANSLATION_CHARS,
    MAX_TTS_CHUNKS,
    MAX_TTS_CHUNK_CHARS,
    TRANSLATION_ENDPOINTS,
    TTS_ENDPOINTS,
    splitTextForTts,
    arrayBufferToDataUrl,
    parseTranslationPayload,
    createTranslator
  };
});
