import * as THREE from 'three';
import { G, QUALITY } from './state.js';
import { Store } from './store.js';
import { buildCity, MAT, POI, rayWorld, WATER_Y, groundAt, walkPt } from './city.js';
import { updateWorld } from './delhi/world.js';
import { NET } from './delhi/net.js';
import { toon, OUTLINE, canvasTex, clamp, lerp, angDiff, B } from './toon.js';
import { vehicleCollisions, Vehicle, LIGHT_MAT, TAIL_MAT, prewarmCars } from './vehicle.js';
import { preloadModels } from './vehmodels.js';
import { setCheapMats } from './carmodel.js';
import { initRender, resizeRender, dayNight, updateRender, renderFrame, addLampGlows, R } from './render.js';
import { loadHumanAssets } from './human.js';
import { Actor, updateFighter, updateFriend, updateStatic, actorVsVehicles, prewarmPeds } from './actors.js';
import { Traffic, Police, spawnCop } from './traffic.js';
import { snapVenues } from './venues.js';
// Tihar Jail main gate, Jail Road (snapped to the footpath after the net loads)
let JAIL_GATE = { x: -12070, z: -1500 };
import { FX } from './fx.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { createPlayer, PlayerCtl } from './player.js';
import { UI } from './ui.js';
import { Missions } from './missions.js';
import { Life } from './life.js';
import { Orient } from './orient.js';
import { Weather } from './weather.js';
import { Venues } from './venues.js';
import { Net } from './net.js';
import { Places } from './places.js';
import { LifeSim } from './lifesim.js';
import { Interiors } from './interiors.js';
import { Civic } from './civic.js';
import { NpcAI } from './npcai.js';
import { Street } from './street.js';
import { Apps } from './apps.js';

const $ = (id) => document.getElementById(id);
G.fx = FX; G.audio = Audio; G.police = Police; G.ui = UI; G.missions = Missions; G.life = Life; G.diary = [];
G.camYaw = 0; G.camPitch = 0.22; G.shake = 0;

// ------------------------------------------------------------------ quality / renderer
const qParam = new URLSearchParams(location.search).get('q');
const isMobile = matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
// Native APK (Capacitor): deeper build — higher default preset, denser city, autosave, haptics
G.native = Store.native;
// Auto graphics tier: read the GPU name + RAM/cores once and pick a preset that holds 60 fps.
function autoQuality() {
  let gpu = '';
  try { const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl'); const ext = gl && gl.getExtension('WEBGL_debug_renderer_info'); gpu = (gl && (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))) || ''; gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) { /* ignore */ }
  G.gpu = gpu;
  const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 'low';
  if (!isMobile) return /intel|uhd|iris/i.test(gpu) ? 'medium' : 'high';
  let t = 1; // 0 lite · 1 low · 2 medium · 3 high
  const ad = gpu.match(/Adreno[^0-9]*(\d{3})/i), mali = gpu.match(/(Mali|Immortalis)-G(\d+)/i);
  if (ad) { const n = +ad[1]; t = n >= 730 ? 3 : n >= 650 ? 2 : n >= 615 ? 1 : 0; }
  else if (mali) { const n = +mali[2]; t = n >= 710 ? 2 : (n >= 76 && n < 100) || n >= 610 ? 1 : 0; }
  else if (/apple/i.test(gpu)) t = 2;
  else if (/powervr|vivante|mali-t|mali-4/i.test(gpu)) t = 0;
  if (mem <= 2 || cores <= 4) t = 0; else if (mem <= 4) t = Math.min(t, 1); else if (mem <= 6) t = Math.min(t, 2);
  return ['lite', 'low', 'medium', 'high'][t];
}
const savedQ = G.native ? Store.get('quality') : null;
G.quality = qParam && QUALITY[qParam] ? qParam : (savedQ && QUALITY[savedQ] ? savedQ : autoQuality());
if (G.quality === 'lite' && !savedQ) G.settings.fpsCap = 30; // entry-level phones: steady 30 like Free Fire 'Smooth'
G.q = QUALITY[G.quality];
function markQuality() { for (const b of document.querySelectorAll('[data-q]')) b.classList.toggle('on', b.dataset.q === G.quality); }
markQuality();
for (const b of document.querySelectorAll('[data-q]')) b.addEventListener('click', () => { G.quality = b.dataset.q; G.q = QUALITY[G.quality]; markQuality(); Audio.start(); Audio.ui(); });

const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.outputColorSpace = THREE.SRGBColorSpace;
G.renderer = renderer;
const scene = new THREE.Scene(); G.scene = scene;
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 4200); G.camera = camera;
function resize() {
  Orient.update(); const w = Orient.w, h = Orient.h;
  const pr = Math.max(0.45, Math.min(devicePixelRatio || 1, G.q.prMax) * (G.dynScale || 1));
  if (R.composer) resizeRender(w, h, pr); else { renderer.setPixelRatio(pr); renderer.setSize(w, h, false); }
  camera.aspect = w / h;
  camera.fov = w < h ? 78 : 62; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 120));

// ------------------------------------------------------------------ sky, light, water (photoreal)
initRender(renderer, scene, camera);
// Delhi is inland: the old sea plane becomes a dusty ground under-plate (the Yamuna is drawn by the tiles)
const water = R.water; water.material = new THREE.MeshStandardMaterial({ color: '#7d7466', roughness: 1 }); water.position.y = -0.6; water.receiveShadow = false;

