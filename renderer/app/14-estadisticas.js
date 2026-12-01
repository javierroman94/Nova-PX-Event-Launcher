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
      const row = el('div', 'st-row');
      const fill = el('i', '');
      fill.style.width = `${Math.round((f.v / max) * 100)}%`;
      const track = el('span', 'st-track');
      track.append(fill);
      row.append(el('span', 'st-row-l', f.l), track, el('span', 'st-row-v muted', f.t));
      box.append(row);
    });
  }
  async function pintar() {
    let r;
    try { r = await window.api.statsGet(rango); } catch { return; }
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
