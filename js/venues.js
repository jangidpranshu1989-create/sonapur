// Free-roam life sim: venues, jobs, property, businesses, bodyguards, dating,
// gangs/turf (mafia path), politics, races. Data-driven menus via G.ui.openShop.
import { G } from './state.js';
import { Actor, WEAPONS } from './actors.js';
import { Vehicle, SPECS } from './vehicle.js';
import { POI, walkPt, gpsRoute } from './city.js';
import { Input } from './input.js';
import { fmt } from './ui.js';
import { angDiff, clamp } from './toon.js';
import { PlayerCtl } from './player.js';

const H = (h) => h * 60;
const MONTH = 7; // 1 game "mahina" = 7 game days (kept short for play sessions)
const WEEKDAY = ['Ravivaar', 'Somvaar', 'Mangalvaar', 'Budhvaar', 'Guruvaar', 'Shukravaar', 'Shanivaar'];
export const dayName = (d = G.day) => WEEKDAY[d % 7];
const workday = (d = G.day) => d % 7 !== 0;

// ---------------------------------------------------------------- places
export const VENUE = {
  showroom: { x: -3560, z: -4250, name: 'Shahi Motors, Karol Bagh', c: '#f0c24b', icon: '₹' },
  mall: { x: -1100, z: 9290, name: 'Select Citywalk Mall, Saket', c: '#ff6fa8', icon: 'M' },
  realty: { x: 640, z: 6900, name: 'Sapna Realty, GK-1', c: '#2ecc71', icon: 'R' },
  rozgaar: { x: 1100, z: -1720, name: 'Rozgaar Kendra, ITO', c: '#5aa0ff', icon: 'J' },
  security: { x: -2300, z: 9950, name: 'Shera Security, Saket', c: '#ffb02e', icon: 'S' },
  techpark: { x: 2150, z: 6850, name: 'Nehru Place IT Tower', c: '#7fd4ff', icon: 'T' },
  bank: { x: -1420, z: -1700, name: 'Bank of Dilli, Parliament Street', c: '#ffd166', icon: 'B' },
  club: { x: -3500, z: 6560, name: 'Club Neon, Hauz Khas Village', c: '#ff3df0', icon: '♥' },
  gym: { x: 1250, z: 5000, name: 'Iron Akhada Gym, Lajpat Nagar', c: '#ff3d3d', icon: 'G' },
  party: { x: -1700, z: -600, name: 'Jan Shakti Party Office, Ashoka Road', c: '#ff9a1a', icon: 'V' },
  haveli: { x: -9930, z: 7520, name: 'Ranawat Haveli, Mahipalpur', c: '#b5651d', icon: 'T' },
  race: { x: 1700, z: -250, name: 'Ring Road Race Start, Pragati Maidan', c: '#ff2e63', icon: 'F' },
  docks: { x: -5200, z: -10520, name: 'Azadpur Mandi Godown', c: '#9b59b6', icon: 'D' },
};
const PROPS = [
  { id: 'flat', name: 'Lajpat Nagar 2BHK Flat', desc: 'Safehouse · yahan so kar game save', price: 120000, at: { x: 1400, z: 4800 }, safe: true },
  { id: 'pent', name: 'Lutyens Kothi, Prithviraj Road', desc: 'Safehouse · Dilli ka sabse posh pata · Izzat +10', price: 650000, at: { x: -1500, z: 1700 }, safe: true, respect: 10 },
  { id: 'hav', name: 'Mahipalpur Haveli', desc: 'Safehouse · shahi rutba · Izzat +8', price: 420000, at: { x: -9850, z: 7600 }, safe: true, respect: 8 },
  { id: 'cafe', name: 'Chai Sutta Cafe, North Campus', desc: 'Business · roz ₹1,500 kamai', price: 80000, at: { x: -1500, z: -8300 }, income: 1500 },
  { id: 'godown', name: 'Azadpur Mandi Godown', desc: 'Business · roz ₹4,500 · Mafia HQ', price: 250000, at: VENUE.docks, income: 4500 },
  { id: 'shop', name: 'Mall Showroom Shop', desc: 'Business · roz ₹9,000 kamai', price: 500000, at: { x: VENUE.mall.x + 30, z: VENUE.mall.z }, income: 9000 },
];
const CARS = [
  { type: 'sedan', name: 'Maruti-style Sedan', price: 45000 },
  { type: 'taxi', name: 'Kaali-Peeli Taxi (permit ke saath)', price: 38000 },
  { type: 'suv', name: 'Thar SUV 4x4', price: 110000 },
  { type: 'sports', name: 'Sonic GT Sports', price: 350000 },
  { type: 'super', name: 'Vayu GT Supercar', price: 1200000 },
];
export const OUTFITS = [
  { id: 'street', name: 'Street Tee + Jeans', price: 800, look: { top: 'tee', tc: '#2b2d42', pants: '#2a3550' } },
  { id: 'formal', name: 'Formal Shirt + Trouser', desc: 'Office naukri ke liye zaroori', price: 2500, look: { top: 'shirt', tc: '#e9eef5', pants: '#22252b' } },
  { id: 'kurta', name: 'Rajasthani Kurta', price: 1800, look: { top: 'kurta', tc: '#f2a541', pants: '#efe9dc' } },
  { id: 'leather', name: 'Leather Jacket', desc: 'Gangster style · Izzat +2', price: 6000, look: { top: 'jacket', tc: '#1a1a1d', inner: '#7a1e22', pants: '#1c1c22' }, respect: 2 },
  { id: 'suit', name: 'Designer Suit', desc: 'CEO / Neta look · dating +', price: 18000, look: { top: 'jacket', tc: '#15161b', inner: '#f4f4f4', pants: '#15161b' }, respect: 4, charm: 10 },
  { id: 'red', name: 'Arjun ki Laal Jacket', price: 0, look: { top: 'jacket', tc: '#5a1a1a', pants: '#1f2430' } },
  { id: 'blazer', name: 'Tailored Blazer Suit (casual)', desc: 'Michael-style · navy blazer + open shirt · Izzat +3', price: 12000, look: { top: 'jacket', tc: '#22304a', inner: '#dfe8f2', pants: '#2a2e36' }, respect: 3, charm: 6 },
  { id: 'polo', name: 'Polo T-shirt + Chinos', desc: 'Weekend look · golf club vibes', price: 3200, look: { top: 'shirt', tc: '#f2f0ea', pants: '#b79f78' }, charm: 3 },
  { id: 'polonavy', name: 'Navy Polo + Khaki Chinos', desc: 'Smart casual', price: 3400, look: { top: 'shirt', tc: '#1d2f55', pants: '#c8b08a' }, charm: 3 },
  { id: 'leatherbrown', name: 'Brown Leather Jacket + Black Tee', desc: 'Biker look · Izzat +2', price: 7500, look: { top: 'jacket', tc: '#4a2a18', inner: '#121214', pants: '#24262c' }, respect: 2 },
  { id: 'linen', name: 'Linen Shirt + White Trouser', desc: 'Dilli summer special', price: 4200, look: { top: 'shirt', tc: '#cfe3ef', pants: '#ecebe4' } },
];
const GUARDS = [
  { id: 'bouncer', name: 'Bouncer (lathi/mukka)', sal: 6000, weapon: 'fists', hp: 220 },
  { id: 'armed', name: 'Armed Guard (pistol)', sal: 12000, weapon: 'pistol', hp: 200 },
  { id: 'commando', name: 'Commando (SMG)', sal: 25000, weapon: 'smg', hp: 260 },
  { id: 'exarmy', name: 'Ex-Army (rifle)', sal: 40000, weapon: 'rifle', hp: 300 },
];
export const JOBS = {
  delivery: { name: 'Delivery Rider — Jaldi Bhojan', at: VENUE.mall, pay: 700, ranks: ['Rider', 'Senior Rider', 'Team Lead'] },
  guard: { name: 'Security Guard — Bank of Dilli', at: VENUE.bank, pay: 900, ranks: ['Guard', 'Head Guard', 'Security Officer'] },
  mechanic: { name: 'Mechanic — Kabir Motors', at: POI.garage, pay: 1100, ranks: ['Helper', 'Mechanic', 'Head Mechanic'] },
  office: { name: 'NovaSoft — Nehru Place IT Tower', at: VENUE.techpark, pay: 1800, need: 'formal', ranks: ['Intern', 'Associate', 'Manager', 'Director', 'VP', 'CEO'], mul: [1, 1.6, 2.6, 4, 6.5, 14] },
};
export const GANGS = {
  kaalasaap: { name: 'Kaala Saap (Okhla)', area: 'okhla', at: [4700, 8700, 1600], tc: '#1b3a1f', boss: 'Naag Bhai' },
  bandar: { name: 'Mandi Boys (Azadpur)', area: 'azadpur', at: [-5200, -10400, 1400], tc: '#6a2c91', boss: 'Machhli' },
  dcomp: { name: 'D-Company (Sainik Farms)', area: 'sainik', at: [-1100, 11800, 1300], tc: '#101012', boss: 'Daggun ke aadmi' },
  thakur: { name: 'Mahipalpur Thakurs', area: 'mahipalpur', at: [-9950, 7600, 1300], tc: '#b5651d', boss: 'Thakur Ranawat' },
  bazaar: { name: 'Chandni Chowk Bhai Log', area: 'chandnichowk', at: [600, -4650, 1100], tc: '#8b1e3f', boss: 'Pappu Kaanta' },
};
const DATES = [
  { id: 'zoya', name: 'Zoya', look: { g: 'f', skin: '#e6b994', hair: 'Hair_Long', hc: '#1a0f0a', top: 'jacket', tc: '#8a1538', inner: '#111', pants: '#1a1a22', shoes: '#111' }, likes: 'cars' },
  { id: 'ananya', name: 'Ananya', look: { g: 'f', skin: '#d8a27c', hair: 'Hair_Buns', hc: '#20140e', top: 'tee', tc: '#f7d1cd', pants: '#2a3550', shoes: '#eee' }, likes: 'respect' },
  { id: 'kavya', name: 'Kavya', look: { g: 'f', skin: '#c58c64', hair: 'Hair_Long', hc: '#0c0a0a', top: 'kurta', tc: '#2a9d8f', pants: '#efe9dc', shoes: '#6b3b1a', bindi: true }, likes: 'money' },
];
const LOVE_LVL = (v) => v >= 95 ? 'Jeevansaathi' : v >= 70 ? 'Relationship' : v >= 40 ? 'Dating' : v >= 15 ? 'Dost' : 'Ajnabi';

