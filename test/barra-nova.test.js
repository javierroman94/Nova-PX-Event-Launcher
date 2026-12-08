'use strict';
// Rediseño: ya no hay barra inferior con las teclas 1-9. Inicio ya tiene «Seguir jugando» y «Tus partidas».
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const leer = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const html = leer('renderer', 'index.html');
const ui = leer('renderer', 'app', '12-nova-ui.js');
assert.doesNotMatch(html, /id="novabar"|id="nb-hot"/, 'sin barra inferior');
assert.doesNotMatch(ui, /\[1-9\]/, 'las teclas 1-9 ya no eligen partida');
assert.doesNotMatch(ui, /novabar|paintHotbar/);
assert.doesNotMatch(leer('renderer', 'pexy-house.js'), /novabar/);
// Los avisos con botón siguen aquí.
assert.match(ui, /window\.pexyToast = pexyToast;/);
console.log('barra-nova: ok');
