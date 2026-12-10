// v6 street life director: chaat thela at night chowks, chai tapri at sunrise,
// open shops with a dukaandar, traffic police at big junctions, foot + PCR patrols, alaav in winter.
// Everything is spawned near the player only, capped per quality tier, and removed when far.
import * as THREE from 'three';
import { G } from './state.js';
import { NET, segsAt, roadInfo, forSegsNear, otherEnd, projSeg, zoneAt } from './world/net.js';
import { groundAt, solidAt } from './city.js';
import { Actor, spawnPed } from './actors.js';
import { randomLook } from './human.js';
import { Vehicle } from './vehicle.js';
import { RoadDriver, laneSpawnNear } from './traffic.js';
import { pay, SFX } from './lifesim.js';

const hash = (a, b) => { let h = (Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663)) >>> 0; h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0; return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
const rngOf = (seed) => { let s = (seed * 4294967296) >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) ^ (s + 0x6d2b79f5)) >>> 0) / 4294967296; };
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
const M = {}; const mat = (c, o = {}) => (M[c + JSON.stringify(o)] ||= new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o }));
const glow = (c) => (M['g' + c] ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.2) }));
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 14), SPH = new THREE.SphereGeometry(1, 12, 8), CONE = new THREE.ConeGeometry(1, 1, 12, 1, true);
function part(g, geo, m, x, y, z, sx, sy, sz, ry = 0) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.y = ry; g.add(o); return o; }
const box = (g, c, x, y, z, w, h, d, o) => part(g, BOX, typeof c === 'string' ? mat(c, o) : c, x, y + h / 2, z, w, h, d);
function textTex(lines, bg, fg, W = 512, H = 128, font = 'Teko, Rajdhani, sans-serif') {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  c.fillStyle = bg; c.fillRect(0, 0, W, H); c.strokeStyle = fg; c.lineWidth = 6; c.strokeRect(5, 5, W - 10, H - 10);
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  const n = lines.length; lines.forEach((t, i) => { const fs = Math.min(H / n * (i ? 0.55 : 0.78), W / (t.length * 0.5 + 1)); c.font = `700 ${fs}px ${font}`; c.fillText(t, W / 2, H * (i + 0.55) / n); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const board = (g, lines, bg, fg, x, y, z, w, h, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTex(lines, bg, fg) })); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m; };
let paperTex = null;
function newspaperTex() {
  if (paperTex) return paperTex;
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 180; const c = cv.getContext('2d');
  c.fillStyle = '#ece6d6'; c.fillRect(0, 0, 256, 180); c.fillStyle = '#1a1a1a'; c.font = '700 26px serif'; c.textAlign = 'center'; c.fillText('SONAPUR SAMACHAR', 128, 28);
  c.fillRect(8, 36, 240, 2); c.font = '700 15px sans-serif'; c.fillText('Kohre se 40 trainein late', 128, 56);
  for (let col = 0; col < 3; col++) for (let l = 0; l < 12; l++) c.fillRect(10 + col * 82, 68 + l * 9, 60 + (l * 7 % 15), 3);
  c.fillStyle = '#8a8a8a'; c.fillRect(176, 66, 70, 46);
  paperTex = new THREE.CanvasTexture(cv); paperTex.colorSpace = THREE.SRGBColorSpace; return paperTex;
}

// ------------------------------------------------------------------ looks
const SKINS = ['#8f5f40', '#a8714c', '#c08a62', '#7a4e34', '#b07a55', '#d1a07a'];
function elderLook(r) {
  return { g: 'm', skin: pick(r, SKINS), hair: pick(r, ['Hair_Buzzed', 'Hair_SimpleParted']), hc: pick(r, ['#bdbdbd', '#d8d8d8', '#9a9a9a']), beard: r() < 0.5, top: 'kurta', tc: pick(r, ['#f2efe6', '#e8e0c8', '#d9d4c4', '#c9d6e3']), pants: pick(r, ['#f2efe6', '#e6e0d0', '#4a4a50']), shoes: '#4a3020', specs: r() < 0.6, long: true };
}
function vendorLook(r) { return { g: 'm', skin: pick(r, SKINS), hair: 'Hair_SimpleParted', hc: '#120d0b', beard: r() < 0.6, top: pick(r, ['tee', 'kurta']), tc: pick(r, ['#d9c9a0', '#8a3a2a', '#3a5a8a', '#efe9dc', '#6a6a3a']), pants: pick(r, ['#3a3a40', '#5a4a3a', '#efe9dc']), shoes: '#3a2a1a' }; }
const TRAFFIC_LOOK = { g: 'm', skin: '#8f5f40', hair: 'Hair_Buzzed', hc: '#120d0b', beard: false, top: 'police', tc: '#f4f4f0', pants: '#7d6a3e', shoes: '#1c1410' };

// ------------------------------------------------------------------ local frame helpers
function toWorld(sc, lx, lz) { const c = Math.cos(sc.h), s = Math.sin(sc.h); return [sc.x + lx * c + lz * s, sc.z - lx * s + lz * c]; }
function sceneActor(sc, look, lx, lz, faceH, o = {}) {
  const [x, z] = toWorld(sc, lx, lz);
  const a = new Actor('scene', look, x, z, { lite: true, heading: sc.h + faceH });
  a.pos.y = sc.y + (o.dy || 0); a.heading = sc.h + faceH; a.role = o.role || null; a.personaExtra = o.extra || null; a.scene = sc; a.noPool = true;
  a.radius = 0.3; sc.actors.push(a); return a;
}
function newScene(type, x, z, h, key) {
  const g = new THREE.Group(); const y = groundAt(x, z, 0.5); g.position.set(x, y, z); g.rotation.y = h; G.scene.add(g);
  return { type, x, z, y, h, g, key, actors: [], t: 0, lights: [], fx: [] };
}
function killScene(sc) {
  for (const a of sc.actors) if (!a.removed) a.remove();
  G.scene.remove(sc.g); sc.g.traverse(o => { if (o.geometry && o.geometry !== BOX && o.geometry !== CYL && o.geometry !== SPH && o.geometry !== CONE) o.geometry.dispose(); if (o.material?.map) o.material.map.dispose(); });
  if (sc.shop) { const i = SHOPS.indexOf(sc); if (i >= 0) SHOPS.splice(i, 1); }
}

