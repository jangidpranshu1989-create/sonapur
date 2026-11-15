import * as THREE from 'three';
import { G, QUALITY } from './state.js';
import { buildCity, MAT, POI, rayWorld, METRO, WATER_Y, COAST, groundAt, ISLAND, rp } from './city.js';
import { toon, OUTLINE, canvasTex, clamp, lerp, angDiff, B } from './toon.js';
import { vehicleCollisions, Vehicle, LIGHT_MAT } from './vehicle.js';
import { updateFighter, updateFriend, updateStatic, actorVsVehicles } from './actors.js';
import { Traffic, Police } from './traffic.js';
import { FX } from './fx.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { createPlayer, PlayerCtl } from './player.js';
import { UI } from './ui.js';
import { Missions } from './missions.js';
import { Life } from './life.js';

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
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, G.q.prMax));
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w < h ? 78 : 62; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ------------------------------------------------------------------ sky, light, water
const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 24, 12), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color('#5aa9ff') }, mid: { value: new THREE.Color('#bfe3ff') }, bot: { value: new THREE.Color('#ffe2c4') }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color('#fff2c4') }, stars: { value: 0 } },
  vertexShader: `varying vec3 vP; void main(){ vP=normalize(position); vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position=p.xyww; }`,
  fragmentShader: `uniform vec3 top,mid,bot,sunDir,sunCol; uniform float stars; varying vec3 vP;
  float h(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,45.164)))*43758.5453); }
  void main(){ float y=vP.y; vec3 c = y>0. ? mix(mid,top,smoothstep(0.,.55,y)) : mix(mid,bot,smoothstep(0.,-.25,y));
    c = mix(c, bot, (1.-smoothstep(0.,.18,abs(y)))*.55);
    float s = dot(normalize(vP), normalize(sunDir)); c += sunCol*smoothstep(.9975,.999,s)*1.2 + sunCol*pow(max(s,0.),24.)*.35;
    vec3 q=floor(vP*260.); float st = step(.997,h(q))*stars*smoothstep(0.,.3,y); c += vec3(st);
    gl_FragColor=vec4(c,1.); }`,
}));
sky.renderOrder = -10; scene.add(sky);
const hemi = new THREE.HemisphereLight('#cfe6ff', '#6b5a4a', 1.1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1d8', 2.0); scene.add(sun); scene.add(sun.target);
scene.fog = new THREE.Fog('#bfe3ff', 120, G.q.fogFar);

const waterMat = new THREE.ShaderMaterial({
  fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 }, deep: { value: new THREE.Color('#1f6fb5') }, shallow: { value: new THREE.Color('#3fc6e0') }, night: { value: 0 } }]),
  vertexShader: `#include <fog_pars_vertex>
  varying vec3 vW; uniform float t; void main(){ vec3 p=position; vec4 w=modelMatrix*vec4(p,1.); w.y += sin(w.x*.05+t)*.25+cos(w.z*.04+t*1.3)*.25; vW=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
  }`,
  fragmentShader: `#include <fog_pars_fragment>
  varying vec3 vW; uniform float t,night; uniform vec3 deep,shallow;
  void main(){ float n = sin(vW.x*.12+t*1.2)*sin(vW.z*.1-t)+sin((vW.x+vW.z)*.07+t*.8);
    vec3 c = mix(deep, shallow, smoothstep(-.6,1.4,n)*.5); float fo = step(1.55, n+sin(vW.x*.9+t*2.)*.2); c = mix(c, vec3(1.), fo*.55);
    c *= mix(1., .32, night); gl_FragColor=vec4(c,1.);
  #include <fog_fragment>
  }`,
});
const water = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000, 60, 60).rotateX(-Math.PI / 2), waterMat); water.position.y = WATER_Y; scene.add(water);

// mountains + clouds (stylised backdrop)
function backdrop() {
  const mg = []; const mat = toon('#6d8fb0');
  for (let k = 0; k < 26; k++) { const a = k / 26 * Math.PI * 2, d = 1500 + (k % 3) * 120; const h = 160 + ((k * 37) % 7) * 40; const m = new THREE.Mesh(new THREE.ConeGeometry(220 + (k % 4) * 40, h, 5), mat); m.position.set(Math.cos(a) * d + 200, h / 2 - 20, Math.sin(a) * d); if (m.position.x < -1500 && Math.abs(m.position.z) < 900) continue; scene.add(m); mg.push(m); }
  const cmat = new THREE.MeshToonMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.25, fog: false }); G.cloudMat = cmat;
  G.clouds = [];
  for (let k = 0; k < G.q.clouds; k++) {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(18 + Math.random() * 16, 8, 6), cmat); s.position.set(i * 22 - 33, Math.random() * 8, Math.random() * 14); s.scale.y = 0.55; g.add(s); }
    g.position.set(-1800 + Math.random() * 3200, 210 + Math.random() * 80, -1300 + Math.random() * 2600); scene.add(g); G.clouds.push(g);
  }
}

