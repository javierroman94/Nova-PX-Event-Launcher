// Genera los dibujos de comida en pixel art de 16×16 (estilo Minecraft) como SVG en renderer/images/pexy/comida-<id>.svg.
// Uso: node tools/pexy-3d/comida-pixel.js
// Cada dibujo se arma con figuras simples; después se le pone un borde oscuro y brillo arriba a la izquierda.
'use strict';
const fs = require('fs');
const path = require('path');

const N = 16;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const shade = (h, f) => toHex(hex(h).map((v) => v * f));

function sprite(draw) {
  const g = Array.from({ length: N }, () => Array(N).fill(null));
  const api = {
    px(x, y, c) { if (x >= 0 && y >= 0 && x < N && y < N) g[y][x] = c; },
    rect(x, y, w, h, c) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) api.px(i, j, c); },
    // Elipse rellena con volumen: más clara arriba a la izquierda y más oscura abajo a la derecha.
    blob(cx, cy, rx, ry, c, vol = true) {
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        const d = dx * dx + dy * dy;
        if (d > 1) continue;
        let col = c;
        if (vol) { const l = -dx * 0.5 - dy * 0.7; col = l > 0.55 ? shade(c, 1.25) : l < -0.45 ? shade(c, 0.78) : c; }
        api.px(x, y, col);
      }
    },
    line(x0, y0, x1, y1, c) {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 0; i <= n; i++) api.px(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), c);
    }
  };
  draw(api);
  // Borde oscuro alrededor de lo dibujado (como los objetos del inventario).
  const out = g.map((r) => r.slice());
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (g[y][x]) continue;
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => (g[y + b] || [])[x + a]).find(Boolean);
    if (near) out[y][x] = shade(near, 0.42);
  }
  return out;
}

