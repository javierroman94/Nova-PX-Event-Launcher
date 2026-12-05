'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');

const required = [
  '.sidebar::after',
  '.tab-btn.active',
  '.topbar {',
  '.home-cover {',
  '.lp-hero {',
  '.lp-pack-art {',
  '.home-cols {',
  '.home-side .player-card',
  '.continue-card',
  '@media (max-width: 1080px)',
  '@media (max-width: 820px)',
  '@media (max-width: 700px)',
  '@media (prefers-reduced-motion: reduce)'
];
for (const selector of required) {
  assert.ok(css.includes(selector), `falta el estilo de interfaz: ${selector}`);
}
assert.ok(css.includes('nova-page-in'), 'transición discreta entre secciones');
assert.ok(css.includes('scrollbar-gutter: stable'), 'scroll estable del contenido');
assert.ok(css.includes(':root.reduce-motion .hc-logo'), 'desactiva animación de portada');
console.log('interface-visuals.test OK');
