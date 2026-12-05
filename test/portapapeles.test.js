'use strict';
// Copiar al portapapeles (consola, reporte, nick...) pasa por el portapapeles de Electron: la ventana niega todos los
// permisos del navegador y navigator.clipboard por sí solo puede fallar. Esta prueba vigila que las piezas sigan unidas.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const leer = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

assert.match(leer('preload.js'), /copyText:\s*\(text\)\s*=>\s*ipcRenderer\.invoke\('clipboard:writeText', text\)/, 'preload expone copyText');
const ipc = leer('lib', 'main', 'ipc-extras.js');
assert.match(ipc, /ipcMain\.handle\('clipboard:writeText'/, 'el proceso principal atiende clipboard:writeText');
assert.match(ipc, /typeof text !== 'string'[^)]*text\.length >/, 'valida que sea texto y limita su tamaño');
assert.match(leer('renderer', 'app', '01-base.js'), /async function copyToClipboard\(/, 'hay una función común para copiar');
const consola = leer('renderer', 'app', '06-consola-ajustes.js');
assert.ok(!/navigator\.clipboard/.test(consola), 'la consola no usa navigator.clipboard directamente');
assert.strictEqual((consola.match(/copyToClipboard\(/g) || []).length, 2, 'Copiar y Copiar reporte usan la función común');
assert.match(leer('renderer', 'styles.css').replace(/\/\*[\s\S]*?\*\//g, ''), /\.log,\s*\.log-line\s*\{[^}]*user-select:\s*text/, 'el registro se puede seleccionar');
// Electron 44+: sin writeImage; la captura se copia con clipboard.write y ClipboardItem, y writeText se espera.
assert.ok(!/clipboard\.writeImage/.test(ipc), 'sin clipboard.writeImage (no existe desde Electron 44)');
assert.match(ipc, /clipboard\.write\(\[new ClipboardItem\(\{ 'image\/png'/, 'la captura se copia como PNG');
assert.match(ipc, /await clipboard\.writeText\(text\)/, 'writeText es una promesa');
console.log('portapapeles: ok');
