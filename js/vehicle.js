import * as THREE from 'three';
import { meshPair, B, C, toon, OUTLINE, clamp, angDiff, rng, pick } from './toon.js';
import { G } from './state.js';
import { groundAt, collideWorld, railClamp, surf, isLand, WATER_Y, BOUNDS } from './city.js';

export const SPECS = {
  sedan: { len: 4.5, wid: 1.9, h: 1.45, max: 40, acc: 13, grip: 7, steer: 1.9, hp: 100, colors: ['#e63946', '#f1faee', '#457b9d', '#2a9d8f', '#8d99ae', '#f4a261', '#3a3a4a', '#b5179e'], name: 'Sedan' },
  taxi: { len: 4.2, wid: 1.8, h: 1.5, max: 34, acc: 11, grip: 7, steer: 2.0, hp: 90, colors: ['#ffd60a'], name: 'Kaali-Peeli Taxi' },
  sports: { len: 4.5, wid: 1.95, h: 1.15, max: 56, acc: 20, grip: 8.5, steer: 2.1, hp: 110, colors: ['#ff3d7f', '#2de2c8', '#ffb02e', '#7b2ff7', '#f8f8f8'], name: 'Raftaar GT' },
  police: { len: 4.8, wid: 2.0, h: 1.75, max: 47, acc: 16, grip: 7.5, steer: 1.95, hp: 140, colors: ['#f4f6ff'], name: 'Police SUV' },
  van: { len: 5.2, wid: 2.1, h: 2.3, max: 33, acc: 10, grip: 6, steer: 1.6, hp: 150, colors: ['#1c1a24', '#e9e6ef', '#5b8e7d'], name: 'Van' },
  rickshaw: { len: 2.9, wid: 1.4, h: 1.95, max: 24, acc: 9, grip: 6.5, steer: 2.5, hp: 60, colors: ['#ffd60a'], name: 'Auto Rickshaw' },
  bus: { len: 11, wid: 2.6, h: 3.3, max: 26, acc: 6, grip: 5, steer: 1.2, hp: 220, colors: ['#d62828'], name: 'BEST Bus' },
};
export const TRAFFIC_MIX = ['sedan', 'sedan', 'sedan', 'taxi', 'taxi', 'rickshaw', 'rickshaw', 'van', 'sports', 'bus'];

const glassMat = toon('#24304f');
export const LIGHT_MAT = new THREE.MeshBasicMaterial({ color: '#fff6cf' });
export const TAIL_MAT = new THREE.MeshBasicMaterial({ color: '#ff3048' });
export const SIREN = { red: new THREE.MeshBasicMaterial({ color: '#ff2040' }), blue: new THREE.MeshBasicMaterial({ color: '#2a6bff' }) };
const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12).rotateZ(Math.PI / 2);
const wheelMat = toon('#1a1a22');
const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 8).rotateZ(Math.PI / 2);
const hubMat = toon('#c9ccd6');

