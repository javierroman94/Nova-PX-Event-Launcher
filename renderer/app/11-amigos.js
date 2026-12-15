/* Sección Amigos: estados, lista agrupada, solicitudes, invitaciones a jugar, party, bloquear y silenciar.
   Los avisos llegan en tiempo real desde el proceso principal (friends:event) y la lista se vuelve a pedir. */

const fr = { data: null, busy: null, again: false, timer: 0 };
const ST_ORDER = { playing: 0, online: 1, away: 2, dnd: 2, offline: 3 };
const ST_TEXT = { online: 'Disponible', away: 'Ausente', dnd: 'No molestar', invisible: 'Invisible' };

// Una sola petición a la vez; si llegan avisos mientras tanto, se repite al terminar.
function friendsRefresh() {
  if (fr.busy) { fr.again = true; return fr.busy; }
  fr.busy = (async () => {
    try {
      const r = await window.api.friendsList();
      fr.data = r && typeof r === 'object' && !Array.isArray(r) ? r : null;
    } catch { /* sin conexión: queda lo anterior */ }
    paintAllFriends();
  })().finally(() => {
    fr.busy = null;
    if (fr.again) { fr.again = false; friendsRefresh(); }
  });
  return fr.busy;
}
window.friendsRefresh = friendsRefresh;
window.friendsData = () => fr.data;
window.frInvite = (f) => inviteFriend(f);
const refreshSoon = () => { clearTimeout(fr.timer); fr.timer = setTimeout(friendsRefresh, 350); };

function paintAllFriends() {
  const r = fr.data;
  if (window.paintHomeFriends && r) window.paintHomeFriends(r);
  paintBadge();
  if ($('page-friends').classList.contains('active')) paintFriendsPage();
}
function paintBadge() {
  const r = fr.data;
  const b = $('fr-badge');
  const n = r && r.loggedIn ? (r.incoming || []).length + (r.invites || []).length + (r.partyInvites || []).length + (r.friends || []).reduce((a, f) => a + (f.unread || 0), 0) : 0;
  b.hidden = !n;
  b.textContent = n > 9 ? '9+' : String(n);
}
const isMuted = (nick) => ((fr.data && fr.data.muted) || []).some((n) => n.toLowerCase() === String(nick).toLowerCase());
const statusOf = (f) => (f.playing ? 'playing' : f.online ? f.status || 'online' : 'offline');

