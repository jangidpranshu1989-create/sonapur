// Static world collision: spatial hash of boxes, circles and building footprint polygons.
// Colliders can be grouped per streamed tile and removed when the tile unloads.
const CELL = 40;
const grid = new Map();
const key = (cx, cz) => cx * 100003 + cz;
let stamp = 1;
export const colliders = { count: 0 };
let curGroup = null;
export function beginGroup() { curGroup = []; return curGroup; }
export function endGroup() { const g = curGroup; curGroup = null; return g; }
function insert(b, x0, x1, z0, z1) {
  b.cells = [];
  for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++)
    for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
      const k = key(cx, cz); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(b); b.cells.push(k);
    }
  colliders.count++; if (curGroup) curGroup.push(b); return b;
}
export function addBox(x0, x1, z0, z1, h, y0 = -10) { return insert({ x0, x1, z0, z1, h, y0, s: 0 }, x0, x1, z0, z1); }
export function addCircle(x, z, r, h, y0 = -10) { return insert({ c: true, x, z, r, h, y0, s: 0 }, x - r, x + r, z - r, z + r); }
export function addPoly(xs, zs, h, y0 = -10) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < xs.length; i++) { if (xs[i] < x0) x0 = xs[i]; if (xs[i] > x1) x1 = xs[i]; if (zs[i] < z0) z0 = zs[i]; if (zs[i] > z1) z1 = zs[i]; }
  return insert({ p: true, xs, zs, x0, x1, z0, z1, h, y0, s: 0 }, x0, x1, z0, z1);
}
// oriented rectangle as polygon
export function addOBB(x, z, w, d, ry, h, y0 = -10) {
  const c = Math.cos(ry), s = Math.sin(ry), hw = w / 2, hd = d / 2; const xs = new Float32Array(4), zs = new Float32Array(4);
  [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].forEach(([lx, lz], i) => { xs[i] = x + lx * c + lz * s; zs[i] = z - lx * s + lz * c; });
  return addPoly(xs, zs, h, y0);
}
export function removeColliders(list) {
  if (!list) return;
  for (const b of list) { for (const k of b.cells) { const l = grid.get(k); if (!l) continue; const i = l.indexOf(b); if (i >= 0) { l[i] = l[l.length - 1]; l.pop(); } if (!l.length) grid.delete(k); } colliders.count--; }
  list.length = 0;
}
function inPoly(x, z, xs, zs) { let c = false; for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) { if ((zs[i] > z) !== (zs[j] > z) && x < (xs[j] - xs[i]) * (z - zs[i]) / (zs[j] - zs[i]) + xs[i]) c = !c; } return c; }
const near = { x: 0, z: 0, d2: 0 };
function nearestOnPoly(x, z, xs, zs) {
  let bd = 1e18, bx = 0, bz = 0;
  for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) {
    const ax = xs[j], az = zs[j], ex = xs[i] - ax, ez = zs[i] - az, l2 = ex * ex + ez * ez || 1e-9;
    let t = ((x - ax) * ex + (z - az) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = ax + ex * t, pz = az + ez * t, d2 = (x - px) ** 2 + (z - pz) ** 2; if (d2 < bd) { bd = d2; bx = px; bz = pz; }
  }
  near.x = bx; near.z = bz; near.d2 = bd; return near;
}
const hitOut = { nx: 0, nz: 0, depth: 0, hit: false };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export function collideWorld(pos, r, y, height = 1.7) {
  stamp++; hitOut.hit = false; hitOut.depth = 0;
  const cx0 = Math.floor((pos.x - r) / CELL), cx1 = Math.floor((pos.x + r) / CELL);
  const cz0 = Math.floor((pos.z - r) / CELL), cz1 = Math.floor((pos.z + r) / CELL);
  for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
    const list = grid.get(key(cx, cz)); if (!list) continue;
    for (let i = 0; i < list.length; i++) {
      const b = list[i]; if (b.s === stamp) continue; b.s = stamp;
      if (y > b.h - 0.3 || y + height < b.y0) continue;
      if (b.c) {
        const dx = pos.x - b.x, dz = pos.z - b.z, rr = r + b.r, d2 = dx * dx + dz * dz;
        if (d2 < rr * rr) { const d = Math.sqrt(d2) || 1e-4, p = rr - d; pos.x += dx / d * p; pos.z += dz / d * p; hitOut.hit = true; hitOut.nx = dx / d; hitOut.nz = dz / d; hitOut.depth = Math.max(hitOut.depth, p); }
      } else if (b.p) {
        if (pos.x < b.x0 - r || pos.x > b.x1 + r || pos.z < b.z0 - r || pos.z > b.z1 + r) continue;
        const inside = inPoly(pos.x, pos.z, b.xs, b.zs); const n = nearestOnPoly(pos.x, pos.z, b.xs, b.zs);
        if (!inside && n.d2 >= r * r) continue;
        const d = Math.sqrt(n.d2) || 1e-4; let nx = (pos.x - n.x) / d, nz = (pos.z - n.z) / d;
        if (inside) { nx = -nx; nz = -nz; }
        const p = inside ? d + r : r - d; pos.x += nx * p; pos.z += nz * p;
        hitOut.hit = true; hitOut.nx = nx; hitOut.nz = nz; hitOut.depth = Math.max(hitOut.depth, p);
      } else {
        const nx = clamp(pos.x, b.x0, b.x1), nz = clamp(pos.z, b.z0, b.z1);
        let dx = pos.x - nx, dz = pos.z - nz; const d2 = dx * dx + dz * dz;
        if (d2 === 0) {
          const l = pos.x - b.x0, rr2 = b.x1 - pos.x, t = pos.z - b.z0, bt = b.z1 - pos.z; const m = Math.min(l, rr2, t, bt);
          if (m === l) { pos.x = b.x0 - r; hitOut.nx = -1; hitOut.nz = 0; } else if (m === rr2) { pos.x = b.x1 + r; hitOut.nx = 1; hitOut.nz = 0; }
          else if (m === t) { pos.z = b.z0 - r; hitOut.nx = 0; hitOut.nz = -1; } else { pos.z = b.z1 + r; hitOut.nx = 0; hitOut.nz = 1; }
          hitOut.hit = true; hitOut.depth = Math.max(hitOut.depth, m + r);
        } else if (d2 < r * r) {
          const d = Math.sqrt(d2), p = r - d; dx /= d; dz /= d; pos.x += dx * p; pos.z += dz * p;
          hitOut.hit = true; hitOut.nx = dx; hitOut.nz = dz; hitOut.depth = Math.max(hitOut.depth, p);
        }
      }
    }
  }
  return hitOut;
}
export function solidAt(x, y, z) {
  const list = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (!list) return false;
  for (let i = 0; i < list.length; i++) {
    const b = list[i]; if (y > b.h || y < b.y0) continue;
    if (b.c) { const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz < b.r * b.r) return true; }
    else if (b.p) { if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && inPoly(x, z, b.xs, b.zs)) return true; }
    else if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true;
  }
  return false;
}
// all colliders overlapping a rect (used for placing signs/props)
export function collidersIn(x0, x1, z0, z1) {
  const out = []; stamp++;
  for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
    const l = grid.get(key(cx, cz)); if (!l) continue; for (const b of l) { if (b.s === stamp) continue; b.s = stamp; out.push(b); }
  }
  return out;
}
