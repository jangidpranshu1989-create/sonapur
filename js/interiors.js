// Walk-in 3D interiors: gym, fashion showroom (Select Citywalk / CP), police station, court, DU college,
// built procedurally in a "pocket" far outside the map. Doors are glowing markers on the real map.
import * as THREE from 'three';
import { G } from './state.js';
import { POI, walkPt, addBox, makeSign, BOUNDS } from './city.js';
import { VENUE, OUTFITS, Venues } from './venues.js';
import { makeHuman, LOOKS } from './human.js';
import { addMarker, Body, L5 } from './lifesim.js';

const fmt = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
const OX = 42000, OZ = 42000; // pocket origin (outside the map; BOUNDS is widened while inside)
let saveB = null;
function widen(on) { if (on) { if (!saveB) saveB = { ...BOUNDS }; BOUNDS.x1 = OX + 2000; BOUNDS.z1 = OZ + 2000; } else if (saveB) { Object.assign(BOUNDS, saveB); saveB = null; } }
const mats = {};
const M = (c, o = {}) => { const k = c + JSON.stringify(o); return mats[k] || (mats[k] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o })); };
function box(g, w, h, d, c, x, y, z, o, solid) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof c === 'string' ? M(c, o) : c); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; g.add(m); if (solid) addBox(g.position.x + x - w / 2, g.position.x + x + w / 2, g.position.z + z - d / 2, g.position.z + z + d / 2, y + h); return m; }
function cyl(g, r, h, c, x, y, z, rx = 0, rz = 0, o) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), M(c, o)); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; g.add(m); return m; }
function sign(g, t, s, bg, fg, x, y, z, ry = 0, w = 4, h = 1) { const m = makeSign(t, s, bg, fg, w, h); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m; }
function light(g, x, y, z, c = '#fff4e0', i = 18, d = 18) { const l = new THREE.PointLight(c, i, d, 1.6); l.position.set(x, y, z); g.add(l); const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.4), new THREE.MeshBasicMaterial({ color: c })); p.position.set(x, 4.45, z); g.add(p); }
// shell: floor + 4 walls (no ceiling for the 3rd-person camera) + door on south wall (z = -D/2)
function shell(g, W, D, floorC, wallC) {
  box(g, W, 0.1, D, floorC, 0, -0.1, 0, { roughness: 0.35 });
  const H = 4.6, t = 0.3;
  box(g, W + t * 2, H, t, wallC, 0, 0, D / 2 + t / 2, {}, true);
  box(g, t, H, D, wallC, -W / 2 - t / 2, 0, 0, {}, true); box(g, t, H, D, wallC, W / 2 + t / 2, 0, 0, {}, true);
  box(g, (W - 2.4) / 2, H, t, wallC, -W / 4 - 0.6, 0, -D / 2 - t / 2, {}, true); box(g, (W - 2.4) / 2, H, t, wallC, W / 4 + 0.6, 0, -D / 2 - t / 2, {}, true);
  box(g, 2.4, H - 3, t, wallC, 0, 3, -D / 2 - t / 2);
  const door = box(g, 2.2, 2.9, 0.08, M('#88ccff', { transparent: true, opacity: 0.35, metalness: 0.5, roughness: 0.1 }), 0, 0, -D / 2 - 0.2);
  addBox(g.position.x - 1.2, g.position.x + 1.2, g.position.z - D / 2 - 0.6, g.position.z - D / 2 - 0.3, 3);
  return door;
}
function staff(g, look, x, z, ry) {
  try { const h = makeHuman(look, true); h.root.position.set(x, 0, z); h.root.rotation.y = ry; g.add(h.root); const a = h.act('Idle_Loop'); a.setEffectiveWeight(1); return h; } catch (e) { return null; }
}

