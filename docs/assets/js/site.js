/* Nova PX — web oficial: menú móvil y enlaces de descarga de la última versión publicada en GitHub. */
(function () {
  'use strict';
  document.documentElement.classList.add('js');

  var toggle = document.querySelector('[data-menu-toggle]');
  var nav = document.querySelector('[data-nav]');
  function setMenu(open) {
    if (!toggle || !nav) return;
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('open', open);
  }
  if (toggle && nav) {
    toggle.addEventListener('click', function () { setMenu(toggle.getAttribute('aria-expanded') !== 'true'); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { setMenu(false); toggle.focus(); }
    });
  }

  // Solo se aceptan descargas de las publicaciones de este repositorio.
  var REPO = 'javierroman94/Nova-PX-Event-Launcher';
  var ASSET_URL = /^https:\/\/github\.com\/javierroman94\/Nova-PX-Event-Launcher\/releases\/download\/v\d+\.\d+\.\d+\/[\w.-]+$/;
  var RELEASE_URL = /^https:\/\/github\.com\/javierroman94\/Nova-PX-Event-Launcher\/releases\/tag\/v\d+\.\d+\.\d+$/;
  var status = document.querySelector('[data-release-status]');

  function fallback() {
    var v = document.querySelector('[data-version]');
    var ver = v ? v.textContent.trim() : '';
    if (status) status.textContent = 'No pudimos comprobar si hay una versión más nueva; los botones bajan la ' + (ver || 'última publicada') + ' y luego se actualiza sola ·';
  }

  // Botón principal según tu sistema (en Mac se ofrece el de Apple; el de Intel está al lado).
  var ua = String(navigator.userAgent || '');
  var plat = String((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '');
  var os = /Android|iPhone|iPad/i.test(ua) ? 'windows' : /Mac/i.test(plat + ua) ? 'mac-arm64' : /Linux/i.test(plat + ua) ? 'linux' : 'windows';
  var OS_LABEL = { windows: 'Descargar para Windows', 'mac-arm64': 'Descargar para Mac', linux: 'Descargar para Linux' };
  function syncAuto() {
    var src = document.querySelector('[data-download="' + os + '"]');
    document.querySelectorAll('[data-download="auto"]').forEach(function (el) {
      if (src) el.href = src.href;
      var label = el.querySelector('[data-auto-label]');
      if (label) label.textContent = OS_LABEL[os];
    });
  }
  syncAuto();

  // Recorrido por pestañas (con flechas del teclado, como pide el patrón de pestañas).
  var tour = document.querySelector('[data-tour]');
  if (tour) {
    var tabs = Array.prototype.slice.call(tour.querySelectorAll('[role="tab"]'));
    var select = function (tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        var panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.hidden = !on;
      });
      if (focus) tab.focus();
    };
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(t); });
      t.addEventListener('keydown', function (e) {
        var n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
        if (n === null) return;
        e.preventDefault();
        select(tabs[(n + tabs.length) % tabs.length], true);
      });
    });
    if (tabs[0]) select(tabs[0]);
  }
  if (!window.fetch) return;

  var ctrl = window.AbortController ? new AbortController() : null;
  var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 8000);
  fetch('https://api.github.com/repos/' + REPO + '/releases/latest', {
    headers: { Accept: 'application/vnd.github+json' },
    signal: ctrl ? ctrl.signal : undefined
  }).then(function (r) {
    if (!r.ok) throw new Error('GitHub respondió ' + r.status);
    return r.json();
  }).then(function (data) {
    clearTimeout(timer);
    var tag = String((data && data.tag_name) || '');
    if (!/^v\d+\.\d+\.\d+$/.test(tag) || data.draft || data.prerelease) throw new Error('Publicación inesperada');
    var version = tag.slice(1);
    var assets = Array.isArray(data.assets) ? data.assets : [];
    function find(re) {
      for (var i = 0; i < assets.length; i++) {
        var a = assets[i];
        if (a && re.test(String(a.name)) && ASSET_URL.test(String(a.browser_download_url))) return a;
      }
      return null;
    }
    var exe = find(/^Nova-PX-Event-Launcher-Setup-\d+\.\d+\.\d+\.exe$/);
    var appImage = find(/^Nova-PX-Event-Launcher-\d+\.\d+\.\d+\.AppImage$/);
    var mb = function (a) { return Math.round(a.size / 1048576) + ' MB'; };

    document.querySelectorAll('[data-version]').forEach(function (el) { el.textContent = version; });
    function setAsset(key, asset, text) {
      if (!asset) return;
      document.querySelectorAll('[data-download="' + key + '"]').forEach(function (el) { el.href = asset.browser_download_url; });
      var f = document.querySelector('[data-file="' + key + '"]');
      if (f) f.textContent = text(mb(asset));
    }
    setAsset('windows', exe, function (m) { return 'Instalador directo (' + m + '). Se actualiza solo.'; });
    setAsset('linux', appImage, function (m) { return 'Archivo portable (' + m + ').'; });
    ['arm64', 'x64'].forEach(function (arch) {
      var dmg = find(new RegExp('^Nova-PX-Event-Launcher-\\d+\\.\\d+\\.\\d+-mac-' + arch + '\\.dmg$'));
      setAsset('mac-' + arch, dmg, function (m) { return 'Instalador .dmg (' + m + ').'; });
    });
    syncAuto();
    var rel = document.querySelector('[data-release]');
    if (rel && RELEASE_URL.test(String(data.html_url))) rel.href = data.html_url;
  }).catch(function () {
    clearTimeout(timer);
    fallback();
  });
}());
