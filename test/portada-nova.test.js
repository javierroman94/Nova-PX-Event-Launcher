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
// Menú lateral por grupos: Jugar, Tu perfil, Comunidad y Sistema; Mascotas va después de Skins.
const html = fs.readFileSync(path.join(root, 'renderer', 'index.html'), 'utf8');
const orden = [...html.matchAll(/nav-group">([^<]+)<|data-tab="([a-z]+)"/g)].slice(0, 22).map((m) => m[1] || m[2]).join(' ');
assert.match(orden, /^Jugar home versions modpacks servers Recientes Tu perfil skins shots stats Comunidad friends event events team Sistema settings console whatsnew admin/, orden);
assert.match(fs.readFileSync(path.join(root, 'renderer', 'pexy-house.js'), 'utf8'), /skinsBtn\.after\(navBtn\)/);
console.log('portada-nova.test OK');
