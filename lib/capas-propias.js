'use strict';
/*
 * Capas propias del administrador (data/capas.json). Cada capa es un dibujo de 10x16 píxeles (la cara de
 * afuera de la capa de Minecraft) guardado como 160 colores «rrggbb» seguidos, y quién la puede usar:
 *  - «todos»: cualquiera la ve en su armario,
 *  - «lista»: solo los nicks de la lista,
 *  - «bloqueada»: nadie (queda guardada para usarla después).
 * El Worker vuelve a comprobar el acceso cuando alguien se la pone (worker/index.mjs, capaPermitida).
 */
const W = 10;
const H = 16;
const PIX_LEN = W * H * 6;
const ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
const NICK = /^[A-Za-z0-9_]{3,16}$/;
const ACCESOS = ['todos', 'lista', 'bloqueada'];
const MAX_CAPAS = 60;
const MAX_NICKS = 300;

function limpiarPix(p) {
  const s = String(p || '').toLowerCase();
  return s.length === PIX_LEN && /^[0-9a-f]+$/.test(s) ? s : null;
}

function limpiarNombre(n) {
  return String(n || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
}

// Lista limpia para guardar en data/capas.json (descarta lo que no cumple el formato).
function sanitize(data) {
  const list = Array.isArray(data) ? data : Array.isArray(data && data.capas) ? data.capas : [];
  const seen = new Set();
  const capas = [];
  for (const c of list) {
    if (capas.length >= MAX_CAPAS) break;
    if (!c || typeof c !== 'object') continue;
    const id = String(c.id || '').toLowerCase();
    const pix = limpiarPix(c.pix);
    if (!ID.test(id) || seen.has(id) || !pix) continue;
    const acceso = ACCESOS.includes(c.acceso) ? c.acceso : 'bloqueada';
    const nicks = [...new Map((Array.isArray(c.nicks) ? c.nicks : []).map(String).map((n) => n.trim())
      .filter((n) => NICK.test(n)).map((n) => [n.toLowerCase(), n])).values()].slice(0, MAX_NICKS);
    seen.add(id);
    capas.push({ id, nombre: limpiarNombre(c.nombre) || id, pix, acceso, nicks });
  }
  return { capas };
}

function permitida(capa, nick) {
  if (!capa) return false;
  if (capa.acceso === 'todos') return true;
  const n = String(nick || '').toLowerCase();
  return capa.acceso === 'lista' && (capa.nicks || []).some((x) => String(x).toLowerCase() === n);
}

module.exports = { W, H, PIX_LEN, ACCESOS, MAX_CAPAS, sanitize, permitida };
