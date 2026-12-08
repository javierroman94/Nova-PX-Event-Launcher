/* Manejo con mando (Xbox, PlayStation o cualquiera «estándar»): cruceta o palanca izquierda mueven el foco al botón
   más cercano en esa dirección, A pulsa, B cierra o vuelve, LB/RB cambian de sección y Start abre la hoja de atajos.
   Solo se escucha el mando mientras hay uno conectado y la ventana está a la vista. */
(function () {
  const FOCUSABLE = 'button, a[href], input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"])';
  const REPEAT_MS = 170;
  let raf = 0;
  let last = {};
  let nextAt = 0;
  let toldOnce = false;

  // Se cuentan también los que están fuera de la vista (más abajo en una lista larga): al elegirlos se hace scroll.
  const visible = (el) => {
    if (el.disabled || el.closest('[hidden], [inert]')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  };
  // Dentro de una ventana abierta (diálogo o Ajustes) el foco no sale de ella.
  function scope() {
    const dialogs = [...document.querySelectorAll('dialog[open]')];
    if (dialogs.length) return dialogs[dialogs.length - 1];
    const settings = document.querySelector('#page-settings.open');
    return settings || document;
  }
  const candidates = () => [...scope().querySelectorAll(FOCUSABLE)].filter(visible);

  // Elige el elemento más cercano en la dirección pedida (dx, dy ∈ -1, 0, 1).
  function nearest(from, dx, dy, list) {
    const a = from.getBoundingClientRect();
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestScore = Infinity;
    for (const el of list) {
      if (el === from) continue;
      const b = el.getBoundingClientRect();
      const bx = b.left + b.width / 2, by = b.top + b.height / 2;
      const along = dx ? (bx - ax) * dx : (by - ay) * dy;
      if (along <= 4) continue;
      const across = dx ? Math.abs(by - ay) : Math.abs(bx - ax);
      const score = along + across * 2.2;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    return best;
  }

  function move(dx, dy) {
    const list = candidates();
    if (!list.length) return;
    const cur = document.activeElement && list.includes(document.activeElement) ? document.activeElement : null;
    const target = cur ? nearest(cur, dx, dy, list) : list[0];
    if (!target) return;
    target.focus({ preventScroll: false });
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    document.documentElement.classList.add('pad-nav');
  }

  const key = (k) => document.activeElement && document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  function back() {
    const dialogs = [...document.querySelectorAll('dialog[open]')];
    // Igual que Escape: primero el evento «cancel» (algunos diálogos resuelven su respuesta ahí) y luego se cierra.
    if (dialogs.length) {
      const d = dialogs[dialogs.length - 1];
      if (d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close();
      return;
    }
    const settings = document.querySelector('#page-settings.open');
    if (settings) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return; }
    key('Escape');
  }
  // LB/RB: sección anterior o siguiente del menú lateral.
  function section(step) {
    const tabs = [...document.querySelectorAll('.sidebar .tab-btn[data-tab]')].filter(visible);
    if (!tabs.length) return;
    const i = Math.max(0, tabs.findIndex((t) => t.classList.contains('active')));
    const next = tabs[(i + step + tabs.length) % tabs.length];
    next.click();
    next.focus();
  }

  function pressed(pad, i) { const b = pad.buttons[i]; return !!(b && (b.pressed || b.value > 0.5)); }
  function poll() {
    raf = 0;
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    if (!pads.length) return;
    if (!document.hidden && document.hasFocus()) {
      const pad = pads[0];
      const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
      const now = performance.now();
      const dir = {
        up: pressed(pad, 12) || ay < -0.6, down: pressed(pad, 13) || ay > 0.6,
        left: pressed(pad, 14) || ax < -0.6, right: pressed(pad, 15) || ax > 0.6
      };
      const any = dir.up || dir.down || dir.left || dir.right;
      if (any && now >= nextAt) {
        move(dir.left ? -1 : dir.right ? 1 : 0, dir.left || dir.right ? 0 : dir.up ? -1 : 1);
        nextAt = now + (last.dir ? REPEAT_MS : REPEAT_MS * 2);
      }
      if (!any) nextAt = 0;
      last.dir = any;
      const edge = (i, fn) => { const p = pressed(pad, i); if (p && !last[i]) fn(); last[i] = p; };
      edge(0, () => { const el = document.activeElement; if (el && el !== document.body) el.click(); else move(0, 1); });
      edge(1, back);
      edge(4, () => section(-1));
      edge(5, () => section(1));
      edge(9, () => window.NovaAtajos && window.NovaAtajos.open());
    }
    raf = requestAnimationFrame(poll);
  }

  window.addEventListener('gamepadconnected', () => {
    if (!toldOnce && typeof toast === 'function') { toast('Mando conectado: cruceta para moverte, A para pulsar y B para volver.'); toldOnce = true; }
    if (!raf) raf = requestAnimationFrame(poll);
  });
  window.addEventListener('focus', () => { if (!raf) raf = requestAnimationFrame(poll); });
  // Al usar el ratón o el teclado se quita el resaltado del mando.
  window.addEventListener('mousemove', () => document.documentElement.classList.remove('pad-nav'), { passive: true });

  window.NovaMando = { nearest };
}());
