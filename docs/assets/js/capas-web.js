/* Nova PX — web: dibuja la colección de capas con el mismo módulo que el launcher (capas-nova.js). */
(function () {
  'use strict';
  var rack = document.querySelector('[data-cape-rack]');
  var C = window.NovaCapes;
  if (!rack || !C || !C.textura) return;
  function group(title, capes) {
    var h = document.createElement('h3');
    h.textContent = title;
    var list = document.createElement('ul');
    list.className = 'cape-list';
    list.setAttribute('aria-label', title);
    capes.forEach(function (cape) { add(list, cape); });
    return [h, list];
  }
  function add(list, cape) {
    var tex = C.textura(cape.id, [], document);
    if (!tex) return;
    // Cara exterior de la capa (10x16 píxeles) ampliada sin suavizado.
    var cv = document.createElement('canvas');
    cv.width = 80;
    cv.height = 128;
    var ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tex, 1, 1, 10, 16, 0, 0, 80, 128);
    cv.setAttribute('aria-hidden', 'true');
    var li = document.createElement('li');
    var name = document.createElement('span');
    name.textContent = cape.name;
    li.append(cv, name);
    list.append(li);
  }
  rack.replaceChildren.apply(rack, group('Colección Nova', C.NOVA).concat(group('De temporada', C.TEMPORADA)));
}());
