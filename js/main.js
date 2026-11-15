import * as THREE from 'three';
import { G, QUALITY } from './state.js';
import { buildCity, MAT, POI, rayWorld, METRO, WATER_Y, COAST, groundAt, ISLAND, rp } from './city.js';
import { toon, OUTLINE, canvasTex, clamp, lerp, angDiff, B } from './toon.js';
import { vehicleCollisions, Vehicle, LIGHT_MAT, TAIL_MAT } from './vehicle.js';
import { initRender, resizeRender, dayNight, updateRender, renderFrame, addLampGlows, R } from './render.js';
import { loadHumanAssets } from './human.js';
import { updateFighter, updateFriend, updateStatic, actorVsVehicles } from './actors.js';
import { Traffic, Police } from './traffic.js';
import { FX } from './fx.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { createPlayer, PlayerCtl } from './player.js';
import { UI } from './ui.js';
import { Missions } from './missions.js';
import { Life } from './life.js';
import { Orient } from './orient.js';

const $ = (id) => document.getElementById(id);
G.fx = FX; G.audio = Audio; G.police = Police; G.ui = UI; G.missions = Missions; G.life = Life; G.diary = [];
G.camYaw = 0; G.camPitch = 0.22; G.shake = 0;

// ------------------------------------------------------------------ quality / renderer
const qParam = new URLSearchParams(location.search).get('q');
const isMobile = matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
G.quality = qParam && QUALITY[qParam] ? qParam : (isMobile ? 'low' : 'medium');
G.q = QUALITY[G.quality];
function markQuality() { for (const b of document.querySelectorAll('[data-q]')) b.classList.toggle('on', b.dataset.q === G.quality); }
markQuality();
for (const b of document.querySelectorAll('[data-q]')) b.addEventListener('click', () => { G.quality = b.dataset.q; G.q = QUALITY[G.quality]; markQuality(); Audio.start(); Audio.ui(); });

const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
G.renderer = renderer;
const scene = new THREE.Scene(); G.scene = scene;
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 2400); G.camera = camera;
function resize() {
  Orient.update(); const w = Orient.w, h = Orient.h;
  if (R.composer) resizeRender(w, h, Math.min(devicePixelRatio || 1, G.q.prMax)); else { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, G.q.prMax)); renderer.setSize(w, h, false); }
  camera.aspect = w / h;
  camera.fov = w < h ? 78 : 62; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 120));

// ------------------------------------------------------------------ sky, light, water (photoreal)
initRender(renderer, scene, camera);
const water = R.water; water.position.y = WATER_Y;

// distant hazy mountains
function backdrop() {
  const mat = new THREE.MeshStandardMaterial({ color: '#5d6a62', roughness: 1, flatShading: true });
  for (let k = 0; k < 26; k++) {
    const a = k / 26 * Math.PI * 2, d = 1500 + (k % 3) * 120; const h = 160 + ((k * 37) % 7) * 40;
    const g = new THREE.ConeGeometry(220 + (k % 4) * 40, h, 9, 4); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < h / 2 - 1) { const n = Math.sin(p.getX(i) * 0.05 + k) * Math.cos(p.getZ(i) * 0.04) * 22; p.setX(i, p.getX(i) + n); p.setZ(i, p.getZ(i) - n * 0.7); } }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.position.set(Math.cos(a) * d + 200, h / 2 - 20, Math.sin(a) * d); if (m.position.x < -1500 && Math.abs(m.position.z) < 900) continue; scene.add(m);
  }
}

