import { G } from './state.js';
import { Vehicle, SPECS, pickTraffic, copCar } from './vehicle.js';
import { Actor, spawnPed, updatePed, updateFighter } from './actors.js';
import { isLand, groundAt, lanePt } from './city.js';
import { clamp, angDiff, pick } from './toon.js';
import { NET, projSeg, forSegsNear, nearestSeg, segsAt, otherEnd, canTravel, findPath, nearestNodeTo, routePts, CLS_SPEED } from './world/net.js';

const Q = { t: 0, d: 0, px: 0, pz: 0, y: 0, s: -1, dist: 0 };
const drivable = (s) => NET.WC[NET.SW[s]] <= 6;

// ---------------------------------------------------------------- road graph driver (left-hand traffic, lanes, flyovers)
// Follows OSM segments node to node. dir: +1 = SA→SB, -1 = SB→SA. Lane 0 = kerb (left) lane.
export class RoadDriver {
  constructor(v, a, b, c, d, o) {
    if (typeof a === 'object' && a !== null) o = a; o = o || {};
    this.v = v; this.mode = o.mode || 'traffic'; this.cruiseMul = o.cruise ? o.cruise / 14 : 0.85 + Math.random() * 0.3; this.fixedCruise = o.cruise || 0;
    this.stuck = 0; this.rev = 0; this.honkT = 0; this.route = []; this.next = -1; this.nextDir = 1;
    this.lane = o.lane ?? (Math.random() < 0.6 ? 0 : 1);
    this.attach(o.seg ?? -1);
    if (o.dest) this.routeTo(o.dest.x, o.dest.z);
  }
  attach(seg) {
    const v = this.v; let s = seg;
    if (s < 0) s = nearestSeg(v.pos.x, v.pos.z, 120, (s) => drivable(s) && Math.abs(((NET.NE[NET.SA[s]] + NET.NE[NET.SB[s]]) / 2) - v.pos.y) < 3);
    if (s < 0) s = nearestSeg(v.pos.x, v.pos.z, 300, drivable);
    this.s = s; if (s < 0) return;
    const a = NET.SA[s], b = NET.SB[s]; const ex = NET.NX[b] - NET.NX[a], ez = NET.NZ[b] - NET.NZ[a];
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    this.dir = (ex * fx + ez * fz) >= 0 ? 1 : -1;
    if (!canTravel(s, this.dir > 0 ? a : b)) this.dir = -this.dir;
    this.next = -1;
  }
  get to() { return this.dir > 0 ? NET.SB[this.s] : NET.SA[this.s]; }
  get from() { return this.dir > 0 ? NET.SA[this.s] : NET.SB[this.s]; }
  routeTo(x, z) { const a = this.to, b = nearestNodeTo(x, z); const p = findPath(a, b, 80000); this.route = p ? p.slice(1) : []; this.mode = 'route'; }
  laneOffset(s) {
    const w = NET.SW[s], hw = NET.WHW[w], n = Math.max(1, NET.WLN[w]); const oneway = NET.WF[w] & 1;
    const li = Math.min(this.lane, n - 1);
    if (oneway) { const lw = (hw * 2) / NET.WL[w]; return hw - lw * (li + 0.5); }
    const lw = hw / n; return hw - lw * (li + 0.5);
  }
  pickNext() {
    const node = this.to; const opts = []; const segs = segsAt(node);
    const a = NET.SA[this.s], b = NET.SB[this.s]; const cdx = (NET.NX[b] - NET.NX[a]) * this.dir, cdz = (NET.NZ[b] - NET.NZ[a]) * this.dir, cl = Math.hypot(cdx, cdz) || 1;
    const cls = NET.WC[NET.SW[this.s]], y0 = NET.NE[node];
    if (this.mode === 'route' && this.route.length) {
      const nn = this.route[0]; for (const s2 of segs) if (otherEnd(s2, node) === nn) { this.route.shift(); return [s2, NET.SA[s2] === node ? 1 : -1]; }
      this.route = [];
    }
    let P = null; if (this.mode === 'flee') P = G.player.vehicle ? G.player.vehicle.pos : G.player.pos;
    for (const s2 of segs) {
      if (s2 === this.s || !drivable(s2) || !canTravel(s2, node)) continue;
      const o = otherEnd(s2, node); const ndx = NET.NX[o] - NET.NX[node], ndz = NET.NZ[o] - NET.NZ[node], nl = Math.hypot(ndx, ndz) || 1;
      const dot = (cdx * ndx + cdz * ndz) / (cl * nl);
      if (dot < -0.5) continue; // no sharp U-ish turns
      const c2 = NET.WC[NET.SW[s2]];
      let w = 0.4 + (dot + 1) * 1.2 + (c2 <= cls ? 0.8 : c2 - cls > 2 ? -0.6 : 0) + (NET.SW[s2] === NET.SW[this.s] ? 1.5 : 0);
      if (Math.abs(NET.NE[o] - y0) > 2 && NET.SW[s2] !== NET.SW[this.s]) w *= 0.6;
      if (P) w = Math.hypot(NET.NX[o] - P.x, NET.NZ[o] - P.z) + Math.random() * 60 + dot * 30;
      opts.push([s2, NET.SA[s2] === node ? 1 : -1, Math.max(0.05, w)]);
    }
    if (!opts.length) return [this.s, -this.dir]; // dead end: U-turn
    if (P) { opts.sort((x, y) => y[2] - x[2]); return opts[0]; }
    const tot = opts.reduce((t, o) => t + o[2], 0); let r = Math.random() * tot;
    for (const o of opts) { r -= o[2]; if (r <= 0) return o; } return opts[0];
  }
  // target point `look` metres ahead along the lane
  target(look, out) {
    const v = this.v; let s = this.s, dir = this.dir;
    projSeg(s, v.pos.x, v.pos.z, Q); let rem = (dir > 0 ? 1 - Q.t : Q.t) * NET.SL[s];
    let used = 0, turn = 0;
    if (rem < look) {
      if (this.next < 0) { const [n, nd] = this.pickNext(); this.next = n; this.nextDir = nd; }
      used = rem; s = this.next; dir = this.nextDir; look -= rem; rem = NET.SL[s];
      const a = NET.SA[this.s], b = NET.SB[this.s], a2 = NET.SA[s], b2 = NET.SB[s];
      const h1 = Math.atan2((NET.NX[b] - NET.NX[a]) * this.dir, (NET.NZ[b] - NET.NZ[a]) * this.dir), h2 = Math.atan2((NET.NX[b2] - NET.NX[a2]) * dir, (NET.NZ[b2] - NET.NZ[a2]) * dir);
      turn = Math.abs(angDiff(h1, h2));
    }
    const a = NET.SA[s], b = NET.SB[s], L = NET.SL[s]; const fx = (NET.NX[b] - NET.NX[a]) / L * dir, fz = (NET.NZ[b] - NET.NZ[a]) / L * dir;
    const st = s === this.s ? (dir > 0 ? Q.t * L + look : (1 - Q.t) * L + look) : Math.min(look, L);
    const sx = dir > 0 ? NET.NX[a] : NET.NX[b], sz = dir > 0 ? NET.NZ[a] : NET.NZ[b];
    const off = this.laneOffset(s); const lx = fz, lz = -fx; // left of travel
    const t = Math.min(st, L);
    out.x = sx + fx * t + lx * off; out.z = sz + fz * t + lz * off; out.turn = turn; out.distNode = rem + used;
    return out;
  }
  advance() {
    const v = this.v; projSeg(this.s, v.pos.x, v.pos.z, Q);
    const done = this.dir > 0 ? Q.t >= 0.999 : Q.t <= 0.001;
    const remain = (this.dir > 0 ? 1 - Q.t : Q.t) * NET.SL[this.s];
    if (done || remain < 1.2) {
      if (this.next < 0) { const [n, nd] = this.pickNext(); this.next = n; this.nextDir = nd; }
      this.s = this.next; this.dir = this.nextDir; this.next = -1;
      const n = Math.max(1, NET.WLN[NET.SW[this.s]]); if (this.lane >= n) this.lane = n - 1;
    }
  }
  update(dt) {
    const v = this.v; if (v.dead) { v.drive(dt, { throttle: 0, steer: 0, brake: true }); return; }
    if (this.s < 0) { this.attach(-1); if (this.s < 0) { v.drive(dt, { throttle: 0, steer: 0, brake: true }); return; } }
    this.advance();
    const sp = Math.abs(v.speed); const tp = this.target(5 + sp * 0.55, _tp);
    const dx = tp.x - v.pos.x, dz = tp.z - v.pos.z;
    const want = Math.atan2(dx, dz); const ad = angDiff(v.heading, want);
    let steer = clamp(-ad * 2.4, -1, 1);
    const cls = NET.WC[NET.SW[this.s]];
    let cruise = this.fixedCruise || CLS_SPEED[cls] * this.cruiseMul;
    cruise = Math.min(cruise, (v.spec.max || 30) * 0.8);
    if (this.mode === 'flee') cruise = Math.max(cruise, this.fixedCruise || 22);
    let target = cruise;
    if (tp.turn > 0.35) target = Math.min(target, 5 + 14 * (1 - Math.min(1, tp.turn / 1.6)) + tp.distNode * 0.35);
    if (Math.abs(ad) > 0.5) target = Math.min(target, 7);
    // obstacle look-ahead
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    let block = 99, blocker = null; const look = 8 + sp * 0.9;
    for (const o of G.vehicles) { if (o === v) continue; const ox = o.pos.x - v.pos.x, oz = o.pos.z - v.pos.z; if (Math.abs(ox) > look + 6 || Math.abs(oz) > look + 6) continue; const f = ox * fx + oz * fz; if (f < 0 || f > look) continue; const s = Math.abs(ox * fz - oz * fx); if (s < (o.spec.wid + v.spec.wid) * 0.5 + 0.3 && Math.abs(o.pos.y - v.pos.y) < 2) { const gap = f - (o.spec.len + v.spec.len) / 2; if (gap < block) { block = gap; blocker = o; } } }
    if (this.mode !== 'flee') for (const a of G.actors) { if (a.dead || a.vehicle) continue; const ox = a.pos.x - v.pos.x, oz = a.pos.z - v.pos.z; if (Math.abs(ox) > look || Math.abs(oz) > look) continue; const f = ox * fx + oz * fz; if (f < 0 || f > look) continue; const s = Math.abs(ox * fz - oz * fx); if (s < v.spec.wid * 0.5 + 0.6 && Math.abs(a.pos.y - v.pos.y) < 2) { const gap = f - v.spec.len / 2; if (gap < block) { block = gap; blocker = a; } } }
    if (block < 99) {
      target = Math.min(target, Math.max(0, (block - 2.5) * 1.3));
      // Sonapur driving: overtake slow blockers by swapping lane on multi-lane roads
      if (blocker && blocker.spec && block < 14 && NET.WLN[NET.SW[this.s]] > 1 && Math.abs(blocker.speed || 0) < cruise * 0.6) { this.laneT = (this.laneT || 0) + dt; if (this.laneT > 1.2) { this.lane = this.lane ? 0 : 1; this.laneT = 0; } }
    }
    let throttle = clamp((target - v.speed) * 0.4, -1, 1), brake = target < 0.5 && v.speed > 0.5;
    if (blocker && block < 8) { this.honkT -= dt; if (this.honkT < 0) { this.honkT = 1.5 + Math.random() * 3; if (blocker === G.player || blocker === G.player?.vehicle || Math.random() < 0.35) G.audio?.horn(v); } }
    if (Math.abs(v.speed) < 0.6 && target > 3) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt);
    if (this.stuck > 2.5) { this.rev = 1.2; this.stuck = 0; }
    if (this.rev > 0) { this.rev -= dt; throttle = -1; steer = -steer; brake = false; }
    v.drive(dt, { throttle, steer, brake });
  }
}
const _tp = { x: 0, z: 0, turn: 0, distNode: 0 };
export const GraphDriver = RoadDriver;

