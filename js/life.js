import { G } from './state.js';
import { Actor, updateStatic } from './actors.js';
import { POI, FOOD } from './city.js';
import { Input } from './input.js';
import { fmt } from './ui.js';

// Daily life: family/friends schedules, conversations, food, shops, sleep, phone calls.
const H = (h) => h * 60;
const SCHED = {
  maa: () => (G.clock >= H(9) && G.clock < H(18)) ? { x: POI.stall.x + 10, z: POI.stall.z - 2 } : { x: POI.home.x - 1.5, z: POI.home.z - 3 },
  riya: () => (G.clock >= H(10) && G.clock < H(16)) ? { x: POI.college.x + 3, z: POI.college.z + 2 } : { x: POI.home.x + 2, z: POI.home.z - 3 },
  kabir: () => (G.clock >= H(8) && G.clock < H(23)) ? { x: POI.garage.x - 3, z: POI.garage.z + 4 } : null,
  meera: () => !G.flags.metMeera ? null : (G.clock >= H(17) && G.clock < H(22)) ? { x: POI.seaface.x + 4, z: POI.seaface.z } : (G.clock >= H(10) && G.clock < H(17)) ? { x: POI.times.x + 2, z: POI.times.z + 2 } : null,
};
const CHAT = {
  maa: {
    lo: ['Aaj kal tu ghar kam aata hai, Arjun. Khaana thanda ho jaata hai.', 'Tere Papa bhi aise hi the — har baat chhupate the.'],
    mid: ['Beta, thoda aaram bhi kar liya kar. Aankhein laal hain.', 'Bazaar mein log tera naam lene lage hain. Achha bhi, bura bhi.', 'Riya ke college ki fees bhar di? Bhool mat jaana.'],
    hi: ['Tu aaya toh ghar phir se ghar lagne laga hai.', 'Aaj tere pasand ka aloo paratha banaya hai. Kha ke jaana!', 'Mujhe tujh pe garv hai beta. Bas apna khayal rakhna.'],
  },
  riya: {
    lo: ['Bhaiya aap busy rehte ho. Theek hai, koi baat nahi.'],
    mid: ['Bhaiya, mere college fest mein aaoge? Main dance kar rahi hoon!', 'Maa raat ko roti hain jab aap late aate ho.', 'Mujhe driving sikhaoge? Please?'],
    hi: ['Duniya ke best bhaiya! Instagram pe aapki photo daali hai.', 'Aapke aane ke baad Maa phir se gaana gaati hain kitchen mein.', 'Main journalist banungi — Meera didi jaisi!'],
  },
  kabir: {
    lo: ['Bhai, garage ka kiraya bhi nahi nikal raha. Kabhi race laga le.'],
    mid: ['Teri gaadi ka engine sun ke hi pata chal jaata hai tu aaya hai.', 'Yaad hai school ke peeche wala nukkad? Wahan ab mall ban gaya — Daggun Builders.', 'Ek naya turbo aaya hai. Chura ke nahi, khareed ke — ha ha.'],
    hi: ['Tu mera bhai hai, Arjun. Khoon ka nahi, par usse zyada.', 'Garage ki chaabi tere paas bhi hai ab. Kabhi bhi aa jaana.'],
  },
  meera: {
    lo: ['Main kaam pe hoon, Arjun. Baad mein baat karte hain.'],
    mid: ['Sonapur ki khabrein do tarah ki hoti hain — jo chhapti hain, aur jo sach hoti hain.', 'Tum gunda nahi lagte. Gunde itna sunte nahi.'],
    hi: ['Kabhi socha hai yeh sab khatam hone ke baad kya karoge? …Main bhi.', 'Samandar ki awaaz mein sheher ka shor kho jaata hai. Achha lagta hai na?'],
  },
};
const pickLine = (who) => { const b = G.bonds[who]; const set = CHAT[who][b >= 75 ? 'hi' : b >= 40 ? 'mid' : 'lo']; return set[Math.floor(Math.random() * set.length)]; };

