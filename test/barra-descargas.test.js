'use strict';
// Una descarga se ve en un solo sitio: el botón de descargas de arriba. El panel «Jugando ahora» de Inicio (#np) no se
// dibuja (sigue en el DOM porque el botón copia lo que dice). Antes salían tres barras a la vez.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const leer = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const css = leer('renderer', 'styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

assert.match(css, /(^|\})\s*#np\s*\{\s*display:\s*none;\s*\}/, '#np no se dibuja');
const dl = leer('renderer', 'downloads.js');
const fn = dl.slice(dl.indexOf('function paintButton()'), dl.indexOf('function paintPanel()'));
assert.match(fn, /classList\.add\('busy'\)/, 'el botón de arriba muestra que hay algo descargándose');
assert.match(fn, /setProperty\('--p'/, 'y se rellena con el porcentaje');
assert.match(fn, /aria-label/, 'el lector de pantalla oye el porcentaje');
assert.match(dl, /window\.Downloads = \{[^}]*\bclear\b/, '«Preparando…» se quita sin ir al historial');

const ui = leer('renderer', 'app', '12-nova-ui.js');
assert.match(ui, /D\.progress\(TASK,/, '«Preparando…» se copia al botón de descargas');
assert.match(ui, /np\.click\(\)/, 'pulsar la tarea reabre el panel de juego');
// Sin barra de progreso (perfil ya instalado o jugando) el panel sigue alcanzable: entrada tranquila y pastilla de estado.
assert.match(ui, /const on = !!np && !np\.hidden;/, 'la entrada existe mientras #np esté visible, con o sin porcentaje');
assert.match(ui, /reopen, !withPct\)/);
assert.match(ui, /pill\.addEventListener\('click'/, 'la pastilla «Jugando» reabre el panel');

// Prueba de comportamiento: el botón muestra el menor porcentaje y vuelve a su estado sin tareas.
const vm = require('vm');
const nodes = {};
const node = (id) => (nodes[id] ||= { id, hidden: true, textContent: '', attrs: {}, style: { props: {}, setProperty(k, v) { this.props[k] = v; }, removeProperty(k) { delete this.props[k]; } }, classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); } }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener() {} });
const sandbox = { window: {}, localStorage: { getItem: () => null, setItem() {} }, document: { getElementById: node, addEventListener() {}, createElement: () => node('x' + Math.random()), body: { append() {} } }, setTimeout, clearTimeout };
vm.runInNewContext(dl, sandbox);
const D = sandbox.window.Downloads;
D.progress('a', 'Mod A', '', 40);
D.progress('b', 'Mod B', '', 75);
assert.ok(nodes['top-dl'].classList.set.has('busy'));
assert.strictEqual(nodes['top-dl-text'].textContent, '40%');
assert.strictEqual(nodes['top-dl'].style.props['--p'], '40%');
D.clear('a');
assert.strictEqual(nodes['top-dl-text'].textContent, '75%');
D.done('b', true);
// Una tarea tranquila sale en la lista, pero no rellena el botón.
D.progress('j', 'Jugando', '', -1, () => {}, true);
assert.ok(!nodes['top-dl'].classList.set.has('busy'));
assert.strictEqual(D.active(), 1);
D.clear('j');
assert.ok(!nodes['top-dl'].classList.set.has('busy'));
assert.strictEqual(nodes['top-dl-text'].hidden, true);
console.log('barra-descargas: ok');
