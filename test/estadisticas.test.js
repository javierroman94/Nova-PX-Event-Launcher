'use strict';
// Estadísticas de juego (lib/estadisticas.js).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const E = require('../lib/estadisticas');
const at = (s) => new Date(s).getTime();
let st = {};
st = E.registrar(st, { start: at('2026-11-27T22:30:00'), secs: 3600, name: 'RubroCraft', kind: 'event' }); // cruza de hora
st = E.registrar(st, { start: at('2026-11-28T10:00:00'), secs: 600, name: 'Survival' });
st = E.registrar(st, { start: at('2026-11-29T23:30:00'), secs: 3600, name: 'Survival' }); // cruza medianoche
st = E.registrar(st, { start: at('2026-11-20T10:00:00'), secs: 300, name: 'Viejo' });
assert.strictEqual(st.days['2026-11-29'], 1800);
assert.strictEqual(st.days['2026-11-30'], 1800, 'lo jugado después de medianoche va al otro día');
assert.strictEqual(st.hours[22], 1800);
assert.strictEqual(st.hours[23], 1800 + 1800);
const now = at('2026-11-30T18:00:00');
const r = E.resumen(st, { now, totalHistorico: 100 });
assert.strictEqual(r.racha, 4, '27, 28, 29 y 30 seguidos');
assert.strictEqual(r.mejorRacha, 4);
assert.strictEqual(r.jugoHoy, true);
assert.strictEqual(r.total, 3600 + 600 + 3600 + 300, 'el total de antes cuenta si es mayor');
assert.strictEqual(E.resumen(st, { now, totalHistorico: 99999 }).total, 99999);
assert.strictEqual(r.sesiones, 4);
assert.strictEqual(r.masLarga.d, 3600);
assert.deepStrictEqual(r.perfiles.map((p) => p.n), ['Survival', 'RubroCraft', 'Viejo']);
assert.strictEqual(r.serie.length, 30);
assert.strictEqual(r.serie[29].d, '2026-11-30');
assert.deepStrictEqual(r.duraciones.map((d) => d.n), [2, 0, 2, 0], 'una hora justa ya cuenta como 1–3 h');
// Racha: si hoy no jugaste todavía, cuenta hasta ayer; si faltó un día, se corta.
assert.strictEqual(E.rachas(st.days, at('2026-12-01T09:00:00')).actual, 4);
assert.strictEqual(E.rachas(st.days, at('2026-12-02T09:00:00')).actual, 0);
// Datos rotos o vacíos no rompen nada.
assert.strictEqual(E.resumen({ days: { malo: 5 }, sessions: [null, { s: 'x' }] }).sesiones, 0);
assert.strictEqual(E.registrar({}, { start: 0, secs: 50 }).sessions.length, 0);
// Conectado: se registra al cerrar el juego y hay pestaña.
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
assert.match(main, /estadisticas\.guardar\(STATS_FILE, estadisticas\.registrar\(/);
assert.match(fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8'), /data-tab="stats"/);
assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app', '14-estadisticas.js'), 'utf8'), /innerHTML/);
console.log('estadisticas: ok');
