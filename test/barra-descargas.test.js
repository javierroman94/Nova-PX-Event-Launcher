'use strict';
// Una descarga se ve en un solo sitio: la barra de abajo. El botón de arriba no muestra avance y el panel «Jugando ahora»
// de Inicio (#np) no se dibuja (sigue en el DOM porque la barra copia lo que dice). Antes salían tres barras a la vez.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const leer = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const css = leer('renderer', 'styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

assert.match(css, /(^|\})\s*#np\s*\{\s*display:\s*none;\s*\}/, '#np no se dibuja');
assert.match(css, /(^|\})\s*main\s*\{[^}]*display:\s*grid;[^}]*grid-template-rows:\s*1fr auto/, 'la barra de abajo se pega al fondo aunque la página sea corta (main es una cuadrícula)');
const dl = leer('renderer', 'downloads.js');
const fn = dl.slice(dl.indexOf('function paintButton()'), dl.indexOf('function paintPanel()'));
assert.ok(!/classList\.add\('busy'\)/.test(fn) && !/setProperty\('--p'/.test(fn), 'el botón de arriba no muestra el avance');
assert.match(leer('renderer', 'app', '12-nova-ui.js'), /\$\('nb-dl'\)\.addEventListener\('click'/, 'la barra de abajo reabre el panel de juego');
console.log('barra-descargas: ok');
