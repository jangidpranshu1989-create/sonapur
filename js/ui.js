import { G } from './state.js';
import { MAPI, POI, FOOD, gpsRoute, areaAt, DISTRICT_NAME } from './city.js';
import { WEAPONS } from './actors.js';
import { Input } from './input.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
const pad = (n) => String(n).padStart(2, '0');
export const PORTRAIT = { arjun: './assets/p_arjun.jpg', maa: './assets/p_maa.jpg', riya: './assets/p_riya.jpg', kabir: './assets/p_kabir.jpg', meera: './assets/p_meera.jpg', daggun: './assets/p_daggun.jpg', vikram: './assets/p_vikram.jpg' };
export const CNAME = { arjun: 'Arjun Rathore', maa: 'Savitri Rathore (Maa)', riya: 'Riya Rathore', kabir: 'Kabir "Spanner" Khan', meera: 'Meera Iyer', daggun: 'Daggun Bhau', vikram: 'Inspector Vikram Rane', goon: 'Daggun ka Aadmi', radio: 'Radio Sonapur', phone: 'Phone' };

export const UI = {
  init() {
    this.mm = $('minimap'); this.mmc = this.mm.getContext('2d');
    this.big = $('bigmap'); this.bigc = this.big.getContext('2d');
    this.el = { hp: $('bar-hp'), ar: $('bar-ar'), st: $('bar-st'), hu: $('bar-hu'), fps: $('fps'), clock: $('clock'), money: $('money'), wanted: $('wanted'), wn: $('weapon-name'), wa: $('weapon-ammo'), obj: $('objective'), timer: $('timer'), boss: $('bossbar'), bossName: $('boss-name'), bossFill: $('boss-fill'), toasts: $('toasts'), banner: $('banner'), area: $('area'), prompt: $('prompt'), reticle: $('reticle') };
    $('minimap-wrap').addEventListener('click', () => this.openMap());
    $('btn-pause').addEventListener('click', () => this.pause(true));
    $('btn-resume').addEventListener('click', () => this.pause(false));
    $('btn-pmap').addEventListener('click', () => { this.pause(false); this.openMap(); });
    $('btn-pphone').addEventListener('click', () => { this.pause(false); this.openPhone(); });
    for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => this.closeOverlay(b.dataset.close));
    for (const b of document.querySelectorAll('.phone-tabs button')) b.addEventListener('click', () => { this.tab = b.dataset.tab; this.renderPhone(); G.audio?.ui(); });
    this.big.addEventListener('click', (e) => {
      const r = this.big.getBoundingClientRect(); const v = this.bigView;
      const x = v.x0 + (e.clientX - r.left) / r.width * v.w, z = v.z0 + (e.clientY - r.top) / r.height * v.h;
      if (G.waypoint && Math.hypot(G.waypoint.x - x, G.waypoint.z - z) < 30) G.waypoint = null; else G.waypoint = { x, z };
      this.drawBig(); G.audio?.ui();
    });
    $('dialogue').addEventListener('pointerdown', (e) => { e.preventDefault(); G.dlgAdvance = true; });
    this.tab = 'rishte';
    this.lastArea = '';
    this.fpsT = 0; this.frames = 0;
  },
  setMapImage(cv) { this.mapImg = cv; },
  // ---------------------------------------------------------- overlays
  openMap() { if (G.mode !== 'play') return; this.overlay = 'mapview'; $('mapview').classList.remove('hidden'); G.paused = true; requestAnimationFrame(() => this.drawBig()); },
  openPhone() { if (G.mode !== 'play') return; this.overlay = 'phone'; $('phone').classList.remove('hidden'); G.paused = true; this.renderPhone(); },
  openShop(title, items) { this.overlay = 'shop'; $('shop-title').textContent = title; this.shopItems = items; $('shop').classList.remove('hidden'); G.paused = true; this.renderShop(); },
  closeOverlay(id) { $(id).classList.add('hidden'); this.overlay = null; G.paused = false; G.audio?.ui(); Input.endFrame(); },
  pause(on) { if (on && G.mode !== 'play') return; $('pause').classList.toggle('hidden', !on); G.paused = on; if (!on) this.overlay = null; else this.overlay = 'pause'; },
  anyOverlay() { return !!this.overlay; },
  renderShop() {
    const body = $('shop-body'); body.innerHTML = '';
    for (const it of this.shopItems) {
      const row = document.createElement('div'); row.className = 'shop-row';
      const can = it.can ? it.can() : true; const owned = it.owned && it.owned();
      row.innerHTML = `<div><b>${it.name}</b><small>${it.desc || ''}</small></div><button class="mini-btn" ${(!can || owned) ? 'disabled' : ''}>${owned ? 'Le liya' : fmt(it.price)}</button>`;
      row.querySelector('button').addEventListener('click', () => {
        if (G.money < it.price) { this.toast('Paise kam hain', 'warn'); G.audio?.ui('fail'); return; }
        G.game.spend(it.price); it.buy(); G.audio?.coin(); this.renderShop();
      });
      body.appendChild(row);
    }
    const m = document.createElement('div'); m.className = 'shop-money'; m.textContent = 'Jeb mein: ' + fmt(G.money); body.appendChild(m);
  },
  renderPhone() {
    for (const b of document.querySelectorAll('.phone-tabs button')) b.classList.toggle('on', b.dataset.tab === this.tab);
    const body = $('phone-body'); const T = this.tab; let h = '';
    const bondLabel = (v) => v >= 90 ? 'Jaan se pyaara' : v >= 70 ? 'Bahut kareeb' : v >= 50 ? 'Theek-thaak' : v >= 30 ? 'Naraaz' : v > 0 ? 'Doori' : 'Ajnabi';
    if (T === 'rishte') {
      const ppl = [['maa', 'Maa', 'Ghar ki jaan. Raat ka khaana saath khao, unka dil khush rahega.'], ['riya', 'Riya (behen)', 'College jaati hai. Subah use college chhod do.'], ['kabir', 'Kabir (dost)', 'Bachpan ka yaar. Garage pe gaadi theek karta hai, race lagata hai.'], ['meera', 'Meera (reporter)', G.flags.metMeera ? 'Sonapur Times ki reporter. Sea Face pe shaam ko milti hai.' : 'Abhi mile nahi.']];
      for (const [k, n, d] of ppl) {
        const v = G.bonds[k];
        h += `<div class="card"><img src="${PORTRAIT[k]}" alt="" /><div class="cinfo"><b>${n}</b><small>${d}</small><div class="cb"><i style="width:${v}%"></i></div><small class="lvl">${bondLabel(v)} · ${Math.round(v)}/100</small></div></div>`;
      }
      h += `<div class="log"><b>Parivaar ki Diary</b>${(G.diary || []).slice(-6).reverse().map(t => `<p>${t}</p>`).join('') || '<p>Abhi kuch nahi likha.</p>'}</div>`;
    } else if (T === 'kahani') {
      const list = G.missions.story;
      list.forEach((m, i) => {
        const st = m.done ? 'Poora' : (i === G.missions.storyIdx ? (m.locked && m.locked() ? m.locked() : 'Agla') : 'Band');
        h += `<div class="card mission ${m.done ? 'done' : ''}"><div class="mnum">${i + 1}</div><div class="cinfo"><b>${m.title}</b><small>${m.blurb}</small><small class="lvl">${st}</small></div>${(!m.done && i === G.missions.storyIdx && !(m.locked && m.locked())) ? `<button class="mini-btn" data-gps="${m.id}">GPS</button>` : ''}</div>`;
      });
    } else if (T === 'jobs') {
      for (const j of G.missions.side) {
        const lock = j.locked ? j.locked() : null;
        h += `<div class="card"><div class="mnum">₹</div><div class="cinfo"><b>${j.title}</b><small>${j.blurb}</small><small class="lvl">${lock || (j.count ? 'Kiya: ' + j.count + ' baar' : 'Taiyaar')}</small></div>${!lock ? `<button class="mini-btn" data-job="${j.id}">${j.startHere ? 'Shuru' : 'GPS'}</button>` : ''}</div>`;
      }
    } else if (T === 'stats') {
      const S = G.stats, K = G.skills;
      h += `<div class="card"><img src="${PORTRAIT.arjun}" alt="" /><div class="cinfo"><b>Arjun Rathore</b><small>Umar 27 · Sonapur ka beta · Din ${G.day}</small><small class="lvl">Izzat (Respect): ${Math.round(G.respect)} · ${G.respect >= 80 ? 'Sheher ka Raja' : G.respect >= 50 ? 'Naam chal raha hai' : G.respect >= 20 ? 'Gali ka sher' : 'Naya chehra'}</small></div></div>`;
      for (const [k, n] of [['driving', 'Driving'], ['shooting', 'Nishana'], ['stamina', 'Stamina'], ['strength', 'Taakat']]) h += `<div class="skill"><span>${n}</span><span>${Math.round(K[k])}</span><div class="cb"><i style="width:${K[k]}%"></i></div></div>`;
      h += `<div class="stat-grid">${[['Missions', S.missions], ['Dushman dhere', S.kills], ['Gaadiyan churayi', S.carsStolen], ['Drive (km)', (S.distDriven / 1000).toFixed(1)], ['Paidal (km)', (S.distWalked / 1000).toFixed(1)], ['Nishana %', S.shots ? Math.round(S.hits / S.shots * 100) : 0], ['Pakde gaye', S.busted], ['Khallas', S.wasted], ['Kamaaya', fmt(S.earned)], ['Kharcha', fmt(S.spent)]].map(([a, b]) => `<div class="stat"><small>${a}</small><b>${b}</b></div>`).join('')}</div>`;
    } else if (T === 'settings') {
      const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-set="${k}" data-v="${v}" class="${String(G.settings[k] ?? G[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
      h += `<div class="set-row"><span>Graphics</span>${seg('quality', [['low', 'Low'], ['medium', 'Med'], ['high', 'High']])}</div>`;
      h += `<div class="set-row"><span>Music</span>${seg('music', [[true, 'On'], [false, 'Off']])}</div>`;
      h += `<div class="set-row"><span>Awaaz (SFX)</span>${seg('sfx', [[true, 'On'], [false, 'Off']])}</div>`;
      h += `<div class="set-row"><span>FPS dikhao</span>${seg('fps', [[true, 'On'], [false, 'Off']])}</div>`;
      h += `<div class="set-row"><span>Camera speed</span>${seg('sens', [[0.6, 'Slow'], [1, 'Normal'], [1.5, 'Fast']])}</div>`;
      h += `<div class="set-row"><span>Ghar ki taraf GPS</span><button class="mini-btn" data-gpshome="1">Lagao</button></div>`;
      h += `<div class="set-row"><span>Gaadi phas gayi?</span><button class="mini-btn" data-unstick="1">Seedha karo</button></div>`;
    }
    body.innerHTML = h;
    body.querySelectorAll('[data-gps]').forEach(b => b.addEventListener('click', () => { const m = G.missions.story.find(x => x.id === b.dataset.gps); G.waypoint = { x: m.at.x, z: m.at.z }; this.toast('GPS laga diya: ' + m.title, 'ok'); this.closeOverlay('phone'); }));
    body.querySelectorAll('[data-job]').forEach(b => b.addEventListener('click', () => { const j = G.missions.side.find(x => x.id === b.dataset.job); this.closeOverlay('phone'); if (j.startHere) G.missions.start(j); else { G.waypoint = { x: j.at.x, z: j.at.z }; this.toast('GPS: ' + j.title, 'ok'); } }));
    body.querySelectorAll('[data-set]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.set; let v = b.dataset.v; v = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v;
      if (k === 'quality') G.game.setQuality(v); else G.settings[k] = v;
      G.audio?.applySettings(); this.renderPhone();
    }));
    body.querySelector('[data-gpshome]')?.addEventListener('click', () => { G.waypoint = { x: POI.home.x, z: POI.home.z }; this.closeOverlay('phone'); });
    body.querySelector('[data-unstick]')?.addEventListener('click', () => { G.game.unstick(); this.closeOverlay('phone'); });
  },
  // ---------------------------------------------------------- dialogue
  showDialogue(who, text) {
    const d = $('dialogue'); d.classList.remove('hidden');
    const img = $('dlg-img'); if (PORTRAIT[who]) { img.src = PORTRAIT[who]; img.classList.remove('hidden'); } else img.classList.add('hidden');
    $('dlg-name').textContent = CNAME[who] || who; $('dlg-text').textContent = text;
    d.dataset.who = who;
  },
  hideDialogue() { $('dialogue').classList.add('hidden'); },
  cine(on) { document.body.classList.toggle('cine', on); $('letterbox').classList.toggle('hidden', !on); },
  // ---------------------------------------------------------- messaging
  toast(t, kind = '') {
    const e = document.createElement('div'); e.className = 'toast ' + kind; e.textContent = t; this.el.toasts.appendChild(e);
    setTimeout(() => e.classList.add('out'), 3200); setTimeout(() => e.remove(), 3800);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
  },
  banner(k, t, s, fail = false, dur = 3.2) {
    const b = this.el.banner; $('banner-k').textContent = k; $('banner-t').textContent = t; $('banner-s').textContent = s || '';
    b.classList.toggle('fail', fail); b.classList.remove('hidden'); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(this.bT); this.bT = setTimeout(() => b.classList.add('hidden'), dur * 1000);
  },
  objective(t) { if (!t) { this.el.obj.classList.add('hidden'); return; } this.el.obj.textContent = t; this.el.obj.classList.remove('hidden'); },
  timer(sec) { if (sec == null) { this.el.timer.classList.add('hidden'); return; } this.el.timer.classList.remove('hidden'); this.el.timer.textContent = `${Math.floor(sec / 60)}:${pad(Math.max(0, Math.floor(sec % 60)))}`; this.el.timer.classList.toggle('low', sec < 10); },
  boss(name, frac) { if (name == null) { this.el.boss.classList.add('hidden'); return; } this.el.boss.classList.remove('hidden'); this.el.bossName.textContent = name; this.el.bossFill.style.width = Math.max(0, frac * 100) + '%'; },
  hurt() { document.body.classList.remove('hurt'); void document.body.offsetWidth; document.body.classList.add('hurt'); },
  hitmark(head) { const r = this.el.reticle; r.classList.remove('hit'); void r.offsetWidth; r.classList.add('hit'); r.classList.toggle('head', !!head); },
  prompt(text) { const p = this.el.prompt; if (!text) { if (!p.classList.contains('hidden')) p.classList.add('hidden'); return; } if (p.textContent !== text) p.textContent = text; p.classList.remove('hidden'); },
  // ---------------------------------------------------------- per-frame HUD
  update(dt) {
    const P = G.player; if (!P) return;
    const e = this.el;
    e.hp.style.width = Math.max(0, P.hp / P.maxHp * 100) + '%';
    e.ar.style.width = Math.max(0, P.armor) + '%'; e.ar.parentElement.style.opacity = P.armor > 0 ? 1 : 0.35;
    e.st.style.width = Math.max(0, G.stamina / (100 + G.skills.stamina) * 100) + '%';
    e.hu.style.width = Math.max(0, G.hunger) + '%';
    const hh = Math.floor(G.clock / 60) % 24, mm = Math.floor(G.clock % 60);
    const ct = `Din ${G.day} · ${pad(hh)}:${pad(mm)}`; if (e.clock.textContent !== ct) e.clock.textContent = ct;
    const mt = fmt(G.money); if (e.money.textContent !== mt) e.money.textContent = mt;
    const wt = '★'.repeat(G.wanted) + '☆'.repeat(5 - G.wanted);
    if (e.wanted.textContent !== wt) e.wanted.textContent = wt;
    e.wanted.classList.toggle('active', G.wanted > 0); e.wanted.classList.toggle('flash', G.searching);
    const W = WEAPONS[P.weapon]; if (e.wn.textContent !== W.name) e.wn.textContent = W.name;
    const at = W.melee ? '' : String(G.ammo[P.weapon]); if (e.wa.textContent !== at) e.wa.textContent = at;
    e.reticle.classList.toggle('hidden', !(P.weapon !== 'fists' && G.mode === 'play'));
    // fps
    this.frames++; this.fpsT += dt;
    if (this.fpsT > 0.5) { e.fps.textContent = Math.round(this.frames / this.fpsT) + ' FPS'; this.frames = 0; this.fpsT = 0; }
    e.fps.style.display = G.settings.fps ? '' : 'none';
    // area name
    const ar = areaAt(P.pos.x, P.pos.z);
    if (ar !== this.lastArea) { this.lastArea = ar; e.area.textContent = DISTRICT_NAME[ar] || ''; e.area.classList.remove('hidden'); e.area.classList.remove('show'); void e.area.offsetWidth; e.area.classList.add('show'); clearTimeout(this.aT); this.aT = setTimeout(() => e.area.classList.add('hidden'), 2600); }
    this.mmT = (this.mmT || 0) - dt; if (this.mmT <= 0) { this.mmT = G.quality === 'low' ? 0.08 : 0.04; this.drawMini(); }
    if (this.overlay === 'mapview') { this.bigT = (this.bigT || 0) - dt; if (this.bigT < 0) { this.bigT = 0.5; this.drawBig(); } }
  },
  blips() {
    const out = [];
    for (const k of ['home', 'hospital', 'police', 'gunshop', 'garage']) { const p = POI[k]; out.push({ x: p.x, z: p.z, c: p.color, s: 4, icon: { home: 'H', hospital: '+', police: 'P', gunshop: 'G', garage: 'K' }[k] }); }
    for (const f of FOOD) out.push({ x: f.x, z: f.z, c: '#c9ff5c', s: 2.5 });
    for (const b of G.missions.blips()) out.push(b);
    return out;
  },
  route() {
    const P = G.player; const tgt = G.missions.target() || G.waypoint;
    if (!tgt) { this.rt = null; return null; }
    const pp = P.vehicle ? P.vehicle.pos : P.pos;
    if (!this.rt || this.rt.tx !== tgt.x || this.rt.tz !== tgt.z || Math.hypot(this.rt.px - pp.x, this.rt.pz - pp.z) > 40) {
      this.rt = { tx: tgt.x, tz: tgt.z, px: pp.x, pz: pp.z, pts: gpsRoute(pp.x, pp.z, tgt.x, tgt.z), color: G.missions.target() ? '#ffb02e' : '#c77dff' };
    }
    if (G.waypoint && !G.missions.target() && Math.hypot(G.waypoint.x - pp.x, G.waypoint.z - pp.z) < 20) { G.waypoint = null; this.toast('Waypoint pahunch gaye', 'ok'); }
    return this.rt;
  },
  drawMini() {
    const c = this.mmc, W = this.mm.width, P = G.player; const pp = P.vehicle ? P.vehicle.pos : P.pos;
    const zoom = P.vehicle ? 0.5 + Math.min(0.25, Math.abs(P.vehicle.speed) / 120) : 0.85; // px per metre (canvas) – scaled from map
    const sc = zoom / MAPI.s;
    c.save(); c.fillStyle = '#1d4e7a'; c.fillRect(0, 0, W, W);
    c.translate(W / 2, W / 2); c.rotate(G.camYaw + Math.PI); c.scale(sc, sc);
    // world -> map px: (x - x0)*s ; we rotate so camera forward is up
    // our map has +x right, +z down. Camera forward (sin yaw, cos yaw) should be up.
    c.translate(-(pp.x - MAPI.x0) * MAPI.s, -(pp.z - MAPI.z0) * MAPI.s);
    if (this.mapImg) c.drawImage(this.mapImg, 0, 0);
    const X = (x) => (x - MAPI.x0) * MAPI.s, Z = (z) => (z - MAPI.z0) * MAPI.s;
    const rt = this.route();
    if (rt) { c.strokeStyle = rt.color; c.lineWidth = 5 / sc; c.lineJoin = 'round'; c.beginPath(); c.moveTo(X(pp.x), Z(pp.z)); for (const p of rt.pts.slice(1)) c.lineTo(X(p[0]), Z(p[1])); c.stroke(); }
    const R = W / 2 / sc;
    for (const b of this.blips()) {
      let bx = X(b.x), bz = Z(b.z); const dx = bx - X(pp.x), dz = bz - Z(pp.z), d = Math.hypot(dx, dz);
      if (d > R * 0.88) { if (!b.edge) continue; bx = X(pp.x) + dx / d * R * 0.88; bz = Z(pp.z) + dz / d * R * 0.88; }
      c.fillStyle = b.c; c.strokeStyle = '#140c26'; c.lineWidth = 2 / sc; c.beginPath(); c.arc(bx, bz, (b.s || 4) * 1.6 / sc, 0, 7); c.fill(); c.stroke();
    }
    // police & hostile dots
    for (const v of G.vehicles) if (v.type === 'police' && v.sirenOn) { c.fillStyle = (G.time * 4 | 0) % 2 ? '#ff2040' : '#2a6bff'; c.beginPath(); c.arc(X(v.pos.x), Z(v.pos.z), 5 / sc, 0, 7); c.fill(); }
    for (const a of G.actors) if (!a.dead && (a.hostile && a.kind !== 'cop' ? a.alerted || a.kind === 'boss' : a.kind === 'cop' && G.wanted > 0)) { c.fillStyle = a.kind === 'cop' ? '#7ad1ff' : '#ff3d7f'; c.beginPath(); c.arc(X(a.pos.x), Z(a.pos.z), 3.5 / sc, 0, 7); c.fill(); }
    if (G.waypoint) { c.fillStyle = '#c77dff'; c.beginPath(); c.arc(X(G.waypoint.x), Z(G.waypoint.z), 5 / sc, 0, 7); c.fill(); }
    c.restore();
    // player arrow (always up, rotated by heading relative to camera)
    c.save(); c.translate(W / 2, W / 2); c.rotate(-(P.heading - G.camYaw));
    c.fillStyle = '#fff'; c.strokeStyle = '#140c26'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -13); c.lineTo(9, 10); c.lineTo(0, 5); c.lineTo(-9, 10); c.closePath(); c.fill(); c.stroke(); c.restore();
    if (G.wanted > 0) { c.strokeStyle = (G.time * 3 | 0) % 2 ? 'rgba(255,32,64,.8)' : 'rgba(42,107,255,.8)'; c.lineWidth = 12; c.beginPath(); c.arc(W / 2, W / 2, W / 2 - 6, 0, 7); c.stroke(); }
  },
  drawBig() {
    const cv = this.big; const r = cv.getBoundingClientRect(); if (!r.width) return;
    const dpr = Math.min(2, devicePixelRatio || 1); cv.width = r.width * dpr; cv.height = r.height * dpr;
    const c = this.bigc; const P = G.player;
    // fit whole map preserving aspect
    const aw = MAPI.w, ah = MAPI.h; const k = Math.min(cv.width / aw, cv.height / ah);
    const vw = cv.width / k, vh = cv.height / k; const x0 = MAPI.x0 + (aw - vw) / 2, z0 = MAPI.z0 + (ah - vh) / 2;
    this.bigView = { x0, z0, w: vw, h: vh };
    c.fillStyle = '#1d4e7a'; c.fillRect(0, 0, cv.width, cv.height);
    c.save(); c.scale(k, k); c.translate(-x0, -z0);
    if (this.mapImg) c.drawImage(this.mapImg, MAPI.x0, MAPI.z0, MAPI.w, MAPI.h);
    const rt = this.route();
    if (rt) { c.strokeStyle = rt.color; c.lineWidth = 7; c.beginPath(); rt.pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); }
    c.font = '700 26px Rajdhani, sans-serif'; c.textAlign = 'center';
    for (const b of this.blips()) { c.fillStyle = b.c; c.strokeStyle = '#140c26'; c.lineWidth = 4; c.beginPath(); c.arc(b.x, b.z, (b.s || 4) * 3.2, 0, 7); c.fill(); c.stroke(); if (b.icon) { c.fillStyle = '#140c26'; c.fillText(b.icon, b.x, b.z + 8); } if (b.label) { c.fillStyle = '#fff'; c.fillText(b.label, b.x, b.z - 22); } }
    for (const [k2, p] of Object.entries(POI)) if (['home', 'hospital', 'police', 'gunshop', 'garage', 'stall', 'times', 'college'].includes(k2)) { c.fillStyle = 'rgba(255,255,255,.85)'; c.font = '600 20px Rajdhani, sans-serif'; c.fillText(p.name, p.x, p.z + 34); }
    if (G.waypoint) { c.fillStyle = '#c77dff'; c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.arc(G.waypoint.x, G.waypoint.z, 14, 0, 7); c.fill(); c.stroke(); }
    const pp = P.vehicle ? P.vehicle.pos : P.pos;
    c.translate(pp.x, pp.z); c.rotate(-P.heading + Math.PI); c.fillStyle = '#fff'; c.strokeStyle = '#140c26'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, -26); c.lineTo(18, 20); c.lineTo(0, 10); c.lineTo(-18, 20); c.closePath(); c.fill(); c.stroke();
    c.restore();
  },
};
export { fmt };
