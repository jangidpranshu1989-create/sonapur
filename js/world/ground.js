// Ground + road surfaces using Poly Haven CC0 photoscanned PBR textures (2K albedo / normal / roughness).
// Ground: one splat-mapped plane (grass / dry earth / farm soil / concrete) driven by the zone raster.
// Roads: mitred ribbons, convex junction plates, painted markings, zebra crossings,
// raised footpaths with yellow-black kerbs, runway + taxiways + apron, plazas and pump forecourts.
import * as THREE from 'three';
import { G } from '../state.js';
import { NET, META, zoneAt } from './net.js';
import { AIR, POND, HALF, FOOT } from './layout.js';

const TL = new THREE.TextureLoader();
const TX = {};
function tex(name, srgb = true) {
  const k = name + srgb; if (TX[k]) return TX[k];
  const t = TL.load('assets/ptex/' + name + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = Math.min(G.renderer ? G.renderer.capabilities.getMaxAnisotropy() : 4, Math.max(4, G.q.aniso || 4));
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return TX[k] = t;
}
// macro variation + rotated second sample = no visible tiling (cheap "stochastic" texturing)
function antiTile(m, key, amt = 0.4) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
#ifdef USE_MAP
  vec4 sA = texture2D( map, vMapUv );
  vec2 ruv = mat2(0.8, -0.6, 0.6, 0.8) * vMapUv * 0.37 + vec2(0.17, 0.43);
  vec4 sB = texture2D( map, ruv );
  float mk = texture2D( map, vMapUv * 0.021 + vec2(0.31, 0.77) ).g;
  float bl = smoothstep(0.35, 0.65, mk);
  vec4 sampledDiffuseColor = mix(sA, sB, bl * 0.5);
  sampledDiffuseColor.rgb *= mix(1.0, 0.72 + mk * 0.6, ${amt.toFixed(2)});
  diffuseColor *= sampledDiffuseColor;
#endif`);
  };
  m.customProgramCacheKey = () => 'gt' + key;
}
function pbr(name, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex(name + '_c'), normalMap: tex(name + '_n', false), roughnessMap: tex(name + '_r', false), roughness: 1, normalScale: new THREE.Vector2(o.ns ?? 1, o.ns ?? 1), color: o.color || '#ffffff', envMapIntensity: o.env ?? 0.6 });
  if (o.off) { m.polygonOffset = true; m.polygonOffsetFactor = o.off; m.polygonOffsetUnits = o.off; }
  antiTile(m, name + (o.off || 0), o.amt ?? 0.4); return m;
}

export const GM = {};
function initMats() {
  if (GM.asph) return;
  GM.asph = pbr('asphalt_02', { off: -2, color: '#d8d6d0' });
  GM.hwy = pbr('clean_asphalt', { off: -2, color: '#e0ded8' });
  GM.vil = pbr('road_damaged', { off: -2 });
  GM.gali = pbr('concrete_floor_worn_001', { off: -2, color: '#d8d4cc' });
  GM.kac = pbr('gravel_road', { off: -2, color: '#e8dccb' });
  GM.foot = pbr('patterned_concrete_pavers', { off: -1, color: '#e6e0d6', env: 0.4 });
  GM.plaza = pbr('concrete_pavement', { off: -1, env: 0.4 });
  GM.apron = pbr('concrete_pavement', { off: -1.5, color: '#d0d0cc', amt: 0.25 });
  GM.run = pbr('clean_asphalt', { off: -1.5, color: '#9a9a98' });
  GM.marks = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, envMapIntensity: 0.5 });
  const kc = document.createElement('canvas'); kc.width = 64; kc.height = 8; const x = kc.getContext('2d'); x.fillStyle = '#e8c000'; x.fillRect(0, 0, 32, 8); x.fillStyle = '#1c1c1c'; x.fillRect(32, 0, 32, 8);
  const kt = new THREE.CanvasTexture(kc); kt.wrapS = THREE.RepeatWrapping; kt.colorSpace = THREE.SRGBColorSpace;
  GM.kerb = new THREE.MeshStandardMaterial({ map: kt, roughness: 0.8 });
}

