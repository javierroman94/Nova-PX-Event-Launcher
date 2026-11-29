'use strict';
// Notas de la publicación tomadas de CHANGELOG.md, y la publicación se crea una sola vez antes de compilar.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { notas } = require('../tools/notas-version');

const cl = '# Historial\n\n## 1.0.2\n- Dos\n- Más\n\n## 1.0.1\n- Uno\n';
assert.strictEqual(notas(cl, '1.0.2'), '- Dos\n- Más');
assert.strictEqual(notas(cl, '1.0.1'), '- Uno');
assert.strictEqual(notas(cl, '1.0.9'), '');
assert.strictEqual(notas(cl.replace(/\n/g, '\r\n'), '1.0.2'), '- Dos\r\n- Más'.replace(/\r\n/g, '\n'));

const real = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
assert.ok(notas(real, require('../package.json').version).length > 0, 'falta la entrada de la versión actual en CHANGELOG.md');

const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'release.yml'), 'utf8').replace(/\r\n/g, '\n');
const verificar = wf.slice(wf.indexOf('\n  verificar:'), wf.indexOf('\n  release:'));
assert.match(verificar, /gh release create "\$TAG"/, 'la publicación debe crearse en «verificar», antes de compilar');
assert.match(wf.slice(wf.indexOf('\n  release:')), /needs: \[etiquetar, verificar\]/);

console.log('notas-version: ok');
