// Real online multiplayer: serverless WebRTC mesh rooms (max 10 players) via Trystero.
// Signalling goes over public Nostr relays (encrypted); gameplay data then flows
// browser-to-browser. A shared "lobby" room advertises public rooms and friend presence.
import * as THREE from 'three';
import { G } from './state.js';
import { Actor } from './actors.js';
import { Vehicle, SPECS } from './vehicle.js';
import { LOOKS } from './human.js';
import { Store } from './store.js';

const APP = 'sonapur-game-v3';
const MAX = 10;
const TURN = [
  { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' },
];
const RTC = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
const WEAP = ['fists', 'pistol', 'smg', 'shotgun', 'rifle'];
const COLORS = ['#b3262e', '#1f5fae', '#1f7a4a', '#d48a1a', '#5b2a86', '#222428', '#e8e4da', '#0f8c8c'];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const code6 = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 6; i++) s += A[Math.random() * A.length | 0]; return s; };

let lib = null;
async function trystero() { if (!lib) lib = await import('./vendor/trystero.mjs'); return lib; }

const me = {
  name: Store.get('name') || ('Player' + (100 + Math.random() * 900 | 0)),
  tag: Store.get('tag') || Math.random().toString(36).slice(2, 7).toUpperCase(),
  g: Store.get('g') || 'm', col: Store.get('col') || COLORS[Math.random() * COLORS.length | 0],
};
Store.set('tag', me.tag);
let friends = Store.get('friends', []); // [{name, tag}]

const N = {
  room: null, code: null, title: '', pub: true, pvp: true, selfId: null, peers: new Map(), // peerId -> remote
  sendT: 0, worldT: 0, act: {}, chat: [], lobby: null, lobbyAd: null, ads: {}, status: 'offline', hostId: null,
};

function lookFor(p) {
  const base = p.g === 'f' ? LOOKS.riya : LOOKS.arjun;
  return { ...base, tc: p.col || base.tc, inner: base.inner };
}

