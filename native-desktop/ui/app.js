/* global window, document */
'use strict';
const invoke = window.__TAURI__?.core?.invoke;
const theme = document.getElementById('theme');
const allowedThemes = ['system', 'dark', 'light'];
function applyTheme(value, persist = true) {
  const selected = allowedThemes.includes(value) ? value : 'system';
  theme.value = selected;
  if (selected === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = selected;
  if (persist) {
    try { window.localStorage.setItem('nova-desktop-theme', selected); } catch { /* storage unavailable */ }
  }
}
let initialTheme = 'system';
try { initialTheme = window.localStorage.getItem('nova-desktop-theme'); } catch { /* use system */ }
applyTheme(initialTheme, false);
theme.addEventListener('change', () => applyTheme(theme.value));
const navigation = Array.from(document.querySelectorAll('.sidebar nav a'));
const pages = navigation.map(link => document.getElementById(link.hash.slice(1)));
function showPage(hash = window.location.hash) {
  const page = pages.find(item => '#' + item.id === hash) || pages[0];
  for (const item of pages) item.hidden = item !== page;
  for (const link of navigation) {
    if (link.hash === '#' + page.id) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
  const accountShortcut = document.querySelector('.account-shortcut');
  if (page.id === 'account') accountShortcut.setAttribute('aria-current','location');
  else accountShortcut.removeAttribute('aria-current');
  const current = navigation.find(link => link.hash === '#' + page.id);
  document.getElementById('page-title').textContent = current?.dataset.title || current?.textContent.trim() || 'Inicio';
  return page;
}
const sectionNames = {home:'Inicio',engines:'Motores y versiones',profiles:'Perfiles',mission:'Mission Control',servers:'Servidores',host:'Nova Host',events:'Eventos',account:'Mi cuenta',modpacks:'Modpacks',downloads:'Descargas',runtime:'Java',diagnostics:'Diagnóstico',settings:'Configuración'};
for (const link of navigation) link.dataset.title = sectionNames[link.hash.slice(1)];
showPage();
const searchDialog = document.getElementById('search-dialog');
const searchInput = document.getElementById('search-input');
const searchResults = document.getElementById('search-results');
const searchTrigger = document.getElementById('quick-search');
function renderSearch() {
  const query = searchInput.value.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  searchResults.replaceChildren();
  for (const link of navigation) {
    const name = link.dataset.title;
    if (!name.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'').includes(query)) continue;
    const result = document.createElement('button');
    result.type = 'button';
    result.className = 'search-item';
    result.textContent = name;
    result.addEventListener('click', () => {
      searchDialog.close();
      window.location.hash = link.hash;
      showPage(link.hash);
      document.getElementById('main-content').focus();
    });
    searchResults.append(result);
  }
  if (!searchResults.childElementCount) searchResults.textContent = 'No hay coincidencias.';
}
function openSearch() {
  if (searchDialog.open) return;
  searchInput.value = '';
  renderSearch();
  searchDialog.showModal();
  searchInput.focus();
}
searchTrigger.addEventListener('click',openSearch);
searchInput.addEventListener('input',renderSearch);
document.getElementById('search-close').addEventListener('click',() => searchDialog.close());
document.addEventListener('keydown',event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !event.altKey) {
    event.preventDefault();
    openSearch();
  }
});
window.addEventListener('hashchange', () => {
  // The skip link targets the main landmark, not another page.
  if (window.location.hash === '#main-content') return;
  showPage();
  document.getElementById('main-content').focus();
});
const accountInfo = document.getElementById('account-auth-info');
const accountDetails = document.getElementById('account-auth-details');
accountInfo.addEventListener('click', () => {
  accountDetails.hidden = !accountDetails.hidden;
  accountInfo.setAttribute('aria-expanded',String(!accountDetails.hidden));
  accountInfo.textContent = accountDetails.hidden ? 'Ver requisitos de conexión' : 'Ocultar requisitos de conexión';
});
// Native account center: only redacted snapshots and explicitly confirmed local logout.
const accountRefresh = document.getElementById('account-refresh');
const accountLogout = document.getElementById('account-logout');
const accountLogin = document.getElementById('account-login');
const accountRestore = document.getElementById('account-restore');
const accountResult = document.getElementById('account-result');
let nativeAccount = null, accountBusy = false, accountLogoutUnconfirmed = false;
function decodeAccount(rows) {
  if (!Array.isArray(rows) || rows.length !== 7 || !rows.every(v=>typeof v==='string')
    || rows[0] !== '1' || rows[6] !== 'blocked' || !['guest','active','expired'].includes(rows[1])
    || !['true','false'].includes(rows[5]) || !/^(0|[1-9][0-9]{0,4})$/.test(rows[4])
    || Number(rows[4]) > 86400) return null;
  if (rows[1] === 'guest') {
    if (rows[2] || rows[3] || rows[4] !== '0' || rows[5] !== 'false') return null;
  } else if (!/^[A-Za-z0-9_]{1,16}$/.test(rows[2]) || !/^[a-f0-9]{32}$/.test(rows[3])
    || /^0{32}$/.test(rows[3]) || (rows[1] === 'expired' && rows[4] !== '0')) return null;
  return {state:rows[1],name:rows[2],id:rows[3],seconds:Number(rows[4]),remembered:rows[5]==='true'};
}
function accountControls() {
  accountRefresh.disabled = !invoke || accountBusy;
  accountLogout.disabled = !invoke || accountBusy || (!accountLogoutUnconfirmed && (!nativeAccount || nativeAccount.state === 'guest'));
  // These capabilities are explicitly blocked by the native controller, not just hidden in UI.
  accountLogin.disabled = true;
  accountRestore.disabled = true;
}
function renderNativeAccount(rows) {
  const next = decodeAccount(rows);
  if (!next) throw new Error('Respuesta de cuenta inválida');
  nativeAccount = next;
  const guest = next.state === 'guest';
  const expired = next.state === 'expired';
  document.getElementById('account-state').textContent = guest ? 'Invitado' : expired ? 'Sesión caducada' : 'Perfil verificado';
  document.getElementById('account-shortcut-name').textContent = guest ? 'Invitado' : expired ? 'Sesión caducada' : next.name;
  document.getElementById('account-profile').textContent = guest ? 'Sin perfil confirmado.' : next.name;
  const uuid = document.getElementById('account-uuid');
  uuid.hidden = guest; uuid.textContent = guest ? '' : 'UUID: ' + next.id;
  const expiry = document.getElementById('account-expiry');
  expiry.hidden = guest;
  expiry.textContent = guest ? '' : expired ? 'La sesión debe renovarse.' : 'Vigencia al consultar: ' + Math.ceil(next.seconds / 60) + ' min';
  const saved = document.getElementById('account-saved');
  saved.hidden = guest; saved.textContent = guest ? '' : next.remembered ? 'Cuenta recordada en el almacén del sistema.' : 'Sesión solo en memoria.';
  accountControls();
}
function resetNativeAccount() {
  nativeAccount = null;
  document.getElementById('account-state').textContent = 'Estado no confirmado';
  document.getElementById('account-shortcut-name').textContent = 'Mi cuenta';
  document.getElementById('account-profile').textContent = 'No se pudo confirmar el perfil.';
  for (const id of ['account-uuid','account-expiry','account-saved']) {
    const element = document.getElementById(id);
    element.hidden = true; element.textContent = '';
  }
  accountControls();
}
async function runAccount(action) {
  if (!invoke || accountBusy || (action !== undefined && action !== 'logout')) return;
  if (action === 'logout') {
    if (!accountLogoutUnconfirmed && (!nativeAccount || nativeAccount.state === 'guest')) return;
    if (!window.confirm('¿Cerrar la sesión local y eliminar la credencial recordada de esta sesión, si existe?')) return;
  }
  accountBusy = true; accountControls(); accountResult.textContent = 'Consultando núcleo nativo…';
  try {
    const rows = action === 'logout' ? await invoke('account_action',{request:'logout',confirmed:true}) : await invoke('account_snapshot');
    renderNativeAccount(rows);
    if (action === 'logout') accountLogoutUnconfirmed = false;
    accountResult.textContent = action === 'logout' ? 'Sesión local cerrada.' : accountLogoutUnconfirmed
      ? 'Estado consultado; el cierre anterior sigue sin confirmarse. Reintenta cerrar sesión.' : 'Estado confirmado por Nova Native.';
  } catch {
    if (action === 'logout') accountLogoutUnconfirmed = true;
    resetNativeAccount();
    accountResult.textContent = action === 'logout'
      ? 'No se pudo confirmar el cierre completo. Si había una credencial guardada, comprueba su eliminación.'
      : 'No se pudo consultar el estado nativo. Actualiza antes de continuar.';
  } finally { accountBusy = false; accountControls(); }
}
accountRefresh.addEventListener('click',()=>runAccount());
accountLogout.addEventListener('click',()=>runAccount('logout'));
accountControls();
if (invoke) void runAccount();
else { resetNativeAccount(); accountResult.textContent = 'Vista previa sin núcleo nativo.'; }

