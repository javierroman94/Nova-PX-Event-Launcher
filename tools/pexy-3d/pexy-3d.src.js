// Panda 3D de Pexy (fuente). Se empaqueta con «npm run build:pexy3d» en renderer/vendor/pexy-3d.js
// como script clásico: la CSP del launcher no permite módulos de otro origen ni eval.
// Expone window.NovaPexy3D.create(host, opciones) → instancia o null si no hay WebGL.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const HOODIE = { sudadera: '#6651a5', rosa: '#ab4f75', menta: '#2c927a', sol: '#c18a33' };
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

// Pose base: valores a los que tiende el muñeco en cada estado.
const POSES = {
  sonriendo: {},
  feliz: { happy: 1, mouth: 'open', armL: -0.5, armR: -0.5 },
  comiendo: { mouth: 'chew', armL: -1.25, armR: -1.25, armIn: 0.55, nod: 0.08 },
  durmiendo: { eyes: 0, mouth: 'o', nod: 0.28, tilt: 0.22, sit: 1, armL: 0.15, armR: 0.15, ears: 0.15 },
  banandose: { happy: 1, mouth: 'open', armL: -2.2, armR: -2.2, wiggle: 1 },
  triste: { eyes: 0.55, mouth: 'frown', nod: 0.22, ears: 0.35, armL: 0.12, armR: 0.12, brows: 1 },
  hambre: { eyes: 0.8, mouth: 'o', tilt: -0.12, rub: 1 },
  saludando: { happy: 0.6, mouth: 'open', wave: 1 },
  sentado: { sit: 1, happy: 0.3 },
  espaldas: { yaw: Math.PI }
};

