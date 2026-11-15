import * as THREE from 'three';
import { meshPair, B, S, C, CAP, rng, pick } from './toon.js';

export const SKINS = ['#f3cfa8', '#e6b88e', '#d29e73', '#b98159', '#9c6a46', '#7d5236'];
const HAIRS = ['#1a1420', '#2b1d18', '#3d2a20', '#141018', '#5a3b28'];
const SHIRTS = ['#ff6b6b', '#4fa3ff', '#ffd166', '#06d6a0', '#ef476f', '#f4f1de', '#8ecae6', '#b388ff', '#ff9f1c', '#2ec4b6', '#e9c46a', '#ffffff'];
const PANTS = ['#2b2d42', '#3d405b', '#5c4d7d', '#264653', '#6b4f3a', '#1d3557', '#d4c9b0'];
const SAREES = ['#e63973', '#ff8c42', '#6a4c93', '#1982c4', '#8ac926', '#ffca3a', '#c1121f'];

// Preset looks for story characters
export const LOOKS = {
  arjun: { skin: '#e2b48a', hair: '#15101c', hairStyle: 'spiky', top: '#d62839', inner: '#1a1420', pants: '#23263a', shoes: '#f4f1ff', jacket: true, chain: '#d9dde6', scar: true },
  maa: { skin: '#d9a77c', hair: '#5e5a63', hairStyle: 'bun', top: '#7a1f3d', pants: '#7a1f3d', shoes: '#5a3b28', saree: '#8c1c3a', bindi: true },
  riya: { skin: '#e8bd94', hair: '#1a1420', hairStyle: 'pony', top: '#2ab7a9', pants: '#2b2d42', shoes: '#ffffff', headphones: true },
  kabir: { skin: '#c99266', hair: '#1a1420', hairStyle: 'beanie', hat: '#ffb02e', top: '#3d5a80', inner: '#f4f1de', pants: '#3d405b', shoes: '#1a1420', jacket: true, goggles: true },
  meera: { skin: '#e9c29b', hair: '#221822', hairStyle: 'bob', top: '#d8c3a5', inner: '#ffffff', pants: '#2b2d42', shoes: '#5a3b28', jacket: true, glasses: true },
  daggun: { skin: '#b5835a', hair: '#0f0c12', hairStyle: 'slick', top: '#f4f1ea', inner: '#7a1f2b', pants: '#f4f1ea', shoes: '#1a1420', jacket: true, chain: '#ffcc33', moustache: true, build: 1.12 },
  vikram: { skin: '#c4936a', hair: '#1a1420', hairStyle: 'short', top: '#c2a66b', pants: '#a88d55', shoes: '#2b1d18', police: true, moustache: true, shades: true },
  goon: { skin: '#a8754e', hair: '#141018', hairStyle: 'short', top: '#2b2b33', inner: '#ff3d7f', pants: '#1d1d24', shoes: '#141018', jacket: true, bandana: '#ff3d7f' },
  cop: { skin: '#c4936a', hair: '#1a1420', hairStyle: 'short', top: '#c2a66b', pants: '#a88d55', shoes: '#2b1d18', police: true, moustache: true },
};
export function randomLook(seed) {
  const r = rng(seed);
  const female = r() < 0.45;
  const skin = pick(r, SKINS);
  if (female && r() < 0.45) { const s = pick(r, SAREES); return { skin, hair: pick(r, HAIRS), hairStyle: r() < 0.7 ? 'bun' : 'long', top: s, pants: s, shoes: '#5a3b28', saree: s, bindi: r() < 0.6 }; }
  return {
    skin, hair: pick(r, HAIRS), hairStyle: female ? pick(r, ['pony', 'bob', 'long']) : pick(r, ['short', 'short', 'spiky', 'slick', 'cap']),
    hat: pick(r, ['#e63946', '#1d3557', '#ffb02e', '#2a9d8f']), top: pick(r, SHIRTS), pants: pick(r, PANTS), shoes: pick(r, ['#1a1420', '#ffffff', '#5a3b28']),
    jacket: r() < 0.2, inner: pick(r, SHIRTS), kurta: !female && r() < 0.18, moustache: !female && r() < 0.4, build: 0.92 + r() * 0.16, glasses: r() < 0.1,
  };
}

