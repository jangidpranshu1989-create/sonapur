// Life-sim v5: fuel / service / mud on cars, body morph (fat / muscle), hair & beard growth,
// SonapurPay UPI (scan QR → PIN → "ting" + notification), phone camera (photo mode + gallery).
import * as THREE from 'three';
import { G } from './state.js';
import { META, roadInfo, zoneAt } from './world/net.js';
import { pumpFrame } from './world/world.js';
import { POI, FOOD, groundAt } from './city.js';
import { Vehicle } from './vehicle.js';
import { setHairStyle } from './human.js';
import { renderFrame } from './render.js';
import { VENUE } from './venues.js';

const fmt = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const $ = (id) => document.getElementById(id);
export function L5() {
  if (!G.l5) G.l5 = {};
  return Object.assign(G.l5, {
    fat: 0.3, muscle: 0.25, hair: 0.4, beard: 0.3, hairStyle: 'Hair_SimpleParted', beardOn: true, specs: false,
    pin: null, tx: [], fir: [], kase: null, college: null, lastDay: G.day || 1, km: 0, shots: 0, ...G.l5,
  });
}
const bank = () => (G.eco ? G.eco.bank : 0);
const addBank = (d) => { if (G.eco) G.eco.bank = Math.max(0, (G.eco.bank || 0) + d); };

// ------------------------------------------------------------------ sounds (WebAudio, no assets)
let AC = null;
function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } } AC.resume?.(); return AC; }
function tone(f, t0, dur, type = 'sine', vol = 0.18) {
  const c = ac(); if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f;
  const t = c.currentTime + t0; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
}
export const SFX = {
  ting() { tone(1318, 0, 0.5); tone(1760, 0.12, 0.7); tone(2637, 0.12, 0.5, 'sine', 0.05); },
  beep() { tone(880, 0, 0.12, 'square', 0.05); },
  scan() { tone(2200, 0, 0.08, 'square', 0.04); tone(2900, 0.09, 0.08, 'square', 0.04); },
  fail() { tone(220, 0, 0.3, 'sawtooth', 0.08); tone(180, 0.18, 0.4, 'sawtooth', 0.08); },
  shutter() { const c = ac(); if (!c) return; const b = c.createBuffer(1, c.sampleRate * 0.12, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); const s = c.createBufferSource(); s.buffer = b; const g = c.createGain(); g.gain.value = 0.35; s.connect(g).connect(c.destination); s.start(); tone(3000, 0, 0.03, 'square', 0.03); },
  say(txt) { try { const u = new SpeechSynthesisUtterance(txt); u.lang = 'hi-IN'; u.rate = 1.05; const v = speechSynthesis.getVoices().find(x => /hi[-_]IN/i.test(x.lang)); if (v) u.voice = v; speechSynthesis.speak(u); } catch (e) { } },
};

// ------------------------------------------------------------------ DOM (one overlay layer for pay sheet / scanner / camera)
const CSS = `
#l5{position:fixed;inset:0;z-index:60;pointer-events:none;font-family:inherit;color:#fff}
#l5 .sheet{pointer-events:auto;position:absolute;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(380px,92vw);background:rgba(14,16,22,.96);border-radius:14px;padding:16px;box-shadow:0 10px 40px #000a}
#l5 .sheet h3{margin:0 0 2px;font-size:15px}#l5 .sheet .amt{font-size:30px;font-weight:700;margin:6px 0 10px}
#l5 .row{display:flex;gap:8px;flex-wrap:wrap}#l5 button{flex:1;min-width:90px;padding:11px 10px;border-radius:10px;border:0;font:inherit;font-weight:600;cursor:pointer;background:#2a2e38;color:#fff}
#l5 button.upi{background:linear-gradient(135deg,#5f259f,#2d7ff9)}#l5 button.cash{background:#1f7a4a}#l5 button.ghost{background:#2a2e38;color:#bbb}
#l5 small{opacity:.7;font-size:12px}
#l5 .scan{pointer-events:auto;position:absolute;inset:0;background:radial-gradient(transparent 38%,rgba(0,0,0,.7) 39%);display:flex;align-items:center;justify-content:center;flex-direction:column}
#l5 .vf{width:min(52vh,62vw);height:min(52vh,62vw);position:relative;border-radius:16px;box-shadow:0 0 0 2px #ffffff55}
#l5 .vf:before,#l5 .vf:after{content:'';position:absolute;inset:-3px;border:4px solid #2d7ff9;border-radius:18px;clip-path:polygon(0 0,22% 0,22% 4%,4% 4%,4% 22%,0 22%,0 78%,4% 78%,4% 96%,22% 96%,22% 100%,78% 100%,78% 96%,96% 96%,96% 78%,100% 78%,100% 22%,96% 22%,96% 4%,78% 4%,78% 0,100% 0,100% 100%,0 100%)}
#l5 .vf i{position:absolute;left:6%;right:6%;height:2px;background:#4fc3ff;box-shadow:0 0 12px #4fc3ff;animation:l5scan 1.6s ease-in-out infinite}
#l5 .vf img{position:absolute;inset:16%;width:68%;height:68%;image-rendering:pixelated;opacity:0;transition:opacity .25s}
#l5 .vf.hit img{opacity:1}#l5 .vf.hit:before{border-color:#3ddc84}
@keyframes l5scan{0%{top:6%}50%{top:93%}100%{top:6%}}
#l5 .sc-top{position:absolute;top:calc(14px + env(safe-area-inset-top));left:0;right:0;text-align:center;font-weight:700;letter-spacing:.3px;text-shadow:0 1px 4px #000}
#l5 .sc-bot{position:absolute;bottom:calc(22px + env(safe-area-inset-bottom));left:0;right:0;display:flex;justify-content:center;gap:10px;pointer-events:auto}
#l5 .sc-bot button{flex:0 0 auto;min-width:120px}
#l5 .pin{display:flex;gap:10px;justify-content:center;margin:10px 0}#l5 .pin b{width:14px;height:14px;border-radius:50%;border:2px solid #fff;display:block}#l5 .pin b.on{background:#fff}
#l5 .pad{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}#l5 .pad button{min-width:0;padding:12px 0;font-size:18px}
#l5 .ok{text-align:center}#l5 .ok .tick{width:70px;height:70px;border-radius:50%;background:#1faa59;margin:6px auto 8px;display:flex;align-items:center;justify-content:center;font-size:40px;animation:l5pop .4s cubic-bezier(.2,1.6,.4,1)}
@keyframes l5pop{0%{transform:scale(.2)}100%{transform:scale(1)}}
#l5 .cam{position:absolute;inset:0;pointer-events:none}
#l5 .cam .grid{position:absolute;inset:0;background:linear-gradient(90deg,transparent 33.2%,#ffffff30 33.3%,transparent 33.5%,transparent 66.5%,#ffffff30 66.6%,transparent 66.8%),linear-gradient(transparent 33.2%,#ffffff30 33.3%,transparent 33.5%,transparent 66.5%,#ffffff30 66.6%,transparent 66.8%)}
#l5 .cam .bar{position:absolute;right:calc(18px + env(safe-area-inset-right));top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:12px;align-items:center;pointer-events:auto}
#l5 .cam .shut{width:72px;height:72px;min-width:0;border-radius:50%;background:#fff;box-shadow:0 0 0 5px #ffffff55;flex:none}
#l5 .cam .bar button:not(.shut){min-width:0;width:64px;padding:8px 0;font-size:12px;flex:none;background:#000a}
#l5 .flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;transition:opacity .35s}
#l5 .gal{pointer-events:auto;position:absolute;inset:6% 8%;background:rgba(10,12,16,.97);border-radius:14px;padding:12px;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px;align-content:start}
#l5 .gal img{width:100%;border-radius:8px;display:block}#l5 .gal a{color:#7fc4ff;font-size:12px}
.l5hud{position:absolute;right:calc(14px + var(--safe-r,0px));bottom:calc(150px + var(--safe-b,0px));display:flex;gap:6px;font-size:11px;pointer-events:none;z-index:5}
.l5hud div{background:var(--panel,#000a);padding:4px 7px;border-radius:4px;min-width:62px}.l5hud i{display:block;height:4px;border-radius:2px;background:#333;margin-top:3px;overflow:hidden}.l5hud i b{display:block;height:100%}
body.l5cam #hud,body.l5cam #touch,body.l5cam .l5hud,body.l5cam #toasts{visibility:hidden}
.ph-app .l5list{display:flex;flex-direction:column;gap:6px}.ph-app .l5list div{display:flex;justify-content:space-between;background:#ffffff10;padding:7px 9px;border-radius:8px;font-size:13px}
.ph-app .l5bal{font-size:26px;font-weight:700;margin:4px 0 10px}.ph-app .l5btns{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}.ph-app .l5btns button{flex:1;min-width:110px}
`;
let root = null;
function layer() {
  if (root) return root;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  root = document.createElement('div'); root.id = 'l5'; document.body.appendChild(root); return root;
}
function panel(html, cls = 'sheet') { const r = layer(); const d = document.createElement('div'); d.className = cls; d.innerHTML = html; r.appendChild(d); return d; }

