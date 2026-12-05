/* loader (Fabric) — antes estaba dentro de main.js. Recibe lo que necesita en "ctx" y devuelve lo que usan las demás partes. */
'use strict';

const META_FABRIC = 'https://meta.fabricmc.net/v2';
const META_LEGACY = 'https://meta.legacyfabric.net/v2';

module.exports = function (ctx) {
  const { loaders, fetchJson, path, GAME_DIR, fs } = ctx;
  /* ---------- loader (Fabric) ---------- */

  async function ensureFabric(mcVersion, loaderVersion) {
    if (!loaders.isSafeVersion(mcVersion)) throw new Error(`La versión de Minecraft "${mcVersion}" no es válida.`);
    if (loaderVersion && !loaders.isSafeVersion(loaderVersion)) throw new Error(`La versión de Fabric "${loaderVersion}" no es válida.`);
    // Con la versión fijada y el perfil ya descargado no hace falta red (igual que antes).
    if (loaderVersion && fs.existsSync(path.join(GAME_DIR, 'versions', `fabric-loader-${loaderVersion}-${mcVersion}`, `fabric-loader-${loaderVersion}-${mcVersion}.json`))) {
      return `fabric-loader-${loaderVersion}-${mcVersion}`;
    }
    // Fabric oficial empieza en 1.14; para versiones anteriores (1.8.9, 1.12.2...) existe Legacy Fabric, con el mismo formato.
    let meta = META_FABRIC;
    const list = await fetchJson(`${meta}/versions/loader/${mcVersion}`);
    if (!Array.isArray(list) || !list.length) {
      const legacy = await fetchJson(`${META_LEGACY}/versions/loader/${mcVersion}`).catch(() => []);
      if (!Array.isArray(legacy) || !legacy.length) throw new Error(`Fabric no soporta Minecraft ${mcVersion}`);
      meta = META_LEGACY;
      if (!loaderVersion) loaderVersion = (legacy.find((x) => x.loader.stable) || legacy[0]).loader.version;
    } else if (!loaderVersion) {
      loaderVersion = (list.find((x) => x.loader.stable) || list[0]).loader.version;
    }
    const id = `fabric-loader-${loaderVersion}-${mcVersion}`;
    const dir = path.join(GAME_DIR, 'versions', id);
    const file = path.join(dir, `${id}.json`);
    if (!fs.existsSync(file)) {
      const profile = await fetchJson(
        `${meta}/versions/loader/${mcVersion}/${loaderVersion}/profile/json`
      );
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(profile));
    }
    return id;
  }
  return { ensureFabric };
};