// ------------------------------------------------------------------ room definitions
const ROOMS = {
  gym: {
    name: 'Iron Akhada Gym', W: 18, D: 14, build(g, R) {
      shell(g, R.W, R.D, '#1c1c1e', '#3a3d44');
      box(g, R.W - 0.4, 3, 0.05, M('#cfe0ee', { metalness: 1, roughness: 0.05 }), 0, 0.6, R.D / 2 - 0.05); // mirror wall
      sign(g, 'IRON AKHADA', 'No pain no gain', '#c0392b', '#fff', 0, 3.8, R.D / 2 - 0.12, Math.PI, 5, 1);
      // bench press
      box(g, 0.4, 0.45, 1.6, '#2a2a2e', -5, 0, 2.5, {}, true); box(g, 0.05, 1.2, 0.05, '#888', -5.5, 0, 3.1, { metalness: 0.8 }); box(g, 0.05, 1.2, 0.05, '#888', -4.5, 0, 3.1, { metalness: 0.8 });
      cyl(g, 0.025, 2.0, '#c8c8c8', -5, 1.15, 3.1, 0, Math.PI / 2, { metalness: 0.9, roughness: 0.2 }); for (const sx of [-1, 1]) cyl(g, 0.22, 0.08, '#111', -5 + sx * 0.85, 1.15, 3.1, 0, Math.PI / 2);
      // dumbbell rack
      box(g, 3, 0.7, 0.6, '#444', 0, 0, 5.8, { metalness: 0.4 }, true);
      for (let i = 0; i < 8; i++) { const x = -1.3 + i * 0.37; cyl(g, 0.02, 0.3, '#999', x, 0.78, 5.8, 0, Math.PI / 2, { metalness: 0.8 }); cyl(g, 0.06 + i * 0.006, 0.07, '#111', x - 0.13, 0.78, 5.8, 0, Math.PI / 2); cyl(g, 0.06 + i * 0.006, 0.07, '#111', x + 0.13, 0.78, 5.8, 0, Math.PI / 2); }
      // treadmills
      for (const x of [4, 6.2]) { box(g, 0.9, 0.2, 2, '#222', x, 0, 3, {}, true); R.belts.push(box(g, 0.7, 0.03, 1.8, '#0c0c0c', x, 0.2, 3)); box(g, 0.06, 1.3, 0.06, '#555', x - 0.4, 0.2, 3.9); box(g, 0.06, 1.3, 0.06, '#555', x + 0.4, 0.2, 3.9); box(g, 0.9, 0.3, 0.12, '#333', x, 1.4, 3.9); box(g, 0.5, 0.2, 0.02, M('#33ff99', { emissive: '#22aa66' }), x, 1.45, 3.83); }
      // squat rack
      for (const sx of [-1, 1]) box(g, 0.08, 2.4, 0.08, '#b02a2a', -6.5 + sx * 0.7, 0, -2, { metalness: 0.6 }); cyl(g, 0.025, 2.0, '#c8c8c8', -6.5, 1.5, -2, 0, Math.PI / 2, { metalness: 0.9 });
      box(g, 3, 0.02, 3, '#2d5a3a', 4, 0, -2.5); sign(g, 'KUSHTI', '', '#d35400', '#fff', 4, 2.6, -4.2, 0, 2, 0.6);
      R.npc.push(staff(g, { ...LOOKS.goon, top: 'tee', tc: '#111', pants: '#222', build: 1.15 }, 2.5, -4.5, 0));
      light(g, -4, 4.4, 2); light(g, 4, 4.4, 2); light(g, 0, 4.4, -4);
      R.st = [
        { x: -5, z: 2.0, t: 'Bench press karo (chest + arms)', fn: () => workout('bench', 'Bench press — 4 sets × 10 reps', -5, 2.2) },
        { x: 0, z: 5.0, t: 'Dumbbell curls / press', fn: () => workout('dumbbell', 'Dumbbells — biceps, shoulders', 0, 5) },
        { x: 4, z: 2.6, t: 'Treadmill par daudo (fat burn)', fn: () => workout('treadmill', 'Treadmill — 5 km run', 4, 3) },
        { x: 6.2, z: 2.6, t: 'Treadmill par daudo (fat burn)', fn: () => workout('treadmill', 'Treadmill — 5 km run', 6.2, 3) },
        { x: -6.5, z: -2.6, t: 'Squats (legs)', fn: () => workout('squat', 'Squats — 5 sets', -6.5, -2.2) },
        { x: 2.5, z: -3.6, t: 'Trainer — Membership / Kushti / Protein shake', fn: () => Venues.gym() },
      ];
    },
  },
  fashion: {
    name: 'Fashion Floor', W: 20, D: 14, build(g, R) {
      shell(g, R.W, R.D, '#e9e4dc', '#f4f1ec');
      sign(g, R.label || 'DILLI FASHION', 'Men · Women · Accessories', '#111', '#e8c66a', 0, 3.8, R.D / 2 - 0.12, Math.PI, 6, 1.1);
      const racks = OUTFITS.filter(f => f.price > 0);
      racks.forEach((f, i) => {
        const col = i % 4, row = Math.floor(i / 4); const x = -7 + col * 4.6, z = 4.5 - row * 3.4;
        box(g, 2.4, 0.05, 0.05, '#c0c0c0', x, 1.7, z, { metalness: 0.9, roughness: 0.2 }); box(g, 0.05, 1.7, 0.05, '#c0c0c0', x - 1.15, 0, z, { metalness: 0.9 }); box(g, 0.05, 1.7, 0.05, '#c0c0c0', x + 1.15, 0, z, { metalness: 0.9 });
        for (let k = 0; k < 6; k++) { const c = k % 2 ? f.look.tc : (f.look.inner || f.look.pants); box(g, 0.08, 0.85, 0.55, c, x - 0.9 + k * 0.36, 0.8, z, { roughness: 0.9 }); }
        addBox(g.position.x + x - 1.2, g.position.x + x + 1.2, g.position.z + z - 0.35, g.position.z + z + 0.35, 2);
        sign(g, f.name.split(' (')[0].slice(0, 22), fmt(f.price), '#1d1d1f', '#fff', x, 2.15, z - 0.05, Math.PI, 2.4, 0.42);
        R.st.push({ x, z: z - 1.0, t: `Try karo: ${f.name} (${fmt(f.price)})`, fn: () => tryOn(f) });
      });
      // trial mirror + counter + sunglasses
      box(g, 1.4, 2.4, 0.06, M('#d8e6f0', { metalness: 1, roughness: 0.04 }), 8.5, 0, -4, {}, true); sign(g, 'TRIAL ROOM', '', '#333', '#fff', 8.5, 2.7, -4.05, Math.PI, 1.6, 0.35);
      box(g, 3.2, 1.0, 0.8, '#2b2b2f', -7, 0, -4.5, {}, true); sign(g, 'BILLING', 'DilliPay UPI · Cards · Cash', '#5f259f', '#fff', -7, 2.4, -4.95, 0, 2.6, 0.6);
      box(g, 1.2, 1.0, 0.6, '#111', -2.5, 0, -4.5, {}, true); for (let k = 0; k < 4; k++) box(g, 0.18, 0.05, 0.08, '#0b0b0b', -2.9 + k * 0.27, 1.02, -4.5, { metalness: 0.6, roughness: 0.1 });
      R.npc.push(staff(g, { g: 'f', skin: '#e0b08a', hair: 'Hair_Buns', hc: '#120d0b', top: 'shirt', tc: '#111', pants: '#111', shoes: '#111' }, -7, -5.2, 0));
      R.st.push({ x: -2.5, z: -3.6, t: 'Aviator Sunglasses ₹1,800 / pehno-utaro', fn: () => shades() });
      R.st.push({ x: 8.5, z: -3.0, t: 'Trial mirror — apni almari se pehno', fn: () => Venues.clothes() });
      light(g, -5, 4.4, 3, '#ffffff', 22); light(g, 5, 4.4, 3, '#ffffff', 22); light(g, 0, 4.4, -3, '#fff1d6', 18);
    },
  },
  police: {
    name: 'Police Thana', W: 14, D: 12, build(g, R) {
      shell(g, R.W, R.D, '#9a9486', '#d9cfb8');
      sign(g, 'DELHI POLICE', 'Shanti · Seva · Nyay', '#0b3d91', '#fff', 0, 3.8, R.D / 2 - 0.12, Math.PI, 5, 1);
      box(g, 3.2, 1.0, 1.0, '#5a3d24', 0, 0, 2.5, {}, true); box(g, 0.5, 0.06, 0.35, '#e8e8e0', 0.6, 1.0, 2.5); sign(g, 'FIR / SHIKAYAT', 'Duty Officer', '#7a1a1a', '#fff', 0, 2.3, 1.95, 0, 2.2, 0.5);
      R.npc.push(staff(g, LOOKS.vikram || LOOKS.cop, 0, 3.4, Math.PI));
      for (let i = 0; i < 4; i++) box(g, 1.6, 0.45, 0.5, '#4a4a4a', -5 + i * 0.0, 0, -3 + i * 1.3, {}, true);
      // lock-up
      for (let i = 0; i < 9; i++) cyl(g, 0.025, 3, '#666', 4 + i * 0.3, 1.5, -1.5, 0, 0, { metalness: 0.8 }); box(g, 3, 0.1, 0.1, '#555', 5.2, 2.95, -1.5);
      box(g, 2.6, 0.06, 1.8, '#3a3a3a', 0, 2.2, 5.85, {}); sign(g, 'WANTED', 'Inaam ₹50,000', '#f4e6c0', '#000', -4, 2.3, 5.8, Math.PI, 1.4, 1.2);
      light(g, 0, 4.4, 2, '#f4f7ff', 18); light(g, -4, 4.4, -2, '#f4f7ff', 12);
      R.st = [{ x: 0, z: 1.5, t: 'FIR darj karao / Shikayat', fn: () => G.civic?.firDesk() }];
    },
  },
  court: {
    name: 'District Court', W: 16, D: 16, build(g, R) {
      shell(g, R.W, R.D, '#6b4a2e', '#e8dcc4');
      box(g, 6, 1.6, 1.4, '#4a2e1a', 0, 0, 5.5, {}, true); box(g, 6.4, 0.12, 1.6, '#3a2212', 0, 1.6, 5.5);
      sign(g, 'सत्यमेव जयते', 'District & Sessions Court', '#3a2212', '#e8c66a', 0, 3.6, R.D / 2 - 0.12, Math.PI, 5, 1);
      R.npc.push(staff(g, { g: 'm', skin: '#b98560', hair: 'Hair_SimpleParted', hc: '#5a5a5a', top: 'jacket', tc: '#111', inner: '#fff', pants: '#111', shoes: '#111', long: true }, 0, 6.4, Math.PI));
      box(g, 1.6, 1.1, 1.4, '#4a2e1a', -5, 0, 2.5, {}, true); box(g, 1.6, 1.1, 1.4, '#4a2e1a', 5, 0, 2.5, {}, true);
      for (let r = 0; r < 4; r++) for (const sx of [-1, 1]) box(g, 5, 0.5, 0.5, '#5a3a20', sx * 3.8, 0, -1.5 - r * 1.6, {}, true);
      R.npc.push(staff(g, { g: 'm', skin: '#c99670', hair: 'Hair_SimpleParted', hc: '#120d0b', top: 'jacket', tc: '#0d0d0d', inner: '#fff', pants: '#111', shoes: '#111', long: true }, 3.5, 1.2, Math.PI));
      light(g, 0, 4.4, 4, '#fff1d6', 20); light(g, 0, 4.4, -3, '#fff1d6', 16);
      R.st = [{ x: 0, z: 3.5, t: 'Judge sahab — Case / Bail hearing', fn: () => G.civic?.courtDesk() }, { x: 3.5, z: 0.3, t: 'Vakeel se salah (case status)', fn: () => G.civic?.lawyerTalk() }];
    },
  },
  college: {
    name: 'DU North Campus', W: 20, D: 14, build(g, R) {
      shell(g, R.W, R.D, '#b9ad97', '#efe6d2');
      sign(g, 'UNIVERSITY OF DILLI', 'North Campus · Arts Faculty', '#7a1a1a', '#fff', 0, 3.8, R.D / 2 - 0.12, Math.PI, 6, 1);
      box(g, 5, 1.8, 0.08, '#1f3a2c', -4, 1.1, 6.8); // blackboard
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const x = -7 + c * 2.2, z = 3.5 - r * 1.8; box(g, 1.6, 0.75, 0.6, '#8a5a32', x, 0, z, {}, true); box(g, 1.4, 0.45, 0.4, '#5a3a20', x, 0, z - 0.6); }
      // canteen
      box(g, 4, 1.1, 0.9, '#c0392b', 6, 0, 4.5, {}, true); sign(g, 'CANTEEN', 'Chai · Samosa · Maggi', '#f1c40f', '#111', 6, 2.6, 5.2, Math.PI, 3, 0.6);
      for (let k = 0; k < 3; k++) { cyl(g, 0.6, 0.06, '#ddd', 4.5 + k * 1.8, 0.75, 0.5); cyl(g, 0.05, 0.75, '#777', 4.5 + k * 1.8, 0.37, 0.5); }
      R.npc.push(staff(g, { g: 'm', skin: '#a8754e', hair: 'Hair_Buzzed', hc: '#120d0b', top: 'tee', tc: '#f0f0f0', pants: '#333', shoes: '#222' }, 6, 5.3, Math.PI));
      R.npc.push(staff(g, { g: 'f', skin: '#e0b08a', hair: 'Hair_Long', hc: '#120d0b', top: 'kurta', tc: '#2a9d8f', pants: '#efe9dc', shoes: '#eee' }, -4, 6.2, Math.PI));
      box(g, 2.2, 1.4, 0.06, '#c8a06a', -8.6, 0.8, -3, {}); sign(g, 'NOTICE', 'Admission · Fest · Elections', '#fff', '#111', -8.55, 1.5, -3, Math.PI / 2, 1.8, 1);
      light(g, -4, 4.4, 2); light(g, 5, 4.4, 2); light(g, 0, 4.4, -4);
      R.st = [
        { x: -4, z: 1.6, t: 'Class attend karo (attendance)', fn: () => G.civic?.attend() },
        { x: 6, z: 3.6, t: 'Canteen — chai-samosa', fn: () => G.civic?.canteen() },
        { x: -7.6, z: -3, t: 'Notice board — Admission / Fest / Race', fn: () => G.civic?.noticeBoard() },
      ];
    },
  },
};

