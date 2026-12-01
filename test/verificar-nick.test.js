'use strict';
// «Verificar mi nick» dice por qué falló (red con Mojang, sesión caducada, servidor de Nova...) en vez de un mensaje único
// que mandaba a iniciar sesión otra vez aunque el problema fuera la conexión.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const leer = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const ipc = leer('lib', 'main', 'ipc-amigos.js');
const verif = ipc.slice(ipc.indexOf('async function verifyNick()'), ipc.indexOf('// Llamada al Worker'));
assert.ok(!/return false;/.test(verif), 'verifyNick no devuelve false sin decir el motivo');
assert.match(verif, /sessionserver\.mojang\.com\)\. Revisa tu conexi/, 'avisa de que no llegó a Mojang');
assert.match(ipc, /ipcMain\.handle\('friends:verify', async \(\) => \{ const ok = await verifyNick\(\); return \{ ok, reason:/, 'el canal devuelve ok y el motivo');
const ui = leer('renderer', 'app', '11-amigos.js');
assert.match(ui, /\(r && r\.reason\)/, 'la pantalla muestra el motivo');
assert.ok(!/Mojang no lo confirmó\. Vuelve a iniciar sesión/.test(ui), 'ya no hay un mensaje único para todos los fallos');
console.log('verificar-nick: ok');
