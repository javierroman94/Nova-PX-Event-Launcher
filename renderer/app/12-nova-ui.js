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

  /* ---------- lo que se prepara para jugar ---------- */
  // Ya no hay barra inferior (ni teclas 1-9): el avance de «Preparando…» del panel de Inicio (#np, que no se dibuja)
  // se ve en el botón de descargas de arriba, junto con el resto de descargas. Pulsarlo en la lista reabre el panel de juego.
  const np = $('np');
  const TASK = 'juego';
  let shown = false;
  function syncProgress() {
    const D = window.Downloads;
    if (!D || !np) return;
    const src = $('np-progress');
    const preparing = !np.hidden && src && !src.hidden;
    if (preparing) {
      shown = true;
      const pct = Number(src.value);
      D.progress(TASK, ($('np-title') && $('np-title').textContent) || 'Preparando', ($('np-status') && $('np-status').textContent) || '', Number.isFinite(pct) ? pct : -1, () => { D.toggle(false); np.click(); });
    } else if (shown) {
      shown = false;
      D.clear(TASK);
    }
  }
  if (np) new MutationObserver(syncProgress).observe(np, { attributes: true, childList: true, subtree: true, characterData: true });
  syncProgress();
})();