// Delhi Metro trains running on the real OSM metro alignments near the player
function makeTrain(colour = '#b0123a') {
  const g = new THREE.Group();
  const body = new THREE.MeshPhysicalMaterial({ color: '#d9dde2', metalness: 0.7, roughness: 0.32, clearcoat: 0.6 });
  const stripe = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.4 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#101820', metalness: 0.2, roughness: 0.05, envMapIntensity: 1.5 });
  const dark = new THREE.MeshStandardMaterial({ color: '#202226', roughness: 0.8 });
  g.userData.cars = [];
  for (let k = 0; k < 6; k++) {
    const car = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.3, 20.5), body); b.position.y = 2.2; b.castShadow = true; car.add(b);
    const s = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.35, 20.52), stripe); s.position.y = 1.2; car.add(s);
    const w = new THREE.Mesh(new THREE.BoxGeometry(3.06, 1.0, 18), glass); w.position.y = 2.75; car.add(w);
    const u = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.7, 18), dark); u.position.y = 0.35; car.add(u);
    g.add(car); g.userData.cars.push(car);
  }
  scene.add(g); return g;
}
const METRO_T = [];
function lineAt(L, d) { // position + heading at arc length d along a rail polyline
  const P = L.pts; if (!L.cum) { L.cum = new Float32Array(L.n); for (let i = 1; i < L.n; i++) L.cum[i] = L.cum[i - 1] + Math.hypot(P[i * 3] - P[i * 3 - 3], P[i * 3 + 2] - P[i * 3 - 1]); }
  d = Math.max(0, Math.min(L.cum[L.n - 1] - 0.01, d)); let lo = 0, hi = L.n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L.cum[m] <= d) lo = m; else hi = m; }
  const t = (d - L.cum[lo]) / Math.max(0.01, L.cum[hi] - L.cum[lo]);
  const x = P[lo * 3] + (P[hi * 3] - P[lo * 3]) * t, y = P[lo * 3 + 1] + (P[hi * 3 + 1] - P[lo * 3 + 1]) * t, z = P[lo * 3 + 2] + (P[hi * 3 + 2] - P[lo * 3 + 2]) * t;
  return [x, y, z, Math.atan2(P[hi * 3] - P[lo * 3], P[hi * 3 + 2] - P[lo * 3 + 2])];
}
let metroT = 0;
function updateMetro(dt, px, pz) {
  metroT -= dt;
  if (metroT <= 0 && NET.rails) { metroT = 3;
    // keep one train on each of the two nearest metro lines (lines with a colour tag)
    const near = NET.rails.filter(L => L.kind === 1 && !L.tunnel && L.n > 3 && (L.bb[2] - L.bb[0]) + (L.bb[3] - L.bb[1]) > 600 && px > L.bb[0] - 900 && px < L.bb[2] + 900 && pz > L.bb[1] - 900 && pz < L.bb[3] + 900).slice(0, 2);
    for (const T of METRO_T) if (!near.includes(T.L)) { scene.remove(T.g); T.dead = true; }
    for (let i = METRO_T.length - 1; i >= 0; i--) if (METRO_T[i].dead) METRO_T.splice(i, 1);
    for (const L of near) if (!METRO_T.some(T => T.L === L)) { lineAt(L, 0); METRO_T.push({ L, g: makeTrain(L.colour), d: Math.random() * L.cum[L.n - 1], dir: Math.random() < 0.5 ? 1 : -1, wait: 0 }); }
  }
  for (const T of METRO_T) {
    const len = T.L.cum[T.L.n - 1];
    if (T.wait > 0) { T.wait -= dt; } else { T.d += T.dir * dt * 22; if (T.d > len - 70 || T.d < 70) { T.dir *= -1; T.wait = 12; T.d = Math.max(70, Math.min(len - 70, T.d)); } }
    T.g.userData.cars.forEach((car, k) => { const [x, y, z, h] = lineAt(T.L, T.d - T.dir * k * 21); car.position.set(x, y + 0.25, z); car.rotation.y = h; });
  }
}

const headlight = new THREE.SpotLight('#fff2c8', 0, 70, 0.55, 0.5, 1.2); scene.add(headlight); scene.add(headlight.target);
function dayNightTick() {
  const P = G.player; const c = P ? (P.vehicle ? P.vehicle.pos : P.pos) : new THREE.Vector3();
  dayNight(c);
  const n = G.night;
  LIGHT_MAT.color.setRGB(1, 0.97, 0.88).multiplyScalar(n > 0.4 ? 6 : 1.4);
  if (TAIL_MAT) TAIL_MAT.color.setRGB(1, 0.05, 0.03).multiplyScalar(n > 0.4 ? 4 : 1.2);
  headlight.intensity = n > 0.4 && P && P.vehicle ? 260 : 0;
}

