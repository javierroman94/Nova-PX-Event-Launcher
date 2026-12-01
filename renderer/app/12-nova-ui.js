/* Nova PX — barra inferior (barra rápida 1-9, descarga en curso y amigos) y avisos con botón. */
(function () {
  'use strict';
  const T = window.NovaTiempo;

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

  /* ---------- barra inferior ---------- */
  const bar = $('novabar');
  if (!bar) return;
  const hot = $('nb-hot');
  let slots = [];
  let selected = -1;

  function lastPlayedOrder(a, b) {
    return String(b.lastPlayedAt || b.installedAt || '').localeCompare(String(a.lastPlayedAt || a.installedAt || ''));
  }

  async function paintHotbar() {
    let packs = [];
    try { packs = await window.api.modpackInstalled(); } catch {}
    slots = (Array.isArray(packs) ? packs : []).slice().sort(lastPlayedOrder).slice(0, 9);
    hot.replaceChildren();
    for (let i = 0; i < 9; i++) {
      const p = slots[i];
      const s = el('button', 'nb-slot');
      s.type = 'button';
      s.append(el('b', 'nb-key', String(i + 1)));
      if (p) {
        const icon = packIcon(p, 'nb-icon');
        s.prepend(icon);
        const time = p.play && p.play.total ? ` · ${T.texto(p.play.total)} jugado` : '';
        s.title = `${p.title} — Minecraft ${p.mcVersion}${time}\nTecla ${i + 1} para elegirlo, Enter para jugar`;
        s.setAttribute('aria-label', `${p.title}, tecla ${i + 1}`);
        // Primer clic elige, segundo clic juega (no hay manejador de doble clic: lanzaría dos veces).
        s.addEventListener('click', () => (selected === i ? play() : pick(i)));
      } else {
        s.disabled = true;
        s.classList.add('empty');
        s.setAttribute('aria-label', `Casilla ${i + 1} vacía`);
      }
      if (i === selected) s.classList.add('sel');
      hot.append(s);
    }
  }

  function pick(i) {
    if (!slots[i]) return;
    selected = i;
    hot.querySelectorAll('.nb-slot').forEach((s, k) => s.classList.toggle('sel', k === i));
    $('nb-pick').textContent = slots[i].title;
    $('nb-pick-hint').hidden = false;
  }
  // Un solo arranque a la vez: clics o Enter repetidos en los próximos 5 s no lanzan otra copia.
  let startedAt = 0;
  function play() {
    const p = slots[selected];
    if (!p || typeof playPack !== 'function' || Date.now() - startedAt < 5000) return;
    startedAt = Date.now();
    playPack(p.id);
  }

  // Teclas 1-9 eligen la casilla y Enter juega. Nunca mientras escribes o con una ventana encima.
  function busy(e) {
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return true;
    if (document.querySelector('dialog[open], .modal.open, #page-settings.open')) return true;
    return e.ctrlKey || e.altKey || e.metaKey;
  }
  document.addEventListener('keydown', (e) => {
    if (busy(e)) return;
    if (/^[1-9]$/.test(e.key) && slots[Number(e.key) - 1]) { pick(Number(e.key) - 1); e.preventDefault(); }
    else if (e.key === 'Enter' && selected >= 0 && document.activeElement === document.body) { play(); e.preventDefault(); }
    else if (e.key === 'Escape' && selected >= 0) { selected = -1; hot.querySelectorAll('.nb-slot').forEach((s) => s.classList.remove('sel')); $('nb-pick').textContent = ''; $('nb-pick-hint').hidden = true; }
  });

  /* descarga / preparación en curso: copia lo que dice el panel de «Preparando…» de Inicio */
  const np = $('np');
  const prog = $('nb-progress');
  function syncProgress() {
    const on = np && !np.hidden;
    $('nb-dl').hidden = !on;
    $('nb-pick-box').hidden = on;
    if (!on) return;
    $('nb-dl-title').textContent = ($('np-title') && $('np-title').textContent) || 'Preparando';
    $('nb-dl-status').textContent = ($('np-status') && $('np-status').textContent) || '';
    const src = $('np-progress');
    const pct = src && !src.hidden ? Number(src.value) || 0 : -1;
    prog.hidden = pct < 0;
    if (pct >= 0) prog.value = pct;
  }
  // El panel de Inicio ya no se dibuja (ver #np en styles.css): su clic, que reabre el panel de juego, pasa a la barra.
  $('nb-dl').addEventListener('click', () => { if (np) np.click(); });
  if (np) new MutationObserver(syncProgress).observe(np, { attributes: true, childList: true, subtree: true, characterData: true });
  syncProgress();

  /* amigos: conectados y mensajes sin leer */
  window.novaBarFriends = (r) => {
    const btn = $('nb-friends');
    if (!r || !r.enabled || !r.loggedIn) { btn.hidden = true; return; }
    btn.hidden = false;
    const friends = r.friends || [];
    const on = friends.filter((f) => f.online).length;
    const unread = friends.reduce((a, f) => a + (f.unread || 0), 0) + (r.incoming || []).length + (r.invites || []).length;
    $('nb-friends-text').textContent = on ? `Amigos · ${on} en línea` : 'Amigos';
    $('nb-friends-dot').classList.toggle('on', on > 0);
    const b = $('nb-friends-badge');
    b.hidden = !unread;
    b.textContent = String(Math.min(unread, 99));
  };
  $('nb-friends').addEventListener('click', () => goTo('friends'));

  paintHotbar();
  window.novaBarRefresh = paintHotbar;
  // La primera lista de amigos pudo llegar antes de que existiera la barra.
  if (window.friendsRefresh) window.friendsRefresh();
  // Se repinta al volver de jugar y cada vez que cambia la lista de perfiles.
  try { window.api.onClose(() => setTimeout(paintHotbar, 800)); } catch {}
  setInterval(() => { if (!document.hidden) paintHotbar(); }, 2 * 60 * 1000);
})();
