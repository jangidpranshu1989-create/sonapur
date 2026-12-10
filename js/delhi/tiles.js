// Streams 1 km Delhi tiles: ground/landuse, roads with markings + footpaths + flyover decks and
// pillars, OSM building footprints extruded with Indian facades, procedural street-front infill
// where OSM has gaps (colony kothis, havelis, jhuggis, village houses, DDA blocks), trees, street
// furniture (lamps, bijli poles + wires, thelas, chai/paan khokhas, DTC bus shelters, hoardings,
// cows), petrol pumps, metro viaducts/stations, railway tracks, and POI signboards.
import * as THREE from 'three';
import { M, crownGeo, mergeSimple } from '../mats.js';
import { G } from '../state.js';
import { NET, META, ZONES, projSeg, forSegsNear, segsAt, CLS_SPEED } from './net.js';
import { GB, area2, triangulate, hash, srng, pointInPoly } from './geo.js';
import { IFAC } from './facades.js';
import { beginGroup, endGroup, addPoly, addCircle, addOBB } from './collide.js';
import { buildLandmark } from './landmarks.js';
import { makeProps, PROPS } from './props.js';

const Z = { unknown: 0, colony: 1, apartments: 2, commercial: 3, oldcity: 4, lutyens: 5, slum: 6, village: 7, industrial: 8, institutional: 9, park: 10, forest: 11, farmland: 12, water: 13, airport: 14, military: 15, rail: 16 };
const URBAN = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 15]);
const ZCOL = { 0: '#b4a68a', 1: '#b9ab94', 2: '#b3aa98', 3: '#b0a898', 4: '#a89a86', 5: '#a4ab88', 6: '#9c8a74', 7: '#b09a78', 8: '#a6a298', 9: '#aab094', 10: '#8aa064', 11: '#6f8a4c', 12: '#a2a668', 13: '#000', 14: '#b4b4a6', 15: '#a8ac8c', 16: '#8e857a' };
const GREENZ = new Set([10, 11, 12]);
const A = { grass: 1, forest: 2, farmland: 3, water: 4, sand: 5, plaza: 6, dirt: 7, runway: 8, rail: 9, pitch: 10, golf: 11, apron: 12, scrub: 13, parking: 14 };
const ACOL = { 1: ['agrass', '#93ad6a'], 2: ['agrass', '#5f7f3e'], 3: ['afarm', '#b6b26a'], 4: ['water', '#ffffff'], 5: ['adirt', '#d8c6a0'], 6: ['apave', '#c8bfb0'], 7: ['adirt', '#b8a07a'], 8: ['arun', '#5a5a5c'], 9: ['adirt', '#7d7670'], 10: ['agrass', '#7fb058'], 11: ['agrass', '#8cc062'], 12: ['arun', '#a8a8a4'], 13: ['agrass', '#a0a070'], 14: ['arun', '#6a6a6a'] };
const AY = { agrass: 0.035, afarm: 0.03, water: 0.025, adirt: 0.04, apave: 0.045, arun: 0.05 };

// ------------------------------------------------------------------ materials (cloned with polygon offsets)
export const TM = {};
function off(m, f) { const c = m.clone(); c.polygonOffset = true; c.polygonOffsetFactor = f; c.polygonOffsetUnits = f; if (m.onBeforeCompile) { c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; } return c; }
function stripeTex() { const c = document.createElement('canvas'); c.width = 64; c.height = 16; const x = c.getContext('2d'); x.fillStyle = '#f2c200'; x.fillRect(0, 0, 32, 16); x.fillStyle = '#1a1a1a'; x.fillRect(32, 0, 32, 16); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
export function initTileMats(waterMat) {
  if (TM.road) return TM;
  // urban ground: dusty packed earth (2K CC0) instead of flat concrete, with macro variation
  TM.gU = new THREE.MeshStandardMaterial({ map: M.dirt.map, normalMap: M.dirt.normalMap, roughness: 0.97, vertexColors: true, normalScale: new THREE.Vector2(0.45, 0.45), color: new THREE.Color(1.22, 1.2, 1.18) });
  if (M.dirt.onBeforeCompile) { TM.gU.onBeforeCompile = M.dirt.onBeforeCompile; TM.gU.customProgramCacheKey = M.dirt.customProgramCacheKey; }
  TM.gG = new THREE.MeshStandardMaterial({ map: M.grass.map, roughness: 0.97, vertexColors: true });
  if (M.grass.onBeforeCompile) { TM.gG.onBeforeCompile = M.grass.onBeforeCompile; TM.gG.customProgramCacheKey = M.grass.customProgramCacheKey; }
  TM.agrass = off(TM.gG, -1); TM.afarm = off(new THREE.MeshStandardMaterial({ map: M.dirt.map, roughness: 0.97, vertexColors: true }), -1);
  TM.adirt = off(TM.afarm, -1.5); TM.apave = off(M.pave, -1.5); TM.arun = off(new THREE.MeshStandardMaterial({ map: M.road.map, roughness: 0.85, vertexColors: true }), -2);
  TM.water = waterMat ? off(waterMat, -1) : new THREE.MeshStandardMaterial({ color: '#2a4a52', roughness: 0.1 });
  TM.road = off(new THREE.MeshStandardMaterial({ map: M.road.map, normalMap: M.road.normalMap, normalScale: M.road.normalScale, roughnessMap: M.road.roughnessMap, roughness: 1, vertexColors: true }), -3);
  if (M.road.onBeforeCompile) { TM.road.onBeforeCompile = M.road.onBeforeCompile; TM.road.customProgramCacheKey = M.road.customProgramCacheKey; }
  TM.marks = off(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), -5);
  TM.pave = M.pave; TM.conc = M.paint; TM.roof = M.roof; TM.brick = M.brick; TM.plaster = M.plaster; TM.metal = M.metal; TM.tin = M.tin || M.metal;
  TM.kerb = new THREE.MeshStandardMaterial({ map: stripeTex(), roughness: 0.7 });
  TM.vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  TM.glass = new THREE.MeshStandardMaterial({ color: '#33485a', metalness: 0.6, roughness: 0.12, vertexColors: true });
  for (const k of ['f_glass', 'f_office', 'f_brick', 'f_modern', 'f_block', 'res0', 'res1', 'shop', ...Object.keys(IFAC)]) TM[k] = M[k];
  TM.signs = null;
  return TM;
}

// ------------------------------------------------------------------ per-tile segment lists
let tileSegs = null, tileRails = null, tileNodes = null;
const tkey = (i, j) => i * 1000 + j;
function indexNet() {
  tileSegs = new Map(); tileNodes = new Map(); tileRails = new Map();
  const ts = META.ts, x0 = META.x0, z0 = META.z0;
  for (let s = 0; s < NET.nseg; s++) {
    const a = NET.SA[s], b = NET.SB[s]; const mx = (NET.NX[a] + NET.NX[b]) / 2, mz = (NET.NZ[a] + NET.NZ[b]) / 2;
    const k = tkey(Math.floor((mx - x0) / ts), Math.floor((mz - z0) / ts)); let l = tileSegs.get(k); if (!l) tileSegs.set(k, l = []); l.push(s);
  }
  for (let n = 0; n < NET.nn; n++) { const k = tkey(Math.floor((NET.NX[n] - x0) / ts), Math.floor((NET.NZ[n] - z0) / ts)); let l = tileNodes.get(k); if (!l) tileNodes.set(k, l = []); l.push(n); }
  NET.rails.forEach((r, li) => { for (let i = 1; i < r.n; i++) { const mx = (r.pts[i * 3 - 3] + r.pts[i * 3]) / 2, mz = (r.pts[i * 3 - 1] + r.pts[i * 3 + 2]) / 2; const k = tkey(Math.floor((mx - x0) / ts), Math.floor((mz - z0) / ts)); let l = tileRails.get(k); if (!l) tileRails.set(k, l = []); l.push(li, i); } });
}

// ------------------------------------------------------------------ parse
export function parseTile(buf, cx, cz) {
  const dv = new DataView(buf); let o = 4; const nb = dv.getUint32(o, true); o += 4; const na = dv.getUint32(o, true); o += 8;
  const zr = new Uint8Array(buf.slice(o, o + 1600)); o += 1600;
  const blds = [];
  for (let k = 0; k < nb; k++) {
    const ty = dv.getUint8(o), h = dv.getUint16(o + 2, true) / 10, nm = dv.getUint16(o + 4, true), n = dv.getUint16(o + 6, true); o += 8;
    const xs = new Float32Array(n), zs = new Float32Array(n);
    for (let i = 0; i < n; i++) { xs[i] = cx + dv.getInt16(o, true) / 10; zs[i] = cz + dv.getInt16(o + 2, true) / 10; o += 4; }
    blds.push({ ty, h, nm, xs, zs });
  }
  const areas = [];
  for (let k = 0; k < na; k++) {
    const cls = dv.getUint8(o), nt = dv.getUint32(o + 1, true); o += 5;
    const tri = new Float32Array(nt * 6); for (let i = 0; i < nt * 6; i++) { tri[i] = (i % 2 ? cz : cx) + dv.getInt16(o, true) / 10; o += 2; }
    areas.push({ cls, tri });
  }
  return { zr, blds, areas };
}