// ------------------------------------------------------------------ camera
let camDist = 5.5, lookIdle = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function updateCamera(dt) {
  const P = G.player;
  if (G.cineCam) {
    const cc = G.cineCam, k = Math.min(1, dt * (cc.k || 3)); camPos.lerp(new THREE.Vector3(...cc.pos), k); camera.position.copy(camPos); camLook.lerp(new THREE.Vector3(...cc.look), k); camera.lookAt(camLook); if (cc.fov && camera.fov !== cc.fov) { camera.fov = cc.fov; camera.updateProjectionMatrix(); }
    return;
  }
  const sens = 0.0055 * G.settings.sens;
  if (Input.lookDX || Input.lookDY) { lookIdle = 0; G.camYaw -= Input.lookDX * sens; G.camPitch = clamp(G.camPitch + Input.lookDY * sens * 0.8, -0.5, 1.1); }
  else lookIdle += dt;
  const v = P.vehicle;
  const tgt = v ? v.pos : P.pos;
  if (v && G.settings.cam === 2) { // bonnet / hood camera
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading), fl = Math.max(-0.35, Math.min(0.35, (v.yawRate || 0) * 0.25));
    const hx = v.pos.x + fx * v.spec.len * 0.12, hz = v.pos.z + fz * v.spec.len * 0.12, hy = v.pos.y + v.spec.h * 0.92 + 0.12;
    camPos.set(hx, hy, hz); camera.position.copy(camPos);
    const yaw = v.heading + (lookIdle < 1.5 ? angDiff(v.heading, G.camYaw) : 0) + fl * 0.3;
    camLook.set(hx + Math.sin(yaw) * 20, hy - 0.9 - (v.pitch || 0) * 6, hz + Math.cos(yaw) * 20); camera.lookAt(camLook);
    camera.rotateZ(-(v.roll || 0) * 0.5);
    if (G.shake > 0) { camera.position.x += (Math.random() - 0.5) * G.shake * 0.12; camera.position.y += (Math.random() - 0.5) * G.shake * 0.12; G.shake = Math.max(0, G.shake - dt * 2.2); }
    const fov = 70 + Math.min(16, Math.abs(v.speed) * 0.22); if (Math.abs(camera.fov - fov) > 0.2) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }
    return;
  }
  if (v) {
    if (lookIdle > 1.2 && Math.abs(v.speed) > 2) { const want = v.speed < -1 ? v.heading + Math.PI : v.heading; G.camYaw += angDiff(G.camYaw, want) * Math.min(1, dt * 2.2); G.camPitch += (0.12 - G.camPitch) * Math.min(1, dt * 1.5); }
  } else if (G.player.anim.speed > 1 && lookIdle > 2.5 && !(PlayerCtl.aimT > 0)) {
    G.camYaw += angDiff(G.camYaw, P.heading) * Math.min(1, dt * 0.8);
  }
  const want = v ? (G.settings.cam === 1 ? 3.4 + v.spec.len * 0.3 : 4.4 + v.spec.len * 0.4) + Math.min(3, Math.abs(v.speed) * 0.06) : (PlayerCtl.aimT > 0 && P.weapon !== 'fists' ? 3.8 : 5.2);
  camDist += (want - camDist) * Math.min(1, dt * 4);
  const fx = Math.sin(G.camYaw), fz = Math.cos(G.camYaw);
  const side = (!v && PlayerCtl.aimT > 0 && P.weapon !== 'fists') ? 0.9 : 0;
  const lx = tgt.x - fz * side, lz = tgt.z + fx * side;
  const ly = tgt.y + (v ? Math.max(1.3, Math.min(2.6, v.spec.h * 0.85)) : 1.55);
  const cp = Math.cos(G.camPitch), sp = Math.sin(G.camPitch);
  let dx = -fx * cp, dy = sp, dz = -fz * cp;
  // collision
  let dist = camDist; const hit = rayWorld(lx, ly, lz, dx, dy, dz, camDist, 0.5);
  if (hit < camDist) dist = Math.max(1.2, hit - 0.4);
  let px = lx + dx * dist, py = ly + dy * dist, pz = lz + dz * dist;
  const gy = groundAt(px, pz, py); if (py < gy + 0.4 && gy > -10) py = gy + 0.4; if (py < WATER_Y + 0.5) py = WATER_Y + 0.5;
  if (G.shake > 0) { const s = G.shake * 0.35; px += (Math.random() - 0.5) * s; py += (Math.random() - 0.5) * s; pz += (Math.random() - 0.5) * s; G.shake = Math.max(0, G.shake - dt * 2.2); }
  camPos.set(px, py, pz); camera.position.copy(camPos);
  camLook.set(lx + fx * 2, ly + (v ? 0 : -0.1) - Math.max(0, G.camPitch - 0.6) * 0.6, lz + fz * 2); camera.lookAt(camLook);
  if (v) { const fov = (Orient.w < Orient.h ? 74 : 56) + Math.min(14, Math.abs(v.speed) * 0.25); if (Math.abs(camera.fov - fov) > 0.2) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); } }
  else { const fov = Orient.w < Orient.h ? 78 : 62; if (Math.abs(camera.fov - fov) > 0.2) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); } }
}

