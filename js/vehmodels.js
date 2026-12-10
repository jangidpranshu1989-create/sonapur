// v7: real CC0 vehicle models (mint.gg, CC0 public domain) — textured, ~19k tris each.
// Wheels are cut out of the single mesh at load time (ground-contact clustering) so they spin + steer.
// White/silver bodies are re-tinted in the shader so every catalog colour still works.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { G } from './state.js';
import { CATALOG } from './catalog.js';

const draco = new DRACOLoader(); draco.setDecoderPath('js/lib/draco/'); draco.setDecoderConfig({ type: 'wasm' });
const loader = new GLTFLoader(); loader.setDRACOLoader(draco);
export const VM_NIGHT = { value: 0 };
const LOWT = () => G.q?.tier === 'low' || G.q?.tier === 'lite';

// models whose paint is white / silver / cream -> tintable to any catalog colour
const TINT = new Set(['white-car', 'cream-hatchback-car', 'silver-city-car', 'white-city-car', 'white-electric-hatchback', 'silver-sedan-car', 'white-suv', 'white-luxury-suv', 'silver-crossover-suv', 'white-crossover-suv', 'silver-luxury-suv', 'minivan', 'silver-sports-car', 'white-sports-car', 'white-compact-coupe', 'white-rally-car', 'classic-indian-sedan-car', 'white-taxi-sedan', 'compact-suv', 'compact-boxy-minivan', 'retro-microvan', '1990s-boxy-suv', 'white-box-truck', 'compact-pickup-truck', 'mini-cargo-truck', 'red-commuter-motorcycle', 'modern-commuter-scooter', '1990s-compact-hatchback', '1970s-two-door-suv', 'passenger-minibus', 'white-delivery-van', 'compact-cargo-van']);
// models that are already strongly coloured: keep the texture colour (only tint when the catalog colour is near it)
const LUX = ['navy-blue-luxury-sedan', 'champagne-luxury-sedan', 'brown-luxury-sedan'];
const HATCH = ['white-car', 'cream-hatchback-car', 'blue-hatchback-car', 'beige-hatchback-car', 'brown-hatchback-car', 'burgundy-hatchback-car', 'hybrid-hatchback-car', 'gold-hatchback-car', 'red-hot-hatchback'];
const SMALL = ['white-city-car', '1990s-compact-hatchback', 'teal-compact-hatchback', 'silver-city-car'];
const SEDAN = ['silver-sedan-car', 'beige-sedan-car', 'black-sedan-car', 'blue-sedan-car', 'red-sedan-car', '1990s-family-sedan'];
const CSUV = ['silver-crossover-suv', 'white-crossover-suv', 'gray-crossover-suv', 'compact-suv', 'red-suv', 'blue-suv'];
const BSUV = ['white-suv', 'black-suv', 'red-suv', 'blue-suv'];
const LSUV = ['white-luxury-suv', 'silver-luxury-suv', 'black-suv'];
const MUV = ['minivan', 'blue-minivan', '1990s-minivan'];
const COMMUTER = ['red-commuter-motorcycle', 'blue-street-motorbike'];
const SPORTB = ['red-sport-bike-motorcycle', 'blue-sport-bike-motorcycle', 'superbike'];
const NAKED = ['naked-street-motorcycle', 'blue-street-motorbike'];
const SPORTS = ['silver-sports-car', 'white-sports-car', 'white-compact-coupe'];

