(function () {
  'use strict';
  // Casa de Pexy: mascota virtual a pantalla completa (panda, necesidades, habitaciones, mercado, armario,
  // camino de niveles, minijuegos y récords con amigos). Sin innerHTML con datos variables: solo plantillas fijas.

  if (!document.querySelector('.shell')) return;
  const nav = document.getElementById('tabs'), main = document.querySelector('main');
  if (!nav || !main || document.getElementById('page-pexy-house')) return;

  // ---------- Arte ----------
  // Los dibujos SVG y los cuartos de bloques (tools/pexy-3d/cuartos.js) se cargan desde el propio launcher.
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
      living: DIR + 'sala-bloques.jpg', kitchen: DIR + 'cocina-bloques.jpg', bathroom: DIR + 'bano-bloques.jpg',
      bedroom: DIR + 'dormitorio-bloques.jpg', games: DIR + 'juegos-bloques.jpg', wardrobe: DIR + 'armario-bloques.jpg'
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
  const KEY = 'px.pet.house';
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
    { id: 'sudadera', label: 'Camiseta Nova' },
    { id: 'rosa', label: 'Camiseta rosa' },
    { id: 'menta', label: 'Camiseta menta' },
    { id: 'sol', label: 'Camiseta sol' }
  ];
  // Mercado: seis categorías. «food» = hambre que quita; las pociones tienen efectos propios.
  // Comida al estilo Minecraft (dibujos en pixel art de tools/pexy-3d/comida-pixel.js).
  const CATEGORIES = [
    { id: 'verduras', label: 'Cosecha' },
    { id: 'bebidas', label: 'Bebidas' },
    { id: 'rapida', label: 'Carnes y guisos' },
    { id: 'postres', label: 'Postres' },
    { id: 'desayuno', label: 'Panadería' },
    { id: 'especiales', label: 'Especiales' }
  ];
  const FOODS = [
    { id: 'manzana', cat: 'verduras', label: 'Manzana', cost: 2, food: 14 },
    { id: 'zanahoria', cat: 'verduras', label: 'Zanahoria', cost: 2, food: 12 },
    { id: 'bambu', cat: 'verduras', label: 'Bambú', cost: 3, food: 20 },
    { id: 'sandia', cat: 'verduras', label: 'Rodaja de sandía', cost: 2, food: 10 },
    { id: 'bayas', cat: 'verduras', label: 'Bayas dulces', cost: 1, food: 8 },
    { id: 'leche', cat: 'bebidas', label: 'Cubo de leche', cost: 1, food: 8 },
    { id: 'miel', cat: 'bebidas', label: 'Botella de miel', cost: 3, food: 14, love: 3 },
    { id: 'filete', cat: 'rapida', label: 'Filete', cost: 6, food: 30 },
    { id: 'pollo', cat: 'rapida', label: 'Pollo asado', cost: 5, food: 26 },
    { id: 'pescado', cat: 'rapida', label: 'Pescado asado', cost: 4, food: 22 },
    { id: 'sopa', cat: 'rapida', label: 'Estofado de champiñones', cost: 4, food: 24 },
    { id: 'pastel', cat: 'postres', label: 'Pastel', cost: 5, food: 18, love: 8 },
    { id: 'galleta', cat: 'postres', label: 'Galleta', cost: 2, food: 8, love: 4 },
    { id: 'tarta', cat: 'postres', label: 'Tarta de calabaza', cost: 4, food: 20, love: 6 },
    { id: 'pan', cat: 'desayuno', label: 'Pan', cost: 2, food: 14 },
    { id: 'papa', cat: 'desayuno', label: 'Papa asada', cost: 2, food: 14 },
    { id: 'manzana-dorada', cat: 'especiales', label: 'Manzana dorada', cost: 20, food: 40, energy: 30, love: 30 },
    { id: 'pocion-energia', cat: 'especiales', label: 'Poción de energía', cost: 12, food: 0, energy: 45 },
    { id: 'pocion-feliz', cat: 'especiales', label: 'Poción de felicidad', cost: 12, food: 0, love: 45 },
    { id: 'pocion-max', cat: 'especiales', label: 'Poción máxima', cost: 30, food: 100, energy: 100, love: 100, hygiene: 100 }
  ];
  // Comidas de versiones anteriores → su equivalente nuevo, para no perder lo que había en la despensa.
  const OLD_FOODS = { jugo: 'miel', batido: 'leche', pizza: 'pan', hamburguesa: 'filete', papas: 'papa', helado: 'galleta', dona: 'galleta', cereal: 'pan', panqueques: 'pan', tostada: 'pan' };
  const STARTER_PANTRY = { manzana: 3, bambu: 2, leche: 2 };
  const PATH_MAX = 20;
  const rewardFor = (lv) => (lv % 3 === 0 ? lv * 5 : 0);

  const fresh = () => ({
    name: '', named: false, species: '', hunger: 80, energy: 90, love: 75, hygiene: 85, xp: 0, coins: 0,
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
      // Solo números finitos y dentro de un rango (una partida editada a mano no puede meter Infinity).
      const whole = (v, max) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0; };
      s.xp = whole(s.xp, 1e7);
      s.coins = whole(s.coins, 1e7);
      s.played = whole(s.played, 1e7);
      s.best = whole(s.best, 1e4);
      s.name = cleanName(s.name);
      s.named = !!s.name;
      s.species = ['panda', 'dog', 'cat'].includes(s.species) ? s.species : '';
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
        for (const [id, value] of Object.entries(pantry)) {
          const food = FOODS.find((f) => f.id === (Object.prototype.hasOwnProperty.call(OLD_FOODS, id) ? OLD_FOODS[id] : id));
          const n = Math.floor(+value || 0);
          if (food && n > 0) s.pantry[food.id] = Math.min(99, (s.pantry[food.id] || 0) + n);
        }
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
        '<div class="pxy-pill pxy-name-pill"><span id="pxy-name"></span></div>' +
      '</div>' +
      '<div class="pxy-side">' +
        '<button type="button" class="pxy-round" data-panel="wardrobe" aria-label="Armario"><img data-art="boton.armario" alt=""><span aria-hidden="true">Armario</span></button>' +
        '<button type="button" class="pxy-round" data-room="games" aria-label="Minijuegos"><img data-art="boton.juegos" alt=""><span aria-hidden="true">Minijuegos</span></button>' +
        '<button type="button" class="pxy-round pxy-round-text" data-panel="daily" aria-label="Misión diaria"><b aria-hidden="true">🎯</b><span aria-hidden="true">Misión diaria</span><i id="pxy-daily-dot" hidden></i></button>' +
        '<button type="button" class="pxy-round pxy-round-text" id="pxy-open-records" aria-label="Récords de amigos"><b aria-hidden="true">🏆</b><span aria-hidden="true">Récords de amigos</span></button>' +
      '</div>' +
      '<div class="pxy-room-label" id="pxy-room-name">Sala de estar</div>' +
      '<div class="pxy-table" id="pxy-table" hidden></div>' +
      '<div class="pxy-bed" aria-hidden="true"><span></span></div>' +
      '<button type="button" class="pxy-panda" id="pxy-pet" aria-label="Acariciar a tu mascota">' +
        '<span class="pxy-pet-fallback" id="pxy-pet-fallback" aria-hidden="true" hidden></span>' +
        '<img class="pxy-panda-img" id="pxy-panda-img" alt="">' +
        '<img class="pxy-acc pxy-acc-head" id="pxy-acc-head" alt="" hidden><img class="pxy-acc pxy-acc-eyes" id="pxy-acc-eyes" alt="" hidden><img class="pxy-acc pxy-acc-neck" id="pxy-acc-neck" alt="" hidden>' +
      '</button>' +
      '<div class="pxy-blanket" aria-hidden="true"></div>' +
      // Baño: ducha encima de la mascota, váter a un lado y pastilla de jabón (solo se ven en el baño).
      '<div class="pxy-shower" aria-hidden="true"><span class="pxy-shower-head"></span><span class="pxy-water"></span></div>' +
      '<div class="pxy-toilet" aria-hidden="true"><span class="pxy-toilet-tank"></span><span class="pxy-toilet-bowl"><i></i></span></div>' +
      '<span class="pxy-soap-bar" aria-hidden="true"></span>' +
      '<button type="button" class="pxy-lamp" id="pxy-lamp" aria-label="Apagar la luz" hidden><span aria-hidden="true"></span></button>' +
      '<div class="pxy-speech" id="pxy-speech" role="status"></div>' +
      '<div class="pxy-actions" id="pxy-actions"></div>' +
      '<nav class="pxy-needs" aria-label="Necesidades de tu mascota">' +
        '<button type="button" class="pxy-need pxy-shop" data-panel="market" aria-label="Mercado"><img data-art="boton.tienda" alt=""><span class="pxy-need-label" aria-hidden="true">Mercado</span></button>' +
        '<button type="button" class="pxy-need" data-room="living" data-need="love" aria-label="Felicidad"><span class="pxy-need-v" id="pxy-love-v">0%</span><img data-art="boton.feliz" alt=""><span class="pxy-need-label" aria-hidden="true">Felicidad</span></button>' +
        '<button type="button" class="pxy-need" data-room="kitchen" data-need="hunger" aria-label="Comida"><span class="pxy-need-v" id="pxy-hunger-v">0%</span><img data-art="boton.comida" alt=""><span class="pxy-need-label" aria-hidden="true">Comida</span></button>' +
        '<button type="button" class="pxy-need" data-room="bathroom" data-need="hygiene" aria-label="Baño"><span class="pxy-need-v" id="pxy-hygiene-v">0%</span><img data-art="boton.bano" alt=""><span class="pxy-need-label" aria-hidden="true">Baño</span></button>' +
        '<button type="button" class="pxy-need" data-room="bedroom" data-need="energy" aria-label="Energía"><span class="pxy-need-v" id="pxy-energy-v">0%</span><img data-art="boton.dormir" alt=""><span class="pxy-need-label" aria-hidden="true">Energía</span></button>' +
      '</nav>' +
      // Paneles superpuestos
      '<section class="pxy-panel" id="pxy-panel-market" hidden aria-label="Mercado"><header><h3>Mercado</h3><div class="pxy-market-balance"><img data-art="boton.moneda" alt=""><span id="pxy-market-coins">0</span></div><button type="button" class="pxy-close" aria-label="Cerrar">✕</button></header><div class="pxy-ward-tabs" id="pxy-market-categories"></div><div class="pxy-shelf" id="pxy-market-list"></div><p class="pxy-panel-note">Lo que compras aparece en la mesa de la cocina.</p></section>' +
      '<section class="pxy-panel" id="pxy-panel-wardrobe" hidden aria-label="Armario"><header><h3>Armario</h3><button type="button" class="pxy-close" aria-label="Cerrar">✕</button></header><div class="pxy-ward-tabs" role="tablist"><button type="button" data-slot="head" class="active">Gorros</button><button type="button" data-slot="eyes">Gafas</button><button type="button" data-slot="neck">Accesorios</button><button type="button" data-slot="design">Ropa</button><button type="button" data-slot="decor">Decorar</button></div><div class="pxy-shelf" id="pxy-ward-list"></div><h4>Desbloquear</h4><div class="pxy-shop" id="pxy-shop-list"></div></section>' +
      '<section class="pxy-panel" id="pxy-panel-games" hidden aria-label="Minijuegos"><header><h3>Minijuegos</h3><label class="pxy-diff">Dificultad <select id="pxy-difficulty"><option value="normal">Normal</option><option value="hard">Difícil</option><option value="expert">Experto</option></select></label><button type="button" class="pxy-close" aria-label="Cerrar">✕</button></header><div class="pxy-games" id="pxy-games-list"></div></section>' +
      '<section class="pxy-panel" id="pxy-panel-daily" hidden aria-label="Misión diaria"><header><h3>Misión diaria</h3><button type="button" class="pxy-close" aria-label="Cerrar">✕</button></header><p id="pxy-daily-text">Haz puntos en 3 minijuegos para ganar 30 monedas.</p><progress id="pxy-daily-progress" max="3" value="0"></progress><strong id="pxy-daily-count">0/3</strong></section>' +
      '<section class="pxy-panel pxy-panel-wide" id="pxy-panel-path" hidden aria-label="Camino de niveles"><header><h3>Camino de niveles</h3><button type="button" class="pxy-close" aria-label="Cerrar">✕</button></header><p class="pxy-panel-note" id="pxy-path-xp">0 XP</p><ol class="pxy-path" id="pxy-path-list"></ol></section>' +
      '<section class="pxy-panel" id="pxy-records-panel" hidden aria-label="Récords de amigos"><header><h3>Récords de amigos</h3><button type="button" class="pxy-close" aria-label="Cerrar">✕</button></header><div class="pxy-records-tools"><select id="pxy-record-game" aria-label="Minijuego"></select><button type="button" id="pxy-refresh-records">Actualizar</button></div><div class="pxy-records-list" id="pxy-records-list" aria-live="polite">Abre la clasificación para consultar los récords.</div></section>' +
      '<section class="pxy-panel pxy-name-panel" id="pxy-panel-name" hidden aria-label="Adopta una mascota"><h3>Adopta una mascota</h3>' +
        '<div class="pxy-species" role="group" aria-label="Elige tu mascota"><button type="button" data-species="panda" aria-pressed="false"><span aria-hidden="true">🐼</span>Pexy</button><button type="button" data-species="dog" aria-pressed="false"><span aria-hidden="true">🐶</span>Perro</button><button type="button" data-species="cat" aria-pressed="false"><span aria-hidden="true">🐱</span>Gato</button></div>' +
        '<input id="pxy-name-input" maxlength="16" autocomplete="off" spellcheck="false" placeholder="Nombre de tu mascota" aria-label="Nombre de tu mascota"><small>No uses tu nombre real</small><button type="button" class="pxy-primary" id="pxy-name-ok" disabled>Aceptar</button></section>' +
    '</div>';

  const novabar = document.getElementById('novabar');
  if (novabar && novabar.parentNode === main) main.insertBefore(page, novabar);
  else main.append(page);

  const navBtn = document.createElement('button');
  navBtn.type = 'button';
  navBtn.className = 'tab-btn pxy-nav';
  navBtn.dataset.tab = 'pexy-house';
  // Huella con trazo, igual que el resto de iconos del menú.
  navBtn.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="16" rx="4.6" ry="3.8"/><circle cx="6" cy="10.5" r="1.9"/><circle cx="9.5" cy="6.2" r="1.9"/><circle cx="14.5" cy="6.2" r="1.9"/><circle cx="18" cy="10.5" r="1.9"/></svg><span class="nav-label">Mascotas</span>';
  // Mascotas va en «Tu perfil», justo después de Skins.
  const skinsBtn = nav.querySelector('.tab-btn[data-tab="skins"]');
  if (skinsBtn) skinsBtn.after(navBtn);
  else nav.append(navBtn);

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
    const species = pendingSpecies || state.species || 'dog';
    $('pxy-pet').dataset.pose = p;
    $('pxy-pet').dataset.species = species;
    if (p3d) {
      const setting = $('pxy-scene').classList.contains('pxy-in-wardrobe') ? 'wardrobe' : room;
      p3d.set({ pose: p, design: state.design, wear: state.wear, energy: state.energy, room: setting, species });
      const i = p3d.info(); // lo que de verdad lleva puesto el muñeco
      $('pxy-pet').dataset.species = i.species;
      $('pxy-pet').dataset.design = i.design;
      $('pxy-pet').dataset.wear = [i.wear.head, i.wear.eyes, i.wear.neck].join(',');
      return;
    }
    const img = $('pxy-panda-img');
    const drawn = !species || species === 'panda'; // Pexy tiene su dibujo; perro y gato usan emoji
    img.hidden = !drawn;
    const fallback = $('pxy-pet-fallback');
    fallback.hidden = drawn;
    fallback.textContent = species === 'dog' ? '🐶' : species === 'cat' ? '🐱' : '';
    const src = ART.panda[p] || ART.panda.sonriendo;
    if (img.getAttribute('src') !== src) img.src = src;
    img.dataset.design = state.design;
    const hideAcc = !drawn || p === 'espaldas' || p === 'durmiendo' || p === 'banandose';
    for (const slot of ['head', 'eyes', 'neck']) {
      const el = $('pxy-acc-' + slot), id = state.wear[slot], a = ACCESSORIES.find((x) => x.id === id);
      el.hidden = !a || hideAcc;
      if (a) { el.src = ART.accesorio(a.art); el.dataset.acc = a.id; }
    }
  }
  function react(p, ms, motion) {
    mood = p; moodEnd = Date.now() + (ms || 1800);
    drawPanda();
    const btn = $('pxy-pet');
    if (p3d) {
      if (!reduced() && motion) p3d.play(motion);
      else if (!reduced() && (p === 'feliz' || p === 'saludando')) p3d.play('hop');
    }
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
  const ANGRY = ['¡Oye! ¡Ya basta!', '¡Grrr! ¡Déjame en paz un ratito!', '¡Hmpf! Ahora no te hablo.'];
  const JOKES = [
    '¿Qué le dijo un creeper a otro? ¡Qué explosivo te ves hoy!',
    '¿Por qué el esqueleto no fue a la fiesta? ¡Porque no tenía cuerpo para bailar!',
    '¿Sabes qué come un enderman? ¡Bloques de pizza!',
    'Me comí un bloque de tierra. Mentira… ¿o no?',
    '¿Qué hace una vaca en Minecraft? ¡Mu-ltiplica la leche!'
  ];
  const DIZZY = ['¡Wiii! Todo da vueltas…', '¡Otra vez! ¡Eso fue genial!', 'Uf… veo estrellitas.'];
  const HURT = ['¡Auch! ¡Con cuidado!', '¡Oye, no soy una pelota!'];

  // ---------- Acciones ----------
  // Si lo tocan muchas veces seguidas se enoja un ratito.
  let pokes = [];
  function annoyed() {
    const now = Date.now();
    pokes = pokes.filter((t) => now - t < 4000);
    pokes.push(now);
    if (pokes.length < 5) return false;
    pokes = [];
    state.love = clamp(state.love - 3);
    react('enojado', 2400, 'angry');
    say(ANGRY[Math.floor(Math.random() * ANGRY.length)]);
    save();
    return true;
  }
  function petPanda(zone, stroke = false) {
    if (sleeping) { say('Zzz… está durmiendo.'); return; }
    if (!stroke && annoyed()) return;
    state.love = clamp(state.love + 6);
    state.xp += 2;
    if (stroke) {
      react('feliz', 2100, 'giggle');
      say('¡Me encantan los mimos!');
    } else if (zone === 'cabeza') {
      react('saludando', 1800, 'wobble');
      say('¡Hola! ¿Jugamos?');
    } else if (zone === 'pies') {
      react('feliz', 1800, 'hop');
      say('¡Otra vez, otra vez!');
    } else {
      react('feliz', 1800, 'giggle');
      say(PETS[Math.floor(Math.random() * PETS.length)]);
    }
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
  // Cancela lo pendiente del baño (enjuague, váter y efectos) al salir o al empezar otra acción que lo reemplace.
  function stopBath() {
    clearTimeout(shower.t);
    clearTimeout(toilet.t);
    for (const cls of ['pxy-showering', 'pxy-soaping', 'pxy-flushing']) clearTimeout(bathFx[cls]);
    $('pxy-bubbles').classList.remove('pxy-rinse');
    $('pxy-scene').classList.remove('pxy-on-toilet', 'pxy-showering', 'pxy-soaping', 'pxy-flushing');
  }
  function soap() {
    if (state.hygiene > 97 && bubbles === 0) return say('¡Estoy limpísimo!');
    if ($('pxy-bubbles').classList.contains('pxy-rinse')) stopBath(); // jabón nuevo durante el enjuague: no se borra
    bubbles = Math.min(12, bubbles + 4);
    state.hygiene = clamp(state.hygiene + 14);
    state.xp += 2;
    spawnBubbles();
    bathFx('pxy-soaping', 1400);
    react('banandose', 1800, 'giggle');
    say('¡Cuántas burbujas!');
    save();
  }
  function shower() {
    if (!bubbles) return say('Primero un poco de jabón.');
    bubbles = 0;
    state.hygiene = clamp(state.hygiene + 10);
    state.love = clamp(state.love + 3);
    state.xp += 3;
    // El agua cae unos segundos y se lleva la espuma; después se sacude contento.
    bathFx('pxy-showering', 2400);
    $('pxy-bubbles').classList.add('pxy-rinse');
    react('banandose', 2400);
    say('¡Splash! ¡Qué baño tan refrescante!');
    clearTimeout(shower.t);
    shower.t = setTimeout(() => {
      $('pxy-bubbles').classList.remove('pxy-rinse');
      if (!bubbles) $('pxy-bubbles').replaceChildren(); // si mientras tanto hubo jabón nuevo, sus burbujas se quedan
      if (room === 'bathroom') react('feliz', 1600, 'giggle');
    }, reduced() ? 300 : 2400);
    save();
  }
  // Váter: va hasta él, se sienta un momento, tira de la cadena y vuelve.
  function toilet() {
    if ($('pxy-scene').classList.contains('pxy-on-toilet')) return;
    state.hygiene = clamp(state.hygiene + 6);
    state.xp += 1;
    const scene = $('pxy-scene');
    scene.classList.add('pxy-on-toilet');
    react('sentado', 2600);
    say('Un momento, por favor…');
    clearTimeout(toilet.t);
    toilet.t = setTimeout(() => {
      scene.classList.remove('pxy-on-toilet');
      if (room !== 'bathroom') return;
      bathFx('pxy-flushing', 1200);
      react('feliz', 1600, 'hop');
      say('¡Listo! ¡Qué alivio!');
    }, reduced() ? 900 : 2600);
    save();
  }
  // Activa un efecto del baño (clase en el escenario) durante un tiempo.
  function bathFx(cls, ms) {
    const scene = $('pxy-scene');
    scene.classList.remove(cls);
    void scene.offsetWidth;
    scene.classList.add(cls);
    clearTimeout(bathFx[cls]);
    bathFx[cls] = setTimeout(() => scene.classList.remove(cls), ms);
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
    $('pxy-lamp').setAttribute('aria-label', off ? 'Encender la luz' : 'Apagar la luz');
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
    const changed = room !== id;
    if (id !== 'bedroom' && sleeping) setLights(false);
    if (id !== 'bathroom' && bubbles) { bubbles = 0; $('pxy-bubbles').replaceChildren(); }
    if (id !== 'bathroom') stopBath();
    if (changed) {
      mood = '';
      $('pxy-speech').classList.remove('show');
    }
    room = id;
    const scene = $('pxy-scene');
    scene.dataset.room = id;
    const background = $('pxy-bg');
    background.style.backgroundImage = 'url("' + ART.habitacion[ROOMS[id].bg] + '")';
    if (changed && !reduced()) {
      background.getAnimations().forEach((animation) => animation.cancel());
      background.animate([{ opacity: 0.65, scale: '1.025' }, { opacity: 1, scale: '1' }], { duration: 240, easing: 'ease-out' });
    }
    $('pxy-room-name').textContent = ROOMS[id].name;
    page.querySelectorAll('.pxy-need[data-room], .pxy-round[data-room]').forEach((b) => {
      const active = b.dataset.room === id;
      b.classList.toggle('active', active);
      if (active) b.setAttribute('aria-current', 'location');
      else b.removeAttribute('aria-current');
    });
    $('pxy-table').hidden = id !== 'kitchen';
    $('pxy-lamp').hidden = id !== 'bedroom';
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
    i.setAttribute('aria-hidden', 'true');
    b.append(i, t);
    b.addEventListener('click', fn);
    return b;
  }
  function renderActions() {
    const box = $('pxy-actions');
    const hadFocus = box.contains(document.activeElement);
    box.replaceChildren();
    if (room === 'living') box.append(actionButton('Jugar', '⚽', play), actionButton('Saludar', '👋', () => { react('saludando'); say('¡Hola! ¿Qué hacemos hoy?'); }));
    if (room === 'kitchen') box.append(actionButton('Mercado', '🛒', () => openPanel('market')));
    if (room === 'bathroom') box.append(actionButton('Jabón', '🧼', soap), actionButton('Ducha', '🚿', shower), actionButton('Váter', '🚽', toilet));
    if (room === 'games') box.append(actionButton('Minijuegos', '🎮', () => openPanel('games')));
    if (hadFocus) box.firstElementChild?.focus();
  }

  // Mesa: tres platos con lo que hay en la despensa. Se arrastra la comida al panda (o Enter/espacio).
  let tableStart = 0;
  function pantryList() { return FOODS.filter((f) => state.pantry[f.id] > 0); }
  function renderTable() {
    const box = $('pxy-table');
    const focused = document.activeElement;
    const hadFocus = box.contains(focused);
    const oldFirst = box.firstElementChild;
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
    if (hadFocus) {
      const matching = focused.dataset.food
        ? [...box.querySelectorAll('.pxy-food')].find((button) => button.dataset.food === focused.dataset.food)
        : focused === oldFirst ? prev : next;
      const fallback = box.querySelector('.pxy-food') || $('pxy-actions').firstElementChild;
      (matching && !matching.disabled ? matching : fallback)?.focus();
    }
  }
  function startDrag(e, btn, f) {
    if (!e.isPrimary || e.button !== 0) return;
    const ghost = btn.querySelector('img').cloneNode();
    ghost.className = 'pxy-ghost';
    let moved = false;
    const sx = e.clientX, sy = e.clientY;
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
      if (!moved) { moved = true; document.body.append(ghost); btn.classList.add('dragging'); }
      ghost.style.left = ev.clientX + 'px';
      ghost.style.top = ev.clientY + 'px';
      $('pxy-pet').classList.toggle('pxy-target', overPanda(ev));
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      ghost.remove();
      btn.classList.remove('dragging');
      $('pxy-pet').classList.remove('pxy-target');
    };
    const up = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      cleanup();
      if (moved && room === 'kitchen') {
        btn.dataset.dragged = '1';
        if (overPanda(ev)) feed(f.id);
        else say('¡Tráeme la comida a la boca!');
        setTimeout(() => { delete btn.dataset.dragged; }, 0);
      }
    };
    const cancel = (ev) => { if (ev.pointerId === e.pointerId) cleanup(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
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
  let panelTrigger = null;
  function openPanel(name) {
    const focused = document.activeElement;
    const trigger = page.contains(focused) && !focused.closest('.pxy-panel') ? focused : null;
    closePanels(false);
    page.querySelectorAll('.pxy-panel').forEach((p) => { p.hidden = true; });
    const el = name === 'records' ? $('pxy-records-panel') : $('pxy-panel-' + name);
    if (!el) return;
    panelTrigger = trigger || panelTrigger;
    el.hidden = false;
    if (name === 'market') renderMarket();
    if (name === 'wardrobe') { renderWardrobe(); $('pxy-bg').style.backgroundImage = 'url("' + ART.habitacion.wardrobe + '")'; $('pxy-scene').classList.add('pxy-in-wardrobe'); $('pxy-room-name').textContent = 'Armario'; drawPanda(); }
    if (name === 'games') renderGames();
    if (name === 'path') renderPath();
    if (name === 'records') loadFriendRecords();
    const focus = el.querySelector('input, .pxy-close') || el.querySelector('button');
    if (focus) focus.focus();
  }
  function closePanels(restoreFocus = true) {
    if (!$('pxy-panel-name').hidden) return;
    page.querySelectorAll('.pxy-panel').forEach((p) => { p.hidden = true; });
    if ($('pxy-scene').classList.contains('pxy-in-wardrobe')) {
      $('pxy-scene').classList.remove('pxy-in-wardrobe');
      $('pxy-bg').style.backgroundImage = 'url("' + ART.habitacion[ROOMS[room].bg] + '")';
      $('pxy-room-name').textContent = ROOMS[room].name;
      drawPanda();
    }
    if (restoreFocus) {
      if (panelTrigger?.isConnected) panelTrigger.focus();
      panelTrigger = null;
    }
  }

  CATEGORIES.forEach((category, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = category.label;
    button.addEventListener('click', () => {
      marketCat = index;
      renderMarket();
    });
    $('pxy-market-categories').append(button);
  });

  function renderMarket() {
    const cat = CATEGORIES[marketCat];
    for (const [index, button] of [...$('pxy-market-categories').children].entries()) {
      button.classList.toggle('active', index === marketCat);
      button.setAttribute('aria-pressed', String(index === marketCat));
    }
    $('pxy-market-coins').textContent = String(state.coins);
    $('pxy-panel-market').dataset.cat = cat.id;
    const box = $('pxy-market-list');
    const focusedFood = box.contains(document.activeElement) ? document.activeElement.dataset.food : '';
    box.replaceChildren();
    FOODS.filter((f) => f.cat === cat.id).forEach((f) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pxy-item';
      b.dataset.food = f.id;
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
    if (focusedFood) {
      const replacement = box.querySelector(`[data-food="${focusedFood}"]:enabled`) || box.querySelector('button:enabled');
      (replacement || $('pxy-market-categories').children[marketCat]).focus();
    }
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
  const speciesButtons = page.querySelectorAll('.pxy-species [data-species]');
  let pendingSpecies = '';
  function lockAdoption(active) {
    for (const child of $('pxy-scene').children) {
      if (child.id !== 'pxy-panel-name') child.inert = active;
    }
  }
  function chooseSpecies(species) {
    pendingSpecies = species;
    $('pxy-name-ok').disabled = !species || !cleanName($('pxy-name-input').value);
    speciesButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.species === species)));
    if (species) react('saludando', 1800);
    else drawPanda();
  }
  function askName() {
    openPanel('name');
    lockAdoption(true);
    const input = $('pxy-name-input');
    input.value = state.name;
    chooseSpecies('');
    speciesButtons[0].focus();
  }
  function acceptName() {
    const n = cleanName($('pxy-name-input').value);
    if (!n || !pendingSpecies) return;
    state.species = pendingSpecies;
    pendingSpecies = '';
    state.name = n;
    state.named = true;
    $('pxy-panel-name').hidden = true;
    lockAdoption(false);
    $('pxy-pet').focus();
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
    $('pxy-name').parentElement.hidden = !state.named;
    for (const k of ['love', 'hunger', 'hygiene', 'energy']) {
      const v = Math.round(state[k]);
      const value = $('pxy-' + k + '-v');
      const btn = value.parentElement;
      const previous = Number.parseInt(value.textContent, 10);
      if (previous > 0 && v > previous && !reduced()) {
        value.getAnimations().forEach((animation) => animation.cancel());
        value.animate([{ scale: '1.25', opacity: 0.75 }, { scale: '1', opacity: 1 }], { duration: 280, easing: 'ease-out' });
      }
      value.textContent = v + '%';
      btn.setAttribute('aria-describedby', value.id);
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
  const pandaButton = $('pxy-pet');
  function withinPandaButton(e, bounds = pandaButton.getBoundingClientRect()) {
    return e.clientX >= bounds.left && e.clientX <= bounds.right
      && e.clientY >= bounds.top && e.clientY <= bounds.bottom;
  }
  function petZone(e) {
    if (p3d) return p3d.hit(e.clientX, e.clientY);
    return withinPandaButton(e) ? 'panda' : null;
  }
  // Gestos: tocar = caricia o cosquillas; arrastrar dentro = mimos; mantener pulsado o sacarlo del sitio = agarrarlo y lanzarlo.
  const GRAB_MS = 280;
  let petGesture = null, flight = null, grabTimer = 0;
  const scene = $('pxy-scene');
  function setOffset(x, y, rot) {
    pandaButton.style.setProperty('--tx', x.toFixed(1) + 'px');
    pandaButton.style.setProperty('--ty', y.toFixed(1) + 'px');
    pandaButton.style.setProperty('--rot', rot.toFixed(1) + 'deg');
  }
  // Límites del vuelo (en px respecto a su sitio de descanso) para no salirse del cuarto.
  function flightBox() {
    const st = scene.getBoundingClientRect(), r = pandaButton.getBoundingClientRect();
    const x = flight ? flight.x : 0, y = flight ? flight.y : 0;
    const restL = r.left - x, restT = r.top - y;
    return { minX: st.left - restL - r.width * 0.25, maxX: st.right - restL - r.width * 0.75, minY: st.top - restT, maxY: 0 };
  }
  function startGrab() {
    if (!petGesture || petGesture.grab || sleeping || !canThrow()) return;
    clearTimeout(grabTimer);
    petGesture.grab = true;
    cancelAnimationFrame(flight?.raf || 0);
    flight = { x: flight?.x || 0, y: flight?.y || 0, vx: 0, vy: 0, raf: 0, hits: 0, last: performance.now() };
    petGesture.ox = petGesture.x - flight.x;
    petGesture.oy = petGesture.y - flight.y;
    pandaButton.classList.add('pxy-thrown', 'pxy-grabbed');
    mood = 'volando'; moodEnd = Date.now() + 60000;
    if (p3d) p3d.set({ flying: true });
    drawPanda();
    say('¡Eh! ¿A dónde me llevas?');
  }
  function canThrow() {
    return !reduced() && !page.querySelector('.pxy-panel:not([hidden])') && !scene.classList.contains('pxy-in-wardrobe') && !scene.classList.contains('pxy-on-toilet');
  }
  function land() {
    cancelAnimationFrame(flight.raf);
    pandaButton.classList.remove('pxy-grabbed');
    if (p3d) p3d.set({ flying: false });
    const hard = flight.hits >= 2;
    // Vuelve caminando a su sitio.
    const from = { x: flight.x, y: flight.y }, t0 = performance.now();
    const back = (now) => {
      const k = Math.min(1, (now - t0) / 650), e = 1 - (1 - k) * (1 - k);
      flight.x = from.x * (1 - e); flight.y = from.y * (1 - e);
      setOffset(flight.x, flight.y, 0);
      if (k < 1) { flight.raf = requestAnimationFrame(back); return; }
      flight = null;
      pandaButton.classList.remove('pxy-thrown');
      setOffset(0, 0, 0);
    };
    flight.raf = requestAnimationFrame(back);
    state.xp += 2;
    if (hard) {
      state.love = clamp(state.love - 2);
      react('enojado', 2000, 'angry');
      say(HURT[Math.floor(Math.random() * HURT.length)]);
    } else {
      state.love = clamp(state.love + 3);
      react('mareado', 2000, 'wobble');
      say(DIZZY[Math.floor(Math.random() * DIZZY.length)]);
    }
    save();
  }
  function fly(now) {
    const dt = Math.min(0.033, (now - flight.last) / 1000);
    flight.last = now;
    const box = flightBox();
    flight.vy += 2600 * dt; // gravedad
    flight.x += flight.vx * dt;
    flight.y += flight.vy * dt;
    const bump = () => { flight.hits++; };
    if (flight.x < box.minX) { flight.x = box.minX; flight.vx = Math.abs(flight.vx) * 0.55; bump(); }
    if (flight.x > box.maxX) { flight.x = box.maxX; flight.vx = -Math.abs(flight.vx) * 0.55; bump(); }
    if (flight.y < box.minY) { flight.y = box.minY; flight.vy = Math.abs(flight.vy) * 0.4; bump(); }
    if (flight.y > box.maxY) {
      flight.y = box.maxY;
      if (Math.abs(flight.vy) > 260) { flight.vy = -flight.vy * 0.42; if (Math.abs(flight.vy) > 500) bump(); }
      else flight.vy = 0;
      flight.vx *= 0.8;
    }
    const rot = Math.max(-40, Math.min(40, flight.vx * 0.03));
    setOffset(flight.x, flight.y, flight.y >= box.maxY ? 0 : rot);
    if (flight.y >= box.maxY && flight.vy === 0 && Math.abs(flight.vx) < 30) { land(); return; }
    flight.raf = requestAnimationFrame(fly);
  }
  pandaButton.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || flight) return;
    const zone = petZone(e);
    if (!zone) return;
    petGesture = { id: e.pointerId, zone, x: e.clientX, y: e.clientY, stroke: false, grab: false, samples: [] };
    pandaButton.setPointerCapture(e.pointerId);
    clearTimeout(grabTimer);
    grabTimer = setTimeout(() => { if (petGesture && !petGesture.stroke) startGrab(); }, GRAB_MS);
  });
  pandaButton.addEventListener('pointermove', (e) => {
    if (petGesture?.id !== e.pointerId) return;
    if (petGesture.grab) {
      const box = flightBox();
      flight.x = Math.max(box.minX, Math.min(box.maxX, e.clientX - petGesture.ox));
      flight.y = Math.max(box.minY, Math.min(box.maxY, e.clientY - petGesture.oy));
      petGesture.samples.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      if (petGesture.samples.length > 6) petGesture.samples.shift();
      setOffset(flight.x, flight.y, 0);
      return;
    }
    const bounds = pandaButton.getBoundingClientRect();
    if (!withinPandaButton(e, bounds)) { startGrab(); return; }
    if (petGesture.stroke) return;
    const moved = Math.hypot(e.clientX - petGesture.x, e.clientY - petGesture.y);
    if (moved >= bounds.width * 0.07) { petGesture.stroke = true; clearTimeout(grabTimer); }
  });
  pandaButton.addEventListener('pointerup', (e) => {
    if (petGesture?.id !== e.pointerId) return;
    clearTimeout(grabTimer);
    const g = petGesture;
    petGesture = null;
    if (g.grab) {
      // Velocidad del lanzamiento: lo que se movió el puntero en el último instante.
      const a = g.samples[0], z = g.samples[g.samples.length - 1];
      const dt = a && z ? Math.max(16, z.t - a.t) / 1000 : 1;
      flight.vx = a && z ? Math.max(-3000, Math.min(3000, (z.x - a.x) / dt)) : 0;
      flight.vy = a && z ? Math.max(-3000, Math.min(3000, (z.y - a.y) / dt)) : 0;
      flight.last = performance.now();
      pandaButton.classList.remove('pxy-grabbed');
      if (Math.hypot(flight.vx, flight.vy) > 500) say('¡Wiiiii!');
      flight.raf = requestAnimationFrame(fly);
      return;
    }
    if (g.stroke || petZone(e)) petPanda(g.zone, g.stroke);
  });
  pandaButton.addEventListener('lostpointercapture', (e) => {
    if (petGesture?.id !== e.pointerId) return;
    clearTimeout(grabTimer);
    const g = petGesture;
    petGesture = null;
    if (g.grab && flight) { flight.vx = 0; flight.vy = 0; flight.last = performance.now(); flight.raf = requestAnimationFrame(fly); }
  });

  // Bromas: de vez en cuando cuenta un chiste o te asusta («¡Bu!»).
  function prank() {
    if (!page.isConnected || page.offsetParent === null || document.hidden) return;
    if (sleeping || flight || petGesture || Date.now() < moodEnd || page.querySelector('.pxy-panel:not([hidden])')) return;
    if (Math.random() < 0.6) {
      react('feliz', 2600, 'giggle');
      say(JOKES[Math.floor(Math.random() * JOKES.length)]);
      return;
    }
    react('espaldas', 1600);
    say('…');
    setTimeout(() => {
      if (sleeping || flight || mood !== 'espaldas') return;
      react('saludando', 1800, 'hop');
      say('¡Bu! ¡Te asusté! Jajaja');
    }, 1600);
  }
  (function schedulePrank() { setTimeout(() => { prank(); schedulePrank(); }, 45000 + Math.random() * 45000); }());
  pandaButton.addEventListener('click', (e) => {
    if (e.detail === 0) petPanda();
  });
  $('pxy-open-path').addEventListener('click', () => openPanel('path'));
  $('pxy-lamp').addEventListener('click', () => setLights(!sleeping));
  $('pxy-open-records').addEventListener('click', () => openPanel('records'));
  $('pxy-refresh-records').addEventListener('click', loadFriendRecords);
  $('pxy-record-game').addEventListener('change', renderFriendRecords);
  $('pxy-difficulty').addEventListener('change', (e) => { state.difficulty = e.target.value; save(); });
  $('pxy-name-ok').addEventListener('click', acceptName);
  speciesButtons.forEach((button) => {
    button.addEventListener('click', () => chooseSpecies(button.dataset.species));
  });
  $('pxy-name-input').addEventListener('input', () => {
    $('pxy-name-ok').disabled = !pendingSpecies || !cleanName($('pxy-name-input').value);
  });
  $('pxy-name-input').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    acceptName();
  });
  if (window.api && typeof window.api.onFriendsEvent === 'function') {
    window.api.onFriendsEvent((evt) => { if (evt && evt.t === 'petrecord' && !$('pxy-records-panel').hidden) loadFriendRecords(); });
  }

  navBtn.addEventListener('click', () => {
    document.querySelectorAll('.page').forEach((p) => p.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    page.classList.add('active');
    navBtn.classList.add('active');
    $('top-title').textContent = 'Mascotas';
    $('top-sub').textContent = 'La casa interactiva de tu mascota';
    if (!state.named || !state.species) askName();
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
