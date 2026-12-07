// Mascotas de Nova PX en estilo Minecraft (fuente). Se empaqueta con «npm run build:pexy3d» en
// renderer/vendor/pexy-3d.js como script clásico: la CSP del launcher no permite módulos de otro origen ni eval.
// Personajes hechos de bloques con texturas de píxeles: Pexy (panda), perro y gato.
// Expone window.NovaPexy3D.create(host, opciones) → instancia o null si no hay WebGL.
import * as THREE from 'three';

// Color de la camiseta o sudadera según el diseño elegido en el armario ('sudadera' = el de cada especie).
const TOPS = { sudadera: '#7b4fe0', rosa: '#e7609f', menta: '#2fb894', sol: '#f0a72a' };
const lerp = (a, b, t) => a + (b - a) * t;
const PX = 0.1; // un píxel de Minecraft = 0,1 unidades

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

// Pose base: valores a los que tiende el personaje en cada estado.
const POSES = {
  sonriendo: {},
  feliz: { face: 'happy', mouth: 'open', armL: -0.6, armR: -0.6 },
  comiendo: { mouth: 'chew', armL: -1.3, armR: -1.3, armIn: 0.5, nod: 0.12 },
  durmiendo: { face: 'sleep', mouth: 'o', nod: 0.3, tilt: 0.2, sit: 1, armL: 0.1, armR: 0.1 },
  banandose: { face: 'happy', mouth: 'open', armL: -2.4, armR: -2.4, wiggle: 1 },
  triste: { face: 'sad', mouth: 'frown', nod: 0.25, armL: 0.08, armR: 0.08 },
  hambre: { face: 'sad', mouth: 'o', tilt: -0.12, rub: 1 },
  saludando: { face: 'happy', mouth: 'open', wave: 1 },
  sentado: { sit: 1, mouth: 'smile' },
  espaldas: { yaw: Math.PI },
  enojado: { face: 'angry', mouth: 'frown', armL: -0.35, armR: -0.35, armIn: 0.7, stomp: 1 },
  mareado: { face: 'dizzy', mouth: 'o', wobble: 1, armL: 0.3, armR: 0.3 },
  volando: { face: 'wide', mouth: 'o', flail: 1 }
};

// Paleta de cada especie (todo en píxeles planos, como un mob de Minecraft).
const SPECIES = {
  panda: {
    fur: '#f2efe6', furDark: '#2b2731', light: '#ffffff', ear: '#2b2731', inner: '#3d3644', nose: '#1b1820',
    top: '#7b4fe0', topDark: '#5b37b3', emblem: 'star', legs: '#2b2731', shoe: '#2b2731', sole: '#2b2731',
    iris: '#1b1820', muzzle: [4, 2, 1], tail: 'stub'
  },
  dog: {
    fur: '#c98a50', furDark: '#8f5a33', light: '#f4ddbd', ear: '#8f5a33', inner: '#b0703f', nose: '#2a211f',
    top: '#1f8b8e', topDark: '#166b6d', emblem: 'bone', legs: '#c6ae7c', shoe: '#2c4a6a', sole: '#f4efe6',
    iris: '#5b3416', muzzle: [4, 3, 3], tail: 'wag'
  },
  cat: {
    fur: '#8d89a6', furDark: '#5d5878', light: '#efe8f0', ear: '#8d89a6', inner: '#f3a6b6', nose: '#ee8fa0',
    top: '#ea7740', topDark: '#c45d2c', emblem: 'paw', legs: '#3f6189', shoe: '#8f3a4c', sole: '#f4efe6',
    iris: '#8fb83a', muzzle: [3, 2, 1], tail: 'long'
  }
};

// ---------- texturas de píxeles ----------
function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.r = Math.min(1, c.r * f); c.g = Math.min(1, c.g * f); c.b = Math.min(1, c.b * f);
  return '#' + c.getHexString();
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData.canvas = c;
  return t;
}
// Ruido de Minecraft: cada píxel un poco más claro u oscuro que el color base (semilla fija: siempre igual).
function noisy(g, w, h, hex, amount = 0.07, seed = 1) {
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    g.fillStyle = shade(hex, 1 + (rnd() - 0.5) * 2 * amount);
    g.fillRect(x, y, 1, 1);
  }
}
const px = (g, color, x, y, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(x, y, w, h); };

