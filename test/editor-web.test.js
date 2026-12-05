'use strict';
// Editor de la web (/editar): acceso solo con el token de Cloudflare Access del dueño, validación de lo que se
// publica y commit en GitHub con la página, el CSS y las imágenes.
const assert = require('assert');

(async () => {
  const { verificarAcceso, _reiniciarCache } = await import('../web-editor/acceso.mjs');
  const { validarPublicacion, subirVersion } = await import('../web-editor/validar.mjs');
  const { manejar } = await import('../web-editor/api.mjs');

  const b64u = (buf) => Buffer.from(buf).toString('base64url');
  const par = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const otro = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', par.publicKey)), kid: 'k1' };
  const env = { ACCESS_TEAM: 'novapx', ACCESS_AUD: 'aud123', EDITOR_EMAIL: 'Javier@Example.com', GITHUB_TOKEN_WEB: 'tok' };
  const NOW = 1_800_000_000_000;
  async function firmar(datos, llave = par.privateKey, kid = 'k1') {
    const cab = b64u(JSON.stringify({ alg: 'RS256', kid }));
    const cuerpo = b64u(JSON.stringify(datos));
    const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', llave, new TextEncoder().encode(`${cab}.${cuerpo}`));
    return `${cab}.${cuerpo}.${b64u(firma)}`;
  }
  const bueno = { aud: ['aud123'], iss: 'https://novapx.cloudflareaccess.com', exp: NOW / 1000 + 600, email: 'javier@example.com' };
  let certsPedidos = 0;
  const certs = async (url) => { certsPedidos++; assert.strictEqual(url, 'https://novapx.cloudflareaccess.com/cdn-cgi/access/certs'); return { ok: true, json: async () => ({ keys: [jwk] }) }; };
  const req = (token, init = {}) => new Request('https://novapx.pages.dev/editar/api/yo', { ...init, headers: { ...(token ? { 'Cf-Access-Jwt-Assertion': token } : {}), ...(init.headers || {}) } });
  const ver = (token, e = env) => verificarAcceso(req(token), e, { fetchImpl: certs, now: NOW });

  // Acceso
  assert.strictEqual(await ver(await firmar(bueno)), 'javier@example.com', 'el dueño entra');
  assert.strictEqual(certsPedidos, 1);
  await ver(await firmar(bueno));
  assert.strictEqual(certsPedidos, 1, 'las llaves de Access se guardan un rato');
  assert.strictEqual(await ver(await firmar({ ...bueno, email: 'otro@example.com' })), null, 'otro correo no entra');
  assert.strictEqual(await ver(await firmar({ ...bueno, aud: ['otra'] })), null, 'otra aplicación de Access no sirve');
  assert.strictEqual(await ver(await firmar({ ...bueno, iss: 'https://malo.cloudflareaccess.com' })), null, 'otro emisor no sirve');
  assert.strictEqual(await ver(await firmar({ ...bueno, exp: NOW / 1000 - 1 })), null, 'token vencido');
  assert.strictEqual(await ver(await firmar(bueno, otro.privateKey)), null, 'firma con otra llave');
  assert.strictEqual(await ver(await firmar(bueno, par.privateKey, 'k9')), null, 'llave desconocida');
  assert.strictEqual(await ver(''), null, 'sin token');
  assert.strictEqual(await ver('a.b.c'), null, 'token roto');
  assert.strictEqual(await ver(await firmar(bueno), { ...env, ACCESS_AUD: '' }), null, 'sin ajustes no entra nadie');
  _reiniciarCache();

  // Validación
  const HTML = '<!DOCTYPE html>\n<html><head><link rel="stylesheet" href="assets/css/site.css?v=1.2.2-4"><script src="assets/js/site.js?v=1.2.2-4" defer></script></head><body></body></html>\n';
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]).toString('base64');
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(10)]).toString('base64');
  let v = validarPublicacion({ html: HTML, css: 'a{}', imagenes: [{ ruta: 'docs/assets/images/subidas/portada-x1.webp', base64: webp }], mensaje: 'Portada\nnueva' });
  assert.deepStrictEqual(v.errores, []);
  assert.strictEqual(v.mensaje, 'Portada nueva');
  assert.strictEqual(v.imagenes.length, 1);
  assert.ok(validarPublicacion({}).errores.length, 'sin nada que publicar');
  assert.ok(validarPublicacion({ html: '<html></html>' }).errores.some((e) => /DOCTYPE/.test(e)));
  assert.ok(validarPublicacion({ html: HTML.replace('<body>', '<body><script>alert(1)</script>') }).errores.some((e) => /scripts/.test(e)), 'scripts escritos dentro no');
  assert.ok(validarPublicacion({ html: HTML, imagenes: [{ ruta: 'docs/index.html', base64: png }] }).errores.length, 'solo la carpeta de imágenes subidas');
  assert.ok(validarPublicacion({ html: HTML, imagenes: [{ ruta: 'docs/assets/images/subidas/../../x.png', base64: png }] }).errores.length, 'sin ..');
  assert.ok(validarPublicacion({ html: HTML, imagenes: [{ ruta: 'docs/assets/images/subidas/a.png', base64: webp }] }).errores.length, 'la extensión tiene que coincidir con el archivo');
  assert.ok(validarPublicacion({ html: HTML, imagenes: [{ ruta: 'docs/assets/images/subidas/a.png', base64: Buffer.concat([Buffer.from(png, 'base64'), Buffer.alloc(1.6 * 1024 * 1024)]).toString('base64') }] }).errores.some((e) => /1,5 MB/.test(e)));
  assert.ok(validarPublicacion({ html: 'x'.repeat(500 * 1024) }).errores.length, 'tamaño máximo');
  assert.strictEqual(subirVersion(HTML, 'e9'), HTML.replace(/\?v=1\.2\.2-4/g, '?v=e9'), 'sube la versión de CSS y JS');

  // API con un GitHub falso
  const pedidos = [];
  let cabeza = 'a'.repeat(40);
  const gh = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('cloudflareaccess.com')) return certs(u);
    assert.strictEqual(init.headers.Authorization, 'Bearer tok');
    pedidos.push({ u: u.replace('https://api.github.com/repos/javierroman94/Nova-PX-Event-Launcher', ''), m: init.method || 'GET', b: init.body ? JSON.parse(init.body) : null });
    const ok = (data) => ({ ok: true, status: 200, json: async () => data, text: async () => '' });
    const p = pedidos[pedidos.length - 1].u;
    if (p === '/git/ref/heads/main') return ok({ object: { sha: cabeza } });
    if (p.startsWith('/contents/docs/index.html')) return ok({ content: Buffer.from(HTML).toString('base64') });
    if (p.startsWith('/contents/docs/assets/css/site.css')) return ok({ content: Buffer.from('body{}').toString('base64') });
    if (p.startsWith('/git/commits/')) return ok({ tree: { sha: 't0' } });
    if (p === '/git/blobs') return ok({ sha: 'b' + pedidos.length });
    if (p === '/git/trees') return ok({ sha: 't1' });
    if (p === '/git/commits') return ok({ sha: 'c'.repeat(40) });
    if (p === '/git/refs/heads/main') { cabeza = 'c'.repeat(40); return ok({}); }
    if (p.startsWith('/commits?')) return ok([{ sha: 'c'.repeat(40), commit: { message: 'Algo\n\ncuerpo', author: { date: '2026-12-05' } } }]);
    return { ok: false, status: 404, json: async () => ({}), text: async () => 'no' };
  };
  const token = await firmar(bueno);
  const llamar = async (ruta, { metodo = 'GET', body, cab = { 'X-Nova-Editor': '1', Origin: 'https://novapx.pages.dev' }, tok = token } = {}) => {
    const r = await manejar(new Request('https://novapx.pages.dev/editar/api/' + ruta, { method: metodo, body: body ? JSON.stringify(body) : undefined, headers: { ...(tok ? { 'Cf-Access-Jwt-Assertion': tok } : {}), ...cab } }), env, { fetchImpl: gh, now: NOW });
    return { s: r.status, j: await r.json(), cc: r.headers.get('Cache-Control') };
  };
  assert.strictEqual((await llamar('archivos', { tok: '' })).s, 401, 'sin Access no hay editor');
  const arch = await llamar('archivos');
  assert.strictEqual(arch.s, 200);
  assert.strictEqual(arch.j.html, HTML);
  assert.strictEqual(arch.j.base, 'a'.repeat(40));
  assert.strictEqual(arch.cc, 'no-store');
  assert.strictEqual((await llamar('publicar', { metodo: 'POST', body: { html: HTML }, cab: {} })).s, 403, 'publicar exige la cabecera del editor');
  assert.strictEqual((await llamar('publicar', { metodo: 'POST', body: { html: HTML }, cab: { 'X-Nova-Editor': '1', Origin: 'https://malo.example' } })).s, 403, 'y el mismo origen');
  assert.strictEqual((await llamar('publicar', { metodo: 'POST', body: { html: '<p>' } })).s, 400);

  pedidos.length = 0;
  const pub = await llamar('publicar', { metodo: 'POST', body: { html: HTML, css: 'body{color:red}', imagenes: [{ ruta: 'docs/assets/images/subidas/a.png', base64: png }], mensaje: 'Cambio la portada', base: 'a'.repeat(40) } });
  assert.strictEqual(pub.s, 200, JSON.stringify(pub.j));
  const arbol = pedidos.find((p) => p.u === '/git/trees').b;
  assert.strictEqual(arbol.base_tree, 't0');
  assert.deepStrictEqual(arbol.tree.map((t) => t.path), ['docs/index.html', 'docs/assets/css/site.css', 'docs/assets/images/subidas/a.png']);
  const blobs = pedidos.filter((p) => p.u === '/git/blobs').map((p) => p.b);
  assert.ok(blobs[0].content.includes('site.css?v=e'), 'la página publicada lleva una versión nueva');
  assert.strictEqual(blobs[2].encoding, 'base64');
  assert.strictEqual(pedidos.find((p) => p.u === '/git/commits' && p.m === 'POST').b.message, 'Cambio la portada (editor web)');
  assert.deepStrictEqual(pedidos.find((p) => p.u === '/git/refs/heads/main').b, { sha: 'c'.repeat(40), force: false }, 'nunca fuerza la rama');

  const choque = await llamar('publicar', { metodo: 'POST', body: { html: HTML, base: 'a'.repeat(40) } });
  assert.strictEqual(choque.s, 409, 'si la web cambió en GitHub mientras editabas, no se pisa');

  const hist = await llamar('historial');
  assert.deepStrictEqual(hist.j.commits[0], { sha: 'c'.repeat(40), mensaje: 'Algo', fecha: '2026-12-05' });
  assert.strictEqual((await llamar('restaurar', { metodo: 'POST', body: { sha: 'zz' } })).s, 400);
  pedidos.length = 0;
  const rest = await llamar('restaurar', { metodo: 'POST', body: { sha: 'd'.repeat(40) } });
  assert.strictEqual(rest.s, 200);
  assert.ok(pedidos.some((p) => p.u === `/contents/docs/index.html?ref=${'d'.repeat(40)}`), 'lee la versión elegida');
  assert.strictEqual((await llamar('nada')).s, 404);
  assert.strictEqual((await manejar(new Request('https://novapx.pages.dev/editar/api/archivos', { headers: { 'Cf-Access-Jwt-Assertion': token } }), { ...env, GITHUB_TOKEN_WEB: '' }, { fetchImpl: gh, now: NOW })).status, 500, 'sin token de GitHub lo dice');
  console.log('editor-web.test OK');
})().catch((e) => { console.error(e); process.exit(1); });