function create(host, opts = {}) {
  if (!hasWebGL()) return null;
  const reduced = typeof opts.reduced === 'function' ? opts.reduced : () => false;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.className = 'pxy-3d-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;

  const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 50);
  camera.position.set(0, 2.5, 9.6);
  const target = new THREE.Vector3(0, 2.15, 0);
  camera.lookAt(target);

  // Luces de estudio: principal cálida, relleno del cielo y contraluz para separar del fondo.
  scene.add(new THREE.HemisphereLight('#fff5ea', '#c9b6ff', 0.85));
  const key = new THREE.DirectionalLight('#fff4e6', 2.15);
  key.position.set(-2, 8, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -3; key.shadow.camera.right = 3; key.shadow.camera.top = 5; key.shadow.camera.bottom = -1;
  key.shadow.radius = 6; key.shadow.bias = -0.0015;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#d8e8ff', 1.6);
  rim.position.set(4, 5, -6);
  scene.add(rim);

  // Sombra en el suelo.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.ShadowMaterial({ opacity: 0.22 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const blobTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'); const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(30,20,50,0.55)'); r.addColorStop(1, 'rgba(30,20,50,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.4), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.01;
  scene.add(blob);

  // ---------- Materiales ----------
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0, ...o });
  function surfaceTexture(weave) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const pixels = ctx.createImageData(64, 64);
    let seed = 27;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const shade = 92 + (seed >>> 26) + (weave ? ((x % 4 < 2) !== (y % 4 < 2) ? 28 : 0) : 0);
        pixels.data.set([shade, shade, shade, 255], (y * 64 + x) * 4);
      }
    }
    ctx.putImageData(pixels, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(4, 4);
    return texture;
  }
  const fur = surfaceTexture(false), knit = surfaceTexture(true);
  const M = {
    white: mat('#f9ead6', { roughness: 0.88, bumpMap: fur, bumpScale: 0.10 }),
    paintedFur: mat('#ffffff', { vertexColors: true, roughness: 0.86, bumpMap: fur, bumpScale: 0.07 }),
    black: mat('#28212b', { roughness: 0.83, bumpMap: fur, bumpScale: 0.10 }),
    faceMark: mat('#302632', { roughness: 0.83, bumpMap: fur, bumpScale: 0.05, side: THREE.DoubleSide }),
    ear: mat('#78525e', { bumpMap: fur, bumpScale: 0.014 }),
    hoodie: mat(HOODIE.sudadera, { roughness: 0.76, bumpMap: knit, bumpScale: 0.06 }),
    hoodieDark: mat(HOODIE.sudadera, { roughness: 0.8, bumpMap: knit, bumpScale: 0.06 }),
    drawstring: mat('#ddd5ed', { roughness: 0.94 }),
    shorts: mat('#34405d', { roughness: 0.93, bumpMap: knit, bumpScale: 0.035 }),
    shortsCuff: mat('#70879f', { roughness: 0.94, bumpMap: knit, bumpScale: 0.025 }),
    shoe: mat('#344058', { roughness: 0.78, bumpMap: knit, bumpScale: 0.024 }),
    rubber: mat('#e8dfcf', { roughness: 0.83 }),
    star: mat('#ffffff', { roughness: 0.5 }),
    eye: mat('#ffffff', { roughness: 0.25 }),
    iris: mat('#87583f', { roughness: 0.27 }),
    pupil: mat('#120e18', { roughness: 0.15 }),
    shine: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    nose: mat('#17131c', { roughness: 0.38 }),
    mouth: mat('#5b1f2c', { roughness: 0.6 }),
    tongue: mat('#ff8a9c', { roughness: 0.5 }),
    cheek: mat('#ff9bb3', { roughness: 0.9, transparent: true, opacity: 0.75 }),
    pad: mat('#ffb3c6', { roughness: 0.8 }),
    line: mat('#fbf8f2', { roughness: 0.6 })
  };
  let outfit = 'sudadera';
  function setHoodie(design, species) {
    outfit = Object.hasOwn(HOODIE, design) ? design : 'sudadera';
    const defaultTop = species === 'dog' ? '#176b79' : species === 'cat' ? '#ba7042' : HOODIE.sudadera;
    const c = new THREE.Color(outfit === 'sudadera' ? defaultTop : HOODIE[outfit]);
    M.hoodie.color.copy(c);
    M.hoodieDark.color.copy(c).multiplyScalar(0.78);
  }

  const shadowed = (m) => { m.castShadow = true; return m; };
  const sphere = (r, material, s = [1, 1, 1], seg = 48) => {
    const m = shadowed(new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), material));
    m.scale.set(...s);
    return m;
  };
  function smoothProfile(sections) {
    const curve = new THREE.CatmullRomCurve3(sections.map(([radius, height]) => new THREE.Vector3(radius, height, 0)));
    return curve.getPoints(48).map(({ x, y }) => new THREE.Vector2(Math.max(0, x), y));
  }
  function sculptedMesh(profile, depth, material) {
    const mesh = shadowed(new THREE.Mesh(new THREE.LatheGeometry(profile, 48, Math.PI), material));
    mesh.scale.z = depth;
    return mesh;
  }

  // ---------- Muñeco ----------
  const root = new THREE.Group(); scene.add(root);
  const hips = new THREE.Group(); root.add(hips); // sube/baja al respirar, saltar o sentarse
  const parts = new Map(); // malla → zona tocada
  const tag = (obj, zone) => { obj.traverse((o) => { if (o.isMesh) parts.set(o, zone); }); return obj; };

  // Piernas
  const legs = [], solePads = [], streetwear = [], pandaClothes = [];
  const ankleProfile = smoothProfile([[0, -0.53], [0.15, -0.50], [0.17, -0.36], [0.18, -0.21], [0.23, 0.02], [0, 0.13]]);
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(0.44 * sx, 0.72, 0.02); hips.add(leg);
    leg.add(sculptedMesh(ankleProfile, 0.96, M.black));
    const foot = sphere(0.25, M.black, [0.97, 0.57, 1.42]);
    foot.position.set(0.025 * sx, -0.56, 0.135); foot.rotation.y = 0.12 * sx; leg.add(foot);
    pandaClothes.push(foot);
    const shorts = sculptedMesh(smoothProfile([[0, -0.26], [0.23, -0.25], [0.26, -0.15], [0.30, 0.08], [0.31, 0.27], [0, 0.30]]), 0.94, M.shorts);
    shorts.position.x = -sx * 0.047;
    const turnup = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.038, 10, 36), M.shortsCuff);
    turnup.position.set(-sx * 0.047, -0.23, 0); turnup.rotation.x = Math.PI / 2;
    leg.add(shorts, turnup); streetwear.push(shorts, turnup);
    const sneaker = new THREE.Group();
    sneaker.position.set(0.020 * sx, -0.50, 0.12);
    sneaker.rotation.y = sx * 0.20;
    const upper = sphere(0.27, M.shoe, [0.98, 0.60, 1.42]);
    const sole = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.092, 0.76, 5, 0.046), M.rubber));
    sole.position.y = -0.145;
    const toeCap = sphere(0.20, M.rubber, [1.10, 0.51, 0.73]);
    toeCap.position.set(0, -0.044, 0.24); sneaker.add(upper, sole, toeCap);
    for (let row = 0; row < 3; row++) {
      const lace = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.022, 0.045, 3, 0.01), M.rubber));
      lace.position.set(0, 0.148 - row * 0.014, 0.035 + row * 0.06);
      sneaker.add(lace);
    }
    leg.add(sneaker); streetwear.push(sneaker);
    const pads = new THREE.Group(); leg.add(pads); solePads.push(pads);
    const pad = sphere(0.13, M.pad, [1.28, 0.57, 0.4], 20); pad.position.set(0.025 * sx, -0.61, 0.435); pads.add(pad);
    for (const toeOffset of [-0.105, 0, 0.105]) {
      const toe = sphere(0.046, M.pad, [1, 0.82, 0.45], 12);
      toe.position.set(toeOffset + 0.025 * sx, -0.52, 0.423); pads.add(toe);
    }
    legs.push(tag(leg, 'pies'));
  }

  // Cuerpo con sudadera
  const torso = new THREE.Group(); torso.position.y = 0.6; hips.add(torso);
  const bodyProfile = smoothProfile([
    [0, -0.02], [0.54, 0.01], [0.65, 0.12], [0.75, 0.38], [0.72, 0.76],
    [0.79, 1.16], [0.73, 1.39], [0.47, 1.61], [0, 1.66]
  ]);
  const hoodie = sculptedMesh(bodyProfile, 0.91, M.hoodie); torso.add(hoodie);
  pandaClothes.push(hoodie);
  const hem = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.61, 0.062, 12, 48), M.hoodieDark));
  hem.position.y = 0.075; hem.rotation.x = Math.PI / 2; hem.scale.y = 0.88; torso.add(hem);
  pandaClothes.push(hem);
  const shirt = sculptedMesh(smoothProfile([
    [0, 0.17], [0.60, 0.18], [0.67, 0.28], [0.70, 0.55], [0.71, 0.79],
    [0.79, 1.16], [0.73, 1.39], [0.47, 1.61], [0, 1.66]
  ]), 0.91, M.hoodie);
  const shirtHem = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.634, 0.032, 10, 48), M.hoodieDark));
  shirtHem.position.y = 0.203; shirtHem.rotation.x = Math.PI / 2; shirtHem.scale.y = 0.90;
  torso.add(shirt, shirtHem); streetwear.push(shirt, shirtHem);
  const pocket = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.85, 0.34, 0.16, 4, 0.10), M.hoodieDark));
  pocket.position.set(0, 0.34, 0.64); pocket.rotation.x = -0.14; torso.add(pocket);
  pandaClothes.push(pocket);
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.12 : 0.27;
    starShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const star = shadowed(new THREE.Mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), M.star));
  star.scale.setScalar(0.42);
  star.position.set(-0.30, 1.0, 0.655); star.rotation.set(-0.09, -0.35, 0); torso.add(star);
  const hood = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.2, 18, 40), M.hoodieDark));
  hood.position.set(0, 1.62, -0.12); hood.rotation.x = Math.PI / 2 - 0.25; torso.add(hood);
  pandaClothes.push(hood);
  const neckline = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.455, 0.05, 12, 48), M.hoodieDark));
  neckline.position.set(0, 1.57, 0.035); neckline.rotation.x = Math.PI / 2; neckline.scale.y = 0.86;
  torso.add(neckline); streetwear.push(neckline);
  for (const sx of [-1, 1]) {
    const drawstring = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.23 * sx, 1.48, 0.56),
      new THREE.Vector3(0.26 * sx, 1.28, 0.69),
      new THREE.Vector3(0.30 * sx, 1.08, 0.69)
    ]);
    const cord = shadowed(new THREE.Mesh(new THREE.TubeGeometry(drawstring, 10, 0.019, 8, false), M.drawstring));
    torso.add(cord); pandaClothes.push(cord);
  }
  const tail = sphere(0.2, M.white); tail.position.set(0, 0.25, -0.85); torso.add(tail);
  function animalTail(points, radius) {
    const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
    const mesh = shadowed(new THREE.Mesh(new THREE.TubeGeometry(curve, 22, radius, 12, false), M.black));
    mesh.position.set(0, 0.26, -0.62);
    mesh.visible = false;
    torso.add(mesh);
    return mesh;
  }
  const dogTail = animalTail([[0, 0, 0], [0.28, 0.08, -0.26], [0.51, 0.35, -0.42], [0.60, 0.57, -0.42]], 0.11);
  const catTail = animalTail([[0, 0, 0], [0.35, 0.05, -0.25], [0.71, 0.32, -0.39], [0.83, 0.77, -0.35], [0.68, 1.03, -0.30]], 0.082);
  tag(torso, 'barriga');

  // Brazos (pivote en el hombro)
  const arms = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(0.69 * sx, 1.34, 0.12); torso.add(arm);
    const sleeve = sculptedMesh(smoothProfile([[0, -0.66], [0.18, -0.63], [0.2, -0.48], [0.22, -0.28], [0.26, -0.06], [0.18, 0.11], [0, 0.14]]), 0.91, M.hoodie);
    arm.add(sleeve);
    pandaClothes.push(sleeve);
    const cuff = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.043, 10, 32), M.hoodieDark));
    cuff.position.y = -0.59; cuff.rotation.x = Math.PI / 2; arm.add(cuff);
    pandaClothes.push(cuff);
    const paw = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.40, 0.27, 5, 0.13), M.black));
    paw.position.set(0, -0.76, 0.015); arm.add(paw);
    const thumb = sphere(0.095, M.black, [0.86, 1.46, 0.9], 18);
    thumb.position.set(-0.14 * sx, -0.71, 0.065); thumb.rotation.z = -0.34 * sx; arm.add(thumb);
    pandaClothes.push(paw, thumb);
    const shortSleeve = sculptedMesh(smoothProfile([[0, -0.38], [0.2, -0.36], [0.25, -0.24], [0.27, -0.06], [0.18, 0.10], [0, 0.14]]), 0.94, M.hoodie);
    const sleeveEdge = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.191, 0.025, 10, 36), M.hoodieDark));
    sleeveEdge.position.y = -0.34; sleeveEdge.rotation.x = Math.PI / 2;
    const forearm = sculptedMesh(smoothProfile([[0, -0.79], [0.118, -0.75], [0.15, -0.57], [0.184, -0.40], [0.172, -0.27], [0, -0.23]]), 0.95, M.black);
    const hand = new THREE.Group();
    hand.position.set(sx * 0.026, -0.76, 0.020);
    const palm = sphere(0.139, M.black, [1.05, 1.0, 0.73], 28);
    palm.position.y = -0.034; hand.add(palm);
    const digits = [];
    for (const [i, offset] of [-0.083, 0, 0.083].entries()) {
      const digit = new THREE.Group();
      digit.position.set(offset, -0.105, 0.012);
      const shape = sphere(i === 1 ? 0.068 : 0.061, M.black, [0.83, 1.54, 0.80], 18);
      shape.position.y = -0.054; digit.add(shape); hand.add(digit); digits.push(digit);
    }
    const sideThumb = sphere(0.060, M.black, [0.92, 1.52, 0.91], 18);
    sideThumb.position.set(-0.127 * sx, -0.028, 0.042);
    sideThumb.rotation.z = -0.57 * sx;
    hand.add(sideThumb);
    arm.add(shortSleeve, sleeveEdge, forearm, hand);
    streetwear.push(shortSleeve, sleeveEdge, forearm, hand);
    arm.userData.hand = hand;
    arm.userData.digits = digits;
    arm.userData.side = sx;
    arms.push(tag(arm, 'barriga'));
  }
  streetwear.forEach((mesh) => { mesh.visible = false; });

  // Cabeza (pivote en el cuello)
  const neck = new THREE.Group(); neck.position.y = 2.05; root.add(neck);
  const head = new THREE.Group(); head.position.y = 0.96; head.scale.setScalar(1.07); neck.add(head);
  const crest = {
    panda: { depth: 0.88, profile: smoothProfile([[0, -0.94], [0.43, -0.88], [0.71, -0.66], [0.96, -0.39], [1.04, -0.10], [1.01, 0.24], [0.88, 0.62], [0.62, 0.87], [0, 1.02]]) },
    dog: { depth: 0.87, profile: smoothProfile([[0, -0.89], [0.34, -0.87], [0.62, -0.69], [0.81, -0.42], [0.91, -0.12], [0.91, 0.27], [0.72, 0.61], [0.46, 0.76], [0, 0.84]]) },
    cat: { depth: 0.82, profile: smoothProfile([[0, -0.83], [0.38, -0.79], [0.64, -0.63], [0.88, -0.36], [0.98, -0.12], [0.95, 0.18], [0.83, 0.51], [0.62, 0.69], [0, 0.80]]) }
  };
  const gaussian = (x, y, wx, wy) => Math.exp(-((x / wx) ** 2 + (y / wy) ** 2));
  function faceDepth(x, y, z, kind) {
    if (kind === 'panda') return z;
    const dog = kind === 'dog';
    const snout = gaussian(x, y + (dog ? 0.34 : 0.32), dog ? 0.47 : 0.41, dog ? 0.25 : 0.22);
    const sockets = gaussian(Math.abs(x) - 0.39, y - 0.085, 0.24, 0.22);
    const front = THREE.MathUtils.smoothstep(z, 0.25, 0.72);
    return z + front * (snout * (dog ? 0.29 : 0.128) - sockets * 0.07);
  }
  function sculptHead(kind) {
    const { profile, depth } = crest[kind];
    const mesh = sculptedMesh(profile, depth, kind === 'panda' ? M.white : M.paintedFur);
    if (kind === 'panda') return mesh;
    mesh.scale.z = 1;
    const verts = mesh.geometry.attributes.position;
    const dog = kind === 'dog';
    const base = new THREE.Color(dog ? '#c58b51' : '#777588');
    const light = new THREE.Color(dog ? '#efc99c' : '#d2beb4');
    const dark = new THREE.Color(dog ? '#a16a3c' : '#494559');
    const color = new THREE.Color();
    const colors = [];
    for (let i = 0; i < verts.count; i++) {
      const x = verts.getX(i), y = verts.getY(i), z = verts.getZ(i) * depth;
      const front = THREE.MathUtils.smoothstep(z, 0.15, 0.72);
      const snout = gaussian(x, y + 0.43, dog ? 0.64 : 0.56, 0.39) * front;
      const stripe = dog ? gaussian(x, y - 0.33, 0.20, 0.38) * front * 0.18
        : gaussian(Math.abs(x) - 0.72, y - (0.06 + Math.abs(x) * 0.32), 0.26, 0.08) * front * 0.55;
      color.copy(base).lerp(light, THREE.MathUtils.smoothstep(snout, 0.12, 0.78) * 0.96);
      color.lerp(dark, stripe + THREE.MathUtils.smoothstep(y, 0.34, 0.83) * 0.24);
      colors.push(color.r, color.g, color.b);
      verts.setZ(i, faceDepth(x, y, z, kind));
    }
    mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
    return mesh;
  }
  const skulls = Object.fromEntries(Object.keys(crest).map((kind) => [kind, sculptHead(kind)]));
  Object.entries(skulls).forEach(([kind, mesh]) => { mesh.visible = kind === 'panda'; head.add(mesh); });
  function surfaceZ(x, y, kind) {
    const { profile, depth } = crest[kind];
    const i = Math.max(1, profile.findIndex((point) => point.y >= y));
    const low = profile[i - 1], high = profile[i];
    const gradient = (high.x - low.x) / (high.y - low.y);
    const radius = low.x + (y - low.y) * gradient;
    return faceDepth(x, y, Math.sqrt(Math.max(radius * radius - x * x, 0.02)) * depth, kind);
  }
  // Sitúa la expresión sobre el volumen de cada hocico y cada frente.
  const face = (x, y, push = 0, kind = 'panda') => {
    const z = surfaceZ(x, y, kind);
    const delta = 0.01;
    const n = new THREE.Vector3(
      surfaceZ(x - delta, y, kind) - surfaceZ(x + delta, y, kind),
      surfaceZ(x, y - delta, kind) - surfaceZ(x, y + delta, kind),
      2 * delta
    ).normalize();
    return { p: new THREE.Vector3(x, y, z).addScaledVector(n, push), n };
  };
  function placeFeature(obj, x, y, push, kind) {
    const { p, n } = face(x, y, push, kind);
    obj.position.copy(p);
    obj.lookAt(p.clone().add(n));
  }
  const stick = (obj, x, y, push) => {
    placeFeature(obj, x, y, push, 'panda');
    head.add(obj);
    return obj;
  };

  function paintEyeMark(side) {
    const shape = new THREE.Shape();
    shape.moveTo(0.09, 0.15);
    shape.bezierCurveTo(0.13, 0.41, 0.48, 0.49, 0.65, 0.29);
    shape.bezierCurveTo(0.79, 0.10, 0.65, -0.14, 0.43, -0.27);
    shape.bezierCurveTo(0.24, -0.34, 0.08, -0.12, 0.09, 0.15);
    const border = shape.getSpacedPoints(40);
    const center = new THREE.Vector2(0.38, 0.08);
    const positions = [], indices = [], uvs = [];
    function vertex(x, y) {
      const { p } = face(x * side, y, 0.014);
      positions.push(p.x, p.y, p.z);
      uvs.push(x, y + 0.5);
    }
    vertex(center.x, center.y);
    for (let ring = 1; ring <= 8; ring++) {
      const offset = positions.length / 3;
      for (const point of border) {
        vertex(lerp(center.x, point.x, ring / 8), lerp(center.y, point.y, ring / 8));
      }
      for (let i = 0; i < border.length - 1; i++) {
        const current = offset + i;
        if (ring === 1) indices.push(0, current, current + 1);
        else {
          const previous = current - border.length;
          indices.push(previous, current, current + 1, previous, current + 1, previous + 1);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mark = new THREE.Mesh(geometry, M.faceMark);
    head.add(mark);
    return mark;
  }

  const ears = [];
  const speciesEars = { dog: [], cat: [] };
  function catEar(material, size, depth) {
    const outline = new THREE.Shape();
    outline.moveTo(-0.26, 0); outline.quadraticCurveTo(-0.24, 0.39, -0.11, 0.61);
    outline.quadraticCurveTo(-0.055, 0.68, 0.018, 0.59);
    outline.quadraticCurveTo(0.24, 0.34, 0.29, 0); outline.closePath();
    const mesh = shadowed(new THREE.Mesh(new THREE.ExtrudeGeometry(outline, {
      depth, bevelSize: 0.052, bevelThickness: 0.044, bevelSegments: 3
    }), material));
    mesh.scale.setScalar(size);
    return mesh;
  }
  for (const sx of [-1, 1]) {
    const ear = new THREE.Group(); ear.position.set(0.72 * sx, 0.76, -0.05); ear.rotation.z = -0.35 * sx; head.add(ear);
    const e = sphere(0.31, M.black, [0.92, 1.11, 0.6]); e.position.y = 0.12; ear.add(e);
    const inset = sphere(0.20, M.ear, [0.86, 1.07, 0.28]); inset.position.set(0, 0.13, 0.15); ear.add(inset);
    ears.push(ear);
    const dog = new THREE.Group(); dog.position.set(0.77 * sx, 0.41, -0.10); dog.rotation.set(-0.26, 0.21 * sx, 0.28 * sx);
    const flap = sculptedMesh(smoothProfile([[0, -0.78], [0.16, -0.73], [0.24, -0.56], [0.23, -0.29], [0.185, -0.02], [0.16, 0.22], [0, 0.28]]), 0.67, M.black);
    dog.add(flap); head.add(dog); dog.visible = false; speciesEars.dog.push(dog);
    const cat = new THREE.Group(); cat.position.set(0.60 * sx, 0.49, -0.08); cat.rotation.z = -0.35 * sx;
    const shell = catEar(M.black, 1, 0.14);
    const inner = catEar(M.ear, 0.69, 0.018); inner.position.set(0.005, 0.06, 0.16);
    cat.add(shell, inner); head.add(cat); cat.visible = false; speciesEars.cat.push(cat);
  }

  const eyes = [];
  for (const sx of [-1, 1]) {
    const mark = paintEyeMark(sx);
    const eye = new THREE.Group();
    stick(eye, 0.4 * sx, 0.1, 0.02);
    const rimEye = sphere(0.208, M.black, [1, 1.06, 0.35], 32); eye.add(rimEye);
    const white = sphere(0.189, M.eye, [1, 1.04, 0.31], 32); white.position.z = 0.027; eye.add(white);
    const gaze = new THREE.Group(); gaze.position.z = 0.072; eye.add(gaze);
    const iris = sphere(0.143, M.iris, [1, 1.07, 0.22], 32); gaze.add(iris);
    const pupil = sphere(0.093, M.pupil, [1, 1.1, 0.22], 24); pupil.position.z = 0.027; gaze.add(pupil);
    const shine = sphere(0.026, M.shine, [1, 1, 0.5], 12); shine.position.set(-0.039, 0.056, 0.036); gaze.add(shine);
    const glint = sphere(0.012, M.shine, [1, 1, 0.5], 12); glint.position.set(0.045, -0.041, 0.034); gaze.add(glint);
    const closed = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.024, 8, 20, Math.PI), M.line); // ojo feliz ^‿^
    closed.position.z = 0.05; closed.visible = false; eye.add(closed);
    const lid = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.024, 8, 20, Math.PI), M.line); // ojo dormido ‿
    lid.rotation.z = Math.PI; lid.position.set(0, 0.03, 0.05); lid.visible = false; eye.add(lid);
    const brow = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.115, -0.02, 0), new THREE.Vector3(0, 0.07, 0.024), new THREE.Vector3(0.115, 0, 0)
    ), 14, 0.027, 8, false), M.black);
    brow.visible = false;
    stick(brow, 0.42 * sx, 0.40, 0.016);
    eyes.push({ eye, white, rimEye, gaze, pupil, closed, lid, brow, mark, sx });
  }

  const chin = sphere(0.26, M.white, [1.06, 0.61, 0.57]);
  stick(chin, 0, -0.45, -0.044);
  const pandaMuzzle = [chin];
  for (const sx of [-1, 1]) {
    const muzzle = sphere(0.23, M.white, [1.12, 0.64, 0.53]);
    stick(muzzle, sx * 0.118, -0.30, 0.025);
    muzzle.rotateZ(sx * 0.19);
    pandaMuzzle.push(muzzle);
  }
  const noseShape = new THREE.Shape();
  noseShape.moveTo(0, -0.065);
  noseShape.bezierCurveTo(-0.09, -0.064, -0.16, 0.028, -0.12, 0.061);
  noseShape.bezierCurveTo(-0.08, 0.104, 0.08, 0.104, 0.12, 0.061);
  noseShape.bezierCurveTo(0.16, 0.028, 0.09, -0.064, 0, -0.065);
  const nose = shadowed(new THREE.Mesh(new THREE.ExtrudeGeometry(noseShape, {
    depth: 0.048, bevelEnabled: true, bevelSize: 0.027, bevelThickness: 0.025, bevelSegments: 4
  }), M.nose));
  stick(nose, 0, -0.212, 0.105);
  const mouth = new THREE.Group(); stick(mouth, 0, -0.43, 0.125);
  const smileCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.105, 0, 0), new THREE.Vector3(0, 0.124, 0.01), new THREE.Vector3(0.105, 0, 0)
  );
  const smile = new THREE.Mesh(new THREE.TubeGeometry(smileCurve, 20, 0.019, 8, false), M.nose);
  smile.rotation.z = Math.PI; mouth.add(smile);
  const open = new THREE.Group(); mouth.add(open);
  const smileOpening = new THREE.Shape();
  smileOpening.moveTo(-0.175, 0.052);
  smileOpening.quadraticCurveTo(0, 0.009, 0.175, 0.052);
  smileOpening.bezierCurveTo(0.135, -0.150, -0.135, -0.150, -0.175, 0.052);
  const opening = new THREE.Mesh(new THREE.ShapeGeometry(smileOpening), M.mouth);
  open.add(opening);
  const tongue = sphere(0.076, M.tongue, [1.15, 0.47, 0.24], 20);
  tongue.position.set(0.016, -0.064, 0.016); open.add(tongue);
  const teethLine = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.135, 0.034, 0.013), new THREE.Vector3(0, -0.012, 0.028), new THREE.Vector3(0.135, 0.034, 0.013)
  );
  const teeth = new THREE.Mesh(new THREE.TubeGeometry(teethLine, 28, 0.021, 8, false), M.star);
  open.add(teeth);
  const cheeks = [];
  const whiskers = new THREE.Group();
  head.add(whiskers);
  for (const sx of [-1, 1]) {
    const c = sphere(0.15, M.cheek, [1.1, 0.62, 0.3], 20); stick(c, 0.66 * sx, -0.24, 0.0); cheeks.push(c);
    for (const row of [-1, 0, 1]) {
      const y = -0.31 + row * 0.043;
      const start = face(sx * 0.25, y, 0.019, 'cat').p;
      const curve = new THREE.QuadraticBezierCurve3(start,
        new THREE.Vector3(sx * 0.50, y + row * 0.055, start.z + 0.045),
        new THREE.Vector3(sx * 0.84, y + row * 0.115 - 0.035, start.z - 0.14));
      whiskers.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.008, 5, false), M.line));
    }
  }
  whiskers.visible = false;
  tag(head, 'cabeza');

  // ---------- Accesorios ----------
  const slots = { head: new THREE.Group(), eyes: new THREE.Group(), neck: new THREE.Group() };
  head.add(slots.head); head.add(slots.eyes); neck.add(slots.neck);
  const BUILD = {
    cap() {
      const g = new THREE.Group(), blue = mat('#3cc3ea', { roughness: 0.6 });
      const dome = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.78, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), blue));
      dome.scale.set(1.0, 0.6, 1.0); g.add(dome);
      const brim = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 32), mat('#2aa5cc', { roughness: 0.6 })));
      brim.scale.set(0.95, 1, 1.15); brim.position.set(0, 0.02, 0.66); g.add(brim);
      const s = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.03, bevelEnabled: false }), M.star);
      s.scale.setScalar(0.5); s.position.set(0, 0.27, 0.66); s.rotation.x = -0.75; g.add(s);
      g.position.set(0, 0.8, -0.02); g.rotation.x = -0.18;
      return g;
    },
    hat() {
      const g = new THREE.Group(), dark = mat('#2b2442', { roughness: 0.55 });
      const brim = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.06, 40), dark)); g.add(brim);
      const top = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.72, 40), dark)); top.position.y = 0.38; g.add(top);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.505, 0.51, 0.14, 40), mat('#e94b5f', { roughness: 0.5 })); band.position.y = 0.1; g.add(band);
      g.position.set(0.12, 0.88, 0); g.rotation.z = -0.14;
      return g;
    },
    crown() {
      const g = new THREE.Group(), gold = mat('#f6c443', { metalness: 0.75, roughness: 0.28 });
      const ring = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.48, 0.3, 40, 1, true), gold)); ring.material.side = THREE.DoubleSide; g.add(ring);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spike = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 12), gold));
        spike.position.set(Math.sin(a) * 0.5, 0.28, Math.cos(a) * 0.5); g.add(spike);
        const gem = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), mat(i % 2 ? '#4cc3ff' : '#ff4d7a', { roughness: 0.1 }));
        gem.position.set(Math.sin(a) * 0.53, 0.02, Math.cos(a) * 0.53); g.add(gem);
      }
      g.position.set(0, 0.92, -0.02);
      return g;
    },
    bow() {
      const g = new THREE.Group(), pink = mat('#ff6fae', { roughness: 0.55 });
      for (const sx of [-1, 1]) {
        const wing = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.34, 20), pink));
        wing.rotation.z = (Math.PI / 2) * sx; wing.position.x = -0.17 * sx; wing.scale.z = 0.55; g.add(wing);
      }
      g.add(sphere(0.1, pink, [1, 1, 0.8], 16));
      g.position.set(0.55, 0.78, 0.25); g.rotation.set(-0.2, 0.3, -0.45);
      return g;
    },
    glasses() {
      const g = new THREE.Group(), frame = mat('#18141f', { roughness: 0.3 });
      const lens = new THREE.MeshStandardMaterial({ color: '#1d2440', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.82 });
      for (const sx of [-1, 1]) {
        const ring = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 10, 32), frame)); ring.position.x = 0.4 * sx; g.add(ring);
        const glass = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), lens); glass.position.set(0.4 * sx, 0, 0.005); g.add(glass);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.55), frame); arm.position.set(0.6 * sx, 0.02, -0.28); g.add(arm);
      }
      const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 8), frame); bridge.rotation.z = Math.PI / 2; bridge.position.y = 0.04; g.add(bridge);
      const { p } = face(0, 0.1, 0.16); g.position.copy(p);
      return g;
    },
    scarf() {
      const g = new THREE.Group(), red = mat('#e8505b', { roughness: 0.85 });
      const ring = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.19, 18, 40), red)); ring.rotation.x = Math.PI / 2; g.add(ring);
      const tailEnd = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.62, 0.12, 3, 0.05), red)); tailEnd.position.set(0.38, -0.38, 0.6); tailEnd.rotation.set(0.25, 0, 0.15); g.add(tailEnd);
      for (const y of [-0.22, -0.5]) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.06, 0.13), mat('#ffffff')); stripe.position.set(0.38 + y * 0.12, -0.38 + y + 0.36, 0.6); stripe.rotation.set(0.25, 0, 0.15); g.add(stripe);
      }
      g.position.y = -0.02;
      return g;
    }
  };
  const wearing = { head: '', eyes: '', neck: '' };
  function setWear(w) {
    for (const slot of ['head', 'eyes', 'neck']) {
      const id = (w && w[slot]) || '';
      if (id === wearing[slot]) continue;
      wearing[slot] = id;
      slots[slot].clear();
      if (id && BUILD[id]) slots[slot].add(tag(BUILD[id](), 'cabeza'));
    }
  }

  // ---------- Estado y animación ----------
  const cur = { nod: 0, tilt: 0, yawHead: 0, pitchHead: 0, yaw: 0, sit: 0, armL: 0.05, armR: 0.05, armIn: 0, ears: 0, eyes: 1, happy: 0, lookX: 0, lookY: 0 };
  let pose = 'sonriendo', energy = 100, species = 'panda';
  let anim = null; // { kind, t0, dur }
  let blinkAt = 0, blinkT = -1, idleAt = 0, idle = null;
  const pointer = { x: 0, y: 0, at: 0 };
  const roomLight = {
    living: '#fff1dc', kitchen: '#ffe4bd', bathroom: '#dffdf5', bedroom: '#f2dcff',
    games: '#ffdfc6', wardrobe: '#ffe4cf'
  };
  function setSpecies(next) {
    species = next;
    const dog = next === 'dog', cat = next === 'cat';
    const panda = !dog && !cat;
    streetwear.forEach((mesh) => { mesh.visible = !panda; });
    pandaClothes.forEach((mesh) => { mesh.visible = panda; });
    M.shorts.color.set(dog ? '#b19d73' : '#405b78');
    M.shortsCuff.color.set(dog ? '#d4bd91' : '#799ab5');
    M.shoe.color.set(dog ? '#294653' : '#804f53');
    Object.entries(skulls).forEach(([kind, mesh]) => { mesh.visible = kind === next; });
    pandaMuzzle.forEach((mesh) => { mesh.visible = panda; });
    M.black.color.set(dog ? '#9b633b' : cat ? '#5b556c' : '#28212b');
    M.ear.color.set(dog ? '#a57459' : cat ? '#9e767f' : '#78525e');
    M.iris.color.set(cat ? '#8a9d69' : '#815333');
    M.nose.color.set(dog ? '#2e2523' : cat ? '#61424b' : '#17131c');
    M.line.color.set(panda ? '#fbf8f2' : dog ? '#6e452f' : '#51455d');
    M.pad.color.set(dog ? '#92654e' : cat ? '#a57984' : '#ffb3c6');
    head.scale.set(cat ? 1.045 : 1.07, dog ? 1.13 : 1.08, dog ? 1.12 : 1);
    torso.scale.set(cat ? 0.90 : dog ? 1.03 : 1, 1, cat ? 0.93 : 1);
    ears.forEach((ear) => { ear.visible = !dog && !cat; });
    speciesEars.dog.forEach((ear) => { ear.visible = dog; });
    speciesEars.cat.forEach((ear) => { ear.visible = cat; });
    for (const e of eyes) {
      e.mark.visible = panda;
      placeFeature(e.eye, (dog ? 0.37 : 0.40) * e.sx, cat ? 0.085 : 0.10, 0.052, next);
      e.eye.rotation.x *= 0.22;
      e.eye.rotateZ(cat ? e.sx * 0.16 : 0);
      e.eye.scale.set(cat ? 1.16 : 1.10, cat ? 1.09 : 1.23, 0.92);
      e.pupil.scale.x = cat ? 0.83 : 1;
      placeFeature(e.brow, (dog ? 0.38 : 0.42) * e.sx, dog ? 0.34 : 0.32, 0.013, next);
    }
    whiskers.visible = cat;
    placeFeature(nose, 0, dog ? -0.290 : -0.244, dog ? 0.038 : 0.032, next);
    nose.scale.set(dog ? 1.03 : 0.72, dog ? 0.83 : 0.70, dog ? 0.92 : 0.75);
    placeFeature(mouth, 0, dog ? -0.44 : -0.39, 0.112, next);
    mouth.rotation.x *= 0.6;
    mouth.scale.set(dog ? 1.33 : 1.15, 1.12, 1);
    tail.visible = !dog && !cat;
    dogTail.visible = dog;
    catTail.visible = cat;
  }

  function set(o) {
    if (['dog', 'cat', 'panda'].includes(o.species) && species !== o.species) setSpecies(o.species);
    if (o.design) setHoodie(o.design, species);
    if (o.wear) setWear(o.wear);
    if (typeof o.energy === 'number') energy = o.energy;
    if (o.room) key.color.set(roomLight[o.room] || roomLight.living);
    if (o.pose && o.pose !== pose) { pose = POSES[o.pose] ? o.pose : 'sonriendo'; }
    wake();
  }
  function play(kind) {
    if (reduced()) return;
    anim = { kind, t0: performance.now(), dur: kind === 'hop' ? 650 : kind === 'giggle' ? 900 : 800 };
    wake();
  }
  // Toque: devuelve la zona y lanza una reacción corta.
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function hit(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect();
    if (!r.width) return null;
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObject(root, true);
    const visibleHit = hits.find(({ object }) => {
      for (let mesh = object; mesh && mesh !== root; mesh = mesh.parent) if (!mesh.visible) return false;
      return true;
    });
    return visibleHit ? parts.get(visibleHit.object) || 'barriga' : null;
  }
  function poke(clientX, clientY) {
    const zone = hit(clientX, clientY);
    if (zone === 'cabeza') play('wobble');
    else if (zone === 'pies') play('hop');
    else if (zone) play('giggle');
    return zone;
  }
  // Rectángulo en pantalla de la boca (para soltar la comida) y del muñeco entero.
  const tmp = new THREE.Vector3();
  function screenOf(v) {
    const r = renderer.domElement.getBoundingClientRect();
    tmp.copy(v).project(camera);
    return { x: r.left + ((tmp.x + 1) / 2) * r.width, y: r.top + ((1 - tmp.y) / 2) * r.height };
  }
  function mouthPoint() { return screenOf(mouth.getWorldPosition(new THREE.Vector3())); }
  function bounds() {
    const box = new THREE.Box3().setFromObject(root);
    const pts = [[box.min.x, box.min.y], [box.max.x, box.max.y], [box.min.x, box.max.y], [box.max.x, box.min.y]].map(([x, y]) => screenOf(new THREE.Vector3(x, y, 0.5)));
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  }

  const onMove = (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.at = performance.now(); };
  window.addEventListener('pointermove', onMove, { passive: true });

  function step(now, dt) {
    const P = POSES[pose] || {};
    const still = reduced();
    const t = now / 1000;
    const k = Math.min(1, dt * (still ? 20 : 8)); // suavizado hacia la pose

    // Micro-acciones de mascota cuando está tranquilo: mirar a un lado, mover una oreja, rascarse, bostezar.
    if (!still && pose === 'sonriendo' && !anim && now > idleAt) {
      const opts = energy < 35 ? ['bostezo', 'mirar', 'oreja'] : ['mirar', 'oreja', 'rascar', 'mirar'];
      idle = { kind: opts[Math.floor(Math.random() * opts.length)], t0: now, dur: 1600, side: Math.random() < 0.5 ? -1 : 1 };
      idleAt = now + 5000 + Math.random() * 5000;
    }
    if (idle && (now - idle.t0 > idle.dur || pose !== 'sonriendo')) idle = null;
    const ip = idle ? Math.sin(Math.min(1, (now - idle.t0) / idle.dur) * Math.PI) : 0;

    // Mirada: sigue al puntero si se movió hace poco; si no, mira al frente.
    let lx = 0, ly = 0;
    if (!still && !host.inert && pose !== 'durmiendo' && pose !== 'espaldas' && now - pointer.at < 4000) {
      const r = renderer.domElement.getBoundingClientRect();
      const hp = screenOf(head.getWorldPosition(new THREE.Vector3()));
      lx = THREE.MathUtils.clamp((pointer.x - hp.x) / (r.width * 0.9), -1, 1);
      ly = THREE.MathUtils.clamp((pointer.y - hp.y) / (r.height * 0.9), -1, 1);
    }
    if (idle && idle.kind === 'mirar') lx = idle.side * ip;
    cur.lookX = lerp(cur.lookX, lx, k); cur.lookY = lerp(cur.lookY, ly, k);

    const want = {
      nod: (P.nod || 0) + cur.lookY * 0.12 + (idle && idle.kind === 'bostezo' ? -0.25 * ip : 0),
      tilt: (P.tilt || 0) + (idle && idle.kind === 'rascar' ? 0.15 * ip : 0),
      yawHead: cur.lookX * 0.45,
      yaw: P.yaw || 0,
      sit: P.sit || 0,
      armL: P.armL !== undefined ? P.armL : 0.05,
      armR: P.armR !== undefined ? P.armR : 0.05,
      armIn: P.armIn || 0,
      ears: P.ears || 0,
      eyes: P.eyes !== undefined ? P.eyes : 1,
      happy: P.happy || 0
    };
    if (idle && idle.kind === 'rascar') want.armR = -2.6 * ip;
    if (idle && idle.kind === 'bostezo') { want.eyes = 1 - ip * 0.8; want.armL = want.armR = -0.6 * ip; }
    for (const key of Object.keys(want)) cur[key] = lerp(cur[key], want[key], k);

    // Respiración y salto
    const breath = still ? 0 : Math.sin(t * (pose === 'durmiendo' ? 1.4 : 2.4)) * (pose === 'durmiendo' ? 0.035 : 0.018);
    let jump = 0, squash = 0, shake = 0, wob = 0;
    if (anim) {
      const p = (now - anim.t0) / anim.dur;
      if (p >= 1) anim = null;
      else if (anim.kind === 'hop') { jump = Math.sin(p * Math.PI) * 0.55; squash = p < 0.15 ? -Math.sin(p / 0.15 * Math.PI) * 0.12 : p > 0.85 ? -Math.sin((p - 0.85) / 0.15 * Math.PI) * 0.1 : 0.05; }
      else if (anim.kind === 'giggle') { shake = Math.sin(p * 40) * 0.06 * (1 - p); squash = Math.sin(p * 20) * 0.04 * (1 - p); }
      else if (anim.kind === 'wobble') { wob = Math.sin(p * 18) * 0.22 * (1 - ease(p)); }
    }
    const wiggle = P.wiggle && !still ? Math.sin(t * 9) * 0.12 : 0;

    root.rotation.y = cur.yaw + shake * 2;
    root.position.y = jump;
    root.position.x = Math.sin(t * 9) * (P.wiggle && !still ? 0.06 : 0);
    dogTail.rotation.y = !still && pose !== 'durmiendo' ? Math.sin(t * 7) * 0.23 : 0;
    catTail.rotation.y = !still && pose !== 'durmiendo' ? Math.sin(t * 2) * 0.16 : 0;
    hips.position.y = -cur.sit * 0.42 + breath;
    hips.scale.set(1 - squash * 0.6, 1 + squash, 1 - squash * 0.6);
    torso.rotation.z = wiggle + shake + (species === 'cat' ? -0.052 : 0.038) * (1 - cur.sit);
    for (const [i, leg] of legs.entries()) {
      leg.rotation.x = -cur.sit * 1.17;
      leg.position.z = 0.02 + cur.sit * 0.12;
      leg.rotation.z = (i ? -1 : 1) * cur.sit * 0.12;
      solePads[i].visible = species === 'panda' && cur.sit > 0.50;
    }
    neck.position.y = 2.05 - cur.sit * 0.42 + breath * 1.4;
    neck.rotation.set(cur.nod, cur.yawHead, cur.tilt + wob + wiggle * 0.6);

    // Brazos
    const wave = P.wave && !still ? Math.sin(t * 10) * 0.35 : 0;
    const chew = P.mouth === 'chew' && !still ? Math.sin(t * 12) * 0.08 : 0;
    const rub = P.rub && !still ? Math.sin(t * 7) * 0.25 : 0;
    for (const arm of arms) {
      const left = arm.userData.side < 0;
      let x = left ? cur.armL : cur.armR, z = (left ? -1 : 1) * (0.32 - cur.armIn * 0.6);
      if (!left && P.wave) { x = -2.50; z = species === 'panda' ? -0.45 + wave : 0.95 + wave; }
      if (!left && P.rub) { x = -0.9; z = 0.75 + rub; }
      if (P.mouth === 'chew') x += chew;
      if (pose === 'feliz' && !still) x += Math.sin(t * 8 + (left ? 0 : 1.5)) * 0.25;
      arm.rotation.set(x, 0, z + (left ? -1 : 1) * (idle && idle.kind === 'bostezo' ? 0.6 * ip : 0));
      const waving = !left && !!P.wave;
      const hand = arm.userData.hand;
      hand.rotation.set(waving ? -0.28 : 0.18, waving ? 0.2 : 0, waving ? wave * 0.55 : 0);
      arm.userData.digits.forEach((finger, i) => { finger.rotation.z = (i - 1) * (waving ? 0.24 : 0.065); });
    }

    // Orejas
    for (const [i, ear] of ears.entries()) {
      const sx = i ? 1 : -1;
      const twitch = idle && idle.kind === 'oreja' && i === (idle.side > 0 ? 1 : 0) ? Math.sin((now - idle.t0) / 60) * 0.25 * ip : 0;
      ear.rotation.z = -0.35 * sx + cur.ears * 0.9 * sx + twitch;
      speciesEars.dog[i].rotation.z = 0.28 * sx - cur.ears * 0.42 * sx + twitch;
      speciesEars.cat[i].rotation.z = -0.35 * sx + cur.ears * 0.52 * sx + twitch;
    }

    // Ojos: parpadeo, felicidad, sueño y tristeza.
    if (!still && blinkT < 0 && now > blinkAt) { blinkT = now; blinkAt = now + 2200 + Math.random() * 3200; }
    let blink = 1;
    if (blinkT >= 0) { const b = (now - blinkT) / 160; blink = b >= 1 ? 1 : 1 - Math.sin(b * Math.PI); if (b >= 1) blinkT = -1; }
    const sleepy = pose === 'durmiendo';
    slots.eyes.visible = !sleepy;
    const happyEyes = cur.happy > 0.83 && !sleepy;
    for (const e of eyes) {
      const open = Math.max(0.06, cur.eyes * blink);
      e.white.visible = e.rimEye.visible = e.gaze.visible = !happyEyes && !sleepy;
      e.closed.visible = happyEyes;
      e.lid.visible = sleepy;
      e.white.scale.y = 1.04 * open;
      e.rimEye.scale.y = 1.06 * open;
      e.gaze.scale.y = open;
      e.gaze.position.x = cur.lookX * 0.043;
      e.gaze.position.y = -cur.lookY * 0.04 * open;
      e.brow.visible = !sleepy && (species !== 'panda' || !!P.brows);
      e.brow.rotation.z = P.brows ? -0.27 * e.sx : species === 'cat' ? -0.11 * e.sx : 0.10 * e.sx;
    }

    // Boca
    const mouthKind = P.mouth || (idle && idle.kind === 'bostezo' && ip > 0.3 ? 'yawn' : species === 'panda' ? 'smile' : 'grin');
    smile.visible = mouthKind === 'smile' || mouthKind === 'frown';
    smile.rotation.z = mouthKind === 'frown' ? 0 : Math.PI;
    smile.position.y = mouthKind === 'frown' ? -0.07 : 0;
    open.visible = !smile.visible;
    teeth.visible = mouthKind === 'grin' || mouthKind === 'open';
    let ms = 1;
    if (mouthKind === 'chew') ms = 0.35 + Math.abs(Math.sin(t * 9)) * (still ? 0.3 : 0.75);
    else if (mouthKind === 'o') ms = 0.55;
    else if (mouthKind === 'yawn') ms = 1.5 * ip;
    else if (mouthKind === 'grin') ms = 0.66;
    open.scale.set(mouthKind === 'o' ? 0.6 : 1, ms, 1);
    for (const c of cheeks) c.material.opacity = species === 'panda' ? 0.55 + cur.happy * 0.35 : cur.happy * 0.22;
  }

  // ---------- Bucle ----------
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
    info() { return { pose, species, design: outfit, wear: { head: slots.head.children.length ? wearing.head : '', eyes: slots.eyes.children.length ? wearing.eyes : '', neck: slots.neck.children.length ? wearing.neck : '' } }; },
    renderOnce() { step(performance.now(), 0.016); renderer.render(scene, camera); },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', wake);
      fur.dispose(); knit.dispose();
      renderer.dispose(); renderer.domElement.remove();
    }
  };
}

window.NovaPexy3D = { create };
window.dispatchEvent(new Event('nova-pexy3d-ready'));
