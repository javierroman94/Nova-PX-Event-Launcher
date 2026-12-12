'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { inspect } = require('../tools/audit-unpacked');
if (process.platform !== 'win32') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-framework-'));
  try {
    const framework = path.join(root, 'Nova.app', 'Contents', 'Frameworks', 'Electron Framework.framework');
    const version = path.join(framework, 'Versions', 'A');
    fs.mkdirSync(path.join(version, 'Resources'), { recursive: true });
    fs.writeFileSync(path.join(version, 'Electron Framework'), 'fixture');
    fs.symlinkSync('A', path.join(framework, 'Versions', 'Current'));
    fs.symlinkSync('Versions/Current/Electron Framework', path.join(framework, 'Electron Framework'));
    fs.symlinkSync('Versions/Current/Resources', path.join(framework, 'Resources'));
    assert.deepEqual(inspect(root), { files: 1, findings: [] });
    const resources = path.join(framework, 'Resources');
    fs.unlinkSync(resources);
    fs.symlinkSync(root, resources);
    assert.ok(inspect(root).findings.some(x => x.includes('Resources: symbolic link')));
    fs.unlinkSync(resources);
    fs.symlinkSync('Versions/Current/Resources', resources);
    fs.symlinkSync('Versions/Current/Resources', path.join(framework, 'Unexpected'));
    assert.ok(inspect(root).findings.some(x => x.includes('Unexpected: symbolic link')));
    fs.unlinkSync(path.join(framework, 'Unexpected'));
    fs.unlinkSync(path.join(framework, 'Versions', 'Current'));
    fs.symlinkSync('Missing', path.join(framework, 'Versions', 'Current'));
    assert.ok(inspect(root).findings.some(x => x.includes('Current: symbolic link')));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}
console.log('macOS framework alias regression tests complete');
