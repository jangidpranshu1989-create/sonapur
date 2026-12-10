// Lightweight geometry accumulator: thousands of buildings/roads/props are appended as raw
// vertex data and turned into one BufferGeometry per material per tile (few draw calls).
import * as THREE from 'three';

export class GB {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.I = []; this.n = 0; this.cr = 1; this.cg = 1; this.cb = 1; }
  col(hex) { if (typeof hex === 'string') { const c = _c.set(hex); this.cr = c.r; this.cg = c.g; this.cb = c.b; } else { this.cr = hex[0]; this.cg = hex[1]; this.cb = hex[2]; } return this; }
  v(x, y, z, nx, ny, nz, u, w) { this.P.push(x, y, z); this.N.push(nx, ny, nz); this.U.push(u, w); this.C.push(this.cr, this.cg, this.cb); return this.n++; }
  tri(a, b, c) { this.I.push(a, b, c); }
  quad(a, b, c, d) { this.I.push(a, b, c, a, c, d); }
  // vertical wall from (ax,az)→(bx,bz), y0..y1, outward normal given; u along, v = y / th
  wall(ax, az, bx, bz, y0, y1, nx, nz, u0, u1, v0, v1, flip) {
    const a = this.v(ax, y0, az, nx, 0, nz, u0, v0), b = this.v(bx, y0, bz, nx, 0, nz, u1, v0), c = this.v(bx, y1, bz, nx, 0, nz, u1, v1), d = this.v(ax, y1, az, nx, 0, nz, u0, v1);
    if (flip) this.I.push(a, c, b, a, d, c); else this.I.push(a, b, c, a, c, d);
  }
  // flat horizontal quad (4 corners xz) facing up, world UV / T
  flat(pts, y, T = 4) {
    const b = this.n; for (const [x, z] of pts) this.v(x, y, z, 0, 1, 0, x / T, z / T);
    // ensure upward winding
    const [p, q, r] = pts; const cy = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]);
    if (cy > 0) { for (let k = 1; k < pts.length - 1; k++) this.I.push(b, b + k, b + k + 1); } else { for (let k = 1; k < pts.length - 1; k++) this.I.push(b, b + k + 1, b + k); }
  }
  // oriented box: centre (x,y,z) with y = bottom, size w (local x) h d (local z), rotation ry
  box(x, y, z, w, h, d, ry = 0, T = 0) {
    const c = Math.cos(ry), s = Math.sin(ry), hw = w / 2, hd = d / 2;
    const P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    const cs = [P(-hw, -hd), P(hw, -hd), P(hw, hd), P(-hw, hd)];
    for (let k = 0; k < 4; k++) {
      const [ax, az] = cs[k], [bx, bz] = cs[(k + 1) % 4]; const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
      let nx = dz / L, nz = -dx / L;
      if (nx * ((ax + bx) / 2 - x) + nz * ((az + bz) / 2 - z) < 0) { nx = -nx; nz = -nz; }
      const u1 = T ? L / T : 1, v1 = T ? h / T : 1;
      this.wall(ax, az, bx, bz, y, y + h, nx, nz, 0, u1, 0, v1, (nx * -dz + nz * dx) < 0);
    }
    this.flat(cs, y + h, T || 4);
    return this;
  }
  // cylinder / cone (open bottom) at (x,y,z)
  cyl(x, y, z, rt, rb, h, seg = 8, cap = true) {
    const b = this.n;
    for (let k = 0; k <= seg; k++) {
      const a = k / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); const sl = (rb - rt) / h;
      const nl = Math.hypot(1, sl); const nx = ca / nl, ny = sl / nl, nz = sa / nl;
      this.v(x + ca * rb, y, z + sa * rb, nx, ny, nz, k / seg, 0); this.v(x + ca * rt, y + h, z + sa * rt, nx, ny, nz, k / seg, 1);
    }
    for (let k = 0; k < seg; k++) { const i = b + k * 2; this.I.push(i, i + 1, i + 3, i, i + 3, i + 2); }
    if (cap && rt > 0.001) { const c0 = this.v(x, y + h, z, 0, 1, 0, 0.5, 0.5); const r0 = this.n; for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2; this.v(x + Math.cos(a) * rt, y + h, z + Math.sin(a) * rt, 0, 1, 0, 0, 0); } for (let k = 0; k < seg; k++) this.I.push(c0, r0 + k + 1, r0 + k); }
    return this;
  }
  // hemisphere / onion dome
  dome(x, y, z, r, hgt = r, seg = 12, rings = 6, onion = 0) {
    const b = this.n;
    for (let j = 0; j <= rings; j++) {
      const t = j / rings, phi = t * Math.PI / 2; let rr = Math.cos(phi) * r * (1 + onion * Math.sin(t * Math.PI) * 0.35 * (1 - t)); const yy = Math.sin(phi) * hgt;
      if (onion && j === rings) rr = 0;
      for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2; const nx = Math.cos(a) * Math.cos(phi), nz = Math.sin(a) * Math.cos(phi), ny = Math.sin(phi); this.v(x + Math.cos(a) * rr, y + yy, z + Math.sin(a) * rr, nx, ny, nz, k / seg, t); }
    }
    for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) { const i = b + j * (seg + 1) + k, i2 = i + seg + 1; this.I.push(i, i2, i2 + 1, i, i2 + 1, i + 1); }
    return this;
  }
  get empty() { return this.n === 0; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
const _c = new THREE.Color();

// polygon helpers -----------------------------------------------------------
export function area2(xs, zs) { let a = 0; const n = xs.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += xs[i] * zs[j] - xs[j] * zs[i]; } return a; }
export function pointInPoly(x, z, xs, zs) {
  let c = false; for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) { if ((zs[i] > z) !== (zs[j] > z) && x < (xs[j] - xs[i]) * (z - zs[i]) / (zs[j] - zs[i]) + xs[i]) c = !c; } return c;
}
export function triangulate(xs, zs) {
  const pts = []; for (let i = 0; i < xs.length; i++) pts.push(new THREE.Vector2(xs[i], zs[i]));
  try { return THREE.ShapeUtils.triangulateShape(pts, []); } catch (e) { return []; }
}
// hash → [0,1)
export function hash(x, z, k = 0) { let h = Math.imul((x * 73856093) ^ (z * 19349663) ^ (k * 83492791), 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; }
export function srng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