// ------------------------------------------------------------------ junction search
function junctionsNear(px, pz, R) {
  const seen = new Set(), out = [];
  forSegsNear(px, pz, R, (s) => {
    for (const n of [NET.SA[s], NET.SB[s]]) {
      if (seen.has(n)) continue; seen.add(n);
      const x = NET.NX[n], z = NET.NZ[n]; if (Math.hypot(x - px, z - pz) > R || NET.NE[n] > 0.4) continue;
      const ss = segsAt(n); if (ss.length < 3) continue;
      let cls = 9, hw = 0; for (const q of ss) { const w = NET.SW[q]; if (NET.WY[w] !== 0 || (NET.WF[w] & 8)) { cls = 99; break; } cls = Math.min(cls, NET.WC[w]); hw = Math.max(hw, NET.WHW[w]); }
      if (cls > 5) continue;
      out.push({ n, x, z, cls, hw, deg: ss.length });
    }
  });
  // dual-carriageway junctions are several OSM nodes -> keep one per 45 m cluster (biggest road first)
  out.sort((a, b) => a.cls - b.cls || b.deg - a.deg); const keep = [];
  for (const j of out) if (!keep.some(k => Math.hypot(k.x - j.x, k.z - j.z) < 45)) keep.push(j);
  return keep;
}
// a free corner of a junction (in the widest gap between its roads), off the carriageway and not inside a building
function cornerOf(J, extra, need = 2.2) {
  const dirs = []; for (const s of segsAt(J.n)) { const o = otherEnd(s, J.n); dirs.push(Math.atan2(NET.NX[o] - J.x, NET.NZ[o] - J.z)); }
  dirs.sort((a, b) => a - b); const gaps = [];
  for (let i = 0; i < dirs.length; i++) { const a = dirs[i], b = i + 1 < dirs.length ? dirs[i + 1] : dirs[0] + Math.PI * 2; gaps.push([b - a, (a + b) / 2]); }
  gaps.sort((a, b) => b[0] - a[0]);
  for (const [gap, ang] of gaps.slice(0, 2)) {
    const base = Math.min(26, (J.hw + extra) / Math.max(0.5, Math.sin(gap / 2)));
    for (let d = base; d < base + 14; d += 1.5) {
      const x = J.x + Math.sin(ang) * d, z = J.z + Math.cos(ang) * d;
      if (roadInfo(x, z).edge < need || solidAt(x, 1, z) || zoneAt(x, z) === 13) continue;
      let busy = false; for (const o of SC.values()) if (o.type !== 'none' && Math.hypot(o.x - x, o.z - z) < 7) busy = true; if (busy) continue;
      let ok = true; for (let k = 0; k < 6 && ok; k++) { const a = k * Math.PI / 3, xx = x + Math.cos(a) * 2.2, zz = z + Math.sin(a) * 2.2; if (solidAt(xx, 1, zz) || roadInfo(xx, zz).edge < 0.6) ok = false; }
      if (!ok) continue;
      return { x, z, h: Math.atan2(J.x - x, J.z - z) };
    }
  }
  return null;
}

