// v6 phone apps: Zaika (food delivery, Zomato-style parody), Savaari (bike/auto/cab hailing, Rapido/Ola-style parody)
// and AI Settings (NPC brain key). Delivery riders and cabs physically drive to the player on the road network.
import * as THREE from 'three';
import { G } from './state.js';
import { NET } from './world/net.js';
import { groundAt } from './city.js';
import { Vehicle } from './vehicle.js';
import { RoadDriver, laneSpawnNear } from './traffic.js';
import { Actor } from './actors.js';
import { PLACES } from './places.js';
import { pay, SFX } from './lifesim.js';
import { settingsHTML, bindSettings } from './npcai.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
const R = (a) => a[Math.floor(Math.random() * a.length)];
const NAMES = ['Ramesh', 'Sonu', 'Imran', 'Vikas', 'Gurpreet', 'Deepak', 'Salman', 'Anil', 'Manoj', 'Rahul', 'Aakash', 'Sandeep'];
const plate = () => `DL ${1 + Math.floor(Math.random() * 13)}${R(['C', 'S', 'R', 'E', 'P'])}${R(['A', 'B', 'D', 'K', 'T', 'W'])} ${1000 + Math.floor(Math.random() * 9000)}`;
const ppos = () => { const P = G.player; return P.vehicle ? P.vehicle.pos : P.pos; };

function shell(title, html) {
  $('phone-home').classList.add('hidden'); $('phone-app').classList.remove('hidden'); $('ph-apptitle').textContent = title; G.ui.tab = 'v6';
  const b = $('phone-body'); b.innerHTML = `<div class="v6app">${html}</div>`; return b;
}
const CSS = `.v6app{font-family:inherit}.v6app .row{display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;margin:5px 0;padding:10px;border-radius:10px;border:1px solid #ffffff1c;background:#ffffff0d;color:#fff;font:600 14px Rajdhani,system-ui,sans-serif;text-align:left}
.v6app .row small{opacity:.7;font-weight:500}.v6app .hd{font:700 18px Teko,Rajdhani,sans-serif;margin:8px 0 2px;color:#ffd166}.v6app .zk{color:#e23744}.v6app .sv{color:#f9d71c}
.v6app .pill{display:inline-block;padding:2px 7px;border-radius:8px;background:#ffffff1a;font-size:12px;margin-left:4px}.v6app .big{font:700 22px Teko,sans-serif}
#v6track{position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:55;background:#111a;backdrop-filter:blur(6px);border:1px solid #fff3;border-radius:12px;padding:7px 12px;color:#fff;font:600 13px Rajdhani,system-ui,sans-serif;display:none;max-width:92vw;text-align:center}
#v6track button{margin-left:8px;padding:4px 10px;border-radius:8px;border:0;background:#f9d71c;color:#111;font-weight:700}`;

// ------------------------------------------------------------------ data
const RESTS = [
  { n: 'Moti Mahal Delux', c: 'North Indian', r: 4.3, m: [['Butter Chicken + 2 Naan', 420], ['Dal Makhani + Jeera Rice', 290], ['Paneer Tikka', 320]] },
  { n: 'Haldiram\'s', c: 'Mithai · Chaat', r: 4.2, m: [['Raj Kachori', 160], ['Chole Bhature', 190], ['Rasmalai (2)', 120]] },
  { n: 'Sagar Ratna', c: 'South Indian', r: 4.1, m: [['Masala Dosa', 210], ['Idli Vada Combo', 180], ['Filter Coffee', 90]] },
  { n: 'Karim\'s', c: 'Mughlai', r: 4.4, m: [['Mutton Korma + Roomali', 480], ['Seekh Kebab (4)', 340], ['Chicken Biryani', 360]] },
  { n: 'Om Prakash Chhole Kulche', c: 'Street food', r: 4.0, m: [['Chhole Kulche', 90], ['Lassi', 70], ['Aloo Tikki', 70]] },
  { n: 'Pizza Galli', c: 'Fast food', r: 3.9, m: [['Paneer Pizza Medium', 349], ['Veg Burger + Fries', 199], ['Cold Coffee', 129]] },
  { n: 'Wow! Momo Wala', c: 'Momos · Chinese', r: 4.0, m: [['Steam Momos (8)', 120], ['Fried Momos (8)', 140], ['Chowmein', 130]] },
];
const RIDES = [
  { k: 'bike', n: 'Bike Taxi', v: ['bike_splendor', 'bike_passion', 'scooter_activa'], base: 25, km: 7, seats: 1, ic: '🏍' },
  { k: 'auto', n: 'Auto', v: ['rickshaw'], base: 35, km: 11, seats: 3, ic: '🛺' },
  { k: 'mini', n: 'Cab Mini', v: ['hatch_wagonr', 'hatch_swift', 'hatch_celerio'], base: 60, km: 14, seats: 4, ic: '🚗' },
  { k: 'sedan', n: 'Cab Sedan', v: ['sedan_dzire', 'sedan_aura'], base: 80, km: 17, seats: 4, ic: '🚘' },
  { k: 'suv', n: 'Cab XL (SUV)', v: ['muv_ertiga', 'muv_innova', 'suv_scorpio'], base: 120, km: 22, seats: 6, ic: '🚙' },
];

