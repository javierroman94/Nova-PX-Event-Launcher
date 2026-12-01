/* Nova PX — panel de administración: capas propias (data/capas.json).
 * Dibujo de 10x16 píxeles (la cara de afuera de la capa), subir una imagen y elegir quién la puede usar.
 * Se carga después de 08-admin.js (usa el, toast, cleanError y askConfirm). */
(function () {
  'use strict';
  const C = window.NovaCapes;
  const g = (id) => document.getElementById(id);
  if (!C || !g('ad-tab-capes')) return;
  const W = 10, H = 16, CELL = 20;
  let lista = []; // capas guardadas (formato de data/capas.json)
  let edit = null; // { id, nuevo, pix: [160 colores 'rrggbb'] }
  let pintando = false;

  const status = (t) => { g('ad-capes-status').textContent = t || ''; };
  const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const hex = (n) => n.toString(16).padStart(2, '0');
  const acceso = () => (document.querySelector('input[name="ad-cape-acceso"]:checked') || {}).value || 'bloqueada';
  const nicksDe = (t) => [...new Set(String(t || '').split(/[\s,;]+/).map((n) => n.trim()).filter((n) => /^[A-Za-z0-9_]{3,16}$/.test(n)))];
  const ACCESO_TXT = { todos: 'Todos', lista: 'Solo la lista', bloqueada: 'Bloqueada' };

  function cargar() {
    return window.api.getData('capas').then((d) => {
      lista = (d && Array.isArray(d.capas) ? d.capas : []).filter((c) => c && typeof c.pix === 'string' && c.pix.length === C.PIX_LEN);
      C.propias({ capas: lista });
      pintarLista();
    }).catch((e) => status(cleanError(e)));
  }

  function mini(c, w = 30, h = 48) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const tex = C.textura('cu:' + c.id);
    if (tex) ctx.drawImage(tex, 1, 1, 10, 16, 0, 0, w, h);
    return cv;
  }

  function pintarLista() {
    const box = g('ad-capes-list');
    box.replaceChildren();
    if (!lista.length) { box.append(el('p', 'muted', 'Todavía no hay capas propias. Crea la primera con «+ Capa nueva».')); return; }
    for (const c of lista) {
      const b = el('button', 'ad-cape-item');
      b.type = 'button';
      const txt = el('span', 'ad-cape-item-text');
      const extra = c.acceso === 'lista' ? ` · ${c.nicks.length} jugador${c.nicks.length === 1 ? '' : 'es'}` : '';
      txt.append(el('strong', '', c.nombre), el('small', 'muted', ACCESO_TXT[c.acceso] + extra));
      b.append(mini(c), txt);
      b.addEventListener('click', () => abrir(c));
      box.append(b);
    }
  }

  /* ---------- editor ---------- */
  function abrir(c) {
    edit = c
      ? { id: c.id, nuevo: false, pix: c.pix.match(/.{6}/g) }
      : { id: '', nuevo: true, pix: new Array(W * H).fill('3b2a6b') };
    g('ad-cape-name').value = c ? c.nombre : '';
    const a = c ? c.acceso : 'lista';
    document.querySelectorAll('input[name="ad-cape-acceso"]').forEach((r) => { r.checked = r.value === a; });
    g('ad-cape-nicks').value = c ? c.nicks.join(', ') : '';
    g('ad-cape-del').hidden = !c;
    g('ad-cape-edit').hidden = false;
    syncNicks();
    dibujar();
    status(c ? `Editando «${c.nombre}».` : 'Capa nueva: dibuja o sube una imagen.');
    g('ad-cape-name').focus();
  }
  function cerrar() { edit = null; g('ad-cape-edit').hidden = true; }
  function syncNicks() { g('ad-cape-nicks-row').hidden = acceso() !== 'lista'; }

  function dibujar() {
    if (!edit) return;
    const cv = g('ad-cape-grid');
    const ctx = cv.getContext('2d');
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      ctx.fillStyle = '#' + edit.pix[y * W + x];
      ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
    }
    ctx.strokeStyle = 'rgba(255,255,255,.12)';
    ctx.lineWidth = 1;
    for (let x = 1; x < W; x++) { ctx.beginPath(); ctx.moveTo(x * CELL + 0.5, 0); ctx.lineTo(x * CELL + 0.5, H * CELL); ctx.stroke(); }
    for (let y = 1; y < H; y++) { ctx.beginPath(); ctx.moveTo(0, y * CELL + 0.5); ctx.lineTo(W * CELL, y * CELL + 0.5); ctx.stroke(); }
    const pv = g('ad-cape-preview').getContext('2d');
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { pv.fillStyle = '#' + edit.pix[y * W + x]; pv.fillRect(x * 4, y * 4, 4, 4); }
  }

  function celda(e) {
    const r = g('ad-cape-grid').getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * W);
    const y = Math.floor(((e.clientY - r.top) / r.height) * H);
    return x >= 0 && x < W && y >= 0 && y < H ? y * W + x : -1;
  }
  function pintar(e) {
    const i = celda(e);
    if (i < 0 || !edit) return;
    const col = g('ad-cape-color').value.slice(1).toLowerCase();
    if (edit.pix[i] === col) return;
    edit.pix[i] = col;
    dibujar();
  }
  const grid = g('ad-cape-grid');
  grid.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    pintando = true;
    grid.setPointerCapture(e.pointerId);
    pintar(e);
  });
  grid.addEventListener('pointermove', (e) => { if (pintando) pintar(e); });
  grid.addEventListener('pointerup', () => { pintando = false; });
  grid.addEventListener('pointercancel', () => { pintando = false; });
  grid.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const i = celda(e);
    if (i >= 0 && edit) g('ad-cape-color').value = '#' + edit.pix[i];
  });

  g('ad-cape-fill').addEventListener('click', () => {
    if (!edit) return;
    edit.pix.fill(g('ad-cape-color').value.slice(1).toLowerCase());
    dibujar();
  });

  // Imagen: si mide 64x32 (o un múltiplo) es una capa de Minecraft y se toma su cara de afuera; si no, se ajusta a 10x16.
  g('ad-cape-upload').addEventListener('click', () => g('ad-cape-file').click());
  g('ad-cape-file').addEventListener('change', () => {
    const f = g('ad-cape-file').files[0];
    g('ad-cape-file').value = '';
    if (!f || !edit) return;
    if (f.size > 2 * 1024 * 1024) { status('La imagen pesa más de 2 MB.'); return; }
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const ctx = cv.getContext('2d');
        ctx.imageSmoothingEnabled = img.width > 64;
        const k = img.width / 64;
        const esCapa = img.width >= 64 && img.width * 32 === img.height * 64 && Number.isInteger(k);
        if (esCapa) ctx.drawImage(img, k, k, 10 * k, 16 * k, 0, 0, W, H);
        else ctx.drawImage(img, 0, 0, W, H);
        const d = ctx.getImageData(0, 0, W, H).data;
        for (let i = 0; i < W * H; i++) {
          const a = d[i * 4 + 3] / 255; // lo transparente se mezcla con el morado oscuro de Nova
          const mix = (v, bg) => Math.round(v * a + bg * (1 - a));
          edit.pix[i] = hex(mix(d[i * 4], 0x3b)) + hex(mix(d[i * 4 + 1], 0x2a)) + hex(mix(d[i * 4 + 2], 0x6b));
        }
        dibujar();
        status(esCapa ? 'Capa de Minecraft cargada: se usa su parte de afuera.' : 'Imagen cargada y ajustada a 10x16. Retócala si hace falta.');
      };
      img.onerror = () => status('No se pudo leer esa imagen.');
      img.src = String(fr.result);
    };
    fr.readAsDataURL(f);
  });

  document.querySelectorAll('input[name="ad-cape-acceso"]').forEach((r) => r.addEventListener('change', syncNicks));
  g('ad-capes-new').addEventListener('click', () => abrir(null));
  g('ad-cape-cancel').addEventListener('click', () => { cerrar(); status(''); });

  async function publicar(next, okMsg) {
    g('ad-cape-save').disabled = true;
    status('Publicando…');
    try {
      const r = await window.api.adminSaveCapas(next);
      lista = r.capas;
      C.propias(r);
      pintarLista();
      cerrar();
      status(okMsg);
      toast(okMsg, 'success');
      if (window.novaCapesShow) window.novaCapesShow();
    } catch (e) { status(cleanError(e)); }
    g('ad-cape-save').disabled = false;
  }

  g('ad-cape-save').addEventListener('click', () => {
    if (!edit) return;
    const nombre = g('ad-cape-name').value.trim();
    if (!nombre) { status('Ponle un nombre a la capa.'); g('ad-cape-name').focus(); return; }
    const id = edit.nuevo ? slug(nombre) : edit.id;
    if (id.length < 2) { status('El nombre necesita al menos dos letras o números.'); return; }
    if (edit.nuevo && lista.some((c) => c.id === id)) { status(`Ya hay una capa con el id «${id}». Usa otro nombre.`); return; }
    const a = acceso();
    const nicks = nicksDe(g('ad-cape-nicks').value);
    if (a === 'lista' && !nicks.length) { status('Agrega al menos un nick o elige «Todos» o «Bloqueada».'); return; }
    const capa = { id, nombre, pix: edit.pix.join(''), acceso: a, nicks: a === 'lista' ? nicks : [] };
    const next = edit.nuevo ? lista.concat(capa) : lista.map((c) => (c.id === id ? capa : c));
    publicar(next, `Capa «${nombre}» publicada.`);
  });

  g('ad-cape-del').addEventListener('click', async () => {
    if (!edit || edit.nuevo) return;
    const c = lista.find((x) => x.id === edit.id);
    if (!(await askConfirm(`¿Borrar la capa «${c ? c.nombre : edit.id}»? Quien la tenga puesta se queda sin capa.`, 'Borrar', 'Cancelar'))) return;
    publicar(lista.filter((x) => x.id !== edit.id), 'Capa borrada.');
  });

  document.querySelectorAll('[data-ad-tab="capes"]').forEach((b) => b.addEventListener('click', cargar));
})();