function svg(grid) {
  let body = '';
  grid.forEach((row, y) => {
    let x = 0;
    while (x < N) {
      const c = row[x];
      if (!c) { x++; continue; }
      let w = 1;
      while (x + w < N && row[x + w] === c) w++;
      body += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${c}"/>`;
      x += w;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 18 18" shape-rendering="crispEdges">${body}</svg>\n`;
}

const FOODS = {
  manzana: (d) => { d.blob(8, 9.5, 5.5, 5, '#d8333a'); d.rect(8, 2, 1, 3, '#6b4423'); d.rect(9, 3, 3, 1, '#4fae3c'); d.rect(10, 2, 2, 1, '#4fae3c'); d.px(5, 7, '#ffd4d4'); },
  zanahoria: (d) => { d.line(4, 13, 11, 6, '#e8812a'); d.line(5, 13, 11, 7, '#e8812a'); d.line(4, 12, 10, 6, '#f39a3d'); d.line(5, 12, 11, 6, '#d06d1c'); d.px(7, 10, '#b85a14'); d.px(9, 8, '#b85a14'); d.rect(11, 3, 1, 3, '#4fae3c'); d.rect(12, 4, 2, 1, '#4fae3c'); d.px(13, 3, '#3d8f2e'); d.px(10, 3, '#3d8f2e'); },
  bambu: (d) => { d.rect(6, 1, 2, 14, '#7fc24a'); d.rect(8, 1, 1, 14, '#5f9e34'); d.rect(6, 5, 3, 1, '#4b7f28'); d.rect(6, 10, 3, 1, '#4b7f28'); d.line(9, 4, 12, 2, '#5fae3c'); d.line(9, 5, 13, 3, '#4fae3c'); d.line(5, 9, 2, 7, '#5fae3c'); },
  sandia: (d) => { d.blob(8, 6, 7, 7, '#e8414d', false); d.rect(0, 0, 16, 7, null); for (let x = 1; x < 16; x++) for (let y = 7; y < 15; y++) { const r = Math.hypot(x + 0.5 - 8, y + 0.5 - 6); if (r > 6.9) d.px(x, y, null); else if (r > 6) d.px(x, y, '#3f9a36'); else if (r > 5.2) d.px(x, y, '#dff2c4'); } d.rect(1, 6, 14, 1, '#e8414d'); d.px(5, 8, '#2a1a1a'); d.px(8, 9, '#2a1a1a'); d.px(11, 8, '#2a1a1a'); d.px(7, 7, '#ff7b84'); },
  bayas: (d) => { d.line(3, 3, 8, 6, '#4f7f2e'); d.line(8, 6, 12, 3, '#4f7f2e'); d.rect(7, 2, 3, 2, '#5fae3c'); d.blob(5, 9, 2.6, 2.6, '#c8243d'); d.blob(10, 9.5, 2.6, 2.6, '#c8243d'); d.blob(7.5, 12.5, 2.6, 2.6, '#c8243d'); },
  leche: (d) => { d.rect(3, 5, 10, 9, '#a9b4bf'); d.rect(4, 6, 8, 7, '#c7d0d8'); d.rect(3, 5, 10, 2, '#f4f6f8'); d.rect(4, 5, 8, 1, '#ffffff'); d.line(3, 4, 6, 1, '#7d8893'); d.line(12, 4, 9, 1, '#7d8893'); d.rect(6, 1, 4, 1, '#7d8893'); d.rect(4, 8, 1, 4, '#e2e8ee'); },
  miel: (d) => { d.rect(6, 1, 4, 2, '#d8b98a'); d.rect(6, 3, 4, 1, '#f4f6f8'); d.rect(4, 4, 8, 11, '#e3a321'); d.rect(5, 5, 6, 9, '#f6bf2f'); d.rect(5, 5, 1, 7, '#ffe17a'); d.rect(4, 4, 8, 1, '#f4f6f8'); },
  filete: (d) => { d.blob(8, 8.5, 6.5, 5, '#8a4a2c'); d.blob(7, 8, 4, 3, '#a15a35', false); d.line(4, 7, 11, 10, '#5d2f1b'); d.line(5, 10, 10, 6, '#5d2f1b'); d.rect(12, 6, 2, 3, '#f1e4cf'); },
  pollo: (d) => { d.blob(7, 9, 5.5, 4.5, '#c97a36'); d.blob(6, 8, 3, 2, '#e0974c', false); d.rect(11, 4, 2, 5, '#f1e4cf'); d.rect(12, 2, 2, 2, '#ffffff'); d.rect(10, 2, 2, 2, '#ffffff'); },
  pescado: (d) => { d.blob(8, 8, 6, 3.5, '#d99a52'); d.rect(1, 6, 2, 1, '#b8783a'); d.rect(0, 5, 2, 1, '#b8783a'); d.rect(0, 10, 2, 1, '#b8783a'); d.rect(1, 9, 2, 1, '#b8783a'); d.rect(1, 7, 2, 2, '#c98a44'); d.px(12, 7, '#2a1a1a'); d.line(6, 9, 10, 9, '#a96a2c'); },
  sopa: (d) => { d.rect(2, 7, 12, 1, '#c8a06a'); d.rect(2, 8, 12, 2, '#8a5a32'); d.rect(3, 10, 10, 2, '#7a4c28'); d.rect(5, 12, 6, 1, '#6a4020'); d.rect(3, 6, 10, 1, '#b5805a'); d.px(5, 6, '#e05a4a'); d.px(9, 6, '#f2e3c8'); d.px(11, 6, '#e05a4a'); d.px(7, 6, '#d9c39a'); d.line(5, 4, 6, 2, '#ffffff'); d.line(10, 4, 11, 2, '#ffffff'); },
  pastel: (d) => { d.rect(2, 7, 12, 7, '#d8a35e'); d.rect(2, 7, 12, 3, '#fbf6f0'); d.rect(2, 10, 12, 1, '#e3c9a6'); d.rect(3, 6, 10, 1, '#ffffff'); for (const x of [3, 6, 9, 12]) d.px(x, 7, '#e2344a'); d.px(4, 9, '#f1e4ea'); d.rect(2, 12, 12, 1, '#c08848'); },
  galleta: (d) => { d.blob(8, 8, 6, 6, '#c98a47'); for (const [x, y] of [[5, 6], [9, 5], [10, 9], [6, 10], [8, 8]]) d.px(x, y, '#4a2a16'); },
  tarta: (d) => { d.blob(8, 9, 6.5, 4.5, '#e8902a', false); d.rect(0, 0, 16, 7, null); d.rect(2, 7, 12, 2, '#f2b04a'); d.rect(2, 11, 12, 2, '#c47a2a'); d.rect(3, 6, 10, 1, '#f4c470'); d.px(5, 8, '#ffd78a'); d.px(9, 8, '#ffd78a'); d.rect(2, 13, 12, 1, '#a6611c'); },
  pan: (d) => { d.blob(8, 9, 7, 4, '#c98a47'); d.blob(7.5, 8, 5.5, 2.6, '#dca05c', false); d.line(5, 7, 6, 9, '#a46a30'); d.line(8, 7, 9, 9, '#a46a30'); d.line(11, 7, 12, 9, '#a46a30'); },
  papa: (d) => { d.blob(8, 9, 6, 4.5, '#c9a052'); d.blob(7, 7.5, 3, 1.8, '#f4e6a8', false); d.px(5, 10, '#8a6a2c'); d.px(10, 11, '#8a6a2c'); d.line(8, 6, 9, 5, '#ffffff'); },
  'manzana-dorada': (d) => { d.blob(8, 9.5, 5.5, 5, '#f2c232'); d.rect(8, 2, 1, 3, '#8a6a2c'); d.rect(9, 3, 3, 1, '#f7d860'); d.px(5, 7, '#fff7c8'); d.px(12, 6, '#ffffff'); d.px(3, 12, '#ffffff'); },
  'pocion-energia': (d) => potion(d, '#36a6ef'),
  'pocion-feliz': (d) => potion(d, '#ef5ca8'),
  'pocion-max': (d) => { potion(d, '#9a5cf0'); d.px(6, 9, '#ffe56a'); d.px(9, 11, '#ffe56a'); }
};
function potion(d, c) {
  d.rect(7, 1, 2, 1, '#8a5a32');
  d.rect(7, 2, 2, 3, '#d8e4f0');
  d.blob(8, 10, 5, 4.6, c);
  d.rect(5, 6, 6, 1, '#d8e4f0');
  d.px(5, 9, '#ffffff'); d.px(6, 8, '#ffffff');
}

const dir = path.join(__dirname, '..', '..', 'renderer', 'images', 'pexy');
for (const [id, draw] of Object.entries(FOODS)) fs.writeFileSync(path.join(dir, 'comida-' + id + '.svg'), svg(sprite(draw)));
console.log(Object.keys(FOODS).length + ' comidas en pixel art');
