// API del editor de la web (/editar/api/...). Corre como Pages Function en novapx.pages.dev.
import { verificarAcceso } from './acceso.mjs';
import { validarPublicacion, subirVersion } from './validar.mjs';
import { crearGitHub, ErrorGitHub } from './github.mjs';

const resp = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
});

export async function manejar(request, env, { fetchImpl = fetch, now = Date.now() } = {}) {
  const url = new URL(request.url);
  const ruta = url.pathname.replace(/^\/editar\/api\/?/, '').replace(/\/+$/, '');
  const quien = await verificarAcceso(request, env, { fetchImpl, now });
  if (!quien) return resp({ error: 'Inicia sesión con tu correo para usar el editor.' }, 401);
  // Las peticiones que cambian algo deben venir del propio editor (cabecera propia + mismo origen).
  if (request.method !== 'GET') {
    const origen = request.headers.get('Origin');
    if (request.headers.get('X-Nova-Editor') !== '1' || (origen && origen !== url.origin)) return resp({ error: 'Petición no permitida.' }, 403);
  }
  const gh = crearGitHub(env, fetchImpl);
  try {
    if (request.method === 'GET' && ruta === 'yo') return resp({ correo: quien });
    if (request.method === 'GET' && ruta === 'archivos') return resp(await gh.leer());
    if (request.method === 'GET' && ruta === 'historial') return resp({ commits: await gh.historial() });
    if (request.method === 'POST' && ruta === 'publicar') {
      const texto = await request.text();
      if (texto.length > 15 * 1024 * 1024) return resp({ error: 'Demasiados datos en una sola publicación.' }, 413);
      let body;
      try { body = JSON.parse(texto); } catch { return resp({ error: 'Datos no válidos.' }, 400); }
      const v = validarPublicacion(body);
      if (v.errores.length) return resp({ error: v.errores.join(' ') }, 400);
      const sello = 'e' + Math.floor(now / 1000).toString(36);
      const html = v.html !== null ? subirVersion(v.html, sello) : null;
      const r = await gh.publicar({ html, css: v.css, imagenes: v.imagenes, mensaje: v.mensaje + ' (editor web)', base: v.base });
      return resp({ ok: true, sha: r.sha });
    }
    if (request.method === 'POST' && ruta === 'restaurar') {
      let body;
      try { body = await request.json(); } catch { return resp({ error: 'Datos no válidos.' }, 400); }
      const sha = String((body && body.sha) || '');
      if (!/^[0-9a-f]{40}$/.test(sha)) return resp({ error: 'Versión no válida.' }, 400);
      const antes = await gh.leer(sha);
      const sello = 'e' + Math.floor(now / 1000).toString(36);
      const r = await gh.publicar({ html: subirVersion(antes.html, sello), css: antes.css, mensaje: `Vuelve la web a la versión ${sha.slice(0, 7)} (editor web)` });
      return resp({ ok: true, sha: r.sha });
    }
    return resp({ error: 'No existe.' }, 404);
  } catch (e) {
    if (e instanceof ErrorGitHub) return resp({ error: e.message }, e.status);
    return resp({ error: 'Algo falló en el editor.' }, 500);
  }
}