// ------------------------------------------------------------------ building styling
const PAL = {
  res: ['#f2e6d0', '#f4d9c0', '#e9e2cf', '#f6efe4', '#efd6b8', '#e8c9c2', '#d9e2cf', '#cfdde6', '#f3e1a6', '#f0c9a0', '#e6d2e8', '#fdf6ea', '#e3b9a0', '#d6e8d8'],
  old: ['#e8d6b4', '#d9c49a', '#e2c7a8', '#cdb69a', '#e7d3c0', '#c9b090', '#d7c0d8', '#b9cbd6'],
  apt: ['#efe4d2', '#e7d6bc', '#eadfcf', '#dcd2c2', '#f1e8da'],
  vil: ['#ffffff', '#f4ecdc', '#e8dccc'], slum: ['#ffffff', '#e8e0d0', '#d8c8b8'],
  sand: ['#ffffff', '#f4e8d8', '#e8d8c8'], glass: ['#dfe8f0', '#ffffff', '#d4e0e6', '#e8eef2'],
  ind: ['#c8c0b0', '#b8b4aa', '#d0c4ae', '#a8aca8'], roof: ['#a8a29a', '#b8b0a4', '#9a948c', '#c0b8aa', '#8c8680'],
};
const pickH = (arr, h) => arr[Math.floor(h * arr.length) % arr.length];
function styleOf(b, zone, hsh) {
  const t = b.ty, h = b.h;
  if (t === 1) return h > 34 ? [hsh < 0.5 ? 'f_block' : 'f_modern', pickH(PAL.glass, hsh)] : ['in_apt', pickH(PAL.apt, hsh)];
  if (t === 3 || t === 11 || t === 12 || t === 16) return [h > 18 ? pickH(['f_glass', 'f_office', 'f_modern', 'f_glass'], hsh) : pickH(['f_modern', 'f_block'], hsh), pickH(PAL.glass, hsh * 3 % 1)];
  if (t === 4 || t === 18) return [hsh < 0.5 ? 'brick' : 'plaster', pickH(PAL.ind, hsh)];
  if (t === 5) return ['in_slum', pickH(PAL.slum, hsh)];
  if (t === 6) return ['in_vil', pickH(PAL.vil, hsh)];
  if (t === 7 || t === 19 || t === 13) return ['in_sand', pickH(PAL.sand, hsh)];
  if (t === 9) return [hsh < 0.5 ? 'f_brick' : 'in_res', hsh < 0.5 ? '#f2e2d2' : '#f6d27a'];
  if (t === 10) return ['f_block', '#ffffff'];
  if (t === 14) return ['in_res', '#d8573f'];
  if (t === 15) return ['in_res', '#d83a30'];
  if (t === 8) return ['plaster', hsh < 0.5 ? '#fff8ee' : '#f5c07a'];
  if (zone === Z.oldcity) return ['in_old', pickH(PAL.old, hsh)];
  if (zone === Z.village) return ['in_vil', pickH(PAL.vil, hsh)];
  if (zone === Z.slum) return ['in_slum', pickH(PAL.slum, hsh)];
  if (zone === Z.lutyens) return ['in_res', hsh < 0.6 ? '#fbfaf5' : '#f1e6d2'];
  return [hsh < 0.12 ? 'res0' : 'in_res', pickH(PAL.res, hsh)];
}

// ------------------------------------------------------------------ tile build (generator; yields to keep frames smooth)
export function* buildTile(T) {
  if (!tileSegs) indexNet();
  const ts = META.ts, X0 = META.x0 + T.i * ts, Z0 = META.z0 + T.j * ts; const zn = ts / META.zr;
  const zr = T.data.zr; ZONES.set(T.i + ',' + T.j, zr);
  const zoneAt = (x, z) => { const ci = Math.floor((x - X0) / META.zr), cj = Math.floor((z - Z0) / META.zr); if (ci < 0 || cj < 0 || ci >= zn || cj >= zn) { const zz = ZONES.get(Math.floor((x - META.x0) / ts) + ',' + Math.floor((z - META.z0) / ts)); if (!zz) return 0; const n2 = zn; return zz[Math.min(n2 - 1, Math.floor((((z - META.z0) % ts) + ts) % ts / META.zr)) * n2 + Math.min(n2 - 1, Math.floor((((x - META.x0) % ts) + ts) % ts / META.zr))]; } return zr[cj * zn + ci]; };
  const lowTier = G.q.tier === 'lite' || G.q.tier === 'low';
  const gbs = {}; const gb = (k) => gbs[k] || (gbs[k] = new GB());
  const gbsS = {}; const gbS = (k) => gbsS[k] || (gbsS[k] = new GB()); // small-building LOD set
  beginGroup(); const cols = [];
  const P = makeProps(); // instanced prop placements
  const rnd = srng(T.i * 7919 + T.j * 104729);

  // ---- ground (raster cells, runs merged), water cells → water quads
  for (let cj = 0; cj < zn; cj++) {
    let ci = 0;
    while (ci < zn) {
      const z0 = zr[cj * zn + ci]; let cj2 = ci + 1; while (cj2 < zn && zr[cj * zn + cj2] === z0) cj2++;
      const x0 = X0 + ci * META.zr, x1 = X0 + cj2 * META.zr, za = Z0 + cj * META.zr, zb = za + META.zr;
      const key = z0 === Z.water ? 'water' : GREENZ.has(z0) ? 'gG' : 'gU';
      const g = gb(key).col(ZCOL[z0] === '#000' ? '#ffffff' : ZCOL[z0]);
      g.flat([[x0, za], [x1, za], [x1, zb], [x0, zb]], key === 'water' ? 0.02 : 0, key === 'gG' ? 6 : 5);
      ci = cj2;
    }
  }
  // ---- landuse areas
  for (const ar of T.data.areas) {
    const [key, col] = ACOL[ar.cls] || ['adirt', '#a09070']; const y = AY[key]; const g = gb(key).col(col); const t = ar.tri;
    for (let k = 0; k < t.length; k += 6) g.flat([[t[k], t[k + 1]], [t[k + 2], t[k + 3]], [t[k + 4], t[k + 5]]], y, key === 'arun' ? 8 : 6);
    // trees in parks / forests
    if (ar.cls === A.forest || ar.cls === A.grass || ar.cls === A.golf || ar.cls === A.scrub) {
      const dens = ar.cls === A.forest ? 1 / 140 : ar.cls === A.scrub ? 1 / 500 : 1 / 420;
      for (let k = 0; k < t.length; k += 6) {
        const ax = t[k], az = t[k + 1], bx = t[k + 2], bz = t[k + 3], cx = t[k + 4], cz = t[k + 5];
        const area = Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) / 2; let n = area * dens * (lowTier ? 0.45 : 1); n = Math.floor(n) + (rnd() < n % 1 ? 1 : 0);
        for (let q = 0; q < n && P.trees.length < (lowTier ? 1400 : 3200); q++) { let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } P.trees.push([ax + (bx - ax) * u + (cx - ax) * v, az + (bz - az) * u + (cz - az) * v, 0.8 + rnd() * 0.7, rnd() < 0.15 ? 1 : 0]); }
      }
    }
    if (ar.cls === A.runway) runwayMarks(gb('marks'), t);
  }
  yield;

  // ---- roads
  const segs = tileSegs.get(tkey(T.i, T.j)) || [];
  const occ = new Occ(X0, Z0, ts, 4);
  let n0 = 0;
  for (const s of segs) {
    roadSeg(s, gb, P, cols, zoneAt, occ, rnd);
    if (++n0 % 600 === 0) yield;
  }
  for (const n of tileNodes.get(tkey(T.i, T.j)) || []) junction(n, gb);
  for (const rb of roundabouts()) if (rb.x >= X0 && rb.x < X0 + ts && rb.z >= Z0 && rb.z < Z0 + ts) island(rb, gb, P);
  yield;
  // ---- rails / metro
  const rl = tileRails.get(tkey(T.i, T.j)) || [];
  for (let k = 0; k < rl.length; k += 2) railSeg(NET.rails[rl[k]], rl[k + 1], gb, P, cols, occ);
  yield;

  // ---- landmarks inside this tile (clear radius already removed OSM footprints)
  const lmGroups = [];
  for (const lm of META.landmarks) {
    if (lm[2] < X0 || lm[2] >= X0 + ts || lm[3] < Z0 || lm[3] >= Z0 + ts) continue;
    const g = buildLandmark(lm[0], lm[2], lm[3], { gb, P, cols, addPoly, addCircle, addOBB, occ });
    if (g) lmGroups.push(g);
    if (lm[4]) occ.disc(lm[2], lm[3], lm[4]);
  }
  // ---- POI features (petrol pumps first: they replace OSM canopies)
  const fuel = (META.pois.fuel || []).filter(p => p[1] >= X0 && p[1] < X0 + ts && p[2] >= Z0 && p[2] < Z0 + ts);
  for (const p of fuel) { petrolPump(p, gb, P, occ, cols); }

  // ---- OSM buildings
  const B = T.data.blds; let nb = 0;
  const rtClear = META.landmarks.filter(l => l[5] && Math.abs(l[2] - (X0 + ts / 2)) < ts && Math.abs(l[3] - (Z0 + ts / 2)) < ts);
  for (const b of B) {
    if (rtClear.length && rtClear.some(l => Math.hypot(b.xs[0] - l[2], b.zs[0] - l[3]) < l[4])) continue;
    if (b.ty === 17 && fuel.some(p => Math.hypot(p[1] - b.xs[0], p[2] - b.zs[0]) < 45)) continue;
    building(b, gb, gbS, P, zoneAt, occ, true);
    if (++nb % 700 === 0) yield;
  }
  yield;
  // ---- procedural street-front infill
  for (const s of segs) { fillSeg(s, gb, gbS, P, zoneAt, occ, rnd); if (++n0 % 500 === 0) yield; }
  yield;
  // ---- POI signboards, stalls near markets, bus terminals, metro stations
  poiFeatures(T, X0, Z0, ts, gb, P, occ, rnd);

  // ---- meshes
  const group = new THREE.Group(); group.name = 'tile' + T.i + '_' + T.j;
  const SH = G.q.shadows;
  const RECV = new Set(['gU', 'gG', 'agrass', 'afarm', 'adirt', 'apave', 'arun', 'water', 'road', 'marks', 'pave']);
  const mk = (k, g, small) => {
    if (g.empty) return; const mat = TM[k] || M[k] || TM.conc; const m = new THREE.Mesh(g.geometry(), mat);
    m.receiveShadow = SH; m.castShadow = SH && !RECV.has(k) && !lowTier; m.matrixAutoUpdate = false; m.updateMatrix();
    if (small) m.userData.small = true; group.add(m);
  };
  for (const k in gbs) mk(k, gbs[k]);
  for (const k in gbsS) mk(k, gbsS[k], true);
  yield;
  const inst = P.build(group, lowTier);
  for (const g of lmGroups) group.add(g);
  // colliders for trees / props
  for (const t of P.trees) addCircle(t[0], t[1], 0.35 * t[2], 6);
  T.colliders = endGroup();
  T.group = group; T.lamps = P.lampGlows; T.inst = inst;
  return group;
}

