(function () {
  'use strict';
  // Casa de Pexy: mascota virtual a pantalla completa (panda, necesidades, habitaciones, mercado, armario,
  // camino de niveles, minijuegos y récords con amigos). Sin innerHTML con datos variables: solo plantillas fijas.

  if (!document.querySelector('.shell')) return;
  const nav = document.getElementById('tabs'), main = document.querySelector('main');
  if (!nav || !main || document.getElementById('page-pexy-house')) return;

  // ---------- Arte ----------
  // TODAS las rutas del arte están aquí. El arte actual es provisional (SVG de tools/pexy-arte-provisional.py):
  // para usar el arte final basta con poner los PNG en renderer/images/pexy/ y cambiar EXT a '.png'.
  const EXT = '.svg';
  const DIR = 'images/pexy/';
  const ART = {
    panda: {
      sonriendo: DIR + 'panda-sonriendo' + EXT, feliz: DIR + 'panda-feliz' + EXT, comiendo: DIR + 'panda-comiendo' + EXT,
      durmiendo: DIR + 'panda-durmiendo' + EXT, banandose: DIR + 'panda-banandose' + EXT, triste: DIR + 'panda-triste' + EXT,
      hambre: DIR + 'panda-hambre' + EXT, saludando: DIR + 'panda-saludando' + EXT, sentado: DIR + 'panda-sentado' + EXT,
      espaldas: DIR + 'panda-espaldas' + EXT
    },
    habitacion: {
      living: DIR + 'habitacion-sala' + EXT, kitchen: DIR + 'habitacion-cocina' + EXT, bathroom: DIR + 'habitacion-bano' + EXT,
      bedroom: DIR + 'habitacion-dormitorio' + EXT, games: DIR + 'habitacion-juegos' + EXT, wardrobe: DIR + 'habitacion-armario' + EXT
    },
    comida: (id) => DIR + 'comida-' + id + EXT,
    accesorio: (id) => DIR + 'accesorio-' + id + EXT,
    boton: {
      feliz: DIR + 'boton-feliz' + EXT, comida: DIR + 'boton-comida' + EXT, bano: DIR + 'boton-bano' + EXT,
      dormir: DIR + 'boton-dormir' + EXT, tienda: DIR + 'boton-tienda' + EXT, juegos: DIR + 'boton-juegos' + EXT,
      armario: DIR + 'boton-armario' + EXT, moneda: DIR + 'boton-moneda' + EXT
    }
  };

  // ---------- Datos ----------
  const KEY = 'px.pet.life';
  const clamp = (n) => Math.max(0, Math.min(100, Number(n) || 0));
  const today = () => new Date().toISOString().slice(0, 10);

  // Accesorios (los ids antiguos se conservan; «slot» dice dónde se ponen).
  const ACCESSORIES = [
    { id: 'bow', label: 'Lazo', cost: 0, level: 1, slot: 'head', art: 'lazo' },
    { id: 'cap', label: 'Gorra', cost: 30, level: 1, slot: 'head', art: 'gorra' },
    { id: 'hat', label: 'Sombrero', cost: 45, level: 2, slot: 'head', art: 'sombrero' },
    { id: 'scarf', label: 'Bufanda', cost: 65, level: 3, slot: 'neck', art: 'bufanda' },
    { id: 'glasses', label: 'Gafas', cost: 90, level: 5, slot: 'eyes', art: 'gafas' },
    { id: 'crown', label: 'Corona', cost: 150, level: 8, slot: 'head', art: 'corona' }
  ];
  const DECORATIONS = [
    { id: 'aurora', label: 'Aurora', cost: 55, level: 2 },
    { id: 'galaxy', label: 'Galaxia', cost: 85, level: 4 },
    { id: 'sakura', label: 'Sakura', cost: 130, level: 7 }
  ];
  const DESIGNS = [
    { id: 'sudadera', label: 'Sudadera Nova' },
    { id: 'rosa', label: 'Sudadera rosa' },
    { id: 'menta', label: 'Sudadera menta' },
    { id: 'sol', label: 'Sudadera sol' }
  ];
  // Mercado: seis categorías. «food» = hambre que quita; las pociones tienen efectos propios.
  const CATEGORIES = [
    { id: 'verduras', label: 'Frutas y verduras' },
    { id: 'bebidas', label: 'Bebidas' },
    { id: 'rapida', label: 'Comida rápida' },
    { id: 'postres', label: 'Postres' },
    { id: 'desayuno', label: 'Desayuno' },
    { id: 'especiales', label: 'Especiales' }
  ];
  const FOODS = [
    { id: 'manzana', cat: 'verduras', label: 'Manzana', cost: 2, food: 14 },
    { id: 'zanahoria', cat: 'verduras', label: 'Zanahoria', cost: 2, food: 12 },
    { id: 'bambu', cat: 'verduras', label: 'Bambú', cost: 3, food: 20 },
    { id: 'leche', cat: 'bebidas', label: 'Leche', cost: 1, food: 8 },
    { id: 'jugo', cat: 'bebidas', label: 'Jugo de naranja', cost: 2, food: 10 },
    { id: 'batido', cat: 'bebidas', label: 'Batido', cost: 4, food: 16 },
    { id: 'pizza', cat: 'rapida', label: 'Pizza', cost: 5, food: 26 },
    { id: 'hamburguesa', cat: 'rapida', label: 'Hamburguesa', cost: 6, food: 30 },
    { id: 'papas', cat: 'rapida', label: 'Papas fritas', cost: 3, food: 16 },
    { id: 'helado', cat: 'postres', label: 'Helado', cost: 4, food: 12, love: 6 },
    { id: 'pastel', cat: 'postres', label: 'Pastel', cost: 5, food: 18, love: 8 },
    { id: 'dona', cat: 'postres', label: 'Dona', cost: 3, food: 14, love: 4 },
    { id: 'cereal', cat: 'desayuno', label: 'Cereal', cost: 2, food: 14 },
    { id: 'panqueques', cat: 'desayuno', label: 'Panqueques', cost: 4, food: 22 },
    { id: 'tostada', cat: 'desayuno', label: 'Tostada', cost: 2, food: 12 },
    { id: 'pocion-energia', cat: 'especiales', label: 'Poción de energía', cost: 12, food: 0, energy: 45 },
    { id: 'pocion-feliz', cat: 'especiales', label: 'Poción de felicidad', cost: 12, food: 0, love: 45 },
    { id: 'pocion-max', cat: 'especiales', label: 'Poción máxima', cost: 30, food: 100, energy: 100, love: 100, hygiene: 100 }
  ];
  const STARTER_PANTRY = { manzana: 3, bambu: 2, leche: 2 };
  const PATH_MAX = 20;
  const rewardFor = (lv) => (lv % 3 === 0 ? lv * 5 : 0);

  const fresh = () => ({
    name: 'Pexy', named: false, hunger: 80, energy: 90, love: 75, hygiene: 85, xp: 0, coins: 0,
    design: 'sudadera', acc: '', wear: { head: '', eyes: '', neck: '' }, decor: 'classic', unlocked: ['bow'],
    difficulty: 'normal', daily: { day: today(), games: 0, score: 0, claimed: false }, last: Date.now(),
    played: 0, best: 0, gameBest: {}, pantry: Object.assign({}, STARTER_PANTRY), rewards: []
  });

  // Carga con migración: los datos antiguos (sin wear, pantry, rewards ni named) se completan sin perder nada.
  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
      const old = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
      const s = Object.assign(fresh(), old);
      ['hunger', 'energy', 'love'].forEach((k) => { s[k] = clamp(s[k]); });
      s.hygiene = clamp(s.hygiene == null ? 85 : s.hygiene);
      s.xp = Math.max(0, Math.floor(+s.xp || 0));
      s.coins = Math.max(0, Math.floor(+s.coins || 0));
      s.played = Math.max(0, Math.floor(+s.played || 0));
      s.best = Math.max(0, Math.floor(+s.best || 0));
      s.name = cleanName(s.name) || 'Pexy';
      // Quien ya tenía partida guardada y cambió el nombre no tiene que volver a ponerlo.
      s.named = s.named === true || (!!old.name && old.name !== 'Pexy');
      s.design = DESIGNS.some((d) => d.id === s.design) ? s.design : 'sudadera';
      s.gameBest = s.gameBest && typeof s.gameBest === 'object' && !Array.isArray(s.gameBest) ? s.gameBest : {};
      s.unlocked = Array.isArray(s.unlocked)
        ? [...new Set(s.unlocked.filter((x) => ACCESSORIES.some((a) => a.id === x) || DECORATIONS.some((d) => d.id === x)))]
        : ['bow'];
      if (!s.unlocked.includes('bow')) s.unlocked.push('bow');
      // Accesorio antiguo (uno solo) → su hueco en «wear».
      const wear = s.wear && typeof s.wear === 'object' ? s.wear : {};
      s.wear = { head: '', eyes: '', neck: '' };
      for (const slot of Object.keys(s.wear)) {
        const a = ACCESSORIES.find((x) => x.id === wear[slot] && x.slot === slot);
        if (a && s.unlocked.includes(a.id)) s.wear[slot] = a.id;
      }
      const legacy = ACCESSORIES.find((x) => x.id === s.acc);
      if (legacy) {
        if (!s.unlocked.includes(legacy.id)) s.unlocked.push(legacy.id);
        if (!s.wear[legacy.slot]) s.wear[legacy.slot] = legacy.id;
      }
      s.acc = primaryAcc(s.wear);
      s.decor = DECORATIONS.some((d) => d.id === s.decor) && s.unlocked.includes(s.decor) ? s.decor : 'classic';
      s.difficulty = ['normal', 'hard', 'expert'].includes(s.difficulty) ? s.difficulty : 'normal';
      s.daily = s.daily && s.daily.day === today()
        ? { day: today(), games: Math.max(0, Math.min(3, +s.daily.games || 0)), score: Math.max(0, +s.daily.score || 0), claimed: !!s.daily.claimed }
        : { day: today(), games: 0, score: 0, claimed: false };
      const pantry = s.pantry && typeof s.pantry === 'object' && !Array.isArray(s.pantry) ? s.pantry : null;
      s.pantry = {};
      if (pantry) {
        for (const f of FOODS) { const n = Math.floor(+pantry[f.id] || 0); if (n > 0) s.pantry[f.id] = Math.min(99, n); }
      } else Object.assign(s.pantry, STARTER_PANTRY);
      s.rewards = Array.isArray(s.rewards) ? [...new Set(s.rewards.filter((n) => Number.isInteger(n) && rewardFor(n) > 0 && n <= PATH_MAX))] : [];
      const h = Math.min(12, Math.max(0, (Date.now() - (+s.last || Date.now())) / 3600000));
      s.hunger = clamp(s.hunger - 4 * h);
      s.energy = clamp(s.energy - 2.5 * h);
      s.love = clamp(s.love - 1.5 * h);
      s.hygiene = clamp(s.hygiene - 2 * h);
      s.last = Date.now();
      return s;
    } catch { return fresh(); }
  }
  function cleanName(v) {
    return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  }
  // Los minijuegos (mob3d) solo dibujan un accesorio: se pasa el más visible.
  function primaryAcc(wear) { return wear.head || wear.neck || wear.eyes || ''; }

  let state = load();
  let room = 'living', mood = '', moodEnd = 0, sleeping = false, sleepTimer = 0, bubbles = 0, marketCat = 0;
  const motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  // ---------- Página (plantilla fija) ----------
  const page = document.createElement('section');
  page.id = 'page-pexy-house';
  page.className = 'page pxy-page';
  page.innerHTML =
    '<div class="pxy-stage" id="pxy-scene" data-room="living">' +
      '<div class="pxy-bg" id="pxy-bg"></div><div class="pxy-tint"></div>' +
      '<div class="pxy-bubbles" id="pxy-bubbles" aria-hidden="true"></div>' +
      '<div class="pxy-dark" id="pxy-dark" aria-hidden="true"></div>' +
      '<div class="pxy-top">' +
        '<button type="button" class="pxy-ring" id="pxy-open-path" aria-label="Camino de niveles"><svg viewBox="0 0 64 64" aria-hidden="true"><circle class="pxy-ring-bg" cx="32" cy="32" r="27"/><circle class="pxy-ring-fg" id="pxy-ring" cx="32" cy="32" r="27"/></svg><b id="pxy-level">1</b></button>' +
        '<div class="pxy-pill"><img data-art="boton.moneda" alt=""><span id="pxy-coins">0</span></div>' +
        '<div class="pxy-pill pxy-name-pill"><span id="pxy-name">Pexy</span></div>' +
      '</div>' +
      '<div class="pxy-side">' +
        '<button type="button" class="pxy-round" data-panel="wardrobe" aria-label="Armario"><img data-art="boton.armario" alt=""></button>' +
        '<button type="button" class="pxy-round" data-room="games" aria-label="Minijuegos"><img data-art="boton.juegos" alt=""></button>' +
        '<button type="button" class="pxy-round pxy-round-text" data-panel="daily" aria-label="Misión diaria">🎯<i id="pxy-daily-dot" hidden></i></button>' +
        '<button type="button" class="pxy-round pxy-round-text" id="pxy-open-records" aria-label="Récords de amigos">🏆</button>' +
      '</div>' +
      '<div class="pxy-room-label" id="pxy-room-name">Sala de estar</div>' +
      '<div class="pxy-table" id="pxy-table" hidden></div>' +
      '<button type="button" class="pxy-panda" id="pxy-pet" aria-label="Acariciar a Pexy">' +
        '<img class="pxy-panda-img" id="pxy-panda-img" alt="">' +
        '<img class="pxy-acc pxy-acc-head" id="pxy-acc-head" alt="" hidden><img class="pxy-acc pxy-acc-eyes" id="pxy-acc-eyes" alt="" hidden><img class="pxy-acc pxy-acc-neck" id="pxy-acc-neck" alt="" hidden>' +
      '</button>' +
      '<div class="pxy-speech" id="pxy-speech" role="status"></div>' +
      '<div class="pxy-actions" id="pxy-actions"></div>' +
      '<nav class="pxy-needs" aria-label="Necesidades de Pexy">' +
        '<button type="button" class="pxy-need pxy-shop" data-panel="market" aria-label="Mercado"><img data-art="boton.tienda" alt=""></button>' +
        '<button type="button" class="pxy-need" data-room="living" data-need="love" aria-label="Felicidad"><span class="pxy-need-v" id="pxy-love-v">0%</span><img data-art="boton.feliz" alt=""></button>' +
        '<button type="button" class="pxy-need" data-room="kitchen" data-need="hunger" aria-label="Comida"><span class="pxy-need-v" id="pxy-hunger-v">0%</span><img data-art="boton.comida" alt=""></button>' +
        '<button type="button" class="pxy-need" data-room="bathroom" data-need="hygiene" aria-label="Baño"><span class="pxy-need-v" id="pxy-hygiene-v">0%</span><img data-art="boton.bano" alt=""></button>' +
        '<button type="button" class="pxy-need" data-room="bedroom" data-need="energy" aria-label="Energía"><span class="pxy-need-v" id="pxy-energy-v">0%</span><img data-art="boton.dormir" alt=""></button>' +
      '</nav>' +
      // Paneles superpuestos
      '<section class="pxy-panel" id="pxy-panel-market" hidden aria-label="Mercado"><header><button type="button" class="pxy-arrow" id="pxy-cat-prev" aria-label="Categoría anterior">‹</button><h3 id="pxy-cat-name">Frutas y verduras</h3><button type="button" class="pxy-arrow" id="pxy-cat-next" aria-label="Categoría siguiente">›</button><button type="button" class="pxy-close" aria-label="Cerrar">✕</button></header><div class="pxy-shelf" id="pxy-market-list"></div><p class="pxy-panel-note">Lo que compras aparece en la mesa de la cocina.</p></section>' +
      '<section class="pxy-panel" id="pxy-panel-wardrobe" hidden aria-label="Armario"><header><h3>Armario</h3><button type="button" class="pxy-close" aria-label="Cerrar">✕</button></header><div class="pxy-ward-tabs" role="tablist"><button type="button" data-slot="head" class="active">Gorros</button><button type="button" data-slot="eyes">Gafas</button><button type="button" data-slot="neck">Accesorios</button><button type="button" data-slot="design">Ropa</button><button type="button" data-slot="decor">Decorar</button></div><div class="pxy-shelf" id="pxy-ward-list"></div><h4>Desbloquear</h4><div class="pxy-shop" id="pxy-shop-list"></div></section>' +
      '<section class="pxy-panel" id="pxy-panel-games" hidden aria-label="Minijuegos"><header><h3>Minijuegos</h3><label class="pxy-diff">Dificultad <select id="pxy-difficulty"><option value="normal">Normal</option><option value="hard">Difícil</option><option value="expert">Experto</option></select></label><button type="button" class="pxy-close" aria-label="Cerrar">✕</button></header><div class="pxy-games" id="pxy-games-list"></div></section>' +
      '<section class="pxy-panel" id="pxy-panel-daily" hidden aria-label="Misión diaria"><header><h3>Misión diaria</h3><button type="button" class="pxy-close" aria-label="Cerrar">✕</button></header><p id="pxy-daily-text">Haz puntos en 3 minijuegos para ganar 30 monedas.</p><progress id="pxy-daily-progress" max="3" value="0"></progress><strong id="pxy-daily-count">0/3</strong></section>' +
      '<section class="pxy-panel pxy-panel-wide" id="pxy-panel-path" hidden aria-label="Camino de niveles"><header><h3>Camino de niveles</h3><button type="button" class="pxy-close" aria-label="Cerrar">✕</button></header><p class="pxy-panel-note" id="pxy-path-xp">0 XP</p><ol class="pxy-path" id="pxy-path-list"></ol></section>' +
      '<section class="pxy-panel" id="pxy-records-panel" hidden aria-label="Récords de amigos"><header><h3>Récords de amigos</h3><button type="button" class="pxy-close" aria-label="Cerrar">✕</button></header><div class="pxy-records-tools"><select id="pxy-record-game" aria-label="Minijuego"></select><button type="button" id="pxy-refresh-records">Actualizar</button></div><div class="pxy-records-list" id="pxy-records-list" aria-live="polite">Abre la clasificación para consultar los récords.</div></section>' +
      '<section class="pxy-panel pxy-name-panel" id="pxy-panel-name" hidden aria-label="Nombre de tu panda"><h3>Dale un nombre a tu panda</h3><input id="pxy-name-input" maxlength="16" autocomplete="off" spellcheck="false" aria-label="Nombre del panda"><small>No uses tu nombre real</small><button type="button" class="pxy-primary" id="pxy-name-ok">Aceptar</button></section>' +
    '</div>';

  const novabar = document.getElementById('novabar');
  if (novabar && novabar.parentNode === main) main.insertBefore(page, novabar);
  else main.append(page);

  const navBtn = document.createElement('button');
  navBtn.type = 'button';
  navBtn.className = 'tab-btn pxy-nav';
  navBtn.dataset.tab = 'pexy-house';
  navBtn.innerHTML = '<span class="pxy-nav-ico">🐼</span><span class="nav-label">Pexy</span>';
  const group = Array.from(nav.querySelectorAll('.nav-group')).find((n) => n.textContent.trim() === 'Jugar');
  (group || nav.firstChild).after(navBtn);

  const $ = (id) => document.getElementById(id);
  // Imágenes fijas de la interfaz: data-art="boton.moneda" → ART.boton.moneda
  page.querySelectorAll('img[data-art]').forEach((img) => {
    const [a, b] = img.dataset.art.split('.');
    img.src = ART[a][b];
  });

  const save = () => {
    state.last = Date.now();
    state.acc = primaryAcc(state.wear);
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
    paint();
  };
  const level = () => 1 + Math.floor(Math.sqrt(state.xp / 35));
  const xpFor = (lv) => 35 * (lv - 1) * (lv - 1);
  const reduced = () => !!(motionQuery && motionQuery.matches) || document.documentElement.classList.contains('no-fx');

  // ---------- Panda ----------
  const ROOMS = {
    living: { name: 'Sala de estar', bg: 'living' },
    kitchen: { name: 'Cocina', bg: 'kitchen' },
    bathroom: { name: 'Baño', bg: 'bathroom' },
    bedroom: { name: 'Dormitorio', bg: 'bedroom' },
    games: { name: 'Sala de juegos', bg: 'games' },
    wardrobe: { name: 'Armario', bg: 'wardrobe' }
  };
  function pose() {
    if (sleeping) return 'durmiendo';
    if (Date.now() < moodEnd && mood) return mood;
    if (room === 'bathroom' && bubbles > 0) return 'banandose';
    if (state.hunger < 30) return 'hambre';
    if (state.love < 30 || state.hygiene < 20) return 'triste';
    if (room === 'games') return 'sentado';
    return 'sonriendo';
  }
  // Panda 3D en vivo (three.js). Si no hay WebGL se usa el dibujo SVG de ART.panda.
  let p3d = null;
  try { if (window.NovaPexy3D) p3d = window.NovaPexy3D.create($('pxy-pet'), { reduced }); } catch { p3d = null; }
  if (p3d) $('pxy-pet').classList.add('pxy-3d');

  function drawPanda() {
    const p = pose();
    $('pxy-pet').dataset.pose = p;
    if (p3d) {
      p3d.set({ pose: p, design: state.design, wear: state.wear, energy: state.energy });
      const i = p3d.info(); // lo que de verdad lleva puesto el muñeco
      $('pxy-pet').dataset.design = i.design;
      $('pxy-pet').dataset.wear = [i.wear.head, i.wear.eyes, i.wear.neck].join(',');
      return;
    }
    const img = $('pxy-panda-img');
    const src = ART.panda[p] || ART.panda.sonriendo;
    if (img.getAttribute('src') !== src) img.src = src;
    img.dataset.design = state.design;
    const hideAcc = p === 'espaldas' || p === 'durmiendo' || p === 'banandose';
    for (const slot of ['head', 'eyes', 'neck']) {
      const el = $('pxy-acc-' + slot), id = state.wear[slot], a = ACCESSORIES.find((x) => x.id === id);
      el.hidden = !a || hideAcc;
      if (a) { el.src = ART.accesorio(a.art); el.dataset.acc = a.id; }
    }
  }
  function react(p, ms) {
    mood = p; moodEnd = Date.now() + (ms || 1800);
    drawPanda();
    const btn = $('pxy-pet');
    if (p3d) { if (p === 'feliz' || p === 'saludando') p3d.play('hop'); }
    else if (!reduced()) { btn.classList.remove('pxy-bounce'); void btn.offsetWidth; btn.classList.add('pxy-bounce'); }
    clearTimeout(react.t);
    react.t = setTimeout(drawPanda, (ms || 1800) + 30);
  }
  function say(t) {
    const el = $('pxy-speech');
    el.textContent = t;
    el.classList.add('show');
    clearTimeout(say.t);
    say.t = setTimeout(() => el.classList.remove('show'), 3200);
  }
  const PETS = ['¡Jiji, me haces cosquillas!', '¡Me encantan los mimos!', '¡Eres mi mejor amigo!', '¡Otra vez, otra vez!', '¡Hola! ¿Jugamos?'];

  // ---------- Acciones ----------
  function petPanda() {
    if (sleeping) { say('Zzz… está durmiendo.'); return; }
    state.love = clamp(state.love + 6);
    state.xp += 2;
    react(Math.random() < 0.5 ? 'feliz' : 'saludando');
    say(PETS[Math.floor(Math.random() * PETS.length)]);
    save();
  }
  function play() {
    if (state.energy < 12) return say('Estoy cansado. ¡Vamos a descansar primero!');
    state.energy = clamp(state.energy - 9);
    state.love = clamp(state.love + 12);
    state.hunger = clamp(state.hunger - 4);
    state.xp += 5;
    state.played++;
    react('feliz', 2200);
    say('¡Yuju! ¡Me encanta jugar contigo!');
    save();
  }
  function feed(id) {
    const f = FOODS.find((x) => x.id === id);
    if (!f || !(state.pantry[id] > 0)) return;
    if (f.food > 0 && !f.energy && !f.love && state.hunger > 96) return say('¡Estoy llenito!');
    state.pantry[id]--;
    if (!state.pantry[id]) delete state.pantry[id];
    state.hunger = clamp(state.hunger + f.food);
    if (f.energy) state.energy = clamp(state.energy + f.energy);
    if (f.love) state.love = clamp(state.love + f.love);
    if (f.hygiene) state.hygiene = clamp(state.hygiene + f.hygiene);
    state.xp += 4;
    react('comiendo', 1600);
    say('¡Ñam, ñam! ¡Qué rico!');
    save();
  }
  function soap() {
    if (state.hygiene > 97 && bubbles === 0) return say('¡Estoy limpísimo!');
    bubbles = Math.min(12, bubbles + 4);
    state.hygiene = clamp(state.hygiene + 14);
    state.xp += 2;
    spawnBubbles();
    react('banandose', 1800);
    say('¡Cuántas burbujas!');
    save();
  }
  function shower() {
    if (!bubbles) return say('Primero un poco de jabón.');
    bubbles = 0;
    $('pxy-bubbles').replaceChildren();
    state.hygiene = clamp(state.hygiene + 10);
    state.love = clamp(state.love + 3);
    state.xp += 3;
    react('feliz');
    say('¡Splash! ¡Qué baño tan refrescante!');
    save();
  }
  function toilet() {
    state.hygiene = clamp(state.hygiene + 6);
    state.xp += 1;
    react('espaldas', 2200);
    say('Un momento, por favor…');
    save();
  }
  function spawnBubbles() {
    const box = $('pxy-bubbles');
    box.replaceChildren();
    for (let i = 0; i < bubbles * 3; i++) {
      const b = document.createElement('i');
      b.style.setProperty('--x', (30 + Math.random() * 40).toFixed(1) + '%');
      b.style.setProperty('--y', (35 + Math.random() * 45).toFixed(1) + '%');
      b.style.setProperty('--s', (14 + Math.random() * 30).toFixed(0) + 'px');
      b.style.setProperty('--d', (Math.random() * 3).toFixed(2) + 's');
      box.append(b);
    }
  }
  function setLights(off) {
    if (off === sleeping) return;
    sleeping = off;
    $('pxy-scene').classList.toggle('pxy-night', off);
    clearInterval(sleepTimer);
    if (off) {
      say('Zzz… buenas noches.');
      // Mientras la luz está apagada, la energía sube poco a poco.
      sleepTimer = setInterval(() => {
        if (!page.isConnected || !page.classList.contains('active')) return;
        state.energy = clamp(state.energy + 2);
        if (state.energy >= 100) { setLights(false); say('¡Buenos días! ¡Estoy lleno de energía!'); }
        save();
      }, 1000);
    } else if (state.energy < 100) say('¡Ya estoy despierto!');
    renderActions();
    drawPanda();
  }

  // ---------- Minijuegos (sin cambios en la lógica de puntuación) ----------
  const GAMES = [
    ['stars', 'Atrapar estrellas', '⭐'], ['whack', 'Bambú saltarín', '🎋'], ['memory', 'Memoria de Pexy', '🧠'],
    ['runner', 'Corre, Pexy', '🏃'], ['orbit', 'Rutas estelares', '✨'], ['skyrace', 'Carrera celeste', '🛸'],
    ['dunk', 'Tiro de órbita', '🏀'], ['connect', 'Conecta gemas', '🔮']
  ];
  function game(id) {
    if (state.energy < 12) return say('Necesito descansar antes de jugar.');
    const g = window.NovaPetGames && window.NovaPetGames.list.find((x) => x.id === id);
    if (!g) return say('Este minijuego no está disponible ahora.');
    g.run((score, result) => {
      const n = Math.max(0, Math.min(40, Math.floor(+score || 0)));
      state.love = clamp(state.love + Math.min(15, n / 2));
      state.energy = clamp(state.energy - 8);
      state.hunger = clamp(state.hunger - 4);
      state.played++;
      state.best = Math.max(state.best, n);
      state.gameBest = state.gameBest || {};
      state.gameBest[id] = Math.max(Number(state.gameBest[id]) || 0, n);
      const earned = Math.floor(n / 2);
      state.xp += Math.min(12, Math.ceil(n / 3));
      state.coins += earned;
      state.daily = state.daily && state.daily.day === today() ? state.daily : { day: today(), games: 0, score: 0, claimed: false };
      if (n > 0) state.daily.games = Math.min(3, state.daily.games + 1);
      state.daily.score += n;
      let bonus = 0;
      if (state.daily.games >= 3 && !state.daily.claimed) { state.daily.claimed = true; state.coins += 30; bonus = 30; }
      say((result && result.success ? '¡Buen trabajo! ' : '¡Buen intento! ') + n + ' puntos' + (earned ? ' · +' + earned + ' 🪙' : ''));
      if (bonus) setTimeout(() => say('¡Misión diaria completada! +30 🪙'), 2600);
      save();
      if (n > 0 && window.api && typeof window.api.friendsPetRecord === 'function') {
        window.api.friendsPetRecord(id, n).then(() => { if (!$('pxy-records-panel').hidden) loadFriendRecords(); }).catch(() => {});
      }
      react(result && result.success ? 'feliz' : 'triste', 2200);
    }, { design: state.design === 'rosa' ? 'rosa' : 'sudadera', acc: state.acc, difficulty: state.difficulty });
  }

  // ---------- Habitaciones ----------
  function openRoom(id) {
    if (!ROOMS[id]) id = 'living';
    if (id !== 'bedroom' && sleeping) setLights(false);
    if (id !== 'bathroom' && bubbles) { bubbles = 0; $('pxy-bubbles').replaceChildren(); }
    room = id;
    const scene = $('pxy-scene');
    scene.dataset.room = id;
    $('pxy-bg').style.backgroundImage = 'url("' + ART.habitacion[ROOMS[id].bg] + '")';
    $('pxy-room-name').textContent = ROOMS[id].name;
    page.querySelectorAll('.pxy-need[data-room]').forEach((b) => b.classList.toggle('active', b.dataset.room === id));
    $('pxy-table').hidden = id !== 'kitchen';
    renderActions();
    renderTable();
    drawPanda();
    if (id === 'games') openPanel('games');
  }
  function actionButton(label, icon, fn) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pxy-action';
    const i = document.createElement('span'), t = document.createElement('b');
    i.textContent = icon; t.textContent = label;
    b.append(i, t);
    b.addEventListener('click', fn);
    return b;
  }
  function renderActions() {
    const box = $('pxy-actions');
    box.replaceChildren();
    if (room === 'living') box.append(actionButton('Jugar', '⚽', play), actionButton('Saludar', '👋', () => { react('saludando'); say('¡Hola! ¿Qué hacemos hoy?'); }));
    if (room === 'kitchen') box.append(actionButton('Mercado', '🛒', () => openPanel('market')));
    if (room === 'bathroom') box.append(actionButton('Jabón', '🧼', soap), actionButton('Ducha', '🚿', shower), actionButton('Váter', '🚽', toilet));
    if (room === 'bedroom') box.append(sleeping ? actionButton('Encender la luz', '💡', () => setLights(false)) : actionButton('Apagar la luz', '🌙', () => setLights(true)));
    if (room === 'games') box.append(actionButton('Minijuegos', '🎮', () => openPanel('games')));
  }

  // Mesa: tres platos con lo que hay en la despensa. Se arrastra la comida al panda (o Enter/espacio).
  let tableStart = 0;
  function pantryList() { return FOODS.filter((f) => state.pantry[f.id] > 0); }
  function renderTable() {
    const box = $('pxy-table');
    box.replaceChildren();
    if (room !== 'kitchen') return;
    const list = pantryList();
    if (tableStart >= list.length) tableStart = 0;
    const prev = document.createElement('button');
    prev.type = 'button'; prev.className = 'pxy-arrow'; prev.textContent = '‹'; prev.setAttribute('aria-label', 'Comida anterior');
    prev.disabled = list.length <= 3;
    prev.addEventListener('click', () => { tableStart = (tableStart - 3 + list.length) % Math.max(1, list.length); renderTable(); });
    box.append(prev);
    for (let i = 0; i < 3; i++) {
      const plate = document.createElement('div');
      plate.className = 'pxy-plate';
      const f = list.length > i ? list[(tableStart + i) % list.length] : null;
      if (f && (list.length > 3 || i < list.length)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pxy-food';
        b.dataset.food = f.id;
        b.setAttribute('aria-label', f.label);
        const img = document.createElement('img');
        img.src = ART.comida(f.id); img.alt = ''; img.draggable = false;
        const n = document.createElement('span');
        n.textContent = String(state.pantry[f.id]);
        b.append(img, n);
        b.addEventListener('click', () => { if (!b.dataset.dragged) feed(f.id); delete b.dataset.dragged; });
        b.addEventListener('pointerdown', (e) => startDrag(e, b, f));
        plate.append(b);
      }
      box.append(plate);
    }
    const next = document.createElement('button');
    next.type = 'button'; next.className = 'pxy-arrow'; next.textContent = '›'; next.setAttribute('aria-label', 'Comida siguiente');
    next.disabled = list.length <= 3;
    next.addEventListener('click', () => { tableStart = (tableStart + 3) % Math.max(1, list.length); renderTable(); });
    box.append(next);
    if (!list.length) {
      const empty = document.createElement('p');
      empty.className = 'pxy-empty';
      empty.textContent = 'La despensa está vacía. Compra comida en el mercado.';
      box.append(empty);
    }
  }
  function startDrag(e, btn, f) {
    if (e.button !== 0) return;
    const ghost = btn.querySelector('img').cloneNode();
    ghost.className = 'pxy-ghost';
    let moved = false;
    const sx = e.clientX, sy = e.clientY;
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
      if (!moved) { moved = true; document.body.append(ghost); btn.classList.add('dragging'); }
      ghost.style.left = ev.clientX + 'px';
      ghost.style.top = ev.clientY + 'px';
      $('pxy-pet').classList.toggle('pxy-target', overPanda(ev));
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      ghost.remove();
      btn.classList.remove('dragging');
      $('pxy-pet').classList.remove('pxy-target');
      if (moved) {
        btn.dataset.dragged = '1';
        if (overPanda(ev)) feed(f.id);
        else say('¡Tráeme la comida a la boca!');
        setTimeout(() => { delete btn.dataset.dragged; }, 0);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  function overPanda(ev) {
    if (p3d) {
      const m = p3d.mouthPoint();
      return Math.hypot(ev.clientX - m.x, ev.clientY - m.y) < 90 || !!p3d.hit(ev.clientX, ev.clientY);
    }
    const r = $('pxy-panda-img').getBoundingClientRect();
    return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
  }

  // ---------- Paneles ----------
  function openPanel(name) {
    closePanels();
    page.querySelectorAll('.pxy-panel').forEach((p) => { p.hidden = true; });
    const el = name === 'records' ? $('pxy-records-panel') : $('pxy-panel-' + name);
    if (!el) return;
    el.hidden = false;
    if (name === 'market') renderMarket();
    if (name === 'wardrobe') { renderWardrobe(); $('pxy-bg').style.backgroundImage = 'url("' + ART.habitacion.wardrobe + '")'; $('pxy-scene').classList.add('pxy-in-wardrobe'); $('pxy-room-name').textContent = 'Armario'; }
    if (name === 'games') renderGames();
    if (name === 'path') renderPath();
    if (name === 'records') loadFriendRecords();
    const focus = el.querySelector('input, .pxy-close, button');
    if (focus) focus.focus();
  }
  function closePanels() {
    if (!$('pxy-panel-name').hidden) return;
    page.querySelectorAll('.pxy-panel').forEach((p) => { p.hidden = true; });
    if ($('pxy-scene').classList.contains('pxy-in-wardrobe')) {
      $('pxy-scene').classList.remove('pxy-in-wardrobe');
      $('pxy-bg').style.backgroundImage = 'url("' + ART.habitacion[ROOMS[room].bg] + '")';
      $('pxy-room-name').textContent = ROOMS[room].name;
    }
  }

  function renderMarket() {
    const cat = CATEGORIES[marketCat];
    $('pxy-cat-name').textContent = cat.label;
    $('pxy-panel-market').dataset.cat = cat.id;
    const box = $('pxy-market-list');
    box.replaceChildren();
    FOODS.filter((f) => f.cat === cat.id).forEach((f) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pxy-item';
      b.disabled = state.coins < f.cost;
      b.setAttribute('aria-label', f.label);
      const img = document.createElement('img'); img.src = ART.comida(f.id); img.alt = '';
      const name = document.createElement('b'); name.textContent = f.label;
      const price = document.createElement('span'); price.className = 'pxy-price'; price.textContent = f.cost + ' 🪙';
      const have = document.createElement('small'); have.textContent = state.pantry[f.id] ? '× ' + state.pantry[f.id] : '';
      b.append(img, name, price, have);
      b.addEventListener('click', () => buyFood(f));
      box.append(b);
    });
  }
  function buyFood(f) {
    if (state.coins < f.cost) return say('Te faltan monedas. ¡Juega un minijuego!');
    state.coins -= f.cost;
    state.pantry[f.id] = Math.min(99, (state.pantry[f.id] || 0) + 1);
    say('¡Comprado! Está en la mesa de la cocina.');
    save();
    renderMarket();
  }

  let wardSlot = 'head';
  function renderWardrobe() {
    page.querySelectorAll('.pxy-ward-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.slot === wardSlot));
    const box = $('pxy-ward-list');
    box.replaceChildren();
    const add = (label, active, art, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pxy-item' + (active ? ' active' : '');
      b.setAttribute('aria-pressed', String(active));
      if (art) { const img = document.createElement('img'); img.src = art; img.alt = ''; b.append(img); }
      const t = document.createElement('b'); t.textContent = label; b.append(t);
      b.addEventListener('click', fn);
      box.append(b);
    };
    if (wardSlot === 'design') {
      DESIGNS.forEach((d) => add(d.label, state.design === d.id, ART.panda.sonriendo, () => { state.design = d.id; save(); renderWardrobe(); react('feliz'); }));
    } else if (wardSlot === 'decor') {
      add('Casa clásica', state.decor === 'classic', null, () => { state.decor = 'classic'; save(); renderWardrobe(); });
      DECORATIONS.filter((d) => state.unlocked.includes(d.id)).forEach((d) => add(d.label, state.decor === d.id, null, () => { state.decor = d.id; save(); renderWardrobe(); }));
    } else {
      add('Nada', !state.wear[wardSlot], null, () => { state.wear[wardSlot] = ''; save(); renderWardrobe(); });
      ACCESSORIES.filter((a) => a.slot === wardSlot && state.unlocked.includes(a.id)).forEach((a) =>
        add(a.label, state.wear[wardSlot] === a.id, ART.accesorio(a.art), () => { state.wear[wardSlot] = a.id; save(); renderWardrobe(); react('feliz'); }));
    }
    renderShop();
  }
  function renderShop() {
    const box = $('pxy-shop-list');
    box.replaceChildren();
    [...ACCESSORIES.filter((x) => x.id !== 'bow').map((x) => ({ ...x, kind: 'acc' })), ...DECORATIONS.map((x) => ({ ...x, kind: 'decor' }))]
      .filter((x) => !state.unlocked.includes(x.id))
      .forEach((item) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pxy-buy';
        const name = document.createElement('b'); name.textContent = item.label;
        const price = document.createElement('span'); price.textContent = item.cost + ' 🪙';
        const lv = document.createElement('small'); lv.textContent = 'Nv. ' + item.level;
        b.append(name, price, lv);
        b.disabled = level() < item.level || state.coins < item.cost;
        b.title = level() < item.level ? 'Necesitas nivel ' + item.level : state.coins < item.cost ? 'Te faltan monedas' : 'Desbloquear';
        b.addEventListener('click', () => {
          if (b.disabled) return;
          state.coins -= item.cost;
          state.unlocked.push(item.id);
          if (item.kind === 'acc') state.wear[item.slot] = item.id;
          else state.decor = item.id;
          save();
          say('¡Nuevo objeto desbloqueado!');
          renderWardrobe();
        });
        box.append(b);
      });
    if (!box.children.length) box.textContent = '¡Has desbloqueado todo!';
  }

  function renderGames() {
    const box = $('pxy-games-list');
    box.replaceChildren();
    GAMES.forEach(([id, label, icon]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pxy-game';
      b.dataset.game = id;
      const i = document.createElement('span'); i.textContent = icon;
      const t = document.createElement('b'); t.textContent = label;
      const best = document.createElement('small');
      best.textContent = state.gameBest[id] ? 'Récord: ' + state.gameBest[id] : '';
      b.append(i, t, best);
      b.addEventListener('click', () => { closePanels(); game(id); });
      box.append(b);
    });
  }

  function renderPath() {
    const lv = level();
    $('pxy-path-xp').textContent = 'Nivel ' + lv + ' · ' + state.xp + ' XP';
    const box = $('pxy-path-list');
    box.replaceChildren();
    for (let n = 1; n <= PATH_MAX; n++) {
      const li = document.createElement('li');
      li.className = 'pxy-step' + (n <= lv ? ' done' : '') + (n === lv ? ' now' : '');
      const num = document.createElement('b'); num.textContent = String(n);
      li.append(num);
      const coins = rewardFor(n);
      if (coins) {
        const claimed = state.rewards.includes(n);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pxy-gift' + (claimed ? ' claimed' : '');
        b.disabled = claimed || n > lv;
        b.textContent = claimed ? '✓' : '🎁 ' + coins;
        b.setAttribute('aria-label', claimed ? 'Regalo del nivel ' + n + ' recogido' : 'Regalo del nivel ' + n + ': ' + coins + ' monedas');
        b.addEventListener('click', () => {
          if (b.disabled) return;
          state.rewards.push(n);
          state.coins += coins;
          say('¡Regalo del nivel ' + n + '! +' + coins + ' 🪙');
          save();
          renderPath();
        });
        li.append(b);
      }
      box.append(li);
    }
  }

  // ---------- Récords de amigos (misma lógica que antes) ----------
  let friendRecords = [];
  function fillRecordGames() {
    const sel = $('pxy-record-game');
    if (sel.options.length) return;
    GAMES.forEach(([id, label]) => sel.add(new Option(label, id)));
  }
  function renderFriendRecords() {
    const list = $('pxy-records-list');
    list.replaceChildren();
    const id = $('pxy-record-game').value;
    let rows = friendRecords.map((p) => ({ nick: String(p.nick || 'Jugador'), me: !!p.me, record: p.records && p.records[id] }))
      .filter((p) => p.record && Number.isSafeInteger(p.record.score))
      .sort((a, b) => b.record.score - a.record.score || a.nick.localeCompare(b.nick));
    if (!rows.some((p) => p.me) && (Number(state.gameBest && state.gameBest[id]) || 0) > 0) {
      const mine = friendRecords.find((p) => p.me);
      rows.push({ nick: String((mine && mine.nick) || 'Tú'), me: true, record: { score: Number(state.gameBest[id]), at: 0 } });
      rows = rows.sort((a, b) => b.record.score - a.record.score || a.nick.localeCompare(b.nick));
    }
    if (!rows.length) { list.textContent = 'Todavía no hay récords para este minijuego. ¡Juega una partida para inaugurar la tabla!'; return; }
    rows.forEach((p, i) => {
      const row = document.createElement('div');
      row.className = 'pxy-record-row' + (p.me ? ' is-me' : '');
      const rank = document.createElement('b'); rank.className = 'pxy-record-rank'; rank.textContent = '#' + (i + 1);
      const name = document.createElement('span'); name.className = 'pxy-record-name'; name.textContent = p.me && p.nick !== 'Tú' ? p.nick + ' (Tú)' : p.nick;
      const score = document.createElement('strong'); score.className = 'pxy-record-score'; score.textContent = p.record.score + ' pts';
      row.append(rank, name, score);
      list.append(row);
    });
    const note = document.createElement('small');
    note.className = 'pxy-record-note';
    note.textContent = 'Clasificación entre tu cuenta y tus amigos agregados.';
    list.append(note);
  }
  async function loadFriendRecords() {
    fillRecordGames();
    const list = $('pxy-records-list');
    list.textContent = 'Consultando récords de tus amigos…';
    try {
      if (!window.api || typeof window.api.friendsPetRecords !== 'function') throw new Error('La clasificación está disponible en Nova PX Launcher.');
      const data = await window.api.friendsPetRecords();
      friendRecords = Array.isArray(data && data.players) ? data.players : [];
      renderFriendRecords();
    } catch (e) {
      list.textContent = e && e.message ? e.message : 'No se pudieron cargar los récords. Revisa tu conexión e inténtalo de nuevo.';
    }
  }

  // ---------- Nombre ----------
  function askName() {
    openPanel('name');
    const input = $('pxy-name-input');
    input.value = state.name;
    input.select();
  }
  function acceptName() {
    const n = cleanName($('pxy-name-input').value);
    if (!n) { say('Escribe un nombre para tu panda.'); return; }
    state.name = n;
    state.named = true;
    $('pxy-panel-name').hidden = true;
    react('saludando', 2200);
    say('¡Hola! Me llamo ' + n + '.');
    save();
  }

  // ---------- Pintar ----------
  function renderDaily() {
    const d = state.daily || { games: 0, claimed: false };
    $('pxy-daily-progress').value = d.games;
    $('pxy-daily-count').textContent = d.games + '/3';
    $('pxy-daily-text').textContent = d.claimed ? '¡Misión completada! Vuelve mañana por otra recompensa.' : 'Haz puntos en ' + (3 - d.games) + ' minijuegos más para ganar 30 monedas.';
    $('pxy-daily-dot').hidden = !!d.claimed;
  }
  function paint() {
    const lv = level();
    $('pxy-level').textContent = String(lv);
    const span = xpFor(lv + 1) - xpFor(lv), into = state.xp - xpFor(lv);
    $('pxy-ring').style.setProperty('--p', Math.max(0, Math.min(1, into / span)).toFixed(3));
    $('pxy-coins').textContent = String(state.coins);
    $('pxy-name').textContent = state.name;
    for (const k of ['love', 'hunger', 'hygiene', 'energy']) {
      const v = Math.round(state[k]);
      $('pxy-' + k + '-v').textContent = v + '%';
      const btn = $('pxy-' + k + '-v').parentElement;
      btn.style.setProperty('--v', String(v));
      btn.classList.toggle('low', v < 30);
    }
    const gift = Array.from({ length: Math.floor(Math.min(lv, PATH_MAX) / 3) }, (_, i) => (i + 1) * 3).some((n) => !state.rewards.includes(n));
    $('pxy-open-path').classList.toggle('has-gift', gift);
    $('pxy-difficulty').value = state.difficulty;
    $('pxy-scene').dataset.decor = state.decor;
    renderDaily();
    if (room === 'kitchen') renderTable();
    drawPanda();
  }

  // ---------- Eventos ----------
  page.addEventListener('click', (e) => {
    const roomBtn = e.target.closest('.pxy-need[data-room], .pxy-round[data-room]');
    if (roomBtn && page.contains(roomBtn)) { closePanels(); openRoom(roomBtn.dataset.room); return; }
    const panelBtn = e.target.closest('[data-panel]');
    if (panelBtn && page.contains(panelBtn)) { openPanel(panelBtn.dataset.panel); return; }
    if (e.target.closest('.pxy-close')) closePanels();
    const slot = e.target.closest('.pxy-ward-tabs button');
    if (slot) { wardSlot = slot.dataset.slot; renderWardrobe(); }
  });
  page.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePanels(); });
  // Con el panda 3D solo cuenta tocar al panda (no el espacio vacío alrededor); el teclado siempre vale.
  let pokeZone = null;
  $('pxy-pet').addEventListener('pointerdown', (e) => { pokeZone = p3d ? p3d.poke(e.clientX, e.clientY) : 'panda'; });
  $('pxy-pet').addEventListener('click', (e) => {
    if (p3d && e.detail > 0 && !pokeZone) return;
    pokeZone = null;
    petPanda();
  });
  $('pxy-open-path').addEventListener('click', () => openPanel('path'));
  $('pxy-open-records').addEventListener('click', () => openPanel('records'));
  $('pxy-refresh-records').addEventListener('click', loadFriendRecords);
  $('pxy-record-game').addEventListener('change', renderFriendRecords);
  $('pxy-difficulty').addEventListener('change', (e) => { state.difficulty = e.target.value; save(); });
  $('pxy-cat-prev').addEventListener('click', () => { marketCat = (marketCat + CATEGORIES.length - 1) % CATEGORIES.length; renderMarket(); });
  $('pxy-cat-next').addEventListener('click', () => { marketCat = (marketCat + 1) % CATEGORIES.length; renderMarket(); });
  $('pxy-name-ok').addEventListener('click', acceptName);
  $('pxy-name-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') acceptName(); });
  if (window.api && typeof window.api.onFriendsEvent === 'function') {
    window.api.onFriendsEvent((evt) => { if (evt && evt.t === 'petrecord' && !$('pxy-records-panel').hidden) loadFriendRecords(); });
  }

  navBtn.addEventListener('click', () => {
    document.querySelectorAll('.page').forEach((p) => p.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    page.classList.add('active');
    navBtn.classList.add('active');
    $('top-title').textContent = 'Pexy';
    $('top-sub').textContent = 'La casa interactiva de tu mascota';
    if (!state.named) askName();
    else { react('saludando', 1600); say('¡Hola! Te estaba esperando.'); }
  });

  // Las necesidades bajan con el tiempo (igual que antes).
  setInterval(() => {
    if (!page.isConnected) return;
    const h = Math.min(1, (Date.now() - state.last) / 3600000);
    if (h > 0) {
      state.hunger = clamp(state.hunger - 4 * h);
      if (!sleeping) state.energy = clamp(state.energy - 2.5 * h);
      state.love = clamp(state.love - 1.5 * h);
      state.hygiene = clamp(state.hygiene - 2 * h);
      save();
    }
  }, 60000);

  paint();
  openRoom('living');
}());
