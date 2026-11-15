// Mainland region east of Sonapur: NH-48 expressway with two flyover interchanges, Ring Road,
// Kesar Nagar (glass IT city), Rajgarh (old Rajasthani city + fort), cantonment, central jail,
// toll plaza, dhaba, petrol pump, villages, farmland, power pylons. Also the unified road graph
// (GPS + highway traffic AI).
import * as THREE from 'three';
import { G } from './state.js';
import { clamp, angDiff, colorize, norm } from './toon.js';
import { M, worldUV } from './mats.js';
import { addBox, addCircle, rp, N, COAST, BRIDGE } from './city.js';
import { REGION, EXP, RING, BYP, RJ, KN, SVC, SVC_HW, DECKS, deckY, rjX, rjZ, knX, knZ } from './world.js';

// ================================================================ ROAD GRAPH
export const GRAPH = { nodes: [], edges: [], out: [], built: false };
const nkey = new Map();
function node(x, z) { const k = Math.round(x) + ',' + Math.round(z); if (nkey.has(k)) return nkey.get(k); const id = GRAPH.nodes.length; GRAPH.nodes.push({ x, z, id }); GRAPH.out.push([]); nkey.set(k, id); return id; }
function edge(ax, az, bx, bz, o) {
  const a = node(ax, az), b = node(bx, bz); const A = GRAPH.nodes[a], B = GRAPH.nodes[b];
  const e = { a, b, len: Math.hypot(B.x - A.x, B.z - A.z), lanes: o.lanes || [3.1], oneway: !!o.oneway, speed: o.speed || 13, hw: o.hw || 8, kind: o.kind || 'road', elev: !!o.elev, id: GRAPH.edges.length };
  GRAPH.edges.push(e); GRAPH.out[a].push({ e, to: b, fwd: true }); if (!e.oneway) GRAPH.out[b].push({ e, to: a, fwd: false });
  return e;
}
function chain(pts, o) { for (let i = 1; i < pts.length; i++) edge(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], o); }
const LN = { exp: [3.5, 7.5], ring: [2.3, 6.3], rj: [3.0], byp: [3.0], svc: [0], kn: [2.3, 6.3] };
function interchange(d, W, E, endE, endW) {
  // elevated main carriageway W -> E, service roads one-way beneath on both sides (keep left)
  edge(W[0], W[1], E[0], E[1], { lanes: LN.exp, speed: 27, hw: d.hw, kind: 'exp', elev: true });
  const zn = d.z - SVC, zs = d.z + SVC, o = { lanes: LN.svc, oneway: true, speed: 11, hw: SVC_HW, kind: 'svc' };
  chain([W, [d.e0 - 6, zn], [d.cross, zn], endE || [d.e1 + 6, zn], ...(endE ? [] : [E])], o);
  chain([...(endW ? [endW] : [E, [d.e1 + 6, zs]]), [d.cross, zs], [d.e0 - 6, zs], W], o);
}
export function buildGraph() {
  if (GRAPH.built) return GRAPH; GRAPH.built = true;
  // Sonapur grid
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (i < N - 1) edge(rp(i), rp(j), rp(i + 1), rp(j), { kind: 'city', hw: 10 });
    if (j < N - 1) edge(rp(i), rp(j), rp(i), rp(j + 1), { kind: 'city', hw: 10 });
  }
  const z = EXP.z, [d1, d2] = [DECKS[1], DECKS[2]];
  const W1 = [d1.e0 - 40, z], E1 = [d1.e1 + 40, z], W2 = [d2.e0 - 40, z];
  chain([[EXP.x0, z], [1250, z], W1], { lanes: LN.exp, speed: 27, hw: EXP.hw, kind: 'exp' });
  interchange(d1, W1, E1);
  chain([E1, [2400, z], W2], { lanes: LN.exp, speed: 27, hw: EXP.hw, kind: 'exp' });
  interchange(d2, W2, [rjX(0), z], [rjX(0), z - SVC], [rjX(0), z + SVC]);
  // ring road (N-S), crossing under flyover 1 between the service roads
  chain([[RING.x, RING.z0], [RING.x, -400], [RING.x, z - SVC]], { lanes: LN.ring, speed: 18, hw: RING.hw, kind: 'ring' });
  edge(RING.x, z - SVC, RING.x, z + SVC, { lanes: LN.ring, speed: 10, hw: RING.hw, kind: 'ring' });
  chain([[RING.x, z + SVC], [RING.x, 400], [RING.x, 660], [RING.x, 1000], [RING.x, KN.z0]], { lanes: LN.ring, speed: 18, hw: RING.hw, kind: 'ring' });
  // bypass under flyover 2
  chain([[BYP.x, BYP.z0], [BYP.x, z - SVC]], { lanes: LN.byp, speed: 14, hw: BYP.hw, kind: 'byp' });
  edge(BYP.x, z - SVC, BYP.x, z + SVC, { lanes: LN.byp, speed: 9, hw: BYP.hw, kind: 'byp' });
  chain([[BYP.x, z + SVC], [BYP.x, BYP.z1]], { lanes: LN.byp, speed: 14, hw: BYP.hw, kind: 'byp' });
  edge(BYP.x, BYP.z0, rjX(0), rjZ(0), { lanes: LN.byp, speed: 13, hw: BYP.hw, kind: 'byp' });
  edge(BYP.x, BYP.z1, rjX(0), rjZ(6), { lanes: LN.byp, speed: 13, hw: BYP.hw, kind: 'byp' });
  // Rajgarh grid (column x0 split at the service-road merges)
  for (let i = 0; i < RJ.n; i++) for (let j = 0; j < RJ.n; j++) {
    if (i < RJ.n - 1) edge(rjX(i), rjZ(j), rjX(i + 1), rjZ(j), { lanes: LN.rj, hw: RJ.hw, kind: 'rj', speed: 11 });
    if (j < RJ.n - 1) {
      if (i === 0 && j === 2) chain([[rjX(0), rjZ(2)], [rjX(0), z - SVC], [rjX(0), z]], { lanes: LN.rj, hw: RJ.hw, kind: 'rj', speed: 10 });
      else if (i === 0 && j === 3) chain([[rjX(0), z], [rjX(0), z + SVC], [rjX(0), rjZ(4)]], { lanes: LN.rj, hw: RJ.hw, kind: 'rj', speed: 10 });
      else edge(rjX(i), rjZ(j), rjX(i), rjZ(j + 1), { lanes: LN.rj, hw: RJ.hw, kind: 'rj', speed: 11 });
    }
  }
  // Kesar Nagar grid
  for (let i = 0; i < KN.n; i++) for (let j = 0; j < KN.n; j++) {
    if (i < KN.n - 1) edge(knX(i), knZ(j), knX(i + 1), knZ(j), { lanes: LN.kn, hw: KN.hw, kind: 'kn', speed: 14 });
    if (j < KN.n - 1) edge(knX(i), knZ(j), knX(i), knZ(j + 1), { lanes: LN.kn, hw: KN.hw, kind: 'kn', speed: 14 });
  }
  return GRAPH;
}
export function nearestGraphNode(x, z, filter) {
  buildGraph(); let best = 0, bd = 1e18;
  for (const n of GRAPH.nodes) { if (filter && !filter(n)) continue; const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = n.id; } }
  return best;
}
export function graphPath(a, b) {
  buildGraph(); const n = GRAPH.nodes.length; const dist = new Float64Array(n).fill(1e18), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  dist[a] = 0; const B = GRAPH.nodes[b];
  const open = [a];
  while (open.length) {
    let bi = 0, bs = 1e18; for (let k = 0; k < open.length; k++) { const id = open[k], N2 = GRAPH.nodes[id]; const f = dist[id] + Math.hypot(N2.x - B.x, N2.z - B.z) * 0.9; if (f < bs) { bs = f; bi = k; } }
    const u = open.splice(bi, 1)[0]; if (done[u]) continue; done[u] = 1; if (u === b) break;
    for (const o of GRAPH.out[u]) { const w = o.e.len / (o.e.speed + 4); const nd = dist[u] + w * 14; if (nd < dist[o.to]) { dist[o.to] = nd; prev[o.to] = u; open.push(o.to); } }
  }
  if (prev[b] < 0 && a !== b) return [a, b];
  const out = [b]; let k = b; while (prev[k] >= 0) { k = prev[k]; out.unshift(k); } return out;
}
export function graphRoute(x, z, tx, tz) {
  buildGraph(); let tail = [];
  let gx = tx, gz = tz;
  if (tx < COAST - 5) { gx = rp(0); gz = BRIDGE.z; tail = [[COAST, BRIDGE.z], [BRIDGE.x1, BRIDGE.z]]; }
  const a = nearestGraphNode(x, z), b = nearestGraphNode(gx, gz);
  const pts = [[x, z]]; for (const id of graphPath(a, b)) { const n = GRAPH.nodes[id]; pts.push([n.x, n.z]); }
  return [...pts, ...tail, [tx, tz]];
}

