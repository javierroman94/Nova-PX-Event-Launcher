'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { inspect } = require('../tools/audit-unpacked');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-audit-'));
try {
  fs.mkdirSync(path.join(root, 'resources'));
  fs.writeFileSync(path.join(root, 'resources', 'app.js'), 'fixture');
  assert.deepEqual(inspect(root), { files: 1, findings: [] });
  for (const name of ['client.jar', '.env.local', 'signing.key.pem', 'horizon-resources.json', 'app.asar']) {
    const file = path.join(root, 'resources', name);
    fs.writeFileSync(file, 'fixture');
    const result = inspect(root);
    assert.equal(result.files, 2);
    assert.equal(result.findings.length, 1);
    assert.ok(result.findings[0].includes(name));
    fs.unlinkSync(file);
  }
  if (process.platform !== 'win32') {
    fs.symlinkSync(path.join(root, 'resources'), path.join(root, 'alias'));
    assert.ok(inspect(root).findings.some(x => x.includes('symbolic link')));
  }
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
console.log('Unpacked application audit fixture tests PASS');
