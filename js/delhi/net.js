// Delhi road + rail network built from OpenStreetMap (© OpenStreetMap contributors, ODbL).
// Typed-array graph (≈230k nodes / 295k segments), spatial grid, A* GPS, flyover deck heights,
// lane geometry for AI traffic and sidewalks for pedestrians.
export const NET = { ready: false };
export const META = {};
const BASE = 'assets/delhi/';

// road classes: 0 motorway 1 trunk 2 primary 3 secondary 4 tertiary 5 unclassified 6 residential 7 living/service
export const CLS_NAME = ['Expressway', 'Highway', 'Main Road', 'Marg', 'Road', 'Road', 'Gali', 'Gali'];
const DEF_LANES_2W = [6, 4, 4, 4, 2, 2, 2, 1];
const DEF_LANES_1W = [3, 3, 2, 2, 2, 1, 1, 1];
const LANE_W = [3.6, 3.5, 3.4, 3.3, 3.2, 3.0, 2.9, 2.6];
export const CLS_SPEED = [27, 22, 16, 14, 12, 10, 8, 6];      // m/s cruising for AI
const CELL = 64;

export async function loadNet(progress = () => { }) {
  const [meta, rb, tb] = await Promise.all([
    fetch(BASE + 'meta.json').then(r => r.json()),
    fetch(BASE + 'roads.bin').then(r => r.arrayBuffer()),
    fetch(BASE + 'rails.bin').then(r => r.arrayBuffer()),
  ]);
  Object.assign(META, meta);
  progress(0.08, 'Dilli ki sadkein jod rahe hain…');
  parseRoads(rb); parseRails(tb);
  NET.ready = true;
  return NET;
}

function parseRoads(buf) {
  const dv = new DataView(buf); let o = 4;
  const nn = dv.getUint32(o, true); o += 4; const nw = dv.getUint32(o, true); o += 4;
  const xi = new Int32Array(buf.slice(o, o + nn * 4)); o += nn * 4;
  const zi = new Int32Array(buf.slice(o, o + nn * 4)); o += nn * 4;
  const ei = new Int16Array(buf.slice(o, o + nn * 2)); o += nn * 2;
  const NX = new Float32Array(nn), NZ = new Float32Array(nn), NE = new Float32Array(nn);
  for (let i = 0; i < nn; i++) { NX[i] = xi[i] / 10; NZ[i] = zi[i] / 10; NE[i] = ei[i] / 100; }
  // ways
  const WC = new Uint8Array(nw), WF = new Uint8Array(nw), WL = new Uint8Array(nw), WY = new Int8Array(nw), WN = new Uint16Array(nw), WHW = new Float32Array(nw), WLN = new Uint8Array(nw);
  const wayNodes = []; let nseg = 0;
  for (let w = 0; w < nw; w++) {
    const c = dv.getUint8(o), f = dv.getUint8(o + 1), l = dv.getUint8(o + 2), ly = dv.getInt8(o + 3), nm = dv.getUint16(o + 4, true), n = dv.getUint16(o + 6, true); o += 8;
    const ids = new Uint32Array(buf.slice(o, o + n * 4)); o += n * 4;
    WC[w] = c; WF[w] = f; WY[w] = ly; WN[w] = nm;
    const oneway = f & 1; let lanes = l || (oneway ? DEF_LANES_1W[c] : DEF_LANES_2W[c]);
    if (f & 8) lanes = Math.min(lanes, oneway ? 2 : 2);
    WL[w] = lanes; WLN[w] = oneway ? lanes : Math.max(1, lanes >> 1);
    WHW[w] = lanes * LANE_W[c] / 2 + (c <= 2 && !oneway ? 0.6 : 0);
    wayNodes.push(ids); nseg += n - 1;
  }
  const SA = new Uint32Array(nseg), SB = new Uint32Array(nseg), SW = new Uint32Array(nseg);
  let s = 0;
  for (let w = 0; w < nw; w++) { const ids = wayNodes[w]; for (let k = 1; k < ids.length; k++) { SA[s] = ids[k - 1]; SB[s] = ids[k]; SW[s] = w; s++; } }
  // node -> segments (CSR)
  const deg = new Uint32Array(nn + 1);
  for (let i = 0; i < nseg; i++) { deg[SA[i]]++; deg[SB[i]]++; }
  const off = new Uint32Array(nn + 1); for (let i = 0; i < nn; i++) off[i + 1] = off[i] + deg[i];
  const adj = new Uint32Array(off[nn]); const fill = off.slice(0, nn);
  for (let i = 0; i < nseg; i++) { adj[fill[SA[i]]++] = i; adj[fill[SB[i]]++] = i; }
  // node half-width (max of touching ways) — used for junction discs + sidewalk trimming
  const NHW = new Float32Array(nn);
  for (let i = 0; i < nseg; i++) { const h = WHW[SW[i]]; if (h > NHW[SA[i]]) NHW[SA[i]] = h; if (h > NHW[SB[i]]) NHW[SB[i]] = h; }
  // segment length
  const SL = new Float32Array(nseg); for (let i = 0; i < nseg; i++) SL[i] = Math.hypot(NX[SB[i]] - NX[SA[i]], NZ[SB[i]] - NZ[SA[i]]) || 0.01;
  // spatial grid over segments (padded by half width)
  const gx0 = META.x0, gz0 = META.z0, GW = Math.ceil((META.x1 - META.x0) / CELL), GH = Math.ceil((META.z1 - META.z0) / CELL);
  const cnt = new Uint32Array(GW * GH + 1);
  const cellsOf = (i, cb) => {
    const a = SA[i], b = SB[i], pad = WHW[SW[i]] + 3;
    const x0 = Math.max(0, Math.floor((Math.min(NX[a], NX[b]) - pad - gx0) / CELL)), x1 = Math.min(GW - 1, Math.floor((Math.max(NX[a], NX[b]) + pad - gx0) / CELL));
    const z0 = Math.max(0, Math.floor((Math.min(NZ[a], NZ[b]) - pad - gz0) / CELL)), z1 = Math.min(GH - 1, Math.floor((Math.max(NZ[a], NZ[b]) + pad - gz0) / CELL));
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) cb(cz * GW + cx);
  };
  for (let i = 0; i < nseg; i++) cellsOf(i, (c) => cnt[c + 1]++);
  for (let c = 0; c < GW * GH; c++) cnt[c + 1] += cnt[c];
  const items = new Uint32Array(cnt[GW * GH]); const cf = cnt.slice(0, GW * GH);
  for (let i = 0; i < nseg; i++) cellsOf(i, (c) => { items[cf[c]++] = i; });
  Object.assign(NET, { nn, nw, nseg, NX, NZ, NE, NHW, WC, WF, WL, WLN, WY, WN, WHW, SA, SB, SW, SL, off, adj, wayNodes, grid: { off: cnt, items, GW, GH } });
}

