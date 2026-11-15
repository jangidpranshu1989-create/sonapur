import * as THREE from 'three';
import { G } from './state.js';
import { panic } from './actors.js';
import { groundAt } from './city.js';

// Pooled particle sprites (billboards via Points) + tracers + pickups + markers
const MAXP = 600;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3), pSize = new Float32Array(MAXP);
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
pGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1));
const pMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, vertexColors: true,
  uniforms: { scale: { value: 600 } },
  vertexShader: `attribute float size; varying vec3 vC; uniform float scale; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize = size*scale/max(1.,-mv.z); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `varying vec3 vC; void main(){ vec2 p=gl_PointCoord-.5; float d=length(p); if(d>.5) discard; float a = pow(smoothstep(.5,0.,d),1.6); float n = fract(sin(dot(floor(gl_PointCoord*6.),vec2(12.9,78.2)))*43758.5); a *= .75+.25*n; gl_FragColor=vec4(vC*(.85+.3*(.5-d)),a*.8); }`,
});
const parts = [];
const _c = new THREE.Color();

const tracerMat = new THREE.LineBasicMaterial({ color: '#ffe08a', transparent: true });
const tracers = [];

export const FX = {
  init(scene) {
    this.points = new THREE.Points(pGeo, pMat); this.points.frustumCulled = false; scene.add(this.points);
    this.scene = scene;
    // muzzle flash
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.5, 2), transparent: true, opacity: 0.9 })); this.flash.visible = false; scene.add(this.flash);
    this.flashLight = new THREE.PointLight('#ffb26b', 0, 14); scene.add(this.flashLight);
    // marker beam geometry
    this.beamGeo = new THREE.CylinderGeometry(1.6, 1.6, 40, 24, 8, true).translate(0, 20, 0);
    this.ringGeo = new THREE.TorusGeometry(2.4, 0.18, 6, 32).rotateX(Math.PI / 2);
    this.markers = [];
    this.cashGeo = new THREE.BoxGeometry(0.7, 0.35, 0.4);
    this.cashMat = new THREE.MeshStandardMaterial({ color: '#3fdc6a', emissive: '#1b6b30' });
    this.ammoMat = new THREE.MeshStandardMaterial({ color: '#ffb02e', emissive: '#6b4a10' });
    this.heartMat = new THREE.MeshStandardMaterial({ color: '#ff3d7f', emissive: '#6b1030' });
  },
  spawn(x, y, z, vx, vy, vz, life, size, color, grav = 0, grow = 0, drag = 0) {
    if (parts.length >= MAXP) parts.shift();
    _c.set(color);
    parts.push({ x, y, z, vx, vy, vz, life, max: life, size, r: _c.r, g: _c.g, b: _c.b, grav, grow, drag });
  },
  tracer(x0, y0, z0, x1, y1, z1, color = '#ffe08a') {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)]);
    const m = tracerMat.clone(); m.color.set(color);
    const l = new THREE.Line(g, m); this.scene.add(l); tracers.push({ l, t: 0.07 });
    this.flash.position.set(x0, y0, z0); this.flash.visible = true; this.flashT = 0.05; this.flashLight.position.set(x0, y0, z0); this.flashLight.intensity = 6;
    if (G.time - (this.lastPanic || 0) > 0.5) { this.lastPanic = G.time; panic(x0, z0, 40); }
  },
  impact(x, y, z, blood) {
    for (let i = 0; i < 6; i++) this.spawn(x, y, z, (Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4, 0.35, 0.12, blood ? '#c81e3c' : '#ffd27a', -12);
  },
  sparks(x, y, z) { for (let i = 0; i < 10; i++) this.spawn(x, y, z, (Math.random() - 0.5) * 8, Math.random() * 5, (Math.random() - 0.5) * 8, 0.4, 0.1, '#ffcf5a', -14); },
  smoke(x, y, z, dark = false) { this.spawn(x, y, z, (Math.random() - 0.5) * 0.6, 1.4 + Math.random(), (Math.random() - 0.5) * 0.6, 1.6, 0.6, dark ? '#3a3440' : '#9a96a6', 0, 1.2, 0.3); },
  dust(x, y, z) { this.spawn(x, y, z, (Math.random() - 0.5) * 1.5, 0.6, (Math.random() - 0.5) * 1.5, 0.6, 0.35, '#cfc4b0', 0, 1.0, 1); },
  fire(x, y, z) {
    this.spawn(x + (Math.random() - 0.5), y, z + (Math.random() - 0.5), 0, 2.5 + Math.random() * 2, 0, 0.6, 0.7, Math.random() < 0.5 ? '#ff7a2a' : '#ffcf3a', 0, -0.6);
    if (Math.random() < 0.4) this.smoke(x, y + 1.5, z, true);
  },
  explode(x, y, z, veh) {
    for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, s = 4 + Math.random() * 10; this.spawn(x, y, z, Math.cos(a) * s, 2 + Math.random() * 9, Math.sin(a) * s, 0.7 + Math.random() * 0.4, 0.9, i % 3 ? '#ff8a2a' : '#ffe14a', -6, 1.5, 2); }
    for (let i = 0; i < 16; i++) this.spawn(x + (Math.random() - 0.5) * 3, y + 1, z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, 2.6, 1.4, '#2e2834', 0, 1.4, 0.4);
    this.boomLight = this.boomLight || (() => { const l = new THREE.PointLight('#ff8a3a', 0, 60); this.scene.add(l); return l; })();
    this.boomLight.position.set(x, y + 2, z); this.boomLight.intensity = 60; this.boomT = 0.5;
    G.audio?.boom(Math.hypot(x - G.camera.position.x, z - G.camera.position.z));
    const cd = Math.hypot(x - G.camera.position.x, z - G.camera.position.z); G.shake = Math.max(G.shake || 0, Math.max(0, 1 - cd / 60)); if (cd < 60) G.haptic?.(Math.round(120 * (1 - cd / 60)));
    // radius damage
    for (const a of G.actors) { if (a.dead || a.vehicle) continue; const d = Math.hypot(a.pos.x - x, a.pos.y - y, a.pos.z - z); if (d < 7) { a.damage((7 - d) * 22, 'boom', veh && veh.lastHitBy === 'player' ? G.player : null); a.vy = 6; } }
    for (const v of G.vehicles) { if (v === veh || v.dead) continue; const d = Math.hypot(v.pos.x - x, v.pos.z - z); if (d < 7) v.damage((7 - d) * 30); }
    if (G.player.vehicle === veh && veh) { G.player.damage(200, 'boom'); }
    panic(x, z, 70);
  },
  cash(x, z, amt, extra) {
    const m = new THREE.Mesh(this.cashGeo, extra === 'ammo' ? this.ammoMat : this.cashMat);
    m.position.set(x + (Math.random() - 0.5), groundAt(x, z, 0) + 0.5, z + (Math.random() - 0.5)); this.scene.add(m);
    G.pickups.push({ mesh: m, kind: extra === 'ammo' ? 'ammo' : 'cash', amt, t: 0 });
  },
  health(x, z) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.4), this.heartMat); m.position.set(x, groundAt(x, z, 0) + 0.7, z); this.scene.add(m); G.pickups.push({ mesh: m, kind: 'health', amt: 50, t: 0, persist: true }); },
  // tall coloured beam for mission start / destination
  marker(x, z, color = '#ffb02e', y = null) {
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) } },
      vertexShader: 'varying float vY; void main(){ vY = position.y/40.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 c; varying float vY; void main(){ float a = pow(1.-vY, 3.)*.55; gl_FragColor = vec4(c*1.6, a); }' });
    const g = new THREE.Group();
    const beam = new THREE.Mesh(this.beamGeo, mat); g.add(beam);
    const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2) })); ring.position.y = 0.25; g.add(ring);
    g.position.set(x, y ?? groundAt(x, z, 0), z); this.scene.add(g);
    const mk = { g, ring, x, z, remove: () => { this.scene.remove(g); const i = this.markers.indexOf(mk); if (i >= 0) this.markers.splice(i, 1); } };
    this.markers.push(mk); return mk;
  },
  update(dt) {
    // particles
    let n = 0;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.vy += p.grav * dt; const dr = Math.max(0, 1 - p.drag * dt); p.vx *= dr; p.vz *= dr; if (p.drag) p.vy *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size = Math.max(0.02, p.size + p.grow * dt);
    }
    for (const p of parts) {
      const k = n * 3, f = Math.min(1, p.life / p.max * 1.6);
      pPos[k] = p.x; pPos[k + 1] = p.y; pPos[k + 2] = p.z; pCol[k] = p.r * f + (1 - f) * 0.2; pCol[k + 1] = p.g * f + (1 - f) * 0.18; pCol[k + 2] = p.b * f + (1 - f) * 0.22; pSize[n] = p.size; n++;
    }
    pGeo.setDrawRange(0, n); pGeo.attributes.position.needsUpdate = pGeo.attributes.color.needsUpdate = pGeo.attributes.size.needsUpdate = true;
    pMat.uniforms.scale.value = G.renderer.domElement.height * 0.9;
    for (let i = tracers.length - 1; i >= 0; i--) { const t = tracers[i]; t.t -= dt; t.l.material.opacity = Math.max(0, t.t / 0.07); if (t.t <= 0) { this.scene.remove(t.l); t.l.geometry.dispose(); tracers.splice(i, 1); } }
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) { this.flash.visible = false; this.flashLight.intensity = 0; } }
    if (this.boomT > 0) { this.boomT -= dt; this.boomLight.intensity = Math.max(0, this.boomT / 0.5) * 60; }
    for (const m of this.markers) { m.ring.rotation.y += dt; m.ring.scale.setScalar(1 + Math.sin(G.time * 3) * 0.08); }
    // pickups
    const P = G.player;
    for (let i = G.pickups.length - 1; i >= 0; i--) {
      const p = G.pickups[i]; p.t += dt; p.mesh.rotation.y += dt * 3; p.mesh.position.y += Math.sin(G.time * 4 + i) * dt * 0.3;
      const d = Math.hypot(p.mesh.position.x - P.pos.x, p.mesh.position.z - P.pos.z);
      if (d < 1.6 && !P.vehicle && !P.dead) {
        if (p.kind === 'cash') { G.game.addMoney(p.amt); G.audio?.coin(); }
        else if (p.kind === 'ammo') { G.game.addMoney(p.amt); if (G.weapons.pistol) G.ammo.pistol += 12; if (G.weapons.smg) G.ammo.smg += 30; G.ui?.toast('Ammo mila', 'ok'); G.audio?.coin(); }
        else if (p.kind === 'health') { if (P.hp >= P.maxHp) continue; P.hp = Math.min(P.maxHp, P.hp + p.amt); G.audio?.coin(); }
        this.scene.remove(p.mesh); G.pickups.splice(i, 1); continue;
      }
      if (!p.persist && (p.t > 60 || d > 200)) { this.scene.remove(p.mesh); G.pickups.splice(i, 1); }
    }
  },
};