// fake (but stable-looking) QR code canvas for a merchant id
const qrCache = {};
export function qrCanvas(text, size = 29) {
  if (qrCache[text]) return qrCache[text];
  const c = document.createElement('canvas'); const px = 8; c.width = c.height = (size + 4) * px; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
  let h = 2166136261; for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 1000) / 1000; };
  const finder = (fx, fy) => { for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const e = i === 0 || j === 0 || i === 6 || j === 6, core = i >= 2 && i <= 4 && j >= 2 && j <= 4; if (e || core) x.fillRect((fx + i + 2) * px, (fy + j + 2) * px, px, px); } };
  for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) { const inF = (i < 8 && j < 8) || (i > size - 9 && j < 8) || (i < 8 && j > size - 9); if (!inF && rnd() < 0.5) x.fillRect((i + 2) * px, (j + 2) * px, px, px); }
  finder(0, 0); finder(size - 7, 0); finder(0, size - 7);
  return (qrCache[text] = c);
}
function standeeTex(name) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 400; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 400); g.addColorStop(0, '#5f259f'); g.addColorStop(1, '#2d7ff9'); x.fillStyle = g; x.fillRect(0, 0, 256, 400);
  x.fillStyle = '#fff'; x.font = 'bold 30px sans-serif'; x.textAlign = 'center'; x.fillText('SonapurPay', 128, 42); x.font = '18px sans-serif'; x.fillText('Scan & Pay · UPI', 128, 68);
  x.fillStyle = '#fff'; x.fillRect(28, 84, 200, 200); x.drawImage(qrCanvas(name), 34, 90, 188, 188);
  x.font = 'bold 18px sans-serif'; x.fillText(name.slice(0, 20), 128, 318); x.font = '14px sans-serif'; x.fillText('BHIM · UPI · RuPay', 128, 346); x.fillText('Koi bhi UPI app', 128, 368);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ------------------------------------------------------------------ pay flow
