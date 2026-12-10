import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { rng, pick } from './toon.js';

// ------------------------------------------------------------------ looks
// v5: realistic scanned-style avatars (Microsoft Rocketbox, MIT) + mocap animation.
// A look picks an avatar (`av`) and optionally a garment tint (`tint`), plus the
// old Indian street props (pagdi / topi / dupatta / gamchha / lungi / chain).
export const SKINS = ['#f1c9a5', '#e3b48c', '#d2a078', '#c08a62', '#a87452', '#8a5a3c'];
const SHIRTS = ['#9b2c2c', '#2c4f7c', '#d8c9a3', '#1f5f4a', '#e8e4da', '#5a5f6a', '#7a3b5a', '#c56a2c', '#2a2a30', '#6c8fa8', '#b8a07a', '#f2efe8'];
const SAREES = ['#9c1c3c', '#c4561a', '#4b2a6e', '#185a8c', '#3f7a2a', '#c99a1a', '#8c0f1a'];

// avatar id -> { g, headwear (built-in hat), hide: meshes/materials to drop }
export const AVATARS = {
  Male_Adult_17: { g: 'm', hw: true },          // cap + hoodie (hero)
  Male_Adult_15: { g: 'm', hw: true },          // kurta-pajama + topi
  Wood_Male_01: { g: 'm', hw: true },           // cap, work wear
  Police_Male_01: { g: 'm', hw: true },         // uniform + cap
  Male_Adult_04: { g: 'm' },                    // jacket + jeans
  Business_Male_05: { g: 'm' },                 // office wear
  Construction_Male_03: { g: 'm', hw: true, hide: /tools/ },
  Female_Adult_06: { g: 'f', hw: true },        // dupatta-style scarf + long kurta
  Female_Adult_03: { g: 'f' },
  Female_Adult_11: { g: 'f' },
  Medical_Female_01: { g: 'f' },
  Business_Female_01: { g: 'f' },
  Pilot_Female_02: { g: 'f', hw: true },
};
const M_PEDS = ['Male_Adult_17', 'Male_Adult_15', 'Wood_Male_01', 'Male_Adult_04', 'Business_Male_05', 'Construction_Male_03', 'Male_Adult_15', 'Male_Adult_04'];
const F_PEDS = ['Female_Adult_06', 'Female_Adult_03', 'Female_Adult_11', 'Medical_Female_01', 'Business_Female_01', 'Female_Adult_06', 'Female_Adult_03'];
// legacy clothing names (outfit shop, missions) -> best avatar
const TOP_AV = { m: { tee: 'Male_Adult_17', shirt: 'Business_Male_05', jacket: 'Male_Adult_04', kurta: 'Male_Adult_15', police: 'Police_Male_01' }, f: { tee: 'Female_Adult_03', shirt: 'Business_Female_01', jacket: 'Female_Adult_11', kurta: 'Female_Adult_06', saree: 'Female_Adult_06', police: 'Female_Adult_03' } };

