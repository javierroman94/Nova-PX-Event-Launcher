'use strict';
// Botones de la ventana en Windows (minimizar, maximizar, cerrar): siempre con el color del tema, no el blanco de la intro.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const leer = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8').replace(/\r\n/g, '\n');
const main = leer('main.js');
assert.match(main, /titleBarColors = \{ color: hex\(c\.color, '#0d0f16'\), symbolColor: hex\(c\.symbol, '#e8eaf2'\) \};/, 'se guarda el último color pedido');
for (const ev of ['maximize', 'unmaximize', 'restore', 'show']) assert.ok(main.includes(`'${ev}'`), ev);
assert.match(main, /lockWindow\(mainWindow\.webContents\);\n {2}keepTitleBar\(mainWindow\);/, 'se reaplica en la ventana principal');
const theme = leer('renderer', 'theme.js');
assert.match(theme, /'nova-splash-closed', \(\) => \{ syncTitleBar\(\); setTimeout\(syncTitleBar, 1500\); \}/);
assert.match(theme, /addEventListener\('focus'/);
console.log('barra-titulo: ok');