// ------------------------------------------------------------------ game API
const fade = $('fade');
const Game = {
  addMoney(n, quiet) { G.money += n; G.stats.earned += n; if (!quiet) UI.toast('+' + '₹' + n.toLocaleString('en-IN'), 'money'); },
  spend(n) { G.money -= n; G.stats.spent += n; },
  async fadeTo(fn, msg) {
    const prev = G.mode; G.mode = 'dialogue'; fade.classList.add('on'); await new Promise(r => setTimeout(r, 600));
    await fn(); if (msg) UI.toast(msg, 'ok');
    await new Promise(r => setTimeout(r, 350)); fade.classList.remove('on'); G.mode = prev === 'dialogue' ? 'play' : prev;
  },
  async surrender() {
    const P = G.player; if (G.mode !== 'play' || P.vehicle || P.dead || !(G.wanted > 0)) return;
    G.surrendering = true; G.mode = 'dialogue'; UI.cine(true); P.setWeapon('fists'); P.vel.set(0, 0);
    P.anim.speed = 0; P.anim.handsUp = true; Missions.fail('Surrender kar diya');
    UI.banner('HAATH UPAR', 'Arjun ne surrender kar diya', '', false, 2.4);
    let cops = G.actors.filter(a => a.kind === 'cop' && !a.dead).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos)).slice(0, 2);
    while (cops.length < 2) { const a = P.heading + (cops.length ? 2.2 : -2.2); cops.push(spawnCop(P.pos.x + Math.sin(a) * 6, P.pos.z + Math.cos(a) * 6)); }
    for (const c of cops) { c.hostile = false; c.weapon = 'pistol'; c.setWeapon('pistol'); c.cine = true; }
    const t0 = performance.now(); const yaw0 = G.camYaw;
    await new Promise(res => { const iv = setInterval(() => {
      const t = (performance.now() - t0) / 1000;
      G.camYaw = yaw0 + t * 0.35; G.camPitch = 0.12;
      if (t > 0.9) P.anim.kneel = true;
      cops.forEach((c, i) => { const a = P.heading + Math.PI + (i ? 0.55 : -0.55), r = t < 2.6 ? 1.2 + (2.6 - t) * 2 : 1.1; const tx = P.pos.x + Math.sin(a) * r, tz = P.pos.z + Math.cos(a) * r; c.pos.x += (tx - c.pos.x) * 0.08; c.pos.z += (tz - c.pos.z) * 0.08; c.face?.(P.pos.x, P.pos.z, 1, 1); c.anim.aim = t < 3; c.anim.speed = t < 2.6 ? 1.2 : 0; });
      if (t > 3.1 && !this._cuffed) { this._cuffed = true; Audio.cuffs?.(); G.shake = 0.15; }
      if (t > 4.4) { clearInterval(iv); res(); }
    }, 30); });
    this._cuffed = false;
    for (const c of cops) { c.cine = false; }
    await this.jail(true);
  },
  async jail(surrendered) {
    const P = G.player; G.mode = 'dead'; if (P.vehicle) PlayerCtl.exit();
    const stars = Math.max(1, G.wanted || 1);
    const hours = surrendered ? 4 * stars : 12 * stars;
    const fee = Math.min(G.money, (surrendered ? 400 : 1500) * stars);
    fade.classList.add('on'); await new Promise(r => setTimeout(r, 700));
    $('death-t').textContent = surrendered ? 'CENTRAL JAIL' : 'PAKDA GAYA';
    $('death-s').textContent = `Saza: ${hours} ghante · Jurmana ₹${fee.toLocaleString('en-IN')} · ${surrendered ? 'aadhi goliyan zabt' : 'saare hathiyaar zabt'}`;
    $('death').classList.remove('hidden'); document.body.classList.add('busted'); fade.classList.remove('on');
    Audio.ui('fail');
    await new Promise(r => setTimeout(r, 3600));
    fade.classList.add('on'); await new Promise(r => setTimeout(r, 600));
    $('death').classList.add('hidden'); document.body.classList.remove('busted');
    G.money -= fee; G.stats.spent += fee; G.stats.busted++;
    for (const k of Object.keys(G.ammo)) G.ammo[k] = surrendered ? Math.floor(G.ammo[k] / 2) : 0;
    if (!surrendered) for (const k of Object.keys(G.weapons)) if (k !== 'fists') G.weapons[k] = false;
    G.clock += hours * 60; while (G.clock >= 1440) { G.clock -= 1440; G.day++; }
    G.jailed = (G.jailed || 0) + hours;
    P.dead = false; P.anim.dead = false; P.anim.kneel = false; P.anim.handsUp = false; P.hp = P.maxHp; P.armor = 0;
    P.pos.set(JAIL_GATE.x, 0.15, JAIL_GATE.z); P.vel.set(0, 0); P.vy = 0; P.heading = -Math.PI / 2; G.camYaw = -Math.PI / 2;
    P.removed = false; if (!G.actors.includes(P)) G.actors.push(P); P.mesh.visible = true; P.setWeapon('fists');
    Police.clear(); G.surrendering = false; UI.cine(false);
    for (const a of [...G.actors]) if (a.kind === 'cop') a.remove();
    G.hunger = Math.max(G.hunger, 40);
    G.mode = 'play'; fade.classList.remove('on');
    UI.toast(`Tihar Jail se riha — Din ${G.day}. ${surrendered ? 'Surrender se saza kam hui.' : ''}`, 'ok');
  },
  async respawn(kind) {
    if (kind === 'busted') { const P = G.player; G.mode = 'dead'; G.slowT = 1.2; P.anim.handsUp = true; P.anim.kneel = true; Missions.fail('Pakde gaye'); Audio.cuffs?.(); UI.banner('PAKDA GAYA', 'Police ne daboch liya', '', true, 2.2); await new Promise(r => setTimeout(r, 2200)); return this.jail(false); }
    const P = G.player; G.mode = 'dead'; G.slowT = 1.2;
    if (P.vehicle) PlayerCtl.exit();
    Missions.fail(kind === 'busted' ? 'Pakde gaye' : 'Arjun khallas ho gaya');
    $('death-t').textContent = kind === 'busted' ? 'PAKDA GAYA' : 'KHALLAS';
    const fee = kind === 'busted' ? Math.min(G.money, 1500) : Math.min(G.money, 1000);
    $('death-s').textContent = kind === 'busted' ? `Police ne ${'₹' + fee.toLocaleString('en-IN')} ki rishwat li. Goliyan zabt.` : `AIIMS ka bill: ${'₹' + fee.toLocaleString('en-IN')}`;
    $('death').classList.remove('hidden'); document.body.classList.add(kind === 'busted' ? 'busted' : 'wasted');
    Audio.ui('fail');
    await new Promise(r => setTimeout(r, 3200));
    fade.classList.add('on'); await new Promise(r => setTimeout(r, 600));
    $('death').classList.add('hidden'); document.body.classList.remove('busted', 'wasted');
    G.money -= fee; G.stats.spent += fee;
    if (kind === 'busted') { G.stats.busted++; G.ammo.pistol = Math.floor(G.ammo.pistol / 2); G.ammo.smg = Math.floor(G.ammo.smg / 2); }
    else G.stats.wasted++;
    const R = kind === 'busted' ? POI.police : POI.hospital;
    P.dead = false; P.anim.dead = false; P.hp = P.maxHp; P.armor = 0; P.pos.set(R.x, 0.15, R.z - 1.5); P.vel.set(0, 0); P.vy = 0; P.heading = Math.PI; G.camYaw = Math.PI;
    P.removed = false; if (!G.actors.includes(P)) G.actors.push(P); P.mesh.visible = true; P.setWeapon('fists');
    Police.clear(); G.hunger = Math.max(G.hunger, 50);
    for (const a of [...G.actors]) if (a.kind === 'cop') a.remove();
    G.clock += 180;
    G.mode = 'play'; fade.classList.remove('on');
  },
  wasted() { if (G.mode === 'dead') return; this.respawn('wasted'); },
  busted() { if (G.mode === 'dead' || G.player.dead) return; this.respawn('busted'); },
  setQuality(q) { G.quality = q; G.q = QUALITY[q]; G.dynScale = 1; resize(); setupShadows(); markQuality(); if (G.native) Store.set('quality', q); },
  async teleport(x, z) {
    const P = G.player, fade = $('fade'); fade.classList.add('on'); await new Promise(r => setTimeout(r, 650));
    if (P.vehicle) PlayerCtl.exit();
    P.pos.set(x, groundAt(x, z, 20) + 0.1, z); P.vel.set(0, 0); P.vy = 0; Police.clear();
    for (let i = 0; i < 30; i++) { Traffic.carT = 0; Traffic.pedT = 0; Traffic.parkT = 0; Traffic.update(0.02); }
    fade.classList.remove('on');
  },
  unstick() { const P = G.player; const v = P.vehicle; if (v) { v.pos.y += 1.5; v.pitch = 0; v.roll = 0; v.speed = 0; v.sink = 0; } else { P.pos.y += 1; } UI.toast('Seedha kar diya', 'ok'); },
};
G.game = Game;