// ------------------------------------------------------------------ occupancy grid (prevents overlapping infill)
class Occ {
  constructor(x0, z0, size, res) { this.x0 = x0 - 40; this.z0 = z0 - 40; this.res = res; this.n = Math.ceil((size + 80) / res); this.g = new Uint8Array(this.n * this.n); }
  idx(x, z) { const i = Math.floor((x - this.x0) / this.res), j = Math.floor((z - this.z0) / this.res); if (i < 0 || j < 0 || i >= this.n || j >= this.n) return -1; return j * this.n + i; }
  get(x, z) { const k = this.idx(x, z); return k < 0 ? 1 : this.g[k]; }
  set(x, z, v = 1) { const k = this.idx(x, z); if (k >= 0) this.g[k] = Math.max(this.g[k], v); }
  disc(x, z, r) { for (let dz = -r; dz <= r; dz += this.res) for (let dx = -r; dx <= r; dx += this.res) if (dx * dx + dz * dz <= r * r) this.set(x + dx, z + dz, 2); }
  poly(xs, zs) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < xs.length; i++) { x0 = Math.min(x0, xs[i]); x1 = Math.max(x1, xs[i]); z0 = Math.min(z0, zs[i]); z1 = Math.max(z1, zs[i]); }
    for (let z = z0 - 1; z <= z1 + 1; z += this.res) for (let x = x0 - 1; x <= x1 + 1; x += this.res) if (pointInPoly(x, z, xs, zs) || (x1 - x0 < 8 && z1 - z0 < 8)) this.set(x, z, 1);
  }
  strip(ax, az, bx, bz, hw, v = 3) { const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 2) + 1; const lx = (bz - az) / (L || 1), lz = -(bx - ax) / (L || 1); for (let k = 0; k <= n; k++) { const t = k / n; for (let o = -hw; o <= hw; o += this.res * 0.8) this.set(ax + (bx - ax) * t + lx * o, az + (bz - az) * t + lz * o, v); } }
  freeRect(cx, cz, w, d, ry) { const c = Math.cos(ry), s = Math.sin(ry); for (let a = -0.5; a <= 0.5; a += 0.25) for (let b = -0.5; b <= 0.5; b += 0.25) { const lx = a * w, lz = b * d; if (this.get(cx + lx * c + lz * s, cz - lx * s + lz * c)) return false; } return true; }
}