/* ---------- menú pequeño (⋯) ---------- */
let openMenuEl = null;
function closeMenu() { if (openMenuEl) { openMenuEl.remove(); openMenuEl = null; } }
function popMenu(anchor, items) {
  closeMenu();
  const m = el('div', 'fr-menu');
  m.setAttribute('role', 'menu');
  items.filter(Boolean).forEach(([label, fn, danger]) => {
    const b = el('button', danger ? 'danger' : '', label);
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    b.addEventListener('click', () => { closeMenu(); fn(); });
    m.append(b);
  });
  document.body.append(m);
  const r = anchor.getBoundingClientRect();
  m.style.top = `${Math.min(window.innerHeight - m.offsetHeight - 8, r.bottom + 4)}px`;
  m.style.left = `${Math.max(8, Math.min(window.innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth))}px`;
  openMenuEl = m;
  setTimeout(() => m.querySelector('button')?.focus(), 0);
}
document.addEventListener('click', (e) => { if (openMenuEl && !openMenuEl.contains(e.target) && !e.target.closest('.fr-more-btn')) closeMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

/* ---------- elegir a qué jugar (evento o un perfil) ---------- */
async function pickGame(title) {
  let packs = [];
  try { packs = (await window.api.modpackInstalled()).filter((p) => !p.protected && p.provider !== 'event'); } catch {}
  return new Promise((resolve) => {
    const m = openModal('fr-pick', title);
    m.body.append(el('strong', 'ask-text-title', title), el('p', 'muted', 'Si eliges un perfil, tu amigo lo recibe con un código y se le instala solo (solo lo que está en Modrinth).'));
    const list = el('div', 'fr-pick-list');
    const opt = (label, sub, value) => {
      const b = el('button', 'fr-pick-opt');
      b.type = 'button';
      b.append(el('strong', '', label), el('span', 'muted', sub));
      b.addEventListener('click', () => { done = true; resolve(value); m.close(); });
      list.append(b);
    };
    let done = false;
    opt('⭐ Evento de Nova PX', 'El evento que está publicado ahora', { kind: 'event' });
    packs.slice(0, 30).forEach((p) => opt(`${p.emoji ? p.emoji + ' ' : '📦 '}${p.title}`, `Minecraft ${p.mcVersion} · ${(p.loader && p.loader.type) || 'vanilla'}`, { kind: 'pack', id: p.id, title: p.title }));
    m.body.append(list);
    m.dlg.addEventListener('close', () => { if (!done) resolve(null); });
    m.open();
  });
}

// Entrar a lo que te invitaron (o a lo que eligió el líder de tu party).
async function joinGame(inv) {
  try {
    if (inv.k === 'event') { goTo('event'); setTimeout(() => $('play-btn').click(), 300); return true; }
    toast(`Preparando «${inv.t}»…`, 'info');
    const r = await window.api.friendsJoin(inv);
    if (r && r.packId) { await playPack(r.packId, r.joinHost ? { joinHost: r.joinHost } : {}); return true; }
  } catch (e) { toast(cleanError(e), 'error'); }
  return false;
}
// El líder también entra a lo que eligió.
async function playChoice(what) {
  if (what.kind === 'event') { goTo('event'); setTimeout(() => $('play-btn').click(), 300); } else playPack(what.id);
}

/* ---------- acciones sobre un amigo ---------- */
async function inviteFriend(f) {
  const what = await pickGame(`Invitar a ${f.nick} a jugar`);
  if (!what) return;
  try { await window.api.friendsInvite(f.nick, what); toast(`Invitación enviada a ${f.nick}`, 'success'); } catch (e) { toast(cleanError(e), 'error'); }
}
async function blockFriend(nick) {
  if (!(await askConfirm(`¿Bloquear a ${nick}? Dejará de ser tu amigo, se borrará la conversación y no podrá enviarte solicitudes ni mensajes.`, 'Bloquear', 'Cancelar'))) return;
  try { await window.api.friendsBlock(nick); toast(`${nick} quedó bloqueado`); friendsRefresh(); } catch (e) { toast(cleanError(e), 'error'); }
}
async function removeFriend(nick) {
  if (!(await askConfirm(`¿Quitar a ${nick} de tus amigos? También se borrará la conversación.`, 'Quitar', 'Cancelar'))) return;
  try { await window.api.friendsRemove(nick); friendsRefresh(); } catch (e) { toast(cleanError(e), 'error'); }
}
async function muteFriend(nick, on) {
  try { await window.api.friendsMute(nick, on); toast(on ? `No recibirás avisos de ${nick}` : `Vuelves a recibir avisos de ${nick}`); friendsRefresh(); } catch (e) { toast(cleanError(e), 'error'); }
}
async function partyInvite(nick) {
  try {
    const p = fr.data && fr.data.party;
    if (!p) await window.api.friendsParty('create');
    await window.api.friendsParty('invite', nick);
    toast(`Invitaste a ${nick} a tu party`, 'success');
    friendsRefresh();
  } catch (e) { toast(cleanError(e), 'error'); }
}

/* ---------- página ---------- */
function verifiedBadge() { const b = el('span', 'fr-verified', '✓'); b.title = 'Nick verificado con su cuenta premium'; return b; }

function paintMe(r) {
  const box = $('fr-me');
  box.replaceChildren();
  const me = r.me || {};
  const top = el('div', 'fr-me-top');
  top.append(head3d({ nick: me.nick || (currentUser && currentUser.name) || '' }, 40));
  const who = el('div', 'fr-me-who');
  const name = el('strong', 'pii', me.nick || '');
  if (me.verified) name.append(verifiedBadge());
  who.append(name);
  if (me.verified) who.append(el('span', 'muted fr-small', 'Nick verificado con tu cuenta premium'));
  else if (me.premium) {
    const v = el('button', 'ghost fr-verify', 'Verificar mi nick');
    v.type = 'button';
    v.title = 'Confirma con Mojang que el nick es tuyo, así nadie más puede usarlo en amigos';
    v.addEventListener('click', async () => { v.disabled = true; const r = await window.api.friendsVerify().catch(() => null); const ok = r === true || !!(r && r.ok); toast(ok ? 'Nick verificado' : (r && r.reason) || 'No se pudo verificar el nick. Inténtalo de nuevo.', ok ? 'success' : 'error'); friendsRefresh(); });
    who.append(v);
  } else who.append(el('span', 'muted fr-small', 'Cuenta no premium: el nick no se puede verificar'));
  top.append(who);
  const sel = el('select', 'fr-status');
  sel.setAttribute('aria-label', 'Tu estado');
  Object.entries(ST_TEXT).forEach(([k, v]) => { const o = el('option', '', v); o.value = k; sel.append(o); });
  sel.value = me.status || 'online';
  const msg = el('input', 'fr-smsg');
  msg.type = 'text';
  msg.maxLength = 60;
  msg.placeholder = 'Estado (ej. «Buscando equipo»)';
  msg.value = me.smsg || '';
  msg.setAttribute('aria-label', 'Mensaje de estado');
  const save = async () => { try { await window.api.friendsStatus(sel.value, msg.value); toast('Estado actualizado'); friendsRefresh(); } catch (e) { toast(cleanError(e), 'error'); } };
  sel.addEventListener('change', save);
  msg.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
  msg.addEventListener('blur', () => { if (msg.value !== (me.smsg || '')) save(); });
  const row = el('div', 'fr-me-status');
  row.append(el('span', `live-dot st-${sel.value}`), sel);
  const link = el('button', 'fr-small fr-link-btn', me.linked ? `🔗 Vincular otro PC · ${me.linked} vinculado${me.linked === 1 ? '' : 's'}` : '🔗 Vincular otro PC');
  link.type = 'button';
  link.title = 'Usa tu mismo nick en otro PC o laptop';
  link.addEventListener('click', () => openLinkDialog(Number(me.linked) || 0));
  box.append(top, row, msg);
  // Solo si este PC ya usa el nick (si otro lo tiene, aquí se escribe el código, no se pide).
  if (r.reachable !== false) box.append(link);
  if (window.NovaBadges) box.append(window.NovaBadges.badgeShelf(me.badges, 'Tus insignias'));
}

function inboxCard(icon, text, actions) {
  const c = el('div', 'fr-inbox-item');
  c.append(el('span', 'fr-inbox-ico', icon), el('span', 'fr-inbox-text', text));
  const a = el('div', 'fr-inbox-actions');
  actions.forEach(([label, fn, primary]) => { const b = el('button', primary ? 'primary' : 'ghost', label); b.type = 'button'; b.addEventListener('click', async () => { b.disabled = true; await fn(); }); a.append(b); });
  c.append(a);
  return c;
}
function paintInbox(r) {
  const box = $('fr-inbox');
  box.replaceChildren();
  (r.invites || []).forEach((inv) => {
    const what = inv.k === 'event' ? `el evento «${inv.t}»` : `«${inv.t}»`;
    box.append(inboxCard(inv.party ? '🎉' : '🎮', `${inv.from} ${inv.party ? '(tu party)' : ''} te invita a jugar ${what}`, [
      ['Unirme', async () => { await window.api.friendsDismiss(inv.id).catch(() => {}); await joinGame(inv); friendsRefresh(); }, true],
      ['Ignorar', async () => { await window.api.friendsDismiss(inv.id).catch(() => {}); friendsRefresh(); }]
    ]));
  });
  (r.partyInvites || []).forEach((pi) => {
    box.append(inboxCard('👥', `${pi.from} te invitó a su party`, [
      ['Unirme', async () => { try { await window.api.friendsParty('join', pi.id); toast('Entraste a la party', 'success'); } catch (e) { toast(cleanError(e), 'error'); } friendsRefresh(); }, true],
      ['Ignorar', async () => { await window.api.friendsDismiss(pi.id).catch(() => {}); friendsRefresh(); }]
    ]));
  });
  (r.incoming || []).forEach((n) => {
    box.append(inboxCard('🤝', `${n} quiere ser tu amigo`, [
      ['Aceptar', async () => { try { await window.api.friendsAccept(n); toast(`¡Ahora eres amigo de ${n}!`, 'success'); } catch (e) { toast(cleanError(e), 'error'); } friendsRefresh(); }, true],
      ['Rechazar', async () => { try { await window.api.friendsRemove(n); } catch {} friendsRefresh(); }],
      ['Bloquear', async () => { await blockFriend(n); }]
    ]));
  });
  (r.outgoing || []).forEach((n) => {
    box.append(inboxCard('📨', `Solicitud enviada a ${n}`, [['Cancelar', async () => { try { await window.api.friendsRemove(n); } catch {} friendsRefresh(); }]]));
  });
}

function paintParty(r) {
  const box = $('fr-party');
  box.replaceChildren();
  const p = r.party;
  const head = el('div', 'fr-box-head');
  head.append(el('strong', '', '👥 Party'));
  box.append(head);
  if (!p) {
    box.append(el('p', 'muted fr-small', 'Arma un grupo de hasta 8 amigos y entren juntos al evento o a un perfil.'));
    const b = el('button', 'primary', 'Crear party');
    b.type = 'button';
    b.addEventListener('click', async () => { try { await window.api.friendsParty('create'); friendsRefresh(); } catch (e) { toast(cleanError(e), 'error'); } });
    box.append(b);
    return;
  }
  const me = (r.me && r.me.nick) || '';
  const leader = p.leader.toLowerCase() === me.toLowerCase();
  const ul = el('ul', 'fr-party-list');
  p.members.forEach((m) => {
    const li = el('li');
    li.append(el('span', `live-dot${m.online ? '' : ' off'}`), head3d({ nick: m.nick }, 22), el('span', 'pii', m.nick));
    if (m.nick.toLowerCase() === p.leader.toLowerCase()) li.append(el('span', 'fr-crown', '👑'));
    if (m.playing) li.append(el('span', 'muted fr-small', 'jugando'));
    if (leader && m.nick.toLowerCase() !== me.toLowerCase()) {
      const k = el('button', 'ghost fr-kick', '✕');
      k.type = 'button';
      k.setAttribute('aria-label', `Sacar a ${m.nick} de la party`);
      k.addEventListener('click', async () => { try { await window.api.friendsParty('kick', m.nick); friendsRefresh(); } catch (e) { toast(cleanError(e), 'error'); } });
      li.append(k);
    }
    ul.append(li);
  });
  (p.invited || []).forEach((n) => { const li = el('li', 'pending'); li.append(el('span', 'live-dot off'), el('span', 'pii', n), el('span', 'muted fr-small', 'invitado')); ul.append(li); });
  box.append(ul);
  const acts = el('div', 'mp-actions fr-party-actions');
  if (leader) {
    const free = (r.friends || []).filter((f) => !p.members.some((m) => m.nick.toLowerCase() === f.nick.toLowerCase()) && !(p.invited || []).some((n) => n.toLowerCase() === f.nick.toLowerCase()));
    if (free.length && p.members.length + (p.invited || []).length < 8) {
      const sel = el('select', 'fr-party-sel');
      sel.setAttribute('aria-label', 'Invitar a la party');
      sel.append(el('option', '', 'Invitar a…'));
      sel.firstChild.value = '';
      free.forEach((f) => { const o = el('option', '', `${f.nick}${f.online ? '' : ' (desconectado)'}`); o.value = f.nick; sel.append(o); });
      sel.addEventListener('change', () => { if (sel.value) partyInvite(sel.value); });
      acts.append(sel);
    }
    const go = el('button', 'primary', '▶ Jugar juntos');
    go.type = 'button';
    go.disabled = p.members.length < 2;
    go.title = p.members.length < 2 ? 'Invita al menos a un amigo' : 'Avisa a todos y entra';
    go.addEventListener('click', async () => {
      const what = await pickGame('¿A qué juegan?');
      if (!what) return;
      try { await window.api.friendsParty('start', what); toast('Avisé a tu party', 'success'); playChoice(what); } catch (e) { toast(cleanError(e), 'error'); }
    });
    acts.append(go);
  }
  const leave = el('button', 'ghost', 'Salir');
  leave.type = 'button';
  leave.addEventListener('click', async () => { try { await window.api.friendsParty('leave'); friendsRefresh(); } catch (e) { toast(cleanError(e), 'error'); } });
  acts.append(leave);
  box.append(acts);
}

function friendRow(f, r) {
  const st = statusOf(f);
  const row = el('div', `fr-row st-${st}`);
  const face = el('span', 'fr-face');
  face.append(head3d({ nick: f.nick }, 30), el('span', `fr-dot st-${st}`));
  const info = el('div', 'fr-info');
  const name = el('strong', 'pii', f.nick);
  if (f.verified) name.append(verifiedBadge());
  if (isMuted(f.nick)) { const m = el('span', 'fr-muted', '🔕'); m.title = 'Silenciado'; name.append(m); }
  const bc = window.NovaBadges && window.NovaBadges.badgeCount(f.badges);
  if (bc) name.append(bc);
  info.append(name, el('span', 'muted fr-line', friendLine(f)));
  info.tabIndex = 0;
  info.setAttribute('role', 'button');
  info.title = `Ver el perfil de ${f.nick}`;
  info.addEventListener('click', () => window.openFriendCard && window.openFriendCard(f));
  info.addEventListener('keydown', (e) => { if (e.key === 'Enter') window.openFriendCard && window.openFriendCard(f); });
  const acts = el('div', 'fr-acts');
  const chat = el('button', 'ghost', 'Chatear');
  chat.type = 'button';
  if (f.unread) chat.append(el('span', 'friend-badge', String(Math.min(f.unread, 9))));
  chat.addEventListener('click', () => openChat(f));
  const inv = el('button', 'ghost', 'Invitar');
  inv.type = 'button';
  inv.title = 'Invitar a jugar';
  inv.addEventListener('click', () => inviteFriend(f));
  const more = el('button', 'ghost fr-more-btn', '⋯');
  more.type = 'button';
  more.setAttribute('aria-label', `Más opciones para ${f.nick}`);
  const leaderOrFree = !r.party || (r.me && r.party.leader.toLowerCase() === String(r.me.nick).toLowerCase());
  more.addEventListener('click', () => popMenu(more, [
    ['Ver perfil', () => window.openFriendCard && window.openFriendCard(f)],
    leaderOrFree && !(r.party && r.party.members.some((m) => m.nick.toLowerCase() === f.nick.toLowerCase())) ? ['Invitar a mi party', () => partyInvite(f.nick)] : null,
    isMuted(f.nick) ? ['Activar avisos', () => muteFriend(f.nick, false)] : ['Silenciar avisos', () => muteFriend(f.nick, true)],
    ['Quitar amigo', () => removeFriend(f.nick), true],
    ['Bloquear', () => blockFriend(f.nick), true]
  ]));
  acts.append(chat, inv, more);
  row.append(face, info, acts);
  return row;
}

function paintList(r) {
  const host = $('fr-list');
  host.replaceChildren();
  const q = $('fr-search').value.trim().toLowerCase();
  const list = (r.friends || []).filter((f) => !q || f.nick.toLowerCase().includes(q));
  $('fr-count').textContent = r.friends && r.friends.length ? `${r.friends.filter((f) => f.online).length} de ${r.friends.length} en línea` : '';
  if (!(r.friends || []).length) {
    const box = el('div', 'empty-state');
    box.append(el('div', 'empty-ico', '🤝'), el('strong', 'empty-title', 'Todavía no tienes amigos aquí'), el('p', 'muted', 'Escribe el nick de un amigo a la izquierda. Cuando acepte, podrán chatear, invitarse a jugar y armar una party.'));
    host.append(box);
    return;
  }
  // Arriba, los chats a mano: quien te escribió y quien está conectado (cabezas grandes, como accesos rápidos).
  if (!q) {
    const quick = (r.friends || []).filter((f) => f.unread || f.online).sort((a, b) => (b.unread || 0) - (a.unread || 0) || Number(!!b.playing) - Number(!!a.playing)).slice(0, 7);
    if (quick.length) {
      const strip = el('div', 'fr-recent');
      quick.forEach((f) => {
        const b = el('button', 'fr-recent-item');
        b.type = 'button';
        b.title = `Chatear con ${f.nick}`;
        const face = el('span', 'fr-recent-face');
        face.append(head3d({ nick: f.nick }, 40));
        if (f.unread) face.append(el('span', 'fr-recent-badge', String(Math.min(f.unread, 9))));
        b.append(face, el('span', 'fr-recent-name pii', f.nick));
        b.addEventListener('click', () => openChat(f));
        strip.append(b);
      });
      host.append(strip);
    }
  }
  const groups = [['playing', 'Jugando'], ['online', 'En línea'], ['away', 'Ausentes y ocupados'], ['offline', 'Sin conexión']];
  groups.forEach(([key, label]) => {
    const items = list.filter((f) => { const s = statusOf(f); return key === 'away' ? s === 'away' || s === 'dnd' : s === key; }).sort((a, b) => (b.unread || 0) - (a.unread || 0) || a.nick.localeCompare(b.nick));
    if (!items.length) return;
    const h = el('h3', `fr-group fr-group-${key}`);
    h.append(el('span', '', label), el('span', 'fr-group-n', String(items.length)), el('span', 'fr-group-line'));
    host.append(h);
    items.forEach((f) => host.append(friendRow(f, r)));
  });
  if (!list.length) host.append(el('p', 'muted', 'Ningún amigo coincide con la búsqueda.'));
}

function paintBlocked(r) {
  const box = $('fr-blocked-box');
  const list = r.blocked || [];
  box.hidden = !list.length;
  $('fr-blocked-sum').textContent = `Bloqueados (${list.length})`;
  const host = $('fr-blocked');
  host.replaceChildren();
  list.forEach((n) => {
    const row = el('div', 'fr-blocked-row');
    const b = el('button', 'ghost', 'Desbloquear');
    b.type = 'button';
    b.addEventListener('click', async () => { try { await window.api.friendsUnblock(n); friendsRefresh(); } catch (e) { toast(cleanError(e), 'error'); } });
    row.append(el('span', 'pii', n), b);
    host.append(row);
  });
}

function paintFriendsPage() {
  const r = fr.data;
  const note = $('fr-note');
  if (!r || !r.enabled) { note.textContent = 'La función de amigos no está disponible en este launcher.'; return; }
  const on = r.loggedIn;
  ['fr-me', 'fr-add', 'fr-inbox', 'fr-party'].forEach((id) => { $(id).hidden = !on; });
  if (!on) { note.textContent = 'Inicia sesión para usar amigos.'; $('fr-list').replaceChildren(); return; }
  note.textContent = !r.reachable ? r.error || 'No se pudo conectar ahora. Reintentando…' : !r.sharing ? 'Tienes desactivado «compartir uso» en Ajustes: tus amigos te verán desconectado.' : '';
  $('fr-link').hidden = !(r.reachable === false && r.errorCode === 'auth');
  paintMe(r);
  paintInbox(r);
  paintParty(r);
  paintGroups(r);
  paintList(r);
  paintBlocked(r);
}
window.friendsShow = () => { paintFriendsPage(); friendsRefresh(); };

/* ---------- chats de grupo ---------- */
function paintGroups(r) {
  const box = $('fr-groups');
  box.hidden = !r.loggedIn;
  box.replaceChildren();
  const head = el('div', 'fr-groups-head');
  const nuevo = el('button', 'fr-small', '＋ Nuevo grupo');
  nuevo.type = 'button';
  nuevo.addEventListener('click', () => newGroupDialog(r));
  head.append(el('h3', '', '💬 Grupos'), nuevo);
  box.append(head);
  const list = Array.isArray(r.groups) ? r.groups : [];
  if (!list.length) { box.append(el('p', 'muted fr-small', 'Crea un grupo para hablar con varios amigos a la vez, por ejemplo tu equipo del evento.')); return; }
  list.forEach((gr) => {
    const row = el('button', 'fr-group-row');
    row.type = 'button';
    const txt = el('span', 'fr-group-txt');
    txt.append(el('b', '', gr.name), el('small', 'muted', gr.last ? `${gr.last.from}: ${gr.last.text}` : `${gr.members.length} personas`));
    row.append(el('span', 'chat-group-face', '👥'), txt);
    if (gr.unread) row.append(el('span', 'nav-badge', String(gr.unread)));
    row.addEventListener('click', () => window.openGroupChat(gr));
    box.append(row);
  });
}
function newGroupDialog(r) {
  const friends = (r.friends || []).map((f) => f.nick);
  if (!friends.length) { toast('Primero agrega amigos para crear un grupo.', 'info'); return; }
  const m = openModal('fr-group-new', 'Nuevo grupo');
  const name = el('input');
  name.maxLength = 40;
  name.placeholder = 'Nombre del grupo (por ejemplo, Equipo rojo)';
  const picks = el('div', 'fs-items');
  const checks = friends.map((n) => { const lab = el('label', 'check'); const cb = el('input'); cb.type = 'checkbox'; cb.value = n; lab.append(cb, document.createTextNode(` ${n}`)); picks.append(lab); return cb; });
  const ok = el('button', 'primary', 'Crear grupo');
  ok.type = 'button';
  ok.addEventListener('click', async () => {
    const members = checks.filter((c) => c.checked).map((c) => c.value);
    if (!name.value.trim()) { name.focus(); return; }
    if (!members.length) { toast('Elige al menos un amigo.', 'info'); return; }
    ok.disabled = true;
    try {
      const res = await window.api.groupAction('create', { name: name.value.trim(), members });
      m.dlg.close();
      await friendsRefresh();
      window.openGroupChat({ id: res.id, name: name.value.trim(), members: [currentUser && currentUser.name, ...members].filter(Boolean) });
    } catch (e) { toast(cleanError(e), 'error'); ok.disabled = false; }
  });
  m.body.append(el('h3', '', 'Nuevo grupo'), name, el('p', 'muted fr-small', 'Elige con quién (hasta 15 amigos):'), picks, ok);
  m.open();
  setTimeout(() => name.focus(), 50);
}
// Menú del grupo abierto: ver miembros, sumar a un amigo, renombrar, echar o salir.
$('chat-group-menu').addEventListener('click', () => {
  const id = window.chatGroupId && window.chatGroupId();
  const gr = id && (fr.data && fr.data.groups || []).find((x) => x.id === id);
  if (!gr) return;
  const me = (currentUser && currentUser.name) || '';
  const owner = gr.owner && gr.owner.toLowerCase() === me.toLowerCase();
  const m = openModal('fr-group-menu', gr.name);
  m.body.append(el('h3', '', gr.name));
  const ul = el('div', 'fs-items');
  gr.members.forEach((n) => {
    const row = el('div', 'fr-group-member');
    row.append(head3d({ nick: n }, 24), el('span', '', n + (gr.owner === n ? ' · creó el grupo' : '')));
    if (owner && n.toLowerCase() !== me.toLowerCase()) {
      const k = el('button', 'ghost fr-small', 'Sacar');
      k.type = 'button';
      k.addEventListener('click', async () => { try { await window.api.groupAction('kick', { id, to: n }); row.remove(); friendsRefresh(); } catch (e) { toast(cleanError(e), 'error'); } });
      row.append(k);
    }
    ul.append(row);
  });
  m.body.append(ul);
  const add = el('select');
  const others = (fr.data.friends || []).map((f) => f.nick).filter((n) => !gr.members.some((x) => x.toLowerCase() === n.toLowerCase()));
  add.append(el('option', '', 'Sumar a un amigo…'), ...others.map((n) => { const o = el('option', '', n); o.value = n; return o; }));
  add.addEventListener('change', async () => { if (!add.value || add.selectedIndex === 0) return; try { await window.api.groupAction('add', { id, to: add.value }); toast(`${add.value} se sumó al grupo.`, 'success'); m.dlg.close(); friendsRefresh(); } catch (e) { toast(cleanError(e), 'error'); } });
  if (others.length) m.body.append(add);
  const row = el('div', 'btn-row');
  if (owner) {
    const rn = el('button', '', 'Cambiar nombre');
    rn.type = 'button';
    rn.addEventListener('click', async () => {
      const nn = (await askText({ title: 'Nuevo nombre del grupo', placeholder: gr.name, okLabel: 'Guardar' })) || '';
      if (!nn.trim()) return;
      try { await window.api.groupAction('rename', { id, name: nn.trim() }); m.dlg.close(); friendsRefresh(); } catch (e) { toast(cleanError(e), 'error'); }
    });
    row.append(rn);
  }
  const lv = el('button', 'danger', 'Salir del grupo');
  lv.type = 'button';
  lv.addEventListener('click', async () => {
    if (!(await askConfirm(`¿Salir de «${gr.name}»?`, 'Salir', 'Cancelar'))) return;
    try { await window.api.groupAction('leave', { id }); m.dlg.close(); $('chat-modal').close(); friendsRefresh(); } catch (e) { toast(cleanError(e), 'error'); }
  });
  row.append(lv);
  m.body.append(row);
  m.open();
});
// Vincular otro PC al mismo nick (código de 8 letras, 10 minutos, un solo uso).
$('fr-link').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('fr-link').querySelector('button');
  btn.disabled = true;
  try {
    await window.api.friendsLinkClaim($('fr-link-code').value);
    $('fr-link-code').value = '';
    toast('¡Listo! Este PC ya usa tu nick.', 'success');
    setTimeout(friendsRefresh, 800);
  } catch (err) { toast(cleanError(err), 'error'); }
  btn.disabled = false;
});
async function openLinkDialog(linked) {
  const m = openModal('fr-link-dlg', 'Vincular otro PC');
  m.body.append(el('h3', '', 'Vincular otro PC'), el('p', 'muted', 'Usa tu mismo nick en otro PC o laptop: abre el launcher allí, entra a Amigos y escribe este código. Vale 10 minutos y una sola vez.'));
  const code = el('p', 'fr-link-code', 'Creando código…');
  m.body.append(code);
  const row = el('div', 'btn-row');
  if (linked) {
    const un = el('button', 'danger', `Quitar los ${linked} PC vinculados`);
    un.type = 'button';
    un.addEventListener('click', async () => {
      if (!(await askConfirm('¿Quitar los demás PC? Tendrán que vincularse de nuevo con un código.', 'Quitar', 'Cancelar'))) return;
      try { const r = await window.api.friendsUnlinkAll(); toast(`Listo: ${r.removed} PC quitado${r.removed === 1 ? '' : 's'}.`, 'success'); m.dlg.close(); friendsRefresh(); } catch (err) { toast(cleanError(err), 'error'); }
    });
    row.append(un);
  }
  m.body.append(row);
  m.open();
  try {
    const r = await window.api.friendsLinkCode();
    code.textContent = `${r.code.slice(0, 4)}-${r.code.slice(4)}`;
  } catch (err) { code.textContent = cleanError(err); }
}

