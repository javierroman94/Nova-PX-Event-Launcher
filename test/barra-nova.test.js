'use strict';
// Barra rápida: un clic doble o Enter repetido no puede lanzar Minecraft dos veces.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ui = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app', '12-nova-ui.js'), 'utf8');
assert.doesNotMatch(ui, /addEventListener\('dblclick'/, 'sin manejador de doble clic en las casillas');
assert.match(ui, /Date\.now\(\) - startedAt < 5000\) return;/);
// Las teclas no actúan mientras escribes ni con una ventana abierta.
assert.match(ui, /INPUT\|TEXTAREA\|SELECT/);
assert.match(ui, /#page-settings\.open/);
console.log('barra-nova: ok');
