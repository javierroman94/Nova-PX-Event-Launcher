/* Nova PX — web: el «boleto» de la portada muestra el evento real (data/manifest.json del repositorio).
 * Si no se puede leer, se queda el texto que trae la página. Todo se escribe con textContent. */
(function () {
  'use strict';
  var box = document.querySelector('[data-ticket]');
  if (!box || !window.fetch) return;
  var RAW = 'https://raw.githubusercontent.com/javierroman94/Nova-PX-Event-Launcher/main/data/';
  var $ = function (k) { return box.querySelector('[data-ticket-' + k + ']'); };
  var set = function (k, t) { var el = $(k); if (el && t) el.textContent = t; };
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var fecha = function (d) { return d.getDate() + ' de ' + MESES[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' de ' + d.getFullYear() : ''); };
  var timer = 0;

  // Misma regla que lib/evento-estado.js: un evento «soon» solo pasa a «active» solo si tiene autoStart.
  function estadoEfectivo(ev, now) {
    var st = ev.status || (ev.active === false ? 'soon' : 'active');
    var t = Date.parse(ev.startsAt || '');
    if (st === 'soon' && ev.autoStart === true && isFinite(t) && t <= now) return 'active';
    return st === 'active' || st === 'soon' ? st : 'ended';
  }
  var activo = function () { box.dataset.state = 'active'; set('state', 'En curso'); set('count-label', 'Ahora'); set('count', 'Abre el launcher y entra'); };

  function cuenta(ev, inicio) {
    var falta = inicio - Date.now();
    if (falta <= 0) {
      clearInterval(timer);
      if (estadoEfectivo(ev, Date.now()) === 'active') activo();
      else { set('count-label', 'Empieza'); set('count', 'Muy pronto'); }
      return;
    }
    var d = Math.floor(falta / 864e5), h = Math.floor((falta % 864e5) / 36e5), m = Math.floor((falta % 36e5) / 6e4);
    set('count-label', 'Empieza en');
    set('count', d > 0 ? d + ' d ' + h + ' h' : h > 0 ? h + ' h ' + m + ' min' : m + ' min');
  }

  var corto = function (t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; t = t.slice(0, n); return t.slice(0, t.lastIndexOf(' ')) + '…'; };
  var json = function (f) { return fetch(RAW + f, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };

  Promise.all([json('manifest.json'), json('events.json')])
    .then(function (res) {
      var m = res[0];
      var hist = Array.isArray(res[1]) ? res[1] : [];
      var e = m && m.event;
      if (!e || typeof e.name !== 'string' || !e.name.trim()) return;
      var inicio = Date.parse(e.startsAt || '');
      var estado = estadoEfectivo(e, Date.now());
      box.dataset.state = estado;
      set('state', { active: 'En curso', soon: 'Próximo evento', ended: 'Último evento' }[estado]);
      set('name', e.name.slice(0, 60));
      // El texto largo del historial está completo; la frase corta del evento a veces viene cortada.
      var h = hist.filter(function (x) { return x && x.name === e.name && typeof x.description === 'string'; })[0];
      var texto = h ? h.description.split('\n')[0] : typeof e.tagline === 'string' ? e.tagline : '';
      if (texto) set('text', corto(texto, 170));
      if (!isNaN(inicio)) set('date', fecha(new Date(inicio)));
      if (estado === 'soon' && !isNaN(inicio)) { cuenta(e, inicio); timer = setInterval(function () { cuenta(e, inicio); }, 30000); }
      else if (estado === 'soon') { set('count-label', 'Empieza'); set('count', 'Muy pronto'); }
      else if (estado === 'active') activo();
      else { set('count-label', 'Se juega'); set('count', 'Desde el launcher'); }
      // Portada: solo imágenes de data/images del propio repositorio.
      var img = typeof e.image === 'string' && /^images\/[A-Za-z0-9._-]+\.(png|jpe?g|webp)$/.test(e.image) ? e.image : '';
      var cover = $('cover');
      if (img && cover) {
        var pic = new Image();
        pic.alt = '';
        pic.decoding = 'async';
        pic.onload = function () { cover.replaceChildren(pic); cover.classList.add('has-img'); };
        pic.src = RAW + img;
      }
    })
    .catch(function () {});
}());
