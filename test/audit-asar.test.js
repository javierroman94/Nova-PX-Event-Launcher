'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const asar = require('@electron/asar');
const { inspect } = require('../tools/audit-unpacked');
const { audit } = require('../tools/audit-packaged-source');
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

    fs.unlinkSync(path.join(source, 'client.jar'));
    fs.writeFileSync(path.join(source, 'package.json'), JSON.stringify({
      name: 'nova-fixture', version: '1.0.0', main: 'main.js', build: { files: ['main.js'] }
    }));
    const git = (...args) => execFileSync('git', args, { cwd: source, stdio: 'ignore' });
    git('init');
    git('add', 'main.js', 'package.json');
    git('-c', 'user.name=Nova Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-m', 'fixture');
    const resources = path.join(root, 'installed', 'resources');
    fs.mkdirSync(resources, { recursive: true });
    const staged = path.join(root, 'staged');
    fs.mkdirSync(staged);
    for (const file of ['main.js', 'package.json']) fs.copyFileSync(path.join(source, file), path.join(staged, file));
    const payload = path.join(resources, 'app.asar');
    await asar.createPackage(staged, payload);
    assert.deepEqual(audit(source, payload).findings, []);
    fs.writeFileSync(path.join(staged, 'main.js'), 'changed');
    await asar.createPackage(staged, payload);
    assert.ok(audit(source, payload).findings.includes('main.js: bytes differ from checkout'));
    console.log('Real ASAR fixture audit PASS');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