let busy = false;
function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
// returns Promise<boolean>; handles both cash and UPI deduction
export function pay(amount, merchant = 'Dukaan', opt = {}) {
  amount = Math.round(amount); if (amount <= 0) return Promise.resolve(true);
  if (busy) return Promise.resolve(false);
  busy = true; const wasPaused = G.paused; G.paused = true;
  return new Promise((resolve) => {
    const done = (ok) => { busy = false; G.paused = wasPaused; resolve(ok); };
    const d = panel(`<h3>${merchant}</h3><small>Bill / Payment</small><div class="amt">${fmt(amount)}</div>
      <div class="row"><button class="cash" ${G.money < amount ? 'disabled style="opacity:.4"' : ''}>Cash<br><small>jeb: ${fmt(G.money)}</small></button>
      <button class="upi">SonapurPay UPI<br><small>bank: ${fmt(bank())}</small></button></div>
      <div class="row" style="margin-top:8px"><button class="ghost">Cancel</button></div>`);
    const [bc, bu, bx] = d.querySelectorAll('button');
    bc.onclick = () => { if (G.money < amount) return; d.remove(); G.game.spend(amount); G.audio?.coin?.(); log(-amount, merchant, 'Cash'); done(true); };
    bx.onclick = () => { d.remove(); done(false); };
    bu.onclick = async () => { d.remove(); done(await upiFlow(amount, merchant, opt)); };
  });
}
async function upiFlow(amount, merchant, opt) {
  busy = true;
  const ok = await scanner(merchant, opt.world ? null : 1.1);
  if (!ok) { busy = false; return false; }
  const pinOk = await pinPad(amount, merchant); if (!pinOk) { busy = false; return false; }
  const p = panel(`<div class="ok"><div style="margin:18px auto;width:42px;height:42px;border:4px solid #ffffff33;border-top-color:#4fc3ff;border-radius:50%;animation:l5spin .8s linear infinite"></div><b>Processing…</b><br><small>${merchant} · ${fmt(amount)}</small></div><style>@keyframes l5spin{to{transform:rotate(360deg)}}</style>`);
  await wait(900); p.remove();
  if (bank() < amount) { SFX.fail(); G.ui.toast(`SonapurPay: Payment fail — bank mein ${fmt(bank())} hi hain. ATM/Bank se jama karo`, 'warn'); busy = false; return false; }
  addBank(-amount); G.stats && (G.stats.spent = (G.stats.spent || 0) + amount);
  const ref = 'DP' + Date.now().toString().slice(-9);
  const s = panel(`<div class="ok"><div class="tick">✓</div><b style="font-size:18px">${fmt(amount)} paid</b><br><small>${merchant} ko · UPI Ref ${ref}</small><br><small>Bank balance: ${fmt(bank())}</small><div class="row" style="margin-top:10px"><button class="ghost">Done</button></div></div>`);
  SFX.ting(); setTimeout(() => SFX.say(`${amount} rupaye ka payment safal hua`), 650);
  G.ui.toast(`🔔 SonapurPay · ${fmt(amount)} debited to ${merchant} · Ref ${ref}`, 'money');
  log(-amount, merchant, 'UPI', ref);
  await new Promise(r => { s.querySelector('button').onclick = r; setTimeout(r, 2600); }); s.remove();
  busy = false; return true;
}
function log(amt, who, mode, ref = '') { const S = L5(); S.tx.unshift({ a: amt, w: who, m: mode, d: G.day, t: Math.round(G.clock), r: ref }); if (S.tx.length > 40) S.tx.length = 40; }
// camera viewfinder over the live scene; resolves when QR "detected"
function scanner(merchant, autoAfter) {
  return new Promise((resolve) => {
    document.body.classList.add('l5cam');
    const d = panel(`<div class="sc-top">SonapurPay · QR scan karo</div><div class="vf"><i></i><img alt=""></div><div class="sc-bot"><button class="ghost">Cancel</button></div>`, 'scan');
    d.querySelector('img').src = qrCanvas(merchant).toDataURL();
    const end = (v) => { clearInterval(iv); d.remove(); document.body.classList.remove('l5cam'); resolve(v); };
    d.querySelector('button').onclick = () => end(false);
    let t = 0; const iv = setInterval(() => { t += 0.1; if (t > (autoAfter || 1.1)) { d.querySelector('.vf').classList.add('hit'); d.querySelector('.sc-top').textContent = `QR mila: ${merchant.toLowerCase().replace(/[^a-z0-9]+/g, '')}@dillipay`; SFX.scan(); clearInterval(iv); setTimeout(() => end(true), 700); } }, 100);
  });
}
function pinPad(amount, merchant) {
  const S = L5(); const setup = !S.pin;
  return new Promise((resolve) => {
    let v = '';
    const d = panel(`<h3>${setup ? 'Naya UPI PIN banao' : 'UPI PIN daalo'}</h3><small>${merchant} · ${fmt(amount)} · Bank of Sonapur ••${(G.day * 37 % 9000 + 1000)}</small><div class="pin">${'<b></b>'.repeat(4)}</div>
      <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '✕', 0, '⌫'].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div>`);
    const dots = d.querySelectorAll('.pin b');
    d.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
      const k = b.dataset.k; SFX.beep();
      if (k === '✕') { d.remove(); resolve(false); return; }
      if (k === '⌫') v = v.slice(0, -1); else if (v.length < 4) v += k;
      dots.forEach((x, i) => x.classList.toggle('on', i < v.length));
      if (v.length === 4) setTimeout(() => {
        if (setup) { S.pin = v; d.remove(); G.ui.toast('SonapurPay: UPI PIN set ho gaya', 'ok'); resolve(true); }
        else if (v === S.pin) { d.remove(); resolve(true); }
        else { SFX.fail(); v = ''; dots.forEach(x => x.classList.remove('on')); d.querySelector('h3').textContent = 'Galat PIN — dobara'; }
      }, 180);
    });
    d._key = (e) => { if (/^[0-9]$/.test(e.key)) d.querySelector(`[data-k="${e.key}"]`)?.click(); else if (e.key === 'Backspace') d.querySelector('[data-k="⌫"]').click(); else if (e.key === 'Escape') d.querySelector('[data-k="✕"]').click(); };
    window.addEventListener('keydown', d._key); const obs = new MutationObserver(() => { if (!d.isConnected) { window.removeEventListener('keydown', d._key); obs.disconnect(); } }); obs.observe(layer(), { childList: true });
  });
}
function askAmount(merchant, presets) {
  return new Promise((resolve) => {
    const d = panel(`<h3>${merchant}</h3><small>Kitna pay karna hai?</small><div class="row" style="margin-top:10px">${presets.map(p => `<button data-a="${p[1]}">${p[0]}</button>`).join('')}</div><div class="row" style="margin-top:8px"><button class="ghost">Cancel</button></div>`);
    d.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { d.remove(); resolve(+b.dataset.a); });
    d.querySelector('.ghost').onclick = () => { d.remove(); resolve(0); };
  });
}

// ------------------------------------------------------------------ world QR standees (pumps + food stalls near the player)
const standees = new Map(); let stdMat = null;
function standee(key, name, x, z, rot) {
  const g = new THREE.Group(); const y = groundAt(x, z, 0);
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.1, 0.06), new THREE.MeshStandardMaterial({ color: '#333', roughness: 0.6 })); pole.position.y = 0.55; g.add(pole);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.78), new THREE.MeshBasicMaterial({ map: standeeTex(name), side: THREE.DoubleSide })); board.position.y = 1.35; g.add(board);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.82, 0.02), new THREE.MeshStandardMaterial({ color: '#2d2f5f' })); back.position.set(0, 1.35, -0.015); g.add(back);
  g.position.set(x, y, z); g.rotation.y = rot; G.scene.add(g);
  standees.set(key, { g, name, x, z, kind: key[0] });
}
let stdT = 0;
function updateStandees(dt) {
  stdT -= dt; if (stdT > 0) return; stdT = 1.2;
  const P = G.player, px = P.pos.x, pz = P.pos.z;
  const want = new Set();
  for (const f of META.pois?.fuel || []) {
    if (Math.abs(f[1] - px) > 220 || Math.abs(f[2] - pz) > 220) continue;
    const k = 'f' + f[1] + ',' + f[2]; want.add(k); if (standees.has(k)) continue;
    const F = pumpFrame(f); const at = (u, v) => [F.x + F.ox * u + F.fx * v, F.z + F.oz * u + F.fz * v];
    const [sx, sz] = at(0, -7.6); standee(k, (f[0] || 'Petrol Pump').slice(0, 22), sx, sz, Math.atan2(-F.ox, -F.oz) + Math.PI);
    standees.get(k).pump = F; standees.get(k).brand = f[0] || 'Petrol Pump';
  }
  for (const f of FOOD) {
    if (Math.abs(f.x - px) > 90 || Math.abs(f.z - pz) > 90) continue;
    const k = 's' + f.x + ',' + f.z; want.add(k); if (standees.has(k)) continue;
    standee(k, f.name, f.x + 1.4, f.z + 1.2, Math.random() * 6.28);
  }
  for (const [k, s] of standees) if (!want.has(k)) { G.scene.remove(s.g); s.g.traverse(o => { o.geometry?.dispose?.(); o.material?.map?.dispose?.(); }); standees.delete(k); }
}
function nearestPump(x, z, r = 20) {
  let best = null, bd = r;
  for (const f of META.pois?.fuel || []) { const d = Math.hypot(f[1] - x, f[2] - z); if (d < 60) { const F = pumpFrame(f); const dd = Math.hypot(F.x - x, F.z - z); if (dd < bd) { bd = dd; best = { f, F }; } } }
  return best;
}