const version = document.getElementById('version');
const javaResult = document.getElementById('java-result');
const profile = document.getElementById('profile');
const profileResult = document.getElementById('profile-result');
document.getElementById('java-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    if (!invoke) throw new Error('native unavailable');
    const java = await invoke('java_required', { version: version.value.trim() });
    javaResult.textContent = java ? 'Java requerido: ' + java : 'Versión no reconocida.';
  } catch { javaResult.textContent = 'Núcleo nativo no disponible.'; }
});
profile.value = JSON.stringify({schema:1,name:'Nova PvP',minecraft:'1.21.11',loader:'fabric',mods:[]},null,2);
document.getElementById('validate').addEventListener('click', async () => {
  try {
    if (!invoke) throw new Error('native unavailable');
    const valid = await invoke('validate_profile', { json: profile.value });
    profileResult.textContent = valid ? 'Perfil válido. No se instalaron archivos.' : 'Perfil inválido.';
  } catch { profileResult.textContent = 'Núcleo nativo no disponible.'; }
});

// Official signed configuration, strictly informational in this preview.
const officialNotices = document.getElementById('official-notices');
const officialServers = document.getElementById('official-servers');
const configStatus = document.getElementById('config-status');
const configRefresh = document.getElementById('config-refresh');
function configElement(tag,text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function renderOfficialConfig(rows) {
  officialNotices.replaceChildren();
  officialServers.replaceChildren();
  for (const row of rows) {
    if (row[0] === 'announcement' && row.length === 3) {
      const notice = document.createElement('article');
      notice.className = 'official-notice';
      notice.dataset.level = ['warn','danger'].includes(row[1]) ? row[1] : 'info';
      notice.append(configElement('strong','Anuncio oficial'),configElement('p',row[2] || 'Sin mensaje publicado.'));
      officialNotices.append(notice);
    } else if (row[0] === 'maintenance' && row.length === 2) {
      const notice = document.createElement('article');
      notice.className = 'official-notice';
      notice.dataset.level = 'warn';
      notice.append(configElement('strong','Mantenimiento anunciado'),configElement('p',row[1] || 'El servicio ha anunciado mantenimiento.'),configElement('small','Aviso informativo: esta vista no controla el lanzamiento.'));
      officialNotices.append(notice);
    } else if (row[0] === 'minimum' && row.length === 2) {
      const notice = document.createElement('article');
      notice.className = 'official-notice';
      notice.dataset.level = 'info';
      notice.append(configElement('strong','Versión mínima publicada: '+row[1]),configElement('small','El control de acceso sigue en el launcher estable.'));
      officialNotices.append(notice);
    } else if (row[0] === 'server' && row.length === 4) {
      const card = document.createElement('article');
      card.append(configElement('h3',row[1]),configElement('p',row[2]),configElement('small',row[3] ? 'Minecraft '+row[3] : 'Versión no indicada'));
      officialServers.append(card);
    }
  }
  officialNotices.hidden = !officialNotices.childElementCount;
  if (!officialServers.childElementCount) officialServers.textContent = 'No hay recomendaciones habilitadas en esta copia.';
  const source = rows.find(row => row[0] === 'source');
  configStatus.textContent = source ? 'Firma Ed25519 verificada · '+(source[1] === 'remote' ? 'copia remota de esta sesión' : 'copia incluida')+' · '+source[2] : 'Origen no disponible.';
}
async function loadOfficialConfig() {
  configRefresh.disabled = true;
  try { renderOfficialConfig(await invoke('config_snapshot')); }
  catch { configStatus.textContent = 'Configuración local no disponible o firma inválida.'; officialServers.textContent = 'Configuración oficial no disponible.'; }
  finally { configRefresh.disabled = false; }
}
async function refreshOfficialConfig() {
  if (configRefresh.disabled) return;
  configRefresh.disabled = true;
  const previous = configStatus.textContent;
  configStatus.textContent = 'Verificando actualización…';
  try { renderOfficialConfig(await invoke('config_refresh')); }
  catch { configStatus.textContent = 'Actualización rechazada. '+previous; }
  finally { configRefresh.disabled = false; }
}
configRefresh.addEventListener('click',() => void refreshOfficialConfig());
const officialConfigReady = loadOfficialConfig();

// Event snapshot: only the whitelisted public fields returned by Rust.
const eventButtons = Array.from(document.querySelectorAll('[data-event-view]'));
const eventContent = document.getElementById('events-content');
const eventStatus = document.getElementById('events-status');
let eventRevision = 0;
let eventView = 'current';
const eventRefresh = document.getElementById('events-refresh');
const eventRefreshStatus = document.getElementById('events-refresh-status');
const eventPreload = document.getElementById('event-preload');
function decodePreloadBundle(bundle) {
  if (!Array.isArray(bundle) || bundle.length !== 2 || !bundle.every(row=>Array.isArray(row)&&row.every(v=>typeof v==='string'))) return null;
  const [event, plan] = bundle;
  if (event.length !== 9 || plan.length !== 13 || plan[2] !== '1' || !['local','remote'].includes(plan[0])
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(plan[1]) || event[8] !== plan[1]
    || !['invalid','inactive','protected','locked','unsupported','review'].includes(plan[3])
    || !plan.slice(4,8).every(v=>['true','false'].includes(v))) return null;
  const [source,stamp,,status,active,protectedFlag,locked,autoStart,count,version,loader,loaderVersion,java] = plan;
  if ((count !== '' && (!/^(0|[1-9][0-9]{0,2})$/.test(count)||Number(count)>512))
    || ![version,loader,loaderVersion].every(v=>/^[A-Za-z0-9._+\-]{0,40}$/.test(v))
    || !['','8','16','17','21','25'].includes(java)) return null;
  if (status === 'review' && (active !== 'true' || protectedFlag !== 'false' || locked !== 'false'
    || !version || !loader || !java || count === '')) return null;
  if (status !== 'invalid' && (event[4] !== version || event[5] !== loader
    || (event[6] === 'activo') !== (active === 'true'))) return null;
  return {event,source,stamp,status,active,protectedFlag,locked,autoStart,count,version,loader,loaderVersion,java};
}
function renderPreload(plan) {
  const reasons = {
    invalid:'El manifiesto no contiene todos los metadatos necesarios.',
    inactive:'El evento está inactivo o finalizado según el manifiesto.',
    protected:'El contenido está protegido; no se ofrece desbloqueo.',
    locked:'El paquete está bloqueado por su configuración oficial.',
    unsupported:'El motor, versión o estado publicado no es compatible con esta revisión.',
    review:'Metadatos aptos para revisión; todavía no autoriza descargas.'
  };
  const card = document.createElement('article');
  card.append(eventText('h3','Comprobación de precarga'),eventText('p',reasons[plan.status]));
  if (plan.version && plan.loader) card.append(eventText('p','Minecraft ' + plan.version + ' · ' + plan.loader + (plan.loaderVersion ? ' ' + plan.loaderVersion : '')));
  if (plan.java) card.append(eventText('p','Java requerido: ' + plan.java + ' (no verifica instalación)'));
  if (plan.count !== '') card.append(eventText('p','Entradas de mods públicas declaradas: ' + plan.count));
  card.append(eventText('p','Evento activo: ' + (plan.active==='true'?'sí':'no') +
    ' · Protegido: ' + (plan.protectedFlag==='true'?'sí':'no') + ' · Paquete bloqueado: ' + (plan.locked==='true'?'sí':'no')));
  if (plan.autoStart === 'true') card.append(eventText('p','El manifiesto solicita inicio automático; esta vista no lo ejecuta.'));
  card.append(eventText('small','Revisión de la copia firmada · ' + plan.stamp + '. No descarga, instala ni inicia el juego.'));
  eventPreload.replaceChildren(card);
  eventPreload.hidden = false;
}
function eventText(tag,value) {
  const node = document.createElement(tag);
  node.textContent = value || 'Sin información';
  return node;
}
function renderEventSnapshot(view,rows) {
  eventContent.replaceChildren();
  eventContent.className = view === 'current' ? 'event-current' : 'library-grid';
  for (const row of rows) {
    const card = document.createElement('article');
    if (view === 'current') {
      if (row.length !== 8 && row.length !== 9) continue;
      const [name,tagline,start,state,version,loader,active,protection] = row;
      const mark = document.createElement('img');
      mark.src = 'logo-np.png'; mark.alt = ''; mark.className = 'game-mark';
      card.append(mark,eventText('h3',name),eventText('p',tagline),
        eventText('p','Fecha publicada: ' + (start || 'Sin fecha')),
        eventText('p','Minecraft ' + version + ' · ' + loader),
        eventText('p','Estado registrado: ' + active + ' · ' + state + ' · ' + protection));
    } else {
      card.append(eventText('h3',row[0]),eventText('p',row[1]));
      if (view !== 'team') card.append(eventText('p',row[2]));
    }
    eventContent.append(card);
  }
  if (!eventContent.childElementCount) eventContent.textContent = 'No hay contenido en esta copia.';
}
async function loadEventSnapshot(view) {
  const revision = ++eventRevision;
  eventView = view;
  eventRefresh.hidden = view !== 'current';
  eventRefreshStatus.hidden = view !== 'current';
  for (const button of eventButtons) button.setAttribute('aria-pressed',String(button.dataset.eventView === view));
  eventContent.replaceChildren();
  eventPreload.replaceChildren();
  eventPreload.hidden = true;
  eventStatus.textContent = 'Leyendo datos locales…';
  try {
    if (view === 'current') {
      const plan = decodePreloadBundle(await invoke('event_preload_bundle'));
      if (revision !== eventRevision) return;
      if (!plan) throw new Error('Resumen firmado incoherente');
      renderEventSnapshot(view,[plan.event]);
      renderPreload(plan);
      eventStatus.textContent = 'Firma Ed25519 verificada · ' + (plan.source === 'remote' ? 'copia remota de esta sesión' : 'copia incluida en la compilación') + ' · ' + plan.stamp;
    } else {
      const rows = await invoke('event_snapshot',{section:view});
      if (revision !== eventRevision) return;
      renderEventSnapshot(view,rows);
      eventStatus.textContent = rows.length + ' registro(s) · datos locales sin firma individual';
    }
  } catch {
    if (revision === eventRevision) {
      eventContent.replaceChildren();
      eventPreload.replaceChildren();
      eventPreload.hidden = true;
      eventStatus.textContent = 'Datos no disponibles o firma inválida.';
    }
  }
}
for (const button of eventButtons) button.addEventListener('click',() => void loadEventSnapshot(button.dataset.eventView));
async function refreshEventSnapshot() {
  if (eventRefresh.disabled) return;
  eventRefresh.disabled = true;
  eventRefreshStatus.textContent = 'Descargando y verificando el manifiesto…';
  try {
    await invoke('event_refresh');
    eventRefreshStatus.textContent = 'Copia remota verificada correctamente.';
    if (eventView === 'current') await loadEventSnapshot('current');
  } catch {
    eventRefreshStatus.textContent = 'No se pudo actualizar: se conserva la última copia verificada.';
  } finally { eventRefresh.disabled = false; }
}
eventRefresh.addEventListener('click',() => void refreshEventSnapshot());
const eventsReady = loadEventSnapshot('current');

// Favorites remain local; only explicit status queries contact a saved server.
const serverKey = 'nova-desktop-servers-v1';
const serverGrid = document.getElementById('server-grid');
const serverFilter = document.getElementById('server-filter');
const serverStatus = document.getElementById('server-status');
function cleanServer(name,address) {
  if (typeof name !== 'string' || typeof address !== 'string') return null;
  name = name.trim();
  address = address.trim().toLowerCase();
  if (!name || name.length > 60 || /[\u0000-\u001f\u007f]/.test(name) || address.length > 260) return null;
  const match = /^([a-z0-9][a-z0-9.-]{0,252})(?::([0-9]{1,5}))?$/.exec(address);
  if (!match) return null;
  const host = match[1].replace(/\.$/,'');
  if (!host || host.split('.').some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return null;
  const port = match[2] ? Number(match[2]) : 25565;
  if (port < 1 || port > 65535) return null;
  return {name,address:host + ':' + port};
}
function readServers(raw) {
  try {
    if (!raw || raw.length > 65536) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set();
    const result = [];
    for (const item of parsed.slice(0,50)) {
      const clean = cleanServer(item?.name,item?.address);
      if (clean && !seen.has(clean.address)) { seen.add(clean.address); result.push(clean); }
    }
    return result;
  } catch { return []; }
}
let servers = [];
try { servers = readServers(window.localStorage.getItem(serverKey)); } catch { /* session only */ }
const serverResults = new Map();
let serverBusy = false;
function renderServers() {
  serverGrid.replaceChildren();
  const query = serverFilter.value.trim().toLowerCase();
  for (const server of servers) {
    if (!(server.name + ' ' + server.address).toLowerCase().includes(query)) continue;
    const card = document.createElement('article');
    const title = document.createElement('h3');
    title.textContent = server.name;
    const address = document.createElement('p');
    address.textContent = server.address;
    const status = document.createElement('p');
    status.textContent = serverResults.get(server.address) || 'Estado no consultado';
    status.setAttribute('aria-live','polite');
    const check = document.createElement('button');
    check.type = 'button';
    check.textContent = 'Consultar estado';
    check.disabled = serverBusy;
    check.addEventListener('click', async () => {
      if (serverBusy || !servers.some(s => s.address === server.address)) return;
      serverBusy = true;
      serverResults.set(server.address,'Consultando…');
      renderServers();
      try {
        const [version,online,max,ping] = await invoke('server_status',{address:server.address});
        if (servers.some(s => s.address === server.address)) serverResults.set(server.address,'Responde · ' + version + ' · ' + online + '/' + max + ' jugadores · ' + ping + ' ms');
      } catch {
        if (servers.some(s => s.address === server.address)) serverResults.set(server.address,'Sin respuesta válida o dirección no admitida.');
      } finally { serverBusy = false; renderServers(); }
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'secondary-button';
    remove.textContent = 'Quitar favorito';
    remove.addEventListener('click', () => {
      if (!window.confirm('¿Quitar este servidor de favoritos?')) return;
      servers = servers.filter(s => s.address !== server.address);
      serverResults.delete(server.address);
      persistServers();
    });
    card.append(title,address,status,check,remove);
    serverGrid.append(card);
  }
  if (!serverGrid.childElementCount) serverGrid.textContent = query ? 'Sin coincidencias.' : 'Todavía no tienes favoritos.';
}
function persistServers() {
  try { window.localStorage.setItem(serverKey,JSON.stringify(servers)); serverStatus.textContent = 'Favoritos guardados localmente.'; }
  catch { serverStatus.textContent = 'Cambios solo en esta sesión.'; }
  renderServers();
}
serverFilter.addEventListener('input',renderServers);
document.getElementById('server-form').addEventListener('submit',event => {
  event.preventDefault();
  const name = document.getElementById('server-name');
  const address = document.getElementById('server-address');
  const clean = cleanServer(name.value,address.value);
  if (!clean) { serverStatus.textContent = 'Nombre o dirección inválida. Usa un hostname o IPv4 y puerto opcional.'; return; }
  if (servers.some(s => s.address === clean.address)) { serverStatus.textContent = 'Este servidor ya está guardado.'; return; }
  if (servers.length >= 50) { serverStatus.textContent = 'Máximo 50 favoritos.'; return; }
  servers.push(clean);
  persistServers();
  name.value = ''; address.value = '';
});
renderServers();

// Local library stores validated portable metadata, never executables or accounts.
const libraryKey = 'nova-desktop-library-v1';
const libraryGrid = document.getElementById('library-grid');
const librarySearch = document.getElementById('library-search');
const libraryStatus = document.getElementById('library-status');
const librarySave = document.getElementById('library-save');
let library = [];
const recentKey = 'nova-desktop-recent-profile-v1';
let recentProfile = null;
const recentOpen = document.getElementById('recent-open');
function renderRecent() {
  const raw = library.includes(recentProfile) ? recentProfile : null;
  let p = null;
  try { if (raw) p = JSON.parse(raw); } catch { /* no recent profile */ }
  document.getElementById('recent-name').textContent = p?.name || 'Sin perfil reciente';
  document.getElementById('recent-details').textContent = p ? p.minecraft + ' · ' + p.loader + ' · Metadatos locales' : 'Abre un perfil de la biblioteca para recuperarlo aquí.';
  recentOpen.disabled = !p;
}
function openLibraryProfile(raw) {
  if (!library.includes(raw)) return;
  recentProfile = raw;
  try { window.localStorage.setItem(recentKey,raw); } catch { /* session only */ }
  profile.value = raw;
  profileResult.textContent = '';
  renderRecent();
  window.location.hash = '#profiles';
  showPage('#profiles');
  profile.focus();
}
recentOpen.addEventListener('click', () => openLibraryProfile(recentProfile));
function readLibrary(raw) {
  try {
    if (!raw || raw.length > 1048576) return [];
    const entries = JSON.parse(raw);
    if (!Array.isArray(entries)) return [];
    return entries.slice(0,32).filter(entry => typeof entry === 'string' && entry.length <= 262144);
  } catch { return []; }
}
function renderLibrary() {
  libraryGrid.replaceChildren();
  const query = librarySearch.value.trim().toLowerCase();
  for (const [index, raw] of library.entries()) {
    let p;
    try { p = JSON.parse(raw); } catch { continue; }
    if (!p || typeof p.name !== 'string' || typeof p.minecraft !== 'string' || typeof p.loader !== 'string') continue;
    if (![p.name,p.minecraft,p.loader].join(' ').toLowerCase().includes(query)) continue;
    const card = document.createElement('article');
    const title = document.createElement('h3');
    title.textContent = p.name;
    const details = document.createElement('p');
    details.textContent = p.minecraft + ' · ' + p.loader + ' · Metadatos locales';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = 'Abrir editor';
    edit.addEventListener('click', () => openLibraryProfile(raw));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'secondary-button';
    remove.textContent = 'Quitar de biblioteca';
    remove.addEventListener('click', () => {
      if (!window.confirm('¿Quitar estos metadatos de la biblioteca local?')) return;
      library.splice(index,1);
      if (recentProfile === raw) {
        recentProfile = null;
        try { window.localStorage.removeItem(recentKey); } catch { /* session only */ }
      }
      persistLibrary();
    });
    card.append(title,details,edit,remove);
    libraryGrid.append(card);
  }
  if (!libraryGrid.childElementCount) libraryGrid.textContent = query ? 'Sin coincidencias.' : 'Biblioteca vacía. Guarda un perfil validado.';
}
function persistLibrary() {
  try { window.localStorage.setItem(libraryKey,JSON.stringify(library)); libraryStatus.textContent = 'Biblioteca guardada localmente.'; }
  catch { libraryStatus.textContent = 'Cambios solo en esta sesión: almacenamiento no disponible.'; }
  renderLibrary();
  renderRecent();
}
librarySearch.addEventListener('input',renderLibrary);
async function initializeLibrary() {
  librarySave.disabled = true;
  try {
    const stored = readLibrary(window.localStorage.getItem(libraryKey));
    for (const raw of stored) {
      if (await invoke('validate_profile',{json:raw}) && !library.includes(raw)) library.push(raw);
    }
  } catch { libraryStatus.textContent = 'No se pudo recuperar la biblioteca local.'; }
  finally {
    try { recentProfile = window.localStorage.getItem(recentKey); } catch { /* session only */ }
    if (!library.includes(recentProfile)) recentProfile = null;
    librarySave.disabled = false; renderLibrary(); renderRecent();
  }
}
librarySave.addEventListener('click',async () => {
  if (librarySave.disabled) return;
  librarySave.disabled = true;
  const raw = profile.value;
  try {
    if (!await invoke('validate_profile',{json:raw})) { libraryStatus.textContent = 'Perfil inválido; no guardado.'; return; }
    const normalized = JSON.stringify(JSON.parse(raw),null,2);
    if (library.includes(normalized)) { libraryStatus.textContent = 'El perfil ya existe.'; return; }
    if (library.length >= 32 || JSON.stringify([...library,normalized]).length > 1048576) { libraryStatus.textContent = 'Límite de biblioteca alcanzado.'; return; }
    library.push(normalized);
    persistLibrary();
  } catch { libraryStatus.textContent = 'No se pudo validar o guardar el perfil.'; }
  finally { librarySave.disabled = false; }
});
const libraryReady = initializeLibrary();
const discoverButton = document.getElementById('discover-java');
const installed = document.getElementById('java-installed');
discoverButton.addEventListener('click', async () => {
  discoverButton.disabled = true;
  installed.textContent = 'Buscando instalaciones…';
  try {
    const versions = await invoke('java_discover');
    installed.textContent = versions.length ? 'Versiones detectadas: ' + versions.join(', ') : 'No se encontraron instalaciones en las rutas conocidas.';
  } catch { installed.textContent = 'No se pudo consultar Java.'; }
  finally { discoverButton.disabled = false; }
});
// Session-only queue. Every queued operation originates from an explicit UI action.
const downloadJobs = [];
const downloadList = document.getElementById('download-jobs');
const downloadSummary = document.getElementById('download-summary');
let downloadRunning = false;
const terminal = job => ['completed','failed','cancelled'].includes(job.state);
function renderDownloads() {
  downloadList.replaceChildren();
  const labels = {queued:'En cola',running:'En curso · verificando',completed:'Completado',failed:'Error',cancelled:'Cancelado'};
  for (const job of downloadJobs) {
    const li = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = job.label;
    const status = document.createElement('p');
    status.textContent = labels[job.state] + (job.detail ? ' — ' + job.detail : '');
    li.append(title,status);
    if (job.state === 'running') {
      const progress = document.createElement('progress');
      progress.setAttribute('aria-label', 'Operación en curso; progreso no determinado');
      li.append(progress);
    }
    if (job.state === 'queued') {
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.textContent = 'Cancelar';
      cancel.addEventListener('click', () => {
        if (job.state !== 'queued') return;
        job.state = 'cancelled';
        job.resolve(null);
        job.run = null;
        renderDownloads();
      });
      li.append(cancel);
    }
    downloadList.append(li);
  }
  downloadSummary.textContent = downloadJobs.filter(j => j.state === 'running').length + ' activas · '
    + downloadJobs.filter(j => j.state === 'queued').length + ' en cola · '
    + downloadJobs.filter(j => j.state === 'completed').length + ' completadas';
  const active = downloadJobs.filter(j => j.state === 'running' || j.state === 'queued').length;
  const count = document.getElementById('nav-download-count');
  count.textContent = String(active);
  count.hidden = active === 0;
  document.getElementById('mission-downloads').textContent = downloadSummary.textContent;
  document.getElementById('mission-progress').hidden = !downloadJobs.some(j => j.state === 'running');
  document.getElementById('home-downloads').textContent = active ? active + ' tarea(s) activa(s) o en cola' : 'Sin tareas activas';
}
async function drainDownloads() {
  if (downloadRunning) return;
  downloadRunning = true;
  try {
    for (;;) {
      const job = downloadJobs.find(j => j.state === 'queued');
      if (!job) break;
      job.state = 'running';
      renderDownloads();
      try {
        const result = await job.run();
        job.state = result === null ? 'failed' : 'completed';
        job.resolve(result);
      } catch {
        job.state = 'failed';
        job.detail = 'Error de la operación; revisa el proveedor o el estado de la instalación.';
        job.resolve(null);
      } finally {
        job.run = null;
        job.detail = job.state === 'failed' ? (job.detail || 'Revisa la sección de origen antes de volver a intentar.') : '';
        renderDownloads();
      }
    }
  } finally { downloadRunning = false; }
}
function enqueueDownload(label, run) {
  while (downloadJobs.length >= 50) {
    const index = downloadJobs.findIndex(terminal);
    if (index < 0) return Promise.resolve(null);
    downloadJobs.splice(index,1);
  }
  return new Promise(resolve => {
    downloadJobs.push({label,run,resolve,state:'queued'});
    renderDownloads();
    void drainDownloads();
  });
}
document.getElementById('download-clear').addEventListener('click', () => {
  for (let i = downloadJobs.length - 1; i >= 0; i--) {
    if (terminal(downloadJobs[i])) downloadJobs.splice(i,1);
  }
  renderDownloads();
});
renderDownloads();
const installButton = document.getElementById('install-java');
const installResult = document.getElementById('java-install-result');
async function installJava() {
  installButton.disabled = true;
  installResult.textContent = 'Descargando y verificando Java…';
  try {
    const major = Number(document.getElementById('java-major').value);
    const result = await enqueueDownload('Java ' + major, async () => {
      try { return await invoke('java_install', {major}); }
      catch (error) { installResult.textContent = typeof error === 'string' ? error : 'No se pudo instalar Java.'; throw error; }
    });
    if (result === null) { if (installResult.textContent === 'Descargando y verificando Java…') installResult.textContent = 'Instalación cancelada o rechazada. Consulta Descargas.'; return null; }
    installResult.textContent = 'Java ' + result + ' instalado. Comprueba las versiones detectadas.';
    return result;
  } catch (error) {
    installResult.textContent = typeof error === 'string' ? error : 'No se pudo instalar Java.';
    return null;
  } finally { installButton.disabled = false; }
}
let installationTask;
installButton.addEventListener('click', () => { installationTask = installJava(); });
const diagnoseButton = document.getElementById('diagnose');
const diagnosticResult = document.getElementById('diagnostic-result');
diagnoseButton.addEventListener('click', async () => {
  diagnoseButton.disabled = true;
  diagnosticResult.replaceChildren();
  try {
    const advice = await invoke('diagnose_local', {log:document.getElementById('diagnostic-log').value});
    for (const message of advice) {
      const item = document.createElement('li');
      item.textContent = message;
      diagnosticResult.append(item);
    }
  } catch { diagnosticResult.textContent = 'No se pudo analizar el registro. Comprueba su tamaño.'; }
  finally { diagnoseButton.disabled = false; }
});

const engineSelect = document.getElementById('engine');
const engineVersion = document.getElementById('engine-version');
const engineLoader = document.getElementById('engine-loader');
const engineResult = document.getElementById('engine-result');
const checkEngineButton = document.getElementById('check-engine');
const enginePolicy = document.getElementById('engine-policy');
const engineCards = Array.from(document.querySelectorAll('.engine-card'));
const versionCards = Array.from(document.querySelectorAll('#version-shortcuts button'));
for (const card of engineCards) card.addEventListener('click', () => {
  engineSelect.value = card.dataset.engine;
  syncEngine();
});
for (const card of versionCards) card.addEventListener('click', () => {
  if (engineVersion.readOnly) return;
  engineVersion.value = card.dataset.version;
  invalidateEngine();
});
let javaSelection = {version: engineVersion.value, loader: engineLoader.value};
let activeEngine = 'java';
let selectionRevision = 0;
let checkingEngine = false;
function invalidateEngine() {
  selectionRevision++;
  for (const card of engineCards) card.setAttribute('aria-pressed', String(card.dataset.engine === engineSelect.value));
  for (const card of versionCards) {
    card.disabled = engineSelect.value === 'horizon';
    card.setAttribute('aria-pressed', String(card.dataset.version === engineVersion.value.trim()));
  }
  engineResult.textContent = '';
  document.getElementById('mission-engine').textContent = 'Sin comprobación para esta selección';
  document.getElementById('mission-selection').textContent = (engineSelect.value === 'horizon' ? 'Horizon Rust' : 'Minecraft Java') + ' · ' + (engineVersion.value.trim() || 'Sin versión') + ' · ' + (engineLoader.selectedOptions[0]?.textContent || 'Sin loader');
  checkEngineButton.disabled = checkingEngine || !engineVersion.value.trim();
  document.getElementById('mission-check').disabled = checkEngineButton.disabled;
  document.getElementById('home-engine').textContent = engineSelect.value === 'horizon' ? 'Horizon Rust' : 'Minecraft Java';
  document.getElementById('home-version').textContent = (engineVersion.value.trim() || 'Sin versión') + ' · ' + (engineLoader.selectedOptions[0]?.textContent || 'Sin loader');
  document.getElementById('home-engine-note').textContent = engineSelect.value === 'horizon' ? 'Motor experimental' : 'Motor predeterminado';
}
function syncEngine() {
  if (activeEngine === 'java') javaSelection = {version:engineVersion.value,loader:engineLoader.value};
  activeEngine = engineSelect.value;
  const horizon = activeEngine === 'horizon';
  engineVersion.value = horizon ? '26.3' : javaSelection.version;
  engineLoader.value = horizon ? 'vanilla' : javaSelection.loader;
  engineVersion.readOnly = horizon;
  engineLoader.disabled = horizon;
  enginePolicy.textContent = horizon
    ? 'Horizon experimental: únicamente Minecraft 26.3 y Vanilla. No se permite cambiar de motor automáticamente.'
    : 'Java: consulta el requisito de runtime. La disponibilidad de versiones y loaders requiere verificación del proveedor.';
  invalidateEngine();
}
engineSelect.addEventListener('change', syncEngine);
engineVersion.addEventListener('input', invalidateEngine);
engineLoader.addEventListener('change', invalidateEngine);
syncEngine();
let engineTask;
async function checkEngine() {
  if (checkingEngine) return null;
  const revision = selectionRevision;
  checkingEngine = true;
  checkEngineButton.disabled = true;
  engineResult.textContent = 'Comprobando selección…';
  document.getElementById('mission-engine').textContent = engineResult.textContent;
  document.getElementById('mission-check').disabled = true;
  try {
    const result = await invoke('engine_status', {engine:engineSelect.value,version:engineVersion.value.trim(),loader:engineLoader.value});
    if (revision !== selectionRevision) return null;
    engineResult.textContent = result.join(' — ');
    document.getElementById('mission-engine').textContent = engineResult.textContent;
    return result;
  } catch (error) {
    if (revision === selectionRevision) {
      engineResult.textContent = typeof error === 'string' ? error : 'No se pudo consultar el motor.';
      document.getElementById('mission-engine').textContent = engineResult.textContent;
    }
    return null;
  } finally {
    checkingEngine = false;
    checkEngineButton.disabled = !engineVersion.value.trim();
    document.getElementById('mission-check').disabled = checkEngineButton.disabled;
  }
}
checkEngineButton.addEventListener('click', () => { engineTask = checkEngine(); });
const missionCheck = document.getElementById('mission-check');
missionCheck.addEventListener('click', () => { engineTask = checkEngine(); });
document.getElementById('home-check').addEventListener('click', () => {
  window.location.hash = '#mission';
  showPage('#mission');
  missionCheck.focus();
  if (!missionCheck.disabled) missionCheck.click();
});

const modForm = document.getElementById('modpack-form');
const modProject = document.getElementById('mod-project');
const modVersion = document.getElementById('mod-version');
const modLoader = document.getElementById('mod-loader');
const modName = document.getElementById('mod-name');
const modApprove = document.getElementById('mod-approve');
const modInstall = document.getElementById('mod-install');
const modPlanButton = document.getElementById('mod-plan');
const modStatus = document.getElementById('mod-status');
const modFiles = document.getElementById('mod-files');
const catalogForm = document.getElementById('catalog-form');
const catalogQuery = document.getElementById('catalog-query');
const catalogSubmit = document.getElementById('catalog-submit');
const catalogGrid = document.getElementById('catalog-grid');
const catalogStatus = document.getElementById('catalog-status');
const catalogFilters = document.getElementById('catalog-filter-summary');
let catalogRevision = 0;
let catalogBusy = false;
function invalidateCatalog() {
  catalogRevision++;
  catalogGrid.replaceChildren();
  catalogFilters.textContent = 'Filtros: Minecraft ' + (modVersion.value.trim() || 'sin versión') + ' · ' + modLoader.selectedOptions[0].textContent;
  catalogStatus.textContent = 'Realiza una búsqueda con estos filtros.';
}
function renderCatalog(rows) {
  catalogGrid.replaceChildren();
  for (const row of rows) {
    const [id,title,description,author,downloads] = row;
    const card = document.createElement('article');
    const heading = document.createElement('h3');
    heading.textContent = title;
    const meta = document.createElement('small');
    meta.textContent = 'Por ' + author + ' · ' + downloads + ' descargas';
    const detail = document.createElement('p');
    detail.textContent = description;
    const choose = document.createElement('button');
    choose.type = 'button';
    choose.textContent = 'Seleccionar proyecto';
    choose.addEventListener('click', () => {
      if (modBusy) return;
      modProject.value = id;
      clearModPlan();
      modStatus.textContent = 'Proyecto seleccionado: ' + title + '. Consulta sus dependencias antes de aprobar.';
      modProject.focus();
      modProject.scrollIntoView({block:'nearest'});
    });
    card.append(heading,meta,detail,choose);
    catalogGrid.append(card);
  }
}
for (const field of [catalogQuery,modVersion,modLoader]) field.addEventListener('input',invalidateCatalog);
catalogForm.addEventListener('submit',async event => {
  event.preventDefault();
  if (catalogBusy) return;
  invalidateCatalog();
  const revision = catalogRevision;
  catalogBusy = true;
  catalogSubmit.disabled = true;
  catalogStatus.textContent = 'Consultando Modrinth…';
  try {
    const rows = await invoke('mod_search',{query:catalogQuery.value.trim(),minecraft:modVersion.value.trim(),loader:modLoader.value});
    if (revision !== catalogRevision) return;
    renderCatalog(rows);
    catalogStatus.textContent = rows.length ? rows.length + ' resultado(s). Compatibilidad definitiva pendiente de revisión.' : 'No se encontraron mods con estos filtros.';
  } catch (error) {
    if (revision === catalogRevision) catalogStatus.textContent = typeof error === 'string' ? error : 'Búsqueda no disponible.';
  } finally {
    catalogBusy = false;
    catalogSubmit.disabled = false;
  }
});
invalidateCatalog();
let modPlan = null;
let modBusy = false;
let modRevision = 0;
function updateModControls() {
  modPlanButton.disabled = modBusy;
  modApprove.disabled = modBusy || !modPlan;
  modInstall.disabled = modBusy || !modPlan || !modApprove.checked || !/^[a-z0-9_-]{1,64}$/.test(modName.value);
}
function clearModPlan() {
  modRevision++;
  modPlan = null;
  modApprove.checked = false;
  modFiles.replaceChildren();
  updateModControls();
}
for (const field of [modProject, modVersion, modLoader]) {
  field.addEventListener('input', () => { clearModPlan(); modStatus.textContent = 'Consulta un nuevo plan.'; });
}
modName.addEventListener('input', updateModControls);
modApprove.addEventListener('change', updateModControls);
modForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (modBusy) return;
  clearModPlan();
  const revision = modRevision;
  modBusy = true;
  updateModControls();
  modStatus.textContent = 'Consultando Modrinth y resolviendo dependencias…';
  try {
    const rows = await invoke('modpack_plan', {project:modProject.value.trim(),minecraft:modVersion.value.trim(),loader:modLoader.value});
    if (revision !== modRevision) return;
    modPlan = rows;
    for (const row of rows) {
      const item = document.createElement('li');
      item.textContent = row[2] + ' · ' + row[0] + '/' + row[1] + ' · ' + row[3] + ' bytes · SHA-512 ' + row[4];
      modFiles.append(item);
    }
    modStatus.textContent = rows.length + ' archivo(s) en el plan. Revisa antes de aprobar.';
  } catch (error) {
    if (revision === modRevision) modStatus.textContent = typeof error === 'string' ? error : 'Consulta no disponible.';
  } finally { modBusy = false; updateModControls(); }
});
modInstall.addEventListener('click', async () => {
  if (modInstall.disabled || !modPlan) return;
  const expected = modPlan;
  const name = modName.value;
  modBusy = true;
  updateModControls();
  modStatus.textContent = 'Descargando y verificando la colección…';
  try {
    const count = await enqueueDownload('Colección ' + name, async () => {
      try { return await invoke('modpack_install', {name, approved:true, expected}); }
      catch (error) { modStatus.textContent = typeof error === 'string' ? error : 'Instalación no disponible.'; throw error; }
    });
    if (count === null) { if (modStatus.textContent === 'Descargando y verificando la colección…') modStatus.textContent = 'Instalación cancelada o rechazada. Consulta Descargas y vuelve a consultar el plan.'; return; }
    modStatus.textContent = count + ' archivo(s) verificados en una colección aislada. No se ejecutaron.';
  } catch (error) {
    modStatus.textContent = typeof error === 'string' ? error : 'Instalación no disponible.';
  } finally {
    modBusy = false;
    clearModPlan();
  }
});
updateModControls();

// Preferences are advisory only: the preview never starts a game process.
const settingsKey = 'nova-desktop-preferences-v1';
const settingsEngine = document.getElementById('settings-engine');
const settingsRam = document.getElementById('settings-ram');
const settingsRuntime = document.getElementById('settings-runtime');
const settingsWidth = document.getElementById('settings-width');
const settingsHeight = document.getElementById('settings-height');
const settingsFullscreen = document.getElementById('settings-fullscreen');
const settingsResult = document.getElementById('settings-result');
const defaultsFor = engine => engine === 'java'
  ? {ram:4096,runtime:'auto',width:1280,height:720,fullscreen:false}
  : {width:1280,height:720,fullscreen:false};
const boundedInt = (value,min,max) => Number.isInteger(value) && value >= min && value <= max;
function validatePreferences(engine,value) {
  if (!value || !boundedInt(value.width,640,7680) || !boundedInt(value.height,480,4320)
    || typeof value.fullscreen !== 'boolean') return null;
  const clean = {width:value.width,height:value.height,fullscreen:value.fullscreen};
  if (engine === 'horizon') return clean;
  if (engine !== 'java' || !boundedInt(value.ram,512,65536) || value.ram % 256 !== 0
    || !['auto','8','16','17','21','25'].includes(value.runtime)) return null;
  return {...clean,ram:value.ram,runtime:value.runtime};
}
function decodePreferences(raw) {
  let parsed;
  try { parsed = JSON.parse(raw); } catch { /* use defaults */ }
  return {java:validatePreferences('java',parsed?.java) || defaultsFor('java'),
    horizon:validatePreferences('horizon',parsed?.horizon) || defaultsFor('horizon')};
}
let preferences = decodePreferences(null);
try { preferences = decodePreferences(window.localStorage.getItem(settingsKey)); } catch { /* storage unavailable */ }
function renderPreferences() {
  const engine = settingsEngine.value;
  const value = preferences[engine];
  const java = engine === 'java';
  const fieldset = document.getElementById('settings-java');
  fieldset.hidden = !java;
  fieldset.disabled = !java;
  document.getElementById('settings-horizon').hidden = java;
  if (java) { settingsRam.value = String(value.ram); settingsRuntime.value = value.runtime; }
  settingsWidth.value = String(value.width);
  settingsHeight.value = String(value.height);
  settingsFullscreen.checked = value.fullscreen;
}
function persistPreferences() {
  try {
    window.localStorage.setItem(settingsKey,JSON.stringify(preferences));
    settingsResult.textContent = 'Preferencias guardadas localmente; no aplicadas al juego.';
  } catch { settingsResult.textContent = 'Preferencias solo para esta sesión: almacenamiento no disponible.'; }
}
settingsEngine.addEventListener('change', () => { renderPreferences(); settingsResult.textContent = ''; });
document.getElementById('settings-form').addEventListener('submit', event => {
  event.preventDefault();
  const engine = settingsEngine.value;
  const clean = validatePreferences(engine,{width:settingsWidth.valueAsNumber,height:settingsHeight.valueAsNumber,
    fullscreen:settingsFullscreen.checked,ram:settingsRam.valueAsNumber,runtime:settingsRuntime.value});
  if (!clean) { settingsResult.textContent = 'Configuración inválida.'; return; }
  preferences[engine] = clean;
  persistPreferences();
});
document.getElementById('settings-reset').addEventListener('click', () => {
  preferences[settingsEngine.value] = defaultsFor(settingsEngine.value);
  renderPreferences();
  persistPreferences();
});
renderPreferences();
async function loadSystemInfo() {
  const output = document.getElementById('system-info');
  try {
    const info = await invoke('system_info');
    output.textContent = info.join(' · ');
  } catch { output.textContent = 'Información del equipo no disponible.'; }
}
void loadSystemInfo();

// Local administration; automatic reads are opt-in. No token, URL or raw IPC errors cross the UI.
const hostRefresh = document.getElementById('host-refresh');
const hostButtons = [...document.querySelectorAll('[data-host-action]')];
const hostResult = document.getElementById('host-result');
const hostMonitor = document.getElementById('host-monitor');
const hostUpdated = document.getElementById('host-updated');
const hostPage = document.getElementById('host');
const HOST_POLL_MS = 10000;
let hostState = null, hostBusy = false;
let hostTimer = null;
function hostCanPoll() {
  return !!invoke && !!hostState && hostMonitor.checked && !hostPage.hidden && !document.hidden && !hostBusy;
}
function stopHostTimer() {
  if (hostTimer !== null) window.clearTimeout(hostTimer);
  hostTimer = null;
}
function scheduleHostPoll() {
  stopHostTimer();
  if (!hostCanPoll()) return;
  hostTimer = window.setTimeout(() => {
    hostTimer = null;
    if (hostCanPoll()) void runHost(undefined, true);
  }, HOST_POLL_MS);
}
function validHostRows(rows) {
  return Array.isArray(rows) && rows.length === 8 && rows.every(v=>typeof v==='string')
    && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(rows[0])
    && ['true','false'].includes(rows[1]) && ['true','false'].includes(rows[4])
    && (rows[1] === 'true' ? /^[1-9][0-9]{0,9}$/.test(rows[2]) : rows[2] === '')
    && (rows[3] === '' || /^-?[0-9]+$/.test(rows[3])) && rows[7].length <= 393216;
}
function hostControls() {
  hostRefresh.disabled = hostBusy || !invoke;
  hostMonitor.disabled = !invoke || !hostState;
  for (const button of hostButtons) {
    const action = button.dataset.hostAction;
    button.disabled = hostBusy || !hostState || hostState.locked
      || (action === 'start' ? hostState.running : !hostState.running);
  }
}
function renderHost(rows) {
  if (!validHostRows(rows)) throw new Error('Respuesta de servidor inválida');
  hostState = {name:rows[0],running:rows[1]==='true',locked:rows[4]==='true'};
  document.getElementById('host-instance').textContent = rows[0];
  document.getElementById('host-state').textContent = hostState.locked ? 'Bloqueo externo: requiere revisión' :
    hostState.running ? 'En ejecución · PID ' + rows[2] : 'Detenido' + (rows[3] ? ' · salida ' + rows[3] : '');
  document.getElementById('host-memory').textContent = rows[5];
  document.getElementById('host-cpu').textContent = rows[6];
  document.getElementById('host-logs').textContent = rows[7] || 'Sin registros';
  hostUpdated.textContent = 'Última consulta confirmada: ' + new Date().toLocaleTimeString('es');
  hostControls();
}
function resetHost() {
  stopHostTimer();
  hostMonitor.checked = false;
  hostUpdated.textContent = 'Sin consulta confirmada';
  hostState = null;
  document.getElementById('host-instance').textContent = 'Sin conexión';
  document.getElementById('host-state').textContent = 'Estado no confirmado';
  document.getElementById('host-memory').textContent = '—';
  document.getElementById('host-cpu').textContent = '—';
  document.getElementById('host-logs').textContent = 'Sin datos';
  hostControls();
}
async function runHost(action, automatic = false) {
  if (!invoke || hostBusy || (automatic && (action || !hostCanPoll()))) return;
  const instance = hostState?.name;
  if (action && (!hostState || hostState.locked || (action==='start' ? hostState.running : !hostState.running))) return;
  if (action && !window.confirm('¿Confirmar ' + ({start:'encendido',stop:'apagado',restart:'reinicio'})[action] + ' de ' + instance + '?')) return;
  stopHostTimer();
  hostBusy = true; hostControls();
  if (!automatic) hostResult.textContent = 'Consultando servicio local…';
  try {
    const rows = action ? await invoke('host_action',{action,instance,confirmed:true}) : await invoke('host_snapshot');
    renderHost(rows);
    if (!automatic) hostResult.textContent = 'Estado confirmado por Nova Server.';
  } catch {
    resetHost();
    hostResult.textContent = 'No se pudo confirmar el estado. Monitoreo detenido; revisa la conexión y actualiza antes de reintentar.';
  } finally { hostBusy=false; hostControls(); scheduleHostPoll(); }
}
hostRefresh.addEventListener('click',()=>runHost());
for (const button of hostButtons) button.addEventListener('click',()=>runHost(button.dataset.hostAction));
hostMonitor.addEventListener('change',scheduleHostPoll);
document.addEventListener('visibilitychange',scheduleHostPoll);
window.addEventListener('hashchange',scheduleHostPoll);
window.addEventListener('pagehide',stopHostTimer);
hostMonitor.checked = false;
hostControls();

async function smoke() {
  if (!invoke || !await invoke('smoke_enabled')) return;
  let passed = false;
  try {
    passed = await invoke('java_required', {version:'1.21.11'}) === 21
      && await invoke('java_required', {version:'invalid'}) === null
      && await invoke('validate_profile', {json:profile.value}) === true
      && await invoke('validate_profile', {json:'{}'}) === false
      && (await invoke('diagnose_local', {log:'OutOfMemoryError'})).length === 1
      && Array.isArray(await invoke('java_discover'));
    passed = passed && modInstall.disabled && modApprove.disabled;
    try { await invoke('modpack_plan', {project:'../escape',minecraft:'1.21.11',loader:'fabric'}); passed = false; }
    catch (error) { passed = passed && typeof error === 'string'; }
    try { await invoke('modpack_install', {name:'nova-test',approved:false,expected:[]}); passed = false; }
    catch (error) { passed = passed && typeof error === 'string'; }
    // Deterministic queue test, no network or real installation.
    let release;
    const firstJob = enqueueDownload('Prueba activa', () => new Promise(resolve => { release = resolve; }));
    let unexpected = false;
    const secondJob = enqueueDownload('Prueba cancelada', () => { unexpected = true; return 1; });
    passed = passed && !document.getElementById('mission-progress').hidden;
    const cancel = downloadList.querySelector('button');
    if (cancel) cancel.click();
    release(1);
    passed = passed && !!cancel && await firstJob === 1 && await secondJob === null && !unexpected;
    document.getElementById('download-clear').click();
    passed = passed && downloadJobs.length === 0 && document.getElementById('mission-progress').hidden;
    const sample = decodePreferences('{"java":{"ram":0},"horizon":{"width":1920,"height":1080,"fullscreen":true,"ram":4096}}');
    passed = passed && sample.java.ram === 4096 && sample.horizon.width === 1920
      && !('ram' in sample.horizon) && validatePreferences('java',{...defaultsFor('java'),ram:513}) === null
      && validatePreferences('java',{...defaultsFor('java'),runtime:'invalid'}) === null
      && validatePreferences('horizon',{...defaultsFor('horizon'),width:0}) === null;
    const info = await invoke('system_info');
    passed = passed && Array.isArray(info) && info.length === 3;
    searchInput.value = 'diagnostico';
    renderSearch();
    passed = passed && searchResults.childElementCount === 1 && searchResults.textContent === 'Diagnóstico';
    searchInput.value = 'sin coincidencias xyz';
    renderSearch();
    passed = passed && searchResults.childElementCount === 0;
    searchInput.value = '';
    renderSearch();
    await libraryReady;
    passed = passed && readLibrary('invalid').length === 0
      && readLibrary('["{}",42]').length === 1;
    const originalLibrary = library.slice();
    const originalRecent = recentProfile;
    library = [JSON.stringify({schema:1,name:'Prueba Nova',minecraft:'1.21.11',loader:'fabric',mods:[]})];
    recentProfile = library[0];
    renderRecent();
    passed = passed && !recentOpen.disabled && document.getElementById('recent-name').textContent === 'Prueba Nova';
    recentProfile = 'missing';
    renderRecent();
    passed = passed && recentOpen.disabled;
    librarySearch.value = 'prueba';
    renderLibrary();
    passed = passed && libraryGrid.querySelectorAll('article').length === 1;
    librarySearch.value = 'no-existe';
    renderLibrary();
    passed = passed && libraryGrid.querySelectorAll('article').length === 0;
    library = originalLibrary;
    recentProfile = originalRecent;
    renderRecent();
    librarySearch.value = '';
    renderLibrary();
    try { await invoke('mod_search',{query:'',minecraft:'1.21.11',loader:'fabric'}); passed = false; }
    catch (error) { passed = passed && typeof error === 'string'; }
    const oldProject = modProject.value;
    renderCatalog([['fixture123','Mod de prueba','<b>Texto literal</b>','Autor','10']]);
    passed = passed && catalogGrid.querySelectorAll('article').length === 1 && catalogGrid.querySelector('b') === null;
    catalogGrid.querySelector('button').click();
    passed = passed && modProject.value === 'fixture123' && modInstall.disabled;
    modProject.value = oldProject;
    clearModPlan();
    invalidateCatalog();
    passed = passed && cleanServer('Nova','MC.EXAMPLE.COM')?.address === 'mc.example.com:25565'
      && cleanServer('Nova','https://example.com') === null
      && cleanServer('Nova','example.com:65536') === null
      && readServers('[{"name":"A","address":"example.com"},{"name":"B","address":"example.com:25565"}]').length === 1;
    try { await invoke('server_status',{address:'127.0.0.1:25565'}); passed = false; }
    catch (error) { passed = passed && typeof error === 'string'; }
    const originalServers = servers.slice();
    servers = [{name:'Servidor de prueba',address:'example.com:25565'}];
    serverFilter.value = 'prueba'; renderServers();
    passed = passed && serverGrid.querySelectorAll('article').length === 1;
    serverFilter.value = 'no-existe'; renderServers();
    passed = passed && serverGrid.querySelectorAll('article').length === 0;
    servers = originalServers; serverFilter.value = ''; renderServers();
    await officialConfigReady;
    passed = passed && configStatus.textContent.includes('Ed25519 verificada') && !configRefresh.disabled;
    renderOfficialConfig([['source','local','fixture'],['announcement','warn','<b>Aviso</b>'],['maintenance','Prueba'],['minimum','2.0.0'],['server','Nova','Descripción','1.21']]);
    passed = passed && !officialNotices.hidden && officialNotices.children.length === 3 && officialNotices.querySelector('b') === null
      && officialNotices.textContent.includes('<b>Aviso</b>') && officialServers.querySelectorAll('article').length === 1;
    await loadOfficialConfig();
    await eventsReady;
    passed = passed && (await invoke('event_snapshot',{section:'last_remote'})).length === 0
      && !eventRefresh.hidden && !eventRefresh.disabled;
    passed = passed && eventStatus.textContent.includes('Ed25519 verificada')
      && eventContent.querySelectorAll('article').length === 1 && !eventPreload.hidden
      && eventPreload.textContent.includes('No descarga, instala ni inicia el juego');
    const signedBundle = await invoke('event_preload_bundle');
    const checkedPreview = decodePreloadBundle(signedBundle);
    passed = passed && !!checkedPreview && checkedPreview.stamp === checkedPreview.event[8]
      && decodePreloadBundle([signedBundle[0],[...signedBundle[1].slice(0,1),'2000-01-01T00:00:00.000Z',...signedBundle[1].slice(2)]]) === null;
    for (const section of ['history','team','news']) {
      await loadEventSnapshot(section);
      passed = passed && eventRefresh.hidden && eventPreload.hidden;
      const records = await invoke('event_snapshot',{section});
      passed = passed && eventContent.querySelectorAll('article').length === records.length
        && eventStatus.textContent.includes('sin firma individual');
    }
    renderEventSnapshot('news',[['<b>Prueba</b>','fecha','texto']]);
    passed = passed && eventContent.querySelector('b') === null && eventContent.textContent.includes('<b>Prueba</b>');
    try { await invoke('event_snapshot',{section:'protected'}); passed = false; }
    catch (error) { passed = passed && typeof error === 'string'; }
    await loadEventSnapshot('current');
    searchInput.value = 'mi cuenta'; renderSearch();
    passed = passed && searchResults.childElementCount === 1 && searchResults.textContent === 'Mi cuenta';
    searchInput.value = ''; renderSearch();
    const originalPage = window.location.hash;
    passed = passed && showPage('#host').id === 'host' && hostButtons.every(b=>b.disabled)
      && hostMonitor.disabled && !hostMonitor.checked && !hostCanPoll();
    renderHost(['fixture','true','12','','false','32 MiB','1.0 s','<b>Texto literal</b>']);
    passed = passed && hostButtons[0].disabled && !hostButtons[1].disabled && !hostButtons[2].disabled
      && document.getElementById('host-logs').querySelector('b') === null
      && !hostMonitor.disabled && hostUpdated.textContent.includes('Última consulta confirmada');
    hostMonitor.checked = true;
    passed = passed && hostCanPoll() === !document.hidden;
    scheduleHostPoll();
    passed = passed && (hostTimer !== null) === !document.hidden;
    showPage('#home'); scheduleHostPoll();
    passed = passed && hostTimer === null && !hostCanPoll();
    showPage('#host');
    hostMonitor.checked = false; scheduleHostPoll();
    renderHost(['fixture','false','','0','true','—','—','']);
    passed = passed && hostButtons.every(b=>b.disabled) && !validHostRows(['invalid']);
    resetHost();
    passed = passed && hostMonitor.disabled && !hostMonitor.checked && hostTimer === null;
    try { await invoke('host_action',{action:'start',instance:'fixture',confirmed:false}); passed=false; } catch(error) { passed=passed && typeof error==='string'; }

    passed = passed && showPage('#account').id === 'account'
      && document.querySelector('.account-shortcut').getAttribute('aria-current') === 'location'
      && document.getElementById('page-title').textContent === 'Mi cuenta';
    // Guest-only IPC policy; no real credential requests, writes or vault restore.
    const accountRows = await invoke('account_snapshot');
    const guestAccount = decodeAccount(accountRows);
    passed = passed && guestAccount?.state === 'guest' && accountLogin.disabled && accountRestore.disabled;
    for (const request of ['login','restore']) {
      try { await invoke('account_action',{request,confirmed:true}); passed=false; }
      catch(error) { passed=passed && typeof error==='string'; }
    }
    try { await invoke('account_action',{request:'logout',confirmed:false}); passed=false; }
    catch(error) { passed=passed && typeof error==='string'; }
    renderNativeAccount(await invoke('account_action',{request:'logout',confirmed:true}));
    passed = passed && accountLogout.disabled && document.getElementById('account-state').textContent === 'Invitado'
      && decodeAccount(['1','guest','unexpected','','0','false','blocked']) === null;
    passed = passed && accountDetails.hidden && accountInfo.getAttribute('aria-expanded') === 'false';
    accountInfo.click();
    passed = passed && !accountDetails.hidden && accountInfo.getAttribute('aria-expanded') === 'true';
    accountInfo.click();
    passed = passed && accountDetails.hidden && accountInfo.getAttribute('aria-expanded') === 'false';
    passed = passed && showPage('#home').id === 'home'
      && pages.filter(page => !page.hidden).length === 1;
    for (const page of pages) {
      passed = passed && showPage('#' + page.id) === page
        && !page.hidden && pages.filter(item => !item.hidden).length === 1
        && navigation.filter(link => link.getAttribute('aria-current') === 'location').length === 1;
    }
    passed = passed && showPage('#invalid').id === 'home';
    showPage(originalPage);
    passed = passed && engineCards.length === 2 && versionCards.length === 4;
    versionCards[0].click();
    passed = passed && engineVersion.value === '1.8.9';
    versionCards[2].click();
    passed = passed && engineVersion.value === '1.21.11';
    const previousTheme = theme.value;
    applyTheme('light', false);
    passed = passed && document.documentElement.dataset.theme === 'light';
    applyTheme('dark', false);
    passed = passed && document.documentElement.dataset.theme === 'dark';
    applyTheme('invalid', false);
    passed = passed && theme.value === 'system' && !document.documentElement.dataset.theme;
    applyTheme(previousTheme, false);
    missionCheck.click();
    passed = passed && (await engineTask)?.[0] === 'Java 21 requerido';
    passed = passed && document.getElementById('mission-engine').textContent.includes('Java 21 requerido')
      && document.getElementById('mission-selection').textContent.includes('1.21.11');
    engineVersion.value = '1.8.9';
    engineVersion.dispatchEvent(new window.Event('input'));
    engineLoader.value = 'forge';
    engineLoader.dispatchEvent(new window.Event('change'));
    passed = passed && engineResult.textContent === '';
    engineSelect.value = 'horizon';
    engineSelect.dispatchEvent(new window.Event('change'));
    passed = passed && document.getElementById('home-engine').textContent === 'Horizon Rust'
      && document.getElementById('home-version').textContent === '26.3 · Vanilla';
    passed = passed && versionCards.every(card => card.disabled) && engineCards[1].getAttribute('aria-pressed') === 'true';
    passed = passed && engineVersion.readOnly && engineLoader.disabled
      && engineVersion.value === '26.3' && engineLoader.value === 'vanilla';
    checkEngineButton.click();
    passed = passed && (await engineTask)?.[0].includes('Horizon v0.2.97') && engineResult.textContent.includes('aún no habilitadas');
    try { await invoke('engine_status', {engine:'horizon',version:'1.8.9',loader:'fabric'}); passed = false; }
    catch (error) { passed = passed && typeof error === 'string'; }
    engineSelect.value = 'java';
    engineSelect.dispatchEvent(new window.Event('change'));
    passed = passed && !engineVersion.readOnly && !engineLoader.disabled
      && engineVersion.value === '1.8.9' && engineLoader.value === 'forge';
    engineVersion.value = '1.21.11';
    engineLoader.value = 'fabric';
    engineVersion.dispatchEvent(new window.Event('input'));
    try { await invoke('java_install', {major:0}); passed = false; }
    catch (error) { passed = passed && error === 'Versión Java no admitida'; }
    if (passed) {
      document.getElementById('java-major').value = '21';
      installButton.click();
      passed = await installationTask === 21
        && installResult.textContent.includes('Java 21 instalado')
        && (await invoke('java_discover')).includes(21);
    }
  } finally {
    await invoke('smoke_result', {passed});
  }
}
smoke().catch(() => { profileResult.textContent = 'Error en comprobación de arranque.'; });
