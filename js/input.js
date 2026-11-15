import { G } from './state.js';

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
      if (joyId !== null) return; joyId = e.pointerId; jx = e.clientX; jy = e.clientY; this.touch = true;
      const zr = joyZone.getBoundingClientRect(); joy.classList.remove('idle'); joy.style.left = (jx - zr.left) + 'px'; joy.style.top = (jy - zr.top) + 'px'; knob.style.transform = 'translate(0,0)';
      joyZone.setPointerCapture(e.pointerId); e.preventDefault();
    });
    joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyId) return;
      let dx = e.clientX - jx, dy = e.clientY - jy; const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      this.jmx = dx / R; this.jmy = -dy / R; this.joyMag = Math.min(1, d / R);
    });
    const joyEnd = (e) => { if (e.pointerId !== joyId) return; joyId = null; this.jmx = 0; this.jmy = 0; this.joyMag = 0; joy.classList.add('idle'); joy.style.left = ''; joy.style.top = ''; knob.style.transform = 'translate(0,0)'; };
    joyZone.addEventListener('pointerup', joyEnd); joyZone.addEventListener('pointercancel', joyEnd);

    const looks = new Map();
    look.addEventListener('pointerdown', (e) => {
      looks.set(e.pointerId, [e.clientX, e.clientY]); look.setPointerCapture(e.pointerId);
      if (e.pointerType === 'mouse' && e.button === 0 && G.mode === 'play' && document.body.classList.contains('desktop')) { this.held.fire = true; this.pressed.fire = true; this.mouseFire = true; }
      if (e.pointerType !== 'mouse') this.touch = true;
    });
    look.addEventListener('pointermove', (e) => {
      const p = looks.get(e.pointerId); if (!p) return;
      this.lookDX += e.clientX - p[0]; this.lookDY += e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY;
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

    const KM = { KeyF: 'enter', Enter: 'enter', KeyJ: 'fire', KeyQ: 'weapon', KeyE: 'interact', KeyM: 'map', KeyP: 'phone', KeyH: 'horn', Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint', Escape: 'pause', KeyR: 'reset' };
    addEventListener('keydown', (e) => {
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
  },
  take(k) { const v = this.pressed[k]; this.pressed[k] = false; return v; },
  endFrame() { this.pressed = {}; this.lookDX = 0; this.lookDY = 0; },
};