// ------------------------------------------------------------------ roads
const W_ = [1, 1, 1];
function sideStrip(g, ax, az, ya, bx, bz, yb, lx, lz, o0, o1, dy0, dy1, T) { // horizontal strip between lateral offsets o0..o1 (y = road y + dy)
  const p = [[ax + lx * o0, az + lz * o0, ya + dy0], [bx + lx * o0, bz + lz * o0, yb + dy0], [bx + lx * o1, bz + lz * o1, yb + dy1], [ax + lx * o1, az + lz * o1, ya + dy1]];
  const b = g.n; for (const [x, z, y] of p) g.v(x, y, z, 0, 1, 0, x / T, z / T);
  const cy = (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]);
  if (cy > 0) g.I.push(b, b + 1, b + 2, b, b + 2, b + 3); else g.I.push(b, b + 2, b + 1, b, b + 3, b + 2);
}
// strip whose lateral vectors differ at each end (mitered joins at bends)
function sideStripM(g, ax, az, ya, bx, bz, yb, la, lb, o0, o1, dy0, dy1, T) {
  const p = [[ax + la[0] * o0, az + la[1] * o0, ya + dy0], [bx + lb[0] * o0, bz + lb[1] * o0, yb + dy0], [bx + lb[0] * o1, bz + lb[1] * o1, yb + dy1], [ax + la[0] * o1, az + la[1] * o1, ya + dy1]];
  const b = g.n; for (const [x, z, y] of p) g.v(x, y, z, 0, 1, 0, x / T, z / T);
  const cy = (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]);
  if (cy > 0) g.I.push(b, b + 1, b + 2, b, b + 2, b + 3); else g.I.push(b, b + 2, b + 1, b, b + 3, b + 2);
}
function vStripM(g, ax, az, ya, bx, bz, yb, la, lb, o, h0, h1, sgn, uT, L) {
  const x0 = ax + la[0] * o, z0 = az + la[1] * o, x1 = bx + lb[0] * o, z1 = bz + lb[1] * o;
  const ex = x1 - x0, ez = z1 - z0, el = Math.hypot(ex, ez) || 1; const nx = (ez / el) * sgn, nz = (-ex / el) * sgn;
  const u1 = uT ? L / uT : 1;
  const a = g.v(x0, ya + h0, z0, nx, 0, nz, 0, 0), b = g.v(x1, yb + h0, z1, nx, 0, nz, u1, 0), c = g.v(x1, yb + h1, z1, nx, 0, nz, u1, 1), d = g.v(x0, ya + h1, z0, nx, 0, nz, 0, 1);
  const front = (-ez * nx + ex * nz) > 0;
  if (front) g.I.push(a, b, c, a, c, d); else g.I.push(a, c, b, a, d, c);
}
// lateral (left) vector at node n for segment s: averaged with the continuing segment when the
// node joins exactly two similar roads, so bends are seamless instead of overlapping rectangles
function miterAt(s, n, dx, dz, atEnd) {
  const lx = dz, lz = -dx; const sl = segsAt(n);
  if (sl.length !== 2) return [lx, lz, false];
  const o = sl[0] === s ? sl[1] : sl[0];
  if (Math.abs(NET.WHW[NET.SW[o]] - NET.WHW[NET.SW[s]]) > 0.6) return [lx, lz, false];
  const on = NET.SA[o] === n ? NET.SB[o] : NET.SA[o];
  let ex = NET.NX[on] - NET.NX[n], ez = NET.NZ[on] - NET.NZ[n]; const el = Math.hypot(ex, ez) || 1; ex /= el; ez /= el;
  if (!atEnd) { ex = -ex; ez = -ez; } // direction of travel through the node
  let tx = dx + ex, tz = dz + ez; const tl = Math.hypot(tx, tz); if (tl < 0.3) return [lx, lz, false];
  tx /= tl; tz /= tl; const mx = tz, mz = -tx; const k = 1 / Math.max(0.55, mx * lx + mz * lz);
  return [mx * k, mz * k, true];
}
function vStrip(g, ax, az, ya, bx, bz, yb, lx, lz, o, h0, h1, sgn, uT = 0, L = 1) { // vertical face along the segment at lateral offset o, facing sgn*left
  const nx = lx * sgn, nz = lz * sgn; const x0 = ax + lx * o, z0 = az + lz * o, x1 = bx + lx * o, z1 = bz + lz * o;
  const u1 = uT ? L / uT : 1;
  const a = g.v(x0, ya + h0, z0, nx, 0, nz, 0, 0), b = g.v(x1, yb + h0, z1, nx, 0, nz, u1, 0), c = g.v(x1, yb + h1, z1, nx, 0, nz, u1, 1), d = g.v(x0, ya + h1, z0, nx, 0, nz, 0, 1);
  const dx = x1 - x0, dz = z1 - z0; const front = (-dz * nx + dx * nz) > 0; // wall() convention: a,b,c faces (-dz,dx)
  if (front) g.I.push(a, b, c, a, c, d); else g.I.push(a, c, b, a, d, c);
}
// raised divider between lateral offsets o0..o1 along [t0,t1]: striped kerb faces, grass/conc top
function divider(gb, ax, az, ya, bx, bz, yb, dx, dz, lx, lz, t0, t1, o0, o1, L) {
  if (t1 - t0 < 3) return; const H = 0.24;
  const p0x = ax + dx * t0, p0z = az + dz * t0, p1x = ax + dx * t1, p1z = az + dz * t1, y0 = ya + (yb - ya) * t0 / L, y1 = ya + (yb - ya) * t1 / L;
  const kb = gb('kerb');
  vStrip(kb, p0x, p0z, y0, p1x, p1z, y1, lx, lz, o1, 0, H, 1, 2, t1 - t0); vStrip(kb, p0x, p0z, y0, p1x, p1z, y1, lx, lz, o0, 0, H, -1, 2, t1 - t0);
  const top = gb('conc').col(o1 - o0 > 1.6 ? '#5f8f3e' : '#bdb6a8');
  sideStrip(top, p0x, p0z, y0 + H, p1x, p1z, y1 + H, lx, lz, o0, o1, 0, 0, 3);
  for (const [tt, sg] of [[t0, -1], [t1, 1]]) { const px = ax + dx * tt, pz = az + dz * tt, y = ya + (yb - ya) * tt / L; const g2 = gb('kerb'); const a = g2.v(px + lx * o0, y, pz + lz * o0, dx * sg, 0, dz * sg, 0, 0), b = g2.v(px + lx * o1, y, pz + lz * o1, dx * sg, 0, dz * sg, 1, 0), c = g2.v(px + lx * o1, y + H, pz + lz * o1, dx * sg, 0, dz * sg, 1, 1), d = g2.v(px + lx * o0, y + H, pz + lz * o0, dx * sg, 0, dz * sg, 0, 1); if (sg > 0) g2.I.push(a, c, b, a, d, c); else g2.I.push(a, b, c, a, c, d); }
}
// opposite carriageway of a dual road: returns [o0,o1] lateral span (my half of the gap) or null
const _tq = { t: 0, d: 0, px: 0, pz: 0, y: 0, s: -1, dist: 0 };
function twinGap(s, ax, az, bx, bz, dx, dz, lx, lz, hw) {
  const mx = (ax + bx) / 2, mz = (az + bz) / 2; let best = null, twinHW = 0;
  forSegsNear(mx, mz, hw + 16, (q) => {
    if (q === s || !(NET.WF[NET.SW[q]] & 1) || NET.WC[NET.SW[q]] > 3) return;
    const qa = NET.SA[q], qb = NET.SB[q], qL = NET.SL[q]; const qx = (NET.NX[qb] - NET.NX[qa]) / qL, qz = (NET.NZ[qb] - NET.NZ[qa]) / qL;
    if (qx * dx + qz * dz > -0.94) return;
    projSeg(q, mx, mz, _tq); if (_tq.t <= 0.02 || _tq.t >= 0.98) return;
    const lat = (_tq.px - mx) * lx + (_tq.pz - mz) * lz; const hq = NET.WHW[NET.SW[q]];
    const gap = Math.abs(lat) - hw - hq; if (gap < 0.5 || gap > 14) return;
    if (!best || Math.abs(lat) < Math.abs(best)) { best = lat; twinHW = hq; }
  });
  if (best == null) return null; const sg = Math.sign(best);
  const gap = Math.abs(best) - hw - twinHW; const h = Math.max(0.3, gap / 2);
  return sg > 0 ? [hw + 0.05, hw + h] : [-hw - h, -hw - 0.05];
}
function roadSeg(s, gb, P, cols, zoneAt, occ, rnd) {
  const a = NET.SA[s], b = NET.SB[s], w = NET.SW[s], c = NET.WC[w], fl = NET.WF[w];
  const ax = NET.NX[a], az = NET.NZ[a], bx = NET.NX[b], bz = NET.NZ[b]; let ya = NET.NE[a], yb = NET.NE[b];
  const L = NET.SL[s]; const dx = (bx - ax) / L, dz = (bz - az) / L, lx = dz, lz = -dx; const hw = NET.WHW[w];
  const elev = Math.max(ya, yb) > 0.35;
  const bias = 0.03 + (7 - c) * 0.004; const yA = ya + bias, yB = yb + bias;
  const mz = zoneAt((ax + bx) / 2, (az + bz) / 2);
  occ.strip(ax, az, bx, bz, hw + 1.5);
  // asphalt
  const rcol = c <= 2 ? '#8e8c88' : c <= 4 ? '#9a9890' : (mz === Z.village || mz === Z.slum) ? '#a8a294' : '#a29e96';
  const MA = miterAt(s, a, dx, dz, false), MB = miterAt(s, b, dx, dz, true);
  const LA = [MA[0], MA[1]], LB = [MB[0], MB[1]];
  sideStripM(gb('road').col(rcol), ax, az, yA, bx, bz, yB, LA, LB, -hw, hw, 0, 0, 7);
  // raised central median (Delhi-style black/yellow kerb + planted top) on wide two-way arterials
  const median = c <= 2 && !(fl & 1) && hw >= 5.5 && !elev && !(fl & 4);
  // markings
  const trimA = segsAt(a).length >= 3 ? NET.NHW[a] + 2 : 0, trimB = segsAt(b).length >= 3 ? NET.NHW[b] + 2 : 0;
  const m0 = trimA, m1 = L - trimB;
  if (c <= 4 && m1 - m0 > 4 && !(fl & 4)) {
    const mk = gb('marks'); const lanes = NET.WL[w], oneway = fl & 1;
    const lw = (2 * hw - (c <= 2 && !oneway ? 1.2 : 0)) / lanes;
    const dash = (o, col, solid, wid = 0.14) => {
      mk.col(col); const step = solid ? m1 - m0 : 9, len = solid ? m1 - m0 : 3.2;
      for (let t = m0; t < m1 - 0.5; t += step) { const t1 = Math.min(m1, t + len); const p0x = ax + dx * t, p0z = az + dz * t, p1x = ax + dx * t1, p1z = az + dz * t1; const y0 = ya + (yb - ya) * t / L + bias + 0.012, y1 = ya + (yb - ya) * t1 / L + bias + 0.012; sideStrip(mk, p0x, p0z, y0, p1x, p1z, y1, lx, lz, o - wid, o + wid, 0, 0, 4); }
    };
    if (!oneway) {
      if (median) { /* built below */ } else if (c <= 2 && !elev && m1 - m0 > 6) divider(gb, ax, az, ya + bias, bx, bz, yb + bias, dx, dz, lx, lz, m0 + 2, m1 - 2, -0.55, 0.55, L);
      else if (c <= 2) { dash(-0.25, '#e8c440', true, 0.09); dash(0.25, '#e8c440', true, 0.09); } else dash(0, '#f0efe8', c <= 3);
      const per = lanes >> 1; for (let k = 1; k < per; k++) { dash(k * lw + (c <= 2 ? 0.6 : 0), '#ecebe4', false); dash(-k * lw - (c <= 2 ? 0.6 : 0), '#ecebe4', false); }
    } else {
      for (let k = 1; k < lanes; k++) dash(-hw + k * lw, '#ecebe4', false);
      if (c <= 3 && !elev && !(fl & 8) && m1 - m0 > 10) { const g = twinGap(s, ax, az, bx, bz, dx, dz, lx, lz, hw); if (g) divider(gb, ax, az, ya + bias, bx, bz, yb + bias, dx, dz, lx, lz, m0 + 3, m1 - 3, g[0], g[1], L); }
    }
    if (c <= 3) { dash(hw - 0.35, '#ecebe4', true, 0.1); dash(-hw + 0.35, '#ecebe4', true, 0.1); }
    // zebra crossings at big junctions
    if (c <= 3 && !elev) for (const [tt, ok] of [[m0 + 1.8, trimA > 0], [m1 - 1.8, trimB > 0]]) if (ok && m1 - m0 > 14) { mk.col('#f2f1ea'); for (let o = -hw + 0.6; o < hw - 0.4; o += 1.1) { const px = ax + dx * tt, pz = az + dz * tt, y0 = ya + (yb - ya) * tt / L + bias + 0.012; sideStrip(mk, px - dx * 1.4, pz - dz * 1.4, y0, px + dx * 1.4, pz + dz * 1.4, y0, lx, lz, o, o + 0.5, 0, 0, 4); } }
  }
  if (median && m1 - m0 > 6) {
    const mw = 0.6, mh = 0.24, p0 = m0 + 0.5, p1 = m1 - 0.5;
    const q0x = ax + dx * p0, q0z = az + dz * p0, q1x = ax + dx * p1, q1z = az + dz * p1;
    const y0 = ya + (yb - ya) * p0 / L + bias, y1 = ya + (yb - ya) * p1 / L + bias;
    const kb = gb('kerb'); for (const sd of [1, -1]) vStrip(kb, q0x, q0z, y0, q1x, q1z, y1, lx, lz, sd * mw, 0, mh, sd, 2, p1 - p0);
    sideStrip(gb('agrass').col('#7f9a55'), q0x, q0z, y0 + mh, q1x, q1z, y1 + mh, lx, lz, -mw, mw, 0, 0, 3);
    if (G.q.tier !== 'lite') for (let t = p0 + 3 + hash(s, 41) * 6; t < p1 - 2; t += 7 + hash(s, t) * 5) P.trees.push([ax + dx * t, az + dz * t, 0.45 + hash(t, s) * 0.2, 0]);
    if (c <= 1) for (let t = p0 + 12; t < p1 - 6; t += 34) P.lamps.push([ax + dx * t, az + dz * t, Math.atan2(lx, lz), ya + (yb - ya) * t / L + bias + mh, 1]);
  }
  if (elev) {
    // deck: sides, soffit, crash barriers, pillars
    const g = gb('conc').col('#c2bcb2'); const dep = 1.3;
    vStrip(g, ax, az, yA, bx, bz, yB, lx, lz, hw + 0.4, -dep, 0.05, 1); vStrip(g, ax, az, yA, bx, bz, yB, lx, lz, -hw - 0.4, -dep, 0.05, -1);
    sideStrip(g, ax, az, yA - dep, bx, bz, yB - dep, lx, lz, hw + 0.4, -hw - 0.4, 0, 0, 4);
    const br = gb('conc').col('#dedad2');
    for (const sd of [1, -1]) { vStrip(br, ax, az, yA, bx, bz, yB, lx, lz, sd * (hw + 0.4), 0, 1.05, sd); vStrip(br, ax, az, yA, bx, bz, yB, lx, lz, sd * (hw - 0.05), 0, 1.05, -sd); sideStrip(br, ax, az, yA, bx, bz, yB, lx, lz, sd * (hw - 0.05), sd * (hw + 0.4), 1.05, 1.05, 2); }
    const kb = gb('kerb'); for (const sd of [1, -1]) vStrip(kb, ax, az, yA, bx, bz, yB, lx, lz, sd * (hw - 0.05), 0.02, 0.32, -sd, 2, L);
    for (let t = 15 + hash(a, b) * 10; t < L - 4; t += 32) {
      const y = ya + (yb - ya) * t / L; if (y < 3.2) continue;
      const px = ax + dx * t, pz = az + dz * t; const pg = gb('conc').col('#cdc7bd'); const capH = 1.2, top = y + bias - dep;
      if (hw > 7.5) { for (const sd of [-1, 1]) { pg.cyl(px + lx * sd * hw * 0.45, 0, pz + lz * sd * hw * 0.45, 0.75, 0.85, top - capH, 10, false); cols.push(addCircle(px + lx * sd * hw * 0.45, pz + lz * sd * hw * 0.45, 0.9, top)); } }
      else { pg.cyl(px, 0, pz, 0.95, 1.05, top - capH, 12, false); cols.push(addCircle(px, pz, 1.1, top)); }
      pg.box(px, top - capH, pz, hw * 1.7, capH, 1.8, Math.atan2(dx, dz) + Math.PI / 2);
      if (c <= 2 && G.q.tier !== 'lite') P.lamps.push([px, pz, Math.atan2(lx, lz), y + bias + 0.1, 1]);
    }
    return;
  }
  // footpaths + kerbs
  if (c <= 4 && URBAN.has(mz) && !(fl & 8)) {
    const sa = Math.min(L * 0.45, trimA ? trimA + 1.5 : 0), sb = Math.max(L * 0.55, L - (trimB ? trimB + 1.5 : 0));
    if (sb - sa > 2) {
      const pax = ax + dx * sa, paz = az + dz * sa, pbx = ax + dx * sb, pbz = az + dz * sb; const fw = c <= 2 ? 3.2 : 2.4;
      const pv = gb('pave').col(c <= 2 ? '#c9b8a8' : '#c4bcae');
      for (const sd of [1, -1]) {
        const fa = sa < 0.01 && MA[2] ? LA : [lx, lz], fb = sb > L - 0.01 && MB[2] ? LB : [lx, lz];
        sideStripM(pv, pax, paz, 0.16, pbx, pbz, 0.16, fa, fb, sd * hw, sd * (hw + fw), 0, 0, 3);
        vStripM(c <= 2 ? gb('kerb') : gb('conc').col('#a9a49b'), pax, paz, 0, pbx, pbz, 0, fa, fb, sd * hw, 0.0, 0.17, sd, 2, sb - sa);
        vStripM(gb('conc').col('#a9a49b'), pax, paz, 0, pbx, pbz, 0, fa, fb, sd * (hw + fw), 0.0, 0.17, -sd, 2, sb - sa);
        occ.strip(pax + lx * sd * (hw + fw / 2), paz + lz * sd * (hw + fw / 2), pbx + lx * sd * (hw + fw / 2), pbz + lz * sd * (hw + fw / 2), fw / 2 + 0.5);
        // street furniture along the footpath
        const len = sb - sa;
        if (c <= 3) for (let t = 8 + hash(s, sd) * 20; t < len - 4; t += 38) P.lamps.push([pax + dx * t + lx * sd * (hw + 0.5), paz + dz * t + lz * sd * (hw + 0.5), Math.atan2(-lx * sd, -lz * sd), 0.16, 0]);
        if (mz === Z.colony || mz === Z.lutyens || mz === Z.institutional || mz === Z.apartments) for (let t = 6 + hash(s, sd + 5) * 10; t < len - 3; t += (mz === Z.lutyens ? 11 : 17)) if (rnd() < 0.8) P.trees.push([pax + dx * t + lx * sd * (hw + fw - 0.6), paz + dz * t + lz * sd * (hw + fw - 0.6), 0.9 + rnd() * 0.5, mz === Z.lutyens && rnd() < 0.5 ? 2 : 0]);
        if ((mz === Z.commercial || mz === Z.oldcity) && c >= 2) for (let t = 5 + hash(s, sd + 9) * 12; t < len - 3; t += 9 + rnd() * 16) { const r0 = rnd(); P.stalls.push([pax + dx * t + lx * sd * (hw + fw * 0.55), paz + dz * t + lz * sd * (hw + fw * 0.55), Math.atan2(-lx * sd, -lz * sd), r0 < 0.5 ? 0 : r0 < 0.75 ? 1 : 2, rnd()]); }
        if (c <= 2 && sd === 1 && hash(s, 77) < 0.12 && len > 30) P.shelters.push([pax + dx * len / 2 + lx * (hw + fw - 0.4), paz + dz * len / 2 + lz * (hw + fw - 0.4), Math.atan2(-lx, -lz)]);
        if (c <= 2 && hash(s, sd + 31) < 0.07 && len > 24) P.boards.push([pax + dx * len / 2 + lx * sd * (hw + fw + 2.5), paz + dz * len / 2 + lz * sd * (hw + fw + 2.5), Math.atan2(-lx * sd, -lz * sd), Math.floor(hash(s, 3) * 8)]);
      }
    }
  } else if (c >= 4 && !(fl & 8)) {
    // galis: bijli poles + wires, cows, thelas, kids' cricket… (no raised footpath)
    const wired = mz === Z.oldcity || mz === Z.slum || mz === Z.village || mz === Z.colony || mz === Z.commercial;
    if (wired && L > 14 && G.q.tier !== 'lite') for (let t = 6 + hash(s, 1) * 12; t < L - 5; t += 26) P.poles.push([ax + dx * t + lx * (hw + 0.6), az + dz * t + lz * (hw + 0.6), Math.atan2(dx, dz), s]);
    if ((mz === Z.village || mz === Z.colony || mz === Z.slum || mz === Z.oldcity) && hash(s, 2) < 0.05) P.cows.push([ax + dx * L * 0.5 + lx * (hw - 1.4), az + dz * L * 0.5 + lz * (hw - 1.4), Math.atan2(dx, dz) + (hash(s, 4) - 0.5) * 2, hash(s, 6)]);
    if ((mz === Z.oldcity || mz === Z.commercial || mz === Z.slum) && hash(s, 8) < 0.25) P.stalls.push([ax + dx * L * 0.5 - lx * (hw + 0.9), az + dz * L * 0.5 - lz * (hw + 0.9), Math.atan2(lx, lz), hash(s, 9) < 0.6 ? 0 : 1, hash(s, 10)]);
    if (mz === Z.colony && c >= 6 && hash(s, 12) < 0.35) for (let t = 5; t < L - 4; t += 13) if (hash(s, t) < 0.4) P.trees.push([ax + dx * t + lx * (hw + 1.2), az + dz * t + lz * (hw + 1.2), 0.8 + hash(t, s) * 0.4, 0]);
  }
}
function junction(n, gb) {
  const sl = segsAt(n); if (sl.length < 2) return;
  let maxC = 7; for (const s of sl) maxC = Math.min(maxC, NET.WC[NET.SW[s]]);
  if (sl.length === 2) { // bend filler only if the angle changes
    const [s1, s2] = sl; const o1 = NET.SA[s1] === n ? NET.SB[s1] : NET.SA[s1], o2 = NET.SA[s2] === n ? NET.SB[s2] : NET.SA[s2];
    const d1x = NET.NX[o1] - NET.NX[n], d1z = NET.NZ[o1] - NET.NZ[n], d2x = NET.NX[o2] - NET.NX[n], d2z = NET.NZ[o2] - NET.NZ[n];
    const cos = (d1x * d2x + d1z * d2z) / (Math.hypot(d1x, d1z) * Math.hypot(d2x, d2z) || 1); if (cos < -0.996) return;
    if (Math.abs(NET.WHW[NET.SW[s1]] - NET.WHW[NET.SW[s2]]) <= 0.6 && cos < -0.3) return; // mitered in roadSeg
  }
  const r = NET.NHW[n] * (sl.length > 2 ? 1.08 : 1.0), x = NET.NX[n], z = NET.NZ[n], y = NET.NE[n] + 0.03 + (7 - maxC) * 0.004 + 0.001;
  const g = gb('road').col(maxC <= 2 ? '#8e8c88' : '#9c9a92'); const seg = 20; const b = g.n;
  g.v(x, y, z, 0, 1, 0, x / 7, z / 7);
  for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2; const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; g.v(px, y, pz, 0, 1, 0, px / 7, pz / 7); }
  for (let k = 0; k < seg; k++) g.I.push(b, b + 2 + k, b + 1 + k);
}
// ---- roundabouts (OSM junction=roundabout rings, flag 4): grass island with yellow-black kerb, fountain or statue
let RBS = null;
function roundabouts() {
  if (RBS) return RBS; RBS = []; window.__RBS = RBS;
  const seen = new Uint8Array(NET.SA.length);
  for (let s0 = 0; s0 < NET.SA.length; s0++) {
    if (seen[s0] || !(NET.WF[NET.SW[s0]] & 4)) continue;
    const st = [s0], nodes = new Set(); let hw = 0; seen[s0] = 1;
    while (st.length) { const s = st.pop(); hw = Math.max(hw, NET.WHW[NET.SW[s]]); for (const n of [NET.SA[s], NET.SB[s]]) { nodes.add(n); for (const q of segsAt(n)) if (!seen[q] && (NET.WF[NET.SW[q]] & 4)) { seen[q] = 1; st.push(q); } } }
    if (nodes.size < 5) continue;
    let cx = 0, cz = 0, y = 0; for (const n of nodes) { cx += NET.NX[n]; cz += NET.NZ[n]; y = Math.max(y, NET.NE[n]); } cx /= nodes.size; cz /= nodes.size;
    if (y > 0.4) continue;
    let r = 0, rmin = 1e9; for (const n of nodes) { const d = Math.hypot(NET.NX[n] - cx, NET.NZ[n] - cz); r += d; rmin = Math.min(rmin, d); } r /= nodes.size;
    const inner = Math.min(rmin, r) - hw - 0.4; if (inner < 2.2 || inner > 90 || rmin < r * 0.55) continue;
    RBS.push({ x: cx, z: cz, r: inner });
  }
  return RBS;
}
function island(rb, gb, P) {
  const { x, z, r } = rb, seg = Math.max(16, Math.min(64, Math.round(r * 2.5))), y = 0.26;
  // kerb ring (striped kerb texture), grass top
  const kb = gb('kerb'); const gr = gb('conc').col('#5f8f3e');
  for (let k = 0; k < seg; k++) {
    const a0 = k / seg * Math.PI * 2, a1 = (k + 1) / seg * Math.PI * 2;
    const x0 = x + Math.cos(a0) * r, z0 = z + Math.sin(a0) * r, x1 = x + Math.cos(a1) * r, z1 = z + Math.sin(a1) * r;
    const nx = Math.cos((a0 + a1) / 2), nz = Math.sin((a0 + a1) / 2);
    kb.wall(x0, z0, x1, z1, 0.02, y, nx, nz, 0, (r * 2 * Math.PI / seg) / 2, 0, 1, (nx * -(z1 - z0) + nz * (x1 - x0)) < 0);
  }
  const b = gr.n; gr.v(x, y, z, 0, 1, 0, 0, 0);
  for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2; gr.v(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0, 1, 0, Math.cos(a) * r / 4, Math.sin(a) * r / 4); }
  for (let k = 0; k < seg; k++) gr.I.push(b, b + 2 + k, b + 1 + k);
  const cg = gb('conc');
  if (r > 9) { // fountain: basin + water + 2 tiers
    cg.col('#d8d2c4').cyl(x, y, z, r * 0.42, r * 0.44, 0.55, 28, false); cg.col('#4a7fa8').cyl(x, y, z, r * 0.4, r * 0.4, 0.48, 28, true);
    cg.col('#d8d2c4').cyl(x, y, z, 0.6, 0.8, 2.2, 12, true); cg.cyl(x, y + 2.2, z, 1.6, 1.4, 0.25, 16, true); cg.col('#a8d8ff').cyl(x, y + 2.45, z, 0.15, 0.3, 1.2, 8, true);
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; P.trees.push([x + Math.cos(a) * r * 0.75, z + Math.sin(a) * r * 0.75, 0.55, 0]); }
  } else if (r > 4) { // statue on a pedestal with flowers
    cg.col('#cfc8b8').box(x, y, z, 2.0, 1.6, 2.0, 0); cg.col('#7a6a4a').box(x, y + 1.6, z, 0.7, 1.9, 0.5, 0); cg.cyl(x, y + 3.5, z, 0.28, 0.28, 0.45, 8, true);
    cg.col('#e07a20'); for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; cg.box(x + Math.cos(a) * r * 0.6, y, z + Math.sin(a) * r * 0.6, 0.6, 0.35, 0.6, a); }
  } else { cg.col('#cfc8b8').cyl(x, y, z, 0.5, 0.6, 1.0, 10, true); P.trees.push([x, z, 0.5, 0]); }
}
function runwayMarks(mk, t) { /* subtle: runway edge/centre markings are handled by apron/runway colours */ }

