// Cuartos de la casa de mascotas en estilo Minecraft: se construyen con bloques en three.js y se fotografían
// para usarlos como fondos (renderer/images/pexy/*.jpg). No se carga en el launcher: lo usa tools/pexy-3d/cuartos.js.
// Las texturas son propias, generadas aquí píxel a píxel (16×16 por bloque).
import * as THREE from 'three';

// ---------- texturas ----------
let seed = 7;
const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
const C = (h) => new THREE.Color(h);
function shadeHex(h, f) { const c = C(h); c.r = Math.min(1, c.r * f); c.g = Math.min(1, c.g * f); c.b = Math.min(1, c.b * f); return '#' + c.getHexString(); }
const cache = new Map();
function tex(key, draw, size = 16) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  seed = [...key].reduce((a, ch) => a + ch.charCodeAt(0) * 31, 11) % 233280;
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}
const px = (g, c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
function noise(g, n, base, amt = 0.08) { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) px(g, shadeHex(base, 1 + (rnd() - 0.5) * 2 * amt), x, y); }

const T = {
  plain: (h, amt = 0.06) => tex('plain' + h + amt, (g, n) => noise(g, n, h, amt)),
  planks: (h) => tex('planks' + h, (g, n) => {
    noise(g, n, h, 0.06);
    for (let r = 0; r < 4; r++) {
      px(g, shadeHex(h, 0.68), 0, r * 4 + 3, n, 1);
      const cut = (r % 2 ? 4 : 11);
      px(g, shadeHex(h, 0.72), cut, r * 4, 1, 3);
      for (let k = 0; k < 2; k++) px(g, shadeHex(h, 0.85), Math.floor(rnd() * 14), r * 4 + 1, 2, 1);
    }
  }),
  bricks: (h, mortar = '#d9d2c5') => tex('bricks' + h + mortar, (g, n) => {
    noise(g, n, mortar, 0.04);
    for (let r = 0; r < 4; r++) for (let b = -1; b < 3; b++) {
      const x0 = b * 8 + (r % 2 ? 4 : 0);
      for (let y = r * 4; y < r * 4 + 3; y++) for (let x = x0; x < x0 + 7; x++) if (x >= 0 && x < n) px(g, shadeHex(h, 1 + (rnd() - 0.5) * 0.16), x, y);
    }
  }),
  tiles: (h, line) => tex('tiles' + h + line, (g, n) => {
    noise(g, n, h, 0.03);
    px(g, line, 0, 0, n, 1); px(g, line, 0, 8, n, 1); px(g, line, 0, 0, 1, n); px(g, line, 8, 0, 1, n);
    px(g, shadeHex(h, 1.08), 2, 2, 2, 1); px(g, shadeHex(h, 1.08), 10, 10, 2, 1);
  }),
  checker: (a, b) => tex('checker' + a + b, (g, n) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) px(g, shadeHex(((x >> 3) + (y >> 3)) % 2 ? a : b, 1 + (rnd() - 0.5) * 0.05), x, y);
  }),
  wool: (h) => tex('wool' + h, (g, n) => { noise(g, n, h, 0.07); for (let i = 0; i < 18; i++) px(g, shadeHex(h, 0.9), Math.floor(rnd() * n), Math.floor(rnd() * n), 2, 1); }),
  leaves: () => tex('leaves', (g, n) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = rnd(); px(g, r < 0.12 ? '#2f6b26' : r < 0.6 ? '#4f9a3a' : r < 0.9 ? '#64b046' : '#86c85a', x, y); } }),
  grass: () => tex('grass', (g, n) => { noise(g, n, '#6ab04a', 0.1); }),
  log: () => tex('log', (g, n) => { noise(g, n, '#6b4a2c', 0.06); for (let x = 1; x < n; x += 3) px(g, '#54381f', x, 0, 1, n); }),
  stone: () => tex('stone', (g, n) => { noise(g, n, '#8d8d8f', 0.1); for (let i = 0; i < 8; i++) px(g, '#6d6d70', Math.floor(rnd() * 14), Math.floor(rnd() * 15), 3, 1); }),
  smooth: (h = '#b9b7b3') => tex('smooth' + h, (g, n) => { noise(g, n, h, 0.03); px(g, shadeHex(h, 0.82), 0, 0, n, 1); px(g, shadeHex(h, 0.82), 0, n - 1, n, 1); }),
  quartz: () => tex('quartz', (g, n) => { noise(g, n, '#f0ece6', 0.025); px(g, '#d8d2ca', 0, n - 1, n, 1); px(g, '#d8d2ca', n - 1, 0, 1, n); }),
  glass: () => tex('glass', (g, n) => {
    g.clearRect(0, 0, n, n);
    px(g, '#dff3ff55', 1, 1, n - 2, n - 2);
    px(g, '#ffffff', 0, 0, n, 1); px(g, '#ffffff', 0, n - 1, n, 1); px(g, '#ffffff', 0, 0, 1, n); px(g, '#ffffff', n - 1, 0, 1, n);
    px(g, '#ffffffcc', 3, 3, 1, 3); px(g, '#ffffffcc', 4, 2, 2, 1); px(g, '#ffffffaa', 10, 9, 1, 2);
  }),
  books: () => tex('books', (g, n) => {
    noise(g, n, '#9c6f42', 0.05);
    for (const y0 of [1, 9]) {
      px(g, '#3a2614', 0, y0, n, 6);
      let x = 1;
      while (x < n - 1) { const w = 1 + Math.floor(rnd() * 2), h = 4 + Math.floor(rnd() * 2); px(g, ['#c0392b', '#2e86c1', '#27ae60', '#f1c40f', '#8e44ad', '#e67e22', '#ecf0f1'][Math.floor(rnd() * 7)], x, y0 + 6 - h, w, h); x += w + (rnd() < 0.2 ? 1 : 0); }
      px(g, '#7a5532', 0, y0 + 6, n, 1);
    }
  }),
  furnace: (on) => tex('furnace' + on, (g, n) => {
    noise(g, n, '#7d7d80', 0.1);
    px(g, '#3a3a3c', 3, 8, 10, 6);
    if (on) { px(g, '#ff9a2e', 4, 10, 8, 4); px(g, '#ffd36a', 5, 12, 6, 2); px(g, '#e8541c', 4, 9, 8, 1); }
    px(g, '#5c5c60', 3, 3, 10, 2);
  }),
  crafting: () => tex('crafting', (g, n) => {
    noise(g, n, '#a87a4a', 0.06); px(g, '#6b4a2c', 0, 0, n, 1); px(g, '#6b4a2c', 0, n - 1, n, 1);
    px(g, '#d8d8d8', 2, 3, 4, 1); px(g, '#7a5532', 4, 4, 1, 7); px(g, '#b0b0b0', 9, 3, 1, 5); px(g, '#7a5532', 10, 7, 1, 6); px(g, '#c0c0c0', 8, 2, 3, 2);
  }),
  fridge: () => tex('fridge', (g, n) => { noise(g, n, '#eef1f4', 0.025); px(g, '#c5ccd4', 0, 6, n, 1); px(g, '#9aa4ae', 12, 2, 1, 3); px(g, '#9aa4ae', 12, 9, 1, 4); }),
  lantern: () => tex('lantern', (g, n) => { g.clearRect(0, 0, n, n); px(g, '#3c3c48', 5, 2, 6, 12); px(g, '#ffd36a', 6, 4, 4, 8); px(g, '#fff2b0', 7, 6, 2, 4); px(g, '#3c3c48', 7, 0, 2, 2); }),
  water: () => tex('water', (g, n) => { noise(g, n, '#3d8ff0', 0.1); for (let i = 0; i < 6; i++) px(g, '#8cc6ff', Math.floor(rnd() * 13), Math.floor(rnd() * 15), 3, 1); }),
  screen: (h) => tex('screen' + h, (g, n) => {
    px(g, '#141826', 0, 0, n, n); px(g, h, 2, 2, n - 4, n - 6);
    px(g, '#ffffff', 5, 5, 2, 2); px(g, '#ffe14a', 9, 7, 2, 2); px(g, '#141826', 2, 11, n - 4, 1);
    px(g, '#e8344a', 4, 13, 2, 2); px(g, '#3cc8ff', 10, 13, 2, 2);
  }),
  painting: (a, b, c) => tex('painting' + a + b + c, (g, n) => {
    px(g, '#7a5532', 0, 0, n, n); px(g, a, 1, 1, n - 2, n - 2); px(g, b, 1, 9, n - 2, 6);
    px(g, c, 4, 4, 3, 3); px(g, '#ffffff', 10, 3, 2, 1); px(g, shadeHex(b, 0.8), 6, 8, 6, 2);
  }),
  sky: () => tex('sky', (g, n) => { for (let y = 0; y < n; y++) px(g, shadeHex('#8ccaff', 1.15 - y * 0.012), 0, y, n, 1); })
};