class Remote {
  constructor(peerId) { this.id = peerId; this.buf = []; this.prof = null; this.actor = null; this.car = null; this.carKey = ''; this.last = performance.now(); }
  ensureActor() {
    if (this.actor && !this.actor.removed) return;
    const s = this.buf[this.buf.length - 1]; const x = s ? s.x : G.player.pos.x, z = s ? s.z : G.player.pos.z;
    const a = new Actor('remote', lookFor(this.prof || { g: 'm' }), x, z, { hp: 100, name: this.prof?.name || 'Dost', lite: false });
    a.persistent = true; a.net = this; a.friendly = !N.pvp;
    a.damage = (d, src, from) => { // hits on a remote are authoritative on their owner
      if (from !== G.player || !N.pvp || a.dead) return;
      a.hurtT = 0.25; N.act.ev?.send({ k: 'hit', to: this.id, d: Math.round(d), src }, { target: this.id }).catch(() => { });
    };
    this.actor = a;
  }
  ensureCar(s) {
    const key = s.v ? s.v.t + '|' + s.v.c : '';
    if (key === this.carKey) return;
    if (this.car) { this.car.remove(); this.car = null; }
    this.carKey = key;
    if (!s.v || !SPECS[s.v.t]) return;
    const v = new Vehicle(s.v.t, s.x, s.z, s.h, s.v.c);
    v.persistent = true; v.noEnter = true; v.driver = 'net'; v.net = this; v.ai = { update() { } };
    v.damage = (d, src) => { if (src === 'player' && N.pvp) N.act.ev?.send({ k: 'vhit', to: this.id, d: Math.round(d) }, { target: this.id }).catch(() => { }); };
    this.car = v;
  }
  push(s) { s.rt = performance.now(); this.buf.push(s); if (this.buf.length > 30) this.buf.shift(); this.last = s.rt; }
  update(dt) {
    if (!this.buf.length) return;
    this.ensureActor();
    const t = performance.now() - 130; // interpolation delay
    let a = this.buf[0], b = this.buf[this.buf.length - 1];
    for (let i = this.buf.length - 1; i > 0; i--) if (this.buf[i - 1].rt <= t) { a = this.buf[i - 1]; b = this.buf[i]; break; }
    let k = b.rt === a.rt ? 1 : (t - a.rt) / (b.rt - a.rt);
    k = Math.max(0, Math.min(1.6, k)); // short extrapolation when packets are late
    const lerp = (p, q) => p + (q - p) * k;
    let dh = b.h - a.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    const x = lerp(a.x, b.x), y = lerp(a.y, b.y), z = lerp(a.z, b.z), h = a.h + dh * k;
    this.ensureCar(b);
    const A = this.actor;
    if (this.car) {
      const v = this.car; v.pos.set(x, y, z); v.heading = h; v.speed = b.v.sp; v.steer = b.v.st; v.sirenOn = !!b.v.sr;
      v.mesh.rotation.set(0, h, 0);
      for (const w of v.wheels) { const spin = v.speed * dt / 0.36; w.children[0].rotation.x += spin; w.children[1].rotation.x += spin; w.rotation.y = w.userData.front ? v.steer * -0.45 : 0; }
      A.pos.set(x, y + 0.4, z); A.vehicle = v; A.mesh.visible = false;
    } else {
      A.vehicle = null; A.pos.set(x, y, z); A.heading = h;
      A.anim.speed = b.sp; A.anim.aim = !!(b.f & 1); A.anim.air = !!(b.f & 2); A.anim.swim = !!(b.f & 4);
      A.anim.twoHand = b.w >= 2; if (b.f & 16) A.anim.punch = 1;
    }
    const dead = !!(b.f & 8); if (dead !== A.dead) { A.dead = dead; A.anim.dead = dead; A.anim.fallDir = 1; }
    A.hp = b.hp; const wn = WEAP[b.w] || 'fists'; if (A.weapon !== wn) A.setWeapon(wn);
    A.friendly = !N.pvp;
  }
  dispose() { if (this.actor) this.actor.remove(); if (this.car) this.car.remove(); this.actor = this.car = null; }
}

function snapshot() {
  const P = G.player; if (!P) return null;
  const v = P.vehicle; const o = v ? v.pos : P.pos;
  const f = (P.anim.aim ? 1 : 0) | (P.air ? 2 : 0) | (P.swim ? 4 : 0) | (P.dead ? 8 : 0) | (P.anim.punch > 0.6 ? 16 : 0);
  const s = { x: +o.x.toFixed(2), y: +o.y.toFixed(2), z: +o.z.toFixed(2), h: +(v ? v.heading : P.heading).toFixed(3), sp: +(P.anim.speed || 0).toFixed(2), f, w: Math.max(0, WEAP.indexOf(P.weapon)), hp: Math.round(P.hp) };
  if (v) s.v = { t: v.type, c: v.color, sp: +v.speed.toFixed(2), st: +(v.steer || 0).toFixed(2), sr: v.sirenOn ? 1 : 0 };
  return s;
}

function addChat(who, text, sys = false) {
  N.chat.push({ who, text, sys, t: performance.now() }); if (N.chat.length > 40) N.chat.shift();
  renderChat();
}
function renderChat() {
  const box = $('net-chat'); if (!box) return;
  const now = performance.now();
  const recent = N.chat.filter(m => now - m.t < 14000).slice(-5);
  box.innerHTML = recent.map(m => `<div class="${m.sys ? 'sys' : ''}"><b>${esc(m.who)}</b> ${esc(m.text)}</div>`).join('');
  box.classList.toggle('hidden', !N.room || !recent.length);
  const log = $('net-log'); if (log) { log.innerHTML = N.chat.slice(-30).map(m => `<div class="${m.sys ? 'sys' : ''}"><b>${esc(m.who)}</b> ${esc(m.text)}</div>`).join(''); log.scrollTop = 1e6; }
}

function computeHost() {
  const ids = [N.selfId, ...N.peers.keys()].filter(Boolean).sort();
  N.hostId = ids[0] || null;
  return N.hostId === N.selfId;
}