// ---------------------------------------------------------------- spawn helpers
// a point in a lane on a road 'minD..maxD' from (px,pz); returns {x,z,heading,s,dir,cls}
export function laneSpawnNear(px, pz, minD, maxD, o = {}) {
  for (let tries = 0; tries < 16; tries++) {
    const ang = Math.random() * Math.PI * 2, dist = minD + Math.random() * (maxD - minD);
    const x = px + Math.cos(ang) * dist, z = pz + Math.sin(ang) * dist;
    const s = nearestSeg(x, z, 60, (s) => drivable(s) && (o.ground ? NET.NE[NET.SA[s]] < 0.3 : true) && NET.SL[s] > 6); if (s < 0) continue;
    const w = NET.SW[s]; const a = NET.SA[s], b = NET.SB[s], L = NET.SL[s];
    let dir = Math.random() < 0.5 ? 1 : -1; if (NET.WF[w] & 1) dir = 1;
    const t = 0.2 + Math.random() * 0.6; const fx = (NET.NX[b] - NET.NX[a]) / L * dir, fz = (NET.NZ[b] - NET.NZ[a]) / L * dir;
    const hw = NET.WHW[w], n = Math.max(1, NET.WLN[w]); const lane = Math.floor(Math.random() * Math.min(2, n));
    const off = (NET.WF[w] & 1) ? hw - (hw * 2 / NET.WL[w]) * (lane + 0.5) : hw - (hw / n) * (lane + 0.5);
    const sx = NET.NX[a] + (NET.NX[b] - NET.NX[a]) * t + fz * off, sz = NET.NZ[a] + (NET.NZ[b] - NET.NZ[a]) * t - fx * off;
    if (Math.hypot(sx - px, sz - pz) < minD * 0.8) continue;
    if (G.vehicles.some(v => Math.abs(v.pos.x - sx) < 10 && Math.abs(v.pos.z - sz) < 10)) continue;
    const y = NET.NE[a] + (NET.NE[b] - NET.NE[a]) * t;
    const cx = NET.NX[a] + (NET.NX[b] - NET.NX[a]) * t, cz = NET.NZ[a] + (NET.NZ[b] - NET.NZ[a]) * t;
    return { cx, cz, x: sx, z: sz, y, heading: Math.atan2(fx, fz), s, dir, lane, cls: NET.WC[w], hw, oneway: NET.WF[w] & 1 };
  }
  return null;
}
function placeOnRoad(v, sp) { v.pos.y = sp.y > 0.3 ? sp.y : groundAt(sp.x, sp.z, sp.y + 0.5); }