// ---------- escena ----------
const W = 1536, H = 1024;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.append(renderer.domElement);

const geo = new THREE.BoxGeometry(1, 1, 1);
const mats = new Map();
function M(t, opts = {}) {
  const k = t.uuid + JSON.stringify(opts);
  if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ map: t, ...opts }));
  return mats.get(k);
}
// Material con caras distintas: [lados, arriba, abajo, frente] (frente = +z, hacia la cámara).
function faces(side, top = side, bottom = side, front = side) { return [side, side, top, bottom, front, side]; }

function room(build) {
  const scene = new THREE.Scene();
  scene.background = C('#9fd4ff');
  const put = (x, y, z, mat, sx = 1, sy = 1, sz = 1) => {
    if (z > -10 && z < -9) z = -9; // lo que va colgado en la pared queda delante de ella
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x + sx / 2, y + sy / 2, z + sz / 2);
    scene.add(m);
    return m;
  };
  const fill = (x0, y0, z0, x1, y1, z1, mat) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) put(x, y, z, mat); };
  const light = (x, y, z, color = '#ffd590', power = 18, dist = 12) => { const l = new THREE.PointLight(color, power, dist, 1.6); l.position.set(x, y, z); scene.add(l); };
  const api = { scene, put, fill, light };
  scene.add(new THREE.HemisphereLight('#fff6e8', '#6a5a7a', 1.7));
  const sun = new THREE.DirectionalLight('#fff0d0', 1.2);
  sun.position.set(-6, 14, 10);
  scene.add(sun);
  build(api);
  const cam = new THREE.PerspectiveCamera(50, W / H, 0.1, 200);
  cam.position.set(0.5, 4.1, 7.6);
  cam.lookAt(0.5, 2.6, -9);
  renderer.render(scene, cam);
  const url = renderer.domElement.toDataURL('image/png');
  scene.traverse((o) => { if (o.isLight && o.dispose) o.dispose(); });
  return url;
}