function setupShadows() {
  // PCFSoft = many taps per pixel; plain PCF on phones is ~2x cheaper and looks almost the same
  renderer.shadowMap.enabled = G.q.shadows; renderer.shadowMap.type = G.q.tier === 'high' || G.q.tier === 'ultra' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = (G.q.shadowEvery || 1) <= 1;
  const sun = R.sun; sun.castShadow = G.q.shadows;
  if (G.q.shadows) {
    if (sun.shadow.map && sun.shadow.mapSize.x !== G.q.shadowMap) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    sun.shadow.mapSize.set(G.q.shadowMap, G.q.shadowMap); const s = sun.shadow.camera, r = G.q.shadowR;
    s.left = -r; s.right = r; s.top = r; s.bottom = -r; s.near = 50; s.far = 650; s.updateProjectionMatrix();
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
  }
  renderer.shadowMap.needsUpdate = true;
}
resize();

// ------------------------------------------------------------------ start flow
let built = false;
async function build() {
  $('title').classList.add('hidden'); $('loading').classList.remove('hidden');
  const fill = $('load-fill'), msg = $('load-msg');
  const progress = (p, m) => { fill.style.width = Math.round(p * 100) + '%'; if (m) msg.textContent = m; };
  await new Promise(r => setTimeout(r, 60));
  resize();
  setupShadows(); setCheapMats(!!G.q.cheapMats);
  progress(0.05, 'Sadkein bichha rahe hain…');
  await new Promise(r => setTimeout(r, 30));
  const res = await buildCity(scene, progress);
  snapVenues(); { const j = walkPt(JAIL_GATE.x, JAIL_GATE.z); JAIL_GATE = { x: j.x, z: j.z }; }
  UI.setMapImage(res.mapCanvas);
  progress(0.9, 'Logon ko jaga rahe hain…'); await new Promise(r => setTimeout(r, 30));
  FX.init(scene); Weather.init(); Venues.init(); G.life = Life; if (res.glows) addLampGlows(res.glows);
  progress(0.9, 'Kirdaar taiyaar ho rahe hain…');
  await loadHumanAssets((p) => progress(0.9 + p * 0.08));
  // v7: real vehicle models for the commonest traffic first (rest stream in while you play)
  progress(0.98, 'Gaadiyan aa rahi hain…');
  await Promise.race([preloadModels(['hatch_swift', 'hatch_alto', 'sedan_dzire', 'suv_creta', 'rickshaw', 'bike_splendor', 'scooter_activa', 'muv_innova', 'bus', 'truck', 'police', 'taxi', 'sedan', 'suv', 'van', 'erick']), new Promise(r => setTimeout(r, 12000))]);
  prewarmPeds(G.q.tier === 'lite' ? 8 : 12); prewarmCars([['police', 2], ['taxi', 2], ['rickshaw', 2], ['sedan', 2], ['suv', 1], ['van', 1]]);
  createPlayer(POI.station.x - 6, POI.station.z - 0.5);
  G.player.heading = G.camYaw = Math.atan2(20, -12);
  try { LifeSim.init(); Interiors.init(); Civic.init(); } catch (e) { console.error('v5 init', e); }
  try { NpcAI.init(); Street.init(); Apps.init(); } catch (e) { console.error('v6 init', e); }
  UI.init(); Input.init(); G.weatherSys = Weather; Net.init(); Places.init();
  // pre-warm traffic around the player
  for (let i = 0; i < 40; i++) { Traffic.carT = 0; Traffic.pedT = 0; Traffic.parkT = 0; Traffic.update(0.02); }
  progress(1, 'Chalo!');
  dayNightTick(); renderer.compile(scene, camera);
  await new Promise(r => setTimeout(r, 200));
  $('loading').classList.add('hidden'); $('hud').classList.remove('hidden'); $('controls').classList.remove('hidden');
  buildCullList(); built = true; G.mode = 'play';
  if (G.native) {
    G.haptic = (ms) => { try { navigator.vibrate?.(ms); } catch (e) { } };
    const sv = Store.get('autosave'); if (sv && UI.loadCode(sv)) { startMode = startMode === 'story' && G.missions?.storyIdx > 0 ? 'free' : startMode; UI.toast('Autosave load ho gaya', 'ok'); }
    setInterval(() => { if (G.mode === 'play' && !G.missions?.active) Store.set('autosave', UI.saveCode()); }, 45000);
    document.addEventListener('visibilitychange', () => { if (document.hidden && !G.missions?.active) Store.set('autosave', UI.saveCode()); });
  }
  if (startMode === 'story') Missions.start(Missions.story[0]);
  else {
    G.money = Math.max(G.money, 50000); G.ui?.banner('FREE ROAM', 'Dilli NCR aapka hai', 'Koi mission zaroori nahi — naukri, dukaan, gym, property, business, gang ya rally. Mission jab chaho map ke ! se shuru karo.', false, 5);
    if (startMode === 'online') setTimeout(() => Net.open(), 600);
  }
}
let startMode = 'story';
// Browser "native" mode: fullscreen (hides the URL/address bar) + landscape lock on the first tap.
// Must run inside the click handler (user gesture). iPhone Safari has no Fullscreen API, so there the
// CSS rotation from orient.js plus "Add to Home Screen" (manifest: fullscreen/landscape) is the fallback.
async function goNative() {
  if (G.native) return;
  const el = document.documentElement;
  try { if (!document.fullscreenElement) await (el.requestFullscreen?.({ navigationUI: 'hide' }) || el.webkitRequestFullscreen?.()); } catch (e) { }
  try { await screen.orientation?.lock?.('landscape'); } catch (e) { }
  setTimeout(() => { Orient.update(); resize(); }, 250);
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && G.mode === 'play' && matchMedia('(pointer:coarse)').matches) $('fs-btn')?.classList.remove('hidden'); else $('fs-btn')?.classList.add('hidden'); });
$('btn-start').addEventListener('click', () => { goNative(); Audio.start(); startMode = 'story'; if (!built) build(); });
$('btn-free')?.addEventListener('click', () => { goNative(); Audio.start(); startMode = 'free'; if (!built) build(); });
$('btn-online')?.addEventListener('click', () => { goNative(); Audio.start(); startMode = 'online'; if (!built) build(); });
if (new URLSearchParams(location.search).get('room')) startMode = 'online';
$('fs-btn')?.addEventListener('click', () => goNative());
$('btn-howto').addEventListener('click', () => $('howto').classList.toggle('hidden'));