// door locations on the real map (snapped to walkable ground in init)
const DOORS = [
  { room: 'gym', at: () => VENUE.gym, label: 'Iron Akhada Gym — andar jao', c: '#ff3d3d' },
  { room: 'fashion', at: () => VENUE.mall, label: 'Select Citywalk — Fashion floor (andar jao)', c: '#ff6fa8', sub: 'SELECT CITYWALK · SAKET' },
  { room: 'fashion', at: () => ({ x: -1080, z: -2150 }), label: 'CP Showroom, Connaught Place — andar jao', c: '#ff6fa8', sub: 'CONNAUGHT PLACE SHOWROOM' },
  { room: 'fashion', at: () => ({ x: 1080, z: 4830 }), label: 'Lajpat Nagar Central Market — kapde (andar jao)', c: '#ff6fa8', sub: 'LAJPAT NAGAR FASHION' },
  { room: 'police', at: () => POI.police, label: 'Police HQ — FIR / Shikayat (andar jao)', c: '#7ad1ff', off: [6, 0] },
  { room: 'police', at: () => ({ x: -1496.6, z: -1874.8 }), label: 'Connaught Place Police Station — andar jao', c: '#7ad1ff' },
  { room: 'police', at: () => ({ x: 1049.6, z: 4942.8 }), label: 'Lajpat Nagar Police Station — andar jao', c: '#7ad1ff' },
  { room: 'court', at: () => ({ x: -1180, z: -6060 }), label: 'Tis Hazari District Court — andar jao', c: '#e8c66a', key: 'tishazari' },
  { room: 'court', at: () => ({ x: -350, z: 10180 }), label: 'Saket District Court — andar jao', c: '#e8c66a', key: 'saket' },
  { room: 'college', at: () => POI.college, label: 'DU North Campus — andar jao', c: '#ffb02e', off: [8, 4] },
];
export const COURTS = [];

