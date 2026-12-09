'use strict';
// Rediseño, etapa 4: opciones nuevas de Ajustes, validadas en el proceso principal y usadas de verdad.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const leer = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8').replace(/\r\n/g, '\n');
const html = leer('renderer', 'index.html');
const main = leer('main.js');
const form = leer('renderer', 'app', '06-consola-ajustes.js');

for (const id of ['start-page', 'console-on-play', 'done-sound', 'mute-playing', 'hw-accel']) {
  assert.match(html, new RegExp(`id="${id}"`), id);
  assert.match(form, new RegExp(`\\$\\('${id}'\\)`), `${id} se lee y se rellena`);
}
// main.js solo guarda valores permitidos.
assert.match(main, /startPage: \['home', 'modpacks', 'last'\]\.includes\(s\.startPage\) \? s\.startPage : 'home'/);
assert.match(main, /consoleOnPlay: s\.consoleOnPlay === true/);
assert.match(main, /hwAccel: s\.hwAccel !== false/);
// La aceleración se apaga antes de que Electron esté listo.
assert.ok(main.indexOf('app.disableHardwareAcceleration()') < main.indexOf('app.whenReady()'));
// Cada opción tiene efecto.
const snd = leer('renderer', 'nova-sound.js');
assert.match(snd, /window\.novaPlaying && \(!window\.novaPrefs \|\| window\.novaPrefs\.mutePlaying !== false\)/);
// El silencio vale para los avisos y también para los sonidos del cursor (pasar y hacer clic).
assert.match(snd, /function playEvent\(name\) \{\n {4}if \(!on [^\n]*\n {4}if \(mutedWhilePlaying\(\)\) return;/);
assert.match(snd, /'pointerover', \(e\) => \{\n {4}if \([^\n]*mutedWhilePlaying\(\)\) return;/);
assert.match(snd, /'pointerdown', \(e\) => \{ if \(on && themed\(\) && !mutedWhilePlaying\(\)/);
// Al jugar un modpack no se vuelve a Inicio si el jugador pidió la consola.
assert.match(leer('renderer', 'app', '04-modpacks.js'), /if \(!\(window\.novaPrefs && window\.novaPrefs\.consoleOnPlay\)\) goTo\('home'\);/);
assert.match(leer('renderer', 'downloads.js'), /window\.novaPrefs\.doneSound === false/);
assert.match(leer('renderer', 'app', '05-cuenta-jugar.js'), /window\.novaPrefs\.consoleOnPlay\) \{ try \{ goTo\('console'\)/);
const ini = leer('renderer', 'app', '99-iniciar.js');
assert.ok(ini.indexOf("localStorage.getItem('novapx-last-page')") < ini.indexOf('setSession(st.session)'), 'la última página se lee antes de que la sesión vuelva a Inicio');
assert.match(leer('renderer', 'app', '01-base.js'), /const START_PAGES = \[[^\]]*\]/);
assert.doesNotMatch(leer('renderer', 'app', '01-base.js').match(/const START_PAGES = \[[^\]]*\]/)[0], /admin|account|settings/, 'nunca se abre solo en Admin, Cuenta ni Ajustes');
console.log('ajustes-etapa4: ok');
