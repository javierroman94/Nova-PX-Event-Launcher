'use strict';
/* Barra superior: búsqueda rápida (Ctrl+K), campana de avisos y tu cuenta con menú. */
(function () {
  const $ = (id) => document.getElementById(id);
  const right = document.querySelector('.top-right');
  if (!right) return;
  const mk = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const ICON = {
    search: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    bell: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 1112 0v5l2 2H4z"/><path d="M10 21h4"/></svg>'
  };

  /* ---- centro de avisos: historial de la sesión, sin guardar textos privados en disco ---- */
  const log = [];
  let unread = 0;
  let noticeFilter = 'all';
  let noticeList = null;
  const baseToast = window.toast;
  // Abre Ajustes en una sección por su nombre fijo (data-sec), que no cambia al traducir la interfaz.
  function openSettingsSection(sec) {
    goTo('settings');
    setTimeout(() => {
      const target = [...document.querySelectorAll('#page-settings .set-item')].find((b) => b.dataset.sec === sec);
      if (target) target.click();
    }, 0);
  }
  function paintBell() {
    dot.hidden = unread === 0;
    dot.textContent = unread > 9 ? '9+' : String(unread);
  }
  // Modo streamer: el nick se tapa al mostrar (no al guardar), así también vale si se activa después del aviso.
  const showText = (t) => (typeof maskNick === 'function' ? maskNick(t) : t);
  function paintNotices() {
    if (!noticeList) return;
    const rows = log.filter((n) => {
      if (noticeFilter === 'all') return true;
      if (noticeFilter === 'error') return n.kind === 'error';
      if (noticeFilter === 'warn') return n.kind === 'warn' || n.kind === 'warning';
      return !['error', 'warn', 'warning'].includes(n.kind);
    });
    noticeList.replaceChildren();
    if (!rows.length) {
      noticeList.append(mk('p', 'muted notice-empty', log.length ? 'No hay avisos en esta categoría.' : 'Todavía no hay avisos en esta sesión.'));
      return;
    }
    for (const n of rows) {
      const kind = n.kind === 'error' ? ' err' : (n.kind === 'warn' || n.kind === 'warning' ? ' warn' : '');
      const row = mk('div', 'pop-row notice-row' + kind);
      row.append(mk('span', 'notice-message', showText(n.text)), mk('small', 'muted', new Date(n.at).toLocaleString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })));
      noticeList.append(row);
    }
  }
  document.addEventListener('nova-streamer', () => paintNotices());
  window.toast = function (text, kind) {
    try {
      log.unshift({ text: String(text), kind: String(kind || 'info'), at: Date.now() });
      log.length = Math.min(log.length, 50);
      if (!(noticeList && noticeList.isConnected)) unread++; // con el centro abierto ya se está viendo
      paintBell();
      paintNotices();
    } catch {}
    return baseToast.apply(this, arguments);
  };

  const btnSearch = mk('button', 'top-ico');
  btnSearch.type = 'button'; btnSearch.title = 'Buscar (Ctrl+K)'; btnSearch.setAttribute('aria-label', 'Buscar'); btnSearch.innerHTML = ICON.search;
  const btnHelp = mk('button', 'top-ico');
  btnHelp.type = 'button'; btnHelp.title = 'Ayuda'; btnHelp.setAttribute('aria-label', 'Ayuda');
  btnHelp.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 114 2c-.9.6-1.6 1.1-1.6 2.1"/><path d="M12 17h.01"/></svg>';
  const btnBell = mk('button', 'top-ico');
  btnBell.type = 'button'; btnBell.title = 'Avisos'; btnBell.setAttribute('aria-label', 'Avisos'); btnBell.innerHTML = ICON.bell;
  const dot = mk('i', 'top-badge'); dot.hidden = true; btnBell.append(dot);
  const chip = mk('button', 'top-acct'); chip.type = 'button'; chip.title = 'Tu cuenta';
  chip.setAttribute('aria-label', 'Tu cuenta');
  const accountIcon = mk('span', 'top-acct-icon');
  accountIcon.setAttribute('aria-hidden', 'true');
  accountIcon.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="3"/><path d="M5 20v-2a7 7 0 0114 0v2"/></svg>';
  const av = mk('img'); av.alt = ''; av.width = 22; av.height = 22; av.hidden = true;
  const nm = mk('span', '', 'Iniciar sesión');
  chip.append(accountIcon, av, nm);
  right.prepend(chip);
  right.prepend(btnHelp);
  right.prepend(btnBell);
  right.prepend(btnSearch);

  function paintAcct() {
    const n = $('chip-name'), a = $('chip-avatar');
    nm.textContent = n ? n.textContent : 'Iniciar sesión';
    if (a && !a.hidden && a.getAttribute('src')) {
      if (av.src !== a.src) {
        av.hidden = true;
        av.src = a.src;
      }
    } else {
      av.hidden = true;
      av.removeAttribute('src');
    }
    accountIcon.hidden = !av.hidden;
  }
  av.addEventListener('load', () => { av.hidden = false; accountIcon.hidden = true; });
  av.addEventListener('error', () => { av.hidden = true; accountIcon.hidden = false; });
  const sess = $('chip-name');
  if (sess) new MutationObserver(paintAcct).observe(sess, { childList: true, characterData: true, subtree: true });
  const avSrc = $('chip-avatar');
  if (avSrc) new MutationObserver(paintAcct).observe(avSrc, { attributes: true });
  paintAcct();

  /* ---- menús desplegables ---- */
  let pop = null;
  let popAnchor = null;
  for (const button of [btnBell, btnHelp, chip]) button.setAttribute('aria-expanded', 'false');
  function closePop(restoreFocus = false) {
    if (!pop) return;
    pop.remove();
    pop = null;
    popAnchor.setAttribute('aria-expanded', 'false');
    if (restoreFocus) popAnchor.focus();
    popAnchor = null;
  }
  function openPop(anchor, build) {
    const was = popAnchor === anchor;
    closePop();
    if (was) return;
    pop = mk('div', 'top-pop');
    pop.setAttribute('role', 'group');
    pop.setAttribute('aria-label', anchor.title);
    popAnchor = anchor;
    anchor.setAttribute('aria-expanded', 'true');
    build(pop);
    document.body.append(pop);
    const r = anchor.getBoundingClientRect();
    pop.style.top = `${r.bottom + 8}px`;
    pop.style.left = `${Math.max(8, Math.min(r.right - pop.offsetWidth, window.innerWidth - pop.offsetWidth - 8))}px`;
    pop.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  }
  document.addEventListener('mousedown', (e) => { if (pop && !pop.contains(e.target) && !e.target.closest('.top-ico, .top-acct')) closePop(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePop(true); });
  window.addEventListener('resize', () => closePop());

  btnBell.addEventListener('click', () => {
    openPop(btnBell, (p) => {
      p.classList.add('notice-pop');
      const head = mk('div', 'notice-head');
      head.append(mk('h4', '', 'Centro de avisos'));
      const clear = mk('button', 'notice-clear', 'Borrar historial');
      clear.type = 'button';
      clear.disabled = log.length === 0;
      clear.addEventListener('click', () => {
        log.length = 0;
        unread = 0;
        paintBell();
        paintNotices();
        clear.disabled = true;
      });
      head.append(clear);
      p.append(head);

      const filters = mk('div', 'notice-filters');
      for (const [value, label] of [['all', 'Todos'], ['error', 'Errores'], ['warn', 'Advertencias'], ['info', 'Info']]) {
        const b = mk('button', noticeFilter === value ? 'notice-filter active' : 'notice-filter', label);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(noticeFilter === value));
        b.addEventListener('click', () => {
          noticeFilter = value;
          filters.querySelectorAll('button').forEach((item) => {
            const active = item === b;
            item.classList.toggle('active', active);
            item.setAttribute('aria-pressed', String(active));
          });
          paintNotices();
        });
        filters.append(b);
      }
      p.append(filters);
      noticeList = mk('div', 'notice-list');
      p.append(noticeList);
      const footer = mk('button', 'notice-settings', 'Configurar notificaciones');
      footer.type = 'button';
      footer.addEventListener('click', () => {
        closePop();
        openSettingsSection('Notificaciones');
      });
      p.append(footer);
      unread = 0;
      paintBell();
      paintNotices();
    });
  });

  btnHelp.addEventListener('click', () => {
    openPop(btnHelp, (p) => {
      const go = (label, fn) => { const b = mk('button', 'pop-item', label); b.type = 'button'; b.addEventListener('click', () => { closePop(); fn(); }); p.append(b); };
      p.append(mk('h4', '', 'Ayuda'));
      if (typeof isAdmin !== 'undefined' && isAdmin) go('Novedades y soporte', () => goTo('whatsnew'));
      go('Consola del juego (para resolver errores)', () => goTo('console'));
      go('Buscar en el launcher (Ctrl+K)', () => openSearch());
      go('Atajos de teclado (?)', () => window.NovaAtajos && window.NovaAtajos.open());
      go('Versiones y loaders', () => goTo('versions'));
      p.append(mk('p', 'muted', 'Dentro del juego, con Nova Client, abre su menú con Shift derecho. Zoom: mantén C.'));
    });
  });

  chip.addEventListener('click', () => {
    openPop(chip, (p) => {
      const go = (label, fn) => { const b = mk('button', 'pop-item', label); b.type = 'button'; b.addEventListener('click', () => { closePop(); fn(); }); p.append(b); };
      p.append(mk('h4', '', nm.textContent));
      go('Cuenta y sesión', () => goTo('account'));
      go('Skins y capas', () => goTo('skins'));
      go('Ajustes', () => goTo('settings'));
      const out = $('logout-btn');
      if (out && !out.hidden) go('Cerrar sesión', () => out.click());
    });
  });

  /* ---- búsqueda rápida ---- */
  async function openSearch() {
    closePop();
    if ($('qs-back')) return;
    const back = mk('div', 'qs-back'); back.id = 'qs-back';
    const box = mk('div', 'qs-box');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Búsqueda rápida');
    const inp = mk('input'); inp.type = 'text'; inp.placeholder = 'Buscar páginas, ajustes o modpacks…'; inp.setAttribute('aria-label', 'Buscar');
    const list = mk('div', 'qs-list');
    const previousFocus = document.activeElement;
    const shell = document.querySelector('.shell');
    const wasInert = shell.inert;
    function close() {
      back.remove();
      shell.inert = wasInert;
      previousFocus?.focus({ preventScroll: true });
    }
    back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
      if (e.key !== 'Tab') return;
      const controls = [inp, ...list.querySelectorAll('button')];
      if (document.activeElement !== (e.shiftKey ? controls[0] : controls.at(-1))) return;
      e.preventDefault();
      (e.shiftKey ? controls.at(-1) : controls[0]).focus();
    });
    box.append(inp, list); back.append(box); document.body.append(back);
    shell.inert = true;
    inp.focus();
    let packs = [];
    try { packs = await window.api.modpackInstalled(); } catch {}
    if (!back.isConnected) return;
    const items = [];
    for (const [tab, t] of Object.entries(PAGE_TITLES)) {
      if (tab === 'mods') continue;
      const btn = document.querySelector(`.tab-btn[data-tab="${tab}"]`);
      if (btn && btn.hidden) continue;
      items.push({ label: t[0], hint: t[1], run: () => goTo(tab) });
    }
    if (!$('nav-horizon').hidden) {
      items.push({ label: 'Abrir instancia privada', hint: 'Horizon experimental', run: () => {
        goTo('horizon');
        $('horizon-open').click();
      } });
    }
    for (const p of packs) items.push({ label: p.title, hint: `Modpack · Minecraft ${p.mcVersion}`, run: () => { goTo('modpacks'); openDetail(p); } });
    // Las secciones internas de Ajustes también se pueden abrir desde la búsqueda global.
    for (const section of document.querySelectorAll('#page-settings .set-item')) {
      if (section.hidden) continue;
      const sec = section.dataset.sec;
      if (!sec) continue;
      items.push({ label: section.textContent.trim(), hint: 'Ajustes · Configuración', run: () => openSettingsSection(sec) });
    }
    items.push({ label: 'Configurar notificaciones', hint: 'Acceso directo · Ajustes', run: () => openSettingsSection('Notificaciones') });
    let sel = 0, shown = [];
    const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    function paint() {
      const q = norm(inp.value.trim());
      // Primero lo que coincide por nombre; después lo que solo coincide por la descripción.
      const byLabel = items.filter((i) => !q || norm(i.label).includes(q));
      shown = byLabel.concat(items.filter((i) => q && !norm(i.label).includes(q) && norm(i.hint).includes(q))).slice(0, 9);
      sel = Math.min(sel, Math.max(0, shown.length - 1));
      list.replaceChildren(...shown.map((i, n) => {
        const r = mk('button', n === sel ? 'qs-item on' : 'qs-item'); r.type = 'button';
        r.append(mk('b', '', i.label), mk('small', 'muted', i.hint));
        r.addEventListener('click', () => run(i));
        return r;
      }));
      if (!shown.length) list.append(mk('p', 'muted', 'Nada coincide.'));
    }
    function run(i) { close(); i.run(); }
    inp.addEventListener('input', () => { sel = 0; paint(); });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { sel = Math.max(0, Math.min(sel + 1, shown.length - 1)); paint(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); paint(); e.preventDefault(); }
      else if (e.key === 'Enter' && shown[sel]) { e.preventDefault(); run(shown[sel]); } // sin esto, el Enter pulsaba el botón que recibe el foco al abrir Ajustes
    });
    paint();
  }
  btnSearch.addEventListener('click', openSearch);
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); } });
})();
