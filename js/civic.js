// Civic life v5: Police FIR, court bail hearings (vakeel / fine / bribe / self), DU college (admission,
// attendance, canteen, fest), hangouts with family & friends (phone app), and VIP convoys on the roads.
import { G } from './state.js';
import { VENUE, GANGS } from './venues.js';
import { Actor } from './actors.js';
import { Vehicle } from './vehicle.js';
import { RoadDriver, laneSpawnNear } from './traffic.js';
import { PlayerCtl } from './player.js';
import { POI, FOOD, walkPt } from './city.js';
import { L5, Body } from './lifesim.js';
import { COURTS } from './interiors.js';

const fmt = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
const H = (h) => h * 60;
const weekday = () => G.day % 7 !== 0;
// open a shop-style menu and await one choice (null if the menu was closed)
function choose(title, items) {
  return new Promise((resolve) => {
    let done = false; const fin = (v) => { if (done) return; done = true; clearInterval(iv); resolve(v); };
    G.ui.openShop(title, items.map((it, i) => ({ ...it, buy: () => { G.ui.closeOverlay('shop'); fin(i); } })));
    const iv = setInterval(() => { if (G.ui.overlay !== 'shop' && !document.querySelector('#l5 .sheet, #l5 .scan')) fin(null); }, 250);
  });
}
function nearestCourt(x, z) { let b = COURTS[0], bd = 1e9; for (const c of COURTS) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; b = c; } } return b || { x: -1180, z: -6060, name: 'Tis Hazari District Court' }; }

