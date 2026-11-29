'use strict';
// Recordatorio del evento: 1 hora, 15 minutos y al empezar, también como aviso de Pexy en el launcher.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
assert.match(main, /fire\('15min'/);
assert.match(main, /send\('event:reminder', \{ key, title, body \}\)/);
// Al tocar el aviso del sistema se abre el launcher aunque esté en la bandeja.
assert.match(main, /n\.on\('click', \(\) => \{ if \(mainWindow/);
const ui = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app', '13-eventos.js'), 'utf8');
assert.match(ui, /label: empezo \? 'Jugar' : 'Ver evento'/);
const pre = fs.readFileSync(path.join(__dirname, '..', 'preload.js'), 'utf8');
assert.match(pre, /onEventReminder:/);
console.log('recordatorio: ok');
