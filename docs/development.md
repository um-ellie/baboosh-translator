# Development

[← Back to README](../README.md) · [فارسی](fa/development.md)

## Requirements

- Node.js 20+ (no npm packages to install)
- `zip` CLI if you want to create release archives locally

## Common commands

```sh
npm test                  # run all unit tests (node:test)
npm run build             # build dist/chrome and dist/firefox
npm run build:chrome      # build dist/chrome only
npm run build:firefox     # build dist/firefox only
npm run package           # build both targets and create dist/*.zip
node scripts/build.js --sync-manifests  # regenerate checked-in manifests
```

## Layout

```text
src/
  background/   service worker entry + Google Translate/TTS client
  content/      floating icon, card UI, geometry, audio player, controller
  popup/        toolbar popup page
  options/      extension settings page
  about/        about & credits page
  utils/        shared i18n, settings, translation, messaging, icons, fonts
  styles/       shared fonts.css and design tokens
  assets/       extension icons and bundled Inter/Vazirmatn woff2 fonts
_locales/       English (en) and Persian (fa) extension messages
manifests/      base manifest + generated chrome/firefox manifests
scripts/        build and manifest sync script
test/           unit tests using node:test
```

## Manifests and versioning

Edit `manifests/base.manifest.json` and `package.json`, then run:

```sh
node scripts/build.js --sync-manifests
```

This regenerates `manifest.json`, `manifests/manifest.chrome.json`, and `manifests/manifest.firefox.json`. `test/build.test.js` checks that they stay in sync and that `src/background/background.js`'s `importScripts` list matches `BACKGROUND_SCRIPTS` in `scripts/build.js`.

## Releases

Pushing a tag matching `v*` triggers `.github/workflows/release.yml`, which runs tests, packages both browser zip files, and creates a GitHub release with auto-generated notes.
