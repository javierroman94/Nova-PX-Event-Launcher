'use strict';
// Ventana compacta: misma seguridad que las demás ventanas, canales con parámetros validados y sin datos sensibles.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const leer = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8').replace(/\r\n/g, '\n');
const main = leer('main.js');
const block = main.slice(main.indexOf('function openMini()'), main.indexOf("ipcMain.handle('mini:open'"));
for (const opt of ['webSecurity: true', 'contextIsolation: true', 'nodeIntegration: false', 'sandbox: true']) assert.ok(block.includes(opt), opt);
assert.match(block, /lockWindow\(miniWin\.webContents\)/);
assert.match(block, /setWindowOpenHandler\(\(\) => \(\{ action: 'deny' \}\)\)/);
assert.match(block, /mini-preload\.js/);

// Jugar: solo un id con el formato de los accesos directos y que exista entre las instancias instaladas.
const play = main.slice(main.indexOf("ipcMain.handle('mini:play'"), main.indexOf("ipcMain.handle('mini:full'"));
assert.match(play, /typeof id !== 'string' \|\| !PLAY_ARG\.test/);
assert.match(play, /readModpacks\(\)\.some\(\(p\) => p && p\.id === id\)/);
assert.match(play, /openPlay\(id\)/, 'pasa por el mismo flujo que un acceso directo');

// El estado solo lleva lo que se muestra.
const st = main.slice(main.indexOf("ipcMain.handle('mini:state'"), main.indexOf("ipcMain.handle('mini:play'"));
assert.match(st, /\(\{ id: p\.id, title: [^}]*, mcVersion: [^}]*, loader: [^}]* \}\)/);
assert.doesNotMatch(st.replace(/\/\/[^\n]*/g, ''), /token|auth|session|path|dir/i);

// Página: CSP estricta, sin scripts ni estilos en línea, sin innerHTML.
const html = leer('renderer', 'mini.html');
assert.match(html, /script-src 'self'; style-src 'self'/);
assert.doesNotMatch(html, /unsafe-inline|unsafe-eval|<script>(?!<)|style="/);
assert.doesNotMatch(leer('renderer', 'mini.js'), /innerHTML/);
// El preload solo expone los cuatro accesos de la ventana compacta.
const pre = leer('renderer', 'mini-preload.js');
assert.deepStrictEqual([...pre.matchAll(/invoke\('([a-z:]+)'/g)].map((m) => m[1]).sort(), ['mini:full', 'mini:play', 'mini:state']);
// Nunca queda el launcher sin ventana: al cerrar la compacta con la X vuelve la principal si estaba escondida.
assert.match(block, /if \(!quitting && mainWindow && !mainWindow\.isDestroyed\(\) && !mainWindow\.isVisible\(\)\) showWindow\(\);/);
// Si al jugar hace falta el jugador (un diálogo o iniciar sesión), la ventana principal se muestra.
assert.match(main, /ipcMain\.handle\('win:needsUser', \(\) => \{\n {2}if \(mainWindow && !mainWindow\.isDestroyed\(\) && !mainWindow\.isVisible\(\)\) showWindow\(\);/);
const menu = leer('renderer', 'app', '09-ajustes-menu.js');
assert.match(menu, /t\.tagName === 'DIALOG' && t\.open\) return ask\(\)/);
assert.match(menu, /classList\.contains\('auth-gate'\)\) return ask\(\)/);
// Cada cambio del estado de juego (también un fallo al preparar) avisa a la compacta.
const cambios = main.match(/^\s*launching = (true|false);.*$/gm) || [];
assert.ok(cambios.length >= 4);
for (const l of cambios) assert.match(l, /notifyMini\(\);/, l);
console.log('ventana-compacta: ok');
