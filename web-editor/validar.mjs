// Comprobaciones de lo que el editor manda a publicar. Todo lo que no cumple se rechaza con un mensaje claro.
export const ARCHIVOS = { html: 'docs/index.html', css: 'docs/assets/css/site.css' };
export const MAX_HTML = 400 * 1024;
export const MAX_CSS = 200 * 1024;
export const MAX_IMAGENES = 8;
export const MAX_IMAGEN = 1.5 * 1024 * 1024;
const RUTA_IMAGEN = /^docs\/assets\/images\/subidas\/[a-z0-9][a-z0-9-]{0,59}\.(webp|png|jpg)$/;

function bytesDeBase64(b64) {
  if (typeof b64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return null;
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

function esImagen(bytes, ext) {
  const h = (i) => bytes[i];
  if (ext === 'png') return h(0) === 0x89 && h(1) === 0x50 && h(2) === 0x4e && h(3) === 0x47;
  if (ext === 'jpg') return h(0) === 0xff && h(1) === 0xd8 && h(2) === 0xff;
  return String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
}

// Cambia el ?v= de los CSS y JS propios para que los navegadores bajen la versión nueva.
export function subirVersion(html, sello) {
  return html.replace(/(assets\/(?:css|js)\/[A-Za-z0-9._\/-]+\.(?:css|js))\?v=[A-Za-z0-9._-]+/g, `$1?v=${sello}`);
}

export function validarPublicacion(body) {
  const errores = [];
  const b = body && typeof body === 'object' ? body : {};
  const html = typeof b.html === 'string' ? b.html : null;
  const css = typeof b.css === 'string' ? b.css : null;
  if (html === null && css === null) errores.push('No hay cambios para publicar.');
  if (html !== null) {
    if (html.length > MAX_HTML) errores.push('La página pesa demasiado (más de 400 KB).');
    if (!/^\s*<!doctype html>/i.test(html) || !/<\/html>\s*$/i.test(html)) errores.push('La página tiene que empezar con <!DOCTYPE html> y terminar en </html>.');
    if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html)) errores.push('La página no puede tener scripts escritos dentro; la web solo permite archivos .js propios.');
  }
  if (css !== null && css.length > MAX_CSS) errores.push('El CSS pesa demasiado (más de 200 KB).');
  const imagenes = [];
  const lista = Array.isArray(b.imagenes) ? b.imagenes : [];
  if (lista.length > MAX_IMAGENES) errores.push(`Como mucho ${MAX_IMAGENES} imágenes nuevas por publicación.`);
  for (const img of lista.slice(0, MAX_IMAGENES)) {
    const ruta = String((img && img.ruta) || '');
    const m = RUTA_IMAGEN.exec(ruta);
    const bytes = m ? bytesDeBase64(img.base64) : null;
    if (!m) { errores.push(`Nombre de imagen no válido: ${ruta.slice(0, 80)}`); continue; }
    if (!bytes || bytes.length < 12) { errores.push(`La imagen ${ruta} está vacía o dañada.`); continue; }
    if (bytes.length > MAX_IMAGEN) { errores.push(`La imagen ${ruta} pesa más de 1,5 MB.`); continue; }
    if (!esImagen(bytes, m[1])) { errores.push(`El archivo ${ruta} no es una imagen ${m[1]}.`); continue; }
    imagenes.push({ ruta, base64: img.base64 });
  }
  const mensaje = String(b.mensaje || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 100) || 'Cambios en la web desde el editor';
  const base = typeof b.base === 'string' && /^[0-9a-f]{40}$/.test(b.base) ? b.base : null;
  return { errores, html, css, imagenes, mensaje, base };
}