function parseRails(buf) {
  const dv = new DataView(buf); let o = 4; const n = dv.getUint32(o, true); o += 4;
  const lines = [];
  for (let k = 0; k < n; k++) {
    const kind = dv.getUint8(o), fl = dv.getUint8(o + 1), np = dv.getUint16(o + 2, true);
    let col = ''; for (let c = 0; c < 7; c++) { const ch = dv.getUint8(o + 4 + c); if (ch) col += String.fromCharCode(ch); }
    o += 11;
    const xy = new Int32Array(buf.slice(o, o + np * 8)); o += np * 8;
    const ev = new Int16Array(buf.slice(o, o + np * 2)); o += np * 2;
    const pts = new Float32Array(np * 3);
    for (let i = 0; i < np; i++) { pts[i * 3] = xy[i * 2] / 10; pts[i * 3 + 1] = ev[i] / 100; pts[i * 3 + 2] = xy[i * 2 + 1] / 10; }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < np; i++) { x0 = Math.min(x0, pts[i * 3]); x1 = Math.max(x1, pts[i * 3]); z0 = Math.min(z0, pts[i * 3 + 2]); z1 = Math.max(z1, pts[i * 3 + 2]); }
    lines.push({ kind, bridge: !!(fl & 1), tunnel: !!(fl & 2), colour: col || (kind ? '#9aa0a8' : ''), pts, n: np, bb: [x0, z0, x1, z1] });
  }
  NET.rails = lines;
}

