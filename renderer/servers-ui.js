/* Servidores de prueba (solo administradores). Usa $, el, toast, cleanError y askConfirm de app.js solo cuando se llama. */
(function () {
  const g = (id) => document.getElementById(id);
  let current = null; // id del servidor abierto
  let servers = [];
  let types = [];
  let selection = 0;
  let listRequest = 0;
  const operations = new Map();
  const KEEP_LINES = 400;

  // [clave, etiqueta, tipo, valor por defecto, ayuda]
  const GROUPS = [
    ['🏷️ General', [
      ['motd', 'Mensaje del servidor', 'text', 'Servidor de pruebas Nova PX', 'Lo que ven los jugadores en la lista de servidores.'],
      ['server-port', 'Puerto', 'number', '25565', 'Para entrar usa localhost y este puerto.'],
      ['max-players', 'Jugadores máximos', 'number', '10', '']
    ]],
    ['🎮 Reglas del juego', [
      ['gamemode', 'Modo de juego', ['survival', 'creative', 'adventure', 'spectator'], 'survival', ''],
      ['difficulty', 'Dificultad', ['peaceful', 'easy', 'normal', 'hard'], 'easy', ''],
      ['pvp', 'PvP', 'bool', 'true', 'Que los jugadores se puedan golpear entre sí.'],
      ['allow-flight', 'Permitir volar', 'bool', 'false', 'Evita que te expulsen por volar con mods o plugins.']
    ]],
    ['🔐 Acceso', [
      ['online-mode', 'Solo cuentas premium', 'bool', 'true', 'Apágalo para que entren cuentas no premium.'],
      ['white-list', 'Lista blanca', 'bool', 'false', 'Solo entran los jugadores que agregues con /whitelist.']
    ]],
    ['🌍 Mundo', [
      ['level-name', 'Nombre del mundo', 'text', 'world', 'Carpeta donde se guarda el mundo.'],
      ['level-seed', 'Semilla', 'text', '', 'Vacío = mundo aleatorio.'],
      ['spawn-protection', 'Protección del spawn', 'number', '16', 'Radio en bloques donde solo los operadores construyen.'],
      ['view-distance', 'Distancia de visión', 'number', '10', 'Más alta se ve más lejos pero pide más memoria.']
    ]]
  ];

  // Tus servidores de prueba, también en la Biblioteca para que se vean donde creas perfiles.
  async function paintLibrary() {
    const box = g('mp-servers');
    if (!box) return;
    let list = [];
    try { if (await window.api.srvAllowed()) list = await window.api.srvList(); } catch {}
    box.textContent = '';
    box.hidden = !list.length;
    if (!list.length) return;
    box.append(el('h3', 'mp-heading', 'Mis servidores de prueba'));
    const row = el('div', 'mp-srv-row');
    list.forEach((s) => {
      const c = el('button', 'mp-srv'); c.type = 'button';
      c.append(el('span', 'mp-srv-ic', '🖥️'), el('b', '', s.name), el('small', 'muted', `${(s.type || '').toUpperCase()} · Minecraft ${s.mc}`));
      c.addEventListener('click', () => { current = s.id; goTo('servers'); });
      row.append(c);
    });
    box.append(row);
  }
  window.serversPaintLibrary = paintLibrary;

  async function refreshNav() {
    let ok = false;
    try { ok = !!(await window.api.srvAllowed()); } catch {}
    const nav = g('nav-servers');
    nav.hidden = !ok; // también se entra desde «Nuevo perfil» y desde la Biblioteca
    nav.removeAttribute('aria-hidden');
    const c = g('np-server'); if (c) c.hidden = !ok;
    paintLibrary();
  }
  window.serversRefreshNav = refreshNav;
  window.addEventListener('load', () => setTimeout(refreshNav, 2000));

  const meta = () => servers.find((s) => s.id === current);
  const typeLabel = (s) => types.find((t) => t.id === s.type)?.label || s.type;
  const tell = (text = '') => { g('sv-page-status').textContent = text; };
  const STATES = { starting: 'Iniciando…', stopping: 'Apagando…', on: 'Proceso activo', off: 'Apagado' };
  const stateOf = (s) => operations.get(s.id) || (s.running ? 'on' : 'off');

  async function loadList(keep) {
    const request = ++listRequest;
    const loaded = await window.api.srvList();
    if (request !== listRequest) return;
    servers = loaded;
    setTimeout(paintLibrary, 0);
    if (keep && servers.some((s) => s.id === keep)) current = keep;
    else current = servers[0] ? servers[0].id : null;
    g('sv-empty').hidden = !!servers.length;
    g('sv-layout').hidden = !current;
    g('sv-instances').replaceChildren(...servers.map((s) => {
      const button = el('button', 'sv-instance');
      button.type = 'button';
      button.dataset.server = s.id;
      const info = el('span', 'sv-instance-info');
      info.append(el('strong', '', s.name), el('small', '', `${typeLabel(s)} · ${s.mc}`));
      const state = el('span', 'sv-instance-state');
      button.append(info, state);
      button.addEventListener('click', () => {
        if (current === s.id) return;
        current = s.id;
        paint().catch((e) => tell(cleanError(e)));
      });
      return button;
    }));
    if (current) await paint();
    else ++selection;
  }

  function syncState() {
    for (const button of g('sv-instances').children) {
      const s = servers.find((item) => item.id === button.dataset.server);
      if (!s) continue;
      const state = stateOf(s);
      button.setAttribute('aria-pressed', String(s.id === current));
      button.dataset.state = state;
      button.querySelector('.sv-instance-state').textContent = STATES[state];
    }
    const s = meta();
    if (!s) return;
    const state = stateOf(s);
    g('sv-state').textContent = STATES[state];
    g('sv-state').dataset.state = state;
    g('sv-start').hidden = state === 'on' || state === 'stopping';
    g('sv-stop').hidden = state === 'off' || state === 'starting';
    g('sv-start').disabled = state !== 'off';
    g('sv-stop').disabled = state !== 'on';
    g('sv-delete').disabled = state !== 'off';
    g('sv-export').disabled = state !== 'off';
    g('sv-cmd').disabled = g('sv-send').disabled = state !== 'on';
    g('sv-cmd').placeholder = state === 'on' ? 'Escribe un comando…' : 'Enciende el servidor para enviar comandos';
  }

  function appendLine(line) {
    const log = g('sv-log');
    log.append(document.createTextNode(line + '\n'));
    while (log.childNodes.length > KEEP_LINES) log.removeChild(log.firstChild);
    if (g('sv-follow').checked) log.scrollTop = log.scrollHeight;
  }

  async function paint() {
    const s = meta();
    if (!s) return;
    const token = ++selection;
    ++searchSeq;
    tell();
    g('sv-title').textContent = s.name;
    g('sv-meta').textContent = `${typeLabel(s)} · Minecraft ${s.mc}${s.build ? ' · compilación ' + s.build : ''} · ${s.ramGb} GB RAM`;
    g('sv-address').textContent = '—';
    g('sv-copy').disabled = true;
    g('sv-log').textContent = 'Cargando registro…';
    g('sv-cmd').value = '';
    syncState();
    const kinds = (types.find((t) => t.id === s.type) || { content: [] }).content;
    const sel = g('sv-kind');
    sel.textContent = '';
    kinds.forEach((k) => { const o = document.createElement('option'); o.value = k.id; o.textContent = k.label; sel.append(o); });
    g('sv-results').textContent = '';
    g('sv-q').value = '';
    if (!g('svt-content').hidden) search();
    await Promise.all([paintProps(), paintInstalled(), paintNova(), (async () => {
      const st = await window.api.srvLog(s.id);
      if (token !== selection) return;
      s.running = st.running;
      syncState();
      g('sv-log').replaceChildren();
      st.lines.forEach(appendLine);
      if (!st.lines.length) appendLine('Todavía no hay actividad.');
    })()]);
  }

  async function paintProps() {
    const token = selection;
    const box = g('sv-props');
    box.textContent = '';
    g('sv-props-save').disabled = true;
    let props = {};
    try { props = await window.api.srvPropsGet(current); } catch (e) { if (token === selection) tell(cleanError(e)); return; }
    if (token !== selection) return;
    g('sv-address').textContent = `localhost:${props['server-port'] || 25565}`;
    g('sv-copy').disabled = false;
    g('sv-props-save').disabled = false;
    GROUPS.forEach(([title, items]) => {
      const card = el('section', 'sv-pgroup');
      card.append(el('h4', '', title));
      const grid = el('div', 'sv-pgrid');
      items.forEach(([key, label, kind, def, help]) => {
        const row = el('label', 'sv-prop' + (kind === 'bool' ? ' sv-prop-bool' : ''));
        const top = el('span', 'sv-prop-name', label);
        let input;
        const val = props[key] !== undefined && props[key] !== '' ? props[key] : def;
        if (Array.isArray(kind)) { input = document.createElement('select'); kind.forEach((v) => { const o = document.createElement('option'); o.value = v; o.textContent = v; input.append(o); }); input.value = val; }
        else if (kind === 'bool') {
          input = document.createElement('input'); input.type = 'checkbox'; input.className = 'sv-switch';
          input.checked = String(val) === 'true';
          input.addEventListener('change', () => { input.dataset.val = input.checked ? 'true' : 'false'; });
          input.dataset.val = input.checked ? 'true' : 'false';
          input.dataset.bool = '1';
        } else { input = document.createElement('input'); input.type = kind === 'number' ? 'number' : 'text'; input.value = val; if (key === 'level-seed') input.placeholder = 'aleatoria'; }
        input.dataset.prop = key;
        if (kind === 'bool') { row.append(top, input); } else row.append(top, input);
        if (help) row.append(el('small', 'muted', help));
        grid.append(row);
      });
      card.append(grid);
      box.append(card);
    });
  }

  async function paintInstalled() {
    const id = current;
    const token = selection;
    const box = g('sv-installed');
    box.textContent = '';
    let items = [];
    try { items = await window.api.srvContentList(id); } catch (e) {
      if (token === selection) box.append(el('p', 'muted', cleanError(e)));
      return;
    }
    if (token !== selection) return;
    if (!items.length) box.append(el('p', 'muted', 'Todavía no instalaste nada.'));
    items.forEach((it) => {
      const row = el('div', 'sv-item');
      row.append(el('span', '', `${it.file} · ${it.kind}`));
      const rm = el('button', '', 'Quitar'); rm.type = 'button';
      rm.addEventListener('click', async () => {
        try { await window.api.srvContentRemove(id, it.kind, it.file); toast('Quitado.'); if (id === current) paintInstalled(); } catch (e) { toast(cleanError(e)); }
      });
      row.append(rm);
      box.append(row);
    });
  }

  // Plugins propios de Nova PX (solo en Paper, Purpur y Spigot). Los bloqueados piden la contraseña de la biblioteca.
  async function paintNova() {
    const s = meta();
    const token = selection;
    const box = g('sv-nova');
    const wrap = g('sv-nova-box');
    box.textContent = '';
    wrap.hidden = !s || !['paper', 'purpur', 'spigot'].includes(s.type);
    if (wrap.hidden) return;
    let lib;
    try { lib = await window.api.srvPluginsList(); } catch { if (token === selection) wrap.hidden = true; return; }
    if (token !== selection) return;
    if (!lib.plugins.length) { wrap.hidden = true; return; }
    lib.plugins.forEach((p) => {
      const row = el('div', 'sv-card');
      const src = p.image && typeof imageUrl === 'function' ? imageUrl(p.image) : '';
      if (src) { const im = el('img'); im.alt = ''; im.src = src; row.append(im); } else row.append(el('div', 'sv-noimg', p.locked ? '🔒' : '🧩'));
      const info = el('div', 'sv-grow');
      info.append(el('b', '', `${p.locked ? '🔒 ' : ''}${p.name}`));
      if (p.creator && p.creator.name) {
        const by = el('div', 'muted', 'Por ');
        if (p.creator.url) { const a = el('a', '', p.creator.name); a.addEventListener('click', () => window.api.openLink(p.creator.url).catch(() => {})); by.append(a); } else by.append(document.createTextNode(p.creator.name));
        info.append(by);
      }
      if (p.description) info.append(el('p', '', p.description));
      if (p.info) info.append(el('p', 'muted', p.info));
      if (p.locked) info.append(el('p', 'muted', 'Bloqueado: puedes verlo, pero para instalarlo necesitas la clave que te dé un administrador.'));
      if (p.links && p.links.length) {
        const ls = el('div', 'sv-links');
        p.links.forEach((l) => { const a = el('a', '', l.label); a.addEventListener('click', () => window.api.openLink(l.url).catch(() => {})); ls.append(a); });
        info.append(ls);
      }
      row.append(info);
      const add = el('button', 'primary', p.locked ? 'Desbloquear e instalar' : 'Instalar'); add.type = 'button';
      add.addEventListener('click', async () => {
        add.disabled = true;
        const run = (pw) => window.api.srvPluginInstall(s.id, p.id, pw);
        try {
          let r;
          try { r = await run(''); } catch (e) {
            const m = cleanError(e);
            if (m !== 'LOCKED' && m !== 'BAD_KEY') throw e;
            const pw = await window.askPassword(m === 'BAD_KEY' ? 'Clave incorrecta. Inténtalo otra vez.' : 'Este plugin está bloqueado. Escribe la clave de la biblioteca (te la da un administrador).');
            if (!pw) { add.disabled = false; return; }
            r = await run(pw);
          }
          toast(`Instalado: ${r.file}`);
          if (s.id === current) paintInstalled();
        } catch (e) { const m = cleanError(e); toast(m === 'BAD_KEY' ? 'Esa clave no es la correcta.' : m); }
        add.disabled = false;
      });
      row.append(add);
      box.append(row);
    });
  }

  /* ---------- crear ---------- */
  // Descripción corta de cada tipo para elegir sin adivinar.
  const TYPE_INFO = {
    vanilla: ['🟩', 'El servidor oficial de Mojang, sin cambios.', 'Datapacks'],
    paper: ['📄', 'Rápido y estable. El más usado para plugins.', 'Plugins'],
    purpur: ['🟣', 'Basado en Paper con muchos ajustes extra.', 'Plugins'],
    spigot: ['🔌', 'El clásico de plugins. Se compila al crearlo.', 'Plugins'],
    fabric: ['🧵', 'Ligero y moderno, para mods de Fabric.', 'Mods'],
    forge: ['⚒️', 'El de mods clásicos y packs grandes.', 'Mods'],
    neoforge: ['🔥', 'El sucesor de Forge para versiones nuevas.', 'Mods']
  };
  async function newServer() {
    if (document.querySelector('dialog.sv-new[open]')) return;
    const dlg = el('dialog', 'event-modal confirm-modal sv-new');
    dlg.setAttribute('aria-label', 'Nuevo servidor');
    const body = el('div', 'event-modal-body');
    const head = el('div', 'svn-head');
    head.append(el('span', 'svn-ic', '🖥️'));
    const ht = el('div', '');
    ht.append(el('h3', '', 'Nuevo servidor de prueba'), el('p', 'muted', 'Se crea en tu computadora para probar. Luego lo exportas a tu host.'));
    head.append(ht);

    const name = document.createElement('input'); name.type = 'text'; name.placeholder = 'Ej.: Survival, Minijuegos, Pruebas…'; name.maxLength = 40;
    let chosen = (types[0] && types[0].id) || 'vanilla';
    const grid = el('div', 'svn-types');
    const cards = new Map();
    types.forEach((t) => {
      const [icon, desc, kind] = TYPE_INFO[t.id] || ['📦', '', ''];
      const c = el('button', 'svn-type'); c.type = 'button';
      c.append(el('span', 'svn-type-ic', icon), el('strong', '', t.label), el('small', '', desc), el('span', 'svn-kind', kind));
      c.addEventListener('click', () => { chosen = t.id; mark(); loadVersions(); });
      cards.set(t.id, c);
      grid.append(c);
    });
    const mark = () => {
      cards.forEach((c, id) => {
        c.classList.toggle('on', id === chosen);
        c.setAttribute('aria-pressed', String(id === chosen));
      });
      hint.textContent = chosen === 'spigot' ? 'Spigot se compila al crearlo y la primera vez tarda varios minutos.'
        : (chosen === 'forge' || chosen === 'neoforge') ? 'Forge y NeoForge instalan sus archivos al crear el servidor; puede tardar un poco.'
        : 'Se descarga solo lo necesario, con el Java que haga falta.';
    };

    const mc = document.createElement('select');
    const ram = document.createElement('input'); ram.type = 'number'; ram.min = '1'; ram.max = '32'; ram.value = '4';
    const quick = el('div', 'svn-quick');
    [2, 4, 6, 8].forEach((n) => {
      const q = el('button', '', `${n} GB`); q.type = 'button';
      q.addEventListener('click', () => { ram.value = String(n); syncQuick(); });
      quick.append(q);
    });
    const syncQuick = () => [...quick.children].forEach((q) => q.classList.toggle('on', q.textContent === `${Number(ram.value)} GB`));
    ram.addEventListener('input', syncQuick);
    syncQuick();

    const status = el('p', 'svn-status', '');
    status.setAttribute('role', 'status');
    const hint = el('p', 'svn-hint', '');
    const lab = (t, n) => { const l = el('label', 'svn-field'); l.append(el('span', '', t), n); return l; };
    let versionRequest = 0;
    let creating = false;
    const loadVersions = async () => {
      const mine = chosen;
      const request = ++versionRequest;
      mc.textContent = ''; mc.disabled = yes.disabled = true; status.textContent = 'Buscando versiones…';
      try {
        const v = await window.api.srvVersions(mine);
        if (request !== versionRequest || !dlg.open) return;
        v.slice(0, 80).forEach((x, i) => { const o = document.createElement('option'); o.value = x; o.textContent = i === 0 ? `${x} (la más nueva)` : x; mc.append(o); });
        status.textContent = v.length ? '' : 'No hay versiones disponibles.';
      } catch (e) { if (request === versionRequest) status.textContent = cleanError(e); }
      if (request !== versionRequest || !dlg.open) return;
      mc.disabled = yes.disabled = !mc.options.length;
    };
    const row = el('div', 'svn-row');
    const memory = el('div', 'svn-memory');
    memory.append(lab('Memoria (GB)', ram), quick);
    row.append(lab('Versión de Minecraft', mc), memory);
    const actions = el('div', 'svn-actions');
    const no = el('button', '', 'Cancelar'); no.type = 'button';
    const yes = el('button', 'primary', 'Crear servidor'); yes.type = 'button';
    actions.append(no, yes);
    body.append(head, lab('Nombre', name), el('span', 'svn-label', 'Tipo de servidor'), grid, row, hint);
    actions.prepend(status);
    dlg.append(body, actions);
    mark();
    const showProgress = (d) => { if (d.text) status.textContent = d.text; else if (d.percent != null) status.textContent = `Descargando… ${d.percent}%`; };
    const close = () => {
      if (window.__svProg === showProgress) window.__svProg = null;
      dlg.close();
      dlg.remove();
    };
    no.addEventListener('click', close);
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); if (!creating) close(); });
    yes.addEventListener('click', async () => {
      if (!name.value.trim()) { status.textContent = 'Escribe un nombre para el servidor.'; name.focus(); return; }
      if (!ram.checkValidity() || !ram.value) { status.textContent = 'Elige entre 1 y 32 GB de memoria.'; ram.focus(); return; }
      creating = yes.disabled = no.disabled = true;
      const controls = [name, mc, ram, ...cards.values(), ...quick.children];
      controls.forEach((control) => { control.disabled = true; });
      window.__svProg = showProgress;
      status.textContent = 'Preparando el servidor…';
      try {
        const made = await window.api.srvCreate({ name: name.value.trim(), type: chosen, mc: mc.value, ramGb: Number(ram.value) });
        toast('Servidor creado.');
        close();
        await loadList(made.id);
      } catch (e) {
        if (!dlg.open) { tell(cleanError(e)); return; }
        status.textContent = cleanError(e);
        creating = yes.disabled = no.disabled = false;
        controls.forEach((control) => { control.disabled = false; });
        if (window.__svProg === showProgress) window.__svProg = null;
      }
    });
    document.body.append(dlg);
    dlg.showModal();
    name.focus();
    loadVersions();
  }

  /* ---------- acciones ---------- */
  async function start() {
    const s = meta();
    if (!s || stateOf(s) !== 'off') return;
    operations.set(s.id, 'starting');
    syncState();
    try {
      // El EULA lo acepta la persona, nunca el launcher por su cuenta.
      if (!s.eula) {
        const ok = await askConfirm('Para encender el servidor tienes que aceptar el EULA de Minecraft (https://aka.ms/MinecraftEULA). ¿Lo aceptas?', 'Acepto', 'Cancelar').catch(() => false);
        if (!ok) return;
        await window.api.srvEula(s.id);
        s.eula = true;
      }
      if (s.id === current) g('sv-log').replaceChildren();
      await window.api.srvStart(s.id);
      // La lista pudo recargarse mientras arrancaba: se marca el objeto vigente, no el capturado al principio.
      if (operations.has(s.id)) {
        s.running = true;
        const live = servers.find((x) => x.id === s.id);
        if (live) live.running = true;
      }
    } catch (e) { tell(cleanError(e)); }
    finally { operations.delete(s.id); syncState(); }
  }

  // Lo usa el cuadro unificado «Crear» (Nuevo perfil → Servidor de prueba).
  window.serversApi = {
    types: async () => { if (!types.length) types = await window.api.srvTypes(); return types; },
    versions: (t) => window.api.srvVersions(t),
    create: (o) => window.api.srvCreate(o),
    progress: (fn) => { window.__svProg = fn; },
    typeInfo: (id) => TYPE_INFO[id] || ['📦', '', ''],
    after: async (id) => { await loadList(id); paintLibrary(); }
  };
  const create = async () => {
    try { await window.serversApi.types(); await newServer(); } catch (e) { tell(cleanError(e)); }
  };
  g('sv-new').addEventListener('click', create);
  g('sv-empty-new').addEventListener('click', create);
  g('sv-copy').addEventListener('click', () => copyText(g('sv-address').textContent, 'Dirección copiada'));
  g('sv-start').addEventListener('click', start);
  g('sv-stop').addEventListener('click', async () => {
    const s = meta();
    if (!s || stateOf(s) !== 'on') return;
    operations.set(s.id, 'stopping');
    syncState();
    try { await window.api.srvStop(s.id); s.running = false; } catch (e) { tell(cleanError(e)); }
    finally { operations.delete(s.id); syncState(); }
  });
  g('sv-folder').addEventListener('click', () => window.api.srvFolder(current).catch((e) => toast(cleanError(e))));
  g('sv-export').addEventListener('click', async () => {
    try {
      const r = await window.api.srvExport(current);
      if (r) toast(`Exportado: ${r.files} archivos. Súbelo a tu host y descomprímelo en la carpeta del servidor.`);
    } catch (e) { toast(cleanError(e)); }
  });
  g('sv-delete').addEventListener('click', async () => {
    const s = meta();
    if (!(await askConfirm(`¿Borrar «${s.name}» con su mundo y todo su contenido? No se puede deshacer. Si quieres conservarlo, expórtalo primero.`, 'Borrar', 'Cancelar'))) return;
    try { await window.api.srvDelete(s.id); toast('Servidor borrado.'); await loadList(); } catch (e) { toast(cleanError(e)); }
  });
  const send = async () => {
    const s = meta();
    if (!s || stateOf(s) !== 'on') return;
    const t = g('sv-cmd').value.trim();
    if (!t) return;
    g('sv-cmd').value = '';
    try { await window.api.srvCommand(s.id, t); if (s.id === current) appendLine('> ' + t); } catch (e) { tell(cleanError(e)); }
  };
  g('sv-command').addEventListener('submit', (e) => { e.preventDefault(); send(); });
  g('sv-follow').addEventListener('change', () => { if (g('sv-follow').checked) g('sv-log').scrollTop = g('sv-log').scrollHeight; });
  g('sv-props-save').addEventListener('click', async () => {
    const changes = {};
    g('sv-props').querySelectorAll('[data-prop]').forEach((i) => { changes[i.dataset.prop] = i.dataset.bool ? (i.checked ? 'true' : 'false') : i.value; });
    const id = current;
    try { await window.api.srvPropsSave(id, changes); toast('Ajustes guardados.'); if (id === current) paintProps(); } catch (e) { tell(cleanError(e)); }
  });
  const tabs = [...g('sv-tabs').querySelectorAll('[data-svt]')];
  const openTab = (b) => {
    for (const tab of tabs) {
      const on = tab === b;
      tab.classList.toggle('active', on);
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
    }
    ['console', 'props', 'content'].forEach((t) => { g(`svt-${t}`).hidden = t !== b.dataset.svt; });
    if (b.dataset.svt === 'content' && !g('sv-results').children.length) search();
  };
  tabs.forEach((b) => b.addEventListener('click', () => openTab(b)));
  g('sv-tabs').addEventListener('keydown', (e) => {
    const i = tabs.indexOf(e.target);
    if (i < 0) return;
    const next = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    openTab(tabs[next]);
    tabs[next].focus();
  });
  const SRC = { modrinth: 'Modrinth', hangar: 'Hangar', spiget: 'SpigotMC' };
  const fmtN = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e3 ? `${Math.round(n / 1e3)} mil` : String(n || 0));
  let searchSeq = 0;
  const search = async () => {
    const box = g('sv-results');
    const id = current;
    if (!id || !g('sv-kind').value) return;
    const seq = ++searchSeq;
    box.textContent = '';
    box.append(el('p', 'muted', 'Buscando en Modrinth, Hangar y SpigotMC…'));
    try {
      const kind = g('sv-kind').value;
      const res = await window.api.srvContentSearch(id, kind, g('sv-q').value);
      if (seq !== searchSeq) return;
      box.textContent = '';
      if (!res.length) { box.append(el('p', 'muted', 'No encontré nada con ese nombre. Prueba con otra palabra.')); return; }
      if (res.some((r) => r.exact === false)) box.append(el('p', 'muted sv-note', 'Tu versión de Minecraft es muy nueva: se muestra lo más descargado y puede que alguno aún no tenga versión para ella.'));
      res.forEach((r) => {
        const row = el('div', 'sv-item sv-res');
        if (r.icon) { const im = document.createElement('img'); im.className = 'sv-ic'; im.alt = ''; im.loading = 'lazy'; im.src = r.icon; im.addEventListener('error', () => im.remove()); row.append(im); }
        const t = el('div', 'sv-res-text');
        const head = el('div', 'sv-res-head');
        head.append(el('strong', '', r.title), el('span', 'sv-src', SRC[r.source] || r.source), el('span', 'sv-dl', `⬇ ${fmtN(r.downloads)}`));
        t.append(head, el('small', 'muted', r.description || ''));
        const add = el('button', 'primary', 'Instalar'); add.type = 'button';
        add.addEventListener('click', async () => {
          add.disabled = true;
          try { const x = await window.api.srvContentInstall(id, kind, r.id, r.source); toast(x.warning ? `Instalado: ${x.file}. ${x.warning}` : `Instalado: ${x.file}`); if (id === current) paintInstalled(); } catch (e) { toast(cleanError(e)); }
          add.disabled = false;
        });
        row.append(t, add);
        box.append(row);
      });
    } catch (e) { if (seq !== searchSeq) return; box.textContent = ''; box.append(el('p', 'muted', 'No pude conectar con las tiendas de contenido. Revisa tu internet e inténtalo otra vez.')); toast(cleanError(e)); }
  };
  window.svSearchPopular = () => { g('sv-q').value = ''; return search(); };
  g('sv-search-form').addEventListener('submit', (e) => { e.preventDefault(); search(); });
  g('sv-kind').addEventListener('change', () => search());

  window.api.onSrvLine((d) => { if (d.id === current) appendLine(d.line); });
  window.api.onSrvExit((d) => {
    const s = servers.find((item) => item.id === d.id);
    if (s) s.running = false;
    operations.delete(d.id);
    syncState();
    if (d.id === current) appendLine(`[launcher] El servidor se apagó (código ${d.code}).`);
  });
  window.api.onSrvProgress((d) => { if (window.__svProg) window.__svProg(d); });

  window.serversShow = async function () {
    tell('Cargando servidores…');
    try {
      if (!types.length) types = await window.api.srvTypes();
      await loadList(current);
      if (!current) tell();
    } catch (e) { tell(cleanError(e)); }
  };
})();