export const LOOKS = {
  arjun: { g: 'm', av: 'Male_Adult_17', top: 'jacket', tc: '#5a1a1a' },
  maa: { g: 'f', av: 'Female_Adult_06', top: 'saree', tc: '#7a1430' },
  riya: { g: 'f', av: 'Female_Adult_03', top: 'tee', tc: '#1f7a74' },
  kabir: { g: 'm', av: 'Male_Adult_04', top: 'jacket', tc: '#2c3e5a' },
  meera: { g: 'f', av: 'Business_Female_01', top: 'jacket', tc: '#2b3550' },
  daggun: { g: 'm', av: 'Male_Adult_15', top: 'kurta', tc: '#efe9dc', build: 1.1, chain: true },
  vikram: { g: 'm', av: 'Police_Male_01', top: 'police', tc: '#b39a68', tint: '#b39a68', tintAmt: 0.8 },
  goon: { g: 'm', av: 'Wood_Male_01', top: 'jacket', tc: '#1c1c20', tint: '#2a2a30', tintAmt: 0.55 },
  cop: { g: 'm', av: 'Police_Male_01', top: 'police', tc: '#7d6a3e', tint: '#a48a58', tintAmt: 0.8 },
  soldier: { g: 'm', av: 'Police_Male_01', top: 'police', tc: '#4b5320', tint: '#4b5320', tintAmt: 0.85 },
};
export function randomLook(seed) {
  const r = rng(seed);
  const female = r() < 0.42;
  const skin = pick(r, SKINS);
  const tint = r() < 0.55 ? pick(r, female ? SAREES.concat(SHIRTS) : SHIRTS) : null;
  if (female) {
    const av = pick(r, F_PEDS);
    const desi = av === 'Female_Adult_06' || r() < 0.35;
    return { g: 'f', av, skin, tint, tintAmt: 0.35 + r() * 0.35, top: desi ? 'kurta' : 'tee', build: 0.96 + r() * 0.08, dupatta: desi && av !== 'Female_Adult_06' && r() < 0.6 ? pick(r, SAREES) : null };
  }
  const av = pick(r, M_PEDS);
  const hw = AVATARS[av].hw;
  return {
    g: 'm', av, skin, tint, tintAmt: 0.3 + r() * 0.4, top: av === 'Male_Adult_15' ? 'kurta' : 'shirt', build: 0.95 + r() * 0.12,
    // Delhi street mix: Sikh pagdi, Gandhi topi, gamchha
    hat: hw ? null : (() => { const h = r(); return h < 0.16 ? 'turban' : h < 0.24 ? 'topi' : h < 0.3 ? 'skullcap' : null; })(),
    hatC: pick(r, ['#e8a020', '#1f3f8a', '#c8202a', '#f2f2ee', '#2a2a2a', '#d86a90', '#2f6a3a']),
    gamchha: r() < 0.1,
  };
}
function avatarFor(L) {
  if (L.av && AVATARS[L.av]) return L.av;
  const g = L.g === 'f' ? 'f' : 'm';
  return TOP_AV[g][L.top] || (g === 'f' ? 'Female_Adult_03' : 'Male_Adult_17');
}

