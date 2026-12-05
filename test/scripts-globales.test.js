'use strict';
// Los scripts clásicos del launcher comparten el ámbito global con window.api (contextBridge, no configurable):
// una declaración «const/let api» en el nivel superior hace que Electron rechace el archivo entero.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'renderer');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const srcs = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map((m) => m[1]);
assert.ok(srcs.length > 10, 'scripts del launcher');
for (const src of srcs) {
  const code = fs.readFileSync(path.join(dir, src), 'utf8');
  assert.ok(!/^(?:const|let|class)\s+api\b/m.test(code), `${src}: declara «api» en el nivel superior y choca con window.api`);
}
// La CSP (style-src 'self') bloquea los estilos en línea: deben ir en styles.css.
assert.ok(!/\sstyle="/.test(html), 'index.html no debe tener atributos style (la CSP los bloquea)');
console.log('scripts-globales: ok');
