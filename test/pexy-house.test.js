'use strict';
// Casa de Pexy (mascota virtual): estructura, arte, guardado, migración, minijuegos, récords y traducciones.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'renderer', 'index.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'renderer', 'pexy-house.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'renderer', 'pexy-house.css'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'worker', 'index.mjs'), 'utf8');
const ipc = fs.readFileSync(path.join(root, 'lib', 'main', 'ipc-amigos.js'), 'utf8');
const preload = fs.readFileSync(path.join(root, 'preload.js'), 'utf8');

// Carga en la página.
assert.match(html, /pexy-house\.css/);
assert.match(html, /mob3d\.js/);
assert.match(html, /pet-games\.js/);
assert.match(html, /pexy-house\.js/);
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
for (const [, attrs, body] of scripts) assert.ok(/\bsrc\s*=/.test(attrs) || !body.trim(), 'no introducir scripts en línea');
assert.match(js, /main\.append\(page\);/, 'la casa va dentro de <main>');
assert.match(js, /versionsBtn\.after\(navBtn\)/, 'Mascotas va en «Más», después de Versiones');

// Panda 3D: three.js empaquetado como script local (la CSP solo admite 'self'), sin eval, y con dibujo SVG de reserva.
const bundle = fs.readFileSync(path.join(root, 'renderer', 'vendor', 'pexy-3d.js'), 'utf8');
assert.ok(html.indexOf('vendor/pexy-3d.js') > 0 && html.indexOf('vendor/pexy-3d.js') < html.indexOf('pexy-house.js'), 'el panda 3D se carga antes que la casa');
assert.ok(bundle.startsWith('/* Nova PX: panda 3D de Pexy.'), 'paquete generado por tools/pexy-3d/construir.js');
assert.ok(!/\beval\(|new Function\(/.test(bundle), 'sin eval en el paquete 3D');
assert.match(bundle, /NovaPexy3D/);
assert.ok(fs.existsSync(path.join(root, 'tools', 'pexy-3d', 'pexy-3d.src.js')), 'fuente del panda 3D');
assert.match(js, /window\.NovaPexy3D\.create\(\$\('pxy-pet'\), \{ reduced \}\)/);
assert.match(js, /if \(p3d\) \{[\s\S]*?return;\s*\}\s*const img = \$\('pxy-panda-img'\)/, 'sin WebGL se usa el panda SVG');
const src3d = fs.readFileSync(path.join(root, 'tools', 'pexy-3d', 'pexy-3d.src.js'), 'utf8');
for (const p of ['sonriendo', 'feliz', 'comiendo', 'durmiendo', 'banandose', 'triste', 'hambre', 'saludando', 'sentado', 'espaldas']) assert.ok(src3d.includes('  ' + p + ':'), 'pose 3D ' + p);
for (const a of ['cap', 'hat', 'crown', 'bow', 'glasses', 'scarf']) assert.ok(src3d.includes('    ' + a + '() {'), 'accesorio 3D ' + a);
for (const d of ['sudadera', 'rosa', 'menta', 'sol']) assert.ok(src3d.includes(d + ": '#"), 'sudadera 3D ' + d);
assert.match(src3d, /reduced\(\)/, 'el 3D respeta el movimiento reducido');
// Estilo Minecraft: bloques con texturas de píxeles sin suavizar, tres especies y poses de enojo, mareo y vuelo.
assert.match(src3d, /THREE\.NearestFilter/, 'texturas pixeladas');
for (const sp of ['panda', 'dog', 'cat']) assert.ok(src3d.includes('  ' + sp + ': {'), 'especie 3D ' + sp);
for (const p of ['enojado', 'mareado', 'volando']) assert.ok(src3d.includes('  ' + p + ':'), 'pose 3D ' + p);
// Pexy se puede adoptar; se enoja si lo tocan mucho, cuenta chistes y se puede lanzar con el ratón.
assert.match(js, /data-species="panda"/);
assert.match(js, /function annoyed\(\)/);
assert.match(js, /const JOKES = \[/);
assert.match(js, /function startGrab\(\)/);
assert.match(js, /requestAnimationFrame\(fly\)/);
assert.match(css, /\.pxy-stage #pxy-pet\.pxy-thrown \{ transform: translateX\(-50%\) translate\(var\(--tx/);
assert.match(css, /\.pxy-stage #pxy-pet:active \{ transform: translateX\(-50%\); \}/, 'al pulsar no pierde el centrado');

// Arte local: dibujos SVG y cuartos de bloques.
assert.match(js, /const EXT = '\.svg';/);
assert.match(js, /const ART = \{/);
const dir = path.join(root, 'renderer', 'images', 'pexy');
const need = [
  ...['sonriendo', 'feliz', 'comiendo', 'durmiendo', 'banandose', 'triste', 'hambre', 'saludando', 'sentado', 'espaldas'].map((n) => 'panda-' + n),
  ...['feliz', 'comida', 'bano', 'dormir', 'tienda', 'juegos', 'armario', 'moneda'].map((n) => 'boton-' + n)
];
for (const n of need) {
  assert.ok(fs.existsSync(path.join(dir, n + '.svg')), 'falta ' + n + '.svg');
  assert.ok(js.includes("'" + n + "'"), n + ' debe estar en ART');
}
for (const f of ['sala-bloques.jpg', 'cocina-bloques.jpg', 'bano-bloques.jpg', 'dormitorio-bloques.jpg', 'juegos-bloques.jpg', 'armario-bloques.jpg']) {
  const image = fs.readFileSync(path.join(dir, f));
  assert.strictEqual(image.readUInt16BE(0), 0xffd8, f + ': JPEG válido');
  assert.ok(js.includes("'" + f + "'"), f + ' debe estar en ART');
}
for (const f of fs.readdirSync(dir).filter((name) => name.endsWith('.svg'))) {
  const svg = fs.readFileSync(path.join(dir, f), 'utf8');
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'), f + ': SVG válido');
  assert.ok(!/<script|on[a-z]+=|href=/i.test(svg), f + ': sin scripts, eventos ni enlaces');
}
// Cada comida y accesorio tiene su imagen.
const foods = [...js.matchAll(/\{ id: '([a-z-]+)', cat: '/g)].map((m) => m[1]);
assert.strictEqual(foods.length, 20, '20 comidas');
for (const id of foods) assert.match(fs.readFileSync(path.join(dir, 'comida-' + id + '.svg'), 'utf8'), /shape-rendering="crispEdges"/, 'comida-' + id + ' en pixel art');
for (const id of foods) assert.ok(fs.existsSync(path.join(dir, 'comida-' + id + '.svg')), 'falta comida-' + id);
const cats = [...js.matchAll(/\{ id: '([a-z]+)', label: '[^']+' \},?\r?\n/g)].map((m) => m[1]);
for (const c of ['verduras', 'bebidas', 'rapida', 'postres', 'desayuno', 'especiales']) {
  assert.ok(cats.includes(c), 'categoría ' + c);
  assert.ok(foods.some((id) => js.includes("{ id: '" + id + "', cat: '" + c + "'")), 'la categoría ' + c + ' tiene comida');
}
for (const m of js.matchAll(/slot: '[a-z]+', art: '([a-z]+)'/g)) assert.ok(fs.existsSync(path.join(dir, 'accesorio-' + m[1] + '.svg')), 'falta accesorio-' + m[1]);

// Funciones que se conservan.
for (const room of ['living', 'kitchen', 'bedroom', 'bathroom', 'games']) assert.ok(js.includes(room), 'falta la habitación ' + room);
for (const game of ['stars', 'whack', 'memory', 'runner', 'orbit', 'skyrace', 'dunk', 'connect']) assert.ok(js.includes("['" + game + "'"), 'falta el minijuego ' + game);
assert.match(js, /NovaPetGames/);
assert.match(js, /friendsPetRecords/);
assert.match(js, /friendsPetRecord\(id, n\)/);
for (const id of ['pxy-open-records', 'pxy-records-panel', 'pxy-record-game', 'pxy-coins', 'pxy-daily-progress', 'pxy-shop-list', 'pxy-difficulty', 'pxy-name-input'])
  assert.ok(js.includes(id), 'falta #' + id);
assert.match(js, /const KEY = 'px\.pet\.house'/);
assert.match(js, /const earned = Math\.floor\(n \/ 2\);/, 'una partida sin puntos no da monedas');
assert.match(js, /if \(n > 0\) state\.daily\.games/, 'la misión diaria solo cuenta partidas con puntos');
assert.match(js, /if \(n > 0 && window\.api && typeof window\.api\.friendsPetRecord === 'function'\)/, 'no se envían récords de 0 puntos');
assert.match(js, /maxlength="16"/);
assert.match(js, /No uses tu nombre real/);
assert.match(js, /pointerdown/, 'la comida se arrastra');
assert.match(css, /prefers-reduced-motion/);
assert.match(css, /:root\.no-fx/);
assert.ok(!/style="/.test(js), 'sin estilos en línea (la CSP los bloquea)');

// Las adopciones se guardan en la casa nueva. Su cargador sanea los datos.
function cargar(guardado, anterior) {
  const src = js.slice(js.indexOf('  const KEY'), js.indexOf('  let state = load();'));
  const store = {
    'px.pet.house': guardado == null ? null : JSON.stringify(guardado),
    'px.pet.life': anterior == null ? null : JSON.stringify(anterior)
  };
  const ctx = { localStorage: { getItem: (k) => store[k] ?? null }, Date, Math, JSON, Number, Array, Object, Set, String, Option: function () {} };
  vm.createContext(ctx);
  vm.runInContext(src + '\nthis.load = load;', ctx);
  return ctx.load();
}
const viejo = { name: 'Bambú', hunger: 50, energy: 60, love: 70, hygiene: 40, xp: 420, coins: 123, design: 'rosa', acc: 'hat', decor: 'aurora',
  unlocked: ['bow', 'hat', 'aurora', 'glasses'], difficulty: 'hard', played: 9, best: 31, gameBest: { stars: 31, runner: 12 }, last: Date.now() };
const m = cargar(viejo);
assert.strictEqual(m.name, 'Bambú');
assert.strictEqual(m.named, true, 'quien ya puso nombre no lo vuelve a escribir');
assert.strictEqual(m.coins, 123);
assert.strictEqual(m.species, '');
assert.strictEqual(cargar({ ...viejo, species: 'dog' }).species, 'dog');
assert.strictEqual(cargar({ ...viejo, species: 'cat' }).species, 'cat');
assert.strictEqual(cargar({ ...viejo, species: 'panda' }).species, 'panda');
assert.strictEqual(cargar({ ...viejo, species: 'dragon' }).species, '');
assert.strictEqual(m.xp, 420);
assert.strictEqual(m.design, 'rosa');
assert.strictEqual(m.decor, 'aurora');
assert.strictEqual(m.difficulty, 'hard');
assert.strictEqual(m.wear.head, 'hat', 'el accesorio antiguo pasa a su hueco');
assert.strictEqual(m.acc, 'hat', 'acc se mantiene para los minijuegos');
assert.deepStrictEqual([...m.unlocked].sort(), ['aurora', 'bow', 'glasses', 'hat']);
assert.deepStrictEqual(JSON.parse(JSON.stringify(m.gameBest)), { stars: 31, runner: 12 });
assert.ok(m.pantry.manzana > 0, 'despensa inicial');
const nuevo = cargar(null, viejo);
assert.strictEqual(nuevo.named, false, 'la primera vez pide nombre');
assert.strictEqual(nuevo.species, '');
assert.strictEqual(nuevo.xp, 0, 'la casa nueva empieza en nivel 1 incluso con una partida anterior de Pexy');
assert.strictEqual(nuevo.coins, 0);
assert.strictEqual(Object.keys(nuevo.gameBest).length, 0);
const raro = cargar({ coins: -5, xp: 'x', acc: 'hack', unlocked: ['hack'], wear: { head: 'crown' }, pantry: { pizza: 1e9, veneno: 3 }, rewards: [3, 4, 99, 'x'], name: '<b>Muuuuuuy largo nombre</b>' });
assert.strictEqual(raro.coins, 0);
assert.strictEqual(raro.wear.head, '', 'no se viste algo no desbloqueado');
assert.strictEqual(raro.pantry.pizza, undefined);
assert.strictEqual(raro.pantry.pan, 99, 'la pizza de antes pasa a pan');
assert.strictEqual(raro.pantry.veneno, undefined);
assert.ok(!('veneno' in raro.pantry));
assert.deepStrictEqual(JSON.parse(JSON.stringify(raro.rewards)), [3]);
assert.ok(raro.name.length <= 16 && !/[<>]/.test(raro.name), 'nombre saneado');

// Los récords de la casa usan sus propias operaciones en el Worker.
assert.match(worker, /'petrecord', 'petrecords'/);
assert.match(worker, /cleanPetScores/);
assert.match(ipc, /friends:petRecord/);
assert.match(ipc, /friends:petRecords/);
assert.match(ipc, /call\('petrecordhome'/);
assert.match(ipc, /call\('petrecordshome'/);
assert.match(preload, /friendsPetRecords/);
assert.match(preload, /friendsPetRecord/);
assert.match(fs.readFileSync(path.join(root, 'renderer', 'pet-games.js'), 'utf8'), /const difficulty = \(opts\) =>/);

// Traducciones: todos los textos de la casa están en los 7 idiomas.
const textos = new Set();
for (const mm of js.matchAll(/(?:textContent = |say\(|label: |actionButton\(|aria-label=")'?([A-ZÁÉÍÓÚ¡¿][^'"\n]*[^'"\s])['"]/g)) textos.add(mm[1]);
for (const mm of js.matchAll(/>([A-ZÁÉÍÓÚ¡¿][^<>']+)</g)) textos.add(mm[1].trim());
for (const f of fs.readdirSync(path.join(root, 'renderer', 'lang'))) {
  const pack = JSON.parse(fs.readFileSync(path.join(root, 'renderer', 'lang', f), 'utf8'));
  const pats = pack.patterns.map((p) => new RegExp(p.match));
  for (const t of textos) {
    if (/^(Pexy|Sakura|Aurora|Pizza|Normal|Cereal|Nova PX)$/.test(t) && pack.strings[t] === undefined) continue;
    if (/ $|\+ /.test(t)) continue; // trozos de textos que se completan con números (van por patrones)
    assert.ok(pack.strings[t] !== undefined || pats.some((r) => r.test(t)), f + ': sin traducir «' + t + '»');
  }
  for (const ej of ['¡Buen trabajo! 24 puntos · +12 🪙', 'Haz puntos en 2 minijuegos más para ganar 30 monedas.', 'Nivel 4 · 422 XP', 'Regalo del nivel 3: 15 monedas', '¡Hola! Me llamo Bambú.'])
    assert.ok(pats.some((r) => r.test(ej)), f + ': sin patrón para «' + ej + '»');
}
// Baño: los temporizadores se cancelan al salir y el enjuague no borra burbujas nuevas.
assert.match(js, /function stopBath\(\)/);
assert.match(js, /if \(id !== 'bathroom'\) stopBath\(\);/);
assert.match(js, /if \(!bubbles\) \$\('pxy-bubbles'\)\.replaceChildren\(\);/);
assert.match(js, /if \(room !== 'bathroom'\) return;\s*bathFx\('pxy-flushing'/);
// Partida guardada: solo números finitos y con tope (1e400 en JSON se lee como Infinity).
{
  const src = js.slice(js.indexOf('  const KEY'), js.indexOf('  let state = load();'));
  const ctx = { localStorage: { getItem: () => '{"xp":1e400,"coins":1e400,"played":-5,"best":"x"}' }, Date, Math, JSON, Number, Array, Object, Set, String };
  vm.createContext(ctx);
  vm.runInContext(src + '\nthis.load = load;', ctx);
  const t = ctx.load();
  assert.ok(Number.isFinite(t.xp) && Number.isFinite(t.coins), 'XP y monedas finitos');
  assert.ok(t.xp <= 1e7 && t.coins <= 1e7 && t.played === 0 && t.best === 0);
}
assert.match(js, /Number\.isFinite\(n\) \? Math\.min\(max, Math\.max\(0, n\)\) : 0/);
console.log('pexy-house.test OK');
