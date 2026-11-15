import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 3-step cel ramp — the core of the anime look
const ramp = new THREE.DataTexture(new Uint8Array([95, 95, 110, 255, 185, 180, 195, 255, 255, 255, 255, 255]), 3, 1);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.generateMipmaps = false;
ramp.needsUpdate = true;
export const RAMP = ramp;

const cache = new Map();
export function toon(color, extra = {}) {
  const key = color + '|' + JSON.stringify(extra);
  if (!cache.has(key)) { const { gradientMap, ...rest } = extra; cache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...rest })); }
  return cache.get(key);
}
export const VC = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0 });
export const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x1a1230, side: THREE.BackSide });
export const OUTLINE_FAR = new THREE.MeshBasicMaterial({ color: 0x2a2140, side: THREE.BackSide, fog: true });

const _c = new THREE.Vector3(), _s = new THREE.Vector3();
export function hullOf(geo, t = 0.03) {
  const g = geo.clone();
  if (g.attributes.color) g.deleteAttribute('color');
  g.computeBoundingBox();
  g.boundingBox.getCenter(_c); g.boundingBox.getSize(_s);
  const sx = (_s.x + 2 * t) / Math.max(_s.x, 1e-3), sy = (_s.y + 2 * t) / Math.max(_s.y, 1e-3), sz = (_s.z + 2 * t) / Math.max(_s.z, 1e-3);
  g.translate(-_c.x, -_c.y, -_c.z); g.scale(sx, sy, sz); g.translate(_c.x, _c.y, _c.z);
  return g;
}
const _col = new THREE.Color();
export function colorize(geo, hex) {
  _col.set(hex);
  const n = geo.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = _col.r; arr[i * 3 + 1] = _col.g; arr[i * 3 + 2] = _col.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
// normalize geometry to (position, normal, uv) indexed so they can be merged
export function norm(g) {
  if (!g.index) { const idx = []; for (let i = 0; i < g.attributes.position.count; i++) idx.push(i); g.setIndex(idx); }
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}
// parts: [{g, c, noHull, t}]  -> {body, hull}
export function mergeParts(parts, t = 0.03, withHull = true) {
  const body = mergeGeometries(parts.map(p => colorize(norm(p.g), p.c)));
  let hull = null;
  if (withHull) {
    const hs = parts.filter(p => !p.noHull).map(p => hullOf(p.g, p.t ?? t));
    if (hs.length) hull = mergeGeometries(hs);
  }
  return { body, hull };
}
export function meshPair(parts, t = 0.03, mat = VC) {
  const { body, hull } = mergeParts(parts, t, false);
  const grp = new THREE.Group();
  const m = new THREE.Mesh(body, mat); m.castShadow = true;
  grp.add(m);
  if (hull) { const o = new THREE.Mesh(hull, OUTLINE); grp.add(o); grp.userData.outline = o; }
  grp.userData.body = m;
  return grp;
}
// geometry shorthands
export const B = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
export const S = (r, x = 0, y = 0, z = 0, ws = 10, hs = 8) => new THREE.SphereGeometry(r, ws, hs).translate(x, y, z);
export const C = (rt, rb, h, x = 0, y = 0, z = 0, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg).translate(x, y, z);
export const CAP = (r, len, x = 0, y = 0, z = 0) => new THREE.CapsuleGeometry(r, len, 3, 8).translate(x, y, z);

// seeded RNG
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

export function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d'); draw(ctx, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