// ------------------------------------------------------------------ scene builders
function buildChaat(sc, r) {
  const g = sc.g;
  // thela (cart) with wheels, glass case of puris, matka of pani, aloo-chana pateela, umbrella, bulb
  box(g, '#3a6ea8', 0, 0.55, 0, 1.7, 0.12, 0.9); box(g, '#2a4e80', 0, 0.2, 0, 1.6, 0.35, 0.8);
  for (const sx of [-0.6, 0.6]) part(g, CYL, mat('#222'), sx, 0.28, 0.48, 0.28, 0.06, 0.28).rotation.x = Math.PI / 2;
  box(g, mat('#cfe8ff', { transparent: true, opacity: 0.35, roughness: 0.1 }), -0.35, 0.67, -0.05, 0.8, 0.45, 0.55);
  for (let i = 0; i < 26; i++) part(g, SPH, mat('#d9a441'), -0.7 + (i % 7) * 0.11, 0.73 + Math.floor(i / 7) * 0.08, -0.25 + (i % 3) * 0.17, 0.05, 0.04, 0.05);
  part(g, SPH, mat('#8a4a2a'), 0.45, 0.85, 0.05, 0.22, 0.2, 0.22); part(g, CYL, mat('#6a3a20'), 0.45, 1.02, 0.05, 0.1, 0.06, 0.1);
  part(g, CYL, mat('#b8b8b8', { metalness: 0.8, roughness: 0.3 }), 0.1, 0.75, 0.25, 0.16, 0.16, 0.16);
  part(g, CYL, mat('#c9a050'), 0.1, 0.83, 0.25, 0.14, 0.01, 0.14);
  part(g, CYL, mat('#555'), 0.78, 1.4, -0.35, 0.025, 1.7, 0.025);
  const umb = part(g, CONE, mat(pick(r, ['#d83a2a', '#e8a020', '#2a8a4a']), { side: THREE.DoubleSide }), 0.78, 2.35, -0.35, 1.25, 0.45, 1.25); umb.rotation.x = Math.PI;
  part(g, SPH, glow('#ffd890'), 0.2, 1.75, 0, 0.07, 0.07, 0.07);
  board(g, [pick(r, ['Bittu Golgappe', 'Pappu Chaat Bhandar', 'Shyam Pani Puri', 'Raju Chaat Corner']), 'Golgappe · Aloo Tikki · Papdi Chaat'], '#c8102e', '#ffe680', 0, 0.98, 0.46, 1.5, 0.36);
  if (G.q.tier !== 'lite') { const L = new THREE.PointLight('#ffcf80', 6, 11, 1.6); L.position.set(0.2, 1.7, 0.2); g.add(L); sc.lights.push(L); }
  // vendor behind the cart, customers in a half ring holding donas
  const v = sceneActor(sc, vendorLook(r), 0, -0.75, 0, { role: 'golgappewala', extra: 'Tera thela: golgappe 6 ke 30 Rs, aloo tikki 50, papdi chaat 60. Pani teekha-meetha dono.' });
  v.anim.interact = true; sc.vendor = v;
  const n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const a = -1.0 + (2.0 * i) / Math.max(1, n - 1), R = 1.55 + r() * 0.25;
    const lx = Math.sin(a) * R, lz = 0.55 + Math.cos(a) * R;
    const c = sceneActor(sc, randomLook(Math.floor(r() * 1e6)), lx, lz, Math.atan2(-lx, 0.2 - lz), { role: null });
    const dona = part(new THREE.Group(), CYL, mat('#5a8a3a'), 0, 0, 0, 0.07, 0.03, 0.07); c.mesh.add(dona.parent); dona.parent.position.set(0.1, 1.08, 0.33);
    c.eatT = r() * 4; c.anim.ik = [{ side: 'l', p: [0.1, 1.07, 0.33] }, { side: 'r', p: [-0.02, 1.12, 0.34] }];
    c.update = (dt) => {
      c.eatT += dt; const ph = c.eatT % 4.2;
      // hand to mouth for ~0.9 s every 4.2 s (golgappa goes in whole)
      const k = ph < 0.45 ? ph / 0.45 : ph < 0.9 ? 1 - (ph - 0.45) / 0.45 : 0;
      c.anim.ik[1].p = [-0.02 + 0.02 * k, 1.12 + 0.4 * k, 0.34 - 0.18 * k];
      c.anim.talk = ph > 2.2 && ph < 3.6 && (c.id % 2 === 0);
    };
  }
  v.onBuy = () => buySnack(sc, ['Golgappe (6 pc)', 30], 'Teekha pani! Ek aur bhaiya…');
  v.update = (dt) => { v.anim.interact = (sc.t % 6) < 4.5; v.anim.talk = !v.anim.interact; };
}

function buildChai(sc, r) {
  const g = sc.g;
  // khokha (wooden tapri), stove + kettle, glasses, benches, steam
  box(g, '#7a5232', 0, 0, -0.4, 1.9, 0.95, 1.0); box(g, '#5a3a22', 0, 0.95, -0.4, 1.95, 0.05, 1.05);
  box(g, '#6a4528', -0.92, 0.95, -0.85, 0.06, 1.35, 0.1); box(g, '#6a4528', 0.92, 0.95, -0.85, 0.06, 1.35, 0.1);
  box(g, '#3a5a7a', 0, 2.3, -0.4, 2.3, 0.06, 1.5);
  board(g, [pick(r, ['Sharma Tea Stall', 'Guddu Chai Wala', 'Pandit Ji Ki Chai', 'Kulhad Chai Point']), 'Chai 10 · Bun-Makkhan 25 · Mathri 5'], '#1d3f6e', '#ffe680', 0, 2.05, 0.31, 1.9, 0.42);
  part(g, CYL, mat('#333'), 0.45, 1.05, -0.4, 0.18, 0.1, 0.18);
  part(g, SPH, mat('#c9c9c9', { metalness: 0.8, roughness: 0.25 }), 0.45, 1.25, -0.4, 0.16, 0.14, 0.16);
  part(g, CYL, mat('#c9c9c9', { metalness: 0.8, roughness: 0.25 }), 0.62, 1.3, -0.4, 0.025, 0.14, 0.025).rotation.z = 1.0;
  for (let i = 0; i < 6; i++) part(g, CYL, mat('#e8d9b0', { transparent: true, opacity: 0.75 }), -0.6 + i * 0.12, 1.02, -0.05, 0.03, 0.08, 0.03);
  for (let i = 0; i < 5; i++) box(g, pick(r, ['#e8b020', '#d02020', '#2070c0', '#f0f0f0']), -0.75 + i * 0.18, 1.4, -0.82, 0.14, 0.2, 0.05);
  const steam = []; const sm = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false });
  for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.18), sm.clone()); s.position.set(0.45, 1.5, -0.4); g.add(s); steam.push({ s, t: i * 0.6 }); }
  sc.fx.push((dt) => { for (const p of steam) { p.t = (p.t + dt) % 2.4; p.s.position.y = 1.45 + p.t * 0.35; p.s.position.x = 0.45 + Math.sin(p.t * 2 + p.s.id) * 0.06; p.s.scale.setScalar(1 + p.t); p.s.material.opacity = 0.4 * (1 - p.t / 2.4); p.s.quaternion.copy(G.camera.quaternion); } });
  // benches facing each other in front of the stall
  const benches = [[-1.35, 1.5, Math.PI / 2], [1.35, 1.5, -Math.PI / 2]];
  for (const [bx, bz, bh] of benches) { const b = box(g, '#6a4a2a', bx, 0.38, bz, 0.45, 0.07, 2.2); for (const e of [-0.9, 0.9]) box(g, '#4a3220', bx, 0, bz + e, 0.4, 0.38, 0.06); b.userData.h = bh; }
  part(g, SPH, glow('#fff2d0'), 0, 2.2, -0.2, 0.06, 0.06, 0.06);
  const cw = sceneActor(sc, vendorLook(r), 0, -0.05, 0, { role: 'chaiwala', extra: 'Tapri pe adrak-elaichi chai 10 Rs, kulhad 20, bun-makkhan 25, mathri 5. Subah 5 baje se khula.' });
  cw.onBuy = () => buySnack(sc, ['Cutting chai', 10], 'Garam adrak chai — mazaa aa gaya');
  cw.update = () => { cw.anim.interact = (sc.t % 7) < 3; cw.anim.talk = !cw.anim.interact && (sc.t % 7) < 5.5; };
  const n = 3 + Math.floor(r() * 3); let reader = false;
  for (let i = 0; i < n; i++) {
    const [bx, bz, bh] = benches[i % 2]; const off = (Math.floor(i / 2) - 0.5) * 0.9 + (i % 2 ? 0.1 : -0.1);
    const isReader = !reader && (i === 1 || r() < 0.3); if (isReader) reader = true;
    const a = sceneActor(sc, elderLook(r), bx, bz + off, bh, { role: isReader ? 'elder_reader' : 'uncle', dy: 0.0, extra: 'Tu subah ki chai tapri pe baitha retired uncle hai. Rajneeti, cricket, mehngai aur mausam pe baat karta hai.' });
    a.anim.sit = true; a.ph = r() * 10;
    if (isReader) {
      const pp = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.44), new THREE.MeshStandardMaterial({ map: newspaperTex(), side: THREE.DoubleSide, roughness: 0.9 }));
      a.mesh.add(pp); pp.position.set(0, 1.0, 0.42); pp.rotation.x = -0.35; a.anim.headDown = 0.35;
      a.anim.ik = [{ side: 'l', p: [0.3, 0.98, 0.4] }, { side: 'r', p: [-0.3, 0.98, 0.4] }];
      a.update = (dt) => { a.ph += dt; const k = Math.sin(a.ph * 0.4) * 0.03; a.anim.ik[0].p[1] = 0.98 + k; a.anim.ik[1].p[1] = 0.98 + k; };
    } else {
      const glass = part(new THREE.Group(), CYL, mat('#e8d9b0', { transparent: true, opacity: 0.85 }), 0, 0, 0, 0.03, 0.08, 0.03); a.mesh.add(glass.parent);
      a.anim.ik = [{ side: 'r', p: [-0.12, 0.95, 0.32] }];
      a.update = (dt) => {
        a.ph += dt; const ph = a.ph % 9; const sip = ph > 6 && ph < 7.4 ? Math.sin((ph - 6) / 1.4 * Math.PI) : 0;
        a.anim.ik[0].p = [-0.12 + 0.1 * sip, 0.95 + 0.45 * sip, 0.32 - 0.15 * sip];
        glass.parent.position.set(a.anim.ik[0].p[0] + 0.02, a.anim.ik[0].p[1] + 0.02, a.anim.ik[0].p[2]);
        a.anim.sitTalk = ph < 5.5 && ((a.id + Math.floor(a.ph / 9)) % 2 === 0);
      };
    }
  }
}

