import { G } from './state.js';
import { MAPI, POI, FOOD, gpsRoute, areaAt, DISTRICT_NAME, walkPt } from './city.js';
import { NET, META } from './world/net.js';
import { WEAPONS } from './actors.js';
import { Input } from './input.js';
import { Orient } from './orient.js';
import { Vehicle } from './vehicle.js';
import { lanePt } from './city.js';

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
    $('btn-pnet')?.addEventListener('click', () => { this.pause(false); G.net?.open(); });
    for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => this.closeOverlay(b.dataset.close));
    for (const b of document.querySelectorAll('[data-app]')) b.addEventListener('click', () => this.openApp(b.dataset.app));
    $('ph-back').addEventListener('click', () => this.phoneHome());
    $('phone').addEventListener('pointerdown', (e) => { if (e.target.id === 'phone') this.closeOverlay('phone'); });
    $('results').addEventListener('pointerdown', (e) => { e.stopPropagation(); this.hideResults(); });
    this.sp = $('speedo'); this.spc = this.sp.getContext('2d');
    { // big map: drag = pan, wheel/pinch = zoom, tap = waypoint
      const ptrs = new Map(); let moved = 0, pinch0 = 0, z0 = 1;
      const toWorld = (lx, ly) => { const v = this.bigView; return [v.x0 + lx / this.big.clientWidth * v.w, v.z0 + ly / this.big.clientHeight * v.h]; };
      this.big.addEventListener('pointerdown', (e) => { e.preventDefault(); this.big.setPointerCapture?.(e.pointerId); ptrs.set(e.pointerId, Orient.local(e, this.big)); moved = 0; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); z0 = this.mapZ; } });
      this.big.addEventListener('pointermove', (e) => {
        if (!ptrs.has(e.pointerId)) return; const p = Orient.local(e, this.big), q = ptrs.get(e.pointerId); ptrs.set(e.pointerId, p);
        if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); this.zoomMap(z0 * d / Math.max(20, pinch0) / this.mapZ, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); moved = 99; return; }
        const dx = p[0] - q[0], dy = p[1] - q[1]; moved += Math.abs(dx) + Math.abs(dy);
        if (moved > 6) { const v = this.bigView; this.mapC.x -= dx / this.big.clientWidth * v.w; this.mapC.z -= dy / this.big.clientHeight * v.h; this.drawBig(); }
      });
      const up = (e) => {
        if (!ptrs.has(e.pointerId)) return; const p = ptrs.get(e.pointerId); ptrs.delete(e.pointerId);
        if (moved <= 6 && ptrs.size === 0) { const [x, z] = toWorld(p[0], p[1]); if (G.waypoint && Math.hypot(G.waypoint.x - x, G.waypoint.z - z) < 30 / this.mapZ) G.waypoint = null; else G.waypoint = { x, z }; this.drawBig(); G.audio?.ui(); }
      };
      this.big.addEventListener('pointerup', up); this.big.addEventListener('pointercancel', (e) => ptrs.delete(e.pointerId));
      this.big.addEventListener('wheel', (e) => { e.preventDefault(); const [lx, ly] = Orient.local(e, this.big); this.zoomMap(Math.exp(-e.deltaY * 0.0015), lx, ly); }, { passive: false });
      document.querySelectorAll('[data-mapz]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.mapz; if (k === 'me') { const P = G.player, pp = P.vehicle ? P.vehicle.pos : P.pos; this.mapC = { x: pp.x, z: pp.z }; this.mapZ = Math.max(this.mapZ, 3); this.drawBig(); } else this.zoomMap(k === '+' ? 1.6 : 1 / 1.6, this.big.clientWidth / 2, this.big.clientHeight / 2); }));
      document.querySelectorAll('[data-mapcat]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.mapcat; this.mapHide[k] = !this.mapHide[k]; b.classList.toggle('off', !!this.mapHide[k]); this.drawBig(); }));
      this.mapZ = 1; this.mapC = { x: MAPI.x0 + MAPI.w / 2, z: MAPI.z0 + MAPI.h / 2 }; this.mapHide = {};
    }
    $('dialogue').addEventListener('pointerdown', (e) => { e.preventDefault(); G.dlgAdvance = true; });
    this.tab = 'contacts'; G.msgs = G.msgs || [];
    this.lastArea = '';
    this.fpsT = 0; this.frames = 0;
  },
  setMapImage(cv) { this.mapImg = cv; },
  // ---------------------------------------------------------- overlays
  openMap() { if (G.mode !== 'play') return; this.overlay = 'mapview'; $('mapview').classList.remove('hidden'); G.paused = true; requestAnimationFrame(() => this.drawBig()); },
  openPhone() { if (G.mode !== 'play') return; this.overlay = 'phone'; $('phone').classList.remove('hidden'); G.paused = true; this.phoneHome(); G.audio?.ui('phone'); },
  phoneHome() { $('phone-home').classList.remove('hidden'); $('phone-app').classList.add('hidden'); const hh = Math.floor(G.clock / 60) % 24, mm = Math.floor(G.clock % 60); $('phone-clock').textContent = `${pad(hh)}:${pad(mm)}`; $('phone-date').innerHTML = `${pad(hh)}:${pad(mm)}<small>Din ${G.day} · Sonapur</small>`; },
  openApp(a) { G.audio?.ui(); if (a === 'map') { this.closeOverlay('phone'); this.openMap(); return; } if (a === 'online') { this.closeOverlay('phone'); G.net?.open(); return; } this.tab = a; $('phone-home').classList.add('hidden'); $('phone-app').classList.remove('hidden'); $('ph-apptitle').textContent = { contacts: 'Contacts', msgs: 'Messages', levels: 'Missions', jobs: 'Kaam', radio: 'Radio', stats: 'Arjun Rathore', settings: 'Settings', credits: 'Credits', places: 'Jagah — kahan kya hai', guide: 'Kaise khelein' }[a]; this.renderPhone(); },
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
      row.querySelector('button').addEventListener('click', async () => {
        const title = $('shop-title').textContent || 'Dukaan';
        if (G.pay && it.price > 0 && !it.noUpi && !/^Bank of Sonapur/.test(title)) {
          const ok = await G.pay(it.price, title); G.paused = true; if (!ok) return;
          it.buy(); if (this.overlay === 'shop') this.renderShop(); return;
        }
        if (G.money < it.price) { this.toast('Paise kam hain', 'warn'); G.audio?.ui('fail'); return; }
        G.game.spend(it.price); it.buy(); G.audio?.coin(); if (this.overlay === 'shop') this.renderShop();
      });
      body.appendChild(row);
    }
    const m = document.createElement('div'); m.className = 'shop-money'; m.textContent = 'Jeb mein: ' + fmt(G.money); body.appendChild(m);
  },
  renderPhone() {
    const body = $('phone-body'); const T = this.tab; let h = '';
    if (T === 'places' && G.places) { G.places.renderApp(body); return; }
    if (T === 'guide' && G.places) { G.places.renderGuide(body); return; }
    const bondLabel = (v) => v >= 90 ? 'Jaan se pyaara' : v >= 70 ? 'Bahut kareeb' : v >= 50 ? 'Theek-thaak' : v >= 30 ? 'Naraaz' : v > 0 ? 'Doori' : 'Ajnabi';
    const stars = (n) => '★'.repeat(n) + `<i>${'★'.repeat(3 - n)}</i>`;
    if (T === 'contacts') {
      const ppl = [['maa', 'Maa', 'Ghar ki jaan. Raat ka khaana saath khao.'], ['riya', 'Riya (behen)', 'Subah use college chhod do.'], ['kabir', 'Kabir (dost)', 'Call karo — garage se gaadi bhej dega.'], ['meera', 'Meera Iyer', G.flags.metMeera ? 'Sonapur Times. Shaam ko Gandhi Park.' : 'Abhi mile nahi.'], ['vikram', 'Inspector Vikram', G.missions.story.find(m => m.id === 'm4')?.done ? 'Rishwatkhor. Paisa do, police hatao.' : 'Police HQ.']];
      for (const [k, n, d] of ppl) {
        const v = G.bonds[k]; const can = k !== 'meera' || G.flags.metMeera;
        h += `<div class="card"><img src="${PORTRAIT[k]}" alt="" /><div class="cinfo"><b>${n}</b><small>${d}</small>${v != null ? `<div class="cb"><i style="width:${v}%"></i></div><small class="lvl">${bondLabel(v)} · ${Math.round(v)}/100</small>` : ''}</div>${can ? `<button class="mini-btn green" data-call="${k}">Call</button>` : ''}</div>`;
      }
    } else if (T === 'msgs') {
      const list = (G.msgs || []).slice(-14).reverse();
      if (!list.length) h += '<div class="log">Koi naya message nahi.</div>';
      for (const m of list) h += `<div class="bubble"><small>${m.who ? (CNAME[m.who] || m.who) : 'Message'} · Din ${m.day}</small>${m.t}</div>`;
      h += `<div class="sec-t">Parivaar ki Diary</div><div class="log">${(G.diary || []).slice(-6).reverse().map(t => `<p>${t}</p>`).join('') || '<p>Abhi kuch nahi likha.</p>'}</div>`;
    } else if (T === 'levels') {
      const list = G.missions.story; const done = list.filter(m => m.done).length; const tot = list.reduce((a, m) => a + (m.best?.stars || 0), 0);
      h += `<div class="log"><b>Kahani: ${done}/${list.length} level · ${tot}/${list.length * 3} ★</b>Har level mein 3 star — tez khatam karo, nishana achha rakho, kam chot khao.</div>`;
      list.forEach((m, i) => {
        const cur = i === G.missions.storyIdx, lockT = cur && m.locked && m.locked();
        const cls = m.done ? 'done' : cur ? '' : 'lock';
        const st = m.done ? (m.best ? `<span class="stars">${stars(m.best.stars)}</span> · ${m.best.time}` : 'Poora') : cur ? (lockT || 'Agla level') : 'Locked';
        let btn = '';
        if (cur && !m.done && !lockT && !m.auto) btn = `<button class="mini-btn" data-gps="${m.id}">GPS</button>`;
        else if (m.done && !m.auto && !G.missions.active) btn = `<button class="mini-btn alt" data-replay="${m.id}">Replay</button>`;
        h += `<div class="card mission ${cls}"><div class="mnum">${m.done ? '✓' : i + 1}</div><div class="cinfo"><b>${m.title}</b><small>${m.blurb}</small><small class="lvl">${st}</small></div>${btn}</div>`;
      });
    } else if (T === 'jobs') {
      for (const j of G.missions.side) {
        const lock = j.locked ? j.locked() : null;
        h += `<div class="card"><div class="mnum">₹</div><div class="cinfo"><b>${j.title}</b><small>${j.blurb}</small><small class="lvl">${lock || (j.count ? 'Kiya: ' + j.count + ' baar' : 'Taiyaar')}</small></div>${!lock ? `<button class="mini-btn" data-job="${j.id}">${j.startHere ? 'Shuru' : 'GPS'}</button>` : ''}</div>`;
      }
    } else if (T === 'radio') {
      const A = G.audio; const now = A?.nowPlaying?.();
      h += `<div class="log"><b>${now ? 'Abhi baj raha: ' + now : 'Gaadi mein baitho — radio chalega'}</b>Mission aur police chase mein apna score bajta hai.</div>`;
      (A?.STATIONS || []).forEach((st, i) => { h += `<button class="station ${A.station === i ? 'on' : ''}" data-st="${i}"><span class="disc">${st.freq}</span><span class="cinfo"><b>${st.name}</b><small>${st.tracks.length ? st.tracks.map(t => A.TRACKS[t].name).join(' · ') : 'Radio band'}</small></span></button>`; });
    } else if (T === 'stats') {
      const S = G.stats, K = G.skills;
      h += `<div class="card"><img src="${PORTRAIT.arjun}" alt="" /><div class="cinfo"><b>Arjun Rathore</b><small>Umar 27 · Din ${G.day}</small><small class="lvl">Izzat: ${Math.round(G.respect)} · ${G.respect >= 80 ? 'Sheher ka Raja' : G.respect >= 50 ? 'Naam chal raha hai' : G.respect >= 20 ? 'Gali ka sher' : 'Naya chehra'}</small></div></div>`;
      for (const [k, n] of [['driving', 'Driving'], ['shooting', 'Nishana'], ['stamina', 'Stamina'], ['strength', 'Taakat']]) h += `<div class="skill"><span>${n}</span><span>${Math.round(K[k])}</span><div class="cb"><i style="width:${K[k]}%"></i></div></div>`;
      h += `<div class="stat-grid">${[['Missions', S.missions], ['Dushman dhere', S.kills], ['Gaadiyan churayi', S.carsStolen], ['Drive (km)', (S.distDriven / 1000).toFixed(1)], ['Paidal (km)', (S.distWalked / 1000).toFixed(1)], ['Nishana %', S.shots ? Math.round(S.hits / S.shots * 100) : 0], ['Pakde gaye', S.busted], ['Khallas', S.wasted], ['Kamaaya', fmt(S.earned)], ['Kharcha', fmt(S.spent)]].map(([a, b]) => `<div class="stat"><small>${a}</small><b>${b}</b></div>`).join('')}</div>`;
    } else if (T === 'settings') {
      const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-set="${k}" data-v="${v}" class="${String(G.settings[k] ?? G[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
      h += `<div class="set-row"><span>Graphics</span>${seg('quality', [['lite', 'Lite'], ['low', 'Low'], ['medium', 'Med'], ['high', 'High'], ['ultra', 'Ultra']])}</div>`;
      h += `<div class="set-row"><span>FPS limit</span>${seg('fpsCap', [[30, '30 (Smooth)'], [60, '60'], [0, 'Max']])}</div>`;
      h += `<div class="set-row"><span>Auto smooth (resolution)</span>${seg('autoRes', [[true, 'On'], [false, 'Off']])}</div>`;
      h += `<div class="set-row"><span>Steering</span>${seg('steer', [['buttons', 'Buttons'], ['tilt', 'Tilt phone']])}</div>`;
      h += `<div class="set-row"><span>Driving assist (ESC/TC)</span>${seg('assist', [[true, 'On'], [false, 'Off']])}</div>`;
      h += `<div class="set-row"><span>Car camera</span>${seg('cam', [[0, 'Chase'], [1, 'Paas'], [2, 'Bonnet']])}</div>`;
      h += `<div class="set-row"><span>Mausam</span>${seg('weather', [['live', 'Live (Sonapur)'], ['dynamic', 'Badalta'], ['clear', 'Saaf'], ['rain', 'Barish'], ['storm', 'Toofan']])}</div>`;
      h += `<div class="set-row"><span>Music</span>${seg('music', [[true, 'On'], [false, 'Off']])}</div>`;
      h += `<div class="set-row"><span>Awaaz (SFX)</span>${seg('sfx', [[true, 'On'], [false, 'Off']])}</div>`;
      h += `<div class="set-row"><span>FPS dikhao</span>${seg('fps', [[true, 'On'], [false, 'Off']])}</div>`;
      h += `<div class="set-row"><span>Camera speed</span>${seg('sens', [[0.6, 'Slow'], [1, 'Normal'], [1.5, 'Fast']])}</div>`;
      h += `<div class="set-row"><span>Ghar ki taraf GPS</span><button class="mini-btn" data-gpshome="1">Lagao</button></div>`;
      h += `<div class="set-row"><span>Gaadi phas gayi?</span><button class="mini-btn" data-unstick="1">Seedha karo</button></div>`;
      h += `<div class="sec-t">Save code</div><div class="log">Yeh code copy karke rakh lo. Agli baar paste karke "Load" dabao — progress wapas aa jayega.<textarea class="code" id="savecode" spellcheck="false"></textarea><div style="display:flex;gap:6px;margin-top:6px"><button class="mini-btn" data-save="1">Code banao</button><button class="mini-btn alt" data-load="1">Load karo</button></div></div>`;
    } else if (T === 'credits') {
      h += `<div class="log credits"><b>SONAPUR — Kingpin Ki Kahani</b><p>Engine: three.js (MIT). Textures: ambientCG + Poly Haven (CC0). World &amp; vehicle models: Mint + Poly Haven (CC0). Characters: Microsoft Rocketbox (MIT) + Quaternius animations (CC0). Engine/horn/ambience sounds: Freesound + OpenGameArt (CC0). Music: OpenGameArt CC0 tracks (Legends, Make Funk, Movement, Moving Forward, Tension in the Air, Unwind, Night of the Streets, Heavy Heist, Action, Chase, Theme).</p><p>Weapon SFX by q009 (CC-BY-SA 3.0, opengameart.org). Other SFX: CC0 (Kenney / OpenGameArt).</p><p>Kahani, kirdaar aur sheher kaalpanik hain.</p></div>`;
    }
    body.innerHTML = h;
    body.querySelectorAll('[data-gps]').forEach(b => b.addEventListener('click', () => { const m = G.missions.story.find(x => x.id === b.dataset.gps); G.waypoint = { x: m.at.x, z: m.at.z }; this.toast('GPS laga diya: ' + m.title, 'ok'); this.closeOverlay('phone'); }));
    body.querySelectorAll('[data-replay]').forEach(b => b.addEventListener('click', () => { const m = G.missions.story.find(x => x.id === b.dataset.replay); this.closeOverlay('phone'); G.game.teleport(m.at.x + 3, m.at.z + 3).then(() => G.missions.start(m, { replay: true })); }));
    body.querySelectorAll('[data-job]').forEach(b => b.addEventListener('click', () => { const j = G.missions.side.find(x => x.id === b.dataset.job); this.closeOverlay('phone'); if (j.startHere) G.missions.start(j); else { G.waypoint = { x: j.at.x, z: j.at.z }; this.toast('GPS: ' + j.title, 'ok'); } }));
    body.querySelectorAll('[data-call]').forEach(b => b.addEventListener('click', () => this.call(b.dataset.call)));
    body.querySelectorAll('[data-st]').forEach(b => b.addEventListener('click', () => { G.audio?.setStation(+b.dataset.st); this.renderPhone(); }));
    body.querySelectorAll('[data-set]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.set; let v = b.dataset.v; v = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v;
      if (k === 'quality') G.game.setQuality(v); else if (k === 'weather') { if (G.net?.online && !G.net.isHost()) { this.toast('Online room me mausam host tay karta hai', 'warn'); return; } G.weatherSys?.set(v); } else G.settings[k] = v;
      if (k === 'steer') { document.body.classList.toggle('tilt', v === 'tilt'); if (v === 'tilt' && window.DeviceOrientationEvent?.requestPermission) DeviceOrientationEvent.requestPermission().catch(() => {}); }
      G.audio?.applySettings(); this.renderPhone();
    }));
    body.querySelector('[data-gpshome]')?.addEventListener('click', () => { G.waypoint = { x: POI.home.x, z: POI.home.z }; this.closeOverlay('phone'); });
    body.querySelector('[data-unstick]')?.addEventListener('click', () => { G.game.unstick(); this.closeOverlay('phone'); });
    body.querySelector('[data-save]')?.addEventListener('click', () => { const t = $('savecode'); t.value = this.saveCode(); t.select?.(); this.toast('Save code ban gaya — copy kar lo', 'ok'); });
    body.querySelector('[data-load]')?.addEventListener('click', () => { const ok = this.loadCode($('savecode').value.trim()); this.toast(ok ? 'Progress load ho gaya' : 'Code galat hai', ok ? 'ok' : 'warn'); if (ok) this.renderPhone(); });
  },
  // ---------------------------------------------------------- phone calls
  call(who) {
    this.closeOverlay('phone'); G.audio?.ui('ring');
    const P = G.player; const lines = {
      maa: ['Beta, khaana time pe kha lena. Aur raat ko jaldi ghar aana.', 'Riya teri bahut tareef karti hai aajkal. Dhyaan rakh apna.', 'Tere Papa bhi aise hi phone karte the… bina wajah. Achha laga.'],
      riya: ['Bhaiya! Exam hai kal, dua karna.', 'Mere college ke bahar ek ajeeb gaadi khadi rehti hai… shayad kuch nahi.', 'Bhaiya Maa ke liye saree le aana na is Sunday.'],
      meera: ['Daggun ke log mere ghar ke bahar the kal. Main theek hoon. Tum dhyaan rakho.', 'Ledger ki ek aur entry decode ki — port pe kuch bada ho raha hai.', 'Gandhi Park pe chai? Shaam ko free hoon.'],
    };
    this.callT = this.callT || {};
    const key = who + G.day + Math.floor(G.clock / 120);
    if (who === 'kabir') {
      if (this.callT.kabir && G.time - this.callT.kabir < 90) { this.toast('Kabir: "Bhai abhi toh bheji thi! Thoda ruk."', 'call'); return; }
      if (P.vehicle) { this.toast('Kabir: "Gaadi mein hi toh hai tu!"', 'call'); return; }
      this.callT.kabir = G.time;
      const LP = lanePt(P.pos.x + 20, P.pos.z, { kerb: true, maxCls: 6 }); const x = LP.x, z = LP.z;
      const v = new Vehicle(G.missions.story[5]?.done ? 'sports' : 'suv_scorpio', x, z, LP.heading, '#20242a'); v.parked = true; v.owned = true; v.persistent = true;
      G.waypoint = { x, z }; this.toast('Kabir: "Gaadi bhej di — GPS pe dekh. Khaali haath wapas mat lana!"', 'call'); this.msg('kabir', 'Gaadi tere paas khadi hai. Tank full.'); return;
    }
    if (who === 'vikram') {
      if (G.wanted > 0 && !G.flags.storyDone) { const fee = 1500 * G.wanted; if (G.money >= fee) { G.game.spend(fee); G.police.clear?.(); G.wanted = 0; this.toast(`Vikram: "${fmt(fee)}… theek hai. Mere aadmi wapas bula liye."`, 'call'); } else this.toast(`Vikram: "${fmt(fee)} la, phir baat kar."`, 'warn'); }
      else this.toast('Vikram: "Kya chahiye Rathore? Phone mat kiya kar."', 'call');
      return;
    }
    const L = lines[who]; const t = L[(G.day + Math.floor(G.clock / 200)) % L.length];
    this.toast(CNAME[who].split(' (')[0] + ': "' + t + '"', 'call');
    if (this.callT[key] == null && G.bonds[who] != null) { this.callT[key] = 1; G.bonds[who] = Math.min(100, G.bonds[who] + 1.5); }
  },
  msg(who, t) { (G.msgs = G.msgs || []).push({ who, t, day: G.day }); },
  saveCode() {
    const M = G.missions; const d = { v: 2, money: G.money, day: G.day, clock: Math.round(G.clock), idx: M.storyIdx, best: M.story.map(m => m.best || (m.done ? 1 : 0)), bonds: G.bonds, skills: G.skills, weapons: G.weapons, ammo: G.ammo, respect: G.respect, flags: G.flags, stats: G.stats, diary: (G.diary || []).slice(-12), eco: G.eco, l5: G.l5 };
    return 'SNP2.' + btoa(unescape(encodeURIComponent(JSON.stringify(d))));
  },
  loadCode(code) {
    try {
      if (!code.startsWith('SNP2.')) return false; const d = JSON.parse(decodeURIComponent(escape(atob(code.slice(5))))); const M = G.missions;
      if (M.active) M.abort(M.active);
      Object.assign(G, { money: d.money, day: d.day, clock: d.clock, respect: d.respect }); Object.assign(G.bonds, d.bonds); Object.assign(G.skills, d.skills); Object.assign(G.weapons, d.weapons); Object.assign(G.ammo, d.ammo); Object.assign(G.flags, d.flags); Object.assign(G.stats, d.stats); G.diary = d.diary || []; if (d.eco) G.eco = Object.assign(G.eco || {}, d.eco); if (d.l5) G.l5 = Object.assign(G.l5 || {}, d.l5);
      M.storyIdx = Math.min(d.idx, M.story.length); M.story.forEach((m, i) => { m.done = i < M.storyIdx; const b = d.best[i]; m.best = b && typeof b === 'object' ? b : null; });
      return true;
    } catch (e) { return false; }
  },
  // ---------------------------------------------------------- results screen
  results(o) {
    const r = $('results'); r.classList.toggle('fail', !!o.fail); r.querySelector('.res-k').textContent = o.k || 'MISSION PASSED';
    $('res-title').textContent = o.title; $('res-stars').innerHTML = o.stars != null ? '★'.repeat(o.stars) + `<i>${'★'.repeat(3 - o.stars)}</i>` : '';
    $('res-rows').innerHTML = (o.rows || []).map(([a, b]) => `<div class="res-row"><span>${a}</span><b>${b}</b></div>`).join('');
    r.classList.remove('hidden'); this.el.banner.classList.add('hidden');
    clearTimeout(this.resT); this.resT = setTimeout(() => this.hideResults(), (o.dur || 6.5) * 1000);
  },
  hideResults() { $('results').classList.add('hidden'); clearTimeout(this.resT); },
  radioName(st, track) {
    const r = $('radio'); if (!G.player?.vehicle) return; $('radio-st').textContent = st.id === 'off' ? 'Radio Off' : st.name + ' ' + st.freq; $('radio-tr').textContent = track || '';
    r.classList.remove('hidden'); clearTimeout(this.radT); this.radT = setTimeout(() => r.classList.add('hidden'), 3200);
  },
  drawSpeedo(dt) {
    const v = G.player?.vehicle; if (!v) return; this.spT = (this.spT || 0) - dt; if (this.spT > 0) return; this.spT = 1 / 30;
    const c = this.spc, W = 300, cx = 150, cy = 150, R = 128;
    const kmh = Math.abs(v.speed) * 3.6, top = Math.ceil((v.ph ? v.ph.p.vmax * 0.92 : v.spec.max) * 3.6 / 40) * 40;
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = (k) => a0 + (a1 - a0) * Math.min(1, k / top);
    c.clearRect(0, 0, W, W);
    c.beginPath(); c.arc(cx, cy, R + 8, 0, 7); c.fillStyle = 'rgba(0,0,0,.5)'; c.fill();
    c.lineWidth = 6; c.strokeStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.arc(cx, cy, R - 6, a0, a1); c.stroke();
    c.strokeStyle = '#f0c24b'; c.beginPath(); c.arc(cx, cy, R - 6, a0, ang(kmh)); c.stroke();
    c.strokeStyle = 'rgba(216,66,60,.9)'; c.beginPath(); c.arc(cx, cy, R - 6, ang(top * 0.85), a1); c.stroke();
    c.fillStyle = '#fff'; c.font = '500 19px Oswald, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let k = 0; k <= top; k += 20) {
      const a = ang(k), big = k % 40 === 0, r1 = R - 14, r2 = big ? R - 30 : R - 22;
      c.strokeStyle = big ? '#fff' : 'rgba(255,255,255,.55)'; c.lineWidth = big ? 3 : 2;
      c.beginPath(); c.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); c.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); c.stroke();
      if (big) c.fillText(String(k), cx + Math.cos(a) * (R - 48), cy + Math.sin(a) * (R - 48));
    }
    const a = ang(kmh); c.strokeStyle = '#ff3b30'; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(cx - Math.cos(a) * 14, cy - Math.sin(a) * 14); c.lineTo(cx + Math.cos(a) * (R - 18), cy + Math.sin(a) * (R - 18)); c.stroke();
    c.fillStyle = '#111'; c.beginPath(); c.arc(cx, cy, 10, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.font = '600 54px Oswald, sans-serif'; c.fillText(String(Math.round(kmh)), cx, cy + 52);
    const gear = v.gearN ? (v.gearN < 0 ? 'R' : kmh < 1 && !(v.throttle > 0.05) ? 'N' : String(v.gearN)) : v.speed < -0.5 ? 'R' : kmh < 2 ? 'N' : String(1 + Math.min(5, Math.floor(Math.abs(v.speed) / v.spec.max * 5.99)));
    if (v.ph) { // tachometer ring
      const red = v.ph.p.red, x = Math.min(1.05, v.rpm / (red * 1.08)), b0 = Math.PI * 0.8, b1 = Math.PI * 2.2;
      c.lineWidth = 5; c.strokeStyle = 'rgba(255,255,255,.1)'; c.beginPath(); c.arc(cx, cy, R - 62, b0, b1); c.stroke();
      c.strokeStyle = x > 0.86 ? '#ff3b30' : '#7fd0ff'; c.beginPath(); c.arc(cx, cy, R - 62, b0, b0 + (b1 - b0) * x); c.stroke();
      c.font = '600 13px Oswald, sans-serif'; c.fillStyle = 'rgba(255,255,255,.55)'; c.fillText('x1000 RPM ' + (v.rpm / 1000).toFixed(1), cx, cy + 22);
      c.font = '700 12px Oswald, sans-serif';
      c.fillStyle = v.ph.abs ? '#f0c24b' : 'rgba(255,255,255,.18)'; c.fillText('ABS', cx - 46, cy - 12);
      c.fillStyle = (v.ph.tc || v.ph.esc) ? '#f0c24b' : 'rgba(255,255,255,.18)'; c.fillText('ESC', cx + 46, cy - 12);
    }
    c.font = '500 18px Oswald, sans-serif'; c.fillStyle = '#aaa'; c.fillText('KM/H', cx, cy + 86);
    c.fillStyle = '#f0c24b'; c.font = '600 26px Oswald, sans-serif'; c.fillText(gear, cx, cy - 46);
    const hp = Math.max(0, v.hp / v.maxHp); c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(cx - 40, cy + 104, 80, 5); c.fillStyle = hp < 0.3 ? '#d8423c' : '#5fae5a'; c.fillRect(cx - 40, cy + 104, 80 * hp, 5);
  },
  // ---------------------------------------------------------- dialogue
  showDialogue(who, text) {
    const d = $('dialogue'); d.classList.remove('hidden');
    const img = $('dlg-img'); if (PORTRAIT[who]) { img.src = PORTRAIT[who]; img.classList.remove('hidden'); } else img.classList.add('hidden');
    $('dlg-name').textContent = CNAME[who] || who; $('dlg-text').textContent = text;
    d.dataset.who = who;
  },
  hideDialogue() { $('dialogue').classList.add('hidden'); },
  cine(on) { document.body.classList.toggle('cine', on); G.cine = on; },
  // ---------------------------------------------------------- messaging
  toast(t, kind = '') {
    if (kind === 'call') { this.msg(null, t); G.audio?.ui('phone'); }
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
    e.st.style.width = Math.max(0, G.stamina / ((100 + G.skills.stamina) * (1 - Math.max(0, (G.l5?.fat || 0) - 0.25) * 0.6)) * 100) + '%';
    e.hu.style.width = Math.max(0, G.hunger) + '%';
    const hh = Math.floor(G.clock / 60) % 24, mm = Math.floor(G.clock % 60);
    const ct = `${pad(hh)}:${pad(mm)}` + (G.weather && G.weather.rain > 0.08 ? ' · ' + G.weather.label : ''); if (e.clock.textContent !== ct) e.clock.textContent = ct;
    const mt = fmt(G.money); if (e.money.textContent !== mt) e.money.textContent = mt;
    const wt = '★'.repeat(G.wanted) + '☆'.repeat(5 - G.wanted);
    if (e.wanted.textContent !== wt) e.wanted.textContent = wt;
    e.wanted.classList.toggle('active', G.wanted > 0); e.wanted.classList.toggle('flash', G.searching);
    const W = WEAPONS[P.weapon]; if (e.wn.textContent !== W.name) e.wn.textContent = W.name;
    const at = W.melee ? '' : String(G.ammo[P.weapon]); if (e.wa.textContent !== at) e.wa.textContent = at;
    e.reticle.classList.toggle('hidden', !(P.weapon !== 'fists' && G.mode === 'play'));
    // surrender button
    { const sb = this.sbtn || (this.sbtn = document.getElementById('btn-surrender'));
      this.copNearT = (this.copNearT || 0) - dt;
      if (this.copNearT <= 0) { this.copNearT = 0.4; this.copNear = G.wanted > 0 && !P.vehicle && G.mode === 'play' && G.actors.some(a => a.kind === 'cop' && !a.dead && Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) < 40); }
      if (sb) sb.classList.toggle('hidden', !this.copNear); }
    // fps
    this.frames++; this.fpsT += dt;
    if (this.fpsT > 0.5) { e.fps.textContent = Math.round(this.frames / this.fpsT) + ' FPS'; this.frames = 0; this.fpsT = 0; }
    e.fps.style.display = G.settings.fps ? '' : 'none';
    // area name
    const ar = areaAt(P.pos.x, P.pos.z);
    if (ar !== this.lastArea) { this.lastArea = ar; e.area.textContent = DISTRICT_NAME[ar] || ''; e.area.classList.remove('hidden'); e.area.classList.remove('show'); void e.area.offsetWidth; e.area.classList.add('show'); clearTimeout(this.aT); this.aT = setTimeout(() => e.area.classList.add('hidden'), 2600); }
    this.mmT = (this.mmT || 0) - dt; if (this.mmT <= 0) { this.mmT = G.quality === 'low' || G.quality === 'lite' ? 0.1 : 0.05; this.drawMini(); }
    this.drawSpeedo(dt);
    if (this.overlay === 'mapview') { this.bigT = (this.bigT || 0) - dt; if (this.bigT < 0) { this.bigT = 0.5; this.drawBig(); } }
  },
  blips() {
    const out = [];
    for (const k of ['home', 'hospital', 'police', 'gunshop', 'garage']) { const p = POI[k]; out.push({ x: p.x, z: p.z, c: p.color, s: 4, icon: { home: 'H', hospital: '+', police: 'P', gunshop: 'G', garage: 'K' }[k] }); }
    { const P0 = G.player, q = P0 && (P0.vehicle ? P0.vehicle.pos : P0.pos); // only nearby dhabas (OSM has ~2700); snap them onto the footpath on first sight
      if (q) for (const f of FOOD) { if (Math.abs(f.x - q.x) > 1200 || Math.abs(f.z - q.z) > 1200) continue; if (!f._s) { const w = walkPt(f.x, f.z); f.x = w.x; f.z = w.z; f._s = 1; } out.push({ x: f.x, z: f.z, c: '#c9ff5c', s: 2.5, cat: 'food' }); } }
    for (const b of G.missions.blips()) out.push(b);
    if (G.venues) for (const b of G.venues.blips()) out.push(b);
    if (G.net) for (const b of G.net.blips()) out.push(b);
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
    const c = this.mmc, W = this.mm.width, H = this.mm.height, P = G.player; const pp = P.vehicle ? P.vehicle.pos : P.pos;
    const zoom = P.vehicle ? 0.62 + Math.min(0.3, Math.abs(P.vehicle.speed) / 110) : 0.95;
    const sc = zoom / MAPI.s, cx = W / 2, cy = H * 0.64;
    c.save(); c.fillStyle = '#343842'; c.fillRect(0, 0, W, H);
    c.translate(cx, cy); c.rotate(G.camYaw + Math.PI); c.scale(sc, sc);
    c.translate(-(pp.x - MAPI.x0) * MAPI.s, -(pp.z - MAPI.z0) * MAPI.s);
    const X = (x) => (x - MAPI.x0) * MAPI.s, Z = (z) => (z - MAPI.z0) * MAPI.s;
    if (this.mapImg) { // blit only the part of the big map around the player (was the whole map every tick)
      const mi = this.mapImg, rr = Math.hypot(W, H) / sc, px = X(pp.x), pz = Z(pp.z);
      const sx = Math.max(0, Math.floor(px - rr)), sy = Math.max(0, Math.floor(pz - rr)), ex = Math.min(mi.width, Math.ceil(px + rr)), ey = Math.min(mi.height, Math.ceil(pz + rr));
      if (ex > sx && ey > sy) c.drawImage(mi, sx, sy, ex - sx, ey - sy, sx, sy, ex - sx, ey - sy);
    }
    if (NET.ready) drawRoads(c, X, Z, pp.x - 340, pp.z - 340, pp.x + 340, pp.z + 340, 1 / zoom, 8);
    const rt = this.route();
    if (rt) { c.strokeStyle = rt.color; c.lineWidth = 6 / sc; c.lineJoin = 'round'; c.lineCap = 'round'; c.beginPath(); c.moveTo(X(pp.x), Z(pp.z)); for (const p of rt.pts.slice(1)) c.lineTo(X(p[0]), Z(p[1])); c.stroke(); }
    const R = Math.min(cx, cy, H - cy) / sc * 0.95;
    for (const b of this.blips()) {
      let bx = X(b.x), bz = Z(b.z); const dx = bx - X(pp.x), dz = bz - Z(pp.z), d = Math.hypot(dx, dz);
      if (d > R * 1.25) { if (!b.edge) continue; bx = X(pp.x) + dx / d * R; bz = Z(pp.z) + dz / d * R; }
      c.fillStyle = b.c; c.strokeStyle = '#000'; c.lineWidth = 2 / sc; c.beginPath(); c.arc(bx, bz, (b.s || 4) * 1.5 / sc, 0, 7); c.fill(); c.stroke();
    }
    for (const v of G.vehicles) if (v.spec.siren && v.sirenOn) { c.fillStyle = (G.time * 4 | 0) % 2 ? '#ff2040' : '#2a6bff'; c.beginPath(); c.arc(X(v.pos.x), Z(v.pos.z), 5 / sc, 0, 7); c.fill(); }
    for (const a of G.actors) if (!a.dead && (a.hostile && a.kind !== 'cop' ? a.alerted || a.kind === 'boss' : a.kind === 'cop' && G.wanted > 0)) { c.fillStyle = a.kind === 'cop' ? '#5aa0ff' : '#e5403a'; c.beginPath(); c.arc(X(a.pos.x), Z(a.pos.z), 3.5 / sc, 0, 7); c.fill(); }
    if (G.waypoint) { c.fillStyle = '#c77dff'; c.beginPath(); c.arc(X(G.waypoint.x), Z(G.waypoint.z), 5 / sc, 0, 7); c.fill(); }
    c.restore();
    // north indicator on the frame edge
    const rot = G.camYaw + Math.PI, ux = Math.sin(rot), uy = -Math.cos(rot);
    const k = Math.min((cx - 14) / Math.max(1e-4, Math.abs(ux)), (uy < 0 ? cy - 14 : H - cy - 14) / Math.max(1e-4, Math.abs(uy)));
    const Nx = cx + ux * k, Ny = cy + uy * k;
    c.fillStyle = 'rgba(0,0,0,.7)'; c.beginPath(); c.arc(Nx, Ny, 13, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '600 17px Oswald, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', Nx, Ny + 1);
    c.save(); c.translate(cx, cy); c.rotate(-(P.heading - G.camYaw));
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -14); c.lineTo(10, 11); c.lineTo(0, 6); c.lineTo(-10, 11); c.closePath(); c.fill(); c.stroke(); c.restore();
    if (G.wanted > 0) { c.strokeStyle = (G.time * 3 | 0) % 2 ? 'rgba(255,32,64,.85)' : 'rgba(42,107,255,.85)'; c.lineWidth = 10; c.strokeRect(5, 5, W - 10, H - 10); }
  },
  zoomMap(f, lx, ly) {
    const v = this.bigView; if (!v) return; const wx = v.x0 + lx / this.big.clientWidth * v.w, wz = v.z0 + ly / this.big.clientHeight * v.h;
    const nz = Math.max(1, Math.min(14, this.mapZ * f)); const r = this.mapZ / nz;
    this.mapC.x = wx + (this.mapC.x - wx) * r; this.mapC.z = wz + (this.mapC.z - wz) * r; this.mapZ = nz; this.drawBig();
  },
  mapLabels() {
    if (this._labels) return this._labels;
    const big = new Set(['suburb', 'town', 'quarter']);
    this._labels = (META.places || []).filter(p => p[3] !== 'hamlet' && p[3] !== 'locality').map(p => ({ name: p[0], x: p[1], z: p[2], big: big.has(p[3]) }));
    for (const [, t, x, z] of META.landmarks) this._labels.push({ name: t, x, z: z + 40, big: false, lm: true });
    return this._labels;
  },
  drawBig() {
    const cv = this.big; const r = { width: cv.clientWidth, height: cv.clientHeight }; if (!r.width) return;
    const dpr = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(r.width * dpr)) { cv.width = r.width * dpr; cv.height = r.height * dpr; }
    const c = this.bigc; const P = G.player; const Z = this.mapZ || 1;
    const aw = MAPI.w, ah = MAPI.h; const k = Math.min(cv.width / aw, cv.height / ah) * Z;
    const vw = cv.width / k, vh = cv.height / k;
    this.mapC.x = Math.max(MAPI.x0 + vw / 2 - 200, Math.min(MAPI.x0 + aw - vw / 2 + 200, this.mapC.x)); this.mapC.z = Math.max(MAPI.z0 + vh / 2 - 200, Math.min(MAPI.z0 + ah - vh / 2 + 200, this.mapC.z));
    if (Z <= 1.001) { this.mapC.x = MAPI.x0 + aw / 2; this.mapC.z = MAPI.z0 + ah / 2; }
    const x0 = this.mapC.x - vw / 2, z0 = this.mapC.z - vh / 2;
    this.bigView = { x0, z0, w: vw, h: vh };
    c.fillStyle = '#343842'; c.fillRect(0, 0, cv.width, cv.height);
    c.save(); c.scale(k, k); c.translate(-x0, -z0);
    c.imageSmoothingEnabled = true;
    if (this.mapImg) c.drawImage(this.mapImg, MAPI.x0, MAPI.z0, MAPI.w, MAPI.h);
    const px = 1 / k; // one screen pixel in world units
    // crisp vector roads when zoomed in
    if (Z > 2.5 && NET.ready) { const id = (x) => x; drawRoads(c, id, id, x0, z0, x0 + vw, z0 + vh, px, Z > 9 ? 8 : Z > 5 ? 5 : 3); }
    const rt = this.route();
    if (rt) { c.strokeStyle = rt.color; c.lineWidth = Math.max(7, 5 * px); c.lineJoin = 'round'; c.lineCap = 'round'; c.beginPath(); rt.pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); }
    // district labels
    c.textAlign = 'center'; c.textBaseline = 'middle';
    { const boxes = []; c.lineJoin = 'round'; c.miterLimit = 2;
      for (const L of [...this.mapLabels()].sort((a, b) => b.big - a.big)) { if (!L.big && Z < 2) continue; const fs = (L.big ? 15 : 12) * px * dpr; c.font = `700 ${Math.round(fs)}px Oswald, sans-serif`; const t = L.name.toUpperCase(); const w = c.measureText(t).width;
        const bx = { x0: L.x - w / 2 - 4 * px, x1: L.x + w / 2 + 4 * px, z0: L.z - fs * 0.7, z1: L.z + fs * 0.7 };
        if (boxes.some(o => o.x0 < bx.x1 && o.x1 > bx.x0 && o.z0 < bx.z1 && o.z1 > bx.z0)) continue; boxes.push(bx);
        c.lineWidth = 3.5 * px * dpr; c.strokeStyle = 'rgba(10,8,20,.8)'; c.strokeText(t, L.x, L.z); c.fillStyle = 'rgba(255,255,255,.94)'; c.fillText(t, L.x, L.z); } }
    // blips (screen-constant size)
    const hide = this.mapHide || {};
    for (const b of this.blips()) {
      if (hide[b.cat || 'misc']) continue; const R = (b.s || 4) * 2.4 * px * dpr;
      c.fillStyle = b.c; c.strokeStyle = '#140c26'; c.lineWidth = 2.2 * px * dpr; c.beginPath(); c.arc(b.x, b.z, R, 0, 7); c.fill(); c.stroke();
      if (b.icon) { c.fillStyle = '#140c26'; c.font = `700 ${Math.round(R * 1.25)}px Rajdhani, sans-serif`; c.fillText(b.icon, b.x, b.z + R * 0.08); }
      if (b.label && (Z >= 2.5 || b.edge)) { c.font = `600 ${Math.round(12 * px * dpr)}px Rajdhani, sans-serif`; c.lineWidth = 3 * px * dpr; c.lineJoin = 'round'; c.strokeStyle = 'rgba(10,8,20,.8)'; c.strokeText(b.label, b.x, b.z - R * 1.9); c.fillStyle = '#fff'; c.fillText(b.label, b.x, b.z - R * 1.9); }
    }
    if (!hide.misc) for (const [k2, p] of Object.entries(POI)) if (['home', 'hospital', 'police', 'gunshop', 'garage', 'stall', 'times', 'college'].includes(k2) && Z >= 1.8) { c.fillStyle = 'rgba(255,255,255,.88)'; c.font = `600 ${Math.round(12 * px * dpr)}px Rajdhani, sans-serif`; c.fillText(p.name, p.x, p.z + 16 * px * dpr); }
    if (G.waypoint) { c.fillStyle = '#c77dff'; c.strokeStyle = '#fff'; c.lineWidth = 3 * px * dpr; c.beginPath(); c.arc(G.waypoint.x, G.waypoint.z, 8 * px * dpr, 0, 7); c.fill(); c.stroke(); }
    const pp = P.vehicle ? P.vehicle.pos : P.pos; const S = px * dpr;
    c.translate(pp.x, pp.z); c.rotate(-P.heading + Math.PI); c.fillStyle = '#fff'; c.strokeStyle = '#140c26'; c.lineWidth = 3 * S; c.beginPath(); c.moveTo(0, -15 * S); c.lineTo(10 * S, 11 * S); c.lineTo(0, 6 * S); c.lineTo(-10 * S, 11 * S); c.closePath(); c.fill(); c.stroke();
    c.restore();
    // scale bar
    const m = [50, 100, 250, 500, 1000, 2000, 5000, 10000].find(v => v * k / dpr > 70) || 10000; const bw = m * k;
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(12 * dpr, cv.height - 30 * dpr, bw + 16 * dpr, 20 * dpr); c.fillStyle = '#fff'; c.fillRect(20 * dpr, cv.height - 16 * dpr, bw, 3 * dpr);
    c.font = `600 ${11 * dpr}px Rajdhani, sans-serif`; c.textAlign = 'left'; c.fillText(m >= 1000 ? m / 1000 + ' km' : m + ' m', 22 * dpr, cv.height - 22 * dpr);
  },
};
export { fmt };

