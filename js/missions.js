import { G } from './state.js';
import { Actor } from './actors.js';
import { Vehicle } from './vehicle.js';
import { RoadDriver } from './traffic.js';
import { POI, rp, nearestNode, groundAt, FLY, BRIDGE, ISLAND, R0, STEP } from './city.js';
import { randomLook } from './human.js';
import { fmt } from './ui.js';

class Abort extends Error { }

// ---------------------------------------------------------------- mission runtime
function makeCtx(def) {
  const ctx = {
    def, waits: [], spawned: [], markers: [], fails: [], aborted: false, target: null,
    wait(sec) { return ctx.until(((t0) => () => G.time - t0 >= sec)(G.time), true); },
    until(fn, always = false) {
      if (ctx.aborted) return Promise.reject(new Abort());
      return new Promise((res, rej) => ctx.waits.push({ fn, res, rej, always }));
    },
    async say(who, text) {
      G.mode = 'dialogue'; G.ui.showDialogue(who, text); G.dlgAdvance = false;
      const t0 = G.time;
      try { await ctx.until(() => G.dlgAdvance && G.time - t0 > 0.25, true); }
      finally { G.dlgAdvance = false; G.ui.hideDialogue(); if (!ctx.cineOn) G.mode = 'play'; }
      G.audio?.ui();
    },
    async scene(lines, cam) {
      ctx.cineOn = true; G.ui.cine(true); G.mode = 'dialogue'; if (cam) G.cineCam = cam;
      try { for (const [w, t] of lines) await ctx.say(w, t); }
      finally { ctx.cineOn = false; G.ui.cine(false); G.cineCam = null; G.mode = 'play'; }
    },
    obj(t) { G.ui.objective(t); },
    marker(x, z, color, y) { const m = G.fx.marker(x, z, color, y); ctx.markers.push(m); return m; },
    async goto(x, z, label, o = {}) {
      const r = o.radius || 6; const m = o.noMarker ? null : ctx.marker(x, z, o.color || '#ffb02e');
      ctx.target = { x, z }; if (label) ctx.obj(label);
      await ctx.until(() => {
        const P = G.player; const pp = P.vehicle ? P.vehicle.pos : P.pos;
        if (o.onFoot && P.vehicle) return false; if (o.inCar && !P.vehicle) return false;
        if (o.slow && P.vehicle && Math.abs(P.vehicle.speed) > 6) return false;
        return Math.hypot(pp.x - x, pp.z - z) < r && Math.abs(pp.y - (o.y ?? pp.y)) < 4;
      });
      if (m) m.remove(); ctx.target = null;
    },
    spawn(e) { ctx.spawned.push(e); e.mission = def.id; e.persistent = true; return e; },
    goon(x, z, weapon = 'pistol', o = {}) {
      const g = new Actor(o.boss ? 'boss' : 'goon', o.look || 'goon', x, z, { weapon, hp: o.hp || (weapon === 'fists' ? 70 : 85), hostile: true, accuracy: o.acc ?? 0.42, name: o.name });
      g.activateDist = o.activate ?? 38; g.heading = o.heading ?? Math.random() * 6.28; g.alerted = !!o.alerted;
      if (G.ammo) g.clip = 999;
      return ctx.spawn(g);
    },
    npc(look, x, z, o = {}) { const a = new Actor('npc', look, x, z, { hp: 400, name: o.name }); a.friendly = true; a.lookAtPlayer = true; return ctx.spawn(a); },
    car(type, x, z, h, color) { const v = new Vehicle(type, x, z, h, color); return ctx.spawn(v); },
    failIf(fn, msg) { ctx.fails.push([fn, msg]); },
    allDead(list) { return ctx.until(() => list.every(a => a.dead)); },
    flagGun(on) { G.flags.missionGunfire = on; },
  };
  return ctx;
}

const fmtObj = (n, of) => `(${n}/${of})`;

