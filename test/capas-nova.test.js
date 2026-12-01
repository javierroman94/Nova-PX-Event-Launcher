'use strict';
// Capas de Nova (renderer/capas-nova.js): colecciones, temporada y textura de 64x32.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../renderer/capas-nova');
const S = require('../renderer/seasons');
// Siempre la colección Nova; la de temporada solo en su fecha (o si ya la tienes puesta).
assert.strictEqual(C.disponibles({}).length, 6);
const nav = C.disponibles({ season: S.seasonFor(new Date(2026, 11, 10)) });
assert.ok(nav.some((x) => x.id === 'temp-navidad'));
assert.ok(!C.disponibles({ season: '' }).some((x) => x.kind === 'temporada'));
assert.ok(C.disponibles({ season: '', actual: 'temp-halloween' }).some((x) => x.id === 'temp-halloween'), 'la que ya tienes no desaparece');
// Cada temporada de seasons.js tiene su capa.
for (const d of [[2026, 1, 10], [2026, 4, 8], [2026, 7, 5], [2026, 9, 20], [2026, 11, 10], [2026, 11, 30]]) {
  const s = S.seasonFor(new Date(...d));
  assert.ok(C.TEMPORADA.some((t) => t.season === s), `falta capa para ${s}`);
}
// Capas de evento con la insignia.
const badges = [{ id: 'la-lava-sube', name: 'LA LAVA SUBE' }];
const ev = C.disponibles({ badges }).find((x) => x.kind === 'evento');
assert.deepStrictEqual([ev.id, ev.name], ['ev:la-lava-sube', 'LA LAVA SUBE']);
assert.strictEqual(C.info('inventada'), null);
// Textura: lienzo de 64x32 (con un lienzo falso).
const calls = [];
const doc = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ set fillStyle(v) { calls.push(v); }, fillRect() {} }) }) };
const cv = C.textura('nova-lava', [], doc);
assert.deepStrictEqual([cv.width, cv.height], [64, 32]);
assert.ok(calls.includes('#ff5a1f'));
assert.strictEqual(C.textura('nada', [], doc), null);
// Los ids que acepta el Worker coinciden con los del launcher.
const w = fs.readFileSync(path.join(__dirname, '..', 'worker', 'index.mjs'), 'utf8');
for (const c of [...C.NOVA, ...C.TEMPORADA]) assert.ok(w.includes(`'${c.id}'`), `el Worker no acepta ${c.id}`);
assert.match(fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8'), /amigos\.call\('cosmetic', \{ cape: c \}\)/);
console.log('capas-nova: ok');
