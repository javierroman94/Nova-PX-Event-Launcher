/* Interfaz del launcher — Ideas de otros launchers para los eventos: precarga, recordatorio, estado del servidor,
 * inscripción y resultados. Se carga después de 12-nova-ui.js (usa $, el, toast, cleanError, askPassword y pexyToast). */
(function () {
  const g = (id) => document.getElementById(id);

  /* ---------- precarga del evento ---------- */
  const TEXTOS = {
    none: 'Baja el evento antes para entrar al instante.',
    running: 'Precargando…',
    done: 'Listo: el evento ya está descargado.',
    partial: 'Minecraft y el loader ya están. Los mods protegidos se bajan al jugar.',
    'need-password': 'Falta la contraseña de instalación para bajar los mods.',
    error: 'No se pudo precargar.'
  };
  const ETAPAS = {
    manifest: 'leer el evento',
    mods: 'preparar los mods',
    java: 'preparar Java',
    loader: 'preparar el loader',
    minecraft: 'preparar Minecraft'
  };
  let estado = { state: 'none' };
  function pintar(st) {
    estado = st || { state: 'none' };
    const btn = g('preload-btn');
    const txt = g('preload-text');
    const bar = g('preload-progress');
    if (!btn || !txt) return;
    const s = estado.state;
    const row = g('preload-row');
    if (row) row.dataset.state = s;
    btn.disabled = s === 'running' || s === 'done';
    btn.textContent = s === 'done' ? 'Precargado' : s === 'running' ? 'Precargando…' : s === 'need-password' ? 'Escribir contraseña' : s === 'error' ? 'Reintentar' : 'Precargar ahora';
    if (s === 'error') {
      const etapa = ETAPAS[estado.stage];
      txt.textContent = [etapa ? `No se pudo ${etapa}.` : TEXTOS.error, estado.error].filter(Boolean).join(' ');
    } else {
      txt.textContent = s === 'running' && estado.text ? estado.text : TEXTOS[s] || TEXTOS.none;
    }
    if (bar) {
      bar.hidden = true;
      bar.value = 0;
    }
  }
  async function precargar() {
    let password = '';
    if (estado.state === 'need-password') {
      const typed = await askPassword(!!estado.wrong);
      if (typed === null) return;
      password = typed;
    }
    pintar({ state: 'running' });
    try {
      const r = await window.api.preloadStart(password);
      pintar(r);
      if (r && r.state === 'done') toast('Evento precargado: el día del evento entras al instante.', 'success');
    } catch (e) {
      pintar({ state: 'error', error: cleanError(e) });
    }
  }
  const btn = g('preload-btn');
  if (btn) btn.addEventListener('click', precargar);
  if (window.api.onPreloadState) window.api.onPreloadState(pintar);
  if (window.api.onPreloadStatus) window.api.onPreloadStatus((d) => { if (estado.state === 'running' && g('preload-text')) g('preload-text').textContent = String((d && d.text) || '').slice(0, 120); });
  if (window.api.onPreloadProgress) {
    window.api.onPreloadProgress((d) => {
      const bar = g('preload-progress');
      if (!bar || !d || !d.total) return;
      bar.hidden = false;
      bar.value = Math.min(100, Math.round((Number(d.task) / Number(d.total)) * 100)) || 0;
    });
  }
  window.api.preloadState().then(pintar).catch(() => {});
  window.novaPreloadState = () => estado;
})();

/* ---------- recordatorio antes del evento (como Riot o Battle.net) ---------- */
(function () {
  if (!window.api.onEventReminder) return;
  window.api.onEventReminder((d) => {
    if (!d || !d.title) return;
    const empezo = d.key === 'start';
    const abrir = () => { try { goTo('home'); } catch {} };
    const accion = empezo
      ? () => { abrir(); const b = document.getElementById('play-btn'); if (b && !b.disabled) b.click(); }
      : abrir;
    if (typeof window.pexyToast === 'function') {
      window.pexyToast({ title: String(d.title).slice(0, 80), text: String(d.body || '').slice(0, 140), label: empezo ? 'Jugar' : 'Ver evento', run: accion });
    } else {
      toast(String(d.title).slice(0, 80), 'info');
    }
  });
})();