const BY_ID = {
  hatch_alto: SMALL, hatch_maruti800: ['1990s-compact-hatchback'], hatch_nano: ['white-city-car'], hatch_santro: ['teal-compact-hatchback', 'silver-city-car'], hatch_kwid: ['white-city-car', 'teal-compact-hatchback'],
  hatch_wagonr: ['silver-city-car'], taxi_wagon: ['silver-city-car'], hatch_celerio: ['silver-city-car', 'white-city-car'], hatch_ev: ['white-electric-hatchback'], hatch_polo: ['red-hot-hatchback', 'white-car'],
  sedan_lux: LUX, sedan_bmw: LUX, sedan_rolls: LUX, sedan_audi: LUX, sedan_amg: LUX, sedan_camry: LUX,
  sedan_ambassador: ['classic-indian-sedan-car'], taxi: ['classic-indian-sedan-car'], taxi_cab: ['white-taxi-sedan'],
  suv: ['1970s-two-door-suv', 'lifted-suv'], suv_thar3: ['1970s-two-door-suv'], suv_tharroxx: ['lifted-suv'], suv_gypsy: ['1970s-two-door-suv'], suv_jimny: ['1970s-two-door-suv'], suv_gurkha: ['lifted-suv'], army_gypsy: ['1970s-two-door-suv'], army: ['1970s-two-door-suv'],
  suv_bolero: ['1990s-boxy-suv'], suv_scorpioc: ['1990s-boxy-suv'], police_bolero: ['police-suv'], police_gypsy: ['indian-police-car'], vip_scorpio: ['police-suv'],
  suv_fortuner: LSUV, suv_landcruiser: LSUV, suv_legender: LSUV, suv_endeavour: LSUV, vip_fortuner: ['black-suv'], suv_gwagon: ['black-suv', 'lifted-suv'], suv_defender: ['lifted-suv'], suv_hummer: ['lifted-suv'], suv_rangerover: ['white-luxury-suv', 'silver-luxury-suv'],
  suv_xuv: BSUV, suv_harrier: BSUV, suv_safari: BSUV, suv_scorpio: BSUV,
  taxi_ertiga: ['minivan'], police: ['indian-police-car'], police_innova: ['indian-police-car'],
  van: ['retro-microvan'], van_eeco: ['compact-boxy-minivan'], ambulance_omni: ['retro-microvan'], van_magic: ['compact-boxy-minivan'], van_traveller: ['passenger-minibus'], van_wingers: ['passenger-minibus'],
  van_courier: ['compact-cargo-van'], van_milk: ['white-delivery-van'], ambulance: ['white-ambulance'], amb108: ['white-ambulance'], vajra: ['police-van'],
  rickshaw: ['indian-auto-rickshaw', 'auto-rickshaw'], rickshaw_bw: ['auto-rickshaw'], rickshaw_gy: ['indian-auto-rickshaw'], rickshaw_ev: ['auto-rickshaw'], rickshaw_cargo: ['cargo-auto-rickshaw'], tempo_vikram: ['motorcycle-rickshaw'],
  erick: ['electric-rickshaw'], erick_school: ['electric-rickshaw'], erick_loader: ['cargo-auto-rickshaw'],
  bike_bullet: ['black-cruiser-motorcycle'], bike_classic: ['black-cruiser-motorcycle'], bike_gt650: ['cafe-racer-motorcycle'], bike_himalayan: ['adventure-touring-motorcycle'], bike_police: ['police-motorcycle'], bike_vmax: ['black-cruiser-motorcycle'], bike_diavel: ['naked-street-motorcycle'],
  bike_hayabusa: ['superbike'], bike_h2r: ['superbike'], bike_zx10r: ['superbike'], bike_ninja: SPORTB, bike_r15: SPORTB, bike_rc: SPORTB, bike_rs200: SPORTB, bike_pulsar220: SPORTB,
  bus_private: ['indian-state-transport-bus'], bus_tourist: ['indian-tourist-bus'], bus_sleeper: ['luxury-sleeper-bus'], bus_dd: ['red-double-decker-bus'], bus_school: ['yellow-school-bus'], bus_mini: ['passenger-minibus'], bus_feeder: ['city-transit-bus'],
  truck: ['indian-decorated-truck', 'cargo-lorry'], truck_tata: ['cargo-lorry', 'indian-decorated-truck'], truck_16w: ['indian-decorated-truck'], truck_tipper: ['orange-dump-truck'], truck_tanker: ['water-tanker-truck'], truck_milk: ['water-tanker-truck'], truck_oil: ['fuel-tanker-truck'],
  truck_container: ['container-truck'], truck_garbage: ['green-garbage-truck'], truck_eicher: ['white-box-truck'], truck_canter: ['white-box-truck'], truck_tow: ['flatbed-tow-truck'], truck_crane: ['mobile-crane'], fire: ['red-fire-truck'], truck_mixer: ['cement-mixer-truck'], army_truck: ['army-cargo-truck'], army_stallion: ['army-cargo-truck'],
  tempo_ace: ['mini-cargo-truck', 'japanese-kei-truck'], tempo_veg: ['japanese-kei-truck'], tempo_gas: ['mini-cargo-truck'], tempo_dost: ['mini-cargo-truck'], tempo_pickup: ['compact-pickup-truck'], tempo_407: ['white-box-truck'], fire_small: ['compact-pickup-truck'],
  tractor: ['indian-farm-tractor', 'red-farm-tractor'], tractor_sonalika: ['blue-farm-tractor'], tractor_trolley: ['tractor-with-trolley'], jcb: ['backhoe-loader'], roller: ['road-roller'],
  sports_gtr: ['white-sports-car'], sports_porsche: ['silver-sports-car'], sports_mustang: ['white-compact-coupe'], super_bugatti: ['silver-sports-car'],
};
const BY_BASE = { hatch: HATCH, sedan: SEDAN, taxi: ['classic-indian-sedan-car'], suv: CSUV, muv: MUV, police: ['indian-police-car'], sports: SPORTS, super: ['white-sports-car', 'silver-sports-car'], van: ['compact-cargo-van'], army: ['1970s-two-door-suv'], rickshaw: ['indian-auto-rickshaw'], erick: ['electric-rickshaw'], bike: COMMUTER, scooter: ['modern-commuter-scooter', 'mint-green-retro-scooter'], bus: ['city-transit-bus'], truck: ['cargo-lorry'], tempo: ['mini-cargo-truck'], tractor: ['indian-farm-tractor'] };
// naked/streetfighter bikes
for (const id of ['bike_pulsar', 'bike_apache', 'bike_fz', 'bike_duke', 'bike_ns200', 'bike_mt15', 'bike_benelli', 'bike_fz10', 'bike_duke1290', 'bike_duke200']) BY_ID[id] = NAKED;

