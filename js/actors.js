import * as THREE from 'three';
import { makeHuman, animHuman, randomLook, LOOKS } from './human.js';
import { G } from './state.js';
import { groundAt, collideWorld, railClamp, rayWorld, isLand, WATER_Y, BOUNDS } from './city.js';
import { NET, nearestSeg, projSeg, segsAt } from './delhi/net.js';
import { clamp, angDiff } from './toon.js';

export const WEAPONS = {
  fists: { name: 'Mukka', dmg: 16, rate: 0.45, range: 1.9, melee: true },
  pistol: { name: 'Desi Pistol', dmg: 34, rate: 0.32, range: 55, clip: 12, spread: 0.02 },
  smg: { name: 'SMG Toofan', dmg: 21, rate: 0.085, range: 50, clip: 32, spread: 0.05 },
  shotgun: { name: 'Dunali Shotgun', dmg: 70, rate: 0.85, range: 22, clip: 6, spread: 0.12, pellets: 6 },
  rifle: { name: 'Rifle INSAS', dmg: 38, rate: 0.12, range: 90, clip: 30, spread: 0.015 },
};

let aid = 1;
export const PED_POOL = [];
export class Actor {
  constructor(kind, look, x, z, o = {}) {
    this.id = aid++; this.kind = kind; this.name = o.name || null;
    this.lookKey = typeof look === 'string' ? look : null;
    const L = typeof look === 'string' ? LOOKS[look] : look;
    this.h = o.h || makeHuman(L, o.lite ?? (kind === 'ped' || kind === 'cop' || kind === 'goon'));
    this.mesh = this.h.root; this.pos = this.mesh.position;
    this.pos.set(x, Math.max(0, groundAt(x, z, 0)), z);
    this.heading = o.heading || 0; this.vy = 0; this.vel = new THREE.Vector2();
    this.hp = o.hp || 100; this.maxHp = this.hp; this.armor = 0;
    this.weapon = o.weapon || 'fists'; this.cool = Math.random() * 0.5; this.clip = WEAPONS[this.weapon].clip || 0;
    this.dead = false; this.deadT = 0; this.state = o.state || 'walk'; this.t = 0; this.stateT = 0;
    this.anim = { speed: 0, aim: false, punch: 0, air: false, dead: false, swim: false, aimPitch: 0 };
    this.vehicle = null; this.hostile = !!o.hostile; this.persistent = !!o.persistent; this.mission = o.mission || null;
    this.radius = 0.38; this.air = false; this.swim = false; this.accuracy = o.accuracy ?? 0.5;
    this.setWeapon(this.weapon);
    G.scene.add(this.mesh); G.actors.push(this);
  }
  setWeapon(w) {
    this.weapon = w; const g = this.h.gun; g.visible = w !== 'fists';
    this.h.gunPistol.visible = w === 'pistol'; this.h.gunSmg.visible = w === 'smg'; if (this.h.gunShot) { this.h.gunShot.visible = w === 'shotgun'; this.h.gunRifle.visible = w === 'rifle'; }
    this.clip = WEAPONS[w].clip || 0;
  }
  center() { return { x: this.pos.x, y: this.pos.y + 1.15, z: this.pos.z }; }
  // move toward world direction (wx,wz) normalized at speed m/s
  move(dt, wx, wz, speed, face = true) {
    // real-world feel: almost no steering in the air (momentum carries), landing / roll bleeds speed
    const acc = this.air ? 0.7 : (this.accel || 14) * (this.landT > 0 ? 0.35 : 1);
    if (this.landT > 0) speed *= this.rollT > 0 ? 1.15 : 0.45;
    const tx = wx * speed, tz = wz * speed;
    this.vel.x += (tx - this.vel.x) * Math.min(1, acc * dt);
    this.vel.y += (tz - this.vel.y) * Math.min(1, acc * dt);
    const sw = this.swim ? 0.45 : 1;
    this.pos.x += this.vel.x * dt * sw; this.pos.z += this.vel.y * dt * sw;
    this.physics(dt);
    const sp = Math.hypot(this.vel.x, this.vel.y);
    if (face && sp > 0.3) this.heading += angDiff(this.heading, Math.atan2(this.vel.x, this.vel.y)) * Math.min(1, dt * (this.turnRate || 12));
    this.anim.speed = sp * sw;
    if (this.landT > 0) this.landT -= dt; if (this.rollT > 0) this.rollT -= dt;
    this.anim.air = this.air && (this.airT || 0) > 0.08; this.anim.vy = this.vy; this.anim.land = this.landT > 0 ? (this.rollT > 0 ? 2 : this.landHard ? 1.5 : 1) : 0; this.anim.jumpPrep = this.jumpPrep > 0;
  }
  physics(dt) {
    const gy = groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (gy < -10) { // water
      this.swim = true; this.air = false; this.vy = 0;
      this.pos.y += (WATER_Y - 1.45 - this.pos.y) * Math.min(1, dt * 4);
    } else {
      this.swim = false;
      if (this.pos.y > gy + 0.05 || this.vy > 0) {
        this.vy -= 15.5 * dt; this.pos.y += this.vy * dt; if (!this.air) this.airT = 0; this.air = true; this.airT = (this.airT || 0) + dt; // g a bit above 9.81 = GTA-style weight
        if (this.pos.y <= gy) {
          const iv = -this.vy; const hsp = Math.hypot(this.vel.x, this.vel.y);
          if (iv > 13.5) this.damage((iv - 12) * 7, 'fall');
          // landing: soft hop -> quick knee bend; big drop at speed -> roll; big drop standing -> heavy land
          if (this.airT > 0.12) { if (iv > 9 && hsp > 3.5 && !this.dead) { this.rollT = 0.75; this.landT = 0.75; } else this.landT = iv > 9 ? 0.55 : iv > 5 ? 0.22 : 0.1; this.landHard = iv > 9; }
          this.pos.y = gy; this.vy = 0; this.air = false;
        }
      } else { this.pos.y = gy; this.vy = 0; this.air = false; }
      if (this.pos.y < gy - 0.5 && this.pos.y > gy - 3) this.pos.y = gy; // climbing out of water at quay
    }
    collideWorld(this.pos, this.radius, this.pos.y, 1.7);
    railClamp(this.pos, this.pos.y);
    this.pos.x = clamp(this.pos.x, BOUNDS.x0, BOUNDS.x1); this.pos.z = clamp(this.pos.z, BOUNDS.z0, BOUNDS.z1);
  }
  face(x, z, dt, k = 14) { this.heading += angDiff(this.heading, Math.atan2(x - this.pos.x, z - this.pos.z)) * Math.min(1, dt * k); }
  damage(d, src, from) {
    if (this.dead) return;
    if (this.armor > 0 && src !== 'fall') { const a = Math.min(this.armor, d * 0.7); this.armor -= a; d -= a; }
    this.hp -= d; this.hurtT = 0.25; if (this.kind === 'player' && d > 4) G.haptic?.(Math.min(60, 10 + d));
    if (from) this.lastAttacker = from;
    if (this.hp <= 0) this.die(src, from);
    else if (this.onHurt) this.onHurt(src, from);
  }
  die(src, from) {
    this.dead = true; this.hp = 0; this.deadT = 0; this.anim.dead = true; this.anim.fallDir = Math.random() < 0.5 ? 1 : -1;
    if (this.onDie) { try { this.onDie(src, from); } catch (e) { console.error(e); } }
    this.setWeapon('fists');
    if (this.onDeath) this.onDeath(src, from);
    if (from === G.player && this.kind !== 'player') {
      G.stats.kills++;
      if (this.kind === 'cop') { G.stats.copKills++; G.police?.crime(4, 'cop-kill'); }
      else if (this.kind === 'ped') G.police?.crime(1.6, 'murder');
      if (this.kind === 'ped' && Math.random() < 0.6) G.fx?.cash(this.pos.x, this.pos.z, 20 + Math.floor(Math.random() * 180));
      if ((this.kind === 'goon' || this.kind === 'boss') && Math.random() < 0.7) G.fx?.cash(this.pos.x, this.pos.z, 100 + Math.floor(Math.random() * 400), this.weapon === 'fists' ? null : 'ammo');
    }
  }
  animate(dt) {
    if (this.hurtT > 0) this.hurtT -= dt;
    this.h.dist = this.distToCam || 0; this.h.hurt = this.hurtT > 0;
    animHuman(this.h, dt, this.anim);
    if (this.anim.punch > 0) this.anim.punch = Math.max(0, this.anim.punch - dt * 3.2);
    // body lean into turns (centripetal) + slight forward lean when accelerating hard
    const yr = angDiff(this.prevHead ?? this.heading, this.heading) / Math.max(dt, 1e-3); this.prevHead = this.heading;
    const spd = this.anim.speed || 0; const wantL = this.air || this.swim ? 0 : clamp(-yr * spd * 0.035, -0.28, 0.28);
    this.leanZ = (this.leanZ || 0) + (wantL - (this.leanZ || 0)) * Math.min(1, dt * 8);
    this.mesh.rotation.order = 'YXZ'; this.mesh.rotation.y = this.heading; this.mesh.rotation.z = this.leanZ;
    const vis = this.distToCam < G.q.outlineDist;
    for (const o of this.h.outlines) if (o) o.visible = vis;
  }
  remove() {
    if (this.removed) return;
    G.scene.remove(this.mesh); this.removed = true;
    const i = G.actors.indexOf(this); if (i >= 0) G.actors.splice(i, 1);
    // living street peds go back to a pool (SkeletonUtils.clone + new materials = 20-35 ms spike on phones)
    if (this.kind === 'ped' && !this.dead && !this.mission && !this.noPool && PED_POOL.length < 14) { this.setWeapon('fists'); this.h.prevDead = false; this.h.hurt = false; PED_POOL.push(this.h); }
  }
}