// ------------------------------------------------------------------ vehicle fuel / wear / dirt
const RANGE = { bike: 55, scooter: 50, hatch: 32, sedan: 30, taxi: 30, suv: 24, muv: 26, sports: 16, super: 12, truck: 20, bus: 18, tempo: 26, rickshaw: 34, erick: 30, tractor: 22, police: 26, amb: 22, fire: 16 };
const isEV = (v) => /ev|electric|e-?rick|ather|ola|chetak|nexon ev/i.test((v.spec?.name || '') + ' ' + (v.type || '')) || v.spec?.base === 'erick';
function vInit(v) {
  if (v.fuel != null) return;
  const own = v === G.ownedCar || v.owned || (G.eco?.cars || []).includes(v.type);
  v.fuel = own ? 0.9 : 0.25 + Math.random() * 0.55; v.wear = own ? 0.08 : Math.random() * 0.45; v.dirt = Math.random() * 0.15; v.l5hp = v.hp;
}
function dirtify(v) {
  if (v._dirtU) return; const u = { value: v.dirt || 0 }; v._dirtU = u; const seen = new Map();
  const conv = (mt) => {
    if (!mt || mt.transparent || !mt.isMeshStandardMaterial) return mt;
    if (seen.has(mt)) return seen.get(mt);
    const c = mt.clone(); const prev = mt.onBeforeCompile;
    c.onBeforeCompile = (sh, r) => {
      prev?.call(c, sh, r); sh.uniforms.uDirt = u;
      sh.vertexShader = 'varying vec3 vDP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDP = position;');
      sh.fragmentShader = 'uniform float uDirt; varying vec3 vDP;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{ float n = fract(sin(dot(floor(vDP * 11.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float n2 = fract(sin(dot(floor(vDP * 3.3), vec3(39.3, 11.1, 57.7))) * 13758.5);
  float low = 1.0 - smoothstep(0.25, 1.5, vDP.y);
  float m = clamp(uDirt * 1.6 * (0.3 + 0.9 * low) - (1.0 - n * 0.55 - n2 * 0.45) * 0.55, 0.0, 0.92);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.24, 0.15) * (0.7 + 0.5 * n), m); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 1.0, clamp(uDirt * 1.3, 0.0, 1.0));');
    };
    c.customProgramCacheKey = () => (mt.customProgramCacheKey?.() || '') + 'dirt'; seen.set(mt, c); return c;
  };
  v.mesh.traverse(o => { if (!o.isMesh || o.userData.wheel) return; if (Array.isArray(o.material)) o.material = o.material.map(conv); else o.material = conv(o.material); });
}
const MUDZ = new Set([0, 6, 7, 10, 11, 12]);
let roadT = 0, onRoad = true;
function updateCar(dt, v) {
  vInit(v); dirtify(v);
  const sp = Math.abs(v.speed || 0), dist = sp * dt; const S = L5(); S.km += dist / 1000;
  const base = v.spec?.base || v.type; const range = (RANGE[base] || RANGE[v.type] || 28) * 1000;
  const thr = Math.abs(G.l5thr || 0.5);
  v.fuel = Math.max(0, v.fuel - dist / range * (0.55 + 0.75 * thr) - (sp < 0.3 ? dt * 0.000004 : 0));
  // wear from distance + crashes
  v.wear = Math.min(1, v.wear + dist / 160000);
  if (v.l5hp != null && v.hp < v.l5hp) v.wear = Math.min(1, v.wear + (v.l5hp - v.hp) / (v.maxHp || 100) * 0.35); v.l5hp = v.hp;
  // mud
  roadT -= dt; if (roadT <= 0) { roadT = 0.25; const ri = roadInfo(v.pos.x, v.pos.z, v.pos.y); onRoad = ri.s >= 0 && ri.edge < 0.8; v._zone = zoneAt(v.pos.x, v.pos.z); }
  const rain = G.weather?.rain || 0, wet = G.weather?.wet || rain;
  if (!onRoad && sp > 1) v.dirt = Math.min(1, v.dirt + dt * sp * (MUDZ.has(v._zone) ? 0.006 : 0.0025) * (1 + wet * 2));
  else if (wet > 0.3 && sp > 3) v.dirt = Math.min(1, v.dirt + dt * 0.0008 * wet);
  else if (rain > 0.6) v.dirt = Math.max(0, v.dirt - dt * 0.0006);
  if (v._dirtU) v._dirtU.value = v.dirt;
  // warnings
  if (v.fuel < 0.1 && !v._lowFuel) { v._lowFuel = true; G.ui.toast(isEV(v) ? 'Battery kam hai — charging station dhundho' : 'Petrol reserve mein! Paas ka petrol pump map par dekho', 'warn'); }
  if (v.fuel <= 0 && !v._dry) { v._dry = true; G.ui.toast(isEV(v) ? 'Battery khatam — gaadi ruk gayi' : 'Tanki khaali! Gaadi band — petrol pump tak dhakka do ya nayi gaadi lo', 'warn'); }
  if (v.fuel > 0.12) { v._lowFuel = false; v._dry = false; }
  if (v.wear > 0.8 && !v._svc) { v._svc = true; G.ui.toast('Service due! Engine kamzor ho raha hai — garage jao', 'warn'); }
  if (v.wear < 0.5) v._svc = false;
  if (v.wear > 0.93 && Math.random() < dt * 3) G.fx?.smoke?.(v.pos.x, v.pos.y + 1, v.pos.z);
}
function patchVehicle() {
  if (Vehicle.prototype._l5) return; Vehicle.prototype._l5 = true;
  const od = Vehicle.prototype.drive;
  Vehicle.prototype.drive = function (dt, ctl) {
    if (this.driver === 'player' && this.fuel != null && ctl) {
      G.l5thr = ctl.throttle || 0;
      let thr = ctl.throttle || 0;
      if (this.fuel <= 0 && thr > 0) thr = 0;
      if (this.wear > 0.75 && thr > 0) { thr *= 1 - (this.wear - 0.75) * 1.6; if (this.wear > 0.93 && Math.sin(G.time * 7.3) > 0.55) thr = 0; }
      if (thr !== ctl.throttle) ctl = { ...ctl, throttle: thr };
    }
    return od.call(this, dt, ctl);
  };
}
function hud() {
  let h = $('l5hud'); if (!h) { h = document.createElement('div'); h.id = 'l5hud'; h.className = 'l5hud'; ($('hud') || document.body).appendChild(h); }
  return h;
}
let hudT = 0;
function updateHud(dt, v) {
  hudT -= dt; if (hudT > 0) return; hudT = 0.3; const h = hud();
  if (!v) { h.style.display = 'none'; return; } h.style.display = 'flex';
  const bar = (lbl, val, col) => `<div>${lbl} ${Math.round(val * 100)}%<i><b style="width:${val * 100}%;background:${col}"></b></i></div>`;
  h.innerHTML = bar(isEV(v) ? 'Battery' : 'Petrol', v.fuel, v.fuel < 0.15 ? '#ff4d4d' : '#ffb02e') + bar('Engine', 1 - v.wear, v.wear > 0.75 ? '#ff4d4d' : '#3ddc84') + bar('Saaf', 1 - v.dirt, '#7fc4ff');
}