// ================================================================ HIGHWAY TRAFFIC DRIVER
const leftOf = (dx, dz) => [dz, -dx];
export class GraphDriver {
  constructor(v, from, link, o = {}) {
    this.v = v; this.cur = from; this.link = link; this.laneIx = Math.floor(Math.random() * link.e.lanes.length);
    this.cruise = (o.cruise || link.e.speed) * (0.85 + Math.random() * 0.3); this.stuck = 0; this.rev = 0; this.honkT = 0; this.mode = 'traffic';
    this.wps = []; this.plan(link, from, o.t || 0);
  }
  ends(link, from) { const A = GRAPH.nodes[from], B = GRAPH.nodes[link.to]; const L = Math.hypot(B.x - A.x, B.z - A.z) || 1; return [A, B, (B.x - A.x) / L, (B.z - A.z) / L, L]; }
  plan(link, from, t0 = 0) {
    const [A, B, dx, dz, L] = this.ends(link, from); const [lx, lz] = leftOf(dx, dz); const lo = link.e.lanes[Math.min(this.laneIx, link.e.lanes.length - 1)];
    const ins = Math.min(L * 0.3, link.e.kind === 'svc' ? 4 : 12);
    const s0 = Math.max(ins, t0 * L);
    for (const s of [s0 + (L - s0) * 0.5, L - ins]) this.wps.push([A.x + dx * s + lx * lo, A.z + dz * s + lz * lo]);
    this.wps.push({ node: link.to, dx, dz });
  }
  next(nodeId, dx, dz) {
    const outs = GRAPH.out[nodeId].filter(o => { const B = GRAPH.nodes[o.to], A = GRAPH.nodes[nodeId]; const ex = B.x - A.x, ez = B.z - A.z, L = Math.hypot(ex, ez) || 1; return (ex / L) * dx + (ez / L) * dz > -0.7; });
    const list = outs.length ? outs : GRAPH.out[nodeId];
    let pickL = list[0];
    if (this.route && this.route.length) { const want = this.route.shift(); pickL = list.find(o => o.to === want) || pickL; }
    else { const w = list.map(o => { const B = GRAPH.nodes[o.to], A = GRAPH.nodes[nodeId]; const ex = (B.x - A.x), ez = (B.z - A.z), L = Math.hypot(ex, ez) || 1; const straight = (ex / L) * dx + (ez / L) * dz; return (straight > 0.9 ? 3 : 1) * (o.e.kind === 'city' && this.v.pos.x > 950 ? 0.15 : 1); }); let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let k = 0; k < list.length; k++) { r -= w[k]; if (r <= 0) { pickL = list[k]; break; } } }
    this.cur = nodeId; this.link = pickL; if (this.laneIx >= pickL.e.lanes.length) this.laneIx = pickL.e.lanes.length - 1;
    this.cruise = pickL.e.speed * (0.85 + Math.random() * 0.3);
    const A = GRAPH.nodes[nodeId]; const [, , ndx, ndz] = this.ends(pickL, nodeId); const [lx, lz] = leftOf(ndx, ndz); const lo = pickL.e.lanes[this.laneIx];
    this.wps.push([A.x + ndx * 6 + lx * lo, A.z + ndz * 6 + lz * lo]);
    this.plan(pickL, nodeId);
  }
  update(dt) {
    const v = this.v; if (v.dead) { v.drive(dt, { throttle: 0, steer: 0, brake: true }); return; }
    let guard = 0;
    while (this.wps.length && this.wps[0].node !== undefined && guard++ < 3) { const n = this.wps.shift(); this.next(n.node, n.dx, n.dz); }
    const wp = this.wps[0]; if (!wp) return;
    const dx = wp[0] - v.pos.x, dz = wp[1] - v.pos.z, d = Math.hypot(dx, dz);
    if (d < 6) { this.wps.shift(); return; }
    const want = Math.atan2(dx, dz); const ad = angDiff(v.heading, want);
    let steer = clamp(-ad * 2.4, -1, 1);
    let target = this.cruise * (Math.abs(ad) > 0.35 ? 0.5 : 1);
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    let block = 99, blocker = null; const look = 10 + Math.abs(v.speed) * 1.1;
    for (const o of G.vehicles) { if (o === v) continue; const ox = o.pos.x - v.pos.x, oz = o.pos.z - v.pos.z; const f = ox * fx + oz * fz; if (f < 0 || f > look) continue; const s = Math.abs(ox * fz - oz * fx); if (s < 2.4 && Math.abs(o.pos.y - v.pos.y) < 3 && f < block) { block = f; blocker = o; } }
    for (const a of G.actors) { if (a.dead || a.vehicle) continue; const ox = a.pos.x - v.pos.x, oz = a.pos.z - v.pos.z; const f = ox * fx + oz * fz; if (f < 0 || f > look) continue; const s = Math.abs(ox * fz - oz * fx); if (s < 1.8 && f < block) { block = f; blocker = a; } }
    if (block < 99) target = Math.min(target, Math.max(0, (block - 3) * 1.1));
    let throttle = clamp((target - v.speed) * 0.35, -1, 1), brake = target < 0.5 && v.speed > 0.5;
    if (blocker && (blocker === G.player || blocker === G.player?.vehicle) && block < 8) { this.honkT -= dt; if (this.honkT < 0) { this.honkT = 2 + Math.random() * 2; G.audio?.horn(v); } }
    if (Math.abs(v.speed) < 0.6 && target > 3) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt);
    if (this.stuck > 3) { this.rev = 1.2; this.stuck = 0; }
    if (this.rev > 0) { this.rev -= dt; throttle = -1; steer = -steer; brake = false; }
    v.drive(dt, { throttle, steer, brake });
  }
}
// pick a spawn point on a non-city edge between minD..maxD from (px,pz)
export function regionSpawn(px, pz, minD, maxD) {
  buildGraph();
  const cand = [];
  for (const e of GRAPH.edges) {
    if (e.kind === 'city' || e.elev) continue;
    const A = GRAPH.nodes[e.a], B = GRAPH.nodes[e.b]; const ex = B.x - A.x, ez = B.z - A.z, l2 = ex * ex + ez * ez || 1;
    const tc = clamp(((px - A.x) * ex + (pz - A.z) * ez) / l2, 0, 1); if (Math.hypot(A.x + ex * tc - px, A.z + ez * tc - pz) < maxD) cand.push(e);
  }
  if (!cand.length) return null;
  for (let tries = 0; tries < 20; tries++) {
    const e = cand[Math.floor(Math.random() * cand.length)];
    const A = GRAPH.nodes[e.a], B = GRAPH.nodes[e.b];
    const t = 0.05 + Math.random() * 0.9; const x = A.x + (B.x - A.x) * t, z = A.z + (B.z - A.z) * t;
    const d = Math.hypot(x - px, z - pz); if (d < minD || d > maxD) continue;
    const fwd = e.oneway || Math.random() < 0.5; const from = fwd ? e.a : e.b; const link = GRAPH.out[from].find(o => o.e === e);
    if (!link) continue;
    const F = GRAPH.nodes[from], T = GRAPH.nodes[link.to]; const L = Math.hypot(T.x - F.x, T.z - F.z), dx = (T.x - F.x) / L, dz = (T.z - F.z) / L;
    const tt = fwd ? t : 1 - t; const lane = e.lanes[Math.floor(Math.random() * e.lanes.length)]; const [lx, lz] = leftOf(dx, dz);
    const sx = F.x + dx * L * tt + lx * lane, sz = F.z + dz * L * tt + lz * lane;
    if (G.vehicles.some(v => Math.hypot(v.pos.x - sx, v.pos.z - sz) < 12)) continue;
    return { x: sx, z: sz, heading: Math.atan2(dx, dz), from, link, t: tt, kind: e.kind };
  }
  return null;
}

