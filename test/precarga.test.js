'use strict';
// Precarga del evento (lib/precarga.js): baja todo sin abrir Minecraft.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');
const P = require('../lib/precarga');

(async () => {
  // Un cliente falso que imita a MCLC: launch() hace sus pasos y al final llama a startMinecraft.
  class Falso extends EventEmitter {
    async launch(o) {
      this.recibido = o;
      this.emit('progress', { type: 'assets', task: 1, total: 2 });
      this.emit('debug', '[MCLC]: Launching with arguments --accessToken 0');
      return this.startMinecraft(['java']);
    }
    startMinecraft() { throw new Error('no debe abrir el juego'); }
  }
  const avisos = [];
  const debug = [];
  assert.strictEqual(await P.precargarMinecraft(Falso, { root: '/x' }, { onProgress: (e) => avisos.push(e), onDebug: (t) => debug.push(t) }), true);
  assert.strictEqual(avisos.length, 1);
  assert.strictEqual(debug.length, 0, 'los argumentos del juego nunca se pasan al registro');

  // Si MCLC falla, devuelve null sin llamar a startMinecraft: se avisa con su motivo.
  class Roto extends EventEmitter {
    async launch() { this.emit('debug', "[MCLC]: Failed to start due to Error: sin red, closing..."); return null; }
  }
  await assert.rejects(P.precargarMinecraft(Roto, {}), /sin red/);

  // La cuenta del jugador nunca se usa: va un usuario de prueba.
  class Mira extends Falso { async launch(o) { Mira.auth = o.authorization; return super.launch(o); } }
  await P.precargarMinecraft(Mira, { authorization: { access_token: 'SECRETO' } });
  assert.strictEqual(Mira.auth.access_token, '0');

  // Clave: cambia si cambian los mods, la versión o el loader.
  const m1 = { event: { id: 'e1' }, minecraftVersion: '1.21.1', loader: { type: 'fabric', version: '0.16' }, mods: [{ sha256: 'a' }] };
  const m2 = { ...m1, mods: [{ sha256: 'b' }] };
  const m3 = { ...m1, protected: { rev: 'r1' } };
  assert.notStrictEqual(P.claveEvento(m1), P.claveEvento(m2));
  assert.notStrictEqual(P.claveEvento(m3), P.claveEvento({ ...m1, protected: { rev: 'r2' } }));

  // Marca en la carpeta del evento.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'precarga-'));
  assert.strictEqual(P.estaPrecargado(dir, m1), false);
  P.escribirMarca(dir, m1, { mods: false });
  assert.strictEqual(P.estaPrecargado(dir, m1), false, 'sin los mods no cuenta como completa');
  P.escribirMarca(dir, m1);
  assert.strictEqual(P.estaPrecargado(dir, m1), true);
  assert.strictEqual(P.estaPrecargado(dir, m2), false, 'otro contenido: hay que volver a precargar');
  fs.rmSync(dir, { recursive: true, force: true });

  // Precarga automática: solo eventos próximos con fecha dentro de 3 días.
  const ahora = Date.parse('2026-12-01T00:00:00Z');
  const en = (h) => new Date(ahora + h * 3600000).toISOString();
  assert.strictEqual(P.debeAutoPrecargar({ status: 'soon', startsAt: en(48) }, ahora), true);
  assert.strictEqual(P.debeAutoPrecargar({ status: 'soon', startsAt: en(100) }, ahora), false);
  assert.strictEqual(P.debeAutoPrecargar({ status: 'soon' }, ahora), false);
  assert.strictEqual(P.debeAutoPrecargar({ status: 'active', startsAt: en(1) }, ahora), false);
  assert.strictEqual(P.debeAutoPrecargar({ status: 'ended', startsAt: en(1) }, ahora), false);

  // main.js: Jugar espera a la precarga y la precarga usa el mismo loader que Jugar.
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  assert.match(main, /if \(preloadJob\) \{ send\('game:status'/);
  assert.match(main, /await prepareLoader\(\{ manifest, loaderType, pack: null/);
  // Con evento protegido en Forge no se precargan mods (se descifrarían en mods/).
  const mods = fs.readFileSync(path.join(__dirname, '..', 'lib', 'main', 'contrasena-de-instalacion-y-mods.js'), 'utf8');
  assert.match(mods, /if \(!fabric\) return \{ mods: false, motivo: 'forge-protegido' \}/);
  assert.match(mods, /soloCache: true/);
  console.log('precarga: ok');
})().catch((e) => { console.error(e); process.exit(1); });
