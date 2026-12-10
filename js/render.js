// Photoreal rendering: physical sky, IBL, soft shadows, fog, water, clouds, post-processing
import * as THREE from 'three';
import { VM_NIGHT } from './vehmodels.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { G } from './state.js';
import { setNight } from './mats.js';
import { clamp, lerp } from './toon.js';

export const R = {}; window.__R = R;
const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();

export function initRender(renderer, scene, camera) {
  R.renderer = renderer; R.scene = scene; R.camera = camera;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.7;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // physical sky
  const sky = new Sky(); sky.scale.setScalar(1000); sky.material.depthWrite = false; sky.renderOrder = -10;
  const u = sky.material.uniforms; u.turbidity.value = 6.5; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.006; u.mieDirectionalG.value = 0.86;
  scene.add(sky); R.sky = sky;
  // env scene for IBL (sky + dark ground so reflections aren't all-sky)
  R.envScene = new THREE.Scene();
  R.envSky = new Sky(); R.envSky.scale.setScalar(900); R.envScene.add(R.envSky);
  const eu = R.envSky.material.uniforms; eu.turbidity.value = 7; eu.rayleigh.value = 1.6; eu.mieCoefficient.value = 0.006; eu.mieDirectionalG.value = 0.8;
  R.envGround = new THREE.Mesh(new THREE.CircleGeometry(800, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#3a3836' })); R.envGround.position.y = -20; R.envScene.add(R.envGround);
  // a few "buildings" in the env so chrome/glass reflect a city skyline
  const bm = new THREE.MeshBasicMaterial({ color: '#2a2c30' }); R.envBM = bm;
  for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, h = 60 + (k * 53 % 140); const b = new THREE.Mesh(new THREE.BoxGeometry(70, h, 70), bm); b.position.set(Math.cos(a) * 420, h / 2 - 20, Math.sin(a) * 420); R.envScene.add(b); }
  R.pmrem = new THREE.PMREMGenerator(renderer);
  R.envRT = null; R.envT = -1e9; R.envSun = new THREE.Vector3();

  // lights
  R.sun = new THREE.DirectionalLight('#fff1d8', 3); scene.add(R.sun); scene.add(R.sun.target);
  R.hemi = new THREE.HemisphereLight('#bcd4ff', '#4a4038', 0.25); scene.add(R.hemi);
  R.moonDir = new THREE.Vector3(-0.4, 0.7, -0.3).normalize();
  scene.fog = new THREE.FogExp2('#a8b8c8', 0.0016);

  // stars
  const sp = []; for (let i = 0; i < 1600; i++) { const v = new THREE.Vector3().randomDirection(); if (v.y < 0.05) v.y = Math.abs(v.y) + 0.05; v.normalize().multiplyScalar(1800); sp.push(v.x, v.y, v.z); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  R.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  R.stars.renderOrder = -9; scene.add(R.stars);
  // moon
  R.moon = new THREE.Mesh(new THREE.CircleGeometry(26, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.0), fog: false, transparent: true, opacity: 0 }));
  R.moon.renderOrder = -8; scene.add(R.moon);

  // clouds (procedural fbm dome)
  R.cloudMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    uniforms: { t: { value: 0 }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, lit: { value: new THREE.Color('#ffffff') }, shade: { value: new THREE.Color('#8890a0') }, cover: { value: 0.5 }, camXZ: { value: new THREE.Vector2() } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float t,cover; uniform vec3 sunDir,lit,shade; uniform vec2 camXZ; varying vec3 vW;
    float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return s; }
    void main(){ vec2 p = vW.xz*0.0012 + vec2(t*0.004, t*0.0015);
      float d = fbm(p); float d2 = fbm(p + sunDir.xz*0.06);
      float c = smoothstep(1.0-cover, 1.0-cover+0.35, d);
      float light = clamp(0.55 + (d - d2)*3.0, 0., 1.);
      vec3 col = mix(shade, lit, light);
      float dist = length(vW.xz - camXZ);
      float fade = 1.0 - smoothstep(1400., 2600., dist);
      gl_FragColor = vec4(col, c*fade*0.92); }`,
  });
  R.clouds = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(Math.PI / 2), R.cloudMat); R.clouds.position.y = 520; R.clouds.renderOrder = -7; scene.add(R.clouds);

  // water: PBR with animated normals → reflects sky IBL
  const wn = new THREE.TextureLoader().load('assets/tex/waternormals.jpg'); wn.wrapS = wn.wrapT = THREE.RepeatWrapping; wn.repeat.set(220, 220);
  R.waterMat = new THREE.MeshPhysicalMaterial({ color: '#0d3a4a', roughness: 0.06, metalness: 0.0, normalMap: wn, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 1.2, ior: 1.33, reflectivity: 0.6 });
  R.water = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), R.waterMat); R.water.receiveShadow = true;
  scene.add(R.water);

  // lamp glow sprites
  R.glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.25, 'rgba(255,200,120,.55)'); g.addColorStop(1, 'rgba(255,160,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();

  setupComposer();
}
export function addLampGlows(points) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  R.glowMat = new THREE.PointsMaterial({ map: R.glowTex, size: 7, sizeAttenuation: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(2, 1.7, 1.2) });
  R.glows = new THREE.Points(g, R.glowMat); R.scene.add(R.glows);
  // a few real lights that follow the nearest street lamps (pools of light on the road at night)
  R.lampPts = points; R.lampL = []; R.lampT = 0;
  for (let i = 0; i < 3; i++) { const L = new THREE.PointLight('#ffc98a', 0, 26, 1.4); L.position.set(0, -50, 0); R.scene.add(L); R.lampL.push(L); }
}
function updateLampLights(dt, cam) {
  if (!R.lampL) return; const n = G.night || 0;
  for (const L of R.lampL) L.intensity = n * 140;
  if (n <= 0.01) return; R.lampT -= dt; if (R.lampT > 0) return; R.lampT = 0.25;
  const P = R.lampPts, cx = cam.position.x, cz = cam.position.z, best = [[1e9, -1], [1e9, -1], [1e9, -1]];
  for (let i = 0; i < P.length; i += 3) {
    const dx = P[i] - cx, dz = P[i + 2] - cz, d = dx * dx + dz * dz; if (d > 6400) continue;
    if (d < best[2][0]) { best[2] = [d, i]; best.sort((a, b) => a[0] - b[0]); }
  }
  best.forEach(([d, i], k) => { const L = R.lampL[k]; if (i < 0) L.position.set(0, -50, 0); else L.position.set(P[i], P[i + 1] - 0.6, P[i + 2]); });
}

// ---------------------------------------------------------------- post
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, vig: { value: 0.32 }, grain: { value: 0.018 }, t: { value: 0 }, sat: { value: 1.16 }, contrast: { value: 1.1 }, tint: { value: new THREE.Vector3(1, 1, 1) }, letter: { value: 0 }, ca: { value: 0.0006 }, hurt: { value: 0 }, mono: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float vig,grain,t,sat,contrast,letter,ca,hurt,mono; uniform vec3 tint; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+t)*43758.5453); }
  void main(){ vec2 d = vUv-0.5; float r2 = dot(d,d);
    vec3 c; c.r = texture2D(tDiffuse, vUv - d*ca*(1.+r2*8.)).r; c.g = texture2D(tDiffuse, vUv).g; c.b = texture2D(tDiffuse, vUv + d*ca*(1.+r2*8.)).b;
    float l = dot(c, vec3(0.2126,0.7152,0.0722));
    c = mix(vec3(l), c, sat*(1.-mono));
    c = (c-0.5)*contrast+0.5;
    c *= tint;
    c *= 1.0 - vig * smoothstep(0.1, 0.75, r2*2.2);
    c = mix(c, c*vec3(1.25,0.35,0.3), hurt * smoothstep(0.05,0.5,r2*2.));
    c += (h(vUv*vec2(1920.,1080.))-0.5)*grain;
    float lb = step(0.5 - letter*0.5, abs(vUv.y-0.5)); c = mix(c, vec3(0.), lb);
    gl_FragColor = vec4(c,1.); }`,
};
function setupComposer() {
  const r = R.renderer;
  // high/ultra: real 4x MSAA on the HDR target (sharp edges, no FXAA smear); lower tiers keep FXAA
  R.msaa = (G.q.tier === 'high' || G.q.tier === 'ultra');
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: R.msaa ? 4 : 0 });
  R.composer = new EffectComposer(r, rt);
  R.renderPass = new RenderPass(R.scene, R.camera); R.composer.addPass(R.renderPass);
  R.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.55, 0.92); R.composer.addPass(R.bloom);
  R.out = new OutputPass(); R.composer.addPass(R.out);
  R.grade = new ShaderPass(GradeShader); R.composer.addPass(R.grade);
  R.fxaa = new ShaderPass(FXAAShader); R.composer.addPass(R.fxaa); R.fxaa.enabled = !R.msaa;
}
export function resizeRender(w, h, pr) {
  R.renderer.setPixelRatio(pr); R.renderer.setSize(w, h, false);
  R.composer.setPixelRatio(pr); R.composer.setSize(w, h);
  const bs = G.q.bloomScale || 0.5; R.bloom.resolution.set(w * bs, h * bs); R.bloom.setSize(Math.round(w * pr * bs), Math.round(h * pr * bs));
  R.fxaa.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
}

