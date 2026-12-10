import * as THREE from 'three';
import { vmLodGroup } from './vehmodels.js';
import { clamp, angDiff, rng, pick } from './toon.js';
import { buildCar, CM, paintMat, addDent } from './carmodel.js';
import { vmReady, vmMat, onVehModel } from './vehmodels.js';
import { G } from './state.js';
import { stepPhys } from './carphys.js';
import { groundAt, collideWorld, railClamp, surf, isLand, WATER_Y, BOUNDS } from './city.js';

import { CATALOG, pickTraffic as pickT, copCar } from './catalog.js';
export const SPECS = CATALOG;
export const TRAFFIC_MIX = ['hatch_swift', 'hatch_alto', 'sedan_dzire', 'suv_creta', 'rickshaw', 'bike_splendor', 'scooter_activa', 'muv_innova', 'bus', 'truck'];
export const pickTraffic = pickT;
export { copCar };

export const LIGHT_MAT = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.36, 1.2) });
export const TAIL_MAT = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.06, 0.04) });
export const SIREN = { red: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.1, 0.2) }), blue: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.6, 5) }) };
// model pool: traffic constantly spawns/despawns cars; rebuilding 20-30 meshes each time caused 10 ms hitches
const POOL = new Map();
function recolor(m, color) {
  if (m.color === color) return;
  if (m.vm) { for (const o of m.paints) o.material = vmMat(m.vm, color); if (m.lodGrp) for (const o of m.lodGrp.children) o.material = vmMat(m.vm, color); for (const w of m.wheels) w.children[0].material = vmMat(m.vm, color); m.color = color; return; } const from = paintMat(m.color), to = paintMat(color);
  m.grp.traverse(o => { if (!o.isMesh) return; if (o.material === from) o.material = to; else if (Array.isArray(o.material) && o.material.includes(from)) o.material = o.material.map(x => x === from ? to : x); });
  m.color = color;
}
function carModel(type, color) {
  const arr = POOL.get(type);
  while (arr && arr.length && arr[arr.length - 1].pending && vmReady(arr[arr.length - 1].pending)) arr.pop(); // stale placeholder
  if (arr && arr.length) { const m = arr.pop(); recolor(m, color); m.grp.rotation.set(0, 0, 0); m.body.rotation.set(0, 0, 0); m.body.position.set(0, 0, 0); m.grp.visible = true; if (m.siren) m.siren.visible = true; return m; }
  const m = buildCar(type, SPECS[type], color, LIGHT_MAT, TAIL_MAT, SIREN); m.color = color; return m;
}
onVehModel((k) => { for (const v of G.vehicles || []) if (v.model?.pending === k) v.swapModel(); });
export function prewarmCars(list) { for (const [type, n] of list) { if (!POOL.has(type)) POOL.set(type, []); const a = POOL.get(type); while (a.length < n) { const c = SPECS[type].colors[a.length % SPECS[type].colors.length]; const m = buildCar(type, SPECS[type], c, LIGHT_MAT, TAIL_MAT, SIREN); m.color = c; a.push(m); } } }

// ------------------------------------------------------------------ skid marks (ring buffer of quads)
const SKID_N = 600;
let skidMesh = null, skidI = 0;
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
function skid(x, y, z, heading, len) {
  if (!skidMesh) {
    skidMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.24, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#0a0a0a', roughness: 0.7, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), SKID_N);
    skidMesh.frustumCulled = false; skidMesh.renderOrder = 2; _s.set(0, 0, 0); _m4.compose(_p.set(0, -50, 0), _q, _s); for (let i = 0; i < SKID_N; i++) skidMesh.setMatrixAt(i, _m4); G.scene.add(skidMesh);
  }
  _e.set(0, heading, 0); _q.setFromEuler(_e); _s.set(1, 1, len); _p.set(x, y + 0.03, z); _m4.compose(_p, _q, _s);
  skidMesh.setMatrixAt(skidI, _m4); skidI = (skidI + 1) % SKID_N; skidMesh.instanceMatrix.needsUpdate = true;
}

