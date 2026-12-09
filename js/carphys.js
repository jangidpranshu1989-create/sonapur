// Player car simulation: bicycle model with Pacejka-style tyres, load transfer, friction circle,
// automatic gearbox with torque curve, ABS brakes, handbrake drift, aero drag + downforce, assists.
import { clamp } from './toon.js';
import { G } from './state.js';
import { PHYS_BASE, powerFor } from './catalog.js';

// per-type drivetrain data
export const PHYS = {
  sedan:    { mass: 1350, kw: 105, vmax: 52, drive: 'F', red: 6500, gears: [3.4, 2.05, 1.4, 1.05, 0.84, 0.7], fd: 3.9, cg: 0.55, df: 0.0, mu: 1.0, brake: 1.0 },
  taxi:     { mass: 1200, kw: 70, vmax: 42, drive: 'F', red: 6000, gears: [3.5, 2.0, 1.35, 1.0, 0.8], fd: 4.1, cg: 0.6, df: 0.0, mu: 0.92, brake: 0.9 },
  sports:   { mass: 1380, kw: 330, vmax: 86, drive: 'R', red: 8200, gears: [3.1, 2.15, 1.62, 1.28, 1.05, 0.88, 0.74], fd: 3.55, cg: 0.45, df: 1.1, mu: 1.18, brake: 1.25 },
  police:   { mass: 1950, kw: 220, vmax: 64, drive: 'A', red: 6200, gears: [3.6, 2.2, 1.5, 1.14, 0.87, 0.69], fd: 3.7, cg: 0.65, df: 0.2, mu: 1.04, brake: 1.1 },
  van:      { mass: 2200, kw: 95, vmax: 40, drive: 'R', red: 5200, gears: [3.9, 2.3, 1.45, 1.0, 0.76], fd: 4.3, cg: 0.85, df: 0.0, mu: 0.9, brake: 0.85 },
  rickshaw: { mass: 420, kw: 6, vmax: 17, drive: 'R', red: 5500, gears: [3.0, 1.9, 1.3, 0.95], fd: 5.0, cg: 0.6, df: 0.0, mu: 0.85, brake: 0.7 },
  bus:      { mass: 9500, kw: 190, vmax: 27, drive: 'R', red: 2600, gears: [4.6, 2.6, 1.6, 1.1, 0.8], fd: 4.9, cg: 1.2, df: 0.0, mu: 0.85, brake: 0.75 },
  suv:      { mass: 2100, kw: 160, vmax: 56, drive: 'A', red: 6000, gears: [3.6, 2.2, 1.5, 1.14, 0.87, 0.69], fd: 3.7, cg: 0.75, df: 0.1, mu: 1.0, brake: 1.0 },
  super:    { mass: 1450, kw: 520, vmax: 97, drive: 'A', red: 8800, gears: [3.0, 2.2, 1.72, 1.4, 1.17, 0.98, 0.83], fd: 3.4, cg: 0.42, df: 1.6, mu: 1.24, brake: 1.35 },
  army:     { mass: 3200, kw: 200, vmax: 38, drive: 'A', red: 4200, gears: [4.2, 2.5, 1.6, 1.1, 0.82], fd: 4.5, cg: 1.0, df: 0.0, mu: 1.0, brake: 0.9 },
};
const g = 9.81, RW = 0.33;
const BASE_DIM = { hatch: 6.5, sedan: 7.7, taxi: 7.2, suv: 8.3, muv: 7.8, police: 8.5, sports: 8.6, super: 9.2, van: 7.3, army: 8.7, truck: 23.7, tempo: 6.4, tractor: 6.5, erick: 2.8, rickshaw: 3.6, bus: 31 };
const pac = (a, B, C) => Math.sin(C * Math.atan(B * a)); // normalised lateral force

