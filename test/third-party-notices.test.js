'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { collect, report } = require('../tools/third-party-notices');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-notice-test-'));
function fixture(relative, version, text) {
  const dir = path.join(root, relative);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ version }));
  if (text !== undefined) fs.writeFileSync(path.join(dir, 'LICENSE'), text);
}
try {
  const lock = { packages: {
    '': { version: '1.0.0' },
    'node_modules/example': { version: '1.2.3', license: 'MIT' },
    'node_modules/example/node_modules/nested': { version: '2.0.0', license: 'ISC' },
    'node_modules/missing': { version: '1.0.0', license: 'MIT' },
    'node_modules/no-notice': { version: '1.0.0', license: 'MIT' },
    'node_modules/dev-only': { version: '1.0.0', license: 'MIT', dev: true }
  }};
  fs.writeFileSync(path.join(root, 'package-lock.json'), JSON.stringify(lock));
  fixture('node_modules/example', '1.2.3', 'Fixture MIT notice');
  fixture('node_modules/example/node_modules/nested', '2.0.0', 'Fixture ISC notice');
  fixture('node_modules/no-notice', '1.0.0');
  const result = collect(root);
  assert.equal(result.sections.length, 3);
  assert.equal(result.missing.length, 2);
  const draft = report(result);
  assert.ok(draft.includes('Fixture MIT notice'));
  assert.ok(draft.includes('Fixture ISC notice'));
  assert.ok(draft.includes('node_modules/missing (not installed on this platform)'));
  assert.ok(draft.includes('node_modules/no-notice (license/notice text not found)'));
  assert.ok(!draft.includes('dev-only'));
  fixture('node_modules/example', '9.9.9', 'Fixture notice');
  assert.throws(() => collect(root), /Installed version differs/);
  fixture('node_modules/example', '1.2.3', 'Fixture notice');
  lock.packages['node_modules/../outside'] = { version: '1.0.0', license: 'MIT' };
  fs.writeFileSync(path.join(root, 'package-lock.json'), JSON.stringify(lock));
  assert.throws(() => collect(root), /Unexpected package path/);
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
console.log('Third-party notices fixture tests PASS');
