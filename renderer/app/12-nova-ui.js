/* Nova PX — avisos con botón y el avance de «Preparando…» en el botón de descargas. */
(function () {
  'use strict';

  /* ---------- avisos ---------- */
  // Tarjeta con el logo de Nova PX, un título, un texto y un botón. Se va sola a los 6 s (o al pasar el mouse, espera).
  function pexyToast(o) {
    const box = $('toasts');
    if (!box || !o) return;
    const t = el('div', 'ptoast nv-cut');
    t.setAttribute('role', 'status');
    const img = el('img', 'ptoast-pexy');
    img.src = 'images/logo.png';
    img.alt = '';
    const body = el('div', 'ptoast-body');
    body.append(el('span', 'ptoast-kicker', 'Nova PX te avisa'), el('strong', 'ptoast-title pii', o.title || ''), el('span', 'ptoast-text', o.text || ''));
    t.append(img, body);
    if (o.label && typeof o.run === 'function') {
      const b = el('button', 'ptoast-btn', o.label);
      b.type = 'button';
      b.addEventListener('click', () => { close(); try { o.run(); } catch {} });
      t.append(b);
    }
    let timer = null;
    const close = () => { clearTimeout(timer); t.classList.add('out'); setTimeout(() => t.remove(), 320); };
    const arm = () => { clearTimeout(timer); timer = setTimeout(close, 6000); };
    t.addEventListener('mouseenter', () => clearTimeout(timer));
    t.addEventListener('mouseleave', arm);
    box.append(t);
    // Como mucho 3 avisos a la vez: el más viejo se va.
    const all = box.querySelectorAll('.ptoast');
    if (all.length > 3) all[0].remove();
    try { if (window.NovaSound) window.NovaSound.event('info'); } catch {}
    arm();
  }
  window.pexyToast = pexyToast;

  /* ---------- lo que se prepara o se está jugando ---------- */
  // Ya no hay barra inferior (ni teclas 1-9). El panel de Inicio (#np) no se dibuja, pero mientras está visible
  // («Preparando…» o «Jugando ahora») aparece en la lista de descargas, y pulsarlo reabre el panel de juego. Solo
  // rellena el botón de descargas si hay un porcentaje; sin él queda como entrada «tranquila» de la lista.
  // La pastilla de estado de arriba también reabre el panel.
  const np = $('np');
  const TASK = 'juego';
  let shown = false;
  const reopen = () => { if (window.Downloads) window.Downloads.toggle(false); if (np && !np.hidden) np.click(); };
  function syncProgress() {
    const D = window.Downloads;
    const pill = $('run-pill');
    const on = !!np && !np.hidden;
    if (pill) {
      pill.classList.toggle('run-open', on);
      if (on) { pill.setAttribute('role', 'button'); pill.tabIndex = 0; pill.title = 'Abrir el panel del juego'; }
      else { pill.removeAttribute('role'); pill.removeAttribute('tabindex'); pill.title = 'Estado del juego'; }
    }
    if (!D || !np) return;
    if (on) {
      shown = true;
      const src = $('np-progress');
      const withPct = src && !src.hidden;
      const pct = withPct ? Number(src.value) : -1;
      D.progress(TASK, ($('np-title') && $('np-title').textContent) || 'Minecraft', ($('np-status') && $('np-status').textContent) || '', Number.isFinite(pct) ? pct : -1, reopen, !withPct);
    } else if (shown) {
      shown = false;
      D.clear(TASK);
    }
  }
  const pill = $('run-pill');
  if (pill) {
    pill.addEventListener('click', () => { if (pill.classList.contains('run-open')) reopen(); });
    pill.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && pill.classList.contains('run-open')) { e.preventDefault(); reopen(); } });
  }
  if (np) new MutationObserver(syncProgress).observe(np, { attributes: true, childList: true, subtree: true, characterData: true });
  syncProgress();
})();