$('fr-search').addEventListener('input', () => fr.data && paintList(fr.data));
$('fr-add').addEventListener('submit', async (e) => {
  e.preventDefault();
  const n = $('fr-add-input').value.trim();
  if (!n) return;
  try {
    const st = await window.api.friendsAdd(n);
    $('fr-add-input').value = '';
    toast(st === 'accepted' ? `¡Ahora eres amigo de ${n}!` : `Solicitud enviada a ${n}`, 'success');
    friendsRefresh();
  } catch (err) { $('fr-note').textContent = cleanError(err); }
});

/* ---------- avisos en tiempo real ---------- */
window.api.onFriendsEvent((evt) => {
  if (!evt || typeof evt !== 'object') return;
  if (window.chatOnEvent && window.chatOnEvent(evt) && evt.t === 'typing') return;
  if (evt.t === 'typing') return;
  const from = evt.from || '';
  const quiet = from && isMuted(from);
  const chatting = window.chatWithNick && window.chatWithNick() && from && window.chatWithNick().toLowerCase() === from.toLowerCase();
  // Los avisos de amigos van en tarjeta (con botón para actuar); si no está, queda el aviso simple.
  const say = (title, text, label, run) => (window.pexyToast ? window.pexyToast({ nick: from, title, text, label, run }) : toast(`${title} ${text}`, 'info'));
  const toFriends = () => goTo('friends');
  // Sonido de aviso (Ajustes → Notificaciones). «No molestar» y los amigos silenciados no suenan.
  const dnd = fr.data && fr.data.me && fr.data.me.status === 'dnd';
  const ding = (kind) => { if (!dnd && window.NovaSound && window.NovaSound.alert) window.NovaSound.alert(kind); };
  if ((evt.t === 'msg' && !quiet && !chatting) || (evt.t === 'gmsg' && !quiet && !(window.chatGroupId && window.chatGroupId() === evt.id))) ding('message');
  if (evt.t === 'presence' && evt.on && evt.nick && !isMuted(evt.nick)) ding('online');
  if (evt.t === 'msg' && !quiet && !chatting) say(from, 'te escribió', 'Responder', () => { goTo('friends'); const f = (fr.data && fr.data.friends || []).find((x) => x.nick === from) || { nick: from }; openChat(f); });
  if (evt.t === 'gmsg' && !quiet && !(window.chatGroupId && window.chatGroupId() === evt.id)) {
    const gr = (fr.data && fr.data.groups || []).find((x) => x.id === evt.id);
    say(from, `escribió en ${gr ? gr.name : 'un grupo'}`, 'Abrir', () => { goTo('friends'); if (gr) window.openGroupChat(gr); });
  }
  if (evt.t === 'req') say(from, 'quiere ser tu amigo', 'Ver', toFriends);
  if (evt.t === 'accepted') say(from, 'aceptó tu solicitud', 'Chatear', toFriends);
  if (evt.t === 'invite' && !quiet) say(from, evt.party ? 'avisa que tu party va a jugar' : 'te invita a jugar', 'Ver', toFriends);
  if (evt.t === 'party_inv' && !quiet) say(from, 'te invitó a su party', 'Ver', toFriends);
  refreshSoon();
});
window.api.onFriendsOpen((o) => {
  goTo('friends');
  if (o && o.group) { const gr = (fr.data && fr.data.groups || []).find((x) => x.id === o.group); if (gr) window.openGroupChat(gr); }
  if (o && o.chat) {
    const f = (fr.data && fr.data.friends || []).find((x) => x.nick.toLowerCase() === String(o.chat).toLowerCase()) || { nick: o.chat };
    openChat(f);
  }
});

friendsRefresh();
setInterval(() => { if (!document.hidden) friendsRefresh(); }, 60 * 1000);