/* ---------- inscripción al evento ---------- */
(function () {
  const g = (id) => document.getElementById(id);
  let st = { available: false };
  function texto(s) {
    if (s.error) return s.error;
    const cupo = s.cap ? `${s.count} de ${s.cap} lugares ocupados` : `${s.count} inscrito${s.count === 1 ? '' : 's'}`;
    if (s.joined) return `Ya estás inscrito · ${cupo}`;
    if (!s.open) return 'La inscripción está cerrada.';
    if (s.cap && s.count >= s.cap) return `Cupo lleno · ${cupo}`;
    return cupo;
  }
  function pintar(s) {
    st = s || { available: false };
    const row = g('signup-row');
    if (!row) return;
    row.hidden = !st.available;
    if (row.hidden) return;
    const btn = g('signup-btn');
    row.dataset.joined = st.joined ? '1' : '';
    btn.textContent = st.joined ? 'Cancelar inscripción' : 'Inscribirme';
    btn.disabled = !st.joined && (!st.open || !!st.error || (st.cap && st.count >= st.cap));
    g('signup-text').textContent = texto(st);
  }
  async function refrescar() {
    try { pintar(await window.api.eventSignupState()); } catch { pintar({ available: false }); }
  }
  const btn = g('signup-btn');
  if (btn) {
    btn.addEventListener('click', async () => {
      const salir = st.joined;
      if (salir && !(await askConfirm('¿Cancelar tu inscripción? Tu lugar queda libre para otra persona.', 'Cancelar inscripción', 'Seguir inscrito'))) return;
      btn.disabled = true;
      try {
        const r = await window.api.eventSignup(!salir);
        pintar(r);
        toast(salir ? 'Inscripción cancelada.' : '¡Listo! Ya estás inscrito en el evento.', 'success');
      } catch (e) {
        toast(cleanError(e), 'error');
        refrescar();
      }
    });
  }
  window.refreshSignup = refrescar;
  setTimeout(refrescar, 2500);
  setInterval(() => { if (!document.hidden) refrescar(); }, 2 * 60 * 1000);
  if (window.api.onAuthChanged) window.api.onAuthChanged(() => setTimeout(refrescar, 1500));

  // Administración: lista de inscritos del evento publicado.
  const load = g('ad-signups-load');
  if (load) {
    load.addEventListener('click', async () => {
      const list = g('ad-signups-list');
      const count = g('ad-signups-count');
      load.disabled = true;
      count.textContent = 'Cargando…';
      try {
        const r = await window.api.adminSignups();
        list.replaceChildren();
        r.list.forEach((x) => {
          const li = el('li', x.verified ? 'verified' : '');
          li.append(el('strong', '', x.nick), el('span', 'muted', x.verified ? ' · premium verificado' : ''));
          list.append(li);
        });
        count.textContent = r.event ? `${r.count} inscrito${r.count === 1 ? '' : 's'}` : 'No hay evento publicado.';
      } catch (e) {
        count.textContent = cleanError(e);
      } finally {
        load.disabled = false;
      }
    });
  }
})();

