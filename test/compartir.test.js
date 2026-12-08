'use strict';
// Códigos para compartir modpacks: launcher (lib/compartir.js) y Worker (worker/pack.mjs + rutas /pack).
const assert = require('assert');
const share = require('../lib/compartir');

const good = { v: 1, n: 'Mi pack <b>', mc: '1.21.1', l: { t: 'fabric', v: '0.16.9' }, c: [['mod', 'AANobbMI', 'abcd1234'], ['shader', 'YL57xq9U', 'zzzz9999'], ['mod', 'AANobbMI', 'abcd1234']] };
const bads = [
  null, {}, { ...good, v: 2 }, { ...good, n: '   ' }, { ...good, mc: '1.21; rm -rf' }, { ...good, l: { t: 'bukkit', v: '' } },
  { ...good, c: [['mod', '../../x', 'abcd1234']] }, { ...good, c: [['datapack', 'AANobbMI', 'abcd1234']] }, { ...good, c: new Array(401).fill(['mod', 'AANobbMI', 'abcd1234']) },
  { ...good, c: 'nope' }
];

(async () => {
  const worker = await import('../worker/pack.mjs');
  for (const impl of [share.cleanPack, worker.cleanPack]) {
    const c = impl(good);
    assert.strictEqual(c.n, 'Mi pack b', 'sin < > en el nombre');
    assert.strictEqual(c.c.length, 2, 'sin repetidos');
    assert.deepStrictEqual(c.l, { t: 'fabric', v: '0.16.9' });
    for (const b of bads) assert.strictEqual(impl(b), null, JSON.stringify(b).slice(0, 80));
  }
  // Códigos
  assert.strictEqual(share.normalizeCode('npx-7k2 qf9x'), '7K2QF9X');
  assert.strictEqual(share.normalizeCode('NPX7K2QF9X'), '7K2QF9X');
  assert.strictEqual(share.normalizeCode('7K2QF9X'), '7K2QF9X');
  assert.strictEqual(share.normalizeCode('7K2QF0X'), '', '0 no existe en el alfabeto');
  assert.strictEqual(share.normalizeCode('<script>'), '');
  assert.strictEqual(share.formatCode('7K2QF9X'), 'NPX-7K2QF9X');
  for (let i = 0; i < 50; i++) assert.ok(share.CODE_RE.test(worker.newCode()));
  // buildPack solo deja lo que Modrinth reconoció
  const built = share.buildPack({ title: 'Prueba', mcVersion: '1.20.1', loader: { type: 'forge', version: '47.2.0' }, found: [{ type: 'mod', projectId: 'AANobbMI', versionId: 'abcd1234' }, { type: 'mod', projectId: 'bad', versionId: 'x' }] });
  assert.strictEqual(built.c.length, 1);
  assert.strictEqual(built.l.t, 'forge');

  // Rutas del Worker con un KV falso
  const { default: w } = await import('../worker/index.mjs');
  const kv = new Map();
  const env = { USERS: { async get(k, t) { const v = kv.get(k); return v === undefined ? null : t === 'json' ? JSON.parse(v) : v; }, async put(k, v, o) { kv.set(k, v); this.lastTtl = o && o.expirationTtl; }, async list() { return { keys: [], list_complete: true }; } } };
  const call = async (method, p, body) => {
    const r = await w.fetch(new Request(`https://w.test${p}`, { method, body: body ? JSON.stringify(body) : undefined, headers: { 'CF-Connecting-IP': '1.2.3.4' } }), env, { waitUntil() {} });
    return { s: r.status, j: await r.json() };
  };
  let r = await call('POST', '/pack', { pack: good });
  assert.strictEqual(r.s, 200);
  assert.ok(share.CODE_RE.test(r.j.code));
  assert.strictEqual(env.USERS.lastTtl, 60 * 60 * 24 * 90, 'caduca a los 90 días');
  const code = r.j.code;
  r = await call('GET', `/pack/${code}`);
  assert.strictEqual(r.s, 200);
  assert.strictEqual(r.j.pack.c.length, 2);
  assert.strictEqual((await call('GET', '/pack/AAAAAAA')).s, 404);
  assert.strictEqual((await call('GET', '/pack/..%2Fx')).s, 400);
  assert.strictEqual((await call('POST', '/pack', { pack: { ...good, c: [['mod', 'x', 'y']] } })).s, 400);
  // Publicar cambios en el mismo código: solo con la llave de edición que se dio al crearlo.
  r = await call('POST', '/pack', { pack: good });
  const c2 = r.j.code, k2 = r.j.key;
  assert.ok(worker.KEY_RE.test(k2) && share.KEY_RE.test(k2), 'llave de 32 caracteres');
  assert.strictEqual(r.j.rev, 1);
  const stored = JSON.parse(kv.get(`pk:${c2}`));
  assert.ok(!JSON.stringify(stored).includes(k2), 'el Worker no guarda la llave');
  assert.strictEqual(stored.kh, await worker.keyHash(k2), 'solo su huella');
  const put = async (code2, k, body) => {
    const res = await w.fetch(new Request(`https://w.test/pack/${code2}`, { method: 'PUT', body: JSON.stringify(body), headers: { 'CF-Connecting-IP': '5.6.7.8', Authorization: `Bearer ${k}` } }), env, { waitUntil() {} });
    return { s: res.status, j: await res.json() };
  };
  const changed = { ...good, n: 'Mi pack v2', c: [['mod', 'AANobbMI', 'efgh5678']] };
  assert.strictEqual((await put(c2, 'x'.repeat(32), { pack: changed })).s, 401, 'otra llave no sirve');
  assert.strictEqual((await put(c2, 'corta', { pack: changed })).s, 401, 'formato de llave');
  assert.strictEqual((await put(code, k2, { pack: changed })).s, 401, 'la llave de un código no sirve para otro');
  assert.strictEqual((await put('AAAAAAA', k2, { pack: changed })).s, 404);
  assert.strictEqual((await put(c2, k2, { pack: { ...good, c: [['mod', 'x', 'y']] } })).s, 400);
  r = await put(c2, k2, { pack: changed });
  assert.strictEqual(r.s, 200);
  assert.strictEqual(r.j.rev, 2);
  r = await call('GET', `/pack/${c2}`);
  assert.strictEqual(r.j.rev, 2);
  assert.strictEqual(r.j.pack.n, 'Mi pack v2');
  assert.ok(!('kh' in r.j.pack) && !('kh' in r.j), 'la huella de la llave no sale del Worker');
  assert.strictEqual(JSON.parse(kv.get(`pk:${c2}`)).kh, stored.kh, 'la llave sigue siendo la misma');
  // Códigos de antes (sin llave): se leen igual (rev 1) y no aceptan cambios.
  kv.set('pk:BBBBBBB', JSON.stringify({ ...good, at: 1 }));
  assert.strictEqual((await call('GET', '/pack/BBBBBBB')).j.rev, 1);
  assert.strictEqual((await put('BBBBBBB', k2, { pack: changed })).s, 401);

  // Qué cambia al actualizar un perfil importado
  const prev = [{ t: 'mod', p: 'AANobbMI', v: 'abcd1234', f: 'sodium-1.jar' }, { t: 'mod', p: 'P7dR8mSH', v: 'fapi0001', f: 'fabric-api.jar' }, { t: 'mod', p: 'bad', v: '../..', f: 'x' }];
  const d = share.diffShare(prev, { c: [['mod', 'AANobbMI', 'efgh5678'], ['mod', 'P7dR8mSH', 'fapi0001'], ['shader', 'YL57xq9U', 'zzzz9999']] });
  assert.deepStrictEqual(d.add, [['mod', 'AANobbMI', 'efgh5678'], ['shader', 'YL57xq9U', 'zzzz9999']]);
  assert.deepStrictEqual(d.remove.map((x) => x.f), ['sodium-1.jar'], 'la versión vieja se quita');
  assert.deepStrictEqual(d.keep.map((x) => x.f), ['fabric-api.jar']);
  assert.deepStrictEqual(share.diffShare(undefined, { c: [['mod', 'AANobbMI', 'efgh5678']] }).add.length, 1);

  // El launcher guarda la llave cifrada y nunca en modpacks.json
  const extras = require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', 'main', 'ipc-extras.js'), 'utf8');
  assert.ok(extras.includes('fs.writeFileSync(KEYS_FILE, safeStorage.encryptString(JSON.stringify(all)));'), 'llaves cifradas');
  assert.ok(extras.includes("if (!safeStorage || !safeStorage.isEncryptionAvailable() || !share.CODE_RE.test(code) || !share.KEY_RE.test(key)) return false;"), 'sin almacén seguro no se guardan');
  assert.ok(extras.includes("if (editable) setEntry(entry.id, { ownShare: code, ownShareRev: 1 });"), 'en el perfil solo va el código');
  assert.ok(!/setEntry\([^)]*key/i.test(extras), 'la llave nunca va al perfil');
  assert.ok(extras.includes("Authorization: `Bearer ${key}`"), 'la llave va en la cabecera');
  assert.ok(extras.includes("require('../reparar-perfil').backupBeforeUpdate("), 'copia antes de quitar archivos');

  // Límite: 6 creaciones por hora desde la misma IP
  let limited = false;
  for (let i = 0; i < 8; i++) if ((await call('POST', '/pack', { pack: good })).s === 429) limited = true;
  assert.ok(limited, 'crear códigos tiene límite');
  console.log('compartir.test OK');
})().catch((e) => { console.error(e); process.exit(1); });