// ------------------------------------------------------------------ rails & metro
function railSeg(r, i, gb, P, cols, occ) {
  if (r.tunnel) return;
  const ax = r.pts[i * 3 - 3], ay = r.pts[i * 3 - 2], az = r.pts[i * 3 - 1], bx = r.pts[i * 3], by = r.pts[i * 3 + 1], bz = r.pts[i * 3 + 2];
  const L = Math.hypot(bx - ax, bz - az) || 0.01, dx = (bx - ax) / L, dz = (bz - az) / L, lx = dz, lz = -dx;
  const metro = r.kind === 1; const elev = Math.max(ay, by) > 1;
  occ.strip(ax, az, bx, bz, metro ? 3 : 4);
  if (elev) {
    const g = gb('conc').col(metro ? '#d6d0c6' : '#9a948a'); const hw = metro ? 2.3 : 3;
    sideStrip(g, ax, az, ay, bx, bz, by, lx, lz, -hw, hw, 0, 0, 4); sideStrip(g, ax, az, ay - 1.6, bx, bz, by - 1.6, lx, lz, hw, -hw, 0, 0, 4);
    for (const sd of [1, -1]) { vStrip(g, ax, az, ay, bx, bz, by, lx, lz, sd * hw, -1.6, 1.0, sd); vStrip(g, ax, az, ay, bx, bz, by, lx, lz, sd * (hw - 0.2), 0, 1.0, -sd); }
    for (let t = 14 + hash(i, r.n) * 8; t < L - 2; t += 28) { const y = ay + (by - ay) * t / L; const px = ax + dx * t, pz = az + dz * t; const pg = gb('conc').col('#cfc9bf'); pg.cyl(px, 0, pz, 0.9, 1.0, y - 2.6, 10, false); pg.box(px, y - 2.8, pz, 4.6, 1.3, 1.6, Math.atan2(dx, dz) + Math.PI / 2); cols.push(addCircle(px, pz, 1.05, y - 2)); }
  } else {
    sideStrip(gb('adirt').col('#77716a'), ax, az, 0.06, bx, bz, 0.06, lx, lz, -2.2, 2.2, 0, 0, 3);
  }
  const y0 = elev ? 0 : 0.06; const rg = gb('marks').col('#5a5550');
  for (const o of [-0.72, 0.72]) sideStrip(rg, ax, az, ay + y0 + 0.16, bx, bz, by + y0 + 0.16, lx, lz, o - 0.05, o + 0.05, 0, 0, 2);
  if (!G.q.tier || G.q.tier !== 'lite') { const sl = gb('marks').col('#6a5a48'); for (let t = 0.5; t < L; t += 1.4) { const px = ax + dx * t, pz = az + dz * t, yy = ay + (by - ay) * t / L + y0 + 0.1; sideStrip(sl, px - dx * 0.12, pz - dz * 0.12, yy, px + dx * 0.12, pz + dz * 0.12, yy, lx, lz, -1.2, 1.2, 0, 0, 2); } }
  if (metro && elev && G.q.tier !== 'lite' && hash(i, 3) < 0.5) P.lamps.push([ax + dx * L / 2, az + dz * L / 2, 0, (ay + by) / 2 + 0.9, 2]);
}

