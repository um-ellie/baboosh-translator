document.addEventListener('DOMContentLoaded', () => {
  if (globalThis.BabooshIcons && typeof globalThis.BabooshIcons.hydrateIcons === 'function') {
    globalThis.BabooshIcons.hydrateIcons(document);
  }
});
