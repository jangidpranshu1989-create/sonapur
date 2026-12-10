// Real-time + dynamic weather: Open-Meteo live (Sonapur) seeds the state, then a
// stochastic front system drifts it. G.weather = { rain, wet, fog, wind, cloud, storm, label }.
import * as THREE from 'three';
import { G } from './state.js';
import { R } from './render.js';
import { M } from './mats.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const W = { rain: 0, wet: 0, fog: 0, wind: 0.2, cloud: 0.35, storm: 0, label: 'Saaf mausam', live: null };
let target = { rain: 0, cloud: 0.35, fog: 0, wind: 0.2 }, frontT = 0, flashT = 0, nextBolt = 8;
const ROADC = new THREE.Color('#a6a4a0');
let rainMesh = null, rainMat = null, flashLight = null;

function codeToState(code, precip, cloud, wind) {
  // WMO weather codes
  let rain = 0, fog = 0, storm = 0;
  if ([51, 53, 55, 56, 57].includes(code)) rain = 0.25;
  if ([61, 80].includes(code)) rain = 0.45;
  if ([63, 81].includes(code)) rain = 0.7;
  if ([65, 82].includes(code)) rain = 0.95;
  if ([95, 96, 99].includes(code)) { rain = 1; storm = 1; }
  if ([45, 48].includes(code)) fog = 0.8;
  if (precip > 0) rain = Math.max(rain, clamp(precip / 6, 0.2, 1));
  return { rain, fog, storm, cloud: clamp((cloud ?? 40) / 100, 0, 1), wind: clamp((wind ?? 10) / 50, 0, 1) };
}
const LABEL = () => (W.storm > 0.5 ? 'Toofan · bijli' : W.rain > 0.65 ? 'Tez barish' : W.rain > 0.3 ? 'Barish' : W.rain > 0.08 ? 'Halki boondabaandi' : W.fog > 0.5 ? 'Kohra' : W.cloud > 0.65 ? 'Baadal' : 'Saaf mausam') + (W.cold ? ' · Thand' : '');

