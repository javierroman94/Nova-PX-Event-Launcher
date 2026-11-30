'use strict';
// Servidores recomendados (data/launcher.json): solo públicos, sin duplicados, y el ping solo a los de la lista.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const remote = require('../lib/remote');
const out = remote.sanitizeServers([
  { name: 'Hypixel', address: 'mc.hypixel.net', description: 'Minijuegos', mc: '1.21.1' },
  { name: 'Otra vez', address: 'MC.HYPIXEL.NET:25565' },
  { name: 'Local', address: '127.0.0.1' }, { name: 'Casa', address: '192.168.1.20' }, { name: 'Red', address: 'pc.local' },
  { name: 'Raro', address: 'no vale' }, { name: '', address: 'sin.nombre.net' },
  { name: 'Puerto', address: 'play.ejemplo.net:25570', mc: 'malo' }
]);
assert.deepStrictEqual(out, [
  { name: 'Hypixel', address: 'mc.hypixel.net', description: 'Minijuegos', mc: '1.21.1' },
  { name: 'Puerto', address: 'play.ejemplo.net:25570', description: '' }
]);
assert.strictEqual(remote.sanitizeServers(Array.from({ length: 30 }, (_, i) => ({ name: `S${i}`, address: `s${i}.ejemplo.net` }))).length, 12);
assert.deepStrictEqual(remote.sanitize({}).servers, []);
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
assert.match(main, /ipcMain\.handle\('reco-servers:ping', async \(_e, i\) => \{\r?\n\s+const x = \(remoteCfg\.servers \|\| \[\]\)\[Number\.isInteger\(i\) \? i : -1\];/);
// Ningún canal IPC se registra dos veces (Electron falla al arrancar si pasa).
const all = [main, ...fs.readdirSync(path.join(__dirname, '..', 'lib', 'main')).map((f) => fs.readFileSync(path.join(__dirname, '..', 'lib', 'main', f), 'utf8'))].join('\n');
const chans = [...all.matchAll(/ipcMain\.handle\('([^']+)'/g)].map((m) => m[1]);
const dup = chans.filter((c, i) => chans.indexOf(c) !== i);
assert.deepStrictEqual(dup, [], `canales repetidos: ${dup.join(', ')}`);
console.log('servidores-recomendados: ok');
// Redes privadas, locales y reservadas (IPv4 e IPv6).
const { esPrivada } = require('../lib/red-privada');
for (const h of ['172.16.0.1', '172.31.255.255', '[::1]', '::1', 'fe80::1', 'fd00::5', '::ffff:192.168.0.2', '169.254.1.1', '100.64.0.1', '0.0.0.0', '224.0.0.1', 'localhost', 'router.lan', 'nas.home', 'impresora']) {
  assert.strictEqual(esPrivada(h), true, h);
}
for (const h of ['mc.hypixel.net', '8.8.8.8', '172.32.0.1', '2001:4860::8888']) assert.strictEqual(esPrivada(h), false, h);
assert.deepStrictEqual(remote.sanitizeServers([{ name: 'A', address: '172.16.0.1' }, { name: 'B', address: '[::1]:25565' }]), []);
assert.match(main, /ips\.some\(\(r\) => redPrivada\.esPrivada\(r\.address\)\)/);
console.log('servidores-recomendados (redes privadas): ok');
