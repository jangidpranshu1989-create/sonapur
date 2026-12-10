// City facade: keeps the API the rest of the game uses (ground, collision, POIs, GPS, areas)
// backed by the handcrafted Sonapur open world (js/world/*): city, mall, village, highway, airport.
import * as THREE from 'three';
import { canvasTex, clamp } from './toon.js';
import { G } from './state.js';
import { M, buildMaterials } from './mats.js';
import { R } from './render.js';
import { NET, META, loadNet, deckAt, projSeg, forSegsNear, nearestSeg, routePts, zoneAt, initZoneNames, roadInfo, CLS_NAME, roadName } from './world/net.js';
import { addBox as cAddBox, addCircle as cAddCircle, collideWorld as cCollide, solidAt as cSolid } from './world/collide.js';
import { initWorld, WORLD } from './world/world.js';
import { NAMED, FARMHOUSE, FOOT, AIR, relocate } from './world/layout.js';

export const WATER_Y = -0.15;
export const BOUNDS = { x0: -2650, x1: 2950, z0: -850, z1: 850 };
export const MAPI = { x0: -2700, z0: -900, w: 5700, h: 1800, s: 0.5 };
export const addBox = cAddBox, addCircle = cAddCircle, collideWorld = cCollide, solidAt = cSolid;
export const MAT = {};

// ------------------------------------------------------------------ points of interest (Sonapur)
// Positions are local metres from Gandhi Park (x east, z south); snapped to the nearest footpath on load.
export const POI = {
  station: { x: 0, z: -540, name: 'Sonapur Junction Railway Station', color: '#ffffff' },
  home: { x: -300, z: 330, name: 'Rathore Niwas, Model Colony (Ghar)', color: '#2de2c8' },
  garage: { x: -560, z: -168, name: 'Kabir Motors, Ring Road', color: '#ffb02e' },
  stall: { x: -380, z: 16, name: "Maa ka Tiffin — Sadar Bazaar", color: '#ffb02e' },
  gunshop: { x: -150, z: -470, name: 'Shastra Bhandar, Station Road', color: '#c9ff5c' },
  hospital: { x: 100, z: -307, name: 'Sonapur Civil Hospital', color: '#ff6b9a' },
  police: { x: -100, z: -307, name: 'Kotwali Police Station', color: '#7ad1ff' },
  times: { x: 300, z: -467, name: 'Sonapur Times Tower, CBD', color: '#ffb02e' },
  college: { x: -300, z: -307, name: 'Sonapur Degree College', color: '#ffb02e' },
  docks: { x: -1640, z: -40, name: 'Rampur Anaaj Mandi', color: '#ffb02e' },
  seaface: { x: 300, z: 240, name: 'Gandhi Park', color: '#ffb02e' },
  warehouse: { x: 1000, z: 220, name: 'Daggun Godown, Industrial Area', color: '#ff3d7f' },
  islandGate: { x: -2200, z: 400, name: 'Daggun Farmhouse Gate', color: '#ff3d7f' },
  mansion: { x: FARMHOUSE.x, z: FARMHOUSE.z, name: 'Daggun Farmhouse', color: '#ff3d7f' },
  mall: { x: 300, z: -14, name: 'Phoenix Sonapur Mall', color: '#ffb02e' },
  airport: { x: 2000, z: 150, name: 'Sonapur International Airport', color: '#ffffff' },
  village: { x: -1820, z: 70, name: 'Rampur Gaon', color: '#ffb02e' },
};
export { relocate };
export const FOOD = [];
// Daggun's walled farmhouse on the edge of Rampur village
export const ISLAND = { x: FARMHOUSE.x, z: FARMHOUSE.z, r: FARMHOUSE.r };

