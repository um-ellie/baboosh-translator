(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.BabooshAudioPlayer = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  function decodeDataUrlToBytes(dataUrl) {
    const commaIndex = dataUrl.indexOf(',');
    const base64 = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function createAudioPlayer(options = {}) {
    const fetchAudio = options.fetchAudio;
    const getAudioContextClass =
      options.getAudioContextClass ||
      (() =>
        typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null);
    const createHtmlAudio =
      options.createHtmlAudio || (url => new Audio(url));
    const onStateChange = options.onStateChange || (() => {});
    const logger = options.logger || console;

    let audioContext = null;
    let activeAudioSource = null;
    let activeHtmlAudio = null;
    let playbackToken = 0;
    let requestToken = 0;
    let activeKey = null;

    function notify(playing, key) {
      onStateChange({ playing, key });
    }

    function stopActiveAudioSource() {
      if (!activeAudioSource) return;
      const source = activeAudioSource;
      activeAudioSource = null;
      try {
        source.stop();
      } catch (e) {
        // Already ended or not yet started — safe to ignore.
      }
    }

    function stopActiveHtmlAudio() {
      if (!activeHtmlAudio) return;
      const audio = activeHtmlAudio;
      activeHtmlAudio = null;
      try {
        audio.pause();
      } catch (e) {
        // Safe to ignore teardown errors.
      }
    }

    function stop() {
      requestToken++;
      playbackToken++;
      stopActiveHtmlAudio();
      stopActiveAudioSource();
      if (activeKey !== null) {
        const previousKey = activeKey;
        activeKey = null;
        notify(false, previousKey);
      }
    }

    // Resume Web Audio while a user gesture is active.
    function unlock() {
      try {
        const AudioContextClass = getAudioContextClass();
        if (!AudioContextClass) return;
        if (!audioContext) {
          audioContext = new AudioContextClass();
        }
        if (audioContext.state === 'suspended' && typeof audioContext.resume === 'function') {
          audioContext.resume().catch(() => {});
        }
      } catch {
        // Ignore AudioContext limits/policy errors so the card still opens.
      }
    }

    function playWithHtmlAudio(audioDataUrl, token, onEnded, onError) {
      const audio = createHtmlAudio(audioDataUrl);
      activeHtmlAudio = audio;

      const clearIfActive = () => {
        if (activeHtmlAudio === audio) activeHtmlAudio = null;
      };

      audio.addEventListener(
        'ended',
        () => {
          clearIfActive();
          if (token === playbackToken) onEnded();
        },
        { once: true }
      );

      audio.addEventListener(
        'error',
        () => {
          clearIfActive();
          if (logger && logger.warn) logger.warn('Audio chunk failed to play.');
          if (token === playbackToken) onError();
        },
        { once: true }
      );

      Promise.resolve(audio.play()).catch(err => {
        clearIfActive();
        if (logger && logger.warn) logger.warn('Audio playback rejected by browser:', err);
        if (token === playbackToken) onError();
      });
    }

    function playWithAudioContext(audioDataUrl, token, onEnded, onFallbackToHtml) {
      try {
        const bytes = decodeDataUrlToBytes(audioDataUrl);
        Promise.resolve(audioContext.decodeAudioData(bytes.buffer))
          .then(buffer => {
            if (token !== playbackToken) return;
            const source = audioContext.createBufferSource();
            activeAudioSource = source;
            source.buffer = buffer;
            source.connect(audioContext.destination);
            source.addEventListener(
              'ended',
              () => {
                if (activeAudioSource === source) activeAudioSource = null;
                if (token === playbackToken) onEnded();
              },
              { once: true }
            );
            source.start();
          })
          .catch(() => {
            if (token === playbackToken) onFallbackToHtml();
          });
      } catch (error) {
        if (token === playbackToken) onFallbackToHtml();
      }
    }

    function playSequence(audioDataUrls, key, token) {
      let index = 0;

      const finish = () => {
        if (token !== playbackToken) return;
        activeKey = null;
        notify(false, key);
      };

      const playNext = () => {
        if (token !== playbackToken) return;
        if (index >= audioDataUrls.length) {
          finish();
          return;
        }
        const audioDataUrl = audioDataUrls[index++];
        if (audioContext && audioContext.state === 'running') {
          playWithAudioContext(audioDataUrl, token, playNext, () => {
            playWithHtmlAudio(audioDataUrl, token, playNext, finish);
          });
          return;
        }
        playWithHtmlAudio(audioDataUrl, token, playNext, finish);
      };

      playNext();
    }

    async function play(text, lang, key = null) {
      // Cancel any in-flight playback/request cleanly before starting a new one.
      stopActiveHtmlAudio();
      stopActiveAudioSource();
      const currentRequestToken = ++requestToken;
      const currentPlaybackToken = ++playbackToken;

      if (activeKey !== null && activeKey !== key) {
        notify(false, activeKey);
      }
      activeKey = key;
      notify(true, key);

      let response;
      try {
        response = await fetchAudio(text, lang);
      } catch (err) {
        response = { success: false, error: err && err.message ? err.message : 'Audio fetch failed.' };
      }
      // Stale request: do NOT clear the newer request's playing state!
      if (currentRequestToken !== requestToken || currentPlaybackToken !== playbackToken) {
        return { cancelled: true };
      }

      if (response && response.success && Array.isArray(response.audioDataUrls) && response.audioDataUrls.length > 0) {
        playSequence(response.audioDataUrls, key, currentPlaybackToken);
        return { success: true };
      }

      if (logger && logger.error) {
        logger.error('Failed to retrieve audio data URL:', response ? response.error : 'No response');
      }
      activeKey = null;
      notify(false, key);
      return { success: false, error: response ? response.error : 'No response' };
    }

    return { unlock, play, stop };
  }

  function createAudioButtonRegistry(options = {}) {
    const activeClass = options.activeClass || 'is-playing';
    const renderIdleIcon = options.renderIdleIcon || (() => null);
    const renderPlayingIcon = options.renderPlayingIcon || (() => null);
    const entries = new Map();

    function setPlaying(key, playing) {
      const entry = entries.get(key);
      if (!entry) return;
      entry.playing = Boolean(playing);
      if (entry.button && entry.button.classList) {
        entry.button.classList.toggle(activeClass, entry.playing);
      }
      if (entry.button && typeof entry.button.setAttribute === 'function') {
        entry.button.setAttribute('aria-pressed', String(entry.playing));
        const label = entry.playing ? entry.stopLabel : entry.playLabel;
        if (label) {
          entry.button.setAttribute('aria-label', label);
          entry.button.title = label;
        }
      }
      if (entry.iconSlot && typeof entry.iconSlot.replaceChildren === 'function') {
        const iconNode = entry.playing ? renderPlayingIcon() : renderIdleIcon();
        if (iconNode) {
          entry.iconSlot.replaceChildren(iconNode);
        }
      }
    }

    function register(key, entry) {
      entries.set(key, {
        button: entry.button,
        iconSlot: entry.iconSlot,
        playLabel: entry.playLabel || '',
        stopLabel: entry.stopLabel || '',
        playing: false
      });
    }

    function isPlaying(key) {
      const entry = entries.get(key);
      return Boolean(entry && entry.playing);
    }

    function toggleOrPlay(key, player, getPayload) {
      if (isPlaying(key)) {
        player.stop();
        return false;
      }
      const payload = typeof getPayload === 'function' ? getPayload() : null;
      if (!payload || !payload.text) return false;
      player.unlock();
      player.play(payload.text, payload.lang || null, key);
      return true;
    }

    function clear() {
      entries.clear();
    }

    return {
      register,
      setPlaying,
      isPlaying,
      toggleOrPlay,
      clear
    };
  }

  return {
    decodeDataUrlToBytes,
    createAudioPlayer,
    createAudioButtonRegistry
  };
});
