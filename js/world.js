// Shared world layout constants for the extended map (no imports: safe for any module).
// Sonapur (island-city grid) sits at x -940..1000. East of it lies the mainland: NH-48 expressway,
// Ring Road, Kesar Nagar (IT city), Rajgarh (old Rajasthani city), cantonment, jail.
export const REGION = { x0: 1000, x1: 3900, z0: -1000, z1: 2400 };
export const EXP = { z: 60, x0: 900, x1: 3000, hw: 12 };           // 4-lane divided expressway
export const RING = { x: 1830, z0: -780, z1: 1500, hw: 9 };         // ring road (N-S)
export const BYP = { x: 2850, z0: -270, z1: 390, hw: 8 };           // Rajgarh bypass (N-S)
export const RJ = { x0: 3000, z0: -270, n: 7, step: 110, hw: 8 };   // Rajgarh grid
export const KN = { x0: 1500, z0: 1500, n: 7, step: 110, hw: 9 };   // Kesar Nagar grid
export const SVC = 18, SVC_HW = 4.5;                                // service roads beside flyovers
// Elevated decks along x: flat between a0..a1, ramps down to ground at e0 / e1.
export const DECKS = [
  { id: 'skyway', z: -60, hw: 8.5, h: 10, a0: -780, a1: 780, e0: -900, e1: 900, name: 'Sonapur Skyway' },
  { id: 'ring', z: EXP.z, hw: EXP.hw, h: 9, a0: 1720, a1: 1940, e0: 1600, e1: 2060, cross: RING.x, name: 'Ring Road Flyover' },
  { id: 'rajgarh', z: EXP.z, hw: EXP.hw, h: 9, a0: 2790, a1: 2905, e0: 2700, e1: 2990, cross: BYP.x, name: 'Rajgarh Gate Flyover' },
];
export function deckY(d, x) {
  if (x < d.e0 || x > d.e1) return -1;
  if (x >= d.a0 && x <= d.a1) return d.h;
  return x < d.a0 ? d.h * (x - d.e0) / (d.a0 - d.e0) : d.h * (d.e1 - x) / (d.e1 - d.a1);
}
export function deckAt(x, z, curY) {
  for (const d of DECKS) {
    if (Math.abs(z - d.z) < d.hw + 0.4) { const y = deckY(d, x); if (y > 0 && curY > y - 2.6) return y; }
  }
  return -1;
}
export const rjX = (i) => RJ.x0 + i * RJ.step, rjZ = (j) => RJ.z0 + j * RJ.step;
export const knX = (i) => KN.x0 + i * KN.step, knZ = (j) => KN.z0 + j * KN.step;
// city block (sidewalk rect) at a point in Rajgarh / Kesar Nagar
export function regionBlock(x, z) {
  for (const [C, X, Zf, city] of [[RJ, rjX, rjZ, 'rajgarh'], [KN, knX, knZ, 'kesar']]) {
    const bi = Math.floor((x - C.x0) / C.step), bj = Math.floor((z - C.z0) / C.step);
    if (bi < 0 || bj < 0 || bi >= C.n - 1 || bj >= C.n - 1) continue;
    const r = { x0: X(bi) + C.hw, x1: X(bi + 1) - C.hw, z0: Zf(bj) + C.hw, z1: Zf(bj + 1) - C.hw, city, bi, bj };
    if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return r;
    return { ...r, road: true };
  }
  return null;
}
export const REGION_AREAS = [
  { id: 'rajgarh', name: 'Rajgarh', x0: 2980, x1: 3700, z0: -700, z1: 410 },
  { id: 'kesar', name: 'Kesar Nagar', x0: 1480, x1: 2180, z0: 1480, z1: 2180 },
  { id: 'cantt', name: 'Sonapur Cantonment', x0: 1640, x1: 2040, z0: -1000, z1: -640 },
  { id: 'jail', name: 'Central Jail', x0: 1900, x1: 2080, z0: 560, z1: 760 },
  { id: 'nh48', name: 'NH-48 Expressway', x0: 1000, x1: 2980, z0: 20, z1: 100 },
  { id: 'ring', name: 'Ring Road', x0: 1800, x1: 1860, z0: -780, z1: 1480 },
];
export function regionArea(x, z) {
  for (const a of REGION_AREAS) if (x >= a.x0 && x <= a.x1 && z >= a.z0 && z <= a.z1) return a;
  return x > 1000 ? { id: 'countryside', name: 'Gaon — Khet' } : null;
}

export const JAIL_GATE = { x: 1893, z: 660 };
export const CANT_GATE = { x: 1830, z: -792 };
