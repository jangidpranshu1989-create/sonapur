// Procedural realistic vehicle models: lofted bodies, PBR clearcoat paint, glass, alloy wheels
import * as THREE from 'three';
import { modelKeyFor, vmReady, vmLoad, buildFromModel } from './vehmodels.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ------------------------------------------------------------------ materials
const paintCache = new Map();
let CHEAP = false;
function paintKind(hex) { // solid (white/red/yellow…) vs metallic (silver/grey/dark blue…)
  const hsl = {}; new THREE.Color(hex).getHSL(hsl);
  return hsl.l > 0.72 || (hsl.s > 0.45 && hsl.l > 0.3) ? 'solid' : 'metal';
}
export function paintMat(hex) {
  if (!paintCache.has(hex)) {
    const solid = paintKind(hex) === 'solid';
    paintCache.set(hex, CHEAP
      ? new THREE.MeshStandardMaterial({ color: hex, metalness: solid ? 0.15 : 0.55, roughness: solid ? 0.3 : 0.26, envMapIntensity: 1.45 })
      : new THREE.MeshPhysicalMaterial({ color: hex, metalness: solid ? 0.04 : 0.6, roughness: solid ? 0.42 : 0.32, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.4 }));
  }
  return paintCache.get(hex);
}
// ---- per-car wear: dust on the lower body + scratched/bare-metal patches where it got hit.
// Fully procedural in object space (no textures) -> stays sharp up close, never pixelates.
const WEAR_GLSL = `
varying vec3 vOP; float vWear;
float wh(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float wn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
 return mix(mix(mix(wh(i),wh(i+vec3(1,0,0)),f.x),mix(wh(i+vec3(0,1,0)),wh(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(wh(i+vec3(0,0,1)),wh(i+vec3(1,0,1)),f.x),mix(wh(i+vec3(0,1,1)),wh(i+vec3(1,1,1)),f.x),f.y),f.z); }
uniform float uDirt; uniform vec4 uDent[4];`;
const WEAR_FRAG = `#include <map_fragment>
{ float n1 = wn(vOP * 3.1), n2 = wn(vOP * 11.0);
  float low = 1.0 - smoothstep(0.2, 0.95, vOP.y);
  float dirt = clamp(uDirt * (low * 1.25 + 0.2) * (0.45 + n1 * 0.7 + n2 * 0.25), 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.29, 0.23), dirt * 0.8);
  float dm = 0.0;
  for (int i = 0; i < 4; i++) { vec4 d = uDent[i]; if (d.w > 0.0) dm = max(dm, d.w * (1.0 - smoothstep(0.12, 0.8, length(vOP - d.xyz)))); }
  float aa = 1.0 - smoothstep(0.4, 1.2, fwidth(vOP.x * 30.0) + fwidth(vOP.z * 30.0));
  float scr = smoothstep(0.62, 0.82, wn(vec3(vOP.x * 30.0, vOP.y * 5.0, vOP.z * 30.0)) * 0.7 + n2 * 0.45) * aa;
  float wear = clamp(dm * (0.45 + scr * 0.9) * (0.6 + n1 * 0.6), 0.0, 1.0);
  vec3 bare = mix(vec3(0.16, 0.15, 0.14), vec3(0.6, 0.6, 0.62), scr);
  diffuseColor.rgb = mix(diffuseColor.rgb, bare, wear * 0.85);
  vWear = max(dirt * 0.7, wear); }`;
export function wearPaint(base, dirt = 0) {
  const m = base.clone();
  const u = { uDirt: { value: dirt }, uDent: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] } };
  m.userData.wear = u; m.userData.dentI = 0;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + WEAR_GLSL).replace('#include <map_fragment>', WEAR_FRAG)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.88, vWear);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - vWear;\n#endif');
  };
  m.customProgramCacheKey = () => 'wear' + (m.isMeshPhysicalMaterial ? 'p' : 's');
  return m;
}
// register a hit (body-local point) on all wear paints of a model
export function addDent(model, x, y, z, amt) {
  for (const mesh of model.paints || []) for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material])) {
    const u = m.userData?.wear; if (!u) continue;
    let k = u.uDent.value.findIndex(d => d.w > 0 && Math.hypot(d.x - x, d.y - y, d.z - z) < 0.6);
    if (k < 0) { k = m.userData.dentI; m.userData.dentI = (k + 1) % 4; u.uDent.value[k].set(x, y, z, 0); }
    const d = u.uDent.value[k]; d.w = Math.min(1, d.w + amt);
    u.uDirt.value = Math.min(1, u.uDirt.value + amt * 0.08);
  }
}
// phones: clearcoat (2nd specular lobe) is the most expensive pixel in the game -> standard PBR lookalike
export function setCheapMats(on) {
  if (on === CHEAP) return; CHEAP = on; paintCache.clear();
  CM.glass = on ? new THREE.MeshStandardMaterial({ color: '#121b24', metalness: 0.4, roughness: 0.03, envMapIntensity: 2.4 })
    : new THREE.MeshPhysicalMaterial({ color: '#121b24', metalness: 0.2, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 2.4 });
}
export const CM = {
  glass: new THREE.MeshPhysicalMaterial({ color: '#121b24', metalness: 0.2, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 2.4 }),
  trim: new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.62, metalness: 0.1 }),
  chrome: new THREE.MeshStandardMaterial({ color: '#e8eaee', roughness: 0.12, metalness: 1 }),
  rubber: new THREE.MeshStandardMaterial({ color: '#16161a', roughness: 0.92, metalness: 0 }),
  alloy: new THREE.MeshStandardMaterial({ color: '#b8bcc4', roughness: 0.28, metalness: 0.95 }),
  plate: new THREE.MeshStandardMaterial({ color: '#f2f0e6', roughness: 0.5 }),
  fabric: new THREE.MeshStandardMaterial({ color: '#1a1a1c', roughness: 0.95 }),
  seat: new THREE.MeshStandardMaterial({ color: '#3a2a22', roughness: 0.8 }),
  burnt: new THREE.MeshStandardMaterial({ color: '#1c1a19', roughness: 0.95, metalness: 0.3 }),
  burntGlass: new THREE.MeshStandardMaterial({ color: '#050505', roughness: 1 }),
  interior: new THREE.MeshStandardMaterial({ color: '#1e1e22', roughness: 0.9 }),
  gap: new THREE.MeshBasicMaterial({ color: '#060607' }),
  pillar: new THREE.MeshStandardMaterial({ color: '#0c0c0e', roughness: 0.25, metalness: 0.3, envMapIntensity: 1.5 }),
  amber: new THREE.MeshStandardMaterial({ color: '#ff8a1a', emissive: '#ff6a00', emissiveIntensity: 0.35, roughness: 0.3 }),
  disc: new THREE.MeshStandardMaterial({ color: '#6a6c70', roughness: 0.45, metalness: 0.9 }),
  caliper: new THREE.MeshStandardMaterial({ color: '#b0141a', roughness: 0.4, metalness: 0.3 }),
  lens: new THREE.MeshStandardMaterial({ color: '#dfe6ee', roughness: 0.05, metalness: 1, envMapIntensity: 2 }),
};

const BLOB_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const BLOB_MAT = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 64, 4, 32, 64, 64); g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.55, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.save(); x.scale(1, 1); x.fillRect(0, 0, 64, 128); x.restore(); const t = new THREE.CanvasTexture(c); return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, color: '#000000', opacity: 0.8 }); })();
export { BLOB_GEO, BLOB_MAT };
// ------------------------------------------------------------------ helpers
const pl = (pts, u) => { // piecewise linear on [[u,v],...]
  if (u <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (u <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * (u - a) / (b - a); }
  return pts[pts.length - 1][1];
};
const se = (t, n) => Math.sign(t) * Math.pow(Math.abs(t), 2 / n);
const RB = (w, h, d, x, y, z, r = 0.04, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01)).translate(x, y, z);
const clean = (g) => { g = g.index ? g : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g.index ? g.toNonIndexed() : g; };
const merge = (arr) => mergeGeometries(arr.map(clean));

// ------------------------------------------------------------------ body profiles (metres, u: -1 rear .. +1 front)
const PROF = {
  sedan: { yb: [[-1, 0.42], [-0.9, 0.3], [0.88, 0.3], [1, 0.4]], belt: [[-1, 0.84], [-0.9, 0.94], [-0.6, 0.96], [0.45, 0.92], [0.85, 0.82], [1, 0.64]], wf: [[-1, 0.84], [-0.88, 0.97], [0.7, 1], [0.93, 0.92], [1, 0.8]], gh: [-0.66, -0.36, 0.1, 0.42], roofW: 0.74, n: 5 },
  taxi: { yb: [[-1, 0.42], [-0.9, 0.32], [0.88, 0.32], [1, 0.42]], belt: [[-1, 0.84], [-0.86, 0.92], [0.5, 0.92], [0.86, 0.88], [1, 0.7]], wf: [[-1, 0.88], [-0.9, 0.98], [0.8, 1], [1, 0.9]], gh: [-0.56, -0.42, 0.18, 0.36], roofW: 0.8, n: 6 },
  sports: { yb: [[-1, 0.38], [-0.9, 0.24], [0.88, 0.24], [1, 0.3]], belt: [[-1, 0.7], [-0.85, 0.78], [-0.4, 0.8], [0.3, 0.72], [0.8, 0.62], [1, 0.48]], wf: [[-1, 0.86], [-0.7, 1.0], [-0.3, 0.98], [0.5, 0.96], [0.92, 0.9], [1, 0.76]], gh: [-0.8, -0.28, -0.02, 0.46], roofW: 0.66, n: 4 },
  police: { yb: [[-1, 0.52], [-0.93, 0.4], [0.9, 0.4], [1, 0.5]], belt: [[-1, 1.1], [-0.94, 1.15], [0.4, 1.14], [0.8, 1.06], [1, 0.9]], wf: [[-1, 0.93], [-0.94, 0.99], [0.85, 1], [1, 0.91]], gh: [-0.95, -0.88, 0.2, 0.46], roofW: 0.86, n: 6 },
  van: { yb: [[-1, 0.42], [-0.95, 0.34], [0.92, 0.34], [1, 0.42]], belt: [[-1, 1.15], [0.7, 1.15], [0.9, 1.05], [1, 0.9]], wf: [[-1, 0.97], [0.85, 1], [1, 0.92]], gh: [-0.99, -0.98, 0.6, 0.8], roofW: 0.94, n: 8 },
};
PROF.suv = { ...PROF.police }; PROF.army = { ...PROF.police, belt: [[-1, 1.05], [-0.94, 1.1], [0.5, 1.1], [0.85, 1.05], [1, 0.9]], n: 6 };
PROF.hatch = { yb: [[-1, 0.44], [-0.9, 0.32], [0.86, 0.32], [1, 0.42]], belt: [[-1, 0.94], [-0.92, 0.99], [0.4, 0.95], [0.82, 0.84], [1, 0.66]], wf: [[-1, 0.9], [-0.9, 0.98], [0.7, 1], [0.93, 0.92], [1, 0.8]], gh: [-0.93, -0.84, 0.18, 0.5], roofW: 0.8, n: 5 };
PROF.muv = { yb: [[-1, 0.48], [-0.93, 0.38], [0.9, 0.38], [1, 0.48]], belt: [[-1, 1.02], [-0.94, 1.07], [0.45, 1.04], [0.82, 0.93], [1, 0.76]], wf: [[-1, 0.93], [-0.94, 0.99], [0.82, 1], [1, 0.9]], gh: [-0.95, -0.9, 0.3, 0.52], roofW: 0.86, n: 6 };
PROF.super = { ...PROF.sports, yb: [[-1, 0.34], [-0.9, 0.2], [0.88, 0.2], [1, 0.26]], belt: [[-1, 0.66], [-0.85, 0.72], [-0.4, 0.74], [0.3, 0.66], [0.8, 0.56], [1, 0.42]] };