// metro train
function makeTrain() {
  const g = new THREE.Group();
  const body = new THREE.MeshPhysicalMaterial({ color: '#d9dde2', metalness: 0.7, roughness: 0.32, clearcoat: 0.6 });
  const stripe = new THREE.MeshStandardMaterial({ color: '#b0123a', roughness: 0.4 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#101820', metalness: 0.2, roughness: 0.05, envMapIntensity: 1.5 });
  const dark = new THREE.MeshStandardMaterial({ color: '#202226', roughness: 0.8 });
  for (let k = 0; k < 4; k++) {
    const car = new THREE.Group(); car.position.z = k * 19;
    const b = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.4, 18), body); b.position.y = 2.2; b.castShadow = true; car.add(b);
    const r = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 18, 16, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1, 0.18, 1), body); r.position.y = 3.9; car.add(r);
    const s = new THREE.Mesh(new THREE.BoxGeometry(3.24, 0.35, 18.02), stripe); s.position.y = 1.15; car.add(s);
    const w = new THREE.Mesh(new THREE.BoxGeometry(3.26, 1.0, 15.6), glass); w.position.y = 2.75; car.add(w);
    const u = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.7, 16), dark); u.position.y = 0.35; car.add(u);
    g.add(car);
  }
  g.position.set(METRO.x, METRO.y + 0.2, -900); scene.add(g); return g;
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
    const cc = G.cineCam; camPos.lerp(new THREE.Vector3(...cc.pos), Math.min(1, dt * 3)); camera.position.copy(camPos); camLook.lerp(new THREE.Vector3(...cc.look), Math.min(1, dt * 3)); camera.lookAt(camLook);
    return;
  }
  const sens = 0.0055 * G.settings.sens;
  if (Input.lookDX || Input.lookDY) { lookIdle = 0; G.camYaw -= Input.lookDX * sens; G.camPitch = clamp(G.camPitch + Input.lookDY * sens * 0.8, -0.5, 1.1); }
  else lookIdle += dt;
  const v = P.vehicle;
  const tgt = v ? v.pos : P.pos;
  if (v) {
    if (lookIdle > 1.2 && Math.abs(v.speed) > 2) { const want = v.speed < -1 ? v.heading + Math.PI : v.heading; G.camYaw += angDiff(G.camYaw, want) * Math.min(1, dt * 2.2); G.camPitch += (0.2 - G.camPitch) * Math.min(1, dt * 1.5); }
  } else if (G.player.anim.speed > 1 && lookIdle > 2.5 && !(PlayerCtl.aimT > 0)) {
    G.camYaw += angDiff(G.camYaw, P.heading) * Math.min(1, dt * 0.8);
  }
  const want = v ? 8.5 + v.spec.len * 0.4 + Math.min(4, Math.abs(v.speed) * 0.1) : (PlayerCtl.aimT > 0 && P.weapon !== 'fists' ? 3.8 : 5.2);
  camDist += (want - camDist) * Math.min(1, dt * 4);
  const fx = Math.sin(G.camYaw), fz = Math.cos(G.camYaw);
  const side = (!v && PlayerCtl.aimT > 0 && P.weapon !== 'fists') ? 0.9 : 0;
  const lx = tgt.x - fz * side, lz = tgt.z + fx * side;
  const ly = tgt.y + (v ? 1.8 : 1.55);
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
  if (v) { const fov = (Orient.w < Orient.h ? 78 : 62) + Math.min(14, Math.abs(v.speed) * 0.25); if (Math.abs(camera.fov - fov) > 0.2) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); } }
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
  async respawn(kind) {
    const P = G.player; G.mode = 'dead'; G.slowT = 1.2;
    if (P.vehicle) PlayerCtl.exit();
    Missions.fail(kind === 'busted' ? 'Pakde gaye' : 'Arjun khallas ho gaya');
    $('death-t').textContent = kind === 'busted' ? 'PAKDA GAYA' : 'KHALLAS';
    const fee = kind === 'busted' ? Math.min(G.money, 1500) : Math.min(G.money, 1000);
    $('death-s').textContent = kind === 'busted' ? `Police ne ${'₹' + fee.toLocaleString('en-IN')} ki rishwat li. Goliyan zabt.` : `Jeevan Hospital ka bill: ${'₹' + fee.toLocaleString('en-IN')}`;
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
  setQuality(q) { G.quality = q; G.q = QUALITY[q]; resize(); setupShadows(); markQuality(); },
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
  renderer.shadowMap.enabled = G.q.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
let train = null, built = false;
async function build() {
  $('title').classList.add('hidden'); $('loading').classList.remove('hidden');
  const fill = $('load-fill'), msg = $('load-msg');
  const progress = (p, m) => { fill.style.width = Math.round(p * 100) + '%'; if (m) msg.textContent = m; };
  await new Promise(r => setTimeout(r, 60));
  resize();
  renderer.shadowMap.enabled = G.q.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  setupShadows();
  progress(0.05, 'Sadkein bichha rahe hain…');
  await new Promise(r => setTimeout(r, 30));
  const res = buildCity(scene, progress);
  UI.setMapImage(res.mapCanvas);
  progress(0.9, 'Logon ko jaga rahe hain…'); await new Promise(r => setTimeout(r, 30));
  backdrop(); train = makeTrain(); FX.init(scene); if (res.glows) addLampGlows(res.glows);
  progress(0.9, 'Kirdaar taiyaar ho rahe hain…');
  await loadHumanAssets((p) => progress(0.9 + p * 0.08));
  createPlayer(POI.station.x - 6, POI.station.z - 0.5);
  G.player.heading = G.camYaw = Math.atan2(20, -12);
  UI.init(); Input.init();
  // pre-warm traffic around the player
  for (let i = 0; i < 40; i++) { Traffic.carT = 0; Traffic.pedT = 0; Traffic.parkT = 0; Traffic.update(0.02); }
  progress(1, 'Chalo!');
  dayNightTick(); renderer.compile(scene, camera);
  await new Promise(r => setTimeout(r, 200));
  $('loading').classList.add('hidden'); $('hud').classList.remove('hidden'); $('controls').classList.remove('hidden');
  built = true; G.mode = 'play';
  Missions.start(Missions.story[0]);
}
$('btn-start').addEventListener('click', () => { Audio.start(); if (!built) build(); });
$('btn-howto').addEventListener('click', () => $('howto').classList.toggle('hidden'));

// ------------------------------------------------------------------ main loop
let last = performance.now();
function step(dt) {
  G.realDt = dt;
  const live = G.mode === 'play' || G.mode === 'dialogue' || G.mode === 'dead';
  if (!built) return;
  if (Input.take('pause')) { if (UI.overlay) UI.closeOverlay(UI.overlay === 'pause' ? 'pause' : UI.overlay); else UI.pause(true); }
  if (Input.take('map')) { if (UI.overlay === 'mapview') UI.closeOverlay('mapview'); else UI.openMap(); }
  if (Input.take('phone')) { if (UI.overlay === 'phone') UI.closeOverlay('phone'); else UI.openPhone(); }
  if (Input.take('reset')) Game.unstick();
  if (Input.take('radio') && G.player?.vehicle) Audio.setStation(Audio.station + 1);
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
  PlayerCtl.update(dt);
  Traffic.update(dt);
  Police.update(dt);
  const cx = camera.position.x, cz = camera.position.z;
  for (let i = G.actors.length - 1; i >= 0; i--) {
    const a = G.actors[i]; if (!a) continue;
    a.distToCam = Math.hypot(a.pos.x - cx, a.pos.z - cz);
    if (a.kind === 'goon' || a.kind === 'boss') { updateFighter(a, dt); }
    else if (a.kind === 'friend') updateFriend(a, dt);
    else if (a.kind === 'npc') updateStatic(a, dt);
    if (a.kind !== 'player' && a.distToCam < 160) { if (!a.vehicle) actorVsVehicles(a, dt); a.animate(dt); }
    a.mesh.visible = a.kind === 'player' ? !P.vehicle : (!a.vehicle && a.distToCam < 170);
    if (a.dead && a.kind === 'goon' && !a.mission) { a.deadT += dt; if (a.deadT > 20) a.remove(); }
  }
  vehicleCollisions(dt);
  for (const v of G.vehicles) { v.distToCam = Math.hypot(v.pos.x - cx, v.pos.z - cz); v.mesh.visible = v.distToCam < G.q.fogFar * 0.75; }
  if (train) { train.position.z += dt * 22; if (train.position.z > 820) train.position.z = -900; }
  FX.update(dt); Missions.update(dt); Life.update(dt); UI.update(dt); Audio.update(dt);
  updateCamera(dt);
  dayNightTick();
  updateRender(dt, camera);
  if (P.vehicle) { const v = P.vehicle; headlight.position.set(v.pos.x + Math.sin(v.heading) * 2, v.pos.y + 1.2, v.pos.z + Math.cos(v.heading) * 2); headlight.target.position.set(v.pos.x + Math.sin(v.heading) * 25, v.pos.y, v.pos.z + Math.cos(v.heading) * 25); }
  Input.endFrame();
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!G.manualTime) step(dt);
  if (built) renderFrame();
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
window.__G = G;
