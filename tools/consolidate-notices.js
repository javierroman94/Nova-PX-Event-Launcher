'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const names = ['npm-notices.txt', 'rust-native-notices.json', 'rust-desktop-notices.json', 'electron-LICENSE.txt', 'electron-LICENSES.chromium.html'];
function consolidate(dir) {
  const parts = ['NOVA PX — THIRD-PARTY-NOTICES (REVIEW DRAFT)', 'Not approved for distribution. Chromium HTML is supplied as a separate original file; do not omit it from the review bundle.'];
  const sources = [];
  for (const name of names) {
    const data = fs.readFileSync(path.join(dir, name));
    if (!data.length) throw new Error('Empty notice source: ' + name);
    sources.push({ name, bytes: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') });
    if (name.endsWith('.json')) {
      const report = JSON.parse(data.toString('utf8'));
      if (!Array.isArray(report.sections) || !Array.isArray(report.missing)) throw new Error('Invalid Rust notice report');
      parts.push(name + '\nUNRESOLVED: ' + JSON.stringify(report.missing));
      for (const entry of report.sections) {
        parts.push(entry.name + '@' + entry.version + '\nDeclared license: ' + entry.license);
        for (const notice of entry.notices) parts.push(notice.file + '\n' + notice.text);
      }
    } else if (!name.endsWith('.html')) parts.push(name + '\n' + data.toString('utf8'));
  }
  parts.push('SOURCE MANIFEST\n' + JSON.stringify(sources, null, 2));
  fs.writeFileSync(path.join(dir, 'THIRD-PARTY-NOTICES.review.txt'), parts.join('\n\n' + '-'.repeat(60) + '\n\n') + '\n');
  return sources;
}
if (require.main === module) {
  if (process.argv.length !== 3) throw new Error('Usage: node tools/consolidate-notices.js REPORT_DIRECTORY');
  console.log('Notice sources consolidated: ' + consolidate(process.argv[2]).length);
}
module.exports = { consolidate };
