'use strict';
// La tarjeta «tú» de Amigos nunca debe pedir la skin de «Steve» (un jugador real): sin nick se usa
// MHF_Steve, y la lista de amigos devuelve tu nick aunque el servidor de amigos falle.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const leer = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const main = leer('main.js');
const lista = main.slice(main.indexOf("ipcMain.handle('friends:list'"), main.indexOf("ipcMain.handle('friends:add'"));
assert.match(lista, /if \(!r\.ok\) return \{[^}]*\bme\b[^}]*\}/, 'el error de amigos también devuelve «me»');
assert.doesNotMatch(leer('renderer/app/11-amigos.js'), /nick:\s*me\.nick\s*\|\|\s*'Steve'/);
assert.doesNotMatch(leer('renderer/app/04-modpacks.js'), /nick\s*\|\|\s*'Steve'/);
console.log('amigos-yo: ok');
