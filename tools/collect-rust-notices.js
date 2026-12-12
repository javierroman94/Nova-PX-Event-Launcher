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
    const candidates = new Set(fs.readdirSync(root).filter(n => /^(?:licen[cs]e|notice|copying|copyright|unlicense)(?:[._-].*)?$/i.test(n)));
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
  if (result.missing.length || !result.sections.length) process.exitCode = 1;
}
module.exports = { collect };
