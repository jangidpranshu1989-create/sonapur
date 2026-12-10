// Streams Delhi 1 km tiles around the camera with a per-frame build budget.
import * as THREE from 'three';
import { G } from '../state.js';
import { R } from '../render.js';
import { META, ZONES } from './net.js';
import { parseTile, buildTile } from './tiles.js';
import { removeColliders } from './collide.js';
import { setIndianNight } from './facades.js';
import { setPropNight } from './props.js';

export const WORLD = { tiles: new Map(), queue: [], building: null, scene: null, root: null, lampPts: [] };
const HAS = new Set();
const BASE = 'assets/delhi/t/';

export function initWorld(scene) {
  WORLD.scene = scene; WORLD.root = new THREE.Group(); WORLD.root.name = 'delhi'; scene.add(WORLD.root);
  for (const [i, j] of META.tiles) HAS.add(i + ',' + j);
}
const tileOf = (x, z) => [Math.floor((x - META.x0) / META.ts), Math.floor((z - META.z0) / META.ts)];
function tileDist(i, j, x, z) { const x0 = META.x0 + i * META.ts, z0 = META.z0 + j * META.ts; const dx = Math.max(x0 - x, 0, x - x0 - META.ts), dz = Math.max(z0 - z, 0, z - z0 - META.ts); return Math.hypot(dx, dz); }

async function fetchTile(T) {
  try { const r = await fetch(BASE + T.i + '_' + T.j + '.bin'); if (!r.ok) throw new Error(r.status); const buf = await r.arrayBuffer(); const cx = META.x0 + (T.i + 0.5) * META.ts, cz = META.z0 + (T.j + 0.5) * META.ts; T.data = parseTile(buf, cx, cz); T.state = 'ready'; }
  catch (e) { console.warn('tile', T.i, T.j, e); T.state = 'failed'; }
}
function want(x, z) {
  const R0 = G.q.fogFar + 420; const [ci, cj] = tileOf(x, z); const n = Math.ceil(R0 / META.ts) + 1; const out = [];
  for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) { if (!HAS.has(i + ',' + j)) continue; const d = tileDist(i, j, x, z); if (d < R0) out.push([d, i, j]); }
  return out.sort((a, b) => a[0] - b[0]);
}
function ensure(i, j) { const k = i + ',' + j; let T = WORLD.tiles.get(k); if (!T) { T = { i, j, k, state: 'loading' }; WORLD.tiles.set(k, T); fetchTile(T); } return T; }

function unload(T) {
  if (T.group) { WORLD.root.remove(T.group); T.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && o.material.map && o.material.map.isCanvasTexture && o.material.userData?.own) o.material.map.dispose(); }); }
  removeColliders(T.colliders); ZONES.delete(T.k); WORLD.tiles.delete(T.k); WORLD.dirtyLamps = true;
}

// Synchronous warm-up: fetch and build every tile within r metres before play starts.
export async function warmWorld(x, z, r, progress = () => { }) {
  const list = want(x, z).filter(w => w[0] < r);
  const Ts = list.map(([, i, j]) => ensure(i, j));
  await Promise.all(Ts.map(T => T._p || (T._p = new Promise(res => { const chk = () => (T.state === 'loading' ? setTimeout(chk, 20) : res()); chk(); }))));
  let k = 0;
  for (const T of Ts) { if (T.state !== 'ready') continue; const gen = buildTile(T); while (!gen.next().done); finish(T); progress(++k / Ts.length); await new Promise(r => setTimeout(r, 0)); }
  refreshLamps();
}
function finish(T) { T.state = 'built'; WORLD.root.add(T.group); T.data = null; WORLD.dirtyLamps = true; }

function refreshLamps() {
  const pts = []; for (const T of WORLD.tiles.values()) if (T.lamps) for (let i = 0; i < T.lamps.length; i++) pts.push(T.lamps[i]);
  WORLD.lampPts = pts; R.lampPts = pts; WORLD.dirtyLamps = false;
}

let smallT = 0;
export function updateWorld(dt, cam) {
  if (!WORLD.root) return;
  const x = cam.position.x, z = cam.position.z;
  // start fetches for wanted tiles
  const W = want(x, z); for (const [, i, j] of W) ensure(i, j);
  // unload far tiles
  const far = G.q.fogFar + 900;
  for (const T of [...WORLD.tiles.values()]) { if (T === WORLD.building) continue; if (tileDist(T.i, T.j, x, z) > far) unload(T); }
  // build with a time budget
  const t0 = performance.now(), budget = G.q.tier === 'lite' ? 4 : 6;
  while (performance.now() - t0 < budget) {
    if (!WORLD.building) {
      let best = null, bd = 1e9; for (const T of WORLD.tiles.values()) { if (T.state !== 'ready') continue; const d = tileDist(T.i, T.j, x, z); if (d < bd) { bd = d; best = T; } }
      if (!best) break; WORLD.building = best; best.gen = buildTile(best); best.state = 'building';
    }
    const T = WORLD.building; let r;
    try { r = T.gen.next(); } catch (e) { console.error('tile build', T.k, e); T.state = 'failed'; WORLD.building = null; continue; }
    if (r.done) { T.gen = null; WORLD.building = null; finish(T); }
  }
  if (WORLD.dirtyLamps) refreshLamps();
  // hide small detail far away (every ~0.3 s)
  smallT -= dt; if (smallT <= 0) {
    smallT = 0.3; const lim = Math.min(450, G.q.fogFar * 0.8), lim2 = lim * lim;
    for (const T of WORLD.tiles.values()) if (T.group) { const d = tileDist(T.i, T.j, x, z); T.group.visible = d < G.q.fogFar * 1.15; if (!T.group.visible) continue; for (const m of T.group.children) { const u = m.userData; if (u.small) m.visible = d < lim; else if (u.cull) m.visible = Math.hypot(u.cx - x, u.cz - z) - u.cr < u.cull; } }
  }
  setIndianNight(G.night || 0); setPropNight(G.night || 0);
}
export function worldStats() { let built = 0, loading = 0; for (const T of WORLD.tiles.values()) { if (T.state === 'built') built++; else loading++; } return { built, loading }; }
