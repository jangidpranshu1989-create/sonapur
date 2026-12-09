// Drone-view video recorder (headless Chromium + SwiftShader). Usage: start `python3 -m http.server 8765`, then
// FPS=12 SEC=5 SHOTS='[["indiagate",260,110,200,60,"India Gate"]]' node tools/drone_video.mjs  (needs playwright-core)
// Frames -> /tmp/drone/fNNNNN.jpg ; encode: ffmpeg -framerate 12 -i /tmp/drone/f%05d.jpg -vf fps=24 -c:v libx264 -pix_fmt yuv420p out.mp4
import { chromium } from 'playwright-core';
const FPS = +(process.env.FPS || 24), SEC = +(process.env.SEC || 5), W = 960, H = 540;
const b = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: W, height: H } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.goto('http://localhost:8765/?q=' + (process.env.Q || 'medium')); await p.waitForTimeout(1500); await p.click('#btn-free');
await p.waitForFunction(() => window.__G?.mode === 'play', null, { timeout: 300000 });
await p.evaluate(() => { const G = window.__G; for (const id of ['hud', 'controls']) document.getElementById(id)?.classList.add('hidden'); document.querySelectorAll('.toast,.banner,#banner,#toasts').forEach(e => e.style.display = 'none'); G.settings.fps = false; G.weatherSys?.set('clear'); G.clock = 16 * 60 + 40; G.timeScale = 0; const st = document.createElement('style'); st.textContent = '#hud,#controls,#toasts,.toast,#banner,.banner,#area,#fs-btn{display:none!important}'; document.head.appendChild(st); });
// shots: [landmark key or [x,z], radius, height, start angle(deg), sweep(deg), label]
const SHOTS = JSON.parse(process.env.SHOTS);
let f = 0;
for (const [key, R, Hh, a0, sw, label] of SHOTS) {
  await p.evaluate(async ([key, label]) => {
    const G = window.__G, net = await import('/js/delhi/net.js'), wm = await import('/js/delhi/world.js');
    let x, z; if (Array.isArray(key)) [x, z] = key; else { const l = net.META.landmarks.find(l => l[0] === key); x = l[2]; z = l[3]; }
    window.__shot = { x, z }; const P = G.player; P.pos.set(x + 60, 0.2, z + 60);
    await wm.warmWorld(x, z, 900);
    let t = document.getElementById('dlabel'); if (!t) { t = document.createElement('div'); t.id = 'dlabel'; t.style.cssText = 'position:fixed;left:28px;bottom:24px;z-index:99999;color:#fff;font:700 30px Oswald,sans-serif;letter-spacing:1px;text-shadow:0 2px 8px #000;text-transform:uppercase'; document.body.appendChild(t); }
    t.innerHTML = label + '<div style="font:500 14px Inter,sans-serif;opacity:.85;letter-spacing:0;text-transform:none">DILLI — Kingpin Ki Kahani · drone view</div>';
    window.advanceTime(400);
  }, [key, label]);
  const N = SEC * FPS;
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1), ease = u * u * (3 - 2 * u);
    await p.evaluate(([R, Hh, a0, sw, ease]) => { const G = window.__G, s = window.__shot; const a = (a0 + sw * ease) * Math.PI / 180; const r = R * (1 - 0.15 * ease), h = Hh * (1 - 0.2 * ease);
      G.cineCam = { pos: [s.x + Math.sin(a) * r, h, s.z + Math.cos(a) * r], look: [s.x, 12, s.z], k: 1e6, fov: 55 };
      G.player.pos.set(s.x + Math.sin(a) * r * 0.5, 0.2, s.z + Math.cos(a) * r * 0.5); window.advanceTime(1000 / 24); }, [R, Hh, a0, sw, ease]);
    await p.screenshot({ path: `/tmp/drone/f${String(f++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 88, timeout: 120000 });
  }
  console.log('shot', label, f, new Date().toISOString());
}
await b.close();