// ------------------------------------------------------------------ areas (nearest OSM locality)
let placeGrid = null;
function indexPlaces() {
  placeGrid = new Map();
  for (const p of META.places || []) { const k = Math.floor(p[1] / 500) + ',' + Math.floor(p[2] / 500); let l = placeGrid.get(k); if (!l) placeGrid.set(k, l = []); l.push(p); }
}
const RANK = { town: 1.6, village: 1.3, suburb: 1.0, quarter: 0.95, neighbourhood: 0.8, village: 0.9, town: 1.1, locality: 0.6, hamlet: 0.5 };
export function areaAt(x, z) {
  if (!placeGrid) { if (!META.places) return ''; indexPlaces(); }
  const ci = Math.floor(x / 500), cj = Math.floor(z / 500); let best = null, bd = 900;
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) for (const p of placeGrid.get(i + ',' + j) || []) { const d = Math.hypot(p[1] - x, p[2] - z) / (RANK[p[3]] || 0.7); if (d < bd) { bd = d; best = p; } }
  return best ? best[0] : (zoneAt(x, z) === 13 ? 'Rampur Talab' : 'Sonapur');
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
    const fw = FOOT[c] || 0; if (e < fw && tq.t > 0.03 && tq.t < 0.97) r = 1;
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
  progress(0.04, 'Sonapur ka naksha taiyaar ho raha hai…');
  await loadNet((p, m) => progress(0.04 + p * 0.06, m));
  initZoneNames(); indexPlaces();
  for (const k in POI) { if (k === 'mansion' || k === 'seaface') continue; const p = walkPt(POI[k].x, POI[k].z); POI[k].x = p.x; POI[k].z = p.z; }
  FOOD.length = 0; for (const f of (META.pois.food || [])) FOOD.push({ x: f[1], z: f[2], name: f[0] });
  await initWorld(scene, (p, m) => progress(0.1 + p * 0.8, m));
  addSigns(scene);
  const mapCanvas = await drawMap();
  return { mapCanvas, glows: WORLD.lampPts };
}
// big illuminated name boards in front of landmarks (IBD3D style)
const SIGNS = [
  ['mall', 'PHOENIX SONAPUR MALL', 'SHOPPING · FOOD COURT · PVR', '#111111', '#ffd200', 12, 2.4, 300, -10, 0],
  ['cinema', 'PVR SONAPUR', 'MULTIPLEX · 6 SCREENS', '#1a1a1a', '#ff3d3d', 8, 1.8, 500, -10, 0],
  ['station', 'सोनापुर जंक्शन  SONAPUR JN', 'INDIAN RAILWAYS', '#ffd400', '#111111', 14, 2.2, 0, -545, 0],
  ['hospital', '+ CIVIL HOSPITAL SONAPUR', '24×7 EMERGENCY · आपातकालीन', '#ffffff', '#d4202a', 9, 1.8, 100, -312, Math.PI],
  ['police', 'KOTWALI POLICE STATION', 'SONAPUR POLICE · 112', '#1f3c88', '#ffffff', 8, 1.7, -100, -312, Math.PI],
  ['college', 'SONAPUR DEGREE COLLEGE', 'ESTD. 1962', '#6a1b2a', '#ffffff', 8, 1.7, -300, -312, Math.PI],
  ['airport', 'SONAPUR INTERNATIONAL AIRPORT', 'DEPARTURES · ARRIVALS', '#0d2c54', '#ffffff', 16, 2.4, 2000, 128, 0],
  ['dhaba', 'HIGHWAY KING DHABA', 'PURE VEG · 24 HOURS', '#7a1c10', '#ffd27a', 7, 1.6, 1220, -22, 0],
  ['village', 'RAMPUR GAON', 'स्वागत है · WELCOME', '#1e6b3a', '#ffffff', 6, 1.5, -1560, 104, -Math.PI / 2],
  ['busstand', 'SONAPUR ISBT', 'BUS ADDA', '#1a6e3a', '#ffffff', 7, 1.6, -150, -548, 0],
  ['hotel', 'TAJ SONAPUR', 'HOTEL · BANQUETS', '#2a2018', '#e8c27a', 7, 1.6, 500, -470, Math.PI],
];
function addSigns(scene) {
  for (const [, t, sub, bg, fg, w, h, x, z, ry] of SIGNS) {
    const m = makeSign(t, sub, bg, fg, w, h); m.position.set(x, 5.2, z); m.rotation.y = ry; scene.add(m);
    const back = m.clone(); back.rotation.y = ry + Math.PI; back.position.set(x - Math.sin(ry) * 0.06, 5.2, z - Math.cos(ry) * 0.06); scene.add(back);
    for (const sd of [-1, 1]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5.2 - h / 2, 8), M.metal || new THREE.MeshStandardMaterial({ color: '#666' })); post.position.set(x + Math.cos(ry) * sd * (w / 2 - 0.3), (5.2 - h / 2) / 2, z - Math.sin(ry) * sd * (w / 2 - 0.3)); scene.add(post); }
  }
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

// ------------------------------------------------------------------ map image (vector roads over the zone raster)
const ROADC = ['#ffb02e', '#ffcf5a', '#f2f2f2', '#dcdcdc', '#c4c4c4', '#b8a888', '#9a9aa6', '#a08c6a'];
const ROADW = [12, 11, 8, 7, 6, 3.5, 3, 2.6];
const ZCOL = { 0: '#5d6a48', 1: '#6b6a64', 2: '#666670', 3: '#6e6a66', 4: '#6c665e', 7: '#7a6a50', 8: '#65625c', 9: '#646a5e', 10: '#3f6a34', 11: '#3a5a30', 12: '#7a7a40', 13: '#2a5a7a', 14: '#5a5e58' };
async function drawMap() {
  const s = 0.5; MAPI.s = s; const W = Math.round(MAPI.w * s), H = Math.round(MAPI.h * s);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  const X = (x) => (x - MAPI.x0) * s, Z = (z) => (z - MAPI.z0) * s;
  const img = c.createImageData(W, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const zn = zoneAt(MAPI.x0 + i / s, MAPI.z0 + j / s); const col = ZCOL[zn] || ZCOL[0]; const o = (j * W + i) * 4; img.data[o] = parseInt(col.slice(1, 3), 16); img.data[o + 1] = parseInt(col.slice(3, 5), 16); img.data[o + 2] = parseInt(col.slice(5, 7), 16); img.data[o + 3] = 255; }
  c.putImageData(img, 0, 0);
  // runway + apron
  c.fillStyle = '#3a3a3e'; c.fillRect(X(AIR.rwx0), Z(AIR.rwz - AIR.rww / 2), (AIR.rwx1 - AIR.rwx0) * s, AIR.rww * s); c.fillStyle = '#8a8a88'; c.fillRect(X(1700), Z(-276), 720 * s, 246 * s);
  const { SA, SB, SW, WC, NX, NZ } = NET; c.lineCap = 'round';
  for (let cls = 7; cls >= 0; cls--) {
    c.strokeStyle = ROADC[cls]; c.lineWidth = Math.max(1, ROADW[cls] * s * 1.6); c.beginPath();
    for (let i = 0; i < NET.nseg; i++) { if (WC[SW[i]] !== cls) continue; c.moveTo(X(NX[SA[i]]), Z(NZ[SA[i]])); c.lineTo(X(NX[SB[i]]), Z(NZ[SB[i]])); }
    c.stroke();
  }
  for (const [, , x, z] of META.landmarks) { c.fillStyle = '#ffb02e'; c.beginPath(); c.arc(X(x), Z(z), 3, 0, 7); c.fill(); }
  return cv;
}
