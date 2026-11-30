'use strict';
// Clasificación de eventos del historial (data/events.json).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const admin = require('../lib/admin');
assert.deepStrictEqual(admin.parseResults('1. W4TON - 12 kills\n2) Pepe: equipo azul\nno vale!!\nLuna'), [
  { nick: 'W4TON', detail: '12 kills' }, { nick: 'Pepe', detail: 'equipo azul' }, { nick: 'Luna' }
]);
const [e] = admin.sanitizeEvents([{ name: 'X', results: [{ nick: 'A', detail: 'x'.repeat(90) }, { nick: 'mal nick' }, ...Array.from({ length: 40 }, (_, i) => ({ nick: `P${i}` }))] }]);
assert.strictEqual(e.results[0].detail.length, 40);
assert.ok(e.results.length <= 30);
assert.ok(!e.results.some((r) => r.nick === 'mal nick'));
assert.strictEqual(admin.sanitizeEvents([{ name: 'Y' }])[0].results, undefined, 'sin clasificación no se guarda el campo');
const ui = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app', '03-publicidad-mods.js'), 'utf8');
assert.match(ui, /paintResults\(ev\);/);
assert.doesNotMatch(ui.slice(ui.indexOf('function paintResults'), ui.indexOf('// Participantes y colaboradores')), /innerHTML/);
console.log('resultados: ok');
