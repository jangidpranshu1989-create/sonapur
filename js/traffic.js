import { G } from './state.js';
import { Vehicle, TRAFFIC_MIX, SPECS } from './vehicle.js';
import { Actor, spawnPed, updatePed, updateFighter } from './actors.js';
import { rp, N, FLY, nearestNode, roadPath, HRW, R0, STEP, isLand, groundAt } from './city.js';
import { clamp, angDiff, pick } from './toon.js';
import { GraphDriver, regionSpawn, graphRoute } from './region.js';
import { regionBlock } from './world.js';

const LANE = 3.1;
const left = (dx, dz) => [dz, -dx];

// ---------------------------------------------------------------- road-following driver
export class RoadDriver {
  constructor(v, i, j, dx, dz, o = {}) {
    this.v = v; this.ni = i; this.nj = j; this.dx = dx; this.dz = dz; // heading toward node (ni,nj)
    this.wps = []; this.cruise = o.cruise || 11 + Math.random() * 4; this.mode = o.mode || 'traffic';
    this.lane = o.lane ?? LANE; this.stuck = 0; this.rev = 0; this.bumped = 0; this.honkT = 0;
    this.planSegment();
  }
  lanePt(x, z, dx, dz, along) { const [lx, lz] = left(dx, dz); return [x + dx * along + lx * this.lane, z + dz * along + lz * this.lane]; }
  planSegment() {
    const tx = rp(this.ni), tz = rp(this.nj);
    this.wps.push(this.lanePt(tx, tz, this.dx, this.dz, -14));
    this.wps.push({ node: true });
  }
  options() {
    const out = []; const onDeck = this.v.pos.y > 2.2;
    for (const [dx, dz] of [[this.dx, this.dz], [this.dz, -this.dx], [-this.dz, this.dx]]) {
      const i2 = this.ni + dx, j2 = this.nj + dz;
      if (i2 < 0 || j2 < 0 || i2 >= N || j2 >= N) continue;
      if (onDeck && (dx !== this.dx || dz !== this.dz)) continue;
      if (!onDeck && this.nj === FLY.road && dz === 0 && ((this.ni === 1 && dx === -1) || (this.ni === 14 && dx === 1))) continue;
      out.push([dx, dz, (dx === this.dx && dz === this.dz) ? 2 : 1]);
    }
    if (!out.length) out.push([-this.dx, -this.dz, 1]);
    return out;
  }
  chooseNext() {
    const opts = this.options(); let pickD;
    if (this.mode === 'flee') {
      const P = G.player.vehicle ? G.player.vehicle.pos : G.player.pos;
      let best = -1e9; for (const o of opts) { const nx = rp(this.ni + o[0]), nz = rp(this.nj + o[1]); const sc = Math.hypot(nx - P.x, nz - P.z) + Math.random() * 120 + (this.nj === FLY.road || this.nj + o[1] === FLY.road ? 60 : 0); if (sc > best) { best = sc; pickD = o; } }
    } else if (this.mode === 'route' && this.route && this.route.length) {
      const n = this.route.shift(); pickD = [clamp(n[0] - this.ni, -1, 1), clamp(n[1] - this.nj, -1, 1)];
      if (!pickD[0] && !pickD[1]) pickD = opts[0];
    } else {
      const tot = opts.reduce((s, o) => s + o[2], 0); let r = Math.random() * tot; pickD = opts[0];
      for (const o of opts) { r -= o[2]; if (r <= 0) { pickD = o; break; } }
    }
    const tx = rp(this.ni), tz = rp(this.nj);
    this.dx = pickD[0]; this.dz = pickD[1];
    this.wps.push(this.lanePt(tx, tz, this.dx, this.dz, 12));
    this.ni += this.dx; this.nj += this.dz;
    this.planSegment();
  }
  update(dt) {
    const v = this.v; if (v.dead) { v.drive(dt, { throttle: 0, steer: 0, brake: true }); return; }
    if (this.wps.length && this.wps[0].node) { this.wps.shift(); this.chooseNext(); }
    const wp = this.wps[0];
    const dx = wp[0] - v.pos.x, dz = wp[1] - v.pos.z, d = Math.hypot(dx, dz);
    if (d < 5) { this.wps.shift(); return this.update(dt); }
    const want = Math.atan2(dx, dz); const ad = angDiff(v.heading, want);
    let steer = clamp(-ad * 2.2, -1, 1);
    let target = this.cruise * (Math.abs(ad) > 0.35 ? 0.55 : 1);
    // obstacle look-ahead
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    let block = 99, blocker = null;
    const look = 8 + Math.abs(v.speed) * 0.9;
    for (const o of G.vehicles) { if (o === v) continue; const ox = o.pos.x - v.pos.x, oz = o.pos.z - v.pos.z; const f = ox * fx + oz * fz; if (f < 0 || f > look) continue; const s = Math.abs(ox * fz - oz * fx); if (s < 2.3 && Math.abs(o.pos.y - v.pos.y) < 2) { const gap = f - (o.spec.len + v.spec.len) / 2; if (gap < block) { block = gap; blocker = o; } } }
    if (this.mode !== 'flee') for (const a of G.actors) { if (a.dead || a.vehicle) continue; const ox = a.pos.x - v.pos.x, oz = a.pos.z - v.pos.z; const f = ox * fx + oz * fz; if (f < 0 || f > look) continue; const s = Math.abs(ox * fz - oz * fx); if (s < 1.8 && Math.abs(a.pos.y - v.pos.y) < 2) { const gap = f - v.spec.len / 2; if (gap < block) { block = gap; blocker = a; } } }
    if (block < 99) target = Math.min(target, Math.max(0, (block - 2.5) * 1.3));
    let throttle = clamp((target - v.speed) * 0.4, -1, 1), brake = target < 0.5 && v.speed > 0.5;
    if (blocker && (blocker === G.player || blocker === G.player?.vehicle) && block < 6) { this.honkT -= dt; if (this.honkT < 0) { this.honkT = 2 + Math.random() * 2; G.audio?.horn(v); } }
    // unstick
    if (Math.abs(v.speed) < 0.6 && target > 3) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt);
    if (this.stuck > 2.5) { this.rev = 1.2; this.stuck = 0; }
    if (this.rev > 0) { this.rev -= dt; throttle = -1; steer = -steer; brake = false; }
    v.drive(dt, { throttle, steer, brake });
  }
}