let vid = 1;
export class Vehicle {
  constructor(type, x, z, heading, color) {
    const s = SPECS[type];
    this.id = vid++; this.type = type; this.spec = s;
    this.color = color || pick(Math.random, s.colors);
    const m = carModel(type, this.color);
    this.mesh = m.grp; this.body = m.body; this.wheels = m.wheels; this.siren = m.siren; this.paints = m.paints; this.glasses = m.glasses; this.model = m; this.lod = false; this.lastSpeed = 0; this.bodyPitch = 0; this.bodyRoll = 0; this.skidT = 0;
    this.pos = this.mesh.position; this.pos.set(x, groundAt(x, z, 0), z);
    this.heading = heading; this.speed = 0; this.lat = 0; this.steer = 0; this.yawRate = 0;
    this.hp = s.hp; this.maxHp = s.hp; this.dead = false; this.burn = 0; this.fireT = 0;
    this.driver = null; // 'player' | 'ai' | null
    this.ai = null; this.pitch = 0; this.roll = 0; this.vy = 0;
    this.r = Math.max(0.5, s.wid * 0.55); this.half = Math.max(0, s.len / 2 - this.r * 0.7); this.two = s.base === 'bike' || s.base === 'scooter'; this.lean = 0; this.rider = m.rider; if (this.rider) this.rider.visible = false;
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
    if (this.driver === 'player' || this.netPhys) { if (this.dead) ctl = { throttle: 0, brake: 1, steer: 0 }; stepPhys(this, dt, ctl); this.physics(dt); return; }
    if (this.ph) { this.ph = null; }
    const skill = this.driver === 'player' ? 1 + G.skills.driving / 400 : 1;
    const thr = ctl.throttle || 0;
    if (thr > 0) { if (this.speed < -0.5) this.speed += s.acc * 2.2 * thr * dt; else this.speed += s.acc * thr * skill * dt * (1 - Math.max(0, this.speed) / (s.max * skill) * 0.85); }
    else if (thr < 0) { if (this.speed > 0.5) this.speed += s.acc * 2.4 * thr * dt; else this.speed = Math.max(-s.max * 0.3, this.speed + s.acc * 0.7 * thr * dt); }
    else this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), (2.2 + Math.abs(this.speed) * 0.06) * dt);
    this.braking = !!ctl.brake;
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
        this.speed *= 1 - 0.75 * along; this.lat *= 0.5; if (this.ph) this.ph.r *= 0.5;
      }
    }
    if (railClamp(this.pos, this.pos.y)) { this.speed *= 0.985; this.lat *= 0.3; }
    this.pos.x = clamp(this.pos.x, BOUNDS.x0, BOUNDS.x1); this.pos.z = clamp(this.pos.z, BOUNDS.z0, BOUNDS.z1);
    if (impact > 9) { this.dent(this.pos.x + fx * this.spec.len / 2 * Math.sign(this.speed || 1), this.pos.z + fz * this.spec.len / 2 * Math.sign(this.speed || 1), impact); this.damage((impact - 8) * 1.6); G.fx?.sparks(this.pos.x + fx * this.spec.len / 2, this.pos.y + 0.6, this.pos.z + fz * this.spec.len / 2); G.audio?.crash(impact); if (this.driver === 'player') G.shake = Math.min(1, impact / 30); }
    if (this.two) { // motorcycles lean into turns (centripetal: tan(lean) = v*yawRate/g)
      const want = this.driver ? clamp(Math.atan(this.speed * this.yawRate / 9.81), -0.75, 0.75) : 0; this.lean += (want - this.lean) * Math.min(1, dt * 7);
      this.mesh.rotation.set(this.pitch, this.heading, this.lean); if (this.rider) this.rider.visible = !!this.driver && !this.dead;
    } else { this.mesh.rotation.set(this.pitch, this.heading, this.roll); if (this.rider) this.rider.visible = !!this.driver && !this.dead; }
    // per-wheel suspension: each wheel follows its own ground (kerbs, footpaths, deck joints); body averages them
    if ((this.distToCam || 0) < 40 && !this.two && this.wheels.length >= 4) {
      const ch = Math.cos(this.heading), sh = Math.sin(this.heading); let rl = 0, n = 0;
      for (const w of this.wheels) {
        const wx = this.pos.x + w.position.x * ch + w.position.z * sh, wz = this.pos.z - w.position.x * sh + w.position.z * ch;
        const gw = groundAt(wx, wz, this.pos.y + 0.4); const r0 = w.userData.r || 0.34;
        const off = gw > -10 ? clamp(gw - this.pos.y, -0.18, 0.22) : -0.1; const cur = w.userData.susp || 0; const nv = cur + (off - cur) * Math.min(1, dt * 18);
        w.userData.susp = nv; w.position.y = r0 + nv; rl += nv * Math.sign(w.position.x); n++;
      }
      this.suspRoll = n ? rl / n : 0;
    }
    // wheels
    const spin = this.speed * dt / 0.36;
    for (const w of this.wheels) { w.children[0].rotation.x += spin; w.children[1].rotation.x += spin; w.rotation.y = w.userData.front ? this.steer * -0.45 : 0; }
    if (this.siren) { const on = (G.time * 6 | 0) % 2 === 0; this.siren.children[0].visible = on || !this.sirenOn; this.siren.children[1].visible = !on || !this.sirenOn; }
    // fire / death
    if (!this.dead && this.hp <= 0) { this.burn += dt; if (this.burn > 3.5) this.kill(); else if (Math.random() < dt * 10) G.fx?.fire(this.pos.x, this.pos.y + 1, this.pos.z); }
    else if (!this.dead && this.hp < this.maxHp * 0.3 && Math.random() < dt * 4) G.fx?.smoke(this.pos.x + fx * this.spec.len * 0.4, this.pos.y + 1, this.pos.z + fz * this.spec.len * 0.4);
    // suspension: squat/dive + body roll on the body only
    const acc = dt > 0 ? (this.speed - this.lastSpeed) / dt : 0; this.lastSpeed = this.speed;
    this.bodyPitch += (clamp((this.ph ? this.ph.ax * 0.006 : acc * 0.004), -0.05, 0.05) - this.bodyPitch) * Math.min(1, dt * 7);
    this.bodyRoll += (clamp(this.ph ? this.ph.ay * 0.0075 * (this.ph.p.cg / 0.55) : this.yawRate * this.speed * 0.0045, -0.07, 0.07) - this.bodyRoll) * Math.min(1, dt * 6);
    if (this.body && (this.distToCam || 0) < 80) this.body.rotation.set(-this.bodyPitch, 0, this.two ? 0 : this.bodyRoll - (this.suspRoll || 0) * 0.5);
    // skid marks + tyre smoke
    const sliding = this.ph ? ((this.slip > 0.14 && Math.abs(this.speed) > 4) || (this.ph.spin > 0.05 && Math.abs(this.speed) > 0.5) || (this.braking && !this.ph.abs && Math.abs(this.speed) > 6 && this.ph.st !== undefined && false)) : Math.abs(this.lat) > 2.2 || (this.braking && Math.abs(this.speed) > 9) || (this.driver === 'player' && acc > 11 && this.speed < 12 && this.speed > 1);
    if (sliding && this.pos.y > -2 && (this.distToCam || 0) < 90) {
      this.skidT -= dt;
      if (this.skidT <= 0) {
        this.skidT = 0.045; const l = Math.max(0.4, Math.abs(this.speed) * 0.05);
        const rz = -this.spec.len * 0.32, hw = this.spec.wid / 2 - 0.14;
        for (const sx of [-1, 1]) skid(this.pos.x + fx * rz - fz * hw * sx, this.pos.y, this.pos.z + fz * rz + fx * hw * sx, this.heading, l);
        if (Math.random() < 0.5) G.fx?.smoke(this.pos.x + fx * rz, this.pos.y + 0.3, this.pos.z + fz * rz);
        if (this.driver === 'player') G.audio?.skid?.(this.ph ? Math.min(18, this.slip * 70 + this.ph.spin * 40) : Math.abs(this.lat) + Math.abs(this.speed) * 0.1);
      }
    }
  }
  damage(d, src) {
    if (this.dead) return; this.hp -= d;
    if (src === 'player' && this.spec.cop && G.police) G.police.crime(1.2, 'cop-car');
  }
  // soft-body-ish damage: push body vertices inward around the impact point (per-vehicle geometry copy)
  dent(wx, wz, force) {
    if (!this.paints || (this.distToCam || 0) > 60 || force < 6) return;
    this.dentSum = (this.dentSum || 0) + force; if (this.dentSum > 400) return; // crushed enough: stop deforming (overlap spam)
    const ch = Math.cos(this.heading), sh = Math.sin(this.heading); const dx = wx - this.pos.x, dz = wz - this.pos.z;
    const lx0 = dx * ch - dz * sh, lz0 = dx * sh + dz * ch; // world -> body local
    const amt0 = Math.min(0.28, (force - 5) * 0.012), R0 = 0.55 + Math.min(0.6, force * 0.02);
    for (const m of this.paints) {
      if (!m.geometry || !m.geometry.attributes.position) continue;
      if (!m.userData.own) { m.geometry = m.geometry.clone(); m.userData.own = true; }
      const P = m.geometry.attributes.position; const a = P.array; let ch2 = false; const kk = m.userData.k || 1; const lx = lx0 / (m.userData.kx || 1), lz = lz0 / (m.userData.kz || 1), amt = amt0 / kk, R = R0 / kk;
      for (let i = 0; i < a.length; i += 3) { const ex = a[i] - lx, ez = a[i + 2] - lz; const d = Math.hypot(ex, ez); if (d > R) continue; const f = (Math.cos(Math.PI * d / R) + 1) * 0.5 * amt; a[i] -= Math.sign(a[i]) * f * 0.6 * Math.min(1, Math.abs(lx) / (this.spec.wid / 2)); a[i + 2] -= Math.sign(a[i + 2]) * f * Math.min(1, Math.abs(lz) / (this.spec.len / 2)); a[i + 1] -= f * 0.25; ch2 = true; }
      if (ch2) { P.needsUpdate = true; m.geometry.computeVertexNormals(); }
    }
    if (this.model) { this.hiOnly(); this.model.dented = true; addDent(this.model, lx0, 0.65, lz0, Math.min(1, force * 0.035)); }
    // loose parts: knock a wheel's alignment / pop the siren off on big hits
    if (force > 22 && this.wheels.length) { const w = this.wheels[(Math.random() * this.wheels.length) | 0]; w.rotation.z = (Math.random() - 0.5) * 0.25; this.bent = (this.bent || 0) + 0.02; }
  }
  kill(silent = false) {
    if (this.dead) return; this.dead = true; this.hp = 0; this.speed *= 0.3;
    if (!silent) G.fx?.explode(this.pos.x, this.pos.y + 0.8, this.pos.z, this);
    this.hiOnly(); for (const m of this.paints || []) m.material = Array.isArray(m.material) ? m.material.map((_, i) => i === 1 ? CM.burntGlass : CM.burnt) : CM.burnt;
    for (const m of this.glasses || []) if (!Array.isArray(m.material)) m.material = CM.burntGlass;
    if (this.siren) this.siren.visible = false;
  }
  hiOnly() { const L = this.model?.lodGrp; if (!L || !L.visible) return; L.visible = false; for (const p of this.paints) p.visible = true; for (const w of this.wheels) w.children[0].visible = true; }
  setLod(on) {
    if (on === this.lod || !this.model?.detail) return; this.lod = on;
    if (on && this.model.vm && !this.model.lodGrp && !this.model.dented) { const s0 = this.paints[0]?.scale; const g = s0 && vmLodGroup(this.model.vm, this.model.color || this.color, s0.x, s0.y, s0.z); if (g) { this.model.lodGrp = g; this.body.add(g); } }
    const L = this.model.lodGrp; if (L && !this.model.dented && !this.dead) { L.visible = on; for (const p of this.paints) p.visible = !on; for (const w of this.wheels) w.children[0].visible = !on; }
    for (const d of this.model.detail) d.visible = !on;
    for (const w of this.wheels) w.children[0].castShadow = !on;
  }
  swapModel() {
    if (this.dead || this.removed) return; const g = this.mesh;
    G._forceVK = this.model?.pending; const m = buildCar(this.type, this.spec, this.color, LIGHT_MAT, TAIL_MAT, SIREN); G._forceVK = null; m.color = this.color; if (!m.vm) return;
    const rv = this.rider?.visible;
    for (const c of [...g.children]) g.remove(c); for (const c of [...m.grp.children]) g.add(c); m.grp = g; // keep the same group (pos vector is shared everywhere)
    this.body = m.body; this.wheels = m.wheels; this.siren = m.siren; this.paints = m.paints; this.glasses = m.glasses; this.model = m; this.lod = false;
    this.rider = m.rider; if (this.rider) this.rider.visible = !!rv;
  }
  remove() {
    G.scene.remove(this.mesh);
    const i = G.vehicles.indexOf(this); if (i >= 0) G.vehicles.splice(i, 1);
    if (this.model && !this.dead && !this.removed && !this.model.dented) {
      this.setLod(false);
      if (!POOL.has(this.type)) POOL.set(this.type, []);
      const arr = POOL.get(this.type); if (arr.length < 4) arr.push(this.model);
    }
    this.removed = true;
  }
}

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
            if (rel > 8) { const ix = (ax + bx) / 2, iz = (az + bz) / 2; a.dent(ix, iz, rel * 1.4 * ta + 4); b.dent(ix, iz, rel * 1.4 * tb + 4); a.damage(rel * 0.9 * ta, b.driver === 'player' ? 'player' : null); b.damage(rel * 0.9 * tb, a.driver === 'player' ? 'player' : null); G.audio?.crash(rel); G.fx?.sparks((ax + bx) / 2, a.pos.y + 0.7, (az + bz) / 2); if (a.driver === 'player' || b.driver === 'player') { G.shake = Math.min(1, rel / 25); if (G.police) { const other = a.driver === 'player' ? b : a; if (other.spec.cop) G.police.crime(1, 'ram-cop'); } } }
            if (a.ai) a.ai.bumped = 1.5; if (b.ai) b.ai.bumped = 1.5;
          }
        }
      }
    }
  }
}
