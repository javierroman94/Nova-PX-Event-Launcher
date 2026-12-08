'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const themes = require('../lib/themes');
const remote = require('../lib/remote');
const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');
const theme = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'theme.js'), 'utf8');
const collection = ['nova', 'dark', 'light', 'oled', 'contraste', 'tokyonight', 'sakura', 'nether', 'end'];

assert.strictEqual(themes.EXTRA.length, 14);
assert.strictEqual(themes.ALL.length, 19);
// Alto contraste: paleta propia, sin imagen de fondo, foco amarillo y respeto al modo de alto contraste de Windows.
const ws = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'workspace.css'), 'utf8');
assert.ok(ws.includes(':root[data-theme="contraste"] {'), 'paleta de alto contraste');
assert.ok(ws.includes(':root[data-theme="contraste"] #app-bg { display: none !important; }'), 'sin fondo personalizado');
assert.ok(ws.includes(':root[data-theme="contraste"] :focus-visible { outline: 3px solid #ffd400'), 'foco visible');
assert.ok(ws.includes('@media (forced-colors: active)'), 'alto contraste de Windows');
assert.ok(html.includes('<option value="contraste">Alto contraste</option>'), 'contraste: opción en Admin');
assert.deepStrictEqual(remote.THEMES, themes.ALL);
for (const t of themes.EXTRA) {
  assert.ok(/^#[0-9a-f]{6}$/i.test(t.accent), `${t.id}: color`);
  assert.ok(css.includes(`:root[data-theme="${t.id}"] {`), `${t.id}: paleta en styles.css`);
  assert.ok(css.includes(`.tc-${t.id} {`), `${t.id}: vista previa`);
  if (collection.includes(t.id)) {
    assert.ok(html.includes(`data-theme-value="${t.id}" data-theme-category=`), `${t.id}: tarjeta categorizada en Ajustes`);
    assert.ok(new RegExp(`data-theme-value="${t.id}"[^>]*data-accent="${t.accent}"`).test(html), `${t.id}: acento de tarjeta`);
  }
  assert.ok(html.includes(`<option value="${t.id}">${t.name}</option>`), `${t.id}: opción en Admin`);
}
assert.strictEqual(new Set(themes.ALL).size, themes.ALL.length);
assert.ok(html.includes('id="theme-search"'), 'buscador de temas');
assert.ok(html.includes('id="theme-filters"'), 'filtros de temas');
assert.ok(theme.includes('function normalize(patch)'), 'validación de preferencias visuales');
// la lista de temas válidos de theme.js debe coincidir con lib/themes.js (si no, un tema nuevo vuelve a «nova»)
const lista = /const THEMES = new Set\(\[([^\]]+)\]\)/.exec(theme);
assert.ok(lista, 'THEMES en theme.js');
assert.deepStrictEqual(lista[1].match(/'([a-z0-9]+)'/g).map((x) => x.slice(1, -1)).sort(), [...themes.ALL].sort());
// cada tarjeta tiene una categoría que existe en los filtros, y hay una por tema
const cats = new Set([...html.matchAll(/data-theme-filter="([a-z]+)"/g)].map((m) => m[1]));
const tarjetas = [...html.matchAll(/data-theme-value="([a-z0-9]+)" data-theme-category="([a-z]+)"/g)];
assert.deepStrictEqual(tarjetas.map(([, id]) => id), collection, 'la galería muestra solo la colección seleccionada');
for (const [, id, cat] of tarjetas) assert.ok(cat !== 'all' && cats.has(cat), `${id}: categoría «${cat}» sin filtro`);
// los textos nuevos de la galería están traducidos en todos los idiomas
for (const f of fs.readdirSync(path.join(__dirname, '..', 'renderer', 'lang'))) {
  const pack = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'renderer', 'lang', f), 'utf8'));
  for (const k of ['Tema y estilo visual', 'Buscar tema…', 'Minimalistas', 'Creativos', 'No encontramos temas con ese nombre. Prueba otra búsqueda.']) assert.ok(pack.strings[k], `${f}: sin traducir «${k}»`);
  for (const k of ['18 temas', '3 de 18 temas']) assert.ok(pack.patterns.some((x) => new RegExp(x.match).test(k)), `${f}: sin patrón para «${k}»`);
}
// el panel de Admin ya acepta los temas nuevos
const clean = remote.sanitize({ theme: { preset: 'tokyonight' } });
assert.strictEqual(clean.theme.preset, 'tokyonight');
console.log('themes.test OK');
