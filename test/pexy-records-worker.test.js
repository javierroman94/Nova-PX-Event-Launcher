'use strict';
// Récords de los minijuegos de Pexy en el Worker de Amigos: guardado, mejor marca, solo amigos, límites.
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
  const pushes = [];
  const d = new Presence({ storage, getWebSockets: () => [] }, {});
  d.capasFetch = async () => ({ ok: true, json: async () => ({ capas: [] }) });
  const realPush = d.push.bind(d);
  d.push = (nick, evt) => { pushes.push([nick, evt.t]); return realPush(nick, evt); };
  const call = async (op, body) => { const r = await d.fetch(new Request('https://presence/' + op, { method: 'POST', body: JSON.stringify(body) })); return { s: r.status, ...(await r.json()) }; };
  const U = (n) => ({ nick: n, token: n.toLowerCase().padEnd(20, 'x') });
  const A = U('Alice'), B = U('Bobby'), C = U('Carla'), X = U('Xenon');
  for (const u of [A, B, C, X]) await call('sync', u);
  for (const u of [B, C]) { await call('request', { ...A, to: u.nick }); await call('accept', { ...u, to: 'Alice' }); }

  // Sin token válido no se guarda nada.
  assert.ok((await call('petrecord', { nick: 'Alice', token: 'malo'.padEnd(20, 'z'), game: 'stars', score: 40 })).error, 'sin autenticar se rechaza');
  // Validación: juego conocido y puntuación entera 0–40.
  for (const bad of [{ game: 'hack', score: 5 }, { game: 'stars', score: 41 }, { game: 'stars', score: -1 }, { game: 'stars', score: 2.5 }]) {
    assert.strictEqual((await call('petrecord', { ...A, ...bad })).error, 'bad_record', JSON.stringify(bad));
  }
  // Solo se conserva la mejor marca y se avisa a los amigos al mejorar.
  pushes.length = 0;
  assert.strictEqual((await call('petrecord', { ...B, game: 'stars', score: 20 })).improved, true);
  assert.ok(pushes.some(([n, t]) => n === 'Alice' && t === 'petrecord'), 'aviso a Alice');
  pushes.length = 0;
  const peor = await call('petrecord', { ...B, game: 'stars', score: 8 });
  assert.deepStrictEqual([peor.improved, peor.best], [false, 20]);
  assert.strictEqual(pushes.length, 0, 'sin aviso si no mejora');
  await call('petrecord', { ...C, game: 'stars', score: 33 });
  await call('petrecord', { ...X, game: 'stars', score: 40 });

  // Alice ve lo suyo y lo de sus amigos, nunca lo de un desconocido.
  const tabla = await call('petrecords', A);
  const nicks = tabla.players.map((p) => p.nick).sort();
  assert.deepStrictEqual(nicks, ['Alice', 'Bobby', 'Carla']);
  assert.strictEqual(tabla.players.find((p) => p.nick === 'Bobby').records.stars.score, 20);
  assert.ok(!JSON.stringify(tabla).includes('Xenon'));
  // Bobby no es amigo de Carla: no ve sus récords.
  assert.ok(!(await call('petrecords', B)).players.some((p) => p.nick === 'Carla'));
  // La casa nueva arranca sin marcas antiguas, incluso entre amigos.
  const nueva = await call('petrecordshome', A);
  assert.ok(nueva.players.every((p) => Object.keys(p.records).length === 0));
  assert.strictEqual((await call('petrecordhome', { ...B, game: 'stars', score: 5 })).best, 5);
  const recordOf = (table, nick) => table.players.find((p) => p.nick === nick).records.stars.score;
  assert.strictEqual(recordOf(await call('petrecordshome', A), 'Bobby'), 5);
  assert.strictEqual(recordOf(await call('petrecords', A), 'Bobby'), 20);

  // Eliminar o bloquear a un amigo corta el acceso en los dos sentidos.
  await call('remove', { ...A, to: 'Bobby' });
  assert.ok(!(await call('petrecords', A)).players.some((p) => p.nick === 'Bobby'));
  assert.ok(!(await call('petrecords', B)).players.some((p) => p.nick === 'Alice'));
  await call('block', { ...C, to: 'Alice' });
  assert.ok(!(await call('petrecords', A)).players.some((p) => p.nick === 'Carla'));
  assert.ok(!(await call('petrecords', C)).players.some((p) => p.nick === 'Alice'));

  // Límite de guardados por nick (40 cada 10 minutos).
  let lento = false;
  for (let i = 0; i < 45 && !lento; i++) lento = (await call('petrecord', { ...X, game: 'whack', score: i % 40 })).error === 'slow';
  assert.ok(lento, 'demasiados guardados seguidos se frenan');
  console.log('pexy-records-worker: ok');
})().catch((e) => { console.error(e); process.exit(1); });
