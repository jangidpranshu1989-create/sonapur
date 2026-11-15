import { G } from './state.js';

// Fully procedural WebAudio — no asset downloads.
let ctx = null, master, sfxBus, musBus, noiseBuf;
const vol = (d, r = 80) => Math.max(0, 1 - (d || 0) / r);

function noise(len = 1) {
  const b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b;
}
function env(g, t, a, peak, dec) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
function nburst(t, dur, f, q, peak, type = 'bandpass', bus = sfxBus) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = ctx.createGain(); env(g, t, 0.003, peak, dur); s.connect(fl).connect(g).connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05); return fl;
}
function tone(t, f, dur, type, peak, bus = sfxBus, f2) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain(); env(g, t, 0.005, peak, dur); o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05); return o;
}

// Raga Yaman-ish scale (Lydian) semitone offsets from Sa
const SCALE = [0, 2, 4, 6, 7, 9, 11, 12, 14, 16];
const SA = 146.83; // D3

export const Audio = {
  started: false,
  start() {
    if (this.started) { ctx.resume?.(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    this.started = true;
    master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor(); comp.connect(master);
    sfxBus = ctx.createGain(); sfxBus.connect(comp); musBus = ctx.createGain(); musBus.gain.value = 0.32; musBus.connect(comp);
    noiseBuf = noise(2);
    // engine loop
    this.eng = ctx.createOscillator(); this.eng.type = 'sawtooth'; this.eng2 = ctx.createOscillator(); this.eng2.type = 'square';
    const ef = ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 600; this.engF = ef;
    this.engG = ctx.createGain(); this.engG.gain.value = 0;
    this.eng.connect(ef); this.eng2.connect(ef); ef.connect(this.engG).connect(sfxBus); this.eng.start(); this.eng2.start();
    // siren loop
    this.sir = ctx.createOscillator(); this.sir.type = 'triangle'; this.sirG = ctx.createGain(); this.sirG.gain.value = 0;
    this.sir.connect(this.sirG).connect(sfxBus); this.sir.start();
    // city ambience (filtered noise)
    const amb = ctx.createBufferSource(); amb.buffer = noiseBuf; amb.loop = true; const af = ctx.createBiquadFilter(); af.type = 'lowpass'; af.frequency.value = 380;
    this.ambG = ctx.createGain(); this.ambG.gain.value = 0.05; amb.connect(af).connect(this.ambG).connect(sfxBus); amb.start();
    // music: tanpura drone
    this.drone = [];
    for (const [f, d] of [[SA, 0], [SA * 1.5, 3], [SA * 2, -4], [SA / 2, 2]]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; const g = ctx.createGain(); g.gain.value = 0.05; o.connect(lp).connect(g).connect(musBus); o.start(); this.drone.push(g); }
    this.nextBeat = ctx.currentTime + 0.1; this.beat = 0; this.mel = 4; this.intensity = 0;
    this.applySettings();
  },
  applySettings() { if (!ctx) return; musBus.gain.value = G.settings.music ? 0.32 : 0; sfxBus.gain.value = G.settings.sfx ? 1 : 0; },
  shot(w, d) { if (!ctx) return; const t = ctx.currentTime, v = vol(d, 120); if (v <= 0) return; nburst(t, w === 'smg' ? 0.09 : 0.16, 1400, 0.7, 0.9 * v); tone(t, 140, 0.12, 'square', 0.4 * v, sfxBus, 50); },
  crash(i) { if (!ctx || (this.crT && ctx.currentTime - this.crT < 0.15)) return; this.crT = ctx.currentTime; const t = ctx.currentTime, k = Math.min(1, i / 25); nburst(t, 0.35, 700, 0.5, 0.9 * k); tone(t, 90, 0.25, 'square', 0.5 * k, sfxBus, 40); nburst(t + 0.05, 0.25, 4200, 2, 0.3 * k); },
  thud() { if (!ctx) return; const t = ctx.currentTime; tone(t, 110, 0.18, 'sine', 0.8, sfxBus, 45); nburst(t, 0.1, 500, 1, 0.4); },
  punch() { if (!ctx) return; const t = ctx.currentTime; nburst(t, 0.08, 900, 1, 0.6); tone(t, 160, 0.1, 'sine', 0.6, sfxBus, 60); },
  boom(d) { if (!ctx) return; const t = ctx.currentTime, v = vol(d, 220); nburst(t, 1.4, 260, 0.4, 1 * v, 'lowpass'); tone(t, 70, 0.9, 'sine', 0.9 * v, sfxBus, 25); },
  coin() { if (!ctx) return; const t = ctx.currentTime; tone(t, 1320, 0.08, 'square', 0.15); tone(t + 0.07, 1760, 0.15, 'square', 0.15); },
  horn(v) { if (!ctx) return; const d = v ? Math.hypot(v.pos.x - G.camera.position.x, v.pos.z - G.camera.position.z) : 0, k = vol(d, 70); if (k <= 0) return; const t = ctx.currentTime; tone(t, 392, 0.35, 'square', 0.18 * k); tone(t, 494, 0.35, 'square', 0.14 * k); },
  alarm() { if (!ctx) return; const t = ctx.currentTime; tone(t, 880, 0.12, 'square', 0.12); tone(t + 0.14, 660, 0.12, 'square', 0.12); },
  ui(kind = 'tap') { if (!ctx) return; const t = ctx.currentTime; if (kind === 'win') { [0, 4, 7, 12].forEach((s, i) => tone(t + i * 0.12, SA * 2 * 2 ** (s / 12), 0.5, 'triangle', 0.25)); } else if (kind === 'fail') { [7, 3, 0].forEach((s, i) => tone(t + i * 0.18, SA * 2 ** (s / 12), 0.5, 'sawtooth', 0.15)); } else tone(t, 900, 0.04, 'triangle', 0.12); },
  step() { if (!ctx) return; nburst(ctx.currentTime, 0.04, 1800, 2, 0.05); },
  splash() { if (!ctx) return; nburst(ctx.currentTime, 0.6, 1200, 0.4, 0.5); },
  update(dt) {
    if (!ctx) return;
    const t = ctx.currentTime, P = G.player, v = P && P.vehicle;
    // engine
    if (v && !v.dead) { const s = Math.abs(v.speed) / v.spec.max, gear = (s * 4) % 1; const f = (v.type === 'rickshaw' ? 60 : 38) + gear * 70 + s * 60; this.eng.frequency.setTargetAtTime(f, t, 0.05); this.eng2.frequency.setTargetAtTime(f * 0.5, t, 0.05); this.engF.frequency.setTargetAtTime(400 + s * 1400, t, 0.1); this.engG.gain.setTargetAtTime(0.09 + s * 0.06, t, 0.1); }
    else this.engG.gain.setTargetAtTime(0, t, 0.2);
    // siren
    if (G.sirenNear && G.mode === 'play') { const ph = (G.time * 0.8) % 1; this.sir.frequency.setTargetAtTime(ph < 0.5 ? 700 + ph * 900 : 1600 - ph * 900, t, 0.05); this.sirG.gain.setTargetAtTime(0.05, t, 0.2); } else this.sirG.gain.setTargetAtTime(0, t, 0.3);
    this.ambG.gain.setTargetAtTime(G.mode === 'play' ? 0.05 : 0.01, t, 0.5);
    // music sequencer: calm when free roam, driving tabla when wanted / combat
    const want = (G.wanted > 0 || G.combat) ? 1 : 0; this.intensity += (want - this.intensity) * Math.min(1, dt * 0.5);
    const bpm = 84 + this.intensity * 46, sp = 60 / bpm / 2;
    for (const g of this.drone) g.gain.setTargetAtTime(G.mode === 'title' ? 0.06 : 0.035, t, 0.5);
    while (this.nextBeat < t + 0.2) {
      const b = this.beat % 16, nt = this.nextBeat;
      // tabla: dha (low) / na (high) teentaal-ish pattern
      const DHA = [0, 3, 6, 8, 11, 14], NA = [2, 5, 9, 12, 13, 15];
      if (DHA.includes(b)) { tone(nt, 95, 0.25, 'sine', 0.28 + this.intensity * 0.2, musBus, 60); }
      if (NA.includes(b) && (this.intensity > 0.3 || b % 4 === 1 || G.mode === 'title' || b === 9)) { nburst(nt, 0.06, 2400, 4, 0.12, 'bandpass', musBus); tone(nt, 520, 0.08, 'triangle', 0.05, musBus); }
      if (this.intensity > 0.5 && b % 2 === 0) nburst(nt, 0.03, 6000, 1, 0.05, 'highpass', musBus);
      // bansuri-like melody every other beat
      if (b % 2 === 0 && Math.random() < 0.55) {
        this.mel = Math.max(0, Math.min(SCALE.length - 1, this.mel + Math.floor(Math.random() * 5) - 2));
        const f = SA * 2 * 2 ** (SCALE[this.mel] / 12);
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f * 0.97, nt); o.frequency.exponentialRampToValueAtTime(f, nt + 0.08);
        const lfo = ctx.createOscillator(); lfo.frequency.value = 5.5; const lg = ctx.createGain(); lg.gain.value = f * 0.012; lfo.connect(lg).connect(o.frequency);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, nt); g.gain.exponentialRampToValueAtTime(0.09, nt + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, nt + sp * 3.5);
        o.connect(g).connect(musBus); o.start(nt); lfo.start(nt); o.stop(nt + sp * 4); lfo.stop(nt + sp * 4);
      }
      // bass on 1 when intense
      if (this.intensity > 0.4 && (b === 0 || b === 8 || b === 10)) tone(nt, SA / 2 * (b === 10 ? 2 ** (7 / 12) : 1), sp * 2, 'sawtooth', 0.08, musBus);
      this.nextBeat += sp; this.beat++;
    }
  },
};
