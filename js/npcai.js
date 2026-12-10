// AI NPCs: walk up to anyone (raahgir, dukaandar, chaiwala, traffic police...) and talk.
// Preset chips + free typing. Replies come from an LLM (Gemini / Groq / OpenAI / OpenRouter)
// using the player's own API key, stored only on this device (localStorage). Without a key,
// a small offline Hinglish brain answers so the feature still works.
import { G } from './state.js';
import { PLACES } from './places.js';

const KEY = 'dilli_ai_cfg';
export const PROVIDERS = {
  gemini: { name: 'Google Gemini (free tier)', model: 'gemini-flash-latest', url: 'https://generativelanguage.googleapis.com/v1beta' },
  groq: { name: 'Groq', model: 'openai/gpt-oss-20b', url: 'https://api.groq.com/openai/v1' },
  openai: { name: 'OpenAI', model: 'gpt-6-luna', url: 'https://api.openai.com/v1' },
  openrouter: { name: 'OpenRouter', model: 'google/gemini-flash-latest', url: 'https://openrouter.ai/api/v1' },
};
export function aiCfg() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
export function saveCfg(c) { localStorage.setItem(KEY, JSON.stringify(c)); }
export const aiOn = () => !!aiCfg().key;

// ------------------------------------------------------------------ persona
const NAMES_M = ['Ramesh', 'Suresh', 'Rajesh', 'Mukesh', 'Pappu', 'Sonu', 'Monu', 'Vikas', 'Amit', 'Rohit', 'Deepak', 'Harish', 'Gurpreet', 'Imran', 'Salim', 'Raju', 'Bittu', 'Sanjay', 'Naresh', 'Kamal', 'Ashok', 'Manoj', 'Ravi', 'Arif'];
const NAMES_F = ['Sunita', 'Pooja', 'Neha', 'Priya', 'Kavita', 'Anjali', 'Rekha', 'Simran', 'Shabnam', 'Geeta', 'Nisha', 'Meenu', 'Ritu', 'Seema'];
const SURN = ['Sharma', 'Verma', 'Gupta', 'Singh', 'Yadav', 'Chauhan', 'Khan', 'Arora', 'Malhotra', 'Bansal', 'Jain', 'Tiwari', 'Rawat', 'Saini'];
export const ROLES = {
  raahgir: 'aam Sonapurwala raahgir jo apne kaam se ja raha hai',
  uncle: 'retired Sonapur uncle (60+ saal), chai aur akhbaar ke shaukeen, politics aur purani Sonapur ki baatein karte ho',
  aunty: 'mohalle ki aunty, thodi gossip pasand, bachchon aur mehngai ki baat karti ho',
  student: 'DU college student, exams, crush, part-time job aur metro ki baatein',
  dukaandar: 'dukaandar — apni dukaan ka saamaan bechte ho, mol-bhaav karte ho, customer ko "bhaiya/ji" bolte ho',
  chaiwala: 'chai ki tapri wala — "cutting chai ₹15", bun-maska, mathri; sabki khabar rakhte ho',
  golgappewala: 'golgappe/chaat ka thela wala — "bhaiya teekha ya meetha?", ₹40 ki 6 puchke, aloo tikki ₹60',
  traffic: 'Sonapur Traffic Police havaldaar — challan, helmet, seat belt, red light, lane ki baat karte ho, thode sakht par imaandaar',
  police: 'Sonapur Police beat constable — patrolling, shaq, FIR, "kya chal raha hai yahan?"',
  delivery: 'Zaika food delivery rider — jaldi mein ho, rating chahiye',
  driver: 'Savaari cab/auto driver — raaste, traffic, CNG ki keemat ki baat',
  elder_reader: 'buzurg jo akhbaar padh rahe hain, aaj ki khabron par apni raay dete ho',
};
function seededName(a) {
  const f = a.h?.look?.g === 'f'; const r = (a.id * 2654435761 >>> 0) / 4294967296;
  const n = (f ? NAMES_F : NAMES_M)[Math.floor(r * (f ? NAMES_F.length : NAMES_M.length))];
  return n + ' ' + SURN[Math.floor((r * 97) % 1 * SURN.length)];
}
export function personaOf(a) {
  if (a.persona) return a.persona;
  const L = a.h?.look || {};
  let role = a.role;
  if (!role) role = a.lookKey === 'cop' ? 'police' : L.g === 'f' ? (Math.random() < 0.5 ? 'aunty' : 'student') : (L.hc && /#[89ab]/i.test(L.hc) ? 'uncle' : (Math.random() < 0.35 ? 'student' : 'raahgir'));
  a.role = role;
  const mood = ['khush', 'normal', 'thaka hua', 'jaldi mein', 'mazaakiya', 'chidchida'][Math.floor(Math.random() * 6)];
  a.persona = { name: a.name || seededName(a), role, mood, mem: [], extra: a.personaExtra || '' };
  return a.persona;
}
function area(x, z) {
  let best = null, bd = 1e9; for (const p of PLACES) { const d = Math.hypot(p.at.x - x, p.at.z - z); if (d < bd) { bd = d; best = p; } }
  return best ? (bd < 900 ? best.area : best.area + ' ke aas-paas') : 'Sonapur';
}
function clockStr() { const m = Math.floor(G.clock) % 1440; const h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'subah' : h < 17 ? 'dopahar' : h < 20 ? 'shaam' : 'raat'}`; }
function systemPrompt(a) {
  const p = personaOf(a); const W = G.weather || {}; const temp = W.live?.temp;
  return `Tum "Sonapur GTA" game ke andar ek asli insaan jaise NPC ho. Naam: ${p.name}. Kirdaar: ${ROLES[p.role] || p.role}. ${p.extra}
Abhi ka mood: ${p.mood}. Jagah: ${area(a.pos.x, a.pos.z)}, Sonapur. Samay: ${clockStr()}, Din ${G.day}. Mausam: ${W.label || 'saaf'}${temp != null ? `, ${Math.round(temp)}°C` : ''}.
Player ka naam Arjun hai (Model Colony ka ladka). ${G.wanted ? `Arjun ke peeche police padi hai (${G.wanted} star) — tum thode ghabraaye ho.` : ''}
Niyam: Hamesha Hinglish (Roman Hindi + thodi English) mein, Sonapur wale lehje mein, 1-2 chhote vakya (max 35 shabd). Apne kirdaar mein raho, kabhi mat bolo ki tum AI/bot/game character ho. Galiyaan, nafrat ya 18+ baatein mat karo; agar player badtameezi kare to naraaz ho jao.
Sirf JSON lautao: {"reply":"...","mood":"khush|normal|gussa|darr","action":"none|walk_away|call_police|give_discount|follow_me"}`;
}

// ------------------------------------------------------------------ LLM call
async function callLLM(a, userText) {
  const c = aiCfg(); const P = PROVIDERS[c.prov || 'gemini']; const model = c.model || P.model; const p = personaOf(a);
  const hist = p.mem.slice(-10);
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 20000);
  try {
    let text = '';
    if ((c.prov || 'gemini') === 'gemini') {
      const body = { systemInstruction: { parts: [{ text: systemPrompt(a) }] }, contents: [...hist.map(m => ({ role: m.r === 'u' ? 'user' : 'model', parts: [{ text: m.t }] })), { role: 'user', parts: [{ text: userText }] }], generationConfig: { temperature: 0.95, maxOutputTokens: 300, responseMimeType: 'application/json' } };
      const r = await fetch(`${P.url}/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': c.key }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 160));
      const j = await r.json(); text = j.candidates?.[0]?.content?.parts?.map(x => x.text).join('') || '';
    } else {
      const base = c.url || P.url;
      const body = { model, temperature: 0.95, max_tokens: 300, messages: [{ role: 'system', content: systemPrompt(a) }, ...hist.map(m => ({ role: m.r === 'u' ? 'user' : 'assistant', content: m.t })), { role: 'user', content: userText }] };
      if (c.prov !== 'groq') body.response_format = { type: 'json_object' };
      const r = await fetch(`${base}/chat/completions`, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + c.key }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 160));
      const j = await r.json(); text = j.choices?.[0]?.message?.content || '';
    }
    return parseReply(text);
  } finally { clearTimeout(to); }
}
function parseReply(text) {
  const m = text.match(/\{[\s\S]*\}/);
  if (m) { try { const o = JSON.parse(m[0]); if (o.reply) return { reply: String(o.reply).slice(0, 400), mood: o.mood || 'normal', action: o.action || 'none' }; } catch (e) { /* fall through */ } }
  return { reply: text.replace(/[{}"]/g, '').slice(0, 300) || '...', mood: 'normal', action: 'none' };
}

// ------------------------------------------------------------------ offline brain (no key)
const OFF = {
  hello: { raahgir: ['Namaste bhai! Bolo, kya kaam hai?', 'Haan ji? Jaldi bolo, metro pakadni hai.'], uncle: ['Jeete raho beta! Aao, chai piyoge?', 'Arre aao beta, aaj ka akhbaar dekha? Mehngai aasmaan chhoo rahi hai.'], aunty: ['Haan beta, kiske ghar se ho tum?', 'Namaste beta! Mummy kaisi hain?'], student: ['Hey bro! Kya scene hai?', 'Hi! College Road ja rahe ho kya?'], dukaandar: ['Aao bhaiya, kya chahiye? Sab milega, sahi rate pe!', 'Aaiye ji, aaj naya maal aaya hai.'], chaiwala: ['Aao bhaiya, ek cutting chai? ₹15 ki.', 'Garam chai taiyaar hai, saath mein bun-maska?'], golgappewala: ['Aao bhaiya! Teekha ya meetha pani?', 'Golgappe khaoge? 6 ke ₹40!'], traffic: ['Haan ji, helmet kahaan hai aapka?', 'Line mein chalo bhai, red light pe ruka karo.'], police: ['Haan bhai, kya chal raha hai? Sab theek?', 'Idhar kya kar rahe ho itni raat ko?'] },
  way: ['Seedha jaake chauraahe se left le lo, phir kisi se bhi pooch lena.', 'Arre metro le lo bhai, Sonapur ka traffic kaun jheley!', 'GPS laga lo phone mein, main bhi naya hoon idhar.'],
  food: ['Raat ko chauraahe pe golgappe wale ke paas jao, mast milte hain.', 'Subah tapri ki chai aur paranthe — Sonapur ka asli swaad yahi hai!', 'Zaika app se mangwa lo bhai, 20 minute mein aa jayega.'],
  how: ['Bas bhai, chal raha hai. Mehngai maar rahi hai.', 'Badhiya! Aaj mausam bhi accha hai.', 'Theek hoon ji, aap sunao?'],
  bye: ['Chalo bhai, milte hain!', 'Theek hai ji, dhyaan se jaana.', 'Ok bye, phir milenge!'],
  rude: ['Tameez se baat karo, samjhe?', 'Dimaag kharab hai kya? Chalo niklo yahan se!'],
  def: ['Accha? Hmm... sahi baat hai bhai.', 'Arre ye to mujhe nahi pata, kisi aur se poocho.', 'Haha, tum bhi na! Aur sunao?', 'Dekho bhai, Sonapur hai — yahan sab kuch hota hai.'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function offline(a, t) {
  const p = personaOf(a); const s = t.toLowerCase();
  if (/kutt|kamin|saal[ae]|bc\b|mc\b|chutiy|idiot|stupid|bewakoof/.test(s)) return { reply: pick(OFF.rude), mood: 'gussa', action: Math.random() < 0.3 ? 'walk_away' : 'none' };
  if (/namaste|hello|hi\b|hey|ram ram|salaam|sat sri/.test(s)) return { reply: pick(OFF.hello[p.role] || OFF.hello.raahgir), mood: 'khush', action: 'none' };
  if (/raasta|kahan|kidhar|address|jaana|metro|station/.test(s)) return { reply: pick(OFF.way), mood: 'normal', action: 'none' };
  if (/khaan|bhook|food|chai|golgapp|chaat|momo/.test(s)) return { reply: pick(OFF.food), mood: 'khush', action: 'none' };
  if (/haal|kaise|kya chal|sab theek/.test(s)) return { reply: pick(OFF.how), mood: 'normal', action: 'none' };
  if (/bye|chalta|alvida|milte/.test(s)) return { reply: pick(OFF.bye), mood: 'normal', action: 'none' };
  if (/discount|sasta|kam kar|mol/.test(s) && p.role === 'dukaandar') return { reply: 'Chalo aapke liye 10% kam kar deta hoon, par kisi ko batana mat!', mood: 'khush', action: 'give_discount' };
  return { reply: pick(OFF.def), mood: 'normal', action: 'none' };
}

// ------------------------------------------------------------------ chat UI
const CSS = `
#npcchat{position:fixed;left:50%;bottom:calc(10px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(560px,94vw);max-height:62vh;display:flex;flex-direction:column;background:rgba(12,14,20,.95);border:1px solid #ffffff22;border-radius:16px;z-index:60;color:#eee;font:14px system-ui,sans-serif;box-shadow:0 10px 40px #000a}
#npcchat header{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid #ffffff14}
#npcchat header b{font-size:15px}#npcchat header small{opacity:.65;display:block;font-size:11px}
#npcchat header .x{margin-left:auto;background:#ffffff14;border:0;color:#fff;border-radius:8px;padding:6px 10px;font-size:13px}
#npcchat .av{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;background:#ff6b35}
#npcchat .msgs{flex:1;overflow:auto;padding:10px 12px;display:flex;flex-direction:column;gap:6px;min-height:90px}
#npcchat .m{max-width:82%;padding:7px 10px;border-radius:12px;line-height:1.35}
#npcchat .m.u{align-self:flex-end;background:#2d7ff9}#npcchat .m.n{align-self:flex-start;background:#ffffff14}
#npcchat .m.t{opacity:.6;font-style:normal}
#npcchat .chips{display:flex;gap:6px;overflow-x:auto;padding:0 12px 8px}#npcchat .chips button{flex:none;background:#ffffff12;border:1px solid #ffffff22;color:#fff;border-radius:999px;padding:6px 11px;font-size:12.5px}
#npcchat form{display:flex;gap:6px;padding:0 12px 12px}#npcchat input{flex:1;min-width:0;background:#000;border:1px solid #ffffff30;color:#fff;border-radius:10px;padding:10px;font-size:15px}
#npcchat form button{background:#ff6b35;border:0;color:#fff;border-radius:10px;padding:0 14px;font-weight:700}
#npcchat .hint{font-size:11px;opacity:.55;padding:0 12px 8px}
`;
let el = null, cur = null, busy = false;
const ROLE_LABEL = { raahgir: 'Raahgir', uncle: 'Uncle ji', aunty: 'Aunty ji', student: 'College student', dukaandar: 'Dukaandar', chaiwala: 'Chaiwala', golgappewala: 'Golgappe wala', traffic: 'Traffic Police', police: 'Sonapur Police', delivery: 'Delivery rider', driver: 'Driver', elder_reader: 'Uncle ji (akhbaar)' };
const CHIPS = { def: ['Namaste ji!', 'Kya haal hai?', 'Yahan khaane ko kya accha milta hai?', 'Gandhi Park ka raasta?', 'Aaj mausam kaisa hai?', 'Chalo bye!'], dukaandar: ['Namaste bhaiya!', 'Kya kya milta hai?', 'Thoda discount do na', 'Kitne ka hai?', 'Chalo bye!'], traffic: ['Namaste sir!', 'Challan kitne ka hai?', 'Raasta batao sir', 'Sorry sir, galti ho gayi'], police: ['Namaste sir!', 'Sab theek hai sir', 'FIR kahan likhwaun?', 'Koi gadbad?'], chaiwala: ['Ek cutting dena!', 'Aaj ki taaza khabar?', 'Kitne ki chai?'], golgappewala: ['Bhaiya teekha banana!', 'Ek plate aur', 'Kitne hue?'], uncle: ['Namaste uncle ji!', 'Aaj akhbaar mein kya hai?', 'Sadar Bazaar kaisi thi?', 'Chalo uncle, chalta hoon'] };
function ensure() {
  if (el) return el;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  el = document.createElement('div'); el.id = 'npcchat'; el.style.display = 'none'; document.body.appendChild(el); return el;
}
function addMsg(cls, text) { const m = document.createElement('div'); m.className = 'm ' + cls; m.textContent = text; const box = el.querySelector('.msgs'); box.appendChild(m); box.scrollTop = 1e6; return m; }
export function closeChat() {
  if (!el || el.style.display === 'none') return; el.style.display = 'none';
  if (cur) { cur.chatting = false; cur.anim.wave = false; if (cur.onChatEnd) cur.onChatEnd(); }
  cur = null; G.paused = el._wasPaused || false; G.npcChat = false;
}
export function openChat(a) {
  ensure(); const p = personaOf(a); cur = a; a.chatting = true; G.npcChat = true;
  el._wasPaused = G.paused; G.paused = true;
  const chips = CHIPS[p.role] || CHIPS[p.role === 'elder_reader' ? 'uncle' : 'def'] || CHIPS.def;
  el.innerHTML = `<header><div class="av">${p.name[0]}</div><div><b>${p.name}</b><small>${ROLE_LABEL[p.role] || p.role} · ${aiOn() ? 'AI se jawab' : 'Offline jawab (AI key daalo phone → AI Settings)'}</small></div><button class="x">Bye</button></header>
    <div class="msgs"></div><div class="chips">${a.onBuy ? '<button class="buy" style="background:#ffd166;color:#111">Kharido 🛒</button>' : ''}${chips.map(c => `<button>${c}</button>`).join('')}</div>
    <form><input type="text" maxlength="200" placeholder="Kuch bhi likho… (Hinglish/English)" enterkeyhint="send"><button>Bhejo</button></form>`;
  el.style.display = 'flex';
  for (const m of p.mem.slice(-6)) addMsg(m.r === 'u' ? 'u' : 'n', m.t);
  el.querySelector('.x').onclick = () => closeChat();
  el.querySelectorAll('.chips button').forEach(b => b.onclick = b.classList.contains('buy') ? () => { const f = a.onBuy; closeChat(); f(); } : () => send(b.textContent));
  const inp = el.querySelector('input');
  el.querySelector('form').onsubmit = (e) => { e.preventDefault(); const t = inp.value.trim(); if (t) { inp.value = ''; send(t); } };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeChat(); e.stopPropagation(); });
  if (!p.mem.length) { if (a.greet) { addMsg('n', a.greet); p.mem.push({ r: 'n', t: a.greet }); } else send('Namaste ji!', true); }
  if (!matchMedia('(pointer:coarse)').matches) setTimeout(() => inp.focus(), 50);
}
async function send(text, silent = false) {
  if (busy || !cur) return; const a = cur; const p = personaOf(a); busy = true;
  if (!silent) addMsg('u', text);
  const typing = addMsg('n t', `${p.name.split(' ')[0]} likh rahe hain…`);
  let res;
  if (aiOn()) { try { res = await callLLM(a, text); } catch (e) { console.warn('AI', e); res = offline(a, text); res.reply += ' '; G.ui?.toast('AI jawab nahi mila (key/model check karo) — offline jawab', 'warn'); } }
  else { await new Promise(r => setTimeout(r, 450 + Math.random() * 500)); res = offline(a, text); }
  typing.remove(); if (cur !== a) { busy = false; return; }
  addMsg('n', res.reply);
  p.mem.push({ r: 'u', t: text }, { r: 'n', t: res.reply }); if (p.mem.length > 24) p.mem.splice(0, p.mem.length - 24);
  p.mood = res.mood || p.mood; a.anim.wave = true;
  busy = false;
  if (a.onChatAction) a.onChatAction(res.action, res);
  if (res.action === 'walk_away') { setTimeout(() => { closeChat(); a.state = 'walk'; a.stateT = 10; }, 1400); }
  else if (res.action === 'call_police') { setTimeout(() => { closeChat(); G.wanted = Math.max(G.wanted || 0, 1); G.ui?.toast(`${p.name} ne police bula li!`, 'warn'); }, 1200); }
  else if (res.action === 'give_discount') { G.flags.discount = { id: a.id, t: G.time }; G.ui?.toast('Dukaandar ne 10% discount de diya', 'ok'); }
  else if (res.action === 'follow_me') { G.ui?.toast(`${p.name}: "Aao mere saath"`, 'call'); }
}

// ------------------------------------------------------------------ AI settings (phone app)
export function settingsHTML() {
  const c = aiCfg(); const pv = c.prov || 'gemini';
  return `<p><small>NPC ko asli AI dimaag dene ke liye apni API key daalo. Key sirf isi phone/browser mein save hoti hai (kisi server pe nahi jaati). Google AI Studio (aistudio.google.com) se Gemini key free mein milti hai.</small></p>
  <label style="display:block;margin:6px 0 2px">Provider</label><select data-ai="prov" style="width:100%;padding:8px;background:#000;color:#fff;border-radius:8px;border:1px solid #fff3">${Object.entries(PROVIDERS).map(([k, v]) => `<option value="${k}" ${k === pv ? 'selected' : ''}>${v.name}</option>`).join('')}</select>
  <label style="display:block;margin:8px 0 2px">API key</label><input data-ai="key" type="password" autocomplete="off" value="${c.key ? '••••••••' + c.key.slice(-4) : ''}" placeholder="Yahan key paste karo" style="width:100%;padding:8px;background:#000;color:#fff;border-radius:8px;border:1px solid #fff3">
  <label style="display:block;margin:8px 0 2px">Model (khaali = default ${PROVIDERS[pv].model})</label><input data-ai="model" value="${c.model || ''}" style="width:100%;padding:8px;background:#000;color:#fff;border-radius:8px;border:1px solid #fff3">
  <div class="l5btns" style="margin-top:10px"><button class="mini-btn" data-ai="save">Save</button><button class="mini-btn" data-ai="test">Test</button><button class="mini-btn" data-ai="clear">Key hatao</button></div>
  <p data-ai="out"><small>${aiOn() ? 'AI chalu hai.' : 'Abhi offline NPC jawab de rahe hain.'}</small></p>`;
}
export function bindSettings(root, reopen) {
  const q = (k) => root.querySelector(`[data-ai="${k}"]`);
  q('save').onclick = () => { const c = aiCfg(); c.prov = q('prov').value; const k = q('key').value.trim(); if (k && !k.startsWith('••')) c.key = k; c.model = q('model').value.trim(); saveCfg(c); G.ui?.toast('AI settings save ho gayi', 'ok'); reopen(); };
  q('clear').onclick = () => { saveCfg({}); reopen(); };
  q('test').onclick = async () => {
    q('save').onclick(); const out = root.querySelector('[data-ai="out"]') || {}; out.textContent = 'Test ho raha hai…';
    const fake = { id: 7, pos: { x: 0, z: 0 }, anim: {}, h: { look: { g: 'm' } }, role: 'chaiwala' };
    try { const r = await callLLM(fake, 'Namaste! Ek chai milegi?'); out.textContent = 'Jawab: ' + r.reply; } catch (e) { out.textContent = 'Error: ' + e.message; }
  };
}

// ------------------------------------------------------------------ interaction hook
export const NpcAI = {
  init() {
    ensure();
    (G.extraOpts ||= []).push((pp, near, onFoot) => {
      if (!onFoot || G.npcChat) return [];
      let best = null, bd = 2.8;
      for (const a of G.actors) {
        if (a.kind === 'player' || a.dead || a.hostile || a.vehicle || a.noChat || a.removed) continue;
        const d = Math.hypot(a.pos.x - pp.x, a.pos.z - pp.z); if (d < bd) { bd = d; best = a; }
      }
      if (!best) return [];
      const p = personaOf(best);
      return [[`Baat karo — ${p.name.split(' ')[0]} (${ROLE_LABEL[p.role] || p.role})`, () => this.talkTo(best)]];
    });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && G.npcChat) closeChat(); });
  },
  talkTo(a) {
    // NPC stops, turns to face the player and talks
    a.state = a.state === 'walk' ? 'idle' : a.state; a.stateT = 30; a.heading = Math.atan2(G.player.pos.x - a.pos.x, G.player.pos.z - a.pos.z);
    G.player.heading = Math.atan2(a.pos.x - G.player.pos.x, a.pos.z - G.player.pos.z);
    openChat(a);
  },
  update() { if (cur && (cur.dead || cur.removed || Math.hypot(cur.pos.x - G.player.pos.x, cur.pos.z - G.player.pos.z) > 8)) closeChat(); },
};
