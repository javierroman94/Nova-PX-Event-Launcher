'use strict';

// Mapa de la plantilla de skin que usa el editor: partes, espejo, cubeta y conversión de skins de 64×32.
const assert = require('assert');
const uv = require('../renderer/skin-uv');

// Cada cara cae dentro de la textura y ninguna se pisa con otra (en clásico y en slim).
for (const slim of [false, true]) {
  const seen = new Map();
  for (const f of uv.faceList(slim)) {
    const r = f.rect;
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 64 && r.y + r.h <= 64, `${f.part} ${f.face} se sale de 64×64`);
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        const k = `${x},${y}`;
        assert.ok(!seen.has(k), `${f.part}/${f.layer}/${f.face} pisa a ${seen.get(k)} en ${k}`);
        seen.set(k, `${f.part}/${f.layer}/${f.face}`);
      }
    }
  }
}

// Ubicaciones conocidas del diseño de Minecraft.
assert.deepStrictEqual(uv.findFace('head', 'base', 'front', false).rect, { x: 8, y: 8, w: 8, h: 8 });
assert.deepStrictEqual(uv.findFace('head', 'over', 'front', false).rect, { x: 40, y: 8, w: 8, h: 8 });
assert.deepStrictEqual(uv.findFace('lArm', 'base', 'front', false).rect, { x: 36, y: 52, w: 4, h: 12 });
assert.deepStrictEqual(uv.findFace('lArm', 'base', 'front', true).rect, { x: 36, y: 52, w: 3, h: 12 });
assert.strictEqual(uv.faceAt(0, 0, false), null, 'la esquina de la cabeza no es de ninguna cara');
assert.strictEqual(uv.describe(uv.faceAt(9, 9, false)), 'Cabeza · frente');
assert.strictEqual(uv.describe(uv.faceAt(41, 9, false)), 'Cabeza · frente · capa exterior');

// Espejo: el frente de la cabeza se refleja en sí mismo; el brazo derecho pasa al izquierdo y vuelve igual.
assert.deepStrictEqual(uv.mirrorPixel(8, 8, false), [15, 8]);
assert.deepStrictEqual(uv.mirrorPixel(44, 20, false), [39, 52], 'frente del brazo derecho → frente del izquierdo, invertido');
assert.deepStrictEqual(uv.mirrorPixel(40, 20, false), [43, 52], 'lado exterior del brazo derecho → lado exterior del izquierdo');
for (const slim of [false, true]) {
  for (const f of uv.faceList(slim)) {
    for (let y = f.rect.y; y < f.rect.y + f.rect.h; y++) {
      for (let x = f.rect.x; x < f.rect.x + f.rect.w; x++) {
        const m = uv.mirrorPixel(x, y, slim);
        assert.ok(m, `sin reflejo para ${x},${y}`);
        assert.deepStrictEqual(uv.mirrorPixel(m[0], m[1], slim), [x, y], `el reflejo de ${x},${y} no vuelve (${slim ? 'slim' : 'clásico'})`);
        const g = uv.faceAt(m[0], m[1], slim);
        assert.strictEqual(g.layer, f.layer, 'el espejo no cambia de capa');
      }
    }
  }
}

// Cubeta: rellena el frente de la cabeza y no se pasa al lado ni a la capa exterior.
const data = new Uint8ClampedArray(64 * 64 * 4);
const red = [200, 30, 30, 255];
assert.strictEqual(uv.floodFill(data, 10, 10, red, false), 64);
const px = (x, y) => Array.from(data.subarray((y * 64 + x) * 4, (y * 64 + x) * 4 + 4));
assert.deepStrictEqual(px(8, 8), red);
assert.deepStrictEqual(px(7, 8), [0, 0, 0, 0], 'no pasa al lado derecho');
assert.strictEqual(uv.floodFill(data, 10, 10, red, false), 0, 'mismo color: no hace nada');
assert.strictEqual(uv.floodFill(data, 0, 0, red, false), 0, 'fuera de la plantilla: no hace nada');

// Skin antigua 64×32: el brazo y la pierna izquierdos salen del derecho reflejado.
const old = new Uint8ClampedArray(64 * 32 * 4);
const set = (buf, x, y, c) => buf.set(c, (y * 64 + x) * 4);
set(old, 44, 20, [1, 2, 3, 255]); // frente del brazo derecho, primera columna
set(old, 4, 20, [9, 8, 7, 255]); // frente de la pierna derecha, primera columna
const big = uv.legacyTo64(old);
assert.strictEqual(big.length, 64 * 64 * 4);
const bp = (x, y) => Array.from(big.subarray((y * 64 + x) * 4, (y * 64 + x) * 4 + 4));
assert.deepStrictEqual(bp(44, 20), [1, 2, 3, 255], 'la mitad de arriba se conserva');
assert.deepStrictEqual(bp(39, 52), [1, 2, 3, 255], 'brazo izquierdo reflejado');
assert.deepStrictEqual(bp(23, 52), [9, 8, 7, 255], 'pierna izquierda reflejada');

console.log('skin-uv: ok');
