'use strict';
// Límite de velocidad de descarga compartido (lib/limite-descarga.js), con reloj falso.
const assert = require('assert');
const { crearLimitador, leerConLimite } = require('../lib/limite-descarga');
(async () => {
  let t = 0;
  const esperas = [];
  const reloj = { now: () => t, sleep: async (ms) => { esperas.push(ms); t += ms; } };
  let mbps = 1;
  const L = crearLimitador(() => mbps, reloj);
  const MB = 1024 * 1024;
  await L.tomar(MB); // sin fichas guardadas: espera 1 s
  await L.tomar(MB);
  assert.deepStrictEqual(esperas, [1000, 1000]);
  // Varias descargas a la vez comparten el mismo límite: 4 × 0,5 MB a 1 MB/s tardan 2 s en total.
  esperas.length = 0;
  await Promise.all([1, 2, 3, 4].map(() => L.tomar(MB / 2)));
  assert.strictEqual(esperas.reduce((a, b) => a + b, 0), 2000);
  // Sin límite no espera nada, y el cambio vale al instante.
  mbps = 0;
  esperas.length = 0;
  await L.tomar(50 * MB);
  assert.deepStrictEqual(esperas, []);
  // leerConLimite junta los trozos y respeta el máximo.
  const res = (parts) => ({ body: (async function* () { for (const p of parts) yield Buffer.from(p); })() });
  assert.strictEqual((await leerConLimite(res(['ab', 'cd']), L)).toString(), 'abcd');
  await assert.rejects(leerConLimite(res(['abc', 'def']), L, { max: 4 }), /demasiado grande/);
  console.log('limite-descarga: ok');
})().catch((e) => { console.error(e); process.exit(1); });
// Conectado en main.js y en las descargas de mods.
const fs = require('fs');
const path = require('path');
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
assert.match(main, /downloadLimit = clean\.downloadLimitMbps;/);
assert.match(main, /leerConLimite\(res, limitador, \{ max: 1\.5 \* 1024 \*\* 3/);
assert.match(fs.readFileSync(path.join(__dirname, '..', 'lib', 'main', 'contrasena-de-instalacion-y-mods.js'), 'utf8'), /return leerConLimite\(res, limitador, \{ max: MAX_DOWNLOAD \}\)/);
