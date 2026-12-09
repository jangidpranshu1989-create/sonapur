// Procedural Indian facade atlases (canvas-painted at load): colony kothis, DDA flats, bazaar shop-fronts,
// Old Delhi havelis, jhuggi clusters, urban-village brick houses, Lutyens sandstone. Each has a night
// emissive map so windows/shops light up after dark.
import * as THREE from 'three';
import { M } from '../mats.js';

// facade tile size in metres [u, v]
export const IFAC = { in_res: [10.5, 6], in_apt: [12, 6], in_shop: [12, 4.5], in_old: [9, 6], in_slum: [8, 3], in_vil: [9, 6], in_sand: [8, 8] };

function rnd(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function texOf(c, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.generateMipmaps = true; return t; }
function noise(c, w, h, r, amt = 18, n = 9000, size = 2) {
  for (let i = 0; i < n; i++) { const v = (r() - 0.5) * amt; c.fillStyle = v > 0 ? `rgba(255,255,255,${v / 255})` : `rgba(0,0,0,${-v / 255})`; c.fillRect(r() * w, r() * h, size + r() * size, size + r() * size); }
}
function stains(c, w, h, r, n = 14) { // monsoon streaks under sills
  for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h * 0.8, L = 20 + r() * 90; const g = c.createLinearGradient(0, y, 0, y + L); g.addColorStop(0, 'rgba(40,35,25,.22)'); g.addColorStop(1, 'rgba(40,35,25,0)'); c.fillStyle = g; c.fillRect(x, y, 3 + r() * 10, L); }
}
const SHOPS = ['SHARMA GENERAL STORE', 'GUPTA SWEETS', 'JAIN MEDICOS', 'KUMAR ELECTRICALS', 'BANSAL KIRANA', 'NEW DELHI MOBILE', 'AGGARWAL SWEETS', 'SINGH AUTO PARTS', 'VERMA CLOTH HOUSE', 'KHANNA JEWELLERS', 'MALHOTRA OPTICALS', 'CHAWLA TAILORS', 'RAJ BHOG', 'PUNJABI DHABA', 'SAI TELECOM', 'BHATIA HARDWARE', 'GOEL BOOK DEPOT', 'ARORA SAREES', 'MITTAL STEEL', 'KAPOOR PHOTO STUDIO', 'DELHI CHAAT', 'HALDIRAM', 'BIKANERVALA', 'SHIV PHARMACY', 'OM SAI XEROX', 'HARYANA DAIRY'];
const HIN = ['शर्मा स्टोर', 'मिठाई', 'दवाखाना', 'किराना', 'मोबाइल', 'कपड़ा', 'ज्वैलर्स', 'टेलर्स', 'ढाबा', 'चाट'];
const SIGNCOL = [['#d42a2a', '#fff'], ['#1f5fbf', '#fff'], ['#ffd400', '#c01010'], ['#0f8a3a', '#fff'], ['#ffffff', '#c01010'], ['#ff7a00', '#fff'], ['#6a1fbf', '#ffd400'], ['#111', '#ffd400']];

