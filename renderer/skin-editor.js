/* Editor de skins: se pinta sobre la plantilla de 64×64 y el muñeco 3D se actualiza al instante.
   Herramientas: lápiz, borrador (solo capa exterior), cubeta (sin salirse de la cara), cuentagotas y espejo.
   Al terminar entrega un PNG de 64×64; la pestaña Skins lo aplica o lo guarda con sus botones de siempre. */
(function () {
  const UV = window.SkinUV;
  const dlg = document.getElementById('skin-editor');
  if (!UV || !dlg) return;
  const $e = (id) => document.getElementById(id);
  const N = UV.SIZE;
  const ZOOM = 8;
  const MAX_UNDO = 60;
  const RECENT_KEY = 'px.skin.recent';

  const map = $e('se-map');
  const mctx = map.getContext('2d');
  const tex = document.createElement('canvas');
  tex.width = N; tex.height = N;
  const tctx = tex.getContext('2d', { willReadFrequently: true });
  let img = tctx.createImageData(N, N);
  let tool = 'pencil';
  let mirror = false;
  let slim = false;
  let showOver = true;
  let undo = [];
  let redo = [];
  let hover = null;
  let painting = false;
  let last = null;
  let dirty = false;
  let onDone = null;
  let source = null; // { img, slim } con lo que se abrió, para «Empezar de nuevo»
  let stage = null;

  function setStatus(text) { $e('se-where').textContent = text || ''; }

  /* ---------- color ---------- */
  function hexToRgba(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    const n = m ? parseInt(m[1], 16) : 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  }
  const rgbaToHex = (c) => '#' + c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');
  const color = () => hexToRgba($e('se-color').value);
  function recent() {
    try { const l = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(l) ? l.filter((h) => /^#[0-9a-f]{6}$/i.test(h)).slice(0, 12) : []; } catch { return []; }
  }
  function remember(hex) {
    const l = [hex.toLowerCase(), ...recent().filter((h) => h !== hex.toLowerCase())].slice(0, 12);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(l)); } catch {}
    paintRecent();
  }
  function paintRecent() {
    const box = $e('se-recent');
    box.replaceChildren();
    recent().forEach((hex) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'se-swatch';
      b.title = hex;
      b.setAttribute('aria-label', `Usar el color ${hex}`);
      b.style.setProperty('--sw', hex);
      b.addEventListener('click', () => { $e('se-color').value = hex; if (tool === 'eraser' || tool === 'picker') setTool('pencil'); });
      box.append(b);
    });
  }

  /* ---------- dibujo de la plantilla ---------- */
  const at = (x, y) => (y * N + x) * 4;
  function pixel(x, y) { const o = at(x, y); return [img.data[o], img.data[o + 1], img.data[o + 2], img.data[o + 3]]; }

  let raf = 0;
  function render() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      tctx.putImageData(img, 0, 0);
      const W = N * ZOOM;
      mctx.imageSmoothingEnabled = false;
      mctx.clearRect(0, 0, W, W);
      // Cuadros grises de fondo solo donde hay plantilla: así se ve qué es transparente.
      const faces = UV.faceList(slim);
      faces.forEach((f) => {
        for (let y = f.rect.y; y < f.rect.y + f.rect.h; y++) {
          for (let x = f.rect.x; x < f.rect.x + f.rect.w; x++) {
            mctx.fillStyle = (x + y) % 2 ? '#3a3a44' : '#2c2c34';
            mctx.fillRect(x * ZOOM, y * ZOOM, ZOOM, ZOOM);
          }
        }
      });
      mctx.drawImage(tex, 0, 0, W, W);
      if (!showOver) {
        mctx.fillStyle = 'rgba(12, 12, 18, .72)';
        faces.filter((f) => f.layer === 'over').forEach((f) => mctx.fillRect(f.rect.x * ZOOM, f.rect.y * ZOOM, f.rect.w * ZOOM, f.rect.h * ZOOM));
      }
      mctx.strokeStyle = 'rgba(255, 255, 255, .07)';
      mctx.lineWidth = 1;
      mctx.beginPath();
      for (let i = 0; i <= N; i++) { mctx.moveTo(i * ZOOM + 0.5, 0); mctx.lineTo(i * ZOOM + 0.5, W); mctx.moveTo(0, i * ZOOM + 0.5); mctx.lineTo(W, i * ZOOM + 0.5); }
      mctx.stroke();
      mctx.strokeStyle = 'rgba(255, 255, 255, .32)';
      faces.forEach((f) => mctx.strokeRect(f.rect.x * ZOOM + 0.5, f.rect.y * ZOOM + 0.5, f.rect.w * ZOOM - 1, f.rect.h * ZOOM - 1));
      if (hover) {
        const marks = [hover];
        if (mirror) { const m = UV.mirrorPixel(hover[0], hover[1], slim); if (m) marks.push(m); }
        mctx.strokeStyle = '#ffffff';
        mctx.lineWidth = 2;
        marks.forEach(([x, y]) => mctx.strokeRect(x * ZOOM + 1, y * ZOOM + 1, ZOOM - 2, ZOOM - 2));
      }
      if (stage) stage.setSkin(tex, slim);
    });
  }

  /* ---------- herramientas ---------- */
  function snapshot() {
    undo.push(new Uint8ClampedArray(img.data));
    if (undo.length > MAX_UNDO) undo.shift();
    redo = [];
    syncHistory();
  }
  function syncHistory() {
    $e('se-undo').disabled = !undo.length;
    $e('se-redo').disabled = !redo.length;
  }
  function restore(from, to) {
    if (!from.length) return;
    to.push(new Uint8ClampedArray(img.data));
    img.data.set(from.pop());
    dirty = true;
    syncHistory();
    render();
  }

  // Pinta un píxel (y su reflejo con el espejo). Fuera de la plantilla no hace nada.
  function plot(x, y) {
    const targets = [[x, y]];
    if (mirror) { const m = UV.mirrorPixel(x, y, slim); if (m) targets.push(m); }
    targets.forEach(([px, py]) => {
      const f = UV.faceAt(px, py, slim);
      if (!f) return;
      const o = at(px, py);
      if (tool === 'eraser') {
        if (f.layer !== 'over') return; // la capa base de Minecraft no admite transparencia
        img.data[o + 3] = 0;
      } else {
        img.data.set(color(), o);
      }
      dirty = true;
    });
  }
  function line(a, b) {
    let [x0, y0] = a; const [x1, y1] = b;
    const dx = Math.abs(x1 - x0); const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1; const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      plot(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  function cell(ev) {
    const r = map.getBoundingClientRect();
    const x = Math.floor(((ev.clientX - r.left) / r.width) * N);
    const y = Math.floor(((ev.clientY - r.top) / r.height) * N);
    return x >= 0 && y >= 0 && x < N && y < N ? [x, y] : null;
  }
  function setTool(name) {
    tool = name;
    document.querySelectorAll('[data-se-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.seTool === name)));
  }

  map.addEventListener('pointerdown', (ev) => {
    const c = cell(ev);
    if (!c) return;
    const f = UV.faceAt(c[0], c[1], slim);
    if (tool === 'picker') {
      const p = pixel(c[0], c[1]);
      if (p[3]) { $e('se-color').value = rgbaToHex(p); remember($e('se-color').value); }
      setTool('pencil');
      return;
    }
    if (!f) { setStatus('Ese espacio no es parte de la skin.'); return; }
    if (tool === 'eraser' && f.layer !== 'over' && !mirror) { setStatus('La capa base no puede quedar transparente: píntala de otro color.'); return; }
    snapshot();
    if (tool === 'fill') {
      const col = color();
      UV.floodFill(img.data, c[0], c[1], col, slim);
      if (mirror) { const m = UV.mirrorPixel(c[0], c[1], slim); if (m) UV.floodFill(img.data, m[0], m[1], col, slim); }
      dirty = true;
      remember($e('se-color').value);
      render();
      return;
    }
    painting = true;
    last = c;
    try { map.setPointerCapture(ev.pointerId); } catch {}
    plot(c[0], c[1]);
    if (tool === 'pencil') remember($e('se-color').value);
    render();
  });
  map.addEventListener('pointermove', (ev) => {
    const c = cell(ev);
    hover = c;
    if (c) setStatus(UV.describe(UV.faceAt(c[0], c[1], slim)) || '');
    if (painting && c) { line(last, c); last = c; }
    render();
  });
  const stop = () => { painting = false; last = null; };
  map.addEventListener('pointerup', stop);
  map.addEventListener('pointercancel', stop);
  map.addEventListener('pointerleave', () => { hover = null; if (!painting) setStatus(''); render(); });

  document.querySelectorAll('[data-se-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.seTool)));
  $e('se-mirror').addEventListener('click', () => { mirror = !mirror; $e('se-mirror').setAttribute('aria-pressed', String(mirror)); render(); });
  $e('se-undo').addEventListener('click', () => restore(undo, redo));
  $e('se-redo').addEventListener('click', () => restore(redo, undo));
  $e('se-over').addEventListener('change', () => {
    showOver = $e('se-over').checked;
    if (stage) ['head', 'body', 'rArm', 'lArm', 'rLeg', 'lLeg'].forEach((id) => stage.setLayer(id, showOver));
    render();
  });
  document.querySelectorAll('input[name="se-variant"]').forEach((r) => r.addEventListener('change', () => { if (r.checked) { slim = r.value === 'slim'; render(); } }));
  const KEYS = { b: 'pencil', e: 'eraser', g: 'fill', i: 'picker' };
  dlg.addEventListener('keydown', (ev) => {
    if (ev.target.closest('input')) return;
    if (!ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      const k = ev.key.toLowerCase();
      if (KEYS[k]) { ev.preventDefault(); setTool(KEYS[k]); }
      if (k === 'm') { ev.preventDefault(); $e('se-mirror').click(); }
      return;
    }
    const k = ev.key.toLowerCase();
    if (k === 'z' && !ev.shiftKey) { ev.preventDefault(); restore(undo, redo); }
    if (k === 'y' || (k === 'z' && ev.shiftKey)) { ev.preventDefault(); restore(redo, undo); }
  });

  /* ---------- cargar, terminar ---------- */
  // Lee cualquier imagen de skin y la deja en 64×64 (las de 64×32 se completan como lo hace el juego).
  function loadFrom(image) {
    const c = document.createElement('canvas');
    c.width = N; c.height = N;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = false;
    if (image) {
      const legacy = image.width && image.height && Math.round((image.height * N) / image.width) === 32;
      if (legacy) {
        x.drawImage(image, 0, 0, N, 32);
        img = new ImageData(UV.legacyTo64(x.getImageData(0, 0, N, 32).data), N, N);
        return;
      }
      x.drawImage(image, 0, 0, N, N);
    }
    img = x.getImageData(0, 0, N, N);
    // Una plantilla vacía arranca con la capa base de un color neutro: transparente se vería negro en el juego.
    if (!image) UV.faceList(slim).filter((f) => f.layer === 'base').forEach((f) => {
      for (let y = f.rect.y; y < f.rect.y + f.rect.h; y++) for (let xx = f.rect.x; xx < f.rect.x + f.rect.w; xx++) img.data.set([200, 200, 205, 255], at(xx, y));
    });
  }
  function start(image) {
    loadFrom(image);
    undo = []; redo = []; dirty = false;
    syncHistory();
    render();
  }
  async function pngBytes() {
    tctx.putImageData(img, 0, 0);
    const blob = await new Promise((resolve) => tex.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('No se pudo crear la imagen de la skin.');
    return new Uint8Array(await blob.arrayBuffer());
  }
  function close() { painting = false; if (dlg.open) dlg.close(); }

  // Antes de perder lo pintado se pregunta con la confirmación del launcher (askConfirm), no con la de Windows.
  const sure = (text, ok) => (!dirty ? Promise.resolve(true) : (window.askConfirm ? window.askConfirm(text, ok, 'Seguir editando') : Promise.resolve(true)));
  function setModel(isSlim) {
    slim = !!isSlim;
    const r = document.querySelector(`input[name="se-variant"][value="${slim ? 'slim' : 'classic'}"]`);
    if (r) r.checked = true;
  }
  // Volver a la original también devuelve su modelo de brazos (clásico o slim), no solo los píxeles.
  $e('se-from-current').addEventListener('click', async () => {
    if (!(await sure('¿Volver a la skin original? Se pierden los cambios.', 'Volver'))) return;
    setModel(source && source.slim);
    start(source && source.img);
  });
  $e('se-blank').addEventListener('click', async () => { if (await sure('¿Empezar con una skin en blanco? Se pierden los cambios.', 'Empezar')) start(null); });
  const leave = async () => { if (await sure('¿Salir sin usar los cambios?', 'Salir')) { dirty = false; close(); } };
  $e('se-cancel').addEventListener('click', leave);
  $e('se-x').addEventListener('click', leave);
  dlg.addEventListener('cancel', (ev) => { ev.preventDefault(); leave(); });
  $e('se-export').addEventListener('click', async () => {
    try { if (await window.api.skinsEditorExport(await pngBytes())) window.toast('Skin guardada como PNG.', 'success'); } catch (e) { window.toast(window.cleanError ? window.cleanError(e) : String(e.message || e), 'error'); }
  });
  $e('se-done').addEventListener('click', async () => {
    const btn = $e('se-done');
    btn.disabled = true;
    try {
      const bytes = await pngBytes();
      if (onDone) await onDone(bytes, slim);
      dirty = false;
      close();
    } catch (e) {
      window.toast(window.cleanError ? window.cleanError(e) : String(e.message || e), 'error');
    } finally {
      btn.disabled = false;
    }
  });

  window.NovaSkinEditor = {
    // Color [r, g, b, a] de un píxel de la skin en edición (lo usan las pruebas; no cambia nada).
    pixel: (x, y) => (Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < N && y < N ? pixel(x, y) : null),
    // opts: { image: HTMLImageElement|canvas|null, slim: boolean, onDone(bytes, slim) }
    open(opts = {}) {
      source = { img: opts.image || null, slim: !!opts.slim };
      onDone = opts.onDone || null;
      setModel(opts.slim);
      if (!stage && window.SkinViewer) { try { stage = window.SkinViewer.create($e('se-3d'), { states: ['idle'], start: 0 }); } catch {} }
      if (!stage) $e('se-3d').hidden = true;
      setTool('pencil');
      paintRecent();
      start(source.img);
      dlg.showModal();
      map.focus();
    }
  };
})();
