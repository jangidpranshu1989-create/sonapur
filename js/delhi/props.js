// Instanced Indian street furniture shared by all tiles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M, crownGeo } from '../mats.js';
import { G } from '../state.js';
import { R } from '../render.js';
import { GB } from './geo.js';

export const PROPS = {};
const dummy = new THREE.Object3D();
const VC = () => PROPS.vc || (PROPS.vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));

function geoOf(fn) { const g = new GB(); fn(g); return g.geometry(); }
function initGeos() {
  if (PROPS.ready) return; PROPS.ready = true;
  const lowTier = G.q.tier === 'lite' || G.q.tier === 'low';
  PROPS.trunk = new THREE.CylinderGeometry(0.16, 0.3, 4.2, 6).translate(0, 2.1, 0);
  PROPS.crownA = crownGeo(2.8, 5.0, G.q.leafCards || 12, 3);
  PROPS.crownB = crownGeo(3.6, 6.2, G.q.leafCards || 12, 7);
  PROPS.crownC = crownGeo(1.4, 6.0, Math.max(6, (G.q.leafCards || 12) >> 1), 11).scale(1, 1.25, 1);
  PROPS.fill = new THREE.IcosahedronGeometry(2.0, lowTier ? 0 : 1).scale(1, 0.75, 1).translate(0, 5.0, 0);
  // footpath lamp (single arm), deck lamp (double arm), small metro lamp
  PROPS.lamp0 = geoOf(g => { g.col('#6e7276').cyl(0, 0, 0, 0.08, 0.13, 8, 6, false); g.col('#6e7276').box(0, 7.8, 0.9, 0.1, 0.1, 1.9); g.col('#3a3a3a').box(0, 7.65, 1.8, 0.35, 0.16, 0.7); });
  PROPS.lamp1 = geoOf(g => { g.col('#8a8e92').cyl(0, 0, 0, 0.1, 0.16, 9, 6, false); g.col('#8a8e92').box(0, 8.8, 0, 0.1, 0.1, 3.6); g.col('#3a3a3a').box(0, 8.65, 1.75, 0.35, 0.16, 0.7); g.box(0, 8.65, -1.75, 0.35, 0.16, 0.7); });
  PROPS.lamp2 = geoOf(g => { g.col('#9aa0a6').cyl(0, 0, 0, 0.06, 0.08, 4.5, 5, false); g.col('#3a3a3a').box(0, 4.4, 0.4, 0.25, 0.12, 0.5); });
  // bijli pole (concrete) with cross arm + transformer on some
  PROPS.pole = geoOf(g => { g.col('#9a958c').box(0, 0, 0, 0.22, 9, 0.22); g.col('#5a5a5a').box(0, 8.4, 0, 2.0, 0.1, 0.12); g.col('#5a5a5a').box(0, 7.7, 0, 1.4, 0.1, 0.1); });
  // cow: white/brown body with hump and horns
  PROPS.cow = geoOf(g => {
    g.col('#efe9df').box(0, 0.75, 0, 0.55, 0.65, 1.55); g.col('#e6dfd2').box(0, 1.15, 0.45, 0.42, 0.25, 0.35); // hump
    g.col('#e8e2d8').box(0, 0.95, 0.95, 0.32, 0.36, 0.45); g.col('#3a3a3a').box(0, 0.9, 1.2, 0.22, 0.16, 0.12);
    g.col('#8a7a60').box(0.14, 1.2, 0.9, 0.05, 0.22, 0.05); g.box(-0.14, 1.2, 0.9, 0.05, 0.22, 0.05);
    g.col('#d8d0c4'); for (const [x, z] of [[-0.18, -0.6], [0.18, -0.6], [-0.18, 0.55], [0.18, 0.55]]) g.box(x, 0, z, 0.12, 0.78, 0.12);
    g.col('#ccc4b8').box(0, 0.6, -0.85, 0.04, 0.5, 0.04);
  });
  // thela (fruit/veg handcart) with umbrella
  PROPS.stall0 = geoOf(g => {
    g.col('#6a4a2a').box(0, 0.55, 0, 1.2, 0.12, 2.2); g.col('#3a3a3a').cyl(0.62, 0.35, 0.5, 0.34, 0.34, 0.06, 10); g.cyl(-0.68, 0.35, 0.5, 0.34, 0.34, 0.06, 10);
    g.col('#4a3a2a').box(0, 0, -1.0, 0.06, 0.55, 0.06);
    const F = ['#e8302a', '#f2a020', '#4aa02a', '#f4d020', '#9a2a6a', '#e86a20'];
    for (let i = 0; i < 18; i++) { g.col(F[i % 6]).box(((i % 3) - 1) * 0.34, 0.67, (Math.floor(i / 3) - 2.5) * 0.34, 0.3, 0.14 + (i % 2) * 0.06, 0.3); }
    g.col('#555').cyl(0, 0.67, 0, 0.025, 0.025, 1.7, 4, false); g.col('#d83a2a').cyl(0, 2.3, 0, 0.02, 1.3, 0.45, 8); g.col('#f2e8d0').cyl(0, 2.32, 0, 0.01, 0.6, 0.47, 8);
  });
  // chai tapri: small khokha with tin roof, kettle, benches
  PROPS.stall1 = geoOf(g => {
    g.col('#2a5a8a').box(0, 0, 0, 1.8, 1.0, 1.2); g.col('#8a6a4a').box(0, 1.0, 0.1, 1.9, 0.08, 1.3); g.col('#5a4a3a').box(0.85, 1.08, -0.5, 0.06, 1.2, 0.06); g.box(-0.85, 1.08, -0.5, 0.06, 1.2, 0.06);
    g.col('#9aa0a6').box(0, 2.25, 0, 2.3, 0.06, 1.9); g.col('#c0c0c0').cyl(-0.4, 1.08, 0.2, 0.14, 0.17, 0.26, 8); g.col('#1a1a1a').cyl(-0.4, 1.0, 0.2, 0.2, 0.2, 0.08, 8);
    g.col('#f2c200').box(0, 1.55, 0.62, 1.6, 0.35, 0.04); g.col('#6a4a2a').box(0, 0.4, 1.4, 1.8, 0.08, 0.36); g.box(0.75, 0, 1.4, 0.08, 0.4, 0.3); g.box(-0.75, 0, 1.4, 0.08, 0.4, 0.3);
  });
  // paan / cigarette khokha with colourful packets
  PROPS.stall2 = geoOf(g => {
    g.col('#2a7a3a').box(0, 0, 0, 1.4, 1.1, 1.0); g.col('#e8e0c8').box(0, 1.1, 0, 1.4, 1.0, 1.0); g.col('#c8b088').box(0, 1.15, 0.51, 1.2, 0.8, 0.02);
    const F = ['#e8302a', '#2a6ad0', '#f2c020', '#ffffff', '#20a050', '#d040a0']; for (let i = 0; i < 12; i++) g.col(F[i % 6]).box(-0.45 + (i % 6) * 0.18, 1.3 + Math.floor(i / 6) * 0.32, 0.52, 0.14, 0.2, 0.03);
    g.col('#b8402c').box(0, 2.1, 0.15, 1.7, 0.08, 1.5); g.col('#ffd400').box(0, 2.18, 0.82, 1.6, 0.35, 0.04);
  });
  // DTC bus shelter
  PROPS.shelter = geoOf(g => {
    g.col('#8a9096'); for (const x of [-3.6, 3.6]) { g.box(x, 0, -0.8, 0.1, 2.7, 0.1); g.box(x, 0, 0.6, 0.1, 2.5, 0.1); }
    g.col('#2c8a4a').box(0, 2.6, -0.1, 7.6, 0.1, 2.0); g.col('#c8ced4').box(0, 2.7, -0.1, 7.4, 0.06, 1.8);
    g.col('#3a7ac0').box(0, 0.4, -0.85, 7.0, 2.1, 0.05); g.col('#e8e8e8').box(0, 0.45, -0.4, 6.0, 0.06, 0.45); g.col('#8a9096').box(-2.5, 0, -0.4, 0.06, 0.45, 0.4); g.box(2.5, 0, -0.4, 0.06, 0.45, 0.4);
    g.col('#1a6e3a').box(3.9, 0, 0.8, 0.08, 3.2, 0.08); g.col('#1a6e3a').box(3.9, 3.0, 0.8, 0.06, 0.6, 0.9);
  });
  // rooftop tanks
  PROPS.tank0 = geoOf(g => { g.col('#1d1d1f').cyl(0, 0.5, 0, 0.62, 0.72, 1.45, 12); g.col('#1d1d1f').cyl(0, 1.95, 0, 0.18, 0.62, 0.16, 12); g.col('#6a6a6a').box(0, 0, 0, 1.6, 0.5, 1.6); });
  PROPS.tank1 = geoOf(g => { g.col('#e8e8e2').cyl(0, 0.5, 0, 0.7, 0.7, 1.2, 12); g.col('#4a7ac0').cyl(0, 1.7, 0, 0.2, 0.7, 0.2, 12); g.col('#6a6a6a').box(0, 0, 0, 1.6, 0.5, 1.6); });
  PROPS.dish = geoOf(g => { g.col('#e0e0e0').cyl(0, 0.3, 0, 0.45, 0.05, 0.18, 10); g.col('#777').box(0, 0, 0, 0.05, 0.4, 0.05); });
  // parked car silhouette (instance-coloured)
  PROPS.car = geoOf(g => { g.col('#ffffff').box(0, 0.32, 0, 1.68, 0.62, 3.9); g.col('#ffffff').box(0, 0.94, -0.15, 1.5, 0.5, 2.1); g.col('#2a3440').box(0, 0.96, -0.15, 1.52, 0.38, 1.9); g.col('#111'); for (const [x, z] of [[-0.78, 1.25], [0.78, 1.25], [-0.78, -1.25], [0.78, -1.25]]) g.box(x, 0, z, 0.22, 0.6, 0.6); });
  PROPS.carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.4 });
  // hoardings: one atlas, 8 boards
  PROPS.boardTex = adAtlas(); PROPS.boardMat = new THREE.MeshStandardMaterial({ map: PROPS.boardTex, roughness: 0.6, emissive: new THREE.Color('#ffffff'), emissiveMap: PROPS.boardTex, emissiveIntensity: 0.05 });
  PROPS.boardFrame = geoOf(g => { g.col('#5a5e62').box(-3.5, 0, 0, 0.35, 9, 0.35); g.box(3.5, 0, 0, 0.35, 9, 0.35); g.col('#3a3e42').box(0, 6.9, -0.12, 12.6, 4.4, 0.18); });
  PROPS.boards = []; for (let k = 0; k < 8; k++) { const pg = new THREE.PlaneGeometry(12, 4).translate(0, 9.1, 0.0); const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, ((k % 4) + uv.getX(i)) / 4, (Math.floor(k / 4) + uv.getY(i)) / 2); PROPS.boards.push(pg); }
  PROPS.signMatCache = new Map();
}
const ADS = [['AMOOL', 'Makhan Jaisa Mulayam', '#e8202a', '#ffffff'], ['DELHI METRO', 'Ride Smart · Card Recharge', '#1f4fa0', '#ffffff'], ['DABAR CHYAWANPRASH', 'Immunity ka Dum', '#c8102e', '#ffd400'], ['BHARAT TOURISM', 'Incredible India', '#ff7a00', '#ffffff'], ['DTC CNG', 'Green Buses · Clean Delhi', '#1a8a3a', '#ffffff'], ['PARLAY-G', 'Bachpan ka Swaad', '#ffd400', '#d0202a'], ['THUNDER UP', 'Toofani Thanda', '#101820', '#ff2a2a'], ['DELHI POLICE', 'Dial 112 · Aapki Suraksha', '#1f3c88', '#ffd400']];
function adAtlas() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const x = c.getContext('2d');
  ADS.forEach(([t, s, bg, fg], k) => {
    const ox = (k % 4) * 512, oy = (1 - Math.floor(k / 4)) * 512; // flip y for uv
    const gr = x.createLinearGradient(ox, oy, ox + 512, oy + 512); gr.addColorStop(0, bg); gr.addColorStop(1, '#000000'); x.fillStyle = bg; x.fillRect(ox, oy, 512, 512); x.globalAlpha = 0.35; x.fillStyle = gr; x.fillRect(ox, oy, 512, 512); x.globalAlpha = 1;
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${Math.min(120, 900 / t.length)}px Arial Black, Arial, sans-serif`; x.fillText(t, ox + 256, oy + 210);
    x.font = '600 44px Arial, sans-serif'; x.fillText(s, ox + 256, oy + 330);
    x.strokeStyle = fg; x.lineWidth = 10; x.strokeRect(ox + 14, oy + 14, 484, 484);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// sign atlas for one tile (POI boards, metro names, pump brands)
function signAtlas(signs) {
  const N = Math.min(signs.length, 64); if (!N) return null; const cols = 4, rows = Math.ceil(N / cols);
  const c = document.createElement('canvas'); c.width = 1024; c.height = rows * 64 * 1; const x = c.getContext('2d');
  for (let k = 0; k < N; k++) {
    const sg = signs[k]; const ox = (k % cols) * 256, oy = Math.floor(k / cols) * 64;
    x.fillStyle = sg.bg; x.fillRect(ox, oy, 256, 64); x.strokeStyle = sg.fg; x.lineWidth = 3; x.strokeRect(ox + 3, oy + 3, 250, 58);
    x.fillStyle = sg.fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `800 ${Math.min(30, 420 / Math.max(6, sg.title.length))}px Arial, sans-serif`; x.fillText(sg.title, ox + 128, oy + (sg.sub ? 24 : 32));
    if (sg.sub) { x.font = '600 14px Arial, sans-serif'; x.fillText(sg.sub, ox + 128, oy + 50); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const g = new GB(); const post = new GB();
  for (let k = 0; k < N; k++) {
    const sg = signs[k]; const u0 = (k % cols) / cols, u1 = u0 + 1 / cols, v1 = 1 - Math.floor(k / cols) / rows, v0 = v1 - 1 / rows;
    const nx = Math.sin(sg.ry), nz = Math.cos(sg.ry), rx = nz, rz = -nx; // right vector
    const hw = sg.w / 2, hh = sg.h / 2; const x0 = sg.x + nx * 0.06, z0 = sg.z + nz * 0.06;
    const a = g.v(x0 - rx * hw, sg.y - hh, z0 - rz * hw, nx, 0, nz, u0, v0), b = g.v(x0 + rx * hw, sg.y - hh, z0 + rz * hw, nx, 0, nz, u1, v0), cc = g.v(x0 + rx * hw, sg.y + hh, z0 + rz * hw, nx, 0, nz, u1, v1), d = g.v(x0 - rx * hw, sg.y + hh, z0 - rz * hw, nx, 0, nz, u0, v1);
    // choose winding so the face points along n
    const ex = (x0 + rx * hw) - (x0 - rx * hw), ez = (z0 + rz * hw) - (z0 - rz * hw); if ((-ez * nx + ex * nz) > 0) g.I.push(a, b, cc, a, cc, d); else g.I.push(a, cc, b, a, d, cc);
    post.col('#2a2a2a').box(sg.x, sg.y - hh - 0.05, sg.z, sg.w + 0.2, sg.h + 0.1, 0.1, sg.ry);
    if (sg.post) { post.col('#6a6a6a').box(sg.x - rx * (hw - 0.3), 0, sg.z - rz * (hw - 0.3), 0.14, sg.y - hh, 0.14); post.box(sg.x + rx * (hw - 0.3), 0, sg.z + rz * (hw - 0.3), 0.14, sg.y - hh, 0.14); }
  }
  const mat = new THREE.MeshStandardMaterial({ map: t, emissive: new THREE.Color('#ffffff'), emissiveMap: t, emissiveIntensity: 0.25, roughness: 0.6 });
  PROPS.signMats = PROPS.signMats || new Set(); PROPS.signMats.add(mat);
  return [new THREE.Mesh(g.geometry(), mat), !post.I.length ? null : new THREE.Mesh(post.geometry(), VC())];
}

export function makeProps() {
  initGeos();
  const P = { trees: [], lamps: [], poles: [], cows: [], stalls: [], shelters: [], boards: [], tanks: [], dishes: [], cars: [], signs: [], lampGlows: [] };
  P.build = (group, lowTier) => buildInstances(P, group, lowTier);
  return P;
}
// spatial chunks (Unity-style culling): one InstancedMesh per 128 m cell so frustum culling works,
// plus a per-type draw distance (world.js hides chunks beyond it). Small clutter fades out first.
const CELL = 128; const CULL = new Map();
function inst(group, geo, mat, arr, set, shadow, col) {
  if (!arr.length) return null;
  const cells = new Map();
  arr.forEach((a) => { set(a); const k = Math.floor(dummy.position.x / CELL) + ',' + Math.floor(dummy.position.z / CELL); (cells.get(k) || cells.set(k, []).get(k)).push(a); });
  const cull = CULL.get(geo) || 300; let first = null;
  for (const list of cells.values()) {
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((a, i) => { set(a); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (col) m.setColorAt(i, col(a)); });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere(); m.castShadow = !!shadow; m.receiveShadow = false; m.matrixAutoUpdate = false;
    const bs = m.boundingSphere; m.userData.cull = cull; m.userData.cx = bs.center.x; m.userData.cz = bs.center.z; m.userData.cr = bs.radius;
    group.add(m); first = first || m;
  }
  return first;
}
const _col = new THREE.Color();
function buildInstances(P, group, lowTier) {
  const SH = G.q.shadows && !lowTier;
  const F = Math.min(1, (G.q.fogFar || 760) / 760);
  for (const [k, d] of [['trunk', 460], ['crownA', 460], ['crownB', 460], ['crownC', 460], ['fill', 200], ['lamp0', 320], ['lamp1', 320], ['lamp2', 320], ['pole', 380], ['cow', 110], ['stall0', 170], ['stall1', 170], ['stall2', 170], ['shelter', 200], ['boardFrame', 260], ['tank0', 170], ['tank1', 170], ['dish', 130], ['car', 230]]) if (PROPS[k]) CULL.set(PROPS[k], d * (0.6 + 0.4 * F));
  const tset = ([x, z, s, ty]) => { dummy.position.set(x, 0, z); dummy.rotation.set(0, (x * 13 + z) % 6, 0); dummy.scale.setScalar(s * (ty === 1 ? 1.35 : 1)); };
  inst(group, PROPS.trunk, M.bark, P.trees, tset, SH);
  const byT = [[], [], []]; for (const t of P.trees) byT[t[3] || 0].push(t);
  const lc = (t) => _col.setHSL(0.2 + ((t[0] * 7.1 + t[1] * 3.3) % 1) * 0.09, 0.32 + ((t[0] * 1.7) % 1) * 0.2, 0.36 + ((t[1] * 2.3) % 1) * 0.14);
  inst(group, PROPS.crownA, M.leaf, byT[0], tset, G.q.shadows, lc); inst(group, PROPS.crownB, M.leaf, byT[1], tset, G.q.shadows, lc); inst(group, PROPS.crownC, M.leaf, byT[2], tset, G.q.shadows, lc);
  if (!lowTier) inst(group, PROPS.fill, M.leafFill, byT[0].concat(byT[1]), tset);
  const lset = ([x, z, ry, y]) => { dummy.position.set(x, y, z); dummy.rotation.set(0, ry, 0); dummy.scale.setScalar(1); };
  for (const ty of [0, 1, 2]) { const L = P.lamps.filter(l => l[4] === ty); inst(group, PROPS['lamp' + ty], VC(), L, lset); for (const l of L) { const ry = l[2]; P.lampGlows.push(l[0] + (ty === 1 ? 0 : Math.sin(ry) * (ty === 2 ? 0.4 : 1.8)), l[3] + (ty === 1 ? 8.5 : ty === 2 ? 4.3 : 7.5), l[1] + (ty === 1 ? 0 : Math.cos(ry) * (ty === 2 ? 0.4 : 1.8))); } }
  // bijli poles + sagging wires
  if (P.poles.length) {
    inst(group, PROPS.pole, VC(), P.poles, ([x, z, ry]) => { dummy.position.set(x, 0, z); dummy.rotation.set(0, ry + Math.PI / 2, 0); dummy.scale.setScalar(1); }, SH);
    const wp = []; const bySeg = new Map(); for (const p of P.poles) { let l = bySeg.get(p[3]); if (!l) bySeg.set(p[3], l = []); l.push(p); }
    const wire = (ax, az, bx, bz, y, sag, ox, oz) => { let px = ax + ox, py = y, pz = az + oz; for (let t = 1; t <= 6; t++) { const u = t / 6, x = ax + (bx - ax) * u + ox, z = az + (bz - az) * u + oz, yy = y - sag * 4 * u * (1 - u); wp.push(px, py, pz, x, yy, z); px = x; py = yy; pz = z; } };
    for (const l of bySeg.values()) for (let k = 1; k < l.length; k++) { const A = l[k - 1], B = l[k]; const cx = Math.cos(A[2]), sz = -Math.sin(A[2]); for (const [o, y] of [[-0.9, 8.5], [0, 8.5], [0.9, 8.5], [-0.6, 7.8], [0.6, 7.8]]) wire(A[0], A[1], B[0], B[1], y, 0.5 + Math.abs(o) * 0.3, cx * o, sz * o); if (Math.abs(A[0] * 7 + A[1]) % 3 < 1.2) wire(A[0], A[1], A[0] + Math.sin(A[2] + 1.57) * 6, A[1] + Math.cos(A[2] + 1.57) * 6, 7.8, 0.9, 0, 0); }
    if (wp.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); const w = new THREE.LineSegments(g, M.wire); group.add(w); }
  }
  inst(group, PROPS.cow, VC(), P.cows, ([x, z, ry, h]) => { dummy.position.set(x, 0, z); dummy.rotation.set(0, ry, 0); dummy.scale.setScalar(0.9 + h * 0.25); }, SH, (a) => _col.setHSL(0.08, a[3] < 0.3 ? 0.4 : 0.05, a[3] < 0.3 ? 0.45 : 0.9));
  for (const ty of [0, 1, 2]) inst(group, PROPS['stall' + ty], VC(), P.stalls.filter(s => s[3] === ty), ([x, z, ry]) => { dummy.position.set(x, 0.16, z); dummy.rotation.set(0, ry, 0); dummy.scale.setScalar(1); }, SH);
  inst(group, PROPS.shelter, VC(), P.shelters, ([x, z, ry]) => { dummy.position.set(x, 0.16, z); dummy.rotation.set(0, ry, 0); dummy.scale.setScalar(1); }, SH);
  if (P.boards.length) { inst(group, PROPS.boardFrame, VC(), P.boards, ([x, z, ry]) => { dummy.position.set(x, 0, z); dummy.rotation.set(0, ry, 0); dummy.scale.setScalar(1); }, SH); for (let k = 0; k < 8; k++) inst(group, PROPS.boards[k], PROPS.boardMat, P.boards.filter(b => b[3] === k), ([x, z, ry]) => { dummy.position.set(x, 0, z); dummy.rotation.set(0, ry, 0); dummy.scale.setScalar(1); }); }
  inst(group, PROPS.tank0, VC(), P.tanks.filter(t => !t[3]), ([x, y, z]) => { dummy.position.set(x, y, z); dummy.rotation.set(0, x % 3, 0); dummy.scale.setScalar(1); });
  inst(group, PROPS.tank1, VC(), P.tanks.filter(t => t[3]), ([x, y, z]) => { dummy.position.set(x, y, z); dummy.rotation.set(0, x % 3, 0); dummy.scale.setScalar(1); });
  inst(group, PROPS.dish, VC(), P.dishes, ([x, y, z, r]) => { dummy.position.set(x, y, z); dummy.rotation.set(0.6, r, 0); dummy.scale.setScalar(1); });
  const CARC = ['#f4f4f4', '#c0c4c8', '#1a1a1a', '#a01a1a', '#2a4a8a', '#8a8a8a', '#ffffff', '#6a4a2a', '#f4f4f4', '#3a3a3e'];
  inst(group, PROPS.car, PROPS.carMat, P.cars, ([x, z, ry]) => { dummy.position.set(x, 0.0, z); dummy.rotation.set(0, ry, 0); dummy.scale.setScalar(1); }, SH, (a) => _col.set(CARC[Math.floor(Math.abs(a[0] * 3.1 + a[1] * 1.7)) % CARC.length]));
  const sm = signAtlas(P.signs); if (sm) for (const m of sm) if (m) group.add(m);
  // lamp glows (additive sprites) share the renderer's glow material
  if (P.lampGlows.length && R.glowMat) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.lampGlows, 3)); const pts = new THREE.Points(g, R.glowMat); group.add(pts); }
  return true;
}
export function setPropNight(n) { if (PROPS.signMats) for (const m of PROPS.signMats) m.emissiveIntensity = 0.25 + n * 1.2; if (PROPS.boardMat) PROPS.boardMat.emissiveIntensity = 0.05 + n * 0.9; }
