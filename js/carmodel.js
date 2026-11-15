// Procedural realistic vehicle models: lofted bodies, PBR clearcoat paint, glass, alloy wheels
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ------------------------------------------------------------------ materials
const paintCache = new Map();
let CHEAP = false;
export function paintMat(hex) {
  if (!paintCache.has(hex)) paintCache.set(hex, CHEAP
    ? new THREE.MeshStandardMaterial({ color: hex, metalness: 0.5, roughness: 0.26, envMapIntensity: 1.25 })
    : new THREE.MeshPhysicalMaterial({ color: hex, metalness: 0.45, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1 }));
  return paintCache.get(hex);
}
// phones: clearcoat (2nd specular lobe) is the most expensive pixel in the game -> standard PBR lookalike
export function setCheapMats(on) {
  if (on === CHEAP) return; CHEAP = on; paintCache.clear();
  CM.glass = on ? new THREE.MeshStandardMaterial({ color: '#0b1218', metalness: 0.3, roughness: 0.05, envMapIntensity: 1.8 })
    : new THREE.MeshPhysicalMaterial({ color: '#0b1218', metalness: 0.1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8 });
}
export const CM = {
  glass: new THREE.MeshPhysicalMaterial({ color: '#0b1218', metalness: 0.1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8 }),
  trim: new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.62, metalness: 0.1 }),
  chrome: new THREE.MeshStandardMaterial({ color: '#e8eaee', roughness: 0.12, metalness: 1 }),
  rubber: new THREE.MeshStandardMaterial({ color: '#16161a', roughness: 0.92, metalness: 0 }),
  alloy: new THREE.MeshStandardMaterial({ color: '#b8bcc4', roughness: 0.28, metalness: 0.95 }),
  plate: new THREE.MeshStandardMaterial({ color: '#f2f0e6', roughness: 0.5 }),
  fabric: new THREE.MeshStandardMaterial({ color: '#1a1a1c', roughness: 0.95 }),
  seat: new THREE.MeshStandardMaterial({ color: '#3a2a22', roughness: 0.8 }),
  burnt: new THREE.MeshStandardMaterial({ color: '#1c1a19', roughness: 0.95, metalness: 0.3 }),
  burntGlass: new THREE.MeshStandardMaterial({ color: '#050505', roughness: 1 }),
  interior: new THREE.MeshStandardMaterial({ color: '#1e1e22', roughness: 0.9 }),
};

const BLOB_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const BLOB_MAT = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 64, 4, 32, 64, 64); g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.55, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.save(); x.scale(1, 1); x.fillRect(0, 0, 64, 128); x.restore(); const t = new THREE.CanvasTexture(c); return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, color: '#000000', opacity: 0.8 }); })();
export { BLOB_GEO, BLOB_MAT };
// ------------------------------------------------------------------ helpers
const pl = (pts, u) => { // piecewise linear on [[u,v],...]
  if (u <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (u <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * (u - a) / (b - a); }
  return pts[pts.length - 1][1];
};
const se = (t, n) => Math.sign(t) * Math.pow(Math.abs(t), 2 / n);
const RB = (w, h, d, x, y, z, r = 0.04, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01)).translate(x, y, z);
const clean = (g) => { g = g.index ? g : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g.index ? g.toNonIndexed() : g; };
const merge = (arr) => mergeGeometries(arr.map(clean));

