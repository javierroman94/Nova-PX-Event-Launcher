/* Ventana compacta: una columna para tener junto al juego. Jugar pasa por la ventana principal (mismo flujo de siempre). */
(function () {
  const $ = (id) => document.getElementById(id);
  let packs = [];
  let sel = null;
  let playing = false;
  const LOADERS = { fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge', quilt: 'Quilt', nova: 'Nova', optifine: 'OptiFine', vanilla: 'Vanilla' };
  const loaderName = (l) => LOADERS[String(l || '').toLowerCase()] || '';

  function paint() {
    const cur = packs.find((p) => p.id === sel) || packs[0] || null;
    sel = cur ? cur.id : null;
    $('mini-name').textContent = cur ? cur.title : 'Sin partidas';
    $('mini-meta').textContent = cur ? `Minecraft ${cur.mcVersion}${loaderName(cur.loader) ? ` · ${loaderName(cur.loader)}` : ''}` : 'Crea una en la ventana completa.';
    $('mini-ico').textContent = cur ? (cur.title.trim()[0] || '?').toUpperCase() : '';
    $('mini-play').disabled = !cur || playing;
    $('mini-play').textContent = playing ? 'Jugando…' : 'Jugar';
    $('mini-run').hidden = !playing;
    $('mini-run').textContent = playing ? 'Minecraft está abierto.' : '';
    const list = $('mini-list');
    list.replaceChildren();
    const others = packs.filter((p) => p.id !== sel).slice(0, 6);
    $('mini-others-h').hidden = !others.length;
    for (const p of others) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mini-item';
      const ic = document.createElement('span'); ic.className = 'mini-ico sm'; ic.setAttribute('aria-hidden', 'true'); ic.textContent = (p.title.trim()[0] || '?').toUpperCase();
      const t = document.createElement('span'); t.className = 'mini-item-t'; t.textContent = p.title;
      const v = document.createElement('small'); v.textContent = p.mcVersion;
      b.append(ic, t, v);
      b.addEventListener('click', () => { sel = p.id; $('mini-msg').textContent = ''; paint(); });
      list.append(b);
    }
  }

  async function load() {
    try {
      const s = await window.mini.state();
      packs = Array.isArray(s.packs) ? s.packs : [];
      playing = !!s.playing;
    } catch { packs = []; }
    paint();
  }

  $('mini-play').addEventListener('click', async () => {
    if (!sel) return;
    $('mini-play').disabled = true;
    $('mini-msg').textContent = 'Abriendo…';
    try { await window.mini.play(sel); $('mini-msg').textContent = 'La partida se está preparando.'; } catch { $('mini-msg').textContent = 'No se pudo abrir. Prueba desde la ventana completa.'; }
    setTimeout(load, 1500);
  });
  $('mini-full').addEventListener('click', () => { window.mini.full(); });
  window.mini.onUpdate(load);
  load();
}());