// ---------------------------------------------------------------- story
const STORY = [
  {
    id: 'm1', title: 'Ghar Wapsi', blurb: 'Paanch saal baad Arjun Sonapur lauta hai. Maa aur Riya intezaar kar rahe hain.', at: POI.station, auto: true,
    async run(c) {
      const P = G.player;
      await c.scene([
        ['arjun', 'Sonapur… paanch saal. Sheher badal gaya, par hawa mein wahi namak hai.'],
        ['phone', 'Maa calling…'],
        ['maa', 'Arjun beta! Station pahunch gaya? Riya ne tere liye rajma banaya hai. Seedha ghar aa jaana — Hill View, Rathore Niwas.'],
        ['arjun', 'Haan Maa, aa raha hoon. Bas ek gaadi dhoondhta hoon.'],
      ], { pos: [P.pos.x + 7, P.pos.y + 3, P.pos.z + 9], look: [P.pos.x, P.pos.y + 1.4, P.pos.z] });
      const car = c.car('sedan', 14, 60, Math.PI / 2, '#d62839'); car.parked = true; car.owned = true;
      c.target = { x: car.pos.x, z: car.pos.z };
      P.heading = G.camYaw = Math.atan2(car.pos.x - P.pos.x, car.pos.z - P.pos.z); G.camPitch = 0.25;
      c.obj('Laal sedan mein baitho (GAADI button / F)');
      const mk = c.marker(car.pos.x, car.pos.z, '#2de2c8');
      await c.until(() => P.vehicle === car || (P.vehicle && P.vehicle !== car));
      mk.remove();
      G.ui.toast('Tip: Minimap pe peeli line GPS hai — use follow karo', 'ok');
      await c.goto(POI.home.x, POI.home.z + 14, 'Ghar jao — Rathore Niwas, Hill View', { radius: 9 });
      const maa = c.npc('maa', POI.home.x - 1.5, POI.home.z - 4), riya = c.npc('riya', POI.home.x + 2, POI.home.z - 3.5);
      await c.goto(POI.home.x, POI.home.z - 1, 'Ghar ke darwaze tak paidal jao', { radius: 3.2, onFoot: true });
      await c.scene([
        ['maa', 'Mera Arjun… itna bada ho gaya. Dubai ne tujhe kamzor kar diya, khaana khata tha ya nahi?'],
        ['riya', 'Bhaiya! Finally! Mujhe St. Xavier mein admission mil gaya, pata hai?'],
        ['arjun', 'Pata hai chhutki. Tere liye ek phone laaya hoon. Aur Maa… Papa ki dukaan ka kya hua?'],
        ['maa', '…Daggun ne sab le liya beta. Tere Papa ne uske aage sar nahi jhukaya — aur us raat woh ghar nahi lautay.'],
        ['maa', 'Police ne kaha accident tha. Inspector Vikram ne file band kar di. Main nahi chahti tu bhi us raste jaaye.'],
        ['arjun', 'Main ladne nahi aaya Maa. Bas tum dono ko sambhalne aaya hoon. …Filhaal.'],
        ['riya', 'Kabir bhaiya ko yaad hai? Unka garage hai ab, Purana Bazaar mein. Aapko pooch rahe the.'],
      ], { pos: [POI.home.x + 5, 2.6, POI.home.z + 7], look: [POI.home.x, 1.5, POI.home.z - 3] });
      G.bonds.maa += 5; G.bonds.riya += 5;
      G.diary.push('Din ' + G.day + ': Paanch saal baad ghar lauta. Maa ki aankhon mein woh purana dar abhi bhi hai.');
      return { cash: 1000, respect: 2 };
    },
  },
  {
    id: 'm2', title: 'Purana Yaar', blurb: 'Kabir ka garage — par Daggun ke aadmi wahan hafta lene aate hain.', at: POI.garage,
    async run(c) {
      const kab = c.npc('kabir', POI.garage.x + 2, POI.garage.z + 3);
      await c.scene([
        ['kabir', 'Abey Arjun! Saale, ek message tak nahi kiya paanch saal mein! Aaja gale lag.'],
        ['arjun', 'Spanner Khan… abhi bhi wahi gande haath. Garage toh mast bana liya.'],
        ['kabir', 'Mast? Har mahine Daggun ke chhokre aate hain — "protection fees". Aaj bhi aane wale hain.'],
        ['kabir', 'Lo… aa gaye. Bhai tu andar chala ja, main sambhal lunga.'],
        ['arjun', 'Tu sambhalega? Tere haath mein toh pana hai. Hat peeche.'],
      ], { pos: [POI.garage.x + 6, 2.5, POI.garage.z - 6], look: [POI.garage.x, 1.4, POI.garage.z + 2] });
      kab.follow = false;
      const g = [c.goon(POI.garage.x - 14, POI.garage.z - 12, 'fists', { alerted: true }), c.goon(POI.garage.x + 10, POI.garage.z - 14, 'fists', { alerted: true }), c.goon(POI.garage.x - 4, POI.garage.z - 18, 'fists', { alerted: true, hp: 100 })];
      c.failIf(() => kab.dead, 'Kabir maara gaya');
      G.flags.noCops = true;
      await c.until(() => { c.obj('Daggun ke gundon ko peeto ' + fmtObj(g.filter(a => a.dead).length, g.length)); return g.every(a => a.dead || a.hp < 25); });
      for (const a of g) if (!a.dead) { a.hostile = false; a.kind = 'ped'; a.bi = 9; a.bj = 11; a.st = 0; a.dir = 1; a.walkSp = 2; a.state = 'flee'; a.stateT = 10; a.threat = { x: G.player.pos.x, z: G.player.pos.z }; }
      G.flags.noCops = false;
      await c.goto(kab.pos.x, kab.pos.z, 'Kabir se baat karo', { radius: 3.5, onFoot: true, noMarker: true });
      await c.scene([
        ['kabir', 'Bhai… tune toh Dubai mein boxing seekh li kya? Ab Daggun ko khabar jaayegi.'],
        ['arjun', 'Jaane de. Mujhe ek cheez chahiye, Kabir. Kuch aisa jo hafta lene waalon ko samjha sake.'],
        ['kabir', '(dheere se) Tere Papa ka purana pistol… unhone mujhe sambhalne diya tha. Le. Aur Shastra Bhandar se goli le lena.'],
        ['kabir', 'Aur haan — race chahiye ho toh garage aa jaana. Sonapur ka sabse tez driver main hoon. Abhi bhi.'],
      ], { pos: [kab.pos.x + 4, 2.3, kab.pos.z - 4], look: [kab.pos.x, 1.4, kab.pos.z] });
      G.weapons.pistol = true; G.ammo.pistol += 48; G.player.setWeapon('pistol');
      G.ui.toast('Desi Pistol mila! WPN button / Q se badlo', 'ok');
      G.bonds.kabir += 12; G.diary.push('Din ' + G.day + ': Kabir ne Papa ka pistol diya. Uske haath kaanp rahe the.');
      return { cash: 1500, respect: 6 };
    },
  },
  {
    id: 'm3', title: 'Pehla Hisaab', blurb: "Daggun ke aadmi Maa ke tiffin stall pe hafta maang rahe hain.", at: { x: POI.stall.x - 30, z: POI.stall.z - 15 },
    locked: () => (G.clock < 8 * 60 || G.clock > 21 * 60) ? 'Subah 8 se raat 9 ke beech' : null,
    async run(c) {
      const S = POI.stall;
      await c.scene([
        ['phone', 'Riya calling…'],
        ['riya', 'Bhaiya jaldi aao! Maa ke stall pe Pappu Patti aur uske aadmi aaye hain — Maa ko dhakka diya!'],
        ['arjun', 'Main aa raha hoon. Maa ko wahan se hatne mat dena.'],
      ]);
      const maa = c.npc('maa', S.x + 10, S.z - 2); maa.lookAtPlayer = false; maa.anim.cower = true;
      const g = [c.goon(S.x - 6, S.z - 12, 'pistol'), c.goon(S.x + 4, S.z - 14, 'pistol'), c.goon(S.x + 16, S.z - 11, 'pistol'), c.goon(S.x - 16, S.z - 16, 'fists')];
      const pappu = c.goon(S.x + 10, S.z - 15, 'pistol', { name: 'Pappu Patti', hp: 120 });
      const pcar = c.car('sports', S.x + 26, rp(12) + 3.1, -Math.PI / 2, '#1a1420'); pcar.noEnter = true;
      c.failIf(() => maa.dead, 'Maa ko chot lag gayi…');
      c.target = { x: S.x, z: S.z - 12 };
      await c.until(() => { const P = G.player; return Math.hypot(P.pos.x - S.x, P.pos.z - S.z) < 45; });
      c.flagGun(true); G.flags.noCops = true;
      await c.scene([['goon', 'Ae hero! Bhau ka area hai. Maal nikaal ya buddhiya ka thela jala denge!'], ['arjun', 'Woh meri Maa hai. Galat dukaan pe aaye ho.']]);
      for (const a of [...g, pappu]) a.alerted = true;
      await c.until(() => { c.obj('Maa ke stall ko bachao ' + fmtObj(g.filter(a => a.dead).length, g.length)); return g.every(a => a.dead) || pappu.dead; });
      if (!pappu.dead) {
        // Pappu flees in his car
        pappu.remove(); pcar.driver = 'ai';
        pcar.ai = new RoadDriver(pcar, Math.floor((pcar.pos.x - R0) / STEP), 12, -1, 0, { mode: 'flee', cruise: 26 }); pcar.hp = 260; pcar.maxHp = 600;
        G.ui.toast('Pappu gaadi lekar bhaag raha hai!', 'warn');
        c.target = pcar.pos;
        c.failIf(() => { const pp = G.player.vehicle ? G.player.vehicle.pos : G.player.pos; return Math.hypot(pp.x - pcar.pos.x, pp.z - pcar.pos.z) > 260; }, 'Pappu bhaag gaya');
        await c.until(() => { c.obj('Pappu ki gaadi ko roko — takkar maaro ya goli'); return pcar.hp <= 0 || pcar.dead; });
        c.fails.length = 1;
        G.ui.toast('Pappu ka khel khatam', 'ok');
      }
      c.target = null; c.flagGun(false); G.flags.noCops = false;
      G.police.setWanted(2);
      await c.until(() => { c.obj('Police se bacho — minimap ke laal-neele se door raho'); return G.wanted === 0; });
      maa.anim.cower = false;
      await c.scene([
        ['phone', 'Maa calling…'],
        ['maa', 'Arjun… tune jo kiya, woh tere Papa bhi karte. Isiliye toh woh chale gaye. Mujhe tera dar hai beta.'],
        ['arjun', 'Maa, ab koi tumhare thele pe haath nahi daalega. Yeh vaada hai.'],
        ['phone', 'Unknown number…'],
        ['daggun', 'Rathore ka ladka… baap jaisi garmi hai. Pappu mera bhatija tha. Sonapur mein naye ho, toh ek salaah — sheher ko sheher ke haal pe chhod do.'],
      ]);
      G.bonds.maa += 10; G.flags.daggunAware = true;
      G.diary.push('Din ' + G.day + ': Maa ke stall pe Daggun ke aadmi. Pehli baar Daggun ki awaaz suni.');
      return { cash: 5000, respect: 12 };
    },
  },
  {
    id: 'm4', title: 'Sach ki Talaash', blurb: 'Sonapur Times ki reporter Meera ke paas Papa ki maut ka sach hai.', at: POI.times,
    async run(c) {
      const T = POI.times;
      const meera = c.npc('meera', T.x + 2, T.z + 2);
      await c.scene([
        ['meera', 'Arjun Rathore? Main Meera Iyer. Teen saal se Daggun ke peeche hoon. Tumhare Papa ki file maine padhi hai.'],
        ['meera', 'Woh accident nahi tha. Daggun ne unhe maarwaya — aur Inspector Vikram Rane ne case dabaya. Har mahine Daggun se paisa leta hai.'],
        ['arjun', 'Saboot?'],
        ['meera', "Daggun ka hisaab-kitaab ek laal ledger mein hai. Kaala Ghoda ke Daggun Logistics godown mein. Wahan se uthana hoga — mere bas ka nahi."],
        ['arjun', 'Tumhare bas ka nahi… mere bas ka hai. Ledger lekar wapas aaunga.'],
      ], { pos: [T.x + 6, 2.4, T.z - 5], look: [T.x, 1.5, T.z + 2] });
      G.flags.metMeera = true; G.bonds.meera = Math.max(G.bonds.meera, 30);
      const W = POI.warehouse;
      await c.goto(W.x - 14, W.z, 'Daggun Logistics godown jao — Kaala Ghoda', { radius: 30, noMarker: true });
      c.flagGun(true); G.flags.noCops = true;
      const g = [c.goon(W.x + 6, W.z - 30, 'pistol'), c.goon(W.x + 10, W.z + 10, 'smg', { hp: 100 }), c.goon(W.x - 8, W.z + 30, 'pistol'), c.goon(W.x + 14, W.z - 6, 'pistol'), c.goon(W.x - 10, W.z - 20, 'fists'), c.goon(W.x + 12, W.z + 34, 'smg', { hp: 100 })];
      const led = { x: W.x + 14, z: W.z + 28 };
      await c.until(() => { c.obj('Godown ke gunde saaf karo ' + fmtObj(g.filter(a => a.dead).length, g.length)); return g.filter(a => !a.dead).length <= 1; });
      await c.goto(led.x, led.z, 'Laal ledger uthao', { radius: 2.5, onFoot: true, color: '#ff3d7f' });
      G.ui.toast('Ledger mil gaya!', 'ok'); G.audio?.coin();
      c.flagGun(false); G.flags.noCops = false; G.police.setWanted(2);
      await c.goto(T.x, T.z, 'Ledger lekar Meera ke paas Sonapur Times jao', { radius: 5 });
      await c.until(() => G.wanted === 0 || G.player.vehicle == null);
      await c.scene([
        ['meera', 'Yeh… yeh toh poora sheher hai. Councillor, port officer… aur yeh dekho: "V.R. — ₹5 lakh — Rathore case band." Vikram Rane.'],
        ['arjun', 'Ab chhapogi?'],
        ['meera', 'Chhapungi. Par Daggun ko pehle pata chal gaya toh woh tumhare parivaar pe aayega. Dhyaan rakhna, Arjun.'],
        ['meera', '…Aur shaam ko Sea Face pe chai peene aa jaana kabhi. Itne dino baad kisi ne meri baat suni hai.'],
      ], { pos: [T.x + 6, 2.4, T.z - 5], look: [T.x, 1.5, T.z + 2] });
      G.bonds.meera += 12; G.flags.smgShop = true;
      G.ui.toast('Shastra Bhandar mein ab SMG Toofan milegi', 'ok');
      G.diary.push('Din ' + G.day + ': Papa ki maut accident nahi thi. Vikram Rane ne ₹5 lakh liye the.');
      return { cash: 8000, respect: 14 };
    },
  },
  {
    id: 'm5', title: 'Riya Gayab', blurb: 'Daggun ka badla — Riya ko college se utha liya gaya.', at: { x: POI.college.x, z: POI.college.z - 10 },
    async run(c) {
      const Cg = POI.college;
      await c.scene([
        ['phone', 'Unknown number…'],
        ['daggun', 'Ledger chura ke hero ban gaya? Teri behen bahut pyaari hai, Arjun. College ke bahar se uthwa liya. Ab dekhte hain kitna tez bhaagta hai.'],
        ['arjun', 'Daggun! Usko haath bhi lagaya toh—'],
        ['daggun', 'Toh kya? Safed van hai. Flyover ki taraf ja rahi hai. Pakad sake toh pakad.'],
      ]);
      // van spawns on the road ahead, heading west then up onto the flyover deck
      const van = c.car('van', Cg.x - 40, rp(5) + 3.1, -Math.PI / 2, '#f4f1ea'); van.driver = 'ai'; van.hp = 900; van.maxHp = 900; van.noEnter = true;
      van.ai = new RoadDriver(van, 2, 5, -1, 0, { mode: 'route', cruise: 21 });
      van.ai.route = [[1, 5], [0, 5], [0, 6], [0, 7]]; for (let i = 1; i < 16; i++) van.ai.route.push([i, 7]);
      const onDamage = van.damage.bind(van);
      van.damage = (d, src) => { onDamage(d, src); if (van.hp < 1) van.hp = 1; };
      c.target = van.pos;
      c.failIf(() => { const pp = G.player.vehicle ? G.player.vehicle.pos : G.player.pos; return Math.hypot(pp.x - van.pos.x, pp.z - van.pos.z) > 300; }, 'Van nazron se nikal gayi');
      G.flags.noCops = true; c.flagGun(true);
      await c.until(() => { c.obj(`Safed van ka peecha karo — takkar maaro! Van: ${Math.round(van.hp / van.maxHp * 100)}%`); if (van.ai.mode === 'route' && !van.ai.route.length) van.ai.mode = 'flee'; return van.hp < van.maxHp * 0.25; });
      c.fails.length = 0;
      van.ai = null; van.driver = null; van.sirenOn = false;
      G.ui.toast('Van ruk gayi!', 'ok');
      const fx = Math.cos(van.heading), fz = -Math.sin(van.heading);
      const g = [c.goon(van.pos.x + fx * 3, van.pos.z + fz * 3, 'pistol', { alerted: true }), c.goon(van.pos.x - fx * 3, van.pos.z - fz * 3, 'smg', { alerted: true }), c.goon(van.pos.x + fx * 3 + 3, van.pos.z + fz * 3, 'pistol', { alerted: true })];
      await c.until(() => { c.obj('Van ke gundon ko khatam karo ' + fmtObj(g.filter(a => a.dead).length, g.length)); return g.every(a => a.dead); });
      const riya = c.spawn(new Actor('friend', 'riya', van.pos.x - Math.sin(van.heading) * 4, van.pos.z - Math.cos(van.heading) * 4, { hp: 150 })); riya.friendly = true;
      c.failIf(() => riya.dead, 'Riya ko goli lag gayi…');
      await c.scene([
        ['riya', 'Bhaiya!! (rote hue) Mujhe laga… mujhe laga main kabhi ghar nahi…'],
        ['arjun', 'Shh. Main hoon na. Koi tujhe kabhi haath nahi lagayega. Chal ghar.'],
      ]);
      c.flagGun(false); G.flags.noCops = false;
      await c.goto(POI.home.x, POI.home.z + 12, 'Riya ko ghar chhodo', { radius: 9 });
      await c.until(() => !G.player.vehicle);
      await c.scene([
        ['maa', 'Riya! Meri bachchi… (gale lagakar) Arjun, bas kar beta. Yeh sheher chhod dete hain.'],
        ['arjun', 'Nahi Maa. Bhaagne se Daggun nahi rukega. Aaj raat sab khatam hoga — Daggun Island pe.'],
        ['riya', 'Bhaiya… wapas aana. Promise.'],
        ['arjun', 'Promise, chhutki.'],
      ], { pos: [POI.home.x + 5, 2.6, POI.home.z + 7], look: [POI.home.x, 1.5, POI.home.z - 3] });
      G.bonds.riya += 15; G.bonds.maa += 5;
      G.diary.push('Din ' + G.day + ': Riya ko Daggun ne utha liya tha. Ab yeh nijji hai.');
      return { cash: 6000, respect: 15 };
    },
  },
  {
    id: 'm6', title: 'Daggun ka Darbaar', blurb: 'Sea Link paar karke Daggun Island — aakhri hisaab.', at: { x: rp(0) + 8, z: BRIDGE.z + 14 },
    locked: () => (G.clock > 5 * 60 && G.clock < 19 * 60) ? 'Sirf raat ko (7 PM ke baad)' : null,
    async run(c) {
      const kab = c.npc('kabir', rp(0) + 6, BRIDGE.z + 18);
      await c.scene([
        ['kabir', 'Socha tha akele jaayega? Le — bulletproof jacket aur ek SMG. Garage ki saari bachat laga di.'],
        ['meera', '(phone pe) Ledger ki copies Delhi bhej di hain. Kal subah Vikram suspend hoga. Par Daggun… woh tumhare haath mein hai, Arjun.'],
        ['arjun', 'Kabir, Maa aur Riya ke paas reh. Aaj Sonapur ka karz utaarna hai.'],
      ], { pos: [rp(0) + 14, 2.6, BRIDGE.z + 24], look: [rp(0) + 6, 1.4, BRIDGE.z + 18] });
      G.weapons.smg = true; G.ammo.smg += 200; G.ammo.pistol += 48; G.player.armor = 100; G.player.setWeapon('smg');
      kab.remove();
      c.flagGun(true); G.flags.noCops = true;
      const gx = ISLAND.x + 118; // gate
      await c.goto(gx + 30, ISLAND.z, 'Sea Link paar karke Daggun Island ke gate pe jao', { radius: 22, noMarker: true });
      const gate = [c.goon(gx + 4, ISLAND.z - 8, 'smg', { activate: 70 }), c.goon(gx + 4, ISLAND.z + 8, 'pistol', { activate: 70 }), c.goon(gx - 10, ISLAND.z - 16, 'pistol', { activate: 70 }), c.goon(gx - 10, ISLAND.z + 16, 'smg', { activate: 70 }), c.goon(gx - 22, ISLAND.z, 'pistol', { activate: 70 })];
      await c.until(() => { c.obj('Gate ke pehredaar ' + fmtObj(gate.filter(a => a.dead).length, gate.length)); return gate.every(a => a.dead); });
      const mx = -1400;
      const vik = c.goon(mx + 10, ISLAND.z - 20, 'pistol', { look: 'vikram', name: 'Vikram Rane', hp: 260, acc: 0.5, activate: 80, boss: true });
      const yard = [c.goon(mx + 30, ISLAND.z + 30, 'smg', { activate: 80 }), c.goon(mx + 40, ISLAND.z - 30, 'pistol', { activate: 80 }), c.goon(mx + 20, ISLAND.z + 10, 'pistol', { activate: 80 }), c.goon(mx + 50, ISLAND.z, 'smg', { activate: 80 })];
      await c.goto(mx + 60, ISLAND.z, 'Mahal ki taraf badho', { radius: 30, noMarker: true });
      await c.scene([['vikram', 'Rathore! Wardi pehen ke maine bahut gunah kiye… par tujhe Daggun tak nahi pahunchne doonga.'], ['arjun', 'Woh ₹5 lakh yaad hain, Inspector? Aaj sood samet chukaoge.']]);
      vik.alerted = true; for (const a of yard) a.alerted = true;
      await c.until(() => { G.ui.boss('INSPECTOR VIKRAM', vik.hp / vik.maxHp); c.obj('Vikram aur uske aadmi ' + fmtObj([vik, ...yard].filter(a => a.dead).length, yard.length + 1)); return vik.dead && yard.filter(a => !a.dead).length === 0; });
      G.ui.boss(null);
      const dg = c.goon(mx - 6, ISLAND.z, 'smg', { look: 'daggun', name: 'Daggun', hp: 1100, acc: 0.55, activate: 90, boss: true, alerted: true });
      await c.scene([
        ['daggun', 'Waah. Suraj Rathore ka beta mere darbaar mein. Tere baap ne bhi yahin khade hokar "na" kaha tha.'],
        ['arjun', 'Aur tune use maar diya. Aaj Sonapur tera "na" sunega, Daggun.'],
        ['daggun', 'Is sheher ko maine banaya hai! Flyover, port, har eent! Tu kaun hota hai?'],
        ['arjun', 'Uska beta. AA JA.'],
      ], { pos: [mx + 12, 3, ISLAND.z + 8], look: [mx - 6, 1.6, ISLAND.z] });
      let wave = false;
      await c.until(() => {
        G.ui.boss('DAGGUN BHAU', dg.hp / dg.maxHp); c.obj('DAGGUN ko khatam karo');
        if (!wave && dg.hp < dg.maxHp * 0.5) { wave = true; G.ui.toast('Daggun: "Aadmiyon! Maaro isse!"', 'warn'); for (let k = 0; k < 4; k++) c.goon(mx + 20 + k * 6, ISLAND.z + (k % 2 ? 30 : -30), k % 2 ? 'smg' : 'pistol', { alerted: true }); }
        return dg.dead;
      });
      G.ui.boss(null); c.flagGun(false); G.flags.noCops = false;
      await c.scene([
        ['arjun', 'Yeh Papa ke liye tha. Aur har us thele waale ke liye jisse tune hafta liya.'],
        ['meera', '(phone pe) Arjun… news aa gayi. Vikram ke ghar CBI. Daggun ka empire gir raha hai. Tum… theek ho?'],
        ['arjun', 'Theek hoon. Maa se kehna, aaj raat ka khaana main banaunga.'],
        ['maa', '(phone pe) Bas ghar aa ja beta. Tere Papa ko tujh pe garv hota.'],
      ], { pos: [mx + 16, 4, ISLAND.z - 10], look: [mx - 6, 1.4, ISLAND.z] });
      G.bonds.maa += 10; G.bonds.riya += 10; G.bonds.kabir += 10; G.bonds.meera += 10; G.flags.storyDone = true;
      G.diary.push('Din ' + G.day + ': Daggun khatam. Sonapur saans le raha hai. Papa, aapka hisaab chuk gaya.');
      return { cash: 50000, respect: 40, final: true };
    },
  },
];

