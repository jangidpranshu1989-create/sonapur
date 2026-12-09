import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { rng, pick } from './toon.js';

// ------------------------------------------------------------------ looks
export const SKINS = ['#f1c9a5', '#e3b48c', '#d2a078', '#c08a62', '#a87452', '#8a5a3c'];
const HAIRS = ['#120d0b', '#1c130e', '#2a1b12', '#0c0a0a', '#3a2618'];
const SHIRTS = ['#9b2c2c', '#2c4f7c', '#d8c9a3', '#1f5f4a', '#e8e4da', '#5a5f6a', '#7a3b5a', '#c56a2c', '#2a2a30', '#6c8fa8', '#b8a07a', '#f2efe8'];
const PANTS = ['#1f2533', '#2a3550', '#3a3a3e', '#4a4032', '#20242a', '#5a5248', '#c8bca2'];
const SAREES = ['#9c1c3c', '#c4561a', '#4b2a6e', '#185a8c', '#3f7a2a', '#c99a1a', '#8c0f1a'];

export const LOOKS = {
  arjun: { g: 'm', skin: '#d6a47c', hair: 'Hair_SimpleParted', hc: '#120d0b', beard: true, top: 'jacket', tc: '#5a1a1a', inner: '#16161a', pants: '#1f2533', shoes: '#e8e6e2', long: true },
  maa: { g: 'f', skin: '#c99670', hair: 'Hair_Buns', hc: '#4a4440', top: 'saree', tc: '#7a1430', pants: '#7a1430', shoes: '#4a3020', bindi: true },
  riya: { g: 'f', skin: '#e0b08a', hair: 'Hair_Long', hc: '#120d0b', top: 'tee', tc: '#1f7a74', pants: '#2a3550', shoes: '#f0f0f0' },
  kabir: { g: 'm', skin: '#b98560', hair: 'Hair_Buzzed', hc: '#120d0b', beard: true, top: 'jacket', tc: '#2c3e5a', inner: '#e8e4da', pants: '#3a3a3e', shoes: '#1a1a1a', long: true },
  meera: { g: 'f', skin: '#e3b890', hair: 'Hair_Buns', hc: '#1c130e', top: 'jacket', tc: '#2b3550', inner: '#f2efe8', pants: '#20242a', shoes: '#3a2618', long: true },
  daggun: { g: 'm', skin: '#a8754e', hair: 'Hair_SimpleParted', hc: '#0c0a0a', beard: true, top: 'kurta', tc: '#efe9dc', inner: '#efe9dc', pants: '#efe9dc', shoes: '#1a1210', long: true, build: 1.1, chain: true },
  vikram: { g: 'm', skin: '#b98560', hair: 'Hair_Buzzed', hc: '#120d0b', beard: true, top: 'police', tc: '#b39a68', pants: '#a08a5c', shoes: '#1c1410' },
  goon: { g: 'm', skin: '#9c6a46', hair: 'Hair_Buzzed', hc: '#0c0a0a', beard: true, top: 'jacket', tc: '#1c1c20', inner: '#6a1a2a', pants: '#1a1c22', shoes: '#141414', long: true },
  cop: { g: 'm', skin: '#8f5f40', hair: 'Hair_Buzzed', hc: '#120d0b', beard: false, top: 'police', tc: '#7d6a3e', pants: '#5e4f2e', shoes: '#1c1410' },
  soldier: { g: 'm', skin: '#9c6b48', hair: 'Hair_Buzzed', hc: '#120d0b', beard: false, top: 'police', tc: '#4b5320', pants: '#3f4724', shoes: '#15120e' },
};
export function randomLook(seed) {
  const r = rng(seed);
  const female = r() < 0.42;
  const skin = pick(r, SKINS);
  if (female) {
    if (r() < 0.45) { const s = pick(r, SAREES); return { g: 'f', skin, hair: 'Hair_Buns', hc: pick(r, HAIRS), top: 'saree', tc: s, pants: s, shoes: '#4a3020', bindi: r() < 0.6 }; }
    const kur = r() < 0.5;
    return { g: 'f', skin, hair: pick(r, ['Hair_Long', 'Hair_Buns', 'Hair_Long']), hc: pick(r, HAIRS), top: kur ? 'kurta' : 'tee', tc: pick(r, kur ? SAREES : SHIRTS), pants: kur ? pick(r, ['#efe9dc', '#20242a', '#7a1430']) : pick(r, PANTS), shoes: pick(r, ['#1a1a1a', '#e8e6e2', '#4a3020']), long: kur, build: 0.95 + r() * 0.1, dupatta: kur && r() < 0.7 ? pick(r, SAREES) : null, bindi: kur && r() < 0.4 };
  }
  const t = r();
  return {
    g: 'm', skin, hair: pick(r, ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Buzzed', 'Hair_SimpleParted']), hc: pick(r, HAIRS), beard: r() < 0.55,
    top: t < 0.18 ? 'kurta' : t < 0.32 ? 'jacket' : t < 0.6 ? 'shirt' : 'tee', tc: pick(r, SHIRTS), inner: pick(r, SHIRTS), pants: pick(r, PANTS),
    shoes: pick(r, ['#1a1a1a', '#e8e6e2', '#4a3020', '#2a2a2a']), long: r() < 0.5, build: 0.93 + r() * 0.16,
    // Delhi street mix: Sikh pagdi, Gandhi/skull topi, gamchha, lungi, dhoti-kurta uncles
    hat: (() => { const h = r(); return h < 0.09 ? 'turban' : h < 0.14 ? 'topi' : h < 0.18 ? 'skullcap' : h < 0.21 ? 'cap' : null; })(),
    hatC: pick(r, ['#e8a020', '#1f3f8a', '#c8202a', '#f2f2ee', '#2a2a2a', '#d86a90', '#2f6a3a']),
    lungi: t < 0.18 && r() < 0.3, gamchha: r() < 0.08,
  };
}

// ------------------------------------------------------------------ assets
const A = { ready: false, base: {}, hair: {}, clips: {}, up: {}, lo: {} };
const UPPER = /^(spine_02|spine_03|neck_01|Head|clavicle_|upperarm_|lowerarm_|hand_|thumb_|index_|middle_|ring_|pinky_)/;
export async function loadHumanAssets(onProgress) {
  if (A.ready) return;
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  const files = ['male', 'female', 'anims', 'Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Long', 'Hair_Buns', 'Hair_Beard', 'Eyebrows_Regular', 'Eyebrows_Female'];
  let done = 0;
  const res = await Promise.all(files.map(f => L.loadAsync('assets/chr/' + f + '.glb').then(g => { onProgress?.(++done / files.length); return [f, g]; })));
  const tl = new THREE.TextureLoader();
  const hmap = tl.load('assets/chr/T_Hair_1_BaseColor.jpg'); hmap.colorSpace = THREE.SRGBColorSpace;
  const hnrm = tl.load('assets/chr/T_Hair_1_Normal.jpg');
  for (const [f, g] of res) {
    if (f === 'male' || f === 'female') A.base[f[0]] = g.scene;
    else if (f === 'anims') {
      for (const c of g.animations) {
        c.tracks = c.tracks.filter(t => !t.name.endsWith('.scale') && t.name !== 'root.position');
        A.clips[c.name] = c;
        A.up[c.name] = new THREE.AnimationClip(c.name + '_U', c.duration, c.tracks.filter(t => UPPER.test(t.name.split('.')[0])));
        A.lo[c.name] = new THREE.AnimationClip(c.name + '_L', c.duration, c.tracks.filter(t => !UPPER.test(t.name.split('.')[0])));
      }
    } else {
      let sk = null; g.scene.traverse(o => { if (o.isSkinnedMesh) sk = o; });
      A.hair[f] = sk;
    }
  }
  A.hairTex = hmap; A.hairNrm = hnrm;
  A.ready = true;
}
export const humanAssetsReady = () => A.ready;

// ------------------------------------------------------------------ clothing shader
const CLOTH_GLSL = `
uniform vec3 uSkin, uTop, uInner, uPants, uShoes; uniform float uType, uLong, uFem, uBindi;
void clothMask(vec3 p, out float legs, out float topM, out float shoes, out float open) {
  float ax = abs(p.x), y = p.y;
  float arm = step(0.2, ax) * step(1.3, y);
  float torso = (1.0 - arm) * step(0.95, y) * (1.0 - step(1.6, y));
  float neckH = min(1.57, (p.z > 0.0 ? 1.47 + ax * 1.1 : 1.535 + ax * 0.6));
  float sleeve = arm * (1.0 - step(mix(0.42, 0.68, uLong), ax));
  topM = max(torso * step(y, neckH), sleeve);
  legs = (1.0 - arm) * step(0.12, y) * (1.0 - step(0.985, y));
  shoes = 1.0 - step(0.12, y);
  open = 0.0;
  if (uType > 1.5 && uType < 2.5) open = (1.0 - step(0.065 + (y - 1.0) * 0.05, ax)) * step(0.0, p.z) * torso * step(y, 1.48);
  if (uType > 2.5 && uType < 3.5) { float k = (1.0 - arm) * step(0.5, y) * (1.0 - step(0.99, y)); topM = max(topM, k); }
  if (uType > 4.5) { legs = 0.0; topM = topM * step(1.2, y); }
}`;
const NOISE_GLSL = `
float h3(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
const TOPS = { tee: 0, shirt: 1, jacket: 2, kurta: 3, police: 4, saree: 5 };
function bodyMaterial(src, L) {
  const m = src.clone();
  m.roughness = 1; m.metalness = 0;
  const u = {
    uSkin: { value: new THREE.Color(L.skin) }, uTop: { value: new THREE.Color(L.tc || '#888') }, uInner: { value: new THREE.Color(L.inner || L.tc || '#888') },
    uPants: { value: new THREE.Color(L.pants || '#222') }, uShoes: { value: new THREE.Color(L.shoes || '#111') },
    uType: { value: TOPS[L.top] ?? 0 }, uLong: { value: L.long ? 1 : 0 }, uFem: { value: L.g === 'f' ? 1 : 0 }, uBindi: { value: L.bindi ? 1 : 0 },
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;\n' + CLOTH_GLSL)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vBind = position;
{ float lg, tp, sh, op; clothMask(position, lg, tp, sh, op);
  float inf = lg * 0.010 + tp * mix(0.012, 0.024, step(1.5, uType) * step(uType, 2.5) + step(2.5, uType) * step(uType, 3.5)) + sh * 0.012;
  transformed += objectNormal * inf; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;\nfloat vCloth; float vRough;\n' + CLOTH_GLSL + NOISE_GLSL)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
 vec3 p = vBind; float ax = abs(p.x); float y = p.y;
 float lum = dot(diffuseColor.rgb, vec3(0.3,0.59,0.11));
 vec3 skin = uSkin * (0.5 + lum * 1.3);
 diffuseColor.rgb = mix(diffuseColor.rgb, skin, 0.7);
 float legs, topM, shoes, open; clothMask(p, legs, topM, shoes, open);
 float fab = n3(p * 420.0) * 0.08 + n3(p * 25.0) * 0.1;
 float folds = n3(vec3(p.x * 11.0, p.y * 34.0, p.z * 11.0));
 vec3 topC = mix(uTop, uInner, open);
 float t = uType;
 if (t > 3.5 && t < 4.5) { topC = mix(topC, topC*0.82, step(1.3,y)*(1.0-step(1.35,y))*step(0.05,ax)*step(0.0,p.z)); }
 if (t > 4.5) {
   float d = abs((y - 1.05) - (p.x + 0.1) * 1.4);
   float pallu = smoothstep(0.09, 0.07, d) * step(y, 1.42) * step(0.95, y) * step(ax, 0.21);
   topC = mix(uTop * 0.75, uTop, pallu);
   topC = mix(topC, vec3(0.8,0.58,0.16), smoothstep(0.012, 0.0, abs(d - 0.08)) * pallu);
   topM = max(topM, pallu);
 }
 vec3 pc = uPants * (0.9 + fab) * (0.82 + 0.32 * folds);
 float belt = step(0.955, y) * (1.0 - step(0.995, y)) * step(ax, 0.2) * step(t, 2.5);
 pc = mix(pc, vec3(0.09,0.06,0.04), belt);
 vec3 tc2 = topC * (0.9 + fab) * (0.8 + 0.36 * folds);
 vec3 sc = uShoes * (0.85 + fab * 0.6);
 sc = mix(sc, vec3(0.9), uType < 9.0 ? step(y, 0.022) * 0.6 : 0.0);
 vec3 outC = diffuseColor.rgb;
 outC = mix(outC, pc, legs);
 outC = mix(outC, tc2, topM);
 outC = mix(outC, sc, shoes);
 float bd = uBindi * smoothstep(0.0055, 0.0035, length(vec2(p.x, p.y - 1.672))) * step(0.07, p.z);
 outC = mix(outC, vec3(0.7,0.0,0.05), bd);
 diffuseColor.rgb = outC;
 vCloth = max(max(legs, topM), shoes);
 vRough = mix(0.6, mix(mix(0.82, 0.5, open * step(1.5, t) * step(t, 2.5) * 0.0) , 0.42, shoes), vCloth);
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vRough;')
      .replace('#include <normal_fragment_maps>', 'vec3 nFlat = normal;\n#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nFlat, vCloth * 0.85));');
  };
  m.customProgramCacheKey = () => 'sonapur-body';
  return m;
}

// ------------------------------------------------------------------ props
const gunMat = new THREE.MeshStandardMaterial({ color: '#1b1c1f', metalness: 0.85, roughness: 0.35 });
const gripMat = new THREE.MeshStandardMaterial({ color: '#2a221c', metalness: 0.1, roughness: 0.7 });
function pistolMesh() {
  const g = new THREE.Group();
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.035, 0.2), gunMat); slide.position.set(0, 0.03, 0.06);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.022, 0.17), gunMat); frame.position.set(0, 0.005, 0.05);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.05), gripMat); grip.position.set(0, -0.045, -0.015); grip.rotation.x = -0.25;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.02, 8).rotateX(Math.PI / 2), gunMat); bar.position.set(0, 0.03, 0.17);
  g.add(slide, frame, grip, bar); return g;
}
function smgMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.34), gunMat); body.position.set(0, 0.03, 0.08);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 8).rotateX(Math.PI / 2), gunMat); bar.position.set(0, 0.04, 0.31);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.045), gunMat); mag.position.set(0, -0.08, 0.12); mag.rotation.x = 0.15;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.1, 0.045), gripMat); grip.position.set(0, -0.05, -0.02); grip.rotation.x = -0.25;
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.18), gripMat); stock.position.set(0, 0.02, -0.17);
  g.add(body, bar, mag, grip, stock); return g;
}
function longGun(len, wood) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.3), gunMat); body.position.set(0, 0.03, 0.06);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 8).rotateX(Math.PI / 2), gunMat); bar.position.set(0, 0.045, 0.2 + len / 2);
  const fore = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.05, 0.22), wood ? gripMat : gunMat); fore.position.set(0, 0.015, 0.3);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.1, 0.045), gripMat); grip.position.set(0, -0.05, -0.02); grip.rotation.x = -0.25;
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.26), gripMat); stock.position.set(0, 0.0, -0.22);
  g.add(body, bar, fore, grip, stock);
  if (!wood) { const mag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.05), gunMat); mag.position.set(0, -0.07, 0.12); mag.rotation.x = 0.35; const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 8).rotateX(Math.PI / 2), gunMat); sc.position.set(0, 0.095, 0.06); g.add(mag, sc); }
  return g;
}
const skirtGeo = new THREE.CylinderGeometry(0.17, 0.3, 0.92, 18, 4, true);
{ const p = skirtGeo.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)); const w = 1 + Math.sin(a * 9) * 0.03 * (0.5 - p.getY(i)); p.setX(i, p.getX(i) * w); p.setZ(i, p.getZ(i) * w * 0.85); } skirtGeo.computeVertexNormals(); }
const borderGeo = new THREE.CylinderGeometry(0.302, 0.302, 0.05, 18, 1, true).scale(1, 1, 0.85);
const goldMat = new THREE.MeshStandardMaterial({ color: '#c99a2e', metalness: 0.9, roughness: 0.3 });
// pagdi: stacked wraps, peaked front
const turbanGeo = (() => { const g = new THREE.SphereGeometry(0.135, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); p.setY(i, y * 1.1 + (z > 0 ? z * 0.25 : 0) + Math.sin(Math.atan2(p.getX(i), z) * 2 + y * 40) * 0.006); p.setZ(i, z * 1.08); } g.computeVertexNormals(); return g.translate(0, -0.035, 0); })();
const topiGeo = (() => { const s = new THREE.Shape(); s.moveTo(-0.11, 0); s.lineTo(0.11, 0); s.lineTo(0.08, 0.07); s.lineTo(0, 0.085); s.lineTo(-0.08, 0.07); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false }).translate(0, -0.03, -0.1).rotateY(Math.PI / 2); })();
const capGeo = (() => { const a = new THREE.SphereGeometry(0.11, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2.2); const b = new THREE.CylinderGeometry(0.1, 0.1, 0.01, 12, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.2).translate(0, 0.0, 0.08); const m = mergeG([a, b]); return m.translate(0, -0.02, 0); })();
const dupattaGeo = new THREE.TorusGeometry(0.17, 0.035, 6, 18, Math.PI * 1.15).rotateX(Math.PI / 2).rotateY(-Math.PI * 0.07).scale(1.1, 1, 0.8);
const gamchhaGeo = new THREE.TorusGeometry(0.15, 0.03, 5, 14, Math.PI * 0.9).rotateX(Math.PI / 2).rotateY(Math.PI * 0.05).scale(1.1, 1, 0.85);
const lungiGeo = new THREE.CylinderGeometry(0.19, 0.24, 0.72, 16, 2, true).scale(1, 1, 0.85).translate(0, -0.3, 0);
function mergeG(list) { // tiny merge without BufferGeometryUtils (non-indexed)
  const ps = [], ns = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; ps.push(...g.attributes.position.array); ns.push(...g.attributes.normal.array); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(ns, 3)); return g;
}

// ------------------------------------------------------------------ build
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler();
export function makeHuman(look, lite = false) {
  const L = { g: 'm', ...look };
  const root = new THREE.Group();
  const model = SkeletonUtils.clone(A.base[L.g === 'f' ? 'f' : 'm']);
  const bw = L.build || 1;
  model.scale.set(bw, 1, bw * 0.98 + 0.02);
  root.add(model);
  const bones = {}; let body = null; const meshes = [];
  model.traverse(o => {
    if (o.isBone) bones[o.name] = o;
    if (o.isSkinnedMesh) {
      meshes.push(o); o.castShadow = !lite; o.frustumCulled = false;
      const mn = o.material.name || '';
      if (/Superhero/i.test(mn)) { o.material = bodyMaterial(o.material, L); body = o; }
      else if (/Hair/i.test(mn)) { o.material = hairMat(L.hc); }
    }
  });
  const parent = body.parent;
  const addSkinned = (key, col) => {
    const src = A.hair[key]; if (!src) return;
    const m = new THREE.SkinnedMesh(src.geometry, hairMat(col));
    const sb = src.skeleton.bones.map(b => bones[b.name] || bones.Head);
    m.bind(new THREE.Skeleton(sb, src.skeleton.boneInverses), src.bindMatrix);
    m.castShadow = !lite; m.frustumCulled = false; parent.add(m); meshes.push(m);
  };
  if (L.hair) addSkinned(L.hair, L.hc);
  if (L.beard && L.g !== 'f') addSkinned('Hair_Beard', L.hc);
  // saree skirt follows pelvis
  if (L.top === 'saree') {
    const sm = new THREE.MeshStandardMaterial({ color: L.tc, roughness: 0.75, side: THREE.DoubleSide });
    const sk = new THREE.Mesh(skirtGeo, sm); sk.castShadow = !lite;
    const bd = new THREE.Mesh(borderGeo, goldMat); bd.position.y = -0.44; sk.add(bd);
    attachRigid(model, bones.pelvis, sk, new THREE.Vector3(0, 0.5, 0));
  }
  // headwear / dupatta / lungi (rigid, follow head / spine / pelvis)
  model.updateMatrixWorld(true);
  const hp = new THREE.Vector3(); if (bones.Head) bones.Head.getWorldPosition(hp);
  if (L.hat && bones.Head) {
    const hm = new THREE.MeshStandardMaterial({ color: L.hatC || '#e8a020', roughness: 0.85 }); let hat;
    if (L.hat === 'turban') { hat = new THREE.Group(); const b = new THREE.Mesh(turbanGeo, hm); hat.add(b); const k = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6).translate(0, 0.07, 0.07), hm); hat.add(k); }
    else if (L.hat === 'topi') hat = new THREE.Mesh(topiGeo, new THREE.MeshStandardMaterial({ color: '#f4f2ea', roughness: 0.9 }));
    else if (L.hat === 'skullcap') hat = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2.4), new THREE.MeshStandardMaterial({ color: '#f4f2ea', roughness: 0.9 }));
    else hat = new THREE.Mesh(capGeo, hm);
    hat.traverse(o => { if (o.isMesh) o.castShadow = !lite; });
    attachRigid(model, bones.Head, hat, new THREE.Vector3(hp.x, hp.y + (L.hat === 'turban' ? 0.1 : 0.12), hp.z - 0.01));
  }
  if (L.dupatta && bones.spine_03) {
    const d = new THREE.Mesh(dupattaGeo, new THREE.MeshStandardMaterial({ color: L.dupatta, roughness: 0.8, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
    attachRigid(model, bones.spine_03, d, new THREE.Vector3(0, hp.y - 0.24, 0.0));
  }
  if (L.gamchha && bones.spine_03) {
    const d = new THREE.Mesh(gamchhaGeo, new THREE.MeshStandardMaterial({ color: '#c8302a', roughness: 0.9 }));
    attachRigid(model, bones.spine_03, d, new THREE.Vector3(0, hp.y - 0.2, 0));
  }
  if (L.lungi && bones.pelvis) {
    const sm = new THREE.MeshStandardMaterial({ color: pick(Math.random, ['#2a6a4a', '#3a4a8a', '#f2f2ee', '#8a2a3a']), roughness: 0.8, side: THREE.DoubleSide });
    const sk = new THREE.Mesh(lungiGeo, sm); sk.castShadow = !lite; attachRigid(model, bones.pelvis, sk, new THREE.Vector3(0, 0.62, 0));
  }
  if (L.chain) {
    const ch = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.006, 5, 20), goldMat);
    ch.rotation.x = 1.25; attachRigid(model, bones.spine_03, ch, new THREE.Vector3(0, 1.43, 0.06), true);
  }
  // guns (world-aligned each frame)
  const gun = new THREE.Group(); gun.visible = false; root.add(gun);
  const gp = pistolMesh(), gs = smgMesh(), gsh = longGun(0.42, true), gr = longGun(0.5, false); gs.visible = gsh.visible = gr.visible = false; gun.add(gp, gs, gsh, gr);
  // animation
  const mixer = new THREE.AnimationMixer(model);
  const acts = {};
  const act = (name, part = 'F') => {
    const k = name + part; if (acts[k]) return acts[k];
    const clip = part === 'U' ? A.up[name] : part === 'L' ? A.lo[name] : A.clips[name];
    const a = mixer.clipAction(clip); a.enabled = true; a.setEffectiveWeight(0); a.play(); acts[k] = a; return a;
  };
  const h = {
    root, model, bones, mixer, act, gun, gunPistol: gp, gunSmg: gs, gunShot: gsh, gunRifle: gr, outlines: [], look: L, lite, meshes, body,
    w: {}, oneShot: null, oneT: 0, acc: 0, frame: (Math.random() * 3) | 0, deadT: 0, prevDead: false,
  };
  return h;
}
function hairMat(col) {
  const k = 'h' + col; if (hairMat.c[k]) return hairMat.c[k];
  const m = new THREE.MeshStandardMaterial({ color: col, map: A.hairTex, normalMap: A.hairNrm, roughness: 0.5, metalness: 0, side: THREE.DoubleSide });
  m.color.multiplyScalar(1.6);
  return (hairMat.c[k] = m);
}
hairMat.c = {};
function attachRigid(model, bone, obj, worldPos, keepRot) {
  model.updateMatrixWorld(true);
  const desired = new THREE.Matrix4().compose(worldPos, new THREE.Quaternion().setFromEuler(new THREE.Euler(keepRot ? obj.rotation.x : 0, 0, 0)), new THREE.Vector3(1, 1, 1));
  const inv = new THREE.Matrix4().copy(bone.matrixWorld).invert();
  const local = inv.multiply(new THREE.Matrix4().copy(model.matrixWorld).multiply(desired));
  local.decompose(obj.position, obj.quaternion, obj.scale);
  bone.add(obj);
}

const HANDS_UP = [0, -0.9, 0, 0, 0, 2.4];
// ------------------------------------------------------------------ animation driver
// anim {speed, aim, twoHand, aimPitch, punch, dead, fallDir, wave, cower, sit, air, swim, drive}
const LOCO = [['Idle_Loop', 0], ['Walk_Loop', 1.35], ['Jog_Fwd_Loop', 3.6], ['Sprint_Loop', 6.2]];
function locoWeights(sp) {
  const w = [0, 0, 0, 0];
  if (sp <= 0.15) { w[0] = 1; return w; }
  for (let i = 0; i < 3; i++) {
    const a = LOCO[i][1], b = LOCO[i + 1][1];
    if (sp <= b || i === 2) { const t = Math.min(1, (sp - a) / (b - a)); w[i] = 1 - t; w[i + 1] = t; return w; }
  }
  return w;
}
export function animHuman(h, dt, s) {
  // throttle far characters
  h.acc += dt;
  const far = h.lite && (h.dist || 0) > 45;
  if (far && (++h.frame % 3)) { syncGun(h, s); return; }
  const step = h.acc; h.acc = 0;
  const k = 1 - Math.exp(-step * 9);
  const W = h.w;
  const target = {};
  const sp = s.speed || 0;
  let upperName = null, upperW = 0;
  if (s.dead) {
    if (!h.prevDead) { const d = h.act('Death01'); d.reset(); d.setLoop(THREE.LoopOnce, 1); d.clampWhenFinished = true; d.play(); h.prevDead = true; }
    target.Death01F = 1;
  } else {
    h.prevDead = false;
    if (s.swim) target[sp > 0.5 ? 'Swim_Fwd_LoopF' : 'Swim_Idle_LoopF'] = 1;
    else if (s.sit || s.drive) target[s.drive ? 'Driving_LoopF' : 'Sitting_Idle_LoopF'] = 1;
    else if (s.kneel) target.Fixing_KneelingF = 1;
    else if (s.dance) target.Dance_LoopF = 1;
    else if (s.cower) target.Crouch_Idle_LoopF = 1;
    else if (s.air) target.Jump_LoopF = 1;
    else {
      const lw = locoWeights(sp);
      const aiming = s.aim || s.punch > 0 || s.wave || (h.gun.visible && h.look.armed !== false);
      if (s.aim) { upperName = s.twoHand ? 'Pistol_Aim_Neutral' : 'Pistol_Aim_Neutral'; upperW = 1; }
      else if (s.punch > 0) { upperName = h.punchClip || 'Punch_Cross'; upperW = 1; }
      else if (s.wave) { upperName = 'Idle_Talking_Loop'; upperW = 1; }
      else if (h.gun.visible && sp < 3) { upperName = 'Pistol_Idle_Loop'; upperW = 0.8; }
      for (let i = 0; i < 4; i++) {
        if (!lw[i]) continue;
        const n = LOCO[i][0];
        target[n + 'F'] = lw[i] * (1 - upperW);
        if (upperW > 0) target[n + 'L'] = lw[i] * upperW;
        // match playback rate to ground speed
        if (i > 0) { const r = THREE.MathUtils.clamp(sp / LOCO[i][1], 0.6, 1.6); h.act(n, 'F').timeScale = r; if (upperW) h.act(n, 'L').timeScale = r; }
      }
      if (upperName) {
        target[upperName + 'U'] = upperW;
        if (upperName.startsWith('Punch')) {
          const a = h.act(upperName, 'U');
          if (!h.punching) { a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = 1.6; a.play(); h.punching = true; }
        }
      }
      if (!(s.punch > 0)) { if (h.punching) h.punchClip = Math.random() < 0.5 ? 'Punch_Jab' : 'Punch_Cross'; h.punching = false; }
    }
  }
  // hit reaction
  if (h.hurt && !s.dead) { target.Hit_ChestU = (target.Hit_ChestU || 0) + 0.7; }
  // blend weights
  for (const key in target) if (!(key in W)) W[key] = 0;
  for (const key in W) {
    const tw = target[key] || 0;
    W[key] += (tw - W[key]) * (key.startsWith('Death') || key.startsWith('Punch') ? Math.min(1, k * 2.5) : k);
    if (W[key] < 0.002 && !tw) W[key] = 0;
    const part = key.slice(-1), name = key.slice(0, -1);
    h.act(name, part).setEffectiveWeight(W[key]);
  }
  h.mixer.update(step);
  // hands behind head (surrender / arrest)
  if (s.handsUp && !s.dead && h.bones.upperarm_l) {
    const HU = HANDS_UP;
    const B = h.bones;
    B.upperarm_l.rotation.set(HU[0], HU[1], HU[2]); B.upperarm_r.rotation.set(HU[0], -HU[1], -HU[2]);
    B.lowerarm_l.rotation.set(HU[3], HU[4], HU[5]); B.lowerarm_r.rotation.set(HU[3], -HU[4], -HU[5]);
  }
  // aim pitch on spine
  if (s.aim && !s.dead && h.bones.spine_03) {
    const p = THREE.MathUtils.clamp(-(s.aimPitch || 0), -0.9, 0.9);
    h.bones.spine_03.rotateX(p * 0.6); h.bones.spine_02.rotateX(p * 0.4);
  }
  syncGun(h, s);
}
const _hp = new THREE.Vector3(), _rq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _ax = new THREE.Vector3(1, 0, 0);
function syncGun(h, s) {
  if (!h.gun.visible) return;
  const hb = h.bones.hand_r; if (!hb) return;
  h.root.updateMatrixWorld(true);
  hb.getWorldPosition(_hp);
  h.root.worldToLocal(_hp);
  h.gun.position.copy(_hp);
  const pitch = s.aim ? (s.aimPitch || 0) : 0.9;
  h.gun.quaternion.setFromAxisAngle(_ax, pitch);
}