export const Life = {
  init() { G.life = this; },
  npcs: {}, talked: {}, lastDay: 1, called: {},
  update(dt) {
    const P = G.player; if (!P) return;
    const story = G.missions.active;
    // keep story NPCs near their scheduled spots (only spawn when player close)
    for (const who of Object.keys(SCHED)) {
      let a = this.npcs[who]; const spot = SCHED[who]();
      const busy = story && story.spawned.some(e => e.lookKey === who);
      if (!spot || busy || (who === 'riya' && G.flags.riyaHome === false)) { if (a) { a.remove(); this.npcs[who] = null; } continue; }
      const d = Math.hypot(P.pos.x - spot.x, P.pos.z - spot.z);
      if (!a && d < 110) { a = new Actor('npc', who, spot.x, spot.z, { hp: 500, name: who }); a.friendly = true; a.lookAtPlayer = true; a.persistent = true; a.life = true; this.npcs[who] = a; }
      else if (a && (d > 140 || Math.hypot(a.pos.x - spot.x, a.pos.z - spot.z) > 6)) { a.remove(); this.npcs[who] = null; }
      if (a && a.dead) { a.remove(); this.npcs[who] = null; G.bonds[who] = Math.max(0, G.bonds[who] - 25); G.ui.toast('Yeh tumne kya kiya… (' + who + ' hospital mein)', 'warn'); }
    }
    // new day: decay + reset
    if (G.day !== this.lastDay) {
      this.lastDay = G.day;
      for (const k of ['maa', 'riya', 'kabir']) if (!this.talked[k]) G.bonds[k] = Math.max(5, G.bonds[k] - 3);
      if (G.flags.metMeera && !this.talked.meera) G.bonds.meera = Math.max(5, G.bonds.meera - 2);
      this.talked = {}; this.called = {};
      G.hunger = Math.max(0, G.hunger);
    }
    // phone calls
    const hh = Math.floor(G.clock / 60);
    if (!story && G.mode === 'play') {
      if (hh === 20 && !this.called.maa && G.flags.dinnerDay !== G.day && G.missions.storyIdx > 0) { this.called.maa = true; G.ui.toast('Maa ka call: "Arjun, khaana ban gaya hai. Ghar aa ja."', 'call'); }
      if (hh === 7 && !this.called.riya && G.missions.storyIdx > 0) { this.called.riya = true; G.ui.toast('Riya ka msg: "Bhaiya college chhod doge? 🙏"'.replace(' 🙏', ''), 'call'); }
      if (hh === 18 && !this.called.meera && G.flags.metMeera) { this.called.meera = true; G.ui.toast('Meera ka msg: "Gandhi Park pe chai? 7 baje."', 'call'); }
      if (hh === 13 && !this.called.kabir && G.missions.story[1].done) { this.called.kabir = true; G.ui.toast('Kabir: "Bhai garage aa, race lagate hain!"', 'call'); }
    }
    // hunger
    G.hunger = Math.max(0, G.hunger - dt * 0.09 * (G.timeScale || 1));
    if (G.hunger <= 0 && P.hp > 40) P.hp -= dt * 0.6;
    if (G.hunger < 20 && !this.hungryTold) { this.hungryTold = true; G.ui.toast('Bhookh lagi hai — kisi stall pe khaana khao', 'warn'); }
    if (G.hunger > 30) this.hungryTold = false;
    this.interactions(dt);
  },
  interactions(dt) {
    const P = G.player; let best = null;
    if (G.mode === 'play' && !P.dead) {
      const pp = P.pos; const onFoot = !P.vehicle;
      const opts = [];
      const near = (x, z, r) => Math.hypot(pp.x - x, pp.z - z) < r;
      if (onFoot) {
        for (const [who, a] of Object.entries(this.npcs)) if (a && !a.dead && near(a.pos.x, a.pos.z, 3)) {
          const name = { maa: 'Maa', riya: 'Riya', kabir: 'Kabir', meera: 'Meera' }[who];
          if (who === 'maa' && near(POI.home.x, POI.home.z, 12) && G.clock >= H(19) && G.clock <= H(23) && G.flags.dinnerDay !== G.day) opts.push(['Maa ke saath khaana khao', () => this.dinner()]);
          else if (who === 'riya' && near(POI.home.x, POI.home.z, 12) && G.clock >= H(7) && G.clock <= H(10) && G.flags.collegeDay !== G.day) opts.push(['Riya ko college chhodo', () => this.college()]);
          else if (who === 'meera' && near(POI.seaface.x, POI.seaface.z, 12) && G.flags.dateDay !== G.day) opts.push(['Meera ke saath tehlo', () => this.date()]);
          else if (who === 'kabir' && G.lastCar && !G.lastCar.dead && G.lastCar.hp < G.lastCar.maxHp && Math.hypot(G.lastCar.pos.x - pp.x, G.lastCar.pos.z - pp.z) < 25) opts.push([`Gaadi theek karao (${G.bonds.kabir >= 70 ? 'free' : fmt(500)})`, () => this.repair()]);
          else opts.push(['Baat karo — ' + name, () => this.chat(who)]);
        }
        for (const f of FOOD) if (near(f.x, f.z, 3.2)) opts.push([`${f.name} — khaana ${fmt(60)}`, () => this.eat(f)]);
        if (near(POI.stall.x + 6, POI.stall.z - 2, 3.5) && this.npcs.maa) opts.push(['Maa ka tiffin (free)', () => this.eat({ name: 'Maa ka tiffin', free: true })]);
        if (near(POI.gunshop.x, POI.gunshop.z, 7)) opts.push(['Shastra Bhandar kholo', () => this.gunshop()]);
        if (near(POI.home.x, POI.home.z, 3.2) && !G.missions.active) opts.push(['Ghar mein aaram karo (sona)', () => this.sleep()]);
      }
      if (G.extraOpts) for (const fn of G.extraOpts) { try { for (const op of fn(pp, near, onFoot)) opts.push(op); } catch (e) { console.warn(e); } }
      if (G.venues) for (const op of G.venues.options(pp, near)) opts.push(op);
      if (opts.length) best = opts[0];
    }
    this.current = best;
    G.ui.prompt(best ? best[0] : null);
    if (best && Input.take('interact')) { G.audio?.ui(); best[1](); }
  },
  async talk(lines) {
    G.mode = 'dialogue'; G.ui.cine(true);
    for (const [w, t] of lines) {
      G.ui.showDialogue(w, t); G.dlgAdvance = false; const t0 = performance.now();
      await new Promise((res) => { const iv = setInterval(() => { if (G.dlgAdvance && performance.now() - t0 > 250) { clearInterval(iv); res(); } }, 30); });
      G.dlgAdvance = false; G.audio?.ui();
    }
    G.ui.hideDialogue(); G.ui.cine(false); G.mode = 'play';
  },
  bond(who, n) { G.bonds[who] = Math.max(0, Math.min(100, G.bonds[who] + n)); G.ui.toast(`${{ maa: 'Maa', riya: 'Riya', kabir: 'Kabir', meera: 'Meera' }[who]} ke saath rishta ${n > 0 ? '+' : ''}${n}`, 'bond'); },
  async chat(who) {
    await this.talk([[who, pickLine(who)]]);
    if (!this.talked[who]) { this.talked[who] = true; this.bond(who, 2); }
  },
  async dinner() {
    await G.game.fadeTo(async () => { G.clock += 75; });
    await this.talk([['maa', 'Dal-chawal, baingan ka bharta, aur tere liye extra ghee. Riya, bhai ko achaar de.'], ['riya', 'Bhaiya, aaj college mein kisi ne aapka naam liya… sab darte hain aapse. Main nahi!'], ['arjun', '(muskurate hue) Tu kisi se mat darna, chhutki.']]);
    G.hunger = 100; G.player.hp = G.player.maxHp; G.flags.dinnerDay = G.day; this.talked.maa = true;
    this.bond('maa', 8); G.bonds.riya = Math.min(100, G.bonds.riya + 3);
    G.diary.push('Din ' + G.day + ': Maa ke haath ka khaana. Kuch der ke liye sab normal laga.');
  },
  async college() {
    G.flags.riyaHome = false; this.npcs.riya?.remove(); this.npcs.riya = null;
    const fake = { id: 'college', title: 'Riya ko College Chhodo', blurb: 'College Road tak pahunchao — 10 baje se pehle!', async run(c) {
      const r = c.spawn(new Actor('friend', 'riya', G.player.pos.x + 1.5, G.player.pos.z, { hp: 150 })); r.friendly = true;
      c.failIf(() => r.dead, 'Riya ko chot lag gayi');
      await c.goto(POI.college.x, POI.college.z - 8, 'Riya ko DU College Road pahunchao', { radius: 10 });
      await c.until(() => !G.player.vehicle);
      await c.say('riya', G.bonds.riya > 70 ? 'Thank you bhaiya! Sab dost pooch rahe the "yeh cool banda kaun hai". Bye!' : 'Thanks bhaiya. Shaam ko jaldi aana.');
      G.flags.collegeDay = G.day; G.flags.riyaHome = undefined; G.bonds.riya = Math.min(100, G.bonds.riya + 7); this.talked.riya = true;
      return { cash: 0, respect: 1, msg: 'Riya ke saath rishta +7' };
    } };
    G.missions.start(fake);
    setTimeout(() => { if (!G.missions.active) G.flags.riyaHome = undefined; }, 500);
  },
  async date() {
    await G.game.fadeTo(async () => { G.clock += 60; });
    const b = G.bonds.meera;
    await this.talk(b > 70 ? [['meera', 'Pata hai, jab tum aas paas hote ho, mujhe darr nahi lagta. Ajeeb hai na? Sonapur mein.'], ['arjun', 'Ajeeb nahi. Shayad pehli baar kuch sahi ho raha hai.']] : [['meera', 'Bhutta aur cutting chai — Sonapur ki asli date. Tum bhi kya khaas ho, Rathore.'], ['arjun', 'Agli baar main bill bharunga. Vaada.']]);
    G.flags.dateDay = G.day; this.talked.meera = true; this.bond('meera', 10); G.hunger = Math.min(100, G.hunger + 30);
  },
  repair() {
    const v = G.lastCar; const cost = G.bonds.kabir >= 70 ? 0 : 500;
    if (G.money < cost) { G.ui.toast('Paise kam hain', 'warn'); return; }
    if (cost) G.game.spend(cost);
    v.hp = v.maxHp; v.burn = 0; G.ui.toast('Kabir: "Ekdum naye jaisi! Ab thokna mat."', 'ok'); G.audio?.coin();
  },
  eat(f) {
    if (!f.free) { if (G.money < 60) { G.ui.toast('Paise kam hain', 'warn'); return; } G.game.spend(60); }
    G.hunger = Math.min(100, G.hunger + 45); G.player.hp = Math.min(G.player.maxHp, G.player.hp + 30);
    G.ui.toast(`${f.name}: Mast! Bhookh mit gayi`, 'ok'); G.audio?.coin();
  },
  gunshop() {
    const items = [
      { name: 'Desi Pistol', desc: '12 goli clip · sasti aur bharosemand', price: 2500, owned: () => G.weapons.pistol, buy: () => { G.weapons.pistol = true; G.ammo.pistol += 24; } },
      { name: 'Pistol Goli ×24', desc: 'Pistol ke liye', price: 300, can: () => G.weapons.pistol, buy: () => { G.ammo.pistol += 24; } },
      { name: 'SMG Toofan', desc: G.flags.smgShop ? 'Tez fire · 32 clip' : 'Mission 4 ke baad milegi', price: 15000, can: () => G.flags.smgShop, owned: () => G.weapons.smg, buy: () => { G.weapons.smg = true; G.ammo.smg += 64; } },
      { name: 'SMG Goli ×64', desc: 'SMG ke liye', price: 600, can: () => G.weapons.smg, buy: () => { G.ammo.smg += 64; } },
      { name: 'Dunali Shotgun', desc: '6 cartridge · paas se tabaahi', price: 9000, owned: () => G.weapons.shotgun, buy: () => { G.weapons.shotgun = true; G.ammo.shotgun += 18; } },
      { name: 'Shotgun Cartridge ×18', desc: 'Shotgun ke liye', price: 450, can: () => G.weapons.shotgun, buy: () => { G.ammo.shotgun += 18; } },
      { name: 'Rifle INSAS', desc: G.respect >= 20 || G.flags.smgShop ? 'Lambi range · 30 clip' : 'Respect 20 chahiye', price: 32000, can: () => G.respect >= 20 || G.flags.smgShop, owned: () => G.weapons.rifle, buy: () => { G.weapons.rifle = true; G.ammo.rifle += 60; } },
      { name: 'Rifle Goli ×60', desc: 'Rifle ke liye', price: 900, can: () => G.weapons.rifle, buy: () => { G.ammo.rifle += 60; } },
      { name: 'Bulletproof Jacket', desc: 'Armor 100 — goliyon se bachav', price: 2000, can: () => G.player.armor < 100, buy: () => { G.player.armor = 100; } },
    ];
    G.ui.openShop('Shastra Bhandar', items);
  },
  async sleep() {
    if (G.wanted > 0) { G.ui.toast('Police peeche hai — abhi so nahi sakte', 'warn'); return; }
    await G.game.fadeTo(async () => {
      if (G.clock > H(8)) G.day++;
      G.clock = H(8); G.player.hp = G.player.maxHp; G.stamina = 100 + G.skills.stamina;
    }, 'Subah ho gayi — Din ' + (G.clock > H(8) ? G.day + 1 : G.day));
    if (G.bonds.maa >= 80 && G.hunger < 60) { G.hunger = 80; G.ui.toast('Maa ne nashta rakh diya tha', 'bond'); }
  },
};
export { updateStatic };