export function allModelKeys() { const s = new Set(); for (const v of Object.values(BY_ID)) v.forEach(k => s.add(k)); for (const v of Object.values(BY_BASE)) v.forEach(k => s.add(k)); return [...s]; }

const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };
// choose a model for a catalog id. Traffic gets a random variant; the player's garage choice is stable.
export function modelKeyFor(id, s, color, stable = false) {
  if (G.noVehModels) return null; if (G._forceVK) return G._forceVK;
  const list = BY_ID[id] || BY_BASE[s.base]; if (!list) return null;
  const lowTier = LOWT();
  if (lowTier || stable || list.length === 1) return list[hash(id) % list.length];
  // prefer a variant whose own paint matches the requested colour (tintable ones match anything)
  return list[(hash(id + color) + ((Math.random() * 3) | 0)) % list.length];
}

const CACHE = new Map(), LOADING = new Map(); let active = 0; const QUEUE = [];
export const vmReady = (k) => CACHE.has(k);
export function vmLoad(k, prio = false) {
  if (CACHE.has(k) || LOADING.has(k)) return LOADING.get(k);
  let res; const p = new Promise(r => (res = r)); LOADING.set(k, p);
  const job = () => {
    active++;
    const dir = LOWT() ? 'assets/veh/lo/' : 'assets/veh/';
    loader.load(dir + k + '.glb', (gl) => { try { CACHE.set(k, prepare(k, gl.scene)); } catch (e) { console.warn('vehmodel', k, e); } done(); loadLod(k); }, undefined, (e) => { console.warn('vehmodel load', k, e); done(); });
    function done() { active--; LOADING.delete(k); res(CACHE.get(k)); for (const cb of LISTEN) cb(k); next(); }
  };
  if (prio) QUEUE.unshift(job); else QUEUE.push(job); next();
  return p;
}
// distance LOD: ~25% triangle meshes (meshopt-simplified offline, assets/veh/lod) — the Unity LODGroup trick
function loadLod(k) {
  const M = CACHE.get(k); if (!M || M.lod || G.noVehLod) return;
  loader.load('assets/veh/lod/' + k + '.glb', (gl) => {
    gl.scene.updateMatrixWorld(true); const n = M.norm, parts = [];
    gl.scene.traverse(o => { if (o.isMesh) { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); g.translate(-n.cx, -n.cy, -n.cz); g.scale(1 / n.L, 1 / n.L, 1 / n.L); parts.push(g); } });
    M.lod = parts.map((g, i) => ({ g, mat: (M.bodies[i] || M.bodies[0]).mat }));
  }, undefined, () => {});
}
function next() { while (active < 3 && QUEUE.length) QUEUE.shift()(); }
const LISTEN = []; export const onVehModel = (cb) => LISTEN.push(cb);
export function preloadModels(ids) { const ks = new Set(); for (const id of ids) { const l = BY_ID[id] || BY_BASE[CATALOG[id]?.base]; if (l) (LOWT() ? [l[hash(id) % l.length]] : l).forEach(k => ks.add(k)); } return Promise.all([...ks].map(k => vmLoad(k))); }

