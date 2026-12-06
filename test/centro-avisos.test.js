'use strict';
// Búsqueda global (Ctrl+K) y centro de avisos de la barra superior.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const top = fs.readFileSync(path.join(root, 'renderer', 'topbar.js'), 'utf8');
const menu = fs.readFileSync(path.join(root, 'renderer', 'app', '09-ajustes-menu.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'renderer', 'styles.css'), 'utf8');

// Las secciones de Ajustes se abren por su nombre fijo (data-sec), no por el texto visible, que cambia al traducir.
assert.match(menu, /b\.dataset\.sec = n;/);
assert.match(menu, /find\(\(b\) => b\.dataset\.sec === target\)/, 'las tarjetas del resumen usan data-sec');
assert.match(top, /function openSettingsSection\(sec\)/);
assert.ok(!/textContent\.trim\(\) === 'Notificaciones'/.test(top), 'no depender del texto en español');
assert.match(top, /openSettingsSection\('Notificaciones'\)/);
assert.match(top, /#page-settings \.set-item/, 'la búsqueda incluye las secciones de Ajustes');
assert.match(top, /modpackInstalled/, 'la búsqueda incluye los modpacks');

// Enter no debe activar el botón que recibe el foco al abrir Ajustes.
assert.match(top, /e\.key === 'Enter' && shown\[sel\]\) \{ e\.preventDefault\(\); run\(shown\[sel\]\); \}/);

// Centro de avisos: historial en memoria (máx. 50), filtros, no leídos y borrar.
assert.match(top, /log\.length = Math\.min\(log\.length, 50\);/);
assert.ok(!/localStorage|sessionStorage|writeFile/.test(top.slice(top.indexOf('const log = []'), top.indexOf('window.toast = function'))), 'el historial no se guarda en disco');
assert.match(top, /if \(!\(noticeList && noticeList\.isConnected\)\) unread\+\+;/, 'con el centro abierto no suma no leídos');
for (const f of ["'all', 'Todos'", "'error', 'Errores'", "'warn', 'Advertencias'", "'info', 'Info'"]) assert.ok(top.includes(f), 'filtro ' + f);
assert.match(top, /setAttribute\('aria-pressed'/);
assert.match(top, /'Borrar historial'/);
for (const m of top.matchAll(/innerHTML\s*=\s*([^;]+);/g)) assert.ok(/^(ICON\.\w+|'<svg[^']*')$/.test(m[1].trim()), 'innerHTML solo con iconos fijos: ' + m[1].slice(0, 40));
assert.match(css, /\.top-pop\.notice-pop \{/);
assert.match(top, /mk\('span', 'notice-message', showText\(n\.text\)\)/, 'el historial respeta el modo streamer');
assert.match(top, /addEventListener\('nova-streamer', \(\) => paintNotices\(\)\)/, 'si cambia el modo streamer con el centro abierto, se repinta');
assert.match(fs.readFileSync(path.join(root, 'renderer', 'app', '05-cuenta-jugar.js'), 'utf8'), /dispatchEvent\(new Event\('nova-streamer'\)\)/);
assert.match(top, /typeof maskNick === 'function' \? maskNick\(t\) : t/);

// Textos nuevos traducidos en los 7 idiomas.
const textos = ['Centro de avisos', 'Borrar historial', 'Todos', 'Errores', 'Advertencias', 'Info', 'Configurar notificaciones',
  'No hay avisos en esta categoría.', 'Todavía no hay avisos en esta sesión.', 'Buscar páginas, ajustes o modpacks…',
  'Ajustes · Configuración', 'Acceso directo · Ajustes', 'Nada coincide.'];
for (const f of fs.readdirSync(path.join(root, 'renderer', 'lang'))) {
  const pack = JSON.parse(fs.readFileSync(path.join(root, 'renderer', 'lang', f), 'utf8'));
  for (const t of textos) assert.ok(typeof pack.strings[t] === 'string' && pack.strings[t], f + ': falta «' + t + '»');
}
console.log('centro-avisos.test OK');
