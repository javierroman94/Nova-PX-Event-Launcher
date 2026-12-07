'use strict';
// Fotografía los cuartos de bloques de tools/pexy-3d/cuartos.src.js y los guarda como fondos JPEG de la casa de mascotas.
// Uso: node tools/pexy-3d/cuartos.js   (necesita Playwright con Chromium; ruta opcional en la variable PW)
const fs = require('fs');
const os = require('os');
const path = require('path');
const esbuild = require('esbuild');

let chromium;
try { ({ chromium } = require(process.env.PW || 'playwright')); } catch { console.log('Playwright no está instalado.'); process.exit(1); }

const OUT = { sala: 'sala-bloques.jpg', cocina: 'cocina-bloques.jpg', bano: 'bano-bloques.jpg', dormitorio: 'dormitorio-bloques.jpg', juegos: 'juegos-bloques.jpg', armario: 'armario-bloques.jpg' };

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cuartos-'));
  esbuild.buildSync({ entryPoints: [path.join(__dirname, 'cuartos.src.js')], outfile: path.join(tmp, 'cuartos.js'), bundle: true, format: 'iife' });
  fs.writeFileSync(path.join(tmp, 'index.html'), '<!doctype html><body style="margin:0"><script src="cuartos.js"></script></body>');
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1536, height: 1024 } });
  page.on('pageerror', (e) => console.error(e.message));
  await page.goto('file://' + path.join(tmp, 'index.html'));
  const dir = path.join(__dirname, '..', '..', 'renderer', 'images', 'pexy');
  for (const [name, file] of Object.entries(OUT)) {
    await page.evaluate((n) => globalThis.renderRoom(n), name);
    await page.locator('canvas').screenshot({ path: path.join(dir, file), type: 'jpeg', quality: 86 });
    console.log(file);
  }
  await browser.close();
  fs.rmSync(tmp, { recursive: true, force: true });
})();