// ------------------------------------------------------------------ buildings
function building(b, gb, gbS, P, zoneAt, occ, osm) {
  const xs = b.xs, zs = b.zs, n = xs.length; if (n < 3) return;
  let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += xs[i]; cz += zs[i]; } cx /= n; cz /= n;
  const zone = zoneAt(cx, cz), hsh = hash(Math.round(cx * 3), Math.round(cz * 3));
  if (osm) occ.poly(xs, zs);
  let h = b.h; const t = b.ty;
  if (t === 17) { canopy(xs, zs, h, gb); return; }
  if (t === 20) { const r = Math.max(2, Math.sqrt(Math.abs(area2(xs, zs)) / 2 / Math.PI)); gb('conc').col('#c8c4bc').cyl(cx, 0, cz, r, r, h, 14); addCircle(cx, cz, r, h); return; }
  const [fac, col] = styleOf(b, zone, hsh);
  const small = h < 10 && t !== 8;
  const G2 = small ? gbS : gb;
  const ar = area2(xs, zs); const sgn = ar > 0 ? 1 : -1;
  const [tw, th] = IFAC[fac] || (fac === 'brick' || fac === 'plaster' ? [3, 3] : M[fac] && FACSZ[fac] ? FACSZ[fac] : [12, 12]);
  const shopBase = (t === 2 || (t === 0 && (zone === Z.oldcity || zone === Z.commercial) && hsh < 0.7)) && h >= 6;
  const baseH = shopBase ? 4.5 : 0;
  const g = G2(fac).col(col); const gs = shopBase ? G2('in_shop').col('#ffffff') : null;
  const par = t === 5 || t === 6 || t === 4 || t === 18 ? 0 : 0.9;
  let along = Math.floor(hsh * 4) * (tw / 3);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; const ax = xs[i], az = zs[i], bx = xs[j], bz = zs[j]; const L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
    const ex = (bx - ax) / L, ez = (bz - az) / L; let nx = ez * sgn, nz = -ex * sgn;
    // ensure outward: sample midpoint
    const mx = (ax + bx) / 2 + nx * 0.2, mzz = (az + bz) / 2 + nz * 0.2; if (pointInPoly(mx, mzz, xs, zs)) { nx = -nx; nz = -nz; }
    const flip = (nx * -ez + nz * ex) < 0;
    const u0 = along / tw, u1 = (along + L) / tw;
    if (gs) gs.wall(ax, az, bx, bz, 0, baseH, nx, nz, along / 12, (along + L) / 12, 0, 1, flip);
    g.wall(ax, az, bx, bz, baseH, h, nx, nz, u0, u1, (baseH) / th, h / th, flip);
    if (par) { const pg = G2('conc').col(col); pg.wall(ax, az, bx, bz, h, h + par, nx, nz, ax / 3, bx / 3, 0, 0.3, flip); pg.wall(ax - nx * 0.25, az - nz * 0.25, bx - nx * 0.25, bz - nz * 0.25, h, h + par, -nx, -nz, 0, 1, 0, 0.3, !flip); }
    if (gs && L > 3 && hsh > 0.2) { const aw = G2('tin').col(hsh < 0.5 ? '#3a6ea8' : hsh < 0.75 ? '#b8402c' : '#2f8a5a'); const o = 1.3; aw.wall(ax + nx * o, az + nz * o, bx + nx * o, bz + nz * o, 3.6, 3.75, 0, 1, 0, 1, 0, 1, false); quadUp(aw, ax, az, bx, bz, nx, nz, 0, o, 3.75, 3.95); }
    along += L;
  }
  // roof
  const tris = triangulate(xs, zs); const rg = G2(t === 5 || t === 18 || (t === 4 && hsh < 0.5) ? 'tin' : 'roof').col(t === 5 ? pickH(['#8a8e92', '#6a6e72', '#2f5aa8', '#8a6a4a'], hsh) : pickH(PAL.roof, hsh));
  const base = rg.n; for (let i = 0; i < n; i++) rg.v(xs[i], h, zs[i], 0, 1, 0, xs[i] / 6, zs[i] / 6);
  for (const [p, q, r] of tris) { const cy = (zs[q] - zs[p]) * (xs[r] - xs[p]) - (xs[q] - xs[p]) * (zs[r] - zs[p]); if (cy > 0) rg.I.push(base + p, base + q, base + r); else rg.I.push(base + p, base + r, base + q); }
  addPoly(xs, zs, h);
  // rooftop life: black Sintex tanks, stair mumty, dish antenna; temple shikhara / gurudwara dome
  const A2 = Math.abs(ar) / 2;
  if (t === 8 && A2 > 40) { const r = Math.min(9, Math.sqrt(A2) * 0.33); if (hsh < 0.55) { gb('plaster').col(hsh < 0.3 ? '#f4a640' : '#fff4e6').cyl(cx, h, cz, r * 0.15, r, r * 2.4, 8); gb('metal').col('#d8a830').cyl(cx, h + r * 2.4, cz, 0.05, 0.35, 1.6, 6); } else { gb('plaster').col(hsh < 0.8 ? '#ffffff' : '#e8c060').dome(cx, h, cz, r, r * 1.1, 12, 6, 1); } return; }
  if ((t === 0 || t === 1 || t === 2 || t === 6) && A2 > 25 && h < 60) {
    const nT = A2 > 300 ? 3 : A2 > 90 ? 2 : 1;
    for (let k = 0; k < nT; k++) { const ox = (hash(k, hsh * 1e6) - 0.5) * Math.sqrt(A2) * 0.5, oz = (hash(hsh * 1e6, k) - 0.5) * Math.sqrt(A2) * 0.5; if (pointInPoly(cx + ox, cz + oz, xs, zs)) P.tanks.push([cx + ox, h, cz + oz, hsh < 0.8 ? 0 : 1]); }
    if (t !== 1 && h < 22 && A2 > 40 && hsh < 0.7) { const ex = xs[1] - xs[0], ez = zs[1] - zs[0]; G2('conc').col(col).box(cx, h, cz, 2.8, 2.6, 3.4, Math.atan2(ex, ez)); }
    if (hsh > 0.85) P.dishes.push([cx + 1, h, cz - 1, hsh * 6]);
  }
}
function quadUp(g, ax, az, bx, bz, nx, nz, o0, o1, y0, y1) { // sloped awning
  const b = g.n; g.v(ax + nx * o0, y1, az + nz * o0, 0, 1, 0, 0, 0); g.v(bx + nx * o0, y1, bz + nz * o0, 0, 1, 0, 1, 0); g.v(bx + nx * o1, y0, bz + nz * o1, 0, 1, 0, 1, 1); g.v(ax + nx * o1, y0, az + nz * o1, 0, 1, 0, 0, 1);
  g.I.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2);
}
const FACSZ = { f_glass: [26, 32], f_office: [30, 28], f_brick: [20, 19], f_modern: [22, 21], f_block: [24, 24], res0: [12, 12], res1: [12, 12], shop: [12, 6] };
function canopy(xs, zs, h, gb) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < xs.length; i++) { x0 = Math.min(x0, xs[i]); x1 = Math.max(x1, xs[i]); z0 = Math.min(z0, zs[i]); z1 = Math.max(z1, zs[i]); }
  const g = gb('conc').col('#e8e4dc'); const tris = triangulate(xs, zs); const n = xs.length;
  for (const yy of [h, h - 0.5]) { const base = g.n; for (let i = 0; i < n; i++) g.v(xs[i], yy, zs[i], 0, yy === h ? 1 : -1, 0, xs[i] / 4, zs[i] / 4); for (const [p, q, r] of tris) { const cy = (zs[q] - zs[p]) * (xs[r] - xs[p]) - (xs[q] - xs[p]) * (zs[r] - zs[p]); if ((cy > 0) === (yy === h)) g.I.push(base + p, base + q, base + r); else g.I.push(base + p, base + r, base + q); } }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; gb('conc').col('#d0ccc4').box(cx, 0, cz, 0.6, h - 0.5, 0.6); addCircle(cx, cz, 0.4, h);
}