function buildAlaav(sc, r) {
  const g = sc.g;
  for (let i = 0; i < 6; i++) { const l = part(g, CYL, mat('#4a2e1a'), Math.cos(i) * 0.15, 0.12, Math.sin(i) * 0.15, 0.05, 0.7, 0.05); l.rotation.z = 1.2; l.rotation.y = i; }
  const fm = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.2, 0.2), transparent: true, opacity: 0.85, depthWrite: false });
  const flames = []; for (let i = 0; i < 3; i++) { const f = part(g, new THREE.ConeGeometry(0.22, 0.7, 8), fm, (i - 1) * 0.1, 0.45, 0, 1, 1, 1); flames.push(f); }
  if (G.q.tier !== 'lite') { const L = new THREE.PointLight('#ff8a3a', 8, 12, 1.5); L.position.set(0, 0.8, 0); g.add(L); sc.lights.push(L); sc.fx.push((dt) => { L.intensity = 7 + Math.sin(sc.t * 13) * 1.5 + Math.sin(sc.t * 7.3); }); }
  sc.fx.push(() => { flames.forEach((f, i) => { f.scale.y = 0.8 + Math.sin(sc.t * 9 + i * 2) * 0.25; f.scale.x = f.scale.z = 0.9 + Math.sin(sc.t * 11 + i) * 0.1; }); });
  const n = 3 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.3, lx = Math.sin(a) * 1.2, lz = Math.cos(a) * 1.2;
    const look = randomLook(Math.floor(r() * 1e6)); look.top = look.g === 'f' ? look.top : 'jacket'; look.tc = look.tc || '#3a3a40';
    const p = sceneActor(sc, look, lx, lz, Math.atan2(-lx, -lz), { role: null, extra: 'Thand mein alaav ke paas haath sek raha hai, shawl odh rakhi hai.' });
    p.anim.ik = [{ side: 'l', p: [0.18, 1.0, 0.5] }, { side: 'r', p: [-0.18, 1.0, 0.5] }];
    p.update = () => { p.anim.talk = ((sc.t + p.id) % 8) < 3; };
  }
}

