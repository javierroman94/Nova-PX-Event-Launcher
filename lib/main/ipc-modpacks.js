/*
 * IPC de los modpacks de Modrinth y FTB: buscar, versiones, instalar, quitar y abrir la carpeta.
 * Leer y guardar la lista de modpacks sigue en main.js porque la usan muchas partes.
 * Recibe de main.js lo que necesita en "ctx"; lo que cambia con el tiempo se lee en vivo con ctx.X.
 */
'use strict';

module.exports = function (ctx) {
  const {
    BASE_FILE, GAME_DIR, addToBase, cleanStr, contentKeys, downloadBuffer, downloadWithProgress, fs, ftbLib,
    instanceDir, ipcMain, modpacks, path, providerFor, readBase, readModpacks, send, shell, writeBaseSnapshot,
    writeModpacks
  } = ctx;

  ipcMain.handle('modpacks:providers', () => ({ modrinth: true, ftb: true }));
  ipcMain.handle('modpacks:search', async (_e, p = {}) =>
    providerFor(cleanStr(p.provider, 20)).search({ query: cleanStr(p.query, 80), offset: Math.max(0, Math.floor(Number(p.offset) || 0)), loader: cleanStr(p.loader, 12), mc: cleanStr(p.mc, 24), sort: cleanStr(p.sort, 12) })
  );
  ipcMain.handle('modpacks:versions', async (_e, p = {}) => providerFor(cleanStr(p.provider, 20)).versions(cleanStr(p.id, 40)));
  ipcMain.handle('modpacks:installed', () => readModpacks());
  ipcMain.handle('modpacks:install', async (_e, p = {}) => {
    if (ctx.installingPack) throw new Error('Ya se está instalando un modpack.');
    if (ctx.launching) throw new Error('Cierra Minecraft antes de instalar un modpack.');
    ctx.installingPack = true;
    const progress = (text, done, total) => send('modpack:progress', { text, done, total });
    try {
      const name = cleanStr(p.provider, 20);
      const prov = providerFor(name);
      progress('Buscando la versión…');
      const versions = await prov.versions(cleanStr(p.id, 40));
      const v = versions.find((x) => x.id === cleanStr(p.versionId, 40));
      if (!v) throw new Error('Esa versión del modpack ya no está disponible.');
      if (!v.supported) throw new Error('Este modpack usa un loader que el launcher todavía no soporta (solo Fabric, Forge, NeoForge o Vanilla).');
      const isFtb = name === 'ftb';
      const isCurse = name === 'curseforge';
      if (!isFtb && !v.downloadUrl) throw new Error(`El autor de este modpack no permite descargarlo desde otros programas. Descárgalo desde la web de ${isCurse ? 'CurseForge e impórtalo con «Importar archivo»' : 'Modrinth'}.`);
      if (!isFtb && !modpacks.allowedUrl(v.downloadUrl, isCurse ? modpacks.CURSE_HOSTS : modpacks.MODRINTH_HOSTS)) {
        throw new Error('La dirección de descarga del modpack no es de un sitio permitido.');
      }

      const list = readModpacks();
      const previous = list.find((x) => x.provider === name && x.projectId === cleanStr(p.id, 40));
      const id = previous ? previous.id : modpacks.instanceIdFor(cleanStr(p.title, 80) || 'modpack', list.map((x) => x.id));
      const root = instanceDir(GAME_DIR, { event: { id } });
      const ftbManifest = isFtb ? await prov.manifest(cleanStr(p.id, 40), v.id) : null;
      const buffer = isFtb ? null : await downloadWithProgress(v.downloadUrl, (got, total) =>
        progress(`Descargando el modpack… ${total ? Math.round((got / total) * 100) + '%' : Math.round(got / 1048576) + ' MB'}`, got, total)
      );
      // Al actualizar una versión se cambian los mods; los mundos y ajustes se conservan.
      // Los mods anteriores se apartan y vuelven a su sitio si la instalación nueva falla a medias.
      const modsDir = path.join(root, 'mods');
      const modsBackup = path.join(root, 'mods.anterior');
      const hadSnapshot = !!previous && fs.existsSync(path.join(root, BASE_FILE));
      const baseBefore = hadSnapshot ? readBase(root) : new Set();
      const keysBefore = previous ? contentKeys(root) : new Set();
      // Solo cuenta como "del jugador" lo que no venía ya con el modpack; así lo que el modpack vuelve a traer sigue protegido.
      if (previous) for (const k of [...keysBefore]) if (k.startsWith('mod:') || baseBefore.has(k)) keysBefore.delete(k);
      if (previous && fs.existsSync(modsDir)) {
        fs.rmSync(modsBackup, { recursive: true, force: true });
        fs.renameSync(modsDir, modsBackup);
      }
      const onFile = (done, total) => progress(`Descargando mods (${done} de ${total})…`, done, total);
      const download = (u) => downloadBuffer(u);
      let r;
      try {
        r = isFtb
          ? await ftbLib.installFtb({ manifest: ftbManifest, root, download, onProgress: onFile })
          : isCurse
            ? await modpacks.installCurse({ buffer, root, resolveFiles: (f) => prov.resolveFiles(f), download, onProgress: onFile })
            : await modpacks.installMrpack({ buffer, root, download, onProgress: onFile });
      } catch (err) {
        if (fs.existsSync(modsBackup)) {
          fs.rmSync(modsDir, { recursive: true, force: true });
          fs.renameSync(modsBackup, modsDir);
        }
        throw err;
      }
      writeBaseSnapshot(root, keysBefore);
      // Los mods que añadió el usuario (no son del modpack) se conservan al reinstalar o cambiar de versión.
      try {
        if (hadSnapshot && fs.existsSync(modsBackup)) {
          const stillBlocked = new Set((r.blocked || []).map((b) => String(b && b.name)));
          for (const f of fs.readdirSync(modsBackup)) {
            if (!/\.jar(\.disabled)?$/i.test(f) || (baseBefore.has(`mod:${f.replace(/\.disabled$/i, '')}`) && !stillBlocked.has(f))) continue;
            const dest = path.join(modsDir, f);
            if (!fs.existsSync(dest)) { fs.mkdirSync(modsDir, { recursive: true }); fs.copyFileSync(path.join(modsBackup, f), dest); }
          }
        }
      } catch {}
      // Los mods bloqueados que el jugador ya había bajado (de la versión anterior) vuelven a ser del modpack si la nueva versión también los declara.
      try {
        const declared = new Set((r.blocked || []).map((b) => String(b && b.name)));
        const keep = [...declared].filter((n) => /\.jar$/i.test(n) && fs.existsSync(path.join(modsDir, n))).map((n) => `mod:${n}`);
        if (keep.length) addToBase(root, keep);
      } catch {}
      fs.rmSync(modsBackup, { recursive: true, force: true });

      const entry = {
        id, provider: name, projectId: cleanStr(p.id, 40), versionId: v.id, version: cleanStr(v.number || v.name, 80),
        title: cleanStr(p.title, 80) || r.name || 'Modpack', icon: /^https:\/\//i.test(p.icon || '') ? cleanStr(p.icon, 300) : '',
        mcVersion: r.mcVersion, loader: r.loader, installedAt: new Date().toISOString(), skipped: r.skipped || [], blocked: r.blocked || []
      };
      writeModpacks([...list.filter((x) => x.id !== id), entry]);
      progress('Listo');
      return entry;
    } finally {
      ctx.installingPack = false;
    }
  });
  ipcMain.handle('modpacks:remove', (_e, id) => {
    if (ctx.launching) throw new Error('Cierra Minecraft antes de eliminar un modpack.');
    const list = readModpacks();
    const entry = list.find((x) => x.id === cleanStr(id, 60));
    if (!entry) return;
    const dir = path.resolve(instanceDir(GAME_DIR, { event: { id: entry.id } }));
    if (path.basename(path.dirname(dir)) !== 'instancias') throw new Error('Carpeta no válida.');
    fs.rmSync(dir, { recursive: true, force: true });
    writeModpacks(list.filter((x) => x.id !== entry.id));
  });
  ipcMain.handle('modpacks:folder', async (_e, id) => {
    const entry = readModpacks().find((x) => x.id === cleanStr(id, 60));
    if (!entry) throw new Error('Ese modpack ya no está instalado.');
    const dir = instanceDir(GAME_DIR, { event: { id: entry.id } });
    fs.mkdirSync(dir, { recursive: true });
    const err = await shell.openPath(dir);
    if (err) throw new Error(err);
  });

};
