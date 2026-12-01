'use strict';
// Chats de grupo y capas de Nova en el Worker de Amigos.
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
  const call = async (op, body) => { const r = await d.fetch(new Request('https://presence/' + op, { method: 'POST', body: JSON.stringify(body) })); return { s: r.status, ...(await r.json()) }; };
  const U = (n) => ({ nick: n, token: n.toLowerCase().padEnd(20, 'x') });
  const A = U('Alice'), B = U('Bobby'), C = U('Carla'), X = U('Xenon');
  for (const u of [A, B, C, X]) await call('sync', u);
  for (const u of [B, C]) { await call('request', { ...A, to: u.nick }); await call('accept', { ...u, to: 'Alice' }); }
  await call('request', { ...B, to: 'Carla' }); await call('accept', { ...C, to: 'Bobby' });

  // Crear: solo con amigos (Xenon no lo es y se ignora).
  assert.strictEqual((await call('group', { ...A, a: 'create', name: 'Solo', members: ['Xenon'] })).error, 'need_friends');
  const { id } = await call('group', { ...A, a: 'create', name: 'Equipo <rojo>', members: ['Bobby', 'Xenon'] });
  assert.match(id, /^[0-9a-f]{16}$/);
  let gB = (await call('sync', B)).groups;
  assert.deepStrictEqual([gB[0].name, gB[0].members], ['Equipo rojo', ['Alice', 'Bobby']], 'nombre saneado y sin desconocidos');
  assert.strictEqual((await call('group', { ...X, a: 'poll', id })).error, 'no_group', 'quien no es miembro no lo ve');

  // Mensajes y no leídos
  await call('group', { ...A, a: 'send', id, text: 'hola equipo' });
  assert.strictEqual((await call('sync', B)).groups[0].unread, 1);
  const p = await call('group', { ...B, a: 'poll', id, since: 0 });
  assert.deepStrictEqual(p.messages.map((m) => [m.f, m.t]), [['Alice', 'hola equipo']]);
  assert.strictEqual((await call('sync', B)).groups[0].unread, 0);

  // Sumar: cualquiera a sus amigos; renombrar y echar solo quien lo creó.
  assert.strictEqual((await call('group', { ...B, a: 'add', id, to: 'Xenon' })).error, 'not_friends');
  assert.strictEqual((await call('group', { ...B, a: 'add', id, to: 'Carla' })).ok, true);
  assert.strictEqual((await call('sync', C)).groups.length, 1);
  assert.strictEqual((await call('group', { ...B, a: 'rename', id, name: 'X' })).error, 'not_owner');
  assert.strictEqual((await call('group', { ...A, a: 'rename', id, name: 'Equipo azul' })).ok, true);
  assert.strictEqual((await call('group', { ...A, a: 'kick', id, to: 'Carla' })).ok, true);
  assert.strictEqual((await call('sync', C)).groups.length, 0);
  // Si sale quien lo creó, pasa al siguiente; si salen todos, se borra.
  await call('group', { ...A, a: 'leave', id });
  assert.strictEqual((await call('sync', B)).groups[0].owner, 'Bobby');
  await call('group', { ...B, a: 'leave', id });
  assert.ok(![...mem.keys()].some((k) => k === 'gr:' + id));

  // Capas: gratis o de un evento con su insignia.
  assert.strictEqual((await call('cosmetic', { ...A, cape: 'nova-lava' })).cape, 'nova-lava');
  assert.strictEqual((await call('cosmetic', { ...A, cape: 'ev:la-lava-sube' })).error, 'locked');
  assert.strictEqual((await call('cosmetic', { ...A, cape: 'inventada' })).error, 'locked');
  const amiga = (await call('sync', B)).friends.find((f) => f.nick === 'Alice');
  assert.strictEqual(amiga.cape, 'nova-lava');
  const pub = await (await d.fetch(new Request('https://presence/__capes?nicks=Alice,Bobby,Nadie'))).json();
  assert.deepStrictEqual(pub.capes, { Alice: 'nova-lava' });
  assert.strictEqual((await call('cosmetic', { ...A, cape: '' })).cape, '');
  console.log('grupos-capas-worker: ok');
})().catch((e) => { console.error(e); process.exit(1); });
