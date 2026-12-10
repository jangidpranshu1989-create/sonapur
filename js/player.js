import * as THREE from 'three';
import { G } from './state.js';
import { Actor, WEAPONS, gunMuzzle, actorVsVehicles, hasLOS, panic, spawnPed } from './actors.js';
import { Input } from './input.js';
import { rayWorld, groundAt } from './city.js';
import { clamp, angDiff } from './toon.js';

export function createPlayer(x, z) {
  const p = new Actor('player', 'arjun', x, z, { hp: 200, persistent: true, lite: false });
  p.name = 'Arjun'; p.maxHp = 200; p.hp = 200; p.radius = 0.4;
  p.onHurt = () => { G.ui?.hurt(); };
  p.onDeath = () => { G.game?.wasted(); };
  G.player = p; return p;
}

const tmpV = new THREE.Vector3();
function camFwd() { const y = G.camYaw, p = G.camPitch; return [Math.sin(y) * Math.cos(p), Math.sin(-p) * 1, Math.cos(y) * Math.cos(p)]; }

// pick auto-aim target in a cone around camera forward
function findTarget(range) {
  const P = G.player; const f = camFwd(); const o = P.vehicle ? P.vehicle.pos : P.pos;
  let best = null, bs = 1e9;
  for (const a of G.actors) {
    if (a === P || a.dead || a.vehicle || a.friendly) continue;
    const dx = a.pos.x - o.x, dz = a.pos.z - o.z, d = Math.hypot(dx, dz); if (d > range || d < 0.5) continue;
    const dot = (dx * f[0] + dz * f[2]) / (d * Math.hypot(f[0], f[2]));
    const cone = P.vehicle ? 0.8 : 0.86; if (dot < cone) continue;
    const pr = (a.hostile || a.kind === 'cop' && G.wanted > 0 || a.kind === 'boss' ? 0 : 25) + d * 0.6 + (1 - dot) * 120;
    if (pr < bs && hasLOS(P, a)) { bs = pr; best = a; }
  }
  return best;
}

