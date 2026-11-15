// trailer shot capture: node seq.mjs shots.json outdir
import { chromium } from 'playwright';
import fs from 'fs';
const shots = JSON.parse(fs.readFileSync(process.argv[2],'utf8')); const out=process.argv[3]; fs.mkdirSync(out,{recursive:true});
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const q = process.env.Q||'high', W=+(process.env.W||540), H=+(process.env.H||960), FPS=+(process.env.FPS||24);
const b = await chromium.launch({ headless: true, executablePath: process.env.HOME+'/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome', args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: W, height: H } });
p.on('pageerror', e => console.log('PAGEERR '+e.message));
await p.goto('http://localhost:8765/?q='+q); await p.waitForTimeout(1500);
await p.click('#btn-free');
for (let i=0;i<120;i++){ await p.waitForTimeout(1000); if (await p.evaluate(()=>window.__G?.mode)==='play') break; }
await p.addStyleTag({content:'#hud,#controls,#net-chat,#prompt,#toast,#toasts,.toast,#minimap,#banner,#cine,.cine{display:none!important}'});
await p.evaluate(()=>{ window.__lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t); window.__ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2; });
for (const s of shots) {
  if (only && !only.includes(s.n)) continue;
  fs.mkdirSync(`${out}/${s.n}`,{recursive:true});
  await p.evaluate(s.setup||'0');
  const camAt = async (t)=>p.evaluate(([cam,t,each])=>{ const G=__G; const e=__ease(t); window.__t=t; G.cineCam={pos:__lerp(cam[0],cam[1],e),look:__lerp(cam[2],cam[3],e),k:1000,fov:cam[4]||60}; if (each) (0,eval)(each); }, [s.cam, t, s.each||'']);
  for (let w=0, W=(s.warm||1500); w<W; w+=250) { await camAt(0); await p.evaluate(()=>window.advanceTime(250)); }
  const N = process.env.SCOUT ? 2 : Math.round(s.dur*FPS); const t0=Date.now();
  for (let f=0; f<N; f++) {
    await p.evaluate(([cam,t,each])=>{ const G=__G; const e=__ease(t); window.__t=t;
      G.cineCam={pos:__lerp(cam[0],cam[1],e),look:__lerp(cam[2],cam[3],e),k:1000,fov:cam[4]||60};
      if (each) (0,eval)(each);
    }, [s.cam, f/(N-1), s.each||'']);
    const d = await p.evaluate((ms)=>{ window.advanceTime(ms); return document.querySelector('canvas').toDataURL('image/jpeg',0.92); }, 1000/FPS);
    fs.writeFileSync(`${out}/${s.n}/${String(f).padStart(4,'0')}.jpg`, Buffer.from(d.split(',')[1],'base64'));
  }
  console.log(s.n, N, 'frames', ((Date.now()-t0)/N|0), 'ms/frame');
}
await b.close();
