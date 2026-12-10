// Ready-made CC0 environment models (Mint + Poly Haven) with a 3-level LOD chain and GPU instancing.
// LOD0 = full ~19k-tri photoreal model with 1-2K PBR textures, LOD1 = ~5k (meshopt), LOD2 = ~1.1k (Blender decimate).
// Every placement picks its level by camera distance each ~0.25 s — the Unity LODGroup trick IBD3D uses.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G } from '../state.js';
import { CAT } from './layout.js';

const draco = new DRACOLoader(); draco.setDecoderPath('js/lib/draco/'); draco.setDecoderConfig({ type: 'wasm' });
const loader = new GLTFLoader(); loader.setDRACOLoader(draco); loader.setMeshoptDecoder(MeshoptDecoder);
const BASE = 'assets/env/';
export const MODELS = {}; // file -> { lv: [[{geo, mat}], ...], k (scale per metre), bb }
export let BOUNDS_JSON = null;

export async function loadBounds() { if (!BOUNDS_JSON) BOUNDS_JSON = await fetch(BASE + 'bounds.json').then(r => r.json()); return BOUNDS_JSON; }

function partsOf(root) {
  root.updateMatrixWorld(true); const byMat = new Map();
  root.traverse(o => {
    if (!o.isMesh) return; const g = o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    // meshopt/quantized LODs store int16 normalized attributes; transforming them in place clamps to [-1,1] -> dequantize first
    for (const k of Object.keys(g.attributes)) { const a = g.attributes[k]; if (!(a.array instanceof Float32Array) || a.isInterleavedBufferAttribute) { const n = a.count, sz = a.itemSize, f = new Float32Array(n * sz); for (let i = 0; i < n; i++) { f[i * sz] = a.getX(i); if (sz > 1) f[i * sz + 1] = a.getY(i); if (sz > 2) f[i * sz + 2] = a.getZ(i); if (sz > 3) f[i * sz + 3] = a.getW(i); } g.setAttribute(k, new THREE.BufferAttribute(f, sz)); } }
    g.applyMatrix4(o.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    const m = Array.isArray(o.material) ? o.material[0] : o.material; let l = byMat.get(m); if (!l) byMat.set(m, l = []); l.push(g);
  });
  const out = [];
  for (const [m, gs] of byMat) { let g = gs.length > 1 ? mergeGeometries(gs.map(x => x.index ? x : x), false) : gs[0]; if (!g) g = gs[0]; out.push({ geo: g, mat: m }); }
  return out;
}
const loadGLB = (url) => new Promise((res) => loader.load(url, (gl) => res(gl.scene), undefined, (e) => { console.warn('glb', url, e); res(null); }));

function tuneMat(m, file) {
  if (!m) return m;
  const ani = Math.min(G.renderer ? G.renderer.capabilities.getMaxAnisotropy() : 4, G.q.aniso || 4);
  for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m[k]) { m[k].anisotropy = ani; }
  if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
  m.envMapIntensity = file.startsWith('ph_') ? 0.9 : 0.75;
  if (/tree|palm|plant|shrub|grass/.test(file)) { m.alphaTest = Math.max(m.alphaTest || 0, 0.4); m.transparent = false; m.side = THREE.DoubleSide; m.envMapIntensity = 0.45; }
  if (/neem|mango|banyan/.test(file) && m.color) m.color.setRGB(0.74, 0.8, 0.66); // tame the saturated toon green toward real foliage
  return m;
}

// load all models referenced by CAT (each file once). levels: tier-dependent
export async function loadModels(progress = () => { }) {
  const bb = await loadBounds();
  const files = [...new Set(Object.values(CAT).map(c => c.f))];
  const lite = G.q.tier === 'lite';
  let done = 0;
  const one = async (f) => {
    const [hi, lo, lo2] = await Promise.all([lite ? null : loadGLB(BASE + f + '.glb'), loadGLB(BASE + 'lod/' + f + '.glb'), loadGLB(BASE + 'lod2/' + f + '.glb')]);
    // lite tier uses LOD1 geometry + LOD0 textures are skipped entirely -> load hi only for its material
    const hiRoot = hi || (await loadGLB(BASE + f + '.glb'));
    const P0 = hiRoot ? partsOf(hiRoot) : [];
    const mats = P0.map(p => tuneMat(p.mat, f));
    const fol = /tree|palm|plant|shrub|grass|bush|fern/.test(f);
    const card = /ph_shrub|ph_grass/.test(f); // photoscan alpha cards collapse when simplified
    const P1 = (lo && !card) ? partsOf(lo) : P0, P2 = (lo2 && !fol) ? partsOf(lo2) : P1; // decimated foliage turns into boxes -> keep LOD1 cards
    const byName = new Map(P0.map((p, i) => [p.mat && p.mat.name, mats[i]]));
    const remat = (P) => P.map((p, i) => ({ geo: p.geo, mat: (p.mat && byName.get(p.mat.name)) || mats[Math.min(i, mats.length - 1)] || p.mat }));
    const b = bb[f]; const box = b ? new THREE.Box3(new THREE.Vector3(...b.min), new THREE.Vector3(...b.max)) : new THREE.Box3().setFromObject(hiRoot);
    const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, h = box.max.y - box.min.y;
    const T = new THREE.Matrix4().makeTranslation(-cx, -box.min.y, -cz);
    // quantized LOD files can lose their dequantization node transform -> fit each LOD's bbox onto LOD0's bbox
    const ubox = (P) => { const u = new THREE.Box3(); for (const p of P) { p.geo.computeBoundingBox(); u.union(p.geo.boundingBox); } return u; };
    const B0 = ubox(P0);
    const fit = (P) => { if (P === P0) return P; const B = ubox(P); const s0 = new THREE.Vector3(), s1 = new THREE.Vector3(); B0.getSize(s0); B.getSize(s1);
      if (Math.abs(s1.y - s0.y) / s0.y < 0.03 && Math.abs(B.min.y - B0.min.y) < 0.05 * s0.y) return P;
      const k = new THREE.Vector3(s0.x / (s1.x || 1), s0.y / (s1.y || 1), s0.z / (s1.z || 1));
      const F = new THREE.Matrix4().makeTranslation(B0.min.x, B0.min.y, B0.min.z).multiply(new THREE.Matrix4().makeScale(k.x, k.y, k.z)).multiply(new THREE.Matrix4().makeTranslation(-B.min.x, -B.min.y, -B.min.z));
      return P.map(p => { const g = p.geo.clone(); g.applyMatrix4(F); g.computeVertexNormals(); return { geo: g, mat: p.mat }; }); };
    const F1 = fit(P1), F2 = P2 === P1 ? F1 : fit(P2);
    const lv = [lite ? remat(F1) : remat(P0), remat(F1), remat(F2)];
    for (const L of lv) for (const p of L) { p.geo = p.geo.clone(); p.geo.applyMatrix4(T); p.geo.computeBoundingSphere(); }
    MODELS[f] = { lv, h, w: box.max.x - box.min.x, d: box.max.z - box.min.z };
    progress(++done / files.length, f);
  };
  // limited concurrency keeps mobile memory spikes down
  const q = files.slice(); const workers = Array.from({ length: 6 }, async () => { while (q.length) await one(q.shift()); });
  await Promise.all(workers);
  return MODELS;
}

