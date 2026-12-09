import { G } from './state.js';

// Hybrid audio: recorded SFX + streamed music tracks (radio / mission score), procedural engine + siren.
let ctx = null, master, sfxBus, musBus, noiseBuf, comp;
const vol = (d, r = 80) => Math.max(0, 1 - (d || 0) / r);
const SFX_FILES = ['pistol', 'smg', 'shotgun', 'explode', 'empty', 'switch', 'reload', 'punch1', 'punch2', 'glass', 'door', 'crash1', 'crash2', 'metal', 'splash', 'click', 'bell'];
const BUF = {};

export const TRACKS = {
  theme: { f: 'theme', name: 'Dilli Theme' },
  chase: { f: 'chase', name: 'Chase' },
  action: { f: 'actiontrack', name: 'Action' },
  heist: { f: 'ld40_heavy_heist', name: 'Heavy Heist' },
  suspense: { f: 'night_of_the_streets', name: 'Night of the Streets' },
  tension: { f: 'tension-in-the-air', name: 'Tension in the Air' },
  legends: { f: 'legends', name: 'Legends' },
  funk: { f: 'make-funk', name: 'Make Funk' },
  movement: { f: 'movement-1', name: 'Movement' },
  forward: { f: 'moving-forward', name: 'Moving Forward' },
  unwind: { f: 'unwind', name: 'Unwind' },
};
export const STATIONS = [
  { id: 'off', name: 'Radio Band', freq: '—', tracks: [] },
  { id: 'fm98', name: 'Radio Dilli', freq: '98.3', tracks: ['funk', 'legends', 'movement'] },
  { id: 'chill', name: 'India Gate Chill', freq: '91.1', tracks: ['unwind', 'forward'] },
  { id: 'gully', name: 'Gully Beats', freq: '104.8', tracks: ['action', 'chase', 'heist'] },
  { id: 'noir', name: 'Raat FM', freq: '88.6', tracks: ['suspense', 'tension'] },
];

function noise(len = 1) { const b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
function env(g, t, a, peak, dec) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
function nburst(t, dur, f, q, peak, type = 'bandpass', bus = sfxBus) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = ctx.createGain(); env(g, t, 0.003, peak, dur); s.connect(fl).connect(g).connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05); return fl;
}
function tone(t, f, dur, type, peak, bus = sfxBus, f2) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain(); env(g, t, 0.005, peak, dur); o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05); return o;
}
function play(name, v = 1, rate = 1, pan = 0) {
  const b = BUF[name]; if (!b || !ctx || v <= 0.01) return false;
  const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
  const g = ctx.createGain(); g.gain.value = v; let n = s.connect(g);
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); n = n.connect(p); }
  n.connect(sfxBus); s.start(); return true;
}
function distTo(x, z) { const c = G.camera; return c ? Math.hypot(x - c.position.x, z - c.position.z) : 0; }

// ------------------------------------------------------------------ music player (two elements for crossfade)
const Music = {
  els: [], cur: 0, key: null, vol: 0.55,
  init() { for (let i = 0; i < 2; i++) { const a = new window.Audio(); a.preload = 'none'; a.crossOrigin = 'anonymous'; a.volume = 0; a.addEventListener('ended', () => { if (i === this.cur) this.onEnd?.(); }); this.els.push(a); } },
  play(key, loop = true) {
    if (key === this.key) return; this.key = key;
    const old = this.els[this.cur]; this.cur ^= 1; const el = this.els[this.cur];
    this.fadeOut(old);
    if (!key) return;
    el.src = 'assets/mus/' + TRACKS[key].f + '.mp3'; el.loop = loop; el.currentTime = 0; el.volume = 0;
    el.play().catch(() => {}); this.fadeIn(el);
  },
  fadeOut(el) { const step = () => { el.volume = Math.max(0, el.volume - 0.05); if (el.volume > 0) setTimeout(step, 50); else el.pause(); }; step(); },
  fadeIn(el) { const target = () => (G.settings.music ? this.vol : 0); const step = () => { if (el !== this.els[this.cur]) return; el.volume = Math.min(target(), el.volume + 0.04); if (el.volume < target()) setTimeout(step, 50); }; step(); },
  apply() { const el = this.els[this.cur]; if (el && this.key) el.volume = G.settings.music ? this.vol : 0; },
  duck(k) { const el = this.els[this.cur]; if (el && this.key && G.settings.music) el.volume = this.vol * k; },
};

