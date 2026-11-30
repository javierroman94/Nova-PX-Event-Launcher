'use strict';
// Estado del servidor junto a Jugar y aviso si está apagado (renderer/app/05 y 06).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app', '05-cuenta-jugar.js'), 'utf8');
const fn = src.slice(src.indexOf('function pingLevel'), src.indexOf('let lastServer'));
const ctx = {};
vm.runInNewContext(`${fn}; this.pingLevel = pingLevel;`, ctx);
assert.strictEqual(ctx.pingLevel(40), 'good');
assert.strictEqual(ctx.pingLevel(120), 'ok');
assert.strictEqual(ctx.pingLevel(300), 'bad');
assert.strictEqual(ctx.pingLevel(undefined), '');
const play = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app', '06-consola-ajustes.js'), 'utf8');
assert.match(play, /srv\.online === false\) \{\r?\n\s+if \(!\(await askConfirm\('El servidor del evento está apagado/);
assert.match(fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8'), /id="hero-server"/);
console.log('estado-servidor: ok');