function buildTrafficCop(sc, r) {
  const g = sc.g;
  const st = part(g, CYL, mat('#f2f2f2'), 0, 0.17, 0, 0.6, 0.34, 0.6); part(g, CYL, mat('#d02020'), 0, 0.12, 0, 0.61, 0.08, 0.61);
  part(g, CYL, mat('#666'), 0, 1.4, -0.5, 0.03, 2.5, 0.03);
  const umb = part(g, CONE, mat('#f2f2f2', { side: THREE.DoubleSide }), 0, 2.7, -0.5, 1.1, 0.4, 1.1); umb.rotation.x = Math.PI;
  board(g, ['SONAPUR TRAFFIC POLICE'], '#1d3f6e', '#ffffff', 0, 0.2, 0.62, 0.9, 0.16);
  const c = sceneActor(sc, TRAFFIC_LOOK, 0, 0, 0, { role: 'traffic', dy: 0.34, extra: 'Tu is chauraahe pe duty pe hai. Challan: bina helmet 1000, red light 5000, wrong side 5000.' });
  c.dirs = []; for (const s of segsAt(sc.J.n)) { const o = otherEnd(s, sc.J.n); c.dirs.push(Math.atan2(NET.NX[o] - sc.x, NET.NZ[o] - sc.z)); }
  c.di = 0; c.anim.ik = [{ side: 'r', p: [-0.15, 1.55, 0.55] }, { side: 'l', p: [0.55, 1.35, 0.2] }];
  c.update = (dt) => {
    const want = c.dirs.length ? c.dirs[Math.floor(sc.t / 9) % c.dirs.length] : sc.h; let d = want - c.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); c.heading += d * Math.min(1, dt * 2);
    const w = Math.sin(sc.t * 3.2); c.anim.ik[1].p = [0.45 + 0.15 * w, 1.35, 0.25 + 0.25 * (1 - w)];
    if (Math.floor(sc.t / 9) !== c.lastBeat) { c.lastBeat = Math.floor(sc.t / 9); if (Math.hypot(G.player.pos.x - sc.x, G.player.pos.z - sc.z) < 40) whistle(); }
  };
}
let AC = null;
function whistle() {
  try { AC ||= new (window.AudioContext || window.webkitAudioContext)(); const o = AC.createOscillator(), gn = AC.createGain(), t = AC.currentTime;
    o.type = 'square'; o.frequency.setValueAtTime(2800, t); o.frequency.linearRampToValueAtTime(3100, t + 0.25); const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.frequency.value = 28; lg.gain.value = 180; lfo.connect(lg); lg.connect(o.frequency);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.05 * (G.settings.sfx ?? 1), t + 0.03); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(gn); gn.connect(AC.destination); o.start(t); lfo.start(t); o.stop(t + 0.6); lfo.stop(t + 0.6); } catch (e) { }
}