// ------------------------------------------------------------------ assets
const A = { ready: false, av: {}, clips: { m: {}, f: {} }, up: { m: {}, f: {} }, lo: { m: {}, f: {} } };
const UPPER = /^Bip01_(Spine1|Spine2|Neck|Head|[LR]_(Clavicle|UpperArm|Forearm|Hand|Finger\d+))$/;
// clips Rocketbox mocap doesn't have -> retargeted from the Quaternius set at load time
const RETARGET = ['Death01', 'Swim_Fwd_Loop', 'Swim_Idle_Loop', 'Driving_Loop', 'Fixing_Kneeling', 'Jump_Loop', 'Pistol_Aim_Neutral', 'Pistol_Idle_Loop', 'Punch_Cross', 'Punch_Jab', 'Hit_Chest', 'Sitting_Idle_Loop'];
// Quaternius (UE mannequin names) -> Rocketbox (3ds Max Biped), with the child used to measure bone direction
const BMAP = [
  ['pelvis', 'Pelvis', 'spine_01', 'Spine'], ['spine_01', 'Spine', 'spine_02', 'Spine1'], ['spine_02', 'Spine1', 'spine_03', 'Spine2'], ['spine_03', 'Spine2', 'neck_01', 'Neck'],
  ['neck_01', 'Neck', 'Head', 'Head'], ['Head', 'Head', null, null],
];
for (const s of ['l', 'r']) {
  const S = s.toUpperCase() + '_';
  BMAP.push(['clavicle_' + s, S + 'Clavicle', 'upperarm_' + s, S + 'UpperArm'], ['upperarm_' + s, S + 'UpperArm', 'lowerarm_' + s, S + 'Forearm'],
    ['lowerarm_' + s, S + 'Forearm', 'hand_' + s, S + 'Hand'], ['hand_' + s, S + 'Hand', 'middle_01_' + s, S + 'Finger2'],
    ['thigh_' + s, S + 'Thigh', 'calf_' + s, S + 'Calf'], ['calf_' + s, S + 'Calf', 'foot_' + s, S + 'Foot'],
    ['foot_' + s, S + 'Foot', 'ball_' + s, S + 'Toe0'], ['ball_' + s, S + 'Toe0', null, null]);
}
const RB = (n) => 'Bip01_' + n;
export async function loadHumanAssets(onProgress) {
  if (A.ready) return;
  const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  const files = ['chr/male', 'chr/anims', 'chr/rb/anims_m', 'chr/rb/anims_f', ...Object.keys(AVATARS).map(k => 'chr/rb/' + k)];
  let done = 0;
  const res = await Promise.all(files.map(f => L.loadAsync('assets/' + f + '.glb').then(g => { onProgress?.(++done / files.length); return [f, g]; })));
  const G = Object.fromEntries(res);
  for (const k in AVATARS) {
    const sc = G['chr/rb/' + k].scene; const hide = AVATARS[k].hide;
    sc.traverse(o => { if (o.isMesh) { const mats = Array.isArray(o.material) ? o.material : [o.material]; for (const m of mats) prepMat(m); if (hide && (hide.test(o.name) || mats.some(m => hide.test(m.name)))) o.visible = false; } });
    A.av[k] = sc;
  }
  for (const g of ['m', 'f']) {
    for (const c of G['chr/rb/anims_' + g].animations) addClip(g, c);
    // retarget the missing actions onto this gender's reference skeleton
    const ref = SkeletonUtils.clone(A.av[g === 'f' ? 'Female_Adult_03' : 'Male_Adult_17']);
    const src = SkeletonUtils.clone(G['chr/male'].scene);
    for (const name of RETARGET) {
      if (A.clips[g][name] && name !== 'Sitting_Idle_Loop') continue;
      const sc = G['chr/anims'].animations.find(a => a.name === name); if (!sc) continue;
      if (name === 'Sitting_Idle_Loop') { A.clips[g].Sit_Chair_Loop = A.clips[g][name]; }
      addClip(g, retarget(src, sc, ref));
    }
    addClip(g, retargetPose(src, ref, 'Hands_Up', HANDS_UP_POSE));
  }
  A.ready = true;
}
function addClip(g, c) {
  c.tracks = c.tracks.filter(t => !t.name.endsWith('.scale'));
  A.clips[g][c.name] = c;
  A.up[g][c.name] = new THREE.AnimationClip(c.name + '_U', c.duration, c.tracks.filter(t => UPPER.test(t.name.split('.')[0])));
  A.lo[g][c.name] = new THREE.AnimationClip(c.name + '_L', c.duration, c.tracks.filter(t => !UPPER.test(t.name.split('.')[0])));
}
export const humanAssetsReady = () => A.ready;
function prepMat(m) {
  for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) { m[k].anisotropy = 8; m[k].needsUpdate = true; }
  m.metalness = 0;
  if (/_opacity/.test(m.name)) { m.transparent = false; m.alphaTest = 0.4; m.alphaToCoverage = true; m.side = THREE.DoubleSide; m.depthWrite = true; }
  if (/_head/.test(m.name)) m.roughness = Math.min(m.roughness, 0.85);
}