function loftLower(L, W, P, S = 44, K = 30) {
  const pos = [], idx = [];
  for (let s = 0; s <= S; s++) {
    const u = -1 + 2 * s / S, z = u * L / 2;
    const yb = pl(P.yb, u), yt = pl(P.belt, u), a = W / 2 * pl(P.wf, u);
    const yc = (yb + yt) / 2, b = (yt - yb) / 2;
    for (let k = 0; k <= K; k++) { const t = -Math.PI / 2 + k / K * Math.PI * 2; pos.push(a * se(Math.cos(t), P.n), yc + b * se(Math.sin(t), P.n), z); }
  }
  const R = K + 1;
  for (let s = 0; s < S; s++) for (let k = 0; k < K; k++) { const a = s * R + k, b = a + R; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  // end caps
  const base = pos.length / 3;
  for (const [s, flip] of [[0, true], [S, false]]) {
    const u = -1 + 2 * s / S; const c = pos.length / 3; pos.push(0, (pl(P.yb, u) + pl(P.belt, u)) / 2, u * L / 2 * 1.002);
    for (let k = 0; k < K; k++) { const a = s * R + k; if (flip) idx.push(c, a, a + 1); else idx.push(c, a + 1, a); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // fix seam normals: cap verts
  return g;
}
// greenhouse: geometry groups [0: paint roof + A/C pillars, 1: glass, 2: black B-pillar / window seal]
function loftCabin(L, W, H, P, S = 44, type = 'sedan') {
  const [u0, u1, u2, u3] = P.gh; const pos = [], idx = [];
  const K = 12; // section points: 0 = left base, 1..11 arc, 12 = right base
  const ramp = (u) => u < u1 ? (u - u0) / (u1 - u0) : u > u2 ? (u3 - u) / (u3 - u2) : 1;
  for (let s = 0; s <= S; s++) {
    const u = u0 + (u3 - u0) * s / S, z = u * L / 2;
    const belt = pl(P.belt, u) - 0.07, a = W / 2 * pl(P.wf, u);
    const rp = Math.max(0.0, Math.min(1, ramp(u))); const rs = Math.sqrt(rp);
    const top = belt + (H - belt) * (0.08 + 0.92 * rs);
    const wb = a * 0.86, wt = a * P.roofW * (0.85 + 0.15 * rs);
    const rr = Math.min(0.14, (top - belt) * 0.5);
    pos.push(-wb, belt, z);
    for (let k = 0; k <= 10; k++) { const t = Math.PI - k / 10 * Math.PI; const ex = Math.cos(t), ey = Math.sin(t); pos.push(ex * wt, top - rr + se(ey, 4) * rr, z); }
    pos.push(wb, belt, z);
  }
  const twoDoor = type === 'sports' || type === 'super';
  const cPil = type === 'hatch' ? 0.2 : type === 'suv' || type === 'police' || type === 'army' ? 0.1 : type === 'muv' || type === 'van' ? 0.06 : type === 'taxi' ? 0.12 : 0.08;
  const uB = twoDoor ? 9 : u1 + (u2 - u1) * (type === 'hatch' ? 0.5 : 0.46), bW = (u3 - u0) * 0.035;
  const uC2 = type === 'muv' || type === 'suv' || type === 'police' || type === 'van' ? u1 + (u2 - u1) * 0.08 : 9; // rear quarter-glass split
  const R = K + 1, roofI = [], glassI = [], blackI = [];
  for (let s = 0; s < S; s++) {
    const um = u0 + (u3 - u0) * (s + 0.5) / S; const roof = um > u1 + 0.01 && um < u2 - 0.01;
    for (let k = 0; k < K; k++) {
      const a = s * R + k, b = a + R; const tri = [a, b, a + 1, a + 1, b, b + 1];
      const side = k === 0 || k === K - 1, edge = k === 1 || k === K - 2;
      let dst;
      if (!side && !edge) dst = roof ? roofI : glassI;           // roof panel / windscreen + rear glass
      else if (edge) dst = roofI;                                // roof rail + A/C pillars (body colour)
      else if (um < u0 + cPil || um > u3 - (u3 - u2) * 0.22) dst = roofI; // thick C pillar / A-pillar base
      else if (Math.abs(um - uB) < bW || Math.abs(um - uC2) < bW * 0.6) dst = blackI;   // gloss-black B pillar
      else dst = glassI;
      dst.push(...tri);
    }
  }
  for (const s of [0, S]) { const c = pos.length / 3; const o = s * R; pos.push(0, pl(P.belt, s ? u3 : u0), (s ? u3 : u0) * L / 2); for (let k = 0; k < K; k++) glassI.push(c, o + k + (s ? 1 : 0), o + k + (s ? 0 : 1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex([...roofI, ...glassI, ...blackI]); g.addGroup(0, roofI.length, 0); g.addGroup(roofI.length, glassI.length, 1); g.addGroup(roofI.length + glassI.length, blackI.length, 2); g.computeVertexNormals();
  return g;
}
// x of the lower-body surface at (u, y)
function surfX(P, W, u, y) {
  const yb = pl(P.yb, u), yt = pl(P.belt, u), a = W / 2 * pl(P.wf, u), yc = (yb + yt) / 2, b = (yt - yb) / 2;
  const v = Math.min(0.999, Math.abs((y - yc) / b)); const si = Math.pow(v, P.n / 2); const co = Math.sqrt(1 - si * si);
  return a * Math.pow(co, 2 / P.n);
}

// ------------------------------------------------------------------ wheels
const wheelCache = {};
function wheelGeos(r, w, spokes = 5) {
  const key = r + ':' + w + ':' + spokes; if (wheelCache[key]) return wheelCache[key];
  // tyre via lathe (axis = Y, rotated to X)
  const pr = [], rim = r * 0.64;
  for (let i = 0; i <= 12; i++) { const t = i / 12 * Math.PI; const y = -Math.cos(t) * w / 2; const x = rim + (r - rim) * (0.55 + 0.45 * Math.sin(t)); pr.push(new THREE.Vector2(x, y)); }
  pr.unshift(new THREE.Vector2(rim * 0.98, -w / 2)); pr.push(new THREE.Vector2(rim * 0.98, w / 2));
  const tyre = new THREE.LatheGeometry(pr, 22).rotateZ(Math.PI / 2);
  // rim: dish + spokes + hub, face at +x
  const parts = [new THREE.CylinderGeometry(rim, rim, w * 0.8, 20, 1, true).rotateZ(Math.PI / 2), new THREE.CylinderGeometry(rim * 0.98, rim * 0.98, 0.02, 20).rotateZ(Math.PI / 2).translate(-w * 0.1, 0, 0), new THREE.CylinderGeometry(rim * 0.22, rim * 0.26, 0.08, 10).rotateZ(Math.PI / 2).translate(w * 0.36, 0, 0)];
  for (let k = 0; k < spokes; k++) { const a = k / spokes * Math.PI * 2, thin = spokes === 10; parts.push(new THREE.BoxGeometry(0.035, rim * 0.8, rim * (thin ? 0.1 : 0.16)).translate(w * 0.32, rim * 0.5, 0).rotateZ(thin ? 0 : 0).rotateX(a + (thin ? (k % 2 ? 0.1 : -0.1) : 0))); }
  const rimG = merge(parts);
  const lip = new THREE.TorusGeometry(rim * 0.99, 0.012, 4, 24).rotateY(Math.PI / 2).translate(w * 0.38, 0, 0);
  return (wheelCache[key] = { tyre, rim: rimG, lip });
}
function makeWheel(r, w, side, steel, brakes = false, sport = false) {
  const G = wheelGeos(r, w, steel ? 8 : 10);
  const grp = new THREE.Group();
  const t = new THREE.Mesh(G.tyre, CM.rubber); t.castShadow = true; grp.add(t);
  const rg = new THREE.Group(); const rm = new THREE.Mesh(G.rim, steel ? CM.trim : CM.alloy); rg.add(rm); rg.add(new THREE.Mesh(G.lip, CM.chrome));
  grp.add(rg);
  if (brakes && !steel) { // static (non-spinning) brake disc + calliper behind the spokes
    const bg = new THREE.Group(); const rim = r * 0.64;
    bg.add(new THREE.Mesh(G.disc || (G.disc = new THREE.CylinderGeometry(rim * 0.8, rim * 0.8, 0.025, 20).rotateZ(Math.PI / 2).translate(w * 0.12, 0, 0)), CM.disc));
    bg.add(new THREE.Mesh(G.cal || (G.cal = RB(0.05, rim * 0.5, rim * 0.28, w * 0.16, rim * 0.52, -rim * 0.3, 0.02).rotateX(-0.5)), sport ? CM.caliper : CM.trim));
    grp.add(bg);
  }
  if (side < 0) grp.scale.x = -1;
  return grp;
}

// ------------------------------------------------------------------ body geometry cache per type
const bodyCache = {};
function carGeos(key, s) {
  if (bodyCache[key]) return bodyCache[key];
  const type = s.base || key;
  const L = s.len, W = s.wid, H = s.h, P = PROF[type] || PROF.sedan;
  const lower = loftLower(L, W, P), cabin = loftCabin(L, W, H, P, 44, type);
  const beltF = pl(P.belt, 0.95), aF = W / 2 * pl(P.wf, 0.95), zF = L / 2 * 0.985, zR = -L / 2 * 0.985;
  const trim = [], lights = [], tails = [], chrome = [], plate = [];
  // bumpers
  const wF = W * pl(P.wf, 0.97) * 0.97, wR = W * pl(P.wf, -0.97) * 0.97, ybF = pl(P.yb, 0.96), ybR = pl(P.yb, -0.96);
  trim.push(RB(wF, 0.2, 0.22, 0, ybF + 0.1, L / 2 - 0.1, 0.08), RB(wR, 0.2, 0.22, 0, ybR + 0.1, -L / 2 + 0.1, 0.08));
  // grille + intake
  trim.push(RB(W * 0.5, (beltF - 0.5) * 0.55, 0.06, 0, 0.5 + (beltF - 0.5) * 0.45, zF - 0.02, 0.02));
  // side skirts
  trim.push(RB(0.06, 0.12, L * 0.5, W / 2 * 0.97, 0.34, 0, 0.03), RB(0.06, 0.12, L * 0.5, -W / 2 * 0.97, 0.34, 0, 0.03));
  // mirrors
  const mz = (P.gh[3] - 0.04) * L / 2, my = pl(P.belt, P.gh[3]) + 0.12;
  const mx = W / 2 * pl(P.wf, P.gh[3]) * 0.86 + 0.13; const mirrors = [RB(0.2, 0.13, 0.1, mx, my, mz, 0.04), RB(0.2, 0.13, 0.1, -mx, my, mz, 0.04)];
  // lights
  const ly = beltF - 0.1;
  lights.push(RB(aF * 0.42, 0.11, 0.08, aF * 0.6, ly, zF - 0.03, 0.04), RB(aF * 0.42, 0.11, 0.08, -aF * 0.6, ly, zF - 0.03, 0.04));
  const ty = pl(P.belt, -0.95) - 0.12, aR = W / 2 * pl(P.wf, -0.95);
  tails.push(RB(aR * 0.5, 0.13, 0.06, aR * 0.62, ty, zR + 0.02, 0.03), RB(aR * 0.5, 0.13, 0.06, -aR * 0.62, ty, zR + 0.02, 0.03));
  plate.push(RB(0.52, 0.12, 0.03, 0, 0.42, L / 2 + 0.05, 0.01), RB(0.52, 0.12, 0.03, 0, ty - 0.14, -L / 2 - 0.0, 0.01));
  chrome.push(new THREE.CylinderGeometry(0.035, 0.035, 0.18, 8).rotateX(Math.PI / 2).translate(-W * 0.3, 0.3, -L / 2 - 0.02));
  // wheel arch liners
  const wz = L * (type === 'van' ? 0.34 : 0.33), wr = Math.min(0.46, (type === 'van' || type === 'police' || type === 'suv' || type === 'muv' ? 0.4 : type === 'army' ? 0.46 : type === 'sports' || type === 'super' ? 0.36 : type === 'hatch' ? 0.3 : 0.33) * (0.85 + 0.15 * L / 4.4));
  for (const z of [wz, -wz]) for (const sx of [-1, 1]) trim.push(new THREE.TorusGeometry(wr + 0.06, 0.05, 5, 12, Math.PI).rotateY(Math.PI / 2).translate(sx * W / 2 * 0.985, wr, z));
  // ---- realism details: panel gaps, handles, lamp internals, grille slats, wipers, antenna, rails
  const gaps = [], lens = [], amber = [];
  const [g0, g1, g2, g3] = P.gh, two = type === 'sports' || type === 'super';
  const uB = two ? null : g1 + (g2 - g1) * (type === 'hatch' ? 0.5 : 0.46);
  const uF = Math.min(g3 - 0.02, 0.47), uR = two || type === 'van' ? null : Math.max(-0.52, g0 + 0.3);
  const vline = (u, y0, y1, mat = gaps, th = 0.007) => { const N = 5; for (let i = 0; i < N; i++) { const ya = y0 + (y1 - y0) * i / N, yb2 = y0 + (y1 - y0) * (i + 1) / N, ym = (ya + yb2) / 2; for (const sx of [-1, 1]) mat.push(new THREE.BoxGeometry(th, yb2 - ya + 0.004, 0.012).translate(sx * (surfX(P, W, u, ym) + 0.002), ym, u * L / 2)); } };
  const doorBot = (u) => pl(P.yb, u) + 0.1, doorTop = (u) => pl(P.belt, u) - 0.075;
  for (const u of [uF, uB, uR]) if (u != null) vline(u, doorBot(u), doorTop(u));
  if (two) vline(g1 + (g2 - g1) * 0.25, doorBot(g1 + 0.2), doorTop(g1 + 0.2));
  // bottom door edge line
  { const ua = uR ?? (two ? g1 + (g2 - g1) * 0.25 : uB), N = 8; for (let i = 0; i < N; i++) { const u = ua + (uF - ua) * (i + 0.5) / N, y = doorBot(u); for (const sx of [-1, 1]) gaps.push(new THREE.BoxGeometry(0.008, 0.008, (uF - ua) * L / 2 / N + 0.004).translate(sx * (surfX(P, W, u, y) + 0.002), y, u * L / 2)); } }
  // door handles (chrome, flush)
  for (const u of [uB != null ? uB + 0.08 : (g1 + (g2 - g1) * 0.25) + 0.08, uR != null ? uR + 0.08 : null]) if (u != null) { const y = pl(P.belt, u) - 0.15; for (const sx of [-1, 1]) chrome.push(RB(0.03, 0.035, 0.17, sx * (surfX(P, W, u, y) + 0.008), y, u * L / 2, 0.012)); }
  // window belt chrome strip following the beltline
  { const ua = g0 + 0.03, ub = g3 - 0.06, N = 8; for (let i = 0; i < N; i++) { const u = ua + (ub - ua) * (i + 0.5) / N, a2 = W / 2 * pl(P.wf, u) * 0.86, y = pl(P.belt, u) - 0.065; for (const sx of [-1, 1]) chrome.push(new THREE.BoxGeometry(0.014, 0.016, (ub - ua) * L / 2 / N + 0.01).translate(sx * (a2 + 0.004), y, u * L / 2)); } }
  // headlamp bezel + projector lenses + LED DRL
  for (const sx of [-1, 1]) {
    chrome.push(RB(aF * 0.47, 0.145, 0.06, sx * aF * 0.6, ly, zF - 0.055, 0.05));
    for (const o of [-0.1, 0.1]) lens.push(new THREE.CylinderGeometry(0.036, 0.04, 0.03, 12).rotateX(Math.PI / 2).translate(sx * aF * (0.6 + o * (0.42 / 0.2) * 0.2), ly + 0.005, zF + 0.015));
    lights.push(RB(aF * 0.44, 0.022, 0.03, sx * aF * 0.6, ly - 0.072, zF - 0.012, 0.01));
    amber.push(RB(0.035, 0.03, 0.08, sx * (surfX(P, W, 0.8, beltF - 0.12) + 0.01), beltF - 0.12, 0.8 * L / 2, 0.01)); // side repeater
  }
  // grille: chrome surround, slats, badge
  { const gy = 0.5 + (beltF - 0.5) * 0.45, gh2 = Math.max(0.1, (beltF - 0.5) * 0.55), gw = W * 0.5;
    chrome.push(RB(gw + 0.04, 0.02, 0.04, 0, gy + gh2 / 2, zF, 0.008), RB(gw + 0.04, 0.02, 0.04, 0, gy - gh2 / 2, zF, 0.008));
    for (let i = 1; i < 4; i++) chrome.push(RB(gw * 0.96, 0.01, 0.025, 0, gy - gh2 / 2 + gh2 * i / 4, zF + 0.005, 0.004));
    chrome.push(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 16).rotateX(Math.PI / 2).translate(0, gy, zF + 0.03)); }
  // lower intake + fog lamps
  trim.push(RB(W * 0.55, 0.09, 0.04, 0, ybF + 0.1, L / 2 + 0.012, 0.03));
  for (const sx of [-1, 1]) { chrome.push(new THREE.CylinderGeometry(0.048, 0.048, 0.02, 14).rotateX(Math.PI / 2).translate(sx * W * 0.36, ybF + 0.1, L / 2 + 0.01)); lens.push(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 12).rotateX(Math.PI / 2).translate(sx * W * 0.36, ybF + 0.1, L / 2 + 0.018)); }
  // tail lamp wrap-around + boot chrome strip + reflectors
  for (const sx of [-1, 1]) { tails.push(RB(0.04, 0.12, 0.24, sx * (surfX(P, W, -0.92, ty) + 0.005), ty, -0.92 * L / 2, 0.015)); tails.push(RB(0.12, 0.03, 0.03, sx * W * 0.36, ybR + 0.14, -L / 2 - 0.0, 0.01)); }
  chrome.push(RB(aR * 0.5, 0.025, 0.02, 0, ty - 0.02, zR - 0.005, 0.008));
  // wipers, shark-fin antenna, roof rails, rear wiper
  const wy = pl(P.belt, g3) - 0.02, wzz = g3 * L / 2 - 0.08;
  for (const sx of [-1, 1]) { const wg = RB(W * 0.34, 0.016, 0.022, 0, 0, 0, 0.006); wg.rotateZ(sx * 0.1).translate(sx * W * 0.17 - W * 0.05, wy, wzz); trim.push(wg); }
  trim.push(RB(0.06, 0.07, 0.17, 0, H + 0.025, (g1 + 0.06) * L / 2, 0.03));
  if (type === 'suv' || type === 'muv' || type === 'army') for (const sx of [-1, 1]) trim.push(RB(0.035, 0.05, (g2 - g1) * L / 2 * 0.95, sx * W / 2 * pl(P.wf, 0) * P.roofW * 0.8, H + 0.035, (g1 + g2) / 4 * L, 0.015));
  if (type === 'hatch' || type === 'suv' || type === 'muv') trim.push(RB(0.32, 0.016, 0.022, 0.05, pl(P.belt, g0) + (H - pl(P.belt, g0)) * 0.35, g0 * L / 2 + 0.06, 0.006).rotateZ(0.25));
  // mirror stalks
  for (const sx of [-1, 1]) trim.push(RB(0.12, 0.05, 0.08, sx * (mx - 0.1), my - 0.04, mz + 0.01, 0.02));
  // interior hint (dark box under glass so cabin isn't hollow)
  const interior = RB(W * 0.82, 0.3, L * (P.gh[3] - P.gh[0]) * 0.45, 0, pl(P.belt, 0) - 0.05, (P.gh[0] + P.gh[3]) / 4 * L, 0.05);
  const res = { lower, cabin, trim: merge(trim), mirrors: merge(mirrors), lights: merge(lights), tails: merge(tails), chrome: merge(chrome), plate: merge(plate), gaps: merge(gaps), lens: merge(lens), amber: merge(amber), interior, wz, wr };
  return (bodyCache[key] = res);
}

// ------------------------------------------------------------------ public: build model
export function buildCar(type, s, color, LIGHT_MAT, TAIL_MAT, SIREN) {
  const grp = new THREE.Group(); const body = new THREE.Group(); grp.add(body);
  const paints = [], glasses = [], wheels = []; const base = s.base || type; let rider = null;
  const add = (geo, mat, cast = true, tgt = body) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = false; tgt.add(m); return m; };
  const ctx = { s, color, body, add, paints, glasses, wheels, LIGHT_MAT, TAIL_MAT, grp };
  const vk = modelKeyFor(type, s, color, !!s._stable); let vm = null, pending = null;
  if (vk && vmReady(vk)) vm = buildFromModel(vk, s, color, grp, body); else if (vk) { vmLoad(vk); pending = vk; }
  if (vm) {
    paints.push(...vm.paints); wheels.push(...vm.wheels);
    if (base === 'rickshaw' || base === 'erick') { rider = makeRider(s, 'auto'); rider.position.set(0, base === 'erick' ? 0.42 : 0.55, s.len * 0.1); }
    else if (base === 'bike' || base === 'scooter') { rider = makeRider(s, base); rider.position.set(0, 0, base === 'scooter' ? -0.12 : -0.05); }
    else if (base === 'tractor' && !s.jcb && !s.roller) { rider = makeRider(s, 'farmer'); rider.position.set(0, 0.9, -s.len * 0.12 - (s.trolley ? -s.len * 0.18 : 0)); }
    if (s.beacon) { add(new THREE.SphereGeometry(0.09, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0.25, vm.h, 0.05 * s.len), SIREN.red, false); add(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 16).translate(0.25, vm.h - 0.04, 0.05 * s.len), CM.chrome, false); }
    if (s.roofSign && type !== 'taxi') add(RB(0.5, 0.16, 0.28, 0, vm.h + 0.06, -0.05 * s.len, 0.03), paintMat('#ffd60a'));
  }
  else if (base === 'rickshaw') { buildRickshaw(s, color, body, add, paints, wheels, LIGHT_MAT, TAIL_MAT, grp); rider = makeRider(s, 'auto'); rider.position.set(0, 0.62, s.len * 0.1); }
  else if (base === 'bus') buildBus(s, color, body, add, paints, glasses, wheels, LIGHT_MAT, TAIL_MAT, grp);
  else if (base === 'bike' || base === 'scooter') { buildTwoWheeler(ctx); rider = makeRider(s, base); rider.position.set(0, 0, base === 'scooter' ? -0.12 : -0.05); }
  else if (base === 'erick') { buildErick(ctx); rider = makeRider(s, 'auto'); rider.position.set(0, 0.42, s.len * 0.12); }
  else if (base === 'truck') buildTruck(ctx);
  else if (base === 'tempo') buildTempo(ctx);
  else if (base === 'tractor') { buildTractor(ctx); rider = makeRider(s, 'farmer'); rider.position.set(0, 0.9, -s.len * 0.12 - (s.trolley ? -s.len * 0.18 : 0)); }
  else {
    const g = carGeos(type, s);
    const dirt = s.commercial ? 0.25 + Math.random() * 0.45 : Math.random() < 0.6 ? Math.random() * 0.35 : 0;
    const pm = wearPaint(paintMat(color), dirt), tm = s.twoTone ? wearPaint(paintMat(s.twoTone), dirt) : pm;
    paints.push(add(g.lower, pm));
    const cab = add(g.cabin, [tm, CM.glass, CM.pillar]); paints.push(cab); glasses.push(cab);
    add(g.trim, CM.trim); add(g.mirrors, pm); add(g.lights, LIGHT_MAT, false); add(g.tails, TAIL_MAT, false); add(g.chrome, CM.chrome, false); add(g.plate, plateMat(s), false); add(g.interior, CM.interior, false); add(g.gaps, CM.gap, false); add(g.lens, CM.lens, false); add(g.amber, CM.amber, false);
    if (s.stripe) for (const sx of [-1, 1]) add(RB(0.03, 0.2, s.len * 0.8, sx * (s.wid / 2 + 0.005), 0.72 + (base === 'van' ? 0.25 : 0), 0, 0.01).toNonIndexed(), paintMat(s.stripe), false);
    if (s.decal) for (const sx of [-1, 1]) { const d = add(new THREE.PlaneGeometry(s.len * 0.42, 0.34).rotateY(sx * Math.PI / 2).translate(sx * (s.wid / 2 + 0.02), 1.15, -s.len * 0.08), decalMat(s.decal, s.stripe || '#c8202a'), false); d.renderOrder = 1; }
    if (s.roofSign) add(RB(0.5, 0.16, 0.28, 0, s.h + 0.08, -0.05 * s.len, 0.03), paintMat('#ffd60a'));
    if (s.beacon) add(new THREE.SphereGeometry(0.09, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0.25, s.h, 0.05 * s.len), SIREN.red, false);
    if (s.offroad) { add(RB(0.7, 0.7, 0.22, 0, 1.05, -s.len / 2 - 0.12, 0.2), CM.rubber); add(RB(s.wid * 0.9, 0.08, 0.12, 0, 0.55, s.len / 2 + 0.06, 0.03), CM.trim); for (const sx of [-1, 1]) add(RB(0.08, 0.06, s.len * 0.5, sx * (s.wid / 2 + 0.04), 0.42, 0, 0.02), CM.trim, false); }
    if (s.snorkel) { add(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 8).translate(s.wid / 2 + 0.05, s.h - 0.35, s.len * 0.22), CM.trim, false); add(RB(0.14, 0.12, 0.2, s.wid / 2 + 0.05, s.h + 0.12, s.len * 0.22, 0.03), CM.trim, false); add(RB(s.wid * 0.8, 0.05, s.len * 0.4, 0, s.h + 0.1, -s.len * 0.1, 0.02), CM.trim); }
    if (s.beacon) { add(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 12).translate(0.32, s.h + 0.06, 0.05 * s.len), CM.chrome, false); }
    if (base === 'sports') { const sy = pl(PROF.sports.belt, -0.92); add(RB(s.wid * 0.86, 0.04, 0.3, 0, sy + 0.18, -s.len / 2 + 0.22, 0.02), CM.trim); for (const sx of [-0.3, 0.3]) add(RB(0.04, 0.2, 0.08, sx * s.wid, sy + 0.08, -s.len / 2 + 0.24, 0.01), CM.trim, false); }
    if (base === 'army') { add(RB(s.wid * 0.9, 0.06, s.len * 0.45, 0, s.h + 0.02, -s.len * 0.2, 0.03), paintMat('#3a4218')); }
    for (const z of [g.wz, -g.wz]) for (const sx of [-1, 1]) { const w = makeWheel(g.wr, 0.2 + s.wid * 0.025, sx, base === 'van' || base === 'army' || base === 'taxi', !CHEAP, base === 'sports' || base === 'super' || s.hp >= 250); w.position.set(sx * (s.wid / 2 - 0.125), g.wr, z); w.userData.front = z > 0; w.userData.r = g.wr; grp.add(w); wheels.push(w); }
  }
  if (rider) { body.add(rider); rider.visible = false; }
  const blob = new THREE.Mesh(BLOB_GEO, BLOB_MAT); blob.scale.set(s.wid * 1.25, 1, s.len * 1.12); blob.position.y = 0.03; blob.renderOrder = 1; grp.add(blob);
  let siren = null;
  if (s.siren) {
    siren = new THREE.Group(); const two = base === 'bike';
    const A = s.siren === 'amb' ? SIREN.blue : SIREN.red, B = s.siren === 'fire' ? SIREN.red : SIREN.blue;
    const r = new THREE.Mesh(RB(two ? 0.1 : 0.48, 0.12, two ? 0.1 : 0.26, two ? -0.12 : -0.27, 0.08, 0, 0.04), A); const b = new THREE.Mesh(RB(two ? 0.1 : 0.48, 0.12, two ? 0.1 : 0.26, two ? 0.12 : 0.27, 0.08, 0, 0.04), B);
    siren.add(r, b); if (!two) siren.add(new THREE.Mesh(RB(1.1, 0.08, 0.3, 0, 0, 0, 0.03), CM.trim));
    const SH = vm ? vm.h : s.h; const sy = vm && base !== 'bike' ? SH - 0.04 : base === 'truck' ? SH * 0.92 : base === 'bike' ? 0.95 : s.h + 0.04; const sz = base === 'truck' ? s.len / 2 - 1.2 : base === 'bike' ? -0.85 : base === 'tempo' ? s.len * 0.18 : -0.05 * s.len;
    siren.position.set(0, sy, sz); body.add(siren);
  }
  // LOD set: small parts hidden when the car is far away (saves ~12-18 draw calls per distant car)
  const detail = [], DET = new Set([CM.chrome, CM.interior, CM.alloy, CM.trim, CM.gap, CM.lens, CM.amber, CM.disc, CM.caliper]);
  grp.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && (DET.has(o.material) || o.material.userData?.plate) && o.parent !== siren && !(rider && isChild(o, rider))) detail.push(o); });
  for (const w of wheels) for (const c of w.children) if (c.isGroup) detail.push(c);
  return { grp, body, wheels, siren, paints, glasses, detail, rider, base, vm: vm ? vk : null, pending, door: vm?.door || null, lodGrp: vm?.lod || null };
}
const isChild = (o, p) => { while (o) { if (o === p) return true; o = o.parent; } return false; };

