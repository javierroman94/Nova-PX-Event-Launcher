/*
 * IPC de las instancias propias: crear, ajustes, versiones de Minecraft, Java, duplicar, respaldos,
 * reparar y actualizar. Las funciones auxiliares (contenido base, sincronización, hooks) siguen en main.js.
 * Recibe de main.js lo que necesita en "ctx"; lo que cambia con el tiempo se lee en vivo con ctx.X.
 */
'use strict';

module.exports = function (ctx) {
  const {
    GAME_DIR, ICON, RUNTIME_DIR, addToBase, adminLib, apiRequest, app, assertEditable, cleanStr, content, crypto, descargas,
    dialog, downloadBuffer, fetchJson, fetchWithTimeout, findJavaBinary, fixNovaMods, fs, instanceDir, ipcMain,
    javaCheck, loadData, loaders, managedJavaPath, modpacks, mojangArt, nativeImage, novaLib, optifineLib, packRoot,
    packs, path, planAllUpdates, providerFor, pushLog, readModpacks, readZip, reparar, send, shell, writeModpacks
  } = ctx;

  // "Recomendados por Nova PX": lista editable en data/recommended.json (en GitHub). Solo Modrinth, y solo modpacks.
  ipcMain.handle('modpacks:recommended', async () => {
    let list;
    try {
      list = await loadData('recommended');
    } catch {
      return [];
    }
    const wanted = (Array.isArray(list) ? list : [])
      .filter((r) => r && r.provider === 'modrinth' && /^[A-Za-z0-9_-]{1,64}$/.test(String(r.id || '')))
      .slice(0, 12);
    if (!wanted.length) return [];
    try {
      const found = await apiRequest(`https://api.modrinth.com/v2/projects?ids=${encodeURIComponent(JSON.stringify(wanted.map((r) => r.id)))}`);
      const out = [];
      for (const r of wanted) {
        const h = (found || []).find((p) => p.project_type === 'modpack' && (p.id === r.id || p.slug === r.id));
        if (!h) continue;
        out.push({
          provider: 'modrinth', id: String(h.id), title: h.title, summary: cleanStr(r.note, 200) || h.description || '',
          icon: /^https:\/\//i.test(h.icon_url || '') ? h.icon_url : '', downloads: h.downloads || 0, author: '',
          url: h.slug ? `https://modrinth.com/modpack/${encodeURIComponent(h.slug)}` : '', recommended: true
        });
      }
      return out;
    } catch {
      return []; // sin internet: simplemente no se muestran
    }
  });
  ipcMain.handle('modpacks:mcVersions', async (_e, opts = {}) => {
    try {
      ctx.mcManifestCache = await fetchJson('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json');
    } catch {
      if (!ctx.mcManifestCache) throw new Error('No se pudo consultar la lista de versiones de Minecraft. Revisa tu conexión.');
    }
    ctx.mcVersionsCache = packs.releaseVersions(ctx.mcManifestCache, { snapshots: !!(opts && opts.snapshots) });
    return ctx.mcVersionsCache;
  });
  ipcMain.handle('modpacks:create', async (_e, p = {}) => {
    const list = readModpacks();
    const entry = packs.buildCustomEntry({
      name: p.name, icon: p.icon, mcVersion: cleanStr(p.mcVersion, 20), loader: cleanStr(p.loader, 10), existingIds: list.map((x) => x.id)
    });
    if (typeof p.iconData === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(p.iconData) && p.iconData.length < 400000) { entry.icon = p.iconData; entry.iconTried = true; }
    const dir = instanceDir(GAME_DIR, { event: { id: entry.id } });
    fs.mkdirSync(dir, { recursive: true });
    writeModpacks([...list, entry]);
    // Perfil Nova: baja los mods de rendimiento de Modrinth (lo que no exista para esa versión se salta).
    if (entry.preset === 'nova') {
      const progress = (text) => send('modpack:progress', { text });
      try {
        // Loader Nova: lista fija de mods probados entre sí. Si no hay lista para esa versión, se usa lo último de Modrinth.
        let novaVer = null;
        try { novaVer = await ctx.nova.installNova(dir, entry.mcVersion); } catch (err) { pushLog('launcher', `[Nova] ${err.message}`); }
        if (novaVer) {
          entry.novaLoader = novaVer;
          entry.novaSkipped = [];
        } else {
          const r = await novaLib.installNovaMods(
            (slug) => content.installFromModrinth({ request: apiRequest, download: (u) => downloadBuffer(u), root: dir, type: 'mod', projectId: slug, mc: entry.mcVersion, loader: 'fabric' }),
            { onStatus: progress }
          );
          entry.novaSkipped = r.skipped;
        }
        progress('Instalando Nova Client…');
        const nc = await novaLib.installNovaClientSafe({ request: apiRequest, download: (u) => downloadBuffer(u), dir, mc: entry.mcVersion });
        entry.novaClient = nc.name;
        entry.novaClientError = nc.error ? nc.error.text : null;
        if (nc.error) pushLog('launcher', `[Nova] ${nc.error.text}`);
        await fixNovaMods(dir, entry.mcVersion);
      } finally {
        progress('Listo');
      }
    }
    // Perfil OptiFine (solo): se baja el .jar oficial de optifine.net; el instalador se ejecuta al jugar por primera vez.
    if (entry.preset === 'optifine') {
      const progress = (text) => send('modpack:progress', { text });
      try {
        progress('Descargando OptiFine desde optifine.net…');
        entry.optifine = await optifineLib.fetchJar({
          fetchText: async (u) => (await fetchWithTimeout(u, 30000)).text(), download: (u) => downloadBuffer(u), destDir: path.join(GAME_DIR, 'optifine'), mc: entry.mcVersion
        });
      } catch (e) { entry.optifine = null; entry.optifineError = String((e && e.message) || e).slice(0, 200); } finally { progress('Listo'); }
      writeModpacks(readModpacks().map((x) => (x.id === entry.id ? entry : x)));
    }
    return entry;
  });
  // Cambia nombre, icono, notas, ajustes propios y (solo en las propias) versión de Minecraft y loader.
  // Acceso directo en el escritorio para jugar una instancia con un doble clic (Windows y Linux).
  ipcMain.handle('shortcut:create', (_e, id) => {
    const { entry } = packRoot(id);
    if (!/^[a-z0-9][a-z0-9._-]{0,59}$/i.test(entry.id)) throw new Error('Esa instancia no admite acceso directo.');
    const name = cleanStr(entry.title, 60).replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim() || 'Minecraft';
    const desktop = app.getPath('desktop');
    // En desarrollo (electron .) hay que pasar la carpeta de la app antes del argumento.
    const args = [...(process.defaultApp ? [app.getAppPath()] : []), `--jugar=${entry.id}`];
    if (process.platform === 'win32') {
      const file = path.join(desktop, `${name} - Nova PX.lnk`);
      const ok = shell.writeShortcutLink(file, 'create', { target: process.execPath, args: args.map((a) => `"${a}"`).join(' '), description: `Jugar ${name} con Nova PX`, icon: process.execPath, iconIndex: 0 });
      if (!ok) throw new Error('Windows no dejó crear el acceso directo.');
      return { file: path.basename(file) };
    }
    if (process.platform === 'linux') {
      const exe = process.env.APPIMAGE || process.execPath;
      const q = (v) => `"${String(v).replace(/(["\\`$])/g, '\\$1')}"`;
      const file = path.join(desktop, `nova-px-${entry.id}.desktop`);
      fs.writeFileSync(file, ['[Desktop Entry]', 'Type=Application', `Name=${name} (Nova PX)`, `Exec=${[exe, ...args].map(q).join(' ')}`, `Icon=${ICON}`, 'Terminal=false', 'Categories=Game;', ''].join('\n'), { mode: 0o755 });
      return { file: path.basename(file) };
    }
    throw new Error('En Mac todavía no se pueden crear accesos directos desde el launcher.');
  });
  ipcMain.handle('modpacks:update', (_e, p = {}) => {
    const list = readModpacks();
    const entry = list.find((x) => x.id === cleanStr(p.id, 60));
    if (!entry) throw new Error('Ese modpack ya no está instalado.');
    const c = p.changes || {};
    if (c.title !== undefined) {
      const t = cleanStr(c.title, 60).replace(/\s+/g, ' ').trim();
      if (!t) throw new Error('El nombre no puede quedar vacío.');
      entry.title = t;
    }
    if (c.removeIcon === true) { entry.icon = ''; entry.iconTried = true; }
    if (c.channel !== undefined && ['release', 'beta', 'alpha'].includes(c.channel)) entry.channel = c.channel;
    if (c.emoji !== undefined) entry.emoji = packs.buildCustomEntry({ name: 'x', icon: c.emoji, mcVersion: '1.0' }).emoji;
    if (c.notes !== undefined) entry.notes = packs.cleanNotes(c.notes);
    if (c.settings !== undefined) entry.settings = packs.sanitizeSettings(c.settings, true);
    if ((c.mcVersion !== undefined || c.loader !== undefined || c.loaderVersion !== undefined) && entry.provider === 'custom') {
      if (ctx.launching) throw new Error('Cierra Minecraft antes de cambiar la versión.');
      const t = packs.buildCustomEntry({ name: 'x', mcVersion: cleanStr(c.mcVersion ?? entry.mcVersion, 20), loader: cleanStr(c.loader ?? entry.loader.type, 10) });
      const same = t.mcVersion === entry.mcVersion && t.loader.type === entry.loader.type;
      // Versión del loader: vacía = la recomendada; si la escribes, se usa esa (por ejemplo Fabric 0.16.9 o Forge 47.2.0).
      let lv = c.loaderVersion !== undefined ? cleanStr(c.loaderVersion, 40) : (same ? (entry.loader.version || '') : '');
      if (lv && !loaders.isSafeVersion(lv)) throw new Error('Esa versión del loader no es válida.');
      if (t.loader.type === 'vanilla') lv = '';
      entry.mcVersion = t.mcVersion;
      entry.loader = { type: t.loader.type, version: lv };
    }
    writeModpacks(list);
    return entry;
  });
  // Imagen propia para una instancia: se recorta a cuadrado y se reduce a 128 px (queda en modpacks.json como data URL).
  ipcMain.handle('modpacks:pickIcon', async (_e, p = {}) => {
    const list = readModpacks();
    const entry = list.find((x) => x.id === cleanStr(p.id, 60));
    if (!entry) throw new Error('Ese modpack ya no está instalado.');
    const res = await dialog.showOpenDialog(ctx.mainWindow, { title: 'Elige la imagen del modpack', properties: ['openFile'], filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
    if (res.canceled) return null;
    const buf = fs.readFileSync(res.filePaths[0]);
    if (buf.length > adminLib.MAX_IMAGE) throw new Error('La imagen pesa más de 3 MB. Redúcela y vuelve a intentarlo.');
    if (!adminLib.imageKind(buf)) throw new Error('Ese archivo no es una imagen PNG, JPG o WEBP válida.');
    let img = nativeImage.createFromBuffer(buf);
    if (img.isEmpty()) throw new Error('No pude leer esa imagen.');
    const { width, height } = img.getSize();
    const side = Math.min(width, height);
    img = img.crop({ x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), width: side, height: side }).resize({ width: 128, height: 128, quality: 'best' });
    entry.icon = `data:image/png;base64,${img.toPNG().toString('base64')}`;
    entry.iconTried = true;
    writeModpacks(list);
    return entry;
  });
  // Elige una imagen para una instancia que todavía no existe: devuelve un PNG cuadrado de 128 px (data URL).
  // Elige una imagen y la devuelve tal cual (validada) para que el usuario la acomode en el recortador.
  ipcMain.handle('modpacks:pickIconRaw', async () => {
    const res = await dialog.showOpenDialog(ctx.mainWindow, { title: 'Elige la imagen', properties: ['openFile'], filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
    if (res.canceled) return null;
    const buf = fs.readFileSync(res.filePaths[0]);
    if (buf.length > adminLib.MAX_IMAGE) throw new Error('La imagen pesa más de 3 MB. Redúcela y vuelve a intentarlo.');
    const kind = adminLib.imageKind(buf);
    if (!kind) throw new Error('Ese archivo no es una imagen PNG, JPG o WEBP válida.');
    return { raw: `data:image/${kind === 'jpg' ? 'jpeg' : kind};base64,${buf.toString('base64')}`, kind };
  });
  // Guarda como icono la imagen ya recortada: se vuelve a leer y a codificar (128x128), nunca se guarda tal cual llega.
  ipcMain.handle('modpacks:setIcon', async (_e, p = {}) => {
    const list = readModpacks();
    const entry = list.find((x) => x.id === cleanStr(p.id, 60));
    if (!entry) throw new Error('Ese modpack ya no está instalado.');
    const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(p.data || ''));
    if (!m || m[2].length > 4 * 1024 * 1024) throw new Error('Esa imagen no es válida.');
    let img = nativeImage.createFromBuffer(Buffer.from(m[2], 'base64'));
    if (img.isEmpty()) throw new Error('No pude leer esa imagen.');
    img = img.resize({ width: 128, height: 128, quality: 'best' });
    entry.icon = `data:image/png;base64,${img.toPNG().toString('base64')}`;
    entry.iconTried = true;
    writeModpacks(list);
    return entry;
  });
  ipcMain.handle('modpacks:pickIconFile', async () => {
    const res = await dialog.showOpenDialog(ctx.mainWindow, { title: 'Elige la imagen', properties: ['openFile'], filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
    if (res.canceled) return null;
    const buf = fs.readFileSync(res.filePaths[0]);
    if (buf.length > adminLib.MAX_IMAGE) throw new Error('La imagen pesa más de 3 MB. Redúcela y vuelve a intentarlo.');
    if (!adminLib.imageKind(buf)) throw new Error('Ese archivo no es una imagen PNG, JPG o WEBP válida.');
    let img = nativeImage.createFromBuffer(buf);
    if (img.isEmpty()) throw new Error('No pude leer esa imagen.');
    const { width, height } = img.getSize();
    const side = Math.min(width, height);
    img = img.crop({ x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), width: side, height: side }).resize({ width: 128, height: 128, quality: 'best' });
    return `data:image/png;base64,${img.toPNG().toString('base64')}`;
  });
  ipcMain.handle('mc:versionMeta', async () => {
    if (ctx.versionMetaCache) return ctx.versionMetaCache;
    const out = { versions: {}, forge: [], optifine: [], quilt: [] };
    try {
      const manifest = ctx.mcManifestCache || (ctx.mcManifestCache = await fetchJson('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json'));
      for (const v of manifest.versions || []) if (v && v.id) out.versions[v.id] = { type: v.type, time: v.releaseTime };
    } catch {}
    try {
      const promos = (await fetchJson('https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json')).promos || {};
      out.forge = [...new Set(Object.keys(promos).map((k) => k.replace(/-(latest|recommended)$/, '')))];
    } catch {}
    try { out.quilt = (await fetchJson('https://meta.quiltmc.org/v3/versions/game')).filter((g) => g.stable).map((g) => g.version); } catch {}
    try { out.optifine = Object.keys(await optifineLib.listVersions(async (u) => (await fetchWithTimeout(u, 30000)).text())); } catch {}
    if (Object.keys(out.versions).length) ctx.versionMetaCache = out;
    return out;
  });
  ipcMain.handle('mojang:versionArt', async () => {
    if (ctx.mojangArtCache) return ctx.mojangArtCache;
    let art = {};
    // El feed de notas puede fallar o no incluir versiones antiguas: la Wiki sigue siendo un fallback independiente.
    try { art = mojangArt.buildArtMap(await apiRequest(mojangArt.FEED)); } catch {}
    try {
      const manifest = ctx.mcManifestCache || (ctx.mcManifestCache = await fetchJson('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json'));
      const missing = mojangArt.missingWikiKeys(manifest, art);
      if (missing.length) {
        const wiki = mojangArt.buildWikiMap(await apiRequest(mojangArt.wikiUrl(missing)));
        for (const [k, v] of Object.entries(wiki)) if (!art[k]) art[k] = v;
      }
    } catch {}
    if (Object.keys(art).length) ctx.mojangArtCache = art;
    return art;
  });
  ipcMain.handle('instance:openSub', async (_e, p = {}) => {
    const { root } = packRoot(p.id);
    const sub = cleanStr(p.sub, 20);
    const ok = ['', 'mods', 'resourcepacks', 'shaderpacks', 'saves', 'config', 'screenshots', 'logs'];
    if (!ok.includes(sub)) throw new Error('Carpeta no permitida.');
    const dir = sub ? path.join(root, sub) : root;
    fs.mkdirSync(dir, { recursive: true });
    const err = await shell.openPath(dir);
    if (err) throw new Error(err);
  });
  // Archivos bloqueados por su autor: mueve de Descargas a la carpeta mods los que el jugador ya bajó (mismo nombre exacto, .jar).
  ipcMain.handle('instance:collectDownloads', (_e, p = {}) => {
    const { root } = packRoot(p.id);
    const modsDir = path.join(root, 'mods');
    const dl = app.getPath('downloads');
    const moved = [];
    fs.mkdirSync(modsDir, { recursive: true });
    for (const raw of Array.isArray(p.names) ? p.names.slice(0, 200) : []) {
      const name = path.basename(String(raw));
      if (!/\.jar$/i.test(name) || name !== String(raw)) continue;
      const from = path.join(dl, name);
      const to = path.join(modsDir, name);
      try {
        if (fs.existsSync(to)) { moved.push(name); continue; }
        if (!fs.existsSync(from) || !fs.statSync(from).isFile() || fs.statSync(from).size < 1024) continue;
        try { fs.renameSync(from, to); } catch { fs.copyFileSync(from, to); fs.rmSync(from, { force: true }); }
        moved.push(name);
      } catch {}
    }
    // Solo lo que el modpack declara como bloqueado cuenta como suyo; cualquier otro .jar sigue siendo contenido del jugador.
    const declared = new Set(((packRoot(p.id).entry || {}).blocked || []).map((b) => String(b && b.name)));
    addToBase(root, moved.filter((n) => declared.has(n)).map((n) => `mod:${n}`));
    return moved;
  });
  // Desvincular: la instancia deja de ser de Modrinth/CurseForge y pasa a ser propia (se puede cambiar el loader y la versión).
  ipcMain.handle('modpacks:unlink', (_e, p = {}) => {
    if (ctx.launching) throw new Error('Cierra Minecraft antes de desvincular.');
    const list = readModpacks();
    const entry = list.find((x) => x.id === cleanStr(p.id, 60));
    if (!entry) throw new Error('Ese modpack ya no está instalado.');
    entry.provider = 'custom';
    entry.projectId = '';
    entry.versionId = '';
    entry.version = '';
    writeModpacks(list);
    return entry;
  });
  ipcMain.handle('java:check', async (_e, p = {}) => {
    const bin = cleanStr(p.path, 500);
    if (!bin) return { valid: false, major: 0 };
    try { return await javaCheck(bin); } catch { return { valid: false, major: 0 }; }
  });
  ipcMain.handle('java:detect', async (_e, p = {}) => {
    const need = loaders.javaInstallMajor(cleanStr(p.mc, 20)) || 0;
    const cands = [];
    const exe = process.platform === 'win32' ? 'javaw.exe' : 'java';
    const managed = need ? managedJavaPath(need) : null;
    if (managed) cands.push(managed);
    if (process.env.JAVA_HOME) cands.push(path.join(process.env.JAVA_HOME, 'bin', exe));
    if (fs.existsSync(RUNTIME_DIR)) {
      for (const d of fs.readdirSync(RUNTIME_DIR)) { const b = findJavaBinary(path.join(RUNTIME_DIR, d)); if (b) cands.push(b); }
    }
    cands.push('java');
    const found = [];
    for (const bin of cands) {
      try {
        const r = await javaCheck(bin);
        if (r.valid) found.push({ path: bin, major: r.major, ok: !need || r.major >= need });
      } catch {}
    }
    const best = found.find((f) => f.ok && f.major === need) || found.find((f) => f.ok) || found[0] || null;
    return { best, found };
  });
  ipcMain.handle('modpacks:duplicate', (_e, p = {}) => {
    if (ctx.launching) throw new Error('Cierra Minecraft antes de duplicar.');
    const list = readModpacks();
    const src = list.find((x) => x.id === cleanStr(p.id, 60));
    if (!src) throw new Error('Ese modpack ya no está instalado.');
    const title = `${src.title} (copia)`.slice(0, 60);
    const id = modpacks.instanceIdFor(title, list.map((x) => x.id));
    packs.duplicateDir(instanceDir(GAME_DIR, { event: { id: src.id } }), instanceDir(GAME_DIR, { event: { id } }), { withWorlds: !!p.withWorlds });
    const copy = { ...JSON.parse(JSON.stringify(src)), id, title, provider: src.provider === 'custom' ? 'custom' : 'copy', installedAt: new Date().toISOString(), lastPlayedAt: undefined };
    writeModpacks([...list, copy]);
    return copy;
  });
  ipcMain.handle('instance:backup', (_e, p = {}) => {
    const { root } = packRoot(p.id);
    return packs.backupWorld(root, cleanStr(p.world, 200));
  });
  ipcMain.handle('instance:backups', (_e, id) => packs.listBackups(packRoot(id).root));
  ipcMain.handle('instance:openBackups', async (_e, id) => {
    const dir = path.join(packRoot(id).root, 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const err = await shell.openPath(dir);
    if (err) throw new Error(err);
  });
  ipcMain.handle('instance:updatesCheck', async (_e, id) => {
    const { entry, root } = packRoot(id);
    const plan = await planAllUpdates(entry, root);
    try { ctx.extras.noteUpdates(entry.id, plan.length); } catch {}
    return plan.map((u) => ({ type: u.type, file: u.file, enabled: u.enabled, newFile: u.newFile, version: u.version }));
  });
  ipcMain.handle('instance:updatesApply', async (_e, arg) => {
    assertEditable();
    const id = arg && typeof arg === 'object' ? arg.id : arg;
    const only = arg && Array.isArray(arg.only) ? new Set(arg.only.map((f) => String(f))) : null; // "tipo:archivo" de lo elegido
    const { entry, root } = packRoot(id);
    let plan = await planAllUpdates(entry, root);
    const pending = plan.length;
    if (only) plan = plan.filter((u) => only.has(`${u.type}:${u.file}`));
    let done = 0;
    const errors = [];
    // Copia de los archivos de antes, para poder «Deshacer» si algo se rompe (como Prism o la app de Modrinth).
    try {
      reparar.backupBeforeUpdate(root, plan.map((u) => {
        const name = content.safeFileName(u.newFile, u.type);
        return { type: u.type, dir: content.contentDir(root, u.type), file: u.file, newName: name ? (u.enabled ? name : `${name}.disabled`) : '' };
      }));
    } catch (err) { pushLog('launcher', `[Nova] No se pudo guardar la copia antes de actualizar: ${err.message}`); }
    // Varias descargas a la vez y con reintentos (antes iban de una en una).
    try {
      if (plan.length) send('modpack:progress', { text: `Actualizando 0 de ${plan.length}…` });
      await descargas.pool(plan, async (u) => {
        try {
          const dir = content.contentDir(root, u.type);
          const name = content.safeFileName(u.newFile, u.type);
          if (!name || !modpacks.allowedUrl(u.url, ['cdn.modrinth.com'])) throw new Error('descarga no permitida');
          const data = await descargas.retry(() => downloadBuffer(u.url), { tries: 3, delayMs: 800, shouldRetry: descargas.shouldRetry });
          if (crypto.createHash('sha1').update(data).digest('hex') !== u.sha1) throw new Error('la huella no coincide');
          const dest = path.join(dir, u.enabled ? name : `${name}.disabled`);
          fs.writeFileSync(dest, data);
          if (path.basename(dest) !== u.file) fs.rmSync(path.join(dir, u.file), { force: true });
          done++;
        } catch (err) {
          errors.push(`${u.file}: ${err.message}`);
        }
      }, { concurrency: 4, onProgress: (n, total) => send('modpack:progress', { text: `Actualizando ${n} de ${total}…` }) });
    } finally { send('modpack:progress', { text: 'Listo' }); }
    try { ctx.extras.noteUpdates(entry.id, pending - done); } catch {}
    return { updated: done, errors };
  });
  // Deshacer la última actualización de mods de un perfil.
  ipcMain.handle('instance:updatesUndoInfo', (_e, id) => reparar.lastBackup(packRoot(id).root));
  ipcMain.handle('instance:updatesUndo', (_e, id) => {
    assertEditable();
    if (ctx.launching) throw new Error('Cierra Minecraft antes de deshacer la actualización.');
    const { entry, root } = packRoot(id);
    const r = reparar.undoLast(root);
    // Si venía de «Aplicar cambios» de un código, el perfil vuelve a la revisión de antes.
    const sh = r.meta && r.meta.share;
    if (sh && Array.isArray(sh.shareFiles)) {
      writeModpacks(readModpacks().map((x) => (x.id === entry.id ? {
        ...x,
        shareRev: Number.isSafeInteger(sh.shareRev) && sh.shareRev > 0 ? sh.shareRev : 1,
        shareFiles: sh.shareFiles.slice(0, 2000),
        ...(typeof sh.title === 'string' && sh.title ? { title: sh.title.slice(0, 80) } : {}),
        ...(typeof sh.mcVersion === 'string' && /^[0-9][0-9a-zA-Z.\-]{0,20}$/.test(sh.mcVersion) ? { mcVersion: sh.mcVersion } : {}),
        ...(sh.loader && typeof sh.loader === 'object' ? { loader: { type: String(sh.loader.type || 'vanilla').slice(0, 20), version: String(sh.loader.version || '').slice(0, 40) } } : {})
      } : x)));
    }
    return { restored: r.restored };
  });
  // Reparar perfil: vuelve a bajar lo que falta o está dañado del modpack, aparta los .jar rotos y revisa Minecraft.
  ipcMain.handle('modpacks:repair', async (_e, id) => {
    if (ctx.launching) throw new Error('Cierra Minecraft antes de reparar el perfil.');
    if (ctx.installingPack) throw new Error('Espera a que termine la instalación en curso.');
    const { entry, root } = packRoot(id);
    ctx.installingPack = true;
    const progress = (text, done, total) => send('modpack:progress', { text, done, total });
    const out = { fixed: 0, missing: 0, broken: [], client: 'ok', errors: [] };
    try {
      // 1. Archivos del modpack de Modrinth (con su lista oficial y huellas).
      if (entry.provider === 'modrinth' && entry.projectId && entry.versionId) {
        progress('Revisando los archivos del modpack…');
        const v = (await providerFor('modrinth').versions(entry.projectId)).find((x) => x.id === entry.versionId);
        if (v && v.downloadUrl && modpacks.allowedUrl(v.downloadUrl, modpacks.MODRINTH_HOSTS)) {
          const zip = readZip(await downloadBuffer(v.downloadUrl));
          const info = modpacks.parseMrpackIndex(JSON.parse(zip.read('modrinth.index.json').toString('utf8')));
          const plan = reparar.planRepair(root, info.files);
          out.missing = plan.length;
          await descargas.pool(plan, async (f) => {
            try {
              let data = null;
              for (const url of f.urls) {
                try { data = await descargas.retry(() => downloadBuffer(url), { tries: 3, delayMs: 800, shouldRetry: descargas.shouldRetry }); break; } catch {}
              }
              if (!data) throw new Error('no se pudo descargar');
              // Hace falta al menos una huella y, si vienen las dos, se comprueban las dos.
              if (!f.sha512 && !f.sha1) throw new Error('el modpack no trae su huella');
              if (!reparar.hashOk(data, f)) throw new Error('la huella no coincide');
              const rel = path.relative(root, f.target);
              modpacks.writeInside(root, rel, data);
              out.fixed++;
            } catch (err) { out.errors.push(`${f.path}: ${err.message}`); }
          }, { concurrency: 4, onProgress: (n, total) => progress(`Reparando ${n} de ${total}…`, n, total) });
        }
      }
      // 2. .jar rotos que no son del modpack: se apartan a «mods-dañados» para que el juego abra.
      const modsDir = path.join(root, 'mods');
      const bad = reparar.brokenJars(modsDir);
      if (bad.length) {
        const away = path.join(root, 'mods-dañados');
        fs.mkdirSync(away, { recursive: true });
        for (const n of bad) { try { fs.renameSync(path.join(modsDir, n), path.join(away, n)); out.broken.push(n); } catch {} }
      }
      // 3. Minecraft: si su .jar no coincide con la huella oficial se borra y se vuelve a bajar al jugar.
      const ok = reparar.clientJarOk(GAME_DIR, entry.mcVersion);
      if (ok === false) { try { fs.rmSync(path.join(GAME_DIR, 'versions', entry.mcVersion, `${entry.mcVersion}.jar`), { force: true }); out.client = 'redownload'; } catch {} }
      pushLog('launcher', `[Nova] Reparar «${entry.title}»: ${out.fixed} archivos repuestos, ${out.broken.length} apartados${out.client === 'redownload' ? ', Minecraft se vuelve a bajar' : ''}.`);
      return out;
    } finally {
      ctx.installingPack = false;
      progress('Listo');
    }
  });

};