// ---------------------------------------------------------------- side jobs
const RACE_PTS = [[rp(9), rp(10)], [rp(9), rp(7)], [rp(12), rp(7)], [rp(12), rp(12)], [rp(14), rp(12)], [rp(14), rp(14)], [rp(10), rp(14)], [rp(10), rp(11)]];
const DEST_POIS = ['station', 'home', 'hospital', 'police', 'times', 'college', 'garage', 'stall', 'seaface', 'docks', 'gunshop'];
const SIDE = [
  {
    id: 'race', title: 'Kabir ki Street Race', blurb: 'Purana Bazaar ke checkpoint 85 second mein. Driving skill badhegi.', at: { x: rp(9) + 12, z: rp(11) + 6 },
    locked: () => !STORY[1].done ? 'Mission "Purana Yaar" ke baad' : null,
    async run(c) {
      await c.scene([['kabir', 'Race? Chal! Laal-peele checkpoints follow kar. 85 second. Haara toh garage ki safai tu karega.']]);
      if (!G.player.vehicle) { const v = c.car('sports', rp(9) + 6, rp(11) - 4, Math.PI, '#ffb02e'); v.owned = true; G.ui.toast('Kabir ne sports car di — baitho', 'ok'); c.target = { x: v.pos.x, z: v.pos.z }; c.obj('Sports car mein baitho'); await c.until(() => !!G.player.vehicle); }
      for (let k = 3; k > 0; k--) { G.ui.banner('', String(k), '', false, 0.8); G.audio?.ui(); await c.wait(0.8); }
      G.ui.banner('', 'GO!', '', false, 0.8);
      const t0 = G.time; const lim = 85;
      c.failIf(() => G.time - t0 > lim, 'Time khatam!');
      c.failIf(() => !G.player.vehicle, 'Gaadi chhod di');
      for (let i = 0; i < RACE_PTS.length; i++) {
        const [x, z] = RACE_PTS[i];
        const p = c.goto(x, z, `Checkpoint ${i + 1}/${RACE_PTS.length}`, { radius: 12, color: i === RACE_PTS.length - 1 ? '#ff3d7f' : '#ffb02e' });
        const tick = setInterval(() => G.ui.timer(lim - (G.time - t0)), 100);
        try { await p; } finally { clearInterval(tick); }
        G.audio?.coin();
      }
      G.ui.timer(null); const tt = G.time - t0;
      G.skills.driving = Math.min(100, G.skills.driving + 5); G.bonds.kabir += 4;
      await c.scene([['kabir', `${tt.toFixed(1)} second! ${tt < 70 ? 'Bhai tu toh Sonapur ka Schumacher hai.' : 'Theek hai, theek hai. Agli baar main jeetunga.'}`]]);
      return { cash: tt < 70 ? 4000 : 2500, respect: 2 };
    },
  },
  {
    id: 'taxi', title: 'Sonapur Taxi', blurb: 'Kisi bhi peeli-kaali taxi mein baitho aur sawari pahunchao.', startHere: true,
    locked: () => !(G.player.vehicle && G.player.vehicle.type === 'taxi') ? 'Pehle taxi mein baitho' : null,
    async run(c) {
      const P = G.player; const v = P.vehicle;
      c.failIf(() => P.vehicle !== v || v.dead, 'Taxi chhod di');
      // pickup
      let px, pz; for (let k = 0; k < 20; k++) { const [ni, nj] = nearestNode(v.pos.x + (Math.random() - 0.5) * 400, v.pos.z + (Math.random() - 0.5) * 400); const ii = Math.min(14, ni); px = rp(ii) + 60; pz = rp(nj) + 12.6; if (Math.hypot(px - v.pos.x, pz - v.pos.z) > 90 && Math.abs(pz - FLY.z) > 20) break; }
      const pax = c.npc(randomLook(Math.random() * 1e6 | 0), px, pz); pax.lookAtPlayer = true;
      await c.goto(px, pz - 4, 'Sawari ko utha lo', { radius: 8, slow: true });
      pax.remove();
      const key = DEST_POIS[Math.floor(Math.random() * DEST_POIS.length)]; const D = POI[key];
      const dist = Math.hypot(D.x - v.pos.x, D.z - v.pos.z); const lim = 20 + dist / 9; const t0 = G.time;
      G.ui.toast('Sawari: "' + D.name + ' chalo bhaiya, jaldi!"', 'ok');
      c.failIf(() => G.time - t0 > lim, 'Sawari late ho gayi, utar gayi');
      const tick = setInterval(() => G.ui.timer(lim - (G.time - t0)), 100);
      try { await c.goto(D.x, D.z, 'Pahunchao: ' + D.name, { radius: 14, slow: true }); } finally { clearInterval(tick); G.ui.timer(null); }
      const fare = Math.round(150 + dist * 1.2 + Math.max(0, lim - (G.time - t0)) * 8);
      return { cash: fare, respect: 1, quiet: true, msg: 'Kiraya + tip: ' + fmt(fare) };
    },
  },
  {
    id: 'hafta', title: 'Hafta Wasooli Todo', blurb: 'Daggun ke aadmi bazaar mein dukaandaron ko loot rahe hain.', at: { x: rp(10) + 40, z: rp(13) + 3 },
    locked: () => !STORY[2].done ? 'Mission "Pehla Hisaab" ke baad' : (G.flags.storyDone ? 'Daggun ka raaj khatam — bazaar ab shaant hai' : null),
    async run(c) {
      const x = rp(10) + 40, z = rp(13);
      c.flagGun(true); G.flags.noCops = true;
      const g = [c.goon(x - 8, z - 2, 'pistol', { alerted: true }), c.goon(x + 6, z + 3, 'fists', { alerted: true }), c.goon(x + 14, z - 4, 'pistol', { alerted: true }), c.goon(x - 16, z + 4, 'smg', { alerted: true })];
      await c.until(() => { c.obj('Wasooli gang ' + fmtObj(g.filter(a => a.dead).length, g.length)); return g.every(a => a.dead); });
      c.flagGun(false); G.flags.noCops = false;
      return { cash: 2000, respect: 4, msg: 'Dukaandaaron ne dua di' };
    },
  },
  { id: 'dinner', title: 'Maa ke saath Khaana', blurb: 'Raat 7–11 ke beech ghar jao. Maa khush, pet bhara, health full.', at: POI.home, locked: () => (G.clock < 19 * 60 || G.clock > 23 * 60) ? 'Raat 7 se 11 ke beech' : (G.flags.dinnerDay === G.day ? 'Aaj kha liya' : null), viaLife: true },
  { id: 'college', title: 'Riya ko College Chhodo', blurb: 'Subah 7–10 ke beech ghar se Riya ko St. Xavier pahunchao.', at: POI.home, locked: () => (G.clock < 7 * 60 || G.clock > 10 * 60) ? 'Subah 7 se 10 ke beech' : (G.flags.collegeDay === G.day ? 'Aaj chhod diya' : null), viaLife: true },
  { id: 'date', title: 'Meera ke saath Sea Face', blurb: 'Shaam 5–10 ke beech Sea Face pe chai aur samandar.', at: POI.seaface, locked: () => !G.flags.metMeera ? 'Pehle Meera se milo' : (G.clock < 17 * 60 || G.clock > 22 * 60) ? 'Shaam 5 se raat 10' : (G.flags.dateDay === G.day ? 'Aaj mil liye' : null), viaLife: true },
];

