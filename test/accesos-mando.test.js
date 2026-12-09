'use strict';
// Accesos directos de instancias (--jugar=<id>) y manejo con mando.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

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

// Mando: elegir el vecino más cercano en cada dirección.
const ctx = { window: {}, document: { addEventListener() {}, documentElement: { classList: { add() {}, remove() {} } } }, navigator: {}, performance, requestAnimationFrame: () => 1, innerWidth: 1000, innerHeight: 800 };
ctx.window.addEventListener = () => {};
vm.createContext(ctx);
vm.runInContext(read('renderer/mando.js').replace(/window\.addEventListener/g, 'window.addEventListener'), ctx);
const { nearest } = ctx.window.NovaMando;
const box = (id, x, y, w = 80, h = 30) => ({ id, getBoundingClientRect: () => ({ left: x, top: y, width: w, height: h }) });
const a = box('a', 100, 100), right = box('right', 300, 105), down = box('down', 110, 200), far = box('far', 300, 400), left = box('left', 0, 100);
const list = [a, right, down, far, left];
assert.strictEqual(nearest(a, 1, 0, list).id, 'right');
assert.strictEqual(nearest(a, 0, 1, list).id, 'down');
assert.strictEqual(nearest(a, -1, 0, list).id, 'left');
assert.strictEqual(nearest(a, 0, -1, list), null, 'arriba no hay nada');
assert.strictEqual(nearest(down, 1, 0, list).id, 'right', 'prefiere lo alineado');
const mando = read('renderer/mando.js');
assert.ok(mando.includes("if (!document.hidden && document.hasFocus())"), 'solo con la ventana a la vista');
assert.ok(mando.includes("document.querySelectorAll('dialog[open]')"), 'el foco no sale de una ventana abierta');
assert.ok(mando.includes("if (d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close();"), 'B pasa por cancel');
assert.ok(!mando.includes('r.top < innerHeight'), 'incluye lo que está fuera de la vista');
assert.ok(read('renderer/index.html').includes('<script src="mando.js"></script>'));
console.log('accesos-mando.test OK');
