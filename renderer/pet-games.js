/* Minijuegos de Pexy (los comparten el launcher y la web). Cada uno llama a onDone(puntos 0–40) al terminar; "Salir" no da nada.
   Funcionan con ratón, toque y teclado. opts = { design, acc } para dibujar a Pexy con el motor 3D si está cargado. */
(function () {
  if (typeof document === 'undefined') return;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const W = 360, H = 260;
  const difficulty = (opts) => ({ normal: 1, hard: 1.25, expert: 1.5 }[(opts && opts.difficulty)] || 1);

  function shell(title, help, hudText, withCanvas) {
    const d = document.createElement('dialog'); d.className = 'event-modal pl-modal';
    const b = el('div', 'event-modal-body'); const hud = el('p', 'pl-mood', hudText);
    const x0 = el('button', 'ghost', 'Salir'); x0.type = 'button';
    let cv = null; if (withCanvas) { cv = el('canvas', 'crop-canvas pg-canvas'); cv.width = W; cv.height = H; cv.style.width = '100%'; cv.style.maxWidth = W + 'px'; cv.style.aspectRatio = W + ' / ' + H; cv.style.height = 'auto'; cv.style.touchAction = 'none'; cv.tabIndex = 0; }
    const area = el('div'); if (cv) area.append(cv);
    b.append(el('h3', '', title), el('small', 'muted', help), hud, area, x0); d.append(b); document.body.append(d);
    let over = false; const cleanups = [];
    const end = (report, score, onDone) => { if (over) return; over = true; cleanups.forEach((f) => { try { f(); } catch {} }); try { d.close(); } catch {} d.remove(); if (report) { const points = Math.max(0, Math.min(40, Math.round(score))); onDone(points, { success: points > 0 }); } };
    return { d, hud, cv, area, x0, isOver: () => over, end, onClean: (f) => cleanups.push(f) };
  }

  // Pexy en pequeño dentro de los juegos: modelo 3D si está el motor; si no, el emoji de panda.
  function drawPexy(x, px, py, opts, act, ph, size) {
    const M = window.NovaMob3D;
    if (M && M.names.includes('px')) {
      const still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      M.draw(x, { name: 'px', design: (opts && opts.design) || 'rosa', acc: (opts && opts.acc) || '', act, dir: 1, ph, secs: ph / 3, scale: (size || 44) / 140, still }, px, py);
      return;
    }
    x.font = (size || 34) * 0.8 + 'px serif'; x.textAlign = 'center'; x.fillText('🐼', px, py);
  }

  /* ⭐ Atrapar estrellas: mueve a Pexy (ratón, dedo o flechas) para atrapar estrellas y frutas; esquiva las rocas. 20 s. */
  function stars(onDone, opts) {
    const S = shell('⭐ Atrapar estrellas', 'Mueve a Pexy con el ratón, el dedo o las flechas. Atrapa estrellas y frutas; esquiva las rocas 🪨.', '⭐ 0 · 20 s', true);
    const factor = difficulty(opts), DUR = 20000 / factor; const GOOD = ['⭐', '⭐', '🍎', '🍌', '🍇', '🍓', '🍉', '🍒'];
    const x = S.cv.getContext('2d'); let px = W / 2, score = 0, last = 0, spawn = 0, keyDir = 0; const t0 = performance.now(); const things = [];
    const move = (e) => { const r = S.cv.getBoundingClientRect(); px = Math.min(W - 22, Math.max(22, (e.clientX - r.left) * (W / r.width))); };
    S.cv.addEventListener('pointermove', move); S.cv.addEventListener('pointerdown', move);
    const kd = (e) => { if (e.code === 'ArrowLeft' || e.code === 'KeyA') { keyDir = -1; e.preventDefault(); } if (e.code === 'ArrowRight' || e.code === 'KeyD') { keyDir = 1; e.preventDefault(); } };
    const ku = (e) => { if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) keyDir = 0; };
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku); S.onClean(() => { document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); });
    S.x0.addEventListener('click', () => S.end(false)); S.d.addEventListener('cancel', (e) => { e.preventDefault(); S.end(false); });
    function frame(now) {
      if (S.isOver()) return;
      const dt = Math.min(50, now - (last || now)); last = now; const left = DUR - (now - t0);
      if (left <= 0) { S.end(true, score, onDone); return; }
      if (keyDir) px = Math.min(W - 22, Math.max(22, px + keyDir * 0.32 * dt));
      spawn -= dt; if (spawn <= 0) { spawn = (380 + Math.random() * 300) / factor; things.push({ x: 16 + Math.random() * (W - 32), y: -12, bad: Math.random() < 0.22 + (factor - 1) * 0.12, icon: GOOD[Math.floor(Math.random() * GOOD.length)], v: (0.09 + Math.random() * 0.07 + (1 - left / DUR) * 0.06) * factor }); }
      x.fillStyle = '#0c1226'; x.fillRect(0, 0, W, H);
      x.font = '22px serif'; x.textAlign = 'center';
      for (let i = things.length - 1; i >= 0; i--) {
        const t = things[i]; t.y += t.v * dt;
        x.fillText(t.bad ? '🪨' : t.icon, t.x, t.y);
        if (t.y > H - 34 && t.y < H - 6 && Math.abs(t.x - px) < 26) { score = Math.max(0, score + (t.bad ? -2 : 1)); things.splice(i, 1); }
        else if (t.y > H + 14) things.splice(i, 1);
      }
      drawPexy(x, px, H - 4, opts, keyDir ? 'run' : 'happy', now / 110, 46);
      S.hud.textContent = `⭐ ${score} · ${Math.ceil(left / 1000)} s`;
      requestAnimationFrame(frame);
    }
    S.d.showModal(); S.cv.focus(); requestAnimationFrame(frame);
  }

  /* 🎋 Bambú saltarín: salen bambús de 9 agujeros; toca los bambús y evita las bombas. 20 s. */
  function whack(onDone, opts) {
    const factor = difficulty(opts);
    const S = shell('🎋 Bambú saltarín', 'Toca los bambús 🎋 cuando salgan (o usa las teclas 1–9). ¡Cuidado con las bombas 💣!', '🎋 0 · 20 s', true);
    const x = S.cv.getContext('2d'); let score = 0, last = 0, spawn = 300 / factor; const t0 = performance.now(); const holes = []; const up = {};
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) holes.push({ x: 70 + c * 110, y: 70 + r * 75 });
    S.x0.addEventListener('click', () => S.end(false)); S.d.addEventListener('cancel', (e) => { e.preventDefault(); S.end(false); });
    const hitHole = (i) => { const m = up[i]; if (m && !m.hit) { score = Math.max(0, score + (m.bad ? -3 : 2)); m.hit = m.bad ? '💥' : '✨'; m.life = Math.min(m.life, 160); } };
    S.cv.addEventListener('pointerdown', (e) => {
      const r = S.cv.getBoundingClientRect(); const px = (e.clientX - r.left) * (W / r.width), py = (e.clientY - r.top) * (H / r.height);
      holes.forEach((h, i) => { if (Math.hypot(px - h.x, py - h.y + 6) < 30) hitHole(i); });
    });
    // Teclado: 1–9 como el teclado numérico (7 8 9 arriba, 1 2 3 abajo).
    const KEYS = { 7: 0, 8: 1, 9: 2, 4: 3, 5: 4, 6: 5, 1: 6, 2: 7, 3: 8 };
    const kd = (e) => { const n = (e.code.match(/^(?:Digit|Numpad)([1-9])$/) || [])[1]; if (n) { e.preventDefault(); hitHole(KEYS[n]); } };
    document.addEventListener('keydown', kd); S.onClean(() => document.removeEventListener('keydown', kd));
    function frame(now) {
      if (S.isOver()) return;
      const dt = Math.min(50, now - (last || now)); last = now; const left = 20000 - (now - t0);
      if (left <= 0) { S.end(true, score, onDone); return; }
      spawn -= dt;
      if (spawn <= 0) { spawn = (420 + Math.random() * 380 - (1 - left / 20000) * 150) / factor; const i = Math.floor(Math.random() * 9); if (!up[i]) up[i] = { bad: Math.random() < 0.22 + (factor - 1) * 0.12, life: (950 - (1 - left / 20000) * 250) / factor }; }
      x.fillStyle = '#10201a'; x.fillRect(0, 0, W, H); x.textAlign = 'center';
      holes.forEach((h, i) => {
        x.fillStyle = '#2a1a10'; x.beginPath(); x.ellipse(h.x, h.y + 14, 30, 11, 0, 0, 7); x.fill();
        const m = up[i]; if (m) { m.life -= dt; x.font = '34px serif'; x.fillText(m.hit || (m.bad ? '💣' : '🎋'), h.x, h.y + 6); if (m.life <= 0) delete up[i]; }
      });
      S.hud.textContent = `🎋 ${score} · ${Math.ceil(left / 1000)} s`; requestAnimationFrame(frame);
    }
    S.d.showModal(); S.cv.focus(); requestAnimationFrame(frame);
  }

  /* 🧠 Memoria: Pexy enseña una secuencia de frutas y tú la repites. Cada ronda suma puntos. */
  function memory(onDone, opts) {
    const factor = difficulty(opts), maxRounds = Math.round(10 * factor);
    const S = shell('🧠 Memoria de Pexy', 'Mira la secuencia y repítela tocando las frutas en el mismo orden.', 'Ronda 1', false);
    const ICONS = ['🍎', '🍌', '🍇', '🍓']; const grid = el('div'); grid.style.cssText = 'display:grid;grid-template-columns:repeat(2,96px);gap:10px;justify-content:center;margin:12px 0';
    const btns = ICONS.map((ic, i) => { const b = el('button', '', ic); b.type = 'button'; b.style.cssText = 'font-size:40px;height:96px;border-radius:16px;transition:transform .12s,filter .12s'; b.dataset.i = i; grid.append(b); return b; });
    S.area.append(grid);
    let seq = [], pos = 0, accepting = false, rounds = 0; const timers = [];
    const later = (f, ms) => { const t = setTimeout(f, ms); timers.push(t); };
    S.onClean(() => timers.forEach(clearTimeout));
    const flash = (i) => { const b = btns[i]; b.style.transform = 'scale(1.15)'; b.style.filter = 'brightness(1.8)'; later(() => { b.style.transform = ''; b.style.filter = ''; }, 320); };
    function round() {
      accepting = false; pos = 0; seq.push(Math.floor(Math.random() * 4)); S.hud.textContent = `Ronda ${seq.length} · mira…`;
      seq.forEach((v, k) => later(() => flash(v), 700 + k * 600));
      later(() => { accepting = true; S.hud.textContent = `Ronda ${seq.length} · ¡tu turno!`; }, 700 + seq.length * 600);
    }
    btns.forEach((b) => b.addEventListener('click', () => {
      if (!accepting || S.isOver()) return; const i = +b.dataset.i; flash(i);
      if (i !== seq[pos]) { accepting = false; S.hud.textContent = `¡Fallaste en la ronda ${seq.length}!`; later(() => S.end(true, rounds * 4, onDone), 900); return; }
      pos++;
      if (pos === seq.length) { rounds++; accepting = false; if (rounds >= maxRounds) { later(() => S.end(true, 40, onDone), 500); return; } later(round, 700); }
    }));
    S.x0.addEventListener('click', () => S.end(false)); S.d.addEventListener('cancel', (e) => { e.preventDefault(); S.end(false); });
    S.d.showModal(); later(round, 500);
  }

  /* 🏃 Corre Pexy: toca, haz clic o pulsa espacio para saltar las rocas. Sigue mientras no choques (máx. 40 s). */
  function runner(onDone, opts) {
    const S = shell('🏃 Corre, Pexy', 'Haz clic, toca o pulsa espacio para saltar las rocas 🪨. Dura hasta que choques.', '0 saltadas', true);
    const factor = difficulty(opts); const x = S.cv.getContext('2d'); const G = H - 40; let py = G, vy = 0, last = 0, spawn = 900 / factor, score = 0, speed = 0.2 * factor, dead = false; const t0 = performance.now(); const rocks = [];
    const jump = () => { if (py >= G - 1 && !dead) vy = -0.62; };
    S.cv.addEventListener('pointerdown', jump); const key = (e) => { if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); jump(); } };
    document.addEventListener('keydown', key); S.onClean(() => document.removeEventListener('keydown', key));
    S.x0.addEventListener('click', () => S.end(false)); S.d.addEventListener('cancel', (e) => { e.preventDefault(); S.end(false); });
    function frame(now) {
      if (S.isOver()) return;
      const dt = Math.min(40, now - (last || now)); last = now;
      if (!dead) {
        vy += 0.0021 * dt; py = Math.min(G, py + vy * dt); if (py >= G) vy = 0;
        speed = (0.2 + Math.min(0.2, (now - t0) / 100000)) * factor; spawn -= dt;
        if (spawn <= 0) { spawn = (750 + Math.random() * 700 - speed * 600) / factor; rocks.push({ x: W + 20 }); }
        for (let i = rocks.length - 1; i >= 0; i--) { const r = rocks[i]; r.x -= speed * dt; if (!r.p && r.x < 40) { r.p = true; score++; } if (r.x > 38 && r.x < 70 && py > G - 22) dead = true; if (r.x < -30) rocks.splice(i, 1); }
        if (now - t0 > 40000) dead = true;
        if (dead) { S.hud.textContent = `¡Choque! ${score} rocas saltadas`; setTimeout(() => S.end(true, score * 2, onDone), 900); }
      }
      x.fillStyle = '#12182e'; x.fillRect(0, 0, W, H); x.fillStyle = '#2d3a5c'; x.fillRect(0, G + 6, W, H - G);
      x.textAlign = 'center'; x.font = '28px serif'; rocks.forEach((r) => x.fillText('🪨', r.x, G + 6));
      if (dead) { x.font = '34px serif'; x.fillText('😵', 54, py + 6); } else drawPexy(x, 54, py + 10, opts, py < G - 1 ? 'jump' : 'run', now / 90, 46);
      if (!dead) S.hud.textContent = `${score} saltadas`;
      requestAnimationFrame(frame);
    }
    S.d.showModal(); requestAnimationFrame(frame);
  }


  /* Rutas estelares: une los puntos luminosos en orden para dibujar constelaciones propias. */
  function orbit(onDone, opts) {
    const S=shell('✨ Rutas estelares','Arrastra por las estrellas en orden para completar la constelación.','Estrellas 0/5',true);
    const x=S.cv.getContext('2d'), pts=[{x:48,y:54},{x:150,y:36},{x:286,y:72},{x:260,y:190},{x:94,y:205}];
    const factor=difficulty(opts);let next=0,score=0,drawing=false,rafId=0,last=0,start=0;const trail=[];
    const pos=e=>{const r=S.cv.getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};};
    const down=e=>{drawing=true;if(S.cv.setPointerCapture)S.cv.setPointerCapture(e.pointerId);move(e);};
    const move=e=>{if(!drawing||S.isOver())return;const p=pos(e);trail.push(p);if(trail.length>45)trail.shift();const target=pts[next];if(target&&Math.hypot(p.x-target.x,p.y-target.y)<27/factor){next++;score+=8;S.hud.textContent='Estrellas '+next+'/5';if(next===pts.length)S.end(true,40,onDone);}};
    const up=()=>{drawing=false;};S.cv.addEventListener('pointerdown',down);S.cv.addEventListener('pointermove',move);S.cv.addEventListener('pointerup',up);S.cv.addEventListener('pointercancel',up);
    S.onClean(()=>{cancelAnimationFrame(rafId);S.cv.removeEventListener('pointerdown',down);S.cv.removeEventListener('pointermove',move);S.cv.removeEventListener('pointerup',up);S.cv.removeEventListener('pointercancel',up);});
    S.x0.addEventListener('click',()=>S.end(false));S.d.addEventListener('cancel',e=>{e.preventDefault();S.end(false);});
    function frame(now){if(S.isOver())return;if(!start)start=now;x.fillStyle='#10162e';x.fillRect(0,0,W,H);x.strokeStyle='#8deaff';x.lineWidth=3;x.beginPath();trail.forEach((p,i)=>i?x.lineTo(p.x,p.y):x.moveTo(p.x,p.y));x.stroke();pts.forEach((p,i)=>{x.beginPath();x.fillStyle=i<next?'#8ef5c5':'#f8e7a0';x.arc(p.x,p.y,i===next?13:9,0,Math.PI*2);x.fill();x.strokeStyle='#fff';x.stroke();});drawPexy(x,180,248,opts,'happy',now/200,28);if(now-start>30000/factor){S.end(true,score,onDone);return;}rafId=requestAnimationFrame(frame);}
    S.d.showModal();rafId=requestAnimationFrame(frame);
  }

  /* Carrera celeste: cambia de carril para esquivar meteoritos y recoger cristales. */
  function skyRace(onDone, opts) {
    const S=shell('🛸 Carrera celeste','Toca un carril o usa ← → para esquivar meteoritos y recoger cristales.','0 cristales · 30 s',true);
    const factor=difficulty(opts);const x=S.cv.getContext('2d');let lane=1,score=0,last=0,spawn=0,rafId=0;const items=[],laneX=[72,180,288],t0=performance.now();
    const choose=e=>{const r=S.cv.getBoundingClientRect();lane=Math.max(0,Math.min(2,Math.floor((e.clientX-r.left)/r.width*3)));};
    const key=e=>{if(e.code==='ArrowLeft'||e.code==='KeyA'){lane=Math.max(0,lane-1);e.preventDefault();}if(e.code==='ArrowRight'||e.code==='KeyD'){lane=Math.min(2,lane+1);e.preventDefault();}};
    S.cv.addEventListener('pointerdown',choose);document.addEventListener('keydown',key);S.onClean(()=>{cancelAnimationFrame(rafId);document.removeEventListener('keydown',key);S.cv.removeEventListener('pointerdown',choose);});
    S.x0.addEventListener('click',()=>S.end(false));S.d.addEventListener('cancel',e=>{e.preventDefault();S.end(false);});
    function frame(now){if(S.isOver())return;const dt=Math.min(45,now-(last||now));last=now;spawn-=dt;if(spawn<=0){spawn=(650+Math.random()*450)/factor;items.push({lane:Math.floor(Math.random()*3),y:-20,bad:Math.random()<.48+(factor-1)*.08});}x.fillStyle='#10152b';x.fillRect(0,0,W,H);x.strokeStyle='#39456d';x.setLineDash([8,8]);[126,234].forEach(v=>{x.beginPath();x.moveTo(v,0);x.lineTo(v,H);x.stroke();});x.setLineDash([]);for(let i=items.length-1;i>=0;i--){const a=items[i];a.y+=dt*.19*factor;x.font='27px serif';x.textAlign='center';x.fillText(a.bad?'☄️':'💎',laneX[a.lane],a.y);if(a.y>H-54&&a.y<H-20&&a.lane===lane){if(a.bad){S.hud.textContent='¡Meteorito! '+score+' cristales';S.end(true,score,onDone);return;}score+=2;items.splice(i,1);}else if(a.y>H+20)items.splice(i,1);}drawPexy(x,laneX[lane],H-3,opts,'run',now/100,38);const left=30000/factor-(now-t0);S.hud.textContent='💎 '+score+' · '+Math.ceil(left/1000)+' s';if(left<=0){S.end(true,score,onDone);return;}rafId=requestAnimationFrame(frame);}
    S.d.showModal();rafId=requestAnimationFrame(frame);
  }

  /* Tiro de órbita: suelta la pelota cuando el indicador cruza la zona de precisión. */
  function dunk(onDone, opts) {
    const factor=difficulty(opts);
    const S=shell('🏀 Tiro de órbita','Pulsa o toca cuando el indicador esté dentro de la zona brillante. Tienes cinco tiros.','Tiro 1/5',true);
    const x=S.cv.getContext('2d');let power=0,dir=1,shot=0,score=0,rafId=0,last=0,waiting=false,timer=0;
    const shoot=()=>{if(waiting||S.isOver())return;waiting=true;const tolerance=9/factor,good=power>=52.5-tolerance&&power<=52.5+tolerance;score+=good?8:power>=52.5-20/factor&&power<=52.5+20/factor?4:0;shot++;S.hud.textContent=good?'¡Canasta perfecta! 🥳': '¡Buen intento!';timer=setTimeout(()=>{if(S.isOver())return;if(shot>=5){S.end(true,score,onDone);return;}waiting=false;S.hud.textContent='Tiro '+(shot+1)+'/5 · apunta a la zona brillante';},650);};
    S.cv.addEventListener('pointerdown',shoot);const key=e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();shoot();}};document.addEventListener('keydown',key);S.onClean(()=>{cancelAnimationFrame(rafId);clearTimeout(timer);document.removeEventListener('keydown',key);S.cv.removeEventListener('pointerdown',shoot);});
    S.x0.addEventListener('click',()=>S.end(false));S.d.addEventListener('cancel',e=>{e.preventDefault();S.end(false);});
    function frame(now){if(S.isOver())return;const dt=Math.min(50,now-(last||now));last=now;if(!waiting)power+=dir*dt*.075;if(power>100){power=100;dir=-1;}if(power<0){power=0;dir=1;}x.fillStyle='#18203b';x.fillRect(0,0,W,H);x.font='65px serif';x.textAlign='center';x.fillText('🧺',180,105);x.fillStyle='#303b62';x.fillRect(42,174,276,22);x.fillStyle='#4adeb0';x.fillRect(42+276*(.525-.09/factor),174,276*(.18/factor),22);x.fillStyle='#f5d36b';x.fillRect(42,174,276*power/100,22);x.fillStyle='#fff';x.font='15px sans-serif';x.fillText('POTENCIA',180,155);x.font='25px serif';x.fillText('🏀',42+276*power/100,215);if(!waiting)rafId=requestAnimationFrame(frame);}
    S.d.showModal();rafId=requestAnimationFrame(frame);
  }


  /* Conecta gemas: encuentra las parejas iguales en el tablero antes de que termine el tiempo. */
  function connect(onDone, opts) {
    const factor=difficulty(opts);
    const S=shell('🔮 Conecta gemas','Encuentra las cuatro parejas. Toca dos fichas para descubrir si coinciden.','Parejas 0/4 · 45 s',false);
    const icons=['🌙','⭐','🍀','💎','🌙','⭐','🍀','💎'];for(let i=icons.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[icons[i],icons[j]]=[icons[j],icons[i]];}
    const grid=el('div');grid.style.cssText='display:grid;grid-template-columns:repeat(4,minmax(52px,72px));gap:9px;justify-content:center;margin:16px auto;max-width:330px';
    const cards=icons.map((ic,i)=>{const b=el('button','','✦');b.type='button';b.style.cssText='height:66px;border-radius:13px;font-size:27px;background:#252b4a;color:#fff;border:1px solid #69739b;cursor:pointer';b.dataset.i=i;grid.append(b);return b;});S.area.append(grid);
    let first=-1,lock=false,pairs=0,score=0,remaining=45000/factor,rafId=0,last=0,flipTimer=0;const revealed=new Set();
    const cleanup=()=>{cancelAnimationFrame(rafId);clearTimeout(flipTimer);};S.onClean(cleanup);
    cards.forEach((b,i)=>b.addEventListener('click',()=>{if(lock||revealed.has(i)||S.isOver())return;b.textContent=icons[i];b.style.background='#6652a0';if(first<0){first=i;return;}if(icons[first]===icons[i]){revealed.add(first);revealed.add(i);pairs++;score+=10;first=-1;S.hud.textContent='Parejas '+pairs+'/4 · '+Math.ceil(remaining/1000)+' s';if(pairs===4)S.end(true,Math.min(40,score),onDone);}else{lock=true;const a=first;first=-1;flipTimer=setTimeout(()=>{if(S.isOver())return;[a,i].forEach(n=>{cards[n].textContent='✦';cards[n].style.background='#252b4a';});lock=false;},650);}}));
    S.x0.addEventListener('click',()=>S.end(false));S.d.addEventListener('cancel',e=>{e.preventDefault();S.end(false);});
    function frame(now){if(S.isOver())return;const dt=last?Math.min(60,now-last):0;last=now;remaining-=dt;S.hud.textContent='Parejas '+pairs+'/4 · '+Math.ceil(remaining/1000)+' s';if(remaining<=0){S.end(true,score,onDone);return;}rafId=requestAnimationFrame(frame);}
    S.d.showModal();rafId=requestAnimationFrame(frame);
  }

  window.NovaPetGames = {
    list: [
      { id: 'stars', label: '⭐ Atrapar estrellas', unit: 'puntos', run: stars },
      { id: 'whack', label: '🎋 Bambú saltarín', unit: 'puntos', run: whack },
      { id: 'memory', label: '🧠 Memoria de Pexy', unit: 'puntos', run: memory },
      { id: 'runner', label: '🏃 Corre, Pexy', unit: 'puntos', run: runner },
      { id: 'orbit', label: '✨ Rutas estelares', unit: 'puntos', run: orbit },
      { id: 'skyrace', label: '🛸 Carrera celeste', unit: 'puntos', run: skyRace },
      { id: 'dunk', label: '🏀 Tiro de órbita', unit: 'puntos', run: dunk },
      { id: 'connect', label: '🔮 Conecta gemas', unit: 'puntos', run: connect }
    ]
  };
}());