// ---------------------------------------------------------------- managers
export const Traffic = {
  pedT: 0, carT: 0, parkT: 0,
  update(dt) {
    const P = G.player; const pp = P.vehicle ? P.vehicle.pos : P.pos;
    this.carT -= dt; this.pedT -= dt;
    let count = 0;
    for (let i = G.vehicles.length - 1; i >= 0; i--) {
      const v = G.vehicles[i];
      const d = Math.hypot(v.pos.x - pp.x, v.pos.z - pp.z);
      if (v.ai && v.ai.update) { if (d < 420 || v.persistent || v.mission) v.ai.update(dt); } else if (v.driver !== 'player') v.drive(dt, { throttle: 0, steer: 0, brake: true });
      if (v.ai instanceof RoadDriver && v.ai.mode === 'traffic') count++;
      if (!v.persistent && v.driver !== 'player' && !v.mission && d > 300) v.remove();
      else if (v.dead && v.driver !== 'player' && !v.persistent && d > 120) v.remove();
    }
    if (this.carT <= 0 && count < G.q.traffic * 1.4 && NET.ready) {
      this.carT = 0.3;
      const s = laneSpawnNear(pp.x, pp.z, 90, 230);
      if (s) {
        const type = pickTraffic(s.cls);
        const v = new Vehicle(type, s.x, s.z, s.heading); placeOnRoad(v, s); v.speed = Math.min(CLS_SPEED[s.cls], v.spec.max * 0.6) * 0.7; v.driver = 'ai';
        v.ai = new RoadDriver(v, { seg: s.s, lane: s.lane }); v.ai.dir = s.dir;
      }
    }
    // parked cars and bikes at the kerb
    if (this.parkT <= 0) {
      this.parkT = 1.0;
      const parked = G.vehicles.filter(v => v.parked).length;
      if (parked < (G.q.tier === 'lite' ? 5 : 9) && NET.ready) {
        const s = laneSpawnNear(pp.x, pp.z, 40, 130, { ground: true });
        if (s && s.cls >= 2) { const lx = Math.cos(s.heading), lz = -Math.sin(s.heading); const kerb = s.hw - 1.1, sd = s.oneway ? 1 : 1; const x = s.cx + lx * kerb * sd, z = s.cz + lz * kerb * sd; if (!G.vehicles.some(v => Math.hypot(v.pos.x - x, v.pos.z - z) < 7)) { const v = new Vehicle(pickTraffic(s.cls, true), x, z, s.heading); v.parked = true; } }
      }
    }
    this.parkT -= dt;
    // peds
    let peds = 0;
    for (let i = G.actors.length - 1; i >= 0; i--) {
      const a = G.actors[i]; if (a.kind !== 'ped') continue; peds++;
      const d = Math.hypot(a.pos.x - pp.x, a.pos.z - pp.z);
      if ((d > 150 && !a.persistent) || (a.dead && a.deadT > 30)) { a.remove(); continue; }
      if (d < 120) updatePed(a, dt);
      if (a.dead) a.deadT += dt;
    }
    if (this.pedT <= 0 && peds < G.q.peds * 1.5 && NET.ready) {
      this.pedT = 0.22;
      const ang = Math.random() * Math.PI * 2, dist = 35 + Math.random() * 75;
      const x = pp.x + Math.cos(ang) * dist, z = pp.z + Math.sin(ang) * dist;
      if (isLand(x, z)) spawnPed(x, z);
    }
  },
};