// ------------------------------------------------------------------ body morph + grooming
let lastHair = null;
function applyBody(dt) {
  const S = L5(), h = G.player?.h; if (!h) return;
  const u = h.body?.material?.userData?.u;
  if (u?.uFat) { u.uFat.value = S.fat; u.uMus.value = S.muscle; u.uStub.value = S.beardOn ? 0 : clamp(S.beard * 3, 0, 1); }
  if (lastHair !== S.hairStyle + S.beardOn || !h.hairMesh) { lastHair = S.hairStyle + S.beardOn; setHairStyle(h, S.hairStyle, S.beardOn); }
  if (h.hairMesh?.material.userData.u) h.hairMesh.material.userData.u.uGrow.value = S.hair;
  if (h.beardMesh) { h.beardMesh.visible = S.beardOn && S.beard > 0.08; if (h.beardMesh.material.userData.u) h.beardMesh.material.userData.u.uGrow.value = S.beard * 0.9; }
  if (h.shades) h.shades.visible = !!S.specs;
  // muscle = more strength & hp; fat slows
  const P = G.player; const mhp = 100 + Math.round(S.muscle * 40 + G.skills.strength * 0.2);
  if (P.maxHp !== mhp && !P.dead) { P.hp = Math.min(mhp, P.hp * mhp / (P.maxHp || 100)); P.maxHp = mhp; }
}
export const Body = {
  eat(kind = 'street') {
    const S = L5(); const add = { street: 0.03, fast: 0.045, healthy: 0.006, shake: 0.0, dinner: 0.02 }[kind] ?? 0.03;
    S.fat = clamp(S.fat + add, 0, 1); if (kind === 'shake') S.muscle = clamp(S.muscle + 0.01, 0, 1);
    if (S.fat > 0.75 && Math.random() < 0.3) G.ui.toast('Pet nikal raha hai… thoda daudo ya gym jao', 'warn');
  },
  workout(kind) {
    const S = L5(); const m = { bench: [0.05, -0.02], dumbbell: [0.04, -0.015], treadmill: [0.005, -0.05], squat: [0.035, -0.025] }[kind] || [0.02, -0.02];
    S.muscle = clamp(S.muscle + m[0] * (1 - S.muscle * 0.6), 0, 1); S.fat = clamp(S.fat + m[1], 0, 1);
    G.skills.strength = Math.min(100, G.skills.strength + m[0] * 30); if (kind === 'treadmill') G.skills.stamina = Math.min(100, G.skills.stamina + 2);
  },
  status() { const S = L5(); const f = S.fat > 0.7 ? 'Mota' : S.fat > 0.45 ? 'Thoda bhaari' : S.fat < 0.15 ? 'Patla' : 'Fit'; const m = S.muscle > 0.7 ? 'Bodybuilder' : S.muscle > 0.45 ? 'Muscular' : 'Normal'; return `${f} · ${m}`; },
};
function dayTick() {
  const S = L5(); const d = (G.day || 1) - S.lastDay; if (d <= 0) return; S.lastDay = G.day;
  for (let i = 0; i < Math.min(d, 10); i++) { S.hair = clamp(S.hair + 0.04, 0, 1); S.beard = clamp(S.beard + 0.07, 0, 1); S.fat = clamp(S.fat - 0.006, 0, 1); S.muscle = clamp(S.muscle - 0.004, 0.05, 1); }
  if (S.hair > 0.85) G.ui.toast('Baal bahut bade ho gaye — Model Colony ke Hair Salon jao', 'warn');
  if (S.beard > 0.85 && S.beardOn) G.ui.toast('Daadhi jungle ban gayi hai — trim karwa lo', 'warn');
}

