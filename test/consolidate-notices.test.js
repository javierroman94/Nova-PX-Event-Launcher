'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { consolidate } = require('../tools/consolidate-notices');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-consolidate-'));
try {
  fs.writeFileSync(path.join(dir, 'npm-notices.txt'), 'UNRESOLVED ITEMS: npm fixture');
  const rust = JSON.stringify({ sections: [{ name: 'fixture', version: '1.0.0', license: 'MIT', notices: [{ file: 'LICENSE', text: 'fixture license' }] }], missing: ['missing-fixture'] });
  for (const file of ['rust-native-notices.json', 'rust-desktop-notices.json']) fs.writeFileSync(path.join(dir, file), rust);
  fs.writeFileSync(path.join(dir, 'electron-LICENSE.txt'), 'fixture Electron');
  fs.writeFileSync(path.join(dir, 'electron-LICENSES.chromium.html'), '<html>fixture Chromium</html>');
  assert.equal(consolidate(dir).length, 5);
  const text = fs.readFileSync(path.join(dir, 'THIRD-PARTY-NOTICES.review.txt'), 'utf8');
  for (const fragment of ['missing-fixture', 'npm fixture', 'fixture license', 'fixture Electron', 'sha256', 'Not approved for distribution']) assert.ok(text.includes(fragment));
  fs.unlinkSync(path.join(dir, 'electron-LICENSES.chromium.html'));
  assert.throws(() => consolidate(dir), /ENOENT/);
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log('Consolidated notice fixture tests PASS');