// ------------------------------------------------------------------ actions
async function workout(kind, msg, x, z) {
  const E = G.eco || {}; if (!(E.gym >= G.day)) { G.ui.toast('Pehle membership lo (Trainer se baat karo)', 'warn'); Venues.gym(); return; }
  if (G.stamina < 25) { G.ui.toast('Thak gaye ho — protein shake piyo ya aaram karo', 'warn'); return; }
  const P = G.player; const R = I.cur; P.pos.set(R.g.position.x + x, 0.1, R.g.position.z + z);
  await G.game.fadeTo(async () => { Body.workout(kind); G.clock += kind === 'treadmill' ? 35 : 25; G.stamina = Math.max(5, G.stamina - 35); G.hunger = Math.max(0, G.hunger - 12); }, `${msg} · Body: ${Body.status()}`);
}
let trying = null, prevOutfit = null;
async function tryOn(f) {
  const E = G.eco; if (!E) return; if (!trying) prevOutfit = E.outfit; trying = f.id; Venues.applyOutfit(f.id);
  if (E.outfits[f.id]) { G.ui.toast(`${f.name} pehna (aapki almari se)`, 'ok'); trying = null; return; }
  G.ui.openShop(`Trial: ${f.name}`, [
    { name: 'Kharido aur pehne raho', desc: f.desc || 'Naya stock', price: f.price, buy: () => { E.outfits[f.id] = true; if (f.respect) G.respect = Math.min(100, (G.respect || 0) + f.respect); trying = null; Venues.applyOutfit(f.id); G.ui.toast('Naya look: ' + f.name, 'ok'); G.ui.closeOverlay('shop'); } },
    { name: 'Nahi — purane kapde wapas', desc: '', price: 0, buy: () => { revert(); G.ui.closeOverlay('shop'); } },
  ]);
}
function revert() { if (trying && prevOutfit) Venues.applyOutfit(prevOutfit); trying = null; }
function shades() {
  const S = L5();
  if (G.flags.l5shades) { S.specs = !S.specs; G.ui.toast(S.specs ? 'Shades on — swag' : 'Shades utaar diye', 'ok'); return; }
  G.ui.openShop('Sunglass Hut', [{ name: 'Aviator Sunglasses (gold frame)', desc: 'Michael-style shades', price: 1800, buy: () => { G.flags.l5shades = true; S.specs = true; G.ui.toast('Shades pehne', 'ok'); } }]);
}