export const Weather = {
  state: W,
  async fetchLive() {
    try {
      const u = 'https://api.open-meteo.com/v1/forecast?latitude=28.61&longitude=77.23&current=weather_code,precipitation,cloud_cover,wind_speed_10m,temperature_2m,relative_humidity_2m,visibility&timezone=Asia%2FKolkata';
      const r = await fetch(u); if (!r.ok) throw new Error(r.status);
      const j = await r.json(); const c = j.current || {};
      const s = codeToState(c.weather_code, c.precipitation, c.cloud_cover, c.wind_speed_10m);
      W.live = { temp: c.temperature_2m, code: c.weather_code, hum: c.relative_humidity_2m, vis: c.visibility, at: Date.now() };
      // Sonapur winter smog/kohra: low visibility from the API -> fog
      if (c.visibility != null && c.visibility < 6000) s.fog = Math.max(s.fog || 0, Math.min(0.85, 1 - c.visibility / 6000));
      if ((G.settings.weather || 'live') === 'live') { Object.assign(target, s); W.storm = s.storm; W.rain = s.rain * 0.8; W.cloud = s.cloud; W.fog = s.fog; W.wet = s.rain > 0.1 ? 0.8 : 0; }
      G.ui?.toast(`Live mausam (Sonapur): ${Math.round(c.temperature_2m)}°C · ${LABEL()}`, 'ok');
    } catch (e) { W.live = null; }
  },
  init() {
    G.weather = W;
    const n = { low: 1400, medium: 2600, high: 4200, ultra: 6500 }[G.settings.quality] || 2600;
    const pos = new Float32Array(n * 2 * 3), seed = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = (Math.random() - 0.5) * 70, y = Math.random() * 40, z = (Math.random() - 0.5) * 70, s = Math.random();
      pos.set([x, y, z, x, y, z], i * 6); seed[i * 2] = s; seed[i * 2 + 1] = s + 10;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { t: { value: 0 }, cam: { value: new THREE.Vector3() }, amt: { value: 0 }, wind: { value: new THREE.Vector2(0.2, 0.1) }, col: { value: new THREE.Color('#b8c4d4') } },
      vertexShader: `attribute float seed; uniform float t; uniform vec3 cam; uniform float amt; uniform vec2 wind; varying float vA;
        void main(){ float s = fract(seed); float top = step(9.5, seed); vec3 p = position;
          float sp = 22.0 + s * 8.0; float y = mod(p.y - t * sp, 40.0);
          vec3 w = vec3(mod(p.x - cam.x + 35.0, 70.0) - 35.0 + cam.x, cam.y - 8.0 + y, mod(p.z - cam.z + 35.0, 70.0) - 35.0 + cam.z);
          w.xz += wind * (y * 0.12) ; if (top > 0.5) { w.y += 0.75 + s * 0.35; w.xz += wind * 0.12; }
          vA = (s < amt ? 1.0 : 0.0) * (0.25 + 0.35 * s);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: `uniform vec3 col; varying float vA; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(col, vA); }`,
    });
    rainMesh = new THREE.LineSegments(g, rainMat); rainMesh.frustumCulled = false; rainMesh.renderOrder = 5; G.scene.add(rainMesh);
    flashLight = new THREE.HemisphereLight('#dfe8ff', '#404860', 0); G.scene.add(flashLight);
    this.fetchLive();
    setInterval(() => this.fetchLive(), 15 * 60 * 1000);
  },
  set(mode) { G.settings.weather = mode; if (mode === 'clear') Object.assign(target, { rain: 0, cloud: 0.2, fog: 0 }); if (mode === 'rain') Object.assign(target, { rain: 0.85, cloud: 0.95, fog: 0.2 }); if (mode === 'storm') Object.assign(target, { rain: 1, cloud: 1, fog: 0.25 }); W.storm = mode === 'storm' ? 1 : 0; if (mode === 'live') this.fetchLive(); },
  // multiplayer: host shares its target so everyone in a room sees the same sky
  netGet() { return { r: +target.rain.toFixed(2), c: +target.cloud.toFixed(2), f: +target.fog.toFixed(2), w: +target.wind.toFixed(2), s: W.storm }; },
  netApply(n) { if (!n) return; this.netLock = true; Object.assign(target, { rain: n.r, cloud: n.c, fog: n.f, wind: n.w }); W.storm = n.s; },
  update(dt, cam) {
    if (!rainMat) return;
    const mode = this.netLock ? 'net' : (G.settings.weather || 'live');
    // dynamic fronts (game-time based) when live/dynamic
    frontT -= dt * (G.timeScale || 1);
    if ((mode === 'live' || mode === 'dynamic') && frontT <= 0) {
      frontT = 240 + Math.random() * 420;
      const monsoon = W.live ? (W.live.code >= 51) : Math.random() < 0.35;
      const roll = Math.random();
      if (roll < (monsoon ? 0.55 : 0.18)) { target.rain = 0.3 + Math.random() * 0.7; target.cloud = 0.85 + Math.random() * 0.15; W.storm = target.rain > 0.8 && Math.random() < 0.6 ? 1 : 0; }
      else { target.rain = 0; target.cloud = 0.15 + Math.random() * 0.6; W.storm = 0; }
      target.fog = (G.clock < 8 * 60 && Math.random() < 0.3) ? 0.6 : 0.05;
      target.wind = 0.1 + Math.random() * 0.5 + target.rain * 0.3;
    }
    const k = Math.min(1, dt * 0.08);
    // winter: thand mornings/late nights get kohra (game clock), scaled by live temp
    const m = new Date().getMonth(), wint = m === 11 || m <= 1, cold = W.live ? W.live.temp < 16 : wint;
    const hr = G.clock / 60, coldFog = mode !== 'net' && mode !== 'clear' && cold && (hr < 9.5 || hr > 22.5) ? (hr < 7.5 || hr > 23.5 ? 0.62 : 0.42) : 0;
    W.cold = cold;
    const tf = Math.max(target.fog, coldFog);
    W.rain += (target.rain - W.rain) * k; W.cloud += (target.cloud - W.cloud) * k; W.fog += (tf - W.fog) * k; W.wind += (target.wind - W.wind) * k;
    // road wetness: gets wet fast in rain, dries slowly
    W.wet = clamp(W.wet + (W.rain > 0.08 ? dt * 0.05 * W.rain : -dt * 0.004), 0, 1);
    W.label = LABEL();
    // visuals
    const indoor = G.player?.vehicle && G.settings.cam === 2;
    rainMat.uniforms.t.value = G.time; rainMat.uniforms.cam.value.copy(cam.position); rainMat.uniforms.amt.value = W.rain * (indoor ? 0.6 : 1);
    rainMat.uniforms.wind.value.set(W.wind * 2.2, W.wind * 1.1);
    rainMat.uniforms.col.value.setRGB(0.72, 0.77, 0.84).multiplyScalar(1 - (G.night || 0) * 0.55);
    rainMesh.visible = W.rain > 0.02;
    G.fogMul = 1 + W.rain * 1.6 + W.fog * 3.2;
    G.exposureMul = 1 - W.cloud * 0.12 - W.rain * 0.12;
    G.sunWx = 1 - clamp(W.cloud - 0.3, 0, 0.7) * 1.1 - W.rain * 0.25;
    if (R.cloudMat) R.cloudMat.uniforms.cover.value = 0.35 + W.cloud * 0.55;
    if (M.road) { M.road.roughness = 0.9 - W.wet * 0.62; M.road.envMapIntensity = 1 + W.wet * 1.4; M.road.color.copy(ROADC).multiplyScalar(1 - W.wet * 0.32); }
    if (M.pave) M.pave.roughness = 0.9 - W.wet * 0.45;
    // lightning
    if (W.storm > 0.5 && W.rain > 0.5) {
      nextBolt -= dt;
      if (nextBolt <= 0) { nextBolt = 5 + Math.random() * 14; flashT = 0.45; const d = 300 + Math.random() * 1800; setTimeout(() => G.audio?.thunder?.(d), d / 343 * 1000 * 0.35); }
    }
    flashT = Math.max(0, flashT - dt);
    flashLight.intensity = flashT > 0 ? (Math.sin(flashT * 60) > 0 ? 3.5 : 0.6) * flashT * 2.2 : 0;
  },
};
