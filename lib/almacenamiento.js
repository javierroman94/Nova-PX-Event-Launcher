'use strict';
/*
 * Liberar espacio (idea de OneClient): encuentra lo que ocupa disco y ya no se usa, y lo borra solo si el
 * jugador lo confirma. Nunca toca un perfil o evento en uso, ni tus mundos de perfiles que sigues teniendo.
 *  - cache-eventos: mods cifrados guardados de eventos que ya no son el actual (se vuelven a bajar si hace falta).
 *  - registros: logs viejos (más de 14 días) y reportes de cierre de más de 30 días de todas las instancias.
 *  - huerfanas: carpetas de perfiles que borraste y de eventos pasados (pueden tener mundos: se listan por nombre).
 */
const fs = require('fs');
const path = require('path');

const DIA = 86400000;

async function size(p, budget = { n: 80000 }) {
  let st;
  try { st = await fs.promises.lstat(p); } catch { return 0; }
  if (st.isSymbolicLink()) return 0;
  if (!st.isDirectory()) return st.size;
  let total = 0;
  let entries = [];
  try { entries = await fs.promises.readdir(p); } catch { return 0; }
  for (const n of entries) {
    if (budget.n-- <= 0) break;
    total += await size(path.join(p, n), budget);
  }
  return total;
}
async function lsDirs(dir) {
  try { return (await fs.promises.readdir(dir, { withFileTypes: true })).filter((e) => e.isDirectory() && !e.isSymbolicLink()).map((e) => e.name); } catch { return []; }
}

// Lista de lo que se puede borrar. ctx: { gameDir, userData, keepInstances: Set de ids en uso, now }
async function analizar({ gameDir, userData, keepInstances, now = Date.now() }) {
  const keep = keepInstances instanceof Set ? keepInstances : new Set(keepInstances || []);
  const out = [];
  // 1. Caché de eventos que ya no son el actual.
  const cacheRoot = path.join(userData, 'pack-cache');
  const cache = [];
  for (const n of await lsDirs(cacheRoot)) if (!keep.has(n)) cache.push({ name: n, path: path.join(cacheRoot, n), bytes: await size(path.join(cacheRoot, n)) });
  out.push({ key: 'cache-eventos', label: 'Mods guardados de eventos pasados', detail: 'Se vuelven a bajar solos si ese evento regresa.', items: cache, safe: true });
  // 2. Registros y reportes de cierre viejos.
  const logs = [];
  const instRoot = path.join(gameDir, 'instancias');
  for (const inst of await lsDirs(instRoot)) {
    for (const [sub, dias] of [['logs', 14], ['crash-reports', 30]]) {
      const dir = path.join(instRoot, inst, sub);
      let files = [];
      try { files = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { continue; }
      for (const f of files) {
        if (!f.isFile() || f.name === 'latest.log' || f.name === 'debug.log') continue;
        const p = path.join(dir, f.name);
        try { const st = await fs.promises.stat(p); if (now - st.mtimeMs > dias * DIA) logs.push({ name: `${inst}/${sub}/${f.name}`, path: p, bytes: st.size }); } catch {}
      }
    }
  }
  out.push({ key: 'registros', label: 'Registros y reportes de cierre viejos', detail: 'Logs de más de 14 días y reportes de más de 30.', items: logs, safe: true });
  // 3. Carpetas de perfiles borrados y eventos pasados.
  const orphan = [];
  for (const inst of await lsDirs(instRoot)) {
    if (keep.has(inst)) continue;
    const p = path.join(instRoot, inst);
    const worlds = (await lsDirs(path.join(p, 'saves'))).length;
    orphan.push({ name: inst, path: p, bytes: await size(p), worlds });
  }
  out.push({ key: 'huerfanas', label: 'Perfiles borrados y eventos pasados', detail: 'Carpetas que ya no usa ningún perfil. Pueden tener mundos guardados.', items: orphan, safe: false });
  for (const g of out) g.bytes = g.items.reduce((a, b) => a + b.bytes, 0);
  return out;
}

// Borra lo elegido. Solo rutas que salieron de analizar() y que siguen dentro de su carpeta permitida.
async function limpiar(grupo, nombres, { gameDir, userData, keepInstances }) {
  const lista = await analizar({ gameDir, userData, keepInstances });
  const g = lista.find((x) => x.key === grupo);
  if (!g) throw new Error('No sé qué limpiar.');
  const quiero = nombres ? new Set(nombres) : null;
  const bases = [path.resolve(userData, 'pack-cache'), path.resolve(gameDir, 'instancias')];
  let bytes = 0;
  let n = 0;
  for (const it of g.items) {
    if (quiero && !quiero.has(it.name)) continue;
    const r = path.resolve(it.path);
    if (!bases.some((b) => r.startsWith(b + path.sep))) continue;
    try { await fs.promises.rm(r, { recursive: true, force: true }); bytes += it.bytes; n++; } catch {}
  }
  return { borrados: n, bytes };
}

module.exports = { analizar, limpiar, size };