// ---------------------------------------------------------------- state
function eco() {
  if (!G.eco) G.eco = {
    props: {}, cars: [], outfits: { red: true }, outfit: 'red', gym: 0, gymDay: 0,
    guards: [], job: null, rank: 0, worked: 0, absent: 0, payDue: 0, lastWorkDay: 0, workedToday: false, lastPay: 1,
    dealer: false, dealerSold: 0, love: {}, partner: null, dateDay: 0,
    party: false, rallies: 0, votes: 0, mla: false, gang: false, crew: 0, turf: {}, gangRel: {}, gangKills: {}, bank: 0,
    raceBest: {}, friends: [],
  };
  return G.eco;
}

// ---------------------------------------------------------------- follow-driver for convoys / bodyguard cars
class FollowDriver {
  constructor(v, lead, gap) { this.v = v; this.lead = lead; this.gap = gap; this.mode = 'follow'; }
  update(dt) {
    const v = this.v, L = this.lead(); if (!L) { v.drive(dt, { throttle: 0, steer: 0, brake: true }); return; }
    const tx = L.pos.x - Math.sin(L.heading) * this.gap, tz = L.pos.z - Math.cos(L.heading) * this.gap;
    const d = Math.hypot(tx - v.pos.x, tz - v.pos.z);
    if (d > 140) { v.pos.set(tx, L.pos.y, tz); v.heading = L.heading; v.speed = L.speed; return; }
    const want = Math.atan2(tx - v.pos.x, tz - v.pos.z), ad = angDiff(v.heading, want);
    const target = clamp(Math.abs(L.speed) + (d - 2) * 0.8, 0, 60);
    v.drive(dt, { throttle: clamp((target - v.speed) * 0.4, -1, 1), steer: clamp(-ad * 2.2, -1, 1), brake: d < 3 && v.speed > 2 });
  }
}