// ------------------------------------------------------------------ body profiles (metres, u: -1 rear .. +1 front)
const PROF = {
  sedan: { yb: [[-1, 0.42], [-0.9, 0.3], [0.88, 0.3], [1, 0.4]], belt: [[-1, 0.78], [-0.9, 0.9], [-0.6, 0.92], [0.45, 0.88], [0.85, 0.8], [1, 0.62]], wf: [[-1, 0.84], [-0.88, 0.97], [0.7, 1], [0.93, 0.92], [1, 0.8]], gh: [-0.66, -0.36, 0.1, 0.42], roofW: 0.74, n: 5 },
  taxi: { yb: [[-1, 0.42], [-0.9, 0.32], [0.88, 0.32], [1, 0.42]], belt: [[-1, 0.84], [-0.86, 0.92], [0.5, 0.92], [0.86, 0.88], [1, 0.7]], wf: [[-1, 0.88], [-0.9, 0.98], [0.8, 1], [1, 0.9]], gh: [-0.56, -0.42, 0.18, 0.36], roofW: 0.8, n: 6 },
  sports: { yb: [[-1, 0.38], [-0.9, 0.24], [0.88, 0.24], [1, 0.3]], belt: [[-1, 0.7], [-0.85, 0.78], [-0.4, 0.8], [0.3, 0.72], [0.8, 0.62], [1, 0.48]], wf: [[-1, 0.86], [-0.7, 1.0], [-0.3, 0.98], [0.5, 0.96], [0.92, 0.9], [1, 0.76]], gh: [-0.8, -0.28, -0.02, 0.46], roofW: 0.66, n: 4 },
  police: { yb: [[-1, 0.52], [-0.93, 0.4], [0.9, 0.4], [1, 0.5]], belt: [[-1, 1.02], [-0.94, 1.08], [0.4, 1.08], [0.8, 1.0], [1, 0.84]], wf: [[-1, 0.92], [-0.94, 0.99], [0.85, 1], [1, 0.9]], gh: [-0.95, -0.9, 0.26, 0.44], roofW: 0.84, n: 6 },
  van: { yb: [[-1, 0.42], [-0.95, 0.34], [0.92, 0.34], [1, 0.42]], belt: [[-1, 1.15], [0.7, 1.15], [0.9, 1.05], [1, 0.9]], wf: [[-1, 0.97], [0.85, 1], [1, 0.92]], gh: [-0.99, -0.98, 0.6, 0.8], roofW: 0.94, n: 8 },
};
PROF.suv = { ...PROF.police }; PROF.army = { ...PROF.police, belt: [[-1, 1.05], [-0.94, 1.1], [0.5, 1.1], [0.85, 1.05], [1, 0.9]], n: 6 };
PROF.super = { ...PROF.sports, yb: [[-1, 0.34], [-0.9, 0.2], [0.88, 0.2], [1, 0.26]], belt: [[-1, 0.66], [-0.85, 0.72], [-0.4, 0.74], [0.3, 0.66], [0.8, 0.56], [1, 0.42]] };

