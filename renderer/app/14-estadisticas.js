/* Interfaz del launcher — Estadísticas (idea de OneClient): racha de días seguidos, tiempo total,
 * sesiones y gráficos hechos con barras de HTML (sin librerías). Datos de lib/estadisticas.js vía stats:get. */
(function () {
  const g = (id) => document.getElementById(id);
  const T = (s) => (window.NovaTiempo ? window.NovaTiempo.texto(s) : `${Math.round(s / 60)} min`);
  const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  let rango = 30;

  function card(valor, etiqueta, extra) {
    const c = el('div', 'st-card');
    c.append(el('b', '', valor), el('span', 'muted', etiqueta));
    if (extra) c.append(el('small', 'muted', extra));
    return c;
  }
  // Barras verticales: cada valor con su etiqueta y un título con el tiempo exacto.
  function barras(box, datos, etiquetaCada) {
    box.replaceChildren();
    const max = Math.max(1, ...datos.map((d) => d.v));
    datos.forEach((d, i) => {
      const col = el('div', 'st-col');
      const bar = el('i', d.v ? '' : 'zero');
      bar.style.height = `${Math.max(d.v ? 4 : 2, Math.round((d.v / max) * 100))}%`;
      col.title = `${d.t}: ${d.v ? T(d.v) : 'nada'}`;
      col.append(bar, el('small', '', !etiquetaCada || i % etiquetaCada === 0 ? d.l : ''));
      box.append(col);
    });
    box.setAttribute('aria-label', datos.filter((d) => d.v).map((d) => `${d.t} ${T(d.v)}`).join(', ') || 'Sin partidas');
  }
  function lista(box, filas, vacio) {
    box.replaceChildren();
    const max = Math.max(1, ...filas.map((f) => f.v));
    if (!filas.some((f) => f.v)) { box.append(el('p', 'muted', vacio)); return; }
    filas.forEach((f) => {
      const row = el('div', 'stt-row');
      const fill = el('i', '');
      fill.style.width = `${Math.round((f.v / max) * 100)}%`;
      const track = el('span', 'stt-track');
      track.append(fill);
      row.append(el('span', 'stt-row-l', f.l), track, el('span', 'stt-row-v muted', f.t));
      box.append(row);
    });
  }
  async function pintar() {
    let r;
    try { r = await window.api.statsGet(rango); } catch { return; }
    if (!r || !Array.isArray(r.serie) || !r.masLarga) return;
    g('st-streak-n').textContent = String(r.racha);
    g('st-streak-t').textContent = r.racha === 1 ? 'día seguido jugando' : 'días seguidos jugando';
    g('st-streak').dataset.on = r.racha > 0 ? '1' : '';
    g('st-streak').title = r.racha && !r.jugoHoy ? 'Juega hoy para no perder tu racha' : '';
    const cards = g('st-cards');
    cards.replaceChildren(
      card(T(r.total), 'Tiempo total'),
      card(String(r.sesiones), 'Partidas', r.sesiones ? `Promedio ${T(r.promedio)}` : ''),
      card(r.masLarga.d ? T(r.masLarga.d) : '—', 'Partida más larga', r.masLarga.n || ''),
      card(`${r.mejorRacha} ${r.mejorRacha === 1 ? 'día' : 'días'}`, 'Mejor racha'),
      card(String(r.diasJugados), 'Días jugados')
    );
    barras(g('st-days'), r.serie.map((d) => {
      const f = new Date(`${d.d}T12:00:00`);
      return { v: d.s, l: `${f.getDate()}/${f.getMonth() + 1}`, t: f.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }) };
    }), rango > 30 ? 10 : rango > 7 ? 5 : 1);
    barras(g('st-hours'), r.horas.map((v, h) => ({ v, l: `${h}`, t: `De ${h}:00 a ${h + 1}:00` })), 3);
    const orden = [1, 2, 3, 4, 5, 6, 0];
    barras(g('st-week'), orden.map((d) => ({ v: r.semana[d], l: DIAS[d], t: DIAS[d] })));
    lista(g('st-lengths'), r.duraciones.map((d) => ({ l: d.label, v: d.n, t: `${d.n}` })), 'Todavía no hay partidas.');
    lista(g('st-top'), r.perfiles.map((p) => ({ l: p.n, v: p.s, t: T(p.s) })), 'Juega un rato y aquí verás lo que más juegas.');
  }
  document.querySelectorAll('#page-stats .st-range button').forEach((b) => b.addEventListener('click', () => {
    rango = Number(b.dataset.r) || 30;
    document.querySelectorAll('#page-stats .st-range button').forEach((x) => x.classList.toggle('active', x === b));
    pintar();
  }));
  window.statsShow = pintar;
  if (window.api.onClose) window.api.onClose(() => { if (g('page-stats').classList.contains('active')) setTimeout(pintar, 1500); });
})();

