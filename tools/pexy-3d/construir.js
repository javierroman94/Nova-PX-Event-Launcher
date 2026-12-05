'use strict';
// Empaqueta el panda 3D (three.js incluido) como script clásico minificado para el renderer.
// Uso: npm run build:pexy3d
const path = require('path');
const esbuild = require('esbuild');
const root = path.join(__dirname, '..', '..');
esbuild.buildSync({
  entryPoints: [path.join(__dirname, 'pexy-3d.src.js')],
  outfile: path.join(root, 'renderer', 'vendor', 'pexy-3d.js'),
  bundle: true, minify: true, format: 'iife', target: ['chrome120'],
  legalComments: 'inline',
  banner: { js: '/* Nova PX: panda 3D de Pexy. Generado por tools/pexy-3d/construir.js; no editar a mano. Incluye three.js (MIT, © 2010-2025 three.js authors). */' }
});
console.log('renderer/vendor/pexy-3d.js listo');