function create(host, opts = {}) {
  if (!hasWebGL()) return null;
  const reduced = typeof opts.reduced === 'function' ? opts.reduced : () => false;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power' });
  } catch { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = 'pxy-3d-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
  camera.position.set(0, 1.45, 8.4);
  camera.lookAt(0, 1.22, 0);

  // Luz como en Minecraft: arriba clara, laterales un poco más oscuros.
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a7fa0', 1.6));
  const key = new THREE.DirectionalLight('#fff4e6', 1.5);
  key.position.set(-2.5, 6, 5);
  scene.add(key);

  // Sombra bajo los pies.
  const shadowTex = canvasTex(8, 8, (g) => {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const d = Math.hypot(x - 3.5, y - 3.5) / 4.6;
      g.fillStyle = `rgba(20,12,35,${Math.max(0, 0.5 - d * 0.5)})`;
      g.fillRect(x, y, 1, 1);
    }
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  scene.add(shadow);

  // ---------- construcción por bloques ----------
  const disposables = [];
  const mat = (tex) => { const m = new THREE.MeshLambertMaterial({ map: tex }); disposables.push(m, tex); return m; };
  const plain = (hex, seed = 1, w = 8, h = 8, amount = 0.07) => mat(canvasTex(w, h, (g) => noisy(g, w, h, hex, amount, seed)));
  // Caja en píxeles: w×h×d, con un material por cara (+x, -x, +y, -y, +z, -z) o uno para todas.
  function box(w, h, d, faces) {
    const geo = new THREE.BoxGeometry(w * PX, h * PX, d * PX);
    disposables.push(geo);
    return new THREE.Mesh(geo, faces);
  }

  const root = new THREE.Group(); scene.add(root);
  const parts = new Map();
  const tag = (obj, zone) => { obj.traverse((o) => { if (o.isMesh) parts.set(o, zone); }); return obj; };

  const rig = {}; // grupos que se animan
  let body = null; let species = 'panda'; let outfit = 'sudadera';
  const face = { canvas: null, tex: null, state: '' };
  const muzzleFace = { canvas: null, tex: null, state: '' };
  const wearing = { head: '', eyes: '', neck: '' };
  let lastWear = null;

  // Cara: ojos, cejas, mejillas y manchas, dibujados en una textura de 16×16 que cambia con la expresión.
  function drawFace(sp, st) {
    const S = SPECIES[sp];
    const g = face.canvas.getContext('2d');
    noisy(g, 16, 16, S.fur, 0.05, 3);
    if (sp === 'panda') { // manchas de los ojos
      px(g, S.furDark, 2, 6, 4, 4); px(g, S.furDark, 3, 5, 3, 1); px(g, S.furDark, 10, 6, 4, 4); px(g, S.furDark, 10, 5, 3, 1);
    }
    if (sp === 'dog') { px(g, S.light, 4, 11, 8, 5); px(g, S.furDark, 9, 3, 5, 5); }
    if (sp === 'cat') { px(g, S.light, 3, 11, 10, 5); px(g, S.furDark, 5, 0, 1, 3); px(g, S.furDark, 7, 0, 2, 4); px(g, S.furDark, 10, 0, 1, 3); }
    const white = '#ffffff', ink = '#141018';
    const lx = Math.max(-1, Math.min(1, st.lookX)), ly = Math.max(0, Math.min(1, st.lookY));
    const eye = (x0) => {
      const e = st.eyes;
      if (e === 'sleep') { px(g, ink, x0, 8, 3, 1); return; }
      if (e === 'happy') { px(g, ink, x0, 8, 1, 1); px(g, ink, x0 + 1, 7, 1, 1); px(g, ink, x0 + 2, 8, 1, 1); return; }
      if (e === 'dizzy') { px(g, ink, x0, 7, 1, 1); px(g, ink, x0 + 2, 7, 1, 1); px(g, ink, x0 + 1, 8, 1, 1); px(g, ink, x0, 9, 1, 1); px(g, ink, x0 + 2, 9, 1, 1); return; }
      if (e === 'blink') { px(g, ink, x0, 8, 3, 1); return; }
      const sad = e === 'sad';
      const top = sad ? 8 : 7, h = sad ? 2 : 3;
      px(g, white, x0, top, 3, h);
      const ix = x0 + 1 + lx, iy = top + (h > 2 ? ly : 0);
      px(g, sp === 'panda' ? ink : S.iris, ix, iy, 1, 2);
      px(g, e === 'wide' ? white : ink, ix, iy + 1, 1, 1);
    };
    eye(3); eye(10);
    // Cejas: enfado (hacia dentro), tristeza (hacia fuera) o normales.
    const brow = sp === 'panda' ? '#4d4556' : S.furDark;
    if (st.eyes === 'angry') { px(g, brow, 2, 5, 2, 1); px(g, brow, 4, 6, 1, 1); px(g, brow, 12, 5, 2, 1); px(g, brow, 11, 6, 1, 1); }
    else if (st.eyes === 'sad') { px(g, brow, 3, 6, 2, 1); px(g, brow, 2, 7, 1, 1); px(g, brow, 11, 6, 2, 1); px(g, brow, 13, 7, 1, 1); }
    else if (sp !== 'panda') { px(g, brow, 3, 5, 3, 1); px(g, brow, 10, 5, 3, 1); }
    if (st.blush || st.eyes === 'angry') { const c = st.eyes === 'angry' ? '#e0525b' : '#f29ab0'; px(g, c, 1, 11, 2, 1); px(g, c, 13, 11, 2, 1); }
    face.tex.needsUpdate = true;
  }
  // Hocico: nariz y boca en una textura de 8×6.
  function drawMuzzle(sp, mouth) {
    const S = SPECIES[sp];
    const g = muzzleFace.canvas.getContext('2d');
    noisy(g, 8, 6, S.light, 0.04, 7);
    if (sp === 'dog') px(g, S.nose, 2, 0, 4, 2); else px(g, S.nose, 3, 0, 2, 1);
    const ink = '#2a1c22', red = '#7a2a38', tongue = '#ef7a8e';
    if (mouth === 'open' || mouth === 'chewOpen') { px(g, ink, 2, 3, 4, 1); px(g, red, 2, 4, 4, 1); px(g, tongue, 3, 4, 2, 1); }
    else if (mouth === 'o') px(g, ink, 3, 3, 2, 2);
    else if (mouth === 'frown') { px(g, ink, 2, 4, 1, 1); px(g, ink, 3, 3, 2, 1); px(g, ink, 5, 4, 1, 1); }
    else { px(g, ink, 2, 3, 1, 1); px(g, ink, 3, 4, 2, 1); px(g, ink, 5, 3, 1, 1); }
    muzzleFace.tex.needsUpdate = true;
  }
  // Camiseta: la cara frontal lleva el emblema de la especie (estrella, hueso o huella).
  function topTexture(sp, color, darker, front) {
    return canvasTex(8, 12, (g) => {
      noisy(g, 8, 12, color, 0.05, 11);
      px(g, darker, 0, 11, 8, 1); // dobladillo
      if (!front) return;
      const e = '#fff6e8', em = SPECIES[sp].emblem;
      if (em === 'star') { px(g, e, 3, 2, 2, 4); px(g, e, 2, 3, 4, 2); px(g, e, 1, 3, 1, 1); px(g, e, 6, 3, 1, 1); px(g, e, 3, 1, 2, 1); px(g, e, 2, 6, 1, 1); px(g, e, 5, 6, 1, 1); }
      if (em === 'bone') { px(g, e, 2, 4, 4, 1); px(g, e, 1, 3, 1, 1); px(g, e, 1, 5, 1, 1); px(g, e, 6, 3, 1, 1); px(g, e, 6, 5, 1, 1); }
      if (em === 'paw') { px(g, e, 3, 4, 2, 2); px(g, e, 2, 3, 1, 1); px(g, e, 5, 3, 1, 1); px(g, e, 3, 2, 1, 1); px(g, e, 4, 2, 1, 1); }
      px(g, darker, 2, 0, 4, 1); // cuello
    });
  }

  function build(sp) {
    if (body) { root.remove(body); body = null; }
    for (const d of disposables.splice(0)) d.dispose();
    parts.clear();
    const S = SPECIES[sp];
    const topColor = outfit === 'sudadera' ? S.top : TOPS[outfit] || S.top;
    const topDark = outfit === 'sudadera' ? S.topDark : shade(topColor, 0.78);
    body = new THREE.Group(); root.add(body);

    const fur = plain(S.fur, 2), furDark = plain(S.furDark, 4);
    const topSide = mat(topTexture(sp, topColor, topDark, false));
    const topFront = mat(topTexture(sp, topColor, topDark, true));
    const legMat = plain(S.legs, 5), shoeMat = plain(S.shoe, 6), soleMat = plain(S.sole, 8, 8, 8, 0.03);
    const limb = sp === 'panda' ? furDark : fur;

    // Piernas (pivote en la cadera): pantalón corto + pierna + zapatilla.
    rig.legs = [];
    for (const sx of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(sx * 2 * PX, 7 * PX, 0); body.add(leg);
      const shorts = box(4, 3, 4, legMat); shorts.position.y = -1.5 * PX; leg.add(shorts);
      const shin = box(3.6, 3, 3.6, limb); shin.position.y = -4.5 * PX; leg.add(shin);
      const shoe = box(4.2, 1.6, 5, shoeMat); shoe.position.set(0, -6.2 * PX, 0.4 * PX); leg.add(shoe);
      const sole = box(4.3, 0.5, 5.1, soleMat); sole.position.set(0, -6.9 * PX, 0.4 * PX); leg.add(sole);
      rig.legs.push(tag(leg, 'pies'));
    }
    // Cuerpo con camiseta.
    rig.torso = new THREE.Group(); rig.torso.position.y = 7 * PX; body.add(rig.torso);
    const chest = box(8, 7, 5, [topSide, topSide, topSide, topSide, topFront, topSide]);
    chest.position.y = 3.5 * PX; rig.torso.add(chest);
    // Brazos (pivote en el hombro): manga + brazo.
    rig.arms = [];
    for (const sx of [-1, 1]) {
      const arm = new THREE.Group(); arm.position.set(sx * 5.2 * PX, 6.4 * PX, 0); rig.torso.add(arm);
      const sleeve = box(3, 3, 3.6, topSide); sleeve.position.y = -1.2 * PX; arm.add(sleeve);
      const fore = box(2.6, 3.6, 3, limb); fore.position.y = -4.3 * PX; arm.add(fore);
      arm.userData.side = sx;
      rig.arms.push(arm);
    }
    // Cola.
    const tail = new THREE.Group(); tail.position.set(0, 1.6 * PX, -2.6 * PX); rig.torso.add(tail);
    if (S.tail === 'stub') { const t = box(2, 2, 1.4, plain(S.light, 9)); t.position.z = -0.6 * PX; tail.add(t); }
    if (S.tail === 'wag') { const t = box(1.6, 1.6, 4, fur); t.position.set(0, 1.2 * PX, -1.8 * PX); t.rotation.x = 0.7; tail.add(t); }
    if (S.tail === 'long') {
      const a = box(1.4, 1.4, 4, fur); a.position.set(0, 0, -2 * PX); tail.add(a);
      const b = box(1.4, 4, 1.4, furDark); b.position.set(0, 1.6 * PX, -3.6 * PX); tail.add(b);
    }
    rig.tail = tail;
    tag(rig.torso, 'barriga');

    // Cabeza grande (pivote en el cuello).
    rig.neck = new THREE.Group(); rig.neck.position.y = 14 * PX; body.add(rig.neck);
    rig.head = new THREE.Group(); rig.head.position.y = 4.5 * PX; rig.neck.add(rig.head);
    face.tex = canvasTex(16, 16, () => {}); face.canvas = face.tex.userData.canvas; face.state = '';
    const skull = box(10, 9, 9, [fur, fur, fur, fur, mat(face.tex), fur]);
    rig.head.add(skull);
    // Hocico.
    const [mw, mh, md] = S.muzzle;
    muzzleFace.tex = canvasTex(8, 6, () => {}); muzzleFace.canvas = muzzleFace.tex.userData.canvas; muzzleFace.state = '';
    const lightMat = plain(S.light, 10);
    const muzzle = box(mw, mh, md, [lightMat, lightMat, lightMat, lightMat, mat(muzzleFace.tex), lightMat]);
    muzzle.position.set(0, (sp === 'dog' ? -2.6 : -2.9) * PX, (4.5 + md / 2) * PX);
    rig.head.add(muzzle);
    rig.mouthAnchor = muzzle;
    // Orejas.
    rig.ears = [];
    for (const sx of [-1, 1]) {
      const ear = new THREE.Group(); rig.head.add(ear);
      if (sp === 'panda') { ear.add(box(3, 3, 1.5, furDark)); ear.position.set(sx * 4.2 * PX, 4.8 * PX, 0); }
      if (sp === 'cat') {
        const inner = plain(S.inner, 12);
        const e = box(3, 3, 1.4, [fur, fur, fur, fur, inner, fur]); e.position.y = 1.2 * PX; ear.add(e);
        const tip = box(1.6, 1.6, 1.4, fur); tip.position.y = 3.2 * PX; ear.add(tip);
        ear.position.set(sx * 3 * PX, 4.3 * PX, 0.5 * PX);
      }
      if (sp === 'dog') {
        const e = box(1.4, 6, 3.4, furDark); e.position.y = -2.6 * PX; ear.add(e);
        ear.position.set(sx * 5.6 * PX, 3.6 * PX, 0);
      }
      ear.userData.side = sx;
      rig.ears.push(ear);
    }
    // Bigotes del gato.
    if (sp === 'cat') {
      const w = plain('#f6f1f8', 13, 4, 4, 0.02);
      for (const sx of [-1, 1]) for (const dy of [0, 1]) {
        const whisker = box(4, 0.3, 0.3, w);
        whisker.position.set(sx * 3.2 * PX, (-2.6 - dy * 0.9) * PX, 5.4 * PX);
        whisker.rotation.z = sx * (dy ? -0.18 : 0.12);
        rig.head.add(whisker);
      }
    }
    // Huecos de los accesorios.
    rig.slots = { head: new THREE.Group(), eyes: new THREE.Group(), neck: new THREE.Group() };
    rig.head.add(rig.slots.head); rig.head.add(rig.slots.eyes); rig.neck.add(rig.slots.neck);
    tag(rig.head, 'cabeza');
    for (const k of Object.keys(wearing)) wearing[k] = '';
    if (lastWear) setWear(lastWear);
  }

  // ---------- accesorios (también de bloques) ----------
  const ACC = {
    cap() {
      const g = new THREE.Group(), c = plain('#3cb6e0', 21), d = plain('#2690b8', 22);
      const dome = box(10.4, 2.2, 9.4, c); dome.position.y = 5.5 * PX; g.add(dome);
      const brim = box(10.4, 0.8, 4, d); brim.position.set(0, 4.6 * PX, 6 * PX); g.add(brim);
      const btn = box(1.4, 0.8, 1.4, d); btn.position.y = 6.9 * PX; g.add(btn);
      return g;
    },
    hat() {
      const g = new THREE.Group(), c = plain('#2b2442', 23), band = plain('#e94b5f', 24);
      const brim = box(13, 0.8, 12, c); brim.position.y = 4.9 * PX; g.add(brim);
      const top = box(8, 5, 8, c); top.position.y = 7.6 * PX; g.add(top);
      const b = box(8.3, 1.2, 8.3, band); b.position.y = 5.9 * PX; g.add(b);
      return g;
    },
    crown() {
      const g = new THREE.Group(), gold = plain('#f3c33d', 25, 8, 8, 0.12), gem = plain('#e2445f', 26);
      const ring = box(9, 1.6, 8.4, gold); ring.position.y = 5.3 * PX; g.add(ring);
      for (const [x, z] of [[-3.5, 3.2], [0, 3.2], [3.5, 3.2], [-3.5, -3.2], [3.5, -3.2]]) {
        const s = box(1.6, 1.8, 1.6, gold); s.position.set(x * PX, 6.9 * PX, z * PX); g.add(s);
      }
      const j = box(1.6, 1.2, 0.4, gem); j.position.set(0, 5.3 * PX, 4.4 * PX); g.add(j);
      return g;
    },
    bow() {
      const g = new THREE.Group(), p = plain('#ff6fae', 27), d = plain('#d94a8c', 28);
      for (const sx of [-1, 1]) { const w = box(2.4, 2.4, 1.2, p); w.position.x = sx * 1.8 * PX; g.add(w); }
      g.add(box(1.4, 1.4, 1.6, d));
      g.position.set(3.4 * PX, 5.2 * PX, 2 * PX); g.rotation.z = -0.3;
      return g;
    },
    glasses() {
      const g = new THREE.Group(), f = plain('#16121e', 29, 4, 4, 0.02), lens = plain('#2c3a66', 30, 4, 4, 0.1);
      for (const sx of [-1, 1]) {
        const fr = box(4, 3, 0.5, f); fr.position.set(sx * 2.6 * PX, 0.6 * PX, 4.7 * PX); g.add(fr);
        const ln = box(3, 2, 0.4, lens); ln.position.set(sx * 2.6 * PX, 0.6 * PX, 4.95 * PX); g.add(ln);
        const arm = box(0.5, 0.6, 5, f); arm.position.set(sx * 5 * PX, 1.2 * PX, 2.3 * PX); g.add(arm);
      }
      const bridge = box(1.4, 0.6, 0.5, f); bridge.position.set(0, 1.2 * PX, 4.7 * PX); g.add(bridge);
      return g;
    },
    scarf() {
      const g = new THREE.Group(), r = plain('#e8505b', 31), w = plain('#fff3ef', 32);
      g.add(box(9, 2, 6, r));
      const tail = box(2.4, 5, 1, r); tail.position.set(2.4 * PX, -3 * PX, 3.2 * PX); g.add(tail);
      const st = box(2.5, 0.8, 1.1, w); st.position.set(2.4 * PX, -4.2 * PX, 3.2 * PX); g.add(st);
      return g;
    }
  };
  function setWear(w) {
    lastWear = w;
    for (const slot of ['head', 'eyes', 'neck']) {
      const id = (w && w[slot]) || '';
      if (id === wearing[slot]) continue;
      wearing[slot] = id;
      rig.slots[slot].clear();
      if (id && ACC[id]) rig.slots[slot].add(tag(ACC[id](), slot === 'neck' ? 'barriga' : 'cabeza'));
    }
  }

  // ---------- estado y animación ----------
  const cur = { nod: 0, tilt: 0, yawHead: 0, yaw: 0, sit: 0, armL: 0, armR: 0, armIn: 0, lookX: 0, lookY: 0 };
  let pose = 'sonriendo';
  let anim = null, blinkAt = 0, blinkT = -1, idleAt = 0, idle = null, flying = false;
  const pointer = { x: 0, y: 0, at: 0 };
  build(species);

  function set(o) {
    let rebuild = false;
    if (SPECIES[o.species] && o.species !== species) { species = o.species; rebuild = true; }
    if (o.design && o.design !== outfit) { outfit = TOPS[o.design] ? o.design : 'sudadera'; rebuild = true; }
    if (rebuild) build(species);
    if (o.wear) setWear(o.wear);
    if (typeof o.flying === 'boolean') flying = o.flying;
    if (o.pose && o.pose !== pose) pose = POSES[o.pose] ? o.pose : 'sonriendo';
    wake();
  }
  function play(kind) {
    if (reduced()) return;
    anim = { kind, t0: performance.now(), dur: kind === 'hop' ? 600 : 900 };
    wake();
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function hit(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect();
    if (!r.width) return null;
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObject(root, true);
    return hits.length ? parts.get(hits[0].object) || 'barriga' : null;
  }
  function poke(clientX, clientY) {
    const zone = hit(clientX, clientY);
    if (zone === 'cabeza') play('wobble'); else if (zone === 'pies') play('hop'); else if (zone) play('giggle');
    return zone;
  }
  const tmp = new THREE.Vector3();
  function screenOf(v) {
    const r = renderer.domElement.getBoundingClientRect();
    tmp.copy(v).project(camera);
    return { x: r.left + ((tmp.x + 1) / 2) * r.width, y: r.top + ((1 - tmp.y) / 2) * r.height };
  }
  function mouthPoint() { return screenOf(rig.mouthAnchor.getWorldPosition(new THREE.Vector3())); }
  function bounds() {
    const b = new THREE.Box3().setFromObject(root);
    const a = screenOf(new THREE.Vector3(b.min.x, b.max.y, 0)), c = screenOf(new THREE.Vector3(b.max.x, b.min.y, 0));
    return { left: a.x, right: c.x, top: a.y, bottom: c.y };
  }
  const onMove = (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.at = performance.now(); };
  window.addEventListener('pointermove', onMove, { passive: true });

  function step(now, dt) {
    const P = (flying ? POSES.volando : POSES[pose]) || {};
    const still = reduced();
    const t = now / 1000;
    const k = Math.min(1, dt * (still ? 20 : 9));

    // Pequeñas acciones cuando está tranquila: mirar a un lado, mover una oreja, rascarse, dar un saltito.
    if (!still && pose === 'sonriendo' && !anim && !flying && now > idleAt) {
      idle = { kind: ['mirar', 'oreja', 'rascar', 'mirar', 'saltito'][Math.floor(Math.random() * 5)], t0: now, dur: 1500, side: Math.random() < 0.5 ? -1 : 1 };
      idleAt = now + 4500 + Math.random() * 5000;
    }
    if (idle && (now - idle.t0 > idle.dur || pose !== 'sonriendo')) idle = null;
    const ip = idle ? Math.sin(Math.min(1, (now - idle.t0) / idle.dur) * Math.PI) : 0;

    // Mirada: sigue al puntero si se movió hace poco.
    let lx = 0, ly = 0;
    if (!['durmiendo', 'espaldas'].includes(pose) && now - pointer.at < 4000) {
      const r = renderer.domElement.getBoundingClientRect();
      const hp = screenOf(rig.head.getWorldPosition(new THREE.Vector3()));
      lx = THREE.MathUtils.clamp((pointer.x - hp.x) / (r.width * 0.8), -1, 1);
      ly = THREE.MathUtils.clamp((pointer.y - hp.y) / (r.height * 0.8), -1, 1);
    }
    if (idle && idle.kind === 'mirar') lx = idle.side * ip;
    cur.lookX = lerp(cur.lookX, lx, k); cur.lookY = lerp(cur.lookY, ly, k);

    const want = {
      nod: (P.nod || 0) + cur.lookY * 0.18, tilt: (P.tilt || 0) + (idle && idle.kind === 'rascar' ? 0.18 * ip : 0),
      yawHead: cur.lookX * 0.5, yaw: P.yaw || 0, sit: P.sit || 0,
      armL: P.armL || 0, armR: P.armR || 0, armIn: P.armIn || 0
    };
    if (idle && idle.kind === 'rascar') want.armR = -2.8 * ip;
    for (const key of Object.keys(want)) cur[key] = lerp(cur[key], want[key], k);

    // Respiración y saltos.
    const breath = still ? 0 : Math.sin(t * (pose === 'durmiendo' ? 1.5 : 2.6)) * 0.02;
    let jump = 0, shake = 0, wob = 0, squash = 0;
    if (idle && idle.kind === 'saltito') jump = Math.max(0, Math.sin(ip * Math.PI)) * 0.12;
    if (anim) {
      const p = (now - anim.t0) / anim.dur;
      if (p >= 1) anim = null;
      else if (anim.kind === 'hop') { jump = Math.sin(p * Math.PI) * 0.5; squash = p < 0.15 ? -0.08 : 0; }
      else if (anim.kind === 'giggle') shake = Math.sin(p * 40) * 0.07 * (1 - p);
      else if (anim.kind === 'wobble') wob = Math.sin(p * 18) * 0.25 * (1 - p);
      else if (anim.kind === 'angry') { shake = Math.sin(p * 30) * 0.05; jump = Math.abs(Math.sin(p * Math.PI * 3)) * 0.12; }
    }
    if (P.stomp && !still) jump = Math.max(jump, Math.abs(Math.sin(t * 9)) * 0.06);
    if (P.wobble && !still) wob = Math.sin(t * 6) * 0.22;
    const wiggle = P.wiggle && !still ? Math.sin(t * 9) * 0.1 : 0;

    root.rotation.y = cur.yaw + shake * 2;
    root.rotation.z = flying && !still ? Math.sin(t * 7) * 0.25 : 0;
    root.position.y = jump;
    body.position.y = -cur.sit * 0.5 + breath;
    body.scale.set(1 - squash * 0.5, 1 + squash, 1);
    rig.torso.rotation.z = wiggle + shake;
    rig.legs.forEach((leg, i) => {
      const kick = flying && !still ? Math.sin(t * 14 + i * Math.PI) * 0.6 : 0;
      leg.rotation.x = -cur.sit * 1.45 + kick;
    });
    rig.neck.rotation.set(cur.nod, cur.yawHead, cur.tilt + wob + wiggle * 0.6);
    // Brazos.
    const wave = P.wave && !still ? Math.sin(t * 10) * 0.35 : 0;
    for (const arm of rig.arms) {
      const left = arm.userData.side < 0;
      let x = left ? cur.armL : cur.armR, z = (left ? -1 : 1) * (0.08 - cur.armIn * 0.5);
      if (!left && P.wave) { x = -2.8; z = 0.35 + wave; }
      if (!left && P.rub) { x = -0.9; z = -0.6 + (still ? 0 : Math.sin(t * 7) * 0.2); }
      if (P.mouth === 'chew' && !still) x += Math.sin(t * 12) * 0.08;
      if (P.flail && !still) { x = -2.6 + Math.sin(t * 16 + (left ? 0 : 2)) * 0.6; z = (left ? -1 : 1) * 0.5; }
      if (pose === 'feliz' && !still) x += Math.sin(t * 8 + (left ? 0 : 1.5)) * 0.25;
      arm.rotation.set(x, 0, z);
    }
    // Orejas y cola.
    for (const ear of rig.ears) {
      const twitch = idle && idle.kind === 'oreja' && ear.userData.side === idle.side ? Math.sin((now - idle.t0) / 60) * 0.3 * ip : 0;
      ear.rotation.z = twitch + (pose === 'triste' ? 0.25 * ear.userData.side : 0);
    }
    const wag = SPECIES[species].tail === 'wag';
    rig.tail.rotation.y = still ? 0 : Math.sin(t * (wag ? 12 : 3)) * (wag ? 0.5 : 0.25);

    // Cara: parpadeo y expresión. Solo se redibuja cuando cambia algo.
    if (!still && blinkT < 0 && now > blinkAt) { blinkT = now; blinkAt = now + 2200 + Math.random() * 3200; }
    let blinking = false;
    if (blinkT >= 0) { if (now - blinkT > 130) blinkT = -1; else blinking = true; }
    const faceKind = P.face || 'open';
    const st = { eyes: faceKind === 'open' && blinking ? 'blink' : faceKind, lookX: Math.round(cur.lookX * 1.4), lookY: Math.round(cur.lookY), blush: faceKind === 'happy' };
    const fKey = JSON.stringify(st) + species;
    if (fKey !== face.state) { face.state = fKey; drawFace(species, st); }
    let m = P.mouth || 'smile';
    if (m === 'chew') m = !still && Math.sin(t * 10) > 0 ? 'chewOpen' : 'smile';
    if (m + species !== muzzleFace.state) { muzzleFace.state = m + species; drawMuzzle(species, m); }
  }

  // ---------- bucle ----------
  let raf = 0, last = 0, sleepingLoop = false;
  const visible = () => host.isConnected && host.offsetParent !== null && !document.hidden;
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(() => { resize(); wake(); });
  ro.observe(host);
  function frame(now) {
    raf = 0;
    if (!visible()) { sleepingLoop = true; return; }
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    step(now, dt);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf) { sleepingLoop = false; last = 0; raf = requestAnimationFrame(frame); } }
  document.addEventListener('visibilitychange', wake);
  const mo = new MutationObserver(() => { if (sleepingLoop && visible()) wake(); });
  const page = host.closest('.page');
  if (page) mo.observe(page, { attributes: true, attributeFilter: ['class'] });
  resize();
  wake();

  return {
    set, play, poke, hit, mouthPoint, bounds,
    info() { return { pose, species, design: outfit, wear: { head: rig.slots.head.children.length ? wearing.head : '', eyes: rig.slots.eyes.children.length ? wearing.eyes : '', neck: rig.slots.neck.children.length ? wearing.neck : '' } }; },
    renderOnce() { step(performance.now(), 0.016); renderer.render(scene, camera); },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', wake);
      for (const d of disposables.splice(0)) d.dispose();
      shadowTex.dispose();
      renderer.dispose(); renderer.domElement.remove();
    }
  };
}

window.NovaPexy3D = { create };
window.dispatchEvent(new Event('nova-pexy3d-ready'));
