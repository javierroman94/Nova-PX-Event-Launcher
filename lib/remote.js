'use strict';
/*
 * Configuración remota del launcher (data/launcher.json): lo que el administrador cambia desde el panel
 * y los jugadores reciben sin reinstalar. Todo se limpia al leer Y al guardar: nunca se confía en el archivo.
 */
const str = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const url = (u) => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || '')) ? String(u).slice(0, 300) : '');
const hex = (c) => (/^#[0-9a-fA-F]{6}$/.test(String(c || '')) ? String(c).toLowerCase() : '');
const annImage = (v) => (/^images\/[A-Za-z0-9._-]{1,90}\.(png|jpg|jpeg|webp|gif)$/i.test(String(v || '')) ? String(v) : url(v));
const bool = (v, d) => (v === undefined || v === null ? d : v === true || v === 'true');
const pick = (v, list, d) => (list.includes(v) ? v : d);

const THEMES = require('./themes').ALL;
const SEASONS = ['auto', 'off', 'halloween', 'navidad', 'anio', 'sanvalentin', 'carnaval', 'madres', 'ecuador'];
const LEVELS = ['info', 'warn', 'danger'];

// Servidores recomendados (como la lista de Feather o Lunar): [{ name, address, description, mc }], hasta 12.
// La dirección es pública a propósito (son servidores abiertos); la IP del servidor del evento nunca va aquí.
function sanitizeServers(list) {
  const { parseAddress } = require('./servers');
  const seen = new Set();
  const out = [];
  for (const x of (Array.isArray(list) ? list : []).slice(0, 24)) {
    if (!x || typeof x !== 'object') continue;
    const name = str(x.name, 40);
    const a = parseAddress(str(x.address, 260));
    if (!name || !a || require('./red-privada').esPrivada(a.host)) continue;
    const address = a.port === 25565 ? a.host : `${a.host}:${a.port}`;
    if (seen.has(address)) continue;
    seen.add(address);
    const mc = str(x.mc, 20);
    out.push({ name, address, description: str(x.description, 120), ...(/^\d+\.\d+(\.\d+)?$/.test(mc) ? { mc } : {}) });
    if (out.length >= 12) break;
  }
  return out;
}

// Secciones que el administrador puede ocultar a todos los jugadores (Ajustes → panel → Configuración).
// Inicio, Ajustes y Admin nunca se ocultan: así siempre se puede volver a mostrar todo.
const HIDEABLE_SECTIONS = ['modpacks', 'event', 'friends', 'skins', 'versions', 'shots', 'stats', 'console', 'whatsnew', 'pexy'];
// Pexy queda oculto mientras la configuración publicada no diga otra cosa.
const DEFAULT_HIDDEN = ['pexy'];
function hiddenSections(v) {
  if (!Array.isArray(v)) return [];
  return HIDEABLE_SECTIONS.filter((k) => v.includes(k));
}
// Solo el dueño cambia las secciones visibles. Para otro rol: si «clean» trae otras secciones que las publicadas,
// al guardar se rechaza y al restaurar una versión vieja («keep») se conservan las publicadas.
function hideForRole(isOwner, publishedHide, clean, { keep = false } = {}) {
  if (isOwner) return clean;
  const current = hiddenSections(publishedHide);
  if (JSON.stringify(current) === JSON.stringify(clean.features.hide)) return clean;
  if (keep) return { ...clean, features: { ...clean.features, hide: current } };
  throw new Error('Solo el dueño puede cambiar las secciones visibles del launcher.');
}
function sanitize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const o = (k) => (r[k] && typeof r[k] === 'object' ? r[k] : {});
  const ram = Math.round(Number(o('defaults').ramGb));
  const ver = str(r.minVersion, 20);
  return {
    version: 1,
    brand: { name: str(o('brand').name, 40), subtitle: str(o('brand').subtitle, 60) },
    theme: { preset: pick(o('theme').preset, THEMES, ''), accent: hex(o('theme').accent), season: pick(o('theme').season, SEASONS, '') },
    welcome: { title: str(o('welcome').title, 80), text: str(o('welcome').text, 300) },
    announcement: { enabled: bool(o('announcement').enabled, false), level: pick(o('announcement').level, LEVELS, 'info'), text: str(o('announcement').text, 240), url: url(o('announcement').url), urlLabel: str(o('announcement').urlLabel, 30), image: annImage(o('announcement').image) },
    maintenance: { enabled: bool(o('maintenance').enabled, false), text: str(o('maintenance').text, 240) },
    minVersion: /^\d+\.\d+\.\d+$/.test(ver) ? ver : '',
    links: { discord: url(o('links').discord), x: url(o('links').x), youtube: url(o('links').youtube), web: url(o('links').web) },
    defaults: { ramGb: ram >= 1 && ram <= 32 ? ram : 0 },
    servers: sanitizeServers(r.servers),
    features: { nonPremium: bool(o('features').nonPremium, true), usageCounter: bool(o('features').usageCounter, true), importPacks: bool(o('features').importPacks, true), publicServers: bool(o('features').publicServers, false), hide: o('features').hide === undefined ? DEFAULT_HIDDEN.slice() : hiddenSections(o('features').hide) }
  };
}

const parts = (v) => String(v).split('.').map((n) => parseInt(n, 10) || 0);
function versionLt(a, b) {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < 3; i++) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  }
  return false;
}

// Motivo por el que no se puede jugar ('' si se puede). Los administradores pueden probar durante un mantenimiento.
function blockReason(cfg, appVersion, { admin = false } = {}) {
  if (cfg.minVersion && versionLt(appVersion, cfg.minVersion)) {
    return `Esta versión del launcher (${appVersion}) ya no se puede usar para jugar. Actualiza a la ${cfg.minVersion} o superior en Ajustes → Actualizaciones.`;
  }
  if (cfg.maintenance.enabled && !admin) return cfg.maintenance.text || 'El launcher está en mantenimiento. Vuelve en unos minutos.';
  return '';
}

// Lista de modpacks recomendados (data/recommended.json).
function sanitizeRecommended(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : [])
    .map((x) => ({ provider: 'modrinth', id: str(x && x.id, 64).toLowerCase(), note: str(x && x.note, 160) }))
    .filter((x) => /^[a-z0-9][a-z0-9!@$()`.+,_"'~-]{1,63}$/.test(x.id) && !seen.has(x.id) && seen.add(x.id))
    .slice(0, 24);
}

module.exports = { sanitize, sanitizeServers, sanitizeRecommended, versionLt, blockReason, THEMES, SEASONS, LEVELS, HIDEABLE_SECTIONS, hideForRole };