// ---------------------------------------------------------------- shooting helpers
const _v = new THREE.Vector3();
export function gunMuzzle(a) {
  const f = [Math.sin(a.heading), Math.cos(a.heading)];
  return { x: a.pos.x + f[0] * 0.55 + f[1] * 0.2, y: a.pos.y + (a.vehicle ? 1.2 : 1.42), z: a.pos.z + f[1] * 0.55 - f[0] * 0.2 };
}
export function hasLOS(a, b) {
  const o = a.center ? a.center() : a, t = b.center ? b.center() : b;
  const dx = t.x - o.x, dy = t.y - o.y, dz = t.z - o.z, d = Math.hypot(dx, dy, dz);
  return rayWorld(o.x, o.y, o.z, dx / d, dy / d, dz / d, d - 0.6, 1.5) >= d - 0.7;
}
// AI fires at target actor
export function aiShoot(a, target, dt) {
  if (G.surrendering && a.kind === 'cop') return false;
  const W = WEAPONS[a.weapon]; a.cool -= dt;
  if (a.cool > 0) return false;
  a.cool = W.rate * (a.kind === 'boss' ? 1 : 1.9) + Math.random() * 0.25;
  const m = gunMuzzle(a); const tc = target.vehicle ? { x: target.vehicle.pos.x, y: target.vehicle.pos.y + 1, z: target.vehicle.pos.z } : target.center();
  const d = Math.hypot(tc.x - m.x, tc.z - m.z);
  const tsp = target.vehicle ? Math.abs(target.vehicle.speed) : target.anim.speed;
  const p = clamp(a.accuracy * (1 - d / 60) * (1 - Math.min(0.6, tsp / 14)), 0.04, 0.85);
  const hit = Math.random() < p;
  const ex = hit ? 0 : (Math.random() - 0.5) * 3, ey = hit ? 0 : (Math.random() - 0.3) * 1.5;
  G.fx?.tracer(m.x, m.y, m.z, tc.x + ex, tc.y + ey, tc.z + ex * 0.5, '#ff8a5c');
  G.audio?.shot(a.weapon, Math.hypot(a.pos.x - G.camera.position.x, a.pos.z - G.camera.position.z));
  if (hit) {
    if (target.vehicle) target.vehicle.damage(W.dmg * 0.25);
    else target.damage(W.dmg * (a.kind === 'boss' ? 0.55 : 0.4), 'shot', a);
  }
  return true;
}

