'use strict';
// Inspect an already unpacked application. No execution or publication.
const fs = require('node:fs');
const path = require('node:path');
function prohibited(name) {
  return /^(?:\.minecraft|\.local|\.git|nova-horizon-cache|\.env(?:\..*)?|\.dev\.vars|launcher_accounts\.json|usercache\.json|horizon-resources\.json)$/.test(name) || /\.(?:jar|jks|p12|pfx|key)$/.test(name) || /(?:privada|private|\.key)\.pem$/.test(name);
}
function inspectAsar(file, relative) {
  const findings = [];
  try {
    const fd = fs.openSync(file, 'r');
    const prefix = Buffer.alloc(8);
    try {
      if (fs.readSync(fd, prefix, 0, 8, 0) !== 8) throw new Error('short header');
      const size = prefix.readUInt32LE(4);
      if (size > 32 * 1024 * 1024 || size < 8 || size + 8 > fs.fstatSync(fd).size) throw new Error('invalid header size');
    } finally { fs.closeSync(fd); }
    const { header } = require('@electron/asar').getRawHeader(file);
    const stack = [{ node: header, base: relative, depth: 0 }];
    let entries = 0;
    while (stack.length) {
      const { node, base, depth } = stack.pop();
      if (depth > 64 || !node.files || typeof node.files !== 'object') throw new Error('invalid archive directory');
      for (const [name, child] of Object.entries(node.files)) {
        if (++entries > 1000000) throw new Error('archive entry limit exceeded');
        const label = base + '/' + name;
        if (!name || name === '.' || name === '..' || /[\\/:\x00-\x1f]/.test(name) || prohibited(name.toLowerCase())) findings.push(label + ': prohibited or invalid archive path');
        if ('link' in child) findings.push(label + ': archive link requires review');
        else if ('files' in child) stack.push({ node: child, base: label, depth: depth + 1 });
        else if (name.toLowerCase().endsWith('.asar')) findings.push(label + ': nested archive requires review');
        else if (!Number.isSafeInteger(child.size) || child.size < 0) findings.push(label + ': invalid archive file size');
      }
    }
  } catch {
    findings.push(relative + ': malformed or unreadable ASAR');
  }
  return findings;
}
// Only standard framework aliases, with exact relative targets and real containment.
function allowedFrameworkLink(root, full, relative) {
  const match = relative.match(/^[^/]+\.app\/Contents\/Frameworks\/(Electron Framework|Squirrel|ReactiveObjC|Mantle)\.framework\/(.+)$/);
  if (!match) return false;
  const [, framework, alias] = match;
  const target = fs.readlinkSync(full);
  const frameworkDir = path.join(root, relative.slice(0, relative.indexOf('.framework/') + '.framework'.length));
  const aliases = framework === 'Electron Framework' ? [framework, 'Resources', 'Helpers', 'Libraries'] : [framework, 'Resources'];
  if (alias === 'Versions/Current') {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(target) || target === 'Current') return false;
  } else if (!aliases.includes(alias) || target !== 'Versions/Current/' + alias) return false;
  try {
    const resolved = fs.realpathSync(full);
    const base = fs.realpathSync(frameworkDir);
    const inside = path.relative(base, resolved);
    if (!inside || path.isAbsolute(inside) || inside === '..' || inside.startsWith('..' + path.sep)) return false;
    if (inside.split(path.sep).some(part => prohibited(part.toLowerCase()))) return false;
    const expected = alias === 'Versions/Current' ? path.join('Versions', target) : path.join('Versions', fs.readlinkSync(path.join(frameworkDir, 'Versions', 'Current')), alias);
    if (inside !== expected) return false;
    const info = fs.statSync(resolved);
    return alias === framework ? info.isFile() : info.isDirectory();
  } catch { return false; }
}
function allowedAppImageIcon(root, full, relative) {
  const target = fs.readlinkSync(full);
  const match = /^usr\/share\/icons\/hicolor\/[1-9]\d{0,3}x[1-9]\d{0,3}\/apps\/([A-Za-z0-9][A-Za-z0-9._-]*\.png)$/.exec(target);
  if (!match || (relative !== '.DirIcon' && relative !== match[1])) return false;
  const icon = path.join(root, target);
  try {
    return fs.realpathSync(icon) === icon && fs.lstatSync(icon).isFile();
  } catch { return false; }
}

function inspect(root, { appImage = false } = {}) {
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
      if (entry.isSymbolicLink()) {
        if (!allowedFrameworkLink(root, full, relative) &&
            !(appImage && allowedAppImageIcon(root, full, relative))) {
          findings.push(relative + ': symbolic link requires review');
        }
        continue;
      }
      if (prohibited(name)) findings.push(relative + ': prohibited or sensitive path');
      if (entry.isDirectory()) pending.push(full);
      else if (entry.isFile()) {
        files++;
        if (name.endsWith('.asar')) findings.push(...inspectAsar(full, relative));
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
