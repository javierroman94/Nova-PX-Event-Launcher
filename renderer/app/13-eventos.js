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
