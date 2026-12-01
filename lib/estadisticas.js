'use strict';
/*
 * Estadísticas de juego (idea de OneClient): cada partida se guarda como una sesión y se resume en
 * tiempo total, racha de días seguidos, la mejor racha, la sesión más larga y gráficos por día, por hora
 * y por día de la semana. Todo se queda en el PC del jugador (userData/estadisticas.json).
 */
const fs = require('fs');

const MAX_SESIONES = 400;
const MAX_DIAS = 400;

function dia(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const limpio = (s) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 60);

function vacio() { return { v: 1, days: {}, sessions: [], hours: new Array(24).fill(0), week: new Array(7).fill(0), byName: {} }; }

function normalizar(raw) {
  const s = vacio();
  if (!raw || typeof raw !== 'object') return s;
  for (const [k, v] of Object.entries(raw.days || {})) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number(v) > 0) s.days[k] = Math.floor(Number(v));
  s.sessions = (Array.isArray(raw.sessions) ? raw.sessions : []).filter((x) => x && Number(x.s) > 0 && Number(x.d) > 0)
    .slice(-MAX_SESIONES).map((x) => ({ s: Number(x.s), d: Math.floor(Number(x.d)), n: limpio(x.n), k: x.k === 'event' ? 'event' : 'pack' }));
  if (Array.isArray(raw.hours) && raw.hours.length === 24) s.hours = raw.hours.map((x) => Math.max(0, Math.floor(Number(x) || 0)));
  if (Array.isArray(raw.week) && raw.week.length === 7) s.week = raw.week.map((x) => Math.max(0, Math.floor(Number(x) || 0)));
  for (const [k, v] of Object.entries(raw.byName || {})) if (Number(v) > 0) s.byName[limpio(k)] = Math.floor(Number(v));
  return s;
}

// Suma una partida que empezó en `start` (ms) y duró `secs`. Reparte el tiempo por día y por hora reales.
function registrar(raw, { start, secs, name, kind }) {
  const s = normalizar(raw);
  const total = Math.max(0, Math.min(24 * 3600, Math.round(Number(secs) || 0)));
  if (!total || !Number(start)) return s;
  let t = Number(start);
  let left = total;
  while (left > 0) {
    const d = new Date(t);
    const finHora = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime();
    const trozo = Math.min(left, Math.max(1, Math.round((finHora - t) / 1000)));
    s.days[dia(t)] = (s.days[dia(t)] || 0) + trozo;
    s.hours[d.getHours()] += trozo;
    s.week[d.getDay()] += trozo;
    left -= trozo;
    t += trozo * 1000;
  }
  const n = limpio(name) || 'Minecraft';
  s.byName[n] = (s.byName[n] || 0) + total;
  s.sessions.push({ s: Number(start), d: total, n, k: kind === 'event' ? 'event' : 'pack' });
  while (s.sessions.length > MAX_SESIONES) s.sessions.shift();
  const dias = Object.keys(s.days).sort();
  for (const k of dias.slice(0, Math.max(0, dias.length - MAX_DIAS))) delete s.days[k];
  // Solo los 30 perfiles con más tiempo.
  const top = Object.entries(s.byName).sort((a, b) => b[1] - a[1]);
  if (top.length > 30) s.byName = Object.fromEntries(top.slice(0, 30));
  return s;
}

// Racha: días seguidos con partida que llegan a hoy (o a ayer, si hoy todavía no jugaste).
function rachas(days, now = Date.now()) {
  const set = new Set(Object.keys(days).filter((k) => days[k] > 0));
  let actual = 0;
  let t = now;
  if (!set.has(dia(t))) t -= 86400000;
  while (set.has(dia(t))) { actual++; t -= 86400000; }
  let mejor = 0;
  let run = 0;
  let prev = null;
  for (const k of [...set].sort()) {
    const ms = Date.parse(`${k}T12:00:00`);
    run = prev !== null && Math.round((ms - prev) / 86400000) === 1 ? run + 1 : 1;
    mejor = Math.max(mejor, run);
    prev = ms;
  }
  return { actual, mejor: Math.max(mejor, actual), jugoHoy: set.has(dia(now)) };
}

// Resumen listo para la pantalla. totalHistorico: las horas que el launcher contaba antes de esta función.
function resumen(raw, { now = Date.now(), totalHistorico = 0, rango = 30 } = {}) {
  const s = normalizar(raw);
  const ses = s.sessions;
  const sumado = Object.values(s.days).reduce((a, b) => a + b, 0);
  const total = Math.max(sumado, Math.floor(Number(totalHistorico) || 0));
  const r = rachas(s.days, now);
  const serie = [];
  for (let i = rango - 1; i >= 0; i--) { const k = dia(now - i * 86400000); serie.push({ d: k, s: s.days[k] || 0 }); }
  return {
    total,
    sesiones: ses.length,
    promedio: ses.length ? Math.round(ses.reduce((a, b) => a + b.d, 0) / ses.length) : 0,
    masLarga: ses.reduce((a, b) => (b.d > a.d ? b : a), { d: 0, n: '', s: 0 }),
    racha: r.actual,
    mejorRacha: r.mejor,
    jugoHoy: r.jugoHoy,
    diasJugados: Object.keys(s.days).length,
    serie,
    horas: s.hours,
    semana: s.week,
    perfiles: Object.entries(s.byName).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, secs]) => ({ n, s: secs })),
    // Duración de las sesiones, agrupadas como en OneClient.
    duraciones: [[0, 15 * 60, '< 15 min'], [15 * 60, 3600, '15–60 min'], [3600, 3 * 3600, '1–3 h'], [3 * 3600, Infinity, '> 3 h']]
      .map(([a, b, label]) => ({ label, n: ses.filter((x) => x.d >= a && x.d < b).length })),
    recientes: ses.slice(-8).reverse()
  };
}

function leer(file) { try { return normalizar(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { return vacio(); } }
function guardar(file, s) { fs.writeFileSync(file, JSON.stringify(s)); }

module.exports = { registrar, rachas, resumen, normalizar, leer, guardar, dia };
