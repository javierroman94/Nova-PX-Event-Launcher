/* Copia de renderer/capas-nova.js para la web (mismas capas que el launcher). */
/* Capas de Nova (armario, idea de OneClient). Cada capa se dibuja aquí mismo en un lienzo de 64x32
 * con el mismo formato que las capas de Minecraft, así no hace falta bajar imágenes:
 *  - colección Nova (gratis, siempre),
 *  - colección de temporada (gratis solo en su fecha, con seasons.js),
 *  - capas de evento («ev:<id>»), con el color de su insignia,
 *  - capas propias del administrador («cu:<id>», data/capas.json): un dibujo de 10x16 y quién puede usarla.
 * Sirve en la ventana (window.NovaCapes) y en las pruebas (module.exports). */
(function (root) {
  const NOVA = [
    { id: 'nova-clasica', name: 'Nova Clásica', c: ['#1b2a6b', '#3d6bff', '#a8c4ff'], mark: 'star' },
    { id: 'nova-aurora', name: 'Aurora', c: ['#12343b', '#2ee6a6', '#b388ff'], mark: 'waves' },
    { id: 'nova-lava', name: 'Lava', c: ['#3a0d06', '#ff5a1f', '#ffd34d'], mark: 'flame' },
    { id: 'nova-oceano', name: 'Océano', c: ['#06283d', '#1f8fff', '#9be7ff'], mark: 'waves' },
    { id: 'nova-noche', name: 'Noche', c: ['#0b0b1e', '#3b2a6b', '#f5e9a8'], mark: 'moon' },
    { id: 'nova-bosque', name: 'Bosque', c: ['#0f2614', '#2f8f46', '#c9f29b'], mark: 'leaf' }
  ];
  // Temporadas de seasons.js (Ecuador).
  const TEMPORADA = [
    { id: 'temp-navidad', season: 'navidad', name: 'Navidad', c: ['#7a0d12', '#d8232a', '#f4f4f4'], mark: 'tree' },
    { id: 'temp-anio', season: 'anio', name: 'Año Nuevo', c: ['#12121a', '#c9a227', '#fff3b0'], mark: 'star' },
    { id: 'temp-carnaval', season: 'carnaval', name: 'Carnaval', c: ['#5b1a8f', '#ff3fa4', '#3fe0ff'], mark: 'dots' },
    { id: 'temp-sanvalentin', season: 'sanvalentin', name: 'San Valentín', c: ['#5c0b2b', '#ff4f8b', '#ffd1e0'], mark: 'heart' },
    { id: 'temp-madres', season: 'madres', name: 'Día de la Madre', c: ['#4a1d4f', '#e86fb6', '#ffe1f2'], mark: 'flower' },
    { id: 'temp-ecuador', season: 'ecuador', name: '10 de Agosto', c: ['#ffd100', '#0033a0', '#ef3340'], mark: 'flag' },
    { id: 'temp-halloween', season: 'halloween', name: 'Halloween', c: ['#1a0d00', '#ff7a00', '#9cff57'], mark: 'pumpkin' }
  ];
  // Dibujos de 6x6 para la marca de la capa (1 = color claro).
  const MARKS = {
    star: ['001100', '011110', '111111', '011110', '010010', '100001'],
    waves: ['000000', '011001', '100110', '011001', '100110', '000000'],
    flame: ['001000', '011010', '011110', '111111', '111111', '011110'],
    moon: ['011100', '110000', '100000', '100000', '110000', '011100'],
    leaf: ['000111', '001111', '011110', '111100', '010000', '100000'],
    tree: ['001100', '011110', '001100', '011110', '111111', '001100'],
    dots: ['100100', '000001', '010000', '000010', '001000', '100001'],
    heart: ['011011', '111111', '111111', '011110', '001100', '000000'],
    flower: ['010010', '111111', '011110', '111111', '010010', '000000'],
    pumpkin: ['001100', '111111', '101101', '111111', '110011', '011110'],
    flag: ['111111', '111111', '000000', '000000', '222222', '222222'],
    badge: ['001100', '011110', '110011', '110011', '011110', '001100']
  };

  // Capas propias (data/capas.json). pix: 160 colores «rrggbb» seguidos (10 de ancho, 16 de alto).
  const PIX_LEN = 10 * 16 * 6;
  const NICK = /^[A-Za-z0-9_]{3,16}$/;
  let PROPIAS = [];
  function propias(data) {
    const list = Array.isArray(data && data.capas) ? data.capas : [];
    PROPIAS = list.filter((c) => c && /^[a-z0-9][a-z0-9-]{1,39}$/.test(String(c.id || '')) && /^[0-9a-f]+$/.test(String(c.pix || '')) && String(c.pix).length === PIX_LEN)
      .slice(0, 60)
      .map((c) => ({ id: 'cu:' + c.id, kind: 'propia', name: String(c.nombre || c.id).slice(0, 40), pix: String(c.pix),
        acceso: ['todos', 'lista'].includes(c.acceso) ? c.acceso : 'bloqueada',
        nicks: (Array.isArray(c.nicks) ? c.nicks : []).map(String).filter((n) => NICK.test(n)).map((n) => n.toLowerCase()) }));
    return PROPIAS.length;
  }
  function permitida(c, nick) {
    if (!c || c.kind !== 'propia') return false;
    if (c.acceso === 'todos') return true;
    return c.acceso === 'lista' && c.nicks.includes(String(nick || '').toLowerCase());
  }
  const pixAt = (pix, x, y) => '#' + pix.substr((y * 10 + x) * 6, 6);
  // Color medio del dibujo, para el fondo y la cara interior.
  function media(pix, k) {
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < 160; i++) { r += parseInt(pix.substr(i * 6, 2), 16); g += parseInt(pix.substr(i * 6 + 2, 2), 16); b += parseInt(pix.substr(i * 6 + 4, 2), 16); }
    const f = (v) => Math.round((v / 160) * k).toString(16).padStart(2, '0');
    return '#' + f(r) + f(g) + f(b);
  }

  function hueOf(id) { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; }
  function hsl(h, s, l) { return `hsl(${h} ${s}% ${l}%)`; }

  // Datos de una capa a partir de su id (null si no existe).
  function info(id, badges) {
    const s = String(id || '');
    const fixed = NOVA.concat(TEMPORADA).find((x) => x.id === s);
    if (fixed) return { ...fixed, kind: fixed.season ? 'temporada' : 'nova' };
    if (s.startsWith('ev:')) {
      const evId = s.slice(3);
      const b = (badges || []).find((x) => x.id === evId);
      const h = hueOf(evId);
      return { id: s, kind: 'evento', name: b ? b.name : evId, c: [hsl(h, 55, 16), hsl(h, 70, 45), hsl(h, 85, 78)], mark: 'badge' };
    }
    if (s.startsWith('cu:')) return PROPIAS.find((x) => x.id === s) || null;
    return null;
  }

  // Lo que puedes elegir ahora: Nova siempre, la temporada si está activa (o si ya la tienes puesta) y tus eventos.
  function disponibles({ season, badges, actual, nick } = {}) {
    const out = NOVA.map((x) => ({ ...x, kind: 'nova' }));
    for (const t of TEMPORADA) if (t.season === season || t.id === actual) out.push({ ...t, kind: 'temporada' });
    for (const b of badges || []) if (b && /^[a-z0-9][a-z0-9-]{2,79}$/.test(String(b.id || ''))) out.push(info(`ev:${b.id}`, badges));
    for (const c of PROPIAS) if (permitida(c, nick)) out.push({ ...c });
    return out;
  }

  // Lienzo de 64x32 con el formato de capa de Minecraft. doc: el document (en pruebas se pasa uno falso).
  function textura(id, badges, doc) {
    const cape = info(id, badges);
    if (!cape) return null;
    const d = doc || root.document;
    const cv = d.createElement('canvas');
    cv.width = 64;
    cv.height = 32;
    const ctx = cv.getContext('2d');
    if (cape.pix) {
      ctx.fillStyle = media(cape.pix, 0.6);
      ctx.fillRect(0, 0, 22, 17);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) { ctx.fillStyle = pixAt(cape.pix, x, y); ctx.fillRect(1 + x, 1 + y, 1, 1); }
      ctx.fillStyle = media(cape.pix, 0.85);
      ctx.fillRect(12, 1, 10, 16);
      return cv;
    }
    const [base, mid, light] = cape.c;
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 22, 17); // toda la caja de la capa
    // Cara exterior (x 1..10, y 1..16): degradado en bandas y la marca.
    for (let y = 0; y < 16; y++) {
      ctx.fillStyle = y < 5 ? base : y < 11 ? mid : base;
      ctx.fillRect(1, 1 + y, 10, 1);
    }
    ctx.fillStyle = light;
    ctx.fillRect(1, 1, 10, 1); // borde de arriba
    ctx.fillRect(1, 16, 10, 1); // borde de abajo
    const mark = MARKS[cape.mark] || MARKS.star;
    mark.forEach((row, y) => [...row].forEach((v, x) => {
      if (v === '0') return;
      ctx.fillStyle = v === '2' ? (cape.c[2] || light) : (cape.mark === 'flag' ? cape.c[y < 2 ? 0 : 1] : light);
      ctx.fillRect(3 + x, 6 + y, 1, 1);
    }));
    // Cara interior (x 12..21): liso.
    ctx.fillStyle = mid;
    ctx.fillRect(12, 1, 10, 16);
    return cv;
  }

  const api = { NOVA, TEMPORADA, info, disponibles, textura, hueOf, propias, permitida, PIX_LEN };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NovaCapes = api;
})(typeof window !== 'undefined' ? window : globalThis);