/* ---------- Liberar espacio (idea de OneClient) ---------- */
(function () {
  const btn = document.getElementById('free-space');
  if (!btn) return;
  const fmt = (b) => (b >= 1073741824 ? `${(b / 1073741824).toFixed(1)} GB` : b >= 1048576 ? `${Math.round(b / 1048576)} MB` : b > 0 ? `${Math.max(1, Math.round(b / 1024))} KB` : '0 MB');
  async function abrir() {
    const m = openModal('free-space-dlg', 'Liberar espacio');
    m.body.append(el('h3', '', 'Liberar espacio'), el('p', 'muted', 'Esto ocupa espacio y ya no se usa. Nada de lo que está en uso se toca.'));
    const box = el('div', 'fs-list');
    box.append(el('p', 'muted', 'Revisando tus carpetas…'));
    m.body.append(box);
    m.open();
    let groups = [];
    try { groups = await window.api.storageAnalyze(); } catch (e) { box.replaceChildren(el('p', '', cleanError(e))); return; }
    const pintar = () => {
      box.replaceChildren();
      groups.forEach((gr) => {
        const card = el('div', 'fs-group');
        const head = el('div', 'fs-head');
        head.append(el('b', '', gr.label), el('span', 'fs-size', fmt(gr.bytes)));
        card.append(head, el('small', 'muted', gr.detail));
        const checks = [];
        if (!gr.safe && gr.items.length) {
          const ul = el('div', 'fs-items');
          gr.items.forEach((it) => {
            const lab = el('label', 'check');
            const cb = el('input');
            cb.type = 'checkbox';
            cb.value = it.name;
            checks.push(cb);
            lab.append(cb, document.createTextNode(` ${it.name} · ${fmt(it.bytes)}${it.worlds ? ` · ${it.worlds} mundo${it.worlds === 1 ? '' : 's'}` : ''}`));
            ul.append(lab);
          });
          card.append(ul);
        }
        const go = el('button', gr.safe ? '' : 'danger', gr.safe ? 'Limpiar' : 'Borrar las elegidas');
        go.type = 'button';
        go.disabled = !gr.bytes;
        go.addEventListener('click', async () => {
          let names = null;
          if (!gr.safe) {
            names = checks.filter((c) => c.checked).map((c) => c.value);
            if (!names.length) { toast('Marca las carpetas que quieres borrar.', 'info'); return; }
            const mundos = gr.items.filter((i) => names.includes(i.name)).reduce((a, i) => a + i.worlds, 0);
            if (!(await askConfirm(`Se borran ${names.length} carpeta${names.length === 1 ? '' : 's'}${mundos ? ` con ${mundos} mundo${mundos === 1 ? '' : 's'}` : ''}. No se puede deshacer. ¿Seguir?`, 'Borrar', 'Cancelar'))) return;
          }
          go.disabled = true;
          try {
            const r = await window.api.storageClean(gr.key, names);
            toast(`Listo: liberaste ${fmt(r.bytes)}.`, 'success');
            groups = await window.api.storageAnalyze();
            pintar();
          } catch (e) { toast(cleanError(e), 'error'); go.disabled = false; }
        });
        card.append(go);
        box.append(card);
      });
      const total = groups.reduce((a, gr) => a + gr.bytes, 0);
      box.prepend(el('p', 'fs-total', total ? `Puedes liberar hasta ${fmt(total)}.` : 'Todo está en orden: no hay nada que limpiar.'));
    };
    pintar();
  }
  btn.addEventListener('click', abrir);
})();