// ------------------------------------------------------------------ retargeting
// World-space, direction-aligned retarget: for every mapped bone
//   Qtgt_world(f) = Qsrc_world(f) * Qsrc_rest^-1 * C_b * Qtgt_rest,  C_b = rotation taking the
// target's rest bone direction onto the source's rest bone direction (fixes A-pose vs T-pose).
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _va = new THREE.Vector3(), _vb = new THREE.Vector3();
function boneIndex(root) { const b = {}; root.traverse(o => { if (o.isBone || /^Bip01/.test(o.name)) b[o.name] = o; }); return b; }
function restInfo(src, ref) {
  src.updateMatrixWorld(true); ref.updateMatrixWorld(true);
  const sb = boneIndex(src), tb = boneIndex(ref);
  const info = [];
  for (const [s, t, sc, tc] of BMAP) {
    const S = sb[s], T = tb[RB(t)]; if (!S || !T) continue;
    const e = { S, T, sRest: S.getWorldQuaternion(new THREE.Quaternion()), tRest: T.getWorldQuaternion(new THREE.Quaternion()), C: new THREE.Quaternion() };
    if (sc && sb[sc] && tb[RB(tc)]) {
      const ds = sb[sc].getWorldPosition(new THREE.Vector3()).sub(S.getWorldPosition(_va)).normalize();
      const dt = tb[RB(tc)].getWorldPosition(new THREE.Vector3()).sub(T.getWorldPosition(_vb)).normalize();
      e.C.setFromUnitVectors(dt, ds);
    } else if (info.length) e.C.copy(info[info.length - 1].C);
    info.push(e);
  }
  const sp = sb.pelvis.getWorldPosition(new THREE.Vector3()), tp = tb[RB('Pelvis')].getWorldPosition(new THREE.Vector3());
  return { info, sb, tb, sp, tp, ratio: tp.y / Math.max(0.1, sp.y) };
}
// order target bones parents-first so parent world rotations are known
function solveFrame(R, out) {
  const tq = new Map();
  for (const e of R.info) {
    const w = _qa.copy(e.S.getWorldQuaternion(_qb)).multiply(_qb.copy(e.sRest).invert()).multiply(e.C).multiply(e.tRest);
    const W = w.clone(); tq.set(e.T, W);
    // parent world: mapped parent from this frame, else rest world of parent
    let P = e.T.parent, pw = null;
    if (tq.has(P)) pw = tq.get(P).clone(); else pw = P.getWorldQuaternion(new THREE.Quaternion());
    out.push(pw.invert().multiply(W));
  }
}
function retarget(src, clip, ref) {
  const R = restInfo(src, ref);
  const mix = new THREE.AnimationMixer(src);
  const c = clip.clone(); c.tracks = c.tracks.filter(t => !t.name.endsWith('.scale') && !t.name.startsWith('root.'));
  const act = mix.clipAction(c); act.play();
  const fps = 30, n = Math.max(2, Math.round(c.duration * fps) + 1);
  const times = new Float32Array(n), q = R.info.map(() => new Float32Array(n * 4)), pos = new Float32Array(n * 3);
  const T = R.tb[RB('Pelvis')], tParentInv = new THREE.Matrix4().copy(T.parent.matrixWorld).invert();
  for (let f = 0; f < n; f++) {
    const t = Math.min(c.duration, f / fps); times[f] = t;
    mix.setTime(t); src.updateMatrixWorld(true);
    const out = []; solveFrame(R, out);
    out.forEach((lq, i) => lq.toArray(q[i], f * 4));
    const p = R.sb.pelvis.getWorldPosition(_va).sub(R.sp).multiplyScalar(R.ratio).add(R.tp).applyMatrix4(tParentInv);
    p.toArray(pos, f * 3);
  }
  mix.stopAllAction(); mix.uncacheRoot(src);
  const tracks = R.info.map((e, i) => new THREE.QuaternionKeyframeTrack(e.T.name + '.quaternion', times, q[i]));
  tracks.push(new THREE.VectorKeyframeTrack(T.name + '.position', times, pos));
  return new THREE.AnimationClip(clip.name, c.duration, tracks);
}
// static pose authored on the Quaternius rig (local euler per bone) -> 1-frame clip
const HANDS_UP_POSE = { upperarm_l: [0, -0.9, 0], upperarm_r: [0, 0.9, 0], lowerarm_l: [0, 0, 2.4], lowerarm_r: [0, 0, -2.4] };
function retargetPose(src, ref, name, pose) {
  const R = restInfo(src, ref);
  const sb = R.sb, saved = {};
  for (const k in pose) { saved[k] = sb[k].quaternion.clone(); sb[k].rotation.set(...pose[k]); }
  src.updateMatrixWorld(true);
  const out = []; solveFrame(R, out);
  for (const k in saved) sb[k].quaternion.copy(saved[k]);
  src.updateMatrixWorld(true);
  const tracks = [];
  R.info.forEach((e, i) => { if (/Clavicle|UpperArm|Forearm|Hand/.test(e.T.name)) tracks.push(new THREE.QuaternionKeyframeTrack(e.T.name + '.quaternion', [0, 1], [...out[i].toArray(), ...out[i].toArray()])); });
  return new THREE.AnimationClip(name, 1, tracks);
}

