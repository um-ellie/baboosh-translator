const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { BACKGROUND_SCRIPTS, buildManifest, buildTarget } = require('../scripts/build.js');

const root = path.resolve(__dirname, '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('generated manifests match package version, target structure, and existing assets', () => {
  for (const target of ['chrome', 'firefox', 'dev']) {
    const manifest = buildManifest(target, { root });
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.version, packageJson.version);

    for (const icon of Object.values(manifest.icons)) {
      assert.ok(fs.existsSync(path.join(root, icon)), `${target}: missing ${icon}`);
    }
    for (const script of manifest.content_scripts[0].js) {
      assert.ok(fs.existsSync(path.join(root, script)), `${target}: missing content script ${script}`);
    }
    if (manifest.background.service_worker) {
      assert.ok(
        fs.existsSync(path.join(root, manifest.background.service_worker)),
        `${target}: missing service worker`
      );
    }
    if (manifest.background.scripts) {
      for (const script of manifest.background.scripts) {
        assert.ok(fs.existsSync(path.join(root, script)), `${target}: missing background script ${script}`);
      }
    }
  }
});

test('on-disk manifest files match base manifest generation', () => {
  const pairs = [
    ['dev', 'manifest.json'],
    ['chrome', 'manifests/manifest.chrome.json'],
    ['firefox', 'manifests/manifest.firefox.json']
  ];
  for (const [target, relPath] of pairs) {
    const onDisk = JSON.parse(fs.readFileSync(path.join(root, relPath), 'utf8'));
    assert.deepEqual(onDisk, buildManifest(target, { root }), `${relPath} is out of sync with base manifest`);
  }
});

test('buildTarget emits complete extension directory into temp dir and excludes oversized preview assets', () => {
  const tempDist = fs.mkdtempSync(path.join(os.tmpdir(), 'baboosh-build-'));
  try {
    for (const target of ['chrome', 'firefox']) {
      const result = buildTarget(target, { root, distRoot: tempDist });
      const manifestPath = path.join(result.output, 'manifest.json');
      assert.ok(fs.existsSync(manifestPath));
      assert.ok(fs.existsSync(path.join(result.output, '_locales/en/messages.json')));
      assert.ok(fs.existsSync(path.join(result.output, '_locales/fa/messages.json')));
      assert.ok(fs.existsSync(path.join(result.output, 'src/background/translator.js')));
      assert.ok(fs.existsSync(path.join(result.output, 'src/content/audioPlayer.js')));
      assert.ok(fs.existsSync(path.join(result.output, 'src/content/geometry.js')));
      assert.ok(fs.existsSync(path.join(result.output, 'src/utils/icons.js')));
      assert.ok(fs.existsSync(path.join(result.output, 'src/utils/fonts.js')));
      assert.ok(fs.existsSync(path.join(result.output, 'src/styles/tokens.css')));
      assert.ok(fs.existsSync(path.join(result.output, 'src/styles/fonts.css')));
      assert.ok(fs.existsSync(path.join(result.output, 'src/assets/fonts/vazirmatn-arabic-vf.woff2')));
      assert.ok(fs.existsSync(path.join(result.output, 'src/assets/fonts/vazirmatn-latin-vf.woff2')));
      assert.ok(fs.existsSync(path.join(result.output, 'src/assets/fonts/inter-latin-vf.woff2')));
      assert.ok(!fs.existsSync(path.join(result.output, 'src/assets/icon512.png')), 'icon512.png should be excluded');
      const emitted = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      assert.deepEqual(emitted, buildManifest(target, { root }));
      assert.ok(emitted.web_accessible_resources[0].resources.includes('src/assets/fonts/*.woff2'));
      assert.ok(!emitted.web_accessible_resources[0].resources.includes('src/styles/*.css'));
    }
  } finally {
    fs.rmSync(tempDist, { recursive: true, force: true });
  }
});

test('background.js importScripts order matches BACKGROUND_SCRIPTS', () => {
  const bgSource = fs.readFileSync(path.join(root, 'src/background/background.js'), 'utf8');
  const blockMatch = bgSource.match(/importScripts\(([\s\S]*?)\);/);
  assert.ok(blockMatch, 'Expected importScripts call in background.js');
  const imported = Array.from(blockMatch[1].matchAll(/'([^']+)'/g)).map(m =>
    path.posix.normalize(path.posix.join('src/background', m[1]))
  );
  const expected = BACKGROUND_SCRIPTS.filter(file => file !== 'src/background/background.js');
  assert.deepEqual(imported, expected);
});

test('package has no runtime dependencies', () => {
  assert.equal(packageJson.dependencies, undefined);
});