// Build an anime-proportioned humanoid. Faces +Z. Feet at y=0.
export function makeHuman(look, lite = false) {
  const L = { ...look };
  const bw = L.build || 1;
  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.92; root.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  const top = L.top, skin = L.skin;
  // ---- body (torso + head + hair, merged)
  const P = [];
  P.push({ g: C(0.2 * bw, 0.16 * bw, 0.56, 0, 0.3, 0, 10).scale(1, 1, 0.66), c: top });
  P.push({ g: C(0.165 * bw, 0.15 * bw, 0.16, 0, 0.0, 0, 10).scale(1, 1, 0.7), c: L.saree ? L.saree : L.pants });
  if (L.jacket) {
    P.push({ g: B(0.12, 0.42, 0.02, 0, 0.34, 0.135 * bw), c: L.inner || '#fff', noHull: true });
    P.push({ g: B(0.36 * bw, 0.07, 0.22 * bw, 0, 0.6, 0), c: top }); // collar
  }
  if (L.kurta) P.push({ g: C(0.17, 0.24, 0.42, 0, -0.12, 0, 10).scale(1, 1, 0.75), c: top });
  if (L.police) { P.push({ g: B(0.34 * bw, 0.06, 0.24, 0, 0.05, 0), c: '#3a2a1a', noHull: true }); P.push({ g: B(0.06, 0.05, 0.02, 0.1, 0.5, 0.14), c: '#d9dde6', noHull: true }); }
  if (L.chain) P.push({ g: new THREE.TorusGeometry(0.11, 0.012, 4, 14).rotateX(1.25).translate(0, 0.52, 0.06), c: L.chain, noHull: true });
  if (L.saree) P.push({ g: B(0.1, 0.62, 0.3, 0.08, 0.32, 0).rotateZ(-0.55).translate(-0.02, 0.06, 0), c: L.saree, t: 0.02 });
  P.push({ g: C(0.055, 0.06, 0.12, 0, 0.64, 0), c: skin });
  // head
  const hy = 0.83;
  P.push({ g: S(0.135, 0, hy, 0, 14, 10).scale(1, 1.1, 1.02).translate(0, -hy * 0.1, 0), c: skin });
  P.push({ g: S(0.06, 0, hy - 0.08, 0.06, 8, 6).scale(1, 0.8, 1), c: skin, noHull: true }); // jaw
  // anime eyes
  for (const sx of [-1, 1]) {
    P.push({ g: S(0.032, sx * 0.05, hy + 0.0, 0.118, 8, 6).scale(1, 1.35, 0.35).translate(0, -hy * 0.35 + hy * 0.35, 0.0), c: '#ffffff', noHull: true });
    P.push({ g: S(0.022, sx * 0.05, hy - 0.003, 0.13, 8, 6).scale(1, 1.45, 0.3), c: '#1a1230', noHull: true });
    P.push({ g: S(0.008, sx * 0.045, hy + 0.012, 0.137, 6, 4), c: '#ffffff', noHull: true });
    P.push({ g: B(0.06, 0.012, 0.012, sx * 0.05, hy + 0.055, 0.125).rotateZ(sx * -0.12), c: L.hair, noHull: true });
  }
  P.push({ g: B(0.04, 0.008, 0.01, 0, hy - 0.075, 0.128), c: '#8a3a3a', noHull: true }); // mouth
  if (L.scar) P.push({ g: B(0.008, 0.05, 0.01, -0.07, hy + 0.04, 0.124).rotateZ(0.3), c: '#a8604a', noHull: true });
  if (L.bindi) P.push({ g: S(0.009, 0, hy + 0.06, 0.133, 6, 4), c: '#d00030', noHull: true });
  if (L.moustache) P.push({ g: B(0.075, 0.016, 0.02, 0, hy - 0.05, 0.128), c: L.hair, noHull: true });
  if (L.glasses || L.shades) for (const sx of [-1, 1]) P.push({ g: new THREE.TorusGeometry(0.03, 0.006, 4, 12).translate(sx * 0.05, hy, 0.138), c: L.shades ? '#111' : '#3a2a20', noHull: true });
  if (L.shades) P.push({ g: B(0.16, 0.04, 0.01, 0, hy, 0.14), c: '#141018', noHull: true });
  if (L.goggles) P.push({ g: B(0.22, 0.05, 0.05, 0, hy + 0.11, 0.1), c: '#6fd3ff', noHull: true });
  if (L.headphones) { P.push({ g: new THREE.TorusGeometry(0.11, 0.015, 4, 14).translate(0, 0.66, 0.02), c: '#ff3d7f', noHull: true }); }
  if (L.bandana) P.push({ g: C(0.142, 0.142, 0.05, 0, hy + 0.06, 0, 12), c: L.bandana, noHull: true });
  // hair
  const hc = L.hair;
  const cap = (r, tl = 0.55) => new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI * tl);
  switch (L.hairStyle) {
    case 'spiky':
      P.push({ g: cap(0.148, 0.5).translate(0, hy + 0.0, -0.01), c: hc });
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2, tilt = 0.9;
        const g = new THREE.ConeGeometry(0.045, 0.16, 5).translate(0, 0.08, 0).rotateX(tilt).rotateY(a + Math.PI).translate(Math.sin(a) * 0.07, hy + 0.1, Math.cos(a) * 0.07 - 0.02);
        P.push({ g, c: hc, t: 0.015 });
      }
      P.push({ g: new THREE.ConeGeometry(0.05, 0.14, 5).rotateX(1.9).translate(0.03, hy + 0.08, 0.12), c: hc, t: 0.015 });
      P.push({ g: new THREE.ConeGeometry(0.045, 0.12, 5).rotateX(1.9).rotateZ(0.4).translate(-0.06, hy + 0.08, 0.11), c: hc, t: 0.015 });
      break;
    case 'bun': P.push({ g: cap(0.146, 0.52).translate(0, hy, -0.008), c: hc }); P.push({ g: S(0.075, 0, hy + 0.05, -0.15), c: hc }); break;
    case 'pony':
      P.push({ g: cap(0.148, 0.55).translate(0, hy, -0.008), c: hc });
      P.push({ g: new THREE.ConeGeometry(0.06, 0.34, 6).rotateX(Math.PI * 0.86).translate(0, hy + 0.0, -0.2), c: hc });
      P.push({ g: B(0.2, 0.05, 0.06, 0, hy + 0.1, 0.1).rotateX(0.2), c: hc, t: 0.012 });
      break;
    case 'bob':
      P.push({ g: cap(0.155, 0.62).translate(0, hy + 0.0, -0.005), c: hc });
      P.push({ g: new THREE.SphereGeometry(0.16, 14, 8, Math.PI, Math.PI, 0.3, Math.PI * 0.55).translate(0, hy - 0.01, 0), c: hc });
      P.push({ g: B(0.24, 0.06, 0.05, 0, hy + 0.09, 0.11).rotateZ(0.12), c: hc, t: 0.012 });
      break;
    case 'long':
      P.push({ g: cap(0.15, 0.56).translate(0, hy, -0.008), c: hc });
      P.push({ g: B(0.26, 0.4, 0.08, 0, hy - 0.16, -0.1), c: hc });
      break;
    case 'slick': P.push({ g: cap(0.146, 0.48).translate(0, hy + 0.0, -0.015).scale(1, 1, 1.05), c: hc }); P.push({ g: S(0.1, 0, hy + 0.04, -0.07).scale(1.3, 0.8, 1), c: hc }); break;
    case 'beanie': P.push({ g: cap(0.158, 0.5).translate(0, hy + 0.01, -0.005), c: L.hat }); P.push({ g: C(0.16, 0.16, 0.05, 0, hy + 0.02, -0.005, 14), c: shade(L.hat), noHull: true }); break;
    case 'cap': P.push({ g: cap(0.15, 0.5).translate(0, hy + 0.01, 0), c: L.hat }); P.push({ g: B(0.2, 0.02, 0.14, 0, hy + 0.04, 0.16), c: L.hat }); break;
    default: P.push({ g: cap(0.146, 0.48).translate(0, hy, -0.01), c: hc });
  }
  if (L.police) { P.push({ g: C(0.15, 0.16, 0.08, 0, hy + 0.13, 0, 12), c: '#a88d55' }); P.push({ g: B(0.22, 0.015, 0.1, 0, hy + 0.09, 0.14), c: '#3a2a1a' }); }
  const body = meshPair(P, 0.016);
  torso.add(body);
  const outlines = [body.userData.outline];

  // ---- limbs
  const sleeve = L.jacket || L.police ? top : (L.saree ? skin : top);
  const mkArm = (sx) => {
    const sh = new THREE.Group(); sh.position.set(sx * 0.235 * bw, 0.53, 0); torso.add(sh);
    const upper = [{ g: CAP(0.058 * bw, 0.2, 0, -0.14, 0), c: sleeve }];
    const fore = [{ g: CAP(0.05, 0.18, 0, -0.13, 0), c: L.jacket || L.police ? sleeve : skin }, { g: S(0.055, 0, -0.29, 0.01), c: skin }];
    if (L.jacket) fore.push({ g: C(0.058, 0.058, 0.05, 0, -0.22, 0), c: L.inner || '#fff', noHull: true });
    let el = null;
    if (lite) {
      const m = meshPair(upper.concat(fore.map(p => ({ ...p, g: p.g.clone().translate(0, -0.28, 0) }))), 0.014); sh.add(m); outlines.push(m.userData.outline);
    } else {
      const m = meshPair(upper, 0.014); sh.add(m); outlines.push(m.userData.outline);
      el = new THREE.Group(); el.position.y = -0.28; sh.add(el);
      const f = meshPair(fore, 0.014); el.add(f); outlines.push(f.userData.outline);
    }
    return { sh, el };
  };
  const mkLeg = (sx) => {
    const hp = new THREE.Group(); hp.position.set(sx * 0.1 * bw, -0.02, 0); hips.add(hp);
    const pc = L.saree ? skin : L.pants;
    const upper = [{ g: CAP(0.078 * bw, 0.3, 0, -0.21, 0), c: pc }];
    const lower = [{ g: CAP(0.066, 0.3, 0, -0.2, 0), c: pc }, { g: B(0.11, 0.08, 0.24, 0, -0.43, 0.04), c: L.shoes }];
    let kn = null;
    if (lite) { const m = meshPair(upper.concat(lower.map(p => ({ ...p, g: p.g.clone().translate(0, -0.44, 0) }))), 0.014); hp.add(m); outlines.push(m.userData.outline); }
    else {
      const m = meshPair(upper, 0.014); hp.add(m); outlines.push(m.userData.outline);
      kn = new THREE.Group(); kn.position.y = -0.44; hp.add(kn);
      const k = meshPair(lower, 0.014); kn.add(k); outlines.push(k.userData.outline);
    }
    return { hp, kn };
  };
  const aL = mkArm(-1), aR = mkArm(1), lL = mkLeg(-1), lR = mkLeg(1);
  if (L.saree) { // skirt hides legs
    const sk = meshPair([{ g: C(0.17, 0.3, 0.86, 0, -0.43, 0, 12).scale(1, 1, 0.85), c: L.saree }, { g: C(0.302, 0.302, 0.06, 0, -0.83, 0, 12).scale(1, 1, 0.85), c: '#ffcc33', noHull: true }], 0.016);
    hips.add(sk); outlines.push(sk.userData.outline);
  }
  // gun prop (right hand)
  const gun = new THREE.Group();
  const gm = meshPair([{ g: B(0.05, 0.08, 0.24, 0, 0, 0.08), c: '#22222a' }, { g: B(0.045, 0.12, 0.06, 0, -0.08, 0.0), c: '#3a2a20' }], 0.01);
  gun.add(gm); gun.position.set(0, -0.29, 0.03); gun.visible = false;
  (aR.el || aR.sh).add(gun);
  const smg = meshPair([{ g: B(0.06, 0.1, 0.42, 0, 0, 0.14), c: '#1c1c22' }, { g: B(0.04, 0.16, 0.05, 0, -0.1, 0.1), c: '#1c1c22' }, { g: B(0.05, 0.08, 0.14, 0, 0.0, -0.1), c: '#3a3a44' }], 0.01);
  smg.visible = false; gun.add(smg);
  const h = { root, hips, torso, armL: aL.sh, armR: aR.sh, elL: aL.el, elR: aR.el, legL: lL.hp, legR: lR.hp, knL: lL.kn, knR: lR.kn, gun, gunPistol: gm, gunSmg: smg, outlines, phase: Math.random() * 6, look: L, skirt: !!L.saree, fall: 0 };
  return h;
}
function shade(hex) { const c = new THREE.Color(hex); c.multiplyScalar(0.75); return '#' + c.getHexString(); }