// ================================================================ GEOMETRY
const BX = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
export function buildRegion(api) {
  const { scene, CH, solid, building, groundBox, mark, rooftop, trees, palms, lamps, addSign, r, B3, tint, makeSign, setDist } = api;
  buildGraph();
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  // ---- terrain base (mainland)
  {
    const w = REGION.x1 - REGION.x0 + 10, d = REGION.z1 - REGION.z0;
    const g = worldUV(new THREE.BoxGeometry(w, 8, d).translate(REGION.x0 - 5 + w / 2, -4, REGION.z0 + d / 2), 9);
    const m = new THREE.Mesh(colorize(norm(g), '#b9c09a'), M.grass); m.receiveShadow = true; scene.add(m);
    // strip linking Sonapur belt to mainland south of the old city (x 995..1000 seam)
    groundBox(997.5, 1700, 6, 1400, 0.02, 0.1, '#b9c09a', 'grass');
    // shoreline rocks along mainland south-west edge (z>1000 at x=1000)
    for (let zz = 1010; zz < REGION.z1; zz += 14) solid(new THREE.DodecahedronGeometry(3 + r() * 2.5, 0).translate(REGION.x0 - 4 + r() * 3, -0.6, zz), '#7d776c', REGION.x0, zz, 0.1);
  }
  const roadStrip = (x0, z0, x1, z1, hw) => {
    const alongX = Math.abs(z1 - z0) < Math.abs(x1 - x0);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; const L = alongX ? Math.abs(x1 - x0) + hw * 2 : Math.abs(z1 - z0) + hw * 2;
    groundBox(cx, cz, alongX ? L : hw * 2, alongX ? hw * 2 : L, 0.035, 0.1, '#ffffff', 'road');
  };
  const W = '#f4f1ff', Y = '#ffd25a';
  const lineAlong = (x0, z0, x1, z1, off, col, dash, y = 0.06) => {
    const alongX = Math.abs(z1 - z0) < Math.abs(x1 - x0); const a = alongX ? Math.min(x0, x1) : Math.min(z0, z1), b = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
    const c = alongX ? z0 : x0;
    if (!dash) { const m = (a + b) / 2, L = b - a; if (L <= 0) return; alongX ? mark(m, c + off, L, 0.16, col, y) : mark(c + off, m, 0.16, L, col, y); return; }
    for (let s = a + 2; s < b - 3; s += 12) alongX ? mark(s + 1.5, c + off, 3, 0.15, col, y) : mark(c + off, s + 1.5, 0.15, 3, col, y);
  };
  const lampRow = (x0, z0, x1, z1, hw, every = 55, y = 0) => {
    const alongX = Math.abs(z1 - z0) < Math.abs(x1 - x0); const a = alongX ? Math.min(x0, x1) : Math.min(z0, z1), b = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
    for (let s = a + every / 2; s < b - 10; s += every) {
      if (alongX) { lamps.push([s, z0 - hw - 1, 0, y]); lamps.push([s + every / 2, z0 + hw + 1, Math.PI, y]); }
      else { lamps.push([x0 - hw - 1, s, Math.PI / 2, y]); lamps.push([x0 + hw + 1, s + every / 2, -Math.PI / 2, y]); }
    }
  };
  const treeRow = (x0, z0, x1, z1, off, every = 20, jit = 0.75) => {
    const alongX = Math.abs(z1 - z0) < Math.abs(x1 - x0); const a = alongX ? Math.min(x0, x1) : Math.min(z0, z1), b = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
    for (let s = a + 10; s < b - 10; s += every) if (r() < jit) { for (const sd of [-1, 1]) { const o = sd * (off + r() * 4); alongX ? trees.push([s + r() * 6, z0 + o, 0.9 + r() * 0.5]) : trees.push([x0 + o, s + r() * 6, 0.9 + r() * 0.5]); } }
  };

  // ---- roads from graph (skip Sonapur grid and elevated spans)
  const skipEnds = (e) => e.kind === 'svc' ? 0 : e.hw + 2;
  for (const e of GRAPH.edges) {
    if (e.kind === 'city' || e.elev) continue;
    const A = GRAPH.nodes[e.a], B = GRAPH.nodes[e.b];
    roadStrip(A.x, A.z, B.x, B.z, e.hw);
    const alongX = Math.abs(B.z - A.z) < Math.abs(B.x - A.x); const se = skipEnds(e);
    const ax = alongX ? Math.min(A.x, B.x) + se : A.x, bx = alongX ? Math.max(A.x, B.x) - se : B.x, az = alongX ? A.z : Math.min(A.z, B.z) + se, bz = alongX ? B.z : Math.max(A.z, B.z) - se;
    if ((alongX ? bx - ax : bz - az) < 4) continue;
    if (e.kind === 'exp') {
      for (const sd of [-1, 1]) { lineAlong(ax, az, bx, bz, sd * 1.6, Y, false); lineAlong(ax, az, bx, bz, sd * 5.5, W, true); lineAlong(ax, az, bx, bz, sd * 9.6, W, false); }
      // jersey barrier median with collision
      const L = (alongX ? bx - ax : bz - az); const cx = (ax + bx) / 2, cz = (az + bz) / 2;
      solid(alongX ? BX(L, 0.9, 0.6, cx, 0.45, cz) : BX(0.6, 0.9, L, cx, 0.45, cz), '#c9c6bf', cx, cz, 0.06);
      alongX ? addBox(ax, bx, cz - 0.3, cz + 0.3, 0.95) : addBox(cx - 0.3, cx + 0.3, az, bz, 0.95);
      // metal crash barrier on the outer shoulders
      for (const sd of [-1, 1]) solid(alongX ? BX(L, 0.35, 0.12, cx, 0.75, cz + sd * (e.hw - 0.3)) : BX(0.12, 0.35, L, cx + sd * (e.hw - 0.3), 0.75, cz), '#b8bcc2', cx, cz, 0);
      lampRow(ax, az, bx, bz, e.hw, 60); treeRow(ax, az, bx, bz, e.hw + 9, 18, 0.7);
    } else if (e.kind === 'svc') {
      lineAlong(ax, az, bx, bz, -SVC_HW + 0.4, W, false); lineAlong(ax, az, bx, bz, SVC_HW - 0.4, W, false);
    } else {
      const two = e.lanes.length > 1;
      lineAlong(ax, az, bx, bz, -0.2, Y, false); lineAlong(ax, az, bx, bz, 0.2, Y, false);
      if (two) for (const sd of [-1, 1]) lineAlong(ax, az, bx, bz, sd * 4.3, W, true);
      for (const sd of [-1, 1]) lineAlong(ax, az, bx, bz, sd * (e.hw - 0.6), W, false);
      if (e.kind === 'ring' || e.kind === 'byp') { lampRow(ax, az, bx, bz, e.hw, 70); treeRow(ax, az, bx, bz, e.hw + 7, 22, 0.6); }
    }
  }
  // expressway ground segments that run below/around the ramps (W..e0, e1..E)
  for (const d of DECKS.slice(1)) {
    const W0 = d.e0 - 40, E0 = d.id === 'rajgarh' ? rjX(0) : d.e1 + 40;
    roadStrip(W0, d.z, d.e0 + 1, d.z, d.hw); if (d.id !== 'rajgarh') roadStrip(d.e1 - 1, d.z, E0, d.z, d.hw);
    // widened apron where service roads split off
    roadStrip(W0, d.z, d.e0 + 2, d.z, SVC + SVC_HW); roadStrip(d.e1 - 2, d.z, E0, d.z, SVC + SVC_HW);
    roadStrip(d.e0 - 6, d.z - SVC, d.e1 + 6, d.z - SVC, SVC_HW); roadStrip(d.e0 - 6, d.z + SVC, d.e1 + 6, d.z + SVC, SVC_HW);
  }

  // ---- flyover decks (generic, same construction as Sonapur Skyway)
  const deckCol = '#d8d2e2', railCol = '#efeaf7';
  for (const d of DECKS.slice(1)) {
    const span = d.a1 - d.a0, cxx = (d.a0 + d.a1) / 2;
    solid(BX(span, 1.4, d.hw * 2, cxx, d.h - 0.7, d.z), '#6b6f80', cxx, d.z, 0.12);
    groundBox(cxx, d.z, span, d.hw * 2 - 1, d.h + 0.02, 0.05, '#ffffff', 'road');
    for (const sd of [-1, 1]) { solid(BX(span, 1.1, 0.5, cxx, d.h + 0.55, d.z + sd * (d.hw - 0.25)), railCol, cxx, d.z, 0.08); solid(BX(span, 0.25, 0.52, cxx, d.h + 0.75, d.z + sd * (d.hw - 0.25)), '#ffb02e', cxx, d.z, 0); }
    solid(BX(span, 0.9, 0.6, cxx, d.h + 0.45, d.z), '#c9c6bf', cxx, d.z, 0.06);
    for (const sd of [-1, 1]) { lineAlong(d.a0, d.z, d.a1, d.z, sd * 5.5, W, true, d.h + 0.06); lineAlong(d.a0, d.z, d.a1, d.z, sd * 9.6, W, false, d.h + 0.06); }
    for (let x = d.a0 + 15; x <= d.a1 - 15; x += 35) {
      if (Math.abs(x - d.cross) < 18) continue; // keep the junction under the deck clear
      solid(BX(2.4, d.h - 1.4, 2.4, x, (d.h - 1.4) / 2, d.z), deckCol, x, d.z, 0.1);
      solid(BX(2.8, 1.2, d.hw * 1.7, x, d.h - 1.6, d.z), deckCol, x, d.z, 0.1); addCircle(x, d.z, 1.6, d.h - 1.6);
      lamps.push([x, d.z - d.hw + 0.4, 0, d.h]); lamps.push([x, d.z + d.hw - 0.4, Math.PI, d.h]);
    }
    // portal frames either side of the junction (deck spans the cross road)
    for (const sd of [-1, 1]) { const px = d.cross + sd * 20; for (const s2 of [-1, 1]) { solid(BX(1.6, d.h - 1.4, 1.6, px, (d.h - 1.4) / 2, d.z + s2 * (d.hw - 1)), deckCol, px, d.z, 0.1); addCircle(px, d.z + s2 * (d.hw - 1), 1.1, d.h - 1.6); } solid(BX(2.4, 1.4, d.hw * 2, px, d.h - 1.9, d.z), deckCol, px, d.z, 0.1); }
    for (const [s0, s1, up] of [[d.e0, d.a0, 1], [d.a1, d.e1, -1]]) {
      const Lx = s1 - s0, L = Math.hypot(Lx, d.h), ang = Math.atan2(d.h, Lx), cx = (s0 + s1) / 2;
      solid(new THREE.BoxGeometry(L, 1.0, d.hw * 2).translate(0, -0.5, 0).rotateZ(up * ang).translate(cx, d.h / 2, d.z), '#6b6f80', cx, d.z, 0.12);
      const rg = new THREE.BoxGeometry(L, 0.06, d.hw * 2 - 1).translate(0, 0.03, 0).rotateZ(up * ang).translate(cx, d.h / 2, d.z); worldUV(norm(rg), 4); CH.add('road', cx, d.z, colorize(rg, '#ffffff'));
      for (const s2 of [-1, 1]) solid(new THREE.BoxGeometry(L, 1.1, 0.5).translate(0, 0.55, 0).rotateZ(up * ang).translate(cx, d.h / 2, d.z + s2 * (d.hw - 0.25)), railCol, cx, d.z, 0.08);
      solid(new THREE.BoxGeometry(L, 0.9, 0.6).translate(0, 0.45, 0).rotateZ(up * ang).translate(cx, d.h / 2, d.z), '#c9c6bf', cx, d.z, 0.06);
      for (let k = 1; k < 4; k++) { const xx = up > 0 ? s1 - k * Lx / 4 : s0 + k * Lx / 4, hh = deckY(d, xx) - 1; if (hh > 1) solid(BX(3, hh, d.hw * 1.8, xx, hh / 2, d.z), deckCol, xx, d.z, 0.1); }
      // ground-level wall where the ramp is too low to pass under
      const lowEnd = up > 0 ? s0 + Lx * (1.6 / d.h) : s1 - Lx * (1.6 / d.h); const hiEnd = up > 0 ? s1 : s0;
      addBox(Math.min(lowEnd, hiEnd), Math.max(lowEnd, hiEnd), d.z - d.hw, d.z + d.hw, 1.6);
    }
    // overhead gantry signs on approach
    for (const [gx, txt, sub, ry] of [[d.e0 - 30, 'NH-48 ' + (d.id === 'ring' ? 'RAJGARH 1.1 KM ▶' : 'RAJGARH ▶'), d.id === 'ring' ? 'Ring Road · Kesar Nagar ⬊  Cantonment ⬈' : 'Bypass · Old City', -Math.PI / 2], [d.e1 + 30, '◀ NH-48 SONAPUR', d.id === 'ring' ? 'Ring Road · Kesar Nagar · Central Jail' : 'Rajgarh Bypass', Math.PI / 2]]) {
      if (d.id === 'rajgarh' && gx > d.e1) continue;
      for (const s2 of [-1, 1]) solid(BX(0.5, 8, 0.5, gx, 4, d.z + s2 * (d.hw + 0.4)), '#4b5060', gx, d.z, 0.05);
      solid(BX(0.5, 0.5, d.hw * 2 + 1, gx, 8, d.z), '#4b5060', gx, d.z, 0.05);
      const sg = makeSign(txt, sub, '#1d7a4a', '#ffffff', 13, 3.2); sg.position.set(gx, 6.2, d.z + (ry < 0 ? -d.hw / 2 : d.hw / 2)); sg.rotation.y = ry; scene.add(sg);
      addCircle(gx, d.z - d.hw - 0.4, 0.4, 8); addCircle(gx, d.z + d.hw + 0.4, 0.4, 8);
    }
  }
  // Sonapur east gate
  { const sg = makeSign('NH-48 EXPRESSWAY', 'Rajgarh 2.1 km · Kesar Nagar · Ring Road', '#1d7a4a', '#fff', 14, 3.4); sg.position.set(940, 6.5, EXP.z - 6); sg.rotation.y = -Math.PI / 2; scene.add(sg); for (const s2 of [-1, 1]) solid(BX(0.5, 8, 0.5, 940, 4, EXP.z + s2 * 12.4), '#4b5060', 940, EXP.z, 0.05); solid(BX(0.5, 0.5, 25, 940, 8, EXP.z), '#4b5060', 940, EXP.z, 0.05); }

  // ---- toll plaza
  {
    const tx = 1250, z = EXP.z;
    solid(BX(16, 0.8, 40, tx, 7.6, z), '#e8e4dc', tx, z, 0.08); solid(BX(16.2, 1.4, 40.2, tx, 8.6, z), '#1d6fb8', tx, z, 0.05);
    for (const zo of [-9.8, -5.5, -1.1, 1.1, 5.5, 9.8]) { const bz = z + zo; solid(BX(3.4, 2.6, 1.4, tx, 1.3, bz), '#f0eee8', tx, bz, 0.06); solid(BX(3.6, 0.3, 1.6, tx, 2.75, bz), '#d9483b', tx, bz, 0); solid(BX(0.4, 7.2, 0.4, tx, 3.6, bz), '#c9c6bf', tx, bz, 0.02); addBox(tx - 1.7, tx + 1.7, bz - 0.7, bz + 0.7, 3); }
    const sg = makeSign('SONAPUR TOLL NAKA', 'FASTag · ₹ 85', '#1d6fb8', '#fff', 12, 2.4); sg.position.set(tx - 8.2, 8.6, z); sg.rotation.y = -Math.PI / 2; scene.add(sg);
    const sg2 = sg.clone(); sg2.position.x = tx + 8.2; sg2.rotation.y = Math.PI / 2; scene.add(sg2);
    building(tx + 30, z - 40, 22, 12, 6, '#e8e4dc', { windows: true, cornice: false });
  }
  // ---- petrol pump + highway dhaba
  {
    const px = 2400, pz = EXP.z + 34;
    groundBox(px, pz + 4, 60, 30, 0.04, 0.1, '#ffffff', 'road');
    solid(BX(30, 0.9, 16, px, 6.2, pz + 4), '#f6f3ee', px, pz, 0.06); solid(BX(30.2, 1.0, 16.2, px, 6.9, pz + 4), '#e2231a', px, pz, 0.05);
    for (const dx of [-8, 0, 8]) { solid(BX(0.7, 5.8, 0.7, px + dx, 2.9, pz + 4), '#e8e4dc', px, pz, 0.02); solid(BX(1.2, 1.8, 0.8, px + dx, 0.9, pz + 2), '#f6f3ee', px, pz, 0.04); addBox(px + dx - 0.7, px + dx + 0.7, pz + 1.4, pz + 2.6, 1.8); }
    const sg = makeSign('BHARAT PETROL', 'Petrol 104.2 · Diesel 92.1', '#e2231a', '#fff', 7, 3.2); sg.position.set(px - 26, 6, pz - 6); sg.rotation.y = Math.PI; scene.add(sg); solid(BX(0.5, 5, 0.5, px - 26, 2.5, pz - 6.4), '#4b5060', px, pz, 0);
    building(px + 22, pz + 18, 14, 10, 4.5, '#f6f3ee', { windows: true, cornice: false, shop: true });
    // dhaba (south side)
    const dx = 2520, dz = EXP.z + 36;
    building(dx, dz + 6, 22, 12, 4.2, '#e9c98e', { windows: false, cornice: false });
    solid(BX(24, 0.25, 8, dx, 3.4, dz - 3), '#2e7a4a', dx, dz, 0.05);
    for (let k = 0; k < 6; k++) { const cx = dx - 9 + k * 3.6; solid(BX(2, 0.5, 0.9, cx, 0.5, dz - 3), '#8a5a3c', cx, dz, 0.04); } // charpais
    const s2 = makeSign('SHER-E-PUNJAB DHABA', '24 ghante · Dal makhani · Lassi', '#ffb02e', '#3a1a0a', 12, 2.6); s2.position.set(dx, 5.2, dz - 0.2); s2.rotation.y = Math.PI; scene.add(s2);
    for (let k = 0; k < 3; k++) trucksAt(dx + 30 + k * 12, dz + 6);
  }
  function trucksAt(x, z) { const c = pick(['#e2231a', '#2f5c9c', '#ffb02e', '#2e7a4a']); solid(BX(2.5, 2.6, 3, x, 1.7, z - 4), c, x, z, 0.05); solid(BX(2.6, 3.2, 7, x, 2.0, z + 1.5), '#c9b48a', x, z, 0.05); addBox(x - 1.3, x + 1.3, z - 5.5, z + 5, 3.6); }

  // ---- power pylons + wires along the expressway (north side)
  {
    const wpos = []; const pz = EXP.z - 70; let prev = null;
    for (let x = 1050; x < 2950; x += 230) {
      const ly = 26; solid(new THREE.CylinderGeometry(0.4, 2.6, ly, 4).translate(x, ly / 2, pz), '#9aa0a6', x, pz, 0.05);
      for (const [y, w] of [[ly - 1, 10], [ly - 6, 13], [ly - 11, 9]]) solid(BX(0.4, 0.4, w, x, y, pz), '#9aa0a6', x, pz, 0);
      addCircle(x, pz, 1.8, ly);
      if (prev) for (const [y, w] of [[ly - 1, 10], [ly - 6, 13], [ly - 11, 9]]) for (const s of [-1, 1]) { const n = 10; let a = [prev, y - 0.6, pz + s * w / 2]; for (let t = 1; t <= n; t++) { const u = t / n, xx = prev + (x - prev) * u, yy = y - 0.6 - 4.5 * 4 * u * (1 - u); wpos.push(a[0], a[1], a[2], xx, yy, pz + s * w / 2); a = [xx, yy, pz + s * w / 2]; } }
      prev = x;
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3)); const wl = new THREE.LineSegments(wg, M.wire); wl.frustumCulled = false; scene.add(wl);
  }

  // ---- farmland, villages and scattered trees (countryside)
  const inTown = (x, z, m = 0) => (x > rjX(0) - 40 - m && x < rjX(6) + 40 + m && z > rjZ(0) - 330 - m && z < rjZ(6) + 40 + m) || (x > knX(0) - 40 - m && x < knX(6) + 40 + m && z > knZ(0) - 40 - m && z < knZ(6) + 40 + m) || (x > 1620 - m && x < 2060 + m && z < -620 + m) || (x > 1880 - m && x < 2100 + m && z > 540 - m && z < 780 + m);
  const nearRoad = (x, z, m) => Math.abs(z - EXP.z) < EXP.hw + SVC + m || (Math.abs(x - RING.x) < RING.hw + m && z > RING.z0 - 20 && z < KN.z0 + 10) || (Math.abs(x - BYP.x) < BYP.hw + m && z > BYP.z0 - 20 && z < BYP.z1 + 20) || (Math.abs(z - BYP.z0) < BYP.hw + m && x > BYP.x - 10 && x < rjX(0)) || (Math.abs(z - BYP.z1) < BYP.hw + m && x > BYP.x - 10 && x < rjX(0)) || (x > 2340 && x < 2560 && z > EXP.z && z < EXP.z + 60);
  const crops = ['#d8c255', '#a7b86a', '#8fae5c', '#c2a46a', '#b9c46e', '#d9cf6a'];
  for (let k = 0; k < 140; k++) {
    const w = 50 + r() * 70, d = 40 + r() * 60, x = REGION.x0 + 40 + r() * (REGION.x1 - REGION.x0 - 80), z = REGION.z0 + 40 + r() * (REGION.z1 - REGION.z0 - 80);
    if (inTown(x, z, 40) || nearRoad(x, z, Math.max(w, d) / 2 + 6)) continue;
    groundBox(x, z, w, d, 0.04 + (k % 5) * 0.004, 0.06, pick(crops), r() < 0.35 ? 'dirt' : 'grass');
    if (r() < 0.5) for (let t = 0; t < w; t += 9) trees.push([x - w / 2 + t, z - d / 2 - 2, 0.8 + r() * 0.4]); // field-edge trees
  }
  for (const [vx, vz] of [[1300, -420], [2350, -460], [1250, 760], [2500, 760], [2250, 1300], [3350, 900], [1300, 1900], [2600, -820]]) {
    if (inTown(vx, vz, 60)) continue;
    setDist('suburb');
    for (let k = 0; k < 11; k++) { const x = vx + (r() - 0.5) * 120, z = vz + (r() - 0.5) * 120; if (nearRoad(x, z, 12)) continue; const w = 8 + r() * 5, d = 7 + r() * 4, h = 3.4 * (1 + Math.floor(r() * 2)); building(x, z, w, d, h, pick(['#efd9b4', '#e8c7a0', '#dcd2b8', '#f2e2c4', '#cfe0d0']), { cornice: false, windows: true }); if (r() < 0.5) solid(new THREE.CylinderGeometry(0.01, Math.max(w, d) * 0.62, 2.6, 4).rotateY(Math.PI / 4).scale(w / Math.max(w, d), 1, d / Math.max(w, d)).translate(x, h + 1.3, z), '#8a3f2e', x, z, 0.1); }
    for (let k = 0; k < 14; k++) trees.push([vx + (r() - 0.5) * 160, vz + (r() - 0.5) * 160, 1 + r() * 0.5]);
    const temple = [vx + 30, vz - 40]; if (!nearRoad(temple[0], temple[1], 14)) { building(temple[0], temple[1], 8, 8, 5, '#fff4e0', { windows: false, cornice: false }); solid(new THREE.ConeGeometry(3.6, 8, 8).translate(temple[0], 9, temple[1]), '#ff9a3c', temple[0], temple[1], 0.08); solid(BX(0.08, 3, 0.08, temple[0], 14.5, temple[1]), '#555', temple[0], temple[1], 0); solid(new THREE.PlaneGeometry(1.4, 0.9).translate(temple[0] + 0.7, 15.4, temple[1]), '#ff7a1a', temple[0], temple[1], 0); }
  }
  for (let k = 0; k < 700; k++) { const x = REGION.x0 + 20 + r() * (REGION.x1 - REGION.x0 - 40), z = REGION.z0 + 20 + r() * (REGION.z1 - REGION.z0 - 40); if (inTown(x, z, 10) || nearRoad(x, z, 14)) continue; trees.push([x, z, 0.9 + r() * 0.8]); }
  // distant Aravalli-style hills on the mainland edges (beyond bounds)
  {
    const mat = new THREE.MeshStandardMaterial({ color: '#6f6a52', roughness: 1, flatShading: true });
    for (let k = 0; k < 22; k++) {
      const t = k / 21; let x, z; if (k < 11) { x = REGION.x0 + 200 + t * 2 * (REGION.x1 - REGION.x0); z = REGION.z0 - 260 - (k % 3) * 90; } else { x = REGION.x1 + 280 + (k % 3) * 120; z = REGION.z0 + (t - 0.5) * 2 * (REGION.z1 - REGION.z0); }
      if (x > REGION.x1 + 900 || z > REGION.z1 + 400) continue;
      const h = 110 + (k * 53 % 7) * 30; const g = new THREE.ConeGeometry(260 + (k % 4) * 60, h, 9, 4); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < h / 2 - 1) { const n = Math.sin(p.getX(i) * 0.05 + k) * Math.cos(p.getZ(i) * 0.04) * 24; p.setX(i, p.getX(i) + n); p.setZ(i, p.getZ(i) - n * 0.7); } }
      g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.position.set(x, h / 2 - 12, z); scene.add(m);
    }
  }

  // ---- RAJGARH (old pink-sandstone city, fort on the hill)
  const SAND = ['#e3a77f', '#d99a74', '#e8b993', '#d78d6a', '#efc8a0', '#e6a98c', '#d4a27a', '#f0d0aa'];
  const chhatri = (x, y, z, s = 1) => { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) solid(BX(0.35 * s, 2.4 * s, 0.35 * s, x + a * 1.2 * s, y + 1.2 * s, z + b * 1.2 * s), '#f2d6b4', x, z, 0.04); solid(BX(3.2 * s, 0.35 * s, 3.2 * s, x, y + 2.55 * s, z), '#e8b993', x, z, 0.04); solid(new THREE.SphereGeometry(1.5 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, y + 2.7 * s, z), '#f4e0c4', x, z, 0.06); };
  const jharokha = (x, y, z, nx, nz) => { solid(BX(nx ? 1.2 : 3, 2.2, nx ? 3 : 1.2, x + nx * 0.6, y, z + nz * 0.6), '#f0d0aa', x, z, 0.06); solid(BX(nx ? 1.4 : 3.2, 0.3, nx ? 3.2 : 1.4, x + nx * 0.6, y - 1.25, z + nz * 0.6), '#c98b6b', x, z, 0.04); solid(new THREE.SphereGeometry(0.9, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(nx ? 0.8 : 1.6, 0.8, nx ? 1.6 : 0.8).translate(x + nx * 0.6, y + 1.1, z + nz * 0.6), '#e8b993', x, z, 0.06); };
  const RJ_SPECIAL = { '3,1': 'mahal', '4,3': 'thana', '2,2': 'party', '3,3': 'chowk', '1,4': 'haveli', '5,2': 'gym' };
  setDist('bazaar');
  for (let bi = 0; bi < RJ.n - 1; bi++) for (let bj = 0; bj < RJ.n - 1; bj++) {
    const x0 = rjX(bi) + RJ.hw, x1 = rjX(bi + 1) - RJ.hw, z0 = rjZ(bj) + RJ.hw, z1 = rjZ(bj + 1) - RJ.hw, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, Wd = x1 - x0;
    groundBox(cx, cz, Wd, Wd, 0.15, 0.3, '#d6c0a4', 'pave'); groundBox(cx, cz, Wd - 9, Wd - 9, 0.17, 0.05, '#dcc6a6', 'pave');
    for (const [kx, kz, kw, kd] of [[cx, z0 + 0.2, Wd, 0.4], [cx, z1 - 0.2, Wd, 0.4], [x0 + 0.2, cz, 0.4, Wd], [x1 - 0.2, cz, 0.4, Wd]]) solid(B3(kw, 0.32, kd, kx, 0.16, kz), '#c8b8a0', kx, kz);
    const sp = RJ_SPECIAL[bi + ',' + bj];
    if (sp === 'mahal') { // palace of winds style facade
      setDist('mid');
      building(cx, cz - 10, 70, 22, 18, '#e9967a', { fac: 'plaster' });
      for (let lvl = 0; lvl < 5; lvl++) for (let k = -6; k <= 6; k++) { const w = 70 - lvl * 8; if (Math.abs(k * 5.2) > w / 2 - 2) continue; jharokha(cx + k * 5.2, 3 + lvl * 3.4, cz - 21.5 - lvl * 0.2, 0, -1); }
      for (let k = -3; k <= 3; k++) chhatri(cx + k * 9, 18, cz - 12, 0.9);
      addSign('RAJGARH MAHAL', 'Heritage Museum · ₹ 50', '#7a1f2b', '#ffe2b0', cx, 20.5, cz - 21.3, 0, 12, 2.4);
      for (let t = 0; t < 8; t++) palms.push([x0 + 8 + t * 11, z1 - 8, 1]);
      setDist('bazaar'); continue;
    }
    if (sp === 'chowk') { // ghanta ghar plaza
      groundBox(cx, cz, Wd - 10, Wd - 10, 0.2, 0.05, '#e6d2b4', 'pave');
      building(cx, cz, 9, 9, 26, '#e8b993', { fac: 'plaster', cornice: true }); chhatri(cx, 26, cz, 1.4);
      const clock = new THREE.Mesh(new THREE.CircleGeometry(2.2, 24), new THREE.MeshBasicMaterial({ color: '#fff8e8' })); clock.position.set(cx, 21, cz - 4.6); clock.rotation.y = Math.PI; scene.add(clock);
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; trees.push([cx + Math.cos(a) * 30, cz + Math.sin(a) * 30, 1.1]); }
      continue;
    }
    if (sp === 'thana' || sp === 'party' || sp === 'haveli' || sp === 'gym') {
      const col = sp === 'thana' ? '#f0e6d6' : sp === 'party' ? '#fff4e4' : sp === 'gym' ? '#d9c2a8' : '#e3a77f';
      setDist('mid'); building(cx, z0 + 22, 46, 28, sp === 'haveli' ? 16 : 12, col, { fac: sp === 'gym' ? 'f_brick' : 'plaster' });
      if (sp === 'thana') { solid(BX(46.4, 1.6, 28.4, cx, 6.4, z0 + 22), '#2f6fd1', cx, cz, 0); addSign('RAJGARH THANA', 'Rajasthan Police · Sewa', '#2f6fd1', '#fff', cx, 9.5, z0 + 7.85, 0, 13, 2.4); }
      if (sp === 'party') { solid(BX(46.4, 1.2, 28.4, cx, 6.4, z0 + 22), '#ff9a1a', cx, cz, 0); solid(BX(46.4, 1.2, 28.4, cx, 5.2, z0 + 22), '#ffffff', cx, cz, 0); solid(BX(46.4, 1.2, 28.4, cx, 4.0, z0 + 22), '#1a8a3a', cx, cz, 0); addSign('JAN SHAKTI PARTY', 'Karyalaya · Rajgarh', '#ff9a1a', '#fff', cx, 9.5, z0 + 7.85, 0, 13, 2.4); for (const dx of [-14, 14]) { solid(BX(0.15, 9, 0.15, cx + dx, 4.5, z0 + 5), '#ddd', cx, cz, 0); solid(new THREE.PlaneGeometry(2.4, 1.6).translate(cx + dx + 1.2, 8.2, z0 + 5), '#ff9a1a', cx, cz, 0); } }
      if (sp === 'haveli') { for (let k = -3; k <= 3; k++) jharokha(cx + k * 6, 9, z0 + 7.6, 0, -1); chhatri(cx - 15, 16, z0 + 22); chhatri(cx + 15, 16, z0 + 22); addSign('RANAWAT HAVELI', 'Thakur Saheb ka Darbaar', '#3a1a0a', '#ffd25a', cx, 4.6, z0 + 7.85, 0, 12, 2.2); }
      if (sp === 'gym') addSign('IRON AKHADA GYM', 'Kasrat · Boxing · Kushti', '#1a1a1a', '#ff3d3d', cx, 9.2, z0 + 7.85, 0, 13, 2.4);
      setDist('bazaar');
      for (let a = 0; a < 3; a++) { const px = x0 + 15 + a * 32, pz = z1 - 16; const h = 8 + Math.floor(r() * 3) * 4; building(px, pz, 26, 24, h, pick(SAND)); }
      continue;
    }
    const n = 4, cell = (Wd - 8) / n, ix0 = x0 + 4, iz0 = z0 + 4;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      if (a > 0 && a < n - 1 && b > 0 && b < n - 1) { if (r() < 0.5) trees.push([ix0 + cell * (a + 0.5), iz0 + cell * (b + 0.5), 1]); continue; }
      const px = ix0 + cell * (a + 0.5), pz = iz0 + cell * (b + 0.5), w = cell - 1 - r() * 2, d = cell - 1 - r() * 2, h = 7 + Math.floor(r() * 4) * 3.5;
      const col = pick(SAND); building(px, pz, w, d, h, col, { fac: r() < 0.6 ? 'plaster' : undefined });
      if (r() < 0.25) chhatri(px + (r() - 0.5) * (w - 5), h, pz + (r() - 0.5) * (d - 5), 0.8); else rooftop(px, pz, w, d, h);
      if (h > 9 && r() < 0.6) { if (b === 0) jharokha(px, h - 3, pz - d / 2, 0, -1); else if (b === n - 1) jharokha(px, h - 3, pz + d / 2, 0, 1); else if (a === 0) jharokha(px - w / 2, h - 3, pz, -1, 0); else if (a === n - 1) jharokha(px + w / 2, h - 3, pz, 1, 0); }
      if (r() < 0.7) { const ac = pick(['#a8323c', '#c08a2a', '#2a6e8c', '#b8582a', '#7a2a6a']); if (b === 0) solid(B3(w * 0.9, 0.15, 2.2, px, 3.4, pz - d / 2 - 1.0), ac, px, pz, 0.05); else if (b === n - 1) solid(B3(w * 0.9, 0.15, 2.2, px, 3.4, pz + d / 2 + 1.0), ac, px, pz, 0.05); }
    }
    // overhead wires & poles every block edge
    lamps.push([x0 - 1, cz, Math.PI / 2, 0]); lamps.push([cx, z0 - 1, 0, 0]);
  }
  // city gate (Suraj Pol) over the expressway entry
  {
    const gx = rjX(0) + 55, gz = EXP.z;
    for (const s2 of [-1, 1]) { const tz = gz + s2 * (RJ.hw + 3.5); building(gx, tz, 7, 7, 15, '#d99a74', { fac: 'plaster', cornice: false }); chhatri(gx, 15, tz, 1.1); }
    solid(BX(7, 4, RJ.hw * 2 + 7, gx, 12, gz), '#d99a74', gx, gz, 0.1);
    addSign('SURAJ POL · RAJGARH', 'Padharo Mhare Des', '#7a1f2b', '#ffe2b0', gx - 3.6, 12, gz, -Math.PI / 2, 11, 2.2);
  }
  // fort on the hill north of the old city
  {
    const fx = rjX(3) + 40, fz = rjZ(0) - 250, R = 150;
    const hill = new THREE.CylinderGeometry(R, R + 70, 34, 28, 3); const p = hill.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 16) { const n = Math.sin(p.getX(i) * 0.07) * Math.cos(p.getZ(i) * 0.06) * 10; p.setX(i, p.getX(i) + n); p.setZ(i, p.getZ(i) + n * 0.6); } }
    hill.computeVertexNormals(); hill.translate(fx, 17 - 0.5, fz); worldUV(norm(hill), 6); CH.add('dirt', fx, fz, colorize(hill, '#a8875e'));
    addCircle(fx, fz, R + 55, 40);
    const segs = 30;
    for (let k = 0; k < segs; k++) { const a = k / segs * Math.PI * 2, x = fx + Math.cos(a) * (R - 6), z = fz + Math.sin(a) * (R - 6); const L = 2 * (R - 6) * Math.sin(Math.PI / segs) + 1; solid(new THREE.BoxGeometry(3, 9, L).rotateY(-a).translate(x, 34 + 4.5, z), '#c98b6b', fx, fz, 0.1); if (k % 3 === 0) { solid(new THREE.CylinderGeometry(5, 6, 13, 10).translate(x, 34 + 6.5, z), '#c98b6b', fx, fz, 0.1); chhatri(x, 34 + 13, z, 1); } }
    building(fx, fz, 60, 40, 22, '#d99a74', { y0: 34, fac: 'plaster', noCollide: true }); for (let k = -2; k <= 2; k++) chhatri(fx + k * 11, 56, fz, 1.2);
    const sg = makeSign('RAJGARH QILA', 'Est. 1612', '#7a1f2b', '#ffe2b0', 10, 2.2); sg.position.set(fx, 4.5, fz + R + 72); sg.rotation.y = Math.PI; scene.add(sg); solid(BX(0.4, 4, 0.4, fx - 4, 2, fz + R + 72.4), '#4b5060', fx, fz, 0); solid(BX(0.4, 4, 0.4, fx + 4, 2, fz + R + 72.4), '#4b5060', fx, fz, 0);
  }

  // ---- KESAR NAGAR (glass IT city)
  const KN_SPECIAL = { '0,0': 'showroom', '2,0': 'mall', '3,0': 'realty', '4,0': 'rozgaar', '1,3': 'security', '4,3': 'techpark', '2,4': 'bank', '0,5': 'club' };
  setDist('downtown');
  for (let bi = 0; bi < KN.n - 1; bi++) for (let bj = 0; bj < KN.n - 1; bj++) {
    const x0 = knX(bi) + KN.hw, x1 = knX(bi + 1) - KN.hw, z0 = knZ(bj) + KN.hw, z1 = knZ(bj + 1) - KN.hw, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, Wd = x1 - x0;
    groundBox(cx, cz, Wd, Wd, 0.15, 0.3, '#cfcac2', 'pave'); groundBox(cx, cz, Wd - 10, Wd - 10, 0.17, 0.05, '#e4e0d8', 'pave');
    for (const [kx, kz, kw, kd] of [[cx, z0 + 0.2, Wd, 0.4], [cx, z1 - 0.2, Wd, 0.4], [x0 + 0.2, cz, 0.4, Wd], [x1 - 0.2, cz, 0.4, Wd]]) solid(B3(kw, 0.32, kd, kx, 0.16, kz), '#bdb8b0', kx, kz);
    for (let k = 10; k < Wd - 6; k += 18) { trees.push([x0 + k, z0 + 2.4, 0.85]); trees.push([x0 + k, z1 - 2.4, 0.85]); }
    const sp = KN_SPECIAL[bi + ',' + bj];
    if (sp) {
      const fz = z0 + 18; // frontage faces the northern road
      if (sp === 'showroom') { building(cx, fz, 60, 24, 9, '#e8ecf2', { fac: 'f_glass', cornice: false }); addSign('SHAHI MOTORS', 'New · Used · Exchange · Loan', '#0d0d12', '#f0c24b', cx, 7.2, z0 + 5.85, 0, 16, 2.6); groundBox(cx, z0 + 40, 70, 30, 0.2, 0.05, '#ffffff', 'road'); }
      if (sp === 'mall') { building(cx, cz, 74, 64, 22, '#f2f4f8', { fac: 'f_office' }); addSign('KESAR CENTRAL MALL', 'Fashion · Food · Cinema', '#1a1230', '#ff6fa8', cx, 15, cz - 32.15, 0, 22, 3.6); }
      if (sp === 'realty') { building(cx, fz, 30, 22, 28, '#e6eaf0', { fac: 'f_modern' }); addSign('SAPNA REALTY', 'Flat · Bungalow · Penthouse', '#0b3d2e', '#f0c24b', cx, 6, z0 + 6.85, 0, 13, 2.4); }
      if (sp === 'rozgaar') { building(cx, fz, 40, 22, 16, '#efe9dc', { fac: 'f_block' }); addSign('ROZGAAR KENDRA', 'Naukri · Interview · Salary', '#1d6fb8', '#fff', cx, 6, z0 + 6.85, 0, 14, 2.4); }
      if (sp === 'security') { building(cx, fz, 34, 22, 14, '#2b2f36', { fac: 'f_block' }); addSign('SHERA SECURITY SERVICES', 'Bodyguard · Bouncer · Guard', '#111', '#ffb02e', cx, 6, z0 + 6.85, 0, 16, 2.4); }
      if (sp === 'techpark') { for (const [dx, dz, h] of [[-22, -16, 96], [22, -16, 120], [0, 22, 70]]) building(cx + dx, cz + dz, 30, 28, h, '#dfe8f4', { fac: 'f_glass' }); addSign('KESAR TECH PARK', 'NovaSoft · HQ', '#0d1b3a', '#7fd0ff', cx, 6, z0 + 5.85, 0, 16, 2.6); }
      if (sp === 'bank') { building(cx, fz, 34, 24, 34, '#e8e4dc', { fac: 'f_office' }); addSign('BANK OF SONAPUR', 'Since 1931', '#0b2a5a', '#f0c24b', cx, 6, z0 + 5.85, 0, 13, 2.4); }
      if (sp === 'club') { building(cx, fz, 44, 24, 10, '#1a1a22', { fac: 'f_glass', cornice: false }); addSign('CLUB NEON', 'Dance · Date · Drinks', '#12001a', '#ff3df0', cx, 8, z0 + 5.85, 0, 13, 2.4); }
      if (sp !== 'mall') { for (let a = 0; a < 3; a++) { const px = x0 + 16 + a * 30, h = 40 + r() * 70; building(px, z1 - 18, 24, 24, h, pick(['#e8ecf2', '#dfe8f4', '#f2f4f8']), {}); } }
      continue;
    }
    const n = r() < 0.5 ? 2 : 3, cell = (Wd - 10) / n, ix0 = x0 + 5, iz0 = z0 + 5;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const px = ix0 + cell * (a + 0.5), pz = iz0 + cell * (b + 0.5);
      if (r() < 0.12) { trees.push([px - 6, pz, 1.1], [px + 6, pz, 1.1]); solid(new THREE.CylinderGeometry(3, 3.4, 0.8, 12).translate(px, 0.5, pz), '#9fe3ff', px, pz, 0.06); continue; }
      const w = cell - 4 - r() * 5, d = cell - 4 - r() * 5, h = 50 + r() * (n === 2 ? 130 : 90);
      building(px, pz, w + 4, d + 4, 7, '#e8e2d6', { cornice: false });
      building(px, pz, w, d, h, pick(['#ffffff', '#eef2f6', '#e6eaf0', '#dfe8f4']), { fac: pick(['f_glass', 'f_glass', 'f_office', 'f_modern']) });
      if (r() < 0.4) solid(B3(0.3, 12, 0.3, px, h + 6, pz), '#ff3d7f', px, pz, 0); else rooftop(px, pz, w, d, h);
    }
  }
  // Kesar Nagar welcome arch on Ring Road
  { const ax = RING.x, az = KN.z0 - 60; for (const s2 of [-1, 1]) solid(BX(1.6, 9, 1.6, ax + s2 * (RING.hw + 1.4), 4.5, az), '#9aa4b2', ax, az, 0.06); solid(BX(RING.hw * 2 + 5, 1.6, 1.6, ax, 9.2, az), '#9aa4b2', ax, az, 0.06); addCircle(ax - RING.hw - 1.4, az, 1, 9); addCircle(ax + RING.hw + 1.4, az, 1, 9); const sg = makeSign('KESAR NAGAR', 'Smart City · IT Hub', '#0d1b3a', '#7fd0ff', 14, 2.4); sg.position.set(ax, 9.2, az - 0.85); sg.rotation.y = Math.PI; scene.add(sg); const sg2 = sg.clone(); sg2.rotation.y = 0; sg2.position.z = az + 0.85; scene.add(sg2); }

  // ---- CANTONMENT (army base) at ring road north end
  {
    const x0 = 1640, x1 = 2040, z0 = -1000, z1 = -800, gx = RING.x;
    groundBox((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 0.05, 0.1, '#b3ad8c', 'dirt');
    const wallH = 4;
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x0, z0, x0, z1], [x1, z0, x1, z1], [x0, z1, gx - 14, z1], [gx + 14, z1, x1, z1]]) { const cx = (ax + bx) / 2, cz = (az + bz) / 2, L = Math.hypot(bx - ax, bz - az); const alongX = Math.abs(bz - az) < 1; solid(alongX ? BX(L, wallH, 0.8, cx, wallH / 2, cz) : BX(0.8, wallH, L, cx, wallH / 2, cz), '#c9c0a0', cx, cz, 0.06); alongX ? addBox(ax, bx, cz - 0.4, cz + 0.4, wallH) : addBox(cx - 0.4, cx + 0.4, az, bz, wallH); }
    for (const [tx, tz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [gx - 16, z1], [gx + 16, z1]]) { solid(BX(4, 10, 4, tx, 5, tz), '#6b6a4a', tx, tz, 0.05); solid(BX(5, 0.5, 5, tx, 10.3, tz), '#4a4a34', tx, tz, 0); addBox(tx - 2, tx + 2, tz - 2, tz + 2, 10); }
    for (let k = 0; k < 6; k++) building(x0 + 50 + (k % 3) * 120, z0 + 50 + Math.floor(k / 3) * 70, 70, 18, 6, '#c2b98f', { windows: true, cornice: false, fac: 'plaster' });
    groundBox(gx, (z0 + z1) / 2 + 20, 120, 60, 0.09, 0.05, '#c8bf9a', 'dirt'); // parade ground
    for (let k = 0; k < 4; k++) { const tx = x1 - 60 + (k % 2) * 16, tz = z1 - 50 - Math.floor(k / 2) * 14; solid(BX(3.4, 1.4, 7, tx, 0.9, tz), '#4f5a36', tx, tz, 0.05); solid(BX(2.4, 1, 3.2, tx, 2.1, tz), '#4f5a36', tx, tz, 0.05); solid(new THREE.CylinderGeometry(0.2, 0.2, 5, 6).rotateX(Math.PI / 2).translate(tx, 2.2, tz - 3.5), '#3d4628', tx, tz, 0); addBox(tx - 1.8, tx + 1.8, tz - 3.6, tz + 3.6, 2.6); }
    solid(BX(0.3, 0.3, RING.hw * 2, gx, 1.1, z1 + 4), '#e2231a', gx, z1, 0); // boom barrier
    const sg = makeSign('SONAPUR CANTONMENT', 'Restricted Area · No Entry', '#3d4628', '#ffe28a', 14, 2.6); sg.position.set(gx, 7, z1 + 0.9); sg.rotation.y = Math.PI; scene.add(sg);
    solid(BX(0.15, 14, 0.15, gx - 30, 7, z1 - 30), '#ddd', gx, z1, 0); for (const [c, y] of [['#ff9933', 13.3], ['#ffffff', 12.5], ['#138808', 11.7]]) solid(new THREE.PlaneGeometry(2.6, 0.8).translate(gx - 28.6, y, z1 - 30), c, gx, z1, 0);
  }
  // ---- CENTRAL JAIL (east of ring road)
  {
    const x0 = 1900, x1 = 2080, z0 = 560, z1 = 760, gz = 660, H = 9;
    roadStrip(RING.x, gz, x0 - 2, gz, 6);
    groundBox((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 0.05, 0.1, '#bdb6aa', 'dirt');
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x1, z0, x1, z1], [x0, z0, x0, gz - 8], [x0, gz + 8, x0, z1]]) { const cx = (ax + bx) / 2, cz = (az + bz) / 2, L = Math.hypot(bx - ax, bz - az); const alongX = Math.abs(bz - az) < 1; solid(alongX ? BX(L, H, 1.4, cx, H / 2, cz) : BX(1.4, H, L, cx, H / 2, cz), '#d8d2c4', cx, cz, 0.06); alongX ? addBox(ax, bx, cz - 0.7, cz + 0.7, H) : addBox(cx - 0.7, cx + 0.7, az, bz, H); }
    solid(BX(1.6, H, 16, x0, H / 2, gz), '#5a5d6e', x0, gz, 0.04); addBox(x0 - 0.8, x0 + 0.8, gz - 8, gz + 8, H); // iron gate
    for (const [tx, tz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { solid(BX(5, 15, 5, tx, 7.5, tz), '#bdb6aa', tx, tz, 0.05); solid(BX(6, 0.6, 6, tx, 15.3, tz), '#5a5d6e', tx, tz, 0); addBox(tx - 2.5, tx + 2.5, tz - 2.5, tz + 2.5, 15); }
    building((x0 + x1) / 2 + 20, gz, 90, 30, 12, '#e8e2d6', { fac: 'plaster' }); building((x0 + x1) / 2 + 20, z0 + 30, 110, 18, 8, '#ddd6c8', { fac: 'plaster' }); building((x0 + x1) / 2 + 20, z1 - 30, 110, 18, 8, '#ddd6c8', { fac: 'plaster' });
    const sg = makeSign('SONAPUR CENTRAL JAIL', 'Kaaraagaar · Visiting 10-1', '#3a3a3a', '#fff', 14, 2.6); sg.position.set(x0 - 0.9, 11.2, gz); sg.rotation.y = -Math.PI / 2; scene.add(sg);
  }

  // ---- WORLI-STYLE SEA FACE: sea wall, tetrapods, promenade railing (Sonapur west coast)
  {
    const tet = []; const tz0 = 320, tz1 = 990;
    for (let z = tz0; z < tz1; z += 3.2) for (let row = 0; row < 2; row++) tet.push([COAST - 3 - row * 3.3 - (z * 7 % 1.5), z + row * 1.6, (z * 13 + row) % 6]);
    const arm = new THREE.CylinderGeometry(0.42, 0.62, 2.1, 6).translate(0, 1.05, 0);
    const parts = []; const dirs = [[0, 1, 0], [0.94, -0.33, 0], [-0.47, -0.33, 0.82], [-0.47, -0.33, -0.82]];
    for (const d of dirs) { const g = arm.clone(); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d).normalize()); g.applyQuaternion(q); parts.push(g); }
    const tg = new THREE.BufferGeometry().copy(parts[0]); const merged = parts.length ? (() => { const pos = []; const nor = []; for (const p of parts) { const ng = p.toNonIndexed(); pos.push(...ng.attributes.position.array); nor.push(...ng.attributes.normal.array); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g; })() : tg;
    const tm = new THREE.InstancedMesh(merged, new THREE.MeshStandardMaterial({ color: '#a7a299', roughness: 0.95 }), tet.length); const dm = new THREE.Object3D();
    tet.forEach(([x, z, ry], i) => { dm.position.set(x, -1.6, z); dm.rotation.set(ry * 0.4, ry, ry * 0.2); dm.scale.setScalar(1.15); dm.updateMatrix(); tm.setMatrixAt(i, dm.matrix); });
    tm.castShadow = G.q.shadows; tm.receiveShadow = true; tm.computeBoundingSphere(); tm.userData.cull = true; scene.add(tm);
    // promenade railing + seating + benches
    for (let z = tz0; z < tz1; z += 20) { solid(BX(0.12, 1.0, 20, COAST + 1.2, 0.65, z + 10), '#c9c6bf', COAST, z, 0); solid(BX(0.18, 0.12, 20, COAST + 1.2, 1.15, z + 10), '#e9e6df', COAST, z, 0); }
    for (let z = tz0 + 10; z < tz1; z += 40) solid(BX(1.4, 0.45, 3.2, COAST + 3.2, 0.4, z), '#8a8680', COAST, z, 0.04);
    addBox(COAST + 0.6, COAST + 1.5, tz0, tz1, 1.2);
  }
}

