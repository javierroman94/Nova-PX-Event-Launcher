/* Prueba de arranque de la interfaz: abre la pantalla con datos simulados, recorre todas las pestañas y falla si
   aparece cualquier error de JavaScript. Necesita Playwright (npm i -g playwright && npx playwright install chromium). */
const path = require('path');
const { pathToFileURL } = require('url');
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  // En CI (SMOKE_OBLIGATORIO=1) omitirla sería un falso verde: falla.
  if (process.env.SMOKE_OBLIGATORIO === '1') { console.error('Prueba de arranque: FALLÓ, Playwright no está instalado.'); process.exit(1); }
  console.log('Playwright no está instalado: se omite la prueba de arranque.'); process.exit(0);
}

(async () => {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy } } : {});
  const page = await (await browser.newContext({ viewport: { width: 1300, height: 800 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + (e.stack || e.message).split('\n').slice(0, 2).join(' | ')));
  const preview = process.env.NOVA_UI_PREVIEW_DIR;
  const capture = async (name) => {
    if (preview) await page.screenshot({ path: path.join(preview, name + '.png'), animations: 'disabled' });
  };
  await page.addInitScript(() => {
    localStorage.setItem('px.pet.born', '1');
    localStorage.setItem('px.pet.life', JSON.stringify({ name: 'Pexy anterior', xp: 420, coins: 123, gameBest: { stars: 30 } }));
    const base = {
      getConfig: { version: '1.0.0', launcherName: 'Nova PX - Event Launcher', events: [], mods: [], server: { name: 'Servidor', host: 'play.example.com' }, links: {} },
      getSettings: { intro: false, welcomed: true, onboarded: true, theme: 'nova', season: 'off' },
      modpackInstalled: [
        { id: 'cumbres', title: 'Cumbres de obsidiana', mcVersion: '1.21.1', lastPlayedAt: new Date().toISOString(), loader: { type: 'fabric' }, provider: 'custom', preset: 'nova' },
        { id: 'survival', title: 'Supervivencia clásica', mcVersion: '1.20.1', provider: 'imported', loader: { type: 'forge' }, settings: { ramGb: 6 } },
        { id: 'construccion', title: 'Taller de construcción', mcVersion: '26.2', provider: 'copy', loader: { type: 'vanilla' } }
      ],
      modpackProviders: { modrinth: true, curseforge: true, ftb: true },
      modpackSearch: { total: 1, items: [{ id: 'exploracion', title: 'Exploración cooperativa', author: 'Equipo de prueba', downloads: 6300, summary: 'Un modpack para recorrer el mundo con amigos.', provider: 'modrinth' }] },
      instanceContent: { offline: true, items: [
        { type: 'mod', name: 'Sodium', file: 'sodium.jar', size: 1604500, version: '0.6.13', enabled: true },
        { type: 'resourcepack', name: 'Texturas Nova', file: 'nova.zip', size: 37000, enabled: true }
      ] },
      srvAllowed: true,
      srvList: [
        { id: 'redstone', name: 'Laboratorio Redstone', type: 'paper', mc: '1.21.1', ramGb: 4, running: true, eula: true },
        { id: 'fabric', name: 'Pruebas de Fabric', type: 'fabric', mc: '1.20.1', ramGb: 6, running: false, eula: true }
      ],
      srvTypes: [
        { id: 'paper', label: 'Paper', content: [{ id: 'plugin', label: 'Plugins' }] },
        { id: 'fabric', label: 'Fabric', content: [{ id: 'mod', label: 'Mods' }] }
      ],
      srvVersions: ['1.21.1', '1.20.1'],
      srvPluginsList: { plugins: [] },
      modpackMcVersions: ['26.3', '26.2', '26.1', '1.21.4', '1.21.1', '1.21', '1.20.1', '1.8.9'],
      mcVersionMeta: { versions: { '26.3': { type: 'release', time: '2026-09-15T00:00:00Z' } } },
      mojangVersionArt: {
        '26.3': { image: 'https://launchercontent.mojang.com/v2/images/dappledcamp540x540.jpg', source: 'mojang' },
        '26.2': { image: 'https://launchercontent.mojang.com/v2/images/26.2540x540.jpg', source: 'mojang' },
        '26.1': { image: 'https://launchercontent.mojang.com/v2/images/26.1540x540.jpg', source: 'mojang' },
        '1.21.4': { image: 'https://launchercontent.mojang.com/v2/images/1.21.4540x540.jpg', source: 'mojang' },
        '1.21.1': { image: 'https://launchercontent.mojang.com/v2/images/1.21.1540x540.jpg', source: 'mojang' },
        '1.20.1': { image: 'https://launchercontent.mojang.com/v2/images/5GW9TGsMULr7xEsDrhxS3n1.20.1.jpeg', source: 'mojang' }
      },
      appState: { session: { name: 'Jugador', mode: 'offline', id: 'x' }, log: [] },
      systemInfo: { totalRamGb: 16, freeRamGb: 9, cpus: 8, platform: 'win32' }
    };
    window.api = new Proxy({}, { get: (t, k) => {
      if (k in base) return async () => base[k];
      if (k === 'getData') return async (name) => name === 'manifest' ? {
        event: { name: 'La frontera del End', status: 'active' }, minecraftVersion: '1.21.1', loader: { type: 'fabric' }, mods: []
      } : [];
      if (k === 'srvLog') return async (id) => id === 'redstone'
        ? { running: true, lines: ['[Server thread/INFO]: Starting Minecraft server 1.21.1', '[Server thread/INFO]: Preparing level «world»', '[Server thread/INFO]: Done (2.14s)! For help, type "help"'] }
        : { running: false, lines: [] };
      if (k === 'srvPropsGet') return async (id) => ({ 'server-port': id === 'redstone' ? 25580 : 25565 });
      // El editor de skins manda su PNG y recibe la misma imagen como vista previa.
      if (k === 'skinsEditorSet') return async (bytes) => { window.__skinEditada = bytes.length; let b = ''; for (const x of bytes) b += String.fromCharCode(x); return { dataUrl: 'data:image/png;base64,' + btoa(b) }; };
      if (String(k).startsWith('on')) return () => () => {};
      return async () => [];
    } });
  });
  if (!preview) await page.route('https://launchercontent.mojang.com/v2/images/**', (route) => route.fulfill({
    path: path.join(__dirname, '..', 'renderer', 'images', 'nova-client-cover.jpg'), contentType: 'image/jpeg'
  }));
  const renderer = (name) => pathToFileURL(path.join(__dirname, '..', 'renderer', name)).href;
  await page.goto(renderer('index.html'));
  await page.waitForSelector('.tab-btn', { timeout: 15000 }).catch(() => errors.push('La pantalla principal no llegó a cargar.'));
  await page.waitForTimeout(1500);
  await page.locator('#lp-pack-title').filter({ hasText: 'Cumbres de obsidiana' }).waitFor({ timeout: 5000 });
  await capture('nova-inicio');
  const tabs = await page.$$eval('.tab-btn[data-tab]', (bs) => bs.filter((b) => !b.hidden).map((b) => b.dataset.tab));
  for (const t of tabs) {
    // Las secciones que se usan menos están dentro de «Más», que hay que abrir primero.
    if (await page.locator(`#nav-more .tab-btn[data-tab="${t}"]`).count() && await page.locator('#nav-more').isHidden()) await page.click('#nav-more-btn');
    await page.click(`.tab-btn[data-tab="${t}"]`, { timeout: 3000 }).catch(() => errors.push(`No se pudo abrir la pestaña ${t}.`));
    await page.waitForTimeout(250);
    if (t === 'pexy-house') {
      const house = page.locator('#page-pexy-house');
      const name = house.locator('#pxy-name-input');
      const pet = house.locator('#pxy-pet');
      if (await name.isVisible()) {
        const dog = house.locator('.pxy-species [data-species="dog"]');
        await dog.press('Enter');
        if (await pet.getAttribute('data-species') !== 'dog') errors.push('La adopción no carga el perro.');
        await capture('nova-mascotas-perro');
        await house.locator('.pxy-species [data-species="cat"]').press('Enter');
        if (await pet.getAttribute('data-species') !== 'cat') errors.push('La adopción no cambia al gato.');
        await capture('nova-mascotas-gato');
        await name.fill('Moka');
        await name.press('Enter');
        const adopted = await page.evaluate(() => JSON.parse(localStorage.getItem('px.pet.house')));
        if (adopted?.species !== 'cat' || adopted?.name !== 'Moka') errors.push('La adopción no guarda la especie y el nombre.');
        if (adopted?.coins !== 0 || adopted?.xp !== 0 || Object.keys(adopted?.gameBest || {}).length) {
          errors.push(`La adopción debe empezar de cero (${adopted?.coins} monedas, ${adopted?.xp} XP).`);
        }
      }
      await capture('nova-pexy');
      const love = house.locator('#pxy-love-v');
      const before = Number.parseInt(await love.textContent(), 10);
      await pet.scrollIntoViewIfNeeded();
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const body = await pet.boundingBox();
      await page.mouse.move(body.x + body.width * 0.45, body.y + body.height * 0.60);
      await page.mouse.down();
      await page.mouse.move(body.x + body.width * 0.57, body.y + body.height * 0.60, { steps: 5 });
      await page.mouse.up();
      const after = Number.parseInt(await love.textContent(), 10);
      const reaction = await house.locator('#pxy-speech').textContent();
      if (after !== Math.min(100, before + 6) || !/Me encantan los mimos/.test(reaction)) {
        errors.push(`Pexy no reconoce una caricia como una sola interacción (${before}% → ${after}%, ${reaction}).`);
      }
      await pet.press('Enter');
      if (Number.parseInt(await love.textContent(), 10) !== Math.min(100, after + 6)) errors.push('Pexy no responde al teclado.');
      const food = house.locator('[data-need="hunger"]');
      await food.focus();
      await page.keyboard.press('Enter');
      if (await food.getAttribute('aria-current') !== 'location') errors.push('Pexy no indica la habitación activa.');
      const firstMeal = house.locator('.pxy-food').first();
      await firstMeal.focus();
      await page.keyboard.press('Enter');
      if (!await house.locator('.pxy-food:focus').count()) errors.push('Pexy pierde el foco al darle comida.');
      await capture('nova-pexy-cocina');
      const bamboo = house.locator('.pxy-food[data-food="bambu"]');
      const bambooCount = Number.parseInt(await bamboo.textContent(), 10);
      const snack = await bamboo.boundingBox();
      const kitchenBody = await pet.boundingBox();
      await page.mouse.move(snack.x + snack.width / 2, snack.y + snack.height / 2);
      await page.mouse.down();
      await page.mouse.move(kitchenBody.x + kitchenBody.width / 2, kitchenBody.y + kitchenBody.height * 0.45, { steps: 8 });
      await page.mouse.up();
      if (Number.parseInt(await bamboo.textContent(), 10) !== bambooCount - 1) errors.push('Pexy no come al arrastrar el bambú desde la mesa.');
      const market = house.locator('.pxy-needs [data-panel="market"]');
      await market.focus();
      await page.keyboard.press('Enter');
      const shop = house.locator('#pxy-panel-market');
      await shop.waitFor();
      const drinks = shop.getByRole('button', { name: 'Bebidas', exact: true });
      await drinks.press('Enter');
      if (await drinks.getAttribute('aria-pressed') !== 'true' || !await shop.getByRole('button', { name: 'Cubo de leche', exact: true }).count()) {
        errors.push('El mercado de Pexy no cambia de categoría.');
      }
      await capture('nova-pexy-mercado');
      await page.keyboard.press('Escape');
      if (await market.evaluate((button) => button !== document.activeElement)) errors.push('Pexy no devuelve el foco al cerrar el mercado.');
      await house.locator('[data-need="energy"]').press('Enter');
      const lamp = house.locator('#pxy-lamp');
      await lamp.press('Enter');
      if (await lamp.getAttribute('aria-label') !== 'Encender la luz' || await pet.getAttribute('data-pose') !== 'durmiendo') {
        errors.push('La lámpara del dormitorio no pone a dormir a Pexy.');
      }
      await capture('nova-pexy-dormitorio');
      await lamp.press('Enter');
      if (await pet.getAttribute('data-pose') === 'durmiendo') errors.push('La lámpara no despierta a Pexy.');
      await house.locator('[data-need="hygiene"]').press('Enter');
      await house.getByRole('button', { name: 'Jabón', exact: true }).press('Enter');
      if (!await house.locator('#pxy-bubbles i').count()) errors.push('El jabón de Pexy no crea burbujas.');
      await capture('nova-pexy-bano');
      await house.locator('.pxy-side [data-room="games"]').press('Enter');
      await house.locator('#pxy-panel-games').waitFor();
      await capture('nova-pexy-juegos');
      await page.keyboard.press('Escape');
      await house.locator('.pxy-side [data-panel="wardrobe"]').press('Enter');
      await house.locator('#pxy-panel-wardrobe').waitFor();
      await capture('nova-pexy-armario');
      await page.keyboard.press('Escape');
    }
    if (t === 'modpacks') {
      const library = page.locator('#mp-view-library');
      const card = library.locator('[data-pack="cumbres"]');
      await card.waitFor({ timeout: 5000 });
      await capture('nova-biblioteca');
      await library.getByRole('button', { name: 'Lista', exact: true }).click();
      if (await library.locator('.mp-grid').getAttribute('data-view') !== 'list') errors.push('La biblioteca no cambia a lista.');
      await library.getByRole('searchbox').fill('clasica');
      if (await library.locator('[data-pack]').count() !== 1 || !await library.locator('[data-pack="survival"]').count()) errors.push('La búsqueda de la biblioteca no reconoce títulos sin tilde.');
      await library.getByRole('searchbox').fill('');
      await card.getByRole('button', { name: /Más acciones/ }).click();
      await page.getByRole('menuitem', { name: 'Fijar arriba' }).click();
      await library.getByRole('button', { name: 'Fijados', exact: true }).click();
      if (await library.locator('[data-pack]').count() !== 1) errors.push('El filtro de fijados no funciona.');
      await library.getByRole('button', { name: 'Todos', exact: true }).click();
      await card.getByRole('button', { name: 'Cumbres de obsidiana', exact: true }).click();
      await page.locator('#mp-content-list').getByText('Sodium', { exact: true }).waitFor({ timeout: 5000 });
      await capture('nova-instancia-modpack');
      await page.getByRole('tab', { name: 'Contenido' }).focus();
      await page.keyboard.press('ArrowRight');
      if (!await page.getByRole('tabpanel', { name: 'Archivos' }).isVisible()) errors.push('La ficha de instancia no cambia de pestaña con el teclado.');
      await page.locator('#mp-detail-back').click();
      await library.getByRole('button', { name: 'Cuadrícula', exact: true }).click();
      await library.getByRole('button', { name: 'Explorar modpacks' }).click();
      await page.locator('#mp-results').getByText('Exploración cooperativa').waitFor({ timeout: 5000 });
      await capture('nova-catalogo-modpacks');
      await page.locator('#mp-back-lib').click();
    }
    if (t === 'event') await capture('nova-evento');
    if (t === 'versions') {
      await page.locator('#vr-src').selectOption('vanilla');
      await page.locator('#vr-grid [data-series="1.21"]').click();
      await page.locator('#vr-ver').selectOption('1.21.1');
      const a = await page.locator('#vr-art img').getAttribute('src', { timeout: 4000 }).catch(() => '');
      await page.locator('#vr-ver').selectOption('1.21.4');
      const b = await page.locator('#vr-art img').getAttribute('src', { timeout: 4000 }).catch(() => '');
      if (!preview && (!a?.endsWith('/1.21.1540x540.jpg') || !b?.endsWith('/1.21.4540x540.jpg'))) errors.push('La portada no coincide con la versión exacta.');
      if (!await page.locator('#vr-title').filter({ hasText: 'Minecraft 1.21.4' }).isVisible()) errors.push('La ficha no muestra la versión exacta.');
      await capture('nova-versiones');
      await page.getByRole('button', { name: 'Lista', exact: true }).click();
      if (await page.locator('#vr-grid').getAttribute('data-view') !== 'list') errors.push('No cambia a vista de lista.');
      await page.locator('#vr-grid [data-series="1.8"]').click();
      if (await page.locator('#vr-art img').count()) errors.push('Se mostró una portada sustituta para 1.8.9.');
      await page.getByRole('button', { name: 'Cuadrícula', exact: true }).click();
    }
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
      await page.keyboard.press('Shift+Tab');
      if (!await page.locator('#page-settings :focus').count()) errors.push('El foco salió de Ajustes.');
      await capture('nova-ajustes');
      await page.locator('#page-settings .set-item[data-sec="Apariencia"]').click();
      if (await page.locator('#theme-seg .theme-card').count() !== 9) errors.push('La galería debe tener nueve temas (con Alto contraste).');
      await capture('nova-galeria-temas');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      if (await page.evaluate(() => document.getElementById('page-settings').classList.contains('open'))) errors.push('Ajustes no se cierra con Esc.');
    }
  }
  await page.setViewportSize({ width: 940, height: 620 });
  await page.waitForFunction(() => document.querySelector('.sidebar').getBoundingClientRect().width <= 76, undefined, { timeout: 5000 });
  if ((await page.locator('.sidebar').boundingBox()).width > 76) errors.push('La barra compacta reserva más espacio del necesario.');
  if (!await page.locator('.top-acct :is(img, .top-acct-icon):visible').count()) errors.push('El botón de cuenta no tiene un icono visible.');
  await page.locator('#nav-servers').click({ timeout: 6000 });
  await page.locator('#sv-address').filter({ hasText: 'localhost:25580' }).waitFor({ timeout: 4000 });
  if (await page.locator('#sv-stop').isDisabled()) errors.push('El servidor activo no se puede apagar.');
  await capture('nova-servidores');
  await page.getByRole('button', { name: /Pruebas de Fabric/ }).click();
  await page.locator('#sv-address').filter({ hasText: 'localhost:25565' }).waitFor({ timeout: 4000 });
  if (!await page.locator('#sv-send').isDisabled()) errors.push('La consola admite comandos con el servidor apagado.');
  await page.getByRole('tab', { name: 'Consola' }).focus();
  await page.keyboard.press('ArrowRight');
  if (!await page.getByRole('tabpanel', { name: 'Ajustes' }).isVisible()) errors.push('No se puede cambiar de sección del servidor con el teclado.');
  await page.locator('#sv-new').click();
  await page.getByRole('dialog', { name: 'Nuevo servidor' }).waitFor({ timeout: 4000 });
  await capture('nova-nuevo-servidor');
  await page.keyboard.press('Escape');
  if (await page.getByRole('dialog', { name: 'Nuevo servidor' }).count()) errors.push('Nuevo servidor no se cerró con Escape.');
  await page.locator('.tab-btn[data-tab="modpacks"]').click();
  await page.locator('#mp-new-profile').click();
  await page.locator('#np-modal[open]').waitFor({ timeout: 4000 });
  await capture('nova-perfil');
  await page.keyboard.press('Escape');
  const dialogs = await page.evaluate(() => {
    const failures = [];
    for (const modal of document.querySelectorAll('dialog')) {
      const owner = modal.closest('.page');
      const inactive = owner && !owner.classList.contains('active');
      if (inactive) owner.classList.add('active');
      if (!modal.open) modal.showModal();
      const rect = modal.getBoundingClientRect();
      if (!rect.width || !rect.height || rect.left < 0 || rect.top < 0
        || rect.right > innerWidth + 1 || rect.bottom > innerHeight + 1) failures.push(modal.id || modal.getAttribute('aria-label') || modal.className);
      modal.close();
      if (inactive) owner.classList.remove('active');
    }
    return { total: document.querySelectorAll('dialog').length, failures };
  });
  if (dialogs.failures.length) errors.push(`Diálogos fuera de ventana: ${dialogs.failures.join(', ')}.`);
  await page.keyboard.press('Control+k');
  const search = page.getByRole('dialog', { name: 'Búsqueda rápida' });
  await search.getByRole('textbox').fill('Cumbres de obsidiana');
  await search.getByRole('button', { name: /Cumbres de obsidiana/ }).waitFor({ timeout: 4000 });
  await page.keyboard.press('Enter');
  if (!await page.locator('#mp-view-detail').isVisible()) errors.push('La búsqueda no abre la instancia seleccionada.');
  await page.getByRole('button', { name: 'Avisos', exact: true }).click();
  if (!await page.getByRole('group', { name: 'Avisos' }).isVisible()) errors.push('No se abrió el centro de avisos.');
  await page.keyboard.press('Escape');
  await page.locator('.tab-btn[data-tab="home"]').click();
  if (!await page.locator('#lp-manage').isVisible()) errors.push('El botón «Gestionar» de Inicio no es visible.');
  if (!await page.getByRole('heading', { name: 'Vuelve a donde lo dejaste' }).isVisible()) errors.push('No se ve «Vuelve a donde lo dejaste» en Inicio.');
  await page.locator('#lp-manage').click();
  if (!await page.locator('#mp-view-detail').isVisible()) errors.push('«Gestionar» no abre la ficha de la instancia.');
  await page.locator('.tab-btn[data-tab="home"]').click();
  if (await page.locator('.tab-btn[aria-current="page"]').getAttribute('data-tab') !== 'home') errors.push('La navegación no identifica la página activa.');
  await capture('nova-ventana-compacta');
  // Pexy está desactivado desde la 1.2.1: no debe quedar ni su botón ni su ventana ni su globo.
  const pexy = await page.evaluate(() => ['#pet-chip', '#pet-bubble', '#pet-hit', 'dialog.pl-care', '#fun-pet'].filter((q) => document.querySelector(q)).concat(window.NovaMascot ? ['NovaMascot'] : []));
  if (pexy.length) errors.push('Quedan restos de Pexy: ' + pexy.join(', ') + '.');
  // Al cerrarse el juego con error, cada causa trae su botón para arreglarla.
  const botonesCrash = async (lista, target) => {
    await page.evaluate(([l, t]) => window.showCrash(l, t), [lista, target]);
    return page.locator('#crash .crash-actions button').allTextContents();
  };
  const crashPack = await botonesCrash([
    { id: 'memory', title: 'Minecraft se quedó sin memoria', advice: 'Sube la memoria.' },
    { id: 'mod-conflict', title: 'Estos mods no son compatibles entre sí', advice: 'Quita uno.' }
  ], { pack: true, packId: 'cumbres' });
  if (crashPack.join('|') !== 'Ajustar la memoria|Abrir carpeta del perfil|Ver consola') errors.push('Botones del error en un perfil: ' + crashPack.join(', '));
  const crashEvento = await botonesCrash([{ id: 'corrupt-file', title: 'Un archivo del juego está dañado', advice: 'Repara.' }], { pack: false, packId: '' });
  if (crashEvento.join('|') !== 'Reparar instalación|Ver consola') errors.push('Botones del error en el evento: ' + crashEvento.join(', '));
  const crashProtegido = await botonesCrash([{ id: 'protected', title: 'El juego se cerró con un error', advice: 'Avisa.' }], { pack: false, packId: '' });
  // Un perfil que no se pudo identificar (p. ej. tras reabrir la ventana) no ofrece arreglos del evento.
  const crashSinId = await botonesCrash([{ id: 'network', title: 'Falló una descarga o la conexión', advice: 'Reintenta.' }], { pack: true, packId: '' });
  if (crashSinId.join('|') !== 'Ver consola') errors.push('Un perfil sin identificar no debe ofrecer arreglos: ' + crashSinId.join(', '));
  if (crashProtegido.join('|') !== 'Ver consola') errors.push('Un evento protegido no debe ofrecer arreglos: ' + crashProtegido.join(', '));
  // Un perfil con su propia RAM se arregla en sus ajustes, no en los globales.
  await botonesCrash([{ id: 'heap', title: 'No se pudo reservar la memoria pedida', advice: 'Bájala.' }], { pack: true, packId: 'survival' });
  await page.locator('#crash').getByRole('button', { name: 'Ajustar la memoria' }).click();
  await page.locator('#ps-modal[open]').waitFor({ timeout: 3000 }).catch(() => {});
  if (await page.evaluate(() => document.activeElement && document.activeElement.id) !== 'ps-ram-range') errors.push('Con RAM propia del perfil, «Ajustar la memoria» debe abrir la RAM del perfil.');
  await page.keyboard.press('Escape');
  await page.locator('.tab-btn[data-tab="home"]').click();
  await botonesCrash([{ id: 'heap', title: 'No se pudo reservar la memoria pedida', advice: 'Bájala.' }], { pack: true, packId: 'cumbres' });
  await capture('nova-error-con-arreglo');
  await page.locator('#crash').getByRole('button', { name: 'Ajustar la memoria' }).click();
  if (await page.evaluate(() => document.activeElement && document.activeElement.id) !== 'ram') errors.push('«Ajustar la memoria» no lleva al control de RAM.');
  await page.evaluate(() => window.showCrash(null));
  await page.keyboard.press('Escape');
  await page.locator('#page-settings.open').waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
  if (await page.locator('#page-settings.open').count()) errors.push('Ajustes no se cerró con Escape.');
  // Sonidos de aviso: tres avisos con su tono y la opción de un audio propio (se recorta a 10 s).
  const avisosPorDefecto = await page.evaluate(() => window.NovaSound.alerts.prefs());
  if (JSON.stringify(avisosPorDefecto) !== JSON.stringify({ download: 'campana', message: 'burbuja', online: 'silencio' })) errors.push('Sonidos de aviso por defecto: ' + JSON.stringify(avisosPorDefecto));
  await page.locator('.tab-btn[data-tab="settings"]').first().click();
  await page.locator('.set-nav .set-item[data-sec="Notificaciones"]').click();
  const filas = page.locator('.alert-sounds .alert-row');
  if (await filas.count() !== 3) errors.push('Se esperaban 3 sonidos de aviso en Ajustes.');
  const fila = filas.filter({ hasText: 'Mensaje de un amigo' });
  await fila.locator('select').selectOption('propio');
  const wav = (() => {
    const rate = 8000; const secs = 12; const n = rate * secs; const b = Buffer.alloc(44 + n * 2);
    b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
    b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 8) * 8000), 44 + i * 2);
    return b;
  })();
  await fila.locator('input[type="file"]').setInputFiles({ name: 'mi-aviso.wav', mimeType: 'audio/wav', buffer: wav });
  await fila.getByText('mi-aviso.wav · 10 s').waitFor({ timeout: 6000 }).catch(() => errors.push('El audio propio no se recortó a 10 s ni se guardó.'));
  const picoPropio = await page.evaluate(() => new Promise((resolve) => {
    const r = indexedDB.open('novapx-sonidos', 1);
    r.onsuccess = () => { const q = r.result.transaction('clips').objectStore('clips').get('message'); q.onsuccess = () => { const c = q.result; let m = 0; if (c) for (const v of c.samples) m = Math.max(m, Math.abs(v)); r.result.close(); resolve(m); }; q.onerror = () => resolve(-1); };
    r.onerror = () => resolve(-1);
  }));
  if (!(picoPropio > 0.1 && picoPropio <= 0.121)) errors.push('El audio propio no quedó al nivel de los tonos (pico ' + picoPropio + ').');
  if (await page.locator('#page-settings .save-row').isVisible()) errors.push('Los sonidos de aviso muestran «Cambios sin guardar» aunque se guardan solos.');
  await page.locator('.alert-sounds').scrollIntoViewIfNeeded();
  await page.waitForTimeout(3500);
  await capture('nova-sonidos-aviso');
  await fila.locator('select').selectOption('burbuja');
  await page.keyboard.press('Escape');
  // Editor de skins: pinta un píxel de la cara, el espejo lo copia al otro brazo y la skin vuelve como vista previa.
  await page.locator('.tab-btn[data-tab="skins"]').first().click();
  await page.locator('#skin-edit').click();
  await page.locator('#skin-editor[open]').waitFor({ timeout: 4000 });
  const pintar = (x, y) => page.evaluate(([px, py]) => {
    const map = document.getElementById('se-map'); const r = map.getBoundingClientRect();
    const opts = { bubbles: true, pointerId: 1, clientX: r.left + (px + 0.5) * r.width / 64, clientY: r.top + (py + 0.5) * r.height / 64 };
    map.dispatchEvent(new PointerEvent('pointerdown', opts)); map.dispatchEvent(new PointerEvent('pointerup', opts));
  }, [x, y]);
  await page.locator('#se-color').evaluate((i) => { i.value = '#ff0000'; });
  await page.keyboard.press('m');
  await pintar(44, 20); // brazo derecho, frente (clásico)
  const editado = await page.evaluate(() => ({ derecho: window.NovaSkinEditor.pixel(44, 20).slice(0, 3).join(','), izquierdo: window.NovaSkinEditor.pixel(39, 52).slice(0, 3).join(',') }));
  if (editado.derecho !== '255,0,0' || editado.izquierdo !== '255,0,0') errors.push('Editor de skins: el lápiz con espejo no pintó los dos brazos: ' + JSON.stringify(editado));
  if (await page.locator('#se-undo').isDisabled()) errors.push('Editor de skins: «Deshacer» no se activó al pintar.');
  await capture('nova-editor-skins');
  // «Volver a la original» devuelve también el modelo de brazos con que se abrió (aquí, Default).
  await page.locator('input[name="se-variant"][value="slim"]').check();
  await page.locator('#se-from-current').click();
  await page.locator('dialog.confirm-modal[open]').getByRole('button', { name: 'Volver' }).click().catch(() => {});
  await page.waitForTimeout(200);
  if (!(await page.locator('input[name="se-variant"][value="classic"]').isChecked())) errors.push('Editor de skins: «Volver a la original» no devolvió el modelo Default.');
  await pintar(44, 20);
  // Con cambios sin usar, la ✕ pregunta antes de cerrar y «Seguir editando» deja el editor abierto.
  await page.locator('#se-x').click();
  await page.locator('dialog.confirm-modal[open]').waitFor({ timeout: 3000 }).catch(() => errors.push('Editor de skins: la ✕ cerró sin preguntar por los cambios.'));
  await page.locator('dialog.confirm-modal[open]').getByRole('button', { name: 'Seguir editando' }).click().catch(() => {});
  if (!(await page.locator('#skin-editor[open]').count())) errors.push('Editor de skins: «Seguir editando» cerró el editor.');
  await page.locator('#se-done').click();
  await page.locator('#skin-editor[open]').waitFor({ state: 'detached', timeout: 4000 }).catch(() => {});
  if (await page.locator('#skin-editor[open]').count()) errors.push('Editor de skins: «Usar esta skin» no cerró el editor.');
  if (!(await page.evaluate(() => window.__skinEditada > 0))) errors.push('Editor de skins: no se envió el PNG.');
  if (await page.locator('#skin-apply').isDisabled()) errors.push('Editor de skins: la skin editada no quedó lista para aplicar.');
  await page.locator('.tab-btn[data-tab="home"]').first().click();
  // Secciones ocultas desde el panel: desaparecen del menú y de los enlaces, y no se puede entrar a ellas.
  if (await page.locator('#cf-sections input[data-section]').count() !== 10) errors.push('El panel no muestra las 10 secciones que se pueden ocultar.');
  // Solo el dueño las cambia: bloqueadas hasta que el estado del panel confirme que la sesión es del dueño.
  if (await page.locator('#cf-sections input[data-section]:not([disabled])').count()) errors.push('Las secciones visibles se pueden cambiar sin ser el dueño.');
  await page.evaluate(() => window.adminSectionsLock(true));
  if (await page.locator('#cf-sections input[data-section][disabled]').count()) errors.push('El dueño no puede cambiar las secciones visibles.');
  await page.evaluate(() => window.adminSectionsLock(false));
  const ocultar = (lista) => page.evaluate((c) => window.applyRemoteConfig(c), require('../lib/remote').sanitize({ features: { hide: lista } }));
  await ocultar(['modpacks', 'versions', 'shots', 'stats', 'console', 'whatsnew', 'pexy']);
  if (await page.locator('#tabs .tab-btn[data-tab="modpacks"]').isVisible()) errors.push('Modpacks oculto sigue en el menú.');
  if (await page.locator('#nav-more-btn').isVisible()) errors.push('«Más» sigue visible con todas sus secciones ocultas.');
  if (!(await page.locator('#tabs .tab-btn[data-tab="skins"]').isVisible())) errors.push('Ocultar secciones escondió también Skins.');
  if (await page.locator('#lp-manage').isVisible()) errors.push('«Gestionar» sigue en Inicio con Modpacks oculto.');
  await page.evaluate(() => window.goTo('modpacks'));
  if (!(await page.locator('.tab-btn.active[data-tab="home"]').count())) errors.push('Se pudo entrar a Modpacks aunque está oculto.');
  if (await page.evaluate(() => !!(window.NovaFun && window.NovaFun.getPet()))) errors.push('Pexy sigue en pantalla aunque está oculta.');
  await capture('nova-secciones-ocultas');
  await ocultar([]);
  if (!(await page.locator('#tabs .tab-btn[data-tab="modpacks"]').isVisible()) || !(await page.locator('#nav-more-btn').isVisible())) errors.push('Al mostrar todo de nuevo no volvieron Modpacks y «Más».');
  const overlay = await browser.newPage({ viewport: { width: 260, height: 190 }, reducedMotion: 'reduce' });
  await overlay.addInitScript(() => {
    window.ov = { onUpdate: (update) => update({ text: 'Nova PX · Mensaje de prueba del juego' }) };
  });
  await overlay.goto(renderer('overlay.html'));
  const notice = overlay.getByRole('status');
  if (!await notice.isVisible() || !(await notice.textContent()).includes('Mensaje de prueba')) errors.push('La ventana flotante no mostró el aviso.');
  // Recomendación de RAM: solo aparece si la asignación deja al menos 3 GB para el sistema.
  const simularEquipo = async (totalRamGb) => {
    const equipo = await browser.newPage({ viewport: { width: 1300, height: 800 }, reducedMotion: 'reduce' });
    equipo.on('pageerror', (e) => errors.push('pageerror RAM: ' + (e.stack || e.message).split('\n').slice(0, 2).join(' | ')));
    await equipo.addInitScript((totalRamGb) => {
      localStorage.setItem('px.pet.born', '1');
      const base = {
        getConfig: { version: '1.0.0', launcherName: 'Nova PX - Event Launcher', events: [], mods: [], server: { name: 'Servidor', host: 'play.example.com' }, links: {} },
        getSettings: { intro: false, welcomed: true, onboarded: true, theme: 'nova', season: 'off' },
        appState: { session: { name: 'Jugador', mode: 'offline', id: 'x' }, log: [] },
        systemInfo: { totalRamGb, freeRamGb: Math.min(totalRamGb || 0, 9), cpus: 8, platform: 'win32' }
      };
      window.api = new Proxy({}, { get: (t, k) => {
        if (k in base) return async () => base[k];
        if (String(k).startsWith('on')) return () => () => {};
        return async () => [];
      } });
    }, totalRamGb);
    await equipo.goto(renderer('index.html'));
    await equipo.waitForFunction(() => document.getElementById('ram-hint')?.textContent.includes('GB'), null, { timeout: 8000 });
    await equipo.waitForTimeout(800);
    return equipo;
  };
  const recomendacion = '#page-settings button[title*="reserva al menos 3 GB"]';
  const equipo16 = await simularEquipo(16);
  const sugerida = await equipo16.locator(recomendacion + ' b').allTextContents();
  if (sugerida.length !== 1 || sugerida[0] !== '8 GB') errors.push('RAM: se esperaban 8 GB recomendados en el equipo de 16 GB.');
  await equipo16.close();
  for (const total of [2, 3, null]) {
    const equipo = await simularEquipo(total);
    if (await equipo.locator(recomendacion).count()) errors.push(`RAM: apareció una recomendación con total ${total}.`);
    await equipo.close();
  }
  await browser.close();
  const uniq = [...new Set(errors)];
  if (uniq.length) { console.error('Prueba de arranque: FALLÓ\n - ' + uniq.join('\n - ')); process.exit(1); }
  console.log(`Prueba de arranque: OK (${tabs.length} pestañas, ${dialogs.total} diálogos a 940×620 y ventana flotante).`);
})();