/* ---------- insignias de Nova: una por cada evento que jugaste (como los clientes Lunar o Badlion) ---------- */
// Vienen del Worker, que solo las da al jugar el evento mientras está activo. Se muestran con textContent.
function cleanBadges(list) {
  return (Array.isArray(list) ? list : []).filter((b) => b && /^[a-z0-9][a-z0-9-]{2,79}$/.test(String(b.id || ''))).slice(-60)
    .map((b) => ({ id: String(b.id), name: String(b.name || b.id).slice(0, 40), at: Number(b.at) || 0 }));
}
// Color estable por evento: la misma insignia se ve igual en todos los launchers.
function badgeHue(id) {
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}
function badgeChip(b) {
  const c = el('span', 'nv-badge', b.name);
  c.style.setProperty('--bh', String(badgeHue(b.id)));
  c.title = b.at ? `${b.name} · ${new Date(b.at).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}` : b.name;
  return c;
}
// Resumen corto para la fila de un amigo: 🏅 3
function badgeCount(list) {
  const bs = cleanBadges(list);
  if (!bs.length) return null;
  const c = el('span', 'fr-badges', `🏅 ${bs.length}`);
  c.title = `Insignias de eventos: ${bs.map((b) => b.name).join(', ')}`;
  return c;
}
// Bloque con todas las insignias (tu tarjeta y el perfil de un amigo).
function badgeShelf(list, title) {
  const bs = cleanBadges(list);
  const box = el('div', 'nv-badges');
  box.append(el('span', 'nv-badges-title muted', title || 'Insignias de eventos'));
  const row = el('div', 'nv-badges-row');
  if (!bs.length) row.append(el('span', 'muted fr-small', 'Juega un evento de Nova PX para ganar tu primera insignia.'));
  bs.slice().reverse().forEach((b) => row.append(badgeChip(b)));
  box.append(row);
  return box;
}
window.NovaBadges = { cleanBadges, badgeHue, badgeChip, badgeCount, badgeShelf };

/* ---------- servidores recomendados con ping (como Feather o Lunar) ---------- */
(function () {
  const g = (id) => document.getElementById(id);
  const nivel = (ms) => (!ms ? '' : ms < 80 ? 'good' : ms < 160 ? 'ok' : 'bad');
  // Elegir con qué perfil entrar: primero los de la misma versión del servidor.
  async function elegirPerfil(srv) {
    const packs = (await window.api.modpackInstalled().catch(() => [])) || [];
    if (!packs.length) { toast('Crea o instala un perfil en Modpacks para entrar a este servidor.', 'info'); try { goTo('modpacks'); } catch {} return null; }
    const orden = packs.slice().sort((a, b) => (b.mcVersion === srv.mc) - (a.mcVersion === srv.mc));
    return new Promise((resolve) => {
      const m = openModal('srv-pick', `Entrar a ${srv.name}`);
      m.body.append(el('h3', '', `Entrar a ${srv.name}`), el('p', 'muted', srv.mc ? `El servidor usa Minecraft ${srv.mc}. Elige con qué perfil entrar.` : 'Elige con qué perfil entrar.'));
      const list = el('div', 'srv-pick-list');
      let elegido = null;
      orden.slice(0, 20).forEach((p) => {
        const b = el('button', p.mcVersion === srv.mc ? 'primary' : '', `${p.title} · ${p.mcVersion}`);
        b.type = 'button';
        b.addEventListener('click', () => { elegido = p.id; m.dlg.close(); });
        list.append(b);
      });
      m.body.append(list);
      m.dlg.addEventListener('close', () => resolve(elegido));
      m.open();
    });
  }
  async function pintar() {
    const card = g('srv-card');
    const box = g('srv-list');
    if (!card || !box) return;
    let list = [];
    try { list = await window.api.recoServersList(); } catch {}
    card.hidden = !list.length;
    box.replaceChildren();
    list.forEach((srv) => {
      const row = el('div', 'srv-row');
      const info = el('div', 'srv-info');
      info.append(el('strong', '', srv.official ? `${srv.name} · Oficial NOVA PX` : srv.name), el('span', 'muted srv-desc', srv.description || srv.address));
      const st = el('span', 'srv-state muted', 'Consultando…');
      const go = el('button', 'srv-go', 'Entrar');
      go.type = 'button';
      go.addEventListener('click', async () => {
        const id = await elegirPerfil(srv);
        if (id && typeof playPack === 'function') playPack(id, { joinHost: srv.address });
      });
      row.append(info, st, go);
      box.append(row);
      window.api.recoServersPing(srv.i).then((r) => {
        st.replaceChildren();
        const dot = el('i', `dot ${r.online ? 'on' : 'off'}`);
        const t = r.online ? [r.players ? `${Number(r.players.online).toLocaleString('es')}/${Number(r.players.max).toLocaleString('es')}` : 'En línea', r.ms ? `${r.ms} ms` : ''].filter(Boolean).join(' · ') : 'Sin respuesta';
        st.append(dot, el('span', '', t));
        st.dataset.ping = r.online ? nivel(r.ms) : '';
      }).catch(() => { st.textContent = 'Sin respuesta'; });
    });
  }
  setTimeout(pintar, 3000);
  setInterval(() => { if (!document.hidden) pintar(); }, 3 * 60 * 1000);
  if (window.api.onRemoteChanged) window.api.onRemoteChanged(() => setTimeout(pintar, 500));
})();

