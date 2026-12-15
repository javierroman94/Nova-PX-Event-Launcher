'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const asar = require('@electron/asar');
const { inspect } = require('./audit-unpacked');

function audit(root, archive, options) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const rules = manifest.build.files.map(rule => {
    if (!/^[a-zA-Z0-9_.\/-]+(?:\/\*\*)?$/.test(rule) || rule.split('/').includes('..')) {
      throw new Error('Unsupported package file rule');
    }
    return rule;
  });
  const localPackages = new Map();
  for (const [name, spec] of Object.entries(manifest.dependencies || {})) {
    if (!spec.startsWith('file:')) continue;
    if (!/^[a-z][a-z0-9-]*$/.test(name) || spec !== 'file:vendor/' + name) {
      throw new Error('Unsupported local package');
    }
    localPackages.set(name, 'vendor/' + name);
    rules.push('vendor/' + name + '/**');
  }
  const includes = file => rules.some(rule => rule.endsWith('/**')
    ? file.startsWith(rule.slice(0, -2))
    : file === rule);
  const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
  const revision = git(['rev-parse', 'HEAD']).trim();
  const tracked = new Set(git(['ls-tree', '-r', '--name-only', '-z', revision]).split('\0').filter(includes));
  git(['diff', '--no-ext-diff', '--quiet', revision, '--', 'package.json', ...rules]);

  const verified = [];
  const contents = path.dirname(path.dirname(archive));
  const bundle = path.dirname(contents);
  const application = path.basename(contents) === 'Contents' && bundle.endsWith('.app')
    ? path.dirname(bundle) : contents;
  const findings = inspect(application, options).findings;
  let identitySeen = false;
  for (const entry of asar.listPackage(archive)) {
    const archivePath = entry.slice(1);
    const file = archivePath.replaceAll('\\', '/');
    let sourceFile = file;
    if (file === 'node_modules' || file.startsWith('node_modules/')) {
      const [, name, ...subpath] = file.split('/');
      if (!localPackages.has(name) || !subpath.length) continue;
      sourceFile = [localPackages.get(name), ...subpath].join('/');
    }
    const item = asar.statFile(archive, archivePath, false);
    if ('files' in item) continue;
    if (file === 'package.json') {
      identitySeen = true;
      const packaged = JSON.parse(asar.extractFile(archive, archivePath).toString('utf8'));
      if (['name', 'version', 'main'].some(key => packaged[key] !== manifest[key])) {
        findings.push('package.json: packaged identity differs');
      }
      continue;
    }
    if (!tracked.delete(sourceFile) || item.unpacked || 'link' in item) {
      findings.push(file + ': unexpected packaged source');
      continue;
    }
    const contents = asar.extractFile(archive, archivePath);
    const source = path.join(root, sourceFile);
    if (!fs.lstatSync(source).isFile() || fs.realpathSync(source) !== source || !contents.equals(fs.readFileSync(source))) {
      findings.push(file + ': bytes differ from checkout');
      continue;
    }
    verified.push({ file, source: sourceFile, sha256: createHash('sha256').update(contents).digest('hex') });
  }
  if (!identitySeen) findings.push('package.json: packaged identity absent');
  for (const file of tracked) findings.push(file + ': tracked source absent from package');
  return { revision, verified, findings };
}

if (require.main === module) {
  const [, , archive, mode, ...extra] = process.argv;
  if (!archive || (mode && mode !== '--appimage') || extra.length) {
    throw new Error('Usage: node tools/audit-packaged-source.js PATH_TO_APP_ASAR [--appimage]');
  }
  const report = audit(path.resolve(__dirname, '..'), path.resolve(archive), { appImage: mode === '--appimage' });
  console.log(JSON.stringify(report, null, 2));
  if (!report.verified.length || report.findings.length) process.exitCode = 1;
}
module.exports = { audit };
