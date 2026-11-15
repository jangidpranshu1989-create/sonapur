import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RAMP, OUTLINE, hullOf, colorize, norm, rng, pick, clamp, canvasTex, toon } from './toon.js';
import { G } from './state.js';
import { M, buildMaterials, worldUV, walls, FAC, crownGeo, palmCrownGeo, mergeSimple } from './mats.js';
import { REGION, DECKS, deckY, deckAt, regionBlock, regionArea } from './world.js';
import { buildRegion, drawRegionMap, graphRoute } from './region.js';

// ------------------------------------------------------------------ LAYOUT
export const N = 16, STEP = 120, R0 = -900, HRW = 10;
export const rp = (i) => R0 + i * STEP;
export const FLY = { z: -60, hw: 8.5, h: 10, deck: 780, end: 900, road: 7 };
export const BRIDGE = { z: 300, hw: 8, x0: -940, x1: -1236, road: 10 };
export const ISLAND = { x: -1400, z: 300, r: 170 };
export const COAST = -940;
export const WATER_Y = -1.3;
export const METRO = { x: 300, y: 15, road: 10 };
export const BOUNDS = { x0: -1580, x1: 3880, z0: -995, z1: 2380 };
export const MAPI = { x0: -1600, z0: -1050, w: 5560, h: 3500, s: 0.5 };

export function district(bi, bj) {
  if (bi === 0) return bj >= 10 ? 'seaface' : bj <= 3 ? 'suburb' : 'docks';
  if ((bi === 6 || bi === 7) && bj === 4) return 'park';
  if (bj <= 3) return 'suburb';
  if (bi >= 5 && bi <= 9 && bj >= 5 && bj <= 9) return 'downtown';
  if (bi >= 8 && bj >= 10) return 'bazaar';
  if (bi >= 12 && bj <= 9) return 'industrial';
  return 'mid';
}
export const DISTRICT_NAME = {
  suburb: 'Hill View', park: 'Central Maidan', downtown: 'Sonapur Central', bazaar: 'Purana Bazaar', industrial: 'Kaala Ghoda Industrial',
  mid: 'Lal Bagh', docks: 'Bandar Docks', seaface: 'Sea Face', island: 'Daggun Island', bridge: 'Sonapur Sea Link', sea: 'Arabian Sea', belt: 'Green Belt',
};
export function areaAt(x, z) {
  if (x > 1000) { const a = regionArea(x, z); if (a) { DISTRICT_NAME[a.id] = a.name; return a.id; } }
  if (onBridge(x, z)) return 'bridge';
  if (onIsland(x, z)) return 'island';
  if (x < COAST) return 'sea';
  const bi = Math.floor((x - R0) / STEP), bj = Math.floor((z - R0) / STEP);
  if (bi < 0 || bj < 0 || bi > 14 || bj > 14) return 'belt';
  return district(bi, bj);
}

// Points of interest
export const POI = {
  station: { x: 0, z: 72.5, name: 'Central Station', color: '#ffffff' },
  home: { x: -120, z: -552.5, name: 'Rathore Niwas (Ghar)', color: '#2de2c8' },
  garage: { x: 240, z: 432.5, name: 'Kabir Motors', color: '#ffb02e' },
  stall: { x: 480, z: 555, name: "Maa ka Tiffin Stall", color: '#ffb02e' },
  gunshop: { x: 360, z: 312.5, name: 'Shastra Bhandar', color: '#c9ff5c' },
  hospital: { x: -360, z: 72.5, name: 'Jeevan Hospital', color: '#ff6b9a' },
  police: { x: 120, z: -167.5, name: 'Sonapur Police HQ', color: '#7ad1ff' },
  times: { x: -240, z: -167.5, name: 'Sonapur Times', color: '#ffb02e' },
  college: { x: -360, z: -287.5, name: 'St. Xavier College', color: '#ffb02e' },
  docks: { x: -840, z: -240, name: 'Bandar Docks — Pier 7', color: '#ffb02e' },
  seaface: { x: -880, z: 600, name: 'Sea Face Promenade', color: '#ffb02e' },
  warehouse: { x: 672.5, z: -240, name: 'Daggun Warehouse', color: '#ff3d7f' },
  islandGate: { x: -1215, z: 300, name: 'Daggun Island Gate', color: '#ff3d7f' },
  mansion: { x: -1420, z: 300, name: 'Daggun Mahal', color: '#ff3d7f' },
};
export const FOOD = [
  { x: 24, z: 72.5, name: 'Vada Pav Wala' }, { x: 300, z: 432.5, name: 'Chai Tapri' }, { x: -96, z: -552.5, name: 'Pani Puri Bhaiya' },
  { x: -720, z: -287.5, name: 'Bandar Dhaba' }, { x: -264, z: -72.5, name: 'Vada Pav Wala' }, { x: 480, z: -287.5, name: 'Chai Tapri' },
  { x: -840, z: 552.5, name: 'Bhutta Wala' }, { x: 600, z: 72.5, name: 'Misal Corner' },
];

// ------------------------------------------------------------------ COLLISION
const CELL = 40;
const grid = new Map();
const key = (cx, cz) => cx * 100003 + cz;
let stamp = 1;
export const colliders = [];
export function addBox(x0, x1, z0, z1, h, y0 = -10) {
  const b = { x0, x1, z0, z1, h, y0, s: 0 };
  colliders.push(b);
  for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++)
    for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
      const k = key(cx, cz); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b);
    }
  return b;
}
export function addCircle(x, z, r, h, y0 = -10) {
  const b = { c: true, x, z, r, h, y0, s: 0 };
  colliders.push(b);
  for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++)
    for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) {
      const k = key(cx, cz); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b);
    }
  return b;
}
const hitOut = { nx: 0, nz: 0, depth: 0, hit: false };
// resolves circle (pos.x,pos.z,r) at height y against static world, mutates pos
export function collideWorld(pos, r, y, height = 1.7) {
  stamp++; hitOut.hit = false; hitOut.depth = 0;
  const cx0 = Math.floor((pos.x - r) / CELL), cx1 = Math.floor((pos.x + r) / CELL);
  const cz0 = Math.floor((pos.z - r) / CELL), cz1 = Math.floor((pos.z + r) / CELL);
  for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
    const list = grid.get(key(cx, cz)); if (!list) continue;
    for (let i = 0; i < list.length; i++) {
      const b = list[i]; if (b.s === stamp) continue; b.s = stamp;
      if (y > b.h - 0.3 || y + height < b.y0) continue;
      if (b.c) {
        const dx = pos.x - b.x, dz = pos.z - b.z, rr = r + b.r, d2 = dx * dx + dz * dz;
        if (d2 < rr * rr) { const d = Math.sqrt(d2) || 1e-4, p = rr - d; pos.x += dx / d * p; pos.z += dz / d * p; hitOut.hit = true; hitOut.nx = dx / d; hitOut.nz = dz / d; hitOut.depth = Math.max(hitOut.depth, p); }
      } else {
        const nx = clamp(pos.x, b.x0, b.x1), nz = clamp(pos.z, b.z0, b.z1);
        let dx = pos.x - nx, dz = pos.z - nz; const d2 = dx * dx + dz * dz;
        if (d2 === 0) { // inside
          const l = pos.x - b.x0, rr2 = b.x1 - pos.x, t = pos.z - b.z0, bt = b.z1 - pos.z; const m = Math.min(l, rr2, t, bt);
          if (m === l) { pos.x = b.x0 - r; hitOut.nx = -1; hitOut.nz = 0; } else if (m === rr2) { pos.x = b.x1 + r; hitOut.nx = 1; hitOut.nz = 0; }
          else if (m === t) { pos.z = b.z0 - r; hitOut.nx = 0; hitOut.nz = -1; } else { pos.z = b.z1 + r; hitOut.nx = 0; hitOut.nz = 1; }
          hitOut.hit = true; hitOut.depth = Math.max(hitOut.depth, m + r);
        } else if (d2 < r * r) {
          const d = Math.sqrt(d2), p = r - d; dx /= d; dz /= d; pos.x += dx * p; pos.z += dz * p;
          hitOut.hit = true; hitOut.nx = dx; hitOut.nz = dz; hitOut.depth = Math.max(hitOut.depth, p);
        }
      }
    }
  }
  return hitOut;
}
// point blocked? (for raycasts)
export function solidAt(x, y, z) {
  const list = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (!list) return false;
  for (let i = 0; i < list.length; i++) {
    const b = list[i]; if (y > b.h || y < b.y0) continue;
    if (b.c) { const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz < b.r * b.r) return true; }
    else if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true;
  }
  return false;
}
// march a ray; returns distance to first solid or maxD
export function rayWorld(ox, oy, oz, dx, dy, dz, maxD, step = 1.0) {
  for (let t = step; t < maxD; t += step) {
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
    if (y < groundAt(x, z, y) - 0.05 && y < 0.5) return t;
    if (solidAt(x, y, z)) return t;
  }
  return maxD;
}

