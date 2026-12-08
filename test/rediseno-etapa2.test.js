'use strict';
// Rediseño, etapa 2: Inicio, Biblioteca y Versiones.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const leer = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const html = leer('renderer', 'index.html');
const inicio = leer('renderer', 'app', '02-inicio.js');
const mods = leer('renderer', 'app', '04-modpacks.js');
const vers = leer('renderer', 'versions.js');

// Inicio: «Gestionar» abre la ficha de la partida de arriba; los accesos duplicados del menú ya no están.
assert.match(html, /id="lp-manage"[^>]*>Gestionar</);
assert.doesNotMatch(html, /id="lp-manage"[^>]*data-tab=/, 'no debe ir a la biblioteca entera');
assert.match(inicio, /openDetail\(lpPack\)/);
assert.doesNotMatch(html, /home-shortcuts/);
assert.match(html, />Vuelve a donde lo dejaste</);
assert.match(inicio, /\.slice\(1, 7\)/, 'la estantería no repite la partida de arriba');
assert.match(inicio, /Seguir jugando · /);

// Biblioteca: tarjeta para crear al final, solo sin filtros y en cuadrícula.
assert.match(mods, /'Crear o instalar un modpack'/);
assert.match(mods, /libView\.layout !== 'list' && !q && f === 'all' && !loader/);

// Versiones: dos fichas manejan la casilla oculta; etiqueta «Instalada».
assert.match(html, /data-vr-kind="release"/);
assert.match(html, /data-vr-kind="tests"/);
assert.match(html, /<input id="vr-tests" type="checkbox" hidden \/>/);
assert.match(vers, /dispatchEvent\(new Event\('change'\)\)/);
assert.match(vers, /'vr-card-tag', 'Instalada'/);
console.log('rediseno-etapa2: ok');