export const PlayerCtl = {
  fireCool: 0, punchCool: 0, stepT: 0, aimT: 0, target: null,
  update(dt) {
    const P = G.player; if (!P || P.dead) { if (P) { P.physics(dt); P.animate(dt); } return; }
    const canAct = G.mode === 'play';
    Input.update();
    this.tickDoors(dt);
    if (this.seq) { this.runSeq(dt); P.distToCam = 0; P.animate(dt); return; }
    if (P.vehicle) this.drive(dt, canAct); else this.foot(dt, canAct);
    // weapons
    if (canAct && Input.take('weapon')) this.cycleWeapon();
    if (Input.take('surrender') && G.wanted > 0 && !P.vehicle) G.game?.surrender();
    this.fireCool -= dt;
    if (canAct && (Input.held.fire) && this.fireCool <= 0) this.fire();
    if (this.aimT > 0) this.aimT -= dt;
    G.armor = P.armor;
    P.distToCam = 0; P.animate(dt);
    if (P.vehicle && this.canSeat(P.vehicle)) { this.placeInSeat(P.vehicle); P.mesh.rotation.set((P.vehicle.pitch || 0) - 0.2, P.heading, P.vehicle.roll || 0, 'YXZ'); }
    G.combat = this.aimT > 0 || G.actors.some(a => a.hostile && !a.dead && a.alerted && Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) < 50);
  },
  foot(dt, canAct) {
    const P = G.player; const y = G.camYaw;
    const fx = Math.sin(y), fz = Math.cos(y), rx = -Math.cos(y), rz = Math.sin(y);
    let mx = Input.mx, my = Input.my; const mag = Math.min(1, Math.hypot(mx, my));
    let wx = fx * my + rx * mx, wz = fz * my + rz * mx; const wl = Math.hypot(wx, wz) || 1; wx /= wl; wz /= wl;
    if (!canAct) { mx = my = 0; }
    const sprint = canAct && (Input.held.sprint) && G.stamina > 2 && mag > 0.5;
    const fat = G.l5?.fat || 0; const maxStam = (100 + G.skills.stamina) * (1 - Math.max(0, fat - 0.25) * 0.6); P.sprinting = sprint;
    if (sprint) { G.stamina -= dt * 14 * (1 - G.skills.stamina / 200) * (1 + fat * 0.8); G.skills.stamina = Math.min(100, G.skills.stamina + dt * 0.05); }
    else G.stamina = Math.min(maxStam, G.stamina + dt * 18);
    // analog gait: walk 0.9-2 m/s, jog ~4.3, sprint ~6.6; heavy guns slow you; sharp turns at speed bleed momentum
    let sp = mag < 0.05 ? 0 : mag < 0.6 ? 0.9 + mag * 1.9 : 3.2 + (mag - 0.6) * 2.75;
    if (sprint) sp = 6.6 * (0.9 + G.skills.stamina / 1000) * (1 - Math.max(0, fat - 0.3) * 0.35);
    if (P.weapon === 'rifle' || P.weapon === 'shotgun') sp *= 0.92;
    if (mag > 0.05) { const turn = Math.abs(angDiff(P.heading, Math.atan2(wx, wz))); if (turn > 1.6 && P.anim.speed > 3) sp *= 0.45; }
    // human inertia: ~0.5 s to reach a sprint, ~0.35 s to stop; tighter turns at walking pace
    P.accel = sp > P.anim.speed ? (sprint ? 4.2 : 6.5) : (P.anim.speed > 5 ? 5.5 : 8); P.turnRate = P.anim.speed > 5 ? 4.8 : P.anim.speed > 2.5 ? 7.5 : 11;
    if (P.jumpPrep > 0) sp *= 0.6;
    if (G.hunger < 10) sp *= 0.8;
    const aiming = this.aimT > 0 && P.weapon !== 'fists';
    if (aiming) sp *= 0.6;
    if (!canAct || mag < 0.05) P.move(dt, 0, 0, 0, !aiming); else P.move(dt, wx, wz, sp, !aiming);
    if (aiming) { const t = this.target; const tx = t ? t.pos.x : P.pos.x + Math.sin(y) * 10, tz = t ? t.pos.z : P.pos.z + Math.cos(y) * 10; P.face(tx, tz, dt, 20); }
    P.anim.aim = aiming; P.anim.twoHand = P.weapon === 'smg' || P.weapon === 'shotgun' || P.weapon === 'rifle';
    P.anim.aimPitch = clamp(-G.camPitch, -0.6, 0.6);
    if (P.anim.speed > 1 && !P.air) { this.stepT -= dt * P.anim.speed; if (this.stepT < 0) { this.stepT = 2.2; G.audio?.step(); } G.stats.distWalked += P.anim.speed * dt; }
    // jump: short knee-bend wind-up, then take-off (~0.75 m standing, a bit higher + longer with run-up)
    if (canAct && Input.take('jump') && !P.air && !P.swim && !(P.jumpPrep > 0) && !(P.landT > 0.15)) P.jumpPrep = 0.13;
    if (P.jumpPrep > 0) { P.jumpPrep -= dt; if (P.jumpPrep <= 0 && !P.air) { const run = Math.min(1, P.anim.speed / 6.6); P.vy = 4.7 + run * 0.6; P.pos.y += 0.04; P.air = true; P.airT = 0; P.vel.x *= 1.04; P.vel.y *= 1.04; G.audio?.step?.(); } }
    if (P.swim && !this.wasSwim) G.audio?.splash(); this.wasSwim = P.swim;
    actorVsVehicles(P, dt);
    // enter vehicle
    if (canAct && Input.take('enter')) { const v = this.nearCar(); if (v) this.beginEnter(v); }
    // punch auto-face
  },
  nearCar() {
    const P = G.player; let best = null, bd = 5.2;
    for (const v of G.vehicles) { if (v.dead && v.burn > 0) continue; const d = Math.hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z) - v.spec.len * 0.25; if (d < bd && Math.abs(v.pos.y - P.pos.y) < 2.5 && !v.noEnter) { bd = d; best = v; } }
    return best;
  },
  // ---- GTA / Indian Bike Driving 3D style get-in: walk to the driver door, door swings open, sit, door shuts
  doors: new Set(),
  setDoor(v, open) { const d = v?.model?.door; if (!d) return; v.doorWant = open; this.doors.add(v); },
  tickDoors(dt) {
    for (const v of this.doors) {
      const d = v.model?.door; if (!d || v.removed) { this.doors.delete(v); continue; }
      const u = d.userData, want = v.doorWant || 0, was = u.open;
      // hinge spring: opens with a little overshoot, slams shut
      u.vel = (u.vel || 0) + ((want - u.open) * 140 - (u.vel || 0) * 15) * dt; u.open = Math.max(0, Math.min(1.08, u.open + u.vel * dt));
      if (want === 0 && u.open <= 0.001 && was > 0.001) { u.open = 0; u.vel = 0; G.audio?.door?.(); }
      d.rotation.y = -u.side * u.open * 1.12;
      if (want === 0 && u.open === 0) this.doors.delete(v);
    }
  },
  seatOf(v) { // body-local seat (root of the seated rig) behind the steering wheel
    const u = v.model.door.userData; return new THREE.Vector3(u.x * 0.42, Math.max(-0.1, Math.min(0.45, u.y1 - 1.19)), u.zc - u.len * 0.2);
  },
  doorPoint(v) { const u = v.model.door.userData; return new THREE.Vector3(u.x + u.side * 0.62, 0, u.zc - u.len * 0.15); },
  canSeat(v) { return !!v?.model?.door && !v.two && !v.dead; },
  beginEnter(v) {
    const P = G.player;
    if (!this.canSeat(v) || v.driver === 'ai' || Math.abs(v.speed) > 1.5) { this.enter(v); if (this.canSeat(v)) { this.setDoor(v, 1); setTimeout(() => this.setDoor(v, 0), 450); this.placeInSeat(v); } return; }
    v.mesh.updateMatrixWorld(true);
    const T = v.mesh.localToWorld(this.doorPoint(v)); T.y = P.pos.y;
    this.seq = { v, ph: 'walk', t: 0, T, from: null };
    P.anim.aim = false; this.aimT = 0;
  },
  runSeq(dt) {
    const P = G.player, S = this.seq, v = S.v; S.t += dt;
    if (v.dead || v.removed || (v.driver && v.driver !== 'player')) { this.seq = null; this.setDoor(v, 0); P.anim.drive = false; return; }
    v.mesh.updateMatrixWorld(true);
    if (S.ph === 'walk') {
      const dx = S.T.x - P.pos.x, dz = S.T.z - P.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.25 || S.t > 2.2 || Input.take('enter')) { P.pos.x = S.T.x; P.pos.z = S.T.z; P.move(dt, 0, 0, 0, true); S.ph = 'open'; S.t = 0; this.setDoor(v, 1); G.audio?.door?.(); }
      else { P.move(dt, dx / d, dz / d, Math.min(3.4, 1.2 + d * 1.6), true); actorVsVehicles(P, dt); }
    } else if (S.ph === 'open') { // reach for the handle, door swings out
      P.move(dt, 0, 0, 0, false); P.heading += angDiff(P.heading, v.heading + Math.PI) * Math.min(1, dt * 10); P.anim.interact = S.t < 0.35;
      if (S.t > 0.42) { S.ph = 'in'; S.t = 0; S.from = P.pos.clone(); S.h0 = P.heading; P.anim.interact = false; P.anim.drive = true; P.anim.speed = 0; }
    } else if (S.ph === 'in') { // duck + slide in: arc from the door into the seat, turning to face forward
      const k = Math.min(1, S.t / 0.62), e = k * k * (3 - 2 * k); const seat = v.mesh.localToWorld(this.seatOf(v));
      P.pos.lerpVectors(S.from, seat, e); P.pos.y += Math.sin(e * Math.PI) * 0.12; P.heading = S.h0 + angDiff(S.h0, v.heading) * e;
      if (k >= 1) { S.ph = 'close'; S.t = 0; this.setDoor(v, 0); this.enter(v); this.placeInSeat(v); }
    } else if (S.ph === 'close') { this.placeInSeat(v); if (S.t > 0.3) { this.seq = null; } }
  },
  placeInSeat(v) {
    const P = G.player; if (!this.canSeat(v)) return;
    v.mesh.updateMatrixWorld(true); P.mesh.visible = G.settings.cam !== 2; P.anim.drive = true; P.anim.speed = 0; P.anim.aim = false;
    const seat = v.mesh.localToWorld(this.seatOf(v)); P.pos.copy(seat); P.heading = v.heading; P.mesh.scale.setScalar(0.93);
  },
  enter(v) {
    const P = G.player;
    if (v.dead) return;
    if (v.driver === 'ai') {
      // carjack
      const rx = -Math.cos(v.heading), rz = Math.sin(v.heading);
      const ped = spawnPed(v.pos.x - rx * 2.4, v.pos.z - rz * 2.4); if (ped) ped.pos.set(v.pos.x - rx * 2.4, v.pos.y, v.pos.z - rz * 2.4);
      if (ped) { ped.state = 'flee'; ped.stateT = 10; ped.threat = { x: v.pos.x, z: v.pos.z }; }
      G.police.crime(v.spec.cop ? 6 : 0.9, 'carjack'); G.stats.carsStolen++;
      G.ui?.toast(v.spec.cop ? 'Police ki gaadi chura li — pagal hai kya!' : 'Gaadi chheen li', 'warn');
    } else if (v.parked) { if (!v.mission && !v.owned) { G.stats.carsStolen++; if (Math.random() < 0.3) G.police.crime(0.6, 'theft'); } }
    v.parked = false; v.driver = 'player'; v.ai = null; v.persistent = true; v.sirenOn = false;
    if (G.lastCar && G.lastCar !== v && !G.lastCar.mission) G.lastCar.persistent = false;
    G.lastCar = v;
    P.vehicle = v; P.mesh.visible = this.canSeat(v) && G.settings.cam !== 2; P.anim.aim = false;
    document.body.classList.add('driving'); G.audio?.door?.(); setTimeout(() => G.audio?.setStation && G.ui?.radioName?.(G.audio.STATIONS[G.audio.station], G.audio.nowPlaying?.()), 900);
    G.camYaw = v.heading;
    G.audio?.ui();
  },
  exit() {
    const P = G.player, v = P.vehicle; if (!v) return;
    const rx = -Math.cos(v.heading), rz = Math.sin(v.heading);
    let x = v.pos.x - rx * (v.spec.wid / 2 + 0.9), z = v.pos.z - rz * (v.spec.wid / 2 + 0.9);
    if (this.canSeat(v)) { v.mesh.updateMatrixWorld(true); const T = v.mesh.localToWorld(this.doorPoint(v)); x = T.x; z = T.z; this.setDoor(v, 1); setTimeout(() => this.setDoor(v, 0), 650); }
    P.anim.drive = false; P.mesh.scale.setScalar(1);
    if (groundAt(x, z, v.pos.y) < -10 && groundAt(v.pos.x + rx * 3, v.pos.z + rz * 3, v.pos.y) > -10) { x = v.pos.x + rx * 3; z = v.pos.z + rz * 3; }
    P.pos.set(x, v.pos.y + 0.2, z); P.vel.set(0, 0); P.vy = 0; P.heading = v.heading;
    v.driver = null; P.vehicle = null; P.mesh.visible = true; document.body.classList.remove('driving'); G.audio?.door?.();
    if (Math.abs(v.speed) > 8) { P.damage(Math.abs(v.speed) * 1.5, 'fall'); P.vy = 3; }
  },
  drive(dt, canAct) {
    const P = G.player, v = P.vehicle;
    P.pos.copy(v.pos); P.heading = v.heading;
    if (v.dead && v.burn > 2.5) { this.exit(); return; }
    const C = Input.car || {};
    const ctl = canAct ? { throttle: C.throttle, brake: C.brake, steer: C.steer, handbrake: C.handbrake, digital: C.digital } : { throttle: 0, brake: 0.3, steer: 0 };
    if (canAct && (Input.take('horn') || (Input.held.sprint && !this.honkHeld))) { G.audio?.horn(v); panic(v.pos.x, v.pos.z, 14); }
    this.honkHeld = Input.held.sprint;
    if (canAct && Input.take('cam')) { G.settings.cam = ((G.settings.cam || 0) + 1) % 3; G.ui?.toast(['Chase camera', 'Paas camera', 'Bonnet camera'][G.settings.cam]); }
    if (G.haptic && v.ph && (v.ph.abs || v.slip > 0.25)) G.haptic(8);
    v.drive(dt, ctl);
    G.stats.distDriven += Math.abs(v.speed) * dt;
    if (Math.abs(v.speed) > 12) G.skills.driving = Math.min(100, G.skills.driving + dt * 0.03);
    if (canAct && Input.take('enter')) { if (Math.abs(v.speed) < 14) this.exit(); }
    // swimming exit if sinking
    if (v.sink > 1.2) this.exit();
  },
  cycleWeapon() {
    const order = ['fists', 'pistol', 'smg', 'shotgun', 'rifle'].filter(w => G.weapons[w]);
    const P = G.player; let i = order.indexOf(P.weapon); i = (i + 1) % order.length;
    P.setWeapon(order[i]); G.audio?.wswitch?.();
  },
  fire() {
    const P = G.player; const W = WEAPONS[P.weapon];
    if (P.vehicle && W.melee) return;
    if (W.melee) {
      this.fireCool = W.rate; P.anim.punch = 1; G.audio?.punch();
      let best = null, bd = 2.3;
      for (const a of G.actors) { if (a === P || a.dead || a.vehicle) continue; const d = Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z); if (d < bd && Math.abs(a.pos.y - P.pos.y) < 1.5) { bd = d; best = a; } }
      if (best) {
        P.face(best.pos.x, best.pos.z, 1, 1);
        const dmg = W.dmg * (1 + G.skills.strength / 60);
        const dx = best.pos.x - P.pos.x, dz = best.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1;
        best.vel.x += dx / d * 4; best.vel.y += dz / d * 4;
        best.damage(dmg, 'punch', P); G.fx.impact(best.pos.x, best.pos.y + 1.4, best.pos.z, true);
        G.skills.strength = Math.min(100, G.skills.strength + 0.25);
        if (best.kind === 'ped' && !best.dead) { best.state = 'flee'; best.stateT = 8; best.threat = { x: P.pos.x, z: P.pos.z }; G.police.crime(0.35, 'assault'); }
        if (best.kind === 'cop') G.police.crime(2, 'assault-cop');
        if (best.kind === 'goon' || best.kind === 'boss') best.alerted = true;
      }
      return;
    }
    if (G.ammo[P.weapon] <= 0) { this.fireCool = 0.3; G.audio?.empty?.(); G.ui?.toast('Goli khatam! Shastra Bhandar se lo', 'warn'); P.setWeapon('fists'); return; }
    G.ammo[P.weapon]--; G.stats.shots++;
    this.fireCool = W.rate; this.aimT = 1.2;
    const t = findTarget(W.range); this.target = t;
    const m = gunMuzzle(P); if (P.vehicle) { m.x = P.vehicle.pos.x; m.y = P.vehicle.pos.y + 1.4; m.z = P.vehicle.pos.z; }
    if (!P.vehicle) { if (t) P.face(t.pos.x, t.pos.z, 1, 1); else P.heading = G.camYaw; }
    G.audio?.shot(P.weapon, 0); G.shake = Math.max(G.shake || 0, 0.12); G.haptic?.(P.weapon === 'pistol' ? 12 : 22);
    let ex, ey, ez;
    if (t) {
      const c = t.center(); const d = Math.hypot(c.x - m.x, c.z - m.z);
      const acc = clamp(0.95 - d / (W.range * 1.6) + G.skills.shooting / 300 - (P.vehicle ? 0.15 : 0) - (P.anim.speed > 4 ? 0.12 : 0), 0.15, 0.97);
      if (Math.random() < acc) {
        const head = Math.random() < 0.08 + G.skills.shooting / 600;
        t.damage(W.dmg * (head ? 2.2 : 1), 'shot', P); G.stats.hits++; ex = c.x; ey = c.y + (head ? 0.45 : 0); ez = c.z; G.fx.impact(ex, ey, ez, true);
        G.skills.shooting = Math.min(100, G.skills.shooting + 0.15);
        if (t.kind === 'ped') G.police.crime(0.4, 'shoot-ped');
        if (t.kind === 'cop') G.police.crime(1.5, 'shoot-cop');
        if (t.kind === 'goon' || t.kind === 'boss') t.alerted = true;
        G.ui?.hitmark(head);
      } else { ex = c.x + (Math.random() - 0.5) * 2; ey = c.y + (Math.random() - 0.5); ez = c.z + (Math.random() - 0.5) * 2; G.fx.impact(ex, ey, ez); }
    } else {
      const f = camFwd(); const sp = W.spread;
      const dx = f[0] + (Math.random() - 0.5) * sp, dy = f[1] + (Math.random() - 0.5) * sp + 0.02, dz = f[2] + (Math.random() - 0.5) * sp;
      const L = Math.hypot(dx, dy, dz);
      const cp = G.camera.position;
      let dist = rayWorld(cp.x, cp.y, cp.z, dx / L, dy / L, dz / L, W.range + 8, 1.0);
      // vehicles along ray
      let hitV = null;
      for (const v of G.vehicles) { if (v === P.vehicle) continue; const ox = v.pos.x - cp.x, oy = v.pos.y + 0.8 - cp.y, oz = v.pos.z - cp.z; const tt = (ox * dx + oy * dy + oz * dz) / L; if (tt < 0 || tt > dist) continue; const px = cp.x + dx / L * tt - v.pos.x, py = cp.y + dy / L * tt - v.pos.y - 0.8, pz = cp.z + dz / L * tt - v.pos.z; if (Math.hypot(px, pz) < v.spec.len * 0.45 && Math.abs(py) < 1.1) { dist = tt; hitV = v; } }
      ex = cp.x + dx / L * dist; ey = cp.y + dy / L * dist; ez = cp.z + dz / L * dist;
      if (hitV) { hitV.damage(W.dmg * 0.35, 'player'); hitV.lastHitBy = 'player'; G.fx.sparks(ex, ey, ez); if (hitV.driver === 'ai' && hitV.ai && hitV.ai.mode === 'traffic') { hitV.ai.mode = 'flee'; hitV.ai.cruise = 22; } }
      else if (dist < W.range + 7) G.fx.impact(ex, ey, ez);
    }
    G.fx.tracer(m.x, m.y, m.z, ex, ey, ez); G.net?.shot?.(P.weapon, m, ex, ey, ez);
    if (G.wanted === 0 && !G.flags.missionGunfire) G.police.crime(0.35, 'gunfire');
  },
};
