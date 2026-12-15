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
    // Reviewed originals from distribution artifact 16601090090.
    if (relative === 'node_modules/assert-plus' && entry.version === '1.0.0' && entry.license === 'MIT') {
      const crypto = require('node:crypto');
      const reviewed = [
        ['README.md', 'd618915d542e9f57f2437fe074af88ae859e6cc54563849bd6711827ff62e04e'],
        ['assert.js', '950b3eec4190f78d163b357e034fbcd23b1af36ac764aa2c47bd61cf1c2627b9']
      ];
      const originals = reviewed.map(([name, sha]) => {
        const file = path.join(dir, name);
        if (!fs.existsSync(file) || !fs.lstatSync(file).isFile()) return null;
        const data = fs.readFileSync(file);
        return crypto.createHash('sha256').update(data).digest('hex') === sha ? data.toString('utf8') : null;
      });
      if (originals.every(body => body !== null)) {
        const start = originals[0].indexOf('## License');
        const end = originals[0].indexOf('## Bugs', start);
        assert.ok(start >= 0 && end > start, 'Reviewed license section missing');
        texts.push('README.md (reviewed MIT grant)\n\n' + originals[0].slice(start, end).trim());
        texts.push('assert.js (original copyright headers)\n\n' + originals[1].split('\n').slice(0, 2).join('\n'));
      }
    }
    // Some older packages include the complete MIT grant in README rather than LICENSE.
    if (!texts.length && entry.license === 'MIT') {
      for (const name of fs.readdirSync(dir).filter(n => /^readme(?:\..*)?$/i.test(n)).sort()) {
        const file = path.join(dir, name);
        const info = fs.lstatSync(file);
        if (!info.isFile() || info.size > 2 * 1024 * 1024) continue;
        const body = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
        const match = body.match(/copyright[^\r\n]*[\s\S]*?permission is hereby granted[\s\S]*?the software is provided[\s\S]*?(?:other dealings in the software|use or other dealings in the software)\.?/i);
        if (match && /copyright notice and this permission notice/i.test(match[0]) && /without warranty/i.test(match[0])) {
          texts.push(name + ' (MIT grant; review extracted notice)\n\n' + match[0]);
          break;
        }
      }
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