// ---------------------------------------------------------------- vehicles vs actors
export function actorVsVehicles(a, dt) {
  if (a.vehicle) return;
  for (const v of G.vehicles) {
    const dx = a.pos.x - v.pos.x, dz = a.pos.z - v.pos.z; const lim = v.spec.len / 2 + 1;
    if (dx * dx + dz * dz > lim * lim || Math.abs(a.pos.y - v.pos.y) > 2) continue;
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    let lz = dx * fx + dz * fz, lx = dx * fz - dz * fx; // local (forward, side)
    const hx = v.spec.wid / 2 + a.radius, hz = v.spec.len / 2 + a.radius;
    if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
      const sp = Math.abs(v.speed);
      if (sp > 7 && !a.dead && a.kind !== 'player') {
        a.damage(sp * 5, 'car', v.driver === 'player' ? G.player : null); a.vy = 4 + sp * 0.15; a.pos.y += 0.2;
        a.vel.x = fx * v.speed * 0.6; a.vel.y = fz * v.speed * 0.6; G.audio?.thud();
        if (v.driver === 'player' && a.kind === 'ped') G.police?.crime(0.6, 'hit-ped');
        v.speed *= 0.92;
      } else if (sp > 9 && a.kind === 'player') { a.damage(sp * 2.5, 'car'); a.vy = 5; a.vel.x = fx * v.speed * 0.5; a.vel.y = fz * v.speed * 0.5; }
      const px = hx - Math.abs(lx), pz = hz - Math.abs(lz);
      if (px < pz) lx = Math.sign(lx || 1) * hx; else lz = Math.sign(lz || 1) * hz;
      a.pos.x = v.pos.x + lz * fx + lx * fz; a.pos.z = v.pos.z + lz * fz - lx * fx;
    }
  }
}

