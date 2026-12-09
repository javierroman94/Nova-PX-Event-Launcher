'use strict';
/*
 * Página «Versiones»: una tarjeta por serie de Minecraft (26, 1.21, 1.20…). Eliges versión y loader a la derecha
 * y pulsas Jugar: si ya tienes un perfil así lo abre, y si no lo crea al momento.
 */
(function () {
  const NAMES = {
    '1.21': ['Tricky Trials', 'Cámaras de pruebas, el mazo y las brisas.'],
    '1.20': ['Trails & Tales', 'Arqueología, camellos, sniffers y el cerezo.'],
    '1.19': ['The Wild Update', 'Los pantanos de manglar, el Warden y los renacuajos.'],
    '1.18': ['Caves & Cliffs II', 'Mundos más altos y profundos, con cuevas gigantes.'],
    '1.17': ['Caves & Cliffs I', 'Amatista, cobre, ajolotes y cabras.'],
    '1.16': ['Nether Update', 'Nuevos biomas del Nether, piglins y netherita.'],
    '1.15': ['Buzzy Bees', 'Abejas, colmenas y miel.'],
    '1.14': ['Village & Pillage', 'Aldeas nuevas, saqueadores y la ballesta.'],
    '1.13': ['Update Aquatic', 'Delfines, tortugas y un océano renovado.'],
    '1.12': ['World of Color', 'Concreto, terracota esmaltada y loros.'],
    '1.11': ['Exploration Update', 'Mansiones, tótems de la inmortalidad y shulkers.'],
    '1.10': ['Frostburn Update', 'Osos polares y bloques de hueso.'],
    '1.9': ['Combat Update', 'Combate nuevo, élitros y el Final renovado.'],
    '1.8': ['Bountiful Update', 'La favorita para PvP y servidores clásicos.'],
    '1.7': ['The Update that Changed the World', 'Biomas nuevos y mundos muy variados.'],
    '26': ['Game Drops', 'Las actualizaciones de la serie 26 llegan varias veces al año.']
  };
  const DROPS = {
    '1.21.2': ['Bundles of Bravery', 'Bolsas para organizar objetos y modo Extremo en Realms.'],
    '1.21.4': ['The Garden Awakens', 'El jardín pálido, el crepitante y la resina.'],
    '1.21.5': ['Spring to Life', 'Variantes de animales, vegetación y sonidos ambientales.'],
    '1.21.6': ['Chase the Skies', 'El ghast feliz y los arneses para volar.'],
    '1.21.9': ['The Copper Age', 'El gólem de cobre, los cofres y el equipo de cobre.'],
    '1.21.11': ['Mounts of Mayhem', 'Lanzas, nuevas monturas y combates a caballo.'],
    '26.1': ['Tiny Takeover', 'Nuevos modelos de crías y dientes de león dorados.'],
    '26.2': ['Chaos Cubed', 'Cuevas de azufre, cubos de azufre y bloques de cinabrio.'],
    '26.3': ['Wilderness Bound', 'Bosques moteados, álamos y campamentos abandonados.']
  };
  const g = (id) => document.getElementById(id);
  const LOADER_ORDER = ['nova', 'fabric', 'quilt', 'forge', 'neoforge', 'optifine', 'vanilla'];
  let series = [];       // [{ key, latest, versions:[...] }]
  let picked = null;     // key de la serie elegida
  let loader = 'nova';
  let ready = false;
  let launchingVersion = false;
  let art = {};          // versión -> { image, title } con las imágenes oficiales de Mojang
  let meta = { versions: {}, forge: [], optifine: [], quilt: [] }; // tipo/fecha de cada versión y qué versiones tienen Forge y OptiFine
  let installed = [];    // perfiles que ya tiene el jugador
  let testVer = null;    // versión de prueba elegida (snapshot, pre-release…); null = una versión estable
  let showTests = false;
  let catalogView = 'grid';
  try { showTests = localStorage.getItem('vr-tests') === '1'; } catch {}
  try { if (localStorage.getItem('vr-view') === 'list') catalogView = 'list'; } catch {}

  const keyOf = (v) => {
    const m = /^(\d+)\.(\d+)/.exec(v);
    if (!m) return null;
    return +m[1] >= 26 ? m[1] : `${m[1]}.${m[2]}`;
  };
  // Imagen de la serie: la versión .0 (1.21) y, si no, la primera que tenga.
  const seriesArt = (s) => art[s.key] || art[s.versions.find((v) => art[v])];
  function putArt(box, a, onMissing) {
    if (!a) return;
    const im = document.createElement('img');
    im.className = 'vr-art-img'; im.alt = ''; im.loading = 'lazy'; im.src = a.image;
    im.addEventListener('error', () => { im.remove(); box.classList.remove('has-img'); onMissing?.(); });
    box.prepend(im);
    box.classList.add('has-img');
  }
  const hue = (k) => { let n = 0; for (const c of k) n = (n * 31 + c.charCodeAt(0)) % 360; return n; };


  // ¿Esta versión sirve con este loader? Solo mostramos lo que de verdad funciona.
  function okFor(ld, v) {
    if (ld === 'vanilla') return true;
    if (ld === 'nova') return NOVA_CLIENT_MC.includes(v);
    if (ld === 'fabric') return verAtLeast(v, [1, 14, 0]) || LEGACY_FABRIC_MC.includes(v);
    if (ld === 'quilt') return verAtLeast(v, [1, 14, 0]) && (meta.quilt && meta.quilt.length ? meta.quilt.includes(v) : true);
    if (ld === 'neoforge') return verAtLeast(v, [1, 20, 2]);
    if (ld === 'forge') return meta.forge.length ? meta.forge.includes(v) : true;
    if (ld === 'optifine') return meta.optifine.length ? meta.optifine.includes(v) : true;
    return true;
  }
  const isRelease = (v) => !meta.versions[v] || meta.versions[v].type === 'release';
  const fmtDate = (v) => { const t = meta.versions[v] && meta.versions[v].time; if (!t) return '—'; try { return new Date(t).toLocaleDateString('es', { year: 'numeric', month: 'short', day: 'numeric' }); } catch { return '—'; } };
  const testKind = (v) => (/-rc\d+$/i.test(v) ? 'RC' : /-pre\d*$/i.test(v) ? 'Pre-release' : 'Snapshot');
  const LOADER_NOTE = {
    nova: 'Sodium, Lithium, Iris, Mod Menu y el Nova Client con menú y HUD (Shift derecho).',
    fabric: 'Cargador ligero para mods modernos.',
    quilt: 'Basado en Fabric: usa sus mods y los de Quilt.',
    neoforge: 'El Forge moderno para mods nuevos.',
    forge: 'El clásico, el más compatible con modpacks.',
    optifine: 'OptiFine solo: el launcher lo baja de optifine.net y lo instala.',
    vanilla: 'Minecraft puro, sin mods.'
  };

  function buildSeries() {
    const map = new Map();
    (window.mcList || mcList || []).filter(isRelease).forEach((v) => {
      const k = keyOf(v);
      if (!k) return;
      if (!map.has(k)) map.set(k, { key: k, versions: [] });
      map.get(k).versions.push(v);
    });
    series = [...map.values()].map((s) => ({ ...s, latest: s.versions[0] }));
  }
  // Series que tienen al menos una versión compatible con el loader elegido (con sus versiones compatibles).
  const visibleSeries = () => series.map((s) => { const vs = s.versions.filter((v) => okFor(loader, v)); return vs.length ? { ...s, versions: vs, latest: vs[0] } : null; }).filter(Boolean);

  function paintBar() {
    const src = g('vr-src');
    src.replaceChildren();
    LOADER_ORDER.forEach((id) => { const o = el('option', '', LOADER_INFO[id].name); o.value = id; src.append(o); });
    src.value = loader;
  }

  const num = (k) => { const [a, b] = k.split('.').map(Number); return a * 1000 + (b || 0); };

  function paintGrid() {
    const grid = g('vr-grid');
    grid.replaceChildren();
    grid.dataset.view = catalogView;
    const q = g('vr-q').value.trim().toLowerCase();
    const matchesVersion = (v) => v.includes(q) || DROPS[v]?.[0].toLowerCase().includes(q);
    const matchesFamily = (s) => s.key.includes(q) || NAMES[s.key]?.[0].toLowerCase().includes(q);
    let list = visibleSeries().filter((s) => !q || matchesFamily(s) || s.versions.some(matchesVersion));
    list = list.sort((a, b) => (g('vr-sort').value === 'old' ? num(a.key) - num(b.key) : num(b.key) - num(a.key)));
    g('vr-count').textContent = list.length ? `${list.length} series · ${list.reduce((n, s) => n + s.versions.length, 0)} versiones` : '';
    if (!list.length) grid.append(el('p', 'muted', q ? `Ninguna versión coincide con "${g('vr-q').value}".` : 'No se pudo cargar la lista de versiones.'));
    const entries = catalogView === 'list'
      ? list.flatMap((s) => s.versions.filter((v) => !q || matchesFamily(s) || matchesVersion(v)).map((exact) => ({ ...s, exact })))
      : list;
    entries.forEach((s) => {
      const selected = !testVer && picked === s.key && (!s.exact || s.exact === g('vr-ver').value);
      const c = el('button', 'vr-card' + (selected ? ' on' : ''));
      c.type = 'button';
      c.dataset.series = s.key;
      if (s.exact) c.dataset.version = s.exact;
      c.setAttribute('aria-pressed', String(selected));
      const a = el('div', 'vr-card-art');
      a.style.setProperty('--h', String(hue(s.key)));
      putArt(a, s.exact ? art[s.exact] : seriesArt(s));
      a.append(el('span', 'vr-card-num', s.exact || s.key));
      // Etiqueta «Instalada» si ya tienes un perfil de esa versión (o de esa serie).
      const vers = s.exact ? [s.exact] : s.versions;
      if (installed.some((p) => vers.includes(p.mcVersion))) a.append(el('span', 'vr-card-tag', 'Instalada'));
      const foot = el('div', 'vr-card-foot');
      foot.append(
        el('b', '', s.exact ? `Minecraft ${s.exact}` : NAMES[s.key]?.[0] || `Minecraft ${s.key}`),
        el('span', 'vr-card-n', s.exact ? DROPS[s.exact]?.[0] || fmtDate(s.exact) : s.versions.length > 1 ? `${s.versions.length} versiones` : s.versions[0])
      );
      c.append(a, foot);
      c.addEventListener('click', () => {
        testVer = null;
        picked = s.key;
        for (const card of grid.querySelectorAll('.vr-card')) {
          card.classList.toggle('on', card === c);
          card.setAttribute('aria-pressed', String(card === c));
        }
        paintTests();
        paintSide(s.exact || s.versions.find(matchesVersion));
      });
      grid.append(c);
    });
    paintTests();
  }

  // Sección aparte (solo en Vanilla) con snapshots, pre-releases y release candidates.
  function paintTests() {
    const box = g('vr-tests-box');
    box.replaceChildren();
    const on = loader === 'vanilla' && showTests;
    box.hidden = !on;
    if (!on) return;
    const q = g('vr-q').value.trim().toLowerCase();
    const all = Object.entries(meta.versions).filter(([id, m]) => m.type === 'snapshot' && (!q || id.toLowerCase().includes(q)));
    all.sort((a, b) => (g('vr-sort').value === 'old' ? 1 : -1) * (new Date(b[1].time) - new Date(a[1].time)));
    box.append(el('h3', 'vr-tests-title', 'Versiones de prueba'), el('p', 'muted vr-tests-sub', 'Snapshots, pre-releases y release candidates: pueden fallar o dañar tus mundos. Haz una copia antes de abrir uno.'));
    if (!all.length) { box.append(el('p', 'muted', q ? 'Ninguna versión de prueba coincide.' : 'No hay datos de versiones de prueba (sin conexión).')); return; }
    const groups = new Map();
    all.forEach(([id, m]) => { const y = String(new Date(m.time).getFullYear()); if (!groups.has(y)) groups.set(y, []); groups.get(y).push(id); });
    groups.forEach((ids, year) => {
      const det = el('details', 'vr-tests-group');
      if ([...groups.keys()][0] === year || q) det.open = true;
      det.append(el('summary', '', `${year} · ${ids.length}`));
      const row = el('div', 'vr-tests-row');
      ids.forEach((id) => {
        const b = el('button', 'vr-test-chip' + (testVer === id ? ' on' : ''));
        b.type = 'button';
        b.append(el('b', '', id), el('small', '', testKind(id)));
        b.setAttribute('aria-pressed', String(testVer === id));
        b.addEventListener('click', () => {
          testVer = id;
          box.querySelectorAll('.vr-test-chip').forEach((node) => {
            node.classList.toggle('on', node === b);
            node.setAttribute('aria-pressed', String(node === b));
          });
          g('vr-grid').querySelectorAll('.vr-card.on').forEach((n) => {
            n.classList.remove('on');
            n.setAttribute('aria-pressed', 'false');
          });
          paintSide();
        });
        row.append(b);
      });
      det.append(row);
      box.append(det);
    });
  }

  const profileFor = (ver, ld, list = installed) => list.find((p) => p.provider === 'custom' && p.mcVersion === ver
    && (p.preset || '') === (ld === 'nova' || ld === 'optifine' ? ld : '')
    && (p.loader?.type || p.loader) === (ld === 'nova' ? 'fabric' : ld === 'optifine' ? 'vanilla' : ld));
  function badge(text, cls) { return el('span', 'vr-badge' + (cls ? ' ' + cls : ''), text); }

  function paintSide(preferred) {
    const artBox = g('vr-art');
    artBox.replaceChildren();
    artBox.classList.remove('has-img');
    const s = series.find((x) => x.key === picked);
    const body = g('vr-body');
    if (!s && !testVer) { g('vr-title').textContent = 'Elige una versión'; g('vr-desc').textContent = 'Toca una tarjeta de la izquierda.'; g('vr-play').disabled = true; body.hidden = true; return; }
    body.hidden = false;
    g('vr-play').disabled = launchingVersion;
    const sel = g('vr-ver');
    const keep = preferred || sel.value;
    sel.replaceChildren();
    if (testVer) {
      const o = el('option', '', testVer); o.value = testVer; sel.append(o); sel.value = testVer; sel.disabled = true;
    } else {
      sel.disabled = false;
      const vs = s.versions.filter((v) => okFor(loader, v));
      (vs.length ? vs : s.versions).forEach((v) => { const o = el('option', '', v); o.value = v; sel.append(o); });
      sel.value = vs.includes(keep) ? keep : (vs[0] || s.latest);
    }
    paintDetails();
  }

  // Todo lo que depende de la versión exacta y del loader: datos, loaders compatibles y el botón.
  function paintDetails() {
    const ver = g('vr-ver').value;
    if (!ver) return;
    artSwap(ver);
    if (catalogView === 'list') g('vr-grid').querySelectorAll('[data-version]').forEach((card) => {
      const selected = !testVer && card.dataset.version === ver;
      card.classList.toggle('on', selected);
      card.setAttribute('aria-pressed', String(selected));
    });
    if (!okFor(loader, ver) && !testVer) { const first = LOADER_ORDER.find((id) => okFor(id, ver)); if (first) { loader = first; g('vr-src').value = first; } }
    const badges = g('vr-badges');
    badges.replaceChildren();
    badges.append(badge(testVer ? testKind(ver) : 'Estable', testVer ? 'warn' : 'ok'));
    const java = javaFor(ver);
    if (java) badges.append(badge(`Java ${java}`));
    if (okFor('nova', ver) && !testVer) badges.append(badge('Nova Client', 'nova'));
    const stats = g('vr-stats');
    stats.replaceChildren();
    const have = profileFor(ver, loader);
    const row = (ico, label, value) => { const r = el('div', 'vr-row'); r.append(el('span', 'vr-row-ico', ico), el('span', 'vr-row-l', label), el('b', '', value)); return r; };
    stats.append(row('📅', 'Lanzamiento', fmtDate(ver)), row(have ? '✅' : '🆕', 'Tu perfil', have ? 'Ya creado' : 'Se crea al jugar'));
    const box = g('vr-loaders');
    box.replaceChildren();
    LOADER_ORDER.forEach((id) => {
      const ok = testVer ? id === 'vanilla' : okFor(id, ver);
      const b = el('button', 'vr-loader' + (loader === id ? ' on' : '') + (ok ? '' : ' off'));
      b.type = 'button'; b.disabled = !ok;
      b.title = ok ? `${LOADER_INFO[id].name}: ${LOADER_NOTE[id]}` : `${LOADER_INFO[id].name}: no disponible en ${ver}.`;
      b.setAttribute('aria-label', LOADER_INFO[id].name);
      b.setAttribute('aria-pressed', String(loader === id));
      const ico = el('span', 'vr-loader-ico');
      const art = window.loaderIcon && window.loaderIcon(id);
      if (art) ico.append(art); else ico.textContent = LOADER_INFO[id].icon;
      b.append(ico, el('span', 'vr-loader-name', LOADER_INFO[id].name));
      if (LOADER_INFO[id].tag && ok) b.append(el('i', 'vr-loader-dot'));
      b.addEventListener('click', () => { loader = id; g('vr-src').value = id; paintGrid(); paintDetails(); });
      box.append(b);
    });
    g('vr-note').textContent = `${LOADER_INFO[loader].name}: ${LOADER_NOTE[loader]}`;
    g('vr-play').textContent = have ? '▶ Jugar' : (loader === 'vanilla' ? '▶ Crear y jugar' : '▶ Instalar y jugar');
  }

  async function play() {
    const ver = g('vr-ver').value;
    if (!ver || launchingVersion) return;
    if (!loggedIn) { goTo('account'); showMsg('Inicia sesión como premium o no premium para jugar.', true); return; }
    const btn = g('vr-play');
    launchingVersion = btn.disabled = true;
    try {
      const selectedLoader = loader;
      let list = [];
      try { list = await window.api.modpackInstalled(); } catch {}
      let entry = profileFor(ver, selectedLoader, list);
      if (!entry) {
        g('vr-status').textContent = loader === 'nova' ? 'Creando tu perfil e instalando los mods de rendimiento… puede tardar un poco.' : 'Creando tu perfil…';
        entry = await window.api.modpackCreate({ name: `${LOADER_INFO[selectedLoader].name} ${ver}`, icon: '', mcVersion: ver, loader: selectedLoader });
        try { await loadInstalled(); } catch {}
        toast(`Perfil "${entry.title}" creado.`);
      }
      g('vr-status').textContent = '';
      try { installed = await window.api.modpackInstalled(); } catch {}
      await playPack(entry.id);
    } catch (e) {
      g('vr-status').textContent = cleanError(e);
    }
    launchingVersion = false;
    btn.disabled = !g('vr-ver').value || g('vr-body').hidden;
  }

  window.versionsShow = async function () {
    if (!ready) {
      paintBar();
      g('vr-status').textContent = 'Cargando versiones…';
      try { await loadMcVersions(); } catch {}
      buildSeries();
      g('vr-status').textContent = series.length ? '' : 'No se pudo cargar la lista de versiones. Revisa tu conexión.';
      ready = series.length > 0;
      picked = picked || visibleSeries()[0]?.key || null;
      const redraw = () => {
        if (!testVer && !visibleSeries().some((s) => s.key === picked)) picked = visibleSeries()[0]?.key || null;
        paintGrid();
        paintSide();
      };
      window.api.mojangVersionArt().then((results) => { art = results || {}; redraw(); }).catch(() => {});
      window.api.mcVersionMeta().then((results) => {
        if (!results?.versions) return;
        meta = { ...meta, ...results };
        buildSeries();
        redraw();
      }).catch(() => {});
    }
    try { installed = await window.api.modpackInstalled(); } catch {}
    paintGrid();
    paintSide();
  };

  function artSwap(ver) {
    const box = g('vr-art');
    box.replaceChildren();
    box.classList.remove('has-img');
    box.style.setProperty('--h', String(hue(ver)));
    const a = art[ver];
    const caption = el('span', 'vr-card-name', a ? (a.source === 'wiki' ? 'Minecraft Wiki' : 'Mojang Studios') : 'Sin portada publicada');
    putArt(box, a, () => { caption.textContent = 'Portada no disponible'; });
    box.append(el('span', 'vr-card-num vr-num-sm', ver), caption);
    g('vr-title').textContent = `Minecraft ${ver}`;
    const drop = DROPS[ver];
    const family = NAMES[keyOf(ver)];
    const desc = testVer ? `${testKind(ver)} de prueba. Usa una copia de tu mundo.`
      : drop ? `${drop[0]} · ${drop[1]}`
      : family ? (keyOf(ver) === ver ? family[1] : `Serie ${family[0]}`) : '';
    g('vr-desc').textContent = desc;
    g('vr-desc').classList.add('clamp');
    g('vr-more').textContent = 'Leer más';
    g('vr-more').hidden = desc.length < 90;
  }

  document.addEventListener('DOMContentLoaded', () => {
    g('vr-tests').checked = showTests;
    const views = [...g('vr-view').querySelectorAll('button')];
    const syncView = () => views.forEach((b) => {
      const active = b.dataset.vrView === catalogView;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    syncView();
    views.forEach((b) => b.addEventListener('click', () => {
      catalogView = b.dataset.vrView;
      try { localStorage.setItem('vr-view', catalogView); } catch {}
      syncView();
      paintGrid();
    }));
    g('vr-ver').addEventListener('change', paintDetails);
    g('vr-src').addEventListener('change', () => { loader = g('vr-src').value; testVer = loader === 'vanilla' ? testVer : null; const vs = visibleSeries(); if (!testVer && !vs.some((s) => s.key === picked)) picked = vs[0]?.key || null; paintGrid(); paintSide(); });
    // «Lanzamientos» / «Con versiones de prueba» manejan la casilla oculta #vr-tests.
    const kinds = [...document.querySelectorAll('[data-vr-kind]')];
    const paintKinds = () => kinds.forEach((b) => { const on = (b.dataset.vrKind === 'tests') === g('vr-tests').checked; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    kinds.forEach((b) => b.addEventListener('click', () => {
      const want = b.dataset.vrKind === 'tests';
      if (g('vr-tests').checked !== want) { g('vr-tests').checked = want; g('vr-tests').dispatchEvent(new Event('change')); }
      paintKinds();
    }));
    paintKinds();
    g('vr-tests').addEventListener('change', () => { showTests = g('vr-tests').checked; try { localStorage.setItem('vr-tests', showTests ? '1' : '0'); } catch {} if (!showTests) testVer = null; paintGrid(); paintSide(); });
    g('vr-q').addEventListener('input', paintGrid);
    g('vr-sort').addEventListener('change', paintGrid);
    g('vr-new').addEventListener('click', () => { goTo('modpacks'); setTimeout(() => g('mp-new-profile').click(), 60); }); // los cuadros de crear viven en la página Modpacks
    g('vr-play').addEventListener('click', play);
    g('vr-gear').addEventListener('click', () => goTo('modpacks'));
    g('vr-more').addEventListener('click', () => { const d = g('vr-desc'); const on = d.classList.toggle('clamp'); g('vr-more').textContent = on ? 'Leer más' : 'Leer menos'; });
  });
})();