// ------------------------------------------------------------------ interaction options (pumps, car wash, garage service, barber, ATM)
const near2 = (x, z, X, Z, r) => Math.hypot(x - X, z - Z) < r;
function nearestGarage(x, z, r) {
  if (near2(x, z, POI.garage.x, POI.garage.z, r)) return { name: POI.garage.name, x: POI.garage.x, z: POI.garage.z };
  for (const g of META.pois?.garage || []) if (near2(x, z, g[1], g[2], r)) return { name: g[0] || 'Car Service Centre', x: g[1], z: g[2] };
  return null;
}
async function refuel(v, pump, mode) {
  vInit(v); const ev = isEV(v); const tank = { bike: 12, scooter: 6, sedan: 40, hatch: 32, suv: 55, muv: 52, truck: 220, bus: 200, super: 80, sports: 65, tractor: 60 }[v.spec?.base || v.type] || 40;
  const rate = ev ? 18 : (/cng/i.test(mode) ? 76 : 96.7); const need = (1 - v.fuel) * tank; let amt;
  if (mode === 'full') amt = Math.max(10, Math.round(need * rate)); else amt = mode;
  const ok = await pay(amt, (pump?.brand || 'Petrol Pump') + (ev ? ' EV Charging' : ''), { fuel: true }); if (!ok) return;
  const L = amt / rate; v.fuel = Math.min(1, v.fuel + L / tank);
  G.ui.toast(`${ev ? 'Charge' : 'Petrol'}: ${L.toFixed(1)} ${ev ? 'kWh' : 'litre'} · tank ${Math.round(v.fuel * 100)}%`, 'ok');
}
async function wash(v) { const ok = await pay(150, 'Car Wash'); if (!ok) return; await G.game.fadeTo(async () => { v.dirt = 0; G.clock += 15; }, 'Car wash ho raha hai…'); G.ui.toast('Gaadi chamak gayi', 'ok'); }
async function service(v, g) {
  vInit(v); const cost = Math.round(600 + v.wear * 2400 + (1 - v.hp / v.maxHp) * 1500);
  const ok = await pay(cost, g.name || 'Garage'); if (!ok) return;
  await G.game.fadeTo(async () => { v.wear = 0.02; v.hp = v.maxHp; v.burn = 0; v.l5hp = v.hp; v.dirt = Math.min(v.dirt, 0.1); G.clock += 60; }, 'Service ho rahi hai — oil, filter, brake…');
  G.ui.toast(`Service complete · ${fmt(cost)} · Engine 100%`, 'ok');
}
export const BARBER = { x: -250, z: 170, name: 'Shahi Hair Salon, Colony Road', c: '#c08cff', icon: '✂' };
function barber() {
  const S = L5(); const P = (n, f) => ({ ...n, buy: f });
  G.ui.openShop('Shahi Hair Salon', [
    P({ name: 'Haircut — Side Part (classic)', desc: 'Michael-style neat', price: 250 }, () => { S.hairStyle = 'Hair_SimpleParted'; S.hair = 0.35; }),
    P({ name: 'Haircut — Army Buzz', desc: 'Chhote baal, tough look', price: 150 }, () => { S.hairStyle = 'Hair_Buzzed'; S.hair = 0.3; }),
    P({ name: 'Lambe Baal (rockstar)', desc: 'Long hair style', price: 400 }, () => { S.hairStyle = 'Hair_Long'; S.hair = 0.45; }),
    P({ name: 'Daadhi trim (stubble/short)', desc: 'Beard short & sharp', price: 100 }, () => { S.beardOn = true; S.beard = 0.3; }),
    P({ name: 'Full beard style', desc: 'Bhari daadhi', price: 150 }, () => { S.beardOn = true; S.beard = Math.max(S.beard, 0.75); }),
    P({ name: 'Clean shave', desc: 'Chikna chehra', price: 80 }, () => { S.beardOn = false; S.beard = 0; }),
    P({ name: 'Aviator Sunglasses', desc: 'Gold frame shades', price: 1800, owned: () => G.flags.l5shades }, () => { G.flags.l5shades = true; S.specs = true; }),
  ]);
}
function optProvider(pp, near, onFoot) {
  const o = [], P = G.player, v = P.vehicle;
  if (v) {
    if (Math.abs(v.speed) < 2) {
      const pm = nearestPump(pp.x, pp.z, 22);
      if (pm) {
        vInit(v); const ev = isEV(v);
        if (v.fuel < 0.97) o.push([`${ev ? 'Charge karo' : 'Full tank'} (${pm.f[0] || 'Petrol Pump'})`, () => refuel(v, { brand: pm.f[0] }, 'full')]);
        if (v.dirt > 0.15) o.push(['Car wash ₹150', () => wash(v)]);
      }
      const g = nearestGarage(pp.x, pp.z, 18); if (g && (v.wear > 0.15 || v.hp < v.maxHp)) o.push([`Service karao — ${g.name || 'Garage'}`, () => service(v, g)]);
    }
  } else {
    const pm = nearestPump(pp.x, pp.z, 20); const car = G.lastCar;
    if (pm && car && !car.dead && Math.hypot(car.pos.x - pp.x, car.pos.z - pp.z) < 12) {
      vInit(car); o.push(['Petrol bharwao — QR scan / cash', async () => { const a = await askAmount(pm.f[0] || 'Petrol Pump', [['₹200', 200], ['₹500', 500], ['₹1000', 1000], ['Full', -1]]); if (a) refuel(car, { brand: pm.f[0] }, a < 0 ? 'full' : a); }]);
      if (car.dirt > 0.15) o.push(['Car wash ₹150', () => wash(car)]);
    }
    if (near(BARBER.x, BARBER.z, 6)) o.push(['Shahi Hair Salon — Haircut / Shave', () => barber()]);
  }
  return o;
}

// ------------------------------------------------------------------ Scan & Pay from phone (aim at a standee in the world)
export async function scanAndPay() {
  G.ui.closeOverlay?.('phone');
  const P = G.player, pp = P.vehicle ? P.vehicle.pos : P.pos; let best = null, bd = 7;
  for (const s of standees.values()) { const d = Math.hypot(s.x - pp.x, s.z - pp.z); if (d < bd) { bd = d; best = s; } }
  if (!best) {
    // still show the scanner, nothing found
    document.body.classList.add('l5cam');
    const d = panel(`<div class="sc-top">Koi QR nahi mila — petrol pump ya khaane ke stall ke SonapurPay board ke paas jao</div><div class="vf"><i></i></div><div class="sc-bot"><button class="ghost">Band karo</button></div>`, 'scan');
    await new Promise(r => { d.querySelector('button').onclick = r; setTimeout(r, 3500); }); d.remove(); document.body.classList.remove('l5cam'); return;
  }
  if (best.kind === 'f') {
    const car = P.vehicle || G.lastCar; if (!car) { G.ui.toast('Pehle gaadi pump par lao', 'warn'); return; }
    const a = await askAmount(best.brand, [['₹200', 200], ['₹500', 500], ['₹1000', 1000], ['Full', -1]]); if (!a) return;
    vInit(car); const tank = 40; const amt = a < 0 ? Math.max(10, Math.round((1 - car.fuel) * tank * 96.7)) : a;
    busy = true; G.paused = true; const ok = await upiFlow(amt, best.brand, { world: true }); G.paused = false; busy = false;
    if (ok) { car.fuel = Math.min(1, car.fuel + amt / 96.7 / tank); G.ui.toast(`Petrol bhar gaya · tank ${Math.round(car.fuel * 100)}%`, 'ok'); }
  } else {
    const a = await askAmount(best.name, [['Chaat ₹60', 60], ['Thali ₹120', 120], ['Chai ₹20', 20]]); if (!a) return;
    busy = true; G.paused = true; const ok = await upiFlow(a, best.name, { world: true }); G.paused = false; busy = false;
    if (ok) { G.hunger = Math.min(100, G.hunger + (a >= 60 ? 45 : 10)); Body.eat(a >= 60 ? 'street' : 'healthy'); G.ui.toast(`${best.name}: Mast khaana!`, 'ok'); }
  }
}