// ------------------------------------------------------------------ job state (one delivery + one ride at a time)
const J = { food: null, ride: null };
let track = null;
function trackUI(html) {
  if (!track) { track = document.createElement('div'); track.id = 'v6track'; document.body.appendChild(track); }
  track.style.display = html ? 'block' : 'none'; if (html) track.innerHTML = html; return track;
}
function spawnOnRoad(type, minD, maxD) {
  const p = ppos(); let s = laneSpawnNear(p.x, p.z, minD, maxD, { ground: true });
  if (!s) s = laneSpawnNear(p.x, p.z, minD * 0.5, maxD * 1.5, { ground: true }); if (!s) return null;
  let v; try { v = new Vehicle(type, s.x, s.z, s.heading); } catch (e) { v = new Vehicle('hatch_swift', s.x, s.z, s.heading); }
  v.pos.y = s.y > 0.3 ? s.y : groundAt(s.x, s.z, s.y + 0.5); v.driver = 'ai'; v.speed = 6; v.persistent = true;
  v.ai = new RoadDriver(v, { seg: s.s, lane: 0, cruise: 13 }); v.ai.dir = s.dir; v.ai.routeTo(p.x, p.z);
  return v;
}
function releaseVehicle(v) { if (!v || v.removed) return; v.persistent = false; v.mission = null; if (!v.ai) { v.ai = new RoadDriver(v, {}); } v.ai.mode = 'traffic'; v.ai.route = []; }