// ------------------------------------------------------------------ shops
const SHOP_TYPES = [
  { k: 'kirana', names: ['Sharma General Store', 'Gupta Kirana Bhandar', 'Agarwal Provision Store', 'Bansal Departmental Store'], sub: 'Kirana · Doodh · Bread', bg: '#c8102e', goods: ['#e8b020', '#d02020', '#2070c0', '#20a040', '#f0f0f0', '#e06020'],
    items: [['Parle-G biscuit', 10, 'food'], ['Amul doodh 500ml', 34, 'food'], ['Maggi', 15, 'food'], ['Kurkure', 20, 'food'], ['Thanda (Thums Up)', 40, 'food']] },
  { k: 'mithai', names: ['Gupta Mithai Bhandar', 'Haldiram Sweets & Namkeen', 'Bikaner Sweets', 'Annapurna Mishthan'], sub: 'Mithai · Namkeen · Samosa', bg: '#e8a020', goods: ['#f5d060', '#f0a0b0', '#ffffff', '#c86020', '#a0d060'],
    items: [['Samosa (2 pc)', 30, 'food'], ['Jalebi 250g', 80, 'food'], ['Kaju katli 250g', 300, 'food'], ['Gulab jamun (2)', 50, 'food'], ['Lassi', 60, 'food']] },
  { k: 'medical', names: ['Jain Medical Store', 'Apollo Pharmacy', 'Shiv Chemist', 'Life Care Medicos'], sub: 'Chemist · 24x7', bg: '#1a8a4a', goods: ['#ffffff', '#e0f0ff', '#f0f0e0', '#d0e8d0'],
    items: [['Crocin', 30, 'med'], ['ORS', 25, 'med'], ['Band-aid', 20, 'med'], ['Vicks', 55, 'med'], ['First aid kit', 250, 'med']] },
  { k: 'mobile', names: ['Raj Mobile Repair', 'Shree Telecom', 'Mobile Point', 'Sai Mobile Care'], sub: 'Recharge · Cover · Repair', bg: '#1d3f6e', goods: ['#202020', '#3060c0', '#c03060', '#e0e0e0'],
    items: [['Recharge 299', 299, 'misc'], ['Phone cover', 150, 'misc'], ['Charger cable', 199, 'misc'], ['Earphones', 249, 'misc']] },
  { k: 'kapde', names: ['Laxmi Cloth House', 'Fashion Point', 'Kapoor Readymade', 'New Style Garments'], sub: 'Readymade · Saree · Kurta', bg: '#7a1a6a', goods: ['#e03060', '#3060e0', '#e0c020', '#20a080', '#f08020', '#ffffff'],
    items: [['T-shirt', 299, 'misc'], ['Kurta', 599, 'misc'], ['Gamchha', 99, 'misc'], ['Jeans', 899, 'misc']] },
  { k: 'sabzi', names: ['Ramesh Fruit & Sabzi', 'Taaza Phal Bhandar', 'Hari Sabzi Wala'], sub: 'Taaza Phal · Sabzi', bg: '#2a7a2a', goods: ['#e02020', '#f0a020', '#40a020', '#f0e040', '#a02060'],
    items: [['Kele (1 darjan)', 60, 'food'], ['Seb 1kg', 160, 'food'], ['Tamatar 1kg', 40, 'food'], ['Nariyal paani', 60, 'food']] },
  { k: 'dhaba', names: ['Punjabi Dhaba', 'Sardarji Da Dhaba', 'Chacha Paratha Point'], sub: 'Paratha · Dal · Roti', bg: '#a0301a', goods: ['#c88030', '#e0c060', '#f0f0f0'],
    items: [['Aloo paratha', 60, 'food'], ['Dal makhani + 4 roti', 140, 'food'], ['Chole bhature', 90, 'food'], ['Chai', 15, 'food']] },
];
export const SHOPS = [];
function buildShop(sc, r) {
  const g = sc.g, T = sc.shopT, W = 3.2, D = 2.2, H = 2.8;
  // open-front unit: back + side walls, floor, shelves full of goods, counter, shutter rolled up, awning, signboard, tube light
  box(g, '#d8cdb8', 0, 0, -0.1, W, H, 0.12); box(g, '#cbbfa8', -W / 2, 0, D / 2 - 0.1, 0.12, H, D); box(g, '#cbbfa8', W / 2, 0, D / 2 - 0.1, 0.12, H, D);
  box(g, '#8a8070', 0, 0, D / 2 - 0.1, W, 0.08, D); box(g, '#6a6a6a', 0, H - 0.25, D - 0.15, W, 0.25, 0.08);
  for (let row = 0; row < 3; row++) {
    box(g, '#7a5a3a', 0, 0.6 + row * 0.6, 0.15, W - 0.3, 0.04, 0.4);
    for (let i = 0; i < 12; i++) box(g, pick(r, T.goods), -W / 2 + 0.3 + i * 0.22, 0.64 + row * 0.6, 0.1 + r() * 0.1, 0.16, 0.18 + r() * 0.2, 0.14);
  }
  box(g, '#5a3a22', 0, 0, 1.45, W - 0.5, 0.95, 0.55); box(g, mat('#cfe8ff', { transparent: true, opacity: 0.3, roughness: 0.1 }), 0, 0.95, 1.45, W - 0.5, 0.3, 0.5);
  for (let i = 0; i < 8; i++) box(g, pick(r, T.goods), -1.1 + i * 0.32, 0.95, 1.45, 0.2, 0.12, 0.2);
  const aw = part(g, BOX, mat(pick(r, ['#c8102e', '#1a6ab0', '#2a8a3a', '#e8a020'])), 0, H + 0.05, D + 0.25, W + 0.3, 0.06, 1.1); aw.rotation.x = 0.35;
  board(g, [sc.shopName, T.sub], T.bg, '#ffffff', 0, H + 0.55, D - 0.05, W, 0.6);
  box(g, glow('#f4fbff'), 0, H - 0.12, 0.9, 1.2, 0.04, 0.05);
  const look = vendorLook(r); if (T.k === 'medical') { look.top = 'tee'; look.tc = '#f4f4f4'; }
  const k = sceneActor(sc, look, 0, 0.75, 0, { role: 'dukaandar', extra: `Teri dukaan: ${sc.shopName} (${T.sub}). Saaman: ${T.items.map(i => `${i[0]} ${i[1]} Rs`).join(', ')}. Grahak se mol-bhaav kar sakta hai.` });
  k.anim.ik = null; k.update = () => { const d = Math.hypot(G.player.pos.x - k.pos.x, G.player.pos.z - k.pos.z); if (d < 9) { const want = Math.atan2(G.player.pos.x - k.pos.x, G.player.pos.z - k.pos.z); let df = want - k.heading; df = Math.atan2(Math.sin(df), Math.cos(df)); k.heading += Math.max(-0.05, Math.min(0.05, df)); } k.anim.talk = d < 5 && ((sc.t % 6) < 3); k.anim.interact = d >= 5 && ((sc.t % 9) < 3); };
  k.greet = `Aaiye aaiye! ${sc.shopName} mein swagat hai. Kya chahiye?`;
  k.onBuy = () => openShop(sc);
  sc.keeper = k; sc.shop = true; SHOPS.push(sc);
}
function shopSites(px, pz, R) {
  const out = [];
  forSegsNear(px, pz, R, (s) => {
    const w = NET.SW[s], c = NET.WC[w]; if (c < 2 || c > 6 || NET.WY[w] !== 0 || (NET.WF[w] & 8) || NET.SL[s] < 14) return;
    const a = NET.SA[s], b = NET.SB[s]; if (NET.NE[a] > 0.4 || NET.NE[b] > 0.4) return;
    const L = NET.SL[s], fx = (NET.NX[b] - NET.NX[a]) / L, fz = (NET.NZ[b] - NET.NZ[a]) / L, hw = NET.WHW[w];
    for (let t = 7; t < L - 7; t += 16) {
      const cx = NET.NX[a] + fx * t, cz = NET.NZ[a] + fz * t; if (Math.hypot(cx - px, cz - pz) > R) continue;
      for (const side of [1, -1]) {
        const key = `${Math.round(cx / 12)},${Math.round(cz / 12)},${side * Math.sign(fx + fz + 1e-6)}`;
        const z0 = zoneAt(cx, cz); const p = z0 === 3 || z0 === 4 ? 0.7 : z0 === 1 || z0 === 6 || z0 === 7 ? 0.45 : 0.25;
        if (hash(Math.round(cx / 12) * 2 + (side > 0 ? 1 : 0), Math.round(cz / 12)) > p) continue;
        const nx = fz * side, nz = -fx * side; // outward normal
        let wall = -1; for (let d = hw + 2.0; d < hw + 12; d += 0.7) { if (solidAt(cx + nx * d, 1.2, cz + nz * d)) { wall = d; break; } }
        if (wall < 0) continue;
        const back = wall - 0.15, front = back - 2.4; if (front < hw + 0.6) continue;
        // all 3 corners of the unit must be free (not inside some other building) and wall behind must be continuous
        let ok = true; for (const o of [-1.7, 0, 1.7]) { const x = cx + nx * (back - 1.2) + fx * o, z = cz + nz * (back - 1.2) + fz * o; if (solidAt(x, 1.2, z) || roadInfo(x, z).edge < 0.4) ok = false; if (!solidAt(cx + nx * (wall + 0.6) + fx * o, 1.2, cz + nz * (wall + 0.6) + fz * o)) ok = false; }
        if (!ok) continue;
        out.push({ key, x: cx + nx * back, z: cz + nz * back, h: Math.atan2(-nx, -nz), d: Math.hypot(cx - px, cz - pz) });
      }
    }
  });
  return out;
}