// ------------------------------------------------------------------ infill along streets (only where OSM has nothing)
function fillSeg(s, gb, gbS, P, zoneAt, occ, rnd) {
  const w = NET.SW[s], c = NET.WC[w], fl = NET.WF[w]; if (c < 2 || (fl & 10)) return;
  const a = NET.SA[s], b = NET.SB[s]; if (NET.NE[a] > 0.3 || NET.NE[b] > 0.3) return;
  const ax = NET.NX[a], az = NET.NZ[a], bx = NET.NX[b], bz = NET.NZ[b], L = NET.SL[s]; if (L < 10) return;
  const dx = (bx - ax) / L, dz = (bz - az) / L, lx = dz, lz = -dx, hw = NET.WHW[w];
  for (const sd of [1, -1]) {
    let t = 3 + hash(s, sd) * 4;
    while (t < L - 4) {
      const px = ax + dx * t, pz = az + dz * t; const zone = zoneAt(px + lx * sd * (hw + 8), pz + lz * sd * (hw + 8));
      let lotW, dep, set, floors, ty;
      const r0 = rnd();
      switch (zone) {
        case Z.colony: lotW = 8 + r0 * 6; dep = 11 + rnd() * 6; set = 1.2; floors = 2 + Math.floor(rnd() * 3); ty = 0; break;
        case Z.oldcity: lotW = 5 + r0 * 5; dep = 9 + rnd() * 6; set = 0.4; floors = 3 + Math.floor(rnd() * 3); ty = 2; break;
        case Z.commercial: lotW = 7 + r0 * 8; dep = 12 + rnd() * 8; set = 1.0; floors = 2 + Math.floor(rnd() * 3); ty = 2; break;
        case Z.slum: lotW = 3.2 + r0 * 2.5; dep = 4 + rnd() * 3; set = 0.3; floors = rnd() < 0.7 ? 1 : 2; ty = 5; break;
        case Z.village: lotW = 6 + r0 * 6; dep = 8 + rnd() * 6; set = 0.6; floors = 1 + Math.floor(rnd() * 3); ty = 6; break;
        case Z.apartments: lotW = 18 + r0 * 10; dep = 12 + rnd() * 4; set = 7; floors = 4 + Math.floor(rnd() * 6); ty = 1; break;
        case Z.lutyens: lotW = 26 + r0 * 10; dep = 16 + rnd() * 6; set = 16; floors = 1 + (rnd() < 0.4 ? 1 : 0); ty = 0; break;
        case Z.industrial: lotW = 20 + r0 * 20; dep = 18 + rnd() * 14; set = 5; floors = 1; ty = 4; break;
        default: t += 12; continue;
      }
      if (c <= 3 && (zone === Z.colony || zone === Z.village)) ty = 2; // main-road shop rows
      const tc = t + lotW / 2; if (tc > L - 2) break;
      const off = sd * (hw + (c <= 4 ? (c <= 2 ? 3.2 : 2.4) : 0) + set + dep / 2);
      const qx = ax + dx * tc + lx * off, qz = az + dz * tc + lz * off; const ry = Math.atan2(dx, dz);
      if (occ.freeRect(qx, qz, dep, lotW - 0.3, ry) && !roadHit(qx, qz, Math.max(lotW, dep) * 0.55)) {
        const hh = ty === 5 ? 2.4 + rnd() * 0.6 + (floors - 1) * 2.6 : ty === 4 ? 7 + rnd() * 5 : floors * 3.1 + 0.4;
        const w2 = (lotW - 0.25) / 2, d2 = dep / 2;
        const xs = new Float32Array(4), zs = new Float32Array(4);
        for (let i = 0; i < 4; i++) { const u = (i === 1 || i === 2 ? 1 : -1) * w2, v = (i >= 2 ? 1 : -1) * d2; xs[i] = qx + dx * u + lx * v; zs[i] = qz + dz * u + lz * v; }
        occ.poly(xs, zs);
        building({ ty, h: hh, xs, zs }, gb, gbS, P, () => zone, occ, false);
        if (zone === Z.lutyens) { for (let k = 0; k < 3; k++) P.trees.push([qx + lx * sd * (-d2 - 6) + dx * (k - 1) * 8, qz + lz * sd * (-d2 - 6) + dz * (k - 1) * 8, 1.1 + rnd() * 0.4, 2]); }
        if ((zone === Z.colony) && rnd() < 0.35) P.cars.push([ax + dx * tc + lx * sd * (hw - 1.2), az + dz * tc + lz * sd * (hw - 1.2), ry + (sd < 0 ? Math.PI : 0)]);
      }
      t += lotW + (zone === Z.lutyens ? 14 + rnd() * 10 : zone === Z.slum ? 0.2 : 0.3);
    }
  }
}
const _q = { t: 0, d: 0, px: 0, pz: 0, y: 0, s: -1, dist: 0 };
function roadHit(x, z, r) { let hit = false; forSegsNear(x, z, r, (s) => { projSeg(s, x, z, _q); if (_q.dist < NET.WHW[NET.SW[s]] + r * 0.9) { hit = true; return false; } }); return hit; }

// ------------------------------------------------------------------ petrol pump (IndianOil / HP / BPCL / Nayara / Shell)
const BRANDS = { 'indian oil': ['#f26f21', '#13247e', 'BharatOil'], 'hp': ['#0b4ea2', '#e31e24', 'HinduPetro'], 'hindustan': ['#0b4ea2', '#e31e24', 'HinduPetro'], 'bharat': ['#ffd200', '#1d4ea0', 'BHARAT FUELS'], 'bpcl': ['#ffd200', '#1d4ea0', 'BHARAT FUELS'], 'nayara': ['#5a2d82', '#f4a81d', 'Nayan Fuels'], 'essar': ['#5a2d82', '#f4a81d', 'Nayan Fuels'], 'shell': ['#ffd500', '#dd1d21', 'Shelby'], 'cng': ['#1a8a3a', '#ffffff', 'Dilli Gas CNG'], 'igl': ['#1a8a3a', '#ffffff', 'Dilli Gas CNG'] };
export function brandOf(name) { const n = (name || '').toLowerCase(); for (const k in BRANDS) if (n.includes(k)) return BRANDS[k]; return BRANDS['indian oil']; }
export function pumpFrame(p) {
  const s = nearestSegLocal(p[1], p[2]); let x = p[1], z = p[2], fx = 0, fz = 1, ox = 1, oz = 0;
  if (s >= 0) { projSeg(s, x, z, _q); const a = NET.SA[s], b = NET.SB[s]; const L = NET.SL[s]; fx = (NET.NX[b] - NET.NX[a]) / L; fz = (NET.NZ[b] - NET.NZ[a]) / L; const sd = _q.d >= 0 ? 1 : -1; ox = fz * sd; oz = -fx * sd; const hw = NET.WHW[NET.SW[s]]; x = _q.px + ox * (hw + 12); z = _q.pz + oz * (hw + 12); }
  return { x, z, fx, fz, ox, oz };
}
function petrolPump(p, gb, P, occ, cols) {
  let { x, z, fx, fz, ox, oz } = pumpFrame(p);
  const ry = Math.atan2(fx, fz); const at = (u, v) => [x + ox * u + fx * v, z + oz * u + fz * v];
  const [c1, c2, label] = brandOf(p[0] + ' ' + p[3]); const H = 5.6, g = gb('conc');
  g.col('#f4f4f0').box(x, H, z, 14, 0.9, 22, ry); g.col(c1).box(x, H + 0.05, z, 14.1, 0.55, 22.1, ry); g.col(c2).box(x, H + 0.6, z, 14.12, 0.25, 22.12, ry);
  for (const [u, v] of [[-4, -7], [-4, 7], [4, -7], [4, 7]]) { const [px, pz] = at(u, v); g.col('#e8e8e8').box(px, 0, pz, 0.5, H, 0.5, ry); cols.push(addCircle(px, pz, 0.35, H)); }
  for (const v of [-5, 0, 5]) for (const u of [-2.2, 2.2]) { const [px, pz] = at(u, v); g.col('#d8d8d8').box(px, 0, pz, 1.2, 0.25, 2.6, ry); g.col(c1).box(px, 0.25, pz, 0.6, 1.9, 0.9, ry); g.col('#ffffff').box(px, 1.4, pz, 0.62, 0.45, 0.92, ry); cols.push(addOBB(px, pz, 0.7, 1.0, ry, 2.2)); }
  gb('apave').col('#b8b4ac').flat([at(-9, -16), at(-9, 16), at(14, 16), at(14, -16)], 0.05, 4);
  const [bx, bz] = at(11, 0); g.col('#f0ece4').box(bx, 0, bz, 6, 3.4, 12, ry); g.col(c1).box(bx, 3.0, bz, 6.2, 0.5, 12.2, ry); cols.push(addOBB(bx, bz, 6, 12, ry, 3.4));
  const [px, pz] = at(-7.5, -13); g.col('#dddddd').box(px, 0, pz, 0.6, 7, 0.6, ry); g.col(c1).box(px, 7, pz, 0.4, 3.2, 2.6, ry); g.col(c2).box(px, 9.2, pz, 0.45, 0.6, 2.7, ry); cols.push(addCircle(px, pz, 0.5, 10));
  P.signs.push({ x: px - ox * 0.25, y: 8.6, z: pz - oz * 0.25, ry: Math.atan2(-ox, -oz), w: 2.5, h: 1.4, title: label, sub: 'PETROL · DIESEL · CNG', bg: c1, fg: '#ffffff' });
  P.signs.push({ x: px + ox * 0.25, y: 8.6, z: pz + oz * 0.25, ry: Math.atan2(ox, oz), w: 2.5, h: 1.4, title: label, sub: 'PETROL · DIESEL · CNG', bg: c1, fg: '#ffffff' });
  occ.disc(x, z, 17);
}
function nearestSegLocal(x, z) { let best = -1, bd = 1e9; forSegsNear(x, z, 60, (s) => { const w = NET.SW[s]; if (NET.WC[w] > 6 || NET.NE[NET.SA[s]] > 0.3) return; projSeg(s, x, z, _q); const d = _q.dist - NET.WHW[w]; if (d < bd) { bd = d; best = s; } }); return best; }