// ---------------------------------------------------------------- police
const THRESH = [0, 1, 4, 9, 16, 25];
export const Police = {
  arrest: 0,
  crime(amount, kind) {
    if (G.flags.noCops) return;
    const before = G.wanted;
    G.heat = Math.min(40, G.heat + amount);
    let w = 0; for (let i = 5; i >= 1; i--) if (G.heat >= THRESH[i]) { w = i; break; }
    if (kind === 'cop-kill') w = Math.max(w, 2);
    if (w > G.wanted) { G.wanted = w; G.heat = Math.max(G.heat, THRESH[w]); }
    G.lastSeen = G.time;
    if (G.wanted > before) { G.ui?.toast(G.wanted === 1 ? 'Sonapur Police ko khabar ho gayi!' : `Wanted level badh gaya: ${G.wanted} star`, 'warn'); G.audio?.alarm(); }
  },
  setWanted(w) { G.wanted = w; G.heat = THRESH[w]; G.lastSeen = G.time; },
  clear() { G.wanted = 0; G.heat = 0; this.arrest = 0; },
  arrestTick(dt) { this.arrest += dt; },
  update(dt) {
    const P = G.player; const pp = P.vehicle ? P.vehicle.pos : P.pos;
    const cops = G.actors.filter(a => a.kind === 'cop' && !a.dead);
    const cars = G.vehicles.filter(v => (v.spec.cop || v.type === 'army') && !v.dead && v.ai && v.ai.police);
    let seen = false;
    for (const c of cops) if (Math.hypot(c.pos.x - pp.x, c.pos.z - pp.z) < 60) seen = true;
    for (const c of cars) if (Math.hypot(c.pos.x - pp.x, c.pos.z - pp.z) < 75) seen = true;
    if (G.wanted > 0) {
      if (seen) G.lastSeen = G.time;
      const escape = 9 + G.wanted * 3.5;
      G.searching = !seen && G.time - G.lastSeen > 2;
      if (G.time - G.lastSeen > escape) {
        G.wanted--; G.heat = THRESH[G.wanted]; G.lastSeen = G.time;
        if (G.wanted === 0) { G.ui?.toast('Police ne peecha chhod diya.', 'ok'); G.searching = false; }
      }
      const want = Math.min([0, 1, 2, 3, 4, 5][G.wanted], G.quality === 'low' || G.quality === 'lite' ? 3 : 5);
      this.spawnT = (this.spawnT || 0) - dt;
      if (cars.length < want && this.spawnT <= 0) {
        this.spawnT = 4;
        const army = G.wanted >= 5 && Math.random() < 0.55;
        const r = laneSpawnNear(pp.x, pp.z, 110, 190);
        if (r) {
          const v = new Vehicle(army ? 'army' : copCar(), r.x, r.z, r.heading); placeOnRoad(v, r); v.speed = 18; v.driver = 'ai'; v.sirenOn = !army; v.army = army;
          v.ai = new PursuitDriver(v); v.ai.police = true;
          if (army && !this.armyTold) { this.armyTold = true; G.ui?.toast('FAUJ bulayi gayi — Army cantonment se fauj aa rahi hai!', 'warn'); }
        }
      }
      this.rbT = (this.rbT || 6) - dt;
      if (G.wanted >= 4 && P.vehicle && Math.abs(P.vehicle.speed) > 12 && this.rbT <= 0) {
        this.rbT = 22;
        const v0 = P.vehicle, fx = Math.sin(v0.heading), fz = Math.cos(v0.heading), ax = pp.x + fx * 150, az = pp.z + fz * 150;
        if (isLand(ax, az) && Math.abs(groundAt(ax, az, pp.y) - pp.y) < 1.5) {
          for (const k of [-1, 1]) { const rx = ax + fz * k * 3.2, rz = az - fx * k * 3.2; const c = new Vehicle(G.wanted >= 5 ? 'army' : copCar(), rx, rz, v0.heading + Math.PI / 2 + k * 0.25); c.parked = true; c.sirenOn = G.wanted < 5; c.driver = null; c.ai = { police: true, update: (d) => c.drive(d, { throttle: 0, steer: 0, brake: true }) }; spawnCop(rx - fx * 4, rz - fz * 4, c); }
          G.ui?.toast('Aage NAKABANDI — raasta badlo!', 'warn');
        }
      }
      if (!P.vehicle && cops.length < 1 + G.wanted && (this.footT = (this.footT || 0) - dt) <= 0 && G.wanted >= 1) {
        this.footT = 6;
        const ang = Math.random() * 6.28, x = pp.x + Math.cos(ang) * 45, z = pp.z + Math.sin(ang) * 45;
        if (isLand(x, z) && groundAt(x, z, 0) > -1 && !(groundAt(x, z, 0) > 1)) spawnCop(x, z);
      }
    } else { G.searching = false; this.arrest = Math.max(0, this.arrest - dt); }
    if (this.arrest > 0) { this.arrest -= dt * 0.5; if (this.arrest > 2.2 && !P.vehicle && G.wanted >= 1) { this.arrest = 0; G.game?.busted(); } }
    for (const c of G.actors) if (c.kind === 'cop' && !c.cine) { updateFighter(c, dt); if (G.wanted === 0 && Math.hypot(c.pos.x - pp.x, c.pos.z - pp.z) > 90) c.remove(); }
    for (const v of G.vehicles) if ((v.spec.cop || v.type === 'army') && v.ai && v.ai.police && G.wanted === 0) { v.ai.police = false; v.sirenOn = false; if (v.parked) { v.ai = null; } else v.ai = new RoadDriver(v, {}); }
    G.sirenNear = cars.some(c => Math.hypot(c.pos.x - pp.x, c.pos.z - pp.z) < 140);
  },
};
export function spawnCop(x, z, car) {
  const sol = car ? car.type === 'army' : G.wanted >= 5 && Math.random() < 0.5;
  const c = new Actor('cop', sol ? 'soldier' : 'cop', x, z, { weapon: sol ? 'rifle' : G.wanted >= 4 ? (Math.random() < 0.5 ? 'shotgun' : 'smg') : G.wanted >= 2 ? 'pistol' : 'fists', hp: sol ? 170 : 90, hostile: true, accuracy: (sol ? 0.5 : 0.35) + G.wanted * 0.06 });
  c.soldier = sol;
  if (car) c.homeCar = car;
  return c;
}
// PCR van chasing the player along the real road graph
export class PursuitDriver {
  constructor(v) { this.v = v; this.repath = 0; this.wps = []; this.stuck = 0; this.rev = 0; this.deployed = false; }
  update(dt) {
    const v = this.v; if (v.dead) { v.drive(dt, { throttle: 0, brake: true }); return; }
    const P = G.player; const pp = P.vehicle ? P.vehicle.pos : P.pos;
    const d = Math.hypot(pp.x - v.pos.x, pp.z - v.pos.z);
    this.repath -= dt;
    if (this.repath <= 0) {
      this.repath = d > 250 ? 3 : 1.5;
      this.wps = routePts(v.pos.x, v.pos.z, pp.x, pp.z).slice(1);
      if (this.wps.length > 1 && Math.hypot(this.wps[0][0] - v.pos.x, this.wps[0][1] - v.pos.z) < 20) this.wps.shift();
    }
    let tx, tz;
    const direct = d < 42 && Math.abs(pp.y - v.pos.y) < 3;
    if (direct) { const pv = P.vehicle; tx = pp.x + (pv ? Math.sin(pv.heading) * pv.speed * 0.5 : 0); tz = pp.z + (pv ? Math.cos(pv.heading) * pv.speed * 0.5 : 0); }
    else { while (this.wps.length > 1 && Math.hypot(this.wps[0][0] - v.pos.x, this.wps[0][1] - v.pos.z) < 9) this.wps.shift(); const w = this.wps[0] || [pp.x, pp.z]; tx = w[0]; tz = w[1]; }
    const want = Math.atan2(tx - v.pos.x, tz - v.pos.z), ad = angDiff(v.heading, want);
    let steer = clamp(-ad * 2.4, -1, 1);
    let target = direct ? (P.vehicle ? 50 : Math.max(0, (d - 9) * 1.5)) : (Math.abs(ad) > 0.5 ? 12 : 30);
    let throttle = clamp((target - v.speed) * 0.35, -1, 1), brake = target < 1 && v.speed > 1;
    if (Math.abs(v.speed) < 0.8 && target > 3) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt);
    if (this.stuck > 1.8) { this.rev = 1.1; this.stuck = 0; }
    if (this.rev > 0) { this.rev -= dt; throttle = -1; steer = -steer; brake = false; }
    v.drive(dt, { throttle, steer, brake });
    if (!P.vehicle && d < 16 && Math.abs(v.speed) < 3 && !this.deployed) {
      this.deployed = true; const fx = Math.cos(v.heading), fz = -Math.sin(v.heading);
      spawnCop(v.pos.x + fx * 2, v.pos.z + fz * 2, v); spawnCop(v.pos.x - fx * 2, v.pos.z - fz * 2, v);
    }
    if (P.vehicle && this.deployed && d > 30) this.deployed = false;
  }
}
