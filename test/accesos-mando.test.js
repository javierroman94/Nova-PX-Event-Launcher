'use strict';
// Accesos directos de instancias (--jugar=<id>).
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
const main = read('main.js');
const instancias = read('lib/main/ipc-instancias.js');

// El argumento solo acepta ids de instancia; nada de rutas ni opciones extra.
const re = /const PLAY_ARG = (\/.*\/i);/.exec(main);
assert.ok(re, 'PLAY_ARG en main.js');
const PLAY_ARG = eval(re[1]);
for (const ok of ['--jugar=mp-mi-modpack', '--jugar=nova-1.21.1', '--jugar=a']) assert.ok(PLAY_ARG.test(ok), ok);
for (const bad of ['--jugar=', '--jugar=../x', '--jugar=a b', '--jugar=a;calc', '--jugar=-x', `--jugar=${'a'.repeat(61)}`, '--jugarx=a', 'jugar=a']) assert.ok(!PLAY_ARG.test(bad), bad);
assert.ok(main.includes('const play = playFromArgv(argv);\n    if (play) openPlay(play);'), 'segunda instancia');
assert.ok(main.includes("if (pendingPlay) { send('shortcut:play', { id: pendingPlay }); pendingPlay = null; }"), 'al cargar la ventana');
assert.ok(instancias.includes("ipcMain.handle('shortcut:create', (_e, id) => {\n    const { entry } = packRoot(id);"), 'solo instancias instaladas');
assert.ok(instancias.includes("replace(/[\\\\/:*?\"<>|\\u0000-\\u001f]/g, ' ')"), 'nombre de archivo sin caracteres prohibidos');
assert.ok(instancias.includes("shell.writeShortcutLink(file, 'create',"), 'acceso directo de Windows');
const mp = read('renderer/app/04-modpacks.js');
assert.ok(mp.includes('const p = (mp.installed || []).find((x) => x.id === id);'), 'la interfaz vuelve a comprobar el id');
assert.ok(mp.includes("label: 'Acceso directo en el escritorio'"));

console.log('accesos-mando.test OK');
