/* Hoja de atajos de teclado. Se abre con «?» o Ctrl+/ (y desde el menú de Ayuda). Ctrl+, abre Ajustes. */
(function () {
  const ATAJOS = [
    [['Ctrl', 'K'], 'Buscar en el launcher'],
    [['1', '…', '9'], 'Elegir una de tus partidas en la barra de abajo'],
    [['Enter'], 'Jugar la partida elegida'],
    [['Ctrl', ','], 'Abrir Ajustes'],
    [['Esc'], 'Cerrar la ventana o el menú abierto'],
    [['Tab'], 'Pasar al siguiente botón o campo'],
    [['?'], 'Ver esta lista de atajos'],
    [['Shift derecho'], 'Dentro del juego, con Nova Client: abrir su menú'],
    [['C'], 'Dentro del juego, con Nova Client: zoom mientras la mantienes']
  ];
  let dlg = null;

  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'event-modal';
    dlg.id = 'kb-dialog';
    dlg.setAttribute('aria-labelledby', 'kb-title');
    const body = document.createElement('div');
    body.className = 'event-modal-body';
    const h = document.createElement('h3');
    h.id = 'kb-title';
    h.textContent = 'Atajos de teclado';
    const list = document.createElement('dl');
    list.className = 'kb-list';
    for (const [keys, what] of ATAJOS) {
      const dt = document.createElement('dt');
      for (const k of keys) { const kbd = document.createElement('kbd'); kbd.textContent = k; dt.append(kbd); }
      const dd = document.createElement('dd');
      dd.textContent = what;
      list.append(dt, dd);
    }
    const row = document.createElement('div');
    row.className = 'modal-actions';
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'primary';
    ok.textContent = 'Entendido';
    ok.addEventListener('click', () => dlg.close());
    row.append(ok);
    body.append(h, list, row);
    dlg.append(body);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg);
  }

  function open() {
    if (!dlg) build();
    if (!dlg.open) dlg.showModal();
  }

  const typing = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === '/') { e.preventDefault(); open(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key === ',') {
      e.preventDefault();
      if (typeof goTo === 'function') goTo('settings');
      return;
    }
    if (e.key === '?' && !e.ctrlKey && !e.altKey && !e.metaKey && !typing(e.target) && !document.querySelector('dialog[open]')) {
      e.preventDefault();
      open();
    }
  });

  window.NovaAtajos = { open, ATAJOS };
}());
