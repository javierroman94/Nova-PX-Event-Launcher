'use strict';
/*
 * Precarga del evento (como la «precarga» de Epic o Battle.net): baja antes de que empiece todo lo que el juego
 * necesita (Java, Minecraft, el loader, librerías, recursos y mods), así el día del evento se entra al instante.
 *
 * Para Minecraft se usa el mismo cliente de minecraft-launcher-core que al jugar, pero sin abrir el juego:
 * baja la versión, las librerías, los nativos, el .jar y los recursos, y se detiene justo antes de lanzarlo.
 * No usa la cuenta del jugador: los argumentos se arman con un usuario de prueba y nunca se escriben en ningún sitio.
 */
const fs = require('fs');
const path = require('path');

const MARCA = '.precarga.json';
const VENTANA_HORAS = 72; // la precarga automática empieza 3 días antes

// Usuario de prueba: MCLC lo necesita para armar los argumentos, pero el juego nunca se abre.
const AUTH_PRUEBA = Object.freeze({
  access_token: '0', client_token: '0', uuid: '00000000000000000000000000000000',
  name: 'Precarga', user_properties: '{}', meta: { type: 'mojang' }
});

// Cliente que hace todo lo de launch() menos abrir Minecraft.
function clientePrecarga(Core) {
  return class extends Core {
    startMinecraft() {
      this.preparado = true;
      return null;
    }
  };
}

// Baja todo lo de Minecraft. `options` son las mismas de launch() (root, version, overrides, javaPath, forge…).
async function precargarMinecraft(Core, options, { onProgress, onDebug } = {}) {
  const Client = clientePrecarga(Core);
  const c = new Client();
  let ultimo = '';
  c.on('debug', (m) => {
    const t = String(m);
    // Los argumentos completos no se guardan nunca (aunque aquí no lleven datos reales de la cuenta).
    if (/Launching with arguments/i.test(t)) return;
    ultimo = t;
    if (onDebug) onDebug(t);
  });
  if (onProgress) c.on('progress', (e) => onProgress(e));
  await c.launch({ ...options, authorization: AUTH_PRUEBA });
  if (!c.preparado) {
    const m = /due to:? (.+?)(, closing|$)/i.exec(ultimo);
    throw new Error(m ? `No se pudo precargar Minecraft: ${m[1]}` : 'No se pudo precargar Minecraft.');
  }
  return true;
}

// Qué identifica a «este» evento ya precargado: si cambian los mods, la versión o el loader, hay que volver a precargar.
function claveEvento(manifest) {
  const m = manifest || {};
  const ev = m.event || {};
  const loader = m.loader || {};
  const mods = m.protected ? `p:${m.protected.rev || ''}` : `m:${(m.mods || []).map((x) => x && (x.sha256 || x.sha1 || x.url)).join(',')}`;
  return [ev.id || '', m.minecraftVersion || '', loader.type || 'vanilla', loader.version || '', mods].join('|');
}

function leerMarca(dir) {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(dir, MARCA), 'utf8'));
    return d && typeof d.clave === 'string' ? d : null;
  } catch { return null; }
}

function escribirMarca(dir, manifest, { mods = true } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, MARCA), JSON.stringify({ clave: claveEvento(manifest), mods: !!mods, at: new Date().toISOString() }));
}

// ¿Este evento ya está precargado? (completo = también los mods)
function estaPrecargado(dir, manifest) {
  const m = leerMarca(dir);
  return !!m && m.clave === claveEvento(manifest) && m.mods === true;
}

// ¿Toca precargar solo? Solo eventos «próximamente» con fecha, que empiezan dentro de 3 días.
function debeAutoPrecargar(event, now = Date.now(), horas = VENTANA_HORAS) {
  const ev = event || {};
  const st = ev.status || (ev.active === false ? 'soon' : 'active');
  if (st !== 'soon') return false;
  const t = Date.parse(ev.startsAt || '');
  if (!Number.isFinite(t)) return false;
  return t - now <= horas * 3600 * 1000;
}

module.exports = { precargarMinecraft, clientePrecarga, claveEvento, leerMarca, escribirMarca, estaPrecargado, debeAutoPrecargar, MARCA, VENTANA_HORAS };
