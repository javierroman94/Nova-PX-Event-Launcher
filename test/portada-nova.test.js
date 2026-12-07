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
// El logotipo NOVA PX en blanco va sobre la imagen de la estrella del héroe de Inicio.
assert.ok(fs.existsSync(path.join(root, 'renderer', 'images', 'nova-px-logo-blanco.png')), 'falta el logotipo blanco');
assert.match(fs.readFileSync(path.join(root, 'renderer', 'workspace.css'), 'utf8'), /url\("images\/nova-px-logo-blanco\.png"\)/);
console.log('portada-nova.test OK');