// ------------------------------------------------------------------ shop buying panel
let panel = null;
function openShop(sc) {
  closeShop(); const T = sc.shopT; G.paused = true;
  panel = document.createElement('div'); panel.id = 'shoppanel';
  panel.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:60;background:#101418ee;color:#fff;border:1px solid #ffffff30;border-radius:14px;padding:14px;width:min(360px,92vw);font:14px Rajdhani,system-ui,sans-serif;box-shadow:0 10px 40px #0008';
  const disc = G.flags?.discount && G.flags.discount.id === sc.keeper?.id ? 10 : 0;
  panel.innerHTML = `<div style="font:700 20px Teko,Rajdhani,sans-serif;color:#ffd166">${sc.shopName}</div><div style="opacity:.7;margin-bottom:8px">${T.sub}${disc ? ` · ${disc}% discount mila` : ''}</div>` +
    T.items.map((it, i) => `<button data-i="${i}" style="display:flex;justify-content:space-between;width:100%;margin:4px 0;padding:9px 10px;border-radius:9px;border:1px solid #ffffff22;background:#1c232b;color:#fff;font:600 15px Rajdhani,sans-serif"><span>${it[0]}</span><span>₹${Math.round(it[1] * (1 - disc / 100))}</span></button>`).join('') +
    `<button data-x style="margin-top:6px;width:100%;padding:8px;border-radius:9px;border:0;background:#444;color:#fff">Band karo</button>`;
  document.body.appendChild(panel);
  panel.querySelector('[data-x]').onclick = () => closeShop();
  panel.querySelectorAll('[data-i]').forEach(b => b.onclick = async () => {
    const it = T.items[+b.dataset.i], price = Math.round(it[1] * (1 - disc / 100));
    closeShop();
    const ok = await pay(price, sc.shopName); if (!ok) return;
    if (it[2] === 'food') { if (G.life?.eat) G.life.eat({ name: it[0], free: true }); else if (G.stats) G.stats.hunger = Math.min(100, (G.stats.hunger || 0) + 25); }
    if (it[2] === 'med' && G.player) G.player.hp = Math.min(G.player.maxHp || 100, G.player.hp + 30);
    if (sc.keeper && !sc.keeper.removed) { sc.keeper.anim.interact = true; }
    G.ui?.toast(`${it[0]} le liya — "${pick(Math.random, ['Aur kuch?', 'Phir aana ji!', 'Dhanyavaad!', 'Shukriya bhaiya!'])}"`, 'ok');
  });
}
function closeShop() { if (panel) { panel.remove(); panel = null; G.paused = false; } }

async function buySnack(sc, item, msg) { if (await pay(item[1], sc.type === 'chaat' ? 'Golgappe wala' : 'Chai tapri')) { if (G.life?.eat) G.life.eat({ name: item[0], free: true }); G.ui?.toast(msg, 'ok'); } }
// ------------------------------------------------------------------ patrols
const patrol = { cops: [], car: null, t: 20, carT: 60 };
function updatePatrol(dt, pp) {
  patrol.t -= dt; patrol.carT -= dt;
  patrol.cops = patrol.cops.filter(a => !a.removed && !a.dead);
  if (patrol.t <= 0) {
    patrol.t = 25 + Math.random() * 25;
    if (patrol.cops.length < 2 && !(G.wanted > 0)) {
      const ang = Math.random() * Math.PI * 2, d = 45 + Math.random() * 40;
      const x = pp.x + Math.cos(ang) * d, z = pp.z + Math.sin(ang) * d;
      for (let k = 0; k < 2; k++) { const a = spawnPed(x + k * 1.1, z + k * 0.6, 'cop'); if (!a) break; a.role = 'police'; a.noPool = true; a.patrol = true; a.walkSp = 1.05; a.personaExtra = 'Tu beat constable hai, paidal gasht pe. Danda haath mein. Mohalle ko jaanta hai.'; patrol.cops.push(a); }
    }
  }
  if (patrol.car && (patrol.car.removed || patrol.car.dead || !G.vehicles.includes(patrol.car))) patrol.car = null;
  if (!patrol.car && patrol.carT <= 0 && !(G.wanted > 0)) {
    patrol.carT = 150 + Math.random() * 150;
    const s = laneSpawnNear(pp.x, pp.z, 110, 220, { ground: true });
    if (s) { const v = new Vehicle(Math.random() < 0.5 ? 'police_gypsy' : 'police', s.x, s.z, s.heading); v.pos.y = s.y > 0.3 ? s.y : groundAt(s.x, s.z, s.y + 0.5); v.driver = 'ai'; v.speed = 7; v.ai = new RoadDriver(v, { seg: s.s, lane: s.lane, cruise: 0.55 }); v.ai.dir = s.dir; v.patrol = true; v.sirenOn = false; patrol.car = v; G.ui?.toast('PCR gaadi gasht pe hai', ''); }
  }
}