// vector OSM roads for the minimap / zoomed big map (only classes <= maxCls; widths in world metres)
const RC = ['#ffc94a', '#ffd970', '#f4f1ea', '#ecebe4', '#e2e0d8', '#cfcdc4', '#bdbbb2', '#b0aea6'];
function drawRoads(c, X, Z, x0, z0, x1, z1, px, maxCls) {
  const { GW, GH, off, items } = NET.grid; const CELL = (META.x1 - META.x0) / GW;
  const cx0 = Math.max(0, Math.floor((x0 - META.x0) / CELL)), cx1 = Math.min(GW - 1, Math.floor((x1 - META.x0) / CELL));
  const cz0 = Math.max(0, Math.floor((z0 - META.z0) / CELL)), cz1 = Math.min(GH - 1, Math.floor((z1 - META.z0) / CELL));
  if ((cx1 - cx0 + 1) * (cz1 - cz0 + 1) > 2500) return;
  const buckets = []; for (let k = 0; k < 8; k++) buckets.push([]);
  const seen = new Set();
  for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) { const cc = cz * GW + cx; for (let k = off[cc]; k < off[cc + 1]; k++) { const s = items[k]; if (seen.has(s)) continue; seen.add(s); const cl = NET.WC[NET.SW[s]]; if (cl <= maxCls && cl < 8) buckets[cl].push(s); } }
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const pass of [0, 1]) for (let cl = 7; cl >= 0; cl--) {
    const L = buckets[cl]; if (!L.length) continue;
    const w = Math.max(NET.WHW[NET.SW[L[0]]] * 2, (cl <= 1 ? 3 : cl <= 3 ? 2.2 : 1.4) * px);
    c.strokeStyle = pass ? RC[cl] : 'rgba(20,16,30,.5)'; c.lineWidth = (pass ? w : w + 2 * px) * (X(1) - X(0));
    c.beginPath(); for (const s of L) { const a = NET.SA[s], b = NET.SB[s]; c.moveTo(X(NET.NX[a]), Z(NET.NZ[a])); c.lineTo(X(NET.NX[b]), Z(NET.NZ[b])); } c.stroke();
  }
  // flyovers on top in orange
  c.strokeStyle = '#ff9d3a'; c.beginPath(); let any = false;
  for (let cl = 0; cl <= Math.min(4, maxCls); cl++) for (const s of buckets[cl]) { const a = NET.SA[s], b = NET.SB[s]; if (NET.NE[a] > 2 && NET.NE[b] > 2) { any = true; c.moveTo(X(NET.NX[a]), Z(NET.NZ[a])); c.lineTo(X(NET.NX[b]), Z(NET.NZ[b])); } }
  if (any) { c.lineWidth = 8 * (X(1) - X(0)); c.stroke(); }
}