// ------------------------------------------------------------------ Indian number plates (DL series; commercial = yellow)
const plateCache = new Map();
function plateMat(s) {
  const com = s.commercial === 1 || (s.commercial && Math.random() < s.commercial); const ev = !!s.ev; const gov = !!s.govt;
  const k = (com ? 'c' : 'p') + (ev ? 'e' : '') + (gov ? 'g' : '') + ((Math.random() * 6) | 0);
  if (plateCache.has(k)) return plateCache.get(k);
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.fillStyle = ev ? '#1f8a3a' : com ? '#f2c80f' : '#f4f4ef'; x.fillRect(0, 0, 256, 64);
  x.strokeStyle = '#111'; x.lineWidth = 4; x.strokeRect(3, 3, 250, 58);
  x.fillStyle = '#2a4aa8'; x.fillRect(6, 6, 22, 52); x.fillStyle = '#fff'; x.font = '700 11px sans-serif'; x.textAlign = 'center'; x.fillText('IND', 17, 52);
  const L2 = 'ABCDEFGHJKLMNPRSTUVWXYZ', R = (n) => L2[(Math.random() * L2.length) | 0];
  const dist = gov ? 'DL 1' : 'DL ' + (1 + ((Math.random() * 12) | 0)), ser = com ? (Math.random() < 0.5 ? 'R' : 'G') : ['C', 'S', 'Y', 'Z', 'V'][(Math.random() * 5) | 0];
  const txt = `${dist}${ser} ${R()}${R()} ${String(1000 + ((Math.random() * 8999) | 0))}`;
  x.fillStyle = ev ? (com ? '#f2c80f' : '#fff') : '#111'; x.font = '700 30px "DejaVu Sans Mono", monospace'; x.textAlign = 'center'; x.fillText(txt, 142, 44);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 }); m.userData.plate = true; plateCache.set(k, m); return m;
}
const decalCache = new Map();
function decalMat(text, col) {
  const k = text + col; if (decalCache.has(k)) return decalCache.get(k);
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d');
  x.fillStyle = col; x.font = '800 70px Rajdhani, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 52);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }); decalCache.set(k, m); return m;
}

