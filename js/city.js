// City facade: keeps the API the rest of the game uses (ground, collision, POIs, GPS, areas)
// but everything is now backed by the real Delhi data from OpenStreetMap (js/delhi/*).
import * as THREE from 'three';
import { canvasTex, clamp } from './toon.js';
import { G } from './state.js';
import { M, buildMaterials } from './mats.js';
import { R } from './render.js';
import { NET, META, loadNet, deckAt, projSeg, forSegsNear, nearestSeg, routePts, zoneAt, initZoneNames, roadInfo, CLS_NAME, roadName } from './delhi/net.js';
import { addBox as cAddBox, addCircle as cAddCircle, collideWorld as cCollide, solidAt as cSolid } from './delhi/collide.js';
import { initTileMats } from './delhi/tiles.js';
import { buildIndianMaterials } from './delhi/facades.js';
import { initWorld, warmWorld } from './delhi/world.js';

export const WATER_Y = -0.15;
export const BOUNDS = { x0: -21000, x1: 11000, z0: -15000, z1: 14000 };
export const MAPI = { x0: -21000, z0: -15000, w: 32000, h: 29000, s: 0.0625 };
export const addBox = cAddBox, addCircle = cAddCircle, collideWorld = cCollide, solidAt = cSolid;
export const MAT = {};

// ------------------------------------------------------------------ points of interest (real Delhi places)
// Positions are local metres from India Gate (x east, z south); snapped to the nearest footpath on load.
export const POI = {
  station: { x: -1120, z: -3290, name: 'New Delhi Railway Station', color: '#ffffff' },
  home: { x: 1347, z: 5176, name: 'Rathore Niwas, Lajpat Nagar (Ghar)', color: '#2de2c8' },
  garage: { x: -3956, z: -4434, name: 'Kabir Motors, Karol Bagh', color: '#ffb02e' },
  stall: { x: 1150, z: 5020, name: "Maa ka Tiffin — Lajpat Nagar Market", color: '#ffb02e' },
  gunshop: { x: -1509, z: -3162, name: 'Shastra Bhandar, Paharganj', color: '#c9ff5c' },
  hospital: { x: -1891, z: 5256, name: 'AIIMS Trauma Centre', color: '#ff6b9a' },
  police: { x: -1679, z: -1367, name: 'Delhi Police HQ', color: '#7ad1ff' },
  times: { x: 640, z: -2380, name: 'Dilli Times, Bahadur Shah Zafar Marg', color: '#ffb02e' },
  college: { x: -1566, z: -8426, name: 'DU North Campus', color: '#ffb02e' },
  docks: { x: -5273, z: -10478, name: 'Azadpur Mandi — Gate 7', color: '#ffb02e' },
  seaface: { x: 200, z: 70, name: 'India Gate Lawns', color: '#ffb02e' },
  warehouse: { x: 4507, z: 8435, name: 'Daggun Godown, Okhla Phase II', color: '#ff3d7f' },
  islandGate: { x: -1068, z: 11735, name: 'Sainik Farms Gate', color: '#ff3d7f' },
  mansion: { x: -1240, z: 11930, name: 'Daggun Farmhouse', color: '#ff3d7f' },
};
export const FOOD = [];
// "Daggun Farmhouse" is now Daggun's walled farmhouse in Sainik Farms
export const ISLAND = { x: -1240, z: 11930, r: 120 };

// ------------------------------------------------------------------ areas (nearest OSM locality)
let placeGrid = null;
function indexPlaces() {
  placeGrid = new Map();
  for (const p of META.places || []) { const k = Math.floor(p[1] / 1500) + ',' + Math.floor(p[2] / 1500); let l = placeGrid.get(k); if (!l) placeGrid.set(k, l = []); l.push(p); }
}
const RANK = { suburb: 1.0, quarter: 0.95, neighbourhood: 0.8, village: 0.9, town: 1.1, locality: 0.6, hamlet: 0.5 };
export function areaAt(x, z) {
  if (!placeGrid) { if (!META.places) return ''; indexPlaces(); }
  const ci = Math.floor(x / 1500), cj = Math.floor(z / 1500); let best = null, bd = 2600;
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) for (const p of placeGrid.get(i + ',' + j) || []) { const d = Math.hypot(p[1] - x, p[2] - z) / (RANK[p[3]] || 0.7); if (d < bd) { bd = d; best = p; } }
  return best ? best[0] : (zoneAt(x, z) === 13 ? 'Yamuna' : 'Dilli');
}
export const DISTRICT_NAME = new Proxy({}, { get: (t, k) => (typeof k === 'string' ? k : undefined) });

