'use strict';
// Inspect an already unpacked application. No execution or publication.
const fs = require('node:fs');
const path = require('node:path');
function inspect(root) {
  const pending = [root];
  let files = 0;
  let entries = 0;
  const findings = [];
  while (pending.length) {
    const dir = pending.pop();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (++entries > 1000000) throw new Error('Package entry limit exceeded');
      const full = path.join(dir, entry.name);
      const relative = path.relative(root, full).split(path.sep).join('/');
      const name = entry.name.toLowerCase();
      if (entry.isSymbolicLink()) { findings.push(relative + ': symbolic link requires review'); continue; }
      if (/^(?:\.minecraft|\.local|\.env(?:\..*)?|\.dev\.vars|launcher_accounts\.json|horizon-resources\.json)$/.test(name) || /\.(?:jar|jks|p12|pfx|key)$/.test(name) || /(?:privada|private|\.key)\.pem$/.test(name)) findings.push(relative + ': prohibited or sensitive path');
      if (entry.isDirectory()) pending.push(full);
      else if (entry.isFile()) {
        files++;
        if (name.endsWith('.asar')) findings.push(relative + ': ASAR contents require separate extraction and inspection');
      } else findings.push(relative + ': unexpected file type');
    }
  }
  return { files, findings };
}
if (require.main === module) {
  if (process.argv.length !== 3) throw new Error('Usage: node tools/audit-unpacked.js PATH');
  const root = fs.realpathSync(process.argv[2]);
  const result = inspect(root);
  console.log(JSON.stringify(result, null, 2));
  if (!result.files || result.findings.length) process.exitCode = 1;
}
module.exports = { inspect };