// ------------------------------------------------------------------ geometry prep (once per model)
function prepare(key, scene) {
  scene.updateMatrixWorld(true);
  const parts = []; scene.traverse(o => { if (o.isMesh) { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); parts.push({ g, mat: o.material }); } });
  const box = new THREE.Box3(); for (const p of parts) { p.g.computeBoundingBox(); box.union(p.g.boundingBox); }
  const sz = box.getSize(new THREE.Vector3()); const L = sz.z; const c = box.getCenter(new THREE.Vector3());
  // normalise: length 1 along +Z, centred, tyres on y=0
  for (const p of parts) { p.g.translate(-c.x, -box.min.y, -c.z); p.g.scale(1 / L, 1 / L, 1 / L); }
  const norm = { cx: c.x, cy: box.min.y, cz: c.z, L };
  const size = { w: sz.x / L, h: sz.y / L };
  const wheels = []; const bodies = [];
  for (const p of parts) { const r = splitWheels(p.g, size); bodies.push({ g: r.body, mat: p.mat }); for (const w of r.wheels) wheels.push({ ...w, mat: p.mat }); }
  for (const p of parts) p.g.dispose();
  for (const b of bodies) { b.g.computeBoundingSphere(); b.mat = fixMat(b.mat); }
  for (const w of wheels) w.mat = bodies[0].mat;
  const M = { key, bodies, wheels, size, tint: TINT.has(key), mats: new Map(), norm, lod: null };
  const doors = cutDoors(bodies, wheels, size); if (doors) M.doors = doors;
  return M;
}
function fixMat(m) { if (m.map) { m.map.anisotropy = G.q?.aniso || 4; m.map.colorSpace = THREE.SRGBColorSpace; } m.envMapIntensity = 1; return m; }

function subset(geo, tris, idx, dx = 0, dy = 0, dz = 0) {
  const map = new Map(); const out = []; const attrs = {}; const names = Object.keys(geo.attributes);
  for (const n of names) attrs[n] = [];
  let nv = 0;
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const v = idx ? idx[t * 3 + k] : t * 3 + k; let ni = map.get(v);
    if (ni === undefined) { ni = nv++; map.set(v, ni); for (const n of names) { const a = geo.attributes[n]; for (let c = 0; c < a.itemSize; c++) attrs[n].push(a.array[v * a.itemSize + c]); } }
    out.push(ni);
  }
  const g = new THREE.BufferGeometry();
  for (const n of names) { const a = geo.attributes[n]; const arr = new Float32Array(attrs[n]); if (n === 'position') for (let i = 0; i < arr.length; i += 3) { arr[i] -= dx; arr[i + 1] -= dy; arr[i + 2] -= dz; } g.setAttribute(n, new THREE.BufferAttribute(arr, a.itemSize, false)); }
  g.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(out, 1) : new THREE.Uint16BufferAttribute(out, 1));
  return g;
}

