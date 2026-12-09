// Discoverability layer: GTA-style glowing entry markers + floating name boards at every
// enterable place, a "Jagah" phone app (GPS + taxi fast-travel), interior entry scenes
// and the "Kaise khelein" guide.
import * as THREE from 'three';
import { G } from './state.js';
import { POI, groundAt } from './city.js';
import { VENUE } from './venues.js';
import { PlayerCtl } from './player.js';
import { fmt } from './ui.js';

export const PLACES = [
  { k: 'gunshop', at: POI.gunshop, name: 'Shastra Bhandar (Gun Shop)', area: 'Paharganj', c: '#c9ff5c', what: 'Pistol, SMG, shotgun, rifle, goliyan, armour', img: 'gunshop' },
  { k: 'home', at: POI.home, name: 'Ghar (Rathore Niwas)', area: 'Lajpat Nagar', c: '#ffd166', what: 'So jao, game save, Maa ke saath khaana', img: 'home' },
  { k: 'garage', at: POI.garage, name: 'Kabir Garage', area: 'Karol Bagh', c: '#7ad1ff', what: 'Gaadi repair', img: null },
  { k: 'hospital', at: POI.hospital, name: 'AIIMS Trauma Centre', area: 'AIIMS', c: '#ff6b9a', what: 'Marne ke baad yahan uthoge', img: null },
  { k: 'police', at: POI.police, name: 'Delhi Police HQ', area: 'ITO', c: '#7ad1ff', what: 'Police station', img: null },
  { k: 'seaface', at: POI.seaface, name: 'India Gate Lawns', area: 'India Gate', c: '#ffb02e', what: 'Kartavya Path pe tehlo, ice-cream khao', img: null },
  { k: 'docks', at: VENUE.docks, name: 'Azadpur Mandi Godown', area: 'Azadpur', c: '#9b59b6', what: 'Business property / Mafia HQ', img: null },
  { k: 'showroom', at: VENUE.showroom, name: 'Shahi Motors (Car Showroom)', area: 'Karol Bagh', c: '#f0c24b', what: 'Gaadi kharido, car dealer business', img: 'showroom' },
  { k: 'mall', at: VENUE.mall, name: 'Select Citywalk Mall', area: 'Saket', c: '#ff6fa8', what: 'Naye kapde, food court, movie', img: 'mall' },
  { k: 'realty', at: VENUE.realty, name: 'Sapna Realty (Property)', area: 'Greater Kailash', c: '#2ecc71', what: 'Flat, penthouse, haveli, business kharido', img: 'office' },
  { k: 'rozgaar', at: VENUE.rozgaar, name: 'Rozgaar Kendra (Naukri)', area: 'ITO', c: '#5aa0ff', what: 'Job lo: delivery, guard, mechanic, office → CEO', img: 'office' },
  { k: 'security', at: VENUE.security, name: 'Shera Security (Bodyguard)', area: 'Saket', c: '#ffb02e', what: 'Bodyguard rakho, monthly salary', img: 'security' },
  { k: 'bank', at: VENUE.bank, name: 'Bank of Dilli', area: 'Connaught Place', c: '#ffd166', what: 'Paisa jama karo, byaaj, heist', img: 'bank' },
  { k: 'club', at: VENUE.club, name: 'Club Neon (Party / Dating)', area: 'Hauz Khas', c: '#ff3df0', what: 'Party, dance, dating, relationship', img: 'club' },
  { k: 'race', at: VENUE.race, name: 'Race Start (Rally)', area: 'Pragati Maidan', c: '#ff2e63', what: 'Ring Road sprint, Grand Rally, NH-48 run', img: null },
  { k: 'gym', at: VENUE.gym, name: 'Iron Akhada Gym', area: 'Lajpat Nagar', c: '#ff3d3d', what: 'Workout, stamina, boxing', img: 'gym' },
  { k: 'party', at: VENUE.party, name: 'Jan Shakti Party Office', area: 'Lutyens Delhi', c: '#ff9a1a', what: 'Politician bano: party, rally, election', img: 'party' },
  { k: 'haveli', at: VENUE.haveli, name: 'Ranawat Haveli (Mafia)', area: 'Mahipalpur', c: '#b5651d', what: 'Mafia bano: crew, turf, hafta', img: 'haveli' },
];
// shop-title keyword → interior image
const INTERIOR = [
  [/shastra|gun/i, 'gunshop'], [/mall|kapde|food|movie|cinema/i, 'mall'], [/gym|akhada/i, 'gym'], [/club|neon|date|dating/i, 'club'],
  [/party|rajneeti|jan shakti|election|rally/i, 'party'], [/bank/i, 'bank'], [/shahi|motors|showroom|dealer/i, 'showroom'],
  [/security|shera|bodyguard/i, 'security'], [/realty|property|rozgaar|naukri|office|job/i, 'office'], [/haveli|thakur|mafia/i, 'haveli'],
];