// ---------------------------------------------------------------- spawn helpers
function laneSpawnNear(px, pz, minD, maxD) {
  for (let tries = 0; tries < 14; tries++) {
    const ang = Math.random() * Math.PI * 2, dist = minD + Math.random() * (maxD - minD);
    const x = px + Math.cos(ang) * dist, z = pz + Math.sin(ang) * dist;
    const [ni, nj] = nearestNode(x, z);
    const horiz = Math.random() < 0.5;
    const dirs = horiz ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]];
    const [dx, dz] = pick(Math.random, dirs);
    const pi = ni - dx, pj = nj - dz; if (pi < 0 || pj < 0 || pi >= N || pj >= N) continue;
    if (nj === FLY.road && dz === 0 && (ni <= 1 || ni >= 14 || pi <= 1 || pi >= 14)) continue;
    // position mid-segment
    const ax = rp(pi), az = rp(pj), bx = rp(ni), bz = rp(nj); const t = 0.25 + Math.random() * 0.5;
    const [lx, lz] = left(dx, dz);
    const sx = ax + (bx - ax) * t + lx * LANE, sz = az + (bz - az) * t + lz * LANE;
    if (Math.hypot(sx - px, sz - pz) < minD * 0.8) continue;
    if (G.vehicles.some(v => Math.hypot(v.pos.x - sx, v.pos.z - sz) < 9)) continue;
    return { x: sx, z: sz, ni, nj, dx, dz };
  }
  return null;
}