// ------------------------------------------------------------------ SURFACES
export function onBridge(x, z) { return x < COAST + 2 && x > BRIDGE.x1 - 2 && Math.abs(z - BRIDGE.z) < BRIDGE.hw + 0.6; }
export function onIsland(x, z) { const dx = x - ISLAND.x, dz = z - ISLAND.z; return dx * dx + dz * dz < ISLAND.r * ISLAND.r; }
export function isLand(x, z) {
  if (x >= COAST && x <= 1000 && z >= -1000 && z <= 1000) return true;
  if (x >= REGION.x0 - 1 && x <= REGION.x1 && z >= REGION.z0 && z <= REGION.z1) return true;
  return onBridge(x, z) || onIsland(x, z);
}
export function flyDeckY(x) { const ax = Math.abs(x); if (ax > FLY.end) return -1; return ax <= FLY.deck ? FLY.h : FLY.h * (FLY.end - ax) / (FLY.end - FLY.deck); }
export const surf = { fly: false };
export function groundAt(x, z, curY = 0) {
  surf.fly = false;
  const dk = deckAt(x, z, curY); if (dk > 0) { surf.fly = true; return dk; }
  if (!isLand(x, z)) return -50;
  if (x > 1000) { const b = regionBlock(x, z); return b && !b.road ? 0.15 : 0; }
  const lx = ((x - R0) % STEP + STEP) % STEP, lz = ((z - R0) % STEP + STEP) % STEP;
  if (x > R0 && x < -R0 && z > R0 && z < -R0 && lx > HRW && lx < STEP - HRW && lz > HRW && lz < STEP - HRW) return 0.15;
  return 0;
}
// keep elevated entities inside railings (flyover + bridge). returns true if clamped
export function railClamp(p, y) {
  if (y > 1.2) for (const d of DECKS) {
    const dy = deckY(d, p.x);
    if (dy > 1.2 && Math.abs(p.z - d.z) < d.hw + 1.5 && y > dy - 2.6) {
      const lim = d.hw - 0.9; const dz = p.z - d.z;
      if (Math.abs(dz) > lim) { p.z = d.z + Math.sign(dz) * lim; return true; }
    }
  }
  if (p.x < COAST && p.x > BRIDGE.x1 + 4 && Math.abs(p.z - BRIDGE.z) < BRIDGE.hw + 3 && y > -0.6) {
    const lim = BRIDGE.hw - 0.9; const dz = p.z - BRIDGE.z;
    if (Math.abs(dz) > lim) { p.z = BRIDGE.z + Math.sign(dz) * lim; return true; }
  }
  return false;
}

// ------------------------------------------------------------------ ROAD GRAPH
export const nodeX = (i) => rp(i);
export function nearestNode(x, z) { return [clamp(Math.round((x - R0) / STEP), 0, N - 1), clamp(Math.round((z - R0) / STEP), 0, N - 1)]; }
// grid A*; returns list of [i,j]
export function roadPath(a, b) {
  const idx = (i, j) => i * N + j;
  const open = [a], came = new Map(), gS = new Map([[idx(...a), 0]]);
  const h = (n) => Math.abs(n[0] - b[0]) + Math.abs(n[1] - b[1]);
  const closed = new Set();
  let guard = 0;
  while (open.length && guard++ < 2000) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (gS.get(idx(...open[k])) + h(open[k]) < gS.get(idx(...open[bi])) + h(open[bi])) bi = k;
    const cur = open.splice(bi, 1)[0]; const ci = idx(...cur);
    if (cur[0] === b[0] && cur[1] === b[1]) { const out = [cur]; let k = ci; while (came.has(k)) { k = came.get(k); out.unshift([Math.floor(k / N), k % N]); } return out; }
    closed.add(ci);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [cur[0] + dx, cur[1] + dz]; if (n[0] < 0 || n[1] < 0 || n[0] >= N || n[1] >= N) continue;
      const ni = idx(...n); if (closed.has(ni)) continue;
      const g = gS.get(ci) + 1;
      if (!gS.has(ni) || g < gS.get(ni)) { gS.set(ni, g); came.set(ni, ci); if (!open.some(o => o[0] === n[0] && o[1] === n[1])) open.push(n); }
    }
  }
  return [a, b];
}
// GPS polyline (world points) from (x,z) to target
export function gpsRoute(x, z, tx, tz) {
  if (x > 960 || tx > 960) { const g = graphRoute(x, z, tx, tz); if (g) return g; }
  const pts = [];
  let target = [tx, tz];
  const toIsland = tx < COAST - 5;
  if (toIsland) target = [rp(0), BRIDGE.z];
  if (x < COAST - 5) { pts.push([x, z]); pts.push([BRIDGE.x1 + 10, BRIDGE.z]); pts.push([COAST, BRIDGE.z]); x = rp(0); z = BRIDGE.z; }
  const a = nearestNode(x, z), b = nearestNode(target[0], target[1]);
  pts.push([x, z]);
  for (const n of roadPath(a, b)) pts.push([rp(n[0]), rp(n[1])]);
  if (toIsland) { pts.push([COAST, BRIDGE.z]); pts.push([BRIDGE.x1, BRIDGE.z]); }
  pts.push([tx, tz]);
  return pts;
}

// ------------------------------------------------------------------ BUILD
const PAL = {
  mid: ['#e9dcc4', '#d9c9a8', '#e6c6a6', '#cfd6c4', '#efe2bf', '#d6cbd6', '#e8cfc6', '#c9d6d4', '#f2ede2', '#b9c7d6'],
  bazaar: ['#e8b48c', '#efd48c', '#a9d1c4', '#e6b4c4', '#b9c9e6', '#f1e3b4', '#c9dca4', '#d9bfe6', '#efc0ae'],
  downtown: ['#ffffff', '#f2f4f8', '#e6eaf0', '#f8f4ec', '#eef2f6'],
  suburb: ['#f4ead6', '#efd9c4', '#dce8de', '#e6e2ea', '#ffffff', '#f2e2e6'],
  roof: ['#8a3f2e', '#6a3a32', '#5a4a44', '#7a4a32', '#4a4a4a'],
  industrial: ['#b8b2a6', '#a6aaa8', '#bfb294', '#aaa6b0'],
  container: ['#9c3328', '#2f5c9c', '#2a7a6a', '#b8682a', '#4a7a3a', '#8c2f5a', '#b89a2e', '#6a6e74'],
  awning: ['#a8323c', '#2a6e8c', '#c08a2a', '#3a5aa8', '#b8582a', '#2e7a4a'],
};
const GROUND = { suburb: '#c8d0b8', park: '#d0dcc0', downtown: '#e8e4dc', bazaar: '#d8c8b0', industrial: '#a8a49c', mid: '#ddd6ca', docks: '#a8acb0', seaface: '#e6d8b8' };
const GSURF = { suburb: 'grass', park: 'grass', downtown: 'pave', bazaar: 'pave', industrial: 'dock', mid: 'pave', docks: 'dock', seaface: 'pave' };
function windowTextures() {
  const S = 256, cells = 8, cs = S / cells;
  const r = rng(77);
  const map = canvasTex(S, S, (c) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, S, S);
    for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) {
      const x = i * cs, y = j * cs;
      c.fillStyle = '#e9e6f2'; c.fillRect(x, y + cs - 3, cs, 3); // floor line
      c.fillStyle = '#56648a'; c.fillRect(x + 7, y + 7, cs - 14, cs - 13);
      c.fillStyle = '#8fa2c9'; c.fillRect(x + 7, y + 7, (cs - 14) * 0.35, cs - 13);
    }
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 6, 6);
  });
  const em = canvasTex(S, S, (c) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, S, S);
    for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) {
      if (r() < 0.36) { c.fillStyle = r() < 0.75 ? '#ffcf7a' : '#bfe6ff'; c.fillRect(i * cs + 7, j * cs + 7, cs - 14, cs - 13); }
    }
    c.fillStyle = '#000'; c.fillRect(0, 0, 6, 6);
  });
  for (const t of [map, em]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return { map, em };
}
export const MAT = {};

function uvWindows(g, w, h, d, r, on = true) {
  const uv = g.attributes.uv; const ou = Math.floor(r() * 8) / 8;
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k; let u = uv.getX(i), v = uv.getY(i);
    if (!on || f === 2 || f === 3) { u = 0.006; v = 0.006; }
    else { const span = (f < 2 ? d : w); u = ou + u * span / 32; v = v * h / 32; }
    uv.setXY(i, u, v);
  }
}
function flatUV(g) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.006, 0.006); return g; }

class Chunks {
  constructor() { this.m = new Map(); }
  get(x, z) { const k = Math.floor((x + 1600) / 360) + ',' + Math.floor((z + 1000) / 360); if (!this.m.has(k)) this.m.set(k, {}); return this.m.get(k); }
  add(key, x, z, g) { const c = this.get(x, z); (c[key] || (c[key] = [])).push(g); }
}

