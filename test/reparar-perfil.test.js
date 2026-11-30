'use strict';
// Reparar perfil y Deshacer actualización (lib/reparar-perfil.js).
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const R = require('../lib/reparar-perfil');
const sha1 = (b) => crypto.createHash('sha1').update(b).digest('hex');
const sha512 = (b) => crypto.createHash('sha512').update(b).digest('hex');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'reparar-'));
const mods = path.join(root, 'mods');
fs.mkdirSync(mods, { recursive: true });
const A = Buffer.from('mod A'), B = Buffer.from('mod B'), C = Buffer.from('mod C');
fs.writeFileSync(path.join(mods, 'a.jar'), A);
fs.writeFileSync(path.join(mods, 'b.jar'), Buffer.from('dañado'));
fs.writeFileSync(path.join(mods, 'c.jar.disabled'), C);
const files = [
  { path: 'mods/a.jar', sha512: sha512(A) }, { path: 'mods/b.jar', sha1: sha1(B) },
  { path: 'mods/c.jar', sha512: sha512(C) }, { path: 'mods/d.jar', sha1: 'x' }, { path: '../fuera.jar', sha1: 'x' }
];
const plan = R.planRepair(root, files);
assert.deepStrictEqual(plan.map((f) => [f.path, f.reason]), [['mods/b.jar', 'dañado'], ['mods/d.jar', 'falta']], 'el desactivado bien no se toca y nada fuera de la carpeta');

// .jar que no son zip
const okZip = Buffer.from('504b0506' + '00'.repeat(18), 'hex'); // zip vacío válido
fs.writeFileSync(path.join(mods, 'bueno.jar'), okZip);
assert.deepStrictEqual(R.brokenJars(mods).sort(), ['a.jar', 'b.jar', 'c.jar.disabled']);

// Minecraft entero o no
const v = path.join(root, 'versions', '1.21.1');
fs.mkdirSync(v, { recursive: true });
fs.writeFileSync(path.join(v, '1.21.1.jar'), A);
fs.writeFileSync(path.join(v, '1.21.1.json'), JSON.stringify({ downloads: { client: { sha1: sha1(A) } } }));
assert.strictEqual(R.clientJarOk(root, '1.21.1'), true);
fs.writeFileSync(path.join(v, '1.21.1.jar'), B);
assert.strictEqual(R.clientJarOk(root, '1.21.1'), false);
assert.strictEqual(R.clientJarOk(root, '9.9.9'), null);

// Respaldo y Deshacer: a.jar se actualiza a a2.jar
assert.strictEqual(R.lastBackup(root), null);
assert.throws(() => R.undoLast(root), /No hay ninguna/);
const info = R.backupBeforeUpdate(root, [{ type: 'mod', dir: mods, file: 'a.jar', newName: 'a2.jar' }, { type: 'mod', dir: mods, file: 'no-existe.jar', newName: 'x.jar' }], 1000);
assert.deepStrictEqual(info, { at: 1000, count: 1 });
fs.rmSync(path.join(mods, 'a.jar'));
fs.writeFileSync(path.join(mods, 'a2.jar'), Buffer.from('nuevo'));
assert.deepStrictEqual(R.lastBackup(root), { at: 1000, count: 1 });
assert.deepStrictEqual(R.undoLast(root), { restored: 1 });
assert.ok(fs.existsSync(path.join(mods, 'a.jar')) && !fs.existsSync(path.join(mods, 'a2.jar')));
assert.strictEqual(R.lastBackup(root), null, 'el respaldo usado se borra');
// Solo quedan los 3 últimos respaldos.
for (let i = 1; i <= 5; i++) R.backupBeforeUpdate(root, [{ type: 'mod', dir: mods, file: 'a.jar', newName: 'a.jar' }], 2000 + i);
assert.strictEqual(fs.readdirSync(path.join(root, R.BACKUP_DIR)).length, 3);
assert.strictEqual(R.lastBackup(root).at, 2005);
// Un respaldo manipulado no puede escribir fuera de la carpeta del perfil.
const d = path.join(root, R.BACKUP_DIR, '2005');
fs.writeFileSync(path.join(d, 'respaldo.json'), JSON.stringify({ at: 1, items: [{ dir: '../../fuera', file: 'a.jar', newName: '../../x' }] }));
R.undoLast(root);
assert.ok(!fs.existsSync(path.join(root, '..', 'fuera')));
fs.rmSync(root, { recursive: true, force: true });
console.log('reparar-perfil: ok');
// Huellas: hace falta al menos una y, si vienen las dos, se comprueban las dos.
{
  const X = Buffer.from('x');
  assert.strictEqual(R.hashOk(X, {}), false, 'sin huella no se acepta');
  assert.strictEqual(R.hashOk(X, { sha1: sha1(X) }), true);
  assert.strictEqual(R.hashOk(X, { sha512: sha512(X), sha1: 'mal' }), false, 'se comprueban las dos');
  assert.strictEqual(R.hashOk(X, { sha512: sha512(X), sha1: sha1(X) }), true);
  console.log('reparar-perfil (huellas): ok');
}
