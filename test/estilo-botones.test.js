'use strict';
// En el tema Nova el fondo de los botones principales es un degradado (background-image).
// Ninguna regla general puede quitar background-image a button.primary sin excluir a Nova,
// o el botón queda transparente con texto oscuro (pasó en la 1.0.194).
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
assert.match(css, /:root\[data-theme="nova"\] button\.primary[^{]*\{[^}]*background:\s*linear-gradient/, 'Nova pinta el botón con un degradado');

for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const [, selectores, cuerpo] = m;
  if (!/background-image:\s*none/.test(cuerpo)) continue;
  for (const sel of selectores.split(',').map((s) => s.trim())) {
    if (!/button\.primary/.test(sel) || /data-theme="(?!nova)/.test(sel.replace(/:not\(\[data-theme="[^"]+"\]\)/g, ''))) continue;
    assert.match(sel, /:not\(\[data-theme="nova"\]\)/, `«${sel}» quita el degradado de los botones de Nova`);
  }
}
console.log('estilo-botones: ok');