// ------------------------------------------------------------------ POI features
const CAT = {
  hospital: ['#ffffff', '#d4202a', '+ '], police: ['#1f3c88', '#ffffff', 'DELHI POLICE · '], fire: ['#c8102e', '#ffffff', 'FIRE STATION · '], school: ['#1e6b3a', '#ffffff', ''], college: ['#6a1b2a', '#ffffff', ''],
  mall: ['#111111', '#ffd200', ''], cinema: ['#1a1a1a', '#ff3d3d', '🎬 '], hotel: ['#2a2018', '#e8c27a', ''], railway: ['#ffd400', '#111111', ''], bus: ['#1a6e3a', '#ffffff', 'DTC · '], metro: ['#1f4fa0', '#ffffff', 'Ⓜ '], temple: ['#f28c28', '#ffffff', ''], garage: ['#222', '#ffb02e', ''], food: ['#b8202a', '#ffffff', ''], market: ['#7a2a8a', '#ffffff', ''], bank: ['#0b4a8a', '#ffffff', ''],
};
function poiFeatures(T, X0, Z0, ts, gb, P, occ, rnd) {
  let n = 0;
  for (const cat in META.pois) {
    const sty = CAT[cat]; if (!sty) continue;
    for (const p of META.pois[cat]) {
      if (p[1] < X0 || p[1] >= X0 + ts || p[2] < Z0 || p[2] >= Z0 + ts) continue;
      const name = p[0] || p[3]; if (!name && cat !== 'metro' && cat !== 'bus') continue;
      if (cat === 'fuel') continue;
      const s = nearestSegLocal(p[1], p[2]); if (s < 0) continue; projSeg(s, p[1], p[2], _q);
      const a = NET.SA[s], b = NET.SB[s]; const L = NET.SL[s]; const dx = (NET.NX[b] - NET.NX[a]) / L, dz = (NET.NZ[b] - NET.NZ[a]) / L; const sd = _q.d >= 0 ? 1 : -1; const hw = NET.WHW[NET.SW[s]];
      const lx = dz * sd, lz = -dx * sd; const dist = Math.min(_q.dist, hw + 9);
      const x = _q.px + lx * Math.max(hw + 3.6, dist - 1), z = _q.pz + lz * Math.max(hw + 3.6, dist - 1); const ry = Math.atan2(-lx, -lz);
      if (cat === 'food' || cat === 'market') { if (n > 70) continue; P.stalls.push([_q.px + lx * (hw + 1.4), _q.pz + lz * (hw + 1.4), ry, cat === 'food' ? 1 : 0, rnd()]); if (cat === 'market') for (let k = 1; k < 6; k++) P.stalls.push([_q.px + lx * (hw + 1.4) + dx * k * 3.4, _q.pz + lz * (hw + 1.4) + dz * k * 3.4, ry, k % 3, rnd()]); }
      if (cat === 'bus') P.shelters.push([_q.px + lx * (hw + 2), _q.pz + lz * (hw + 2), ry]);
      if (cat === 'metro') metroStation(p, gb, P, occ);
      const title = (sty[2] + (name || (cat === 'metro' ? 'METRO' : 'BUS STAND'))).toUpperCase().slice(0, 34);
      const big = cat === 'mall' || cat === 'railway' || cat === 'hospital' || cat === 'cinema' || cat === 'metro';
      const sub = { hospital: '24×7 EMERGENCY · आपातकालीन', police: 'दिल्ली पुलिस · 112', fire: 'अग्निशमन · 101', railway: 'भारतीय रेल', metro: 'दिल्ली मेट्रो · DMRC', bus: 'बस अड्डा', school: 'विद्यालय', college: 'महाविद्यालय', mall: 'SHOP · EAT · MOVIES', cinema: 'NOW SHOWING', temple: 'मंदिर', hotel: '★★★★', food: 'शुद्ध शाकाहारी', bank: 'ATM', garage: 'REPAIR · SERVICE', market: 'बाज़ार' }[cat] || '';
      P.signs.push({ x, y: big ? 5.2 : 3.4, z, ry, w: big ? 7 : 4.2, h: big ? 1.7 : 1.05, title, sub, bg: sty[0], fg: sty[1], post: true });
      if (++n > 90) return;
    }
  }
}
function metroStation(p, gb, P, occ) {
  // nearest metro polyline point
  let best = null, bd = 1e9;
  for (const r of NET.rails) { if (r.kind !== 1 || p[1] < r.bb[0] - 200 || p[1] > r.bb[2] + 200 || p[2] < r.bb[1] - 200 || p[2] > r.bb[3] + 200) continue; for (let i = 1; i < r.n; i++) { const ax = r.pts[i * 3 - 3], az = r.pts[i * 3 - 1], bx = r.pts[i * 3], bz = r.pts[i * 3 + 2]; const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1; let t = ((p[1] - ax) * ex + (p[2] - az) * ez) / l2; t = Math.max(0, Math.min(1, t)); const qx = ax + ex * t, qz = az + ez * t, d = Math.hypot(qx - p[1], qz - p[2]); if (d < bd) { bd = d; best = { x: qx, z: qz, y: r.pts[i * 3 - 2] + (r.pts[i * 3 + 1] - r.pts[i * 3 - 2]) * t, ry: Math.atan2(ex, ez), tunnel: r.tunnel }; } } }
  const g = gb('conc');
  if (best && bd < 120 && best.y > 5 && !best.tunnel) { // elevated station box straddling the viaduct
    const { x, z, y, ry } = best; const cs = Math.cos(ry), sn = Math.sin(ry);
    g.col('#e4e0d8').box(x, y - 7.2, z, 24, 5.4, 140, ry); g.col('#bfc6cc').box(x, y + 4.4, z, 26, 0.8, 150, ry); g.col('#9aa4ac').box(x, y + 5.2, z, 20, 1.6, 150, ry);
    g.col('#d6d2ca').box(x + 11.6 * cs, y, z - 11.6 * sn, 1.2, 4.4, 140, ry); g.col('#d6d2ca').box(x - 11.6 * cs, y, z + 11.6 * sn, 1.2, 4.4, 140, ry);
    g.col('#e8e4dc').box(x + 4.2 * cs, y, z - 4.2 * sn, 3.4, 1.1, 140, ry); g.col('#e8e4dc').box(x - 4.2 * cs, y, z + 4.2 * sn, 3.4, 1.1, 140, ry); // platforms
    for (const v of [-55, -20, 20, 55]) { const px = x + v * sn, pz = z + v * cs; for (const u of [-8, 8]) { g.col('#d0cac0').cyl(px + u * cs, 0, pz - u * sn, 0.9, 1.0, y - 7.2, 10, false); addCircle(px + u * cs, pz - u * sn, 1.0, y - 7); } }
    for (const sd of [-1, 1]) { const sx = x + sd * 18 * cs, sz = z - sd * 18 * sn; g.col('#cfc9bf').box(sx, 0, sz, 4, y - 7.2, 10, ry); addOBB(sx, sz, 4, 10, ry, y - 7); }
    P.signs.push({ x: x + 13.2 * cs, y: y - 3.3, z: z - 13.2 * sn, ry: ry + Math.PI / 2, w: 9, h: 1.6, title: 'Ⓜ ' + (p[0] || 'METRO').toUpperCase(), sub: 'दिल्ली मेट्रो', bg: '#1f4fa0', fg: '#ffffff' });
    P.signs.push({ x: x - 13.2 * cs, y: y - 3.3, z: z + 13.2 * sn, ry: ry - Math.PI / 2, w: 9, h: 1.6, title: 'Ⓜ ' + (p[0] || 'METRO').toUpperCase(), sub: 'दिल्ली मेट्रो', bg: '#1f4fa0', fg: '#ffffff' });
    occ.disc(x, z, 20);
  } else { // underground entrance kiosk
    const x = p[1], z = p[2]; g.col('#d8d4cc').box(x, 0, z, 6, 3.4, 9, best ? best.ry : 0); g.col('#1f4fa0').box(x, 3.4, z, 6.6, 0.4, 9.6, best ? best.ry : 0); addOBB(x, z, 6, 9, best ? best.ry : 0, 3.4);
  }
}