// ------------------------------------------------------------------ surfaces
const URBAN = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 15]);
const tq = { t: 0, d: 0, px: 0, pz: 0, y: 0, s: -1, dist: 0 };
export const surf = { fly: false };
function footpathAt(x, z) {
  let r = 0;
  forSegsNear(x, z, 1, (s) => {
    const w = NET.SW[s], c = NET.WC[w]; if (c > 4 || NET.WF[w] & 8) return;
    projSeg(s, x, z, tq); if (tq.y > 0.3) return;
    const hw = NET.WHW[w], e = tq.dist - hw; if (e < 0) { r = -1; return false; }
    const fw = c <= 2 ? 3.2 : 2.4; if (e < fw && tq.t > 0.03 && tq.t < 0.97) r = 1;
  });
  return r > 0;
}
export function groundAt(x, z, curY = 0) {
  surf.fly = false;
  if (!NET.ready) return 0;
  const dk = deckAt(x, z, curY); if (dk > 0) { surf.fly = true; return dk; }
  const zn = zoneAt(x, z);
  if (zn === 13) { const ri = roadInfo(x, z, 0); if (ri.s >= 0 && ri.edge < 0.5) return 0; return -50; }
  if (URBAN.has(zn) && footpathAt(x, z)) return 0.16;
  return 0;
}
export function isLand(x, z) { return zoneAt(x, z) !== 13 || groundAt(x, z, 0) > -1; }
// keep elevated entities inside the deck barriers (flyovers, bridges, elevated roads)
export function railClamp(p, y) {
  if (y < 1.2 || !NET.ready) return false;
  let best = -1, bq = 0, bdist = 1e9;
  forSegsNear(p.x, p.z, 4, (s) => { const a = NET.SA[s], b = NET.SB[s]; if (NET.NE[a] < 0.35 && NET.NE[b] < 0.35) return; projSeg(s, p.x, p.z, tq); if (Math.abs(tq.y - y) > 2.6) return; if (tq.dist < bdist) { bdist = tq.dist; best = s; bq = tq.d; } });
  if (best < 0) return false;
  const lim = NET.WHW[NET.SW[best]] - 0.6; if (Math.abs(bq) <= lim) return false;
  // is the point covered by another deck segment (junction / merge)? then allow
  let covered = false; forSegsNear(p.x, p.z, 2, (s) => { if (s === best) return; const a = NET.SA[s], b = NET.SB[s]; if (NET.NE[a] < 0.35 && NET.NE[b] < 0.35) return; projSeg(s, p.x, p.z, tq); if (Math.abs(tq.y - y) < 2.6 && tq.dist < NET.WHW[NET.SW[s]] - 0.4) { covered = true; return false; } });
  if (covered) return false;
  projSeg(best, p.x, p.z, tq); const a = NET.SA[best], b = NET.SB[best], L = NET.SL[best];
  const lx = (NET.NZ[b] - NET.NZ[a]) / L, lz = -(NET.NX[b] - NET.NX[a]) / L; const sd = Math.sign(bq);
  p.x = tq.px + lx * sd * lim; p.z = tq.pz + lz * sd * lim; return true;
}
// march a ray; returns distance to first solid or maxD
export function rayWorld(ox, oy, oz, dx, dy, dz, maxD, step = 1.0) {
  for (let t = step; t < maxD; t += step) {
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
    if (y < 0.3 && y < groundAt(x, z, y) - 0.05) return t;
    if (cSolid(x, y, z)) return t;
  }
  return maxD;
}

