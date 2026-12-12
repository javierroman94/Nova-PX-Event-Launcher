'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const asar = require('@electron/asar');
const { inspect } = require('../tools/audit-unpacked');
async function run() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-asar-test-'));
  try {
    const source = path.join(root, 'source');
    const app = path.join(root, 'app');
    fs.mkdirSync(source);
    fs.mkdirSync(app);
    fs.writeFileSync(path.join(source, 'main.js'), 'fixture');
    await asar.createPackage(source, path.join(app, 'safe.asar'));
    assert.deepEqual(inspect(app), { files: 1, findings: [] });
    fs.writeFileSync(path.join(source, 'client.jar'), 'fixture');
    await asar.createPackage(source, path.join(app, 'unsafe.asar'));
    assert.ok(inspect(app).findings.some(x => x.includes('unsafe.asar/client.jar')));
    console.log('Real ASAR fixture audit PASS');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