// ---------------------------------------------------------------- module
export const Venues = {
  guards: [], gangs: [], convoy: [],
  init() { eco(); G.venues = this; },
  blips() {
    const E = eco(), out = [];
    for (const [k, v] of Object.entries(VENUE)) out.push({ x: v.x, z: v.z, c: v.c, s: 3.4, icon: v.icon, label: v.name, cat: 'venue', key: k });
    for (const p of PROPS) if (E.props[p.id]) out.push({ x: p.at.x, z: p.at.z, c: '#2de2c8', s: 3.6, icon: p.safe ? 'H' : '₹', label: p.name + ' (aapka)', cat: 'prop' });
    if (E.job) out.push({ x: JOBS[E.job].at.x, z: JOBS[E.job].at.z, c: '#5aa0ff', s: 4, icon: 'W', label: 'Naukri: ' + JOBS[E.job].name, cat: 'job' });
    return out;
  },
  // ---------------------------------------------------------------- interaction prompts
  options(pp, near) {
    const E = eco(), o = [], P = G.player, onFoot = !P.vehicle;
    const at = (v, r = 7) => near(v.x, v.z, r);
    if (onFoot) {
      if (at(VENUE.mall)) { o.push(['Select Citywalk — Kapde kharido', () => this.clothes()]); }
      if (at(VENUE.gym)) o.push(['Iron Akhada — Gym', () => this.gym()]);
      if (at(VENUE.club)) o.push(['Club Neon — Dating / Dance', () => this.club()]);
      if (at(VENUE.realty)) o.push(['Sapna Realty — Property kharido', () => this.realty()]);
      if (at(VENUE.showroom)) o.push(['Shahi Motors — Gaadi kharido / Business', () => this.showroom()]);
      if (at(VENUE.security)) o.push(['Shera Security — Bodyguard rakho', () => this.security()]);
      if (at(VENUE.rozgaar)) o.push(['Rozgaar Kendra — Naukri dhoondho', () => this.rozgaar()]);
      if (at(VENUE.bank)) o.push(['Bank of Dilli — Khata', () => this.bank()]);
      if (at(VENUE.party)) o.push(['Jan Shakti Party — Rajneeti', () => this.politics()]);
      if (at(VENUE.haveli)) o.push(['Ranawat Haveli — Thakur se milo', () => this.haveli()]);
      if (E.job && at(JOBS[E.job].at, 5)) { const h = G.clock / 60; if (workday() && h >= 8 && h < 11 && !E.workedToday) o.push([`Duty shuru karo (${JOBS[E.job].name.split(' — ')[0]}, 9–5)`, () => this.work()]); }
      for (const p of PROPS) if (E.props[p.id] && near(p.at.x, p.at.z, 4)) { if (p.safe) o.push([p.name + ' — So jao (save)', () => G.life?.sleep?.()]); else o.push([p.name + ' — Hisaab dekho', () => G.ui.toast(`${p.name}: roz ${fmt(p.income)} · kul kamai ${fmt(E.props[p.id].earned || 0)}`, 'ok')]); }
      if (E.gang && near(VENUE.docks.x, VENUE.docks.z, 5)) o.push(['Gang HQ — Crew / Turf', () => this.mafia()]);
    } else {
      if (near(VENUE.showroom.x, VENUE.showroom.z - 2, 9) && E.dealer) o.push(['Yeh gaadi becho (Shahi Motors)', () => this.sellCar()]);
      if (near(VENUE.race.x, VENUE.race.z, 9)) o.push(['Street Race / Rally shuru karo', () => this.raceMenu()]);
    }
    return o;
  },
  // ---------------------------------------------------------------- clothes
  applyOutfit(id) {
    const f = OUTFITS.find(x => x.id === id); const u = G.player?.h?.body?.material?.userData?.u; if (!f || !u) return;
    const TOPS = { tee: 0, shirt: 1, jacket: 2, kurta: 3, police: 4, saree: 5 };
    u.uTop.value.set(f.look.tc); u.uInner.value.set(f.look.inner || f.look.tc); u.uPants.value.set(f.look.pants); u.uType.value = TOPS[f.look.top] ?? 0;
    eco().outfit = id;
  },
  clothes() {
    const E = eco();
    G.ui.openShop('Select Citywalk Mall — Fashion', OUTFITS.map(f => ({
      name: f.name + (E.outfit === f.id ? ' (pehna hai)' : ''), desc: f.desc || (E.outfits[f.id] ? 'Aapki almari mein — free mein pehno' : 'Naya stock'),
      price: E.outfits[f.id] ? 0 : f.price, can: () => E.outfit !== f.id,
      buy: () => { if (!E.outfits[f.id]) { E.outfits[f.id] = true; if (f.respect) G.respect = Math.min(100, G.respect + f.respect); } this.applyOutfit(f.id); G.ui.toast('Naya look: ' + f.name, 'ok'); },
    })).concat([{ name: 'Food Court — Biryani', desc: 'Bhookh +60', price: 250, buy: () => { G.hunger = Math.min(100, G.hunger + 60); } },
      { name: 'Cinema — Movie dekho (3 ghante)', desc: 'Date ke saath jao toh pyaar +12', price: 600, buy: () => { G.ui.closeOverlay('shop'); this.movie(); } }]));
  },
  async movie() {
    const E = eco(); await G.game.fadeTo(async () => { G.clock += 180; }, 'Movie khatam — "Dilli Express" superhit thi');
    if (E.partner) this.love(E.partner, 12);
  },
  // ---------------------------------------------------------------- gym
  gym() {
    const E = eco(); const member = E.gym >= G.day;
    G.ui.openShop('Iron Akhada Gym', [
      { name: 'Membership — 1 mahina', desc: member ? `Valid: Din ${E.gym} tak` : '7 din unlimited workout', price: 3000, can: () => !member, buy: () => { E.gym = G.day + MONTH; } },
      { name: 'Workout karo (1.5 ghanta)', desc: E.gymDay === G.day ? 'Aaj ho gaya — kal aana' : 'Taakat +4 · Stamina +4 · Max HP +2', price: 0, can: () => member && E.gymDay !== G.day, buy: () => { G.ui.closeOverlay('shop'); this.workout(); } },
      { name: 'Kushti / Boxing ring (₹2,000 inaam)', desc: 'Pehalwan se mukabla', price: 0, can: () => member, buy: () => { G.ui.closeOverlay('shop'); this.boxing(); } },
      { name: 'Protein shake', desc: 'Stamina full, bhookh +20', price: 150, buy: () => { G.stamina = 100 + G.skills.stamina; G.hunger = Math.min(100, G.hunger + 20); } },
    ]);
  },
  async workout() {
    const E = eco(); E.gymDay = G.day;
    await G.game.fadeTo(async () => { G.clock += 90; G.skills.strength = Math.min(100, G.skills.strength + 4); G.skills.stamina = Math.min(100, G.skills.stamina + 4); G.player.maxHp = Math.min(260, G.player.maxHp + 2); G.player.hp = G.player.maxHp; G.hunger = Math.max(0, G.hunger - 20); }, 'Workout poora — Taakat ' + Math.round(G.skills.strength + 4));
  },
  boxing() {
    const p = VENUE.gym; const def = { id: 'boxing', title: 'Akhada Mukabla', blurb: 'Pehalwan Bhola ko haraao — sirf mukke!', quiet: false, async run(c) {
      const g = c.goon(p.x, p.z + 8, 'fists', { hp: 160 + G.day * 3, activate: 30, alerted: true, name: 'Bhola Pehalwan' }); g.gangFight = true;
      c.failIf(() => G.player.weapon !== 'fists', 'Hathiyaar nahi — sirf kushti!');
      c.obj('Bhola Pehalwan ko haraao'); await c.allDead([g]);
      return { cash: 2000, respect: 2, msg: 'Akhada champion' };
    } };
    G.missions.start(def);
  },
  // ---------------------------------------------------------------- dating
  love(id, n) { const E = eco(); const v = clamp((E.love[id] || 0) + n, 0, 100); E.love[id] = v; const d = DATES.find(x => x.id === id); G.ui.toast(`${d ? d.name : id}: pyaar ${n > 0 ? '+' : ''}${n} · ${LOVE_LVL(v)}`, 'bond'); },
  charm() { const E = eco(); const f = OUTFITS.find(x => x.id === E.outfit); const car = G.lastCar && !G.lastCar.dead ? ({ super: 12, sports: 8, suv: 5 }[G.lastCar.type] || 0) : 0; return (f?.charm || 0) + G.respect * 0.15 + car + (E.mla ? 8 : 0) + Object.keys(E.props).length * 2; },
  club() {
    const E = eco(); const h = G.clock / 60; const open = h >= 19 || h < 3;
    const items = [];
    if (!open) items.push({ name: 'Club band hai', desc: 'Raat 7 baje se 3 baje tak khula', price: 0, can: () => false, buy: () => {} });
    else {
      items.push({ name: 'Dance floor (1 ghanta)', desc: 'Stamina se pyaar badhta hai', price: 300, buy: () => { G.ui.closeOverlay('shop'); this.dance(); } });
      for (const d of DATES) {
        const v = E.love[d.id] || 0;
        items.push({ name: `${d.name} — ${LOVE_LVL(v)} (${Math.round(v)})`, desc: E.dateDay === G.day ? 'Aaj date ho gayi' : `Drink offer karo · pasand: ${d.likes}`, price: 500, can: () => E.dateDay !== G.day, buy: () => { G.ui.closeOverlay('shop'); this.date(d); } });
      }
      const pd = E.partner && DATES.find(x => x.id === E.partner);
      if (pd && E.love[pd.id] >= 95 && Object.values(E.props).length && !E.married) items.push({ name: `${pd.name} ko propose karo — Shaadi`, desc: 'Safehouse zaroori · Shaadi ka kharcha', price: 150000, buy: () => { E.married = pd.id; G.ui.closeOverlay('shop'); G.ui.banner('SHAADI MUBARAK', `Arjun ❤ ${pd.name}`, 'Ab ghar pe roz khana aur HP bonus', false, 4); } });
    }
    G.ui.openShop('Club Neon', items);
  },
  async dance() { const P = G.player; P.anim.dance = true; await G.game.fadeTo(async () => { G.clock += 60; G.stamina = Math.max(0, G.stamina - 30); }, 'Dance floor pe dhamaal'); P.anim.dance = false; if (eco().partner) this.love(eco().partner, 4); },
  async date(d) {
    const E = eco(); E.dateDay = G.day; const P = G.player;
    const a = new Actor('npc', d.look, P.pos.x + 1.2, P.pos.z + 1.2, { hp: 300, name: d.name }); a.friendly = true; a.lookAtPlayer = true;
    const base = 6 + this.charm() * 0.5 + (d.likes === 'cars' && G.lastCar && ['sports', 'super'].includes(G.lastCar.type) ? 8 : 0) + (d.likes === 'money' && G.money > 200000 ? 8 : 0) + (d.likes === 'respect' && G.respect > 30 ? 8 : 0);
    const v = E.love[d.id] || 0;
    const lines = v < 15 ? [[null, `"Hi… pehli baar dekha tumhe yahan. Kya karte ho?"`], ['arjun', E.job ? `Main ${JOBS[E.job].ranks[E.rank] || ''} hoon, ${JOBS[E.job].name.split(' — ')[1] || ''} mein.` : 'Sheher ki galiyon ka badshah… abhi ke liye.']]
      : v < 40 ? [[null, `"Phir mil gaye! Lagta hai kismat chahti hai."`], ['arjun', 'Ya phir main tumhe dhoondh raha tha.']]
      : v < 70 ? [[null, `"Arjun, mujhe tumhare saath time spend karna achha lagta hai."`], ['arjun', 'Toh chalo India Gate pe long drive.']]
      : [[null, `"Sach batao — hum kya hain? Mujhe sirf 'dost' nahi rehna."`], ['arjun', 'Tum meri ho. Aur main tumhara.']];
    await G.life.talk(lines.map(([w, t]) => [w || d.name, t]));
    a.remove();
    this.love(d.id, Math.round(base));
    if ((E.love[d.id] || 0) >= 70 && E.partner !== d.id) { E.partner = d.id; G.ui.banner('RELATIONSHIP', `Arjun ❤ ${d.name}`, 'Ab woh aapki girlfriend hai — roz baat karo warna pyaar ghatega', false, 3.6); }
  },
  // ---------------------------------------------------------------- property
  realty() {
    const E = eco();
    G.ui.openShop('Sapna Realty — Property', PROPS.map(p => ({ name: p.name, desc: p.desc, price: p.price, owned: () => !!E.props[p.id], buy: () => { E.props[p.id] = { day: G.day, earned: 0 }; if (p.respect) G.respect = Math.min(100, G.respect + p.respect); G.ui.banner('PROPERTY KHAREEDI', p.name, p.safe ? 'Map pe H — yahan so kar save karo' : `Roz ${fmt(p.income)} kamai`, false, 3); if (p.id === 'godown') G.ui.toast('Godown se Mafia ka raasta khul gaya — Ranawat Haveli / Gang HQ', 'ok'); } })));
  },
  // ---------------------------------------------------------------- car showroom + dealer business
  showroom() {
    const E = eco(); const p = VENUE.showroom;
    const items = CARS.map(c => ({ name: c.name, desc: `Top speed ~${Math.round((SPECS[c.type]?.max || 40) * 3.6)} km/h · registered (chori nahi)`, price: c.price, buy: () => {
      const v = new Vehicle(c.type, p.x + (Math.random() - 0.5) * 10, p.z - 14, Math.PI / 2); v.owned = true; v.persistent = true; v.parked = true; E.cars.push(c.type); G.lastCar = v;
      G.ui.closeOverlay('shop'); G.ui.toast(`${c.name} bahar khadi hai — chaabi aapki`, 'ok');
    } }));
    items.push({ name: 'Car Dealer Business — Franchise', desc: E.dealer ? `Aapka business · ${E.dealerSold} gaadiyan biki` : 'Gaadiyan kharido-becho · roz ₹3,000 showroom profit', price: 200000, owned: () => E.dealer, buy: () => { E.dealer = true; G.ui.banner('BUSINESS', 'Shahi Motors — Partner', 'Koi bhi gaadi showroom ke saamne laao aur becho', false, 3.4); } });
    G.ui.openShop('Shahi Motors', items);
  },
  sellCar() {
    const E = eco(); const v = G.player.vehicle; if (!v) return;
    const base = (CARS.find(c => c.type === v.type)?.price || 30000) * (v.hp / v.maxHp);
    const stolen = !v.owned; const pay = Math.round(base * (stolen ? 0.45 : 0.75) / 100) * 100;
    PlayerCtl.exit(); v.persistent = false; v.remove(); G.game.addMoney(pay); E.dealerSold++;
    if (stolen && Math.random() < 0.3) { G.police.crime(1.2, 'chop'); G.ui.toast('Chori ki gaadi — kisi ne police ko bata diya', 'warn'); }
  },
  // ---------------------------------------------------------------- bodyguards
  security() {
    const E = eco();
    const items = GUARDS.map(g => ({ name: g.name, desc: `Salary ${fmt(g.sal)}/mahina (7 din) · aapke saath ladega`, price: g.sal, can: () => E.guards.length < 4, buy: () => { E.guards.push({ id: g.id, paidTill: G.day + MONTH }); this.spawnGuards(); G.ui.toast(g.name + ' ab aapke saath hai', 'ok'); } }));
    items.push({ name: `Sab guards ko chhutti do (${E.guards.length})`, desc: 'Contract khatam', price: 0, can: () => E.guards.length > 0, buy: () => { E.guards = []; this.spawnGuards(); } });
    G.ui.openShop('Shera Security Services', items);
  },
  spawnGuards() {
    const E = eco(), P = G.player;
    for (const a of this.guards) a.remove(); this.guards = [];
    E.guards.forEach((g, i) => {
      const T = GUARDS.find(x => x.id === g.id); const ang = P.heading + Math.PI + (i - 1.5) * 0.6;
      const a = new Actor('friend', { g: 'm', skin: ['#b98560', '#8d5a3b', '#c99670', '#9c6a46'][i], hair: 'Hair_Buzzed', hc: '#0c0a0a', beard: i % 2 === 0, top: 'jacket', tc: '#0f1012', inner: '#f2f2f2', pants: '#0f1012', shoes: '#050505' }, P.pos.x + Math.sin(ang) * 3, P.pos.z + Math.cos(ang) * 3, { hp: T.hp, weapon: T.weapon, accuracy: 0.6 });
      a.friendly = true; a.persistent = true; a.guard = true; a.setWeapon(T.weapon); a.clip = 999;
      this.guards.push(a);
    });
  },
  // ---------------------------------------------------------------- jobs
  rozgaar() {
    const E = eco();
    const items = Object.entries(JOBS).map(([k, j]) => ({ name: j.name, desc: `${fmt(j.pay)}/din · ${MONTH} din pe salary · Ravivaar chhutti${j.need ? ' · Formal kapde zaroori' : ''}${E.job === k ? ' · (abhi ki naukri)' : ''}`, price: 0,
      can: () => E.job !== k && (!j.need || E.outfits[j.need]), buy: () => { E.job = k; E.rank = 0; E.worked = 0; E.absent = 0; E.workedToday = false; G.ui.closeOverlay('shop'); G.ui.banner('NAUKRI MIL GAYI', j.name, `Somvaar–Shanivaar 9 se 5 · ${fmt(j.pay)}/din · chhutti = salary cut`, false, 4); } }));
    if (E.job) items.push({ name: 'Resign karo', desc: `Abhi ki salary baaki: ${fmt(Math.max(0, E.payDue))}`, price: 0, buy: () => { if (E.payDue > 0) G.game.addMoney(E.payDue); E.payDue = 0; E.job = null; G.ui.closeOverlay('shop'); } });
    G.ui.openShop('Rozgaar Kendra', items);
  },
  dayPay() { const E = eco(), j = JOBS[E.job]; return Math.round(j.pay * (j.mul ? j.mul[E.rank] : 1 + E.rank * 0.35)); },
  async work() {
    const E = eco(), j = JOBS[E.job];
    if (E.job === 'delivery') return this.deliveryShift();
    E.workedToday = true;
    await G.game.fadeTo(async () => { G.clock = H(17); G.hunger = Math.max(0, G.hunger - 30); }, `Shift poori — ${dayName()} · aaj ki kamai ${fmt(this.dayPay())} (salary mein judegi)`);
    this.creditDay();
  },
  creditDay() {
    const E = eco(), j = JOBS[E.job]; E.payDue += this.dayPay(); E.worked++; E.absent = 0;
    const need = E.job === 'office' ? 4 + E.rank * 2 : 6;
    if (E.worked >= need && E.rank < j.ranks.length - 1) {
      if (E.job === 'office' && E.rank === 4) { if (G.respect < 30 || G.money < 500000) { G.ui.toast('CEO banne ke liye: Izzat 30 + ₹5,00,000 ke shares chahiye', 'warn'); return; } G.game.spend(500000); }
      E.rank++; E.worked = 0;
      G.ui.banner('PROMOTION', j.ranks[E.rank], `Nayi salary ${fmt(this.dayPay())}/din`, false, 3.6);
      if (E.job === 'office' && E.rank === 5) { G.respect = Math.min(100, G.respect + 15); const v = new Vehicle('super', VENUE.techpark.x, VENUE.techpark.z - 16, Math.PI / 2); v.owned = true; v.persistent = true; v.parked = true; G.ui.toast('CEO ki company car — Vayu GT — Tech Park ke bahar', 'ok'); }
    }
  },
  deliveryShift() {
    const E = eco(); E.workedToday = true; const self = this;
    const drops = [VENUE.club, VENUE.bank, VENUE.realty, { x: 2160, z: 6800 }, { x: -3950, z: -4400 }, { x: 640, z: -2380 }].sort(() => Math.random() - 0.5).slice(0, 3);
    G.missions.start({ id: 'delivery', title: 'Delivery Shift', blurb: '3 order time pe pahunchao', async run(c) {
      const bike = c.car('rickshaw', VENUE.mall.x + 6, VENUE.mall.z - 14, Math.PI / 2, '#e63946'); bike.owned = true;
      let n = 0;
      for (const d of drops) { n++; await c.goto(d.x, d.z - 6, `Order ${n}/3 pahunchao — ${d.name || 'South Delhi'}`, { radius: 8 }); G.game.addMoney(120 + Math.round(Math.random() * 80)); }
      G.clock = Math.max(G.clock, H(17)); self.creditDay();
      return { cash: 0, respect: 0, msg: 'Tip + salary judi' };
    } });
  },
  // ---------------------------------------------------------------- bank
  bank() {
    const E = eco();
    G.ui.openShop('Bank of Dilli', [
      { name: `Jama karo ₹50,000 (balance ${fmt(E.bank)})`, desc: 'Roz 1% byaaj · police/hospital se safe', price: 50000, buy: () => { E.bank += 50000; } },
      { name: 'Sab jama karo', desc: 'Jeb khaali', price: 0, can: () => G.money > 0, buy: () => { E.bank += G.money; G.game.spend(G.money); } },
      { name: 'Nikalo ₹50,000', desc: '', price: 0, can: () => E.bank >= 50000, buy: () => { E.bank -= 50000; G.game.addMoney(50000, true); } },
      { name: 'Sab nikalo', desc: '', price: 0, can: () => E.bank > 0, buy: () => { G.game.addMoney(E.bank, true); E.bank = 0; } },
      { name: 'Bank lootna (5★)', desc: 'Bahut khatarnaak — tijori ka cash', price: 0, can: () => G.weapons.pistol || G.weapons.smg || G.weapons.rifle || G.weapons.shotgun, buy: () => { G.ui.closeOverlay('shop'); this.robBank(); } },
    ]);
  },
  robBank() {
    const p = VENUE.bank; G.missions.start({ id: 'robbank', title: 'Bank of Dilli Heist', blurb: 'Tijori khaali karo aur 5 star se bacho', async run(c) {
      for (let k = 0; k < 4; k++) c.goon(p.x - 8 + k * 5, p.z + 10, 'smg', { look: 'cop', hp: 110, activate: 25, name: 'Bank Guard' });
      c.obj('Tijori tak jao'); await c.goto(p.x, p.z + 16, 'Tijori tak jao', { radius: 4, onFoot: true });
      G.police.setWanted(5); const loot = 250000 + Math.round(Math.random() * 150000);
      c.obj('5 star se bacho — police ka peecha chhudao'); await c.until(() => G.wanted === 0);
      return { cash: loot, respect: 8, msg: 'Dilli ki sabse badi chori' };
    } });
  },
  // ---------------------------------------------------------------- politics
  politics() {
    const E = eco();
    const items = [
      { name: 'Party join karo', desc: 'Izzat 10 zaroori · party fund', price: 25000, can: () => G.respect >= 10, owned: () => E.party, buy: () => { E.party = true; G.ui.banner('RAJNEETI', 'Jan Shakti Party', 'Rally nikalo, vote jodo, chunav jeeto', false, 3.4); } },
      { name: `Rally nikalo (${E.rallies}/3) — vote ${Math.round(E.votes)}%`, desc: 'Gaadiyon ka convoy · Mahipalpur → Saket → Dilli', price: 15000, can: () => E.party && !E.mla, buy: () => { G.ui.closeOverlay('shop'); this.rally(); } },
      { name: 'Chunav lado — MLA', desc: E.mla ? 'Aap MLA ho' : `Jeetne ka chance ~${Math.round(clamp(E.votes + G.respect * 0.3, 5, 95))}%`, price: 50000, can: () => E.party && E.rallies >= 3 && !E.mla, owned: () => E.mla, buy: () => { G.ui.closeOverlay('shop'); this.election(); } },
    ];
    // career ladder after MLA: vikas kaam -> Mantri -> Mukhyamantri (CM)
    if (E.mla) {
      const pj = E.projects || 0, PJ = ['Sadak + flyover', 'Sarkari hospital', 'School + college', 'Paani ki pipeline', 'Metro extension'];
      items.push(
        { name: `Vikas kaam: ${PJ[Math.min(pj, PJ.length - 1)]} (${pj}/5)`, desc: 'Ilaake mein kaam karao · izzat +5 · vote +6%', price: 100000, can: () => pj < 5, buy: () => { E.projects = pj + 1; G.respect = Math.min(100, G.respect + 5); E.votes = Math.min(100, (E.votes || 0) + 6); G.ui.banner('VIKAS KAAM', PJ[pj] + ' ka udghatan', `Izzat ${Math.round(G.respect)} · ${E.projects}/5 kaam`, false, 3.2); } },
        { name: 'Mantri bano (Cabinet)', desc: E.minister ? 'Aap Mantri ho — roz ₹50,000' : `MLA + 3 vikas kaam + izzat 50 (abhi ${Math.round(G.respect)})`, price: 200000, can: () => !E.minister && pj >= 3 && G.respect >= 50, owned: () => E.minister, buy: () => { E.minister = true; G.respect = Math.min(100, G.respect + 10); G.ui.banner('MANTRI BAN GAYE', 'Arjun Rathore, Grih Mantri', 'Roz ₹50,000 · safed sarkari SUV bahar khadi hai', false, 5); const P = G.player; const v = new Vehicle('suv', P.pos.x + 5, P.pos.z + 5, P.heading, '#f2f2f2'); v.owned = true; v.persistent = true; v.parked = true; E.cars.push('suv'); G.lastCar = v; } },
        { name: 'Mukhyamantri chunav (CM)', desc: E.cm ? 'Aap Dilli ke CM ho' : `Mantri + 5 vikas kaam + izzat 70 · jeetne ka chance ~${Math.round(clamp(G.respect * 0.8 + (E.votes || 0) * 0.3, 10, 95))}%`, price: 1000000, can: () => E.minister && !E.cm && pj >= 5 && G.respect >= 70, owned: () => E.cm, buy: () => { G.ui.closeOverlay('shop'); this.cmElection(); } },
      );
    }
    G.ui.openShop('Jan Shakti Party Office', items);
  },
  rally() {
    const E = eco(), self = this;
    G.missions.start({ id: 'rally', title: 'Chunavi Rally', blurb: 'Convoy ke saath 3 chowk pe bhashan do', async run(c) {
      const p = VENUE.party; const lead = c.car('suv', p.x, p.z - 14, Math.PI / 2, '#f4f4f4'); lead.owned = true;
      await c.goto(lead.pos.x, lead.pos.z, 'Party ki SUV mein baitho', { radius: 4 }); await c.until(() => G.player.vehicle === lead);
      const conv = []; for (let k = 1; k <= 4; k++) { const v = c.car(k % 2 ? 'suv' : 'sedan', lead.pos.x - 10 * k, lead.pos.z, Math.PI / 2, k % 2 ? '#ff9a1a' : '#1a8a3a'); v.driver = 'ai'; v.noEnter = true; const prev = k === 1 ? lead : conv[k - 2]; v.ai = new FollowDriver(v, () => prev, 9); conv.push(v); }
      const stops = [{ x: -131, z: -5950, n: 'ISBT Kashmere Gate' }, { x: -2800, z: -3884, n: 'Karol Bagh Terminal' }, { x: 2559, z: 7117, n: 'Nehru Place Terminal' }];
      for (const s of stops) { await c.goto(s.x, s.z, `Rally: ${s.n} pahuncho (convoy saath rakho)`, { radius: 14 }); await c.until(() => !G.player.vehicle || Math.abs(G.player.vehicle.speed) < 2); await c.say('arjun', ['Bhaiyon aur behno! Dilli ka vikas, Mahipalpur ka samman!', 'Naukri, sadak, suraksha — yahi mera vaada hai!', 'Jan Shakti — Jan ki Shakti! Vote dena mat bhoolna!'][stops.indexOf(s)]); E.votes = Math.min(80, E.votes + 9 + G.respect * 0.08); }
      E.rallies++;
      return { cash: 0, respect: 3, msg: `Vote share ${Math.round(E.votes)}%` };
    } });
  },
  async election() {
    const E = eco(); const chance = clamp(E.votes + G.respect * 0.3, 5, 95);
    await G.game.fadeTo(async () => { G.day++; G.clock = H(20); }, 'Chunav ka din…');
    if (Math.random() * 100 < chance) { E.mla = true; G.respect = Math.min(100, G.respect + 20); G.ui.banner('MLA BAN GAYE', 'Arjun Rathore, MLA', 'Roz ₹20,000 bhatta · police jaldi chhodti hai', false, 5); }
    else { E.rallies = 1; E.votes *= 0.7; G.ui.banner('HAAR GAYE', 'Agli baar', 'Aur rally nikalo, izzat badhao', true, 4); }
  },
  async cmElection() {
    const E = eco(); const chance = clamp(G.respect * 0.8 + (E.votes || 0) * 0.3, 10, 95);
    await G.game.fadeTo(async () => { G.day++; G.clock = H(20); }, 'Vidhan Sabha chunav ka nateeja…');
    if (Math.random() * 100 < chance) {
      E.cm = true; G.respect = 100;
      // Z+ security: 2 free commandos (no salary)
      let n = 0; while (E.guards.length < 4 && n < 2) { E.guards.push({ id: 'commando', paidTill: 1e9, zplus: true }); n++; }
      this.spawnGuards();
      G.ui.banner('MUKHYAMANTRI', 'Arjun Rathore — Dilli ke CM', 'Roz ₹1,50,000 · Z+ security (2 commando free)', false, 6);
    } else { E.votes = (E.votes || 0) * 0.8; G.ui.banner('CM CHUNAV HAARE', 'Party aapke saath hai', 'Izzat aur vote badhao, phir lado', true, 4); }
  },
  // ---------------------------------------------------------------- mafia + gangs
  haveli() {
    const E = eco(); const rel = E.gangRel.thakur || 0;
    G.ui.openShop('Ranawat Haveli', [
      { name: 'Apna gang banao (Mafia raasta)', desc: G.respect >= 15 ? 'Godown property zaroori · crew rakho, turf jeeto' : 'Izzat 15 chahiye', price: 50000, can: () => G.respect >= 15 && !!E.props.godown, owned: () => E.gang, buy: () => { E.gang = true; G.ui.banner('MAFIA', 'Rathore Gang', 'Dushman gangs ke ilaake mein unke aadmi giraao — turf aapka', false, 4); } },
      { name: `Thakur se dosti (rishta ${rel})`, desc: 'Nazrana do — Mahipalpur mein gang hamla nahi karegi', price: 20000, can: () => rel < 50, buy: () => { E.gangRel.thakur = rel + 30; } },
    ]);
  },
  mafia() {
    const E = eco();
    const turfs = Object.entries(GANGS).map(([k, g]) => `${g.name}: ${E.turf[g.area] ? 'AAPKA' : (E.gangKills[k] || 0) + '/8'}`).join(' · ');
    G.ui.openShop('Rathore Gang HQ', [
      { name: `Crew bharti karo (${E.crew}/6)`, desc: 'Gang member · roz ₹1,000 kharcha · saath ladega', price: 10000, can: () => E.crew < 6 && E.guards.length < 4, buy: () => { E.crew++; E.guards.push({ id: 'armed', paidTill: 1e9, crew: true }); this.spawnGuards(); } },
      { name: 'Turf status', desc: turfs, price: 0, can: () => false, buy: () => {} },
      { name: 'Hafta collection', desc: `Roz ${fmt(Object.keys(E.turf).length * 6000)} (${Object.keys(E.turf).length} ilaake)`, price: 0, can: () => false, buy: () => {} },
      { name: E.don ? 'DILLI KA DON' : `Don banne ka raasta (${Object.keys(E.turf).length}/${Object.keys(GANGS).length})`, desc: E.don ? 'Saare turf aapke · roz ₹75,000 extra' : 'Saare gangs ke ilaake jeeto — phir poora Dilli aapka', price: 0, can: () => false, owned: () => !!E.don, buy: () => {} },
    ]);
  },
  gangAt(x, z) { for (const [k, g] of Object.entries(GANGS)) if (Math.hypot(x - g.at[0], z - g.at[1]) < g.at[2]) return k; return null; },
  updateGangs(dt, pp) {
    const E = eco(); this.gangT = (this.gangT || 0) - dt; if (this.gangT > 0) return; this.gangT = 2.5;
    this.gangs = this.gangs.filter(a => { const far = Math.hypot(a.pos.x - pp.x, a.pos.z - pp.z) > 160; if (far || (a.dead && a.deadT > 15)) { a.remove(); return false; } return true; });
    const gk = this.gangAt(pp.x, pp.z), area = gk && GANGS[gk].area; if (!gk || E.turf[area] || G.missions.active) return;
    const alive = this.gangs.filter(a => !a.dead && a.gang === gk).length;
    if (alive >= 5) return;
    const g = GANGS[gk]; const ang = Math.random() * 6.28, r = 40 + Math.random() * 40; const x = pp.x + Math.cos(ang) * r, z = pp.z + Math.sin(ang) * r;
    const war = (E.gangRel[gk] || 0) < -30;
    for (let k = 0; k < 2 + (Math.random() * 2 | 0); k++) {
      const a = new Actor('goon', { g: 'm', skin: ['#9c6a46', '#b98560', '#7a4c30'][k % 3], hair: 'Hair_Buzzed', hc: '#0c0a0a', beard: true, top: k % 2 ? 'jacket' : 'tee', tc: g.tc, inner: '#111', pants: '#1c1c22', shoes: '#111' }, x + k * 1.6, z + (k % 2) * 1.4, { weapon: Math.random() < 0.6 ? 'pistol' : (Math.random() < 0.5 ? 'smg' : 'fists'), hp: 95, hostile: true, accuracy: 0.32 });
      a.gang = gk; a.activateDist = war ? 28 : 0.0001; a.alerted = false; a.clip = 999;
      a.onHurt = (src, from) => { if (from === G.player || from?.guard) this.provoke(gk); };
      a.onDie = (src, from) => this.gangKill(gk, area, from);
      this.gangs.push(a);
    }
  },
  provoke(gk) { const E = eco(); E.gangRel[gk] = Math.min(E.gangRel[gk] || 0, -35); for (const a of this.gangs) if (a.gang === gk && !a.dead && Math.hypot(a.pos.x - G.player.pos.x, a.pos.z - G.player.pos.z) < 60) a.alerted = true; },
  gangKill(gk, area, from) {
    const E = eco(); if (from !== G.player && !from?.guard) return; E.gangKills[gk] = (E.gangKills[gk] || 0) + 1; E.gangRel[gk] = (E.gangRel[gk] || 0) - 10;
    if (E.gang && E.gangKills[gk] >= 8 && !E.turf[area]) {
      E.turf[area] = gk; G.respect = Math.min(100, G.respect + 6);
      if (Object.keys(E.turf).length >= Object.keys(GANGS).length && !E.don) { E.don = true; G.respect = 100; G.ui.banner('DILLI KA DON', 'Saare ilaake ab Rathore Gang ke', 'Roz ₹75,000 extra · har gang aapko salaam karti hai', false, 6); }
      else G.ui.banner('TURF JEETA', GANGS[gk].name + ' ka ilaaka ab aapka', `Roz ${fmt(6000)} hafta · ${Object.keys(E.turf).length}/${Object.keys(GANGS).length} ilaake`, false, 4);
    }
    else if (E.gang) G.ui.toast(`${GANGS[gk].name}: ${E.gangKills[gk]}/8 — turf ke liye`, 'warn');
  },
  // ---------------------------------------------------------------- races
  raceMenu() {
    const E = eco();
    // real Delhi routes; checkpoints every ~550 m along the shortest road path
    const R = [
      { id: 'ring', name: 'Ring Road Sprint (Pragati Maidan → Ashram → Moolchand)', par: 95, via: [[1700, -250], [3300, 3900], [-100, 4500]] },
      { id: 'grand', name: 'Grand Rally (India Gate → Connaught Place → Red Fort → wapas)', par: 230, via: [[230, 60], [-1250, -2300], [1000, -4300], [1700, -1500], [230, 60]] },
      { id: 'nh48', name: 'NH-48 Night Run (Dhaula Kuan → Mahipalpur)', par: 110, via: [[-6400, 2200], [-9500, 6500]] },
    ];
    for (const r of R) if (!r.pts) r.pts = racePath(r.via);
    G.ui.openShop('Dilli Street Racing', R.map(r => ({ name: r.name, desc: `Par ${r.par}s · best ${E.raceBest[r.id] ? E.raceBest[r.id].toFixed(1) + 's' : '—'} · entry fee`, price: 1000, buy: () => { G.ui.closeOverlay('shop'); this.race(r); } })));
  },
  race(r) {
    const E = eco();
    G.missions.start({ id: 'race_' + r.id, title: r.name, blurb: 'Checkpoints se guzro — jitna tez utna inaam', async run(c) {
      const t0 = G.time; let i = 0;
      const tm = setInterval(() => G.ui.timer(Math.max(0, r.par * 1.6 - (G.time - t0))), 200);
      c.failIf(() => G.time - t0 > r.par * 1.6, 'Samay khatam');
      c.failIf(() => !G.player.vehicle, 'Gaadi se utar gaye');
      try { for (const [x, z] of r.pts) { i++; await c.goto(x, z, `Checkpoint ${i}/${r.pts.length}`, { radius: 16, color: '#ff2e63' }); G.audio?.ui(); } }
      finally { clearInterval(tm); G.ui.timer(null); }
      const t = G.time - t0; if (!E.raceBest[r.id] || t < E.raceBest[r.id]) E.raceBest[r.id] = t;
      const prize = t <= r.par ? 25000 : t <= r.par * 1.25 ? 12000 : 4000;
      return { cash: prize, respect: t <= r.par ? 3 : 1, msg: `Samay ${t.toFixed(1)}s ${t <= r.par ? '— PEHLA NUMBER' : ''}` };
    } });
  },
  // ---------------------------------------------------------------- daily economy tick
  newDay(prev) {
    const E = eco(); let inc = 0, out = 0; const msgs = [];
    // job absence (workday missed)
    if (E.job && workday(prev) && !E.workedToday) {
      E.absent++; const cut = this.dayPay(); E.payDue -= cut; msgs.push(`Chhutti (${dayName(prev)}) — salary cut ${fmt(cut)}`);
      if (E.absent >= 3) { msgs.push('3 din gaayab — naukri se nikaal diye gaye'); E.job = null; E.rank = 0; }
    }
    E.workedToday = false;
    // payday every MONTH days
    if (G.day - E.lastPay >= MONTH) { E.lastPay = G.day; if (E.job || E.payDue) { if (E.payDue > 0) { G.game.addMoney(E.payDue, true); msgs.push(`SALARY aayi: ${fmt(E.payDue)}`); } else if (E.payDue < 0) msgs.push('Salary nahi bani — chhuttiyaan zyada'); E.payDue = 0; } }
    // property + business income
    for (const p of PROPS) if (E.props[p.id] && p.income) { inc += p.income; E.props[p.id].earned = (E.props[p.id].earned || 0) + p.income; }
    if (E.dealer) inc += 3000;
    if (E.mla) inc += 20000;
    if (E.minister) inc += 50000;
    if (E.cm) inc += 150000;
    if (E.don) inc += 75000;
    inc += Object.keys(E.turf).length * 6000;
    if (E.bank > 0) { const it = Math.round(E.bank * 0.01); E.bank += it; }
    // bodyguard salaries
    for (const g of [...E.guards]) {
      if (g.crew) { out += 1000; continue; }
      if (G.day >= g.paidTill) { const T = GUARDS.find(x => x.id === g.id); if (G.money + inc >= T.sal) { out += T.sal; g.paidTill = G.day + MONTH; msgs.push(`${T.name} ki salary ${fmt(T.sal)}`); } else { E.guards.splice(E.guards.indexOf(g), 1); msgs.push(`${T.name} ne kaam chhod diya — salary nahi mili`); this.spawnGuards(); } }
    }
    // relationship decay
    if (E.partner && E.dateDay < prev) { E.love[E.partner] = Math.max(0, (E.love[E.partner] || 0) - 3); }
    if (inc) G.game.addMoney(inc, true);
    if (out) G.game.spend(out);
    if (inc || out) msgs.unshift(`Din ${G.day} hisaab: +${fmt(inc)} / -${fmt(out)}`);
    msgs.forEach((m, i) => setTimeout(() => G.ui.toast(m, /cut|nikaal|chhod/.test(m) ? 'warn' : 'money'), i * 1400));
  },
  // ---------------------------------------------------------------- per-frame
  update(dt) {
    const E = eco(); const P = G.player; if (!P) return;
    const pp = P.vehicle ? P.vehicle.pos : P.pos;
    if (this.lastDay == null) this.lastDay = G.day;
    if (G.day !== this.lastDay) { const prev = this.lastDay; this.lastDay = G.day; this.newDay(prev); }
    if (E.guards.length && !this.guards.length && P.pos) this.spawnGuards();
    // guards: pick fights
    this.gT = (this.gT || 0) - dt;
    if (this.gT <= 0) {
      this.gT = 0.5;
      for (const a of this.guards) {
        if (a.dead) continue; let best = null, bd = 32;
        for (const e of G.actors) { if (e.dead || e === a || e.friendly || e.kind === 'player') continue; const hostile = (e.kind === 'goon' || e.kind === 'boss') ? e.alerted : (e.kind === 'cop' && G.wanted > 0); if (!hostile) continue; const d = Math.hypot(e.pos.x - a.pos.x, e.pos.z - a.pos.z); if (d < bd) { bd = d; best = e; } }
        a.guardTarget = best;
      }
      const dead = this.guards.filter(a => a.dead);
      if (dead.length) { for (const a of dead) { const i = this.guards.indexOf(a); this.guards.splice(i, 1); E.guards.splice(i, 1); setTimeout(() => a.remove(), 8000); } G.ui.toast('Ek bodyguard maara gaya', 'warn'); }
    }
    this.updateGangs(dt, pp);
  },
};

// snap every interaction point to the nearest real footpath (called after the Delhi road net loads)
export function snapVenues() {
  const fix = (o) => { if (!o || o._snap) return; const w = walkPt(o.x, o.z); if (w) { o.x = w.x; o.z = w.z; } o._snap = 1; };
  Object.values(VENUE).forEach(fix); PROPS.forEach(p => fix(p.at)); Object.values(JOBS).forEach(j => fix(j.at));
}
function racePath(via) {
  const out = []; let acc = 0;
  for (let k = 0; k + 1 < via.length; k++) {
    const p = gpsRoute(via[k][0], via[k][1], via[k + 1][0], via[k + 1][1]);
    for (let i = 1; i < p.length; i++) { acc += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (acc > 550) { out.push(p[i]); acc = 0; } }
  }
  const e = via[via.length - 1]; out.push([e[0], e[1]]); return out;
}