export function buildCity(scene, progress = () => { }) {
  const r = rng(20261115);
  buildMaterials(G.renderer ? G.renderer.capabilities.getMaxAnisotropy() : 8);
  MAT.build = M.paint; MAT.lamp = M.lamp;
  const CH = new Chunks();
  let curDist = 'mid';
  const tint = (hex, k) => { const c = new THREE.Color(hex); return '#' + new THREE.Color('#ffffff').lerp(c, k).getHexString(); };

  // solid helpers ------------------------------------------------
  const solid = (geo, color, x, z, _h, key = 'paint', T = 3) => { worldUV(norm(geo), T); CH.add(key, x, z, colorize(norm(geo), color)); };
  const pickFac = (h, w, d, opts) => {
    if (opts.fac) return opts.fac;
    if (opts.windows === false) return curDist === 'industrial' || curDist === 'docks' ? 'brick' : 'plaster';
    if (curDist === 'downtown') return h > 70 ? pick(r, ['f_glass', 'f_office', 'f_glass']) : pick(r, ['f_modern', 'f_block', 'f_office', 'f_brick']);
    if (curDist === 'industrial') return pick(r, ['brick', 'f_brick']);
    return h > 30 ? pick(r, ['f_block', 'f_brick']) : pick(r, ['res0', 'res1']);
  };
  const building = (x, z, w, d, h, color, opts = {}) => {
    const y0 = opts.y0 || 0;
    const fac = pickFac(h, w, d, opts);
    const photo = fac.startsWith('f_');
    const col = photo ? tint(color, 0.18) : fac.startsWith('res') || fac === 'plaster' ? tint(color, 0.9) : tint(color, 0.35);
    const uo = Math.floor(r() * 4) * 3;
    if (fac === 'brick' || fac === 'plaster') {
      const g = walls(x, z, w, d, h, y0, 3, 3, uo, y0); CH.add(fac, x, z, colorize(g, col));
    } else if ((curDist === 'bazaar' || opts.shop) && !photo && y0 === 0 && h >= 6) {
      CH.add('shop', x, z, colorize(walls(x, z, w, d, 4.6, 0, FAC.shop[0], FAC.shop[1], uo, 1.4), '#ffffff'));
      CH.add(fac, x, z, colorize(walls(x, z, w, d, h - 4.6, 4.6, FAC[fac][0], FAC[fac][1], uo, 0), col));
    } else {
      const [tw, th] = FAC[fac]; CH.add(fac, x, z, colorize(walls(x, z, w, d, h, y0, tw, th, uo, y0 === 0 ? 0 : 0), col));
    }
    // roof slab
    const rg = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y0 + h, z); worldUV(rg, 6); CH.add('roof', x, z, colorize(norm(rg), tint('#8a8680', 0.9)));
    if (!opts.noCollide) addBox(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y0 + h, y0 - 0.5);
    if (opts.cornice !== false) {
      const cc = photo ? '#9a9a9e' : tint(color, 0.6);
      const pw = 0.25; // parapet walls
      solid(B3(w + 0.4, 1.0, pw, x, y0 + h + 0.3, z - d / 2), cc, x, z);
      solid(B3(w + 0.4, 1.0, pw, x, y0 + h + 0.3, z + d / 2), cc, x, z);
      solid(B3(pw, 1.0, d, x - w / 2, y0 + h + 0.3, z), cc, x, z);
      solid(B3(pw, 1.0, d, x + w / 2, y0 + h + 0.3, z), cc, x, z);
      if (!photo && h > 6) for (let fy = 3; fy < h - 1; fy += 3) solid(B3(w + 0.3, 0.14, d + 0.3, x, y0 + fy, z), tint(color, 0.7), x, z); // floor bands
    }
  };
  const groundBox = (x, z, w, d, y, t, color, key) => { const g = new THREE.BoxGeometry(w, t, d).translate(x, y - t / 2, z); worldUV(norm(g), key === 'pave' ? 2.4 : 4); CH.add(key || 'pave', x, z, colorize(norm(g), color)); };
  const mark = (x, z, w, d, color, y = 0.03) => { const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z); worldUV(norm(g), 2); const c = color === '#ffd25a' ? '#c9a440' : color === '#f4f1ff' || color === '#ece7f5' ? '#d6d4cc' : color; CH.add('marks', x, z, colorize(norm(g), c)); };
  const rooftop = (x, z, w, d, h) => { // water tanks, AC units, dish — Indian rooftops
    if (w < 6 || d < 6) return;
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const px = x + (r() - 0.5) * (w - 4), pz = z + (r() - 0.5) * (d - 4);
      if (r() < 0.6) { solid(new THREE.CylinderGeometry(0.9, 0.9, 1.5, 12).translate(px, h + 0.75 + 0.6, pz), '#2a2a2c', px, pz); solid(B3(1.4, 0.6, 1.4, px, h + 0.3, pz), '#8a8680', px, pz); }
      else solid(B3(1.6, 0.9, 1.1, px, h + 0.45, pz), '#d0d0cc', px, pz);
    }
    if (r() < 0.3) solid(B3(0.08, 4, 0.08, x + w * 0.3, h + 2, z - d * 0.3), '#555', x, z);
    if (r() < 0.25) { const px = x - w * 0.3, pz = z + d * 0.25; solid(new THREE.CylinderGeometry(0.02, 0.5, 0.25, 10).rotateX(-0.9).translate(px, h + 1.2, pz), '#e6e6e6', px, pz); }
  };

  // ---------------- land + water base
  const landTop = new THREE.Mesh(worldUV(new THREE.BoxGeometry(1940, 8, 2000).translate((COAST + 1000) / 2, -4, 0), 7), M.road);
  landTop.receiveShadow = true; scene.add(landTop);
  const quay = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.4, 2000).translate(COAST + 0.6, -0.2, 0), M.paint); worldUV(quay.geometry, 3); quay.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(quay.geometry.attributes.position.count * 3).fill(0.7), 3)); scene.add(quay);

  // belt beyond ring road
  for (const [x, z, w, d] of [[0, 950, 1880, 100], [0, -950, 1880, 100], [950, -411, 100, 978], [950, 491, 100, 818]]) groundBox(x, z, w, d, 0.1, 0.1, '#c8d0b8', 'grass');
  groundBox(-920, 950, 40, 100, 0.1, 0.1, '#c8d0b8', 'grass'); groundBox(-920, -950, 40, 100, 0.1, 0.1, '#c8d0b8', 'grass');
  addBox(-1010, 1010, 995, 1010, 30); addBox(-1010, 1010, -1010, -995, 30);

  progress(0.12, 'Blocks bana rahe hain…');
  // ---------------- blocks
  const special = new Set(['6,2', '9,11', '10,10', '4,8', '8,6', '7,8', '5,6', '4,5', '13,5', '11,12']);
  const trees = [], palms = [], lamps = [];
  for (let bi = 0; bi < 15; bi++) for (let bj = 0; bj < 15; bj++) {
    const dist = district(bi, bj); curDist = dist;
    const x0 = rp(bi) + HRW, x1 = rp(bi + 1) - HRW, z0 = rp(bj) + HRW, z1 = rp(bj + 1) - HRW;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0;
    groundBox(cx, cz, W, W, 0.15, 0.3, '#c4b8a8', 'pave'); // sidewalk slab
    groundBox(cx, cz, W - 10, W - 10, 0.17, 0.05, GROUND[dist], GSURF[dist]);
    // kerb stones
    for (const [kx, kz, kw, kd] of [[cx, z0 + 0.2, W, 0.4], [cx, z1 - 0.2, W, 0.4], [x0 + 0.2, cz, 0.4, W], [x1 - 0.2, cz, 0.4, W]]) solid(B3(kw, 0.32, kd, kx, 0.16, kz), '#b8b4ac', kx, kz);
    // curb line
    if (special.has(bi + ',' + bj)) { genSpecial(bi, bj, x0, x1, z0, z1); continue; }
    const ix0 = x0 + 5, ix1 = x1 - 5, iz0 = z0 + 5, iz1 = z1 - 5; const IW = ix1 - ix0;
    if (dist === 'downtown') {
      const n = r() < 0.5 ? 2 : 3; const cell = IW / n;
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
        if (r() < 0.12) { // plaza
          const px = ix0 + cell * (a + 0.5), pz = iz0 + cell * (b + 0.5); trees.push([px - 6, pz, 1.1], [px + 6, pz, 1.1]);
          solid(new THREE.CylinderGeometry(3, 3.4, 0.8, 12).translate(px, 0.5, pz), '#9fe3ff', px, pz, 0.06);
          continue;
        }
        const w = cell - 4 - r() * 6, d = cell - 4 - r() * 6, h = 40 + r() * (n === 2 ? 120 : 80);
        const px = ix0 + cell * (a + 0.5), pz = iz0 + cell * (b + 0.5); const col = pick(r, PAL.downtown);
        building(px, pz, w + 4, d + 4, 8, '#e8e2d6', { cornice: false });
        building(px, pz, w, d, h, col, { y0: 0 });
        if (r() < 0.55) { const h2 = h * (0.15 + r() * 0.25); building(px, pz, w * 0.62, d * 0.62, h2, shade(col, 0.08), { y0: h, cornice: true }); if (r() < 0.4) solid(B3(0.3, 10, 0.3, px, h + h2 + 5, pz), '#ff3d7f', px, pz, 0); }
        else rooftop(px, pz, w, d, h);
      }
    } else if (dist === 'mid' || dist === 'bazaar') {
      const n = dist === 'bazaar' ? 4 : 3; const cell = IW / n;
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
        if (a > 0 && a < n - 1 && b > 0 && b < n - 1) { if (r() < 0.6) trees.push([ix0 + cell * (a + 0.5), iz0 + cell * (b + 0.5), 1]); continue; } // inner courtyard
        const px = ix0 + cell * (a + 0.5), pz = iz0 + cell * (b + 0.5);
        const w = cell - 1.5 - r() * 3, d = cell - 1.5 - r() * 3;
        const h = dist === 'bazaar' ? 8 + Math.floor(r() * 3) * 4 : 12 + Math.floor(r() * 7) * 4;
        const col = pick(r, PAL[dist]);
        building(px, pz, w, d, h, col);
        rooftop(px, pz, w, d, h);
        if (dist === 'bazaar') { // awnings facing nearest street
          const ac = pick(r, PAL.awning);
          if (b === 0) solid(B3(w * 0.9, 0.15, 2.2, px, 3.4, pz - d / 2 - 1.0).rotateX(0), ac, px, pz, 0.05);
          if (b === n - 1) solid(B3(w * 0.9, 0.15, 2.2, px, 3.4, pz + d / 2 + 1.0), ac, px, pz, 0.05);
          if (a === 0) solid(B3(2.2, 0.15, d * 0.9, px - w / 2 - 1.0, 3.4, pz), ac, px, pz, 0.05);
          if (a === n - 1) solid(B3(2.2, 0.15, d * 0.9, px + w / 2 + 1.0, 3.4, pz), ac, px, pz, 0.05);
          if (r() < 0.5) solid(B3(w * 0.6, 1.2, 0.2, px, h - 1.5, pz - d / 2 - 0.15), pick(r, PAL.awning), px, pz, 0.04);
        }
      }
    } else if (dist === 'suburb') {
      const n = 3, cell = IW / n;
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
        const px = ix0 + cell * (a + 0.5), pz = iz0 + cell * (b + 0.5);
        if (a === 1 && b === 1) { for (let t = 0; t < 4; t++) trees.push([px + (r() - 0.5) * 20, pz + (r() - 0.5) * 20, 1 + r() * 0.4]); continue; }
        const w = 10 + r() * 5, d = 9 + r() * 4, h = 3.6 * (1 + Math.floor(r() * 2));
        const col = pick(r, PAL.suburb);
        building(px, pz, w, d, h, col, { cornice: false });
        const roof = new THREE.CylinderGeometry(0.01, Math.max(w, d) * 0.62, 3.2, 4, 1).rotateY(Math.PI / 4).scale(w / Math.max(w, d), 1, d / Math.max(w, d)).translate(px, h + 1.6, pz);
        solid(roof, pick(r, PAL.roof), px, pz, 0.1);
        // compound wall
        const cw = cell - 2;
        solid(B3(cw, 1.1, 0.3, px, 0.7, pz - cw / 2), '#e9e2d0', px, pz, 0.04);
        solid(B3(cw, 1.1, 0.3, px, 0.7, pz + cw / 2), '#e9e2d0', px, pz, 0.04);
        trees.push([px + (r() < 0.5 ? -1 : 1) * (w / 2 + 3), pz + (r() - 0.5) * 6, 0.9 + r() * 0.4]);
      }
    } else if (dist === 'industrial') {
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
        const px = ix0 + IW / 4 * (1 + 2 * a), pz = iz0 + IW / 4 * (1 + 2 * b);
        const w = IW / 2 - 6, d = IW / 2 - 8, h = 10 + r() * 6;
        const col = pick(r, PAL.industrial);
        building(px, pz, w, d, h, col, { windows: r() < 0.5 });
        for (let k = 0; k < 3; k++) { const rz = pz - d / 2 + d * (k + 0.5) / 3; solid(new THREE.CylinderGeometry(0.01, w * 0.55, 2.4, 3).rotateX(Math.PI / 2).rotateY(Math.PI / 2).scale(1, 1, d / 3 / (w * 1.1) * 1.9).translate(px, h + 1.2, rz), shade(col, -0.15), px, pz, 0.06); }
        if (r() < 0.5) { const sx = px + w / 2 - 3, sz = pz - d / 2 + 3; for (let k = 0; k < 4; k++) solid(new THREE.CylinderGeometry(1.2, 1.4, 6, 10).translate(sx, h + 3 + k * 6, sz), k % 2 ? '#e8e3ea' : '#d9483b', sx, sz, 0.08); addCircle(sx, sz, 1.5, 40); }
      }
    } else if (dist === 'docks') {
      // containers ring around an open yard
      for (let k = 0; k < 26; k++) {
        const side = k % 4; let px, pz; const t = r();
        if (side === 0) { px = ix0 + 3 + t * (IW - 6); pz = iz0 + 3; } else if (side === 1) { px = ix0 + 3 + t * (IW - 6); pz = iz1 - 3; } else if (side === 2) { px = ix0 + 4; pz = iz0 + 12 + t * (IW - 24); } else { px = ix1 - 4; pz = iz0 + 12 + t * (IW - 24); }
        const rot = side < 2; const stack = 1 + Math.floor(r() * 3);
        for (let s = 0; s < stack; s++) solid(B3(rot ? 6 : 2.6, 2.6, rot ? 2.6 : 6, px, 1.3 + s * 2.6, pz), pick(r, PAL.container), px, pz, 0.08);
        addBox(px - (rot ? 3 : 1.3), px + (rot ? 3 : 1.3), pz - (rot ? 1.3 : 3), pz + (rot ? 1.3 : 3), stack * 2.6);
      }
      if (bj % 2 === 0) { // gantry crane on the quay
        const qx = COAST + 14, qz = cz;
        for (const dz of [-6, 6]) for (const dx of [-5, 5]) { solid(B3(1, 26, 1, qx + dx, 13, qz + dz), '#ffb02e', qx, qz, 0.1); addCircle(qx + dx, qz + dz, 0.8, 26); }
        solid(B3(14, 1.6, 14, qx, 26.5, qz), '#ffb02e', qx, qz, 0.1);
        solid(B3(46, 1.4, 2, qx - 14, 27.5, qz), '#ff8a2c', qx, qz, 0.1);
        solid(B3(4, 3, 4, qx, 28.8, qz), '#e8e3ea', qx, qz, 0.1);
      }
      lamps.push([cx, cz, 0, 1]);
    } else if (dist === 'seaface') {
      for (let k = 0; k < 7; k++) palms.push([x0 + 4, z0 + 8 + k * 14, 1 + r() * 0.3]);
      for (let k = 0; k < 4; k++) { const pz = z0 + 15 + k * 22; solid(B3(1, 0.5, 3.2, x0 + 8, 0.55, pz), '#8a5a3c', x0, pz, 0.05); }
      // art-deco row facing sea
      for (let k = 0; k < 3; k++) { const pz = iz0 + 15 + k * 30; const h = 14 + Math.floor(r() * 4) * 4; building(ix1 - 14, pz, 24, 24, h, pick(r, ['#ffe2c6', '#fbd0dc', '#d3f1ea', '#fff4c9']), {}); rooftop(ix1 - 14, pz, 24, 24, h); }
    } else if (dist === 'park') {
      groundBox(cx, cz, W - 10, W - 10, 0.19, 0.04, '#d0dcc0', 'grass');
      groundBox(cx, cz, 4, W - 12, 0.215, 0.03, '#e0d0b0', 'dirt'); groundBox(cx, cz, W - 12, 4, 0.215, 0.03, '#e0d0b0', 'dirt');
      if (bi === 7) { solid(new THREE.CylinderGeometry(14, 14, 0.3, 20).translate(cx + 20, 0.22, cz + 20), '#5fc3f0', cx, cz, 0.1); }
      else { solid(new THREE.CylinderGeometry(4, 5, 4, 8).translate(cx, 2, cz), '#f2e7d4', cx, cz, 0.08); solid(new THREE.SphereGeometry(4.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(cx, 4, cz), '#ffb02e', cx, cz, 0.08); addCircle(cx, cz, 5, 8); }
      for (let k = 0; k < 26; k++) { const tx = x0 + 8 + r() * (W - 16), tz = z0 + 8 + r() * (W - 16); if (Math.abs(tx - cx) > 4 && Math.abs(tz - cz) > 4) trees.push([tx, tz, 0.9 + r() * 0.6]); }
    }
    // sidewalk trees for leafy districts
    if (dist === 'suburb' || dist === 'mid' || dist === 'seaface') {
      for (let k = 12; k < W - 8; k += 24) { if (r() < 0.7) trees.push([x0 + k, z0 + 2.2, 0.85]); if (r() < 0.7) trees.push([x0 + k, z1 - 2.2, 0.85]); }
    }
  }
  progress(0.4, 'Flyover aur Sea Link khade ho rahe hain…');

  // ---------------- road markings
  for (let i = 0; i < N; i++) for (let k = 0; k < N - 1; k++) {
    const a = rp(k) + HRW, b = rp(k + 1) - HRW, m = (a + b) / 2, L = b - a, line = rp(i);
    for (const hor of [true, false]) {
      const P = (s, o, w, d) => hor ? mark(s, line + o, w, d, '#ffd25a') : mark(line + o, s, d, w, '#ffd25a');
      const W = (s, o, w, d) => hor ? mark(s, line + o, w, d, '#f4f1ff') : mark(line + o, s, d, w, '#f4f1ff');
      if (hor && i === FLY.road && (k === 0 || k === N - 2)) continue; // ramps occupy
      P(m, -0.25, L, 0.18); P(m, 0.25, L, 0.18);
      for (let s = a + 4; s < b - 4; s += 9) { W(s, -5.4, 3.2, 0.2); W(s, 5.4, 3.2, 0.2); }
      for (let z = -8.5; z <= 8.5; z += 1.9) { W(a + 1.8, z, 2.6, 0.9); W(b - 1.8, z, 2.6, 0.9); } // zebra
      W(a + 3.6, -5, 0.4, 10); W(b - 3.6, 5, 0.4, 10); // stop lines
    }
  }
  // street lamps along roads
  for (let i = 0; i < N; i++) for (let k = 0; k < N - 1; k++) {
    for (let s = rp(k) + 30; s < rp(k + 1) - 20; s += 60) {
      const line = rp(i);
      if (!(i === FLY.road)) { lamps.push([s, line - HRW - 1, 0, 0]); lamps.push([s, line + HRW + 1, Math.PI, 0]); }
      lamps.push([line - HRW - 1, s, Math.PI / 2, 0]); lamps.push([line + HRW + 1, s, -Math.PI / 2, 0]);
    }
  }

  // ---------------- FLYOVER (Sonapur Skyway)
  const deckCol = '#d8d2e2', railCol = '#efeaf7';
  for (let s = -FLY.deck; s < FLY.deck; s += 260) {
    const L = Math.min(260, FLY.deck - s), cxx = s + L / 2;
    solid(B3(L, 1.2, FLY.hw * 2, cxx, FLY.h - 0.6, FLY.z), '#6b6f80', cxx, FLY.z, 0.12);
    solid(B3(L, 0.05, FLY.hw * 2 - 1, cxx, FLY.h + 0.01, FLY.z), '#40434f', cxx, FLY.z, 0);
    for (const sd of [-1, 1]) { solid(B3(L, 1.1, 0.5, cxx, FLY.h + 0.55, FLY.z + sd * (FLY.hw - 0.25)), railCol, cxx, FLY.z, 0.08); solid(B3(L, 0.25, 0.52, cxx, FLY.h + 0.75, FLY.z + sd * (FLY.hw - 0.25)), '#ffb02e', cxx, FLY.z, 0); }
    for (let t = s + 3; t < s + L - 3; t += 9) { mark(t, FLY.z - 4.2, 3.4, 0.2, '#f4f1ff', FLY.h + 0.04); mark(t, FLY.z + 4.2, 3.4, 0.2, '#f4f1ff', FLY.h + 0.04); }
    mark(cxx, FLY.z, L, 0.3, '#ffd25a', FLY.h + 0.04);
  }
  for (let x = -FLY.deck + 20; x <= FLY.deck - 20; x += 40) {
    const lx = ((x - R0) % STEP + STEP) % STEP; if (lx < 14 || lx > STEP - 14) continue;
    solid(B3(2.2, FLY.h - 1.6, 2.2, x, (FLY.h - 1.2) / 2, FLY.z), deckCol, x, FLY.z, 0.1);
    solid(B3(2.6, 1.2, FLY.hw * 1.6, x, FLY.h - 1.6, FLY.z), deckCol, x, FLY.z, 0.1);
    addCircle(x, FLY.z, 1.5, FLY.h - 1.6);
    if ((x / 40) % 2 === 0) { lamps.push([x, FLY.z - FLY.hw + 0.4, 0, FLY.h]); lamps.push([x, FLY.z + FLY.hw - 0.4, Math.PI, FLY.h]); }
  }
  for (const sd of [-1, 1]) { // ramps
    const L = Math.hypot(FLY.end - FLY.deck, FLY.h), ang = Math.atan2(FLY.h, FLY.end - FLY.deck);
    const cxx = sd * (FLY.deck + FLY.end) / 2;
    const g = new THREE.BoxGeometry(L, 1.0, FLY.hw * 2).translate(0, -0.5, 0).rotateZ(sd * -ang).translate(cxx, FLY.h / 2, FLY.z);
    solid(g, '#6b6f80', cxx, FLY.z, 0.12);
    for (const s2 of [-1, 1]) { const rg = new THREE.BoxGeometry(L, 1.1, 0.5).translate(0, 0.55, 0).rotateZ(sd * -ang).translate(cxx, FLY.h / 2, FLY.z + s2 * (FLY.hw - 0.25)); solid(rg, railCol, cxx, FLY.z, 0.08); }
    for (let k = 1; k < 4; k++) { const xx = sd * (FLY.deck + k * 26), hh = flyDeckY(xx) - 1; solid(B3(3, hh, FLY.hw * 1.8, xx, hh / 2, FLY.z), deckCol, xx, FLY.z, 0.1); }
    addBox(Math.min(sd * 790, sd * 878), Math.max(sd * 790, sd * 878), FLY.z - FLY.hw, FLY.z + FLY.hw, 1.6);
    // gantry sign
    const gx = sd * (FLY.deck - 6);
    for (const s2 of [-1, 1]) solid(B3(0.5, 7, 0.5, gx, FLY.h + 3.5, FLY.z + s2 * (FLY.hw + 0.3)), '#4b5060', gx, FLY.z, 0.05);
    solid(B3(0.5, 0.5, FLY.hw * 2 + 1, gx, FLY.h + 7, FLY.z), '#4b5060', gx, FLY.z, 0.05);
    const sign = makeSign('SONAPUR SKYWAY', sd > 0 ? '◀ Bandar Docks · Sea Link' : 'Industrial · Kaala Ghoda ▶', '#1d7a4a', '#ffffff', 12, 3);
    sign.position.set(gx + sd * -0.3, FLY.h + 5.4, FLY.z); sign.rotation.y = sd > 0 ? Math.PI / 2 : -Math.PI / 2; scene.add(sign);
  }

  // ---------------- METRO (elevated)
  for (let s = -880; s < 880; s += 220) {
    const L = 220, cz = s + L / 2;
    solid(B3(6, 1.4, L, METRO.x, METRO.y - 0.7, cz), '#cfc9db', METRO.x, cz, 0.1);
    for (const sd of [-1.2, 1.2]) solid(B3(0.2, 0.25, L, METRO.x + sd, METRO.y + 0.12, cz), '#6e6a7a', METRO.x, cz, 0);
  }
  for (let j = 0; j < N - 1; j++) for (const off of [30, 90]) {
    const z = rp(j) + off; solid(B3(1.6, METRO.y - 1.4, 1.6, METRO.x, (METRO.y - 1.4) / 2, z), '#cfc9db', METRO.x, z, 0.1);
    solid(B3(7, 1, 2, METRO.x, METRO.y - 1.9, z), '#cfc9db', METRO.x, z, 0.1); addCircle(METRO.x, z, 1.1, METRO.y - 1.5);
  }
  // metro station over downtown
  solid(B3(14, 0.6, 50, METRO.x, METRO.y - 0.4, 0), '#e9e4f2', METRO.x, 0, 0.1);
  solid(B3(16, 0.5, 52, METRO.x, METRO.y + 6, 0), '#2de2c8', METRO.x, 0, 0.12);
  for (const dz of [-24, 0, 24]) for (const dx of [-6.5, 6.5]) solid(B3(0.5, 6, 0.5, METRO.x + dx, METRO.y + 3, dz), '#efeaf7', METRO.x, dz, 0.05);

  // ---------------- SEA LINK
  for (let x = COAST; x > BRIDGE.x1; x -= 74) {
    const L = Math.min(74, x - BRIDGE.x1), cxx = x - L / 2;
    solid(B3(L, 1.6, BRIDGE.hw * 2 + 1, cxx, -0.8, BRIDGE.z), '#6b6f80', cxx, BRIDGE.z, 0.12);
    for (const sd of [-1, 1]) solid(B3(L, 1.0, 0.45, cxx, 0.5, BRIDGE.z + sd * BRIDGE.hw), '#efeaf7', cxx, BRIDGE.z, 0.06);
    for (let t = x - 4; t > x - L + 2; t -= 9) { mark(t, BRIDGE.z - 3.6, 3.4, 0.2, '#f4f1ff', 0.03); mark(t, BRIDGE.z + 3.6, 3.4, 0.2, '#f4f1ff', 0.03); }
    mark(cxx, BRIDGE.z, L, 0.3, '#ffd25a', 0.03);
  }
  for (let x = COAST - 20; x > BRIDGE.x1 + 10; x -= 30) solid(B3(3, 10, 3, x, -6, BRIDGE.z), '#cfc9db', x, BRIDGE.z, 0.08);
  const cableGeo = [];
  for (const tx of [-1040, -1140]) {
    for (const sd of [-1, 1]) { solid(B3(1.8, 46, 1.8, tx, 22, BRIDGE.z + sd * (BRIDGE.hw + 1.2)), '#e9e4f2', tx, BRIDGE.z, 0.12); addCircle(tx, BRIDGE.z + sd * (BRIDGE.hw + 1.2), 1.2, 46); }
    solid(B3(1.6, 1.6, BRIDGE.hw * 2 + 4, tx, 44, BRIDGE.z), '#e9e4f2', tx, BRIDGE.z, 0.1);
    solid(B3(1.6, 1.0, BRIDGE.hw * 2 + 4, tx, 34, BRIDGE.z), '#ffb02e', tx, BRIDGE.z, 0.06);
    for (const sd of [-1, 1]) for (let k = 1; k <= 7; k++) for (const dir of [-1, 1]) { cableGeo.push(tx, 42, BRIDGE.z + sd * (BRIDGE.hw + 1.2), tx + dir * k * 6.5, 0.8, BRIDGE.z + sd * (BRIDGE.hw)); }
  }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cableGeo, 3));
  scene.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: '#f4f1ff' })));
  for (let x = COAST - 15; x > BRIDGE.x1; x -= 40) { lamps.push([x, BRIDGE.z - BRIDGE.hw + 0.3, 0, 0]); lamps.push([x, BRIDGE.z + BRIDGE.hw - 0.3, Math.PI, 0]); }
  const bs = makeSign('SONAPUR SEA LINK', 'Daggun Island — Private', '#1d7a4a', '#fff', 10, 2.6); bs.position.set(COAST - 4, 6, BRIDGE.z - BRIDGE.hw - 1.5); bs.rotation.y = Math.PI / 2; scene.add(bs);
  for (const sd of [-1, 1]) solid(B3(0.4, 6, 0.4, COAST - 4, 3, BRIDGE.z - BRIDGE.hw - 1.5 + sd * 4.5), '#4b5060', COAST, BRIDGE.z, 0.04);

  // ---------------- ISLAND (Daggun Mahal)
  const isl = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND.r, ISLAND.r + 12, 9, 40).translate(ISLAND.x, -4.5, ISLAND.z), M.grass); worldUV(isl.geometry, 4); isl.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(isl.geometry.attributes.position.count * 3).fill(0.85), 3)); scene.add(isl);
  const beach = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND.r + 14, ISLAND.r + 26, 2, 40).translate(ISLAND.x, -1.6, ISLAND.z), M.dirt); worldUV(beach.geometry, 4); { const n = beach.geometry.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = 1.0; a[i * 3 + 1] = 0.86; a[i * 3 + 2] = 0.62; } beach.geometry.setAttribute('color', new THREE.BufferAttribute(a, 3)); } scene.add(beach);
  { // mansion
    const mx = POI.mansion.x - 20, mz = ISLAND.z;
    building(mx, mz, 40, 52, 12, '#fbf6ee', { windows: true });
    building(mx - 4, mz, 30, 34, 9, '#fbf6ee', { y0: 12 });
    solid(B3(34, 0.8, 38, mx - 4, 21.4, mz), '#c8553d', mx, mz, 0.1);
    for (let k = -2; k <= 2; k++) { solid(new THREE.CylinderGeometry(0.8, 0.9, 11, 10).translate(mx + 22, 5.5, mz + k * 9), '#ffffff', mx, mz, 0.06); addCircle(mx + 22, mz + k * 9, 0.9, 11); }
    solid(B3(6, 0.6, 52, mx + 22, 11.3, mz), '#efe6d6', mx, mz, 0.06);
    solid(B3(26, 0.4, 14, mx + 46, 0.1, mz + 40), '#4fd0ff', mx, mz, 0.06); // pool
    solid(new THREE.CylinderGeometry(12, 12, 0.3, 24).translate(mx - 10, 0.2, mz - 70), '#555b6b', mx, mz, 0.06); // helipad
    mark(mx - 10, mz - 70, 2, 8, '#ffffff', 0.4); mark(mx - 13, mz - 70, 1, 8, '#fff', 0.4); mark(mx - 7, mz - 70, 1, 8, '#fff', 0.4);
    // compound wall with gate on east
    const segs = 28, wr = 118;
    for (let k = 0; k < segs; k++) {
      const a0 = k / segs * Math.PI * 2, a1 = (k + 1) / segs * Math.PI * 2, am = (a0 + a1) / 2;
      if (Math.abs(Math.atan2(Math.sin(am), Math.cos(am))) < 0.17) continue; // gate
      const x = ISLAND.x + Math.cos(am) * wr, z = ISLAND.z + Math.sin(am) * wr, L = 2 * wr * Math.sin(Math.PI / segs) + 0.6;
      const g = new THREE.BoxGeometry(1.2, 4, L).rotateY(-am).translate(x, 2, z); solid(g, '#efe6d6', x, z, 0.08);
      for (let t = -1; t <= 1; t++) addCircle(x + Math.cos(am + Math.PI / 2) * t * L / 3, z + Math.sin(am + Math.PI / 2) * t * L / 3, 1.4, 4);
    }
    for (const sd of [-1, 1]) solid(B3(2.4, 7, 2.4, ISLAND.x + wr, 3.5, ISLAND.z + sd * 11), '#ffb02e', ISLAND.x + wr, ISLAND.z, 0.1);
    for (let k = 0; k < 28; k++) { const a = r() * Math.PI * 2, d = 130 + r() * 30; palms.push([ISLAND.x + Math.cos(a) * d, ISLAND.z + Math.sin(a) * d, 1 + r() * 0.4]); }
    for (let k = 0; k < 10; k++) palms.push([mx + 36 + r() * 30, mz - 40 + r() * 80, 1]);
  }
  // cargo ship
  { const sx = -1010, sz = -240; solid(B3(30, 8, 110, sx, 1, sz), '#2f3a52', sx, sz, 0.15); solid(B3(30.4, 1.4, 110.4, sx, 4.4, sz), '#d9483b', sx, sz, 0); solid(B3(22, 12, 16, sx, 10.5, sz + 40), '#efeaf7', sx, sz, 0.12);
    for (let k = 0; k < 12; k++) solid(B3(6, 2.6, 12, sx - 8 + (k % 3) * 8, 6.3 + Math.floor(k / 6) * 2.6, sz - 40 + (Math.floor(k / 3) % 2) * 26), pick(r, PAL.container), sx, sz, 0.08); }

  progress(0.5, 'Highway aur naye sheher bana rahe hain…');
  buildRegion({ scene, CH, solid, building, groundBox, mark, rooftop, trees, palms, lamps, addSign, r, PAL, B3, tint, shade, makeSign, setDist: (d) => { curDist = d; } });
  progress(0.6, 'Ped-paudhe laga rahe hain…');
  // ---------------- Trees, palms, lamps (instanced)
  const dummy = new THREE.Object3D();
  // instances are bucketed into ~260 m map cells so each cell is frustum + distance culled on its own
  // (one giant city-wide InstancedMesh was being drawn in full every frame -> 800k+ tris on phones)
  const CELL = 360;
  const inst = (geo, mat, arr, set, col) => {
    const cells = new Map();
    arr.forEach((a, i) => { const k = Math.floor(a[0] / CELL) + ':' + Math.floor(a[1] / CELL); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); });
    const out = [];
    for (const idx of cells.values()) {
      const m = new THREE.InstancedMesh(geo, mat, idx.length);
      idx.forEach((ai, j) => { set(arr[ai]); dummy.updateMatrix(); m.setMatrixAt(j, dummy.matrix); if (col) m.setColorAt(j, col(arr[ai])); });
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere(); m.userData.cull = true; scene.add(m); out.push(m);
    }
    out.setShadow = (v) => { for (const m of out) m.castShadow = v; return out; };
    return out;
  };
  const trunk = mergeSimple([new THREE.CylinderGeometry(0.16, 0.3, 4.2, 7).translate(0, 2.1, 0), new THREE.CylinderGeometry(0.06, 0.12, 2.2, 5).rotateZ(0.7).translate(0.7, 3.6, 0), new THREE.CylinderGeometry(0.05, 0.11, 2.0, 5).rotateZ(-0.6).rotateY(2).translate(-0.4, 3.8, 0.4)].map(g => worldUV(g, 1.5)));
  const tset = ([x, z, s]) => { dummy.position.set(x, 0.15, z); dummy.rotation.set(0, (x * 13 + z) % 6, 0); dummy.scale.setScalar(s); };
  const tA = trees.filter((t, i) => i % 2 === 0), tB = trees.filter((t, i) => i % 2 === 1);
  const lowTier = G.q.tier === 'lite' || G.q.tier === 'low';
  inst(trunk, M.bark, trees, tset).setShadow(G.q.shadows && !lowTier);
  for (const [arr, sd] of [[tA, 3], [tB, 7]]) {
    const cg = crownGeo(2.6, 5.0, G.q.leafCards || 14, sd);
    // per-instance colour variation
    const col = new THREE.Color();
    inst(cg, M.leaf, arr, tset, (t) => col.setHSL(0.22 + ((t[0] * 7.1 + t[1] * 3.3) % 1) * 0.08, 0.35 + ((t[0] * 1.7) % 1) * 0.25, 0.42 + ((t[1] * 2.3) % 1) * 0.16)).setShadow(G.q.shadows);
    inst(new THREE.IcosahedronGeometry(1.9, lowTier ? 0 : 1).scale(1, 0.75, 1).translate(0, 5.0, 0), M.leafFill, arr, tset);
  }
  for (const t of trees) addCircle(t[0], t[1], 0.4 * t[2], 6);
  const ptrunk = worldUV(new THREE.CylinderGeometry(0.17, 0.28, 7.2, 8, 6).translate(0, 3.6, 0).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0.08, 0, 0, 0)), 1.2);
  inst(ptrunk, M.bark, palms, tset); inst(palmCrownGeo(), M.frond, palms, tset).setShadow(G.q.shadows);
  for (const t of palms) addCircle(t[0], t[1], 0.35, 7);
  const pole = mergeGeometries([new THREE.CylinderGeometry(0.1, 0.14, 7.5, 5).translate(0, 3.75, 0), new THREE.BoxGeometry(0.12, 0.12, 2.2).translate(0, 7.4, 1.0)].map(g => { g.deleteAttribute('uv'); return g; }));
  const head = new THREE.BoxGeometry(0.5, 0.18, 0.9).translate(0, 7.3, 2.0);
  const lset = ([x, z, ry, y]) => { dummy.position.set(x, y + 0.15, z); dummy.rotation.set(0, ry, 0); dummy.scale.setScalar(1); };
  const realLamps = lamps.filter(l => l[3] !== 1);
  inst(pole, M.metal, realLamps, lset);
  inst(head, MAT.lamp, realLamps, lset);
  for (const l of realLamps) if (l[3] === 0) addCircle(l[0], l[1], 0.2, 7);

  // ---------------- Utility poles + sagging overhead wires (old-city streets)
  {
    const WIRED = new Set(['bazaar', 'mid', 'suburb', 'docks']);
    const poles = [], wpos = []; const arms = [[-0.85, 8.6], [0, 8.75], [0.85, 8.6], [-0.55, 7.9], [0.55, 7.9]];
    const addWire = (ax, az, bx, bz, ox, oz, y, sag) => {
      const n = 7; let px = ax + ox, py = y, pz = az + oz;
      for (let t = 1; t <= n; t++) { const u = t / n, x = ax + (bx - ax) * u + ox, z = az + (bz - az) * u + oz, yy = y - sag * 4 * u * (1 - u); wpos.push(px, py, pz, x, yy, z); px = x; py = yy; pz = z; }
    };
    for (let i = 0; i < N; i++) for (let k = 0; k < N - 1; k++) {
      // road along x at z=rp(i) (poles on south side) and along z at x=rp(i) (poles on east side)
      for (const dir of [0, 1]) {
        if (dir === 0 && i === FLY.road) continue;
        const bi = dir === 0 ? k : Math.min(i, 14), bj = dir === 0 ? Math.min(i, 14) : k;
        if (!WIRED.has(district(bi, bj))) continue;
        if (((i * 7 + k * 3 + dir) % 5) === 0) continue; // some streets without wires
        const off = HRW + 1.6, list = [];
        for (let s2 = rp(k) + 18; s2 <= rp(k + 1) - 18; s2 += 28) list.push(s2);
        for (const s2 of list) {
          const x = dir === 0 ? s2 : rp(i) + off, z = dir === 0 ? rp(i) + off : s2;
          if (Math.abs(x - POI.station.x) < 40 && Math.abs(z - POI.station.z) < 30) continue;
          poles.push([x, z, dir === 0 ? Math.PI / 2 : 0, Math.abs(x * 0.37 + z * 0.11) % 1]); addCircle(x, z, 0.2, 9);
        }
      }
    }
    const byLine = new Map();
    for (const p of poles) { const key = p[2] !== 0 ? 'z' + p[1].toFixed(1) : 'x' + p[0].toFixed(1); if (!byLine.has(key)) byLine.set(key, []); byLine.get(key).push(p); }
    for (const [key, arr] of byLine) {
      const alongX = key[0] === 'z'; arr.sort((a, b) => alongX ? a[0] - b[0] : a[1] - b[1]);
      for (let q = 1; q < arr.length; q++) {
        const A = arr[q - 1], Bp = arr[q]; const d = alongX ? Bp[0] - A[0] : Bp[1] - A[1]; if (d > 40) continue;
        for (const [a, y] of arms) addWire(A[0], A[1], Bp[0], Bp[1], 0, 0, y, 0.45 + Math.abs(a) * 0.2 + (a < 0 ? 0.1 : 0));
        // shift last 5 wires sideways by arm offset
        const nseg = 7 * 6, base = wpos.length - arms.length * nseg;
        arms.forEach(([a], w) => { for (let v = 0; v < nseg; v += 3) { const idx = base + w * nseg + v; if (alongX) wpos[idx + 2] += a; else wpos[idx] += a; } });
      }
      // service drops from some poles to the building facade (the messy look)
      for (const P0 of arr) if (P0[3] < 0.45) { const tx = alongX ? P0[0] + (P0[3] - 0.2) * 20 : P0[0] + 7.5, tz = alongX ? P0[1] + 7.5 : P0[1] + (P0[3] - 0.2) * 20; addWire(P0[0], P0[1], tx, tz, 0, 0, 7.9, 0.9); }
    }
    const pg = mergeGeometries([
      new THREE.CylinderGeometry(0.11, 0.17, 9.2, 6).translate(0, 4.6, 0),
      new THREE.BoxGeometry(2.1, 0.12, 0.12).translate(0, 8.6, 0),
      new THREE.BoxGeometry(1.4, 0.1, 0.1).translate(0, 7.9, 0),
      new THREE.CylinderGeometry(0.035, 0.035, 0.2, 4).translate(-0.85, 8.72, 0), new THREE.CylinderGeometry(0.035, 0.035, 0.2, 4).translate(0.85, 8.72, 0),
    ].map(g => { g.deleteAttribute('uv'); return g; }));
    const tr = mergeGeometries([new THREE.CylinderGeometry(0.32, 0.32, 0.9, 8).translate(0.42, 6.6, 0), new THREE.BoxGeometry(0.1, 0.5, 0.1).translate(0.2, 6.6, 0)].map(g => { g.deleteAttribute('uv'); return g; }));
    const pset = ([x, z, ry]) => { dummy.position.set(x, 0.15, z); dummy.rotation.set(0, ry, 0); dummy.scale.setScalar(1); };
    if (poles.length) {
      const poleMat = new THREE.MeshStandardMaterial({ color: '#8a857c', roughness: 0.9 });
      inst(pg, poleMat, poles, pset).setShadow(G.q.shadows);
      const trs = poles.filter(p => p[3] > 0.8); if (trs.length) inst(tr, M.metal, trs, pset);
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3));
      const wl = new THREE.LineSegments(wg, M.wire); wl.frustumCulled = false; scene.add(wl);
    }
  }

  // ---------------- Billboards
  const boards = [
    ['DAGGUN BUILDERS', 'Sapnon ka Ghar — Sirf Daggun Se', '#1a1230', '#ffb02e', -120, 0],
    ['RADIO SONAPUR 98.3', 'Sheher ki Dhadkan', '#ff3d7f', '#fff', 120, 120],
    ['VADA PAV KING', 'Ek khao, do ka mazaa', '#ffb02e', '#1a1230', -240, 240],
    ['SONAPUR TIMES', 'Sach. Har Subah.', '#ffffff', '#1a1230', 240, -240],
    ['CHAI-COFFEE CLUB', 'Cutting ₹10', '#2de2c8', '#1a1230', 0, -240],
    ['KABIR MOTORS', 'Tuning · Repair · No Questions', '#1a1230', '#2de2c8', 360, 600],
  ];
  for (const [t, s, bg, fg, x, z] of boards) {
    const b = colliders.filter(c => !c.c && x > c.x0 - 30 && x < c.x1 + 30 && z > c.z0 - 30 && z < c.z1 + 30).sort((a, b2) => b2.h - a.h)[0];
    const top = b ? b.h : 30, bx = b ? (b.x0 + b.x1) / 2 : x, bz = b ? (b.z0 + b.z1) / 2 : z;
    const sg = makeSign(t, s, bg, fg, 18, 7); sg.position.set(bx, top + 6.5, bz); sg.rotation.y = Math.atan2(-bx, -bz) + Math.PI; scene.add(sg);
    const sg2 = sg.clone(); sg2.rotation.y += Math.PI; sg2.position.copy(sg.position); sg2.translateZ(0.12); scene.add(sg2);
    solid(B3(0.4, 3, 0.4, bx - 6, top + 1.5, bz), '#4b5060', bx, bz, 0); solid(B3(0.4, 3, 0.4, bx + 6, top + 1.5, bz), '#4b5060', bx, bz, 0);
  }

  // ---------------- merge chunks
  progress(0.75, 'Sheher jod rahe hain…');
  const RECV = new Set(['road', 'pave', 'grass', 'dirt', 'dock', 'marks', 'roof']);
  for (const [, c] of CH.m) for (const key in c) {
    const mat = M[key] || M.paint;
    const m = new THREE.Mesh(mergeGeometries(c[key]), mat);
    m.receiveShadow = G.q.shadows; m.castShadow = G.q.shadows && !RECV.has(key);
    m.name = 'ch_' + key; if (key === 'marks') m.renderOrder = 1; m.geometry.computeBoundingSphere(); m.userData.cull = true;
    scene.add(m);
  }
  progress(0.85, 'Naksha bana rahe hain…');
  const glows = []; for (const [x, z, ry, y] of realLamps) glows.push(x + Math.sin(ry) * 2, y + 7.05, z + Math.cos(ry) * 2);
  return { mapCanvas: drawMap(), trees, palms, glows };

  // ---------------- special lots
  function genSpecial(bi, bj, x0, x1, z0, z1) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, k = bi + ',' + bj;
    const filler = (skipRect) => { // fill rest of block with mid buildings
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
        const px = x0 + 5 + 30 * (a + 0.5), pz = z0 + 5 + 30 * (b + 0.5);
        if (px > skipRect[0] && px < skipRect[1] && pz > skipRect[2] && pz < skipRect[3]) continue;
        const h = 12 + Math.floor(r() * 5) * 4; const col = pick(r, PAL.mid); building(px, pz, 26, 26, h, col); rooftop(px, pz, 26, 26, h);
      }
    };
    if (k === '6,2') { // HOME
      building(cx, z1 - 25, 18, 16, 7.2, '#fff4dc', { cornice: false });
      solid(B3(19, 0.5, 17, cx, 7.45, z1 - 25), '#c8553d', cx, cz, 0.08);
      solid(B3(12, 3.2, 10, cx - 2, 9.3, z1 - 27), '#ffe7c2', cx, cz, 0.1);
      solid(new THREE.CylinderGeometry(0.01, 8.6, 3, 4).rotateY(Math.PI / 4).scale(1, 1, 0.83).translate(cx - 2, 12.4, z1 - 27), '#c8553d', cx, cz, 0.1);
      solid(B3(8, 0.3, 2.4, cx, 3.6, z1 - 16.2), '#7a4b8f', cx, cz, 0.05); // balcony
      solid(B3(8, 1, 0.2, cx, 4.2, z1 - 15.1), '#efe6d6', cx, cz, 0.03);
      solid(B3(2, 2.8, 0.3, cx, 1.55, z1 - 16.9), '#8a5a3c', cx, cz, 0); // door
      solid(new THREE.CylinderGeometry(0.9, 0.9, 1.5, 8).translate(cx + 5, 8.2, z1 - 22), '#2d2d38', cx, cz, 0.06);
      for (const sd of [-1, 1]) solid(B3(26, 1.2, 0.3, cx, 0.75, z1 - 12 + sd * 0), '#e9e2d0', cx, cz, 0.04);
      for (let t = 0; t < 6; t++) trees.push([x0 + 8 + t * 16, z0 + 10, 1.1]);
      trees.push([cx - 14, z1 - 20, 1.2], [cx + 14, z1 - 28, 1.1]);
      for (const px of [x0 + 20, x1 - 20]) { building(px, z0 + 25, 13, 11, 7.2, pick(r, PAL.suburb), { cornice: false }); solid(new THREE.CylinderGeometry(0.01, 9, 3, 4).rotateY(Math.PI / 4).scale(1, 1, 0.8).translate(px, 8.7, z0 + 25), pick(r, PAL.roof), px, cz, 0.1); }
      addSign('RATHORE NIWAS', '', '#2de2c8', '#1a1230', cx, 5.6, z1 - 16.6, 1e-6, 6, 1.4);
    } else if (k === '9,11') { // GARAGE
      const gz = z0 + 20;
      building(cx - 10.5, gz, 1, 16, 8, '#4b5060', { windows: false, cornice: false }); building(cx + 10.5, gz, 1, 16, 8, '#4b5060', { windows: false, cornice: false });
      building(cx, gz + 8, 22, 1, 8, '#4b5060', { windows: false, cornice: false });
      solid(B3(23, 0.6, 17, cx, 8.3, gz), '#2de2c8', cx, cz, 0.1);
      solid(B3(4, 1, 6, cx - 5, 0.5, gz + 3), '#ff3d7f', cx, cz, 0.05); // lift
      for (let t = 0; t < 4; t++) solid(new THREE.TorusGeometry(0.5, 0.22, 6, 10).rotateX(Math.PI / 2).translate(cx + 7, 0.25 + t * 0.44, gz + 4), '#1a1a22', cx, cz, 0);
      addSign('KABIR MOTORS', 'Tuning · Repair', '#1a1230', '#2de2c8', cx, 9.6, gz - 8.7, 0, 12, 2.4);
      filler([x0, x1, z0, z0 + 40]);
    } else if (k === '10,10') { // GUN SHOP
      building(cx, z0 + 14, 16, 14, 8, '#5b4a3a', { windows: false });
      solid(B3(12, 0.2, 2.6, cx, 3.4, z0 + 6.2), '#ff3d7f', cx, cz, 0.05);
      addSign('SHASTRA BHANDAR', 'Licence? Kaun sa licence?', '#1a1230', '#c9ff5c', cx, 6, z0 + 6.85, 0, 10, 2);
      filler([x0, cx + 20, z0, z0 + 35]);
    } else if (k === '4,8') { // HOSPITAL
      building(cx, z0 + 30, 56, 40, 24, '#f6f7fb');
      building(cx, z0 + 30, 20, 20, 6, '#f6f7fb', { y0: 24 });
      addSign('JEEVAN HOSPITAL', '24 x 7 Emergency', '#ffffff', '#e2364a', cx, 18, z0 + 9.9, 0, 18, 3.4);
      const crossT = canvasTex(64, 64, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#e2364a'; c.fillRect(24, 8, 16, 48); c.fillRect(8, 24, 48, 16); });
      const cr = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: crossT })); cr.position.set(cx, 27, z0 + 19.9); cr.rotation.y = Math.PI; scene.add(cr);
      filler([x0, x1, z0, z0 + 60]);
    } else if (k === '8,6') { // POLICE
      building(cx, z0 + 22, 44, 30, 18, '#e9f1ff');
      solid(B3(44.4, 2, 30.4, cx, 8, z0 + 22), '#2f6fd1', cx, cz, 0);
      addSign('SONAPUR POLICE', 'Sewa · Suraksha', '#2f6fd1', '#ffffff', cx, 13, z0 + 6.85, 0, 16, 3);
      filler([x0, x1, z0, z0 + 45]);
    } else if (k === '7,8') { // CENTRAL STATION
      building(cx, z0 + 30, 74, 46, 14, '#f2d9b8');
      solid(new THREE.CylinderGeometry(22, 22, 70, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.4, 1.02).translate(cx, 14, z0 + 30), '#c8553d', cx, cz, 0.12);
      building(cx, z0 + 9, 10, 8, 30, '#f2d9b8', { cornice: true });
      solid(new THREE.CylinderGeometry(0.01, 6.5, 6, 4).rotateY(Math.PI / 4).translate(cx, 33, z0 + 9), '#2d6f5a', cx, cz, 0.1);
      const clock = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (c) => { c.fillStyle = '#fff8e8'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.strokeStyle = '#1a1230'; c.lineWidth = 6; c.stroke(); c.beginPath(); c.moveTo(64, 64); c.lineTo(64, 20); c.moveTo(64, 64); c.lineTo(94, 64); c.stroke(); }) }));
      clock.position.set(cx, 25, z0 + 4.95); clock.rotation.y = Math.PI; scene.add(clock);
      addSign('SONAPUR CENTRAL', 'सोनापुर सेंट्रल', '#ffb02e', '#1a1230', cx, 11, z0 + 6.85, 0, 22, 3.2);
      filler([x0, x1, z0, z0 + 60]);
    } else if (k === '5,6') { // TIMES TOWER
      building(cx, z0 + 28, 30, 30, 92, '#cfe0f5');
      building(cx, z0 + 28, 20, 20, 14, '#cfe0f5', { y0: 92 });
      addSign('SONAPUR TIMES', 'Sach. Har Subah.', '#ffffff', '#1a1230', cx, 10, z0 + 12.9, 0, 16, 3);
      filler([x0, x1, z0, z0 + 50]);
    } else if (k === '4,5') { // COLLEGE
      building(cx, z0 + 20, 64, 22, 16, '#f3c9a0');
      building(cx, z0 + 20, 12, 12, 26, '#f3c9a0');
      addSign("ST. XAVIER COLLEGE", 'Est. 1924', '#7a1f2b', '#fff', cx, 12, z0 + 8.85, 0, 16, 2.6);
      for (let t = 0; t < 8; t++) trees.push([x0 + 8 + t * 12, z0 + 45, 1]);
      filler([x0, x1, z0, z0 + 55]);
    } else if (k === '13,5') { // DAGGUN WAREHOUSE
      building(cx + 4, cz, 60, 56, 14, '#3b3446', { windows: false });
      solid(B3(1, 9, 20, cx - 26.4, 4.5, cz), '#ff3d7f', cx, cz, 0);
      addSign('DAGGUN LOGISTICS', 'No Entry', '#1a1230', '#ff3d7f', cx - 26.6, 11, cz, -Math.PI / 2, 14, 2.6);
      for (let t = 0; t < 8; t++) solid(B3(2.6, 2.6, 6, x0 + 8, 1.3 + (t % 2) * 2.6, z0 + 10 + Math.floor(t / 2) * 9), pick(r, PAL.container), x0, cz, 0.06);
    } else if (k === '11,12') { // bazaar block with Maa's stall on sidewalk
      for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
        if (a > 0 && a < 3 && b > 0 && b < 3) continue;
        const px = x0 + 5 + 22.5 * (a + 0.5), pz = z0 + 5 + 22.5 * (b + 0.5); const h = 8 + Math.floor(r() * 3) * 4;
        building(px, pz, 20, 20, h, pick(r, PAL.bazaar)); rooftop(px, pz, 20, 20, h);
      }
      const sx = POI.stall.x + 6, sz = z0 + 2.4;
      solid(B3(4, 1, 1.8, sx, 0.9, sz), '#8a5a3c', sx, sz, 0.05);
      solid(B3(4.6, 0.12, 2.6, sx, 2.9, sz), '#ffb02e', sx, sz, 0.05);
      for (const dx of [-2, 2]) solid(B3(0.1, 2, 0.1, sx + dx, 1.9, sz + 1.1), '#5a5d6e', sx, sz, 0);
      addSign("SAVITRI TIFFIN", 'Ghar jaisa khaana', '#ffb02e', '#1a1230', sx, 3.6, sz - 0.2, Math.PI, 4.2, 1);
      addBox(sx - 2, sx + 2, sz - 0.9, sz + 0.9, 1.4);
    }
  }
  function addSign(t, s, bg, fg, x, y, z, ry, w, h) { const m = makeSign(t, s, bg, fg, w, h); m.position.set(x, y, z); m.rotation.y = ry === 0 ? Math.PI : ry; scene.add(m); }
}