// ------------------------------------------------------------------ riders (for two/three-wheelers & tractors; visible only when driven)
const skinM = new THREE.MeshStandardMaterial({ color: '#b07a52', roughness: 0.7 });
const riderMats = {};
const RM = (c) => riderMats[c] || (riderMats[c] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
function makeRider(s, kind) {
  const r = new THREE.Group(); const shirts = ['#f2f2f2', '#3a5a8a', '#8a2a2a', '#2a2a2a', '#c8a050', '#5a7a5a', '#e8d8b8'];
  const shirt = kind === 'auto' ? '#8a7a4a' : kind === 'farmer' ? '#f2f2ee' : shirts[(Math.random() * shirts.length) | 0];
  const pants = kind === 'farmer' ? '#f2f2ee' : kind === 'auto' ? '#8a7a4a' : ['#1f2a44', '#2a2a2a', '#5a4a3a'][(Math.random() * 3) | 0];
  const two = kind === 'bike' || kind === 'scooter';
  const seatY = two ? (kind === 'scooter' ? 0.72 : 0.8) : 0.45;
  const add = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; r.add(o); return o; };
  // hips/thighs forward, shins down
  for (const sx of [-1, 1]) {
    add(RB(0.15, 0.15, 0.46, sx * 0.13, seatY + 0.02, 0.18, 0.06), RM(pants));
    add(RB(0.13, two ? 0.48 : 0.42, 0.14, sx * (two ? 0.2 : 0.13), seatY - 0.22, 0.44, 0.05), RM(pants));
  }
  const lean = two ? (s.fairing ? 0.55 : 0.22) : 0.05;
  const torso = new THREE.Group(); torso.position.set(0, seatY + 0.08, 0); torso.rotation.x = lean; r.add(torso);
  const tadd = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; torso.add(o); return o; };
  tadd(RB(0.4, 0.56, 0.24, 0, 0.3, 0, 0.08), RM(shirt));
  tadd(new THREE.SphereGeometry(0.115, 12, 10).translate(0, 0.72, 0.02), skinM);
  if (two) tadd(new THREE.SphereGeometry(0.15, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62).translate(0, 0.74, 0.0), RM(['#111', '#f2f2f2', '#c8202a', '#2a4aa8'][(Math.random() * 4) | 0]));
  else if (kind === 'farmer') tadd(new THREE.TorusGeometry(0.11, 0.05, 6, 14).rotateX(Math.PI / 2).translate(0, 0.8, 0.02), RM(['#f2a020', '#f2f2f2', '#c8202a'][(Math.random() * 3) | 0]));
  else tadd(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.76, 0.02), RM('#1a1a1a'));
  for (const sx of [-1, 1]) { const a = tadd(RB(0.1, 0.1, 0.52, sx * 0.22, 0.46, 0.24, 0.04), RM(shirt)); a.rotation.x = -0.25; tadd(new THREE.SphereGeometry(0.05, 8, 6).translate(sx * 0.22, 0.38, 0.5), skinM); }
  return r;
}

