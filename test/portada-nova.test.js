'use strict';
// Los perfiles Nova muestran la portada de Nova PX en lugar de la inicial del nombre.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const mp = fs.readFileSync(path.join(root, 'renderer', 'app', '04-modpacks.js'), 'utf8');
assert.match(mp, /const NOVA_COVER = 'images\/nova-px-portada\.jpg';/);
assert.ok(fs.existsSync(path.join(root, 'renderer', 'images', 'nova-px-portada.jpg')), 'falta la portada de Nova PX');
assert.match(mp, /if \(p\.preset === 'nova'\) return NOVA_COVER;/, 'packCover usa la portada de Nova PX');
assert.match(mp, /if \(!p\.icon && p\.preset === 'nova'\) return iconEl\(NOVA_COVER/, 'packIcon usa la portada de Nova PX');
// La regla de «Tus partidas» tiene que ganar a la de styles.css (misma especificidad o más).
assert.match(fs.readFileSync(path.join(root, 'renderer', 'workspace.css'), 'utf8'), /#page-home \.continue-list\.tp-shelf \{ grid-template-columns: repeat\(auto-fill, minmax\(min\(290px/);
// El banner de Nova PX (logotipo sobre blanco) va arriba del héroe de Inicio.
assert.ok(fs.existsSync(path.join(root, 'renderer', 'images', 'banner-nova-px.jpg')), 'falta el banner');
assert.match(fs.readFileSync(path.join(root, 'renderer', 'workspace.css'), 'utf8'), /url\("images\/banner-nova-px\.jpg"\)/);
// Menú lateral por grupos: Jugar, Tú y tus amigos, «Más» (lo que se usa menos) y Sistema.
const html = fs.readFileSync(path.join(root, 'renderer', 'index.html'), 'utf8');
const orden = [...html.matchAll(/nav-group">([^<]+)<|data-tab="([a-z]+)"|id="(nav-more)"/g)].slice(0, 20).map((m) => m[1] || m[2] || m[3]).join(' ');
assert.match(orden, /^Jugar home modpacks servers event horizon Recientes Tú y tus amigos friends skins nav-more versions shots stats console whatsnew Sistema settings admin/, orden);
assert.match(html, /<button[^>]*id="nav-horizon"[^>]*\shidden>/, 'Horizon se mantiene oculto hasta comprobar la configuración');
// «Más» se abre al navegar a una de sus secciones, no en cada repintado del indicador (si no, no se podría plegar).
const base = fs.readFileSync(path.join(root, 'renderer', 'app', '01-base.js'), 'utf8');
const mi = base.slice(base.indexOf('function moveIndicator()'), base.indexOf('const PAGE_TITLES'));
assert.doesNotMatch(mi, /setNavMore/, 'moveIndicator no reabre «Más»');
assert.match(base, /if \(selected && b\.closest\('#nav-more'\)\) setNavMore\(true, false\);/, 'goTo abre «Más»');
// Evento actual, Historial y Equipo van juntos en «Eventos», con pestañas en cada página.
assert.strictEqual((html.match(/<nav class="ev-tabs seg"/g) || []).length, 3);
assert.match(base, /\['mods', 'events', 'team'\]\.includes\(tab\) \? 'event' : tab/);
console.log('portada-nova.test OK');