/* ---------- armario: capas de Nova (idea de OneClient) ---------- */
(function () {
  const g = (id) => document.getElementById(id);
  const C = window.NovaCapes;
  if (!C || !g('nova-capes')) return;
  let elegida = '';
  const datos = () => (window.friendsData && window.friendsData()) || {};
  function mini(id, badges) {
    const tex = C.textura(id, badges);
    const cv = document.createElement('canvas');
    cv.width = 40; cv.height = 64;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    if (tex) ctx.drawImage(tex, 1, 1, 10, 16, 0, 0, 40, 64);
    return cv;
  }
  function pintar() {
    const me = datos().me || {};
    const badges = (window.NovaBadges ? window.NovaBadges.cleanBadges(me.badges) : []);
    const actual = String(me.cape || '');
    const season = window.NovaSeasons ? window.NovaSeasons.seasonFor(new Date()) : '';
    const box = g('nova-capes');
    box.replaceChildren();
    const grupos = [['propia', 'Exclusivas'], ['nova', 'Colección Nova'], ['temporada', 'De temporada'], ['evento', 'De tus eventos']];
    const nick = typeof currentUser !== 'undefined' && currentUser ? currentUser.name : '';
    const lista = C.disponibles({ season, badges, actual, nick });
    for (const [kind, titulo] of grupos) {
      const items = lista.filter((x) => x.kind === kind);
      if (!items.length) continue;
      box.append(el('small', 'nova-capes-title muted', titulo));
      const row = el('div', 'nova-capes-row');
      items.forEach((c) => {
        const b = el('button', `nova-cape${c.id === actual ? ' on' : ''}${c.id === elegida ? ' picked' : ''}`);
        b.type = 'button';
        b.title = c.name + (c.id === actual ? ' (la tienes puesta)' : '');
        b.append(mini(c.id, badges), el('span', '', c.name));
        b.addEventListener('click', () => {
          elegida = c.id;
          if (window.NovaSkins && window.NovaSkins.previewCape) window.NovaSkins.previewCape(C.textura(c.id, badges));
          g('nova-cape-use').disabled = c.id === actual;
          g('nova-cape-note').textContent = c.id === actual ? 'Ya la tienes puesta.' : `Vista previa: ${c.name}`;
          pintar();
        });
        row.append(b);
      });
      box.append(row);
    }
    if (!season) box.append(el('small', 'muted fr-small', 'Ahora no hay temporada. La próxima colección llega en Halloween, Navidad o Carnaval.'));
  }
  async function usar(id) {
    try {
      const r = await window.api.setCape(id);
      toast(r.cape ? 'Capa puesta: tus amigos ya la ven.' : 'Quitaste tu capa de Nova.', 'success');
      if (window.friendsRefresh) await window.friendsRefresh();
      elegida = '';
      g('nova-cape-use').disabled = true;
      g('nova-cape-note').textContent = '';
      pintar();
    } catch (e) { toast(cleanError(e), 'error'); }
  }
  g('nova-cape-use').addEventListener('click', () => elegida && usar(elegida));
  g('nova-cape-off').addEventListener('click', () => usar(''));
  window.novaCapesShow = pintar;
  // Capas propias del administrador (data/capas.json): también las usan los perfiles de amigos.
  const cargarPropias = () => window.api.getData('capas').then((d) => { C.propias(d); pintar(); }).catch(() => {});
  setTimeout(cargarPropias, 2500);
  if (window.api.onRemoteChanged) window.api.onRemoteChanged(() => setTimeout(cargarPropias, 800));
})();