export const Net = {
  me, get friends() { return friends; }, N,
  get online() { return !!N.room; },
  get count() { return N.room ? 1 + N.peers.size : 0; },
  isHost() { return N.room && N.hostId === N.selfId; },

  async join(code, opts = {}) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (!code) return;
    await this.leave(true);
    N.status = 'connecting'; N.code = code; N.title = opts.title || ('Room ' + code); N.pub = opts.pub ?? true; N.pvp = opts.pvp ?? true; N.creator = !!opts.creator;
    this.renderPanel();
    let L; try { L = await trystero(); } catch (e) { N.status = 'error'; G.ui?.toast('Network library load nahi hui', 'warn'); this.renderPanel(); return; }
    const room = L.joinRoom({ appId: APP, identity: 'none', maxUsers: MAX, turnConfig: TURN, rtcConfig: RTC }, 'room-' + code);
    N.room = room;
    room.onError((err) => {
      if (err && err.code === 'room-full') { G.ui?.toast('Room full hai (max 10)', 'warn'); this.leave(); }
      else console.warn('net', err);
    });
    const st = room.makeAction('st'), ev = room.makeAction('ev'), ch = room.makeAction('ch'), pf = room.makeAction('pf'), wd = room.makeAction('wd');
    N.act = { st, ev, ch, pf, wd };
    try { N.selfId = (await room.getSelf()).peerId; } catch (e) { N.selfId = 'self'; }
    const prof = () => ({ name: me.name, tag: me.tag, g: me.g, col: me.col, title: N.title, pub: N.pub, pvp: N.pvp, cr: N.creator });
    room.onPeerJoin(({ peerId }) => {
      if (!N.peers.has(peerId)) N.peers.set(peerId, new Remote(peerId));
      pf.send(prof(), { target: peerId }).catch(() => { });
      computeHost(); if (this.isHost()) this.sendWorld(peerId);
      this.renderPanel();
    });
    room.onPeerLeave(({ peerId }) => {
      const r = N.peers.get(peerId); if (r) { addChat(r.prof?.name || 'Dost', 'room chhod gaya', true); r.dispose(); N.peers.delete(peerId); }
      computeHost(); this.renderPanel();
    });
    pf.onMessage((p, { peerId }) => {
      let r = N.peers.get(peerId); if (!r) { r = new Remote(peerId); N.peers.set(peerId, r); }
      const first = !r.prof; r.prof = { name: String(p.name || 'Dost').slice(0, 16), tag: String(p.tag || '').slice(0, 6), g: p.g === 'f' ? 'f' : 'm', col: /^#[0-9a-f]{6}$/i.test(p.col) ? p.col : '#888888' };
      if (r.actor) { r.actor.remove(); r.actor = null; }
      // room settings come from the host
      computeHost(); if (p.cr && !N.creator) { N.pvp = !!p.pvp; if (p.title) N.title = String(p.title).slice(0, 24); N.pub = !!p.pub; }
      if (first) { addChat(r.prof.name, 'room me aaya', true); G.audio?.ui?.(); }
      this.renderPanel();
    });
    st.onMessage((s, { peerId }) => {
      if (!s || typeof s.x !== 'number' || !isFinite(s.x) || !isFinite(s.z)) return;
      let r = N.peers.get(peerId); if (!r) { r = new Remote(peerId); N.peers.set(peerId, r); }
      r.push(s);
    });
    ev.onMessage((e, { peerId }) => this.onEvent(e, peerId));
    ch.onMessage((m, { peerId }) => { const r = N.peers.get(peerId); addChat(r?.prof?.name || 'Dost', String(m).slice(0, 140)); G.audio?.ui?.(); });
    wd.onMessage((w, { peerId }) => {
      computeHost(); if (peerId !== N.hostId) return;
      if (typeof w.clock === 'number') { let d = w.clock - G.clock; if (d > 720) d -= 1440; if (d < -720) d += 1440; if (Math.abs(d) > 20) G.clock = w.clock; else G.clock += d * 0.5; }
      if (typeof w.day === 'number') G.day = w.day;
      G.weatherSys?.netApply(w.wx);
    });
    clearInterval(N.sendIv); N.sendIv = setInterval(() => { if (N.room && N.act.st && N.peers.size) { const s = snapshot(); if (s) N.act.st.send(s).catch(() => { }); } }, 100); // 10 Hz, independent of frame rate
    N.status = 'online'; computeHost();
    addChat('Room ' + code, 'join ho gaye — invite code share karo', true);
    G.ui?.toast('Online: room ' + code, 'ok');
    this.advertise();
    this.renderPanel();
  },
  async leave(silent = false) {
    if (!N.room) return;
    const r = N.room; N.room = null; clearInterval(N.sendIv);
    for (const p of N.peers.values()) p.dispose(); N.peers.clear();
    try { await r.leave(); } catch (e) { }
    N.status = 'offline'; N.code = null; N.act = {}; if (G.weatherSys) G.weatherSys.netLock = false;
    this.advertise();
    if (!silent) G.ui?.toast('Online room chhod diya', 'info');
    this.renderPanel(); renderChat();
  },
  sendWorld(target) {
    if (!N.act.wd) return;
    const w = { clock: G.clock, day: G.day, wx: G.weatherSys?.netGet() };
    N.act.wd.send(w, target ? { target } : undefined).catch(() => { });
  },
  onEvent(e, peerId) {
    if (!e || typeof e !== 'object') return;
    const r = N.peers.get(peerId); const who = r?.prof?.name || 'Dost';
    if (e.k === 'shot' && Array.isArray(e.a) && e.a.length === 6) {
      const [ax, ay, az, bx, by, bz] = e.a.map(Number); if (![ax, ay, az, bx, by, bz].every(isFinite)) return;
      G.fx?.tracer(ax, ay, az, bx, by, bz); G.fx?.impact(bx, by, bz);
      const d = Math.hypot(ax - G.player.pos.x, az - G.player.pos.z); G.audio?.shot(WEAP[e.w] || 'pistol', Math.min(1, d / 120));
      if (r?.actor) { r.actor.anim.aim = true; }
    } else if (e.k === 'hit' && e.to === N.selfId && N.pvp) {
      const P = G.player; if (P.dead) return;
      const d = Math.max(0, Math.min(140, +e.d || 0));
      P.damage(d, e.src === 'punch' ? 'punch' : 'shot', r?.actor || null); G.shake = Math.max(G.shake || 0, 0.2);
      if (P.dead) { N.act.ev?.send({ k: 'kill', by: peerId, v: N.selfId }).catch(() => { }); addChat(who, 'ne aapko gira diya', true); }
    } else if (e.k === 'vhit' && e.to === N.selfId && N.pvp) {
      const v = G.player.vehicle; if (v) { v.hp -= Math.max(0, Math.min(80, +e.d || 0)); v.lastHitBy = 'net'; }
    } else if (e.k === 'kill') {
      const killer = e.by === N.selfId ? me.name : (N.peers.get(e.by)?.prof?.name || 'Dost');
      const victim = e.v === N.selfId ? me.name : (N.peers.get(e.v)?.prof?.name || 'Dost');
      if (e.by === N.selfId) { G.ui?.toast('Aapne ' + victim + ' ko gira diya', 'ok'); G.game?.addMoney(500, true); }
      else addChat(killer, '→ ' + victim, true);
    } else if (e.k === 'tp' && e.to === N.selfId) {
      // "come to me" request from a friend
      addChat(who, 'aapko bula raha hai — map par hara blip dekho', true); if (r?.buf.length) { const s = r.buf[r.buf.length - 1]; G.waypoint = { x: s.x, z: s.z }; }
    }
  },
  shot(w, m, ex, ey, ez) {
    if (!N.room || !N.act.ev || ex === undefined) return;
    N.act.ev.send({ k: 'shot', w: Math.max(0, WEAP.indexOf(w)), a: [m.x, m.y, m.z, ex, ey, ez].map(v => +(+v).toFixed(2)) }).catch(() => { });
  },
  say(text) {
    text = String(text || '').trim().slice(0, 140); if (!text || !N.act.ch) return;
    N.act.ch.send(text).catch(() => { }); addChat(me.name, text);
  },
  update(dt) {
    if (N.room && G.player) {
      N.worldT -= G.realDt || dt;
      if (N.worldT <= 0) { N.worldT = 3; if (computeHost() && N.peers.size) this.sendWorld(); }
      const now = performance.now();
      for (const r of N.peers.values()) {
        if (now - r.last > 15000 && r.buf.length) { r.dispose(); r.buf = []; continue; }
        r.update(dt);
      }
      if (((now / 1000) | 0) % 2 === 0) renderChat();
    }
    N.adT = (N.adT || 0) - (G.realDt || dt);
    if (N.adT <= 0) { N.adT = 5; if (N.lobby) this.advertise(); }
  },
  blips() {
    const out = [];
    for (const r of N.peers.values()) { const s = r.buf[r.buf.length - 1]; if (!s) continue; out.push({ x: s.x, z: s.z, c: '#39ff88', s: 4, icon: '●', label: (r.prof?.name || 'Dost') + (s.v ? ' (gaadi)' : ''), cat: 'net' }); }
    return out;
  },

  // ---------------------------------------------------------------- lobby (public rooms + friends online)
  async lobbyOn() {
    if (N.lobby) return;
    let L; try { L = await trystero(); } catch (e) { return; }
    const lobby = L.joinRoom({ appId: APP, identity: 'none', turnConfig: TURN, rtcConfig: RTC, use: [L.scale()] }, 'lobby');
    N.lobby = lobby; N.lobbyAd = lobby.makeAction('ad');
    N.lobbyAd.onMessage((ad, { peerId }) => { if (ad && typeof ad === 'object') { ad.t = performance.now(); N.ads[peerId] = ad; this.renderPanel(); } });
    lobby.onPeerJoin(() => this.advertise());
    lobby.onPeerLeave(({ peerId }) => { delete N.ads[peerId]; this.renderPanel(); });
    this.advertise();
  },
  lobbyOff() { if (N.lobby && !N.room) { N.lobby.leave().catch(() => { }); N.lobby = null; N.ads = {}; } },
  advertise() {
    if (!N.lobbyAd) return;
    const ad = { name: me.name, tag: me.tag, room: N.room ? { code: N.code, title: N.title, n: this.count, pub: N.pub, pvp: N.pvp, host: this.isHost() } : null };
    N.lobbyAd.send(ad).catch(() => { });
  },
  rooms() {
    const now = performance.now(), m = new Map();
    for (const ad of Object.values(N.ads)) {
      if (now - ad.t > 20000 || !ad.room || !ad.room.pub || typeof ad.room.code !== 'string') continue;
      const c = ad.room.code; const cur = m.get(c);
      if (!cur || ad.room.n > cur.n) m.set(c, { code: c, title: String(ad.room.title || c).slice(0, 24), n: Math.min(MAX, +ad.room.n || 1), pvp: !!ad.room.pvp });
    }
    return [...m.values()].filter(r => r.code !== N.code).sort((a, b) => b.n - a.n).slice(0, 20);
  },
  friendsOnline() {
    const now = performance.now(), on = {};
    for (const ad of Object.values(N.ads)) if (now - ad.t < 20000 && ad.tag) on[ad.tag] = ad;
    return friends.map(f => ({ ...f, ad: on[f.tag] || null }));
  },
  addFriend(name, tag) { if (!tag || friends.some(f => f.tag === tag)) return; friends.push({ name, tag }); Store.set('friends', friends); G.ui?.toast(name + ' ab aapka dost hai', 'ok'); this.renderPanel(); },
  removeFriend(tag) { friends = friends.filter(f => f.tag !== tag); Store.set('friends', friends); this.renderPanel(); },
  callFriend(peerId) { N.act.ev?.send({ k: 'tp', to: peerId }, { target: peerId }).catch(() => { }); G.ui?.toast('Bula liya', 'ok'); },

  // ---------------------------------------------------------------- UI
  open() {
    if (G.mode !== 'play' && G.mode !== 'dialogue') return;
    G.ui.overlay = 'netview'; $('netview').classList.remove('hidden'); G.paused = !N.room; // online rooms keep running
    this.lobbyOn(); this.renderPanel();
  },
  close() { $('netview').classList.add('hidden'); G.ui.overlay = null; G.paused = false; this.lobbyOff(); },
  renderPanel() {
    const el = $('net-body'); if (!el || $('netview').classList.contains('hidden')) return;
    const inRoom = !!N.room;
    const rooms = this.rooms(), fr = this.friendsOnline();
    const players = [...N.peers.values()].filter(r => r.prof);
    let h = '';
    h += `<div class="net-me"><label>Naam <input id="net-name" maxlength="14" value="${esc(me.name)}"></label>
      <span class="net-tag">ID #${esc(me.tag)}</span>
      <span class="net-g"><button data-ng="m" class="${me.g === 'm' ? 'on' : ''}">Ladka</button><button data-ng="f" class="${me.g === 'f' ? 'on' : ''}">Ladki</button></span>
      <span class="net-cols">${COLORS.map(c => `<button data-nc="${c}" style="background:${c}" class="${me.col === c ? 'on' : ''}" aria-label="Rang"></button>`).join('')}</span></div>`;
    if (inRoom) {
      h += `<div class="net-room"><div class="net-rt"><b>${esc(N.title)}</b> <span class="pill">${this.count}/${MAX}</span> <span class="pill">${N.pvp ? 'PvP ON' : 'PvP OFF'}</span> <span class="pill">${N.status === 'online' ? (this.isHost() ? 'Aap host ho' : 'Joined') : 'Connecting…'}</span></div>
        <div class="net-code">Invite code: <b>${esc(N.code)}</b> <button class="btn-ghost sm" data-ncopy>Link copy karo</button> <button class="btn-ghost sm danger" data-nleave>Room chhodo</button></div>
        <div class="net-list">${players.length ? players.map(r => `<div class="net-row"><i style="background:${esc(r.prof.col)}"></i><b>${esc(r.prof.name)}</b><small>#${esc(r.prof.tag)}</small>
          ${friends.some(f => f.tag === r.prof.tag) ? '<span class="pill">Dost</span>' : `<button class="btn-ghost sm" data-nadd="${esc(r.prof.tag)}" data-nname="${esc(r.prof.name)}">+ Dost</button>`}
          <button class="btn-ghost sm" data-ncall="${esc(r.id)}">Bulao</button></div>`).join('') : '<div class="muted">Abhi aap akele ho. Code dosto ko bhejo — 10 log tak ek hi sheher me.</div>'}</div>
        <div class="net-chatbox"><div id="net-log" class="net-log"></div><form id="net-say"><input id="net-msg" maxlength="140" placeholder="Message likho…"><button class="btn-primary sm">Bhejo</button></form></div></div>`;
    } else {
      h += `<div class="net-create"><h4>Naya room banao</h4>
        <input id="net-title" maxlength="22" placeholder="Room ka naam (jaise: Kota Boys)">
        <label class="chk"><input type="checkbox" id="net-pub" checked> Public (sabko list me dikhe)</label>
        <label class="chk"><input type="checkbox" id="net-pvp" checked> PvP (ek dusre ko maar sakte ho)</label>
        <button class="btn-primary" data-ncreate>Room banao</button></div>
        <div class="net-joinc"><h4>Code se join karo</h4><input id="net-code" maxlength="8" placeholder="ABC123"><button class="btn-primary" data-njoin>Join</button></div>`;
    }
    h += `<div class="net-cols2"><div><h4>Public rooms</h4>${rooms.length ? rooms.map(r => `<div class="net-row"><b>${esc(r.title)}</b><span class="pill">${r.n}/${MAX}</span>${r.pvp ? '<span class="pill">PvP</span>' : ''}<button class="btn-ghost sm" data-njoinr="${esc(r.code)}" ${r.n >= MAX ? 'disabled' : ''}>${r.n >= MAX ? 'Full' : 'Join'}</button></div>`).join('') : '<div class="muted">Koi public room nahi mila (lobby se jud rahe hain…). Khud banao.</div>'}</div>
      <div><h4>Dost (${fr.length})</h4>${fr.length ? fr.map(f => `<div class="net-row"><i class="${f.ad ? 'on' : ''}"></i><b>${esc(f.name)}</b><small>#${esc(f.tag)}</small>${f.ad?.room ? `<button class="btn-ghost sm" data-njoinr="${esc(f.ad.room.code)}">Unke paas jao</button>` : `<small>${f.ad ? 'Online' : 'Offline'}</small>`}<button class="btn-ghost sm" data-nrm="${esc(f.tag)}" aria-label="Hatao">✕</button></div>`).join('') : '<div class="muted">Room me milne waale players ko "+ Dost" karo.</div>'}</div></div>`;
    h += `<div class="net-note">Serverless P2P (WebRTC). Ek room me max 10 players. Har player apna mission/paisa khud rakhta hai; sheher, time aur mausam host se sync hote hain.</div>`;
    el.innerHTML = h;
    renderChat();
    const q = (s) => el.querySelector(s);
    q('#net-name')?.addEventListener('change', (e) => { me.name = (e.target.value.trim() || me.name).slice(0, 14); Store.set('name', me.name); this.reprofile(); });
    el.querySelectorAll('[data-ng]').forEach(b => b.addEventListener('click', () => { me.g = b.dataset.ng; Store.set('g', me.g); this.reprofile(); this.renderPanel(); }));
    el.querySelectorAll('[data-nc]').forEach(b => b.addEventListener('click', () => { me.col = b.dataset.nc; Store.set('col', me.col); this.reprofile(); this.renderPanel(); }));
    q('[data-ncreate]')?.addEventListener('click', () => this.join(code6(), { title: q('#net-title').value.trim() || (me.name + ' ka room'), pub: q('#net-pub').checked, pvp: q('#net-pvp').checked, creator: true }));
    q('[data-njoin]')?.addEventListener('click', () => this.join(q('#net-code').value));
    el.querySelectorAll('[data-njoinr]').forEach(b => b.addEventListener('click', () => this.join(b.dataset.njoinr)));
    q('[data-nleave]')?.addEventListener('click', () => this.leave());
    q('[data-ncopy]')?.addEventListener('click', () => { const u = location.href.split('#')[0].split('?')[0] + '?room=' + N.code; try { navigator.clipboard.writeText(u); G.ui?.toast('Invite link copy ho gaya', 'ok'); } catch (e) { G.ui?.toast('Code: ' + N.code, 'info'); } });
    el.querySelectorAll('[data-nadd]').forEach(b => b.addEventListener('click', () => this.addFriend(b.dataset.nname, b.dataset.nadd)));
    el.querySelectorAll('[data-nrm]').forEach(b => b.addEventListener('click', () => this.removeFriend(b.dataset.nrm)));
    el.querySelectorAll('[data-ncall]').forEach(b => b.addEventListener('click', () => this.callFriend(b.dataset.ncall)));
    q('#net-say')?.addEventListener('submit', (e) => { e.preventDefault(); const i = q('#net-msg'); this.say(i.value); i.value = ''; });
  },
  reprofile() { if (N.act.pf) N.act.pf.send({ name: me.name, tag: me.tag, g: me.g, col: me.col, title: N.title, pub: N.pub, pvp: N.pvp, cr: N.creator }).catch(() => { }); this.advertise(); },
  init() {
    G.net = this;
    $('net-close')?.addEventListener('click', () => this.close());
    const qp = new URLSearchParams(location.search).get('room');
    if (qp) setTimeout(() => { this.join(qp); }, 1500);
  },
};