function B3(w, h, d, x, y, z) { return new THREE.BoxGeometry(w, h, d).translate(x, y, z); }
function shade(hex, amt) { const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, hsl.s, clamp(hsl.l + amt, 0, 1)); return '#' + c.getHexString(); }

export function makeSign(title, sub, bg, fg, w, h) {
  const W = 512, H = Math.round(512 * h / w);
  const t = canvasTex(W, H, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.strokeStyle = fg; c.lineWidth = 8; c.strokeRect(8, 8, W - 16, H - 16);
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    const fs = Math.min(H * (sub ? 0.5 : 0.7), W / (title.length * 0.52));
    c.font = `700 ${fs}px Teko, Rajdhani, sans-serif`; c.fillText(title, W / 2, sub ? H * 0.4 : H * 0.54);
    if (sub) { c.font = `600 ${Math.min(H * 0.22, W / (sub.length * 0.5))}px Rajdhani, sans-serif`; c.fillText(sub, W / 2, H * 0.76); }
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
  return m;
}

// ------------------------------------------------------------------ MAP IMAGE
function drawMap() {
  const s = MAPI.s, cv = document.createElement('canvas'); cv.width = MAPI.w * s; cv.height = MAPI.h * s;
  const c = cv.getContext('2d');
  const X = (x) => (x - MAPI.x0) * s, Z = (z) => (z - MAPI.z0) * s;
  c.fillStyle = '#1d4e7a'; c.fillRect(0, 0, cv.width, cv.height);
  // waves
  c.strokeStyle = 'rgba(255,255,255,.06)'; c.lineWidth = 1; for (let y = 0; y < cv.height; y += 14) { c.beginPath(); c.moveTo(0, y); c.lineTo(X(COAST), y); c.stroke(); }
  c.fillStyle = '#6f7486'; c.fillRect(X(COAST), Z(-1000), X(1000) - X(COAST), Z(1000) - Z(-1000));
  c.fillStyle = '#3d6b45'; c.fillRect(X(COAST), Z(-1000), X(1000) - X(COAST), 100 * s); c.fillRect(X(COAST), Z(900), X(1000) - X(COAST), 100 * s); c.fillRect(X(900), Z(-1000), 100 * s, 2000 * s);
  const DC = { suburb: '#3f6a4a', park: '#4f8f4a', downtown: '#3e4766', bazaar: '#6a4a5a', industrial: '#5a5248', mid: '#4d4e62', docks: '#45566a', seaface: '#6d6550' };
  for (let bi = 0; bi < 15; bi++) for (let bj = 0; bj < 15; bj++) {
    const x0 = rp(bi) + HRW, z0 = rp(bj) + HRW; c.fillStyle = DC[district(bi, bj)];
    c.fillRect(X(x0), Z(z0), 100 * s, 100 * s);
  }
  // island + bridge
  c.fillStyle = '#e8d49a'; c.beginPath(); c.arc(X(ISLAND.x), Z(ISLAND.z), (ISLAND.r + 18) * s, 0, 7); c.fill();
  c.fillStyle = '#4f8f4a'; c.beginPath(); c.arc(X(ISLAND.x), Z(ISLAND.z), ISLAND.r * s, 0, 7); c.fill();
  c.fillStyle = '#8d93a6'; c.fillRect(X(BRIDGE.x1), Z(BRIDGE.z - 8), (COAST - BRIDGE.x1) * s, 16 * s);
  // flyover
  c.fillStyle = '#ffb02e'; c.fillRect(X(-FLY.end), Z(FLY.z - 6), FLY.end * 2 * s, 12 * s);
  // metro
  c.strokeStyle = '#2de2c8'; c.setLineDash([6, 4]); c.lineWidth = 3; c.beginPath(); c.moveTo(X(METRO.x), Z(-880)); c.lineTo(X(METRO.x), Z(880)); c.stroke(); c.setLineDash([]);
  // labels
  c.fillStyle = 'rgba(255,255,255,.75)'; c.font = '700 22px Teko, sans-serif'; c.textAlign = 'center';
  for (const [t, x, z] of [['HILL VIEW', -300, -700], ['SONAPUR CENTRAL', 0, 0], ['PURANA BAZAAR', 480, 600], ['KAALA GHODA', 720, -500], ['LAL BAGH', -480, 420], ['BANDAR DOCKS', -840, -150], ['SEA FACE', -840, 760], ['DAGGUN ISLAND', ISLAND.x, ISLAND.z - 200], ['ARABIAN SEA', -1300, -500]]) c.fillText(t, X(x), Z(z));
  drawRegionMap(c, X, Z, s);
  return cv;
}