// ---------------------------------------------------------------- managers
export const Traffic = {
  pedT: 0, carT: 0,
  update(dt) {
    const P = G.player; const pp = P.vehicle ? P.vehicle.pos : P.pos;
    this.carT -= dt; this.pedT -= dt;
    // cars
    let count = 0;
    for (let i = G.vehicles.length - 1; i >= 0; i--) {
      const v = G.vehicles[i];
      const d = Math.hypot(v.pos.x - pp.x, v.pos.z - pp.z);
      if (v.ai && v.ai.update) v.ai.update(dt); else if (v.driver !== 'player') v.drive(dt, { throttle: 0, steer: 0, brake: true });
      if ((v.ai instanceof RoadDriver || v.ai instanceof GraphDriver) && v.ai.mode === 'traffic') count++;
      if (!v.persistent && v.driver !== 'player' && d > 290) v.remove();
      else if (v.dead && v.driver !== 'player' && !v.persistent && d > 120) v.remove();
    }
    if (this.carT <= 0 && count < G.q.traffic && pp.x > -945) {
      this.carT = 0.35;
      if (pp.x > 940) {
        const s = regionSpawn(pp.x, pp.z, 90, 260);
        if (s) { const hw = s.kind === 'exp'; const type = pick(Math.random, hw ? ['sedan', 'sedan', 'sports', 'van', 'bus', 'taxi', 'suv', 'suv', 'super'] : TRAFFIC_MIX); const v = new Vehicle(SPECS[type] ? type : 'van', s.x, s.z, s.heading); v.speed = hw ? 20 : 9; v.driver = 'ai'; v.ai = new GraphDriver(v, s.from, s.link, { t: s.t }); }
      }
      const s = pp.x < 1000 ? laneSpawnNear(pp.x, pp.z, 90, 230) : null;
      if (s) { const type = pick(Math.random, TRAFFIC_MIX); const v = new Vehicle(type, s.x, s.z, Math.atan2(s.dx, s.dz)); v.speed = 8; v.driver = 'ai'; v.ai = new RoadDriver(v, s.ni, s.nj, s.dx, s.dz, { cruise: type === 'bus' ? 9 : type === 'rickshaw' ? 9 : undefined }); }
    }
    // parked cars near curb
    if (!this.parkT || this.parkT < 0) {
      this.parkT = 1.2;
      const parked = G.vehicles.filter(v => v.parked).length;
      if (parked < 6 && pp.x > -945 && pp.x < 1000) {
        const s = laneSpawnNear(pp.x, pp.z, 45, 130);
        if (s) { const [lx, lz] = left(s.dx, s.dz); const x = s.x + lx * 4.6, z = s.z + lz * 4.6; if (!G.vehicles.some(v => Math.hypot(v.pos.x - x, v.pos.z - z) < 7)) { const v = new Vehicle(pick(Math.random, ['sedan', 'sedan', 'taxi', 'sports', 'rickshaw', 'van']), x, z, Math.atan2(s.dx, s.dz)); v.parked = true; } }
      }
    }
    this.parkT -= dt;
    // peds
    let peds = 0;
    for (let i = G.actors.length - 1; i >= 0; i--) {
      const a = G.actors[i]; if (a.kind !== 'ped') continue; peds++;
      const d = Math.hypot(a.pos.x - pp.x, a.pos.z - pp.z);
      if ((d > 150 && !a.persistent) || (a.dead && a.deadT > 30)) { a.remove(); continue; }
      if (d < 120) updatePed(a, dt); else if (!a.dead) { a.st += a.dir * a.walkSp * dt; }
      if (a.dead) a.deadT += dt;
    }
    if (this.pedT <= 0 && peds < G.q.peds && isLand(pp.x, pp.z) && pp.x > -945) {
      this.pedT = 0.25;
      const ang = Math.random() * Math.PI * 2, dist = 40 + Math.random() * 70;
      const x = pp.x + Math.cos(ang) * dist, z = pp.z + Math.sin(ang) * dist;
      const rb = x > 1000 ? regionBlock(x, z) : null;
      if (rb && !rb.road) spawnPed(x, z, rb);
      else if (x > R0 + 5 && x < -R0 - 5 && z > R0 + 5 && z < -R0 - 5) {
        const bi = Math.floor((x - R0) / STEP), bj = Math.floor((z - R0) / STEP);
        if (bi >= 0 && bj >= 0 && bi < 15 && bj < 15) spawnPed(x, z);
      }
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
    if (G.wanted > before) { G.ui?.toast(G.wanted === 1 ? 'Police ko khabar ho gayi!' : `Wanted level badh gaya: ${G.wanted} star`, 'warn'); G.audio?.alarm(); }
  },
  setWanted(w) { G.wanted = w; G.heat = THRESH[w]; G.lastSeen = G.time; },
  clear() { G.wanted = 0; G.heat = 0; this.arrest = 0; },
  arrestTick(dt) { this.arrest += dt; },
  update(dt) {
    const P = G.player; const pp = P.vehicle ? P.vehicle.pos : P.pos;
    const cops = G.actors.filter(a => a.kind === 'cop' && !a.dead);
    const cars = G.vehicles.filter(v => (v.type === 'police' || v.type === 'army') && !v.dead && v.ai && v.ai.police);
    // spotted?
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
      // dispatch
      const want = Math.min([0, 1, 2, 3, 4, 5][G.wanted], G.quality === 'low' ? 3 : 5);
      this.spawnT = (this.spawnT || 0) - dt;
      if (cars.length < want && this.spawnT <= 0 && pp.x > -945) {
        this.spawnT = 4;
        const army = G.wanted >= 5 && Math.random() < 0.55;
        let x, z, hd;
        if (pp.x > 940) { const r = regionSpawn(pp.x, pp.z, 110, 210); if (r) { x = r.x; z = r.z; hd = r.heading; } }
        else { const r = laneSpawnNear(pp.x, pp.z, 110, 180); if (r) { x = r.x; z = r.z; hd = Math.atan2(r.dx, r.dz); } }
        if (x != null) {
          const v = new Vehicle(army ? 'army' : 'police', x, z, hd); v.speed = 18; v.driver = 'ai'; v.sirenOn = !army; v.army = army;
          v.ai = new PursuitDriver(v); v.ai.police = true;
          if (army && !this.armyTold) { this.armyTold = true; G.ui?.toast('FAUJ bulayi gayi — Cantonment se Army aa rahi hai!', 'warn'); }
        }
      }
      // roadblock at 4+ stars
      this.rbT = (this.rbT || 6) - dt;
      if (G.wanted >= 4 && P.vehicle && Math.abs(P.vehicle.speed) > 12 && this.rbT <= 0) {
        this.rbT = 22;
        const v0 = P.vehicle, fx = Math.sin(v0.heading), fz = Math.cos(v0.heading), ax = pp.x + fx * 150, az = pp.z + fz * 150;
        if (isLand(ax, az) && Math.abs(groundAt(ax, az, pp.y) - pp.y) < 1.5) {
          for (const k of [-1, 1]) { const rx = ax + fz * k * 3.2, rz = az - fx * k * 3.2; const c = new Vehicle(G.wanted >= 5 ? 'army' : 'police', rx, rz, v0.heading + Math.PI / 2 + k * 0.25); c.parked = true; c.sirenOn = G.wanted < 5; c.driver = null; c.ai = { police: true, update: (d) => c.drive(d, { throttle: 0, steer: 0, brake: true }) };
            spawnCop(rx - fx * 4, rz - fz * 4, c); }
          G.ui?.toast('Aage NAKABANDI — raasta badlo!', 'warn');
        }
      }
      // ground units from 1 star when player on foot
      if (!P.vehicle && cops.length < 1 + G.wanted && (this.footT = (this.footT || 0) - dt) <= 0 && G.wanted >= 1) {
        this.footT = 6;
        const ang = Math.random() * 6.28, x = pp.x + Math.cos(ang) * 45, z = pp.z + Math.sin(ang) * 45;
        if (isLand(x, z) && groundAt(x, z, 0) > -1 && !(groundAt(x, z, 0) > 1)) spawnCop(x, z);
      }
    } else { G.searching = false; this.arrest = Math.max(0, this.arrest - dt); }
    // arrest progress decays
    if (this.arrest > 0) { this.arrest -= dt * 0.5; if (this.arrest > 2.2 && !P.vehicle && G.wanted >= 1) { this.arrest = 0; G.game?.busted(); } }
    // cops AI
    for (const c of G.actors) if (c.kind === 'cop' && !c.cine) { updateFighter(c, dt); if (G.wanted === 0 && Math.hypot(c.pos.x - pp.x, c.pos.z - pp.z) > 90) c.remove(); }
    for (const v of G.vehicles) if ((v.type === 'police' || v.type === 'army') && v.ai && v.ai.police && G.wanted === 0) { v.ai.police = false; v.sirenOn = false; if (v.pos.x > 960 || v.parked) { v.ai = null; v.parked = true; } else v.ai = new RoadDriver(v, ...nearestNode(v.pos.x, v.pos.z), 1, 0); }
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
// police car chasing the player through the grid
export class PursuitDriver {
  constructor(v, s) { this.v = v; this.repath = 0; this.wps = []; this.stuck = 0; this.rev = 0; this.deployed = false; }
  update(dt) {
    const v = this.v; if (v.dead) { v.drive(dt, { throttle: 0, brake: true }); return; }
    const P = G.player; const pp = P.vehicle ? P.vehicle.pos : P.pos;
    const d = Math.hypot(pp.x - v.pos.x, pp.z - v.pos.z);
    this.repath -= dt;
    if (this.repath <= 0) {
      this.repath = 1.5;
      if (v.pos.x > 960 || pp.x > 960) this.wps = graphRoute(v.pos.x, v.pos.z, pp.x, pp.z).slice(1);
      else { const a = nearestNode(v.pos.x, v.pos.z), b = nearestNode(pp.x, pp.z); this.wps = roadPath(a, b).map(n => [rp(n[0]), rp(n[1])]); }
      if (this.wps.length > 1 && Math.hypot(this.wps[0][0] - v.pos.x, this.wps[0][1] - v.pos.z) < 20) this.wps.shift();
    }
    let tx, tz;
    const direct = d < 42 && Math.abs(pp.y - v.pos.y) < 3;
    if (direct) { const pv = P.vehicle; tx = pp.x + (pv ? Math.sin(pv.heading) * pv.speed * 0.5 : 0); tz = pp.z + (pv ? Math.cos(pv.heading) * pv.speed * 0.5 : 0); }
    else { while (this.wps.length && Math.hypot(this.wps[0][0] - v.pos.x, this.wps[0][1] - v.pos.z) < 9) this.wps.shift(); const w = this.wps[0] || [pp.x, pp.z]; tx = w[0]; tz = w[1]; }
    const want = Math.atan2(tx - v.pos.x, tz - v.pos.z), ad = angDiff(v.heading, want);
    let steer = clamp(-ad * 2.4, -1, 1);
    let target = direct ? (P.vehicle ? 50 : Math.max(0, (d - 9) * 1.5)) : (Math.abs(ad) > 0.5 ? 12 : 34);
    let throttle = clamp((target - v.speed) * 0.35, -1, 1), brake = target < 1 && v.speed > 1;
    if (Math.abs(v.speed) < 0.8 && target > 3) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt);
    if (this.stuck > 1.8) { this.rev = 1.1; this.stuck = 0; }
    if (this.rev > 0) { this.rev -= dt; throttle = -1; steer = -steer; brake = false; }
    v.drive(dt, { throttle, steer, brake });
    // deploy officers
    if (!P.vehicle && d < 16 && Math.abs(v.speed) < 3 && !this.deployed) {
      this.deployed = true; const fx = Math.cos(v.heading), fz = -Math.sin(v.heading);
      spawnCop(v.pos.x + fx * 2, v.pos.z + fz * 2, v); spawnCop(v.pos.x - fx * 2, v.pos.z - fz * 2, v);
    }
    if (P.vehicle && this.deployed && d > 30) this.deployed = false;
  }
}
