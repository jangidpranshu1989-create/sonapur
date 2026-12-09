// Hand-modelled Delhi landmarks placed at their real (OSM) coordinates.
// Not photogrammetry: recognisable massing, colours and silhouettes built from boxes, domes and cylinders.
import * as THREE from 'three';

const RED = '#a5452e', RED2 = '#8e3a26', SAND = '#d9b98a', BUFF = '#e3cfa8', WHITE = '#f1eee6', MARBLE = '#f6f3ec', GOLD = '#d8a632', DGREY = '#5a5a5a', GREEN = '#4f7a36';

export function buildLandmark(key, x, z, ctx) {
  const fn = L[key]; if (!fn) return null;
  const { gb, P, addOBB, addCircle } = ctx;
  const h = {
    box(c, px, y, pz, w, ht, d, ry = 0, mat = 'conc', solid = true) { gb(mat).col(c).box(x + px, y, z + pz, w, ht, d, ry, 3); if (solid && ht > 1.2 && y < 2) addOBB(x + px, z + pz, w, d, ry, y + ht); },
    cyl(c, px, y, pz, rt, rb, ht, seg = 12, mat = 'conc', solid = true) { gb(mat).col(c).cyl(x + px, y, z + pz, rt, rb, ht, seg); if (solid && y < 2 && rb > 0.4) addCircle(x + px, z + pz, rb, y + ht); },
    dome(c, px, y, pz, r, ht = r, onion = 0, mat = 'conc') { gb(mat).col(c).dome(x + px, y, z + pz, r, ht, 16, 8, onion); },
    finial(px, y, pz, s = 1) { gb('vc').col(GOLD).cyl(x + px, y, z + pz, 0.05 * s, 0.25 * s, 1.6 * s, 6); gb('vc').col(GOLD).dome(x + px, y + 0.5 * s, z + pz, 0.32 * s, 0.32 * s, 8, 4); },
    chhatri(px, y, pz, s = 1, c = SAND, dc = WHITE) { const r = 2 * s; for (const [a, b] of [[-r, -r], [r, -r], [r, r], [-r, r]]) h.box(c, px + a * 0.8, y, pz + b * 0.8, 0.4 * s, 2.6 * s, 0.4 * s, 0, 'conc', false); h.box(c, px, y + 2.6 * s, pz, r * 2.2, 0.35 * s, r * 2.2, 0, 'conc', false); h.dome(dc, px, y + 2.95 * s, pz, r * 0.95, r * 1.05, 0.7); h.finial(px, y + 2.95 * s + r * 1.05, pz, s); },
    minar(c, px, pz, ht, r, bands = 4, top = true) { const seg = ht / bands; for (let k = 0; k < bands; k++) { const r0 = r * (1 - k * 0.12), r1 = r * (1 - (k + 1) * 0.12); h.cyl(c, px, k * seg, pz, r1, r0, seg, 14, 'conc', k === 0); gb('conc').col(BUFF).cyl(x + px, (k + 1) * seg - 0.6, z + pz, r1 + 0.6, r1 + 0.2, 0.6, 14); } if (top) h.chhatri(px, ht, pz, r * 0.45, c, WHITE); },
    shikhara(c, px, y, pz, w, ht, tiers = 6) { for (let k = 0; k < tiers; k++) { const t = k / tiers, ww = w * (1 - t * 0.78); h.box(c, px, y + ht * t, pz, ww, ht / tiers + 0.05, ww, 0, 'conc', false); } h.dome(c, px, y + ht, pz, w * 0.18, w * 0.16); gb('vc').col(GOLD).cyl(x + px, y + ht + w * 0.15, z + pz, 0.05, w * 0.12, w * 0.3, 8); gb('vc').col('#e86a10').box(x + px + 0.3, y + ht + w * 0.4, z + pz, 0.04, 1.5, 0.04); gb('vc').col('#ff7a1a').box(x + px + 0.9, y + ht + w * 0.4 + 0.9, z + pz, 1.2, 0.7, 0.03); },
    lawn(px, pz, w, d, c = '#6f9a46') { gb('agrass').col(c).flat([[x + px - w / 2, z + pz - d / 2], [x + px + w / 2, z + pz - d / 2], [x + px + w / 2, z + pz + d / 2], [x + px - w / 2, z + pz + d / 2]], 0.035, 6); },
    pave(px, pz, w, d, c = '#c9bfae') { gb('apave').col(c).flat([[x + px - w / 2, z + pz - d / 2], [x + px + w / 2, z + pz - d / 2], [x + px + w / 2, z + pz + d / 2], [x + px - w / 2, z + pz + d / 2]], 0.05, 4); },
    water(px, pz, w, d) { gb('water').col('#ffffff').flat([[x + px - w / 2, z + pz - d / 2], [x + px + w / 2, z + pz - d / 2], [x + px + w / 2, z + pz + d / 2], [x + px - w / 2, z + pz + d / 2]], 0.09, 8); },
    wall(c, ax, az, bx, bz, ht, th = 1.2, mat = 'conc') { const L = Math.hypot(bx - ax, bz - az); const ry = Math.atan2(bx - ax, bz - az); h.box(c, (ax + bx) / 2, 0, (az + bz) / 2, th, ht, L, ry, mat); for (let t = 0; t < L; t += 3) h.box(c, ax + (bx - ax) * t / L, ht, az + (bz - az) * t / L, th + 0.1, 0.8, 1.4, ry, mat, false); },
    sign(px, pz, ry, title, sub, y = 2.2, bg = '#1c3f7a') { P.signs.push({ x: x + px, y, z: z + pz, ry, w: 4.2, h: 1.1, title, sub, bg, fg: '#ffffff', post: true }); },
    trees(px, pz, w, d, n, ty = 0) { for (let i = 0; i < n; i++) { const a = (i * 0.618034) % 1, b = (i * 0.414214 + 0.3) % 1; P.trees.push([x + px + (a - 0.5) * w, z + pz + (b - 0.5) * d, 0.9 + ((i * 7) % 5) * 0.1, ty]); } },
    rowTrees(ax, az, bx, bz, step, ty = 2) { const L = Math.hypot(bx - ax, bz - az); for (let t = 0; t <= L; t += step) P.trees.push([x + ax + (bx - ax) * t / L, z + az + (bz - az) * t / L, 1.1, ty]); },
    cableGB() { return { cable: (ax, ay, az, bx, by, bz) => { const L = Math.hypot(bx - ax, by - ay, bz - az); const m = ctx.cableLines || (ctx.cableLines = []); m.push(x + ax, ay, z + az, x + bx, by, z + bz); } }; },
    lamp(px, pz, ry = 0) { P.lamps.push([x + px, z + pz, ry, 0, 0]); },
  };
  fn(h, P);
  if (ctx.cableLines) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ctx.cableLines, 3)); ctx.cableLines = null; return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#e8ecf0' })); }
  return null;
}