function carModel(type, color) {
  const s = SPECS[type]; const L = s.len, W = s.wid, H = s.h;
  const grp = new THREE.Group();
  const P = [], glass = [], lights = [], tails = [];
  const wheels = [];
  const wr = type === 'bus' ? 0.5 : type === 'rickshaw' ? 0.3 : 0.36;
  if (type === 'rickshaw') {
    P.push({ g: B(W, 0.5, L * 0.7, 0, 0.55, -0.2), c: '#2f8f3a' });
    P.push({ g: B(W * 0.5, 0.6, 0.6, 0, 0.75, L * 0.38), c: color });
    P.push({ g: B(W * 1.02, 0.1, L * 0.86, 0, H, -0.05), c: '#1a1a22' });
    P.push({ g: C(0.6, 0.7, 1.0, 0, H - 0.15, -0.05, 8).scale(W / 1.4, 0.4, L / 2.3), c: color });
    P.push({ g: B(0.06, H - 0.75, 0.06, W / 2 - 0.05, 0.75 + (H - 0.8) / 2, L * 0.25), c: '#1a1a22', noHull: true });
    P.push({ g: B(0.06, H - 0.75, 0.06, -W / 2 + 0.05, 0.75 + (H - 0.8) / 2, L * 0.25), c: '#1a1a22', noHull: true });
    P.push({ g: B(W * 0.9, 0.5, 0.5, 0, 0.95, -0.55), c: '#3a2a20' }); // seat
    glass.push({ g: B(W * 0.8, 0.5, 0.05, 0, 1.4, L * 0.28), c: '#9fd8ff' });
    lights.push({ g: B(0.22, 0.16, 0.05, 0, 0.95, L * 0.5 - 0.15), c: '#fff' });
    wheels.push([0, 0, L * 0.38, true], [W / 2 - 0.1, 0, -L * 0.33], [-W / 2 + 0.1, 0, -L * 0.33]);
  } else if (type === 'bus') {
    P.push({ g: B(W, H - 0.5, L, 0, 0.5 + (H - 0.5) / 2, 0), c: color });
    P.push({ g: B(W + 0.02, 0.3, L + 0.02, 0, 1.3, 0), c: '#f4f1de', noHull: true });
    glass.push({ g: B(W + 0.04, 0.8, L * 0.86, 0, 2.3, -0.2), c: '#24304f' }, { g: B(W * 0.9, 1.0, 0.05, 0, 2.2, L / 2 + 0.01), c: '#24304f' });
    lights.push({ g: B(0.3, 0.2, 0.05, W / 2 - 0.3, 0.9, L / 2 + 0.01), c: '#fff' }, { g: B(0.3, 0.2, 0.05, -W / 2 + 0.3, 0.9, L / 2 + 0.01), c: '#fff' });
    tails.push({ g: B(0.3, 0.2, 0.05, W / 2 - 0.3, 0.9, -L / 2 - 0.01), c: '#f00' }, { g: B(0.3, 0.2, 0.05, -W / 2 + 0.3, 0.9, -L / 2 - 0.01), c: '#f00' });
    for (const z of [L * 0.33, -L * 0.33]) for (const sx of [-1, 1]) wheels.push([sx * (W / 2 - 0.15), 0, z, z > 0]);
  } else {
    const isVan = type === 'van', isSUV = type === 'police', low = type === 'sports';
    const bodyH = isVan ? H - 0.35 : low ? 0.55 : isSUV ? 0.85 : 0.7;
    P.push({ g: B(W, bodyH, L, 0, 0.35 + bodyH / 2, 0), c: color });
    P.push({ g: B(W * 1.01, 0.16, 0.22, 0, 0.46, L / 2), c: '#2a2a33', noHull: true });
    P.push({ g: B(W * 1.01, 0.16, 0.22, 0, 0.46, -L / 2), c: '#2a2a33', noHull: true });
    if (!isVan) {
      const ch = H - 0.35 - bodyH, cl = L * (low ? 0.42 : 0.5), cz = low ? -0.25 : -0.15;
      P.push({ g: B(W * 0.86, 0.08, cl * 0.9, 0, 0.35 + bodyH + ch, cz), c: color });
      glass.push({ g: B(W * 0.84, ch, cl, 0, 0.35 + bodyH + ch / 2, cz), c: '#24304f' });
      if (type === 'taxi') { P.push({ g: B(W * 1.0, 0.3, L * 0.5, 0, 0.35 + bodyH * 0.35, 0.3), c: '#1a1a22', noHull: true }); P.push({ g: B(0.5, 0.2, 0.3, 0, 0.35 + bodyH + ch + 0.14, cz), c: '#1a1a22' }); }
      if (low) P.push({ g: B(W * 0.9, 0.08, 0.35, 0, 0.35 + bodyH + 0.3, -L / 2 + 0.2), c: '#1a1a22' }); // spoiler
      if (isSUV) {
        P.push({ g: B(W * 1.01, 0.22, L * 1.0, 0, 0.35 + bodyH * 0.5, 0), c: '#1f4fbf', noHull: true });
        P.push({ g: B(0.9, 0.12, 0.3, 0, 0.35 + bodyH + ch + 0.1, cz), c: '#222' });
      }
    } else {
      glass.push({ g: B(W * 0.9, 0.6, 0.05, 0, H - 0.75, L / 2 + 0.01), c: '#24304f' }, { g: B(W + 0.02, 0.5, 1.2, 0, H - 0.8, L / 2 - 0.8), c: '#24304f' });
    }
    lights.push({ g: B(0.34, 0.14, 0.04, W / 2 - 0.3, 0.35 + bodyH * 0.7, L / 2 + 0.01), c: '#fff' }, { g: B(0.34, 0.14, 0.04, -W / 2 + 0.3, 0.35 + bodyH * 0.7, L / 2 + 0.01), c: '#fff' });
    tails.push({ g: B(0.34, 0.14, 0.04, W / 2 - 0.3, 0.35 + bodyH * 0.7, -L / 2 - 0.01), c: '#f00' }, { g: B(0.34, 0.14, 0.04, -W / 2 + 0.3, 0.35 + bodyH * 0.7, -L / 2 - 0.01), c: '#f00' });
    for (const z of [L * 0.32, -L * 0.32]) for (const sx of [-1, 1]) wheels.push([sx * (W / 2 - 0.12), 0, z, z > 0]);
  }
  const body = meshPair(P, 0.035); grp.add(body);
  if (glass.length) { const gm = meshPair(glass, 0.02, toon('#ffffff')); gm.userData.body.material = glassMat; grp.add(gm); }
  const lm = new THREE.Mesh(mergeG(lights), LIGHT_MAT); grp.add(lm);
  if (tails.length) grp.add(new THREE.Mesh(mergeG(tails), TAIL_MAT));
  let siren = null;
  if (type === 'police') {
    siren = new THREE.Group();
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.26), SIREN.red); r.position.x = -0.24;
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.26), SIREN.blue); b.position.x = 0.24;
    siren.add(r, b); siren.position.set(0, H + 0.04, -0.15 * 1); grp.add(siren);
  }
  const wheelObjs = [];
  for (const [x, , z, front] of wheels) {
    const w = new THREE.Group(); w.position.set(x, wr, z);
    const tyre = new THREE.Mesh(wheelGeo, wheelMat); tyre.scale.setScalar(wr / 0.36); w.add(tyre);
    const hub = new THREE.Mesh(hubGeo, hubMat); hub.scale.setScalar(wr / 0.36); w.add(hub);
    w.userData.front = !!front; grp.add(w); wheelObjs.push(w);
  }
  return { grp, wheels: wheelObjs, siren, outline: body.userData.outline };
}
function mergeG(parts) {
  const geos = parts.map(p => p.g);
  const pos = []; const idx = []; let off = 0;
  for (const g of geos) { const a = g.attributes.position.array; for (let i = 0; i < a.length; i++) pos.push(a[i]); const ix = g.index.array; for (let i = 0; i < ix.length; i++) idx.push(ix[i] + off); off += a.length / 3; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

let vid = 1;
export class Vehicle {
  constructor(type, x, z, heading, color) {
    const s = SPECS[type];
    this.id = vid++; this.type = type; this.spec = s;
    this.color = color || pick(Math.random, s.colors);
    const m = carModel(type, this.color);
    this.mesh = m.grp; this.wheels = m.wheels; this.siren = m.siren; this.outline = m.outline;
    this.pos = this.mesh.position; this.pos.set(x, groundAt(x, z, 0), z);
    this.heading = heading; this.speed = 0; this.lat = 0; this.steer = 0; this.yawRate = 0;
    this.hp = s.hp; this.maxHp = s.hp; this.dead = false; this.burn = 0; this.fireT = 0;
    this.driver = null; // 'player' | 'ai' | null
    this.ai = null; this.pitch = 0; this.roll = 0; this.vy = 0;
    this.r = s.wid * 0.55; this.half = s.len / 2 - this.r * 0.7;
    this.sink = 0; this.honk = 0; this.lightsOn = false; this.mission = null; this.persistent = false;
    this.mesh.rotation.order = 'YXZ';
    this.mesh.rotation.y = heading;
    G.scene.add(this.mesh);
    G.vehicles.push(this);
  }
  fwd() { return [Math.sin(this.heading), Math.cos(this.heading)]; }
  // control: {throttle -1..1, steer -1..1, brake bool}
  drive(dt, ctl) {
    const s = this.spec;
    if (this.dead) { ctl = { throttle: 0, steer: 0, brake: true }; }
    const skill = this.driver === 'player' ? 1 + G.skills.driving / 400 : 1;
    const thr = ctl.throttle || 0;
    if (thr > 0) { if (this.speed < -0.5) this.speed += s.acc * 2.2 * thr * dt; else this.speed += s.acc * thr * skill * dt * (1 - Math.max(0, this.speed) / (s.max * skill) * 0.85); }
    else if (thr < 0) { if (this.speed > 0.5) this.speed += s.acc * 2.4 * thr * dt; else this.speed = Math.max(-s.max * 0.3, this.speed + s.acc * 0.7 * thr * dt); }
    else this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), (2.2 + Math.abs(this.speed) * 0.06) * dt);
    if (ctl.brake) this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 22 * dt);
    this.speed = clamp(this.speed, -s.max * 0.35, s.max * skill);
    this.steer += ((ctl.steer || 0) - this.steer) * Math.min(1, dt * 8);
    const sf = clamp(Math.abs(this.speed) / 6, 0, 1) * (1 - 0.45 * Math.min(1, Math.abs(this.speed) / s.max));
    const yaw = -this.steer * s.steer * sf * Math.sign(this.speed || 1) * (ctl.brake && Math.abs(this.speed) > 8 ? 1.5 : 1);
    this.yawRate = yaw;
    this.heading += yaw * dt;
    // lateral slip for drift feel
    const grip = ctl.brake && Math.abs(this.speed) > 10 ? s.grip * 0.18 : s.grip;
    this.lat += (yaw * this.speed * 0.12 - this.lat) * Math.min(1, grip * dt * 0.6);
    this.lat *= Math.max(0, 1 - grip * dt);
    const [fx, fz] = this.fwd();
    const rx = -fz, rz = fx;
    this.pos.x += (fx * this.speed + rx * this.lat) * dt;
    this.pos.z += (fz * this.speed + rz * this.lat) * dt;
    this.physics(dt);
  }
  physics(dt) {
    // ground & pitch
    const [fx, fz] = this.fwd(); const hl = this.spec.len * 0.4;
    const gy = groundAt(this.pos.x, this.pos.z, this.pos.y);
    const onFly = surf.fly;
    if (gy < -10) { // water
      this.vy -= 18 * dt; this.pos.y += this.vy * dt;
      if (this.pos.y < WATER_Y - 0.5) { this.pos.y = Math.max(this.pos.y, WATER_Y - 3); this.vy *= 0.5; this.sink += dt; this.speed *= 0.95; if (this.sink > 2.5 && !this.dead) this.kill(true); }
    } else if (this.pos.y > gy + 0.05) { this.vy -= 22 * dt; this.pos.y += this.vy * dt; if (this.pos.y <= gy) { if (this.vy < -12) this.damage(-this.vy * 1.5); this.pos.y = gy; this.vy = 0; } }
    else { this.pos.y += (gy - this.pos.y) * Math.min(1, dt * 20); this.vy = 0; }
    const yf = groundAt(this.pos.x + fx * hl, this.pos.z + fz * hl, this.pos.y), yb = groundAt(this.pos.x - fx * hl, this.pos.z - fz * hl, this.pos.y);
    const tp = (yf > -10 && yb > -10) ? -Math.atan2(yf - yb, hl * 2) : 0;
    this.pitch += (tp - this.pitch) * Math.min(1, dt * 10);
    this.roll += (clamp(-this.yawRate * this.speed * 0.006, -0.08, 0.08) - this.roll) * Math.min(1, dt * 6);
    // world collision (two circles along body)
    let impact = 0;
    for (const off of [this.half, -this.half]) {
      const p = { x: this.pos.x + fx * off, z: this.pos.z + fz * off };
      const h = collideWorld(p, this.r, this.pos.y, 1.5);
      if (h.hit) {
        const dx = p.x - (this.pos.x + fx * off), dz = p.z - (this.pos.z + fz * off);
        this.pos.x += dx; this.pos.z += dz;
        const along = Math.abs(fx * h.nx + fz * h.nz);
        impact = Math.max(impact, Math.abs(this.speed) * along);
        this.speed *= 1 - 0.75 * along; this.lat *= 0.5;
      }
    }
    if (railClamp(this.pos, this.pos.y)) { this.speed *= 0.985; this.lat *= 0.3; }
    this.pos.x = clamp(this.pos.x, BOUNDS.x0, BOUNDS.x1); this.pos.z = clamp(this.pos.z, BOUNDS.z0, BOUNDS.z1);
    if (impact > 9) { this.damage((impact - 8) * 1.6); G.fx?.sparks(this.pos.x + fx * this.spec.len / 2, this.pos.y + 0.6, this.pos.z + fz * this.spec.len / 2); G.audio?.crash(impact); if (this.driver === 'player') G.shake = Math.min(1, impact / 30); }
    this.mesh.rotation.set(this.pitch, this.heading, this.roll);
    // wheels
    const spin = this.speed * dt / 0.36;
    for (const w of this.wheels) { w.children[0].rotation.x += spin; w.children[1].rotation.x += spin; w.rotation.y = w.userData.front ? this.steer * -0.45 : 0; }
    if (this.siren) { const on = (G.time * 6 | 0) % 2 === 0; this.siren.children[0].visible = on || !this.sirenOn; this.siren.children[1].visible = !on || !this.sirenOn; }
    // fire / death
    if (!this.dead && this.hp <= 0) { this.burn += dt; if (this.burn > 3.5) this.kill(); else if (Math.random() < dt * 10) G.fx?.fire(this.pos.x, this.pos.y + 1, this.pos.z); }
    else if (!this.dead && this.hp < this.maxHp * 0.3 && Math.random() < dt * 4) G.fx?.smoke(this.pos.x + fx * this.spec.len * 0.4, this.pos.y + 1, this.pos.z + fz * this.spec.len * 0.4);
    if (this.outline) this.outline.visible = this.distToCam < G.q.outlineDist * 1.4;
  }
  damage(d, src) {
    if (this.dead) return; this.hp -= d;
    if (src === 'player' && this.type === 'police' && G.police) G.police.crime(1.2, 'cop-car');
  }
  kill(silent = false) {
    if (this.dead) return; this.dead = true; this.hp = 0; this.speed *= 0.3;
    if (!silent) G.fx?.explode(this.pos.x, this.pos.y + 0.8, this.pos.z, this);
    this.mesh.traverse(o => { if (o.isMesh && o.material !== OUTLINE && o.material.vertexColors) { o.material = BURNT; } });
    if (this.siren) this.siren.visible = false;
  }
  remove() {
    G.scene.remove(this.mesh);
    const i = G.vehicles.indexOf(this); if (i >= 0) G.vehicles.splice(i, 1);
  }
}
const BURNT = toon('#2a2630');

