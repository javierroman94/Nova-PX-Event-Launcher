/* Interfaz del launcher — Ajustes → Notificaciones → Sonidos de aviso (se carga en este orden desde index.html).
   Elige un tono para cada aviso, lo prueba y permite usar un audio propio (se recortan los primeros 10 s). */
(function alertSoundsSettings() {
  const S = window.NovaSound && window.NovaSound.alerts;
  const anchor = $('done-sound') && $('done-sound').closest('label');
  if (!S || !anchor) return;
  const LABELS = { download: 'Descarga terminada', message: 'Mensaje de un amigo', online: 'Un amigo se conecta' };
  const CHOICE_LABELS = { campana: 'Campana', cristal: 'Cristal', burbuja: 'Burbuja', arpa: 'Arpa', pop: 'Pop', retro: 'Retro', propio: 'Mi sonido…', silencio: 'Sin sonido' };
  const box = el('div', 'field alert-sounds');
  box.append(el('label', '', 'Sonidos de aviso'));

  S.kinds.forEach((kind) => {
    const row = el('div', 'row-setting alert-row');
    const text = el('div', 'rs-text');
    const name = el('b', '', LABELS[kind]);
    const info = el('small', 'muted', '');
    text.append(name, info);
    const select = document.createElement('select');
    select.setAttribute('aria-label', LABELS[kind]);
    S.choices.forEach((c) => { const o = document.createElement('option'); o.value = c; o.textContent = CHOICE_LABELS[c]; select.append(o); });
    const test = el('button', '', 'Probar');
    test.type = 'button';
    const pick = el('button', '', 'Elegir audio…');
    pick.type = 'button';
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'audio/*';
    file.hidden = true;

    const refresh = async () => {
      select.value = S.prefs()[kind];
      const own = select.value === 'propio';
      pick.hidden = !own;
      test.disabled = select.value === 'silencio';
      if (!own) { info.textContent = ''; return; }
      const c = await S.clipInfo(kind);
      info.textContent = c ? `${c.name} · ${Math.round(c.secs)} s` : 'Elige un audio: se usan sus primeros 10 segundos.';
    };
    select.addEventListener('change', () => {
      S.set(kind, select.value);
      refresh();
      if (select.value === 'propio') S.clipInfo(kind).then((c) => { if (!c) file.click(); });
      else window.NovaSound.alert(kind, { test: true });
    });
    test.addEventListener('click', () => window.NovaSound.alert(kind, { test: true }));
    pick.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      pick.disabled = true;
      info.textContent = 'Preparando el audio…';
      try {
        const r = await S.saveClip(kind, f);
        toast(`Listo: «${r.name}» suena en «${LABELS[kind]}».`, 'success');
        window.NovaSound.alert(kind, { test: true, choice: 'propio' });
      } catch (e) {
        toast(cleanError(e), 'error');
      } finally {
        pick.disabled = false;
        refresh();
      }
    });
    row.append(text, select, test, pick, file);
    box.append(row);
    refresh();
  });
  box.append(el('small', 'muted', 'Los tonos se crean en el launcher. Tu audio se guarda solo en este equipo. «Silenciar los sonidos del launcher mientras juego» también los calla.'));
  anchor.after(box);
}());