// ---------------------------------------------------------------- peds (walk the real footpaths beside OSM roads)
const PQ = { t: 0, d: 0, px: 0, pz: 0, y: 0, s: -1, dist: 0 };
const walkable = (s) => NET.WC[NET.SW[s]] >= 2 && NET.NE[NET.SA[s]] < 0.4 && NET.NE[NET.SB[s]] < 0.4 && !(NET.WF[NET.SW[s]] & 8);
function footOff(s) { const w = NET.SW[s]; return NET.WHW[w] + (NET.WC[w] <= 4 ? 1.5 : 0.7); }
// point on footpath of seg s at param t (0..1) on side ws (+1 left of SA->SB)
function walkPos(s, t, ws, out) {
  const a = NET.SA[s], b = NET.SB[s], L = NET.SL[s]; const dx = (NET.NX[b] - NET.NX[a]) / L, dz = (NET.NZ[b] - NET.NZ[a]) / L; const off = footOff(s) * ws;
  out[0] = NET.NX[a] + (NET.NX[b] - NET.NX[a]) * t + dz * off; out[1] = NET.NZ[a] + (NET.NZ[b] - NET.NZ[a]) * t - dx * off; return out;
}
function snapPed(a, x, z) {
  const s = nearestSeg(x, z, 80, walkable); a.seg = s; if (s < 0) return false;
  projSeg(s, x, z, PQ); a.t = PQ.t; a.ws = PQ.d >= 0 ? 1 : -1; if (!a.dir) a.dir = Math.random() < 0.5 ? 1 : -1; return true;
}
const _w = [0, 0];
let pedSeed = 1000;
export function spawnPed(x, z, look = null) {
  const tmp = {}; if (!NET.ready || !snapPed(tmp, x, z)) return null;
  walkPos(tmp.seg, tmp.t, tmp.ws, _w); const px = _w[0], pz = _w[1];
  const pooled = !look && PED_POOL.length ? PED_POOL.pop() : null; if (pooled) pedSeed++;
  const a = new Actor('ped', look || (pooled ? null : randomLook(pedSeed++)), px, pz, pooled ? { h: pooled } : {});
  a.seg = tmp.seg; a.t = tmp.t; a.ws = tmp.ws; a.dir = Math.random() < 0.5 ? 1 : -1; a.walkSp = 1.1 + Math.random() * 0.6;
  a.hp = 60; a.maxHp = 60;
  a.onHurt = (src, from) => { if (from) { a.state = 'flee'; a.stateT = 8; a.threat = from.pos ? { x: from.pos.x, z: from.pos.z } : null; } };
  if (Math.random() < 0.14) { a.state = 'idle'; a.stateT = 5 + Math.random() * 10; }
  return a;
}
function pedNextSeg(a) {
  const node = a.dir > 0 ? NET.SB[a.seg] : NET.SA[a.seg]; const opts = [];
  for (const s2 of segsAt(node)) if (s2 !== a.seg && walkable(s2)) opts.push(s2);
  if (!opts.length) { a.dir = -a.dir; a.ws = -a.ws; return; } // dead end: turn round, cross to other footpath
  const s2 = opts[(Math.random() * opts.length) | 0]; const fwd = NET.SA[s2] === node;
  // keep to the same side relative to travel direction
  const sideTravel = a.ws * a.dir; a.seg = s2; a.dir = fwd ? 1 : -1; a.t = fwd ? 0 : 1; a.ws = sideTravel * a.dir;
}
export function updatePed(a, dt) {
  if (a.dead) { a.anim.speed = 0; a.physics(dt); return; }
  a.stateT -= dt;
  if (a.state === 'walk') {
    if (a.seg == null || a.seg < 0) { if (!snapPed(a, a.pos.x, a.pos.z)) { a.move(dt, 0, 0, 0); return; } }
    const L = NET.SL[a.seg] || 1; a.t += a.dir * a.walkSp * dt / L;
    if (a.t > 1 || a.t < 0) { a.t = clamp(a.t, 0, 1); pedNextSeg(a); }
    const look = 1.6 / (NET.SL[a.seg] || 1); walkPos(a.seg, clamp(a.t + a.dir * look, 0, 1), a.ws, _w);
    const dx = _w[0] - a.pos.x, dz = _w[1] - a.pos.z, d = Math.hypot(dx, dz) || 1;
    a.move(dt, dx / d, dz / d, d > 3 ? a.walkSp * 1.8 : a.walkSp);
    if (d > 25) snapPed(a, a.pos.x, a.pos.z);
    if (Math.random() < dt * 0.01) { a.state = 'idle'; a.stateT = 4 + Math.random() * 6; }
  } else if (a.state === 'idle') {
    a.move(dt, 0, 0, 0); a.anim.wave = false;
    if (a.stateT < 0) a.state = 'walk';
  } else if (a.state === 'flee') {
    const th = a.threat || G.player.pos;
    let dx = a.pos.x - th.x, dz = a.pos.z - th.z; const d = Math.hypot(dx, dz) || 1;
    a.move(dt, dx / d, dz / d, 6.0);
    if (a.stateT < 0 || d > 70) { a.state = 'walk'; snapPed(a, a.pos.x, a.pos.z); }
  } else if (a.state === 'cower') {
    a.move(dt, 0, 0, 0); a.anim.cower = true; if (a.stateT < 0) { a.anim.cower = false; a.state = 'flee'; a.stateT = 6; }
  }
}
// scare everyone nearby (gunshot / explosion)
export function panic(x, z, r, src) {
  for (const a of G.actors) {
    if (a.kind !== 'ped' || a.dead) continue;
    const d = Math.hypot(a.pos.x - x, a.pos.z - z);
    if (d < r) { if (Math.random() < 0.25 && d < r * 0.5) { a.state = 'cower'; a.stateT = 1.5 + Math.random() * 2; } else { a.state = 'flee'; a.stateT = 7 + Math.random() * 5; } a.threat = { x, z }; }
  }
}

