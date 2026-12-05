// Lee y guarda la web en GitHub (rama main) con el token del editor (secreto GITHUB_TOKEN_WEB en Cloudflare).
// Cada publicación es un solo commit con la página, el CSS y las imágenes nuevas.
import { ARCHIVOS } from './validar.mjs';

const REPO = 'javierroman94/Nova-PX-Event-Launcher';
const RAMA = 'main';

export class ErrorGitHub extends Error {
  constructor(msg, status) { super(msg); this.status = status; }
}

export function crearGitHub(env, fetchImpl = fetch) {
  const token = String(env.GITHUB_TOKEN_WEB || '');
  async function api(ruta, init = {}) {
    if (!token) throw new ErrorGitHub('Falta el secreto GITHUB_TOKEN_WEB en Cloudflare.', 500);
    const r = await fetchImpl(`https://api.github.com/repos/${REPO}${ruta}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'NovaPX-Editor', 'X-GitHub-Api-Version': '2022-11-28', ...(init.body ? { 'Content-Type': 'application/json' } : {}) }
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      throw new ErrorGitHub(`GitHub respondió ${r.status} en ${ruta.split('?')[0]}${txt ? ': ' + txt.slice(0, 160) : ''}`, r.status === 409 || r.status === 422 ? 409 : 502);
    }
    return r.status === 204 ? null : r.json();
  }
  const utf8 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(String(b64).replace(/\n/g, '')), (c) => c.charCodeAt(0)));

  async function cabeza() { return (await api(`/git/ref/heads/${RAMA}`)).object.sha; }

  async function leer(ref) {
    const sha = ref || (await cabeza());
    const [h, c] = await Promise.all([api(`/contents/${ARCHIVOS.html}?ref=${sha}`), api(`/contents/${ARCHIVOS.css}?ref=${sha}`)]);
    return { base: sha, html: utf8(h.content), css: utf8(c.content) };
  }

  async function publicar({ html, css, imagenes = [], mensaje, base }) {
    const actual = await cabeza();
    if (base && base !== actual) throw new ErrorGitHub('La web cambió en GitHub mientras editabas. Recarga el editor para no borrar esos cambios.', 409);
    const commit = await api(`/git/commits/${actual}`);
    const arbol = [];
    const blob = async (content, encoding) => (await api('/git/blobs', { method: 'POST', body: JSON.stringify({ content, encoding }) })).sha;
    if (html !== null && html !== undefined) arbol.push({ path: ARCHIVOS.html, mode: '100644', type: 'blob', sha: await blob(html, 'utf-8') });
    if (css !== null && css !== undefined) arbol.push({ path: ARCHIVOS.css, mode: '100644', type: 'blob', sha: await blob(css, 'utf-8') });
    for (const img of imagenes) arbol.push({ path: img.ruta, mode: '100644', type: 'blob', sha: await blob(img.base64, 'base64') });
    const tree = await api('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: commit.tree.sha, tree: arbol }) });
    const nuevo = await api('/git/commits', { method: 'POST', body: JSON.stringify({ message: mensaje, tree: tree.sha, parents: [actual] }) });
    await api(`/git/refs/heads/${RAMA}`, { method: 'PATCH', body: JSON.stringify({ sha: nuevo.sha, force: false }) });
    return { sha: nuevo.sha };
  }

  async function historial() {
    const lista = await api(`/commits?sha=${RAMA}&path=docs&per_page=15`);
    return lista.map((c) => ({ sha: c.sha, mensaje: String(c.commit.message).split('\n')[0].slice(0, 120), fecha: c.commit.author && c.commit.author.date }));
  }

  return { leer, publicar, historial, cabeza };
}