// ------------------------------------------------------------------ two-wheelers
function buildTwoWheeler({ s, color, body, add, paints, wheels, LIGHT_MAT, TAIL_MAT, grp }) {
  const L = s.len, sc = s.base === 'scooter'; const pm = paintMat(color);
  const wr = sc ? 0.25 : s.cruiser || s.adv ? 0.34 : 0.32, wb = L * 0.62;
  for (const [z, f] of [[wb / 2, true], [-wb / 2, false]]) { const w = makeWheel(wr, sc ? 0.11 : 0.12, 1, false); w.position.set(0, wr, z); w.userData.front = f; w.userData.r = wr; grp.add(w); wheels.push(w); }
  if (sc) {
    // step-through scooter: front apron, floorboard, rear body, seat
    paints.push(add(RB(0.36, 0.72, 0.22, 0, 0.62, wb / 2 - 0.12, 0.1, 3), pm));
    add(RB(0.32, 0.08, 0.5, 0, 0.32, 0.02, 0.03), CM.trim);
    paints.push(add(RB(0.4, 0.38, 0.72, 0, 0.5, -0.3, 0.16, 3), pm));
    add(RB(0.3, 0.1, 0.62, 0, 0.74, -0.26, 0.05), CM.seat);
    add(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6).rotateZ(Math.PI / 2).translate(0, 1.02, wb / 2 - 0.16), CM.chrome, false);
    paints.push(add(RB(0.28, 0.16, 0.16, 0, 1.0, wb / 2 - 0.14, 0.06), pm));
    add(RB(0.14, 0.1, 0.04, 0, 0.98, wb / 2 - 0.05, 0.03), LIGHT_MAT, false); add(RB(0.16, 0.06, 0.04, 0, 0.6, -0.68, 0.02), TAIL_MAT, false);
    add(RB(0.03, 0.08, 0.3, 0, wr * 1.05, -wb / 2, 0.01), paintMat('#222'), false);
    add(RB(0.22, 0.05, 0.12, 0, 0.42, -0.7, 0.01), plateMat(s), false);
    if (s.box) paints.push(add(RB(0.48, 0.44, 0.42, 0, 1.02, -0.6, 0.04), paintMat(s.colors[0])));
  } else {
    // motorcycle: tank, engine block, seat, forks, headlamp, tail
    paints.push(add(RB(0.3, 0.24, 0.52, 0, 0.86, 0.12, 0.1, 3), pm));
    add(RB(0.26, 0.3, 0.42, 0, 0.5, 0.02, 0.06), CM.trim);
    add(new THREE.CylinderGeometry(0.11, 0.11, 0.28, 10).rotateZ(Math.PI / 2).translate(0, 0.42, 0.05), CM.alloy, false);
    add(RB(0.26, 0.1, 0.62, 0, s.cruiser ? 0.8 : 0.88, -0.34, 0.05), CM.seat);
    paints.push(add(RB(0.22, 0.12, 0.42, 0, 0.84, -0.66, 0.05), pm));
    for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 6).rotateX(-0.42).translate(sx * 0.09, 0.62, wb / 2 - 0.13), CM.chrome, false);
    add(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6).rotateZ(Math.PI / 2).translate(0, 1.02, wb / 2 - 0.32), CM.trim, false);
    add(new THREE.CylinderGeometry(s.cruiser ? 0.1 : 0.08, 0.08, 0.08, 14).rotateX(Math.PI / 2).translate(0, 0.94, wb / 2 - 0.08), LIGHT_MAT, false);
    add(RB(0.12, 0.06, 0.04, 0, 0.84, -0.88, 0.02), TAIL_MAT, false);
    add(new THREE.CylinderGeometry(0.04, 0.05, 0.7, 8).rotateX(Math.PI / 2).translate(0.16, 0.36, -0.42), CM.chrome, false); // exhaust
    add(RB(0.22, 0.12, 0.03, 0, 0.62, -0.9, 0.01), plateMat(s), false);
    if (s.fairing) paints.push(add(RB(0.42, 0.42, 0.5, 0, 0.82, wb / 2 - 0.2, 0.14, 3), pm));
    if (s.stripe) add(RB(0.32, 0.06, 0.54, 0, 0.98, 0.12, 0.02), paintMat(s.stripe), false);
    if (s.adv) add(RB(0.5, 0.3, 0.3, 0, 0.86, -0.72, 0.04), CM.trim);
  }
  // fender
  add(new THREE.TorusGeometry(wr + 0.04, 0.03, 4, 10, Math.PI * 0.7).rotateY(Math.PI / 2).rotateX(0.3).translate(0, wr, wb / 2), CM.trim, false);
}
// ------------------------------------------------------------------ e-rickshaw (Sonapur "toto")
function buildErick({ s, color, body, add, paints, wheels, LIGHT_MAT, TAIL_MAT, grp }) {
  const W = s.wid, L = s.len, H = s.h; const pm = paintMat(color);
  paints.push(add(RB(W, 0.3, L * 0.7, 0, 0.45, -L * 0.1, 0.06), pm));
  add(RB(W * 0.95, 0.08, L * 0.9, 0, H, -L * 0.04, 0.04), s.cargo ? paintMat('#2a2a2a') : paintMat('#e8e8e8'));
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) add(new THREE.CylinderGeometry(0.022, 0.022, H - 0.6, 6).translate(x * (W / 2 - 0.04), 0.6 + (H - 0.6) / 2, z > 0 ? L * 0.32 : -L * 0.44), CM.chrome, false);
  add(RB(0.06, 0.6, 0.06, 0, 0.75, L * 0.42, 0.02), CM.trim); // steering column
  add(new THREE.CylinderGeometry(0.016, 0.016, 0.6, 6).rotateZ(Math.PI / 2).translate(0, 1.05, L * 0.4), CM.chrome, false);
  paints.push(add(RB(W * 0.7, 0.42, 0.06, 0, 0.62, L * 0.47, 0.04), pm));
  add(RB(0.14, 0.1, 0.05, 0, 0.88, L * 0.49, 0.03), LIGHT_MAT, false);
  add(RB(W * 0.95, 0.65, 0.04, 0, H - 0.4, L * 0.4, 0.02), CM.glass, false);
  if (!s.cargo) { add(RB(W * 0.9, 0.14, 0.42, 0, 0.82, -L * 0.22, 0.05), CM.seat); add(RB(W * 0.9, 0.4, 0.08, 0, 1.08, -L * 0.42, 0.04), CM.seat); add(RB(W * 0.6, 0.14, 0.34, 0, 0.82, L * 0.12, 0.05), CM.seat); }
  else add(RB(W, 0.45, L * 0.5, 0, 0.82, -L * 0.2, 0.03), paintMat('#5a5a5a'));
  for (const sx of [-1, 1]) add(RB(0.1, 0.08, 0.04, sx * W * 0.38, 0.6, -L * 0.46, 0.02), TAIL_MAT, false);
  add(RB(0.4, 0.1, 0.03, 0, 0.5, -L * 0.46, 0.01), plateMat(s), false);
  const wr = 0.24;
  for (const [x, z, f] of [[0, L * 0.4, true], [W / 2 - 0.05, -L * 0.3, false], [-W / 2 + 0.05, -L * 0.3, false]]) { const w = makeWheel(wr, 0.1, x < 0 ? -1 : 1, true); w.position.set(x, wr, z); w.userData.front = f; w.userData.r = wr; grp.add(w); wheels.push(w); }
}
// ------------------------------------------------------------------ trucks (painted Indian lorry, tanker, tipper, container, fire tender)
const truckArt = new Map();
function truckArtMat(color) {
  if (truckArt.has(color)) return truckArt.get(color);
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = color; x.fillRect(0, 0, 512, 256);
  const band = ['#f2c80f', '#2a8a3a', '#c8202a', '#2a4aa8', '#ffffff']; for (let i = 0; i < 5; i++) { x.fillStyle = band[i]; x.fillRect(0, 186 + i * 8, 512, 8); }
  for (let i = 0; i < 16; i++) { x.fillStyle = band[i % 5]; x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 16, 26); x.lineTo(i * 32 + 32, 0); x.fill(); }
  x.fillStyle = '#fff'; x.strokeStyle = '#111'; x.lineWidth = 6; x.font = '800 54px Rajdhani, sans-serif'; x.textAlign = 'center';
  x.strokeText('HORN OK PLEASE', 256, 110); x.fillText('HORN OK PLEASE', 256, 110);
  x.font = '700 30px Rajdhani, sans-serif'; x.fillStyle = '#f2c80f'; x.fillText('Buri Nazar Wale Tera Muh Kaala', 256, 160);
  x.fillStyle = '#111'; x.font = '700 22px sans-serif'; x.fillText('USE DIPPER AT NIGHT', 256, 245);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }); truckArt.set(color, m); return m;
}
function buildTruck({ s, color, body, add, paints, glasses, wheels, LIGHT_MAT, TAIL_MAT, grp }) {
  const W = s.wid, L = s.len, H = s.h; const pm = paintMat(color); const cabL = 1.9, cabZ = L / 2 - cabL / 2;
  // chassis
  add(RB(W * 0.7, 0.3, L * 0.96, 0, 0.72, 0, 0.04), CM.trim);
  // cab (Indian lorries: rounded snub nose, painted)
  paints.push(add(RB(W, 1.35, cabL, 0, 1.55, cabZ, 0.22, 3), pm));
  const gl = add(RB(W * 0.92, 0.6, 0.06, 0, 2.0, L / 2 - 0.02, 0.03), CM.glass, false); glasses.push(gl);
  for (const sx of [-1, 1]) { add(RB(0.04, 0.5, 0.8, sx * W / 2, 1.98, cabZ, 0.02), CM.glass, false); add(RB(0.3, 0.12, 0.06, sx * (W / 2 - 0.3), 1.05, L / 2 + 0.01, 0.03), LIGHT_MAT, false); add(RB(0.08, 0.36, 0.06, sx * (W / 2 + 0.12), 2.1, L / 2 - 0.2, 0.02), CM.trim); }
  add(RB(W * 0.98, 0.26, 0.2, 0, 0.7, L / 2 + 0.05, 0.06), CM.chrome);
  add(RB(0.6, 0.15, 0.03, 0, 0.92, L / 2 + 0.07, 0.01), plateMat(s), false);
  paints.push(add(RB(W * 1.02, 0.32, cabL * 0.9, 0, 2.38, cabZ, 0.08), pm)); // roof visor
  const bedL = L - cabL - 0.15, bedZ = -L / 2 + bedL / 2;
  if (s.tanker) { const tk = add(new THREE.CylinderGeometry(W * 0.48, W * 0.48, bedL * 0.96, 18).rotateX(Math.PI / 2).scale(1, 0.9, 1).translate(0, 1.0 + W * 0.43, bedZ), paintMat(s.tanker)); paints.push(tk); add(RB(W * 0.5, 0.1, 0.5, 0, 2.15, bedZ, 0.03), CM.trim); }
  else if (s.container) { paints.push(add(RB(W, 2.6, bedL, 0, 2.3, bedZ, 0.04), paintMat(s.colors[(Math.random() * s.colors.length) | 0] || '#2a6ab8'))); for (let z = -bedL / 2 + 0.5; z < bedL / 2; z += 0.6) for (const sx of [-1, 1]) add(RB(0.03, 2.5, 0.08, sx * (W / 2 + 0.01), 2.3, bedZ + z, 0.01), CM.trim, false); }
  else if (s.mixer) {
    const drum = new THREE.LatheGeometry([[0.15, -bedL * 0.48], [0.85, -bedL * 0.3], [W * 0.52, 0], [W * 0.5, bedL * 0.2], [0.55, bedL * 0.42], [0.3, bedL * 0.48]].map(([r, y]) => new THREE.Vector2(r, y)), 20);
    const d = add(drum.rotateX(Math.PI / 2 + 0.22).translate(0, 2.05, bedZ), paintMat(s.colors[1] || '#f2f2ee')); paints.push(d); d.userData.spin = true;
    for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(W * 0.5, 0.035, 5, 20).rotateX(0.22).translate(0, 2.05 + (i - 2) * 0.18 * 0.22, bedZ + (i - 2) * bedL * 0.16), paintMat('#c8202a'), false);
    add(RB(0.5, 0.5, 0.6, 0, 2.2, -L / 2 + 0.2, 0.1), CM.trim); add(RB(0.3, 0.06, 1.2, 0, 1.6, -L / 2 - 0.3, 0.02).rotateX(0.5), CM.chrome, false);
    add(new THREE.CylinderGeometry(0.4, 0.4, 0.7, 12).translate(-W * 0.3, 2.9, L / 2 - cabL - 0.4), paintMat('#e8e8e8'));
  }
  else if (s.flatbed) {
    paints.push(add(RB(W, 0.16, bedL * 1.05, 0, 1.35, bedZ - 0.1, 0.03).rotateX(-0.04), paintMat('#3a3a3e')));
    for (const sx of [-1, 1]) add(RB(0.06, 0.16, bedL, sx * W / 2, 1.5, bedZ, 0.02), pm, false);
    add(RB(0.5, 0.4, 0.4, 0, 1.6, L / 2 - cabL - 0.3, 0.06), CM.trim); add(RB(0.08, 0.08, 2.2, 0, 1.3, -L / 2 - 0.4, 0.02), CM.chrome, false);
    if (s.colors) add(RB(W * 0.75, 0.35, 0.3, 0, 2.55, cabZ, 0.08), paintMat('#ff9a1a'), false);
  }
  else if (s.crane) {
    add(RB(W, 0.5, bedL, 0, 1.2, bedZ, 0.05), pm); const t = new THREE.Group(); t.position.set(0, 1.5, bedZ - bedL * 0.25); body.add(t);
    const tm = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; t.add(o); return o; };
    tm(new THREE.CylinderGeometry(0.7, 0.8, 0.4, 14), CM.trim); tm(RB(1.2, 1.0, 1.4, 0.5, 0.7, 0, 0.1), pm); tm(RB(0.5, 0.6, 0.6, -0.4, 0.8, 0.3, 0.05), CM.glass);
    const boom = new THREE.Group(); boom.position.set(0, 1.0, 0); boom.rotation.x = -0.75; t.add(boom);
    for (const [w, l, y] of [[0.55, 6.5, 0], [0.42, 5.2, 0.05], [0.3, 4.2, 0.08]]) { const b = new THREE.Mesh(RB(w, w, l, 0, y, l / 2, 0.03), paintMat('#f2c80f')); b.castShadow = true; boom.add(b); }
    const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 4, 4).translate(0, -2, 0), CM.trim); hook.position.set(0, 0, 6.4); boom.add(hook);
    for (const sx of [-1, 1]) add(RB(0.18, 0.18, 1.6, sx * (W / 2 + 0.5), 0.9, bedZ, 0.03).rotateY(0), paintMat('#f2c80f'), false);
  }
  else if (s.vajra) {
    paints.push(add(RB(W, H - 0.9, bedL + cabL * 0.4, 0, 0.9 + (H - 0.9) / 2, bedZ + cabL * 0.2, 0.12, 3), pm));
    const gr = []; for (const sx of [-1, 1]) { for (let z = -bedL / 2 + 0.5; z < bedL / 2; z += 1.1) { gr.push(RB(0.03, 0.55, 0.8, sx * (W / 2 + 0.01), H - 0.8, bedZ + z, 0.01)); for (let k = 0; k < 4; k++) gr.push(RB(0.05, 0.03, 0.8, sx * (W / 2 + 0.03), H - 1.0 + k * 0.14, bedZ + z, 0.01)); } }
    add(merge(gr), CM.trim, false); add(new THREE.CylinderGeometry(0.22, 0.28, 0.4, 10).translate(0, H + 0.2, bedZ + bedL * 0.25), CM.trim); add(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8).rotateX(Math.PI / 2).translate(0, H + 0.35, bedZ + bedL * 0.25 + 0.7), CM.chrome, false);
    for (const sx of [-1, 1]) add(new THREE.PlaneGeometry(2.6, 0.4).rotateY(sx * Math.PI / 2).translate(sx * (W / 2 + 0.03), 1.4, bedZ), decalMat('SONAPUR POLICE', '#ffffff'), false);
  }
  else if (s.tipper) { paints.push(add(RB(W, 1.1, bedL, 0, 1.55, bedZ, 0.05), pm)); add(RB(W * 0.92, 0.5, bedL * 0.94, 0, 1.95, bedZ, 0.2), paintMat('#7a5a3a')); }
  else if (s.box) { paints.push(add(RB(W, H - 1.0, bedL, 0, 1.0 + (H - 1.0) / 2, bedZ, 0.06), paintMat(s.box))); }
  else if (s.covered) { paints.push(add(RB(W, 1.0, bedL, 0, 1.4, bedZ, 0.04), pm)); const cv = add(new THREE.CylinderGeometry(W / 2, W / 2, bedL, 14, 1, true, -Math.PI / 2, Math.PI).rotateZ(0).rotateX(Math.PI / 2).translate(0, 1.9, bedZ), paintMat(typeof s.covered === 'string' ? s.covered : '#3a5a3a')); cv.material.side = THREE.DoubleSide; }
  else if (s.fire) { paints.push(add(RB(W, 1.6, bedL, 0, 1.75, bedZ, 0.08), pm)); add(RB(W * 0.3, 0.12, bedL * 1.05, 0, 2.7, bedZ + 0.3, 0.03), CM.chrome); for (let z = -bedL / 2; z < bedL / 2; z += 0.4) add(RB(W * 0.3, 0.04, 0.05, 0, 2.72, bedZ + z, 0.01), CM.chrome, false); for (const sx of [-1, 1]) add(RB(0.02, 0.24, bedL * 0.9, sx * (W / 2 + 0.01), 1.4, bedZ, 0.01), paintMat('#f2f2ee'), false); for (const sx of [-1, 1]) add(new THREE.PlaneGeometry(bedL * 0.6, 0.4).rotateY(sx * Math.PI / 2).translate(sx * (W / 2 + 0.02), 2.0, bedZ), decalMat('SONAPUR FIRE SERVICE', '#ffffff'), false); }
  else {
    // classic open lorry with painted wooden sides + tarpaulin load
    const art = s.painted ? truckArtMat(color) : pm;
    for (const sx of [-1, 1]) add(RB(0.08, 1.1, bedL, sx * (W / 2 - 0.04), 1.5, bedZ, 0.02), art);
    add(RB(W, 1.1, 0.08, 0, 1.5, -L / 2 + 0.04, 0.02), art); add(RB(W, 0.3, 0.12, 0, 2.2, L / 2 - cabL - 0.1, 0.03), art);
    add(RB(W * 0.94, 0.9, bedL * 0.9, 0, 2.2, bedZ, 0.3), paintMat(['#3a5a8a', '#c8a050', '#5a3a2a', '#2a4a2a'][(Math.random() * 4) | 0]));
  }
  for (const sx of [-1, 1]) add(RB(0.14, 0.14, 0.04, sx * (W / 2 - 0.2), 0.95, -L / 2 - 0.02, 0.02), TAIL_MAT, false);
  const wr = 0.52, axles = L > 9 ? [L / 2 - 1.2, -L / 2 + 2.2, -L / 2 + 1.0] : [L / 2 - 1.2, -L / 2 + 1.4];
  for (const z of axles) for (const sx of [-1, 1]) { const w = makeWheel(wr, 0.3, sx, true); w.position.set(sx * (W / 2 - 0.22), wr, z); w.userData.front = z > 0; w.userData.r = wr; grp.add(w); wheels.push(w); }
}
// ------------------------------------------------------------------ tempo / pickup (Chhota Haathi, 407)
function buildTempo({ s, color, body, add, paints, glasses, wheels, LIGHT_MAT, TAIL_MAT, grp }) {
  const W = s.wid, L = s.len, H = s.h; const pm = paintMat(color); const cabL = Math.min(1.5, L * 0.36), cabZ = L / 2 - cabL / 2;
  add(RB(W * 0.8, 0.2, L * 0.95, 0, 0.52, 0, 0.04), CM.trim);
  paints.push(add(RB(W, H - 0.55, cabL, 0, 0.55 + (H - 0.55) / 2, cabZ, 0.14, 3), pm));
  const gl = add(RB(W * 0.88, (H - 0.55) * 0.42, 0.05, 0, H - (H - 0.55) * 0.28, L / 2 - 0.01, 0.03), CM.glass, false); glasses.push(gl);
  for (const sx of [-1, 1]) { add(RB(0.04, (H - 0.55) * 0.38, cabL * 0.5, sx * W / 2, H - (H - 0.55) * 0.3, cabZ, 0.02), CM.glass, false); add(RB(0.22, 0.12, 0.05, sx * (W / 2 - 0.25), 0.8, L / 2 + 0.01, 0.03), LIGHT_MAT, false); add(RB(0.1, 0.12, 0.04, sx * (W / 2 - 0.12), 0.8, -L / 2 - 0.01, 0.02), TAIL_MAT, false); }
  add(RB(0.5, 0.12, 0.03, 0, 0.6, L / 2 + 0.02, 0.01), plateMat(s), false);
  const bedL = L - cabL - 0.1, bedZ = -L / 2 + bedL / 2;
  if (s.covered) { paints.push(add(RB(W, H - 0.6, bedL, 0, 0.6 + (H - 0.6) / 2, bedZ, 0.06), paintMat('#3a5a8a'))); }
  else if (s.fire) { paints.push(add(RB(W, 0.9, bedL, 0, 1.05, bedZ, 0.06), pm)); add(new THREE.CylinderGeometry(0.4, 0.4, bedL * 0.7, 12).rotateX(Math.PI / 2).translate(0, 1.6, bedZ), paintMat('#f2f2ee')); }
  else {
    add(RB(W, 0.08, bedL, 0, 0.66, bedZ, 0.02), CM.trim);
    for (const sx of [-1, 1]) add(RB(0.05, 0.45, bedL, sx * (W / 2 - 0.02), 0.9, bedZ, 0.01), pm);
    add(RB(W, 0.45, 0.05, 0, 0.9, -L / 2 + 0.02, 0.01), pm);
    if (s.veg) for (let i = 0; i < 6; i++) add(new THREE.SphereGeometry(0.3, 8, 6).translate((Math.random() - 0.5) * W * 0.6, 0.95, bedZ + (Math.random() - 0.5) * bedL * 0.7), paintMat(['#3a8a2a', '#c8202a', '#e09020', '#6a3a8a'][i % 4]));
    else if (s.gas) for (let i = 0; i < 10; i++) add(new THREE.CylinderGeometry(0.15, 0.15, 0.7, 10).translate(((i % 3) - 1) * 0.34, 1.0, bedZ + (Math.floor(i / 3) - 1.5) * 0.36), paintMat('#c8202a'));
    else if (Math.random() < 0.6) add(RB(W * 0.85, 0.6, bedL * 0.8, 0, 1.0, bedZ, 0.1), paintMat(['#c8a050', '#3a5a8a', '#8a6a4a'][(Math.random() * 3) | 0]));
  }
  const wr = 0.33;
  for (const z of [L / 2 - cabL * 0.55, -L / 2 + 0.8]) for (const sx of [-1, 1]) { const w = makeWheel(wr, 0.18, sx, true); w.position.set(sx * (W / 2 - 0.15), wr, z); w.userData.front = z > 0; w.userData.r = wr; grp.add(w); wheels.push(w); }
}
// ------------------------------------------------------------------ tractor (+ optional trolley)
function buildTractor(ctx) {
  const { s, color, body, add, paints, wheels, LIGHT_MAT, TAIL_MAT, grp } = ctx;
  if (s.jcb) return buildJCB(ctx);
  if (s.roller) return buildRoller(ctx);
  const W = s.wid, Lt = 3.4; const pm = paintMat(color); const off = s.trolley ? (s.len - Lt) / 2 : 0;
  paints.push(add(RB(0.8, 0.75, 1.7, 0, 1.0, off + 0.65, 0.12, 3), pm)); // bonnet
  add(RB(0.82, 0.2, 0.05, 0, 0.85, off + 1.5, 0.02), CM.chrome, false);
  add(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8).translate(0.3, 1.8, off + 1.0), CM.trim, false); // exhaust stack
  add(RB(0.9, 0.5, 0.8, 0, 0.95, off - 0.6, 0.1), CM.trim);
  add(RB(0.55, 0.12, 0.45, 0, 1.4, off - 0.75, 0.05), CM.seat);
  add(new THREE.TorusGeometry(0.2, 0.025, 6, 16).rotateX(-1.0).translate(0, 1.7, off - 0.25), CM.trim, false);
  for (const sx of [-1, 1]) { paints.push(add(new THREE.TorusGeometry(0.7, 0.08, 6, 16, Math.PI).rotateY(Math.PI / 2).translate(sx * 0.78, 0.72, off - 0.75), pm)); add(RB(0.12, 0.1, 0.05, sx * 0.25, 1.2, off + 1.52, 0.03), LIGHT_MAT, false); }
  const wr = 0.72, fr = 0.38;
  for (const sx of [-1, 1]) { const w = makeWheel(wr, 0.38, sx, true); w.position.set(sx * 0.78, wr, off - 0.75); w.userData.r = wr; grp.add(w); wheels.push(w); const f = makeWheel(fr, 0.16, sx, true); f.position.set(sx * 0.6, fr, off + 1.1); f.userData.front = true; f.userData.r = fr; grp.add(f); wheels.push(f); }
  if (s.trolley) {
    const tl = s.len - Lt - 0.3, tz = -s.len / 2 + tl / 2;
    add(RB(0.12, 0.12, 1.2, 0, 0.7, tz + tl / 2 + 0.5, 0.03), CM.trim);
    paints.push(add(RB(W + 0.3, 0.9, tl, 0, 1.15, tz, 0.04), paintMat('#3a6aa8')));
    add(RB(W + 0.1, 0.6, tl * 0.9, 0, 1.7, tz, 0.2), paintMat(['#d8c070', '#8a6a3a', '#5a8a3a'][(Math.random() * 3) | 0]));
    for (const sx of [-1, 1]) { const w = makeWheel(0.45, 0.2, sx, true); w.position.set(sx * (W / 2 + 0.05), 0.45, tz); w.userData.r = 0.45; grp.add(w); wheels.push(w); add(RB(0.1, 0.1, 0.04, sx * W * 0.4, 0.9, -s.len / 2 - 0.01, 0.02), TAIL_MAT, false); }
  }
}