// Cuarto base: suelo, pared del fondo con ventana, zócalo de madera y paredes laterales.
// x de -10 a 10, z de -9 (fondo) a 6, techo con vigas a y = 8.
function shell(a, { floor, wall, side = wall, trim, wainscot, win = [-2, 2, 3, 5], outside = true }) {
  const { fill, put } = a;
  fill(-11, -1, -10, 11, -1, 7, floor);
  for (let x = -11; x <= 11; x++) for (let y = 0; y <= 8; y++) {
    const inWin = win && x >= win[0] && x <= win[1] && y >= win[2] && y <= win[3];
    if (inWin) continue;
    put(x, y, -10, y === 0 && trim ? trim : y <= 1 && wainscot ? wainscot : wall);
  }
  if (wainscot) put(-11, 2, -9.15, M(T.planks('#6b4a2c')), 23, 0.15, 0.15);
  for (let z = -10; z <= 7; z++) for (let y = 0; y <= 8; y++) for (const x of [-11, 11]) put(x, y, z, y === 0 && trim ? trim : y <= 1 && wainscot ? wainscot : side);
  fill(-11, 9, -10, 11, 9, 7, M(T.planks('#8a5d36')));
  for (let x = -10; x <= 10; x += 5) put(x, 8, -9, M(T.log()), 1, 1, 17);
  if (win) {
    for (let x = win[0]; x <= win[1]; x++) for (let y = win[2]; y <= win[3]; y++) put(x, y, -10, M(T.glass(), { transparent: true }));
    for (let x = win[0] - 1; x <= win[1] + 1; x++) { put(x, win[2] - 1, -9.4, M(T.planks('#7a5532')), 1, 0.35, 0.6); }
    for (let y = win[2]; y <= win[3]; y++) { put(win[0] - 1, y, -9.8, M(T.planks('#7a5532')), 1, 1, 0.4); put(win[1] + 1, y, -9.8, M(T.planks('#7a5532')), 1, 1, 0.4); }
    if (outside) {
      fill(-24, -1, -26, 24, -1, -11, M(T.grass()));
      const tree = (tx, tz, h) => {
        for (let y = 0; y < h; y++) put(tx, y, tz, M(T.log()));
        for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) for (let y = h - 1; y <= h + 1; y++) if (Math.abs(x) + Math.abs(z) + Math.max(0, y - h) < 4) put(tx + x, y, tz + z, M(T.leaves()));
      };
      const mid = Math.round((win[0] + win[1]) / 2);
      tree(mid - 5, -17, 6); tree(mid + 5, -20, 8); tree(mid, -25, 10);
      for (let x = mid - 6; x <= mid + 6; x += 2) put(x, 0, -13, M(T.wool(x % 4 ? '#f0c64a' : '#ef6f8f')), 0.6, 0.6, 0.6);
    }
  }
}
function rug(a, x0, z0, w, d, c1, c2) {
  for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) {
    const edge = x === 0 || z === 0 || x === w - 1 || z === d - 1;
    const c = edge ? c2 : ((x + z) % 2 ? c1 : shadeHex(c1, 0.9));
    a.put(x0 + x, 0, z0 + z, M(T.wool(c)), 1, 0.07, 1);
  }
}
function plant(a, x, y, z, big = false) {
  a.put(x + 0.2, y, z + 0.2, M(T.plain('#b0562e')), 0.6, 0.55, 0.6);
  if (big) { a.put(x, y + 0.55, z, M(T.leaves()), 1, 1, 1); a.put(x + 0.15, y + 1.55, z + 0.15, M(T.leaves()), 0.7, 0.6, 0.7); }
  else a.put(x + 0.1, y + 0.55, z + 0.1, M(T.leaves()), 0.8, 0.75, 0.8);
}
function lantern(a, x, y, z) {
  a.put(x + 0.25, y, z + 0.25, M(T.lantern(), { emissive: C('#ffb84a'), emissiveIntensity: 0.9, transparent: true }), 0.5, 0.7, 0.5);
  a.put(x + 0.47, y + 0.7, z + 0.47, M(T.plain('#3c3c48')), 0.06, 8 - y - 0.7, 0.06);
  a.light(x + 0.5, y, z + 0.8);
}
function shelf(a, x0, x1, y, z, items) {
  a.put(x0, y, z, M(T.planks('#8a5d36')), x1 - x0 + 1, 0.25, 1);
  items.forEach((c, i) => { if (c) a.put(x0 + i + 0.15, y + 0.25, z + 0.2, M(T.wool(c)), 0.7, 0.7, 0.6); });
}
function painting(a, x, y, w, h, cols) { a.put(x, y, -9.1, M(T.painting(...cols)), w, h, 0.1); }
const books = (a, x, y0, y1, z) => { for (let y = y0; y <= y1; y++) a.put(x, y, z, faces(M(T.planks('#9c6f42')), M(T.planks('#9c6f42')), undefined, M(T.books()))); };