// ------------------------------------------------------------------ spatial queries
const seen = { s: new Uint32Array(0), st: 1 };
export function forSegsNear(x, z, r, cb) {
  const { GW, GH, off, items } = NET.grid;
  const cx0 = Math.max(0, Math.floor((x - r - META.x0) / CELL)), cx1 = Math.min(GW - 1, Math.floor((x + r - META.x0) / CELL));
  const cz0 = Math.max(0, Math.floor((z - r - META.z0) / CELL)), cz1 = Math.min(GH - 1, Math.floor((z + r - META.z0) / CELL));
  if (seen.s.length !== NET.nseg) seen.s = new Uint32Array(NET.nseg);
  const st = ++seen.st;
  for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
    const c = cz * GW + cx;
    for (let k = off[c]; k < off[c + 1]; k++) { const s = items[k]; if (seen.s[s] === st) continue; seen.s[s] = st; if (cb(s) === false) return; }
  }
}
// projection of point on segment: writes Q = {t, d (signed lateral, + = left of a→b), px, pz, y}
export const Q = { t: 0, d: 0, px: 0, pz: 0, y: 0, s: -1 };
export function projSeg(s, x, z, out = Q) {
  const a = NET.SA[s], b = NET.SB[s]; const ax = NET.NX[a], az = NET.NZ[a];
  const ex = NET.NX[b] - ax, ez = NET.NZ[b] - az, L = NET.SL[s];
  let t = ((x - ax) * ex + (z - az) * ez) / (L * L); t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = ax + ex * t, pz = az + ez * t;
  const dx = x - px, dz = z - pz; // left of direction (dx,dz) is (dz,-dx) in this game
  const lx = ez / L, lz = -ex / L;
  out.t = t; out.px = px; out.pz = pz; out.d = dx * lx + dz * lz; out.dist = Math.hypot(dx, dz);
  out.y = NET.NE[a] + (NET.NE[b] - NET.NE[a]) * t; out.s = s;
  return out;
}
const tmpQ = { t: 0, d: 0, px: 0, pz: 0, y: 0, s: -1, dist: 0 };
export function nearestSeg(x, z, maxR = 200, filter = null) {
  let best = -1, bd = 1e18, by = 0;
  for (let r = 32; r <= maxR * 2; r *= 2) {
    forSegsNear(x, z, Math.min(r, maxR), (s) => {
      if (filter && !filter(s)) return;
      projSeg(s, x, z, tmpQ); const d = tmpQ.dist - NET.WHW[NET.SW[s]] * 0.2; if (d < bd) { bd = d; best = s; by = tmpQ.y; }
    });
    if (best >= 0 || r >= maxR) break;
  }
  return best;
}
// elevated deck height under (x,z) reachable from curY (-1 if none)
export function deckAt(x, z, curY) {
  if (!NET.ready) return -1;
  let best = -1;
  forSegsNear(x, z, 2, (s) => {
    const a = NET.SA[s], b = NET.SB[s]; if (NET.NE[a] < 0.35 && NET.NE[b] < 0.35) return;
    projSeg(s, x, z, tmpQ); const hw = NET.WHW[NET.SW[s]] + 0.6;
    if (tmpQ.dist > hw) return;
    // the ends of a segment are open — round joints are covered by neighbour segments
    if ((tmpQ.t <= 0 || tmpQ.t >= 1) && tmpQ.dist > hw * 0.98) return;
    const y = tmpQ.y; if (y < 0.35) return;
    if (y <= curY + 1.4 && y > best) best = y;
  });
  return best;
}
// on-road test (for groundAt kerbs, peds, spawning)
export function roadInfo(x, z, y = 0) {
  let best = -1, bd = 1e9, lat = 0, by = 0;
  forSegsNear(x, z, 2, (s) => {
    projSeg(s, x, z, tmpQ); if (Math.abs(tmpQ.y - y) > 3) return;
    const e = tmpQ.dist - NET.WHW[NET.SW[s]]; if (e < bd) { bd = e; best = s; lat = tmpQ.d; by = tmpQ.y; }
  });
  return { s: best, edge: bd, lat, y: by };
}
// sidewalk height: true if (x,z) is on the raised footpath strip of a bigger urban road
export function onFootpath(x, z) {
  let r = false;
  forSegsNear(x, z, 1, (s) => {
    const w = NET.SW[s], c = NET.WC[w]; if (c > 4 || NET.WF[w] & 10) return;
    projSeg(s, x, z, tmpQ); if (tmpQ.y > 0.3) return;
    const hw = NET.WHW[w], e = tmpQ.dist - hw; if (e < 0) { r = false; return false; }
    if (e < 2.6 && tmpQ.t > 0.02 && tmpQ.t < 0.98) r = true;
  });
  return r;
}