// ------------------------------------------------------------------ garment tint (keeps skin)
const TINT_GLSL = `#include <map_fragment>
{ vec3 c = diffuseColor.rgb; float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)); float sat = (mx - mn) / (mx + 1e-4);
  float skin = step(c.b, c.g) * step(c.g * 0.98, c.r) * smoothstep(0.22, 0.34, sat) * (1.0 - smoothstep(0.86, 0.95, sat)) * smoothstep(0.015, 0.05, c.r) * step(c.r * 0.2, c.b);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); float lt = max(0.03, dot(uTint, vec3(0.2126, 0.7152, 0.0722)));
  vec3 t = uTint * clamp(pow(l / 0.16, 0.6), 0.2, 1.8); lt = lt;
  diffuseColor.rgb = mix(c, t, uTintAmt * (1.0 - skin)); }`;
function tintMaterial(src, col, amt) {
  const m = src.clone();
  const u = { uTint: { value: new THREE.Color(col) }, uTintAmt: { value: amt } };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint; uniform float uTintAmt;').replace('#include <map_fragment>', TINT_GLSL); };
  m.customProgramCacheKey = () => 'sonapur-tint';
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
const BONE_ALIAS = { pelvis: 'Bip01_Pelvis', spine_02: 'Bip01_Spine1', spine_03: 'Bip01_Spine2', Head: 'Bip01_Head', hand_r: 'Bip01_R_Hand', hand_l: 'Bip01_L_Hand', upperarm_l: 'Bip01_L_UpperArm', upperarm_r: 'Bip01_R_UpperArm', lowerarm_l: 'Bip01_L_Forearm', lowerarm_r: 'Bip01_R_Forearm' };
export function makeHuman(look, lite = false) {
  const root = new THREE.Group();
  const h = { root, outlines: [], lite, gun: null, w: {}, oneShot: null, oneT: 0, acc: 0, frame: (Math.random() * 3) | 0, deadT: 0, prevDead: false };
  buildBody(h, look);
  const gun = new THREE.Group(); gun.visible = false; root.add(gun);
  const gp = pistolMesh(), gs = smgMesh(), gsh = longGun(0.42, true), gr = longGun(0.5, false); gs.visible = gsh.visible = gr.visible = false; gun.add(gp, gs, gsh, gr);
  Object.assign(h, { gun, gunPistol: gp, gunSmg: gs, gunShot: gsh, gunRifle: gr });
  h.setLook = (l) => { root.remove(h.model); h.mixer.stopAllAction(); buildBody(h, l); };
  return h;
}
function buildBody(h, look) {
  const L = { g: 'm', ...look }; L.av = avatarFor(L); L.g = AVATARS[L.av].g;
  const lite = h.lite;
  const model = SkeletonUtils.clone(A.av[L.av]);
  const bw = L.build || 1;
  model.scale.set(bw, 1, bw * 0.98 + 0.02);
  h.root.add(model);
  const bones = {}; let body = null; const meshes = [];
  model.traverse(o => {
    if (o.isBone || /^Bip01/.test(o.name)) bones[o.name] = o;
    if (o.isSkinnedMesh || o.isMesh) {
      meshes.push(o); o.castShadow = !lite; o.receiveShadow = !lite; o.frustumCulled = false;
      const mn = o.material.name || '';
      if (/_body$/.test(mn)) { if (L.tint) o.material = tintMaterial(o.material, L.tint, L.tintAmt ?? 0.6); body = o; }
    }
  });
  for (const k in BONE_ALIAS) if (bones[BONE_ALIAS[k]]) bones[k] = bones[BONE_ALIAS[k]];
  // props (rigid, follow head / chest / pelvis)
  model.updateMatrixWorld(true);
  const hp = new THREE.Vector3(); if (bones.Head) bones.Head.getWorldPosition(hp); h.root.worldToLocal(hp);
  if (L.top === 'saree' && !AVATARS[L.av].hw) {
    const sm = new THREE.MeshStandardMaterial({ color: L.tc, roughness: 0.75, side: THREE.DoubleSide });
    const sk = new THREE.Mesh(skirtGeo, sm); sk.castShadow = !lite;
    const bd = new THREE.Mesh(borderGeo, goldMat); bd.position.y = -0.44; sk.add(bd);
    attachRigid(model, bones.pelvis, sk, new THREE.Vector3(0, 0.5, 0));
  }
  if (L.hat && bones.Head && !AVATARS[L.av].hw) {
    const hm = new THREE.MeshStandardMaterial({ color: L.hatC || '#e8a020', roughness: 0.85 }); let hat;
    if (L.hat === 'turban') { hat = new THREE.Group(); const b = new THREE.Mesh(turbanGeo, hm); hat.add(b); const k = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6).translate(0, 0.07, 0.07), hm); hat.add(k); }
    else if (L.hat === 'topi') hat = new THREE.Mesh(topiGeo, new THREE.MeshStandardMaterial({ color: '#f4f2ea', roughness: 0.9 }));
    else if (L.hat === 'skullcap') hat = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2.4), new THREE.MeshStandardMaterial({ color: '#f4f2ea', roughness: 0.9 }));
    else hat = new THREE.Mesh(capGeo, hm);
    hat.traverse(o => { if (o.isMesh) o.castShadow = !lite; });
    attachRigid(model, bones.Head, hat, new THREE.Vector3(hp.x, hp.y + (L.hat === 'turban' ? 0.13 : 0.155), hp.z + 0.01));
  }
  if (L.dupatta && bones.spine_03) {
    const d = new THREE.Mesh(dupattaGeo, new THREE.MeshStandardMaterial({ color: L.dupatta, roughness: 0.8, side: THREE.DoubleSide }));
    attachRigid(model, bones.spine_03, d, new THREE.Vector3(0, hp.y - 0.22, 0.01));
  }
  if (L.gamchha && bones.spine_03) {
    const d = new THREE.Mesh(gamchhaGeo, new THREE.MeshStandardMaterial({ color: '#c8302a', roughness: 0.9 }));
    attachRigid(model, bones.spine_03, d, new THREE.Vector3(0, hp.y - 0.18, 0));
  }
  if (L.chain && bones.spine_03) {
    const ch = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.006, 5, 20), goldMat);
    ch.rotation.x = 1.25; attachRigid(model, bones.spine_03, ch, new THREE.Vector3(0, hp.y - 0.17, 0.08), true);
  }
  const g = L.g === 'f' ? 'f' : 'm';
  const mixer = new THREE.AnimationMixer(model);
  const acts = {};
  const act = (name, part = 'F') => {
    const k = name + part; if (acts[k]) return acts[k];
    const clip = (part === 'U' ? A.up[g] : part === 'L' ? A.lo[g] : A.clips[g])[name] || A.clips[g].Idle_Loop;
    const a = mixer.clipAction(clip); a.enabled = true; a.setEffectiveWeight(0); a.play();
    if (part !== 'U' || !/Punch|Death/.test(name)) a.time = Math.random() * clip.duration;
    acts[k] = a; return a;
  };
  Object.assign(h, { model, bones, mixer, act, look: L, meshes, body, w: {}, prevDead: false, punching: false });
}
function attachRigid(model, bone, obj, worldPos, keepRot) {
  model.updateMatrixWorld(true);
  const desired = new THREE.Matrix4().compose(worldPos, new THREE.Quaternion().setFromEuler(new THREE.Euler(keepRot ? obj.rotation.x : 0, 0, 0)), new THREE.Vector3(1, 1, 1));
  const inv = new THREE.Matrix4().copy(bone.matrixWorld).invert();
  const parentW = model.parent ? model.parent.matrixWorld : new THREE.Matrix4();
  const local = inv.multiply(new THREE.Matrix4().copy(parentW).multiply(desired));
  local.decompose(obj.position, obj.quaternion, obj.scale);
  bone.add(obj);
}