// ------------------------------------------------------------------ module
const I = {
  cur: null, rooms: {}, ret: null,
  init() {
    G.interiors = this; let i = 0;
    for (const [id, def] of Object.entries(ROOMS)) {
      const g = new THREE.Group(); g.position.set(OX + i * 120, 0, OZ); g.visible = false; G.scene.add(g); i++;
      const R = { id, g, ...def, st: [], npc: [], belts: [] }; R.build(g, R); R.npc = R.npc.filter(Boolean); this.rooms[id] = R;
    }
    for (const d of DOORS) {
      const p = d.at(); if (!p) continue; let x = p.x + (d.off?.[0] || 0), z = p.z + (d.off?.[1] || 0); const w = walkPt(x, z); if (w) { x = w.x; z = w.z; }
      d.x = x; d.z = z; addMarker(x, z, d.c); if (d.key) COURTS.push({ key: d.key, x, z, name: d.label.split(' — ')[0] });
    }
    (G.extraOpts ||= []).unshift((pp, near, onFoot) => this.options(pp, near, onFoot));
  },
  options(pp, near, onFoot) {
    const o = []; if (!onFoot) return o;
    if (this.cur) {
      const R = this.cur, gx = R.g.position.x, gz = R.g.position.z;
      if (near(gx, gz - R.D / 2 + 0.8, 1.8)) o.push(['Bahar niklo', () => this.exit()]);
      for (const s of R.st) if (near(gx + s.x, gz + s.z, 1.6)) o.push([s.t, s.fn]);
      return o;
    }
    for (const d of DOORS) if (d.x != null && near(d.x, d.z, 2.4)) o.push([d.label, () => this.enter(d.room, d)]);
    return o;
  },
  async enter(id, door) {
    const R = this.rooms[id]; if (!R) return; const P = G.player;
    if (G.wanted > 0 && id !== 'police' && id !== 'court') { G.ui.toast('Police peeche hai — abhi andar nahi ja sakte', 'warn'); return; }
    await G.game.fadeTo(async () => {
      this.ret = { x: P.pos.x, z: P.pos.z, h: P.heading }; this.cur = R; R.g.visible = true; R.door = door; widen(true);
      if (door?.sub && R.id === 'fashion') G.ui.toast(door.sub, 'ok');
      P.pos.set(R.g.position.x, 0.1, R.g.position.z - R.D / 2 + 1.5); P.vel?.set?.(0, 0); P.heading = 0; G.camYaw = 0;
      G.flags.indoor = id;
    }, R.name + (door?.label ? '' : ''));
  },
  async exit(silent) {
    const P = G.player; const R = this.cur; if (!R) return;
    const go = async () => { revert(); R.g.visible = false; this.cur = null; G.flags.indoor = null; widen(false); if (this.ret) { P.pos.set(this.ret.x, 0.2, this.ret.z); P.heading = (this.ret.h || 0) + Math.PI; G.camYaw = P.heading; } P.vel?.set?.(0, 0); };
    if (silent) return go(); await G.game.fadeTo(go);
  },
  // jump straight into a room (court hearing after arrest) with a custom return spot
  async place(id, retX, retZ) {
    const R = this.rooms[id]; const P = G.player; if (this.cur) this.cur.g.visible = false;
    this.ret = { x: retX, z: retZ, h: 0 }; this.cur = R; R.g.visible = true; G.flags.indoor = id; widen(true);
    P.pos.set(R.g.position.x, 0.1, R.g.position.z + 2.2); P.heading = 0; G.camYaw = 0;
  },
  update(dt) {
    const R = this.cur; if (!R) return; const P = G.player;
    if (P.vehicle) return;
    const gx = R.g.position.x, gz = R.g.position.z;
    // keep inside the room (also catches falls / teleports)
    const lx = P.pos.x - gx, lz = P.pos.z - gz;
    if (Math.abs(lx) > R.W / 2 + 3 || Math.abs(lz) > R.D / 2 + 3) { if (G.mode === 'play' && !P.dead) this.exit(true); return; }
    P.pos.x = gx + Math.max(-R.W / 2 + 0.4, Math.min(R.W / 2 - 0.4, lx)); P.pos.z = gz + Math.max(-R.D / 2 + 0.4, Math.min(R.D / 2 - 0.4, lz));
    if (P.pos.y < 0) P.pos.y = 0.05;
    for (const h of R.npc) h.mixer.update(dt);
    for (const b of R.belts) if (b.material.map) b.material.map.offset.y += dt;
    if (trying && R.id !== 'fashion') revert();
  },
};
export const Interiors = I;
