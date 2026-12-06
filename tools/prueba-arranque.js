/* Prueba de arranque de la interfaz: abre la pantalla con datos simulados, recorre todas las pestañas y falla si
   aparece cualquier error de JavaScript. Necesita Playwright (npm i -g playwright && npx playwright install chromium). */
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  // En CI (SMOKE_OBLIGATORIO=1) omitirla sería un falso verde: falla.
  if (process.env.SMOKE_OBLIGATORIO === '1') { console.error('Prueba de arranque: FALLÓ, Playwright no está instalado.'); process.exit(1); }
  console.log('Playwright no está instalado: se omite la prueba de arranque.'); process.exit(0);
}

(async () => {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});
  const context = await browser.newContext({ viewport: { width: 1300, height: 800 }, ignoreHTTPSErrors: true });
  const errors = [];
  const simularEquipo = async (totalRamGb) => {
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push('pageerror: ' + (e.stack || e.message).split('\n').slice(0, 2).join(' | ')));
    await page.addInitScript((totalRamGb) => {
      localStorage.setItem('px.pet.born', '1');
      const base = {
        getConfig: { version: '1.0.0', launcherName: 'Nova PX - Event Launcher', events: [], mods: [], server: { name: 'Servidor', host: 'play.example.com' }, links: {} },
        getSettings: { intro: false, welcomed: true, onboarded: true, theme: 'nova' },
        appState: { session: { name: 'Jugador', mode: 'offline', id: 'x' }, log: [] },
        systemInfo: { totalRamGb, freeRamGb: Math.min(totalRamGb || 0, 9), cpus: 8, platform: 'win32' }
      };
      window.api = new Proxy({}, { get: (t, k) => {
        if (k in base) return async () => base[k];
        if (String(k).startsWith('on')) return () => () => {};
        return async () => [];
      } });
    }, totalRamGb);
    await page.goto('file://' + path.join(__dirname, '..', 'renderer', 'index.html'));
    return page;
  };
  const page = await simularEquipo(16);
  await page.waitForSelector('.tab-btn', { timeout: 15000 }).catch(() => errors.push('La pantalla principal no llegó a cargar.'));
  await page.waitForTimeout(1500);
  const tabs = await page.$$eval('.tab-btn[data-tab]', (bs) => bs.filter((b) => !b.hidden).map((b) => b.dataset.tab));
  for (const t of tabs) {
    await page.click(`.tab-btn[data-tab="${t}"]`).catch(() => {});
    await page.waitForTimeout(250);
    if (t === 'settings') {
      // Ajustes es una ventana superpuesta: debe abrirse por encima de todo (barra lateral incluida) y cerrarse con Esc.
      const cubre = await page.evaluate(() => {
        const o = document.getElementById('page-settings');
        if (!o || !o.classList.contains('open')) return 'no se abrió';
        const r = o.getBoundingClientRect();
        const top = document.elementFromPoint(12, 12);
        return r.width >= window.innerWidth - 1 && r.height >= window.innerHeight - 1 && o.contains(top) ? 'ok' : 'no cubre la ventana';
      });
      if (cubre !== 'ok') errors.push(`Ajustes superpuesto: ${cubre}.`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      if (await page.evaluate(() => document.getElementById('page-settings').classList.contains('open'))) errors.push('Ajustes no se cierra con Esc.');
    }
  }
  // Pexy está desactivado desde la 1.2.1: no debe quedar ni su botón ni su ventana ni su globo.
  const pexy = await page.evaluate(() => ['#pet-chip', '#pet-bubble', '#pet-hit', 'dialog.pl-care', '#fun-pet'].filter((q) => document.querySelector(q)).concat(window.NovaMascot ? ['NovaMascot'] : []));
  if (pexy.length) errors.push('Quedan restos de Pexy: ' + pexy.join(', ') + '.');
  // La recomendación solo aparece si la asignación deja al menos 3 GB para el sistema.
  const recomendacion = '#page-settings button[title*="reserva al menos 3 GB"]';
  const sugerida = await page.locator(recomendacion + ' b').allTextContents();
  if (sugerida.length !== 1 || sugerida[0] !== '8 GB') errors.push('RAM: se esperaban 8 GB recomendados en el equipo de 16 GB.');
  for (const total of [2, 3, null]) {
    const equipo = await simularEquipo(total);
    await equipo.waitForFunction((valor) => document.getElementById('ram-hint')?.textContent.includes(`tiene ${valor} GB`), total, { timeout: 5000 });
    if (await equipo.locator(recomendacion).count()) errors.push(`RAM: apareció una recomendación con total ${total}.`);
    await equipo.close();
  }
  await browser.close();
  const uniq = [...new Set(errors)];
  if (uniq.length) { console.error('Prueba de arranque: FALLÓ\n - ' + uniq.join('\n - ')); process.exit(1); }
  console.log(`Prueba de arranque: OK (${tabs.length} pestañas recorridas, sin errores).`);
})();
