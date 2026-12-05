'use strict';
// En el launcher se carga como script clásico: va dentro de una función para que «api» no choque con window.api
// (contextBridge), que antes hacía fallar todo el archivo con «Identifier 'api' has already been declared».
(function () {
  // Tiempo jugado por perfil: total y por día (solo se guardan los últimos 14 días para «últimas dos semanas»).
  const DIAS = 14;

  function dia(fecha) {
    const d = new Date(fecha);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // Devuelve el registro nuevo sumando `segundos` jugados que terminaron en `ahora`.
  function sumar(play, segundos, ahora = Date.now()) {
    const s = Math.max(0, Math.min(24 * 3600, Math.round(Number(segundos) || 0)));
    const prev = play && typeof play === 'object' ? play : {};
    const total = Math.max(0, Math.floor(Number(prev.total) || 0)) + s;
    const days = {};
    const limite = dia(ahora - DIAS * 86400000);
    for (const [k, v] of Object.entries(prev.days && typeof prev.days === 'object' ? prev.days : {})) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && k > limite && Number(v) > 0) days[k] = Math.floor(Number(v));
    }
    if (s) days[dia(ahora)] = (days[dia(ahora)] || 0) + s;
    return { total, days };
  }

  // Segundos de las últimas dos semanas.
  function recientes(play, ahora = Date.now()) {
    if (!play || !play.days) return 0;
    const limite = dia(ahora - DIAS * 86400000);
    return Object.entries(play.days).reduce((a, [k, v]) => (k > limite ? a + (Number(v) || 0) : a), 0);
  }

  // «4 h 35 min», «12 min», «menos de 1 min».
  function texto(seg) {
    const s = Math.max(0, Math.floor(Number(seg) || 0));
    if (s < 60) return s ? 'menos de 1 min' : '0 min';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  }

  const api = { sumar, recientes, texto, dia };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.NovaTiempo = api;
})();
