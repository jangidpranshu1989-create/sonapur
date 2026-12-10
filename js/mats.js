// Photoreal PBR material library for the city (ambientCG CC0 textures)
import * as THREE from 'three';

const TL = new THREE.TextureLoader();
const cache = {};
// 2K CC0 ground/wall sets (ambientCG) live in assets/tex/hd; used on high/ultra
const HDSET = new Set(['side_c', 'side_n', 'side_r', 'grass_c', 'grass_n', 'dirt_c', 'dirt_n', 'conc_c', 'conc_n', 'conc_r', 'brick_c', 'brick_n', 'plast_c', 'plast_n']);
let HD = false;
export function tex(name, srgb = true, rep = true) {
  const k = name + srgb; if (cache[k]) return cache[k];
  const t = TL.load('assets/tex/' + (HD && HDSET.has(name) ? 'hd/' : '') + name + '.jpg');
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return (cache[k] = t);
}
export const M = {};
export const FAC = { // tile size in metres (u, v)
  f_glass: [26, 32], f_office: [30, 28], f_brick: [20, 19], f_modern: [22, 21], f_block: [24, 24],
  res0: [12, 12], res1: [12, 12], shop: [12, 6],
};
// break up texture tiling with a large-scale variation
function antiTile(m, scale = 0.043, amt = 0.35) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh) => {
    prev && prev(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  vec4 macro = texture2D( map, vMapUv * ${scale.toFixed(4)} + vec2(0.37, 0.71) );
  float mv = dot(macro.rgb, vec3(0.333));
  sampledDiffuseColor.rgb *= mix(1.0, 0.6 + mv * 0.9, ${amt.toFixed(3)});
  diffuseColor *= sampledDiffuseColor;
#endif`);
  };
  m.customProgramCacheKey = () => 'at' + scale + amt;
}
export function buildMaterials(maxAniso = 8, hd = false) {
  HD = hd;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  // v7: 2K CC0 asphalt (ambientCG Asphalt031) with real roughness map -> polished tyre tracks catch the sun
  M.road = std({ map: tex('road2_c'), normalMap: tex('road2_n', false), normalScale: new THREE.Vector2(0.8, 0.8), roughnessMap: tex('road2_r', false), roughness: 1.0, color: '#b0aea8' });
  antiTile(M.road, 0.031, 0.5);
  M.pave = std({ map: tex('side_c'), normalMap: tex('side_n', false), roughnessMap: tex('side_r', false), roughness: 1, vertexColors: true, envMapIntensity: 0.5 });
  // grid tiles: no anti-tiling
  M.grass = std({ map: tex('grass_c'), normalMap: tex('grass_n', false), roughness: 0.95, vertexColors: true, color: '#e2e6cc' });
  antiTile(M.grass, 0.035, 0.6);
  M.dirt = std({ map: tex('dirt_c'), normalMap: tex('dirt_n', false), roughness: 0.95, vertexColors: true });
  antiTile(M.dirt, 0.04, 0.5);
  M.dock = std({ map: tex('dock_c'), normalMap: tex('dock_n', false), roughness: 0.9, vertexColors: true });
  antiTile(M.dock, 0.04, 0.5);
  M.paint = std({ map: tex('conc_c'), normalMap: tex('conc_n', false), normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.82, vertexColors: true });
  M.roof = std({ map: tex('dock_c'), roughness: 0.95, vertexColors: true });
  antiTile(M.roof, 0.11, 0.6);
  M.brick = std({ map: tex('brick_c'), normalMap: tex('brick_n', false), roughness: 0.88, vertexColors: true });
  M.plaster = std({ map: tex('plast_c'), normalMap: tex('plast_n', false), normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.9, vertexColors: true });
  M.metal = std({ color: '#7a7d82', metalness: 0.75, roughness: 0.42 });
  M.marks = std({ vertexColors: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, map: tex('conc_c') });
  for (const k of ['f_glass', 'f_office', 'f_brick', 'f_modern', 'f_block']) {
    M[k] = std({
      map: tex(k + '_c'), normalMap: tex(k + '_n', false), roughnessMap: tex(k + '_r', false), roughness: 1,
      metalness: k === 'f_glass' ? 0.55 : k === 'f_office' ? 0.3 : 0.12,
      emissiveMap: tex(k + '_e'), emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0, vertexColors: true,
    });
  }
  for (const k of ['res0', 'res1', 'shop']) {
    M[k] = std({ map: tex(k + '_c'), emissiveMap: tex(k + '_e'), emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0, roughness: 0.86, vertexColors: true });
  }
  M.shop.emissiveIntensity = 0.15;
  M.bark = std({ map: tex('bark_c'), normalMap: tex('bark_n', false), roughness: 0.95, color: '#b8a898' });
  M.leaf = std({ map: leafTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, color: '#ffffff' });
  M.leafFill = std({ color: '#26401c', roughness: 0.95 });
  M.frond = std({ map: frondTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7 });
  M.lamp = new THREE.MeshStandardMaterial({ color: '#333', emissive: new THREE.Color('#fff2c4'), emissiveIntensity: 0.2 });
  M.wire = new THREE.LineBasicMaterial({ color: '#141414', transparent: true, opacity: 0.85 });
  for (const k in M) { const m = M[k]; for (const t of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (m[t]) m[t].anisotropy = maxAniso; }
  return M;
}
export function setNight(n) {
  for (const k of ['f_glass', 'f_office', 'f_brick', 'f_modern', 'f_block', 'res0', 'res1']) if (M[k]) M[k].emissiveIntensity = n * 0.75;
  if (M.shop) M.shop.emissiveIntensity = 0.12 + n * 0.8;
  if (M.lamp) M.lamp.emissiveIntensity = 0.2 + n * 3.0;
}

// --------------------------------------------------- UV helpers
// world-space box projection (tile metres)
export function worldUV(g, T = 3, ox = 0, oz = 0) {
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal; const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i) + ox, y = p.getY(i), z = p.getZ(i) + oz;
    let u, v;
    if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u / T; uv[i * 2 + 1] = v / T;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
// 4 side walls of a box with facade UVs; returns indexed geometry
export function walls(x, z, w, d, h, y0, tw, th, uoff = 0, voff = 0) {
  const P = [], N = [], U = [], I = [];
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  const sides = [ // [ax,az,bx,bz,nx,nz]
    [x0, z1, x1, z1, 0, 1], [x1, z1, x1, z0, 1, 0], [x1, z0, x0, z0, 0, -1], [x0, z0, x0, z1, -1, 0]];
  let base = 0, along = uoff;
  for (const [ax, az, bx, bz, nx, nz] of sides) {
    const L = Math.hypot(bx - ax, bz - az);
    // snap so windows aren't cut at the corners
    const u0 = along / tw, u1 = (along + L) / tw;
    P.push(ax, y0, az, bx, y0, bz, bx, y0 + h, bz, ax, y0 + h, az);
    for (let k = 0; k < 4; k++) N.push(nx, 0, nz);
    U.push(u0, voff / th, u1, voff / th, u1, (voff + h) / th, u0, (voff + h) / th);
    I.push(base, base + 1, base + 2, base, base + 2, base + 3); base += 4; along += L;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I); return g;
}

// --------------------------------------------------- procedural foliage textures
function leafTex() {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d');
  c.clearRect(0, 0, S, S);
  let seed = 9; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // clusters of leaves, denser in the middle
  for (let i = 0; i < 1400; i++) {
    const a = r() * Math.PI * 2, d = Math.pow(r(), 0.7) * S * 0.47;
    const x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d;
    const L = 10 + r() * 16, W = L * (0.35 + r() * 0.2), rot = r() * Math.PI * 2;
    const g = 70 + r() * 90, rr = 30 + r() * 50, b = 20 + r() * 30;
    const shade = 0.55 + 0.45 * (1 - d / (S * 0.5));
    c.fillStyle = `rgb(${rr * shade | 0},${g * shade | 0},${b * shade | 0})`;
    c.save(); c.translate(x, y); c.rotate(rot); c.beginPath(); c.ellipse(0, 0, L / 2, W / 2, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = `rgba(20,40,10,.35)`; c.lineWidth = 1; c.beginPath(); c.moveTo(-L / 2, 0); c.lineTo(L / 2, 0); c.stroke(); c.restore();
  }
  // small twigs
  c.strokeStyle = 'rgba(60,40,25,.8)'; c.lineWidth = 2;
  for (let i = 0; i < 18; i++) { const a = r() * Math.PI * 2; c.beginPath(); c.moveTo(S / 2, S / 2); c.lineTo(S / 2 + Math.cos(a) * S * 0.3, S / 2 + Math.sin(a) * S * 0.3); c.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function frondTex() {
  const W = 128, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  c.clearRect(0, 0, W, H);
  c.strokeStyle = '#6b5a2a'; c.lineWidth = 5; c.beginPath(); c.moveTo(W / 2, 0); c.lineTo(W / 2, H); c.stroke();
  for (let y = 10; y < H - 6; y += 7) {
    const len = (W / 2 - 4) * Math.sin(Math.PI * (y / H) * 0.95 + 0.1);
    for (const s of [-1, 1]) {
      const g = 90 + Math.random() * 60;
      c.strokeStyle = `rgb(${40 + Math.random() * 30 | 0},${g | 0},${30 + Math.random() * 20 | 0})`; c.lineWidth = 4;
      c.beginPath(); c.moveTo(W / 2, y); c.quadraticCurveTo(W / 2 + s * len * 0.6, y + 6, W / 2 + s * len, y + 22); c.stroke();
    }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// crown made of crossed leaf cards with outward normals (soft foliage shading)
export function crownGeo(rad = 2.6, cy = 4.8, cards = 16, seed = 1) {
  let s = seed * 9301 + 49297; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const geos = [];
  for (let i = 0; i < cards; i++) {
    const sz = rad * (1.1 + r() * 0.6);
    const g = new THREE.PlaneGeometry(sz, sz);
    g.rotateX((r() - 0.5) * Math.PI); g.rotateY(r() * Math.PI * 2); g.rotateZ((r() - 0.5) * 1.2);
    const a = r() * Math.PI * 2, e = (r() - 0.3) * 1.2, d = rad * 0.55 * Math.sqrt(r());
    g.translate(Math.cos(a) * d, cy + Math.sin(e) * rad * 0.45, Math.sin(a) * d);
    geos.push(g);
  }
  const merged = mergeSimple(geos);
  const p = merged.attributes.position, n = merged.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3(p.getX(i), (p.getY(i) - cy) * 1.3, p.getZ(i)).normalize();
    n.setXYZ(i, v.x, v.y * 0.8 + 0.3, v.z);
  }
  return merged;
}
export function mergeSimple(geos) {
  let n = 0, ni = 0; for (const g of geos) { n += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const P = new Float32Array(n * 3), NN = new Float32Array(n * 3), U = new Float32Array(n * 2), I = new Uint32Array(ni);
  let o = 0, oi = 0;
  for (const g of geos) {
    const c = g.attributes.position.count;
    P.set(g.attributes.position.array, o * 3); NN.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) U.set(g.attributes.uv.array, o * 2);
    if (g.index) { for (let k = 0; k < g.index.count; k++) I[oi + k] = g.index.array[k] + o; oi += g.index.count; }
    else { for (let k = 0; k < c; k++) I[oi + k] = o + k; oi += c; }
    o += c;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(P, 3)); m.setAttribute('normal', new THREE.BufferAttribute(NN, 3)); m.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  m.setIndex(new THREE.BufferAttribute(I, 1)); return m;
}
// palm crown: drooping fronds
export function palmCrownGeo() {
  const geos = [];
  for (let k = 0; k < 9; k++) {
    const g = new THREE.PlaneGeometry(1.1, 4.6, 1, 8);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + 2.3) / 4.6; p.setZ(i, -t * t * 1.9); p.setX(i, p.getX(i) * (1 - t * 0.3)); }
    g.computeVertexNormals();
    g.translate(0, 2.3, 0).rotateX(-1.25 + (k % 3) * 0.18).rotateY(k / 9 * Math.PI * 2 + (k % 2) * 0.3).translate(0.5, 7.0, 0);
    geos.push(g);
  }
  return mergeSimple(geos);
}