// ------------------------------------------------------------------ splat ground
function buildGround(scene) {
  const X0 = META.x0 - 900, X1 = META.x1 + 900, Z0 = META.z0 - 900, Z1 = META.z1 + 900;
  const g = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, 1, 1).rotateX(-Math.PI / 2); g.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
  const uv = g.attributes.uv; const p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 5, p.getZ(i) / 5);
  // weights at 5 m: R grass, G dry earth, B farm soil, A concrete
  const W = Math.ceil((META.x1 - META.x0) / 5), H = Math.ceil((META.z1 - META.z0) / 5); const d = new Uint8Array(W * H * 4);
  const hs = (i, j) => { let h = Math.imul(i * 374761393 + j * 668265263, 1274126177); h ^= h >>> 13; return ((h >>> 0) % 1000) / 1000; };
  const noise = (x, z, s) => { const i = Math.floor(x / s), j = Math.floor(z / s), fx = x / s - i, fz = z / s - j; const a = hs(i, j), b = hs(i + 1, j), c = hs(i, j + 1), e = hs(i + 1, j + 1); const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz); return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = META.x0 + i * 5 + 2.5, z = META.z0 + j * 5 + 2.5, zn = zoneAt(x, z); const n = noise(x, z, 60), n2 = noise(x + 999, z, 17);
    let r = 0, gg = 0, b = 0, a = 0;
    switch (zn) {
      case 13: break;
      case 10: case 11: r = 0.85; gg = 0.15 + n2 * 0.3; break;
      case 12: b = 0.9; r = n2 > 0.7 ? 0.4 : 0.05; break;
      case 7: gg = 0.5; r = 0.35 + 0.35 * n; b = 0.1; break;
      case 14: r = 0.8; gg = 0.15 + n * 0.25; break;
      case 8: gg = 0.6; a = 0.5; break;
      case 1: a = 0.35; gg = 0.3; r = 0.35 + 0.3 * n2; break;
      case 0: r = 0.6 + n * 0.4; gg = 0.35 - n * 0.25; break;
      default: a = 0.4; gg = 0.25 + 0.2 * n2; r = 0.3 * n;
    }
    const s = r + gg + b + a || 1; const o = (j * W + i) * 4; const sc = zn === 13 ? 0 : 255 / s;
    d[o] = r * sc; d[o + 1] = gg * sc; d[o + 2] = b * sc; d[o + 3] = a * sc;
  }
  const wt = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); wt.magFilter = THREE.LinearFilter; wt.minFilter = THREE.LinearFilter; wt.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ map: tex('sparse_grass_c'), normalMap: tex('sparse_grass_n', false), normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.96, envMapIntensity: 0.35 });
  const U = { tDry: { value: tex('brown_mud_dry_c') }, tFarm: { value: tex('farm_soil_c') }, tCon: { value: tex('concrete_floor_worn_001_c') }, tW: { value: wt }, wB: { value: new THREE.Vector4(META.x0, META.z0, W * 5, H * 5) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = 'uniform sampler2D tDry, tFarm, tCon, tW; uniform vec4 wB;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
  vec2 wp = vMapUv * 5.0; vec2 wuv = (wp - wB.xy) / wB.zw;
  vec4 w = texture2D(tW, wuv);
  if (wuv.x < 0.0 || wuv.y < 0.0 || wuv.x > 1.0 || wuv.y > 1.0) w = vec4(0.45, 0.55, 0.0, 0.0);
  float ws = w.r + w.g + w.b + w.a; if (ws < 0.08) discard; w /= ws;
  vec2 u1 = vMapUv * 0.9, u2 = mat2(0.8,-0.6,0.6,0.8) * vMapUv * 0.33;
  float mk = texture2D(tDry, vMapUv * 0.017).g; float bl = smoothstep(0.3, 0.7, mk) * 0.5;
  vec3 cG = mix(texture2D(map, u1).rgb, texture2D(map, u2).rgb, bl);
  vec3 cD = mix(texture2D(tDry, u1).rgb, texture2D(tDry, u2).rgb, bl);
  vec3 cF = mix(texture2D(tFarm, vMapUv * 1.3).rgb, texture2D(tFarm, u2).rgb, bl * 0.6);
  vec3 cC = mix(texture2D(tCon, u1).rgb, texture2D(tCon, u2).rgb, bl);
  vec3 col = cG * w.r * vec3(0.95, 1.02, 0.9) + cD * w.g * vec3(1.25, 1.12, 0.98) + cF * w.b + cC * w.a * vec3(1.02, 0.99, 0.95);
  col *= 0.72 + mk * 0.55;
  diffuseColor.rgb *= col;`);
  };
  m.customProgramCacheKey = () => 'splat1';
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = 'ground'; scene.add(mesh); return mesh;
}

// ------------------------------------------------------------------ geometry helpers
class GB { // simple growable geometry builder (position/normal/uv/color)
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  v(x, y, z, nx = 0, ny = 1, nz = 0, col) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(x / 4, z / 4); if (col) this.c.push(col[0], col[1], col[2]); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  build() {
    if (!this.i.length) return null; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
// strip along polyline pts [[x,z]..] from lateral offset o0 to o1 at height y (top face, +y normal)
function strip(gb, pts, o0, o1, y, col) {
  const L = [], Rr = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[Math.min(pts.length - 1, i + 1)];
    let d1x = b[0] - a[0], d1z = b[1] - a[1], d2x = c[0] - b[0], d2z = c[1] - b[1];
    const l1 = Math.hypot(d1x, d1z) || 1, l2 = Math.hypot(d2x, d2z) || 1; d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
    if (i === 0) { d1x = d2x; d1z = d2z; } if (i === pts.length - 1) { d2x = d1x; d2z = d1z; }
    const n1x = d1z, n1z = -d1x, n2x = d2z, n2z = -d2x; let nx = n1x + n2x, nz = n1z + n2z; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const k = 1 / Math.max(0.35, nx * n1x + nz * n1z);
    L.push(gb.v(b[0] + nx * o0 * k, y, b[1] + nz * o0 * k, 0, 1, 0, col)); Rr.push(gb.v(b[0] + nx * o1 * k, y, b[1] + nz * o1 * k, 0, 1, 0, col));
  }
  for (let i = 0; i < pts.length - 1; i++) gb.quad(L[i], L[i + 1], Rr[i + 1], Rr[i]);
  return [L, Rr];
}
// vertical kerb face along polyline at lateral offset o (facing towards -o side)
function wall(gb, pts, o, y0, y1, sideSign) {
  let acc = 0; const top = [], bot = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[Math.min(pts.length - 1, i + 1)];
    let dx = c[0] - a[0], dz = c[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const nx = dz, nz = -dx;
    if (i) acc += Math.hypot(b[0] - pts[i - 1][0], b[1] - pts[i - 1][1]);
    const x = b[0] + nx * o, z = b[1] + nz * o; const fx = -nx * sideSign, fz = -nz * sideSign;
    top.push(gb.p.length / 3); gb.p.push(x, y1, z); gb.n.push(fx, 0, fz); gb.u.push(acc / 2, 1);
    bot.push(gb.p.length / 3); gb.p.push(x, y0, z); gb.n.push(fx, 0, fz); gb.u.push(acc / 2, 0);
  }
  for (let i = 0; i < pts.length - 1; i++) if (sideSign > 0) gb.quad(bot[i], bot[i + 1], top[i + 1], top[i]); else gb.quad(bot[i], top[i], top[i + 1], bot[i + 1]);
}
// cut a polyline to [d0, len-d1]
function trim(pts, d0, d1) {
  const seg = []; let L = 0; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); L += l; }
  if (d0 + d1 >= L - 0.5) return null;
  const at = (d) => { let acc = 0; for (let i = 0; i < seg.length; i++) { if (acc + seg[i] >= d) { const t = (d - acc) / seg[i]; return [i, [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]]; } acc += seg[i]; } return [seg.length - 1, pts[pts.length - 1]]; };
  const [i0, p0] = at(d0), [i1, p1] = at(L - d1); const out = [p0]; for (let i = i0 + 1; i <= i1; i++) out.push(pts[i]); out.push(p1);
  return out.filter((p, k) => k === 0 || Math.hypot(p[0] - out[k - 1][0], p[1] - out[k - 1][1]) > 0.05);
}
function hull(P) { P = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const lo = [], up = []; for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); } for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); } up.pop(); lo.pop(); return lo.concat(up); }
function poly(gb, P, y, col) { const c = P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length], [0, 0]); const ci = gb.v(c[0], y, c[1], 0, 1, 0, col); const ids = P.map(p => gb.v(p[0], y, p[1], 0, 1, 0, col)); for (let i = 0; i < ids.length; i++) gb.i.push(ci, ids[(i + 1) % ids.length], ids[i]); }
function rect(gb, x0, z0, x1, z1, y, col) { const a = gb.v(x0, y, z0, 0, 1, 0, col), b = gb.v(x1, y, z0, 0, 1, 0, col), c = gb.v(x1, y, z1, 0, 1, 0, col), d = gb.v(x0, y, z1, 0, 1, 0, col); gb.i.push(a, c, b, a, d, c); }
// oriented rectangle on the ground (centre, along dir, half sizes)
function orect(gb, cx, cz, dx, dz, hl, hw, y, col) { const nx = dz, nz = -dx; const P = [[cx - dx * hl - nx * hw, cz - dz * hl - nz * hw], [cx + dx * hl - nx * hw, cz + dz * hl - nz * hw], [cx + dx * hl + nx * hw, cz + dz * hl + nz * hw], [cx - dx * hl + nx * hw, cz - dz * hl + nz * hw]]; const ids = P.map(p => gb.v(p[0], y, p[1], 0, 1, 0, col)); gb.i.push(ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]); }
// dashed / solid line along polyline at lateral offset
function line(gb, pts, off, w, col, dash = 0, gap = 0, y = 0.035) {
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1]; let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz); if (L < 0.01) continue; dx /= L; dz /= L; const nx = dz, nz = -dx;
    if (!dash) { orect(gb, (a[0] + b[0]) / 2 + nx * off, (a[1] + b[1]) / 2 + nz * off, dx, dz, L / 2 + 0.05, w / 2, y, col); continue; }
    let t = (dash + gap) - (acc % (dash + gap)); if (t > dash + gap) t -= dash + gap; t = t >= gap ? t - gap - dash : t; // phase
    for (let s = Math.max(0, t); s < L; s += dash + gap) { const e = Math.min(L, s + dash); if (e - s < 0.3) continue; const m = (s + e) / 2; orect(gb, a[0] + dx * m + nx * off, a[1] + dz * m + nz * off, dx, dz, (e - s) / 2, w / 2, y, col); }
    acc += L;
  }
}

const WHITE = [0.92, 0.92, 0.9], YEL = [0.95, 0.72, 0.1];
export function buildGroundAndRoads(scene) {
  initMats(); const root = new THREE.Group(); root.name = 'roads'; scene.add(root);
  buildGround(scene);
  const { NX, NZ, NHW, off, WC, WHW, WF, wayNodes, nw, WL } = NET;
  const deg = (n) => off[n + 1] - off[n];
  const B = { asph: new GB(), hwy: new GB(), vil: new GB(), gali: new GB(), kac: new GB(), foot: new GB(), kerb: new GB(), marks: new GB(), plaza: new GB(), apron: new GB(), run: new GB() };
  const zoneVil = (x, z) => x < -1200;
  const matOf = (c, x, z) => c <= 1 ? 'hwy' : c <= 4 ? 'asph' : c === 5 ? 'vil' : c === 6 ? (zoneVil(x, z) ? 'vil' : 'gali') : 'kac';
  const ends = new Map(); // junction node -> corner points
  const FOOTMAX = (n) => { let f = 0; for (let k = off[n]; k < off[n + 1]; k++) { const c = WC[NET.SW[NET.adj[k]]]; f = Math.max(f, FOOT[c]); } return f; };
  for (let w = 0; w < nw; w++) {
    const ids = wayNodes[w], c = WC[w], hw = WHW[w];
    // split into runs between junction nodes
    let run = [ids[0]];
    const flush = () => {
      if (run.length < 2) return; const pts = run.map(n => [NX[n], NZ[n]]); const a = run[0], b = run[run.length - 1];
      const ta = deg(a) >= 3 ? NHW[a] + 0.4 : 0, tb = deg(b) >= 3 ? NHW[b] + 0.4 : 0;
      const P = trim(pts, ta, tb); if (!P) return;
      const mk = matOf(c, P[0][0], P[0][1]); strip(B[mk], P, -hw, hw, 0.012);
      // junction corners
      for (const [n, p, q] of [[a, P[0], P[1]], [b, P[P.length - 1], P[P.length - 2]]]) {
        if (deg(n) < 3) continue; let dx = q[0] - p[0], dz = q[1] - p[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        let e = ends.get(n); if (!e) ends.set(n, e = { pts: [], c: 9, mats: [] }); e.pts.push([p[0] + dz * hw, p[1] - dx * hw], [p[0] - dz * hw, p[1] + dx * hw]); e.c = Math.min(e.c, c); e.mats.push(mk);
        // zebra crossing on city junction mouths
        if (c >= 2 && c <= 4) { const zw = 3.2, cx = p[0] + dx * (zw / 2 + 0.6), cz = p[1] + dz * (zw / 2 + 0.6); for (let s = -hw + 0.6; s < hw - 0.5; s += 1.0) orect(B.marks, cx + dz * (s + 0.25), cz - dx * (s + 0.25), dx, dz, zw / 2, 0.25, 0.04, WHITE); }
      }
      // markings
      if (c <= 5) {
        const lanes = WL[w]; const lw = (2 * hw - (c <= 2 && !(WF[w] & 1) ? 1.2 : 0)) / lanes;
        line(B.marks, P, hw - 0.35, 0.15, c <= 1 ? YEL : WHITE);
        line(B.marks, P, -hw + 0.35, 0.15, c <= 1 ? YEL : WHITE);
        if (c <= 1) { for (const sd of [-1, 1]) for (let k = 1; k < lanes / 2; k++) line(B.marks, P, sd * (0.6 + k * lw), 0.15, WHITE, 4.5, 7.5); }
        else if (c <= 4) { line(B.marks, P, 0.12, 0.12, c === 4 ? WHITE : YEL); line(B.marks, P, -0.12, 0.12, c === 4 ? WHITE : YEL); for (const sd of [-1, 1]) for (let k = 1; k < lanes / 2; k++) line(B.marks, P, sd * k * lw, 0.13, WHITE, 3, 5); }
        else line(B.marks, P, 0, 0.12, WHITE, 2.5, 4.5);
      }
      // footpaths with kerbs (city roads)
      const fw = FOOT[c];
      if (fw > 0) {
        const fa = deg(a) >= 3 ? NHW[a] + FOOTMAX(a) + 0.6 : 0, fb = deg(b) >= 3 ? NHW[b] + FOOTMAX(b) + 0.6 : 0;
        const F = trim(pts, fa, fb); if (F) for (const sd of [-1, 1]) {
          strip(B.foot, F, sd > 0 ? hw : -hw - fw, sd > 0 ? hw + fw : -hw, 0.16);
          wall(B.kerb, F, sd * hw, 0, 0.16, sd);
        }
      }
    };
    for (let i = 1; i < ids.length; i++) { run.push(ids[i]); if (deg(ids[i]) >= 3 || i === ids.length - 1) { flush(); run = [ids[i]]; } }
  }
  // junction plates
  for (const [n, e] of ends) { const H = hull(e.pts); if (H.length >= 3) poly(B[e.mats.includes('hwy') ? 'hwy' : e.mats.includes('asph') ? 'asph' : e.mats[0]], H, 0.014); }
  // dead-end caps on village roads (round off)
  // ---- airport surfaces
  const rz = AIR.rwz, rw = AIR.rww / 2;
  rect(B.run, AIR.rwx0, rz - rw, AIR.rwx1, rz + rw, 0.02);
  for (let x = AIR.rwx0 + 70; x < AIR.rwx1 - 70; x += 50) orect(B.marks, x, rz, 1, 0, 12, 0.45, 0.045, WHITE);           // centreline dashes
  for (const x0 of [AIR.rwx0 + 8, AIR.rwx1 - 38]) for (let s = -rw + 3; s < rw - 2; s += 3.4) if (Math.abs(s) > 2) orect(B.marks, x0 + 15, rz + s, 1, 0, 15, 0.9, 0.045, WHITE); // piano keys
  line(B.marks, [[AIR.rwx0, rz - rw + 1], [AIR.rwx1, rz - rw + 1]], 0, 0.9, WHITE); line(B.marks, [[AIR.rwx0, rz + rw - 1], [AIR.rwx1, rz + rw - 1]], 0, 0.9, WHITE);
  for (const x0 of [AIR.rwx0 + 300, AIR.rwx1 - 340]) for (const s of [-9, 9]) orect(B.marks, x0 + 20, rz + s, 1, 0, 20, 2.2, 0.045, WHITE); // aiming points
  for (const tx of [1800, 2300]) { rect(B.run, tx - 12, rz + rw - 1, tx + 12, -255, 0.018); line(B.marks, [[tx, rz + rw + 2], [tx, -258]], 0, 0.3, YEL); }
  rect(B.run, 1650, -300, 2450, -276, 0.018); line(B.marks, [[1650, -288], [2450, -288]], 0, 0.3, YEL);
  rect(B.apron, 1700, -276, 2420, -30, 0.016);
  for (let x = 1760; x < 2400; x += 110) { line(B.marks, [[x, -40], [x, -250]], 0, 0.25, YEL, 0, 0, 0.03); }
  rect(B.apron, 1580, -320, 1780, -200, 0.015); // hangar apron
  // landside: terminal forecourt + parking with bay lines
  rect(B.plaza, 1720, 40, 2300, 122, 0.17);
  rect(B.plaza, 1720, 160, 2280, 240, 0.016);
  for (let x = 1730; x < 2280; x += 2.8) for (const z of [170, 230]) orect(B.marks, x, z, 0, 1, 2.5, 0.06, 0.03, WHITE);
  // city plazas: station forecourt, mall forecourt, pump forecourts
  rect(B.plaza, -250, -552, 250, -493, 0.016);
  rect(B.plaza, 212, -148, 388, -14, 0.016); rect(B.plaza, 410, -148, 590, -14, 0.016);
  for (const [x, z] of [[640, 40], [-720, -40], [1300, 80]]) rect(B.apron, x - 22, z - 20, x + 22, z + 20, 0.017);
  // pond rim (mud bank)
  { const P = []; for (let k = 0; k < 40; k++) { const a = k / 40 * 6.283; P.push([POND.x + Math.cos(a) * (POND.rx + 5), POND.z + Math.sin(a) * (POND.rz + 5)]); } }
  const meshes = [];
  for (const k in B) {
    const g = B[k].build(); if (!g) continue;
    const m = new THREE.Mesh(g, GM[k === 'marks' ? 'marks' : k]); m.receiveShadow = true; m.castShadow = k === 'kerb'; m.name = 'road_' + k;
    if (k === 'kerb') { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i)); }
    root.add(m); meshes.push(m);
  }
  return root;
}