// ---------------------------------------------------------------- manager
export const Missions = {
  story: STORY, side: SIDE, storyIdx: 0, active: null, startMarkers: new Map(),
  current() { return STORY[this.storyIdx]; },
  target() { const a = this.active; return a && a.target ? { x: a.target.x, z: a.target.z } : null; },
  blips() {
    const out = [];
    const t = this.target(); if (t) out.push({ x: t.x, z: t.z, c: '#ffb02e', s: 5, edge: true });
    if (!this.active) {
      const m = this.current(); if (m && !m.locked?.()) out.push({ x: m.at.x, z: m.at.z, c: '#ffb02e', s: 5, edge: true, icon: '!', label: m.title });
      for (const j of SIDE) if (j.at && !j.locked?.() && !j.viaLife) out.push({ x: j.at.x, z: j.at.z, c: '#ff8ad8', s: 3.5, icon: '$' });
    }
    return out;
  },
  start(def) {
    if (this.active) { G.ui.toast('Pehle chalu kaam khatam karo', 'warn'); return; }
    if (def.locked && def.locked()) { G.ui.toast(def.locked(), 'warn'); return; }
    const c = makeCtx(def); this.active = c; this.clearStartMarkers();
    if (!def.quiet && def.id !== 'taxi') G.ui.banner(STORY.includes(def) ? 'MISSION ' + (STORY.indexOf(def) + 1) : 'KAAM', def.title, def.blurb, false, 3.4);
    G.audio?.ui('win');
    def.run(c).then((res) => this.complete(c, res)).catch((e) => { if (!(e instanceof Abort)) { console.error(e); this.cleanup(c); this.active = null; } });
  },
  complete(c, res = {}) {
    const def = c.def; this.cleanup(c); this.active = null;
    if (res.cash) G.game.addMoney(res.cash, true);
    G.respect = Math.min(100, G.respect + (res.respect || 0));
    def.count = (def.count || 0) + 1;
    for (const k in G.bonds) G.bonds[k] = Math.min(100, Math.max(0, G.bonds[k]));
    if (STORY.includes(def)) { def.done = true; this.storyIdx = STORY.indexOf(def) + 1; G.stats.missions++; }
    G.audio?.ui('win');
    if (res.final) G.ui.banner('KAHANI POORI', 'SONAPUR AAZAAD', 'Daggun ka raaj khatam. Sheher ab aapka hai — free roam jaari rakho.', false, 7);
    else G.ui.banner(STORY.includes(def) ? 'MISSION POORA' : 'KAAM POORA', def.title, (res.cash ? '+' + fmt(res.cash) : '') + (res.respect ? '   Izzat +' + res.respect : '') + (res.msg ? '   ' + res.msg : ''), false, 3.6);
    if (this.storyIdx < STORY.length && STORY.includes(def)) setTimeout(() => G.ui.toast('Agla mission: ' + STORY[this.storyIdx].title + ' — Phone > Kahani', 'ok'), 4200);
  },
  fail(msg) {
    const c = this.active; if (!c) return; this.abort(c);
    G.ui.banner('MISSION FAIL', msg || 'Mission fail', 'Mission ki jagah wapas jaakar dobara try karo', true, 3.6); G.audio?.ui('fail');
  },
  abort(c) {
    c.aborted = true; for (const w of c.waits) w.rej(new Abort()); c.waits = [];
    this.cleanup(c); this.active = null;
  },
  cleanup(c) {
    for (const e of c.spawned) { if (e === G.player.vehicle) { e.mission = null; continue; } if (e.remove) e.remove(); }
    for (const m of c.markers) m.remove();
    G.ui.objective(null); G.ui.timer(null); G.ui.boss(null); G.ui.cine(false); G.ui.hideDialogue();
    G.cineCam = null; G.flags.missionGunfire = false; G.flags.noCops = false; if (G.mode === 'dialogue') G.mode = 'play';
  },
  clearStartMarkers() { for (const [, m] of this.startMarkers) m.remove(); this.startMarkers.clear(); },
  update(dt) {
    const c = this.active;
    if (c) {
      for (const [fn, msg] of c.fails) if (G.mode === 'play' && fn()) { this.fail(msg); return; }
      const ws = c.waits; c.waits = [];
      for (const w of ws) { let ok = false; if (G.mode === 'play' || w.always) { try { ok = w.fn(); } catch (e) { ok = false; } } if (ok) w.res(); else c.waits.push(w); }
      return;
    }
    if (G.mode !== 'play') return;
    // start markers
    const want = [];
    const m = this.current(); if (m && !m.auto && !m.locked?.()) want.push(m);
    for (const j of SIDE) if (j.at && !j.locked?.() && !j.viaLife) want.push(j);
    for (const [id, mk] of this.startMarkers) if (!want.some(w => w.id === id)) { mk.remove(); this.startMarkers.delete(id); }
    const P = G.player, pp = P.vehicle ? P.vehicle.pos : P.pos;
    for (const d of want) {
      if (!this.startMarkers.has(d.id)) this.startMarkers.set(d.id, G.fx.marker(d.at.x, d.at.z, STORY.includes(d) ? '#ffb02e' : '#ff8ad8'));
      if (Math.hypot(pp.x - d.at.x, pp.z - d.at.z) < 5 && !(P.vehicle && Math.abs(P.vehicle.speed) > 8) && G.wanted === 0) { this.start(d); return; }
      else if (Math.hypot(pp.x - d.at.x, pp.z - d.at.z) < 5 && G.wanted > 0 && !this.wantedTold) { this.wantedTold = true; G.ui.toast('Pehle police se peecha chhudao', 'warn'); setTimeout(() => this.wantedTold = false, 4000); }
    }
  },
};