// driver door (India = right-hand drive, right side = -X when facing +Z): cut the outer skin + window between the
// front wheel arch and the B-pillar into its own mesh so it can swing on a hinge (GTA / IBD3D style get-in)
function cutDoors(bodies, wheels, size) {
  const fr = wheels.filter(w => w.front), rr = wheels.filter(w => !w.front);
  if (fr.length < 2 || rr.length < 2 || size.h > 0.55 || size.w < 0.3) return null; // cars / SUVs only
  const zf = Math.min(...fr.map(w => w.z)), zr = Math.max(...rr.map(w => w.z)), r = Math.max(...fr.map(w => w.r));
  const z1 = zf - r * 1.05, z0 = Math.max(zr + r * 1.15, z1 - 0.27); if (z1 - z0 < 0.14) return null;
  const y0 = r * 0.55, y1 = size.h * 0.93, side = -1;
  const out = []; let xmax = 0;
  for (const b of bodies) { const P = b.g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); if (z > z0 && z < z1) xmax = Math.max(xmax, x * side); } }
  if (xmax < 0.08) return null;
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
  for (const b of bodies) {
    const geo = b.g, P = geo.attributes.position, idx = geo.index ? geo.index.array : null, nt = idx ? idx.length / 3 : P.count / 3;
    const door = [], rest = [];
    for (let t = 0; t < nt; t++) {
      const i0 = idx ? idx[t * 3] : t * 3, i1 = idx ? idx[t * 3 + 1] : t * 3 + 1, i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
      _a.fromBufferAttribute(P, i0); _b.fromBufferAttribute(P, i1); _c.fromBufferAttribute(P, i2);
      const cx = (_a.x + _b.x + _c.x) / 3 * side, cy = (_a.y + _b.y + _c.y) / 3, cz = (_a.z + _b.z + _c.z) / 3;
      let ok = cz > z0 && cz < z1 && cy > y0 && cy < y1 && cx > xmax * 0.62 && Math.max(_a.z, _b.z, _c.z) < z1 + 0.01 && Math.min(_a.z, _b.z, _c.z) > z0 - 0.01;
      if (ok) { _n.subVectors(_c, _b).cross(_a.clone().sub(_b)); const l = _n.length(); ok = l > 0 && Math.abs(_n.x / l) > 0.45; }
      (ok ? door : rest).push(t);
    }
    if (door.length < 20) continue;
    const hz = z1, hx = side * xmax, hy = (y0 + y1) / 2;
    out.push({ g: subset(geo, door, idx, hx, hy, hz), mat: b.mat });
    b.g = subset(geo, rest, idx); // body keeps everything else (a dark door-shut gap shows when open)
  }
  if (!out.length) return null;
  return { parts: out, hinge: { x: side * xmax, y: (y0 + y1) / 2, z: z1 }, side, len: z1 - z0, zc: (z0 + z1) / 2, y0, y1 };
}