// ---------------------------------------------------------------- hostile combat AI (goons, cops, boss)
export function updateFighter(a, dt) {
  if (a.dead) { a.anim.speed = 0; a.anim.aim = false; a.physics(dt); return; }
  const P = G.player;
  const tgt = a.target || P;
  if (!tgt || tgt.dead) { a.move(dt, 0, 0, 0); a.anim.aim = false; return; }
  const tp = tgt.vehicle ? tgt.vehicle.pos : tgt.pos;
  const dx = tp.x - a.pos.x, dz = tp.z - a.pos.z, d = Math.hypot(dx, dz) || 1;
  const engaged = a.kind !== 'cop' || G.wanted > 0;
  if (!engaged) { a.anim.aim = false; if (a.homeCar) { const hx = a.homeCar.pos.x - a.pos.x, hz = a.homeCar.pos.z - a.pos.z, hd = Math.hypot(hx, hz) || 1; if (hd > 2.5) a.move(dt, hx / hd, hz / hd, 3); else a.move(dt, 0, 0, 0); } else a.move(dt, 0, 0, 0); return; }
  if (a.activateDist && d > a.activateDist && !a.alerted) { a.move(dt, 0, 0, 0); a.anim.aim = false; return; }
  a.alerted = true;
  const W = WEAPONS[a.weapon];
  if (W.melee) {
    if (d > 1.5) a.move(dt, dx / d, dz / d, a.kind === 'cop' ? 5.5 : 5.2);
    else {
      a.move(dt, 0, 0, 0); a.face(tp.x, tp.z, dt);
      a.cool -= dt;
      if (a.kind === 'cop' && G.wanted <= 1 && !tgt.vehicle) { G.police?.arrestTick(dt * 1.6); }
      else if (a.cool <= 0 && !tgt.vehicle) { a.cool = 0.9 + Math.random() * 0.4; a.anim.punch = 1; G.audio?.punch(); if (Math.random() < 0.7) tgt.damage(a.kind === 'boss' ? 14 : 8, 'punch', a); }
    }
    a.anim.aim = false; return;
  }
  // ranged
  a.losT = (a.losT || 0) - dt;
  if (a.losT <= 0) { a.los = hasLOS(a, tgt.vehicle ? { x: tp.x, y: tp.y + 1, z: tp.z } : tgt); a.losT = 0.4 + Math.random() * 0.3; }
  const ideal = a.kind === 'boss' ? 11 : a.kind === 'cop' ? 12 : 10;
  if (!a.los || d > ideal + 8) { a.move(dt, dx / d, dz / d, a.kind === 'cop' ? 5.8 : 5.4); a.anim.aim = false; }
  else {
    a.strafe = (a.strafe || (Math.random() < 0.5 ? 1 : -1)); a.strafeT = (a.strafeT || 0) - dt;
    if (a.strafeT < 0) { a.strafe *= -1; a.strafeT = 1 + Math.random() * 2; }
    let mx = -dz / d * a.strafe * 0.6, mz = dx / d * a.strafe * 0.6;
    if (d < ideal - 4) { mx -= dx / d; mz -= dz / d; }
    const ml = Math.hypot(mx, mz) || 1;
    a.move(dt, mx / ml, mz / ml, 2.6, false); a.face(tp.x, tp.z, dt);
    a.anim.aim = true; a.anim.twoHand = a.weapon !== 'pistol';
    if (a.kind === 'cop' && G.wanted < 2) { a.anim.aim = false; return; }
    if (!(G.mode === 'play')) return;
    if (aiShoot(a, tgt, dt) && (a.weapon === 'smg' || a.weapon === 'rifle')) a.cool *= 0.5;
  }
}