// ------------------------------------------------------------------ animation driver
// anim {speed, aim, twoHand, aimPitch, punch, dead, fallDir, wave, cower, sit, air, swim, drive, handsUp}
// ground speeds (m/s) of the Rocketbox in-place cycles, measured from stride length
const LOCO = [['Idle_Loop', 0], ['Walk_Loop', 1.4], ['Run_Loop', 3.6], ['Sprint_Loop', 6.0]];
function locoWeights(sp) {
  const w = [0, 0, 0, 0];
  if (sp <= 0.15) { w[0] = 1; return w; }
  for (let i = 0; i < 3; i++) {
    const a = LOCO[i][1], b = LOCO[i + 1][1];
    if (sp <= b || i === 2) { const t = Math.min(1, (sp - a) / (b - a)); w[i] = 1 - t; w[i + 1] = t; return w; }
  }
  return w;
}
const _wq = new THREE.Quaternion(), _pq2 = new THREE.Quaternion(), _ax2 = new THREE.Vector3();
function rotWorld(bone, axisWorld, ang) { // rotate a bone about a world axis
  bone.parent.getWorldQuaternion(_pq2);
  _ax2.copy(axisWorld).applyQuaternion(_pq2.invert()); // axis in parent space
  _wq.setFromAxisAngle(_ax2, ang); bone.quaternion.premultiply(_wq);
}
export function animHuman(h, dt, s) {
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
      if (s.handsUp) { upperName = 'Hands_Up'; upperW = 1; }
      else if (s.aim) { upperName = 'Pistol_Aim_Neutral'; upperW = 1; }
      else if (s.punch > 0) { upperName = h.punchClip || 'Punch_Cross'; upperW = 1; }
      else if (s.wave) { upperName = 'Idle_Talking_Loop'; upperW = 1; }
      else if (h.gun.visible && sp < 3) { upperName = 'Pistol_Idle_Loop'; upperW = 0.8; }
      for (let i = 0; i < 4; i++) {
        if (!lw[i]) continue;
        const n = LOCO[i][0];
        target[n + 'F'] = lw[i] * (1 - upperW);
        if (upperW > 0) target[n + 'L'] = lw[i] * upperW;
        if (i > 0) { const r = THREE.MathUtils.clamp(sp / LOCO[i][1], 0.6, 1.5); h.act(n, 'F').timeScale = r; if (upperW) h.act(n, 'L').timeScale = r; }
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
  if (h.hurt && !s.dead) { target.Hit_ChestU = (target.Hit_ChestU || 0) + 0.7; }
  for (const key in target) if (!(key in W)) W[key] = 0;
  for (const key in W) {
    const tw = target[key] || 0;
    W[key] += (tw - W[key]) * (key.startsWith('Death') || key.startsWith('Punch') ? Math.min(1, k * 2.5) : k);
    if (W[key] < 0.002 && !tw) W[key] = 0;
    const part = key.slice(-1), name = key.slice(0, -1);
    h.act(name, part).setEffectiveWeight(W[key]);
  }
  h.mixer.update(step);
  // aim pitch: bend the spine about the character's right axis
  if (s.aim && !s.dead && h.bones.spine_03) {
    const p = THREE.MathUtils.clamp(-(s.aimPitch || 0), -0.9, 0.9);
    h.root.updateMatrixWorld(true);
    _ax2.set(1, 0, 0).applyQuaternion(h.root.getWorldQuaternion(_wq)); const ax = _ax2.clone();
    rotWorld(h.bones.spine_03, ax, p * 0.6); rotWorld(h.bones.spine_02, ax, p * 0.4);
  }
  syncGun(h, s);
}
const _hp = new THREE.Vector3(), _ax = new THREE.Vector3(1, 0, 0);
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