// ================================================================ MAP IMAGE (region layer)
export function drawRegionMap(c, X, Z, s) {
  buildGraph();
  c.fillStyle = '#5e6b4c'; c.fillRect(X(REGION.x0), Z(REGION.z0), (REGION.x1 - REGION.x0) * s, (REGION.z1 - REGION.z0) * s);
  // towns
  c.fillStyle = '#7a5a4a'; c.fillRect(X(rjX(0)), Z(rjZ(0)), (rjX(6) - rjX(0)) * s, (rjZ(6) - rjZ(0)) * s);
  c.fillStyle = '#3e4766'; c.fillRect(X(knX(0)), Z(knZ(0)), (knX(6) - knX(0)) * s, (knZ(6) - knZ(0)) * s);
  c.fillStyle = '#4f5a36'; c.fillRect(X(1640), Z(-1000), 400 * s, 200 * s);
  c.fillStyle = '#55555f'; c.fillRect(X(1900), Z(560), 180 * s, 200 * s);
  c.fillStyle = '#8a6a44'; c.beginPath(); c.arc(X(rjX(3) + 40), Z(rjZ(0) - 250), 200 * s, 0, 7); c.fill();
  // roads
  const col = { exp: '#f0c24b', ring: '#e6e6e6', byp: '#d8d8d8', rj: '#cfc6b8', kn: '#d6dbe6', svc: '#bfbfbf' };
  for (const e of GRAPH.edges) { if (e.kind === 'city') continue; const A = GRAPH.nodes[e.a], B = GRAPH.nodes[e.b]; c.strokeStyle = col[e.kind] || '#ccc'; c.lineWidth = Math.max(2, e.hw * 2 * s * (e.kind === 'exp' ? 1.2 : 1)); c.lineCap = 'round'; c.beginPath(); c.moveTo(X(A.x), Z(A.z)); c.lineTo(X(B.x), Z(B.z)); c.stroke(); }
  c.strokeStyle = '#f0c24b'; c.lineWidth = EXP.hw * 2 * s * 1.2; c.beginPath(); c.moveTo(X(EXP.x0), Z(EXP.z)); c.lineTo(X(rjX(0)), Z(EXP.z)); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.85)'; c.font = '700 22px Teko, sans-serif'; c.textAlign = 'center';
  for (const [t, x, z] of [['RAJGARH', rjX(3), rjZ(3) + 30], ['RAJGARH QILA', rjX(3) + 40, rjZ(0) - 250], ['KESAR NAGAR', knX(3), knZ(3)], ['CANTONMENT', 1840, -900], ['CENTRAL JAIL', 1990, 600], ['NH-48', 1450, 40], ['RING ROAD', 1880, 1200]]) c.fillText(t, X(x), Z(z));
}