function labelTex(text, sub, color) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = 'rgba(8,8,14,0.78)'; x.beginPath(); x.roundRect(6, 10, 500, 108, 18); x.fill();
  x.fillStyle = color; x.fillRect(6, 10, 10, 108);
  x.fillStyle = '#fff'; x.font = '700 44px Oswald, Arial Narrow, sans-serif'; x.textBaseline = 'middle'; x.fillText(text.toUpperCase().slice(0, 22), 32, 50);
  x.fillStyle = 'rgba(255,255,255,0.72)'; x.font = '500 26px Rajdhani, Arial, sans-serif'; x.fillText(sub.slice(0, 34), 32, 94);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const markers = [];
export const Places = {
  init() {
    G.places = this;
    const ringG = new THREE.RingGeometry(1.5, 2.1, 40); ringG.rotateX(-Math.PI / 2);
    const beamG = new THREE.CylinderGeometry(1.2, 1.2, 26, 24, 1, true); beamG.translate(0, 13, 0);
    for (const p of PLACES) {
      const col = new THREE.Color(p.c);
      const grp = new THREE.Group(); const y = Math.max(0, groundAt(p.at.x, p.at.z, 50));
      grp.position.set(p.at.x, y + 0.06, p.at.z);
      const ring = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2.2), transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
      const beamM = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { col: { value: col.clone().multiplyScalar(1.6) }, t: { value: 0 } },
        vertexShader: 'varying float vY; void main(){ vY = position.y / 26.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 col; uniform float t; varying float vY; void main(){ float a = pow(1.0 - vY, 2.2) * (0.35 + 0.1 * sin(t * 3.0 + vY * 12.0)); gl_FragColor = vec4(col * a, a); }',
      });
      const beam = new THREE.Mesh(beamG, beamM); beam.renderOrder = 4;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(p.name.split(' (')[0], p.what, p.c), depthWrite: false, transparent: true, sizeAttenuation: true }));
      sp.scale.set(8, 2, 1); sp.position.y = 5.2; sp.renderOrder = 6;
      grp.add(ring, beam, sp); G.scene.add(grp);
      markers.push({ p, grp, ring, beam, sp, beamM });
    }
    // interior scene when a venue menu opens
    const ui = G.ui; if (ui && !ui._interiorHook) {
      ui._interiorHook = true; const orig = ui.openShop.bind(ui);
      ui.openShop = (title, items) => { this.interior(title); orig(title, items); };
      const close = ui.closeOverlay.bind(ui);
      ui.closeOverlay = (id) => { if (id === 'shop') document.getElementById('shop').classList.remove('interior'); close(id); };
    }
  },
  interior(title) {
    const el = document.getElementById('shop'); if (!el) return;
    const hit = INTERIOR.find(([re]) => re.test(title || ''));
    if (!hit) { el.classList.remove('interior'); return; }
    el.style.setProperty('--interior', `url(./assets/int/${hit[1]}.jpg)`);
    el.classList.remove('interior'); void el.offsetWidth; el.classList.add('interior');
    G.audio?.door?.();
  },
  update(dt) {
    if (!markers.length || !G.player) return;
    if (G.hideMarkers) { for (const m of markers) m.grp.visible = false; return; }
    const P = G.player, pp = P.vehicle ? P.vehicle.pos : P.pos; const t = G.time;
    for (const m of markers) {
      const d = Math.hypot(m.p.at.x - pp.x, m.p.at.z - pp.z);
      const vis = d < 260; m.grp.visible = vis; if (!vis) continue;
      m.beamM.uniforms.t.value = t; const s = 1 + Math.sin(t * 3) * 0.06; m.ring.scale.set(s, 1, s);
      m.sp.visible = d < 140; const k = Math.max(1, d / 28); m.sp.scale.set(8 * k * 0.55 + 3.6, (8 * k * 0.55 + 3.6) / 4, 1); m.sp.position.y = 4.5 + k * 0.6;
      m.beam.visible = d > 6;
    }
  },
  nearest() { const P = G.player, pp = P.vehicle ? P.vehicle.pos : P.pos; return PLACES.map(p => ({ p, d: Math.hypot(p.at.x - pp.x, p.at.z - pp.z) })).sort((a, b) => a.d - b.d); },
  taxiCost(d) { return Math.round(60 + d * 0.35); },
  canTaxi() {
    if (G.wanted > 0) return 'Police peeche hai — pehle wanted khatam karo';
    if (G.missions?.active) return 'Mission chal raha hai — pehle khatam karo';
    if (G.net?.online && G.combat) return 'Ladai chal rahi hai';
    return null;
  },
  taxi(k) {
    const p = PLACES.find(x => x.k === k); if (!p) return;
    const why = this.canTaxi(); if (why) { G.ui.toast(why, 'warn'); return; }
    const P = G.player, pp = P.vehicle ? P.vehicle.pos : P.pos; const cost = this.taxiCost(Math.hypot(p.at.x - pp.x, p.at.z - pp.z));
    if (G.money < cost) { G.ui.toast('Taxi ke liye ' + fmt(cost) + ' chahiye', 'warn'); return; } G.game.spend(cost);
    G.ui.closeOverlay('phone');
    G.game.fadeTo(() => {
      if (P.vehicle) PlayerCtl.exit();
      const y = Math.max(0, groundAt(p.at.x + 3, p.at.z + 3, 50));
      P.pos.set(p.at.x + 3, y + 0.1, p.at.z + 3); P.vel.set(0, 0); P.vy = 0; P.heading = G.camYaw = Math.atan2(-3, -3);
      G.waypoint = null; G.clock += 20;
    }, p.name.split(' (')[0] + ' pahunch gaye — chamakte ghere me jao');
  },
  gps(k) { const p = PLACES.find(x => x.k === k); if (!p) return; G.waypoint = { x: p.at.x, z: p.at.z }; G.ui.toast('GPS laga: ' + p.name + ' — map par peela rasta dekho', 'ok'); G.ui.closeOverlay('phone'); },
  renderApp(body) {
    const list = this.nearest(); const why = this.canTaxi();
    const groups = {}; for (const it of list) (groups[it.p.area] ||= []).push(it);
    let h = `<div class="pl-tip">Har jagah par <b>chamakta ghera</b> hai. Ghere ke andar khade ho kar neeche aane wala <b>button dabao</b> (PC: E) — andar chale jaoge.</div>`;
    for (const [area, items] of Object.entries(groups)) {
      h += `<div class="pl-area">${area}</div>`;
      for (const { p, d } of items) h += `<div class="pl-row"><i style="background:${p.c}"></i><div class="pl-t"><b>${p.name}</b><small>${p.what} · ${d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km'}</small></div>
        <button class="btn-ghost sm" data-plgps="${p.k}">GPS</button><button class="btn-ghost sm" data-pltaxi="${p.k}" ${why ? 'disabled' : ''}>Taxi ${fmt(this.taxiCost(d))}</button></div>`;
    }
    body.innerHTML = h;
    body.querySelectorAll('[data-plgps]').forEach(b => b.addEventListener('click', () => this.gps(b.dataset.plgps)));
    body.querySelectorAll('[data-pltaxi]').forEach(b => b.addEventListener('click', () => this.taxi(b.dataset.pltaxi)));
  },
  renderGuide(body) {
    body.innerHTML = `<div class="guide">
      <h4>Shuru kaise karein</h4>
      <p><b>Story</b> me pehla mission khud chalu hota hai — screen ke neeche likha kaam karo. <b>Free Roam</b> me koi mission zaroori nahi.</p>
      <h4>Kahin andar kaise jaayein</h4>
      <p>1. Phone → <b>Jagah</b> app kholo. 2. Kisi jagah par <b>GPS</b> (khud jao) ya <b>Taxi</b> (seedha pahuncho) dabao. 3. Wahan zameen par <b>chamakta ghera</b> aur naam ka board dikhega. 4. Ghere me khade ho — neeche button aayega (jaise "Shastra Bhandar kholo") — use dabao, andar chale jaoge.</p>
      <h4>Kaun si cheez kahan</h4>
      <p><b>Gun shop</b>: Paharganj (Shastra Bhandar). <b>Mall, dating club, property, bodyguard</b>: South Delhi (Saket, Hauz Khas, GK). <b>Bank, naukri, party office</b>: Connaught Place / ITO / Lutyens. <b>Car showroom, garage</b>: Karol Bagh. <b>Mafia haveli</b>: Mahipalpur (airport ke paas). Dilli bahut badi hai — Ring Road, NH-48 aur flyovers se gaadi chalao, Metro ya taxi lo.</p>
      <h4>Career: kya kya ban sakte ho</h4>
      <p><b>CEO</b>: NovaSoft (Nehru Place IT Tower) me formal kapde pehen ke naukri — Intern → Manager → VP → CEO (izzat 30 + ₹5L shares). <b>Neta</b>: Mahipalpur party office — Party join → 3 rally → MLA → 5 vikas kaam → Mantri (izzat 50) → CM chunav (izzat 70). <b>Mafia Don</b>: Azadpur Mandi godown kharido → haveli me gang banao → paanchon gangs ke turf jeeto (har ilaake me 8 aadmi giraao) → Dilli ka Don.</p>
      <h4>Paisa kaise kamaayein</h4>
      <p>Missions, Rozgaar Kendra ki naukri (Som–Shani, subah 8–11 duty shuru), property/business ki roz kamai, car dealer business, races.</p>
      <h4>Online dosto ke saath</h4>
      <p>Phone → <b>Online</b> → Room banao → code dosto ko bhejo (max 10). Ya public room join karo.</p>
      <h4>Controls</h4>
      <p>Left joystick chalna · Right side drag camera · Gaadi: pedals (gas/brake) + steering buttons · GAADI button = baitho/utro · FIRE / weapon button · Phone button = sab apps.</p></div>`;
  },
};
