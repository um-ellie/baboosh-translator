(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.BabooshFonts = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const FONT_SPECS = Object.freeze([
    {
      family: 'Baboosh Inter',
      path: 'src/assets/fonts/inter-latin-vf.woff2',
      descriptors: {
        style: 'normal',
        weight: '100 900',
        display: 'swap',
        unicodeRange:
          'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'
      }
    },
    {
      family: 'Baboosh Vazirmatn',
      path: 'src/assets/fonts/vazirmatn-arabic-vf.woff2',
      descriptors: {
        style: 'normal',
        weight: '100 900',
        display: 'swap',
        unicodeRange:
          'U+0600-06FF, U+0750-077F, U+0870-088E, U+0890-0891, U+0898-08E1, U+08E3-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC'
      }
    },
    {
      family: 'Baboosh Vazirmatn',
      path: 'src/assets/fonts/vazirmatn-latin-vf.woff2',
      descriptors: {
        style: 'normal',
        weight: '100 900',
        display: 'swap',
        unicodeRange:
          'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'
      }
    }
  ]);

  const loadedDocuments = new WeakSet();

  // Loads extension-bundled .woff2 fonts as ArrayBuffers into document.fonts.
  // Fetching the bytes in the content script's isolated world and constructing
  // FontFace(family, buffer) bypasses strict host-page `font-src` CSP rules
  // and ensures the fonts resolve inside Shadow DOM in both Chrome and Firefox.
  async function ensureContentFonts(doc, options = {}) {
    if (!doc || !doc.fonts || loadedDocuments.has(doc)) {
      return { skipped: true, loaded: 0 };
    }
    const getUrl =
      options.getUrl ||
      (relPath =>
        typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function'
          ? chrome.runtime.getURL(relPath)
          : relPath);
    const fetchImpl = options.fetchImpl || (url => globalThis.fetch(url));
    const FontFaceCtor = options.FontFaceCtor || globalThis.FontFace;
    const logger = options.logger || console;

    if (typeof FontFaceCtor !== 'function') {
      return { skipped: true, loaded: 0 };
    }

    loadedDocuments.add(doc);
    let loaded = 0;

    await Promise.all(
      FONT_SPECS.map(async spec => {
        try {
          const response = await fetchImpl(getUrl(spec.path));
          if (!response || !response.ok) {
            throw new Error(`HTTP ${response ? response.status : 'failed'} loading ${spec.path}`);
          }
          const buffer = await response.arrayBuffer();
          const face = new FontFaceCtor(spec.family, buffer, spec.descriptors);
          await face.load();
          doc.fonts.add(face);
          loaded++;
        } catch (err) {
          if (logger && logger.warn) {
            logger.warn('Could not load bundled font, falling back to system font:', spec.path, err);
          }
        }
      })
    );

    if (loaded === 0) {
      loadedDocuments.delete(doc);
    }

    return { skipped: false, loaded };
  }

  return {
    FONT_SPECS,
    ensureContentFonts
  };
});
