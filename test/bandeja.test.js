'use strict';
// Inicio con Windows y bandeja: reglas que no pueden romperse sin que se note.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');

// Abrir con Windows solo en la versión .exe de Windows (la Store y Linux no lo permiten así).
assert.match(main, /function autostartSupported\(\) \{\s*return process\.platform === 'win32' && app\.isPackaged && !process\.windowsStore;/);
assert.match(main, /setLoginItemSettings\(\{ openAtLogin: readSettings\(\)\.startWithWindows, args: \[START_HIDDEN_ARG\] \}\)/);
// Al arrancar con --oculto no se muestra la ventana, pero sí el icono.
assert.match(main, /createWindow\(\{ show: !startHidden \}\);\s*if \(startHidden\) createTray\(\);/);
// La X solo esconde si no se está saliendo de verdad («Salir» del icono, actualización o apagado).
assert.match(main, /if \(quitting \|\| !readSettings\(\)\.closeToTray\) return;\s*e\.preventDefault\(\);\s*mainWindow\.hide\(\);/);
assert.match(main, /app\.on\('before-quit', \(\) => \{ quitting = true; \}\);/);
assert.match(main, /label: 'Salir', click: \(\) => \{ quitting = true; app\.quit\(\); \}/);
// Ajustes con su valor por defecto y su casilla.
assert.match(main, /startWithWindows: s\.startWithWindows !== false/);
assert.match(main, /closeToTray: s\.closeToTray !== false/);
assert.ok(html.includes('id="start-with-windows"') && html.includes('id="close-to-tray"'));
// La actualización silenciosa vuelve a comprobar que la ventana sigue escondida al cumplirse el plazo.
assert.match(main, /setTimeout\(\(\) => \{ if \(hidden\(\) && !launching\) \{ quitting = true; updater\(\)\.quitAndInstall\(true, true\); \} \}/);
console.log('bandeja: ok');
