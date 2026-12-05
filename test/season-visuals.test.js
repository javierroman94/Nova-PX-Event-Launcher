'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
const seasons = ['navidad', 'halloween', 'anio', 'sanvalentin', 'carnaval', 'madres', 'ecuador'];

for (const season of seasons) {
  assert.ok(css.includes(`:root[data-season="${season}"] { --season-a:`), `${season}: paleta ambiental`);
}
assert.ok(css.includes('.season-lights::before'), 'capa de iluminación superior');
assert.ok(css.includes('.season-ground::before'), 'ambiente de fondo');
assert.ok(css.includes('.season-corner::after'), 'emblema decorativo');
assert.ok(css.includes('.season-banner::before'), 'brillo animado del banner');
assert.ok(css.includes('@media (max-width: 700px)'), 'adaptación móvil');
assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'), 'respeta movimiento reducido');
assert.ok(css.includes('.no-fx .season-lights i'), 'permite desactivar animaciones');
console.log('season-visuals.test OK');