// ------------------------------------------------------------------ roads / GPS helpers
export function gpsRoute(x, z, tx, tz) { return routePts(x, z, tx, tz); }
export function roadLabel(x, z) { const s = nearestSeg(x, z, 40); if (s < 0) return ''; return roadName(s) || CLS_NAME[NET.WC[NET.SW[s]]]; }
// a kerb-side point on the nearest drivable road to (x,z): {x,z,heading,s}
export function lanePt(x, z, o = {}) {
  const maxC = o.maxCls ?? 6; const s = nearestSeg(x, z, o.r || 300, (s) => { const w = NET.SW[s]; return NET.WC[w] <= maxC && NET.NE[NET.SA[s]] < 0.3 && NET.NE[NET.SB[s]] < 0.3 && NET.SL[s] > 8; });
  if (s < 0) return { x, z, heading: 0, s: -1 };
  projSeg(s, x, z, tq); const a = NET.SA[s], b = NET.SB[s], L = NET.SL[s]; let dx = (NET.NX[b] - NET.NX[a]) / L, dz = (NET.NZ[b] - NET.NZ[a]) / L;
  const w = NET.SW[s]; const oneway = NET.WF[w] & 1; let sd = tq.d >= 0 ? 1 : -1; if (!oneway && sd < 0) { dx = -dx; dz = -dz; sd = 1; }
  // left-hand traffic: the kerb lane is on the left of travel (dz,-dx)
  const hw = NET.WHW[w]; const off = (o.kerb ? hw - 1.2 : Math.min(hw * 0.5, 1.8)) * (oneway ? Math.sign(tq.d || 1) : 1);
  const lx = dz, lz = -dx; const t = clamp(tq.t, 0.15, 0.85); const px = NET.NX[a] + (NET.NX[b] - NET.NX[a]) * t, pz = NET.NZ[a] + (NET.NZ[b] - NET.NZ[a]) * t;
  const along = o.along || 0;
  return { x: px + lx * off + dx * along, z: pz + lz * off + dz * along, heading: Math.atan2(dx, dz), s };
}
// footpath point beside the nearest road (for NPCs / markers)
export function walkPt(x, z) {
  const s = nearestSeg(x, z, 200, (s) => NET.WC[NET.SW[s]] <= 6 && NET.NE[NET.SA[s]] < 0.3 && NET.NE[NET.SB[s]] < 0.3); if (s < 0) return { x, z };
  projSeg(s, x, z, tq); const a = NET.SA[s], b = NET.SB[s], L = NET.SL[s]; const lx = (NET.NZ[b] - NET.NZ[a]) / L, lz = -(NET.NX[b] - NET.NX[a]) / L;
  const sd = tq.d >= 0 ? 1 : -1, off = NET.WHW[NET.SW[s]] + 1.6; return { x: tq.px + lx * sd * off, z: tq.pz + lz * sd * off, s };
}