export const Audio = {
  started: false, station: 1, stTrack: 0, mood: null, TRACKS, STATIONS,
  start() {
    if (this.started) { ctx?.resume?.(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    this.started = true;
    master = ctx.createGain(); master.gain.value = 0.9; comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(master); master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.connect(comp); musBus = ctx.createGain(); musBus.connect(comp);
    noiseBuf = noise(2);
    // engine: 3 detuned saws + noise rumble
    this.engF = ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 500; this.engF.Q.value = 2;
    this.engG = ctx.createGain(); this.engG.gain.value = 0; this.engF.connect(this.engG).connect(sfxBus);
    this.engs = [0, 7, -5].map((d, i) => { const o = ctx.createOscillator(); o.type = i === 2 ? 'square' : 'sawtooth'; o.detune.value = d; const g = ctx.createGain(); g.gain.value = i === 2 ? 0.35 : 0.5; o.connect(g).connect(this.engF); o.start(); return o; });
    const rn = ctx.createBufferSource(); rn.buffer = noiseBuf; rn.loop = true; const rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 220; this.rumG = ctx.createGain(); this.rumG.gain.value = 0; rn.connect(rf).connect(this.rumG).connect(sfxBus); rn.start();
    // skid loop
    const sk = ctx.createBufferSource(); sk.buffer = noiseBuf; sk.loop = true; const skf = ctx.createBiquadFilter(); skf.type = 'bandpass'; skf.frequency.value = 1700; skf.Q.value = 6; this.skidG = ctx.createGain(); this.skidG.gain.value = 0; sk.connect(skf).connect(this.skidG).connect(sfxBus); sk.start();
    // siren
    this.sir = ctx.createOscillator(); this.sir.type = 'triangle'; this.sirG = ctx.createGain(); this.sirG.gain.value = 0; this.sir.connect(this.sirG).connect(sfxBus); this.sir.start();
    // city ambience: filtered noise bed + distant traffic
    const amb = ctx.createBufferSource(); amb.buffer = noiseBuf; amb.loop = true; const af = ctx.createBiquadFilter(); af.type = 'lowpass'; af.frequency.value = 420;
    this.ambG = ctx.createGain(); this.ambG.gain.value = 0.04; amb.connect(af).connect(this.ambG).connect(sfxBus); amb.start();
    // rain bed: two filtered noise layers (hiss + drops)
    const rn1 = ctx.createBufferSource(); rn1.buffer = noiseBuf; rn1.loop = true; const rf1 = ctx.createBiquadFilter(); rf1.type = 'highpass'; rf1.frequency.value = 1400;
    const rf2 = ctx.createBiquadFilter(); rf2.type = 'lowpass'; rf2.frequency.value = 7000; this.rainG = ctx.createGain(); this.rainG.gain.value = 0;
    rn1.connect(rf1).connect(rf2).connect(this.rainG).connect(sfxBus); rn1.start();
    Music.init(); Music.onEnd = () => this.nextRadioTrack();
    this.load();
    this.applySettings();
    if (G.mode === 'title') Music.play('theme');
  },
  async load() {
    await Promise.all(SFX_FILES.map(async (f) => { try { const r = await fetch('assets/snd/' + f + '.mp3'); const ab = await r.arrayBuffer(); BUF[f] = await ctx.decodeAudioData(ab); } catch (e) { /* procedural fallback */ } }));
  },
  applySettings() { if (!ctx) return; sfxBus.gain.value = G.settings.sfx ? 1 : 0; Music.apply(); },
  // ---------------------------------------------------------------- music logic
  setMood(m) { this.mood = m; },
  setStation(i) { this.station = (i + STATIONS.length) % STATIONS.length; this.stTrack = Math.floor(Math.random() * 3); this.radioShown = 0; G.ui?.radioName?.(STATIONS[this.station]); this.ui('tap'); },
  nextRadioTrack() { this.stTrack++; Music.key = null; },
  wantTrack() {
    if (G.mode === 'title') return 'theme';
    if (this.mood) return this.mood;
    if (G.wanted >= 3) return 'chase';
    const P = G.player;
    if (P && P.vehicle && this.station > 0) { const st = STATIONS[this.station]; return st.tracks[this.stTrack % st.tracks.length]; }
    if (G.wanted >= 1 || G.combat) return 'tension';
    return null;
  },
  nowPlaying() { const k = Music.key; return k ? TRACKS[k].name : null; },
  // ---------------------------------------------------------------- sfx
  shot(w, d) {
    if (!ctx) return; const v = vol(d, 140); if (v <= 0) return;
    if (!play(w === 'smg' ? 'smg' : w === 'shotgun' ? 'shotgun' : 'pistol', 0.55 * v + 0.05, w === 'smg' ? 1.15 : 1)) { const t = ctx.currentTime; nburst(t, w === 'smg' ? 0.09 : 0.16, 1400, 0.7, 0.9 * v); tone(t, 140, 0.12, 'square', 0.4 * v, sfxBus, 50); }
    // tail / echo in the city
    const t = ctx.currentTime; nburst(t + 0.04, 0.5, 500, 0.6, 0.12 * v, 'lowpass');
  },
  empty() { play('empty', 0.6); },
  reload() { play('reload', 0.5); },
  wswitch() { play('switch', 0.5); },
  crash(i) {
    if (!ctx || (this.crT && ctx.currentTime - this.crT < 0.15)) return; this.crT = ctx.currentTime; const k = Math.min(1, i / 25);
    if (!play(Math.random() < 0.5 ? 'crash1' : 'crash2', 0.35 + 0.6 * k, 0.9 + Math.random() * 0.2)) { const t = ctx.currentTime; nburst(t, 0.35, 700, 0.5, 0.9 * k); }
    if (k > 0.5) play('glass', 0.5 * k); else play('metal', 0.35 * k + 0.1);
  },
  thud() { if (!ctx) return; const t = ctx.currentTime; tone(t, 110, 0.18, 'sine', 0.8, sfxBus, 45); nburst(t, 0.1, 500, 1, 0.4); },
  punch() { if (!ctx) return; if (!play(Math.random() < 0.5 ? 'punch1' : 'punch2', 0.8)) { const t = ctx.currentTime; nburst(t, 0.08, 900, 1, 0.6); } },
  boom(d) { if (!ctx) return; const v = vol(d, 260); if (!play('explode', 0.9 * v + 0.1, 0.85 + Math.random() * 0.2)) { const t = ctx.currentTime; nburst(t, 1.4, 260, 0.4, 1 * v, 'lowpass'); } const t = ctx.currentTime; tone(t, 60, 1.1, 'sine', 0.8 * v, sfxBus, 22); },
  coin() { if (!ctx) return; if (!play('bell', 0.35, 1.4)) { const t = ctx.currentTime; tone(t, 1320, 0.08, 'square', 0.15); tone(t + 0.07, 1760, 0.15, 'square', 0.15); } },
  door() { play('door', 0.6); },
  horn(v) { if (!ctx) return; const d = v ? distTo(v.pos.x, v.pos.z) : 0, k = vol(d, 70); if (k <= 0) return; const t = ctx.currentTime; tone(t, 392, 0.35, 'sawtooth', 0.08 * k); tone(t, 494, 0.35, 'sawtooth', 0.07 * k); },
  alarm() { if (!ctx) return; const t = ctx.currentTime; tone(t, 880, 0.12, 'square', 0.1); tone(t + 0.14, 660, 0.12, 'square', 0.1); },
  ui(kind = 'tap') {
    if (!ctx) return; const t = ctx.currentTime;
    if (kind === 'win') { [0, 4, 7, 12].forEach((s, i) => tone(t + i * 0.1, 293.66 * 2 ** (s / 12), 0.7, 'triangle', 0.18)); }
    else if (kind === 'fail') { [7, 3, 0].forEach((s, i) => tone(t + i * 0.2, 146.83 * 2 ** (s / 12), 0.6, 'sawtooth', 0.1)); tone(t, 55, 1.6, 'sine', 0.5, sfxBus, 30); }
    else if (kind === 'phone') { tone(t, 1046, 0.06, 'sine', 0.12); tone(t + 0.07, 1318, 0.08, 'sine', 0.1); }
    else if (kind === 'ring') { for (let i = 0; i < 2; i++) { tone(t + i * 0.18, 1318, 0.12, 'sine', 0.12); tone(t + i * 0.18 + 0.06, 1567, 0.1, 'sine', 0.1); } }
    else if (kind === 'sting') { tone(t, 73.4, 1.8, 'sawtooth', 0.12, sfxBus, 70); nburst(t, 1.2, 300, 0.5, 0.25, 'lowpass'); }
    else if (!play('click', 0.35)) tone(t, 900, 0.04, 'triangle', 0.12);
  },
  step(surface) { if (!ctx) return; nburst(ctx.currentTime, 0.05, surface === 'grass' ? 900 : 2200, 2.5, 0.06); },
  splash() { if (!play('splash', 0.7)) nburst(ctx.currentTime, 0.6, 1200, 0.4, 0.5); },
  skid(k) { this.skidK = Math.min(1, k / 18); },
  shift(d) { if (!ctx) return; const t = ctx.currentTime; nburst(t, 0.06, d > 0 ? 700 : 400, 2, 0.05); if (d > 0) this.engDip = 0.12; },
  thunder(dist = 0.5) { if (!ctx) return; const t = ctx.currentTime + dist * 2.5; nburst(t, 2.8, 120, 0.7, 0.55 * (1.1 - dist), 'lowpass'); nburst(t + 0.05, 0.5, 600, 0.6, 0.25 * (1.1 - dist), 'lowpass'); },
  cuffs() { if (!ctx) return; const t = ctx.currentTime; tone(t, 2400, 0.05, 'square', 0.05); tone(t + 0.12, 2200, 0.05, 'square', 0.05); nburst(t, 0.12, 3500, 4, 0.08); },
  update(dt) {
    if (!ctx) return;
    const t = ctx.currentTime, P = G.player, v = P && P.vehicle;
    // music state machine
    const want = this.wantTrack(); if (want !== Music.key) { Music.play(want, !(v && this.station > 0 && !this.mood && G.wanted < 3)); if (want && v && this.station > 0 && !this.mood) G.ui?.radioName?.(STATIONS[this.station], TRACKS[want].name); }
    if (G.mode === 'dialogue') Music.duck(0.45); else if (Music.key) Music.apply();
    // engine
    if (v && !v.dead) {
      const s = Math.abs(v.speed) / v.spec.max;
      if (v.rpm) { // rpm-driven: 4-stroke firing frequency, load-dependent timbre
        const vb = v.spec.base || v.type; const cyl = vb === 'super' ? 10 : vb === 'sports' ? 8 : vb === 'rickshaw' || vb === 'bike' || vb === 'scooter' || vb === 'tractor' ? 1 : vb === 'erick' ? 0.5 : vb === 'bus' || vb === 'army' || vb === 'truck' ? 6 : 4;
        const red = v.ph?.p.red || 6500, x = v.rpm / red, load = v.throttle || 0;
        this.engDip = Math.max(0, (this.engDip || 0) - dt);
        const f = Math.max(14, v.rpm / 60 * cyl / 2 * (cyl > 6 ? 0.5 : 1)) * (1 - (this.engDip > 0 ? 0.08 : 0));
        for (const o of this.engs) o.frequency.setTargetAtTime(f, t, 0.025);
        this.engF.frequency.setTargetAtTime(260 + x * 2200 + load * 900, t, 0.05);
        this.engG.gain.setTargetAtTime(0.04 + x * 0.05 + load * 0.035, t, 0.06); this.rumG.gain.setTargetAtTime(0.05 + s * 0.1 + load * 0.04, t, 0.1);
      } else {
      const gears = 5, gs = Math.min(0.999, s) * gears, gear = gs % 1, gi = Math.floor(gs);
      const vb2 = v.spec.base || v.type; const base = vb2 === 'rickshaw' || vb2 === 'tractor' ? 52 : vb2 === 'bike' ? 60 : vb2 === 'scooter' ? 70 : vb2 === 'bus' || vb2 === 'truck' ? 30 : vb2 === 'sports' ? 48 : 38;
      const f = base + gear * (vb2 === 'sports' || vb2 === 'bike' ? 110 : 80) + gi * 6;
      for (const o of this.engs) o.frequency.setTargetAtTime(f, t, 0.04);
      this.engF.frequency.setTargetAtTime(350 + s * 1600 + gear * 400, t, 0.08);
      this.engG.gain.setTargetAtTime(0.05 + s * 0.05, t, 0.1); this.rumG.gain.setTargetAtTime(0.06 + s * 0.1, t, 0.1);
      }
    } else { this.engG.gain.setTargetAtTime(0, t, 0.2); this.rumG.gain.setTargetAtTime(0, t, 0.2); }
    this.skidG.gain.setTargetAtTime((this.skidK || 0) * 0.16, t, 0.05); this.skidK = (this.skidK || 0) * Math.max(0, 1 - dt * 8);
    // siren
    if (G.sirenNear && G.mode === 'play') { const ph = (G.time * 0.8) % 1; this.sir.frequency.setTargetAtTime(ph < 0.5 ? 650 + ph * 1000 : 1650 - ph * 1000, t, 0.05); this.sirG.gain.setTargetAtTime(0.045, t, 0.2); } else this.sirG.gain.setTargetAtTime(0, t, 0.3);
    const rk = G.weather ? G.weather.rain : 0; this.rainG?.gain.setTargetAtTime(rk * (v ? 0.09 : 0.14), t, 0.4);
    this.ambG.gain.setTargetAtTime(G.mode === 'play' ? 0.04 + (G.night || 0) * -0.015 : 0.01, t, 0.5);
  },
};
