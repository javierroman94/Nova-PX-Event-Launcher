'use strict';
/*
 * Modo rendimiento: qué mods de optimización conviene poner en un perfil y cuánta RAM darle.
 * Funciones puras (sin red ni disco) para poder probarlas con npm test.
 */

// Cada hueco es una lista de alternativas: se instala la primera que tenga versión compatible.
const PERF_MODS = {
  fabric: [['sodium'], ['lithium'], ['ferrite-core'], ['modernfix'], ['entityculling']],
  quilt: [['sodium'], ['lithium'], ['ferrite-core'], ['modernfix'], ['entityculling']],
  forge: [['embeddium'], ['ferrite-core'], ['modernfix'], ['entityculling']],
  neoforge: [['sodium', 'embeddium'], ['ferrite-core'], ['modernfix'], ['entityculling']]
};

const NAMES = {
  sodium: 'Sodium', embeddium: 'Embeddium', lithium: 'Lithium', 'ferrite-core': 'FerriteCore', modernfix: 'ModernFix', entityculling: 'EntityCulling'
};

// Motores de render que chocan entre sí: con uno de estos ya puesto no se añade otro.
const RENDERERS = ['sodium', 'embeddium', 'rubidium', 'magnesium', 'xenon', 'celeritas'];
const RENDER_SLOT = new Set(['sodium', 'embeddium']);

// Pistas por nombre de archivo, por si Modrinth no reconoce un .jar (mod bajado a mano).
const FILE_HINTS = {
  sodium: /sodium(?!-extra|-options|extra)/i,
  embeddium: /embeddium/i,
  rubidium: /rubidium/i,
  magnesium: /magnesium/i,
  lithium: /lithium/i,
  'ferrite-core': /ferrite-?core/i,
  modernfix: /modernfix/i,
  entityculling: /entity-?culling/i,
  optifine: /optifine|optifabric/i
};

function hasFile(fileNames, key) {
  const re = FILE_HINTS[key];
  return !!re && (fileNames || []).some((f) => re.test(String(f)));
}

/*
 * Qué instalar. installed: slugs de Modrinth ya presentes (se calcula con las huellas de los .jar).
 * -> { install: [[alternativas]], skip: [{ slug, reason }] }
 */
function planPerfMods({ loader, installed = [], fileNames = [] }) {
  const slots = PERF_MODS[String(loader || '').toLowerCase()];
  if (!slots) return { install: [], skip: [], unsupported: true };
  const have = new Set(installed.map((s) => String(s).toLowerCase()));
  const present = (slug) => have.has(slug) || hasFile(fileNames, slug);
  const optifine = hasFile(fileNames, 'optifine');
  const anyRenderer = RENDERERS.some(present);
  const install = [];
  const skip = [];
  for (const alts of slots) {
    const main = alts[0];
    if (RENDER_SLOT.has(main)) {
      if (optifine) { skip.push({ slug: main, reason: 'optifine' }); continue; }
      if (anyRenderer) { skip.push({ slug: main, reason: 'ya-esta' }); continue; }
    }
    if (alts.some(present)) { skip.push({ slug: main, reason: 'ya-esta' }); continue; }
    install.push(alts);
  }
  return { install, skip };
}

/*
 * RAM recomendada (GB) según la memoria de la PC y cuántos mods tiene el perfil.
 * Deja siempre margen para Windows y para el propio launcher.
 */
function recommendRamGb({ totalBytes, mods = 0 }) {
  const totalGb = Math.max(1, Number(totalBytes) / 1024 ** 3 || 8);
  const n = Math.max(0, Math.floor(Number(mods) || 0));
  const byMods = n === 0 ? 2 : n <= 40 ? 3 : n <= 120 ? 4 : n <= 200 ? 6 : 8;
  const cap = Math.max(2, Math.floor(Math.min(totalGb * 0.5, totalGb - 3)));
  return Math.max(2, Math.min(byMods, cap, 16));
}

const niceName = (slug) => NAMES[slug] || slug;

/*
 * Ajustes de gráficos para la primera vez que se abre un perfil Nova, según la PC.
 * gpu: 'integrada' | 'dedicada' | '' (desconocida). Devuelve 'bajo' | 'medio' | 'alto'.
 */
function graphicsLevel({ totalBytes, cpus, gpu = '' }) {
  const gb = Number(totalBytes) / 1024 ** 3 || 8;
  const n = Math.max(1, Math.floor(Number(cpus) || 4));
  if (gb < 6 || n <= 2) return 'bajo';
  if (gb < 12 || n <= 4 || gpu === 'integrada') return 'medio';
  return 'alto';
}

const GRAPHICS = {
  bajo: { renderDistance: 8, simulationDistance: 6, fancy: false, particles: 1, biomeBlendRadius: 0, entityDistanceScaling: 0.75, mipmapLevels: 2, maxFps: 120 },
  medio: { renderDistance: 12, simulationDistance: 8, fancy: true, particles: 0, biomeBlendRadius: 1, entityDistanceScaling: 1.0, mipmapLevels: 4, maxFps: 144 },
  alto: { renderDistance: 16, simulationDistance: 10, fancy: true, particles: 0, biomeBlendRadius: 2, entityDistanceScaling: 1.25, mipmapLevels: 4, maxFps: 260 }
};

