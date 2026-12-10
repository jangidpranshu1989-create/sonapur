import { G } from './state.js';
import { Orient } from './orient.js';

// Unified touch + keyboard/mouse input.
export const Input = {
  mx: 0, my: 0,          // move axis: x right, y forward (-1..1)
  lookDX: 0, lookDY: 0,  // accumulated look delta (px) consumed each frame
  held: {}, pressed: {}, keys: {}, touch: false,
  init() {
    const $ = (id) => document.getElementById(id);
    const joyZone = $('joy-zone'), joy = $('joy'), knob = $('joy-knob'), look = $('look-zone');
    let joyId = null, jx = 0, jy = 0; const R = 56;
    joyZone.addEventListener('pointerdown', (e) => {
      if (joyId !== null) return; joyId = e.pointerId; [jx, jy] = Orient.pt(e); this.touch = true;
      const [lx, ly] = Orient.local(e, joyZone); joy.classList.remove('idle'); joy.style.left = lx + 'px'; joy.style.top = ly + 'px'; knob.style.transform = 'translate(0,0)';
      joyZone.setPointerCapture(e.pointerId); e.preventDefault();
    });
    joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyId) return;
      const [gx, gy] = Orient.pt(e); let dx = gx - jx, dy = gy - jy; const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      this.jmx = dx / R; this.jmy = -dy / R; this.joyMag = Math.min(1, d / R);
    });
    const joyEnd = (e) => { if (e.pointerId !== joyId) return; joyId = null; this.jmx = 0; this.jmy = 0; this.joyMag = 0; joy.classList.add('idle'); joy.style.left = ''; joy.style.top = ''; knob.style.transform = 'translate(0,0)'; };
    joyZone.addEventListener('pointerup', joyEnd); joyZone.addEventListener('pointercancel', joyEnd);

    const looks = new Map();
    look.addEventListener('pointerdown', (e) => {
      looks.set(e.pointerId, Orient.pt(e)); look.setPointerCapture(e.pointerId);
      if (e.pointerType === 'mouse' && e.button === 0 && G.mode === 'play' && document.body.classList.contains('desktop')) { this.held.fire = true; this.pressed.fire = true; this.mouseFire = true; }
      if (e.pointerType !== 'mouse') this.touch = true;
    });
    look.addEventListener('pointermove', (e) => {
      const p = looks.get(e.pointerId); if (!p) return;
      const [gx, gy] = Orient.pt(e); this.lookDX += gx - p[0]; this.lookDY += gy - p[1]; p[0] = gx; p[1] = gy;
    });
    const lookEnd = (e) => { looks.delete(e.pointerId); if (this.mouseFire && e.pointerType === 'mouse') { this.held.fire = false; this.mouseFire = false; } };
    look.addEventListener('pointerup', lookEnd); look.addEventListener('pointercancel', lookEnd);
    look.addEventListener('contextmenu', (e) => e.preventDefault());

    for (const b of document.querySelectorAll('[data-btn]')) {
      const k = b.dataset.btn;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.held[k] = true; this.pressed[k] = true; b.classList.add('active'); G.audio?.start(); });
      const up = () => { this.held[k] = false; b.classList.remove('active'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    }

    // ---- driving: steer buttons, analog pedals (slide up/down on pedal = more/less), tilt steering
    this.pedal = { gas: 0, brake: 0 }; this.pedalT = { gas: 0, brake: 0 }; this.steerBtn = 0; this.tilt = 0;
    const steerHeld = new Map();
    for (const b of document.querySelectorAll('[data-steer]')) {
      const d = +b.dataset.steer;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); steerHeld.set(e.pointerId, d); b.classList.add('active'); try { b.setPointerCapture(e.pointerId); } catch (_) {} G.audio?.start(); this.touch = true; });
      const up = (e) => { steerHeld.delete(e.pointerId); b.classList.remove('active'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    }
    this.steerHeldMap = steerHeld;
    for (const b of document.querySelectorAll('[data-pedal]')) {
      const k = b.dataset.pedal; let pid = null;
      const val = (e) => { const [, ly] = Orient.local(e, b); const t = ly / (b.offsetHeight || 100); return Math.max(0.35, Math.min(1, 1.2 - t * 0.75)); };
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); pid = e.pointerId; try { b.setPointerCapture(pid); } catch (_) {} this.pedalT[k] = val(e); b.classList.add('active'); G.audio?.start(); this.touch = true; });
      b.addEventListener('pointermove', (e) => { if (e.pointerId === pid) this.pedalT[k] = val(e); });
      const up = (e) => { if (e.pointerId !== pid) return; pid = null; this.pedalT[k] = 0; b.classList.remove('active'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    }
    addEventListener('deviceorientation', (e) => {
      if (e.beta == null) return; // landscape: beta is left/right tilt
      const ang = (screen.orientation?.angle ?? window.orientation ?? 90);
      let t = Math.abs(ang) === 90 ? e.beta * (ang === 90 ? 1 : -1) : e.gamma;
      this.tilt = Math.max(-1, Math.min(1, t / 28));
    });
    const KM = { KeyF: 'enter', Enter: 'enter', KeyJ: 'fire', KeyQ: 'weapon', KeyE: 'interact', KeyM: 'map', KeyP: 'phone', KeyH: 'horn', Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', Escape: 'pause', KeyR: 'reset', KeyT: 'radio', KeyC: 'cam', KeyX: 'surrender', ControlLeft: 'handbrake' };
    const typing = (e) => { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); };
    addEventListener('keydown', (e) => {
      if (typing(e)) return;
      if (e.repeat) { if (this.keys[e.code]) return; }
      this.keys[e.code] = true; const k = KM[e.code];
      if (k) { if (!this.held[k]) this.pressed[k] = true; this.held[k] = true; }
      if (!this.touch) document.body.classList.add('desktop');
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'Space' || e.code === 'Enter') G.dlgAdvance = true;
      G.audio?.start();
    });
    addEventListener('keyup', (e) => { this.keys[e.code] = false; const k = KM[e.code]; if (k) this.held[k] = false; });
    addEventListener('blur', () => { this.keys = {}; this.held = {}; });
    // touch-capable but no keyboard: mobile layout; mouse w/o touch: desktop
    if (matchMedia('(pointer:coarse)').matches) this.touch = true;
    const mq = matchMedia('(pointer:fine)');
    if (mq.matches && !('ontouchstart' in window)) document.body.classList.add('desktop');
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { this.touch = true; document.body.classList.remove('desktop'); } }, true);
  },
  update() {
    const K = this.keys;
    let kx = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0);
    let ky = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0);
    if (kx || ky) { this.mx = kx; this.my = ky; this.mag = 1; }
    else { this.mx = this.jmx || 0; this.my = this.jmy || 0; this.mag = this.joyMag || 0; }
    // car controls
    const dt = 1 / 60;
    for (const k of ['gas', 'brake']) { const t = this.pedalT[k]; this.pedal[k] += Math.max(-dt * 10, Math.min(dt * 6, t - this.pedal[k])); }
    let sb = 0; for (const d of (this.steerHeldMap?.values() || [])) sb += d; this.steerBtn = Math.max(-1, Math.min(1, sb));
    const keyCar = kx || ky;
    this.car = {
      throttle: keyCar ? Math.max(0, ky) : this.pedal.gas,
      brake: keyCar ? Math.max(0, -ky) : this.pedal.brake,
      steer: kx ? kx : (G.settings.steer === 'tilt' && this.touch ? this.tilt : this.steerBtn),
      digital: !!kx || (G.settings.steer !== 'tilt' || !this.touch),
      handbrake: !!(this.held.handbrake || this.keys.Space),
    };
  },
  take(k) { const v = this.pressed[k]; this.pressed[k] = false; return v; },
  endFrame() { this.pressed = {}; this.lookDX = 0; this.lookDY = 0; },
};
