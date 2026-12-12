'use strict';
// Diagnostic only. Inspect installed Electron notices without running Electron.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const dir = path.join(root, 'node_modules', 'electron', 'dist');
const candidates = ['LICENSE', 'LICENSES.chromium.html', 'Electron.app/Contents/Resources/LICENSE', 'Electron.app/Contents/Resources/LICENSES.chromium.html'];
let found = 0;
for (const relative of candidates) {
  const file = path.join(dir, relative);
  if (!fs.existsSync(file)) continue;
  const stat = fs.lstatSync(file);
  assert.ok(stat.isFile() && stat.size > 0, 'Invalid Electron notice file');
  found++;
  console.log('NOVA_ELECTRON_NOTICE ' + relative + ' bytes=' + stat.size);
}
console.log('NOVA_ELECTRON_NOTICE_REVIEW found=' + found + ' (verify Electron and Chromium notices for each packaged platform)');