// arch helper: two piers + lintel with an opening of width ow / height oh
function arch(h, c, px, pz, w, d, ht, ow, oh, ry = 0) {
  const cs = Math.cos(ry), sn = Math.sin(ry), pw = (w - ow) / 2, o = ow / 2 + pw / 2;
  h.box(c, px + o * cs, 0, pz - o * sn, pw, ht, d, ry); h.box(c, px - o * cs, 0, pz + o * sn, pw, ht, d, ry);
  h.box(c, px, oh, pz, ow + 0.02, ht - oh, d, ry, 'conc', false);
}

const L = {
  indiagate(h) {
    h.pave(0, 0, 160, 160, '#cfc6b4'); h.lawn(-300, 0, 420, 130); h.lawn(300, 0, 300, 130);
    arch(h, '#d8b48a', 0, 0, 28, 9, 42, 9, 26, Math.PI / 2);
    h.box('#cfa87c', 0, 42, 0, 9.6, 3.5, 30, 0, 'conc', false); h.box('#d8b48a', 0, 45.5, 0, 7, 2.5, 22, 0, 'conc', false); h.dome('#cfa87c', 0, 48, 0, 3.2, 2.2);
    h.box('#1a1a1a', 0, 0, 0, 3, 1.2, 3, 0, 'conc'); for (const s of [-1, 1]) h.cyl('#3a3a3a', 1.4 * s, 1.2, 0, 0.08, 0.12, 2.2, 6, 'vc', false);
    // canopy (chhatri) east of gate
    h.chhatri(150, 0, 0, 2.6, '#d8c49e', '#d8c49e');
    // National War Memorial rings
    h.pave(260, 0, 110, 110, '#bcb4a6'); for (let k = 0; k < 4; k++) h.cyl('#8a8070', 260 - 0, 0, 0, 40 - k * 9, 40 - k * 9, 0.6 + k * 0.4, 32, 'conc', false); h.cyl('#c8b89a', 260, 0, 0, 0.6, 1.2, 15, 8);
    h.sign(-40, 50, Math.PI, 'INDIA GATE', 'इंडिया गेट · Kartavya Path');
    for (const s of [-1, 1]) h.rowTrees(-500, s * 70, 400, s * 70, 18, 2);
    for (let k = -4; k <= 4; k++) for (const s of [-1, 1]) h.lamp(k * 18, s * 30, s > 0 ? Math.PI : 0);
  },
  rashtrapati(h) {
    h.pave(240, 0, 260, 140, '#c9b79a'); h.lawn(-160, 0, 260, 300, '#5f9a3e');
    const c = '#c9a77a', r = '#a9583e';
    h.box(r, 0, 0, 0, 150, 6, 190); h.box(c, 0, 6, 0, 140, 16, 180); h.box(r, 0, 22, 0, 142, 1.2, 182, 0, 'conc', false);
    for (let k = -6; k <= 6; k++) h.cyl('#e0c9a0', 72, 6, k * 5, 0.8, 0.9, 16, 10, 'conc', false); h.box(c, 74, 22, 0, 6, 1.5, 70, 0, 'conc', false);
    h.cyl(c, 0, 23, 0, 18, 18, 8, 24, 'conc', false); h.dome('#6e5e4a', 0, 31, 0, 18, 13); h.cyl(c, 0, 44, 0, 1.6, 2.4, 2.2, 10, 'conc', false);
    for (const s of [-1, 1]) { h.box(c, -10, 0, s * 110, 120, 18, 30); h.chhatri(50, 23, s * 40, 1.6, c, c); h.chhatri(-40, 23, s * 60, 1.6, c, c); }
    h.cyl('#d6c3a0', 160, 0, 0, 0.8, 1.6, 44, 10); h.finial(160, 44, 0, 2.5);
    h.sign(220, 70, Math.PI / 2, 'RASHTRAPATI BHAVAN', 'राष्ट्रपति भवन');
  },
  northsouth(h) {
    const c = '#d2b48a', r = '#a5523a';
    for (const s of [-1, 1]) { const pz = s * 95; h.box(r, 0, 0, pz, 230, 5, 60); h.box(c, 0, 5, pz, 220, 18, 52); h.cyl(c, 0, 23, pz, 9, 9, 7, 20, 'conc', false); h.dome('#e8dcc0', 0, 30, pz, 9, 9); h.finial(0, 39, pz, 1.5); for (const px of [-90, 90]) h.chhatri(px, 23, pz + s * 20, 1.4, c, c); h.cyl('#e0ccaa', 110, 0, pz - s * 30, 0.9, 1.2, 30, 10); }
    h.pave(0, 0, 260, 120, '#c4b8a2');
    h.sign(120, 40, Math.PI / 2, 'NORTH & SOUTH BLOCK', 'Raisina Hill');
  },
  parliament(h) {
    const c = '#d6b791';
    h.cyl(c, 0, 0, 0, 86, 86, 4, 48); h.cyl('#e6d4b2', 0, 4, 0, 84, 84, 13, 48, 'conc', false);
    for (let k = 0; k < 96; k++) { const a = k / 96 * Math.PI * 2; h.cyl('#efe2c6', Math.cos(a) * 86, 4, Math.sin(a) * 86, 0.7, 0.7, 13, 6, 'conc', false); }
    h.cyl(c, 0, 17, 0, 82, 82, 2, 48, 'conc', false); h.cyl(c, 0, 19, 0, 28, 28, 6, 24, 'conc', false); h.dome('#c9b08a', 0, 25, 0, 28, 6);
    // new triangular Sansad building to the south-west
    const g = '#cdb08a'; h.box(g, -170, 0, 90, 95, 22, 95, Math.PI / 4); h.cyl('#e8d8b8', -170, 22, 90, 18, 18, 6, 20, 'conc', false); h.dome('#e8d8b8', -170, 28, 90, 18, 7);
    h.lawn(0, 150, 200, 60); h.sign(0, 98, 0, 'SANSAD BHAVAN', 'Parliament of India');
  },
  redfort(h) {
    const S = 260, wallH = 22;
    for (const [ax, az, bx, bz] of [[-S, -S * 0.7, S, -S * 0.7], [S, -S * 0.7, S, S * 0.7], [S, S * 0.7, -S, S * 0.7], [-S, S * 0.7, -S, -S * 0.7]]) h.wall(RED, ax, az, bx, bz, wallH, 6);
    for (const [px, pz] of [[-S, -S * 0.7], [S, -S * 0.7], [S, S * 0.7], [-S, S * 0.7], [0, -S * 0.7], [-S, 0], [S, 0]]) { h.cyl(RED2, px, 0, pz, 8, 9, wallH + 3, 14); h.chhatri(px, wallH + 3, pz, 1.5, RED, WHITE); }
    // Lahori Gate on the west wall
    h.box(RED, -S - 4, 0, 0, 26, 32, 46); arch(h, RED2, -S - 18, 0, 22, 3, 24, 9, 15, Math.PI / 2); for (const s of [-1, 1]) { h.cyl(RED2, -S - 8, 32, s * 20, 4.5, 4.5, 6, 10, 'conc', false); h.chhatri(-S - 8, 38, s * 20, 1.4, RED, WHITE); } for (let k = -3; k <= 3; k++) h.chhatri(-S - 10, 32, k * 5, 0.6, '#f1e4cc', WHITE);
    h.box('#ffffff', -S - 6, 40, 0, 0.12, 9, 0.12, 0, 'vc', false); h.box('#ff9933', -S - 6, 47, 1.6, 0.05, 0.9, 3.2, 0, 'vc', false); h.box('#ffffff', -S - 6, 46.1, 1.6, 0.05, 0.9, 3.2, 0, 'vc', false); h.box('#138808', -S - 6, 45.2, 1.6, 0.05, 0.9, 3.2, 0, 'vc', false);
    // inner palaces
    h.lawn(20, 0, 380, 260, '#6e9a48'); h.box(RED, -60, 0, 0, 40, 12, 60); h.box(WHITE, 160, 0, 0, 36, 10, 26); h.box(WHITE, 160, 0, -70, 22, 9, 22); h.dome(WHITE, 160, 9, -70, 6, 5, 0.6); h.box(MARBLE, 160, 0, 70, 30, 8, 18);
    h.water(60, 0, 120, 12);
    h.pave(-S - 80, 0, 120, 160, '#b9ab94'); h.sign(-S - 60, 40, -Math.PI / 2, 'LAL QILA', 'Red Fort · लाल क़िला');
  },
  jamamasjid(h) {
    h.box(RED, 0, 0, 0, 100, 6, 100); h.pave(0, 0, 92, 92, '#c4806a');
    h.box(RED, -40, 6, 0, 22, 18, 80); arch(h, RED2, -28, 0, 22, 4, 26, 10, 18, Math.PI / 2);
    for (const pz of [-24, 0, 24]) { const r = pz === 0 ? 11 : 8; h.cyl(MARBLE, -40, 24, pz, r, r, 2, 18, 'conc', false); h.dome(MARBLE, -40, 26, pz, r, r * 1.1, 1); gb_stripes(h, -40, 26, pz, r); h.finial(-40, 26 + r * 1.1, pz, 1.4); }
    for (const s of [-1, 1]) h.minar(RED, -40, s * 46, 41, 3.2, 4);
    for (const [px, pz] of [[50, 0], [0, 50], [0, -50]]) { h.box(RED, px, 6, pz, 18, 16, 18); h.chhatri(px, 22, pz, 1.2, RED, WHITE); }
    h.water(0, 0, 14, 14);
    h.sign(60, 60, Math.PI / 4, 'JAMA MASJID', 'जामा मस्जिद');
  },
  qutub(h) {
    h.lawn(0, 0, 160, 140, '#73a04c');
    const c = '#b5643e'; const r0 = 7.2; const tiers = [[0, 29, r0, 5.6], [29, 51, 5.6, 4.5], [51, 66, 4.5, 3.8], [66, 72.5, 3.8, 3.4], [72.5, 72.5 + 3, 3.4, 3.0]];
    tiers.forEach(([y0, y1, rb, rt], k) => { h.cyl(k >= 3 ? '#e8e0d0' : c, 0, y0, 0, rt, rb, y1 - y0, 24, 'conc', k === 0); gb_flutes(h, 0, y0, 0, rb, rt, y1 - y0, k >= 3 ? '#d8cfbe' : '#a85a36'); h.cyl('#8e4a2c', 0, y1 - 1, 0, rt + 1.3, rt + 0.5, 1, 24, 'conc', false); });
    h.chhatri(0, 75.5, 0, 0.9, '#d8c0a0', '#e8e0d0');
    // Alai Minar stub, Quwwat-ul-Islam screen, iron pillar
    h.cyl('#8a6a54', 60, 0, 30, 18, 20, 24, 20); h.box('#a8805e', -35, 0, 30, 50, 14, 6); arch(h, '#a8805e', -35, 30, 16, 6, 18, 8, 12);
    h.cyl('#3a3530', -30, 0, 50, 0.22, 0.25, 7.2, 10); h.box('#8a6a54', 10, 0, 55, 24, 6, 18);
    h.sign(40, -60, 0, 'QUTUB MINAR', 'क़ुतुब मीनार · UNESCO');
  },
  lotus(h) {
    h.lawn(0, 0, 260, 260, '#76a24c'); for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; h.water(Math.cos(a) * 44, Math.sin(a) * 44, 18, 18); }
    h.cyl(MARBLE, 0, 0, 0, 36, 38, 4, 36);
    for (let ring = 0; ring < 3; ring++) for (let k = 0; k < 9; k++) {
      const a = (k + ring * 0.5) / 9 * Math.PI * 2, rr = 18 - ring * 7, ht = 20 + ring * 6, pr = 9 - ring * 1.5;
      petal(h, Math.cos(a) * rr, 4, Math.sin(a) * rr, pr, ht, a, 0.35 + ring * 0.25);
    }
    h.sign(0, 120, 0, 'LOTUS TEMPLE', 'Bahá’í House of Worship', 2.2, '#2a6a4a');
  },
  akshardham(h) {
    h.lawn(0, 0, 360, 300, '#6f9e46'); h.pave(0, 0, 150, 150, '#d4b892');
    const c = '#e2b98a'; h.box('#c99f73', 0, 0, 0, 110, 4, 110); h.box(c, 0, 4, 0, 80, 22, 80);
    for (let k = 0; k < 20; k++) { const a = k / 20 * Math.PI * 2; h.cyl('#d8ac7c', Math.cos(a) * 36, 4, Math.sin(a) * 36, 1, 1.1, 22, 8, 'conc', false); }
    h.cyl(c, 0, 26, 0, 14, 16, 4, 20, 'conc', false); h.dome('#e8c79c', 0, 30, 0, 14, 12, 0.9); h.finial(0, 42, 0, 2.2);
    for (const [px, pz] of [[-26, -26], [26, -26], [26, 26], [-26, 26], [0, -30], [0, 30], [-30, 0], [30, 0]]) { h.cyl(c, px, 26, pz, 6, 6, 2, 14, 'conc', false); h.dome('#e8c79c', px, 28, pz, 6, 6, 0.9); h.finial(px, 34, pz, 1); }
    for (let k = 0; k < 40; k++) { const a = k / 40 * Math.PI * 2; h.box('#c8946a', Math.cos(a) * 66, 0, Math.sin(a) * 66, 6, 7, 3, -a); }
    h.water(0, 110, 120, 30); h.sign(0, 150, 0, 'AKSHARDHAM', 'स्वामीनारायण अक्षरधाम', 2.2, '#8a3a12');
  },
  humayun(h) {
    h.lawn(0, 0, 330, 330, '#6d9d45'); for (const a of [0, Math.PI / 2]) { h.water(Math.cos(a) * 0, 0, a ? 4 : 300, a ? 300 : 4); }
    h.box(RED, 0, 0, 0, 95, 7, 95); for (let k = -3; k <= 3; k++) for (const s of [-1, 1]) { arch(h, RED2, k * 13, s * 47.4, 11, 1, 7, 5, 4.5, 0); }
    h.box(RED, 0, 7, 0, 58, 22, 58); for (const s of [-1, 1]) for (const t of [-1, 1]) h.box(RED2, s * 24, 7, t * 24, 14, 22, 14, Math.PI / 4);
    for (const s of [-1, 1]) for (const t of [-1, 1]) h.chhatri(s * 22, 29, t * 22, 1.8, RED, MARBLE);
    h.cyl(MARBLE, 0, 29, 0, 14, 14, 8, 24, 'conc', false); h.dome(MARBLE, 0, 37, 0, 16, 15, 0.8); h.finial(0, 52, 0, 2.2);
    h.sign(0, 150, 0, "HUMAYUN'S TOMB", 'हुमायूँ का मक़बरा', 2.2, '#7a2a1a');
  },
  signature(h) {
    // asymmetric cable-stayed pylon (A-shape) — the deck itself is OSM road geometry
    const c = '#d8dde2';
    for (const s of [-1, 1]) for (let k = 0; k < 10; k++) { const y = k * 15.4, lean = k * 2.4; h.box(c, s * (14 - k * 1.2), y, -lean, 3.2, 15.6, 3.6, s * -0.08); }
    h.box(c, 0, 150, -22, 8, 4, 4); h.box('#b8c0c8', 0, 136, -18, 6, 18, 8); for (let k = 0; k < 4; k++) h.box('#b0e0ff', 0, 140 + k * 3, -14, 5, 1.6, 0.2, 0, 'glass', false);
    for (let k = 0; k < 14; k++) { const y = 40 + k * 7; for (const [tz, n] of [[40 + k * 16, 1], [-30 - k * 9, -1]]) { const z0 = -10, dz = tz - z0, dy = 17 - y, L = Math.hypot(dz, dy); const g = h.cableGB(); g.cable(0, y, z0, 0, 17, tz); } }
  },
  banglasahib(h) {
    h.pave(0, 0, 160, 150, '#f0ebe0'); h.water(-10, 45, 80, 36);
    h.box(MARBLE, 0, 0, -30, 54, 12, 40); h.cyl(MARBLE, 0, 12, -30, 9, 9, 4, 18, 'conc', false); h.dome(GOLD, 0, 16, -30, 9.5, 11, 1, 'vc'); h.finial(0, 27, -30, 1.4);
    for (const s of [-1, 1]) for (const t of [-1, 1]) { h.cyl(MARBLE, s * 25, 12, -30 + t * 18, 2, 2, 3, 10, 'conc', false); h.dome(GOLD, s * 25, 15, -30 + t * 18, 2.2, 2.6, 1, 'vc'); }
    h.box('#ffffff', 34, 0, 5, 0.3, 30, 0.3, 0, 'vc', false); h.box('#ff8c1a', 34, 26, 7, 0.05, 2.5, 4, 0, 'vc', false);
    h.sign(0, 70, 0, 'GURUDWARA BANGLA SAHIB', 'गुरुद्वारा बंगला साहिब', 2.2, '#1a3a8a');
  },
  birla(h) {
    h.pave(0, 0, 110, 90, '#e2c8a8'); const c = '#e7c39a', r = '#c25a3a';
    h.box(c, 0, 0, 0, 60, 8, 44); h.box(r, 0, 8, 0, 62, 1, 46, 0, 'conc', false);
    h.shikhara(r, 0, 9, 0, 18, 34, 8); h.shikhara(c, -20, 9, 0, 10, 18, 6); h.shikhara(c, 20, 9, 0, 10, 18, 6); h.shikhara('#f0d8b8', 0, 9, 16, 8, 12, 5);
    h.sign(0, 40, 0, 'LAXMINARAYAN MANDIR', 'बिरला मंदिर', 2.2, '#9a2a12');
  },
  jantar(h) {
    h.lawn(0, 0, 120, 90, '#7ea650'); const c = '#c65a3c';
    h.box(c, 0, 0, 0, 34, 2, 10); for (let k = 0; k < 10; k++) h.box(c, 0, 2 + k * 2, -5 + k * 1.1, 6, 2, 1.2, 0, 'conc', false);
    h.box(c, 0, 0, -6, 6, 23, 1.5, 0, 'conc'); for (const s of [-1, 1]) h.cyl(c, s * 28, 0, 18, 14, 14, 3, 24); h.cyl(c, 0, 0, 30, 9, 9, 4, 20);
    h.sign(30, -35, 0, 'JANTAR MANTAR', 'जंतर मंतर');
  },
  cp(h) {
    // Connaught Place: concentric Georgian colonnades with Central Park; OSM roads give the circles
    gb_ring(h, 0, 0, 0, 92, '#7aa64e');
    for (const [r0, r1] of [[148, 192]]) {
      for (let k = 0; k < 6; k++) { const a0 = k / 6 * Math.PI * 2 + 0.14, a1 = (k + 1) / 6 * Math.PI * 2 - 0.14; arcBlock(h, r0, r1, a0, a1, 14, '#f2f0ea'); }
    }
    h.box('#ffffff', 0, 0, 0, 0.6, 60, 0.6, 0, 'vc', false); h.box('#ff9933', 6, 56, 0, 12, 2.6, 0.08, 0, 'vc', false); h.box('#ffffff', 6, 53.4, 0, 12, 2.6, 0.08, 0, 'vc', false); h.box('#138808', 6, 50.8, 0, 12, 2.6, 0.08, 0, 'vc', false);
    h.trees(0, 0, 120, 120, 30, 0);
    const shops = ['A BLOCK', 'B BLOCK', 'C BLOCK', 'D BLOCK', 'E BLOCK', 'F BLOCK']; shops.forEach((t, k) => { const a = (k + 0.5) / 6 * Math.PI * 2; h.sign(Math.cos(a) * 146, Math.sin(a) * 146, Math.atan2(-Math.cos(a), -Math.sin(a)), t, 'Connaught Place', 4.8, '#202a3a'); });
  },
  hanuman(h) { const c = '#e05a2a'; h.box('#c8b8a0', 0, 0, 0, 14, 6, 14); for (let k = 0; k < 6; k++) h.box(c, 0, 6 + k * 5.5, 0, 8 - k * 0.5, 5.5, 4 - k * 0.2); h.box(c, 0, 39, 0, 10, 4, 4); h.box(GOLD, 0, 43, 0, 6, 1.5, 3, 0, 'vc', false); for (const s of [-1, 1]) h.box(c, s * 6, 18, 0, 3, 12, 2.5); h.sign(0, 14, 0, 'HANUMAN MANDIR', '108 ft · जय हनुमान', 2.2, '#c04010'); },
  ndls(h) { h.sign(0, 0, 0, 'NEW DELHI RAILWAY STATION', 'नई दिल्ली · NDLS', 9, '#1a3a7a'); h.sign(-30, 0, 0, 'AJMERI GATE', 'Platform 16', 5, '#7a1a1a'); },
  isbt(h) { h.sign(0, 0, 0, 'ISBT KASHMERE GATE', 'Maharana Pratap Bus Terminus', 8, '#2a6a2a'); },
  t3(h) {
    const c = '#c8d0d8'; h.box('#9aa6b0', 0, 0, 0, 480, 24, 140); h.box(c, 0, 24, 0, 490, 4, 150, 0, 'metal', false);
    for (let k = -11; k <= 11; k++) h.box('#ffffff', k * 21, 28, 0, 0.6, 0.6, 150, 0, 'vc', false);
    for (const s of [-1, 1]) h.box('#a8b4be', s * 120, 0, 140, 60, 18, 140);
    h.box('#5a6a7a', 0, 0, -90, 480, 1.2, 30); h.sign(0, -76, Math.PI, 'IGI AIRPORT · TERMINAL 3', 'Departures · प्रस्थान', 14, '#1a2a4a');
  },
  aiims(h) { h.sign(0, 0, 0, 'AIIMS NEW DELHI', 'अखिल भारतीय आयुर्विज्ञान संस्थान', 8, '#b01a1a'); },
  iskcon(h) { h.pave(0, 0, 90, 80, '#d8c8b0'); h.box('#c86a3a', 0, 0, 0, 44, 10, 36); h.shikhara('#e8d8c0', 0, 10, -6, 16, 26, 7); for (const s of [-1, 1]) h.shikhara('#e8d8c0', s * 14, 10, -6, 9, 14, 5); h.sign(0, 30, 0, 'ISKCON TEMPLE', 'श्री श्री राधा पार्थसारथी', 2.2, '#8a2a6a'); },
  purana(h) { h.sign(0, 0, 0, 'PURANA QILA', 'पुराना क़िला · Old Fort', 2.2, '#7a2a1a'); },
  lodhi(h) { h.sign(0, 0, 0, 'LODHI GARDEN', 'लोधी गार्डन', 2.2, '#2a6a2a'); h.cyl('#9a8a72', 40, 0, -40, 10, 11, 10, 8); h.dome('#8a7a62', 40, 10, -40, 10, 7); h.box('#9a8a72', -60, 0, 50, 22, 14, 22); h.dome('#8a7a62', -60, 14, 50, 8, 6); },
  jlnstadium(h) { h.sign(0, 0, 0, 'JAWAHARLAL NEHRU STADIUM', 'JLN Stadium', 3, '#1a3a7a'); },
  safdarjung(h) {
    h.lawn(0, 0, 200, 200); h.water(0, 70, 4, 60); const c = '#b9806a';
    h.box(RED, 0, 0, 0, 52, 8, 52); h.box(c, 0, 8, 0, 30, 16, 30); for (const s of [-1, 1]) for (const t of [-1, 1]) { h.cyl(c, s * 14, 8, t * 14, 2.4, 2.4, 18, 8); h.chhatri(s * 14, 26, t * 14, 0.8, c, MARBLE); }
    h.cyl('#e8dcc8', 0, 24, 0, 8, 8, 4, 18, 'conc', false); h.dome('#e8dcc8', 0, 28, 0, 9, 9, 0.8); h.finial(0, 37, 0, 1.4);
    h.sign(0, 90, 0, 'SAFDARJUNG TOMB', 'सफ़दरजंग का मक़बरा', 2.2, '#7a2a1a');
  },
  kalkaji(h) { h.sign(0, 0, 0, 'KALKAJI MANDIR', 'श्री कालकाजी मंदिर', 2.4, '#c01a1a'); h.shikhara('#e87a3a', 10, 0, 10, 10, 18, 6); },
  chhatarpur(h) { h.sign(0, 0, 0, 'CHHATARPUR MANDIR', 'श्री आद्य कात्यायनी शक्तिपीठ', 2.4, '#c04010'); h.shikhara('#f0e8dc', 20, 0, 20, 16, 26, 7); },
  rajghat(h) { h.lawn(0, 0, 140, 140, '#6a9c42'); h.pave(0, 0, 30, 30, '#8a8070'); h.box('#1a1a1a', 0, 0, 0, 4, 1.1, 4); h.cyl('#e86a10', 0, 1.1, 0, 0.1, 0.2, 0.7, 6, 'vc', false); h.sign(0, 30, 0, 'RAJ GHAT', 'महात्मा गांधी समाधि', 2.2, '#2a2a2a'); },
  dhaulakuan(h) { h.sign(0, 0, 0, 'DHAULA KUAN', 'Ring Road · NH-48', 5.5, '#1a6a2a'); },
  // fictional: Daggun's walled farmhouse in Sainik Farms (story finale)
  daggun(h) {
    h.lawn(0, 0, 250, 160, '#6a9a3e');
    const W = '#e9e2d2';
    h.wall(W, -125, -80, 125, -80, 3.2, 0.6); h.wall(W, -125, 80, 125, 80, 3.2, 0.6); h.wall(W, -125, -80, -125, 80, 3.2, 0.6);
    h.wall(W, 125, -80, 125, -9, 3.2, 0.6); h.wall(W, 125, 9, 125, 80, 3.2, 0.6);
    for (const sz of [-9, 9]) { h.box('#c8b898', 125, 0, sz, 2.2, 4.6, 2.2); h.box(GOLD, 125, 4.6, sz, 2.6, 0.4, 2.6, 0, 'vc', false); }
    h.box('#2a2a2a', 125, 0, 0, 0.3, 3.0, 16, 0, 'conc', false); // iron gate (see-through-ish, non-solid so you can ram it)
    h.pave(60, 0, 130, 10, '#b8ad98');
    // mansion: 3-storey white villa with columns, terrace and chhatris
    h.box(MARBLE, -40, 0, 0, 34, 11, 46); h.box('#d9cfbd', -40, 11, 0, 36, 0.6, 48, 0, 'conc', false); h.box(MARBLE, -46, 11.6, 0, 20, 4.5, 30, 0, 'conc', false);
    for (let k = -3; k <= 3; k++) h.cyl(WHITE, -21.5, 0, k * 5.5, 0.55, 0.65, 8.2, 10, 'conc', false);
    h.box(MARBLE, -21, 8.2, 0, 4, 0.8, 38, 0, 'conc', false);
    h.chhatri(-46, 16.1, -10, 0.9); h.chhatri(-46, 16.1, 10, 0.9); h.dome(MARBLE, -46, 16.1, 0, 4, 3.6, 0.3);
    h.water(10, 0, 24, 14); h.cyl(WHITE, 10, 0, 0, 1.2, 1.6, 1.6, 12, 'conc', false);
    h.rowTrees(-120, -72, 120, -72, 9, 1); h.rowTrees(-120, 72, 120, 72, 9, 1); h.trees(60, 40, 90, 40, 14, 0); h.trees(60, -40, 90, 40, 14, 0);
    for (const [px, pz] of [[100, -20], [100, 20], [40, -40], [40, 40]]) h.lamp(px, pz);
    h.sign(132, 14, Math.PI / 2, 'DAGGUN FARMS', 'Private Property · Kutton se saavdhan', 2.6, '#4a1a1a');
  },
  selectcity(h) { h.sign(0, 0, 0, 'SELECT CITYWALK', 'Saket · Mall', 6, '#6a1a5a'); },
};

