'use strict';
// Saca de CHANGELOG.md la sección de una versión para usarla como notas de la publicación.
//   node tools/notas-version.js 1.0.195
const fs = require('fs');
const path = require('path');

function notas(changelog, version) {
  const lineas = changelog.split(/\r?\n/);
  const i = lineas.findIndex((l) => l.trim() === `## ${version}`);
  if (i < 0) return '';
  const fin = lineas.findIndex((l, j) => j > i && /^## /.test(l));
  return lineas.slice(i + 1, fin < 0 ? undefined : fin).join('\n').trim();
}

if (require.main === module) {
  const v = process.argv[2] || '';
  const texto = notas(fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8'), v);
  process.stdout.write((texto || `Versión ${v}.`) + '\n');
}

module.exports = { notas };
