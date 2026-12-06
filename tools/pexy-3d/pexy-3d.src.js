// Panda 3D de Pexy (fuente). Se empaqueta con «npm run build:pexy3d» en renderer/vendor/pexy-3d.js
// como script clásico: la CSP del launcher no permite módulos de otro origen ni eval.
// Expone window.NovaPexy3D.create(host, opciones) → instancia o null si no hay WebGL.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const HOODIE = { sudadera: '#7b4fe0', rosa: '#f06aa8', menta: '#2fbf98', sol: '#f2a922' };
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
  scene.add(new THREE.HemisphereLight('#ffffff', '#c9b6ff', 1.25));
  const key = new THREE.DirectionalLight('#fff4e6', 2.4);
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
  const M = {
    white: mat('#fbf8f2', { roughness: 0.9 }),
    black: mat('#2a2630', { roughness: 0.85 }),
    hoodie: mat(HOODIE.sudadera, { roughness: 0.72 }),
    hoodieDark: mat(HOODIE.sudadera, { roughness: 0.75 }),
    star: mat('#ffffff', { roughness: 0.5 }),
    eye: mat('#ffffff', { roughness: 0.25 }),
    pupil: mat('#120e18', { roughness: 0.15 }),
    shine: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    nose: mat('#17131c', { roughness: 0.25 }),
    mouth: mat('#5b1f2c', { roughness: 0.6 }),
    tongue: mat('#ff8a9c', { roughness: 0.5 }),
    cheek: mat('#ff9bb3', { roughness: 0.9, transparent: true, opacity: 0.75 }),
    pad: mat('#ffb3c6', { roughness: 0.8 }),
    line: mat('#fbf8f2', { roughness: 0.6 })
  };
  function setHoodie(design) {
    const c = new THREE.Color(HOODIE[design] || HOODIE.sudadera);
    M.hoodie.color.copy(c);
    M.hoodieDark.color.copy(c).multiplyScalar(0.78);
  }

  const shadowed = (m) => { m.castShadow = true; return m; };
  const sphere = (r, material, s = [1, 1, 1], seg = 48) => {
    const m = shadowed(new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), material));
    m.scale.set(...s);
    return m;
  };
  const capsule = (r, h, material) => shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(r, h, 10, 24), material));

  // ---------- Muñeco ----------
  const root = new THREE.Group(); scene.add(root);
  const hips = new THREE.Group(); root.add(hips); // sube/baja al respirar, saltar o sentarse
  const parts = new Map(); // malla → zona tocada
  const tag = (obj, zone) => { obj.traverse((o) => { if (o.isMesh) parts.set(o, zone); }); return obj; };

  // Piernas
  const legs = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(0.44 * sx, 0.72, 0.02); hips.add(leg);
    const l = capsule(0.33, 0.42, M.black); l.position.y = -0.38; leg.add(l);
    const pad = sphere(0.17, M.pad, [1, 1, 0.35], 24); pad.position.set(0, -0.62, 0.3); pad.rotation.x = 0.5; leg.add(pad);
    legs.push(tag(leg, 'pies'));
  }

  // Cuerpo con sudadera
  const torso = new THREE.Group(); torso.position.y = 0.6; hips.add(torso);
  const belly = sphere(1, M.hoodie, [0.98, 1.05, 0.88]); belly.position.y = 0.72; torso.add(belly);
  const pocket = shadowed(new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.42, 0.2, 4, 0.1), M.hoodieDark));
  pocket.position.set(0, 0.28, 0.78); pocket.rotation.x = -0.32; torso.add(pocket);
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.12 : 0.27;
    starShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const star = shadowed(new THREE.Mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), M.star));
  star.position.set(0, 1.0, 0.86); star.rotation.x = -0.12; torso.add(star);
  const hood = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.2, 18, 40), M.hoodieDark));
  hood.position.set(0, 1.62, -0.12); hood.rotation.x = Math.PI / 2 - 0.25; torso.add(hood);
  const tail = sphere(0.2, M.white); tail.position.set(0, 0.25, -0.85); torso.add(tail);
  tag(torso, 'barriga');

  // Brazos (pivote en el hombro)
  const arms = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(0.9 * sx, 1.4, 0.22); torso.add(arm);
    const sleeve = capsule(0.27, 0.3, M.hoodie); sleeve.position.y = -0.22; arm.add(sleeve);
    const paw = capsule(0.25, 0.32, M.black); paw.position.y = -0.62; arm.add(paw);
    arm.userData.side = sx;
    arms.push(tag(arm, 'barriga'));
  }

  // Cabeza (pivote en el cuello)
  const neck = new THREE.Group(); neck.position.y = 2.05; root.add(neck);
  const head = new THREE.Group(); head.position.y = 0.95; head.scale.setScalar(1.12); neck.add(head);
  const skull = sphere(1, M.white, [1.12, 0.98, 1.0], 64); head.add(skull);
  // Punto de la superficie de la cara en (x, y) local, para pegar ojos y nariz.
  const face = (x, y, push = 0) => {
    const k = 1 - (x * x) / (1.12 * 1.12) - (y * y) / (0.98 * 0.98);
    const z = Math.sqrt(Math.max(k, 0.02));
    const n = new THREE.Vector3(x / 1.25, y / 0.96, z).normalize();
    return { p: new THREE.Vector3(x, y, z).addScaledVector(n, push), n };
  };
  const stick = (obj, x, y, push) => {
    const { p, n } = face(x, y, push);
    obj.position.copy(p);
    obj.lookAt(p.clone().add(n));
    head.add(obj);
    return obj;
  };

  const ears = [];
  for (const sx of [-1, 1]) {
    const ear = new THREE.Group(); ear.position.set(0.74 * sx, 0.72, -0.08); ear.rotation.z = -0.35 * sx; head.add(ear);
    const e = sphere(0.36, M.black, [1, 1, 0.62]); e.position.y = 0.12; ear.add(e);
    ears.push(ear);
  }

  const eyes = [];
  for (const sx of [-1, 1]) {
    const patch = sphere(0.34, M.black, [0.86, 1.1, 0.32]);
    stick(patch, 0.4 * sx, 0.06, -0.06);
    patch.rotateZ(-0.55 * sx);
    const eye = new THREE.Group();
    stick(eye, 0.4 * sx, 0.1, 0.02);
    const white = sphere(0.19, M.eye, [1, 1.12, 0.55], 32); eye.add(white);
    const pupil = sphere(0.125, M.pupil, [1, 1.1, 0.5], 24); pupil.position.z = 0.075; eye.add(pupil);
    const shine = sphere(0.035, M.shine, [1, 1, 0.5], 12); shine.position.set(-0.045, 0.06, 0.12); pupil.add(shine);
    const closed = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.024, 8, 20, Math.PI), M.line); // ojo feliz ^‿^
    closed.position.z = 0.05; closed.visible = false; eye.add(closed);
    const lid = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.024, 8, 20, Math.PI), M.line); // ojo dormido ‿
    lid.rotation.z = Math.PI; lid.position.set(0, 0.03, 0.05); lid.visible = false; eye.add(lid);
    const brow = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.16, 4, 8), M.black));
    brow.rotation.z = Math.PI / 2; brow.visible = false;
    stick(brow, 0.42 * sx, 0.42, 0.01);
    eyes.push({ eye, white, pupil, closed, lid, brow, sx });
  }

  const muzzle = sphere(0.36, M.white, [1.15, 0.78, 0.62]);
  stick(muzzle, 0, -0.34, -0.12);
  const nose = sphere(0.12, M.nose, [1.35, 0.85, 0.75], 24);
  stick(nose, 0, -0.2, 0.12);
  const mouth = new THREE.Group(); stick(mouth, 0, -0.43, 0.12);
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 8, 24, Math.PI), M.nose);
  smile.rotation.z = Math.PI; mouth.add(smile);
  const open = new THREE.Group(); mouth.add(open);
  const hole = sphere(0.14, M.mouth, [1, 0.8, 0.35], 24); open.add(hole);
  const tongue = sphere(0.08, M.tongue, [1.2, 0.6, 0.4], 16); tongue.position.set(0, -0.06, 0.03); open.add(tongue);
  const cheeks = [];
  for (const sx of [-1, 1]) {
    const c = sphere(0.15, M.cheek, [1.1, 0.62, 0.3], 20); stick(c, 0.66 * sx, -0.24, 0.0); cheeks.push(c);
  }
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
  let pose = 'sonriendo', energy = 100;
  let anim = null; // { kind, t0, dur }
  let blinkAt = 0, blinkT = -1, idleAt = 0, idle = null;
  const pointer = { x: 0, y: 0, at: 0 };

  function set(o) {
    if (o.design) setHoodie(o.design);
    if (o.wear) setWear(o.wear);
    if (typeof o.energy === 'number') energy = o.energy;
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
    return hits.length ? parts.get(hits[0].object) || 'barriga' : null;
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
    if (pose !== 'durmiendo' && pose !== 'espaldas' && now - pointer.at < 4000) {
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
    hips.position.y = -cur.sit * 0.42 + breath;
    hips.scale.set(1 - squash * 0.6, 1 + squash, 1 - squash * 0.6);
    torso.rotation.z = wiggle + shake;
    for (const [i, leg] of legs.entries()) {
      leg.rotation.x = -cur.sit * 1.35;
      leg.position.z = 0.02 + cur.sit * 0.12;
      leg.rotation.z = (i ? -1 : 1) * cur.sit * 0.12;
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
      if (!left && P.wave) { x = -2.7; z = -0.45 + wave; }
      if (!left && P.rub) { x = -0.9; z = 0.75 + rub; }
      if (P.mouth === 'chew') x += chew;
      if (pose === 'feliz' && !still) x += Math.sin(t * 8 + (left ? 0 : 1.5)) * 0.25;
      arm.rotation.set(x, 0, z + (left ? -1 : 1) * (idle && idle.kind === 'bostezo' ? 0.6 * ip : 0));
    }

    // Orejas
    for (const [i, ear] of ears.entries()) {
      const sx = i ? 1 : -1;
      const twitch = idle && idle.kind === 'oreja' && i === (idle.side > 0 ? 1 : 0) ? Math.sin((now - idle.t0) / 60) * 0.25 * ip : 0;
      ear.rotation.z = -0.35 * sx + cur.ears * 0.9 * sx + twitch;
    }

    // Ojos: parpadeo, felicidad, sueño y tristeza.
    if (!still && blinkT < 0 && now > blinkAt) { blinkT = now; blinkAt = now + 2200 + Math.random() * 3200; }
    let blink = 1;
    if (blinkT >= 0) { const b = (now - blinkT) / 160; blink = b >= 1 ? 1 : 1 - Math.sin(b * Math.PI); if (b >= 1) blinkT = -1; }
    const sleepy = pose === 'durmiendo';
    slots.eyes.visible = !sleepy;
    const happyEyes = cur.happy > 0.5 && !sleepy;
    for (const e of eyes) {
      const open = Math.max(0.06, cur.eyes * blink);
      e.white.visible = e.pupil.visible = !happyEyes && !sleepy;
      e.closed.visible = happyEyes;
      e.lid.visible = sleepy;
      e.white.scale.set(1, 1.12 * open, 0.55);
      e.pupil.position.x = cur.lookX * 0.05;
      e.pupil.position.y = -cur.lookY * 0.04 * open;
      e.brow.visible = !!P.brows;
      e.brow.rotation.z = Math.PI / 2 + (P.brows ? -0.35 * e.sx : 0);
    }

    // Boca
    const mouthKind = P.mouth || (idle && idle.kind === 'bostezo' && ip > 0.3 ? 'yawn' : 'smile');
    smile.visible = mouthKind === 'smile' || mouthKind === 'frown';
    smile.rotation.z = mouthKind === 'frown' ? 0 : Math.PI;
    smile.position.y = mouthKind === 'frown' ? -0.07 : 0;
    open.visible = !smile.visible;
    let ms = 1;
    if (mouthKind === 'chew') ms = 0.35 + Math.abs(Math.sin(t * 9)) * (still ? 0.3 : 0.75);
    else if (mouthKind === 'o') ms = 0.55;
    else if (mouthKind === 'yawn') ms = 1.5 * ip;
    open.scale.set(mouthKind === 'o' ? 0.6 : 1, ms, 1);
    for (const c of cheeks) c.material.opacity = 0.55 + cur.happy * 0.35;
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
    info() { return { pose, design: Object.keys(HOODIE).find((k) => new THREE.Color(HOODIE[k]).equals(M.hoodie.color)) || '', wear: { head: slots.head.children.length ? wearing.head : '', eyes: slots.eyes.children.length ? wearing.eyes : '', neck: slots.neck.children.length ? wearing.neck : '' } }; },
    renderOnce() { step(performance.now(), 0.016); renderer.render(scene, camera); },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', wake);
      renderer.dispose(); renderer.domElement.remove();
    }
  };
}

window.NovaPexy3D = { create };
window.dispatchEvent(new Event('nova-pexy3d-ready'));
