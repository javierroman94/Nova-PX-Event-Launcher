'use strict';
// Read-only preflight of the explicit application sources selected by electron-builder.
// This is not a scan of the final ASAR, dependency contents or installer.
const fs = require('node:fs');
const path = require('node:path');

const roots = ['main.js', 'preload.js', 'config', 'lib', 'data', 'renderer', 'build/icon.png', 'CHANGELOG.md'];
function blocked(relative) {
  const parts = relative.toLowerCase().split('/');
  const name = parts[parts.length - 1];
  return parts.some(p => ['.minecraft', '.local', 'nova-horizon', 'node_modules', 'saves', 'logs', '.cache', 'crash-reports'].includes(p)
    || p.startsWith('nova-horizon-') || p.startsWith('nova-vanilla-'))
    || /\.(jar|jks|p12|pfx|key|pem)$/.test(name)
    || /^\.env(?:\.|$)/.test(name)
    || ['.dev.vars', 'launcher_accounts.json', 'launcher_profiles.json', 'horizon-resources.json', 'servers.dat', 'options.txt'].includes(name);
}
function scan(root, selected = roots) {
  const failures = [];
  const base = fs.realpathSync(root);
  let count = 0;
  function visit(relative) {
    if (++count > 200000) throw new Error('Distribution scan entry limit exceeded');
    const target = path.join(base, relative);
    const stat = fs.lstatSync(target);
    if (blocked(relative) || stat.isSymbolicLink()) { failures.push(relative); return; }
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(target)) visit(relative + '/' + child);
    } else if (!stat.isFile()) failures.push(relative);
  }
  for (const entry of selected) {
    if (!roots.includes(entry)) throw new Error('Unknown distribution source');
    visit(entry);
  }
  return failures.sort();
}
module.exports = { blocked, scan };
if (require.main === module) {
  try {
    const failures = scan(path.resolve(__dirname, '..'));
    if (failures.length) {
      console.error('Distribution preflight rejected ' + failures.length + ' entries (paths omitted).');
      process.exitCode = 1;
    } else console.log('Distribution source preflight PASS');
  } catch {
    console.error('Distribution preflight could not complete.');
    process.exitCode = 1;
  }
}
