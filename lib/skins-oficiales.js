'use strict';
// Skins por defecto de Mojang (Steve, Alex, Ari, Efe, Kai, Makena, Noor, Sunny y Zuri), leídas del .jar del juego que
// ya tiene instalado el jugador. No se copian al repositorio ni se redistribuyen: solo se leen en este equipo.
const fs = require('fs');
const path = require('path');
const { readZip } = require('./zip');

const NAMES = ['steve', 'alex', 'ari', 'efe', 'kai', 'makena', 'noor', 'sunny', 'zuri'];
const MAX_PNG = 64 * 1024;
const MAX_JAR = 200 * 1024 * 1024;
const MAX_JARS = 8;

// Solo un PNG de 64x64 (o 64x32 antiguo): firma y cabecera IHDR.
function pngSize(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24 || buf.length > MAX_PNG) return null;
  if (buf.readUInt32BE(0) !== 0x89504e47 || buf.readUInt32BE(4) !== 0x0d0a1a0a || buf.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
function okSkin(buf) {
  const s = pngSize(buf);
  return !!s && s.width === 64 && (s.height === 64 || s.height === 32);
}

// Rutas dentro del .jar: las nuevas (1.19.3+) tienen las 9 en wide/ y slim/; las antiguas solo steve.png y alex.png.
function entriesFor(zip) {
  const out = [];
  for (const name of NAMES) {
    for (const model of ['wide', 'slim']) {
      const p = `assets/minecraft/textures/entity/player/${model}/${name}.png`;
      if (zip.has(p)) out.push({ name, slim: model === 'slim', path: p });
    }
  }
  if (!out.length) {
    if (zip.has('assets/minecraft/textures/entity/steve.png')) out.push({ name: 'steve', slim: false, path: 'assets/minecraft/textures/entity/steve.png' });
    if (zip.has('assets/minecraft/textures/entity/alex.png')) out.push({ name: 'alex', slim: true, path: 'assets/minecraft/textures/entity/alex.png' });
  }
  return out;
}

// Los .jar de cliente de versions/<id>/<id>.jar, del más nuevo al más viejo por fecha del archivo.
function clientJars(gameDir) {
  const dir = path.join(gameDir, 'versions');
  let ids = [];
  try { ids = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return []; }
  const jars = [];
  for (const id of ids) {
    if (!/^[\w.+-]{1,80}$/.test(id)) continue;
    const jar = path.join(dir, id, `${id}.jar`);
    try {
      const st = fs.lstatSync(jar);
      if (st.isFile() && st.size > 0 && st.size <= MAX_JAR) jars.push({ jar, mtime: st.mtimeMs });
    } catch {}
  }
  return jars.sort((a, b) => b.mtime - a.mtime).slice(0, MAX_JARS).map((j) => j.jar);
}

function label(name) { return name.charAt(0).toUpperCase() + name.slice(1); }

// Devuelve [{ id, name, slim, buf }] del .jar más nuevo que las tenga, o [] si no hay juego instalado.
function readOfficialSkins(gameDir, readFile = fs.readFileSync) {
  for (const jar of clientJars(gameDir)) {
    let zip;
    try { zip = readZip(readFile(jar)); } catch { continue; }
    const list = [];
    for (const e of entriesFor(zip)) {
      if ((zip.size(e.path) || 0) > MAX_PNG) continue;
      let buf;
      try { buf = zip.read(e.path); } catch { continue; }
      if (!okSkin(buf)) continue;
      list.push({ id: `${e.name}-${e.slim ? 'slim' : 'wide'}`, name: label(e.name), slim: e.slim, buf });
    }
    if (list.length) return { version: path.basename(jar, '.jar'), skins: list };
  }
  return { version: null, skins: [] };
}

module.exports = { readOfficialSkins, okSkin, entriesFor, clientJars, NAMES };