function buildJCB({ s, color, body, add, paints, glasses, wheels, LIGHT_MAT, TAIL_MAT, grp }) {
  const W = s.wid, L = s.len; const pm = paintMat(color);
  paints.push(add(RB(1.4, 0.9, 2.6, 0, 1.25, 0.6, 0.15, 3), pm)); // engine/body
  paints.push(add(RB(W * 0.9, 0.35, 3.2, 0, 0.85, 0, 0.06), pm));
  const cab = add(RB(1.3, 1.3, 1.3, 0, 2.3, -0.5, 0.06), CM.glass); glasses.push(cab);
  for (const [x, z] of [[-0.62, 0.12], [0.62, 0.12], [-0.62, -1.12], [0.62, -1.12]]) add(RB(0.06, 1.3, 0.06, x, 2.3, z - 0.5 + 0.5, 0.01), pm, false);
  paints.push(add(RB(1.45, 0.1, 1.45, 0, 3.0, -0.5, 0.03), pm));
  // front loader arms + bucket
  for (const sx of [-1, 1]) add(RB(0.14, 0.2, 2.1, sx * 0.95, 1.4, 1.9, 0.03).rotateX(0.18), pm);
  add(RB(W, 0.9, 0.7, 0, 0.6, 3.0, 0.08), CM.trim); add(RB(W * 1.02, 0.08, 0.5, 0, 0.18, 3.25, 0.02), CM.chrome, false);
  // backhoe
  const arm = new THREE.Group(); arm.position.set(0, 1.4, -1.6); arm.rotation.x = 0.55; body.add(arm);
  const am = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; arm.add(o); return o; };
  am(RB(0.28, 0.32, 2.4, 0, 0.6, -1.1, 0.05), pm); const a2 = new THREE.Group(); a2.position.set(0, 0.6, -2.3); a2.rotation.x = -1.6; arm.add(a2);
  const b2 = new THREE.Mesh(RB(0.22, 0.26, 1.8, 0, 0, -0.9, 0.04), pm); b2.castShadow = true; a2.add(b2);
  const bk = new THREE.Mesh(RB(0.6, 0.5, 0.4, 0, -0.1, -1.85, 0.06), CM.trim); a2.add(bk);
  for (const sx of [-1, 1]) add(RB(0.18, 0.8, 0.18, sx * 1.15, 0.5, -1.7, 0.03), pm); // stabilisers
  add(RB(0.6, 0.12, 0.03, 0, 1.0, 3.38, 0.01), plateMat(s), false);
  for (const sx of [-1, 1]) { add(RB(0.14, 0.12, 0.05, sx * 0.5, 2.85, 0.16, 0.03), LIGHT_MAT, false); add(RB(0.1, 0.1, 0.04, sx * 0.6, 1.2, -1.6, 0.02), TAIL_MAT, false); }
  for (const [z, r, f] of [[1.25, 0.55, true], [-0.95, 0.78, false]]) for (const sx of [-1, 1]) { const w = makeWheel(r, 0.42, sx, true); w.position.set(sx * (W / 2 - 0.25), r, z); w.userData.front = f; w.userData.r = r; grp.add(w); wheels.push(w); }
}
function buildRoller({ s, color, body, add, paints, wheels, LIGHT_MAT, TAIL_MAT, grp }) {
  const W = s.wid, L = s.len; const pm = paintMat(color);
  paints.push(add(RB(1.4, 1.1, 2.2, 0, 1.3, -0.6, 0.12, 3), pm));
  paints.push(add(RB(W * 1.05, 0.25, 1.0, 0, 1.55, 1.4, 0.05), pm)); // drum yoke
  add(RB(0.7, 0.14, 0.6, 0, 2.0, -0.4, 0.05), CM.seat); add(new THREE.TorusGeometry(0.2, 0.025, 6, 16).rotateX(-1.0).translate(0, 2.35, 0.1), CM.trim, false);
  for (const [x, z] of [[-0.75, 0.4], [0.75, 0.4], [-0.75, -1.4], [0.75, -1.4]]) add(RB(0.06, 1.1, 0.06, x, 2.45, z, 0.01), CM.trim, false);
  paints.push(add(RB(1.8, 0.08, 2.2, 0, 3.0, -0.5, 0.03), pm));
  const drum = makeWheel(0.72, W * 0.95, 1, true); drum.position.set(W * 0.47, 0.72, 1.4); drum.userData.front = true; drum.userData.r = 0.72; grp.add(drum); wheels.push(drum);
  const d2 = makeWheel(0.72, 0.01, -1, true); d2.position.set(-W * 0.47, 0.72, 1.4); d2.visible = false; d2.userData.front = true; d2.userData.r = 0.72; grp.add(d2); wheels.push(d2);
  for (const sx of [-1, 1]) { const w = makeWheel(0.62, 0.5, sx, true); w.position.set(sx * (W / 2 - 0.2), 0.62, -1.3); w.userData.r = 0.62; grp.add(w); wheels.push(w); add(RB(0.1, 0.1, 0.04, sx * 0.5, 1.2, -1.75, 0.02), TAIL_MAT, false); }
  add(RB(0.2, 0.14, 0.06, 0, 1.7, 1.95, 0.04), LIGHT_MAT, false);
}
function buildRickshaw(s, color, body, add, paints, wheels, LIGHT_MAT, TAIL_MAT, grp) {
  const W = s.wid, L = s.len, H = s.h; const pm = paintMat(s.top || color), green = paintMat(color);
  // floor tub + rear body
  paints.push(add(RB(W, 0.42, L * 0.62, 0, 0.5, -L * 0.16, 0.12, 3), green));
  paints.push(add(RB(W * 0.96, 0.32, L * 0.62, 0, 0.84, -L * 0.16, 0.1, 3), pm));
  // front nose / cowl
  const nose = new THREE.CylinderGeometry(0.28, 0.42, 0.95, 14, 1).scale(1.4, 1, 0.7).translate(0, 0.78, L * 0.36);
  paints.push(add(nose, pm));
  add(RB(W * 0.9, 0.06, 0.6, 0, 1.0, L * 0.2, 0.03), CM.trim); // dash
  // windshield
  add(RB(W * 0.78, 0.55, 0.03, 0, 1.38, L * 0.28, 0.02), CM.glass, false);
  // canopy: half cylinder shell
  const can = new THREE.CylinderGeometry(W / 2 * 1.02, W / 2 * 1.02, L * 0.78, 18, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateZ(0).scale(1, 0.42, 1);
  can.rotateY(0); const cm = add(can.translate(0, H - 0.26, -L * 0.08), CM.fabric); cm.material.side = THREE.DoubleSide;
  add(RB(W * 1.02, 0.5, 0.04, 0, H - 0.5, -L * 0.47, 0.02), CM.fabric);
  // pillars
  for (const sx of [-1, 1]) { add(new THREE.CylinderGeometry(0.025, 0.025, H - 0.95, 6).translate(sx * (W / 2 - 0.06), 0.95 + (H - 0.95) / 2, L * 0.27), CM.chrome, false); add(new THREE.CylinderGeometry(0.025, 0.025, H - 0.95, 6).translate(sx * (W / 2 - 0.04), 0.95 + (H - 0.95) / 2, -L * 0.44), CM.chrome, false); }
  // seats + handlebar
  add(RB(W * 0.86, 0.18, 0.55, 0, 1.06, -L * 0.3, 0.06), CM.seat); add(RB(W * 0.86, 0.5, 0.12, 0, 1.3, -L * 0.42, 0.05), CM.seat);
  add(RB(0.32, 0.14, 0.32, 0, 1.06, L * 0.12, 0.05), CM.seat);
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6).rotateZ(Math.PI / 2).translate(0, 1.18, L * 0.22), CM.chrome, false);
  add(RB(0.2, 0.14, 0.06, 0, 0.98, L * 0.5 - 0.02, 0.04), LIGHT_MAT, false);
  add(RB(0.16, 0.1, 0.04, W * 0.35, 0.8, -L * 0.47, 0.02), TAIL_MAT, false); add(RB(0.16, 0.1, 0.04, -W * 0.35, 0.8, -L * 0.47, 0.02), TAIL_MAT, false);
  add(RB(0.5, 0.12, 0.03, 0, 0.62, -L * 0.48, 0.01), plateMat(s), false);
  if (s.cargo) add(RB(W * 1.02, 0.7, L * 0.5, 0, 1.25, -L * 0.24, 0.04), paintMat(color));
  const wr = 0.27;
  for (const [x, z, f] of [[0, L * 0.36, true], [W / 2 - 0.08, -L * 0.33, false], [-W / 2 + 0.08, -L * 0.33, false]]) { const w = makeWheel(wr, 0.13, x < 0 ? -1 : 1, true); w.position.set(x, wr, z); w.userData.front = f; grp.add(w); wheels.push(w); }
  add(new THREE.TorusGeometry(0.33, 0.05, 5, 12, Math.PI).rotateY(Math.PI / 2).translate(0, 0.32, L * 0.36), CM.trim);
}
function buildBus(s, color, body, add, paints, glasses, wheels, LIGHT_MAT, TAIL_MAT, grp) {
  const W = s.wid, L = s.len, H = s.h; const pm = paintMat(color), cream = paintMat('#efe6cf');
  paints.push(add(RB(W, 1.25, L, 0, 0.35 + 0.62, 0, 0.12, 3), pm));
  paints.push(add(RB(W * 0.995, 0.3, L * 0.998, 0, 1.73, 0, 0.06), cream));
  paints.push(add(RB(W, 0.5, L, 0, H - 0.25, 0, 0.18, 3), pm));
  const gl = add(RB(W * 0.98, 0.95, L * 0.97, 0, 2.35, 0, 0.06), CM.glass); glasses.push(gl);
  // window pillars
  const pil = []; for (let z = -L / 2 + 0.6; z < L / 2 - 0.4; z += 1.25) for (const sx of [-1, 1]) pil.push(RB(0.04, 0.95, 0.12, sx * W * 0.495, 2.35, z, 0.01));
  add(merge(pil), pm, false);
  add(RB(W * 0.9, 1.3, 0.05, 0, 2.15, L / 2 - 0.0, 0.03), CM.glass, false);
  add(RB(W * 0.7, 0.3, 0.05, 0, 2.95, L / 2 + 0.01, 0.02), CM.trim, false); // destination board
  add(new THREE.PlaneGeometry(W * 0.66, 0.26).translate(0, 2.95, L / 2 + 0.04), busBoard(s), false);
  if (s.dd) { paints.push(add(RB(W * 0.995, 0.35, L * 0.998, 0, 2.98, 0, 0.04), cream)); const g2 = add(RB(W * 0.98, 0.85, L * 0.97, 0, 3.55, 0, 0.06), CM.glass); glasses.push(g2); const p2 = []; for (let z = -L / 2 + 0.6; z < L / 2 - 0.4; z += 1.25) for (const sx of [-1, 1]) p2.push(RB(0.04, 0.85, 0.12, sx * W * 0.495, 3.55, z, 0.01)); add(merge(p2), pm, false); for (const sx of [-1, 1]) add(new THREE.PlaneGeometry(L * 0.5, 0.34).rotateY(sx * Math.PI / 2).translate(sx * (W / 2 + 0.02), 1.3, 0), decalMat('SONAPUR DARSHAN', '#ffffff'), false); }
  if (s.sleeper) { paints.push(add(RB(W * 0.995, 0.5, L * 0.998, 0, 3.05, 0, 0.04), pm)); for (const sx of [-1, 1]) { for (let z = -L / 2 + 1; z < L / 2 - 1.2; z += 1.6) add(RB(0.03, 0.3, 1.3, sx * (W / 2 + 0.005), 3.05, z, 0.02), CM.glass, false); add(new THREE.PlaneGeometry(L * 0.45, 0.4).rotateY(sx * Math.PI / 2).translate(sx * (W / 2 + 0.02), 1.3, -L * 0.05), decalMat('AC SLEEPER', '#1d3a6a'), false); } }
  if (s.school) for (const sx of [-1, 1]) add(new THREE.PlaneGeometry(L * 0.5, 0.36).rotateY(sx * Math.PI / 2).translate(sx * (W / 2 + 0.02), 1.4, 0), decalMat('SCHOOL BUS', '#5a2a10'), false);
  if (s.dtc) for (const sx of [-1, 1]) add(new THREE.PlaneGeometry(2.2, 0.4).rotateY(sx * Math.PI / 2).translate(sx * (W / 2 + 0.02), 1.3, L * 0.12), decalMat('STC', '#ffffff'), false);
  add(RB(0.6, 0.14, 0.03, 0, 0.62, -L / 2 - 0.02, 0.01), plateMat(s), false);
  add(RB(W * 0.96, 0.3, 0.2, 0, 0.45, L / 2 - 0.05, 0.08), CM.trim); add(RB(W * 0.96, 0.3, 0.2, 0, 0.45, -L / 2 + 0.05, 0.08), CM.trim);
  for (const sx of [-1, 1]) { add(RB(0.32, 0.18, 0.05, sx * (W / 2 - 0.3), 0.85, L / 2 + 0.01, 0.04), LIGHT_MAT, false); add(RB(0.25, 0.3, 0.05, sx * (W / 2 - 0.25), 1.0, -L / 2 - 0.01, 0.04), TAIL_MAT, false); }
  const wr = 0.5;
  for (const z of [L * 0.32, -L * 0.3]) for (const sx of [-1, 1]) { const w = makeWheel(wr, 0.3, sx, true); w.position.set(sx * (W / 2 - 0.2), wr, z); w.userData.front = z > 0; grp.add(w); wheels.push(w); add(new THREE.TorusGeometry(wr + 0.08, 0.06, 5, 12, Math.PI).rotateY(Math.PI / 2).translate(sx * W / 2 * 0.99, wr, z), CM.trim, false); }
}

const boardCache = new Map();
const ROUTES = ['534 Anand Vihar', '764 Nehru Place', '423 Mehrauli', '901 Rohini', '522 Badarpur', '0-181 Mudrika', '620 ISBT', '729 Uttam Nagar', '33 Kashmere Gate', '502 Mall Road'];
function busBoard(s) {
  const r = ROUTES[(Math.random() * ROUTES.length) | 0]; if (boardCache.has(r)) return boardCache.get(r);
  const c = document.createElement('canvas'); c.width = 256; c.height = 40; const x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, 256, 40);
  x.fillStyle = '#ff9a1a'; x.font = '700 26px "DejaVu Sans Mono", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(r, 128, 21);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshBasicMaterial({ map: t }); boardCache.set(r, m); return m;
}