// ------------------------------------------------------------------ main loop
let last = performance.now();
const PF = (window.__pf = { on: false, t: {}, mx: {} });
function pf(k, f) { if (!PF.on) return f(); const t0 = performance.now(); const r = f(); const d = performance.now() - t0; PF.t[k] = (PF.t[k] || 0) + d; PF.mx[k] = Math.max(PF.mx[k] || 0, d); return r; }
function step(dt) {
  G.realDt = dt;
  const live = G.mode === 'play' || G.mode === 'dialogue' || G.mode === 'dead';
  if (!built) return;
  if (Input.take('pause')) { if (UI.overlay) UI.closeOverlay(UI.overlay === 'pause' ? 'pause' : UI.overlay); else UI.pause(true); }
  if (Input.take('map')) { if (UI.overlay === 'mapview') UI.closeOverlay('mapview'); else UI.openMap(); }
  if (Input.take('phone')) { if (UI.overlay === 'phone') UI.closeOverlay('phone'); else UI.openPhone(); }
  if (Input.take('reset')) Game.unstick();
  if (Input.take('radio') && G.player?.vehicle) Audio.setStation(Audio.station + 1);
  Net.update(dt);
  if (G.paused || !live) { Input.endFrame(); return; }
  if (G.slowT > 0) { G.slowT -= dt; dt *= 0.3; }
  { const gu = R.grade?.uniforms, P0 = G.player, k = Math.min(1, G.realDt * 3);
    if (gu) { gu.letter.value += ((G.cine ? 0.2 : 0) - gu.letter.value) * k; gu.mono.value += ((G.mode === 'dead' ? 0.92 : 0) - gu.mono.value) * k;
      gu.hurt.value += ((P0 && !P0.dead ? Math.max(0, Math.min(0.85, 1 - P0.hp / P0.maxHp * 2.4)) : 0) - gu.hurt.value) * k; } }
  G.time += dt;
  if (G.mode === 'play') {
    G.clock += dt * (G.timeScale || 1);
    if (G.clock >= 1440) { G.clock -= 1440; G.day++; }
  }
  const P = G.player;
  pf('player', () => PlayerCtl.update(dt));
  pf('traffic', () => Traffic.update(dt));
  pf('police', () => Police.update(dt));
  const cx = camera.position.x, cz = camera.position.z;
  const _ta = performance.now();
  for (let i = G.actors.length - 1; i >= 0; i--) {
    const a = G.actors[i]; if (!a) continue;
    a.distToCam = Math.hypot(a.pos.x - cx, a.pos.z - cz);
    if (a.kind === 'goon' || a.kind === 'boss') { updateFighter(a, dt); }
    else if (a.kind === 'friend') updateFriend(a, dt);
    else if (a.kind === 'npc') updateStatic(a, dt);
    if (a.kind !== 'player' && a.distToCam < 160) { if (!a.vehicle) actorVsVehicles(a, dt); a.animate(dt); }
    a.mesh.visible = a.kind === 'player' ? (!P.vehicle || (PlayerCtl.canSeat(P.vehicle) && G.settings.cam !== 2)) : (!a.vehicle && a.distToCam < (a.kind === 'ped' ? (G.q.pedDist || 170) : 170));
    if (a.dead && a.kind === 'goon' && !a.mission) { a.deadT += dt; if (a.deadT > 20) a.remove(); }
  }
  if (PF.on) { const d = performance.now() - _ta; PF.t.actors = (PF.t.actors || 0) + d; PF.mx.actors = Math.max(PF.mx.actors || 0, d); }
  pf('vcoll', () => vehicleCollisions(dt));
  for (const v of G.vehicles) { v.distToCam = Math.hypot(v.pos.x - cx, v.pos.z - cz); v.mesh.visible = v.distToCam < G.q.fogFar * 0.75; if (v.mesh.visible && v.setLod) v.setLod(v.distToCam > (v.model?.lodGrp ? (G.q.vlod || 45) : (G.q.lodDist || 120)) && v !== P.vehicle); }
  pf('cull', () => cullTick());
  pf('world', () => updateWorld(dt, { position: P.vehicle ? P.vehicle.pos : P.pos })); pf('metro', () => updateMetro(dt, camera.position.x, camera.position.z));
  pf('fx', () => FX.update(dt)); pf('missions', () => Missions.update(dt)); pf('life', () => Life.update(dt)); pf('l5', () => { LifeSim.update(dt); Interiors.update(dt); Civic.update(dt); try { NpcAI.update(dt); Street.update(dt); Apps.update(dt); } catch (e) { if (!G._v6e) { G._v6e = 1; console.error('v6', e); } } }); pf('ui', () => UI.update(dt)); pf('audio', () => Audio.update(dt));
  updateCamera(dt);
  pf('daynight', () => dayNightTick());
  pf('weather', () => Weather.update(dt, camera)); pf('venues', () => Venues.update(dt)); pf('places', () => Places.update(dt));
  pf('updRender', () => updateRender(dt, camera));
  if (P.vehicle) { const v = P.vehicle; headlight.position.set(v.pos.x + Math.sin(v.heading) * 2, v.pos.y + 1.2, v.pos.z + Math.cos(v.heading) * 2); headlight.target.position.set(v.pos.x + Math.sin(v.heading) * 25, v.pos.y, v.pos.z + Math.cos(v.heading) * 25); }
  Input.endFrame();
}
// ------------------------------------------------------------------ distance culling (city chunks / instanced cells)
const cullList = [];
function buildCullList() {
  cullList.length = 0; const v = new THREE.Vector3();
  for (const o of scene.children) {
    if (!o.userData.cull || !o.geometry) continue;
    const bs = o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere; if (!bs) continue;
    v.copy(bs.center).applyMatrix4(o.matrixWorld); cullList.push({ o, x: v.x, z: v.z, r: bs.radius });
  }
  G.cullCount = cullList.length;
}
let cullI = 0;
function cullTick() {
  if (!cullList.length) return;
  const cx = camera.position.x, cz = camera.position.z, far = G.q.fogFar * 1.15 + (G.interior ? 0 : 0);
  const n = Math.min(cullList.length, 160); // spread over frames
  for (let k = 0; k < n; k++) { const c = cullList[cullI]; cullI = (cullI + 1) % cullList.length; c.o.visible = Math.hypot(c.x - cx, c.z - cz) - c.r < far; }
}
// ------------------------------------------------------------------ dynamic resolution + frame pacing
G.dynScale = 1; let ftAvg = 16.7, ftT = 0, slowT = 0, sdt = 1 / 60, shF = 0;
function perfGovernor(rawMs, dt) {
  if (rawMs > 250 || G.mode !== 'play' || document.hidden) return;
  const cap = G.settings.fpsCap || 0; if (cap && cap < 60) rawMs *= cap / 60; // judge against the chosen budget
  ftAvg += (rawMs - ftAvg) * 0.06; ftT += dt;
  if (ftT < 1.2) return; ftT = 0;
  const auto = G.settings.autoRes !== false;
  if (!auto) { if (G.dynScale !== 1) { G.dynScale = 1; resize(); } return; }
  if (ftAvg > 21 && G.dynScale > 0.62) { G.dynScale = Math.max(0.6, G.dynScale - 0.1); resize(); }
  else if (ftAvg < 14.5 && G.dynScale < 1) { G.dynScale = Math.min(1, G.dynScale + 0.05); resize(); }
  // still slow at minimum resolution -> drop heavy effects one by one
  if (G.dynScale <= 0.62 && ftAvg > 26) slowT += 1.2; else slowT = 0;
  if (slowT >= 4) {
    slowT = 0;
    if (G.q.post !== false) { G.q = { ...G.q, post: false }; UI.toast('Smooth mode: effects kam kiye', 'ok'); }
    else if (G.q.shadows) { G.q = { ...G.q, shadows: false }; setupShadows(); UI.toast('Smooth mode: shadows band', 'ok'); }
  }
}
G.perf = () => ({ ftAvg: +ftAvg.toFixed(1), dynScale: G.dynScale, quality: G.quality, gpu: G.gpu, post: G.q.post, shadows: G.q.shadows, cull: cullList.filter(c => c.o.visible).length + '/' + cullList.length });
function frame(now) {
  // frame limiter (Free Fire "High FPS" toggle): 30 fps on weak phones halves GPU heat and keeps pacing even
  const cap = G.settings.fpsCap || 0; if (cap && last && now - last < 1000 / cap - 2.5) { requestAnimationFrame(frame); return; }
  const raw = now - last; last = now;
  // smooth dt: a single hitch no longer makes the world jump forward
  const dt = Math.max(0, Math.min(0.05, raw / 1000)); sdt += (Math.min(dt, sdt * 2.2) - sdt) * 0.35; sdt = Math.max(0.004, Math.min(0.05, sdt || 1 / 60));
  if (!G.manualTime) {
    step(sdt);
    if (built) {
      const se = G.q.shadows ? (G.q.shadowEvery || 1) : 0;
      if (se > 1) renderer.shadowMap.needsUpdate = (++shF % se) === 0;
      renderFrame(); perfGovernor(raw, dt);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ------------------------------------------------------------------ test hooks
window.advanceTime = (ms) => { G.manualTime = true; const n = Math.max(1, Math.round(ms / (1000 / 60))); for (let i = 0; i < n; i++) step(1 / 60); if (built) renderFrame(); };
window.render_game_to_text = () => {
  const P = G.player;
  if (!P) return JSON.stringify({ mode: G.mode, built });
  const pp = P.vehicle ? P.vehicle.pos : P.pos;
  return JSON.stringify({
    note: 'world coords: x east, z south, y up. camYaw 0 looks +z',
    mode: G.mode, paused: G.paused, overlay: UI.overlay || null, quality: G.quality,
    player: { x: +pp.x.toFixed(1), y: +pp.y.toFixed(1), z: +pp.z.toFixed(1), hp: Math.round(P.hp), armor: Math.round(P.armor), weapon: P.weapon, inCar: P.vehicle ? P.vehicle.type : null, speed: P.vehicle ? +P.vehicle.speed.toFixed(1) : +P.anim.speed.toFixed(1) },
    clock: `${Math.floor(G.clock / 60)}:${String(Math.floor(G.clock % 60)).padStart(2, '0')}`, day: G.day, money: G.money, wanted: G.wanted, hunger: Math.round(G.hunger),
    mission: Missions.active ? { id: Missions.active.def.id, objective: document.getElementById('objective').textContent, target: Missions.target() } : null, storyIdx: Missions.storyIdx,
    prompt: Life.current ? Life.current[0] : null,
    dialogue: G.mode === 'dialogue' ? document.getElementById('dlg-text').textContent : null,
    counts: { vehicles: G.vehicles.length, actors: G.actors.length, peds: G.actors.filter(a => a.kind === 'ped').length, cops: G.actors.filter(a => a.kind === 'cop').length, hostiles: G.actors.filter(a => a.hostile && !a.dead && a.kind !== 'cop').length },
    nearCar: (() => { const v = PlayerCtl.nearCar && !P.vehicle ? PlayerCtl.nearCar() : null; return v ? { type: v.type, d: +Math.hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z).toFixed(1) } : null; })(),
    bonds: G.bonds,
  });
};
window.__G = G; window.__dbg = { Street, Apps, NpcAI, PlayerCtl, Vehicle, Input, spawnCop, Police, Actor };