// ---------------------------------------------------------------- time of day
// [hour, sunColor, sunInt, exposure, fog colour, fog density, hemi int, turbidity, cloud lit, cloud shade, tint]
const KEYS = [
  [0, '#9aaeff', 0.85, 1.4, '#1c2640', 0.0016, 0.95, 2, '#2a3044', '#10141e', [0.85, 0.92, 1.12]],
  [5, '#ffb08a', 0.6, 1.0, '#3a3a50', 0.0017, 0.5, 6, '#c08a8a', '#4a4058', [1.0, 0.95, 1.0]],
  [6.5, '#ffb070', 2.4, 0.66, '#d8b8a0', 0.0017, 0.22, 8, '#ffd8b0', '#9a8a98', [1.06, 1.0, 0.94]],
  [9, '#fff0dc', 3.8, 0.7, '#b4c8dc', 0.0011, 0.25, 5, '#ffffff', '#a0a8b8', [1.0, 1.0, 1.0]],
  [13, '#fff6ea', 4.2, 0.68, '#b8cade', 0.001, 0.25, 4.5, '#ffffff', '#a8b0bc', [1.0, 1.0, 1.0]],
  [16.5, '#ffe2b8', 3.6, 0.68, '#d0c4b4', 0.0012, 0.24, 6, '#fff0dc', '#a09aa0', [1.04, 1.0, 0.95]],
  [18.2, '#ff8a4a', 1.8, 0.62, '#d89a78', 0.0016, 0.2, 10, '#ffb080', '#7a6070', [1.1, 0.98, 0.88]],
  [19.3, '#c06a6a', 0.6, 1.05, '#4a3a4a', 0.0017, 0.5, 8, '#80606a', '#302838', [1.0, 0.94, 1.02]],
  [21, '#9aaeff', 0.85, 1.4, '#1e2840', 0.0016, 0.95, 2, '#2a3044', '#10141e', [0.85, 0.92, 1.12]],
  [24, '#9aaeff', 0.85, 1.4, '#1c2640', 0.0016, 0.95, 2, '#2a3044', '#10141e', [0.85, 0.92, 1.12]],
];
const sunDir = new THREE.Vector3();
export function dayNight(center) {
  const h = (G.clock / 60) % 24;
  let i = 0; while (KEYS[i + 1][0] <= h) i++;
  const A = KEYS[i], B = KEYS[i + 1], t = (h - A[0]) / (B[0] - A[0]);
  const el = Math.sin((h - 6) / 12 * Math.PI); // sun elevation proxy
  const az = (h - 6) / 12 * Math.PI;
  sunDir.set(Math.cos(az) * 0.75, el, 0.45 + 0.2 * Math.cos(az)).normalize();
  const su = R.sky.material.uniforms;
  su.sunPosition.value.copy(sunDir);
  su.turbidity.value = lerp(A[7], B[7], t);
  const night = clamp(1 - (el + 0.06) / 0.2, 0, 1); G.night = night; VM_NIGHT.value = night;
  // sun or moon as key light
  const day = el > -0.05;
  const kd = day ? sunDir : R.moonDir;
  tmpC.set(A[1]).lerp(tmpC2.set(B[1]), t);
  R.sun.color.copy(tmpC); R.sun.intensity = lerp(A[2], B[2], t) * (G.q.sunMul || 1) * (G.sunWx ?? 1);
  R.renderer.toneMappingExposure = lerp(A[3], B[3], t) * (G.exposureMul || 1);
  R.scene.fog.color.set(A[4]).lerp(tmpC2.set(B[4]), t);
  // never thinner than what hides the distance-cull edge (city chunks beyond ~1.15x fogFar are not drawn)
  R.scene.fog.density = Math.max(lerp(A[5], B[5], t) * (G.fogMul || 1), 1.8 / (G.q.fogFar * 1.15));
  R.hemi.intensity = lerp(A[6], B[6], t);
  R.hemi.color.set(night > 0.5 ? '#7a88b8' : '#bcd4ff');
  R.scene.environmentIntensity = lerp(1.0, 0.32, night);
  const tn = A[10], tb = B[10]; R.grade.uniforms.tint.value.set(lerp(tn[0], tb[0], t), lerp(tn[1], tb[1], t), lerp(tn[2], tb[2], t));
  R.cloudMat.uniforms.lit.value.set(A[8]).lerp(tmpC2.set(B[8]), t);
  R.cloudMat.uniforms.shade.value.set(A[9]).lerp(tmpC2.set(B[9]), t);
  R.cloudMat.uniforms.sunDir.value.copy(sunDir);
  R.stars.material.opacity = night * 0.9;
  R.moon.material.opacity = night;
  R.bloom.strength = lerp(0.22, 0.42, night);
  R.bloom.threshold = lerp(0.95, 0.88, night);
  if (R.glowMat) R.glowMat.opacity = clamp((night - 0.25) * 1.6, 0, 1);
  setNight(night);
  // position key light around the player for crisp local shadows
  const c = center;
  R.sun.position.set(c.x + kd.x * 300, c.y + Math.max(kd.y, 0.15) * 300, c.z + kd.z * 300);
  R.sun.target.position.set(c.x, c.y, c.z);
  // texel snapping to reduce shadow shimmer
  if (R.sun.castShadow) {
    const sc = R.sun.shadow.camera; const ts = (sc.right - sc.left) / R.sun.shadow.mapSize.x;
    R.sun.target.position.x = Math.round(c.x / ts) * ts; R.sun.target.position.z = Math.round(c.z / ts) * ts;
    R.sun.position.x = R.sun.target.position.x + kd.x * 300; R.sun.position.z = R.sun.target.position.z + kd.z * 300;
  }
  // refresh IBL when sun moved enough
  // (PMREM regen is a ~10-40 ms GPU hitch on phones -> throttled per tier)
  if (!R.envRT || (sunDir.distanceTo(R.envSun) > (G.q.envThr || 0.05) && G.time - (R.envT ?? -1e9) > (G.q.envMinT || 0))) {
    R.envSun.copy(sunDir); R.envT = G.time;
    const eu = R.envSky.material.uniforms; eu.sunPosition.value.copy(sunDir); eu.turbidity.value = su.turbidity.value;
    R.envGround.material.color.set('#3a3836').multiplyScalar(lerp(1, 0.08, night));
    R.envBM.color.set('#2a2c30').multiplyScalar(lerp(1, 0.25, night));
    if (night > 0.6) R.envBM.color.setRGB(0.12, 0.1, 0.08);
    const old = R.envRT; R.envRT = R.pmrem.fromScene(R.envScene, 0.02, 1, 1200, { size: G.q.tier === 'lite' || G.q.tier === 'low' ? 64 : 256 }); R.scene.environment = R.envRT.texture; if (old) old.dispose();
  }
}
export function updateRender(dt, cam) {
  updateLampLights(dt, cam);
  R.sky.position.copy(cam.position);
  R.stars.position.copy(cam.position);
  R.moon.position.copy(cam.position).addScaledVector(R.moonDir, 1700); R.moon.lookAt(cam.position);
  R.clouds.position.x = cam.position.x; R.clouds.position.z = cam.position.z;
  R.cloudMat.uniforms.t.value = G.time; R.cloudMat.uniforms.camXZ.value.set(cam.position.x, cam.position.z);
  R.water.position.x = Math.round(cam.position.x / 40) * 40; R.water.position.z = Math.round(cam.position.z / 40) * 40;
  const wn = R.waterMat.normalMap; wn.offset.x = (G.time * 0.0035 + R.water.position.x / 6000 * 220) % 1; wn.offset.y = (G.time * 0.0021 - R.water.position.z / 6000 * 220) % 1;
  R.grade.uniforms.t.value = G.time % 10;
}
export function renderFrame() {
  if (G.q.post === false) { R.renderer.render(R.scene, R.camera); return; }
  R.composer.render();
}