// ------------------------------------------------------------------ Camera app (photo mode)
let cam = null;
export function openCamera() {
  G.ui.closeOverlay?.('phone'); layer(); document.body.classList.add('l5cam');
  const d = panel(`<div class="grid"></div><div class="flash"></div><div class="sc-top">Camera · ${cam?.selfie ? 'Selfie' : 'Photo'}</div><div class="bar"><button data-c="selfie">Selfie</button><button class="shut" aria-label="Photo lo"></button><button data-c="zoom">Zoom</button><button data-c="gal">Gallery</button><button data-c="x">Band</button></div>`, 'cam');
  cam = { d, selfie: false, zoom: 0, orbit: 0 };
  const top = d.querySelector('.sc-top');
  d.querySelector('[data-c=selfie]').onclick = () => { cam.selfie = !cam.selfie; top.textContent = 'Camera · ' + (cam.selfie ? 'Selfie' : 'Photo'); if (!cam.selfie) G.cineCam = null; };
  d.querySelector('[data-c=zoom]').onclick = () => { cam.zoom = (cam.zoom + 1) % 3; };
  d.querySelector('[data-c=gal]').onclick = () => gallery();
  d.querySelector('[data-c=x]').onclick = () => closeCamera();
  d.querySelector('.shut').onclick = () => shoot();
  cam.key = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); shoot(); } else if (e.key === 'Escape') closeCamera(); };
  window.addEventListener('keydown', cam.key);
}
function closeCamera() { if (!cam) return; window.removeEventListener('keydown', cam.key); cam.d.remove(); cam = null; G.cineCam = null; document.body.classList.remove('l5cam'); const c = G.camera; if (c && c.fov !== (G.baseFov || 60)) { c.fov = G.baseFov || 60; c.updateProjectionMatrix(); } }
function camUpdate(dt) {
  if (!cam) return; const P = G.player, o = P.vehicle ? P.vehicle.pos : P.pos; const c = G.camera;
  const fov = [60, 40, 25][cam.zoom]; if (c && Math.abs(c.fov - fov) > 0.1) { G.baseFov = G.baseFov || c.fov; c.fov += (fov - c.fov) * Math.min(1, dt * 6); c.updateProjectionMatrix(); }
  if (cam.selfie) {
    const hd = P.vehicle ? P.vehicle.heading : (P.heading || 0); cam.orbit += dt * 0.0;
    const a = hd + 0.35, r = P.vehicle ? 5 : 1.15, y = o.y + (P.vehicle ? 2 : 1.62);
    G.cineCam = { pos: [o.x + Math.sin(a) * r, y + 0.05, o.z + Math.cos(a) * r], look: [o.x, y - 0.03, o.z], k: 10, fov };
  }
}
function shoot() {
  const S = L5(); const fl = cam.d.querySelector('.flash'); cam.d.style.visibility = 'hidden';
  let url = '';
  try { renderFrame(); const cv = G.renderer?.domElement || document.querySelector('canvas'); const t = document.createElement('canvas'); const w = 960, h = Math.round(w * cv.height / cv.width); t.width = w; t.height = h; const x = t.getContext('2d'); x.drawImage(cv, 0, 0, w, h);
    x.fillStyle = '#ffffffcc'; x.font = 'bold 18px sans-serif'; x.fillText(`Sonapur · Din ${G.day} · ${String(Math.floor(G.clock / 60) % 24).padStart(2, '0')}:${String(Math.floor(G.clock % 60)).padStart(2, '0')}`, 16, h - 18);
    url = t.toDataURL('image/jpeg', 0.85); } catch (e) { console.warn(e); }
  cam.d.style.visibility = ''; SFX.shutter(); fl.style.transition = 'none'; fl.style.opacity = 0.9; requestAnimationFrame(() => { fl.style.transition = 'opacity .4s'; fl.style.opacity = 0; });
  if (url) { PHOTOS.unshift({ url, d: G.day }); if (PHOTOS.length > 16) PHOTOS.length = 16; S.shots++; G.ui.toast('Photo Gallery mein save ho gayi', 'ok'); if (S.shots === 1) G.respect = (G.respect || 0) + 1; }
}
const PHOTOS = [];
function gallery() {
  const d = panel(`${PHOTOS.length ? PHOTOS.map((p, i) => `<div><img src="${p.url}" alt="Photo ${i + 1}"><a download="dilli-photo-${i + 1}.jpg" href="${p.url}">Download</a></div>`).join('') : '<p>Abhi koi photo nahi. Shutter dabao.</p>'}<div><button class="ghost">Wapas</button></div>`, 'gal');
  d.querySelector('.ghost').onclick = () => d.remove();
}

