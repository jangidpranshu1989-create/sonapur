// Sonapur world: loads the CC0 model library, runs the handcrafted layout, builds ground/roads,
// colliders and the LOD instancer. Replaces the old streamed Delhi OSM tiles.
import * as THREE from 'three';
import { G } from '../state.js';
import { CAT, generate, setModelBounds, LAMPS, PLACE } from './layout.js';
import { loadBounds, loadModels, MODELS, Instancer } from './models.js';
import { buildGroundAndRoads } from './ground.js';
import { addOBB, addCircle } from './collide.js';
import { NET, forSegsNear, projSeg } from './net.js';

export const WORLD = { inst: null, root: null, lampPts: [] };

export async function initWorld(scene, progress = () => { }) {
  const bb = await loadBounds(); setModelBounds(bb);
  generate();
  progress(0.05, 'Sonapur ke 3D models load ho rahe hain…');
  await loadModels((p, f) => progress(0.05 + p * 0.85, 'HD models: ' + Math.round(p * 100) + '%'));
  progress(0.92, 'Sadkein aur zameen bichh rahi hai…');
  WORLD.root = buildGroundAndRoads(scene);
  WORLD.inst = new Instancer(scene, PLACE);
  // colliders
  for (const p of PLACE) {
    const c = CAT[p.m], M = MODELS[c.f]; if (!M) continue; const k = c.h / M.h * (p.s || 1);
    if (c.k === 'b') addOBB(p.x, p.z, M.w * k * 0.9, M.d * k * 0.9, p.ry || 0, c.h * (p.s || 1));
    else if (c.k === 'w') addOBB(p.x, p.z, M.w * k * 0.95, M.d * k * 0.9, p.ry || 0, c.h);
    else if (c.k === 't') addCircle(p.x, p.z, c.r || 0.4, c.h);
    else if (c.k === 'p') addCircle(p.x, p.z, c.r || Math.max(0.15, Math.min(M.w, M.d) * k * 0.4), c.h);
  }
  WORLD.lampPts = LAMPS.slice();
  return WORLD;
}
export async function warmWorld(x, z, r, progress = () => { }) { progress(1); }
export function updateWorld(dt, cam) { if (WORLD.inst) WORLD.inst.update(dt, cam); }
export function worldStats() { return { built: PLACE.length, loading: 0, tris: WORLD.inst?.tris || 0 }; }

// petrol pump frame (used by the refuel system): centre, along-road dir (f), away-from-road dir (o)
const _q = { t: 0, d: 0, px: 0, pz: 0, y: 0, s: -1, dist: 0 };
export function pumpFrame(p) {
  let x = p[1], z = p[2], fx = 0, fz = 1, ox = 1, oz = 0, best = -1, bd = 1e9;
  forSegsNear(x, z, 60, (s) => { if (NET.WC[NET.SW[s]] > 5) return; projSeg(s, x, z, _q); if (_q.dist < bd) { bd = _q.dist; best = s; } });
  if (best >= 0) { projSeg(best, x, z, _q); const a = NET.SA[best], b = NET.SB[best], L = NET.SL[best]; fx = (NET.NX[b] - NET.NX[a]) / L; fz = (NET.NZ[b] - NET.NZ[a]) / L; const sd = _q.d >= 0 ? 1 : -1; ox = fz * sd; oz = -fx * sd; }
  return { x, z, fx, fz, ox, oz };
}