// ------------------------------------------------------------------ instancing
const DIST = { // [lod0, lod1, lod2/cull] metres at 'high'; scaled by tier
  b: [120, 320, 1e9], t: [55, 170, 800], p: [38, 110, 300], d: [26, 60, 100], w: [45, 140, 450],
};
const TIER_K = { lite: 0.3, low: 0.45, medium: 0.65, high: 1, ultra: 1.4 };
export class Instancer {
  constructor(scene, place) {
    this.root = new THREE.Group(); this.root.name = 'sonapur-world'; scene.add(this.root);
    this.items = []; this.groups = new Map(); this.t = 0;
    const byKey = new Map();
    for (const p of place) { const c = CAT[p.m]; const M = MODELS[c.f]; if (!M) continue; let l = byKey.get(p.m); if (!l) byKey.set(p.m, l = []); l.push(p); }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    for (const [key, list] of byKey) {
      const c = CAT[key], M = MODELS[c.f]; const k = c.h / M.h;
      const mats = new Float32Array(list.length * 16); const xs = new Float32Array(list.length), zs = new Float32Array(list.length), rs = new Float32Array(list.length);
      list.forEach((p, i) => { const sc = k * (p.s || 1); pos.set(p.x, p.y || 0, p.z); q.setFromAxisAngle(Y, p.ry || 0); s.set(sc, sc, sc); m4.compose(pos, q, s); m4.toArray(mats, i * 16); xs[i] = p.x; zs[i] = p.z; rs[i] = Math.max(M.w, M.d, M.h) * sc * 0.6; });
      const meshes = M.lv.map((L, li) => L.map(part => {
        const im = new THREE.InstancedMesh(part.geo, part.mat, list.length); im.count = 0; im.frustumCulled = false;
        im.castShadow = li < 2 && c.k !== 'd'; im.receiveShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(im); return im;
      }));
      this.groups.set(key, { c, mats, xs, zs, rs, meshes, n: list.length });
    }
    this.frustum = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sph = new THREE.Sphere();
  }
  update(dt, cam, force = false) {
    this.t -= dt; if (this.t > 0 && !force) return; this.t = 0.2;
    cam.updateMatrixWorld(); this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pm);
    const cx = cam.position.x, cz = cam.position.z, tk = TIER_K[G.q.tier] || 1, far = G.q.fogFar * 1.08;
    let tris = 0;
    for (const g of this.groups.values()) {
      const D = DIST[g.c.k] || DIST.p; const d0 = D[0] * tk, d1 = D[1] * tk, d2 = Math.min(far, D[2] * Math.max(tk, 0.6));
      const cnt = [0, 0, 0];
      for (let i = 0; i < g.n; i++) {
        const dx = g.xs[i] - cx, dz = g.zs[i] - cz, d = Math.sqrt(dx * dx + dz * dz) - g.rs[i];
        if (d > d2) continue;
        this.sph.center.set(g.xs[i], g.rs[i] * 0.8, g.zs[i]); this.sph.radius = g.rs[i] * 1.4 + 2; if (!this.frustum.intersectsSphere(this.sph) && d > 12) continue;
        const L = d < d0 ? 0 : d < d1 ? 1 : 2; const ms = g.meshes[L];
        for (const im of ms) { const a = im.instanceMatrix.array; const o = cnt[L] * 16; for (let k = 0; k < 16; k++) a[o + k] = g.mats[i * 16 + k]; }
        cnt[L]++;
      }
      g.meshes.forEach((ms, L) => { for (const im of ms) { im.count = cnt[L]; if (cnt[L]) { im.instanceMatrix.needsUpdate = true; tris += cnt[L] * (im.geometry.index ? im.geometry.index.count : im.geometry.attributes.position.count) / 3; } } });
    }
    this.tris = tris;
  }
}
