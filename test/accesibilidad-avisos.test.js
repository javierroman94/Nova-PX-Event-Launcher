'use strict';
// Etapa 1 de mejoras: tamaño de la interfaz, alto contraste, atajos, aviso de modpacks con código dentro y log sin datos personales.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { readZip } = require('../lib/zip');
const riesgo = require('../lib/riesgo-modpack');
const priv = require('../renderer/privacidad-log');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const main = read('main.js');
const html = read('renderer/index.html');

// --- zip mínimo ---
const T = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function makeZip(files) {
  const locals = []; const cds = []; let off = 0;
  for (const [name, data] of Object.entries(files)) {
    const n = Buffer.from(name); const raw = Buffer.from(data); const def = zlib.deflateRawSync(raw);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc(raw), 14); lh.writeUInt32LE(def.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc(raw), 16); ch.writeUInt32LE(def.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, n, def); cds.push(ch, n); off += 30 + n.length + def.length;
  }
  const cd = Buffer.concat(cds); const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}

// Aviso de modpacks: un .mrpack que solo descarga de Modrinth no avisa; uno con mods o programas dentro, sí.
const limpio = riesgo.revisarZip(readZip(makeZip({ 'modrinth.index.json': '{}', 'overrides/config/a.toml': 'x=1', 'overrides/kubejs/s.js': '' })));
assert.strictEqual(limpio.total, 0, 'config y scripts de KubeJS no cuentan');
assert.strictEqual(riesgo.aviso(limpio), '');
const files = { 'modrinth.index.json': '{}', 'overrides/mods/raro.jar': 'PK', 'overrides/run.BAT': '@echo', 'overrides/x/': '' };
for (let i = 0; i < 6; i++) files[`overrides/mods/m${i}.jar`] = 'PK';
const r = riesgo.revisarZip(readZip(makeZip(files)));
assert.strictEqual(r.total, 8, 'jar y bat cuentan; las carpetas no');
const msg = riesgo.aviso(r);
assert.match(msg, /8 archivos de código/);
assert.match(msg, /• raro\.jar/, 'muestra el nombre sin la ruta del zip');
assert.match(msg, /…y 3 más\./, 'como mucho 5 nombres');
assert.match(msg, /solo si confías/);
assert.match(riesgo.aviso({ bundled: ['a/uno.exe'], total: 1 }), /1 archivo de código/);
// main.js pregunta antes de instalar, y solo para archivos (no para carpetas de otros launchers)
assert.ok(main.includes("if (p.confirmed !== true && fs.statSync(src).isFile()) {"), 'confirmación en modpacks:import');
assert.ok(/isFile\(\)\) \{\r?\n\s*\/\/[^\r\n]*\r?\n\s*if \(fs\.statSync\(src\)\.size > 1\.5 \* 1024 \*\* 3\) throw/.test(main), 'límite de tamaño antes de leer el archivo');
assert.ok(main.includes("return { needsConfirm: true, path: src, message: riesgoModpack.aviso(report), total: report.total };"));
const mpjs = read('renderer/app/04-modpacks.js');
assert.ok(mpjs.includes("if (!await askConfirm(entry.message, 'Importar igualmente', 'Cancelar'))"), 'el renderer pide confirmación');
assert.ok(mpjs.includes('window.api.modpackImport({ path: entry.path, confirmed: true })'));