// --- small geometric helpers that need raw GB access
function gb_stripes(h, px, y, pz, r) { for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; h.box('#2a2a2a', px + Math.cos(a) * r * 0.72, y + r * 0.55, pz + Math.sin(a) * r * 0.72, 0.18, r * 0.5, 0.18, -a, 'vc', false); } }
function gb_flutes(h, px, y, pz, rb, rt, ht, c) { for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; const rr = (rb + rt) / 2; h.box(c, px + Math.cos(a) * rr, y, pz + Math.sin(a) * rr, 1.2, ht - 1.2, 1.2, -a + Math.PI / 4, 'conc', false); } }
function gb_ring(h, px, pz, r0, r1, c) { h.cyl(c, px, 0.02, pz, r1, r1, 0.03, 40, 'agrass', false); }
function arcBlock(h, r0, r1, a0, a1, ht, c) {
  const n = 8; for (let k = 0; k < n; k++) {
    const t0 = a0 + (a1 - a0) * k / n, t1 = a0 + (a1 - a0) * (k + 1) / n, tm = (t0 + t1) / 2, rm = (r0 + r1) / 2;
    const L = rm * (t1 - t0) + 0.4; h.box(c, Math.cos(tm) * rm, 0, Math.sin(tm) * rm, r1 - r0, ht, L, -tm, 'conc');
    for (let j = 0; j < 3; j++) { const ta = t0 + (t1 - t0) * (j + 0.5) / 3; h.cyl('#ffffff', Math.cos(ta) * (r0 - 2.5), 0, Math.sin(ta) * (r0 - 2.5), 0.45, 0.5, 5.2, 8, 'conc', false); }
    h.box('#e8e6e0', Math.cos(tm) * (r0 - 1.5), 5.2, Math.sin(tm) * (r0 - 1.5), 3.4, 0.5, L, -tm, 'conc', false);
  }
}
function petal(h, px, y, pz, r, ht, a, tilt) {
  // tapered marble shell approximated by stacked rotated boxes leaning inward
  const n = 7; for (let k = 0; k < n; k++) { const t = k / n, w = r * Math.sin((t + 0.12) * Math.PI) * 1.1; const inward = t * t * r * tilt * 2; h.box(MARBLE, px - Math.cos(a) * inward, y + t * ht, pz - Math.sin(a) * inward, Math.max(0.5, w), ht / n + 0.1, Math.max(0.4, w * 0.35), -a + Math.PI / 2, 'plaster', false); }
}