// find tyres: cluster vertices touching the ground, then grow each contact patch into a tyre cylinder
function splitWheels(geo, size) {
  const P = geo.attributes.position; const n = P.count; const idx = geo.index ? geo.index.array : null; const nt = idx ? idx.length / 3 : n / 3;
  const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
  for (let i = 0; i < n; i++) { X[i] = P.getX(i); Y[i] = P.getY(i); Z[i] = P.getZ(i); }
  const CS = 0.02, cells = new Map();
  for (let i = 0; i < n; i++) if (Y[i] < 0.01) { const k = Math.floor(X[i] / CS) + ',' + Math.floor(Z[i] / CS); (cells.get(k) || cells.set(k, []).get(k)).push(i); }
  const seen = new Set(), clusters = [];
  for (const k of cells.keys()) {
    if (seen.has(k)) continue; const st = [k]; seen.add(k); const vs = [];
    while (st.length) { const q = st.pop(); vs.push(...cells.get(q)); const [a, b] = q.split(',').map(Number); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const nk = (a + i) + ',' + (b + j); if (cells.has(nk) && !seen.has(nk)) { seen.add(nk); st.push(nk); } } }
    if (vs.length < 4) continue;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const v of vs) { x0 = Math.min(x0, X[v]); x1 = Math.max(x1, X[v]); z0 = Math.min(z0, Z[v]); z1 = Math.max(z1, Z[v]); }
    if (z1 - z0 > 0.25) continue; // long skid / chassis rail -> not a tyre
    clusters.push({ x0, x1, zc: (z0 + z1) / 2 });
  }
  const wheels = []; const taken = new Uint8Array(nt);
  for (const cl of clusters) {
    const pad = Math.max(0.01, (cl.x1 - cl.x0) * 0.4); const xa = cl.x0 - pad, xb = cl.x1 + pad;
    // radius from tyre chord widths just above the ground: half-chord c at height y -> r = (c^2 + y^2) / 2y
    const est = [];
    for (const yb of [0.012, 0.02, 0.03, 0.042]) {
      const dz = []; for (let i = 0; i < n; i++) if (X[i] > xa && X[i] < xb && Math.abs(Y[i] - yb) < 0.003 && Math.abs(Z[i] - cl.zc) < 0.2) dz.push(Math.abs(Z[i] - cl.zc));
      if (dz.length < 3) continue; dz.sort((a, b) => a - b); const c = dz[Math.floor(dz.length * 0.7)]; est.push((c * c + yb * yb) / (2 * yb));
    }
    est.sort((a, b) => a - b); let r = est.length ? est[est.length >> 1] : 0;
    if (!(r > 0.03 && r < 0.22)) r = size.h > 0.45 ? 0.15 : size.h > 0.3 ? 0.07 : 0.085; // fallbacks (bikes / heavy / cars)
    cl.r = r; cl.xa = xa; cl.xb = xb;
  }
  // tyres on the same axle share a radius; four-wheel cars use one radius front + rear
  const med = (a) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
  for (const cl of clusters) { const ax = clusters.filter(o => Math.abs(o.zc - cl.zc) < 0.05); cl.r2 = med(ax.map(o => o.r)); }
  if (clusters.length === 4 && size.h < 0.45) { const m = med(clusters.map(o => o.r2)); for (const cl of clusters) cl.r2 = m; }
  for (const cl of clusters) {
    let r = cl.r2; const xa = cl.xa, xb = cl.xb;
    r = Math.min(r, size.h * 0.48); if (clusters.length >= 4 && size.h < 0.42) r = Math.min(Math.max(r, 0.065), 0.092); if (clusters.length >= 6) r = Math.min(r, 0.062); // passenger cars: real tyre/length ratio
    const R2 = (r * 1.06) ** 2; const tris = [];
    for (let t = 0; t < nt; t++) {
      if (taken[t]) continue; let ok = true;
      for (let k = 0; k < 3 && ok; k++) { const v = idx ? idx[t * 3 + k] : t * 3 + k; const dy = Y[v] - r, dz = Z[v] - cl.zc; if (dy * dy + dz * dz > R2 || X[v] < xa || X[v] > xb) ok = false; }
      if (ok) { tris.push(t); taken[t] = 1; }
    }
    if (tris.length < 30) { for (const t of tris) taken[t] = 0; continue; }
    const xc = (cl.x0 + cl.x1) / 2;
    wheels.push({ geo: subset(geo, tris, idx, xc, r, cl.zc), x: xc, y: r, z: cl.zc, r });
  }
  const zmax = Math.max(...wheels.map(w => w.z), -1); for (const w of wheels) w.front = w.z > zmax - 0.06 && w.z > 0;
  const rest = []; for (let t = 0; t < nt; t++) if (!taken[t]) rest.push(t);
  return { body: wheels.length ? subset(geo, rest, idx) : geo.clone(), wheels };
}