// ---------------------------------------------------------------- friend / companion
export function updateFriend(a, dt) {
  const P = G.player;
  if (a.dead) { a.physics(dt); return; }
  if (a.guardTarget && !a.guardTarget.dead && !P.vehicle && !a.vehicle) { a.target = a.guardTarget; updateFighter(a, dt); return; }
  a.target = null;
  if (P.vehicle) {
    a.mesh.visible = false; a.vehicle = P.vehicle; a.pos.copy(P.vehicle.pos); a.pos.y += 0.2; return;
  }
  if (a.vehicle) { // exit with player
    a.vehicle = null; a.mesh.visible = true; const v = P.pos; a.pos.set(v.x + 1.5, v.y, v.z + 1.5);
  }
  if (a.follow === false) { a.move(dt, 0, 0, 0); a.face(P.pos.x, P.pos.z, dt, 3); return; }
  const dx = P.pos.x - a.pos.x, dz = P.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 1;
  if (d > 60) { a.pos.set(P.pos.x - Math.sin(P.heading) * 2, P.pos.y, P.pos.z - Math.cos(P.heading) * 2); }
  if (d > 2.6) a.move(dt, dx / d, dz / d, d > 7 ? 6.5 : 3.6);
  else { a.move(dt, 0, 0, 0); a.face(P.pos.x, P.pos.z, dt, 4); }
}
// static story NPC
export function updateStatic(a, dt) {
  if (a.dead) { a.physics(dt); return; }
  a.move(dt, 0, 0, 0, false);
  if (a.lookAtPlayer && G.player) { const d = Math.hypot(G.player.pos.x - a.pos.x, G.player.pos.z - a.pos.z); if (d < 14) a.face(G.player.pos.x, G.player.pos.z, dt, 4); a.anim.wave = d < 9 && d > 3; }
}
// built during the loading screen so the first minutes of play don't stutter
export function prewarmPeds(n) { for (let k = 0; k < n && PED_POOL.length < 14; k++) PED_POOL.push(makeHuman(randomLook(pedSeed++), true)); }
