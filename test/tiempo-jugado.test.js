'use strict';
// Tiempo jugado por perfil (renderer/tiempo-jugado.js, compartido con main.js).
const assert = require('assert');
const T = require('../renderer/tiempo-jugado');

const ahora = new Date(2026, 10, 29, 20, 0, 0).getTime();
const dia = 86400000;
let p = T.sumar(undefined, 3600, ahora);
assert.deepStrictEqual(p, { total: 3600, days: { '2026-11-29': 3600 } });
p = T.sumar(p, 900, ahora);
assert.strictEqual(p.total, 4500);
assert.strictEqual(p.days['2026-11-29'], 4500);
// Los días de hace más de dos semanas se borran, el total no.
const viejo = { total: 10000, days: { '2026-11-01': 5000, '2026-11-20': 2000 } };
const n = T.sumar(viejo, 60, ahora);
assert.strictEqual(n.total, 10060);
assert.deepStrictEqual(Object.keys(n.days).sort(), ['2026-11-20', '2026-11-29']);
assert.strictEqual(T.recientes(n, ahora), 2060);
assert.strictEqual(T.recientes(n, ahora + 10 * dia), 60);
// Valores raros no rompen nada y una sesión no suma más de un día.
assert.strictEqual(T.sumar({ total: 'x', days: { malo: 5, '2026-11-28': -3 } }, 'y', ahora).total, 0);
assert.strictEqual(T.sumar(null, 99 * 3600, ahora).total, 24 * 3600);
// Texto.
assert.strictEqual(T.texto(0), '0 min');
assert.strictEqual(T.texto(30), 'menos de 1 min');
assert.strictEqual(T.texto(600), '10 min');
assert.strictEqual(T.texto(3600), '1 h');
assert.strictEqual(T.texto(16500), '4 h 35 min');
console.log('tiempo-jugado: ok');
