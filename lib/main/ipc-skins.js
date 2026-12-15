/*
 * IPC de skins y capas: perfil premium, skins oficiales del juego, skins guardadas, skin local para
 * cuentas no premium (con historial) y texturas para el visor 3D.
 * Recibe de main.js lo que necesita en "ctx"; lo que cambia con el tiempo se lee en vivo con ctx.X.
 */
'use strict';

module.exports = function (ctx) {
  const {
    GAME_DIR, apiRequest, app, cleanStr, content, crypto, dialog, downloadBuffer, fetchJson, fs, ipcMain, path,
    saveAccount, send, skinsApi
  } = ctx;

  /* ---------- IPC: skins y capas (solo premium) ---------- */

  // El token de Minecraft dura unas 24 horas. Si el launcher lleva abierto más tiempo, se renueva antes
  // de usarlo (si no, Minecraft entraría con un token vencido y los servidores premium lo rechazarían).
  async function freshPremium() {
    if (!ctx.session || ctx.session.mode !== 'premium' || !ctx.session.mc) return;
    let valid = true;
    try { valid = ctx.session.mc.validate(); } catch { valid = false; }
    if (valid) return;
    try {
      await ctx.session.mc.refresh(true);
      ctx.session.auth = ctx.session.mc.mclc();
      try {
        const refresh = ctx.session.mc.parent && ctx.session.mc.parent.save && ctx.session.mc.parent.save();
        if (refresh) saveAccount({ mode: 'premium', refresh, at: ctx.sessionStartedAt });
      } catch {}
    } catch {
      throw new Error('Tu sesión de Microsoft venció. Cierra sesión y vuelve a entrar con tu cuenta.');
    }
  }

  function premiumToken() {
    if (!ctx.session || ctx.session.mode !== 'premium') {
      throw new Error('OFFLINE: Cambiar la skin y la capa solo funciona con una cuenta premium.');
    }
    return ctx.session.auth.access_token;
  }

  ipcMain.handle('skins:profile', async () => {
    await freshPremium();
    ctx.lastProfile = await skinsApi.getProfile(premiumToken());
    return ctx.lastProfile;
  });

  ipcMain.handle('skins:pick', async () => {
    const res = await dialog.showOpenDialog(ctx.mainWindow, {
      title: 'Elige tu skin (PNG de 64x64)',
      properties: ['openFile'],
      filters: [{ name: 'Skin de Minecraft', extensions: ['png'] }]
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const file = res.filePaths[0];
    if (fs.statSync(file).size > 200 * 1024) throw new Error('El archivo es demasiado grande para ser una skin.');
    const buf = fs.readFileSync(file);
    const size = skinsApi.validateSkinPng(buf);
    ctx.pendingSkin = buf;
    return { name: path.basename(file), width: size.width, height: size.height, dataUrl: `data:image/png;base64,${buf.toString('base64')}` };
  });

  // Skins por defecto de Mojang, leídas del .jar del juego instalado (no van en el repositorio).
  const skinsOficiales = require('../skins-oficiales');
  let officialSkins = null;
  function loadOfficialSkins() {
    if (!officialSkins || !officialSkins.skins.length) officialSkins = skinsOficiales.readOfficialSkins(GAME_DIR);
    return officialSkins;
  }
  ipcMain.handle('skins:official:list', () => {
    const r = loadOfficialSkins();
    return { version: r.version, skins: r.skins.map((s) => ({ id: s.id, name: s.name, slim: s.slim, dataUrl: `data:image/png;base64,${s.buf.toString('base64')}` })) };
  });
  ipcMain.handle('skins:official:pick', (_e, id) => {
    if (typeof id !== 'string' || !/^[a-z]{3,8}-(wide|slim)$/.test(id)) throw new Error('Skin oficial no válida.');
    const s = loadOfficialSkins().skins.find((x) => x.id === id);
    if (!s) throw new Error('Esa skin oficial no está en tu juego instalado.');
    skinsApi.validateSkinPng(s.buf);
    ctx.pendingSkin = s.buf;
    return { name: s.name, slim: s.slim, dataUrl: `data:image/png;base64,${s.buf.toString('base64')}` };
  });

  // Skin hecha en el editor: llega como PNG; se valida igual que un archivo elegido y queda lista para aplicar o guardar.
  ipcMain.handle('skins:editor:set', (_e, bytes) => {
    if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > 200 * 1024) throw new Error('La skin del editor no es válida.');
    const buf = Buffer.from(bytes);
    const size = skinsApi.validateSkinPng(buf);
    if (size.height !== 64) throw new Error('La skin del editor debe medir 64x64 píxeles.');
    ctx.pendingSkin = buf;
    return { dataUrl: `data:image/png;base64,${buf.toString('base64')}` };
  });

  // Exportar la skin del editor: solo un PNG de 64x64 y solo donde el jugador elija.
  ipcMain.handle('skins:editor:export', async (_e, bytes) => {
    if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > 200 * 1024) throw new Error('La skin del editor no es válida.');
    const buf = Buffer.from(bytes);
    const size = skinsApi.validateSkinPng(buf);
    if (size.height !== 64) throw new Error('La skin del editor debe medir 64x64 píxeles.');
    const res = await dialog.showSaveDialog(ctx.mainWindow, {
      title: 'Guardar la skin',
      defaultPath: path.join(app.getPath('downloads'), 'mi-skin.png'),
      filters: [{ name: 'Skin de Minecraft', extensions: ['png'] }]
    });
    if (res.canceled || !res.filePath) return false;
    const file = /\.png$/i.test(res.filePath) ? res.filePath : `${res.filePath}.png`;
    fs.writeFileSync(file, buf);
    return true;
  });

  ipcMain.handle('skins:apply', async (_e, variant) => {
    const token = premiumToken();
    if (!ctx.pendingSkin) throw new Error('Primero elige un archivo de skin.');
    await skinsApi.uploadSkin(token, ctx.pendingSkin, variant === 'slim' ? 'slim' : 'classic');
    ctx.pendingSkin = null;
    ctx.lastProfile = await skinsApi.getProfile(token);
    return ctx.lastProfile;
  });

  /* ---------- skins guardadas (cambio con un clic) ---------- */
  const SAVED_SKINS_DIR = path.join(app.getPath('userData'), 'saved-skins');
  const SAVED_SKINS_INDEX = path.join(SAVED_SKINS_DIR, 'index.json');
  // Capa guardada junto a la skin: '' = sin capa; id = capa de Mojang; sin campo = no se toca.
  function capeFields(p) {
    if (p && p.capeId === '') return { cape: '' };
    if (p && typeof p.capeId === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(p.capeId)) return { cape: p.capeId, ...(p.capeName ? { capeName: cleanStr(p.capeName, 40) } : {}) };
    return {};
  }
  function readSavedSkins() {
    try { const l = JSON.parse(fs.readFileSync(SAVED_SKINS_INDEX, 'utf8')); return Array.isArray(l) ? l.filter((s) => /^[a-f0-9]{16}$/.test(String(s.id))) : []; } catch { return []; }
  }
  function writeSavedSkins(list) {
    fs.mkdirSync(SAVED_SKINS_DIR, { recursive: true });
    fs.writeFileSync(SAVED_SKINS_INDEX, JSON.stringify(list));
  }
  ipcMain.handle('skins:saved:list', () => readSavedSkins().map((s) => {
    try { return { id: s.id, name: s.name, variant: s.variant, cape: s.cape, capeName: s.capeName, capeUrl: s.capeUrl, dataUrl: `data:image/png;base64,${fs.readFileSync(path.join(SAVED_SKINS_DIR, `${s.id}.png`)).toString('base64')}` }; } catch { return null; }
  }).filter(Boolean));
  ipcMain.handle('skins:saved:add', (_e, p = {}) => {
    if (!ctx.pendingSkin) throw new Error('Primero elige un archivo de skin.');
    const list = readSavedSkins();
    if (list.length >= 50) throw new Error('Ya tienes 50 skins guardadas. Quita alguna para guardar otra.');
    const id = crypto.randomBytes(8).toString('hex');
    fs.mkdirSync(SAVED_SKINS_DIR, { recursive: true });
    fs.writeFileSync(path.join(SAVED_SKINS_DIR, `${id}.png`), ctx.pendingSkin);
    const entry = { id, name: cleanStr(p.name, 40) || 'Mi skin', variant: p.variant === 'slim' ? 'slim' : 'classic', ...capeFields(p) };
    const capeObj = entry.cape && ctx.lastProfile && (ctx.lastProfile.capes || []).find((c) => c.id === entry.cape);
    if (capeObj && TEXTURE_URL.test(String(capeObj.url || ''))) entry.capeUrl = capeObj.url;
    list.push(entry);
    writeSavedSkins(list);
    return true;
  });
  ipcMain.handle('skins:saved:rename', (_e, id, name) => {
    const list = readSavedSkins();
    const s = list.find((x) => x.id === id);
    if (!s) return false;
    s.name = cleanStr(name, 40) || s.name;
    writeSavedSkins(list);
    return true;
  });
  ipcMain.handle('skins:saved:remove', (_e, id) => {
    const list = readSavedSkins();
    if (!list.some((s) => s.id === id)) return false;
    fs.rmSync(path.join(SAVED_SKINS_DIR, `${id}.png`), { force: true });
    writeSavedSkins(list.filter((s) => s.id !== id));
    return true;
  });
  ipcMain.handle('skins:saved:use', async (_e, id) => {
    const s = readSavedSkins().find((x) => x.id === id);
    if (!s) throw new Error('Esa skin ya no está guardada.');
    const buf = fs.readFileSync(path.join(SAVED_SKINS_DIR, `${s.id}.png`));
    skinsApi.validateSkinPng(buf);
    if (!ctx.session || ctx.session.mode !== 'premium') { setLocalSkin(buf, s.variant); return { local: true }; }
    const token = premiumToken();
    await skinsApi.uploadSkin(token, buf, s.variant);
    ctx.pendingSkin = null;
    ctx.lastProfile = await skinsApi.getProfile(token);
    if (s.cape === '') {
      if (ctx.lastProfile.activeCape) { await skinsApi.hideCape(token); ctx.lastProfile = await skinsApi.getProfile(token); }
    } else if (s.cape && ctx.lastProfile.capes.some((c) => c.id === s.cape)) {
      if (!ctx.lastProfile.activeCape || ctx.lastProfile.activeCape.id !== s.cape) { await skinsApi.setCape(token, s.cape); ctx.lastProfile = await skinsApi.getProfile(token); }
    }
    return ctx.lastProfile;
  });

  /* ---------- skin local (cuentas no premium) y historial automático ---------- */
  const LOCAL_SKIN_FILE = path.join(app.getPath('userData'), 'local-skin.png');
  const LOCAL_SKIN_META = path.join(app.getPath('userData'), 'local-skin.json');
  function readLocalSkin() {
    try {
      const buf = fs.readFileSync(LOCAL_SKIN_FILE);
      const meta = JSON.parse(fs.readFileSync(LOCAL_SKIN_META, 'utf8'));
      return { buf, slim: meta.variant === 'slim' };
    } catch { return null; }
  }
  function setLocalSkin(buf, variant) {
    skinsApi.validateSkinPng(buf);
    fs.mkdirSync(path.dirname(LOCAL_SKIN_FILE), { recursive: true });
    fs.writeFileSync(LOCAL_SKIN_FILE, buf);
    fs.writeFileSync(LOCAL_SKIN_META, JSON.stringify({ variant: variant === 'slim' ? 'slim' : 'classic' }));
    skinCache.clear();
  }
  ipcMain.handle('skins:local:get', () => {
    const s = readLocalSkin();
    return s ? { dataUrl: `data:image/png;base64,${s.buf.toString('base64')}`, slim: s.slim } : null;
  });
  ipcMain.handle('skins:local:set', (_e, variant) => {
    if (!ctx.pendingSkin) throw new Error('Primero elige un archivo de skin.');
    setLocalSkin(ctx.pendingSkin, variant);
    ctx.pendingSkin = null;
    return true;
  });
  ipcMain.handle('skins:local:clear', () => {
    fs.rmSync(LOCAL_SKIN_FILE, { force: true });
    fs.rmSync(LOCAL_SKIN_META, { force: true });
    skinCache.clear();
    return true;
  });
  // Descarga la skin PNG de una persona del equipo/evento que el administrador subió (jugadores sin premium).
  ipcMain.handle('skin:custom', async (_e, rawUrl) => {
    const url = String(rawUrl || '');
    if (!/^https:\/\/[^\s"'<>]+$/i.test(url)) return null;
    const key = `custom:${url}`;
    const hit = skinCache.get(key);
    if (hit && Date.now() - hit.at < SKIN_TTL) return hit.value;
    try {
      const buf = await downloadBuffer(url);
      skinsApi.validateSkinPng(buf);
      const value = { dataUrl: `data:image/png;base64,${buf.toString('base64')}` };
      skinCache.set(key, { at: Date.now(), value });
      return value;
    } catch { return null; }
  });
  // Guarda sola la skin que tienes puesta en tu cuenta (así se va armando tu historial; Mojang no da el pasado).
  ipcMain.handle('skins:saved:auto', async () => {
    try {
      const sk = ctx.lastProfile && ctx.lastProfile.activeSkin;
      const url = sk && https(sk.url);
      if (!url || !TEXTURE_URL.test(url)) return false;
      const buf = await downloadBuffer(url);
      skinsApi.validateSkinPng(buf);
      const hash = crypto.createHash('sha1').update(buf).digest('hex');
      let list = readSavedSkins();
      if (list.some((s) => s.hash === hash)) return false;
      if (list.length >= 50) {
        const old = list.find((s) => s.auto);
        if (!old) return false;
        fs.rmSync(path.join(SAVED_SKINS_DIR, `${old.id}.png`), { force: true });
        list = list.filter((s) => s !== old);
      }
      const id = crypto.randomBytes(8).toString('hex');
      fs.mkdirSync(SAVED_SKINS_DIR, { recursive: true });
      fs.writeFileSync(path.join(SAVED_SKINS_DIR, `${id}.png`), buf);
      const ac = ctx.lastProfile.activeCape;
      list.push({ id, name: `Skin del ${new Date().toLocaleDateString('es')}`, variant: sk.variant === 'slim' ? 'slim' : 'classic', hash, auto: true, ...capeFields({ capeId: ac ? ac.id : '', capeName: ac && ac.alias }), ...(ac && TEXTURE_URL.test(String(ac.url || '')) ? { capeUrl: ac.url } : {}) });
      writeSavedSkins(list);
      return true;
    } catch { return false; }
  });

  // En el juego: sin premium, el mod CustomSkinLoader enseña tu skin local (solo Fabric y Forge).
  async function ensureLocalSkinInGame(dir, manifest, loaderType) {
    const local = readLocalSkin();
    if (!local || !ctx.session || ctx.session.mode === 'premium' || !ctx.session.name || loaderType === 'vanilla') return;
    try {
      const r = await content.installFromModrinth({
        request: apiRequest, download: (u) => downloadBuffer(u), root: dir, type: 'mod',
        projectId: 'customskinloader', mc: manifest.minecraftVersion, loader: loaderType,
        onStatus: (text) => send('game:status', { text })
      });
      const extraFile = path.join(dir, '.extra-mods.json');
      let extra = [];
      try { extra = JSON.parse(fs.readFileSync(extraFile, 'utf8')); } catch {}
      fs.writeFileSync(extraFile, JSON.stringify([...new Set([...(Array.isArray(extra) ? extra : []), ...r.installed])]));
      const skinDir = path.join(dir, 'CustomSkinLoader', 'LocalSkin', 'skins');
      fs.mkdirSync(skinDir, { recursive: true });
      fs.writeFileSync(path.join(skinDir, `${ctx.session.name}.png`), local.buf);
    } catch (e) {
      send('game:status', { text: 'No se pudo preparar tu skin para el juego (se verá la de siempre).' });
    }
  }

  ipcMain.handle('skins:cape', async (_e, capeId) => {
    const token = premiumToken();
    if (capeId === null) {
      await skinsApi.hideCape(token);
    } else {
      if (!ctx.lastProfile) ctx.lastProfile = await skinsApi.getProfile(token);
      if (!ctx.lastProfile.capes.some((c) => c.id === capeId)) throw new Error('Esa capa no está en tu cuenta.');
      await skinsApi.setCape(token, capeId);
    }
    ctx.lastProfile = await skinsApi.getProfile(token);
    return ctx.lastProfile;
  });

  /* ---------- IPC: texturas de skins para el visor 3D ---------- */

  // Las skins se descargan aquí (no en la página) porque WebGL no puede usar imágenes de otros dominios.
  const skinCache = new Map(); // clave -> { at, value }
  const SKIN_TTL = 10 * 60 * 1000;
  const TEXTURE_URL = /^https:\/\/textures\.minecraft\.net\/texture\/[0-9a-f]+$/i;

  async function downloadSkinPng(url, kind) {
    if (!TEXTURE_URL.test(url)) throw new Error('Dirección de skin no permitida.');
    const buf = await downloadBuffer(url);
    if (kind === 'cape') {
      const size = skinsApi.pngSize(buf);
      if (!size || buf.length > 1024 * 1024 || size.width > 1024 || size.height > 1024) throw new Error('Capa no válida.');
    } else {
      skinsApi.validateSkinPng(buf);
    }
    return `data:image/png;base64,${buf.toString('base64')}`;
  }

  const https = (u) => String(u || '').replace(/^http:\/\//i, 'https://');

  ipcMain.handle('skin:fetch', async (_e, rawUrl, kind) => {
    const url = https(rawUrl);
    const key = `url:${kind || 'skin'}:${url}`;
    const hit = skinCache.get(key);
    if (hit && Date.now() - hit.at < SKIN_TTL) return hit.value;
    const value = { dataUrl: await downloadSkinPng(url, kind) };
    skinCache.set(key, { at: Date.now(), value });
    return value;
  });

  // Busca la skin y la capa de un nick. Si es tu cuenta premium usa tu perfil (al instante, sin esperas de caché).
  // Si no hay skin pública, devuelve null y el visor muestra la skin por defecto.
  ipcMain.handle('skin:texture', async (_e, nick, fresh) => {
    const name = String(nick || '');
    if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) return null;
    const key = `nick:${name.toLowerCase()}`;
    const hit = skinCache.get(key);
    if (!fresh && hit && Date.now() - hit.at < SKIN_TTL) return hit.value;
    let value = null;
    const localOwn = ctx.session && ctx.session.mode !== 'premium' && ctx.session.name === name ? readLocalSkin() : null;
    if (localOwn) return { dataUrl: `data:image/png;base64,${localOwn.buf.toString('base64')}`, slim: localOwn.slim, cape: null };
    try {
      let skinUrl = null;
      let capeUrl = null;
      let slim = false;
      const own = ctx.session && ctx.session.mode === 'premium' && ctx.session.name === name;
      if (own) {
        try {
          ctx.lastProfile = await skinsApi.getProfile(premiumToken());
          const sk = ctx.lastProfile.activeSkin;
          skinUrl = sk && https(sk.url);
          slim = !!sk && sk.variant === 'slim';
          capeUrl = ctx.lastProfile.activeCape && https(ctx.lastProfile.activeCape.url);
        } catch {}
      }
      if (!skinUrl) {
        // Mojang limita las consultas (429) y a veces falla: se reintenta y, si sigue, se usan servicios alternos.
        const attempt = async (fn) => { try { return await fn(); } catch { await new Promise((r) => setTimeout(r, 700)); try { return await fn(); } catch { return null; } } };
        let uuid = own ? String(ctx.session.uuid || '').replace(/-/g, '') : '';
        if (!uuid) {
          const found = await attempt(() => fetchJson(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(name)}`));
          uuid = found && found.id;
        }
        let alt = null;
        if (!/^[0-9a-f]{32}$/i.test(uuid || '')) {
          alt = await attempt(() => fetchJson(`https://playerdb.co/api/player/minecraft/${encodeURIComponent(name)}`));
          const pl = alt && alt.data && alt.data.player;
          uuid = pl && String(pl.raw_id || '').replace(/-/g, '');
          if (pl && pl.skin_texture && TEXTURE_URL.test(https(pl.skin_texture))) skinUrl = https(pl.skin_texture);
        }
        if (!skinUrl && /^[0-9a-f]{32}$/i.test(uuid || '')) {
          const prof = await attempt(() => fetchJson(`https://sessionserver.mojang.com/session/minecraft/profile/${uuid}`));
          const prop = prof && (prof.properties || []).find((p) => p.name === 'textures');
          const tex = prop && JSON.parse(Buffer.from(prop.value, 'base64').toString('utf8')).textures;
          if (tex && tex.SKIN) {
            skinUrl = https(tex.SKIN.url);
            slim = !!(tex.SKIN.metadata && tex.SKIN.metadata.model === 'slim');
          }
          if (tex && tex.CAPE) capeUrl = https(tex.CAPE.url);
        }
        if (!skinUrl && /^[0-9a-f]{32}$/i.test(uuid || '')) {
          // Último recurso: Crafatar sirve la skin por UUID.
          try {
            const buf = await downloadBuffer(`https://crafatar.com/skins/${uuid}`);
            skinsApi.validateSkinPng(buf);
            value = { dataUrl: `data:image/png;base64,${buf.toString('base64')}`, slim: false, cape: null };
          } catch {}
        }
      }
      if (skinUrl && TEXTURE_URL.test(skinUrl)) {
        value = { dataUrl: await downloadSkinPng(skinUrl), slim, cape: null };
        if (capeUrl && TEXTURE_URL.test(capeUrl)) {
          try {
            value.cape = await downloadSkinPng(capeUrl, 'cape');
          } catch {}
        }
      }
    } catch {
      value = null;
    }
    // Un fallo no se recuerda 10 minutos: se vuelve a intentar pronto.
    skinCache.set(key, { at: value ? Date.now() : Date.now() - SKIN_TTL + 30 * 1000, value });
    return value;
  });

  return { ensureLocalSkinInGame, freshPremium };
};
