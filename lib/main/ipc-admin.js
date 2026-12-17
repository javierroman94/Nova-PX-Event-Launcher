/*
 * IPC del modo administrador: token de GitHub, firma de datos, plugins propios, contador de usuarios,
 * historial y deshacer, permisos por rol, cambios de nick y advertencias, imágenes y avisos a Discord.
 * Recibe de main.js lo que necesita en "ctx"; lo que cambia con el tiempo se lee en vivo con ctx.X.
 */
'use strict';

module.exports = function (ctx) {
  const {
    GithubRepo, USAGE_URL, adminLib, app, capasPropias, cleanStr, config, dialog, downloadBuffer, fetchJson, firmaLib,
    fs, ipcMain, loadData, modpacks, packRoot, path, pcrypto, permisosLib, pluginLib, readSettings, remember, remote,
    safeStorage, send, shell, social, telemetry
  } = ctx;

  /* ---------- modo administrador (token de GitHub) ---------- */

  const ADMIN_FILE = path.join(app.getPath('userData'), 'admin.token');
  let adminToken = null;
  let adminChecked = false;

  function repoFromConfig() {
    const m = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\//.exec(config.remoteBase || '');
    if (!m) throw new Error('config.remoteBase no apunta a un repositorio de GitHub.');
    return { owner: m[1], repo: m[2], branch: m[3] };
  }
  function readAdminToken() {
    if (adminToken) return adminToken;
    try {
      if (safeStorage.isEncryptionAvailable()) adminToken = safeStorage.decryptString(fs.readFileSync(ADMIN_FILE));
    } catch {}
    return adminToken;
  }
  // Quién puede ver el modo administrador: los dueños (config) y las cuentas premium que ellos autoricen (data/admins.json).
  async function adminEligible() {
    if (!ctx.session) return false;
    let admins = [];
    try {
      admins = await loadData('admins');
    } catch {}
    return adminLib.isAllowedAdmin(ctx.session, config.adminOwners || [], admins);
  }
  // Rol y permisos de la sesión actual (null si no es administrador).
  async function adminPerms() {
    let admins = [];
    try { admins = await loadData('admins'); } catch {}
    return permisosLib.permisosDeSesion(ctx.session, config.adminOwners || [], admins);
  }
  async function needFilePerm(name) {
    const info = await adminPerms();
    if (!info || !permisosLib.permite(info.permisos, permisosLib.ARCHIVOS[name] || 'permisos')) throw new Error('Tu rol no tiene permiso para esto.');
  }
  function gh() {
    const token = readAdminToken();
    if (!token) throw new Error('Primero activa el modo administrador en Ajustes.');
    const r = new GithubRepo({ ...repoFromConfig(), token, userAgent: `Nova-PX-Event-Launcher/${app.getVersion()}` });
    r.signer = { privatePem: readSignKey() };
    r.mustSign = !!(config.firmaObligatoria && ctx.FIRMA_PUB);
    return r;
  }
  // Llave privada de firma de datos: se importa a mano en el modo administrador y se guarda cifrada. No viaja a ningún lado.
  const SIGN_KEY_FILE = path.join(app.getPath('userData'), 'firma-datos.key');
  function readSignKey() {
    try {
      return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(fs.readFileSync(SIGN_KEY_FILE)) : null;
    } catch {
      return null;
    }
  }
  ipcMain.handle('admin:signKeyStatus', async () => {
    if (!(await adminEligible())) throw new Error('Tu cuenta no tiene permiso de administrador.');
    return { enabled: !!ctx.FIRMA_PUB, mandatory: !!config.firmaObligatoria, imported: !!readSignKey() };
  });
  ipcMain.handle('admin:signKeyImport', async () => {
    if (!(await adminEligible())) throw new Error('Tu cuenta no tiene permiso de administrador.');
    if (!ctx.FIRMA_PUB) throw new Error('Este launcher no trae llave pública de firma.');
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Este equipo no puede guardar la llave de forma cifrada.');
    const res = await dialog.showOpenDialog(ctx.mainWindow, { title: 'Elige la llave privada de firma (.pem)', properties: ['openFile'], filters: [{ name: 'Llave PEM', extensions: ['pem'] }] });
    if (res.canceled || !res.filePaths[0]) return { imported: !!readSignKey(), canceled: true };
    const stat = fs.statSync(res.filePaths[0]);
    if (stat.size > 4096) throw new Error('Ese archivo no parece una llave de firma.');
    const pem = fs.readFileSync(res.filePaths[0], 'utf8');
    if (!firmaLib.llaveCoincide(pem, ctx.FIRMA_PUB)) throw new Error('Esa llave no corresponde a la llave pública de este launcher.');
    fs.writeFileSync(SIGN_KEY_FILE, safeStorage.encryptString(pem));
    return { imported: true };
  });
  async function requireAdmin() {
    if (!(await adminEligible())) throw new Error('Tu cuenta no tiene permiso de administrador. Inicia sesión con tu cuenta premium autorizada.');
    const r = gh();
    r.byline = ctx.session && ctx.session.name ? ctx.session.name : ''; // el mensaje del cambio dice quién lo hizo
    const c = await checkAdminCached(r);
    if (!c.canPush) throw new Error('Ese token no tiene permiso de escritura en el repositorio.');
    return r;
  }
  // La comprobación de escritura crea y borra una rama temporal en GitHub: se hace una vez cada 10 minutos por token
  // (y las peticiones simultáneas comparten la misma), no en cada acción del administrador.
  let adminCheckCache = null;
  function checkAdminCached(r) {
    const fresh = adminCheckCache && adminCheckCache.token === r.token && Date.now() - adminCheckCache.at < 10 * 60000;
    if (!fresh) {
      const entry = { token: r.token, at: Date.now(), promise: null };
      entry.promise = r.check().then((c) => {
        if (!c.canPush && adminCheckCache === entry) adminCheckCache = null;
        return c;
      }, (err) => {
        if (adminCheckCache === entry) adminCheckCache = null;
        throw err;
      });
      adminCheckCache = entry;
    }
    return adminCheckCache.promise;
  }

  // Invitar a otra persona como colaboradora de GitHub, para que publique con su propio token (sin compartir el tuyo).
  ipcMain.handle('admin:invite', async (_e, user) => {
    const r = await requireAdmin();
    const name = String(user || '').trim();
    try {
      const out = await r.inviteCollaborator(name);
      return { ok: true, ...out, user: name };
    } catch (err) {
      // El token normal no puede invitar (hace falta el permiso "Administration"): se abre la página de GitHub.
      return { ok: false, user: name, message: String(err.message || err), url: `https://github.com/${r.owner}/${r.repo}/settings/access` };
    }
  });

  /* ---------- plugins propios de Nova PX (el administrador los sube; los bloqueados van cifrados) ---------- */
  const PLUGIN_TAG = 'plugins-nova';
  let pendingPlugin = null;
  const pluginPw = new Map(); // contraseña de la biblioteca, solo en memoria durante la sesión
  const pluginsNow = async (r) => pluginLib.sanitizeLibrary((((await r.getJson('data/plugins.json').catch(() => null)) || {}).data) || {});
  async function publishPluginLib(r, library, stale, message) {
    if (stale.length) {
      const release = await r.ensureRelease(PLUGIN_TAG, 'Plugins de Nova PX');
      for (const name of stale) await r.deleteAsset(release, name);
    }
    await r.putJson('data/plugins.json', library, message);
    remember('plugins', library);
  }
  ipcMain.handle('admin:pluginPick', async () => {
    await requireAdmin();
    const res = await dialog.showOpenDialog(ctx.mainWindow, { title: 'Elige el plugin (.jar)', properties: ['openFile'], filters: [{ name: 'Plugin de Minecraft', extensions: ['jar'] }] });
    if (res.canceled || !res.filePaths[0]) return null;
    const file = res.filePaths[0];
    if (fs.statSync(file).size > pluginLib.MAX_BYTES) throw new Error(`El plugin pesa más de ${Math.round(pluginLib.MAX_BYTES / 1048576)} MB.`);
    pendingPlugin = { file: path.basename(file), data: fs.readFileSync(file) };
    return { file: pendingPlugin.file, size: pendingPlugin.data.length };
  });
  ipcMain.handle('admin:pluginList', async () => {
    const r = await requireAdmin();
    return pluginsNow(r);
  });
  ipcMain.handle('admin:pluginPublish', async (_e, p = {}) => {
    const r = await requireAdmin();
    if (!pendingPlugin) throw new Error('Primero elige el archivo .jar.');
    const cur = await pluginsNow(r);
    const built = pluginLib.buildPlugin({
      name: p.name, description: p.description, info: p.info, image: p.image, creator: p.creator, links: p.links, file: pendingPlugin.file, data: pendingPlugin.data,
      locked: !!p.locked, password: typeof p.password === 'string' ? p.password : '', previousLock: cur.lock, baseUrl: r.downloadBase(PLUGIN_TAG)
    });
    const release = await r.ensureRelease(PLUGIN_TAG, 'Plugins de Nova PX');
    await r.uploadAsset(release, built.asset.name, built.asset.data);
    const next = pluginLib.upsert(cur, built.entry, built.lock);
    await publishPluginLib(r, next.library, next.staleAssets, `Plugin: ${built.entry.name}${built.entry.locked ? ' (bloqueado)' : ''} (desde el launcher)`);
    pendingPlugin = null;
    return next.library;
  });
  ipcMain.handle('admin:pluginSetLock', async (_e, id, locked, password) => {
    const r = await requireAdmin();
    const cur = await pluginsNow(r);
    const entry = cur.plugins.find((x) => x.id === id);
    if (!entry) throw new Error('Ese plugin no está en la biblioteca.');
    if (!!locked === entry.locked) return cur;
    const pw = typeof password === 'string' ? password : '';
    const data = await pluginLib.fetchPlugin({ entry, lock: cur.lock, password: pw, download: downloadBuffer });
    const built = pluginLib.buildPlugin({ name: entry.name, description: entry.description, info: entry.info, image: entry.image, creator: entry.creator, links: entry.links, file: entry.file, data, locked: !!locked, password: pw, previousLock: cur.lock, baseUrl: r.downloadBase(PLUGIN_TAG) });
    const release = await r.ensureRelease(PLUGIN_TAG, 'Plugins de Nova PX');
    await r.uploadAsset(release, built.asset.name, built.asset.data);
    const next = pluginLib.upsert(cur, built.entry, built.lock);
    await publishPluginLib(r, next.library, next.staleAssets, `Plugin ${built.entry.name}: ${locked ? 'bloqueado' : 'público'} (desde el launcher)`);
    return next.library;
  });
  ipcMain.handle('admin:pluginSaveInfo', async (_e, id, fields) => {
    const r = await requireAdmin();
    const next = pluginLib.updateInfo(await pluginsNow(r), String(id), fields || {});
    await publishPluginLib(r, next.library, [], `Plugin ${id}: información (desde el launcher)`);
    return next.library;
  });
  ipcMain.handle('admin:pluginRemove', async (_e, id) => {
    const r = await requireAdmin();
    const next = pluginLib.remove(await pluginsNow(r), String(id));
    await publishPluginLib(r, next.library, next.staleAssets, `Plugin quitado: ${id} (desde el launcher)`);
    return next.library;
  });

  ipcMain.handle('admin:status', async () => {
    const eligible = await adminEligible();
    if (!eligible) return { admin: false, eligible: false };
    if (!readAdminToken()) return { admin: false, eligible: true };
    try {
      const c = await checkAdminCached(gh());
      adminChecked = c.canPush;
      const info = await adminPerms();
      return { admin: c.canPush, eligible: true, repo: c.fullName, rol: info ? info.rol : null, permisos: info ? [...info.permisos] : [] };
    } catch (err) {
      return { admin: false, eligible: true, error: err.message };
    }
  });
  ipcMain.handle('admin:login', async (_e, token) => {
    if (!(await adminEligible())) throw new Error('Tu cuenta no tiene permiso de administrador.');
    const t = cleanStr(token, 300).trim();
    if (!/^[A-Za-z0-9_]{20,300}$/.test(t)) throw new Error('Ese token no tiene el formato de un token de GitHub.');
    const r = new GithubRepo({ ...repoFromConfig(), token: t });
    const c = await r.check();
    if (!c.canPush) throw new Error('Ese token puede ver el repositorio pero no escribir en él. Si es un token fine-grained, dale "Contents: Read and write"; si eres colaborador del repositorio de otra persona, usa un token classic con el permiso public_repo.');
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Este equipo no puede guardar el token de forma cifrada, así que no se activa el modo administrador.');
    fs.writeFileSync(ADMIN_FILE, safeStorage.encryptString(t));
    adminToken = t;
    return { admin: true, repo: c.fullName };
  });
  // Clave del contador de usuarios (la que pusiste como ADMIN_KEY en Cloudflare). Se guarda cifrada, como el token.
  const USERS_KEY_FILE = path.join(app.getPath('userData'), 'users.key');
  function readUsersKey() {
    try {
      return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(fs.readFileSync(USERS_KEY_FILE)) : null;
    } catch {
      return null;
    }
  }
  async function usersCall(method, pathname) {
    if (!(await adminEligible())) throw new Error('Tu cuenta no tiene permiso de administrador.');
    if (!USAGE_URL) throw new Error('Falta la dirección del contador (telemetryUrl en config/launcher.config.json).');
    const key = readUsersKey();
    if (!key) throw new Error('NO_KEY');
    const res = await fetch(`${USAGE_URL}${pathname}`, { method, headers: { Authorization: `Bearer ${key}` } });
    if (res.status === 401) throw new Error('La clave del contador no es correcta.');
    if (!res.ok) throw new Error(`El contador respondió ${res.status}.`);
    return res.json();
  }
  ipcMain.handle('admin:usersKey', async (_e, key) => {
    if (!(await adminEligible())) throw new Error('Tu cuenta no tiene permiso de administrador.');
    const k = cleanStr(key, 200).trim();
    if (k.length < 16) throw new Error('La clave debe tener al menos 16 caracteres.');
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Este equipo no puede guardar la clave de forma cifrada.');
    fs.writeFileSync(USERS_KEY_FILE, safeStorage.encryptString(k));
  });
  ipcMain.handle('admin:users', async () => {
    const r = await usersCall('GET', '/users');
    const users = (r.users || []).map((u) => ({ id: String(u.id), nick: String(u.nick || ''), premium: !!u.premium, version: String(u.version || ''), os: String(u.os || ''), first: Number(u.first) || 0, last: Number(u.last) || 0, count: Number(u.count) || 0 }));
    // Quién está en línea ahora (el Worker lo sabe por el latido de cada launcher). Si el Worker no lo ofrece, queda en null.
    let online = null;
    try { const o = await usersCall('GET', '/online'); if (Array.isArray(o.online)) online = o.online.slice(0, 500).map((x) => ({ nick: String(x.nick || '').slice(0, 16), playing: !!x.playing })); } catch {}
    const marked = online ? telemetry.markOnline(users, online) : users.map((u) => ({ ...u, online: false, playing: false }));
    return { users: marked, summary: { ...telemetry.summarize(users), onlineNow: online ? marked.filter((u) => u.online).length : null }, onlineKnown: !!online };
  });
  ipcMain.handle('admin:userDelete', async (_e, id) => {
    if (!/^[0-9a-f-]{36}$/.test(String(id))) throw new Error('Id no válido.');
    await usersCall('DELETE', `/users/${id}`);
  });
  ipcMain.handle('admin:logout', () => {
    fs.rmSync(USERS_KEY_FILE, { force: true });
    adminToken = null;
    fs.rmSync(ADMIN_FILE, { force: true });
    fs.rmSync(SIGN_KEY_FILE, { force: true });
  });
  ipcMain.handle('admin:load', async () => {
    const r = await requireAdmin();
    const get = async (n) => ((await r.getJson(`data/${n}.json`)) || {}).data;
    return { launcher: remote.sanitize(await get('launcher')), recommended: remote.sanitizeRecommended(await get('recommended')), manifest: (await get('manifest')) || {}, team: (await get('team')) || [], news: (await get('news')) || [], ads: adminLib.sanitizeAds(await get('ads')), events: (await get('events')) || [], admins: (await get('admins')) || [], owners: config.adminOwners || [] };
  });
  // Apariencia, ajustes, avisos y control remoto: todo en data/launcher.json.
  // Las secciones visibles del launcher (features.hide) solo las cambia el dueño. Para cualquier otro rol se
  // comparan con lo publicado en GitHub: al guardar, un cambio se rechaza; al restaurar, se conservan las actuales.
  async function ownerOnlyHide(r, clean, { keep } = {}) {
    const info = await adminPerms();
    if (info && info.rol === 'dueno') return clean;
    let published;
    try { published = remote.sanitize(((await r.getJson('data/launcher.json')) || {}).data).features.hide; } catch {
      throw new Error('No se pudo leer la configuración publicada. Inténtalo de nuevo.');
    }
    return remote.hideForRole(false, published, clean, { keep });
  }
  ipcMain.handle('admin:saveLauncher', async (_e, raw) => {
    const r = await requireAdmin();
    const clean = await ownerOnlyHide(r, remote.sanitize(raw));
    await r.putJson('data/launcher.json', clean, 'Configuración del launcher actualizada (desde el launcher)');
    remember('launcher', clean);
    ctx.remoteCfg = clean;
    send('remote:changed', ctx.remoteCfg);
    return clean;
  });
  ipcMain.handle('admin:saveRecommended', async (_e, list) => {
    const r = await requireAdmin();
    const clean = remote.sanitizeRecommended(list);
    await r.putJson('data/recommended.json', clean, 'Modpacks recomendados actualizados (desde el launcher)');
    remember('recommended', clean);
    return clean;
  });
  // Historial y "deshacer": versiones anteriores de lo que se publicó (solo archivos seguros de restaurar).
  const RESTORABLE = ['launcher', 'news', 'events', 'team', 'recommended', 'ads', 'capas'];
  const restorable = (name) => {
    if (!RESTORABLE.includes(name)) throw new Error('Ese archivo no se puede restaurar desde aquí.');
    return `data/${name}.json`;
  };
  ipcMain.handle('admin:history', async (_e, name) => {
    const r = await requireAdmin();
    await needFilePerm(name);
    return r.history(restorable(name), 15);
  });
  ipcMain.handle('admin:restore', async (_e, name, sha) => {
    const r = await requireAdmin();
    await needFilePerm(name);
    const file = restorable(name);
    const old = await r.jsonAt(file, sha);
    let clean = { launcher: remote.sanitize, recommended: remote.sanitizeRecommended, news: adminLib.sanitizeNews, events: adminLib.sanitizeEvents, team: adminLib.sanitizeTeam, ads: adminLib.sanitizeAds }[name](old);
    if (name === 'launcher') clean = await ownerOnlyHide(r, clean, { keep: true });
    await r.putJson(file, clean, `Restaurado ${name} a la versión ${String(sha).slice(0, 7)} (desde el launcher)`);
    remember(name === 'recommended' ? 'recommended' : name, clean);
    if (name === 'launcher') { ctx.remoteCfg = clean; send('remote:changed', ctx.remoteCfg); }
    return clean;
  });
  // Biblioteca de eventos del panel (borradores y eventos pasados). No la leen los jugadores.
  ipcMain.handle('admin:evlibList', async () => {
    const r = await requireAdmin();
    return adminLib.sanitizeEventLibrary((await r.getJson('data/biblioteca-eventos.json') || {}).data);
  });
  ipcMain.handle('admin:evlibSave', async (_e, list) => {
    const r = await requireAdmin();
    const clean = adminLib.sanitizeEventLibrary(list);
    await r.putJson('data/biblioteca-eventos.json', clean, 'Biblioteca de eventos actualizada (desde el launcher)');
    return clean;
  });
  ipcMain.handle('admin:saveTeam', async (_e, list) => {
    const r = await requireAdmin();
    const clean = adminLib.sanitizeTeam(list);
    await r.putJson('data/team.json', clean, 'Equipo actualizado (desde el launcher)');
    remember('team', clean);
    return clean;
  });
  // Dar o quitar permiso: se resuelve el uuid del nick en Mojang (así no sirve un nick prestado).
  ipcMain.handle('admin:resolveNick', async (_e, nick) => {
    const n = cleanStr(nick, 16).trim();
    if (!/^[A-Za-z0-9_]{1,16}$/.test(n)) throw new Error('Ese nick no es válido.');
    let found;
    try {
      found = await fetchJson(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(n)}`);
    } catch {
      throw new Error('No se pudo comprobar ese nick. Debe ser una cuenta premium y necesitas internet.');
    }
    if (!found || !found.id) throw new Error('Ese nick no es una cuenta premium.');
    return { nick: found.name, uuid: found.id };
  });
  /* ---------- cambios de nick y advertencias (solo administrador) ---------- */
  const nickLib = require('../nicks');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function mojangByNick(n) {
    try { const f = await fetchJson(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(n)}`); return f && f.id ? { uuid: String(f.id).toLowerCase(), name: f.name } : { missing: true }; } catch (e) { return /HTTP (404|204)|Unexpected end of JSON/i.test(String(e && e.message)) ? { missing: true } : null; }
  }
  async function mojangByUuid(uuid) {
    try { const f = await fetchJson(`https://sessionserver.mojang.com/session/minecraft/profile/${uuid}`); return f && f.name ? { uuid, name: f.name } : null; } catch { return null; }
  }
  const readAdminJson = async (r, n, fb) => { try { const g = await r.getJson(`data/${n}.json`); return g && g.data != null ? g.data : fb; } catch { return fb; } };
  ipcMain.handle('admin:warnings', async () => {
    const r = await requireAdmin();
    return nickLib.sanitizeWarnings(await readAdminJson(r, 'warnings', []));
  });
  // Revisa los nicks que salen en eventos y equipo. Si alguien cambió de nick, se actualiza al nuevo (nick y skin) y queda un aviso para que un admin lo revise.
  ipcMain.handle('admin:nickScan', async () => {
    const r = await requireAdmin();
    const events = await readAdminJson(r, 'events', []);
    const team = await readAdminJson(r, 'team', []);
    const nicks = nickLib.sanitizeMap(await readAdminJson(r, 'nicks', { map: {} }));
    let warnings = nickLib.sanitizeWarnings(await readAdminJson(r, 'warnings', []));
    const list = nickLib.scanOrder(nickLib.collect(events, team), nicks.map).slice(0, 150);
    let changed = false; let added = 0; let failed = 0;
    const now = new Date().toISOString();
    const warn = (w) => { warnings.unshift({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: now, status: 'open', ...w }); added++; };
    for (const it of list) {
      const key = it.nick.toLowerCase();
      const known = nicks.map[key];
      if (known) {
        const cur = await mojangByUuid(known.uuid);
        if (!cur) { failed++; await sleep(150); continue; }
        nicks.map[key] = { ...known, at: Date.now() }; changed = true;
        if (cur.name.toLowerCase() !== known.name.toLowerCase()) {
          warn({ kind: 'rename', nick: it.nick, from: known.name, to: cur.name, where: it.where });
          nicks.map[key] = { ...nicks.map[key], name: cur.name };
        }
      } else {
        const f = await mojangByNick(it.nick);
        if (!f) failed++;
        else if (f.missing) {
          if (!warnings.some((w) => w.kind === 'missing' && w.nick.toLowerCase() === key && w.status === 'open')) { warn({ kind: 'missing', nick: it.nick, where: it.where }); changed = true; }
        } else { nicks.map[key] = { uuid: f.uuid, name: f.name, at: Date.now() }; changed = true; }
      }
      await sleep(180);
    }
    if (changed) {
      warnings = nickLib.trimWarnings(warnings);
      await r.putJson('data/nicks.json', nicks, 'Nicks actualizados (revisión automática desde el launcher)');
      if (added) { await r.putJson('data/warnings.json', warnings, 'Advertencias de nicks (desde el launcher)'); remember('nicks', nicks); }
    }
    return { warnings, scanned: list.length, failed, added };
  });
  // Acción sobre un aviso: ok (revisado), hide (quitar a esa persona del launcher) o assign (para "no encontrado": indicar su nick actual).
  ipcMain.handle('admin:warningAct', async (_e, id, action, value) => {
    const r = await requireAdmin();
    let warnings = nickLib.sanitizeWarnings(await readAdminJson(r, 'warnings', []));
    const nicks = nickLib.sanitizeMap(await readAdminJson(r, 'nicks', { map: {} }));
    const w = warnings.find((x) => x.id === cleanStr(id, 40));
    if (!w) throw new Error('Ese aviso ya no existe.');
    const key = w.nick.toLowerCase();
    if (action === 'ok') w.status = 'ok';
    else if (action === 'hide') {
      const e = nicks.map[key];
      if (e) nicks.map[key] = { ...e, hidden: true };
      else {
        const f = await mojangByNick(w.nick);
        if (f && f.uuid) nicks.map[key] = { uuid: f.uuid, name: f.name, hidden: true };
        else throw new Error('No se pudo ocultar: ese nick no se encontró en Mojang. Asígnale primero su nick actual.');
      }
      w.status = 'hidden';
    } else if (action === 'assign') {
      const n = cleanStr(value, 16).trim();
      if (!nickLib.NICK_RE.test(n)) throw new Error('Ese nick no es válido.');
      const f = await mojangByNick(n);
      if (!f || !f.uuid) throw new Error('Ese nick no es una cuenta premium.');
      nicks.map[key] = { uuid: f.uuid, name: f.name };
      w.status = 'assigned'; w.to = f.name;
    } else throw new Error('Acción no válida.');
    warnings = nickLib.trimWarnings(warnings);
    await r.putJson('data/nicks.json', nicks, 'Nicks actualizados (desde el launcher)');
    await r.putJson('data/warnings.json', warnings, 'Advertencias de nicks (desde el launcher)');
    remember('nicks', nicks);
    return { warnings };
  });
  ipcMain.handle('admin:saveAdmins', async (_e, list) => {
    const r = await requireAdmin();
    const clean = adminLib.sanitizeAdmins(list);
    await r.putJson('data/admins.json', clean, 'Permisos de administrador actualizados (desde el launcher)');
    return clean;
  });
  ipcMain.handle('admin:saveEvents', async (_e, list) => {
    const r = await requireAdmin();
    const clean = adminLib.sanitizeEvents(list);
    await r.putJson('data/events.json', clean, 'Historial de eventos actualizado (desde el launcher)');
    remember('events', clean);
    return clean;
  });
  // Elige una imagen, la valida por sus bytes (máx. 3 MB) y la sube a data/images del repositorio.
  async function uploadAdminImage(r, label, buf) {
    if (buf.length > adminLib.MAX_IMAGE) throw new Error('La imagen pesa más de 3 MB. Redúcela y vuelve a intentarlo.');
    const kind = adminLib.imageKind(buf);
    if (!kind) throw new Error('Ese archivo no es una imagen PNG, JPG o WEBP válida.');
    const name = `${modpacks.slugify(cleanStr(label, 60) || 'evento')}-${Date.now().toString(36)}.${kind}`;
    send('modpack:progress', { text: 'Subiendo la imagen…' });
    await r.putFile(`data/images/${name}`, buf, `Imagen del evento: ${name} (desde el launcher)`);
    const mime = kind === 'jpg' ? 'image/jpeg' : `image/${kind}`;
    return { path: `images/${name}`, preview: `data:${mime};base64,${buf.toString('base64')}` };
  }
  // Con opts.crop la imagen no se sube todavía: se devuelve para que el administrador la recorte (Instagram, X…) y luego se sube con admin:uploadImage.
  ipcMain.handle('admin:pickImage', async (_e, label, opts) => {
    const r = await requireAdmin();
    const res = await dialog.showOpenDialog(ctx.mainWindow, { title: 'Elige la imagen', properties: ['openFile'], filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
    if (res.canceled) return null;
    const buf = fs.readFileSync(res.filePaths[0]);
    if (buf.length > 12 * 1024 * 1024) throw new Error('La imagen pesa demasiado (máx. 12 MB para recortarla).');
    const kind = adminLib.imageKind(buf);
    if (!kind) throw new Error('Ese archivo no es una imagen PNG, JPG o WEBP válida.');
    if (opts && opts.crop) return { raw: `data:${kind === 'jpg' ? 'image/jpeg' : `image/${kind}`};base64,${buf.toString('base64')}`, kind };
    return uploadAdminImage(r, label, buf);
  });
  ipcMain.handle('admin:uploadImage', async (_e, label, dataUrl) => {
    const r = await requireAdmin();
    const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
    if (!m) throw new Error('La imagen recortada no es válida.');
    return uploadAdminImage(r, label, Buffer.from(m[2], 'base64'));
  });

  /* ---------- avisos a Discord y atajo a X (solo administrador) ---------- */
  const HOOK_FILE = path.join(app.getPath('userData'), 'discord.hook');
  function readHook() {
    try { return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(fs.readFileSync(HOOK_FILE)) : null; } catch { return null; }
  }
  ipcMain.handle('social:status', async () => { await requireAdmin(); return { hasWebhook: !!readHook() }; });
  ipcMain.handle('social:setWebhook', async (_e, url) => {
    await requireAdmin();
    const u = String(url || '').trim();
    if (!social.validWebhook(u)) throw new Error('Esa no parece una dirección de webhook de Discord (empieza con https://discord.com/api/webhooks/).');
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Este equipo no puede guardar el webhook de forma cifrada.');
    fs.writeFileSync(HOOK_FILE, safeStorage.encryptString(u));
    return true;
  });
  ipcMain.handle('social:clearWebhook', async () => { await requireAdmin(); try { fs.unlinkSync(HOOK_FILE); } catch {} return true; });
  ipcMain.handle('social:post', async (_e, p = {}) => {
    await requireAdmin();
    const hook = readHook();
    if (!hook) throw new Error('Primero guarda el webhook de Discord en Control.');
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    try {
      return await social.post((u, o) => fetch(u, { ...o, signal: ctl.signal }), hook, social.buildPayload({
        title: cleanStr(p.title, 250), text: cleanStr(p.text, 3500), image: cleanStr(p.image, 500), link: cleanStr(p.link, 500), footer: 'Enviado desde el launcher de Nova PX'
      }));
    } finally { clearTimeout(timer); }
  });
  ipcMain.handle('social:xShare', async (_e, p = {}) => {
    await requireAdmin();
    await shell.openExternal(social.xShareUrl(cleanStr(p.text, 260), cleanStr(p.link, 500)));
    return true;
  });

  ipcMain.handle('admin:saveAds', async (_e, list) => {
    const r = await requireAdmin();
    const clean = adminLib.sanitizeAds(list);
    await r.putJson('data/ads.json', clean, 'Publicidad actualizada (desde el launcher)');
    remember('ads', clean);
    return clean;
  });
  // Vistas y clics de cada anuncio: solo un contador anónimo (id del anuncio), sin nick ni id de instalación.
  const adSeen = new Set();
  ipcMain.handle('ads:track', async (_e, id, kind) => {
    const adId = cleanStr(id, 40);
    if (!USAGE_URL || !/^[a-z0-9-]{1,40}$/.test(adId) || !['v', 'c'].includes(kind)) return false;
    if (!readSettings().shareUsage || !ctx.remoteCfg.features.usageCounter) return false;
    if (kind === 'v') { if (adSeen.has(adId)) return true; adSeen.add(adId); }
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 5000);
      await fetch(`${USAGE_URL}/ads/track`, { method: 'POST', body: JSON.stringify({ id: adId, k: kind }), headers: { 'Content-Type': 'application/json' }, signal: ctl.signal });
      clearTimeout(t);
      return true;
    } catch { return false; }
  });
  ipcMain.handle('admin:adsStats', async () => {
    const r = await usersCall('GET', '/ads/stats');
    const out = {};
    for (const [id, v] of Object.entries(r.ads || {})) out[String(id).slice(0, 40)] = { v: Number(v.v) || 0, c: Number(v.c) || 0 };
    return out;
  });
  // Capas propias: dibujo de 10x16 y quién la puede usar (lib/capas-propias.js; el Worker lo vuelve a comprobar).
  ipcMain.handle('admin:saveCapas', async (_e, list) => {
    if (!Array.isArray(list) || list.length > capasPropias.MAX_CAPAS) throw new Error('Lista de capas no válida.');
    const r = await requireAdmin();
    const clean = capasPropias.sanitize(list);
    await r.putJson('data/capas.json', clean, 'Capas propias actualizadas (desde el launcher)');
    remember('capas', clean);
    return clean;
  });
  ipcMain.handle('admin:saveNews', async (_e, list) => {
    const r = await requireAdmin();
    const clean = adminLib.sanitizeNews(list);
    await r.putJson('data/news.json', clean, 'Noticias actualizadas (desde el launcher)');
    remember('news', clean);
    return clean;
  });

  function enabledMods(root) {
    const dir = path.join(root, 'mods');
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.jar$/i.test(f)).sort() : [];
    return { dir, files, bytes: files.reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0) };
  }
  ipcMain.handle('admin:packSummary', (_e, id) => {
    const { entry, root } = packRoot(id);
    const m = enabledMods(root);
    return { title: entry.title, emoji: entry.emoji || '', icon: entry.icon || '', mcVersion: entry.mcVersion, loader: (entry.loader && entry.loader.type) || 'vanilla', mods: m.files.length, bytes: m.bytes };
  });

  // Publica el evento completo en un solo paso: datos del evento + (opcional) los mods activos de una instancia, cifrados.
  let publishing = false;
  ipcMain.handle('admin:publishEvent', async (_e, p = {}) => {
    if (publishing) throw new Error('Ya se está publicando.');
    if (ctx.launching) throw new Error('Cierra Minecraft antes de publicar.');
    publishing = true;
    const progress = (text, done, total) => send('modpack:progress', { text, done, total });
    try {
      const r = await requireAdmin();
      const cur = ((await r.getJson('data/manifest.json')) || {}).data || {};
      const form = { ...(p.form || {}) };
      let pack = null;
      if (p.id) {
        pack = packRoot(p.id);
        form.minecraftVersion = pack.entry.mcVersion;
        form.loader = { type: pack.entry.loader.type, version: pack.entry.loader.version || '' };
      }
      const merged = adminLib.mergeManifest(cur, form);
      let result = { mods: 0 };
      if (pack) {
        const { dir, files } = enabledMods(pack.root);
        if (!files.length) throw new Error('Esa instancia no tiene mods activos para publicar.');
        const eventId = (merged.event && merged.event.id) || modpacks.slugify(merged.event.name || 'evento');
        const tag = `evento-${eventId}`.slice(0, 60);
        progress('Cifrando los mods…');
        // config/ de la instancia (FancyMenu, layouts…), hasta 40 MB, sin logs.
        const extras = [];
        let extraBytes = 0;
        const walk = (abs, rel) => {
          for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
            const a = path.join(abs, e.name), r = `${rel}/${e.name}`;
            if (e.isDirectory()) walk(a, r);
            else if (e.isFile() && !/\.(log|lock|tmp)$/i.test(e.name)) {
              const data = fs.readFileSync(a);
              extraBytes += data.length;
              if (extraBytes > 40 * 1024 * 1024) throw new Error('La carpeta config de la instancia pesa más de 40 MB.');
              extras.push({ rel: r, data });
            }
          }
        };
        try { walk(path.join(pack.root, 'config'), 'config'); } catch (err) { if (err && err.code !== 'ENOENT') throw err; }
        const built = adminLib.buildProtectedEvent({
          extras,
          jars: files.map((file) => ({ file, data: fs.readFileSync(path.join(dir, file)) })),
          password: typeof p.password === 'string' ? p.password : '', previous: cur.protected, baseUrl: r.downloadBase(tag)
        });
        const release = await r.ensureRelease(tag, `Modpack ${merged.event.name || eventId}`);
        let n = 0;
        for (const a of built.assets) {
          progress(`Subiendo ${a.name} (${n + 1} de ${built.assets.length})…`, n, built.assets.length);
          await r.uploadAsset(release, a.name, a.data);
          n++;
        }
        merged.protected = built.envelope;
        merged.mods = [];
        result = { mods: files.length, config: built.extraCount, tag, sameSalt: built.reusedSalt };
      }
      progress('Publicando datos del evento…');
      await r.putJson('data/manifest.json', merged, `Evento: ${merged.event.name}${pack ? `, ${result.mods} mods` : ''} (desde el launcher)`);
      remember('manifest', merged);
      progress('Listo');
      return { ...result, name: merged.event.name, active: !!merged.event.active, manifest: merged };
    } finally {
      publishing = false;
    }
  });

  /* Contraseña de instalación (administrador): comprobarla, generarla y, si el administrador quiere, recordarla cifrada en este equipo. */
  const ADMIN_PASS_FILE = () => path.join(app.getPath('userData'), 'admin-pass.bin');
  ipcMain.handle('admin:passwordCheck', async (_e, password) => {
    const r = await requireAdmin();
    const cur = ((await r.getJson('data/manifest.json')) || {}).data || {};
    if (!pcrypto.isEnvelope(cur.protected)) return { state: 'none' };
    return { state: adminLib.sameAsBefore(cur.protected, typeof password === 'string' ? password : '') ? 'ok' : 'wrong' };
  });
  ipcMain.handle('admin:passwordSaved', async () => {
    await requireAdmin();
    if (!safeStorage.isEncryptionAvailable()) return { available: false, password: '' };
    try { return { available: true, password: safeStorage.decryptString(fs.readFileSync(ADMIN_PASS_FILE())) }; } catch { return { available: true, password: '' }; }
  });
  ipcMain.handle('admin:passwordRemember', async (_e, p = {}) => {
    await requireAdmin();
    if (!p.remember) { try { fs.unlinkSync(ADMIN_PASS_FILE()); } catch {} return false; }
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Este equipo no permite guardar la contraseña de forma segura.');
    const pw = typeof p.password === 'string' ? p.password : '';
    if (pcrypto.passwordProblem(pw)) throw new Error(pcrypto.passwordProblem(pw));
    fs.writeFileSync(ADMIN_PASS_FILE(), safeStorage.encryptString(pw));
    return true;
  });

  // Cambia solo el estado del evento (Próximamente / Activo / Finalizado) sin volver a subir mods.
  ipcMain.handle('admin:setEventState', async (_e, state) => {
    const st = ['soon', 'active', 'ended'].includes(state) ? state : null;
    if (!st) throw new Error('Estado no válido.');
    const r = await requireAdmin();
    const cur = ((await r.getJson('data/manifest.json')) || {}).data || {};
    const merged = adminLib.mergeManifest(cur, { status: st });
    await r.putJson('data/manifest.json', merged, `Estado del evento: ${st} (desde el launcher)`);
    remember('manifest', merged);
    return { status: st, name: (merged.event && merged.event.name) || '', manifest: merged };
  });

  return { adminEligible, adminPerms, pluginPw, requireAdmin, usersCall };
};
