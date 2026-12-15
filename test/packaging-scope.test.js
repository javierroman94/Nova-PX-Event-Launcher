'use strict';
// Static packaging preflight. Does not certify the contents of a built installer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const expected = ['main.js', 'preload.js', 'config/**', 'lib/**', 'data/**', 'renderer/**', 'build/icon.png', 'CHANGELOG.md'];
function prohibited(relative) {
  const parts = relative.toLowerCase().split('/');
  const name = parts[parts.length - 1];
  return parts.some(p => ['.minecraft', '.local', '.git', 'nova-horizon-cache', 'node_modules'].includes(p))
    || /^\.env(?:\.|$)/.test(name)
    || name === '.dev.vars'
    || /\.(?:jar|jks|p12|pfx|key)$/.test(name)
    || /(?:privada|private|\.key)\.pem$/.test(name)
    || ['horizon-resources.json', 'launcher_accounts.json', 'usercache.json'].includes(name);
}

function audit(root, build) {
  assert.deepEqual([...build.files].sort(), [...expected].sort(), 'Packaging scope changed: review new patterns');
  for (const key of ['extraFiles', 'extraResources']) {
    assert.ok(!build[key] || (Array.isArray(build[key]) && build[key].length === 0), 'Additional packaging sources require review');
    for (const platform of ['win', 'mac', 'linux', 'nsis', 'appx']) {
      assert.ok(!build[platform]?.[key] || (Array.isArray(build[platform][key]) && build[platform][key].length === 0), 'Platform packaging sources require review');
    }
  }
  for (const platform of ['win', 'mac', 'linux', 'nsis', 'appx']) {
    assert.ok(!build[platform]?.files, 'Platform file overrides require review');
  }
  function walk(relative) {
    assert.ok(!prohibited(relative), 'Prohibited packaging path: ' + relative);
    const absolute = path.join(root, relative);
    const meta = fs.lstatSync(absolute);
    assert.ok(!meta.isSymbolicLink(), 'Symbolic link in packaging scope: ' + relative);
    if (meta.isDirectory()) {
      for (const name of fs.readdirSync(absolute)) walk(relative + '/' + name);
    } else {
      assert.ok(meta.isFile(), 'Unexpected file type: ' + relative);
    }
  }
  for (const pattern of expected) walk(pattern.replace(/\/\*\*$/, ''));
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-package-test-'));
try {
  const build = {files: expected};
  for (const pattern of expected) {
    const relative = pattern.replace(/\/\*\*$/, '');
    const target = path.join(root, relative);
    if (pattern.endsWith('/**')) fs.mkdirSync(target, {recursive: true});
    else {
      fs.mkdirSync(path.dirname(target), {recursive: true});
      fs.writeFileSync(target, 'fixture');
    }
  }
  audit(root, build);
  for (const name of ['client.jar', '.env.local', 'signing.key.pem', 'horizon-resources.json', 'launcher_accounts.json']) {
    const target = path.join(root, 'data', name);
    fs.writeFileSync(target, 'fixture');
    assert.throws(() => audit(root, build), /Prohibited packaging path/);
    fs.unlinkSync(target);
  }
  assert.throws(() => audit(root, {...build, extraResources: ['external']}), /require review/);
  assert.throws(() => audit(root, {...build, files: [...expected, '**/*']}), /scope changed/);
  if (process.platform !== 'win32') {
    fs.symlinkSync(path.join(root, 'main.js'), path.join(root, 'data', 'alias'));
    assert.throws(() => audit(root, build), /Symbolic link/);
  }
} finally {
  fs.rmSync(root, {recursive: true, force: true});
}
const project = path.resolve(__dirname, '..');
audit(project, JSON.parse(fs.readFileSync(path.join(project, 'package.json'), 'utf8')).build);
const tauri = JSON.parse(fs.readFileSync(path.join(project, 'native-desktop', 'tauri.conf.json'), 'utf8'));
assert.equal(tauri.bundle.active, false, 'Experimental Tauri packaging must stay disabled');
assert.equal(tauri.build.frontendDist, 'ui', 'Review any change to Tauri frontend scope');
assert.ok(!tauri.bundle.resources, 'Review additional native bundle resources');
console.log('Packaging scope preflight PASS (source paths only)');
