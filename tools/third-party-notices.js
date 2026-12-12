'use strict';
// Generates a review draft from the exact installed npm packages, not a legal clearance.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
function collect(root) {
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  const sections = [];
  const missing = [];
  for (const [relative, entry] of Object.entries(lock.packages).sort(([a], [b]) => a.localeCompare(b))) {
    if (!relative || entry.dev) continue;
    assert.ok(relative.startsWith('node_modules/') && !relative.split('/').includes('..'), 'Unexpected package path');
    const dir = path.join(root, relative);
    if (!fs.existsSync(dir)) {
      missing.push(relative + ' (not installed on this platform)');
      continue;
    }
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    assert.equal(pkg.version, entry.version, 'Installed version differs: ' + relative);
    const files = fs.readdirSync(dir).filter(name => /^(?:licen[cs]e|notice|copying|copyright)(?:[._-].*)?$/i.test(name)).sort();
    const texts = [];
    for (const name of files) {
      const file = path.join(dir, name);
      const info = fs.lstatSync(file);
      if (!info.isFile() || info.size > 2 * 1024 * 1024) continue;
      texts.push(name + '\n\n' + fs.readFileSync(file, 'utf8'));
    }
    if (!texts.length) missing.push(relative + ' (license/notice text not found)');
    sections.push([relative + ' @ ' + pkg.version, 'Declared license: ' + (entry.license || 'NOT DECLARED'), ...texts].join('\n\n'));
  }
  return { sections, missing };
}
function report(result) {
  return ['NOVA PX — npm third-party notices (review draft)', 'Generated from installed packages and package-lock.json. Electron/Chromium, Rust, native libraries, runtimes and artwork require separate review.', ...result.sections, 'UNRESOLVED ITEMS:', ...result.missing].join('\n\n' + '-'.repeat(60) + '\n\n') + '\n';
}
if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const result = collect(root);
  process.stdout.write(report(result));
  if (result.missing.length) process.exitCode = 1;
}
module.exports = { collect, report };