// metro train
function makeTrain() {
  const g = new THREE.Group(); const body = toon('#f4f1ff'), stripe = toon('#ff3d7f'), glass = new THREE.MeshBasicMaterial({ color: '#2a3550' });
  for (let k = 0; k < 4; k++) {
    const car = new THREE.Group(); car.position.z = k * 19;
    const b = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.6, 18), body); b.position.y = 2.1; car.add(b);
    const s = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.5, 18.05), stripe); s.position.y = 1.2; car.add(s);
    const w = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.1, 16), glass); w.position.y = 2.6; car.add(w);
    const o = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.8, 18.2), OUTLINE); o.position.y = 2.1; car.add(o);
    g.add(car);
  }
  g.position.set(METRO.x, METRO.y + 0.2, -900); scene.add(g); return g;
}

// ------------------------------------------------------------------ day / night
const KEYS = [ // hour, top, mid, bot, sun intensity, hemi, fog
  [0, '#0b1030', '#1b2552', '#3a2f5c', 0.0, 0.35, '#1a2148'],
  [5, '#1d2a5c', '#5a5c9a', '#f0a07a', 0.2, 0.5, '#5c5f92'],
  [7, '#5aa9ff', '#bfe3ff', '#ffd2a8', 1.6, 1.0, '#c9e3ff'],
  [12, '#3d97ff', '#b4dcff', '#e8f4ff', 2.2, 1.15, '#bfe0ff'],
  [17, '#4c8de0', '#ffc59a', '#ff9a6a', 1.6, 1.0, '#ffc9a8'],
  [19, '#2a2f6a', '#c25a7a', '#ff8a4a', 0.5, 0.6, '#9a5a7a'],
  [21, '#0e1438', '#22296a', '#4a3a6a', 0.0, 0.38, '#20285a'],
  [24, '#0b1030', '#1b2552', '#3a2f5c', 0.0, 0.35, '#1a2148'],
];
const _a = new THREE.Color(), _b = new THREE.Color();
function lerpCol(out, c1, c2, t) { _a.set(c1); _b.set(c2); out.copy(_a).lerp(_b, t); }
function dayNight() {
  const h = (G.clock / 60) % 24;
  let i = 0; while (KEYS[i + 1][0] <= h) i++;
  const A = KEYS[i], Bk = KEYS[i + 1], t = (h - A[0]) / (Bk[0] - A[0]);
  const u = sky.material.uniforms;
  lerpCol(u.top.value, A[1], Bk[1], t); lerpCol(u.mid.value, A[2], Bk[2], t); lerpCol(u.bot.value, A[3], Bk[3], t);
  lerpCol(scene.fog.color, A[6], Bk[6], t);
  sun.intensity = lerp(A[4], Bk[4], t); hemi.intensity = lerp(A[5], Bk[5], t);
  const sa = (h - 6) / 12 * Math.PI; const sd = new THREE.Vector3(Math.cos(sa) * 0.8, Math.sin(sa), 0.35).normalize();
  u.sunDir.value.copy(sd.y > -0.1 ? sd : new THREE.Vector3(-sd.x, -sd.y, sd.z));
  u.sunCol.value.set(sd.y > -0.1 ? '#fff0c8' : '#dfe6ff');
  const night = clamp(1 - (sun.intensity / 1.2), 0, 1); G.night = night;
  u.stars.value = night;
  if (MAT.build) MAT.build.emissiveIntensity = night * 0.95;
  if (MAT.lamp) MAT.lamp.color.set(night > 0.4 ? '#ffe39a' : '#d8d4c4');
  LIGHT_MAT.color.set(night > 0.4 ? '#fffbe0' : '#f0eadc');
  waterMat.uniforms.night.value = night * 0.8;
  if (G.cloudMat) { G.cloudMat.color.set(night > 0.5 ? '#5a5f8a' : '#ffffff'); G.cloudMat.emissiveIntensity = night > 0.5 ? 0.05 : 0.25; }
  hemi.color.set(night > 0.5 ? '#6a78c8' : '#cfe6ff');
  const P = G.player; const c = P ? (P.vehicle ? P.vehicle.pos : P.pos) : { x: 0, z: 0 };
  sun.position.set(c.x + sd.x * 200, Math.max(40, sd.y * 200), c.z + sd.z * 200); sun.target.position.set(c.x, 0, c.z);
  headlight.intensity = night > 0.4 && P && P.vehicle ? 40 : 0;
}
const headlight = new THREE.SpotLight('#fff2c8', 0, 60, 0.5, 0.6, 1.2); scene.add(headlight); scene.add(headlight.target);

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
  if (v) { const fov = (innerWidth < innerHeight ? 78 : 62) + Math.min(14, Math.abs(v.speed) * 0.25); if (Math.abs(camera.fov - fov) > 0.2) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); } }
  else { const fov = innerWidth < innerHeight ? 78 : 62; if (Math.abs(camera.fov - fov) > 0.2) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); } }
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
    const P = G.player; G.mode = 'dead';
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
  setQuality(q) { G.quality = q; G.q = QUALITY[q]; resize(); scene.fog.far = G.q.fogFar; renderer.shadowMap.enabled = G.q.shadows; markQuality(); },
  unstick() { const P = G.player; const v = P.vehicle; if (v) { v.pos.y += 1.5; v.pitch = 0; v.roll = 0; v.speed = 0; v.sink = 0; } else { P.pos.y += 1; } UI.toast('Seedha kar diya', 'ok'); },
};
G.game = Game;