// Log sin datos personales
const log = [
  'Cargando C:\\Users\\javie\\AppData\\Roaming\\.minecraft\\mods y /home/pepe/.minecraft y /Users/ana/Library',
  'Setting user: Steve_99 uuid 069a79f4-44e9-4726-a5be-fca90e38aaf5 y 069a79f444e94726a5befca90e38aaf5',
  'Conectando a 192.168.1.20:25565 y 2001:db8:85a3:0:0:8a2e:370:7334 desde 127.0.0.1, correo pepe@ejemplo.com',
  'Versión 1.21.4 con Fabric 0.16.10'
].join('\n');
const out = priv.tapar(log, { nick: 'Steve_99' });
for (const bad of ['javie', '/home/pepe', '/Users/ana', 'Steve_99', '069a79f4', '192.168.1.20', '2001:db8', 'pepe@ejemplo.com']) assert.ok(!out.includes(bad), `se ve «${bad}»`);
assert.ok(out.includes('C:\\Users\\•••\\AppData'), 'mantiene la ruta sin el usuario');
assert.ok(out.includes('127.0.0.1'), 'localhost no es un dato personal');
assert.ok(out.includes('Versión 1.21.4 con Fabric 0.16.10'), 'no toca versiones');
assert.ok(out.includes('Jugador'), 'cambia el nick');
assert.strictEqual(priv.tapar('nick: a.b', { nick: 'a.b' }), 'nick: a.b', 'un nick inválido no se usa como expresión regular');
// Usuario con espacios e IPv6 abreviadas, entre corchetes o con zona (revisión de Codex en el PR #73)
const out2 = priv.tapar('C:\\Users\\Jane Smith\\AppData y /home/ana maria/x y /Users/Bob Lee/Library\n[2001:db8::1234]:25565 fe80::12ab:cdff:fe12:3456%4 ::1 y 2001:db8:0:0:0:0:2:1');
for (const bad of ['Jane', 'Smith', 'ana maria', 'Bob Lee', '2001:db8', 'fe80', '12ab', '::1']) assert.ok(!out2.includes(bad), `se ve «${bad}» en ${out2}`);
assert.ok(out2.includes('C:\\Users\\•••\\AppData'), out2);
const horas = priv.tapar('[12:34:56] [Render thread/INFO]: Foo::bar y Clase::metodo a las 08:00:00');
assert.strictEqual(horas, '[12:34:56] [Render thread/INFO]: Foo::bar y Clase::metodo a las 08:00:00', 'horas y referencias de métodos Java quedan igual');
const consola = read('renderer/app/06-consola-ajustes.js');
assert.strictEqual((consola.match(/sinDatos\(/g) || []).length, 3, 'copiar, reporte y guardar pasan por sinDatos');
assert.ok(html.includes('<script src="privacidad-log.js"></script>'));

// Tamaño de la interfaz
assert.ok(main.includes('const UI_SCALES = [0.9, 1, 1.1, 1.25];'));
assert.ok(main.includes('uiScale: UI_SCALES.includes(Number(s.uiScale)) ? Number(s.uiScale) : 1,'), 'se valida al guardar');
assert.ok(main.includes('applyUiScale(mainWindow, clean.uiScale);'), 'se aplica al guardar');
assert.ok(main.includes('applyUiScale(mainWindow, readSettings().uiScale);'), 'se aplica al abrir');
assert.ok(main.includes('win.webContents.setZoomFactor(z)'));
for (const v of ['0.9', '1', '1.1', '1.25']) assert.ok(html.includes(`<option value="${v}">`), `opción ${v}`);
assert.ok(read('renderer/theme.js').includes("window.api.saveSettings({ uiScale: Number(e.target.value) })"));

// Atajos de teclado
const atajos = read('renderer/atajos.js');
assert.ok(html.includes('<script src="atajos.js"></script>'));
assert.ok(atajos.includes("(e.ctrlKey || e.metaKey) && e.key === '/'"), 'Ctrl+/');
assert.ok(atajos.includes("e.key === '?' && !e.ctrlKey"), '?');
assert.ok(atajos.includes('!typing(e.target)'), 'no salta mientras escribes');
assert.ok(atajos.includes("goTo('settings')"), 'Ctrl+, abre Ajustes');
assert.ok(read('renderer/topbar.js').includes("go('Atajos de teclado (?)'"), 'en el menú de Ayuda');

// Textos nuevos traducidos
for (const f of fs.readdirSync(path.join(root, 'renderer', 'lang'))) {
  const pack = JSON.parse(fs.readFileSync(path.join(root, 'renderer', 'lang', f), 'utf8'));
  for (const k of ['Alto contraste', 'Tamaño de la interfaz', 'Muy grande (125 %)', 'Atajos de teclado', 'Importar igualmente', 'Ver esta lista de atajos']) assert.ok(pack.strings[k], `${f}: sin traducir «${k}»`);
}
console.log('accesibilidad-avisos.test OK');