function loftLower(L, W, P, S = 26, K = 18) {
  const pos = [], idx = [];
  for (let s = 0; s <= S; s++) {
    const u = -1 + 2 * s / S, z = u * L / 2;
    const yb = pl(P.yb, u), yt = pl(P.belt, u), a = W / 2 * pl(P.wf, u);
    const yc = (yb + yt) / 2, b = (yt - yb) / 2;
    for (let k = 0; k <= K; k++) { const t = -Math.PI / 2 + k / K * Math.PI * 2; pos.push(a * se(Math.cos(t), P.n), yc + b * se(Math.sin(t), P.n), z); }
  }
  const R = K + 1;
  for (let s = 0; s < S; s++) for (let k = 0; k < K; k++) { const a = s * R + k, b = a + R; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  // end caps
  const base = pos.length / 3;
  for (const [s, flip] of [[0, true], [S, false]]) {
    const u = -1 + 2 * s / S; const c = pos.length / 3; pos.push(0, (pl(P.yb, u) + pl(P.belt, u)) / 2, u * L / 2 * 1.002);
    for (let k = 0; k < K; k++) { const a = s * R + k; if (flip) idx.push(c, a, a + 1); else idx.push(c, a + 1, a); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // fix seam normals: cap verts
  return g;
}
// greenhouse: returns geometry with groups [0: paint roof, 1: glass]
function loftCabin(L, W, H, P, S = 20) {
  const [u0, u1, u2, u3] = P.gh; const pos = [], idx = [];
  const K = 12; // section points: 0 = left base, 1 = left top-start, 2..10 arc, 11 = right base
  const ramp = (u) => u < u1 ? (u - u0) / (u1 - u0) : u > u2 ? (u3 - u) / (u3 - u2) : 1;
  for (let s = 0; s <= S; s++) {
    const u = u0 + (u3 - u0) * s / S, z = u * L / 2;
    const belt = pl(P.belt, u) - 0.07, a = W / 2 * pl(P.wf, u);
    const rp = Math.max(0.0, Math.min(1, ramp(u))); const rs = Math.sqrt(rp);
    const top = belt + (H - belt) * (0.08 + 0.92 * rs);
    const wb = a * 0.86, wt = a * P.roofW * (0.85 + 0.15 * rs);
    const rr = Math.min(0.14, (top - belt) * 0.5);
    pos.push(-wb, belt, z);
    for (let k = 0; k <= 10; k++) { const t = Math.PI - k / 10 * Math.PI; const ex = Math.cos(t), ey = Math.sin(t); pos.push(ex * wt, top - rr + se(ey, 4) * rr, z); }
    pos.push(wb, belt, z);
  }
  const R = K + 1, roofI = [], glassI = [];
  for (let s = 0; s < S; s++) {
    const um = u0 + (u3 - u0) * (s + 0.5) / S; const roof = um > u1 + 0.01 && um < u2 - 0.01;
    for (let k = 0; k < K; k++) {
      const a = s * R + k, b = a + R; const tri = [a, b, a + 1, a + 1, b, b + 1];
      const side = k === 0 || k === K - 1; (roof && !side ? roofI : glassI).push(...tri);
    }
  }
  // rear/front closing caps (glass)
  for (const s of [0, S]) { const c = pos.length / 3; const o = s * R; pos.push(0, pl(P.belt, s ? u3 : u0), (s ? u3 : u0) * L / 2); for (let k = 0; k < K; k++) glassI.push(c, o + k + (s ? 1 : 0), o + k + (s ? 0 : 1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex([...roofI, ...glassI]); g.addGroup(0, roofI.length, 0); g.addGroup(roofI.length, glassI.length, 1); g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ wheels
const wheelCache = {};
function wheelGeos(r, w, spokes = 5) {
  const key = r + ':' + w + ':' + spokes; if (wheelCache[key]) return wheelCache[key];
  // tyre via lathe (axis = Y, rotated to X)
  const pr = [], rim = r * 0.64;
  for (let i = 0; i <= 12; i++) { const t = i / 12 * Math.PI; const y = -Math.cos(t) * w / 2; const x = rim + (r - rim) * (0.55 + 0.45 * Math.sin(t)); pr.push(new THREE.Vector2(x, y)); }
  pr.unshift(new THREE.Vector2(rim * 0.98, -w / 2)); pr.push(new THREE.Vector2(rim * 0.98, w / 2));
  const tyre = new THREE.LatheGeometry(pr, 22).rotateZ(Math.PI / 2);
  // rim: dish + spokes + hub, face at +x
  const parts = [new THREE.CylinderGeometry(rim, rim, w * 0.8, 20, 1, true).rotateZ(Math.PI / 2), new THREE.CylinderGeometry(rim * 0.98, rim * 0.98, 0.02, 20).rotateZ(Math.PI / 2).translate(-w * 0.1, 0, 0), new THREE.CylinderGeometry(rim * 0.22, rim * 0.26, 0.08, 10).rotateZ(Math.PI / 2).translate(w * 0.36, 0, 0)];
  for (let k = 0; k < spokes; k++) { const a = k / spokes * Math.PI * 2; parts.push(new THREE.BoxGeometry(0.04, rim * 0.82, rim * 0.16).translate(w * 0.3, rim * 0.5, 0).rotateX(a)); }
  const rimG = merge(parts);
  const lip = new THREE.TorusGeometry(rim * 0.99, 0.012, 4, 24).rotateY(Math.PI / 2).translate(w * 0.38, 0, 0);
  return (wheelCache[key] = { tyre, rim: rimG, lip });
}
function makeWheel(r, w, side, steel) {
  const G = wheelGeos(r, w, steel ? 8 : 5);
  const grp = new THREE.Group();
  const t = new THREE.Mesh(G.tyre, CM.rubber); t.castShadow = true; grp.add(t);
  const rg = new THREE.Group(); const rm = new THREE.Mesh(G.rim, steel ? CM.trim : CM.alloy); rg.add(rm); rg.add(new THREE.Mesh(G.lip, CM.chrome));
  grp.add(rg);
  if (side < 0) grp.scale.x = -1;
  return grp;
}

// ------------------------------------------------------------------ body geometry cache per type
const bodyCache = {};
function carGeos(type, s) {
  if (bodyCache[type]) return bodyCache[type];
  const L = s.len, W = s.wid, H = s.h, P = PROF[type];
  const lower = loftLower(L, W, P), cabin = loftCabin(L, W, H, P);
  const beltF = pl(P.belt, 0.95), aF = W / 2 * pl(P.wf, 0.95), zF = L / 2 * 0.985, zR = -L / 2 * 0.985;
  const trim = [], lights = [], tails = [], chrome = [], plate = [];
  // bumpers
  const wF = W * pl(P.wf, 0.97) * 0.97, wR = W * pl(P.wf, -0.97) * 0.97, ybF = pl(P.yb, 0.96), ybR = pl(P.yb, -0.96);
  trim.push(RB(wF, 0.2, 0.22, 0, ybF + 0.1, L / 2 - 0.1, 0.08), RB(wR, 0.2, 0.22, 0, ybR + 0.1, -L / 2 + 0.1, 0.08));
  // grille + intake
  trim.push(RB(W * 0.5, (beltF - 0.5) * 0.55, 0.06, 0, 0.5 + (beltF - 0.5) * 0.45, zF - 0.02, 0.02));
  // side skirts
  trim.push(RB(0.06, 0.12, L * 0.5, W / 2 * 0.97, 0.34, 0, 0.03), RB(0.06, 0.12, L * 0.5, -W / 2 * 0.97, 0.34, 0, 0.03));
  // mirrors
  const mz = (P.gh[3] - 0.04) * L / 2, my = pl(P.belt, P.gh[3]) + 0.12;
  const mirrors = [RB(0.2, 0.12, 0.1, W / 2 + 0.06, my, mz, 0.04), RB(0.2, 0.12, 0.1, -W / 2 - 0.06, my, mz, 0.04)];
  // lights
  const ly = beltF - 0.1;
  lights.push(RB(aF * 0.42, 0.11, 0.08, aF * 0.6, ly, zF - 0.03, 0.04), RB(aF * 0.42, 0.11, 0.08, -aF * 0.6, ly, zF - 0.03, 0.04));
  const ty = pl(P.belt, -0.95) - 0.12, aR = W / 2 * pl(P.wf, -0.95);
  tails.push(RB(aR * 0.5, 0.13, 0.06, aR * 0.62, ty, zR + 0.02, 0.03), RB(aR * 0.5, 0.13, 0.06, -aR * 0.62, ty, zR + 0.02, 0.03));
  plate.push(RB(0.52, 0.12, 0.03, 0, 0.42, L / 2 + 0.05, 0.01), RB(0.52, 0.12, 0.03, 0, ty - 0.14, -L / 2 - 0.0, 0.01));
  chrome.push(new THREE.CylinderGeometry(0.035, 0.035, 0.18, 8).rotateX(Math.PI / 2).translate(-W * 0.3, 0.3, -L / 2 - 0.02));
  // wheel arch liners
  const wz = L * (type === 'van' ? 0.34 : 0.33), wr = type === 'van' || type === 'police' || type === 'suv' ? 0.4 : type === 'army' ? 0.46 : type === 'sports' || type === 'super' ? 0.36 : 0.34;
  for (const z of [wz, -wz]) for (const sx of [-1, 1]) trim.push(new THREE.TorusGeometry(wr + 0.06, 0.05, 5, 12, Math.PI).rotateY(Math.PI / 2).translate(sx * W / 2 * 0.985, wr, z));
  // interior hint (dark box under glass so cabin isn't hollow)
  const interior = RB(W * 0.82, 0.3, L * (P.gh[3] - P.gh[0]) * 0.45, 0, pl(P.belt, 0) - 0.05, (P.gh[0] + P.gh[3]) / 4 * L, 0.05);
  const res = { lower, cabin, trim: merge(trim), mirrors: merge(mirrors), lights: merge(lights), tails: merge(tails), chrome: merge(chrome), plate: merge(plate), interior, wz, wr };
  return (bodyCache[type] = res);
}

// ------------------------------------------------------------------ public: build model
export function buildCar(type, s, color, LIGHT_MAT, TAIL_MAT, SIREN) {
  const grp = new THREE.Group(); const body = new THREE.Group(); grp.add(body);
  const paints = [], glasses = [], wheels = [];
  const add = (geo, mat, cast = true, tgt = body) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = false; tgt.add(m); return m; };
  if (type === 'rickshaw') buildRickshaw(s, color, body, add, paints, wheels, LIGHT_MAT, TAIL_MAT, grp);
  else if (type === 'bus') buildBus(s, color, body, add, paints, glasses, wheels, LIGHT_MAT, TAIL_MAT, grp);
  else {
    const g = carGeos(type, s);
    const low = type === 'taxi' ? '#121214' : color; const top = color;
    const pm = paintMat(low), tm = paintMat(top);
    paints.push(add(g.lower, pm));
    const cab = add(g.cabin, [tm, CM.glass]); paints.push(cab); glasses.push(cab);
    add(g.trim, CM.trim); add(g.mirrors, pm); add(g.lights, LIGHT_MAT, false); add(g.tails, TAIL_MAT, false); add(g.chrome, CM.chrome, false); add(g.plate, CM.plate, false); add(g.interior, CM.interior, false);
    if (type === 'police') {
      add(RB(0.03, 0.2, s.len * 0.8, s.wid / 2 + 0.005, 0.72, 0, 0.01).toNonIndexed(), paintMat('#1f4fbf'), false);
      add(RB(0.03, 0.2, s.len * 0.8, -s.wid / 2 - 0.005, 0.72, 0, 0.01).toNonIndexed(), paintMat('#1f4fbf'), false);
    }
    if (type === 'taxi') add(RB(0.5, 0.16, 0.28, 0, s.h + 0.08, -0.05 * s.len, 0.03), paintMat('#ffd60a'));
    if (type === 'sports') { const sy = pl(PROF.sports.belt, -0.92); add(RB(s.wid * 0.86, 0.04, 0.3, 0, sy + 0.18, -s.len / 2 + 0.22, 0.02), CM.trim); for (const sx of [-0.3, 0.3]) add(RB(0.04, 0.2, 0.08, sx * s.wid, sy + 0.08, -s.len / 2 + 0.24, 0.01), CM.trim, false); }
    for (const z of [g.wz, -g.wz]) for (const sx of [-1, 1]) { const w = makeWheel(g.wr, 0.24, sx, type === 'van'); w.position.set(sx * (s.wid / 2 - 0.14), g.wr, z); w.userData.front = z > 0; grp.add(w); wheels.push(w); }
  }
  const blob = new THREE.Mesh(BLOB_GEO, BLOB_MAT); blob.scale.set(s.wid * 1.25, 1, s.len * 1.12); blob.position.y = 0.03; blob.renderOrder = 1; grp.add(blob);
  let siren = null;
  if (type === 'police') {
    siren = new THREE.Group();
    const r = new THREE.Mesh(RB(0.48, 0.12, 0.26, -0.27, 0.08, 0, 0.04), SIREN.red); const b = new THREE.Mesh(RB(0.48, 0.12, 0.26, 0.27, 0.08, 0, 0.04), SIREN.blue);
    siren.add(r, b); siren.add(new THREE.Mesh(RB(1.1, 0.08, 0.3, 0, 0, 0, 0.03), CM.trim)); siren.position.set(0, s.h + 0.04, -0.05 * s.len); body.add(siren);
  }
  // LOD set: small parts hidden when the car is far away (saves ~12-18 draw calls per distant car)
  const detail = [], DET = new Set([CM.chrome, CM.plate, CM.interior, CM.alloy, CM.trim]);
  grp.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && DET.has(o.material) && o.parent !== siren) detail.push(o); });
  for (const w of wheels) for (const c of w.children) if (c.isGroup) detail.push(c);
  return { grp, body, wheels, siren, paints, glasses, detail };
}

function buildRickshaw(s, color, body, add, paints, wheels, LIGHT_MAT, TAIL_MAT, grp) {
  const W = s.wid, L = s.len, H = s.h; const pm = paintMat(color), green = paintMat('#1f4a2a');
  // floor tub + rear body
  paints.push(add(RB(W, 0.42, L * 0.62, 0, 0.5, -L * 0.16, 0.12, 3), green));
  paints.push(add(RB(W * 0.96, 0.32, L * 0.62, 0, 0.84, -L * 0.16, 0.1, 3), pm));
  // front nose / cowl
  const nose = new THREE.CylinderGeometry(0.28, 0.42, 0.95, 14, 1).scale(1.4, 1, 0.7).translate(0, 0.78, L * 0.36);
  paints.push(add(nose, pm));
  add(RB(W * 0.9, 0.06, 0.6, 0, 1.0, L * 0.2, 0.03), CM.trim); // dash
  // windshield
  add(RB(W * 0.78, 0.55, 0.03, 0, 1.38, L * 0.28, 0.02), CM.glass, false);
  // canopy: half cylinder shell
  const can = new THREE.CylinderGeometry(W / 2 * 1.02, W / 2 * 1.02, L * 0.78, 18, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateZ(0).scale(1, 0.42, 1);
  can.rotateY(0); const cm = add(can.translate(0, H - 0.26, -L * 0.08), CM.fabric); cm.material.side = THREE.DoubleSide;
  add(RB(W * 1.02, 0.5, 0.04, 0, H - 0.5, -L * 0.47, 0.02), CM.fabric);
  // pillars
  for (const sx of [-1, 1]) { add(new THREE.CylinderGeometry(0.025, 0.025, H - 0.95, 6).translate(sx * (W / 2 - 0.06), 0.95 + (H - 0.95) / 2, L * 0.27), CM.chrome, false); add(new THREE.CylinderGeometry(0.025, 0.025, H - 0.95, 6).translate(sx * (W / 2 - 0.04), 0.95 + (H - 0.95) / 2, -L * 0.44), CM.chrome, false); }
  // seats + handlebar
  add(RB(W * 0.86, 0.18, 0.55, 0, 1.06, -L * 0.3, 0.06), CM.seat); add(RB(W * 0.86, 0.5, 0.12, 0, 1.3, -L * 0.42, 0.05), CM.seat);
  add(RB(0.32, 0.14, 0.32, 0, 1.06, L * 0.12, 0.05), CM.seat);
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6).rotateZ(Math.PI / 2).translate(0, 1.18, L * 0.22), CM.chrome, false);
  add(RB(0.2, 0.14, 0.06, 0, 0.98, L * 0.5 - 0.02, 0.04), LIGHT_MAT, false);
  add(RB(0.16, 0.1, 0.04, W * 0.35, 0.8, -L * 0.47, 0.02), TAIL_MAT, false); add(RB(0.16, 0.1, 0.04, -W * 0.35, 0.8, -L * 0.47, 0.02), TAIL_MAT, false);
  add(RB(0.5, 0.12, 0.03, 0, 0.62, -L * 0.48, 0.01), CM.plate, false);
  const wr = 0.27;
  for (const [x, z, f] of [[0, L * 0.36, true], [W / 2 - 0.08, -L * 0.33, false], [-W / 2 + 0.08, -L * 0.33, false]]) { const w = makeWheel(wr, 0.13, x < 0 ? -1 : 1, true); w.position.set(x, wr, z); w.userData.front = f; grp.add(w); wheels.push(w); }
  add(new THREE.TorusGeometry(0.33, 0.05, 5, 12, Math.PI).rotateY(Math.PI / 2).translate(0, 0.32, L * 0.36), CM.trim);
}
function buildBus(s, color, body, add, paints, glasses, wheels, LIGHT_MAT, TAIL_MAT, grp) {
  const W = s.wid, L = s.len, H = s.h; const pm = paintMat(color), cream = paintMat('#efe6cf');
  paints.push(add(RB(W, 1.25, L, 0, 0.35 + 0.62, 0, 0.12, 3), pm));
  paints.push(add(RB(W * 0.995, 0.3, L * 0.998, 0, 1.73, 0, 0.06), cream));
  paints.push(add(RB(W, 0.5, L, 0, H - 0.25, 0, 0.18, 3), pm));
  const gl = add(RB(W * 0.98, 0.95, L * 0.97, 0, 2.35, 0, 0.06), CM.glass); glasses.push(gl);
  // window pillars
  const pil = []; for (let z = -L / 2 + 0.6; z < L / 2 - 0.4; z += 1.25) for (const sx of [-1, 1]) pil.push(RB(0.04, 0.95, 0.12, sx * W * 0.495, 2.35, z, 0.01));
  add(merge(pil), pm, false);
  add(RB(W * 0.9, 1.3, 0.05, 0, 2.15, L / 2 - 0.0, 0.03), CM.glass, false);
  add(RB(W * 0.7, 0.3, 0.05, 0, 2.95, L / 2 + 0.01, 0.02), CM.trim, false); // destination board
  add(RB(W * 0.96, 0.3, 0.2, 0, 0.45, L / 2 - 0.05, 0.08), CM.trim); add(RB(W * 0.96, 0.3, 0.2, 0, 0.45, -L / 2 + 0.05, 0.08), CM.trim);
  for (const sx of [-1, 1]) { add(RB(0.32, 0.18, 0.05, sx * (W / 2 - 0.3), 0.85, L / 2 + 0.01, 0.04), LIGHT_MAT, false); add(RB(0.25, 0.3, 0.05, sx * (W / 2 - 0.25), 1.0, -L / 2 - 0.01, 0.04), TAIL_MAT, false); }
  const wr = 0.5;
  for (const z of [L * 0.32, -L * 0.3]) for (const sx of [-1, 1]) { const w = makeWheel(wr, 0.3, sx, true); w.position.set(sx * (W / 2 - 0.2), wr, z); w.userData.front = z > 0; grp.add(w); wheels.push(w); add(new THREE.TorusGeometry(wr + 0.08, 0.06, 5, 12, Math.PI).rotateY(Math.PI / 2).translate(sx * W / 2 * 0.99, wr, z), CM.trim, false); }
}