function grilleWindow(c, x, y, w, h, r, lit) {
  c.fillStyle = lit ? '#ffcf7a' : (r() < 0.5 ? '#2b3440' : '#3a4656'); c.fillRect(x, y, w, h);
  if (!lit) { c.fillStyle = 'rgba(160,190,220,.35)'; c.fillRect(x, y, w * 0.4, h); }
  c.strokeStyle = '#2a2a2a'; c.lineWidth = 2; for (let k = 1; k < 5; k++) { c.beginPath(); c.moveTo(x + w * k / 5, y); c.lineTo(x + w * k / 5, y + h); c.stroke(); }
  c.beginPath(); c.moveTo(x, y + h / 2); c.lineTo(x + w, y + h / 2); c.stroke();
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x - 6, y - 8, w + 12, 7); // chajja shadow
  c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(x - 6, y - 10, w + 12, 3);
}
function paint(kind, seed, em) {
  const S = 512; const [c, x] = cv(S, S); const r = rnd(seed); const [ce, xe] = cv(S, S);
  xe.fillStyle = '#000'; xe.fillRect(0, 0, S, S);
  const lit = () => r() < 0.38;
  if (kind === 'in_res') { // 3 bays × 2 floors, white plaster (tinted per building)
    x.fillStyle = '#f1eee8'; x.fillRect(0, 0, S, S); noise(x, S, S, r, 14);
    const bw = S / 3, fh = S / 2;
    for (let f = 0; f < 2; f++) {
      const y0 = f * fh; x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, y0 + fh - 10, S, 10); x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(0, y0 + fh - 14, S, 4);
      for (let b = 0; b < 3; b++) {
        const wx = b * bw + bw * 0.22, wy = y0 + fh * 0.26, ww = bw * 0.56, wh = fh * 0.44; const L = lit();
        if (r() < 0.22) { // balcony with railing
          x.fillStyle = '#5a4030'; x.fillRect(wx, wy - 10, ww * 0.55, wh + 40);
          x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(b * bw + 6, y0 + fh * 0.72, bw - 12, 8);
          x.strokeStyle = '#333'; x.lineWidth = 3; x.strokeRect(b * bw + 8, y0 + fh * 0.7, bw - 16, fh * 0.26); for (let k = 0; k < 9; k++) { x.beginPath(); x.moveTo(b * bw + 8 + k * (bw - 16) / 8, y0 + fh * 0.7); x.lineTo(b * bw + 8 + k * (bw - 16) / 8, y0 + fh * 0.96); x.stroke(); }
          if (r() < 0.5) { for (let k = 0; k < 4; k++) { x.fillStyle = ['#d33', '#36c', '#fc3', '#3a3', '#fff', '#c3c'][Math.floor(r() * 6)]; x.fillRect(b * bw + 14 + k * 30, y0 + fh * 0.62, 20, 30); } } // drying clothes
          if (L) { xe.fillStyle = '#ffcf7a'; xe.fillRect(wx, wy - 10, ww * 0.55, wh + 40); }
        } else { grilleWindow(x, wx, wy, ww, wh, r, false); if (L) { xe.fillStyle = r() < 0.7 ? '#ffd28a' : '#cfe8ff'; xe.fillRect(wx, wy, ww, wh); } }
        if (r() < 0.25) { x.fillStyle = '#e8e8e4'; x.fillRect(wx + ww + 6, wy + wh * 0.3, 34, 24); x.fillStyle = '#999'; for (let k = 0; k < 4; k++) x.fillRect(wx + ww + 9, wy + wh * 0.3 + 4 + k * 5, 28, 1.5); } // window AC
      }
    }
    stains(x, S, S, r, 10);
  } else if (kind === 'in_apt') { // DDA / group housing: 2 floors × 2 flats with deep balconies
    x.fillStyle = '#efe7da'; x.fillRect(0, 0, S, S); noise(x, S, S, r, 12);
    const fh = S / 2;
    for (let f = 0; f < 2; f++) {
      const y0 = f * fh; x.fillStyle = '#b88a62'; x.fillRect(0, y0 + fh - 26, S, 26); // brown slab band
      for (let b = 0; b < 2; b++) {
        const bx = b * S / 2; const L = lit();
        x.fillStyle = '#4a4440'; x.fillRect(bx + 24, y0 + 22, S / 2 - 48, fh - 60);   // recessed balcony
        x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(bx + 24, y0 + 22, S / 2 - 48, 16);
        x.fillStyle = L ? '#e8c07a' : '#6a7484'; x.fillRect(bx + 60, y0 + 46, 90, fh - 110); // french door
        x.fillStyle = '#d8d0c4'; x.fillRect(bx + 18, y0 + fh - 80, S / 2 - 36, 46); // parapet
        x.strokeStyle = '#555'; x.lineWidth = 2; for (let k = 0; k < 14; k++) { x.beginPath(); x.moveTo(bx + 22 + k * 15, y0 + fh - 80); x.lineTo(bx + 22 + k * 15, y0 + fh - 34); x.stroke(); }
        if (r() < 0.6) for (let k = 0; k < 5; k++) { x.fillStyle = ['#d33', '#36c', '#fc3', '#3a3', '#fff', '#e6a', '#f80'][Math.floor(r() * 7)]; x.fillRect(bx + 40 + k * 32, y0 + fh - 112, 18, 34); }
        if (r() < 0.4) { x.fillStyle = '#ddd'; x.fillRect(bx + S / 2 - 90, y0 + 40, 46, 30); }
        if (r() < 0.5) { x.fillStyle = 'rgba(30,120,60,.9)'; for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(bx + 40 + k * 22, y0 + fh - 84, 12, 0, 7); x.fill(); } } // potted plants
        if (L) { xe.fillStyle = '#ffc870'; xe.fillRect(bx + 60, y0 + 46, 90, fh - 110); }
      }
    }
    stains(x, S, S, r, 8);
  } else if (kind === 'in_shop') { // 3 shop-fronts, 4.5 m tall, signboards (not tinted)
    const H2 = S * 0.5; const [c2, y] = [c, x]; // use top half only; bottom repeats
    for (let half = 0; half < 2; half++) {
      const y0 = half * H2;
      for (let b = 0; b < 3; b++) {
        const bx = b * S / 3, bw = S / 3; const [bg, fg] = SIGNCOL[Math.floor(r() * SIGNCOL.length)];
        y.fillStyle = '#d8d2c6'; y.fillRect(bx, y0, bw, H2);
        y.fillStyle = bg; y.fillRect(bx + 3, y0 + 6, bw - 6, H2 * 0.24);
        y.fillStyle = fg; y.textAlign = 'center'; y.textBaseline = 'middle';
        const name = SHOPS[Math.floor(r() * SHOPS.length)]; y.font = `800 ${Math.min(26, (bw - 16) / (name.length * 0.56))}px Arial, sans-serif`; y.fillText(name, bx + bw / 2, y0 + 6 + H2 * 0.09);
        y.font = '600 15px sans-serif'; y.fillText(HIN[Math.floor(r() * HIN.length)] + '  ☎ 98' + Math.floor(r() * 1e8), bx + bw / 2, y0 + 6 + H2 * 0.19);
        const open = r() < 0.75; const sy = y0 + H2 * 0.33, sh = H2 * 0.67;
        if (open) {
          y.fillStyle = '#2a241e'; y.fillRect(bx + 6, sy, bw - 12, sh);
          for (let k = 0; k < 30; k++) { y.fillStyle = `hsl(${Math.floor(r() * 360)},${50 + r() * 40}%,${35 + r() * 35}%)`; y.fillRect(bx + 10 + r() * (bw - 30), sy + 6 + r() * (sh - 30), 8 + r() * 16, 6 + r() * 14); }
          y.fillStyle = '#8a6a48'; y.fillRect(bx + 8, sy + sh - 26, bw - 16, 22); // counter
          y.fillStyle = 'rgba(255,240,200,.25)'; y.fillRect(bx + 6, sy, bw - 12, 8);
          xe.fillStyle = '#7a6440'; xe.fillRect(bx + 6, sy, bw - 12, sh); xe.fillStyle = '#ffffff'; xe.fillRect(bx + 3, y0 + 6, bw - 6, H2 * 0.24);
        } else {
          y.fillStyle = '#8c8f94'; y.fillRect(bx + 6, sy, bw - 12, sh);
          y.strokeStyle = 'rgba(40,40,40,.5)'; y.lineWidth = 1.5; for (let k = 0; k < sh; k += 5) { y.beginPath(); y.moveTo(bx + 6, sy + k); y.lineTo(bx + bw - 6, sy + k); y.stroke(); }
          y.fillStyle = 'rgba(0,0,0,.2)'; y.font = '700 14px sans-serif'; y.fillText('NO PARKING', bx + bw / 2, sy + sh * 0.5);
          xe.fillStyle = '#555'; xe.fillRect(bx + 3, y0 + 6, bw - 6, H2 * 0.24);
        }
        y.fillStyle = '#5a5248'; y.fillRect(bx, y0 + H2 * 0.3, bw, 6); // tin awning edge
      }
    }
    noise(x, S, S, r, 10, 4000);
  } else if (kind === 'in_old') { // haveli: arched windows, jharokha, weathered colour wash
    x.fillStyle = '#e6d8bf'; x.fillRect(0, 0, S, S); noise(x, S, S, r, 30, 14000, 3);
    for (let i = 0; i < 18; i++) { x.fillStyle = `rgba(${120 + r() * 60},${90 + r() * 40},${60},${0.06 + r() * 0.1})`; x.fillRect(r() * S, r() * S, 40 + r() * 140, 30 + r() * 120); }
    const fh = S / 2;
    for (let f = 0; f < 2; f++) for (let b = 0; b < 3; b++) {
      const bw = S / 3, cx = b * bw + bw / 2, y0 = f * fh + fh * 0.22, w = bw * 0.46, h = fh * 0.52; const L = lit();
      if (f === 1 && b === 1 && r() < 0.7) { // jharokha balcony
        x.fillStyle = '#7a4e2e'; x.fillRect(cx - w * 0.75, y0 - 16, w * 1.5, h + 40);
        x.fillStyle = '#3a2618'; x.beginPath(); x.moveTo(cx - w * 0.6, y0 + h); x.lineTo(cx - w * 0.6, y0 + 10); x.quadraticCurveTo(cx, y0 - 30, cx + w * 0.6, y0 + 10); x.lineTo(cx + w * 0.6, y0 + h); x.fill();
        for (let k = 0; k < 6; k++) { x.fillStyle = '#a0734a'; x.fillRect(cx - w * 0.7 + k * w * 0.27, y0 + h * 0.7, 6, h * 0.3); }
      } else {
        x.fillStyle = L ? '#ffcf7a' : '#2e2620'; x.beginPath(); x.moveTo(cx - w / 2, y0 + h); x.lineTo(cx - w / 2, y0 + w / 2); x.arc(cx, y0 + w / 2, w / 2, Math.PI, 0); x.lineTo(cx + w / 2, y0 + h); x.fill();
        x.strokeStyle = '#6a4a2a'; x.lineWidth = 5; x.beginPath(); x.moveTo(cx - w / 2 - 6, y0 + h); x.lineTo(cx - w / 2 - 6, y0 + w / 2); x.arc(cx, y0 + w / 2, w / 2 + 6, Math.PI, 0); x.lineTo(cx + w / 2 + 6, y0 + h); x.stroke();
        x.fillStyle = '#4a3a2a'; x.fillRect(cx - w / 2 - 10, y0 + h, w + 20, 8);
        if (L) { xe.fillStyle = '#ffc060'; xe.fillRect(cx - w / 2, y0 + 10, w, h - 10); }
      }
    }
    x.strokeStyle = 'rgba(20,20,20,.7)'; x.lineWidth = 1.5; for (let k = 0; k < 6; k++) { x.beginPath(); x.moveTo(0, 60 + r() * 380); x.quadraticCurveTo(S / 2, 80 + r() * 400, S, 60 + r() * 380); x.stroke(); } // tangled wires
    stains(x, S, S, r, 20);
  } else if (kind === 'in_slum') { // jhuggi: exposed brick, tin sheet, tarpaulin, doorway curtains
    x.fillStyle = '#8a5a44'; x.fillRect(0, 0, S, S);
    for (let yy = 0; yy < S; yy += 12) for (let xx = (yy / 12) % 2 ? -12 : 0; xx < S; xx += 26) { x.fillStyle = `rgb(${130 + r() * 50},${70 + r() * 30},${50 + r() * 20})`; x.fillRect(xx + 1, yy + 1, 24, 10); }
    for (let i = 0; i < 6; i++) { const px = r() * S, pw = 60 + r() * 140, ph = 60 + r() * 200, py = r() * (S - ph); x.fillStyle = r() < 0.5 ? '#8f9498' : '#7b6a5a'; x.fillRect(px, py, pw, ph); x.strokeStyle = 'rgba(0,0,0,.25)'; for (let k = 0; k < pw; k += 8) { x.beginPath(); x.moveTo(px + k, py); x.lineTo(px + k, py + ph); x.stroke(); } x.fillStyle = 'rgba(140,60,20,.35)'; x.fillRect(px, py + ph * 0.6, pw, ph * 0.4); }
    for (let i = 0; i < 4; i++) { x.fillStyle = r() < 0.6 ? '#2a5fb8' : '#c8b020'; x.fillRect(r() * S, r() * S * 0.4, 80 + r() * 120, 50 + r() * 60); }
    for (let i = 0; i < 3; i++) { const dx = 30 + i * 170 + r() * 30; x.fillStyle = ['#c33', '#e8a020', '#3a7', '#a3c'][Math.floor(r() * 4)]; x.fillRect(dx, S * 0.45, 60, S * 0.55); x.fillStyle = 'rgba(0,0,0,.2)'; for (let k = 0; k < 5; k++) x.fillRect(dx + k * 12, S * 0.45, 3, S * 0.55); if (r() < 0.5) { xe.fillStyle = '#a06a20'; xe.fillRect(dx, S * 0.45, 60, S * 0.55); } }
    noise(x, S, S, r, 30, 9000, 3);
  } else if (kind === 'in_vil') { // urban village: brick with patchy plaster, small windows, painted swastik/om at doors
    x.fillStyle = '#9a6248'; x.fillRect(0, 0, S, S);
    for (let yy = 0; yy < S; yy += 10) for (let xx = (yy / 10) % 2 ? -11 : 0; xx < S; xx += 22) { x.fillStyle = `rgb(${150 + r() * 40},${85 + r() * 25},${60 + r() * 20})`; x.fillRect(xx + 1, yy + 1, 20, 8); }
    for (let i = 0; i < 5; i++) { x.fillStyle = `rgba(${200 + r() * 40},${190 + r() * 40},${170 + r() * 30},.85)`; x.fillRect(r() * S, r() * S, 80 + r() * 160, 60 + r() * 160); }
    const fh = S / 2;
    for (let f = 0; f < 2; f++) for (let b = 0; b < 3; b++) { const wx = b * S / 3 + 50, wy = f * fh + 70, L = lit(); grilleWindow(x, wx, wy, 60, 70, r, false); if (L) { xe.fillStyle = '#ffcf7a'; xe.fillRect(wx, wy, 60, 70); } }
    x.fillStyle = '#5a3a24'; x.fillRect(S * 0.4, fh + 40, 90, fh - 40); x.fillStyle = '#d03020'; x.font = '700 40px serif'; x.textAlign = 'center'; x.fillText('ॐ', S * 0.4 + 45, fh + 30);
    noise(x, S, S, r, 26, 9000, 3); stains(x, S, S, r, 12);
  } else if (kind === 'in_sand') { // Lutyens sandstone colonnade
    x.fillStyle = '#d9b48a'; x.fillRect(0, 0, S, S); noise(x, S, S, r, 18, 8000);
    x.fillStyle = '#b5523a'; x.fillRect(0, S * 0.86, S, S * 0.14); x.fillRect(0, 0, S, S * 0.07);
    for (let k = 0; k < 4; k++) { const cx = k * S / 4 + S / 8; x.fillStyle = 'rgba(60,40,30,.75)'; x.fillRect(cx - 34, S * 0.22, 68, S * 0.56); x.fillStyle = '#e8cfa8'; x.fillRect(cx - 62, S * 0.12, 16, S * 0.74); x.fillRect(cx + 46, S * 0.12, 16, S * 0.74); if (lit()) { xe.fillStyle = '#e0a860'; xe.fillRect(cx - 34, S * 0.22, 68, S * 0.56); } }
    x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(0, S * 0.1, S, 8);
  }
  return [texOf(c), texOf(ce)];
}

export function buildIndianMaterials() {
  if (M.in_res) return;
  let seed = 7;
  for (const k of Object.keys(IFAC)) {
    const [map, em] = paint(k, seed += 101);
    M[k] = new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0, roughness: k === 'in_slum' ? 0.95 : 0.88, vertexColors: true });
  }
  M.in_shop.emissiveIntensity = 0.1;
  // ground / landuse (vertex-coloured tiles)
  M.ground = new THREE.MeshStandardMaterial({ map: M.dirt?.map, roughness: 0.97, vertexColors: true });
  M.tin = new THREE.MeshStandardMaterial({ color: '#9aa0a6', metalness: 0.5, roughness: 0.55, vertexColors: true });
}
export function setIndianNight(n) {
  for (const k of ['in_res', 'in_apt', 'in_old', 'in_vil', 'in_sand', 'in_slum']) if (M[k]) M[k].emissiveIntensity = n * 0.8;
  if (M.in_shop) M.in_shop.emissiveIntensity = 0.1 + n * 1.1;
}