function mcAtLeast(mc, want) {
  const m = /^(\d+)\.(\d+)(?:\.(\d+))?/.exec(String(mc || ''));
  if (!m) return true;
  const v = [Number(m[1]), Number(m[2]), Number(m[3] || 0)];
  for (let i = 0; i < 3; i++) if (v[i] !== want[i]) return v[i] > want[i];
  return true;
}

// Líneas de options.txt para ese nivel y esa versión de Minecraft (cada versión entiende claves algo distintas).
function optionsLines(level, mc) {
  const g = GRAPHICS[level] || GRAPHICS.medio;
  const lines = [`renderDistance:${g.renderDistance}`, `maxFps:${g.maxFps}`, `particles:${g.particles}`, `mipmapLevels:${g.mipmapLevels}`, `biomeBlendRadius:${g.biomeBlendRadius}`, 'enableVsync:false'];
  if (mcAtLeast(mc, [1, 16, 0])) { lines.push(`graphicsMode:${g.fancy ? 1 : 0}`); lines.push(`entityDistanceScaling:${g.entityDistanceScaling}`); } else lines.push(`fancyGraphics:${g.fancy}`);
  if (mcAtLeast(mc, [1, 18, 0])) lines.push(`simulationDistance:${g.simulationDistance}`);
  return lines;
}

/*
 * Modos del cliente Nova: «clasico» (construir y jugar tranquilo), «pvp» (lo máximo de FPS y un HUD para pelear) y
 * «rendimiento» (lo más ligero posible, para PC modestos: es el «Modo Rendimiento» de Nova Client 0.7.0).
 * Devuelve las líneas de options.txt y los módulos de Nova Client que se encienden.
 */
const NOVA_MODES = ['clasico', 'pvp', 'rendimiento'];
const PACK_ID = 'file/Nova-Pack.zip';

function modeOptions(mode, mc, level = 'medio') {
  if (mode !== 'pvp' && mode !== 'rendimiento') {
    // Clásico deshace lo que quitan los modos PvP y Rendimiento.
    return [...optionsLines(level, mc), 'entityShadows:true', 'bobView:true', mcAtLeast(mc, [1, 19, 0]) ? 'renderClouds:"true"' : 'renderClouds:true'];
  }
  // Rendimiento es como PvP pero con menos distancia de dibujo (6) y de simulación (5).
  const light = mode === 'rendimiento';
  const lines = [`renderDistance:${light ? 6 : 8}`, 'maxFps:260', 'particles:2', 'mipmapLevels:0', 'biomeBlendRadius:0', 'enableVsync:false', 'entityShadows:false', 'bobView:false'];
  if (mcAtLeast(mc, [1, 16, 0])) { lines.push('graphicsMode:0'); lines.push('entityDistanceScaling:0.5'); } else lines.push('fancyGraphics:false');
  if (mcAtLeast(mc, [1, 18, 0])) lines.push(`simulationDistance:${light ? 5 : 6}`);
  lines.push(mcAtLeast(mc, [1, 19, 0]) ? 'renderClouds:"false"' : 'renderClouds:false');
  return lines;
}

function modeModules(mode) {
  if (mode === 'pvp') return { mode_pvp: true, mode_classic: false, mode_perf: false, fps: true, cps: true, keystrokes: true, armor: true, zoom: true, coords: false, smooth_anim: false };
  // Rendimiento: solo los FPS en pantalla y sin animaciones extra.
  if (mode === 'rendimiento') return { mode_pvp: false, mode_classic: false, mode_perf: true, fps: true, cps: false, keystrokes: false, armor: false, zoom: true, coords: false, smooth_anim: false };
  return { mode_pvp: false, mode_classic: true, mode_perf: false, fps: true, cps: false, keystrokes: false, armor: true, zoom: true, coords: true, smooth_anim: true };
}

// Lista de paquetes de recursos con (o sin) el texture pack Nova, partiendo de la que ya tenía el jugador.
function packList(current, withNova, fallback = ['vanilla', 'fabric']) {
  let list = [];
  try { const j = JSON.parse(current); if (Array.isArray(j)) list = j.filter((x) => typeof x === 'string').slice(0, 60); } catch {}
  if (!list.length) list = fallback.slice();
  list = list.filter((x) => x !== PACK_ID);
  if (withNova) list.push(PACK_ID);
  return JSON.stringify(list);
}

// Cambia las claves dadas en el texto de options.txt y deja el resto como estaba.
function mergeOptions(text, lines) {
  const set = new Map(lines.map((l) => { const i = l.indexOf(':'); return [l.slice(0, i), l]; }));
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    if (!raw) continue;
    const k = raw.slice(0, raw.indexOf(':'));
    if (set.has(k)) { out.push(set.get(k)); set.delete(k); } else out.push(raw);
  }
  for (const l of set.values()) out.push(l);
  return out.join('\n') + '\n';
}

function optionValue(text, key) {
  for (const raw of String(text || '').split(/\r?\n/)) if (raw.startsWith(key + ':')) return raw.slice(key.length + 1);
  return null;
}

module.exports = { PERF_MODS, RENDERERS, planPerfMods, recommendRamGb, niceName, hasFile, graphicsLevel, optionsLines, GRAPHICS, NOVA_MODES, PACK_ID, modeOptions, modeModules, packList, mergeOptions, optionValue };
