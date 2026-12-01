'use strict';
// Liberar espacio (lib/almacenamiento.js): solo lo que no está en uso.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const A = require('../lib/almacenamiento');
(async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'espacio-'));
  const gameDir = path.join(base, 'juego');
  const userData = path.join(base, 'datos');
  const w = (p, n = 1000, age = 0) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.alloc(n)); if (age) { const t = (Date.now() - age * 86400000) / 1000; fs.utimesSync(p, t, t); } };
  w(path.join(userData, 'pack-cache', 'evento-viejo', 'a.px'), 5000);
  w(path.join(userData, 'pack-cache', 'evento-actual', 'b.px'), 7000);
  w(path.join(gameDir, 'instancias', 'mi-perfil', 'logs', '2026-10-01-1.log.gz'), 300, 40);
  w(path.join(gameDir, 'instancias', 'mi-perfil', 'logs', 'latest.log'), 300, 40);
  w(path.join(gameDir, 'instancias', 'mi-perfil', 'logs', 'hoy.log.gz'), 300, 1);
  w(path.join(gameDir, 'instancias', 'mi-perfil', 'crash-reports', 'viejo.txt'), 200, 45);
  w(path.join(gameDir, 'instancias', 'borrado', 'saves', 'Mundo', 'level.dat'), 900);
  w(path.join(gameDir, 'instancias', 'evento-actual', 'options.txt'), 10);
  const ctx = { gameDir, userData, keepInstances: new Set(['mi-perfil', 'evento-actual']) };
  const g = Object.fromEntries((await A.analizar(ctx)).map((x) => [x.key, x]));
  assert.deepStrictEqual(g['cache-eventos'].items.map((i) => i.name), ['evento-viejo'], 'la caché del evento actual no se toca');
  assert.deepStrictEqual(g.registros.items.map((i) => i.name).sort(), ['mi-perfil/crash-reports/viejo.txt', 'mi-perfil/logs/2026-10-01-1.log.gz'], 'ni latest.log ni lo reciente');
  assert.deepStrictEqual(g.huerfanas.items.map((i) => [i.name, i.worlds]), [['borrado', 1]], 'los perfiles en uso no aparecen y se cuentan los mundos');
  assert.strictEqual(g.huerfanas.safe, false);
  // Borrar
  assert.strictEqual((await A.limpiar('cache-eventos', null, ctx)).borrados, 1);
  assert.ok(!fs.existsSync(path.join(userData, 'pack-cache', 'evento-viejo')));
  assert.ok(fs.existsSync(path.join(userData, 'pack-cache', 'evento-actual')));
  assert.strictEqual((await A.limpiar('huerfanas', ['otro'], ctx)).borrados, 0, 'solo las elegidas');
  assert.strictEqual((await A.limpiar('huerfanas', ['borrado'], ctx)).borrados, 1);
  assert.ok(fs.existsSync(path.join(gameDir, 'instancias', 'mi-perfil')));
  await assert.rejects(A.limpiar('todo', null, ctx), /No sé qué limpiar/);
  fs.rmSync(base, { recursive: true, force: true });
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  assert.match(main, /if \(k === 'huerfanas' && !list\) throw new Error\('Elige qué carpetas borrar\.'\);/);
  console.log('almacenamiento: ok');
})().catch((e) => { console.error(e); process.exit(1); });