export function initPhys(v) {
  const s = v.spec; const fam = PHYS[v.type] || PHYS[s.base] || PHYS_BASE[s.base] || PHYS.sedan;
  // derive per-model power/mass from the family + this vehicle's size and top speed
  const p = { ...fam }; if (!PHYS[v.type]) { const ref = PHYS[s.base] ? PHYS[s.base] : null; p.vmax = s.vmaxP || fam.vmax || 40; p.kw = ref ? ref.kw * Math.pow(p.vmax / ref.vmax, 2.4) : powerFor(s); p.mass = fam.mass * (s.base === 'bike' || s.base === 'scooter' ? 1 : (s.len * s.wid) / ((BASE_DIM[s.base] || 8))); }
  if (s.base === 'bike' || s.base === 'scooter') { p.cg = 0.35; p.mu *= 1.05; }
  const L = s.len * 0.6, a = L * (p.drive === 'R' ? 0.48 : 0.45), b = L - a;
  const omegaPk = p.red * 0.85 * Math.PI / 30;
  v.ph = {
    p, L, a, b, m: p.mass, Iz: p.mass * (s.len * s.len + s.wid * s.wid) / 12 * 1.15,
    Tpk: p.kw * 1000 / omegaPk, cd: p.kw * 1000 / Math.pow(p.vmax, 3), gear: 1, shiftT: 0, rpm: 900, r: 0, clutch: 1,
    revT: 0, slipF: 0, slipR: 0, spin: 0, abs: false, tc: false, esc: false, boost: 0,
  };
}
function torque(ph, rpm) { // flat-ish curve peaking at 70% redline
  const x = rpm / ph.p.red; return ph.Tpk * clamp(0.62 + 1.1 * x - 0.95 * x * x, 0.25, 1.05) * (rpm > ph.p.red * 1.02 ? 0.1 : 1);
}