// ------------------------------------------------------------------ director
const SC = new Map();
function caps() { const t = G.q.tier; return t === 'lite' ? { chowk: 1, shops: 4 } : t === 'low' ? { chowk: 2, shops: 6 } : t === 'high' || t === 'ultra' ? { chowk: 3, shops: 12 } : { chowk: 2, shops: 8 }; }
function phase() {
  const h = (G.clock / 60) % 24; const cold = !!G.weather?.cold;
  return { chaat: h >= 17.5 && h < 23.5, chai: h >= 5.25 && h < 10.5, alaav: cold && (h >= 19 || h < 7.5), traffic: h >= 8 && h < 21.5, shopsOpen: h >= 8.5 && h < 22.5, h };
}
let tick = 0, pend = [];
export const Street = {
  scenes: SC, shops: SHOPS, patrol,
  init() {
    G.street = this;
    (G.extraOpts ||= []).push(() => {
      const P = G.player; if (!P || P.vehicle) return [];
      let best = null, bd = 3.6;
      for (const sc of SHOPS) { const [fx, fz] = toWorld(sc, 0, 2.3); const d = Math.hypot(P.pos.x - fx, P.pos.z - fz); if (d < bd) { bd = d; best = sc; } }
      const out = []; if (best) out.push([`${best.shopName} se kharido`, () => openShop(best)]);
      for (const sc of SC.values()) if ((sc.type === 'chaat' || sc.type === 'chai') && Math.hypot(P.pos.x - sc.x, P.pos.z - sc.z) < 3.4) {
        const item = sc.type === 'chaat' ? ['Golgappe (6 pc)', 30] : ['Cutting chai', 10];
        out.push([`${item[0]} — ₹${item[1]}`, () => buySnack(sc, item, sc.type === 'chaat' ? 'Teekha pani! Ek aur bhaiya…' : 'Garam adrak chai — mazaa aa gaya')]);
      }
      return out;
    });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel) closeShop(); });
  },
  update(dt) {
    if (!NET.ready || !G.player) return;
    const P = G.player, pp = P.vehicle ? P.vehicle.pos : P.pos;
    for (const sc of SC.values()) { sc.t += dt; for (const f of sc.fx) f(dt); for (const a of sc.actors) if (!a.removed && !a.dead && a.update && a.distToCam < 90) { a.update(dt); } }
    // scene actors: keep them glued (no physics) unless hit by a car / killed
    for (const sc of SC.values()) for (const a of sc.actors) if (a.dead && !a.fled) { a.fled = true; for (const o of sc.actors) if (o !== a && !o.dead) { o.kind = 'npc'; o.update = null; o.anim.ik = null; o.anim.sit = false; o.anim.sitTalk = false; o.anim.headDown = 0; } }
    for (const L of SC.values()) for (const l of L.lights) l.visible = (G.night || 0) > 0.3;
    updatePatrol(dt, pp);
    // incremental spawns (one per frame) to avoid hitches
    if (pend.length) { const job = pend.shift(); try { job(); } catch (e) { console.warn('street', e); } }
    tick -= dt; if (tick > 0) return; tick = 2.0;
    const ph = phase(), C = caps(), want = new Map();
    // junction scenes
    const js = junctionsNear(pp.x, pp.z, 170);
    js.sort((a, b) => Math.hypot(a.x - pp.x, a.z - pp.z) - Math.hypot(b.x - pp.x, b.z - pp.z));
    let nChowk = 0, nCop = 0;
    for (const J of js) {
      if (nChowk >= C.chowk && nCop >= 1) break;
      const r = hash(J.n, 77);
      const types = [];
      if (ph.chaat && J.cls <= 4) types.push('chaat');
      if (ph.chai) types.push('chai');
      if (ph.alaav && J.cls >= 3) types.push('alaav');
      for (const ty of types) if (nChowk < C.chowk) { want.set(`${ty}:${J.n}`, { ty, J, r }); nChowk++; break; }
      if (ph.traffic && nCop < 1 && J.cls <= 3 && J.deg >= 3) { want.set(`cop:${J.n}`, { ty: 'cop', J, r }); nCop++; }
    }
    // shops
    // shops stay open late (Sonapur markets ~8 am - 11 pm); dukaandar always present
    if (ph.h >= 7.5 && ph.h < 23.5) {
      const sites = shopSites(pp.x, pp.z, 110).sort((a, b) => a.d - b.d).slice(0, C.shops);
      for (const s of sites) want.set('shop:' + s.key, { ty: 'shop', s, r: hash(s.x | 0, s.z | 0) });
    }
    // drop scenes no longer wanted (far / time over)
    for (const [k, sc] of SC) { const d = Math.hypot(sc.x - pp.x, sc.z - pp.z); if (!want.has(k) && (d > 140 || sc.type !== 'shop' || !(phase().h >= 7.5 && phase().h < 23.5))) { killScene(sc); SC.delete(k); } }
    for (const [k, w] of want) {
      if (SC.has(k) || pend.some(p => p.k === k)) continue;
      const job = () => {
        if (SC.has(k)) return; const r = rngOf(w.r || 0.5);
        if (w.ty === 'shop') {
          const sc = newScene('shop', w.s.x, w.s.z, w.s.h, k); sc.shopT = SHOP_TYPES[Math.floor(w.r * 7919) % SHOP_TYPES.length]; sc.shopName = pick(r, sc.shopT.names);
          SC.set(k, sc); buildShop(sc, r); return;
        }
        if (w.ty === 'cop') {
          const p = cornerOf(w.J, 1.0, 0.4); if (!p) { SC.set(k, newScene('none', w.J.x, w.J.z, 0, k)); return; }
          const sc = newScene('cop', p.x, p.z, p.h, k); sc.J = w.J; SC.set(k, sc); buildTrafficCop(sc, r); return;
        }
        const p = cornerOf(w.J, w.ty === 'chai' ? 4.5 : 4.0, 2.2);
        if (!p) { SC.set(k, newScene('none', w.J.x, w.J.z, 0, k)); return; }
        const sc = newScene(w.ty, p.x, p.z, p.h, k); SC.set(k, sc);
        if (w.ty === 'chaat') buildChaat(sc, r); else if (w.ty === 'chai') buildChai(sc, r); else buildAlaav(sc, r);
      };
      job.k = k; pend.push(job);
    }
  },
  debug() { return [...SC.values()].map(s => ({ type: s.type, x: Math.round(s.x), z: Math.round(s.z), n: s.actors.length, name: s.shopName })); },
};
