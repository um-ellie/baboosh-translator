<div align="center">

<img src="src/assets/icon128.png" width="88" height="88" alt="Baboosh Translate icon" />

# Baboosh Translate

A small Chrome and Firefox extension for translating selected text and listening to its pronunciation.

<p>
  <a href="https://github.com/um-ellie/baboosh-translator/releases"><img src="https://img.shields.io/badge/version-3.2.0-1f2937?style=flat-square" alt="Version 3.2.0" /></a>
  <a href="https://addons.mozilla.org/en-US/firefox/addon/baboosh-translate/"><img src="https://img.shields.io/badge/firefox-AMO-1f2937?style=flat-square&logo=firefox-browser&logoColor=white" alt="Firefox Add-ons" /></a>
  <a href="https://github.com/um-ellie/baboosh-translator/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/um-ellie/baboosh-translator/release.yml?branch=main&style=flat-square&label=tests" alt="Tests" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1f2937?style=flat-square" alt="MIT License" /></a>
</p>

<p>
  <strong>English</strong> · <a href="README.fa.md">فارسی</a>
</p>

</div>

---

Baboosh Translate adds a small icon next to text you select on a web page. Clicking it opens a plain translation card inside the page. There is also a toolbar popup for typing or pasting text directly.

### What it does

- **In-page card** — shows the selected text and translation inside a Shadow DOM so website styles do not get in the way. Long source text expands inside the card without leaving the viewport.
- **Copy both sides** — copy buttons for both the original text and the translation, in the card and in the popup.
- **Pronunciation** — separate play/stop buttons for the original and translated text, with US or UK English accent and optional auto-play.
- **Reverse Persian → English** — when your target language is Persian and you select RTL text, it translates to English instead.
- **Toolbar popup** — type or paste text (up to 5,000 characters), swap languages, or change settings without leaving the current tab.
- **Theme & language** — follows your system light/dark mode and browser UI language (English and Persian).

### Languages

Target languages you can pick from the popup, card, or options page:

`Persian` · `Italian` · `Spanish` · `French` · `German` · `Chinese`

### Install

- **Firefox** — install from [Firefox Add-ons (AMO)](https://addons.mozilla.org/en-US/firefox/addon/baboosh-translate/).
- **Chrome** — download `baboosh-translate-chrome.zip` from [Releases](https://github.com/um-ellie/baboosh-translator/releases) and load it as an unpacked extension.

Full steps and troubleshooting are in [docs/installation.md](docs/installation.md).

### Development

No runtime dependencies. Requires Node.js 20 or newer.

```sh
npm test       # run unit tests
npm run build  # build dist/chrome and dist/firefox
```

Project layout, manifest syncing, and packaging notes are in [docs/development.md](docs/development.md).

### Privacy & notes

- Selected text is only sent to Google Translate / Google TTS endpoints when you translate or play audio.
- Settings are stored locally/synced through `chrome.storage.sync`.
- No analytics, accounts, or API keys are used.
- Long audio is split into chunks and fetched in small batches; if Google's endpoints rate-limit or fail, playback shows an error message.

---

<div align="center">

<sub>
  <a href="docs/installation.md">Installation</a> ·
  <a href="docs/development.md">Development</a> ·
  <a href="https://github.com/um-ellie/baboosh-translator/releases">Releases</a> ·
  <a href="mailto:umellie8@gmail.com">umellie8@gmail.com</a> ·
  <a href="LICENSE">MIT License</a>
</sub>
<br />
<sub>Named in memory of a cat named Baboosh. — Ellie</sub>

</div>
