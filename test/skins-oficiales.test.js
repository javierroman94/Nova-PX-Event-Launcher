'use strict';
// Skins oficiales de Mojang: se leen del .jar del juego instalado, solo PNG de 64x64 y sin salirse de versions/.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { readOfficialSkins, okSkin } = require('../lib/skins-oficiales');

function png(w, h) {
  const b = Buffer.alloc(40);
  b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(0x0d0a1a0a, 4); b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20);
  return b;
}
// Zip mínimo con entradas guardadas sin comprimir.
function zip(files) {
  const locals = []; const central = []; let off = 0;
  for (const [name, data] of Object.entries(files)) {
    const n = Buffer.from(name); const crc = zlib.crc32 ? zlib.crc32(data) : 0;
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt32LE(crc >>> 0, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt32LE(crc >>> 0, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, n, data); central.push(ch, n); off += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}

assert.ok(okSkin(png(64, 64)));
assert.ok(okSkin(png(64, 32)));
assert.ok(!okSkin(png(128, 128)), 'solo 64x64 o 64x32');
assert.ok(!okSkin(Buffer.from('no es png')));

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-skins-'));
try {
  assert.deepStrictEqual(readOfficialSkins(root).skins, [], 'sin juego instalado no hay nada');
  const v = path.join(root, 'versions', '1.21.4');
  fs.mkdirSync(v, { recursive: true });
  const P = 'assets/minecraft/textures/entity/player/';
  fs.writeFileSync(path.join(v, '1.21.4.jar'), zip({
    [`${P}wide/steve.png`]: png(64, 64),
    [`${P}slim/alex.png`]: png(64, 64),
    [`${P}wide/zuri.png`]: png(128, 128), // tamaño raro: se descarta
    'assets/minecraft/textures/entity/player/wide/otro.png': png(64, 64) // no es de las oficiales
  }));
  const r = readOfficialSkins(root);
  assert.strictEqual(r.version, '1.21.4');
  assert.deepStrictEqual(r.skins.map((s) => s.id).sort(), ['alex-slim', 'steve-wide']);
  assert.strictEqual(r.skins.find((s) => s.id === 'alex-slim').slim, true);

  // Versión antigua: solo steve.png y alex.png fuera de player/.
  const root2 = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-skins-'));
  const v2 = path.join(root2, 'versions', '1.8.9');
  fs.mkdirSync(v2, { recursive: true });
  fs.writeFileSync(path.join(v2, '1.8.9.jar'), zip({ 'assets/minecraft/textures/entity/steve.png': png(64, 32), 'assets/minecraft/textures/entity/alex.png': png(64, 64) }));
  assert.deepStrictEqual(readOfficialSkins(root2).skins.map((s) => s.id).sort(), ['alex-slim', 'steve-wide']);
  fs.rmSync(root2, { recursive: true, force: true });

  // Una carpeta con nombre raro no se lee.
  fs.mkdirSync(path.join(root, 'versions', 'a b$'), { recursive: true });
  assert.strictEqual(readOfficialSkins(root).version, '1.21.4');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}

// El canal valida el id y nunca recibe rutas del renderer.
const skins = fs.readFileSync(path.join(__dirname, '..', 'lib', 'main', 'ipc-skins.js'), 'utf8');
assert.match(skins, /\/\^\[a-z\]\{3,8\}-\(wide\|slim\)\$\/\.test\(id\)/);
assert.match(skins, /ipcMain\.handle\('skins:official:list'/);
// Las skins de Mojang no se copian al repositorio.
const imgs = fs.readdirSync(path.join(__dirname, '..', 'renderer', 'images'));
assert.ok(!imgs.some((f) => /^(steve|alex|ari|efe|kai|makena|noor|sunny|zuri)\.png$/i.test(f)));
console.log('skins-oficiales: ok');