const C = {
  init() {
    G.civic = this;
    VENUE.court = { x: -1180, z: -6060, name: 'Tis Hazari District Court', c: '#e8c66a', icon: '⚖' };
    VENUE.court2 = { x: -350, z: 10180, name: 'Saket District Court', c: '#e8c66a', icon: '⚖' };
    VENUE.du = { x: POI.college.x + 8, z: POI.college.z + 4, name: 'DU North Campus (college)', c: '#ffb02e', icon: 'U' };
    // arrest → court hearing instead of straight to Tihar
    const game = G.game; if (game && !game._l5jail) {
      game._l5jail = true; const oj = game.jail.bind(game);
      game.jail = async (surr) => {
        if (G.missions?.active || G.flags.storyLock) return oj(surr);
        try { const r = await this.trial(Math.max(1, G.wanted || 1), surr); if (r !== 'jail') return; } catch (e) { console.error(e); }
        if (G.interiors?.cur) await G.interiors.exit(true);
        return oj(surr);
      };
    }
    this.injectApp();
  },
  injectApp() {
    const grid = document.querySelector('#phone-home .ph-grid'); if (!grid || grid.querySelector('[data-l5=hang]')) return;
    const b = document.createElement('button'); b.className = 'app-ic'; b.dataset.l5 = 'hang';
    b.innerHTML = '<span style="background:#ff9f0a"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><circle cx="16" cy="9" r="2.5"/><path d="M2 20a6 6 0 0 1 12 0M13 20a5 5 0 0 1 9 0"/></svg></span><small>Hangout</small>';
    grid.prepend(b); b.addEventListener('click', () => { G.audio?.ui?.(); this.hangApp(); });
  },
  // ---------------------------------------------------------------- FIR
  firDesk() {
    const S = L5();
    const items = Object.entries(GANGS).map(([id, g]) => ({ name: `FIR: ${g.name} ke khilaf`, desc: `${g.boss} · extortion / dhamki · police chhapa maaregi`, price: 0, can: () => !S.fir.some(f => f.g === id && G.day - f.d < 5) }));
    items.push({ name: 'Challan / jurmana bharo (wanted saaf)', desc: G.wanted ? `${G.wanted}★ — ${fmt(2500 * G.wanted)}` : 'Abhi koi wanted nahi', price: 2500 * Math.max(1, G.wanted), can: () => G.wanted > 0 });
    items.push({ name: 'Gaadi chori ki report (insurance)', desc: 'Aapki gaadi gaayab/jali? ₹8,000 claim', price: 0, can: () => G.lastCar && G.lastCar.dead && !G.flags.l5ins });
    const ids = Object.keys(GANGS);
    G.ui.openShop('Delhi Police — Duty Officer', items.map((it, i) => ({ ...it, buy: () => {
      if (i < ids.length) { const g = GANGS[ids[i]]; S.fir.push({ g: ids[i], d: G.day, raid: false }); G.ui.toast(`FIR No. ${100 + S.fir.length}/${G.day} darj — ${g.name}. Kal tak chhapa padega.`, 'ok'); G.respect = Math.min(100, (G.respect || 0) + 1); }
      else if (i === ids.length) { G.police.clear?.(); G.wanted = 0; G.ui.toast('Challan bhar diya — record saaf', 'ok'); }
      else { G.flags.l5ins = true; G.game.addMoney(8000, true); G.ui.toast('Insurance claim pass — ₹8,000', 'money'); }
    } })));
  },
  raids() {
    const S = L5();
    for (const f of S.fir) if (!f.raid && G.day > f.d) {
      f.raid = true; const g = GANGS[f.g]; if (!g) continue;
      const E = G.eco; if (E) { E.gangRel = E.gangRel || {}; E.gangRel[f.g] = (E.gangRel[f.g] || 0) - 20; }
      G.ui.toast(`Breaking: Delhi Police ne ${g.name} ke adde par chhapa maara — ${Math.random() < 0.5 ? g.boss + ' giraftaar' : '6 goonde pakde'}`, 'call');
      G.ui.msg?.('vikram', `Teri FIR par ${g.name} pe raid ho gayi. Ab woh tujhe dhoondhenge — sambhal ke.`);
    }
  },
  // ---------------------------------------------------------------- court
  async trial(stars, surr) {
    const P = G.player; const court = nearestCourt(P.pos.x, P.pos.z);
    await G.game.fadeTo(async () => {
      if (P.vehicle) PlayerCtl.exit();
      P.dead = false; P.anim.dead = false; P.anim.kneel = false; P.anim.handsUp = false; P.hp = P.maxHp; P.armor = 0;
      P.removed = false; if (!G.actors.includes(P)) G.actors.push(P); P.mesh.visible = true; P.setWeapon?.('fists');
      G.police.clear?.(); G.wanted = 0; G.surrendering = false; G.ui.cine(false); document.body.classList.remove('busted');
      for (const a of [...G.actors]) if (a.kind === 'cop') a.remove();
      for (const k of Object.keys(G.ammo)) G.ammo[k] = Math.floor(G.ammo[k] / 2);
      G.clock += 120; G.interiors?.place('court', court.x, court.z);
    }, `${court.name} — Hearing: State vs Arjun Rathore`);
    G.mode = 'play';
    const fine = 2500 * stars, bribe = 8000 * stars, rep = (G.respect || 0) / 200, pen = stars * 0.06;
    const opts = [
      { name: 'Sarkari vakeel (free)', desc: `Bail chance ~${Math.round(Math.max(0.1, 0.38 - pen + rep) * 100)}%`, price: 0, p: Math.max(0.1, 0.38 - pen + rep) },
      { name: 'Adv. R.K. Sharma (fees)', desc: `Bail chance ~${Math.round(Math.min(0.95, 0.68 - pen + rep) * 100)}%`, price: 5000, p: Math.min(0.95, 0.68 - pen + rep) },
      { name: 'Senior Advocate Khanna (top)', desc: `Bail chance ~${Math.round(Math.min(0.97, 0.92 - pen / 2 + rep) * 100)}%`, price: 40000, p: Math.min(0.97, 0.92 - pen / 2 + rep) },
      { name: 'Jurmana bharo — pakki bail', desc: 'Record mein entry · izzat −1', price: fine, p: 1, fine: true },
      { name: 'Peshkar ko rishwat (risky)', desc: '50/50 · pakde gaye toh double saza', price: bribe, p: 0.5, bribe: true },
      { name: 'Khud case lado', desc: `Free · chance ~${Math.round(Math.max(0.08, 0.22 - pen + rep) * 100)}% · jeete toh izzat +5`, price: 0, p: Math.max(0.08, 0.22 - pen + rep), self: true },
    ];
    G.ui.toast(`Judge: "${stars}★ ka maamla hai. Apni baat rakhiye."`, 'call');
    const i = await choose(`Bail Hearing — ${court.name}`, opts);
    if (i == null) { G.ui.toast('Aapne kuch nahi kaha — judicial custody', 'warn'); return 'jail'; }
    const o = opts[i]; const win = Math.random() < o.p; const S = L5();
    if (win) {
      if (o.fine) { G.respect = Math.max(0, (G.respect || 0) - 1); S.kase = { status: `Jurmana bhara (Din ${G.day})`, court: court.name }; G.ui.toast(`Judge: "${fmt(fine)} jurmana. Agli baar seedha Tihar."`, 'ok'); }
      else if (o.bribe) { S.kase = { status: 'Case "gum" ho gaya', court: court.name }; G.ui.toast('Peshkar: "File gum ho gayi… aap jaa sakte hain."', 'ok'); }
      else { S.kase = { status: `Bail par — agli tareekh Din ${G.day + 3}`, next: G.day + 3, court: court.name, lawyer: o.p }; if (o.self) G.respect = Math.min(100, (G.respect || 0) + 5); G.ui.toast(`BAIL MANZOOR! Agli tareekh Din ${G.day + 3} — ${court.name} aana zaroori.`, 'ok'); }
      G.audio?.coin?.(); return 'free';
    }
    if (o.bribe) { G.ui.toast('Rishwat pakdi gayi! Contempt of court — double saza', 'warn'); G.clock += 12 * 60; }
    else G.ui.toast('Bail khaarij — Tihar bheja ja raha hai', 'warn');
    S.kase = { status: 'Saza kaati (Tihar)', court: court.name };
    return 'jail';
  },
  async courtDesk() {
    const S = L5(); const k = S.kase;
    if (!k || !k.next) { G.ui.toast(k ? `Case status: ${k.status}` : 'Judge: "Aapke naam koi case nahi. Jai Hind."', 'call'); return; }
    if (G.day < k.next) { G.ui.toast(`Tareekh abhi nahi aayi — Din ${k.next} ko aana`, 'call'); return; }
    await G.game.fadeTo(async () => { G.clock += 90; }, 'Final hearing — gawah, saboot, behes…');
    if (Math.random() < Math.min(0.95, (k.lawyer || 0.4) + 0.1)) { S.kase = { status: `Baa-izzat bari (Din ${G.day})` }; G.respect = Math.min(100, (G.respect || 0) + 3); G.ui.toast('Faisla: BARI! Saare aarop khaarij.', 'ok'); }
    else { const f = 10000; S.kase = { status: `Doshi — ${fmt(f)} jurmana (Din ${G.day})` }; const ok = await G.pay(f, 'District Court Fine'); if (!ok) { G.ui.toast('Jurmana nahi bhara — warrant!', 'warn'); G.police.setWanted?.(2); } }
  },
  lawyerTalk() { const k = L5().kase; G.ui.toast(k ? `Vakeel: "Status — ${k.status}${k.next ? '. Tareekh par time se aana!' : ''}"` : 'Vakeel: "Koi case ho toh card rakh lo — Adv. Sharma, Tis Hazari."', 'call'); },
  checkWarrant() { const k = L5().kase; if (k?.next && G.day > k.next + 2 && !k.warrant) { k.warrant = true; k.status = 'NBW — gair-zamaanti warrant'; G.ui.toast('Court ki tareekh chhoot gayi — warrant jaari! Police dhoondh rahi hai', 'warn'); G.police.setWanted?.(2); } },
  // ---------------------------------------------------------------- college
  college() { const S = L5(); return S.college; },
  async noticeBoard() {
    const S = L5();
    const items = [
      { name: 'Admission — B.A. Programme (1 saal)', desc: S.college ? 'Aap pehle se student ho' : 'Fees · ID card · canteen discount', price: 15000, can: () => !S.college },
      { name: 'Campus Street Race (Ring Road)', desc: 'Doston ke saath race — Pragati Maidan start par jao', price: 0 },
      { name: 'Chhatra Sangh chunav — campaign karo', desc: S.college ? 'Izzat +, Rajneeti me votes +' : 'Sirf students', price: 2000, can: () => !!S.college && S.college.campaign !== G.day },
      { name: 'College Fest ticket (raat ko concert)', desc: 'Dost/date ke saath · bond +', price: 500 },
    ];
    const i = await choose('DU North Campus — Notice Board', items);
    if (i === 0) { S.college = { name: 'DU North Campus', att: 0, days: 0, since: G.day, last: 0 }; G.ui.toast('Admission ho gaya! Class: Somvaar–Shanivaar 9am–3pm', 'ok'); }
    if (i === 1) { G.waypoint = { x: VENUE.race.x, z: VENUE.race.z }; G.ui.toast('Kabir & college gang: "Pragati Maidan aaja, race lagate hain!" (GPS set)', 'call'); if (G.interiors?.cur) G.interiors.exit(); }
    if (i === 2) { S.college.campaign = G.day; G.respect = Math.min(100, (G.respect || 0) + 2); if (G.eco) G.eco.votes = (G.eco.votes || 0) + 150; G.ui.toast('Campus campaign — "Arjun Bhaiya Zindabad!" Votes +150', 'ok'); }
    if (i === 3) { await G.game.fadeTo(async () => { G.clock = Math.max(G.clock, H(21)) + 120; for (const k of ['riya', 'kabir', 'meera']) if (G.bonds[k] != null) G.bonds[k] = Math.min(100, G.bonds[k] + 3); }, 'College fest — DJ, dhol aur bhangra!'); }
  },
  async attend() {
    const S = L5(); const c = S.college; if (!c) { G.ui.toast('Pehle notice board se admission lo', 'warn'); return; }
    const h = G.clock / 60; if (!weekday() || h < 9 || h > 15) { G.ui.toast('Abhi class nahi hai (Mon–Sat 9am–3pm)', 'warn'); return; }
    if (c.last === G.day) { G.ui.toast('Aaj ki attendance lag chuki', 'ok'); return; }
    await G.game.fadeTo(async () => { c.att++; c.last = G.day; G.clock += 150; G.respect = Math.min(100, (G.respect || 0) + 0.5); }, 'Lecture: "Indian Polity & Economics" — Present sir!');
    const pct = c.days ? Math.round(c.att / Math.max(1, c.days) * 100) : 100; G.ui.toast(`Attendance ${pct}% ${pct < 75 ? '— 75% se kam, exam mein bethne nahi denge!' : ''}`, pct < 75 ? 'warn' : 'ok');
  },
  async canteen() { const ok = await G.pay(40, 'DU Canteen'); if (!ok) return; G.hunger = Math.min(100, G.hunger + 25); Body.eat('street'); G.ui.toast('Chai-samosa + gossip — "Bhai kal fest hai!"', 'ok'); },
  // ---------------------------------------------------------------- hangouts
  hangApp() {
    const people = [['maa', 'Maa'], ['riya', 'Riya (behen)'], ['kabir', 'Kabir (dost)'], ['meera', 'Meera'], ['rohit', 'Rohit (college dost)'], ['simran', 'Simran (college dost)']];
    if (G.eco?.partner) people.push([G.eco.partner, 'Partner']);
    $('phone-home').classList.add('hidden'); $('phone-app').classList.remove('hidden'); $('ph-apptitle').textContent = 'Hangout — kisko bulaun?'; G.ui.tab = 'l5';
    const b = $('phone-body');
    b.innerHTML = `<div class="l5list">${people.map(([id, n]) => `<div><span>${n}<br><small>Bond ${Math.round(G.bonds[id] ?? 50)}</small></span><span><button class="mini-btn" data-h="${id}" data-a="dinner">Dinner</button> <button class="mini-btn" data-h="${id}" data-a="drive">Drive</button> <button class="mini-btn" data-h="${id}" data-a="mall">Mall</button></span></div>`).join('')}</div><p><small>Dost aapke paas aayega — saath chalo/gaadi mein bithao aur GPS wali jagah par pahuncho.</small></p>`;
    b.querySelectorAll('[data-h]').forEach(x => x.onclick = () => { G.ui.closeOverlay('phone'); this.hangout(x.dataset.h, x.dataset.a); });
  },
  hangout(who, act) {
    if (this.hang) { G.ui.toast('Pehle wala hangout khatam karo', 'warn'); return; }
    const h = G.clock / 60; if (who === 'maa' && act === 'drive' && (h < 7 || h > 22)) { G.ui.toast('Maa: "Itni raat ko? Kal chalenge beta."', 'call'); return; }
    const looks = { rohit: { g: 'm', skin: '#c99670', hair: 'Hair_SimpleParted', hc: '#120d0b', beard: false, top: 'tee', tc: '#e63946', pants: '#2a3550', shoes: '#fff' }, simran: { g: 'f', skin: '#e3b890', hair: 'Hair_Long', hc: '#1c130e', top: 'kurta', tc: '#f4a261', pants: '#efe9dc', shoes: '#eee' } };
    const P = G.player; const look = looks[who] || who; const ang = (P.heading || 0) + Math.PI;
    const a = new Actor('friend', look, P.pos.x + Math.sin(ang) * 7, P.pos.z + Math.cos(ang) * 7, { hp: 200, name: who }); a.friendly = true;
    let dest;
    if (act === 'mall') dest = { x: VENUE.mall.x, z: VENUE.mall.z, r: 30, name: 'Select Citywalk' };
    else if (act === 'dinner') { let best = null, bd = 1e9; for (const f of FOOD) { const d = Math.hypot(f.x - P.pos.x, f.z - P.pos.z); if (d > 250 && d < bd) { bd = d; best = f; } } dest = best ? { x: best.x, z: best.z, r: 25, name: best.name } : { x: POI.home.x, z: POI.home.z, r: 25, name: 'Ghar' }; }
    else dest = { drive: 2.5, km0: L5().km, name: 'Long drive' };
    this.hang = { who, act, a, dest, t: 0 };
    if (dest.x != null) G.waypoint = { x: dest.x, z: dest.z };
    const nm = { maa: 'Maa', riya: 'Riya', kabir: 'Kabir', meera: 'Meera', rohit: 'Rohit', simran: 'Simran' }[who] || who;
    G.ui.toast(`${nm}: "${act === 'drive' ? 'Chal lambi drive pe chalte hain! (2.5 km gaadi chalao)' : `Haan chalo — ${dest.name}!`}"`, 'call');
  },
  async hangUpdate(dt) {
    const H2 = this.hang; if (!H2) return; H2.t += dt; const P = G.player; const a = H2.a;
    if (a.dead || H2.t > 900) { G.ui.toast('Hangout cancel ho gaya', 'warn'); a.remove?.(); this.hang = null; return; }
    let arrived = false;
    if (H2.dest.drive) arrived = P.vehicle && a.vehicle && (L5().km - H2.dest.km0) > H2.dest.drive;
    else arrived = Math.hypot(P.pos.x - H2.dest.x, P.pos.z - H2.dest.z) < H2.dest.r && Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) < 12;
    if (!arrived || H2.busy) return; H2.busy = true;
    const bill = H2.act === 'dinner' ? 900 : H2.act === 'mall' ? 2500 : 0;
    if (bill) { const ok = await G.pay(bill, H2.act === 'dinner' ? H2.dest.name : 'Select Citywalk shopping'); if (!ok) { H2.busy = false; H2.dest.r = 0; G.ui.toast('Bill nahi bhara… dost naraz', 'warn'); a.remove?.(); this.hang = null; return; } }
    await G.game.fadeTo(async () => {
      G.clock += H2.act === 'drive' ? 40 : 100; const k = H2.who; G.bonds[k] = Math.min(100, (G.bonds[k] ?? 50) + (H2.act === 'mall' ? 8 : 6));
      if (H2.act === 'dinner') { G.hunger = 100; Body.eat('dinner'); }
      if (G.eco?.love && G.eco.love[k] != null) G.eco.love[k] = Math.min(100, G.eco.love[k] + 8);
    }, { dinner: 'Mast dinner — baatein, hasi-mazaak', mall: 'Shopping bags full — achha time beeta', drive: 'Lambi drive, purane gaane aur Dilli ki hawa' }[H2.act]);
    G.ui.toast(`Bond +${H2.act === 'mall' ? 8 : 6}`, 'ok'); G.waypoint = null; a.remove?.(); this.hang = null;
  },
  // ---------------------------------------------------------------- VIP convoy
  vipT: 120,
  vip(dt) {
    this.vipT -= dt; if (this.vipT > 0) return; this.vipT = 240 + Math.random() * 180;
    if (G.missions?.active || G.interiors?.cur) return;
    const P = G.player; const s = laneSpawnNear(P.pos.x, P.pos.z, 140, 260); if (!s || s.cls > 3) return;
    const fx = Math.sin(s.heading), fz = Math.cos(s.heading); const out = [];
    ['vip_scorpio', 'vip_fortuner', 'vip_scorpio'].forEach((t, k) => {
      try { const v = new Vehicle(t, s.x - fx * k * 11, s.z - fz * k * 11, s.heading, '#0c0c0e'); v.driver = 'ai'; v.vip = true; v.noEnter = k === 1; v.speed = 9; v.ai = new RoadDriver(v, { seg: s.s, lane: s.lane }); v.ai.dir = s.dir; out.push(v); } catch (e) { }
    });
    if (out.length) G.ui.toast('VIP convoy aa raha hai — laal-batti, hooter… raasta do!', 'call');
  },
  dayT: -1,
  update(dt) {
    if (this.dayT !== G.day) {
      const prev = this.dayT; this.dayT = G.day; if (prev >= 0) { this.raids(); this.checkWarrant(); const c = L5().college; if (c && weekday()) c.days++; }
    }
    this.hangUpdate(dt); this.vip(dt); this.injectApp();
  },
};
const $ = (id) => document.getElementById(id);
export const Civic = C;