const ROOMS = {
  sala(a) {
    shell(a, { floor: M(T.planks('#b07a45')), wall: M(T.plain('#5cbcac', 0.06)), wainscot: M(T.planks('#9c6f42')), trim: M(T.planks('#6b4a2c')) });
    rug(a, -3, -4, 7, 6, '#ee95a4', '#c45a74');
    // Sofá de lana roja a la izquierda.
    const red = M(T.wool('#d0533e'));
    a.fill(-10, 0, -6, -6, 0, -3, red); a.put(-10, 1, -6, red, 5, 1, 1); a.put(-10, 1, -5, red, 1, 0.6, 3); a.put(-6, 1, -5, red, 1, 0.6, 3);
    a.put(-9, 1, -5, M(T.wool('#f2d6a0')), 1, 0.8, 0.5); a.put(-7.6, 1, -5, M(T.wool('#7fc6a4')), 1, 0.8, 0.5);
    books(a, -10, 0, 5, -9); books(a, -9, 0, 5, -9);
    painting(a, -7, 3, 3, 2, ['#8fd3ff', '#5fae3c', '#ffe14a']);
    // Mueble con plantas y lámparas a la derecha.
    a.fill(5, 0, -9, 9, 1, -9, M(T.planks('#9c6f42')));
    a.put(6, 2, -9, M(T.crafting())); a.put(8, 2, -8.8, M(T.plain('#3a2614')), 1, 0.8, 0.8);
    plant(a, 9, 2, -9); plant(a, 10, 0, -6, true); plant(a, -10, 0, -1, true);
    a.put(-5, 0, -1, M(T.planks('#9c6f42')), 1, 1, 1); plant(a, -5, 1, -1);
    shelf(a, 5, 9, 5, -9, ['#e8c35a', null, '#6fb0e8', '#e98a9a', '#f2efe6']);
    lantern(a, -3, 6, -5); lantern(a, 4, 6, -5);
    painting(a, 5.5, 3.3, 2, 1.4, ['#ffd1a6', '#e98a9a', '#ffffff']);
  },
  cocina(a) {
    shell(a, { floor: M(T.checker('#efe6d6', '#c9b79c')), wall: M(T.bricks('#f2e7d8', '#e0d3c0')), side: M(T.plain('#f4e9d0', 0.04)), win: [-2, 2, 3, 5] });
    const top = M(T.smooth('#d8d4cc')), base = M(T.planks('#8fb07a'));
    for (let x = -10; x <= 10; x++) { if (x >= -1 && x <= 1) continue; a.put(x, 0, -9, faces(base, top), 1, 2, 1); }
    a.put(-1, 0, -9, M(T.furnace(true))); a.put(0, 0, -9, M(T.furnace(true))); a.put(1, 0, -9, M(T.furnace(false)));
    a.put(-1, 1, -9, top, 3, 0.25, 1);
    a.put(4, 1.95, -8.7, M(T.water()), 2, 0.1, 0.6);
    a.put(-5, 2, -9, M(T.crafting()));
    for (let y = 0; y < 4; y++) { a.put(9, y, -7, M(T.fridge())); a.put(10, y, -7, M(T.fridge())); }
    shelf(a, -9, -5, 5, -9, ['#e86a4a', '#f2c64a', '#e8e0d0', '#7fb34a', '#d9a066']);
    shelf(a, 4, 8, 5, -9, ['#f2efe6', '#6fb0e8', '#e8c35a', '#e86a4a', '#7fb34a']);
    plant(a, -10, 2, -9); plant(a, 7, 2, -9); plant(a, -10, 0, -2, true);
    rug(a, -3, -3, 7, 4, '#f0a080', '#d06a50');
    lantern(a, -4, 6, -6); lantern(a, 4, 6, -6);
    a.put(-9, 0, 0, M(T.planks('#9c6f42')), 3, 1, 2); a.put(-8.5, 1, 0.4, M(T.plain('#c8243d')), 0.5, 0.5, 0.5); a.put(-7.8, 1, 0.9, M(T.plain('#f2c232')), 0.5, 0.5, 0.5);
  },
  bano(a) {
    shell(a, { floor: M(T.tiles('#bfe9e2', '#9fcfc8')), wall: M(T.tiles('#e8f6f4', '#c8e4e0')), side: M(T.tiles('#d8f0ec', '#b9dcd6')), wainscot: M(T.tiles('#9fd8d0', '#7fbab2')), win: [-7, -5, 4, 6] });
    const q = M(T.quartz());
    a.fill(-10, 0, -8, -7, 0, -5, q);
    for (let x = -10; x <= -7; x++) { a.put(x, 1, -8, q); a.put(x, 1, -5, q); }
    a.put(-10, 1, -7, q, 1, 1, 2); a.put(-7, 1, -7, q, 1, 1, 2);
    a.put(-9, 1, -7, M(T.water()), 2, 0.7, 2);
    a.put(5, 0, -9, q, 2, 2, 1); a.put(5.3, 1.95, -8.8, M(T.water()), 1.4, 0.1, 0.6);
    a.put(4.8, 2.9, -9, M(T.planks('#e8c35a')), 2.4, 2.6, 0.08); a.put(5, 3.1, -8.95, M(T.glass()), 2, 2.2, 0.05);
    a.put(-3, 3, -9.2, M(T.wool('#f08a8a')), 1, 2, 0.2); a.put(-1.6, 3, -9.2, M(T.wool('#8ac8f0')), 1, 2, 0.2);
    a.put(-3.3, 5, -9.4, M(T.planks('#9c6f42')), 3, 0.2, 0.4);
    shelf(a, 8, 10, 4, -9, ['#f2efe6', '#e98a9a', '#f2c64a']);
    plant(a, 10, 0, -3, true); plant(a, -10, 2, -4); plant(a, 8, 0, -9);
    rug(a, -3, 0, 7, 3, '#f2d27a', '#d9b04a');
    lantern(a, 0, 6, -5);
  },
  dormitorio(a) {
    shell(a, { floor: M(T.planks('#8a5a36')), wall: M(T.plain('#9a7fd0', 0.06)), side: M(T.plain('#8c72c2', 0.06)), wainscot: M(T.quartz()), win: [-9, -6, 3, 5] });
    for (let y = 2; y <= 6; y++) { a.put(-10, y, -9.5, M(T.wool('#7a4fb0')), 1, 1, 0.4); a.put(-5, y, -9.5, M(T.wool('#7a4fb0')), 1, 1, 0.4); }
    books(a, 9, 0, 5, -9); books(a, 10, 0, 5, -9);
    a.put(9, 6, -9, M(T.planks('#9c6f42')), 2, 0.3, 1); plant(a, 10, 6.3, -9);
    a.put(-10, 0, -3, M(T.planks('#9c6f42')), 2, 1, 2); a.put(-9.6, 1, -2.6, M(T.plain('#f2efe6')), 0.6, 0.6, 0.6);
    painting(a, 1, 3.5, 3, 2, ['#2a2a5a', '#3d4f8a', '#fff3a0']);
    rug(a, -3, -4, 7, 6, '#c9a6ef', '#9a72d0');
    a.put(5, 0, -8.6, faces(M(T.planks('#a87a4a')), M(T.planks('#8a5d36'))), 2, 1, 1);
    a.put(5.9, 0.5, -7.65, M(T.plain('#c0c0c0')), 0.25, 0.3, 0.1);
    lantern(a, 5, 6, -5);
    a.scene.background = C('#ffb88a');
  },
  juegos(a) {
    shell(a, { floor: M(T.planks('#b07a45')), wall: M(T.plain('#6f68d8', 0.06)), side: M(T.plain('#655ec8', 0.06)), wainscot: M(T.planks('#e8c35a')), win: [-9, -7, 4, 6] });
    for (const [x, c] of [[-6, '#3cc8ff'], [-4, '#ff6fae']]) {
      a.put(x, 0, -9, M(T.plain('#e85a9a')), 1.6, 3.4, 1);
      a.put(x + 0.2, 1.8, -8.02, M(T.screen(c), { emissive: C('#ffffff'), emissiveIntensity: 0.25 }), 1.2, 1.1, 0.05);
      a.put(x, 1.3, -8.3, M(T.plain('#2a2a3a')), 1.6, 0.3, 0.6);
    }
    a.fill(5, 0, -9, 9, 0, -9, M(T.planks('#7fbf7a')));
    for (const y of [1.6, 3.2, 4.8]) a.put(5, y, -9, M(T.planks('#7fbf7a')), 5, 0.2, 1);
    a.put(5, 0, -9, M(T.planks('#7fbf7a')), 0.2, 5, 1); a.put(9.8, 0, -9, M(T.planks('#7fbf7a')), 0.2, 5, 1);
    const toys = ['#ffd84a', '#ff6fae', '#3cc8ff', '#9a72d0', '#7fd36a', '#ff8a3a'];
    let i = 0;
    for (const y of [1.8, 3.4, 5]) for (let x = 5; x <= 9; x++) if (i++ % 4 !== 3) a.put(x + 0.15, y, -8.8, M(T.wool(toys[i % toys.length])), 0.7, 0.7, 0.7);
    a.put(7, 0, -3, M(T.wool('#ff8a3a')), 2, 1, 2); a.put(7.2, 1, -2.8, M(T.wool('#ff9a4a')), 1.6, 0.4, 1.6);
    a.put(-10, 0, -4, M(T.planks('#e8c35a')), 2, 1, 1);
    for (let x = -8; x <= 8; x++) a.put(x, 7 - Math.abs(Math.sin(x / 3)) * 0.6, -9.2, M(T.wool(['#ff6f4a', '#ffd84a', '#3cc8ff', '#ff6fae'][((x % 4) + 4) % 4])), 0.8, 0.6, 0.1);
    rug(a, -3, -4, 7, 6, '#ffd84a', '#ff8a3a');
    lantern(a, 0, 6, -6);
  },
  armario(a) {
    shell(a, { floor: M(T.planks('#9c6a40')), wall: M(T.plain('#f2d6b8', 0.05)), side: M(T.planks('#8a5d36')), wainscot: M(T.planks('#c9965e')), win: [-1, 1, 6, 7] });
    const wood = M(T.planks('#8a5d36'));
    const clothes = ['#f08a8a', '#8ac8f0', '#f2efe6', '#f2c64a', '#9a72d0', '#7fd3a4', '#ff8a3a'];
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? -10 : 6;
      a.put(x0, 0, -9, wood, 5, 0.3, 1); a.put(x0, 6, -9, wood, 5, 0.3, 1);
      a.put(x0, 0, -9, wood, 0.3, 6, 1); a.put(x0 + 4.7, 0, -9, wood, 0.3, 6, 1);
      a.put(x0 + 0.3, 5.3, -8.6, M(T.plain('#c0c0c0')), 4.4, 0.1, 0.1);
      for (let k = 0; k < 6; k++) a.put(x0 + 0.5 + k * 0.7, 3, -8.8, M(T.wool(clothes[(k + (side > 0 ? 3 : 0)) % clothes.length])), 0.6, 2.3, 0.5);
      a.put(x0, 0.3, -9, wood, 5, 1.6, 1);
      a.put(x0 + 0.5, 1.95, -8.7, M(T.wool('#e98a9a')), 1, 0.5, 0.6); a.put(x0 + 2, 1.95, -8.7, M(T.wool('#8ac8f0')), 1, 0.5, 0.6);
    }
    a.put(-1.3, 0, -9, M(T.planks('#e8c35a')), 2.6, 4.6, 0.1); a.put(-1, 0.3, -8.93, M(T.glass()), 2, 4, 0.05);
    shelf(a, 2, 4, 4, -9, ['#2b2442', '#f3c33d', '#3cb6e0']);
    shelf(a, -4, -2, 4, -9, ['#e8505b', '#f2efe6', '#7fd3a4']);
    plant(a, -5, 0, -9); plant(a, 4, 0, -9);
    rug(a, -3, -4, 7, 6, '#f2b8c8', '#d98aa6');
    lantern(a, 0, 6, -5);
  }
};

window.renderRoom = (name) => { cache.clear(); mats.clear(); return room(ROOMS[name]); };
window.roomNames = Object.keys(ROOMS);