// ------------------------------------------------------------------ phone apps (injected icons)
function injectApps() {
  const grid = document.querySelector('#phone-home .ph-grid'); if (!grid || grid.querySelector('[data-l5]')) return;
  const ic = (id, label, bg, svg) => { const b = document.createElement('button'); b.className = 'app-ic'; b.dataset.l5 = id; b.innerHTML = `<span style="background:${bg}"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${svg}</svg></span><small>${label}</small>`; grid.prepend(b); b.addEventListener('click', () => { G.audio?.ui?.(); openL5App(id); }); };
  ic('life', 'Meri Life', '#ff6b35', '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>');
  ic('cam', 'Camera', '#3a3a3c', '<path d="M4 8h3l2-2h6l2 2h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/>');
  ic('pay', 'SonapurPay', 'linear-gradient(135deg,#5f259f,#2d7ff9)', '<path d="M5 7h14v10H5zM5 11h14M8 15h3"/>');
}
function appShell(title, html) {
  $('phone-home').classList.add('hidden'); $('phone-app').classList.remove('hidden'); $('ph-apptitle').textContent = title; G.ui.tab = 'l5';
  const b = $('phone-body'); b.innerHTML = html; return b;
}
export function openL5App(id) {
  const S = L5();
  if (id === 'cam') { openCamera(); return; }
  if (id === 'pay') {
    const b = appShell('SonapurPay UPI', `<small>Bank of Sonapur · UPI ID arjun@dillipay</small><div class="l5bal">${fmt(bank())}</div>
      <div class="l5btns"><button class="mini-btn" data-a="scan">QR Scan & Pay</button><button class="mini-btn" data-a="add">Cash → Bank ₹5,000</button><button class="mini-btn" data-a="wd">Bank → Cash ₹5,000</button><button class="mini-btn" data-a="pin">${S.pin ? 'PIN badlo' : 'PIN set karo'}</button></div>
      <b>Transactions</b><div class="l5list">${S.tx.length ? S.tx.slice(0, 20).map(t => `<div><span>${t.w}<br><small>${t.m} · Din ${t.d} ${String(Math.floor(t.t / 60) % 24).padStart(2, '0')}:${String(t.t % 60).padStart(2, '0')}</small></span><b style="color:${t.a < 0 ? '#ff8a8a' : '#6fe39b'}">${t.a < 0 ? '−' : '+'}${fmt(Math.abs(t.a))}</b></div>`).join('') : '<div>Abhi koi transaction nahi</div>'}</div>`);
    b.querySelector('[data-a=scan]').onclick = () => scanAndPay();
    b.querySelector('[data-a=add]').onclick = () => { if (G.money < 5000) { G.ui.toast('Jeb mein ₹5,000 nahi', 'warn'); return; } G.game.spend(5000); addBank(5000); log(5000, 'Cash deposit', 'Bank'); SFX.ting(); openL5App('pay'); };
    b.querySelector('[data-a=wd]').onclick = () => { if (bank() < 5000) { G.ui.toast('Bank mein ₹5,000 nahi', 'warn'); return; } addBank(-5000); G.game.addMoney(5000, true); log(-5000, 'ATM withdrawal', 'Bank'); openL5App('pay'); };
    b.querySelector('[data-a=pin]').onclick = () => { S.pin = null; G.ui.closeOverlay?.('phone'); pinPad(0, 'PIN setup'); };
    return;
  }
  if (id === 'life') {
    const v = G.player.vehicle || G.lastCar; if (v) vInit(v);
    const pc = (x) => Math.round(x * 100) + '%';
    const c = S.college; const k = S.kase;
    appShell('Meri Life', `<div class="l5list">
      <div><span>Body</span><b>${Body.status()}</b></div><div><span>Fat / Muscle</span><b>${pc(S.fat)} / ${pc(S.muscle)}</b></div>
      <div><span>Stamina skill / Strength</span><b>${Math.round(G.skills.stamina)} / ${Math.round(G.skills.strength)}</b></div>
      <div><span>Baal / Daadhi</span><b>${pc(S.hair)} / ${S.beardOn ? pc(S.beard) : 'Clean shave'}</b></div>
      <div><span>Gym membership</span><b>${G.eco?.gym ? 'Active' : 'Nahi'}</b></div>
      ${v ? `<div><span>Gaadi (${v.spec?.name || v.type})</span><b>${isEV(v) ? 'Battery' : 'Petrol'} ${pc(v.fuel)}</b></div><div><span>Engine / Saafai</span><b>${pc(1 - v.wear)} / ${pc(1 - v.dirt)}</b></div>` : ''}
      <div><span>Kul safar</span><b>${S.km.toFixed(1)} km</b></div>
      <div><span>College</span><b>${c ? `${c.name} · attendance ${c.days ? Math.round(c.att / c.days * 100) : 0}%` : 'Admission nahi'}</b></div>
      <div><span>Court case</span><b>${k ? k.status : 'Koi nahi'}</b></div>
      <div><span>FIR darj</span><b>${S.fir.length}</b></div>
      <div><span>Photos</span><b>${S.shots}</b></div></div>
      <p><small>Tip: Street food/fast food se fat badhta hai, daudne aur gym se ghat-ta hai. Baal-daadhi roz badhte hain — Shahi Hair Salon (Model Colony). Petrol pump par SonapurPay QR board scan karke pay karo.</small></p>`);
  }
}

// ------------------------------------------------------------------ 3D entry markers (venue doors)
const MARKS = []; let markMat = null;
export function addMarker(x, z, color = '#ffd166') {
  if (!markMat) markMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false });
  const g = new THREE.Group(); const y = groundAt(x, z, 0);
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 24, 1, true), m); cyl.position.y = 0.8; g.add(cyl);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.0, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.45, 4), new THREE.MeshBasicMaterial({ color })); cone.rotation.x = Math.PI; cone.position.y = 2.3; g.add(cone);
  g.position.set(x, y, z); g.visible = false; G.scene.add(g); MARKS.push({ g, cone, x, z }); return g;
}
function updateMarkers(dt) {
  const P = G.player, o = P.vehicle ? P.vehicle.pos : P.pos;
  for (const m of MARKS) { const d = Math.abs(m.x - o.x) + Math.abs(m.z - o.z); m.g.visible = d < 160; if (m.g.visible) { m.cone.rotation.y += dt * 2; m.cone.position.y = 2.3 + Math.sin(G.time * 3) * 0.12; m.g.position.y = groundAt(m.x, m.z, o.y); } }
}

// ------------------------------------------------------------------ module
export const LifeSim = {
  init() {
    L5(); patchVehicle(); G.pay = pay; G.l5Body = Body; G.l5 = G.l5;
    (G.extraOpts ||= []).push(optProvider);
    VENUE.barber = BARBER; addMarker(BARBER.x, BARBER.z, BARBER.c);
    injectApps();
    // food at stalls now goes through pay() and makes you fatter
    const life = G.life; if (life && !life._l5eat) {
      life._l5eat = true; const oe = life.eat.bind(life);
      life.eat = async (f) => { if (!f.free) { const ok = await pay(60, f.name || 'Khaana'); if (!ok) return; } oe({ ...f, free: true }); Body.eat(f.free ? 'dinner' : (/burger|pizza|kfc|mcd|domino|fried|biryani/i.test(f.name || '') ? 'fast' : 'street')); };
      if (life.dinner && !life._l5din) { life._l5din = true; const od = life.dinner.bind(life); life.dinner = async (...a) => { const r = await od(...a); Body.eat('dinner'); return r; }; }
    }
    if (G.eco && !G.flags.l5bank) { G.flags.l5bank = true; G.eco.bank = (G.eco.bank || 0) + 25000; }
  },
  update(dt) {
    if (!G.player) return; injectApps();
    const S = L5(), P = G.player; dayTick();
    if (!P.vehicle && P.sprinting && !G.paused) { S.fat = clamp(S.fat - dt * 0.00022, 0, 1); }
    else if (!P.vehicle && (P.anim?.speed || 0) > 2.5) S.fat = clamp(S.fat - dt * 0.00006, 0, 1);
    if (S.fat > 0.6) G.hunger = Math.max(0, G.hunger - dt * 0.002);
    applyBody(dt);
    const v = P.vehicle; if (v && v.driver === 'player') updateCar(dt, v); updateHud(dt, v && v.driver === 'player' ? v : null);
    updateStandees(dt); updateMarkers(dt); camUpdate(dt);
  },
};
