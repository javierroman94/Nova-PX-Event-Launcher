/* Nova PX — editor de la web (/editar). Solo funciona detrás de Cloudflare Access con el correo del dueño.
 * La página se edita dentro de un iframe sin sus scripts (para que no cambien el HTML mientras editas);
 * al publicar se vuelve a escribir el HTML con los scripts en su sitio y se manda a /editar/api/publicar,
 * que lo guarda en GitHub. Una acción de GitHub publica la web en novapx.pages.dev. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var marco = $('ed-marco');
  var estado = { base: null, htmlOriginal: '', cssOriginal: '', css: '', scripts: [], subidas: {}, sucio: false, vista: false, sel: null, bloque: null };

  /* ---------- API ---------- */
  function api(ruta, datos) {
    var init = { headers: { 'X-Nova-Editor': '1' }, credentials: 'same-origin' };
    if (datos !== undefined) { init.method = 'POST'; init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(datos); }
    return fetch('/editar/api/' + ruta, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.error || ('Error ' + r.status));
        return j;
      });
    });
  }

  function aviso(texto, sucio) {
    var el = $('ed-estado');
    el.textContent = texto;
    el.classList.toggle('is-dirty', !!sucio);
  }
  function marcarSucio() {
    if (estado.vista) return;
    estado.sucio = true;
    $('ed-publicar').disabled = false;
    aviso('Hay cambios sin publicar', true);
  }

  /* ---------- HTML: scripts fuera mientras se edita ---------- */
  function sacarScripts(html) {
    estado.scripts = [];
    return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, function (m) {
      estado.scripts.push(m);
      return '<!--nx-script-' + (estado.scripts.length - 1) + '-->';
    });
  }
  function ponerScripts(html) {
    return html.replace(/<!--nx-script-(\d+)-->/g, function (_m, i) { return estado.scripts[Number(i)] || ''; });
  }

  // HTML limpio de la página tal como está en el editor (sin marcas del editor, con los scripts).
  function serializar() {
    var doc = marco.contentDocument;
    if (!doc || !doc.documentElement) return '';
    var raiz = doc.documentElement.cloneNode(true);
    raiz.querySelectorAll('[data-nx-ed]').forEach(function (el) { el.remove(); });
    raiz.querySelectorAll('[contenteditable]').forEach(function (el) { el.removeAttribute('contenteditable'); });
    raiz.querySelectorAll('.nx-ed-sel').forEach(function (el) { el.classList.remove('nx-ed-sel'); });
    raiz.querySelectorAll('[class=""]').forEach(function (el) { el.removeAttribute('class'); });
    raiz.querySelectorAll('img[data-nx-src]').forEach(function (img) {
      img.setAttribute('src', img.getAttribute('data-nx-src'));
      img.removeAttribute('data-nx-src');
      img.removeAttribute('srcset');
      img.removeAttribute('sizes');
    });
    return ponerScripts('<!DOCTYPE html>\n' + raiz.outerHTML + '\n');
  }

  /* ---------- iframe ---------- */
  // Dentro del editor el CSS va en un <style> de la página: sus url('../fonts/…') se corrigen solo para verlo aquí.
  function cssParaMarco(css) { return css.replace(/url\((['"]?)\.\.\//g, 'url($1/assets/'); }

  function montar(htmlSinScripts, editable) {
    var p = new DOMParser().parseFromString(htmlSinScripts, 'text/html');
    var head = p.head;
    var base = p.createElement('base');
    base.setAttribute('href', '/');
    base.setAttribute('data-nx-ed', '');
    head.insertBefore(base, head.firstChild);
    var estilo = p.createElement('style');
    estilo.setAttribute('data-nx-ed', 'css');
    estilo.textContent = cssParaMarco(estado.css);
    head.appendChild(estilo);
    if (editable) {
      var marca = p.createElement('link');
      marca.rel = 'stylesheet';
      marca.href = '/assets/css/editor-marco.css?v=1';
      marca.setAttribute('data-nx-ed', '');
      head.appendChild(marca);
    }
    var html = '<!DOCTYPE html>\n' + p.documentElement.outerHTML;
    if (!editable) html = ponerScripts(html);
    marco.onload = function () { if (editable) prepararEdicion(marco.contentDocument); };
    marco.srcdoc = html;
  }

  var NO_EDITABLE = { SCRIPT: 1, STYLE: 1, SVG: 1, CANVAS: 1, IFRAME: 1, NOSCRIPT: 1, BUTTON: 0 };
  function tieneTexto(el) {
    for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) return true;
    return false;
  }

  function prepararEdicion(doc) {
    doc.body.querySelectorAll('*').forEach(function (el) {
      if (NO_EDITABLE[el.tagName] || el.closest('svg')) return;
      if (tieneTexto(el) && !el.parentElement.closest('[contenteditable]')) el.setAttribute('contenteditable', 'true');
    });
    doc.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('a') || t.closest('button') || t.closest('summary')) e.preventDefault();
      if (t.tagName === 'IMG') { seleccionar(t); elegirImagen(); return; }
      seleccionar(t);
    }, true);
    doc.addEventListener('input', marcarSucio);
    doc.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.closest('h1,h2,h3,a,button,dt,dd,summary,.pill')) e.preventDefault(); });
    doc.addEventListener('submit', function (e) { e.preventDefault(); }, true);
    if (estado.sel) estado.sel = null;
    $('ed-sel').hidden = true;
  }

  /* ---------- selección y bloques ---------- */
  var BLOQUES = 'li, article, figure, details, .feature, .download-card, .ticket, .pill, .btn, .hero-copy, header.section-head, .wrap > *, section';
  var NOMBRES = { SECTION: 'Sección', ARTICLE: 'Tarjeta', LI: 'Elemento de lista', FIGURE: 'Imagen con texto', DETAILS: 'Pregunta', A: 'Enlace', IMG: 'Imagen', H1: 'Título principal', H2: 'Título', H3: 'Subtítulo', P: 'Párrafo', HEADER: 'Encabezado', ASIDE: 'Recuadro', DIV: 'Bloque', UL: 'Lista', OL: 'Lista' };
  var nombre = function (el) { return NOMBRES[el.tagName] || el.tagName.toLowerCase(); };

  function seleccionar(el, comoBloque) {
    var doc = marco.contentDocument;
    doc.querySelectorAll('.nx-ed-sel').forEach(function (x) { x.classList.remove('nx-ed-sel'); });
    estado.sel = el;
    estado.bloque = comoBloque ? el : (el.closest(BLOQUES) || el);
    estado.bloque.classList.add('nx-ed-sel');
    $('ed-sel').hidden = false;
    $('ed-sel-nombre').textContent = nombre(el) + (el.id ? ' (#' + el.id + ')' : '');
    $('ed-bloque-nombre').textContent = nombre(estado.bloque);
    var a = el.closest('a');
    $('ed-link-row').hidden = !a;
    if (a) $('ed-link').value = a.getAttribute('href') || '';
    var img = el.tagName === 'IMG' ? el : null;
    $('ed-img-row').hidden = !img;
    if (img) $('ed-img-alt').value = img.getAttribute('alt') || '';
  }

  $('ed-link').addEventListener('change', function () {
    var a = estado.sel && estado.sel.closest('a');
    var v = $('ed-link').value.trim();
    if (!a) return;
    if (v && !/^(https:\/\/|#|\/|mailto:)/i.test(v)) { aviso('El enlace debe empezar con https://, / o #'); return; }
    a.setAttribute('href', v);
    marcarSucio();
  });
  $('ed-img-alt').addEventListener('input', function () {
    if (estado.sel && estado.sel.tagName === 'IMG') { estado.sel.setAttribute('alt', $('ed-img-alt').value); marcarSucio(); }
  });

  document.querySelectorAll('[data-accion]').forEach(function (b) {
    b.addEventListener('click', function () {
      var bl = estado.bloque;
      if (!bl || !bl.parentElement) return;
      var acc = b.getAttribute('data-accion');
      if (acc === 'arriba' && bl.previousElementSibling) bl.parentElement.insertBefore(bl, bl.previousElementSibling);
      else if (acc === 'abajo' && bl.nextElementSibling) bl.parentElement.insertBefore(bl.nextElementSibling, bl);
      else if (acc === 'duplicar') { var c = bl.cloneNode(true); c.classList.remove('nx-ed-sel'); c.querySelectorAll('[id]').forEach(function (x) { x.removeAttribute('id'); }); c.removeAttribute('id'); bl.after(c); }
      else if (acc === 'ocultar') { if (bl.hasAttribute('hidden')) bl.removeAttribute('hidden'); else bl.setAttribute('hidden', ''); }
      else if (acc === 'padre') { if (bl.parentElement && bl.parentElement !== marco.contentDocument.body) seleccionar(bl.parentElement.closest(BLOQUES) || bl.parentElement, true); return; }
      else if (acc === 'borrar') { if (!window.confirm('¿Borrar «' + nombre(bl) + '»? Puedes recuperarlo descartando los cambios antes de publicar.')) return; bl.remove(); $('ed-sel').hidden = true; estado.sel = estado.bloque = null; }
      else return;
      marcarSucio();
    });
  });

  /* ---------- imágenes ---------- */
  var slug = function (s) { return String(s || 'imagen').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'imagen'; };
  function elegirImagen() { $('ed-archivo').click(); }
  $('ed-img-cambiar').addEventListener('click', elegirImagen);
  $('ed-archivo').addEventListener('change', function () {
    var f = $('ed-archivo').files[0];
    $('ed-archivo').value = '';
    var img = estado.sel;
    if (!f || !img || img.tagName !== 'IMG') return;
    if (f.size > 15 * 1024 * 1024) { aviso('La imagen pesa más de 15 MB.'); return; }
    var lector = new FileReader();
    lector.onload = function () {
      var im = new Image();
      im.onload = function () {
        var k = Math.min(1, 1600 / im.width);
        var cv = document.createElement('canvas');
        cv.width = Math.round(im.width * k);
        cv.height = Math.round(im.height * k);
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        var calidad = 0.86, url = cv.toDataURL('image/webp', calidad);
        while (url.length > 1.9e6 && calidad > 0.4) { calidad -= 0.12; url = cv.toDataURL('image/webp', calidad); }
        var esWebp = url.indexOf('data:image/webp') === 0;
        if (!esWebp) url = cv.toDataURL('image/jpeg', 0.85);
        var ruta = 'assets/images/subidas/' + slug(img.getAttribute('alt')) + '-' + Date.now().toString(36) + (esWebp ? '.webp' : '.jpg');
        estado.subidas['docs/' + ruta] = url.split(',')[1];
        img.setAttribute('src', url);
        img.setAttribute('data-nx-src', ruta);
        img.removeAttribute('srcset');
        img.setAttribute('width', cv.width);
        img.setAttribute('height', cv.height);
        marcarSucio();
        aviso('Imagen cambiada. Se sube al publicar.', true);
      };
      im.onerror = function () { aviso('No se pudo leer esa imagen.'); };
      im.src = String(lector.result);
    };
    lector.readAsDataURL(f);
  });

  /* ---------- diseño: variables de :root ---------- */
  var ETIQUETAS = { ink: 'Fondo', 'ink-2': 'Fondo de secciones', panel: 'Tarjetas', 'panel-2': 'Tarjetas destacadas', line: 'Bordes', 'line-hi': 'Bordes destacados', text: 'Texto', muted: 'Texto suave', purple: 'Color principal', 'purple-deep': 'Color principal (al pasar el mouse)', 'purple-hi': 'Enlaces', gold: 'Acento dorado', 'gold-ink': 'Texto sobre el dorado', radius: 'Redondeo de tarjetas', 'radius-sm': 'Redondeo pequeño', max: 'Ancho máximo', 'font-display': 'Letra de títulos', 'font-body': 'Letra del texto', 'header-h': 'Alto de la barra de arriba' };
  var LETRAS = [["'Oxanium', 'Segoe UI', system-ui, sans-serif", 'Oxanium (gamer)'], ["'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif", 'Inter (limpia)'], ["system-ui, 'Segoe UI', sans-serif", 'La del sistema'], ["Georgia, 'Times New Roman', serif", 'Georgia (con serifas)'], ["'Courier New', ui-monospace, monospace", 'Máquina de escribir']];
  function bloqueRoot(css) { return /:root\s*\{([\s\S]*?)\}/.exec(css); }
  function ponerVariable(nombreVar, valor) {
    var m = bloqueRoot(estado.css);
    if (!m) return;
    var re = new RegExp('(--' + nombreVar.replace(/[-]/g, '\\-') + '\\s*:\\s*)([^;]+)(;)');
    var nuevo = m[1].replace(re, function (_x, a, _b, c) { return a + valor + c; });
    estado.css = estado.css.slice(0, m.index) + ':root {' + nuevo + '}' + estado.css.slice(m.index + m[0].length);
    var st = marco.contentDocument && marco.contentDocument.querySelector('style[data-nx-ed="css"]');
    if (st) st.textContent = cssParaMarco(estado.css);
    marcarSucio();
  }
  function pintarVariables() {
    var caja = $('ed-vars');
    caja.replaceChildren();
    var m = bloqueRoot(estado.css);
    if (!m) { caja.textContent = 'No se encontró el bloque :root en el CSS.'; return; }
    var re = /--([\w-]+)\s*:\s*([^;]+);/g, x;
    while ((x = re.exec(m[1]))) {
      (function (n, v) {
        var fila = document.createElement('label');
        fila.className = 'ed-var';
        var t = document.createElement('span');
        t.textContent = ETIQUETAS[n] || '--' + n;
        fila.append(t);
        if (/^#[0-9a-f]{6}$/i.test(v)) {
          var col = document.createElement('input');
          col.type = 'color';
          col.value = v;
          col.addEventListener('input', function () { ponerVariable(n, col.value); });
          fila.append(col);
        } else if (/^font-/.test(n)) {
          var sel = document.createElement('select');
          LETRAS.concat(LETRAS.some(function (l) { return l[0] === v; }) ? [] : [[v, 'Actual']]).forEach(function (l) {
            var o = document.createElement('option');
            o.value = l[0]; o.textContent = l[1];
            if (l[0] === v) o.selected = true;
            sel.append(o);
          });
          sel.addEventListener('change', function () { ponerVariable(n, sel.value); });
          fila.append(sel);
        } else {
          var txt = document.createElement('input');
          txt.type = 'text';
          txt.value = v;
          txt.addEventListener('change', function () { if (/^[^;{}<>]{1,120}$/.test(txt.value)) ponerVariable(n, txt.value.trim()); });
          fila.append(txt);
        }
        caja.append(fila);
      })(x[1], x[2].trim());
    }
  }

  /* ---------- modos ---------- */
  function modo(m) {
    document.querySelectorAll('[data-modo]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-modo') === m)); });
    document.querySelectorAll('[data-pane]').forEach(function (p) { p.hidden = p.getAttribute('data-pane') !== m; });
    if (m === 'diseno') pintarVariables();
    if (m === 'codigo') { $('ed-html').value = serializar(); $('ed-css').value = estado.css; }
    if (m === 'historial') cargarHistorial();
  }
  document.querySelectorAll('[data-modo]').forEach(function (b) { b.addEventListener('click', function () { modo(b.getAttribute('data-modo')); }); });

  $('ed-aplicar').addEventListener('click', function () {
    var html = $('ed-html').value;
    if (!/^\s*<!doctype html>/i.test(html)) { aviso('El HTML tiene que empezar con <!DOCTYPE html>.'); return; }
    estado.css = $('ed-css').value;
    estado.vista = false;
    montar(sacarScripts(html), true);
    marcarSucio();
    aviso('Código aplicado. Revísalo con la vista previa.', true);
  });

  $('ed-vista').addEventListener('click', function () {
    if (!estado.vista) {
      var html = serializar();
      estado.vista = true;
      estado.htmlVista = html;
      montar(sacarScripts(html), false);
      $('ed-vista').textContent = 'Volver a editar';
    } else {
      estado.vista = false;
      montar(sacarScripts(estado.htmlVista), true);
      $('ed-vista').textContent = 'Vista previa';
    }
  });

  /* ---------- diálogo ---------- */
  function preguntar(titulo, texto, ok, conMensaje) {
    var d = $('ed-dialogo');
    $('ed-dialogo-titulo').textContent = titulo;
    $('ed-dialogo-texto').textContent = texto;
    $('ed-dialogo-ok').textContent = ok;
    $('ed-dialogo-campo').hidden = !conMensaje;
    $('ed-mensaje').value = '';
    return new Promise(function (res) {
      d.addEventListener('close', function f() { d.removeEventListener('close', f); res(d.returnValue === 'si' ? ($('ed-mensaje').value.trim() || true) : false); });
      d.showModal();
    });
  }

  /* ---------- publicar ---------- */
  $('ed-publicar').addEventListener('click', function () {
    if (estado.vista) $('ed-vista').click();
    var html = serializar();
    var imagenes = Object.keys(estado.subidas).filter(function (r) { return html.indexOf(r.replace(/^docs\//, '')) !== -1; })
      .map(function (r) { return { ruta: r, base64: estado.subidas[r] }; });
    preguntar('Publicar cambios', 'Se guardan en GitHub y la web se actualiza sola en 1 o 2 minutos.' + (imagenes.length ? ' Incluye ' + imagenes.length + ' imagen(es) nueva(s).' : ''), 'Publicar', true).then(function (r) {
      if (!r) return;
      $('ed-publicar').disabled = true;
      aviso('Publicando…', true);
      api('publicar', { html: html, css: estado.css !== estado.cssOriginal ? estado.css : null, imagenes: imagenes, mensaje: typeof r === 'string' ? r : '', base: estado.base })
        .then(function (res) {
          estado.base = res.sha;
          estado.cssOriginal = estado.css;
          estado.subidas = {};
          estado.sucio = false;
          aviso('Publicado. La web se actualiza en 1 o 2 minutos.');
        })
        .catch(function (e) { $('ed-publicar').disabled = false; aviso(e.message, true); });
    });
  });

  /* ---------- historial ---------- */
  function cargarHistorial() {
    var ol = $('ed-historial');
    ol.replaceChildren();
    var cargando = document.createElement('li');
    cargando.textContent = 'Cargando…';
    ol.append(cargando);
    api('historial').then(function (r) {
      ol.replaceChildren();
      r.commits.forEach(function (c, i) {
        var li = document.createElement('li');
        var t = document.createElement('strong');
        t.textContent = c.mensaje;
        var f = document.createElement('small');
        f.textContent = (c.fecha ? new Date(c.fecha).toLocaleString('es-EC') : '') + ' · ' + c.sha.slice(0, 7) + (i === 0 ? ' · la que está publicada' : '');
        li.append(t, f);
        if (i > 0) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'ed-btn';
          b.textContent = 'Volver a esta versión';
          b.addEventListener('click', function () {
            preguntar('Volver a una versión anterior', 'La página y los estilos quedan como estaban en «' + c.mensaje + '». Se publica al momento.', 'Volver a esta versión', false).then(function (ok) {
              if (!ok) return;
              aviso('Restaurando…', true);
              api('restaurar', { sha: c.sha }).then(function () { aviso('Versión restaurada. La web se actualiza en 1 o 2 minutos.'); cargar(); }).catch(function (e) { aviso(e.message, true); });
            });
          });
          li.append(b);
        }
        ol.append(li);
      });
    }).catch(function (e) { cargando.textContent = e.message; });
  }

  /* ---------- carga ---------- */
  function cargar() {
    aviso('Cargando la web…');
    api('archivos').then(function (r) {
      estado.base = r.base;
      estado.htmlOriginal = r.html;
      estado.cssOriginal = estado.css = r.css;
      estado.subidas = {};
      estado.sucio = false;
      estado.vista = false;
      $('ed-publicar').disabled = true;
      $('ed-vista').textContent = 'Vista previa';
      montar(sacarScripts(r.html), true);
      aviso('Listo para editar');
    }).catch(function (e) { aviso(e.message, true); });
  }
  window.addEventListener('beforeunload', function (e) { if (estado.sucio) { e.preventDefault(); e.returnValue = ''; } });
  cargar();
}());