// ctl: {throttle 0..1, brake 0..1, steer -1..1 (right +), handbrake bool}
export function stepPhys(v, dt, ctl) {
  if (!v.ph) initPhys(v);
  const ph = v.ph, p = ph.p, S = G.settings || {};
  const wet = G.weather ? G.weather.wet : 0;
  const offroad = v.offroad ? 0.62 : 1;
  const mu = p.mu * (1 - 0.24 * wet) * offroad * (1 + (G.upgrades?.[v.id]?.tyres || 0) * 0.05);
  // state in body frame: u fwd, w lateral (+ toward increasing heading)
  let u = v.speed, w = -v.lat, r = ph.r;
  const sgnU = u >= 0 ? 1 : -1, au = Math.abs(u);
  // --- inputs
  let thr = clamp(ctl.throttle || 0, 0, 1); thr = 1 - (1 - thr) * (1 - thr); let brk = clamp(ctl.brake || 0, 0, 1);
  const hb = !!ctl.handbrake;
  // reverse logic: holding brake at standstill engages reverse
  if (ph.gear > 0 && au < 0.6 && brk > 0.3 && thr < 0.05) { ph.revT += dt; if (ph.revT > 0.35) { ph.gear = -1; ph.revT = 0; } } else if (ph.gear > 0) ph.revT = 0;
  if (ph.gear === -1) { if (thr > 0.05 && u > -0.8) { ph.gear = 1; } else { const t = thr; thr = brk; brk = t; } }
  // steering: speed-sensitive lock, smooth rack
  const lock = 0.6 / (1 + Math.pow(au / 16, 1.8)) + 0.035;
  let target = clamp(ctl.steer || 0, -1, 1);
  // stability assist: counter-steer toward travel direction when sliding (touch friendly)
  const beta = au > 3 ? Math.atan2(w, au) : 0;
  if (S.assist !== false && !hb) target = clamp(target + beta / lock * 0.45 * (ctl.digital ? 1 : 0.5), -1, 1);
  const rate = ctl.digital ? (Math.abs(target) > Math.abs(ph.st || 0) ? 3.2 : 6) : 9;
  ph.st = (ph.st || 0) + clamp(target - (ph.st || 0), -rate * dt, rate * dt);
  let delta = -ph.st * lock; // + = toward increasing heading (left)
  if (S.assist !== false && au > 6) { const bf = Math.atan2(w + ph.a * r, au) * sgnU; delta = clamp(delta, bf - 0.15, bf + 0.15); }

  // --- loads (longitudinal transfer from last accel)
  const m = ph.m, L = ph.L, a = ph.a, b = ph.b, h = p.cg;
  const down = p.df * u * u * 0.5;
  const ax0 = ph.ax || 0;
  let Fzf = clamp((m * g * b - m * ax0 * h) / L + down * 0.45, m * g * 0.15, m * g * 0.85 + down);
  let Fzr = clamp((m * g * a + m * ax0 * h) / L + down * 0.55, m * g * 0.15, m * g * 0.85 + down);

  // --- engine & gearbox
  const gr = ph.gear === -1 ? 3.3 : p.gears[ph.gear - 1];
  const wheelRpm = au / RW * 30 / Math.PI;
  let rpm = Math.max(850, wheelRpm * gr * p.fd);
  if (ph.shiftT > 0) { ph.shiftT -= dt; }
  // clutch slip at launch
  if (wheelRpm * gr * p.fd < 1800 && thr > 0.1) rpm = Math.max(rpm, 1800 + thr * 1800 * (p.red / 7000));
  ph.rpm += (rpm - ph.rpm) * Math.min(1, dt * 14);
  if (ph.gear > 0 && ph.shiftT <= 0) {
    const n = p.gears.length;
    if (ph.rpm > p.red * 0.93 && ph.gear < n && thr > 0.2) { ph.gear++; ph.shiftT = 0.22; G.audio?.shift?.(1); }
    else if (ph.gear > 1 && ph.rpm < p.red * (thr > 0.6 ? 0.5 : 0.36)) { ph.gear--; ph.shiftT = 0.15; G.audio?.shift?.(-1); }
  }
  let Tw = ph.shiftT > 0 ? 0 : torque(ph, ph.rpm) * gr * p.fd * 0.88 * thr * (1 + ph.boost * 0.5);
  if (ph.gear === -1) Tw = -Tw * 0.7 * clamp((9 + u) / 3, 0, 1);
  let Fdrive = Tw / RW;
  if (S.assist !== false && !hb && au > 4) { const cut = clamp(1 - (Math.max(ph.slipR, Math.abs(beta)) - 0.07) * 9, 0.15, 1); if (cut < 1) { Fdrive *= cut; ph.tcCut = true; } else ph.tcCut = false; }
  // engine braking when off throttle
  if (thr < 0.05 && ph.gear > 0 && au > 1) Fdrive -= sgnU * (ph.rpm / p.red) * m * 0.9 * gr / 3;
  // traction split
  const fF = p.drive === 'F' ? 1 : p.drive === 'R' ? 0 : 0.4;
  let FxF = Fdrive * fF, FxR = Fdrive * (1 - fF);
  // brakes (ABS keeps us at ~peak)
  const Bmax = mu * m * g * 1.05 * p.brake * brk;
  if (au > 0.2) { FxF -= sgnU * Bmax * 0.66; FxR -= sgnU * Bmax * 0.34; }
  else if (brk > 0 && thr < 0.05) { u *= Math.max(0, 1 - dt * 8); }
  ph.abs = brk > 0.6 && au > 4;
  if (hb) { if (au > 0.5) FxR = -sgnU * mu * Fzr * 0.85; else u *= Math.max(0, 1 - dt * 6); }
  // traction control
  const maxF = mu * Fzf * 1.02, maxR = mu * Fzr * 1.02;
  ph.tc = !!ph.tcCut;
  if (S.assist !== false && !hb) {
    if (Math.abs(FxR) > maxR * 0.95 && Fdrive * sgnU > 0) { FxR = Math.sign(FxR) * maxR * 0.95; ph.tc = true; }
    if (Math.abs(FxF) > maxF * 0.95 && Fdrive * sgnU > 0) { FxF = Math.sign(FxF) * maxF * 0.95; ph.tc = true; }
  }
  ph.spin = Math.max(0, (Math.abs(FxR) - maxR) / maxR, (Math.abs(FxF) - maxF) / maxF);
  FxF = clamp(FxF, -maxF, maxF); FxR = clamp(FxR, -maxR, maxR);

  // --- tyres: slip angles
  const uu = Math.max(au, 2.5);
  let af = Math.atan2(w + a * r, uu) - delta * sgnU;
  let ar = Math.atan2(w - b * r, uu);
  if (u < 0) { af = -af; ar = -ar; }
  const C = 1.45;
  let FyF = -mu * 0.93 * Fzf * pac(af, 9.5, C);
  let FyR = -mu * 1.06 * Fzr * pac(ar, 13, C) * (hb ? 0.42 : 1);
  if (u < 0) { FyF = -FyF; FyR = -FyR; }
  const lowk = clamp((au - 0.5) / 4, 0, 1); FyF *= lowk; FyR *= lowk;
  // friction circle
  const cf = Math.hypot(FxF, FyF) / (mu * 0.97 * Fzf); if (cf > 1) { FyF /= cf; }
  const cr = Math.hypot(FxR, FyR) / (mu * 1.06 * Fzr * (hb ? 0.85 : 1)); if (cr > 1) { FyR /= cr; }
  ph.slipF = Math.abs(af); ph.slipR = Math.abs(ar);

  // --- forces in body frame
  const drag = ph.cd * u * Math.abs(u) + sgnU * m * g * (0.013 + (offroad < 1 ? 0.06 : 0)) * Math.min(1, au);
  const cd = Math.cos(delta), sd = Math.sin(delta);
  const Fu = FxF * cd - FyF * sd + FxR - drag;
  const Fw = FxF * sd + FyF * cd + FyR;
  let Mz = a * (FyF * cd + FxF * sd) - b * FyR;
  // electronic stability: yaw damping when slip angle large
  ph.esc = false;
  if (S.assist !== false && !hb && Math.abs(beta) > 0.1 && au > 6 && Math.sign(beta) !== Math.sign(r) * -1) { Mz -= Math.sign(r) * ph.Iz * Math.min(Math.abs(r), 1.2) * 2.2 * clamp((Math.abs(beta) - 0.1) * 8, 0, 1); ph.esc = true; }
  const axb = Fu / m, awb = Fw / m;
  u += (axb + w * r) * dt;
  w += (awb - u * r) * dt;
  r += Mz / ph.Iz * dt;
  // low-speed kinematic blend (avoids slip-angle singularity)
  const k = clamp(1 - Math.abs(u) / 5, 0, 1);
  if (k > 0) { const rk = u * Math.tan(delta) / L; r += (rk - r) * k; w += (b * r - w) * k * Math.min(1, dt * 12); }
  if (Math.abs(u) < 0.05 && thr < 0.02 && Math.abs(w) < 0.1) { u = 0; w = 0; r *= 0.8; }
  ph.ax = (ph.ax || 0) * 0.8 + axb * 0.2; ph.ay = awb;
  ph.r = r; v.speed = u; v.lat = -w; v.heading += r * dt; v.yawRate = r;
  v.steer = -delta / 0.45;
  v.braking = brk > 0.1 || hb; v.rpm = ph.rpm; v.gearN = ph.gear; v.throttle = thr;
  v.slip = Math.max(ph.slipR, ph.slipF * 0.8) + ph.spin;
  // integrate position
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading); // fwd
  const lx = Math.cos(v.heading), lz = -Math.sin(v.heading); // L = dfwd/dh
  v.pos.x += (fx * u + lx * w) * dt; v.pos.z += (fz * u + lz * w) * dt;
}
