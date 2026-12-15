'use strict';
// Inspect actual installed Electron distribution paths without executing Electron.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const pkg = path.join(root, 'node_modules', 'electron');
const dist = path.join(pkg, 'dist');
const roots = [dist, path.join(dist, 'Electron.app', 'Contents'), path.join(dist, 'Electron.app', 'Contents', 'Resources'), path.join(dist, 'Electron.app', 'Contents', 'Frameworks', 'Electron Framework.framework', 'Resources')];
const found = new Map();
const packageNotice = path.join(pkg, 'LICENSE');
if (fs.existsSync(packageNotice) && fs.statSync(packageNotice).isFile()) console.log('NOVA_ELECTRON_NPM_LICENSE bytes=' + fs.statSync(packageNotice).size);
for (const dir of roots) {
  if (!fs.existsSync(dir)) continue;
  for (const name of fs.readdirSync(dir)) {
    if (!/^(?:license|licenses\.chromium\.html)$/i.test(name)) continue;
    const file = path.join(dir, name);
    const stat = fs.statSync(file);
    assert.ok(stat.isFile() && stat.size > 0, 'Invalid Electron notice file');
    found.set(name.toLowerCase(), stat.size);
    console.log('NOVA_ELECTRON_NOTICE ' + path.relative(pkg, file) + ' bytes=' + stat.size);
  }
}
console.log('NOVA_ELECTRON_NOTICE_REVIEW found=' + found.size + ' runtimePresent=' + fs.existsSync(dist));
if (!found.has('license') || !found.has('licenses.chromium.html')) console.log('NOVA_ELECTRON_NOTICE_PENDING inspect a fully installed platform runtime before release');