// ------------------------------------------------------------------ start flow
let train = null, built = false;
async function build() {
  $('title').classList.add('hidden'); $('loading').classList.remove('hidden');
  const fill = $('load-fill'), msg = $('load-msg');
  const progress = (p, m) => { fill.style.width = Math.round(p * 100) + '%'; if (m) msg.textContent = m; };
  await new Promise(r => setTimeout(r, 60));
  resize();
  renderer.shadowMap.enabled = G.q.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if (G.q.shadows) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const s = sun.shadow.camera; s.left = -80; s.right = 80; s.top = 80; s.bottom = -80; s.far = 500; sun.shadow.bias = -0.0005; }
  scene.fog.far = G.q.fogFar;
  progress(0.05, 'Sadkein bichha rahe hain…');
  await new Promise(r => setTimeout(r, 30));
  const res = buildCity(scene, progress);
  UI.setMapImage(res.mapCanvas);
  progress(0.9, 'Logon ko jaga rahe hain…'); await new Promise(r => setTimeout(r, 30));
  backdrop(); train = makeTrain(); FX.init(scene);
  createPlayer(POI.station.x - 4, POI.station.z + 1.5);
  G.player.heading = 0; G.camYaw = 0;
  UI.init(); Input.init();
  // pre-warm traffic around the player
  for (let i = 0; i < 40; i++) { Traffic.carT = 0; Traffic.pedT = 0; Traffic.parkT = 0; Traffic.update(0.02); }
  progress(1, 'Chalo!');
  renderer.compile(scene, camera);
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
  if (!built) { sky.material.uniforms.top.value.set('#2a2f6a'); return; }
  if (Input.take('pause')) { if (UI.overlay) UI.closeOverlay(UI.overlay === 'pause' ? 'pause' : UI.overlay); else UI.pause(true); }
  if (Input.take('map')) { if (UI.overlay === 'mapview') UI.closeOverlay('mapview'); else UI.openMap(); }
  if (Input.take('phone')) { if (UI.overlay === 'phone') UI.closeOverlay('phone'); else UI.openPhone(); }
  if (Input.take('reset')) Game.unstick();
  if (G.paused || !live) { Input.endFrame(); return; }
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
  for (const c of G.clouds || []) { c.position.x += dt * 4; if (c.position.x > 1600) c.position.x = -1900; }
  waterMat.uniforms.t.value = G.time;
  dayNight();
  updateCamera(dt);
  sky.position.copy(camera.position);
  water.position.x = Math.round(camera.position.x / 100) * 100; water.position.z = Math.round(camera.position.z / 100) * 100;
  if (P.vehicle) { const v = P.vehicle; headlight.position.set(v.pos.x + Math.sin(v.heading) * 2, v.pos.y + 1.2, v.pos.z + Math.cos(v.heading) * 2); headlight.target.position.set(v.pos.x + Math.sin(v.heading) * 25, v.pos.y, v.pos.z + Math.cos(v.heading) * 25); }
  Input.endFrame();
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!G.manualTime) step(dt);
  if (built) renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ------------------------------------------------------------------ test hooks
window.advanceTime = (ms) => { G.manualTime = true; const n = Math.max(1, Math.round(ms / (1000 / 60))); for (let i = 0; i < n; i++) step(1 / 60); if (built) renderer.render(scene, camera); };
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