// car-vs-car + car-vs-actor collisions (called once per frame)
export function vehicleCollisions(dt) {
  const vs = G.vehicles;
  for (let i = 0; i < vs.length; i++) {
    const a = vs[i];
    for (let j = i + 1; j < vs.length; j++) {
      const b = vs[j];
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z; const lim = (a.spec.len + b.spec.len) * 0.5 + 1;
      if (dx * dx + dz * dz > lim * lim || Math.abs(a.pos.y - b.pos.y) > 2.5) continue;
      // sample circles along each body
      for (const oa of [a.half, 0, -a.half]) for (const ob of [b.half, 0, -b.half]) {
        const [afx, afz] = a.fwd(), [bfx, bfz] = b.fwd();
        const ax = a.pos.x + afx * oa, az = a.pos.z + afz * oa, bx = b.pos.x + bfx * ob, bz = b.pos.z + bfz * ob;
        const ddx = bx - ax, ddz = bz - az, rr = a.r + b.r, d2 = ddx * ddx + ddz * ddz;
        if (d2 < rr * rr) {
          const d = Math.sqrt(d2) || 0.01, p = (rr - d) / 2, nx = ddx / d, nz = ddz / d;
          const ma = a.spec.len * a.spec.wid, mb = b.spec.len * b.spec.wid, ta = mb / (ma + mb), tb = ma / (ma + mb);
          a.pos.x -= nx * p * 2 * ta; a.pos.z -= nz * p * 2 * ta; b.pos.x += nx * p * 2 * tb; b.pos.z += nz * p * 2 * tb;
          const va = a.speed * (afx * nx + afz * nz), vb = b.speed * (bfx * nx + bfz * nz); const rel = va - vb;
          if (rel > 0) {
            a.speed -= rel * 0.6 * ta * Math.sign(a.speed || 1) * Math.abs(afx * nx + afz * nz); b.speed += rel * 0.5 * tb * Math.sign(b.speed || 1) * (bfx * nx + bfz * nz);
            if (rel > 8) { a.damage(rel * 0.9 * ta, b.driver === 'player' ? 'player' : null); b.damage(rel * 0.9 * tb, a.driver === 'player' ? 'player' : null); G.audio?.crash(rel); G.fx?.sparks((ax + bx) / 2, a.pos.y + 0.7, (az + bz) / 2); if (a.driver === 'player' || b.driver === 'player') { G.shake = Math.min(1, rel / 25); if (G.police) { const other = a.driver === 'player' ? b : a; if (other.type === 'police') G.police.crime(1, 'ram-cop'); } } }
            if (a.ai) a.ai.bumped = 1.5; if (b.ai) b.ai.bumped = 1.5;
          }
        }
      }
    }
  }
}
