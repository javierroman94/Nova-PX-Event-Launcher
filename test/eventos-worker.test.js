'use strict';
// Inscripción e insignias de eventos en el Worker: el evento y su cupo salen del manifest del repositorio.
const assert = require('assert');
(async () => {
  const { Presence } = await import('../worker/index.mjs');
  const mem = new Map();
  const storage = {
    async get(k) { return Array.isArray(k) ? new Map(k.filter((x) => mem.has(x)).map((x) => [x, structuredClone(mem.get(x))])) : structuredClone(mem.get(k)); },
    async put(k, v) { mem.set(k, structuredClone(v)); },
    async delete(k) { mem.delete(k); },
    async list() { return new Map(); }
  };
  const d = new Presence({ storage, getWebSockets: () => [] }, {});
  d.capasFetch = async () => ({ ok: true, json: async () => ({ capas: [] }) });
  let manifest = { event: { id: 'gran-evento-2026', name: 'Gran <Evento>', status: 'soon', startsAt: '2030-01-01T00:00:00Z', signup: { cap: 2 } } };
  let pedidos = 0;
  d.fetchImpl = async (url) => { pedidos++; assert.match(String(url), /raw\.githubusercontent\.com\/javierroman94\/Nova-PX-Event-Launcher\/main\/data\/manifest\.json/); return { ok: true, json: async () => manifest }; };
  const call = async (op, body) => { const r = await d.fetch(new Request('https://presence/' + op, { method: 'POST', body: JSON.stringify(body) })); return { s: r.status, ...(await r.json()) }; };
  const A = { nick: 'Alice', token: 'a'.repeat(20) }, B = { nick: 'Bobby', token: 'b'.repeat(20) }, C = { nick: 'Carla', token: 'c'.repeat(20) };
  for (const x of [A, B, C]) await call('sync', x);
  const ev = 'gran-evento-2026';

  // Otro evento que no es el actual: no existe.
  assert.strictEqual((await call('signup', { ...A, event: 'inventado' })).s, 404);
  // Sin token válido no se inscribe nadie.
  assert.strictEqual((await call('signup', { nick: 'Alice', token: 'x'.repeat(20), event: ev })).s, 401);
  let r = await call('signup', { ...A, event: ev });
  assert.deepStrictEqual([r.s, r.joined, r.count, r.cap, r.open], [200, true, 1, 2, true]);
  assert.strictEqual((await call('signup', { ...A, event: ev })).count, 1, 'inscribirse dos veces no cuenta doble');
  assert.strictEqual((await call('signup', { ...B, event: ev })).count, 2);
  r = await call('signup', { ...C, event: ev });
  assert.deepStrictEqual([r.s, r.error], [409, 'full'], 'cupo lleno');
  r = await call('signups', { ...C, event: ev });
  assert.deepStrictEqual([r.joined, r.count], [false, 2]);
  assert.strictEqual((await call('signup', { ...B, event: ev, join: false })).count, 1, 'darse de baja libera el lugar');
  assert.strictEqual((await call('signup', { ...C, event: ev })).joined, true);
  assert.ok(pedidos <= 2, 'el manifest se guarda en caché');

  // Lista para el administrador (la ruta /signups del Worker exige ADMIN_KEY).
  const lista = await (await d.fetch(new Request(`https://presence/__signups?event=${ev}`))).json();
  assert.deepStrictEqual(lista.list.map((x) => x.nick), ['Alice', 'Carla']);

  // Insignia: solo jugando el evento cuando está activo.
  assert.strictEqual((await call('played', { ...A, event: ev })).s, 404, 'todavía no empezó');
  manifest = { event: { ...manifest.event, status: 'active' } };
  d.evCache = null;
  assert.strictEqual((await call('played', { ...A, event: ev })).badges, 1);
  assert.strictEqual((await call('played', { ...A, event: ev })).badges, 1, 'una insignia por evento');
  await call('request', { ...B, to: 'Alice' }); await call('accept', { ...A, to: 'Bobby' });
  const amiga = (await call('sync', B)).friends.find((f) => f.nick === 'Alice');
  assert.deepStrictEqual(amiga.badges.map((x) => [x.id, x.name]), [[ev, 'Gran Evento']], 'el nombre viene saneado del manifest');
  assert.strictEqual((await call('sync', A)).me.badges.length, 1);

  // Evento terminado: la inscripción se cierra.
  manifest = { event: { ...manifest.event, status: 'ended' } };
  d.evCache = null;
  assert.deepStrictEqual([(await call('signup', { ...B, event: ev })).error], ['closed']);
  // Evento sin inscripción configurada: se puede consultar pero no está abierta.
  manifest = { event: { id: 'otro-evento', status: 'soon' } };
  d.evCache = null;
  assert.strictEqual((await call('signups', { ...A, event: 'otro-evento' })).open, false);
  console.log('eventos-worker: ok');
})().catch((e) => { console.error(e); process.exit(1); });
