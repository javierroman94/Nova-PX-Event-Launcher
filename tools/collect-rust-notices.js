'use strict';
// Review inventory of registry/git crates present in Cargo metadata; not a legal clearance.
const fs = require('node:fs');
const path = require('node:path');
function collect(metadata) {
  const selected = new Set(metadata.resolve?.nodes?.map(node => node.id) || []);
  if (!selected.size) throw new Error('Cargo metadata resolution is missing');
  const result = { sections: [], missing: [] };
  for (const pkg of metadata.packages.filter(p => p.source && selected.has(p.id)).sort((a, b) => a.id.localeCompare(b.id))) {
    const root = fs.realpathSync(path.dirname(pkg.manifest_path));
    const pattern = /^(?:licen[cs]e|notice|copying|copyright|unlicense)(?:[._-].*)?$/i;
    const candidates = new Set();
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (entry.isFile() && pattern.test(entry.name)) candidates.add(entry.name);
      if (entry.isDirectory() && /^(?:licenses?|licences?|legal)$/i.test(entry.name)) {
        const dir = path.join(root, entry.name);
        for (const nested of fs.readdirSync(dir, { withFileTypes: true })) {
          if (nested.isFile()) candidates.add(path.join(entry.name, nested.name));
        }
      }
    }
    if (pkg.license_file) candidates.add(pkg.license_file);
    const notices = [];
    for (const candidate of [...candidates].sort()) {
      const file = path.resolve(root, candidate);
      if (!fs.existsSync(file) || !fs.lstatSync(file).isFile()) continue;
      const actual = fs.realpathSync(file);
      const relative = path.relative(root, actual);
      if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) continue;
      if (fs.statSync(actual).size > 2 * 1024 * 1024) continue;
      const body = fs.readFileSync(actual, 'utf8');
      if (body.trim()) notices.push({ file: candidate, text: body });
    }
    // The original Exhibit A notice gives the canonical license URL. Pin the
    // source file against the published 0.41.0 crate and exact Stylo revision.
    if (pkg.name === 'selectors' && pkg.version === '0.41.0' && pkg.license === 'MPL-2.0') {
      const file = path.join(root, 'lib.rs');
      if (fs.existsSync(file) && fs.lstatSync(file).isFile()) {
        const data = fs.readFileSync(file);
        const digest = require('node:crypto').createHash('sha256').update(data).digest('hex');
        if (digest === 'd54c6e13e9e952dac17d209171df8657e3cae93beaddace4906150cdec8d02e9') {
          notices.push({
            file: 'lib.rs (original MPL-2.0 notice)',
            text: data.toString('utf8').split('\n').slice(0, 3).join('\n') +
              '\n\nCorresponding source: https://static.crates.io/crates/selectors/selectors-0.41.0.crate'
          });
        }
      }
    }
    // Reviewed AUTHORS originals from distribution artifact 16601090090.
    const reviewed = {
      '5.3.0': 'ff92bed461f50338dd703a9ba9aee496a425957873df1d91192776e4bdf5dda7',
      '7.2.0': 'cfb1806058da831762bbfd08d2f44da0f4cba49339e0782d8985ed84d42de75e'
    };
    if (pkg.name === 'r-efi' && Object.hasOwn(reviewed, pkg.version) && pkg.license?.split(/\s+OR\s+/).includes('MIT')) {
      const file = path.join(root, 'AUTHORS');
      if (fs.existsSync(file) && fs.lstatSync(file).isFile()) {
        const data = fs.readFileSync(file);
        if (require('node:crypto').createHash('sha256').update(data).digest('hex') === reviewed[pkg.version]) {
          const body = data.toString('utf8');
          const mit = body.slice(body.indexOf('AUTHORS-MIT:'), body.indexOf('AUTHORS-ASL:')).trim();
          const copyright = body.slice(body.indexOf('COPYRIGHT:'), body.indexOf('AUTHORS: (ordered alphabetically)')).trim();
          if (mit.startsWith('AUTHORS-MIT:') && copyright.startsWith('COPYRIGHT:')) {
            notices.push({ file: 'AUTHORS (reviewed MIT option and copyright)', text: mit + '\n\n' + copyright });
          }
        }
      }
    }
    const key = pkg.name + '@' + pkg.version;
    if (!notices.length || (!pkg.license && !pkg.license_file)) result.missing.push(key);
    result.sections.push({ name: pkg.name, version: pkg.version, source: pkg.source, license: pkg.license || null, notices });
  }
  return result;
}
if (require.main === module) {
  if (process.argv.length !== 3) throw new Error('Usage: node tools/collect-rust-notices.js METADATA.json');
  const result = collect(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  console.error('NOVA_RUST_NOTICES collected=' + result.sections.length + ' unresolved=' + result.missing.length);
  for (const key of result.missing) console.error('NOVA_RUST_NOTICE_REVIEW ' + key);
  if (result.missing.length || !result.sections.length) process.exitCode = 1;
}
module.exports = { collect };
