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
    txt.textContent = s === 'error' && estado.error ? `${TEXTOS.error} ${estado.error}` : s === 'running' && estado.text ? estado.text : TEXTOS[s] || TEXTOS.none;
    if (bar && s !== 'running') bar.hidden = true;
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

/* ---------- recordatorio de Pexy antes del evento (como Riot o Battle.net) ---------- */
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