// ------------------------------------------------------------------ materials: tint + lamp glow (shader patch)
const _c = new THREE.Color();
function lum(hex) { _c.set(hex); return { l: Math.max(_c.r, _c.g, _c.b), s: (Math.max(_c.r, _c.g, _c.b) - Math.min(_c.r, _c.g, _c.b)) / (Math.max(_c.r, _c.g, _c.b) + 1e-3) }; }
function matFor(M, base, color) {
  const want = M.tint && color && !(lum(color).l > 0.8 && lum(color).s < 0.12);
  const key = want ? color : '-'; if (M.mats.has(key)) return M.mats.get(key);
  const m = base.clone(); const tint = new THREE.Color(want ? color : '#ffffff');
  if (LOWT()) { m.normalMap = null; }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTint = { value: tint }; sh.uniforms.uTA = { value: want ? 1 : 0 }; sh.uniforms.uNight = VM_NIGHT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; uniform vec3 uTint; uniform float uTA; uniform float uNight;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 bc = diffuseColor.rgb; float mx = max(bc.r, max(bc.g, bc.b)); float mn = min(bc.r, min(bc.g, bc.b)); float sat = (mx - mn) / (mx + 1e-3);
      float headM = step(0.43, vOP.z) * smoothstep(0.6, 0.8, mx) * (1.0 - smoothstep(0.15, 0.3, sat));
      float tailM = step(vOP.z, -0.44) * step(0.25, bc.r) * step(bc.g * 1.7, bc.r);
      float pm = smoothstep(0.28, 0.5, mx) * (1.0 - smoothstep(0.1, 0.22, sat)) * (1.0 - headM) * uTA;
      diffuseColor.rgb = mix(bc, uTint * (0.25 + mx * 0.85), pm);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(1.0, 0.95, 0.82) * headM * (0.08 + uNight * 1.6) + vec3(1.0, 0.05, 0.03) * tailM * (0.05 + uNight * 0.9);`);
  };
  m.customProgramCacheKey = () => 'vm7';
  M.mats.set(key, m); return m;
}

// build a vehicle from the cached model; returns the same shape buildCar() produces (minus blob/siren, added by caller)
const FLOOR_MAT = new THREE.MeshBasicMaterial({ color: 0x151515, side: THREE.DoubleSide });
export function buildFromModel(key, s, color, grp, body) {
  const M = CACHE.get(key); if (!M) return null;
  // fit the catalog footprint (physics uses it) without wrecking the model's proportions:
  // per-axis scale may deviate at most 20% from the common scale; cars keep their own height
  const fx = s.wid / M.size.w, fz = s.len, heavy = s.base === 'bus' || s.base === 'truck';
  const k0 = heavy ? Math.cbrt(fx * fz * (s.h / M.size.h)) : Math.sqrt(fx * fz);
  const cl = (v) => Math.min(k0 * 1.2, Math.max(k0 * 0.8, v));
  const kx = cl(fx), kz = cl(fz), ky = heavy ? cl(s.h / M.size.h) : (kx + kz) / 2, kw = (ky + kz) / 2;
  const paints = [], wheels = [];
  for (const b of M.bodies) {
    const mesh = new THREE.Mesh(b.g, matFor(M, b.mat, color)); mesh.scale.set(kx, ky, kz); mesh.castShadow = true; mesh.receiveShadow = false; mesh.userData.kx = kx; mesh.userData.kz = kz; mesh.userData.k = kw; body.add(mesh); paints.push(mesh);
  }
  for (const w of M.wheels) {
    const steer = new THREE.Group(); const wm = new THREE.Mesh(w.geo, matFor(M, w.mat, color)); wm.scale.set(kx, kw, kw); wm.castShadow = true;
    steer.add(wm, new THREE.Object3D()); steer.position.set(w.x * kx, w.y * kw, w.z * kz); steer.userData.front = w.front; steer.userData.r = w.y * kw; grp.add(steer); wheels.push(steer);
  }
  let door = null;
  if (M.doors) {
    const D = M.doors; door = new THREE.Group(); door.position.set(D.hinge.x * kx, D.hinge.y * ky, D.hinge.z * kz);
    for (const p of D.parts) { const dm = new THREE.Mesh(p.g, matFor(M, p.mat, color)); dm.scale.set(kx, ky, kz); dm.castShadow = true; door.add(dm); paints.push(dm); }
    door.userData = { side: D.side, len: D.len * kz, zc: D.zc * kz, y0: D.y0 * ky, y1: D.y1 * ky, x: D.hinge.x * kx, open: 0 };
    body.add(door);
    // cabin floor pan: low-poly source models are hollow underneath, so a seated driver's shoes would show
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), FLOOR_MAT); fl.scale.set(M.size.w * kx * 0.84, 1, D.len * kz * 1.9); fl.position.set(0, D.y0 * ky * 0.85, (D.zc - D.len * 0.35) * kz); body.add(fl);
  }
  const lod = M.lod ? vmLodGroup(key, color, kx, ky, kz) : null; if (lod) body.add(lod);
  const k = ky;
  return { paints, wheels, h: M.size.h * k, w: M.size.w * kx, door, lod };
}
export function vmLodGroup(key, color, kx, ky, kz) {
  const M = CACHE.get(key); if (!M?.lod) return null;
  const lod = new THREE.Group(); lod.visible = false;
  for (const p of M.lod) { const lm = new THREE.Mesh(p.g, matFor(M, p.mat, color)); lm.scale.set(kx, ky, kz); lm.castShadow = false; lod.add(lm); }
  return lod;
}
export function vmMat(key, color) { const M = CACHE.get(key); return M ? matFor(M, M.bodies[0].mat, color) : null; }
