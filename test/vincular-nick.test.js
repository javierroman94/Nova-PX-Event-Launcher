'use strict';
// Vincular otra instalación al mismo nick con un código (Worker de Amigos).
const assert = require('assert');
(async () => {
  const { Presence } = await import('../worker/index.mjs');
  const mem = new Map();
  const storage = {
    async get(k) { return structuredClone(mem.get(k)); },
    async put(k, v) { mem.set(k, structuredClone(v)); },
    async delete(k) { mem.delete(k); },
    async list() { return new Map(); }
  };
  const d = new Presence({ storage, getWebSockets: () => [] }, {});
  d.capasFetch = async () => ({ ok: true, json: async () => ({ capas: [] }) });
  const call = async (op, body) => { const r = await d.fetch(new Request('https://presence/' + op, { method: 'POST', body: JSON.stringify(body) })); return { s: r.status, ...(await r.json()) }; };
  const PC = { nick: 'Javi', token: 'p'.repeat(20) }, LAP = { nick: 'Javi', token: 'l'.repeat(20) }, OTRO = { nick: 'Javi', token: 'o'.repeat(20) };
  assert.strictEqual((await call('sync', PC)).s, 200);
  assert.strictEqual((await call('sync', LAP)).s, 401, 'la laptop todavía no está vinculada');
  const { code, expiresIn } = await call('linkcode', PC);
  assert.match(code, /^[A-Z2-9]{8}$/);
  assert.strictEqual(expiresIn, 600);
  assert.strictEqual((await call('linkcode', LAP)).s, 401, 'solo una instalación del nick puede pedir código');
  assert.strictEqual((await call('linkclaim', { ...LAP, code: 'AAAAAAAA' })).error, 'bad_code');
  assert.strictEqual((await call('linkclaim', { nick: 'Otro_nick', token: LAP.token, code })).error, 'bad_code', 'el código es de un nick concreto');
  assert.strictEqual((await call('linkclaim', { ...LAP, code: code.toLowerCase().replace(/^(..)/, '$1-') })).linked, true, 'acepta minúsculas y guiones');
  assert.strictEqual((await call('sync', LAP)).s, 200, 'ahora la laptop entra');
  assert.strictEqual((await call('sync', PC)).s, 200, 'y el PC sigue entrando');
  assert.strictEqual((await call('linkclaim', { ...OTRO, code })).error, 'bad_code', 'el código es de un solo uso');
  assert.strictEqual((await call('sync', PC)).me.linked, 1);
  // Código vencido
  const c2 = (await call('linkcode', PC)).code;
  const real = Date.now; Date.now = () => real() + 11 * 60000;
  assert.strictEqual((await call('linkclaim', { ...OTRO, code: c2 })).error, 'bad_code');
  Date.now = real;
  // Un código nuevo invalida el anterior
  const c3 = (await call('linkcode', PC)).code;
  const c4 = (await call('linkcode', PC)).code;
  assert.strictEqual((await call('linkclaim', { ...OTRO, code: c3 })).error, 'bad_code');
  assert.strictEqual((await call('linkclaim', { ...OTRO, code: c4 })).linked, true);
  // Solo la dueña quita las vinculadas
  assert.strictEqual((await call('unlinkall', LAP)).s, 403);
  assert.strictEqual((await call('unlinkall', PC)).removed, 2);
  assert.strictEqual((await call('sync', LAP)).s, 401);
  // Intentos limitados para adivinar códigos
  let slow = false;
  for (let i = 0; i < 12; i++) if ((await call('linkclaim', { ...OTRO, code: 'BBBBBBBB' })).error === 'slow') slow = true;
  assert.ok(slow, 'demasiados intentos se frenan');
  console.log('vincular-nick: ok');
})().catch((e) => { console.error(e); process.exit(1); });
// Launcher: la caja para escribir el código aparece solo con el nick ocupado, y la inscripción también recupera el nick premium.
{
  const fs = require('fs');
  const path = require('path');
  const ui = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app', '11-amigos.js'), 'utf8');
  assert.match(ui, /\$\('fr-link'\)\.hidden = !\(r\.reachable === false && r\.errorCode === 'auth'\)/);
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  assert.match(main, /errorCode: String\(r\.error \|\| ''\)\.slice\(0, 30\)/);
  assert.match(main, /amigos\.call\('played'/);
  const am = fs.readFileSync(path.join(__dirname, '..', 'lib', 'main', 'ipc-amigos.js'), 'utf8');
  assert.match(am, /post\('linkclaim', \{ nick: s\.name, token, code: c \}\)/);
  console.log('vincular-nick (launcher): ok');
}
