'use strict';
/*
 * Reparar perfil (como «Verificar archivos» de Steam o «Reparar» de Prism y la app de Modrinth):
 *  - planRepair: con la lista del modpack (modrinth.index.json) dice qué archivos faltan o están dañados.
 *  - brokenJars: .jar de mods que no son un zip válido (descarga cortada, disco lleno…).
 *  - clientJarOk: el .jar de Minecraft coincide con su huella oficial.
 * Respaldo de actualizaciones de mods (para «Deshacer»):
 *  - backupBeforeUpdate / undoLast / lastBackup.
 * Sin red: lo que hay que descargar lo hace quien llama.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { readZip } = require('./zip');

const BACKUP_DIR = '.nova-respaldo-mods';
const KEEP = 3;

function inside(root, rel) {
  const r = path.resolve(root);
  const t = path.resolve(r, rel);
  return t === r || t.startsWith(r + path.sep) ? t : null;
}
// Al menos una huella y, si vienen las dos, las dos tienen que coincidir.
function hashOk(buf, f) {
  if (!f.sha512 && !f.sha1) return false;
  if (f.sha512 && crypto.createHash('sha512').update(buf).digest('hex') !== String(f.sha512).toLowerCase()) return false;
  if (f.sha1 && crypto.createHash('sha1').update(buf).digest('hex') !== String(f.sha1).toLowerCase()) return false;
  return true;
}

// Archivos del modpack que faltan o no coinciden. Si el jugador desactivó un mod (.disabled) y está bien, no se toca.
function planRepair(root, files) {
  const out = [];
  for (const f of Array.isArray(files) ? files : []) {
    const target = inside(root, f.path);
    if (!target) continue;
    const candidates = [target, `${target}.disabled`];
    const found = candidates.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
    if (found) {
      let ok = false;
      try { ok = hashOk(fs.readFileSync(found), f); } catch {}
      if (ok) continue;
      out.push({ ...f, target: found, reason: 'dañado' });
    } else {
      out.push({ ...f, target, reason: 'falta' });
    }
  }
  return out;
}

// .jar (o .jar.disabled) que no se pueden abrir como zip.
function brokenJars(modsDir) {
  const out = [];
  let names = [];
  try { names = fs.readdirSync(modsDir); } catch { return out; }
  for (const n of names) {
    if (!/\.jar(\.disabled)?$/i.test(n)) continue;
    const p = path.join(modsDir, n);
    try {
      if (!fs.statSync(p).isFile()) continue;
      readZip(fs.readFileSync(p));
    } catch { out.push(n); }
  }
  return out;
}

// ¿El .jar de Minecraft está entero? true, false o null (no hay datos para saberlo).
function clientJarOk(gameDir, mc) {
  try {
    const dir = path.join(gameDir, 'versions', mc);
    const json = JSON.parse(fs.readFileSync(path.join(dir, `${mc}.json`), 'utf8'));
    const want = json && json.downloads && json.downloads.client && json.downloads.client.sha1;
    const jar = path.join(dir, `${mc}.jar`);
    if (!want || !fs.existsSync(jar)) return null;
    return crypto.createHash('sha1').update(fs.readFileSync(jar)).digest('hex') === String(want).toLowerCase();
  } catch { return null; }
}

/* ---------- respaldo antes de actualizar (Deshacer) ---------- */
// items: [{ type, dir, file, newName }] — file es el archivo actual (se copia), newName el que quedará después.
function backupBeforeUpdate(root, items, now = Date.now(), meta = null) {
  const base = path.join(root, BACKUP_DIR);
  const stamp = String(now);
  const dir = path.join(base, stamp);
  const saved = [];
  for (const it of items) {
    const src = path.join(it.dir, it.file);
    if (!fs.existsSync(src)) continue;
    const rel = path.relative(root, it.dir);
    if (rel.startsWith('..') || path.isAbsolute(rel)) continue;
    const dest = path.join(dir, rel, it.file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
    saved.push({ dir: rel, file: it.file, newName: it.newName });
  }
  if (!saved.length) return null;
  fs.writeFileSync(path.join(dir, 'respaldo.json'), JSON.stringify(meta ? { at: now, items: saved, meta } : { at: now, items: saved }));
  // Solo se guardan los últimos respaldos.
  try {
    const all = fs.readdirSync(base).filter((n) => /^\d+$/.test(n)).sort((a, b) => Number(b) - Number(a));
    for (const old of all.slice(KEEP)) fs.rmSync(path.join(base, old), { recursive: true, force: true });
  } catch {}
  return { at: now, count: saved.length };
}

function lastBackupDir(root) {
  const base = path.join(root, BACKUP_DIR);
  try {
    const all = fs.readdirSync(base).filter((n) => /^\d+$/.test(n) && fs.existsSync(path.join(base, n, 'respaldo.json'))).sort((a, b) => Number(b) - Number(a));
    return all.length ? path.join(base, all[0]) : null;
  } catch { return null; }
}
function lastBackup(root) {
  const d = lastBackupDir(root);
  if (!d) return null;
  try {
    const j = JSON.parse(fs.readFileSync(path.join(d, 'respaldo.json'), 'utf8'));
    return { at: Number(j.at) || 0, count: (j.items || []).length };
  } catch { return null; }
}

// Vuelve a poner los archivos de antes de la última actualización y quita los nuevos.
function undoLast(root) {
  const d = lastBackupDir(root);
  if (!d) throw new Error('No hay ninguna actualización para deshacer.');
  const j = JSON.parse(fs.readFileSync(path.join(d, 'respaldo.json'), 'utf8'));
  let restored = 0;
  for (const it of j.items || []) {
    const folder = inside(root, String(it.dir || ''));
    const file = path.basename(String(it.file || ''));
    const newName = path.basename(String(it.newName || ''));
    if (!folder || !file) continue;
    const src = path.join(d, String(it.dir || ''), file);
    if (!inside(d, path.relative(d, src)) || !fs.existsSync(src)) continue;
    if (newName && newName !== file) {
      fs.rmSync(path.join(folder, newName), { force: true });
      fs.rmSync(path.join(folder, `${newName}.disabled`), { force: true });
    }
    fs.mkdirSync(folder, { recursive: true });
    fs.copyFileSync(src, path.join(folder, file));
    restored++;
  }
  fs.rmSync(d, { recursive: true, force: true });
  return j.meta && typeof j.meta === 'object' ? { restored, meta: j.meta } : { restored };
}

module.exports = { hashOk, planRepair, brokenJars, clientJarOk, backupBeforeUpdate, lastBackup, undoLast, BACKUP_DIR };
