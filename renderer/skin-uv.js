/* Mapa de la plantilla de skin de Minecraft (64×64) para el editor de skins.
   Dice a qué parte y cara pertenece cada píxel, dónde cae su reflejo (espejo), rellena sin salirse de una cara
   y convierte las skins antiguas de 64×32. Sin dependencias: se usa en la interfaz y en las pruebas de Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SkinUV = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  const SIZE = 64;
  const FACES = ['top', 'bottom', 'right', 'front', 'left', 'back'];
  const PART_NAMES = { head: 'Cabeza', body: 'Torso', rArm: 'Brazo derecho', lArm: 'Brazo izquierdo', rLeg: 'Pierna derecha', lLeg: 'Pierna izquierda' };
  const FACE_NAMES = { top: 'arriba', bottom: 'abajo', right: 'lado derecho', front: 'frente', left: 'lado izquierdo', back: 'espalda' };

  // Origen (u, v) de cada caja en la textura; el tamaño del brazo depende de si la skin es «slim».
  function boxes(slim) {
    const aw = slim ? 3 : 4;
    return [
      { part: 'head', layer: 'base', u: 0, v: 0, w: 8, h: 8, d: 8 },
      { part: 'head', layer: 'over', u: 32, v: 0, w: 8, h: 8, d: 8 },
      { part: 'body', layer: 'base', u: 16, v: 16, w: 8, h: 12, d: 4 },
      { part: 'body', layer: 'over', u: 16, v: 32, w: 8, h: 12, d: 4 },
      { part: 'rArm', layer: 'base', u: 40, v: 16, w: aw, h: 12, d: 4 },
      { part: 'rArm', layer: 'over', u: 40, v: 32, w: aw, h: 12, d: 4 },
      { part: 'lArm', layer: 'base', u: 32, v: 48, w: aw, h: 12, d: 4 },
      { part: 'lArm', layer: 'over', u: 48, v: 48, w: aw, h: 12, d: 4 },
      { part: 'rLeg', layer: 'base', u: 0, v: 16, w: 4, h: 12, d: 4 },
      { part: 'rLeg', layer: 'over', u: 0, v: 32, w: 4, h: 12, d: 4 },
      { part: 'lLeg', layer: 'base', u: 16, v: 48, w: 4, h: 12, d: 4 },
      { part: 'lLeg', layer: 'over', u: 0, v: 48, w: 4, h: 12, d: 4 }
    ];
  }

  // Rectángulo de cada cara dentro de la caja (diseño estándar de Minecraft).
  function faceRect(b, face) {
    const { u, v, w, h, d } = b;
    switch (face) {
      case 'top': return { x: u + d, y: v, w, h: d };
      case 'bottom': return { x: u + d + w, y: v, w, h: d };
      case 'right': return { x: u, y: v + d, w: d, h };
      case 'front': return { x: u + d, y: v + d, w, h };
      case 'left': return { x: u + d + w, y: v + d, w: d, h };
      default: return { x: u + 2 * d + w, y: v + d, w, h };
    }
  }

  const cache = new Map();
  function faceList(slim) {
    const key = slim ? 'slim' : 'classic';
    if (!cache.has(key)) {
      const list = [];
      boxes(slim).forEach((b) => FACES.forEach((face) => list.push({ part: b.part, layer: b.layer, face, rect: faceRect(b, face), box: b })));
      cache.set(key, list);
    }
    return cache.get(key);
  }

  const inside = (r, x, y) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
  function faceAt(x, y, slim) {
    if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
    return faceList(slim).find((f) => inside(f.rect, x, y)) || null;
  }
  function findFace(part, layer, face, slim) {
    return faceList(slim).find((f) => f.part === part && f.layer === layer && f.face === face) || null;
  }

  const PAIR = { head: 'head', body: 'body', rArm: 'lArm', lArm: 'rArm', rLeg: 'lLeg', lLeg: 'rLeg' };
  const SIDE = { right: 'left', left: 'right', top: 'top', bottom: 'bottom', front: 'front', back: 'back' };
  // Reflejo respecto al centro del personaje: el brazo derecho pasa al izquierdo, los lados se cambian
  // y lo horizontal de cada cara se invierte. Devuelve [x, y] o null si el píxel no es de ninguna cara.
  function mirrorPixel(x, y, slim) {
    const f = faceAt(x, y, slim);
    if (!f) return null;
    const target = findFace(PAIR[f.part], f.layer, SIDE[f.face], slim);
    if (!target) return null;
    const i = x - f.rect.x;
    const j = y - f.rect.y;
    return [target.rect.x + (target.rect.w - 1 - i), target.rect.y + j];
  }

  // Relleno con cubeta: pinta los píxeles contiguos del mismo color sin salirse de la cara donde empezó.
  // data: Uint8ClampedArray RGBA de 64×64. color: [r, g, b, a]. Devuelve cuántos píxeles cambió.
  function floodFill(data, x, y, color, slim) {
    const f = faceAt(x, y, slim);
    if (!f) return 0;
    const r = f.rect;
    const at = (px, py) => (py * SIZE + px) * 4;
    const start = at(x, y);
    const from = [data[start], data[start + 1], data[start + 2], data[start + 3]];
    const same = (o) => data[o] === from[0] && data[o + 1] === from[1] && data[o + 2] === from[2] && data[o + 3] === from[3];
    if (from.every((c, k) => c === color[k])) return 0;
    const stack = [[x, y]];
    let changed = 0;
    while (stack.length) {
      const [px, py] = stack.pop();
      if (!inside(r, px, py)) continue;
      const o = at(px, py);
      if (!same(o)) continue;
      data[o] = color[0]; data[o + 1] = color[1]; data[o + 2] = color[2]; data[o + 3] = color[3];
      changed++;
      stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
    }
    return changed;
  }

  // Skin antigua (64×32, sin brazo ni pierna izquierdos): se pasa a 64×64 reflejando el brazo y la pierna derechos,
  // igual que hace el juego. src: RGBA de 64×32. Devuelve RGBA de 64×64.
  function legacyTo64(src) {
    const out = new Uint8ClampedArray(SIZE * SIZE * 4);
    out.set(src.subarray(0, SIZE * 32 * 4));
    const copyMirrored = (fromPart, toPart) => {
      FACES.forEach((face) => {
        const a = findFace(fromPart, 'base', face, false);
        const b = findFace(toPart, 'base', SIDE[face], false);
        for (let j = 0; j < a.rect.h; j++) {
          for (let i = 0; i < a.rect.w; i++) {
            const so = ((a.rect.y + j) * SIZE + a.rect.x + i) * 4;
            const to = ((b.rect.y + j) * SIZE + b.rect.x + (b.rect.w - 1 - i)) * 4;
            for (let k = 0; k < 4; k++) out[to + k] = out[so + k];
          }
        }
      });
    };
    copyMirrored('rLeg', 'lLeg');
    copyMirrored('rArm', 'lArm');
    return out;
  }

  const describe = (f) => (f ? `${PART_NAMES[f.part]} · ${FACE_NAMES[f.face]}${f.layer === 'over' ? ' · capa exterior' : ''}` : '');

  return { SIZE, FACES, faceList, faceAt, findFace, mirrorPixel, floodFill, legacyTo64, describe };
}));