// ---------- animation
// s: { speed (m/s), aim (bool), aimPitch, punch (0..1), air (bool), dead (bool), swim, drive, wave, sit }
export function animHuman(h, dt, s) {
  const sp = s.speed || 0;
  h.phase += dt * (sp * 2.3 + (sp > 0.1 ? 1.5 : 0));
  const p = h.phase;
  const amp = Math.min(1, sp / 3.2) * (sp > 5 ? 1.0 : 0.62) * (h.skirt ? 0.55 : 1);
  const sin = Math.sin(p), sin2 = Math.sin(p + Math.PI);
  const t = 1 - Math.exp(-dt * 14);
  const set = (o, x, z = 0) => { if (!o) return; o.rotation.x += (x - o.rotation.x) * t; o.rotation.z += (z - o.rotation.z) * t; };
  if (s.dead) {
    h.fall = Math.min(1, h.fall + dt * 2.2);
    h.root.rotation.x = -Math.PI / 2 * easeOut(h.fall) * (s.fallDir || 1);
    h.hips.position.y = 0.92 - 0.72 * easeOut(h.fall);
    set(h.armL, -2.6, 0.4); set(h.armR, -2.4, -0.6); set(h.legL, 0.2); set(h.legR, -0.15);
    return;
  }
  if (h.fall) { h.fall = 0; h.root.rotation.x = 0; }
  const bob = Math.abs(Math.sin(p)) * 0.05 * amp;
  h.hips.position.y = 0.92 + bob - (s.air ? 0.04 : 0);
  if (s.swim) {
    h.root.rotation.x = 0; set(h.torso, 0.5);
    set(h.armL, -2.6 + Math.sin(p * 1.2) * 1.2, 0.3); set(h.armR, -2.6 - Math.sin(p * 1.2) * 1.2, -0.3);
    set(h.legL, Math.sin(p * 2) * 0.4); set(h.legR, -Math.sin(p * 2) * 0.4); return;
  }
  if (s.sit) { set(h.legL, -1.5); set(h.legR, -1.5); set(h.knL, 1.5); set(h.knR, 1.5); set(h.armL, -0.4); set(h.armR, -0.4); set(h.torso, 0); return; }
  set(h.torso, sp > 5 ? 0.18 : sp > 0.5 ? 0.05 : Math.sin(h.phase * 0.5) * 0.01);
  if (s.air) { set(h.legL, -0.9); set(h.legR, 0.3); set(h.knL, 1.3); set(h.knR, 0.6); }
  else {
    set(h.legL, sin * amp * 0.95); set(h.legR, sin2 * amp * 0.95);
    set(h.knL, Math.max(0, Math.sin(p - 1.2)) * amp * 1.5 + 0.03); set(h.knR, Math.max(0, Math.sin(p + Math.PI - 1.2)) * amp * 1.5 + 0.03);
  }
  // arms
  if (s.aim) {
    set(h.armR, -Math.PI / 2 + (s.aimPitch || 0), -0.05); set(h.elR, 0);
    if (s.twoHand) { set(h.armL, -Math.PI / 2 + 0.15 + (s.aimPitch || 0), 0.55); set(h.elL, -0.4); }
    else { set(h.armL, sin2 * amp * 0.8 - 0.05, 0.1); set(h.elL, -0.3); }
  } else if (s.punch > 0) {
    const k = Math.sin(s.punch * Math.PI);
    set(h.armR, -1.5 * k - 0.2, -0.1); set(h.elR, -0.2 * (1 - k)); set(h.armL, -0.9, 0.2); set(h.elL, -1.6);
    h.torso.rotation.y = 0.3 * k;
  } else if (s.wave) {
    set(h.armR, -2.8, -0.2 + Math.sin(h.phase * 4) * 0.3); set(h.elR, -0.4); set(h.armL, 0.05, 0.1); set(h.elL, -0.2);
  } else if (s.cower) {
    set(h.armL, -2.2, 0.6); set(h.armR, -2.2, -0.6); set(h.elL, -2); set(h.elR, -2); set(h.torso, 0.35);
  } else {
    set(h.armL, sin2 * amp * 0.9, 0.08); set(h.armR, sin * amp * 0.9, -0.08);
    set(h.elL, -0.25 - amp * 0.6); set(h.elR, -0.25 - amp * 0.6);
    h.torso.rotation.y *= 0.85;
  }
}
const easeOut = (x) => 1 - (1 - x) * (1 - x);
