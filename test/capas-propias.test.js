'use strict';
// Capas propias del administrador: limpieza de data/capas.json, dibujo en el launcher y acceso en el Worker.
const assert = require('assert');
const L = require('../lib/capas-propias');
const C = require('../renderer/capas-nova.js');
const P = require('../lib/permisos');

const pix = (hex) => hex.repeat(160);

// Limpieza: ids, colores, accesos y nicks.
const clean = L.sanitize([
  { id: 'Staff', nombre: '  Capa <b>staff</b>  ', pix: pix('FF0000'), acceso: 'lista', nicks: ['Javier', 'javier', 'no valido!', 'Pandrax'] },
  { id: 'staff', nombre: 'repetida', pix: pix('00ff00'), acceso: 'todos' },
  { id: 'corta', pix: 'ff0000', acceso: 'todos' },
  { id: 'rara', pix: pix('zzzzzz'), acceso: 'todos' },
  { id: 'nueva', pix: pix('00ff00'), acceso: 'inventado' }
]);
assert.deepStrictEqual(clean.capas.map((c) => c.id), ['staff', 'nueva'], 'id único y dibujo de 10x16 válido');
assert.strictEqual(clean.capas[0].nombre, 'Capa bstaff/b', 'nombre sin < ni >');
assert.strictEqual(clean.capas[0].pix, pix('ff0000'), 'colores en minúsculas');
assert.deepStrictEqual(clean.capas[0].nicks, ['javier', 'Pandrax'], 'nicks válidos y sin repetir');
assert.strictEqual(clean.capas[1].acceso, 'bloqueada', 'un acceso desconocido queda bloqueado');
assert.ok(L.permitida(clean.capas[0], 'PANDRAX') && !L.permitida(clean.capas[0], 'Otro'));
assert.ok(!L.permitida(clean.capas[1], 'javier'), 'bloqueada: nadie');
assert.strictEqual(L.sanitize(new Array(80).fill(0).map((_, i) => ({ id: 'c' + i, pix: pix('000000'), acceso: 'todos' }))).capas.length, L.MAX_CAPAS);

// Permiso del panel: la pestaña y el canal piden «contenido».
assert.strictEqual(P.PESTANAS.capes, 'contenido');
assert.strictEqual(P.CANALES['admin:saveCapas'], 'contenido');

// Armario del launcher: solo aparece para quien tiene acceso, y se dibuja con su color.
C.propias(clean);
const ids = (nick) => C.disponibles({ nick }).filter((x) => x.kind === 'propia').map((x) => x.id);
assert.deepStrictEqual(ids('javier'), ['cu:staff']);
assert.deepStrictEqual(ids('Otro'), []);
assert.strictEqual(C.info('cu:staff').name, 'Capa bstaff/b');
const fills = [];
const doc = { createElement: () => ({ getContext: () => ({ set fillStyle(v) { this._f = v; }, get fillStyle() { return this._f; }, fillRect(x, y, w, h) { fills.push([this._f, x, y, w, h]); } }) }) };
assert.ok(C.textura('cu:staff', [], doc));
assert.ok(fills.some(([f, x, y, w, h]) => f === '#ff0000' && x === 1 && y === 1 && w === 1 && h === 1), 'la cara de afuera usa el dibujo');
assert.strictEqual(C.textura('cu:no-existe', [], doc), null);

// Worker: se la pone quien tiene acceso; si se le quita, deja de mostrarse.
(async () => {
  const { Presence, capasDesde, capaPermitida } = await import('../worker/index.mjs');
  const cat = capasDesde(clean);
  assert.ok(capaPermitida(cat, 'cu:staff', 'Javier') && !capaPermitida(cat, 'cu:staff', 'Bobby') && !capaPermitida(cat, 'cu:nueva', 'Javier'));

  const mem = new Map();
  const storage = {
    async get(k) { return Array.isArray(k) ? new Map(k.filter((x) => mem.has(x)).map((x) => [x, structuredClone(mem.get(x))])) : structuredClone(mem.get(k)); },
    async put(k, v) { mem.set(k, structuredClone(v)); },
    async delete(k) { mem.delete(k); },
    async list() { return new Map(); }
  };
  let data = clean;
  let lecturas = 0;
  const d = new Presence({ storage, getWebSockets: () => [] }, {});
  d.capasFetch = async (url) => { lecturas++; assert.match(String(url), /\/main\/data\/capas\.json/); return { ok: true, json: async () => data }; };
  const call = async (op, body) => { const r = await d.fetch(new Request('https://presence/' + op, { method: 'POST', body: JSON.stringify(body) })); return { s: r.status, ...(await r.json()) }; };
  const J = { nick: 'Javier', token: 'j'.repeat(20) }, B = { nick: 'Bobby', token: 'b'.repeat(20) };
  await call('sync', J); await call('sync', B);
  assert.strictEqual((await call('cosmetic', { ...B, cape: 'cu:staff' })).error, 'locked', 'sin acceso no se la pone');
  assert.strictEqual((await call('cosmetic', { ...J, cape: 'cu:nueva' })).error, 'locked', 'bloqueada');
  assert.strictEqual((await call('cosmetic', { ...J, cape: 'cu:staff' })).cape, 'cu:staff');
  assert.strictEqual((await call('sync', J)).me.cape, 'cu:staff');
  assert.strictEqual(lecturas, 1, 'una lectura por minuto como mucho');

  // El administrador le quita el acceso: al minuto siguiente ya no se muestra.
  data = { capas: [{ ...clean.capas[0], nicks: ['Pandrax'] }] };
  d.capasAt = 0;
  await call('sync', B); // la lista se refresca en segundo plano, sin frenar la operación
  await new Promise((r) => setImmediate(r));
  assert.strictEqual((await call('sync', J)).me.cape, '', 'sin acceso, la capa deja de verse');

  // GitHub lento: las operaciones que no son de capas no lo esperan.
  d.capasFetch = () => new Promise(() => {});
  d.capasAt = 0;
  const t0 = Date.now();
  assert.strictEqual((await call('sync', B)).s, 200);
  assert.ok(Date.now() - t0 < 1000, 'sync no espera a GitHub');

  // Si GitHub falla, se queda la última lista.
  d.capasFetch = async () => { throw new Error('sin red'); };
  d.capasAt = 0;
  await d.loadCapas();
  assert.ok(d.capas.has('cu:staff'), 'se queda la última lista');
  console.log('capas-propias.test OK');
})().catch((e) => { console.error(e); process.exit(1); });