// ------------------------------------------------------------------ build
export async function buildCity(scene, progress = () => { }) {
  buildMaterials(Math.min(G.renderer ? G.renderer.capabilities.getMaxAnisotropy() : 8, Math.max(4, G.q.aniso || 4)), G.q.tier === 'high' || G.q.tier === 'ultra');
  MAT.build = M.paint; MAT.lamp = M.lamp;
  progress(0.04, 'Dilli ka naksha load ho raha hai (OpenStreetMap)…');
  await loadNet((p, m) => progress(0.04 + p * 0.3, m));
  initZoneNames(); indexPlaces();
  Object.assign(BOUNDS, { x0: META.x0 + 20, x1: META.x1 - 20, z0: META.z0 + 20, z1: META.z1 - 20 });
  Object.assign(MAPI, { x0: META.x0, z0: META.z0, w: META.x1 - META.x0, h: META.z1 - META.z0 });
  if (!META.landmarks.some(l => l[0] === 'daggun')) META.landmarks.push(['daggun', 'Daggun Farmhouse', ISLAND.x, ISLAND.z, 150, true]);
  initTileMats(R.waterMat); buildIndianMaterials();
  // snap POIs onto real footpaths
  for (const k in POI) { if (k === 'mansion' || k === 'seaface') continue; const p = walkPt(POI[k].x, POI[k].z); POI[k].x = p.x; POI[k].z = p.z; }
  // street food from OSM (dhabas, chaat, chai) — interactable at the stall location
  FOOD.length = 0; for (const f of (META.pois.food || [])) { const n = f[0] || 'Dhaba'; FOOD.push({ x: f[1], z: f[2], name: n.length > 26 ? n.slice(0, 26) : n }); }
  initWorld(scene);
  progress(0.4, 'Purani Dilli se Nai Dilli tak imaaratein ban rahi hain…');
  const sp = G.spawnAt || POI.station;
  await warmWorld(sp.x, sp.z, Math.min(900, G.q.fogFar * 0.9), (p) => progress(0.4 + p * 0.48, 'Imaaratein ban rahi hain… ' + Math.round(p * 100) + '%'));
  const mapCanvas = await drawMap();
  return { mapCanvas, glows: [] };
}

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
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
}

// ------------------------------------------------------------------ map image (whole Delhi, vector roads)
const ROADC = ['#ffb02e', '#ffcf5a', '#f2f2f2', '#dcdcdc', '#c4c4c4', '#a8a8b0', '#8a8a96', '#8a8a96'];
const ROADW = [5, 4, 3, 2.4, 1.8, 1.3, 0.9, 0.8];
async function drawMap() {
  const MW = G.q.tier === 'lite' || G.q.tier === 'low' ? 2560 : 3584;
  const s = MW / MAPI.w; MAPI.s = s; const W = MW, H = Math.round(MAPI.h * s);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  const X = (x) => (x - MAPI.x0) * s, Z = (z) => (z - MAPI.z0) * s;
  c.fillStyle = '#343842'; c.fillRect(0, 0, W, H);
  // land-use raster (25 m): Yamuna, Ridge forest, parks, airport, colonies…
  try { const img = new Image(); img.src = 'assets/delhi/zones.png'; await img.decode(); c.imageSmoothingEnabled = true; c.drawImage(img, 0, 0, W, H); } catch (e) { console.warn('zones.png', e); }
  // roads: minor first, majors on top
  const { SA, SB, SW, WC, NX, NZ } = NET; c.lineCap = 'round';
  for (let cls = 7; cls >= 0; cls--) {
    c.strokeStyle = ROADC[cls]; c.lineWidth = Math.max(0.6, ROADW[cls] * (cls <= 2 ? 1 : 0.7)); c.globalAlpha = cls >= 5 ? 0.55 : 1; c.beginPath();
    for (let i = 0; i < NET.nseg; i++) { if (WC[SW[i]] !== cls) continue; c.moveTo(X(NX[SA[i]]), Z(NZ[SA[i]])); c.lineTo(X(NX[SB[i]]), Z(NZ[SB[i]])); }
    c.stroke();
  }
  c.globalAlpha = 1;
  // metro lines
  for (const r of NET.rails) { c.strokeStyle = r.kind ? (r.colour || '#2de2c8') : '#6a5a4a'; c.lineWidth = r.kind ? 2.4 : 1.6; c.setLineDash(r.kind ? [] : [4, 3]); c.beginPath(); for (let i = 0; i < r.n; i++) { const x = X(r.pts[i * 3]), z = Z(r.pts[i * 3 + 2]); i ? c.lineTo(x, z) : c.moveTo(x, z); } c.stroke(); }
  c.setLineDash([]);
  // landmark labels
  // landmark dots only — names are drawn as crisp vector labels by the map UI
  for (const [, , x, z] of META.landmarks) { c.fillStyle = '#ffb02e'; c.beginPath(); c.arc(X(x), Z(z), 2.5, 0, 7); c.fill(); }
  return cv;
}