// ------------------------------------------------------------------ Zaika
function openZaika(rest = null) {
  if (J.food) { const f = J.food; const b = shell('Zaika', `<div class="hd zk">Order chal raha hai</div><div class="row"><span>${f.item}<br><small>${f.rest} · rider ${f.rider}</small></span><b>${f.stage}</b></div><p><small>Rider seedha aapki location par aa raha hai. Peeche track bar dekho.</small></p>`); return; }
  if (!rest) {
    shell('Zaika — khana mangao', `<div class="hd zk">Zaika</div><small>Sonapur ke best restaurants · ghar tak delivery</small>` +
      RESTS.map((r, i) => `<button class="row" data-r="${i}"><span>${r.n}<br><small>${r.c} · ${(20 + i * 4)}-${(30 + i * 4)} min</small></span><span class="pill">★ ${r.r}</span></button>`).join(''));
    $('phone-body').querySelectorAll('[data-r]').forEach(b => b.onclick = () => openZaika(RESTS[+b.dataset.r]));
    return;
  }
  const fee = 29;
  shell(rest.n, `<div class="hd zk">${rest.n}</div><small>${rest.c} · Delivery fee ${fmt(fee)}</small>` +
    rest.m.map((m, i) => `<button class="row" data-m="${i}"><span>${m[0]}</span><b>${fmt(m[1])}</b></button>`).join('') + `<button class="row" data-back><span>← Wapas</span></button>`);
  const body = $('phone-body');
  body.querySelector('[data-back]').onclick = () => openZaika();
  body.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
    const m = rest.m[+b.dataset.m]; G.ui.closeOverlay?.('phone');
    const ok = await pay(m[1] + fee, 'Zaika · ' + rest.n); if (!ok) return;
    const v = spawnOnRoad(R(['scooter_activa', 'bike_splendor', 'bike_shine']), 180, 330);
    J.food = { item: m[0], rest: rest.n, rider: R(NAMES), v, t: 0, stage: 'Order confirm', at: { x: ppos().x, z: ppos().z } };
    if (v) { const bx = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), new THREE.MeshStandardMaterial({ color: '#e23744', roughness: 0.6 })); bx.position.set(0, 1.15, -0.55); v.mesh.add(bx); J.food.box = bx; v.mission = 'zaika'; }
    SFX.ting(); G.ui.toast(`Order placed: ${m[0]} — ${J.food.rider} aa raha hai`, 'ok');
  });
}
function updateFood(dt) {
  const f = J.food; if (!f) return; f.t += dt; const p = ppos(); const v = f.v;
  if (f.stage === 'Delivered') return;
  if (!v || v.removed || v.dead) {
    // rider got stuck / crashed -> hand over on foot after a while (never silent)
    if (f.t > 8 && !f.walker) { spawnRider(f, p.x + 2, p.z + 2); }
    return;
  }
  const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z);
  if (Math.hypot(f.at.x - p.x, f.at.z - p.z) > 40 && v.ai) { f.at = { x: p.x, z: p.z }; v.ai.routeTo(p.x, p.z); }
  if (f.stage !== 'Pahunch gaya') {
    if (f.best == null || d < f.best - 4) { f.best = d; f.bestT = f.t; }
    else if (f.t - f.bestT > 15 && d > 60) { const s = laneSpawnNear(p.x, p.z, 45, 80, { ground: true }); if (s) { v.pos.set(s.x, groundAt(s.x, s.z, s.y + 1), s.z); v.heading = s.heading; v.speed = 5; v.ai = new RoadDriver(v, { seg: s.s, lane: 0, cruise: 12 }); v.ai.dir = s.dir; v.ai.routeTo(p.x, p.z); } f.best = null; }
    f.stage = d > 120 ? 'Raste mein' : d > 40 ? 'Paas hai' : 'Aa gaya';
    trackUI(`🛵 Zaika · ${f.rider} · ${Math.round(d)} m door`);
    if (d < 18 || f.t > 150) { // arrived (or late fallback: rider drives up)
      if (d >= 18) { v.pos.set(p.x + 6, groundAt(p.x + 6, p.z, p.y + 1), p.z + 3); }
      v.ai = null; v.speed = 0; f.stage = 'Pahunch gaya'; spawnRider(f, v.pos.x + 1.2, v.pos.z + 0.5);
      SFX.ting(); G.ui.toast(`${f.rider}: "Sir, aapka Zaika order aa gaya!"`, 'ok');
    }
  } else trackUI(`🛵 ${f.rider} pahunch gaya — paas jaake "Order lo"`);
}
function spawnRider(f, x, z) {
  const a = new Actor('npc', { g: 'm', skin: '#a8714c', hair: 'Hair_Buzzed', hc: '#120d0b', beard: Math.random() < 0.5, top: 'tee', tc: '#e23744', pants: '#2a2a30', shoes: '#1c1410' }, x, z, { lite: true });
  a.lookAtPlayer = true; a.role = 'delivery'; a.persistent = true; a.name = f.rider; a.personaExtra = `Tu Zaika ka delivery partner ${f.rider} hai. Order: ${f.item} from ${f.rest}. Rating 5 star maangta hai.`;
  const pk = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.25), new THREE.MeshStandardMaterial({ color: '#8a5a2a' })); pk.position.set(0, 1.05, 0.35); a.mesh.add(pk);
  a.anim.ik = [{ side: 'l', p: [0.12, 1.05, 0.38] }, { side: 'r', p: [-0.12, 1.05, 0.38] }];
  f.walker = a; f.stage = 'Pahunch gaya';
}
function takeFood() {
  const f = J.food; if (!f) return;
  if (G.life?.eat) G.life.eat({ name: f.item, free: true });
  G.ui.toast(`${f.rider}: "Enjoy your meal sir, 5 star de dena!"`, 'ok');
  const a = f.walker; if (a) setTimeout(() => { if (!a.removed) a.remove(); }, 2500);
  if (f.v) { if (f.box) f.v.mesh.remove(f.box); releaseVehicle(f.v); }
  J.food = null; trackUI('');
}

