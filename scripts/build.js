#!/usr/bin/env node

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const DEFAULT_ROOT = path.resolve(__dirname, '..');

const BACKGROUND_SCRIPTS = [
  'src/utils/i18n.js',
  'src/utils/settings.js',
  'src/utils/translation.js',
  'src/utils/messaging.js',
  'src/background/translator.js',
  'src/background/background.js'
];

const FIREFOX_SETTINGS = {
  gecko: {
    id: 'baboosh-translate@um-ellie',
    strict_min_version: '142.0',
    data_collection_permissions: {
      required: ['none']
    }
  }
};

const TARGET_OVERRIDES = {
  chrome: {
    background: {
      service_worker: 'src/background/background.js'
    }
  },
  firefox: {
    background: {
      scripts: BACKGROUND_SCRIPTS
    },
    browser_specific_settings: FIREFOX_SETTINGS
  },
  dev: {
    background: {
      service_worker: 'src/background/background.js',
      scripts: BACKGROUND_SCRIPTS
    },
    browser_specific_settings: FIREFOX_SETTINGS
  }
};

function loadBuildConfig(root = DEFAULT_ROOT) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const baseManifest = JSON.parse(
    fs.readFileSync(path.join(root, 'manifests', 'base.manifest.json'), 'utf8')
  );
  return { pkg, baseManifest };
}

function buildManifest(target, options = {}) {
  const override = TARGET_OVERRIDES[target];
  if (!override) {
    throw new Error(`Unsupported manifest target: ${target}`);
  }
  const root = options.root || DEFAULT_ROOT;
  const { pkg, baseManifest } =
    options.baseManifest && options.version
      ? { pkg: { version: options.version }, baseManifest: options.baseManifest }
      : loadBuildConfig(root);

  const manifest = {
    manifest_version: baseManifest.manifest_version,
    name: baseManifest.name,
    version: options.version || pkg.version,
    description: baseManifest.description,
    permissions: [...baseManifest.permissions],
    host_permissions: [...baseManifest.host_permissions],
    background: structuredClone(override.background)
  };

  if (override.browser_specific_settings) {
    manifest.browser_specific_settings = structuredClone(override.browser_specific_settings);
  }

  for (const [key, value] of Object.entries(baseManifest)) {
    if (!(key in manifest)) {
      manifest[key] = structuredClone(value);
    }
  }

  return manifest;
}

const EXCLUDED_ASSET_FILES = new Set(['preview.png', 'icon512.png']);

function shouldCopyFile(sourcePath, root) {
  const rel = path.relative(root, sourcePath).split(path.sep).join('/');
  if (rel.startsWith('src/assets/')) {
    return !EXCLUDED_ASSET_FILES.has(path.basename(sourcePath));
  }
  return true;
}

function copyDirectory(source, destination, root = source) {
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      copyDirectory(from, to, root);
    } else if (shouldCopyFile(from, root)) {
      fs.copyFileSync(from, to);
    }
  }
}

function syncManifestFiles(root = DEFAULT_ROOT) {
  const outputs = [
    { target: 'dev', file: path.join(root, 'manifest.json') },
    { target: 'chrome', file: path.join(root, 'manifests', 'manifest.chrome.json') },
    { target: 'firefox', file: path.join(root, 'manifests', 'manifest.firefox.json') }
  ];
  for (const { target, file } of outputs) {
    const manifest = buildManifest(target, { root });
    fs.writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  }
  return outputs.map(entry => entry.file);
}

function buildTarget(target, options = {}) {
  if (!['chrome', 'firefox'].includes(target)) {
    throw new Error('Usage: node scripts/build.js [chrome|firefox|all] [--zip]');
  }
  const root = options.root || DEFAULT_ROOT;
  const distRoot = options.distRoot || path.join(root, 'dist');
  const shouldZip = Boolean(options.zip);
  const output = path.join(distRoot, target);

  fs.rmSync(output, { recursive: true, force: true });
  copyDirectory(path.join(root, 'src'), path.join(output, 'src'), root);
  if (fs.existsSync(path.join(root, '_locales'))) {
    copyDirectory(path.join(root, '_locales'), path.join(output, '_locales'), root);
  }

  const manifest = buildManifest(target, { root });
  fs.writeFileSync(path.join(output, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  let archive = null;
  if (shouldZip) {
    archive = path.join(distRoot, `baboosh-translate-${target}.zip`);
    fs.rmSync(archive, { force: true });
    execFileSync('zip', ['-qr', archive, '.'], { cwd: output, stdio: 'inherit' });
  }

  return { target, output, archive, manifest };
}

function buildAll(options = {}) {
  const targets = options.targets || ['chrome', 'firefox'];
  return targets.map(target => buildTarget(target, options));
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes('--sync-manifests')) {
    const files = syncManifestFiles(DEFAULT_ROOT);
    for (const file of files) {
      console.log(`Synced ${path.relative(DEFAULT_ROOT, file)}`);
    }
  } else {
    const requestedTarget = args.find(arg => !arg.startsWith('--')) || 'all';
    const shouldZip = args.includes('--zip');
    const targets = requestedTarget === 'all' ? ['chrome', 'firefox'] : [requestedTarget];
    const results = buildAll({ root: DEFAULT_ROOT, targets, zip: shouldZip });
    for (const result of results) {
      console.log(`Built ${result.target}: ${path.relative(DEFAULT_ROOT, result.output)}`);
    }
  }
}

module.exports = {
  BACKGROUND_SCRIPTS,
  TARGET_OVERRIDES,
  EXCLUDED_ASSET_FILES,
  shouldCopyFile,
  loadBuildConfig,
  buildManifest,
  syncManifestFiles,
  buildTarget,
  buildAll
};
