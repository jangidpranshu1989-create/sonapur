// Forced-landscape: on portrait touch screens the whole #app is CSS-rotated 90deg clockwise,
// so the game always runs in landscape. All pointer coordinates must go through pt().
export const Orient = {
  rot: false, w: innerWidth, h: innerHeight,
  update() {
    const app = document.getElementById('app');
    const touch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
    const W = innerWidth, H = innerHeight;
    this.rot = touch && H > W * 1.05;
    document.body.classList.toggle('rot', this.rot);
    if (this.rot) { this.w = H; this.h = W; app.style.width = H + 'px'; app.style.height = W + 'px'; }
    else { this.w = W; this.h = H; app.style.width = ''; app.style.height = ''; }
    return this;
  },
  // client (screen) coords -> game/app coords
  pt(e) { return this.rot ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY]; },
  // untransformed offset of an element inside #app
  offset(el) { let x = 0, y = 0; while (el && el.id !== 'app') { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; } return [x, y]; },
  local(e, el) { const [gx, gy] = this.pt(e), [ox, oy] = this.offset(el); return [gx - ox, gy - oy]; },
};