// ------------------------------------------------------------------ Savaari
const fare = (r, km) => Math.round(r.base + r.km * km + (G.night > 0.6 ? 0.25 * r.km * km : 0));
function openSavaari(dest = null) {
  if (J.ride) { const r = J.ride; shell('Savaari', `<div class="hd sv">${r.stage}</div><div class="row"><span>${r.ride.n} · ${r.name}<br><small>${r.plate} · OTP ${r.otp}</small></span><b>${fmt(r.fare)}</b></div><button class="row" data-c><span>Ride cancel karo</span></button>`); $('phone-body').querySelector('[data-c]').onclick = () => { cancelRide('Ride cancel kar di'); G.ui.closeOverlay?.('phone'); }; return; }
  const p = ppos();
  if (!dest) {
    const list = PLACES.map(x => ({ x, d: Math.hypot(x.at.x - p.x, x.at.z - p.z) })).filter(o => o.d > 150).sort((a, b) => a.d - b.d);
    shell('Savaari — kahan jaana hai?', `<div class="hd sv">Savaari</div><small>Bike · Auto · Cab — driver aapke paas aayega</small>` +
      list.map((o, i) => `<button class="row" data-d="${i}"><span>${o.x.name}<br><small>${o.x.area || ''}</small></span><small>${(o.d / 1000).toFixed(1)} km</small></button>`).join(''));
    $('phone-body').querySelectorAll('[data-d]').forEach(b => b.onclick = () => openSavaari(list[+b.dataset.d].x));
    return;
  }
  const km = Math.hypot(dest.at.x - p.x, dest.at.z - p.z) * 1.3 / 1000;
  shell('Savaari', `<div class="hd sv">${dest.name}</div><small>${km.toFixed(1)} km · ${G.night > 0.6 ? 'Raat ka 25% extra' : 'Normal fare'}</small>` +
    RIDES.map((r, i) => `<button class="row" data-k="${i}"><span>${r.ic} ${r.n}<br><small>${r.seats} seat · ${Math.max(2, Math.round(km * 2.4))} min</small></span><b>${fmt(fare(r, km))}</b></button>`).join('') + `<button class="row" data-back><span>← Wapas</span></button>`);
  const body = $('phone-body'); body.querySelector('[data-back]').onclick = () => openSavaari();
  body.querySelectorAll('[data-k]').forEach(b => b.onclick = () => book(RIDES[+b.dataset.k], dest, km));
}
function book(ride, dest, km) {
  const why = G.places?.canTaxi?.(); if (why) { G.ui.toast(why, 'warn'); return; }
  G.ui.closeOverlay?.('phone');
  const v = spawnOnRoad(R(ride.v), 150, 300);
  if (!v) { G.ui.toast('Abhi koi driver free nahi — thodi der mein try karo', 'warn'); return; }
  v.mission = 'savaari'; v.lightsOn = G.night > 0.4;
  J.ride = { ride, dest, km, v, fare: fare(ride, km), name: R(NAMES), plate: plate(), otp: String(1000 + Math.floor(Math.random() * 9000)), stage: 'Driver aa raha hai', t: 0, at: { x: ppos().x, z: ppos().z } };
  SFX.ting(); G.ui.toast(`${ride.n} confirm: ${J.ride.name} (${J.ride.plate}) · OTP ${J.ride.otp}`, 'ok');
}
function cancelRide(msg) { const r = J.ride; if (!r) return; if (r.riding) endRide(false); releaseVehicle(r.v); J.ride = null; trackUI(''); G.cineCam = null; if (msg) G.ui.toast(msg, ''); }
function boardRide() {
  const r = J.ride; if (!r || !r.v) return; const v = r.v, P = G.player;
  if (P.vehicle) { G.ui.toast('Pehle apni gaadi se utro', 'warn'); return; }
  r.riding = true; r.stage = 'Safar chal raha hai'; G.riding = r; P.mesh.visible = false;
  v.ai = new RoadDriver(v, { cruise: CRUISE(r) }); v.ai.routeTo(r.dest.at.x, r.dest.at.z); v.persistent = true;
  r.t = 0; r.d0 = Math.hypot(r.dest.at.x - v.pos.x, r.dest.at.z - v.pos.z);
  if (!v.ai.route.length) G.ui.toast('Lamba rasta hai — "Skip" dabake seedha pahuncho', '');
  G.ui.toast(`OTP ${r.otp} bataya — ${r.name}: "Chaliye sir, AC chalu kar du?"`, 'ok');
}
const CRUISE = (r) => r.ride.k === 'auto' ? 11 : r.ride.k === 'bike' ? 14 : 16;
function endRide(arrived) {
  const r = J.ride; if (!r) return; const P = G.player; const v = r.v;
  r.riding = false; G.riding = null; G.cineCam = null; P.mesh.visible = true;
  if (v && !v.removed) {
    const sx = v.pos.x + Math.cos(v.heading) * 1.8, sz = v.pos.z - Math.sin(v.heading) * 1.8;
    P.pos.set(sx, groundAt(sx, sz, v.pos.y + 1) + 0.05, sz); P.vel.set(0, 0); P.vy = 0;
  }
  if (arrived) {
    pay(r.fare, `Savaari · ${r.name}`).then(ok => { if (!ok) { G.game.spend?.(Math.min(G.money, r.fare)); } G.ui.toast(`${r.dest.name} pahunch gaye — ${r.name}: "5 star dena sir!"`, 'ok'); });
    releaseVehicle(v); J.ride = null; trackUI('');
  }
}
async function skipRide() {
  const r = J.ride; if (!r || !r.riding) return; const v = r.v; const d = r.dest.at;
  await G.game.fadeTo(() => {
    let tx = d.x + 6, tz = d.z + 6;
    const s = laneSpawnNear(d.x, d.z, 4, 40, { ground: true }); if (s) { tx = s.x; tz = s.z; v.heading = s.heading; }
    v.pos.set(tx, groundAt(tx, tz, 30) + 0.3, tz); v.speed = 0; v.ai = new RoadDriver(v, {}); G.clock += Math.round(r.km * 2.4);
  }, r.dest.name);
  endRide(true);
}
function updateRide(dt) {
  const r = J.ride; if (!r) return; r.t += dt; const v = r.v, P = G.player, p = ppos();
  if (!v || v.removed || v.dead) { cancelRide('Driver ne ride cancel kar di — dobara book karo'); return; }
  if (!r.riding) {
    const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z);
    if (Math.hypot(r.at.x - p.x, r.at.z - p.z) > 40 && v.ai) { r.at = { x: p.x, z: p.z }; v.ai.routeTo(p.x, p.z); }
    if (r.stage === 'Driver aa raha hai') {
      // stuck in a jam / wrong one-way: hop closer and re-route (every 15 s without progress)
      if (r.best == null || d < r.best - 4) { r.best = d; r.bestT = r.t; }
      else if (r.t - r.bestT > 15 && d > 60) { const s = laneSpawnNear(p.x, p.z, 45, 80, { ground: true }); if (s) { v.pos.set(s.x, groundAt(s.x, s.z, s.y + 1), s.z); v.heading = s.heading; v.speed = 5; v.ai = new RoadDriver(v, { seg: s.s, lane: 0, cruise: 12 }); v.ai.dir = s.dir; v.ai.routeTo(p.x, p.z); } r.best = null; }
      trackUI(`${r.ride.ic} ${r.ride.n} · ${r.name} · ${r.plate} · ${Math.round(d)} m · OTP ${r.otp}`);
      if (d < 16 || r.t > 160) {
        if (d >= 16) { const s = laneSpawnNear(p.x, p.z, 6, 25, { ground: true }); if (s) { v.pos.set(s.x, groundAt(s.x, s.z, s.y + 1), s.z); v.heading = s.heading; } }
        v.ai = null; v.speed = 0; r.stage = 'Driver pahunch gaya'; SFX.ting();
        G.ui.toast(`${r.name}: "Sir main aa gaya, ${r.plate} — OTP bata dijiye"`, 'ok');
      }
    } else trackUI(`${r.ride.ic} ${r.name} wait kar raha hai — gaadi ke paas jaake "Savaari mein baitho"`);
    return;
  }
  // riding: keep player glued to the seat, chase camera, auto-arrive
  P.pos.set(v.pos.x, v.pos.y + 0.2, v.pos.z); P.vel.set(0, 0); P.vy = 0; P.mesh.visible = false;
  const hd = v.heading, back = r.ride.k === 'bike' ? 4.2 : 6.5, up = r.ride.k === 'bike' ? 2.0 : 2.6;
  G.cineCam = { pos: [v.pos.x - Math.sin(hd) * back, v.pos.y + up, v.pos.z - Math.cos(hd) * back], look: [v.pos.x + Math.sin(hd) * 4, v.pos.y + 1.0, v.pos.z + Math.cos(hd) * 4], k: 4, fov: 62 };
  const dd = Math.hypot(r.dest.at.x - v.pos.x, r.dest.at.z - v.pos.z);
  const t = trackUI(`${r.ride.ic} ${r.dest.name} · ${(dd / 1000).toFixed(1)} km baaki · ${fmt(r.fare)} <button data-skip>Skip ⏩</button>`);
  const sb = t.querySelector('[data-skip]'); if (sb && !sb.onclick) sb.onclick = () => skipRide();
  if (dd < 45) { v.ai = null; v.speed = 0; endRide(true); }
  else if (r.t > 6 && v.ai && !v.ai.route.length && v.ai.mode !== 'route') { /* off-route: let player skip */ }
}