// ------------------------------------------------------------------ routing
export function wayOf(s) { return NET.SW[s]; }
export function otherEnd(s, n) { return NET.SA[s] === n ? NET.SB[s] : NET.SA[s]; }
export function canTravel(s, from) { const w = NET.SW[s]; return !(NET.WF[w] & 1) || NET.SA[s] === from; }
export function segsAt(n) { return NET.adj.subarray(NET.off[n], NET.off[n + 1]); }
export function nearestNodeTo(x, z, filter) {
  const s = nearestSeg(x, z, 600, filter); if (s < 0) return 0;
  const a = NET.SA[s], b = NET.SB[s];
  return Math.hypot(NET.NX[a] - x, NET.NZ[a] - z) < Math.hypot(NET.NX[b] - x, NET.NZ[b] - z) ? a : b;
}
// binary heap A* over nodes; returns node list
let D = null, PR = null, ST = null, stamp = 0;
export function findPath(a, b, maxIter = 120000, opts = {}) {
  const n = NET.nn; if (!D) { D = new Float32Array(n); PR = new Int32Array(n); ST = new Uint32Array(n); }
  stamp++; const NX = NET.NX, NZ = NET.NZ, bx = NX[b], bz = NZ[b];
  const heapN = [], heapF = [];
  const push = (id, f) => { heapN.push(id); heapF.push(f); let i = heapN.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heapF[p] <= heapF[i]) break; [heapN[p], heapN[i]] = [heapN[i], heapN[p]]; [heapF[p], heapF[i]] = [heapF[i], heapF[p]]; i = p; } };
  const pop = () => { const top = heapN[0]; const ln = heapN.pop(), lf = heapF.pop(); if (heapN.length) { heapN[0] = ln; heapF[0] = lf; let i = 0; for (; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heapN.length && heapF[l] < heapF[m]) m = l; if (r < heapN.length && heapF[r] < heapF[m]) m = r; if (m === i) break; [heapN[m], heapN[i]] = [heapN[i], heapN[m]]; [heapF[m], heapF[i]] = [heapF[i], heapF[m]]; i = m; } } return top; };
  const g = (id) => ST[id] === stamp ? D[id] : 1e30;
  D[a] = 0; PR[a] = -1; ST[a] = stamp; push(a, 0);
  const vmax = 27; let it = 0; const ignoreOneway = !!opts.foot;
  while (heapN.length && it++ < maxIter) {
    const u = pop(); if (u === b) break; const gu = D[u];
    for (let k = NET.off[u]; k < NET.off[u + 1]; k++) {
      const s = NET.adj[k]; if (!ignoreOneway && !canTravel(s, u)) continue;
      const v = NET.SA[s] === u ? NET.SB[s] : NET.SA[s]; const w = NET.SW[s];
      const cost = NET.SL[s] / CLS_SPEED[NET.WC[w]] * (NET.WC[w] >= 6 ? 1.5 : 1);
      const nd = gu + cost; if (nd < g(v)) { D[v] = nd; PR[v] = u; ST[v] = stamp; push(v, nd + Math.hypot(NX[v] - bx, NZ[v] - bz) / vmax); }
    }
  }
  if (ST[b] !== stamp) return null;
  const out = [b]; let k = b; while (PR[k] >= 0 && out.length < 20000) { k = PR[k]; out.push(k); }
  return out.reverse();
}
export function routePts(x, z, tx, tz) {
  if (!NET.ready) return [[x, z], [tx, tz]];
  const a = nearestNodeTo(x, z), b = nearestNodeTo(tx, tz);
  const p = findPath(a, b); const pts = [[x, z]];
  if (p) for (const id of p) pts.push([NET.NX[id], NET.NZ[id]]);
  pts.push([tx, tz]); return pts;
}
export function segBetween(a, b) { for (let k = NET.off[a]; k < NET.off[a + 1]; k++) { const s = NET.adj[k]; if (otherEnd(s, a) === b) return s; } return -1; }
export function roadName(s) { const w = NET.SW[s]; return META.names[NET.WN[w]] || ''; }

// ------------------------------------------------------------------ zone raster (from tiles meta; filled by tile loader)
export const ZONES = new Map(); // "i,j" -> Uint8Array(1600)
export function zoneAt(x, z) {
  const ts = META.ts, i = Math.floor((x - META.x0) / ts), j = Math.floor((z - META.z0) / ts);
  const zr = ZONES.get(i + ',' + j); if (!zr) return 0;
  const n = ts / META.zr, ci = Math.floor((x - META.x0 - i * ts) / META.zr), cj = Math.floor((z - META.z0 - j * ts) / META.zr);
  return zr[Math.min(n - 1, cj) * n + Math.min(n - 1, ci)];
}
export const ZN = {}; // zone name -> code (filled after load)
export function initZoneNames() { Object.assign(ZN, META.zones); }