// ------------------------------------------------------------------ AI settings app
function openAISettings() {
  const b = shell('AI Settings', settingsHTML());
  bindSettings(b, openAISettings);
}

// ------------------------------------------------------------------ phone icons
function inject() {
  const grid = document.querySelector('#phone-home .ph-grid'); if (!grid || grid.querySelector('[data-v6]')) return;
  const ic = (id, label, bg, svg, fn) => { const b = document.createElement('button'); b.className = 'app-ic'; b.dataset.v6 = id; b.innerHTML = `<span style="background:${bg}"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${svg}</svg></span><small>${label}</small>`; grid.prepend(b); b.addEventListener('click', () => { G.audio?.ui?.(); fn(); }); };
  ic('ai', 'AI Settings', 'linear-gradient(135deg,#20c997,#0b7285)', '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>', openAISettings);
  ic('savaari', 'Savaari', '#f9b81c', '<path d="M5 16l1.5-5h11L19 16M4 16h16v3H4zM7 19v1M17 19v1"/>', () => openSavaari());
  ic('zaika', 'Zaika', '#e23744', '<path d="M4 11h16a8 8 0 0 1-16 0ZM12 3v4M8 5v2M16 5v2"/>', () => openZaika());
}

export const Apps = {
  J,
  init() {
    G.apps = this;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    inject();
    (G.extraOpts ||= []).push(() => {
      const out = [], p = G.player.pos; if (G.player.vehicle) return out;
      const f = J.food; if (f && f.stage === 'Pahunch gaya' && f.walker && Math.hypot(f.walker.pos.x - p.x, f.walker.pos.z - p.z) < 3.2) out.push([`Order lo (${f.item})`, takeFood]);
      const r = J.ride; if (r && !r.riding && r.stage === 'Driver pahunch gaya' && r.v && Math.hypot(r.v.pos.x - p.x, r.v.pos.z - p.z) < 4.5) out.push([`Savaari mein baitho (OTP ${r.otp})`, boardRide]);
      return out;
    });
    // swap old teleport taxi for a real cab booking
    if (G.places && G.places.taxi) {
      G.places.taxi = (k) => { const dest = PLACES.find(x => x.k === k); if (!dest) return; const p = ppos(); book(RIDES[2], dest, Math.hypot(dest.at.x - p.x, dest.at.z - p.z) * 1.3 / 1000); };
    }
  },
  update(dt) { inject(); try { updateFood(dt); updateRide(dt); } catch (e) { console.warn('apps', e); } },
  openZaika, openSavaari, book, skipRide, takeFood, boardRide,
};
