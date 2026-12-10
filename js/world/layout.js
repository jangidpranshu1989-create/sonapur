// Sonapur — handcrafted open world (IBD3D-style districts in one connected map).
// City grid (MG Road market, Mall Road, CBD towers, apartments, colony, park, station),
// NH-48 highway east to the Industrial Area and Sonapur International Airport,
// Gaon Road west to Rampur village (fields, pond, mandir, chaupal) and Daggun's farmhouse.
// Every building / tree / prop is an imported ready-made CC0 model (see assets/env/CREDITS.md);
// this file only decides WHERE things go (level design), nothing is modelled procedurally.

// ------------------------------------------------------------------ model catalogue
// h = real height in metres (uniform scale from the model's bbox), k = kind
// col: 'b' building OBB, 'c' trunk circle, 'p' small prop circle, null = no collider
export const CAT = {
  // city / commercial
  apt_in: { f: 'indian-apartment-building', h: 16, k: 'b' },
  shops: { f: 'indian-market-shop-row', h: 8.5, k: 'b' },
  kirana: { f: 'indian-kirana-grocery-shop', h: 4.6, k: 'b' },
  house_in: { f: 'indian-house', h: 9.5, k: 'b' },
  haveli: { f: 'indian-haveli-mansion', h: 13, k: 'b' },
  marla10: { f: '10-marla-house', h: 7.6, k: 'b' },
  marla5: { f: '5-marla-house', h: 10.5, k: 'b' },
  h30x40: { f: '30x40-house', h: 10.5, k: 'b' },
  kanal: { f: '1-kanal-house', h: 7.4, k: 'b' },
  pucca: { f: 'pucca-house', h: 6.6, k: 'b' },
  h3st: { f: 'three-storey-house', h: 11, k: 'b' },
  h2st: { f: 'two-storey-house', h: 7.6, k: 'b' },
  mall: { f: 'modern-shopping-mall', h: 30, k: 'b' },
  cinema: { f: 'modern-multiplex-cinema', h: 17, k: 'b' },
  hospital: { f: 'hospital-building', h: 20, k: 'b' },
  policest: { f: 'police-station-building', h: 10, k: 'b' },
  hotel: { f: 'hotel-building', h: 34, k: 'b' },
  office_gl: { f: 'glass-office-building', h: 46, k: 'b' },
  office_mid: { f: 'mid-rise-office-building', h: 30, k: 'b' },
  apt_mod: { f: 'modern-apartment-building', h: 32, k: 'b' },
  tower: { f: 'apartment-tower-block', h: 52, k: 'b' },
  apt_brick: { f: 'brick-apartment-building', h: 19, k: 'b' },
  apt_small: { f: 'small-apartment-building', h: 14, k: 'b' },
  pump: { f: 'petrol-pump-station', h: 8, k: 'b' },
  dhaba: { f: 'roadside-dhaba-restaurant', h: 5.6, k: 'b' },
  fastfood: { f: 'fast-food-restaurant', h: 7, k: 'b' },
  pharmacy: { f: 'pharmacy-store-building', h: 4.8, k: 'b' },
  station: { f: 'indian-railway-station', h: 11, k: 'b' },
  busstand: { f: 'indian-bus-stand', h: 5.6, k: 'b' },
  teastall: { f: 'indian-tea-stall', h: 3.4, k: 'b' },
  foodcart: { f: 'indian-street-food-cart', h: 2.3, k: 'p' },
  mandir: { f: 'small-hindu-mandir', h: 12, k: 'b' },
  temple_s: { f: 'south-indian-hindu-temple', h: 17, k: 'b' },
  gurdwara: { f: 'sikh-gurdwara', h: 19, k: 'b' },
  school: { f: 'modern-school-building', h: 9.5, k: 'b' },
  vschool: { f: 'village-school-building', h: 6.2, k: 'b' },
  market: { f: 'supermarket-building', h: 8.5, k: 'b' },
  // village
  vhouse: { f: 'indian-village-house', h: 5.2, k: 'b' },
  kutcha: { f: 'kutcha-house', h: 4.6, k: 'b' },
  vhouse2: { f: 'pakistani-village-house', h: 5.4, k: 'b' },
  vhouse3: { f: 'old-village-house', h: 6.2, k: 'b' },
  tinshed: { f: 'tin-shed-house', h: 4.6, k: 'b' },
  shack: { f: 'corrugated-tin-shack', h: 3.6, k: 'b' },
  // airport
  terminal: { f: 'airport-terminal-building', h: 24, k: 'b' },
  atc: { f: 'airport-control-tower', h: 42, k: 'b' },
  hangar: { f: 'aircraft-hangar', h: 22, k: 'b' },
  jet: { f: 'commercial-passenger-airliner', h: 12.5, k: 'b' },
  rjet: { f: 'regional-jet-airliner', h: 7.6, k: 'b' },
  jetbridge: { f: 'airport-jet-bridge', h: 6, k: 'b' },
  shuttle: { f: 'airport-shuttle-bus', h: 3.3, k: 'b' },
  bagcart: { f: 'airport-baggage-cart', h: 1.3, k: 'p' },
  fueltruck: { f: 'aircraft-fuel-tanker-truck', h: 3.4, k: 'b' },
  stairs: { f: 'airport-passenger-stairs-truck', h: 4.4, k: 'b' },
  windsock: { f: 'airport-windsock', h: 6.5, k: 'p' },
  tug: { f: 'aircraft-tow-tug', h: 1.9, k: 'p' },
  afire: { f: 'airport-fire-truck', h: 3.6, k: 'b' },
  beltl: { f: 'airport-belt-loader', h: 2.6, k: 'p' },
  // trees (Mint CC0)
  banyan: { f: 'banyan-tree', h: 15, k: 't', r: 1.4 },
  banyan_pl: { f: 'banyan-tree-with-stone-platform', h: 13, k: 'b' },
  banana: { f: 'banana-plant-tree', h: 5, k: 't', r: 0.3 },
  bpalm: { f: 'bottle-palm-tree', h: 7.5, k: 't', r: 0.4 },
  coco: { f: 'coconut-palm-tree', h: 13, k: 't', r: 0.35 },
  datepalm: { f: 'date-palm-tree', h: 10, k: 't', r: 0.4 },
  palm: { f: 'palm-tree', h: 11, k: 't', r: 0.35 },
  neem: { f: 'neem-tree', h: 11, k: 't', r: 0.5 },
  mango: { f: 'mango-tree', h: 10, k: 't', r: 0.5 },
  euca: { f: 'eucalyptus-tree', h: 19, k: 't', r: 0.35 },
  // animals (static, Mint CC0)
  buffalo: { f: 'asian-water-buffalo', h: 1.5, k: 'p' },
  cow: { f: 'dairy-cow', h: 1.5, k: 'p' },
  // street furniture (Mint CC0)
  led: { f: 'modern-led-street-light', h: 9, k: 'p', r: 0.15 },
  busstop: { f: 'metal-bus-stop-shelter', h: 2.9, k: 'p' },
  ebox: { f: 'street-electrical-box', h: 1.6, k: 'p' },
  bench: { f: 'park-bench', h: 0.95, k: 'p' },
  // Poly Haven CC0 photoscans
  barrier: { f: 'ph_concrete_road_barrier_02', h: 1.11, k: 'w' },
  lamp_ph: { f: 'ph_street_lamp_01', h: 3.9, k: 'p', r: 0.12 },
  ubox: { f: 'ph_utility_box_01', h: 1.12, k: 'p' },
  bin: { f: 'ph_metal_trash_can', h: 0.91, k: 'p' },
  shrub: { f: 'ph_shrub_02', h: 1.7, k: 'd' },
  shrub2: { f: 'ph_shrub_03', h: 0.6, k: 'd' },
  grass: { f: 'ph_grass_medium_02', h: 0.45, k: 'd' },
  boulder: { f: 'ph_boulder_01', h: 1.0, k: 'p' },
  rocks: { f: 'ph_rock_moss_set_01', h: 1.77, k: 'd' },
  crate: { f: 'ph_wooden_crate_01', h: 0.35, k: 'd' },
  tyre: { f: 'ph_old_tyre', h: 0.6, k: 'd' },
  barrels: { f: 'ph_wooden_barrels_01', h: 0.96, k: 'd' },
  seating: { f: 'ph_modular_street_seating', h: 0.95, k: 'p' },
};

// ------------------------------------------------------------------ deterministic rng
let _s = 1337;
const rnd = () => { _s = (_s * 16807) % 2147483647; return (_s - 1) / 2147483646; };
const pick = (a) => a[Math.floor(rnd() * a.length) % a.length];
const R = (a, b) => a + (b - a) * rnd();

// ------------------------------------------------------------------ roads
// cls: 0 expressway 1 highway 2 main 3 secondary 4 street 5 village pakka 6 gali 7 kaccha track
export const ROADS = [];
const road = (pts, cls, name, o = {}) => ROADS.push({ pts, cls, name, ...o });
function curve(ctrl, step = 14) { // centripetal-ish Catmull-Rom through control points
  const out = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    const L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), n = Math.max(1, Math.round(L / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([Math.round(f(p0[0], p1[0], p2[0], p3[0]) * 10) / 10, Math.round(f(p0[1], p1[1], p2[1], p3[1]) * 10) / 10]);
    }
  }
  out.push(ctrl[ctrl.length - 1]); return out;
}

// city grid
export const CITY = { x0: -600, x1: 600, z0: -480, z1: 480 };
const AV = [-600, -400, -200, 0, 200, 400, 600], ST = [-480, -320, -160, 0, 160, 320, 480];
const AVN = { '-600': 'Ring Road (West)', '-400': 'Gandhi Marg', '-200': 'Tilak Marg', 0: 'Nehru Marg', 200: 'Patel Marg', 400: 'Shastri Marg', 600: 'Ring Road (East)' };
const STN = { '-480': 'Station Road', '-320': 'Civil Lines', '-160': 'Mall Road', 0: 'MG Road', 160: 'Colony Road', 320: 'Park Road', 480: 'Ring Road (South)' };
for (const x of AV) road(ST.map(z => [x, z]), Math.abs(x) === 600 ? 3 : x === 0 ? 2 : 4, AVN[x]);
for (const z of ST) road(AV.map(x => [x, z]), Math.abs(z) === 480 ? 3 : z === 0 ? 2 : 4, STN[z]);
// colony galis (mid-block lanes in the residential south-west)
for (const x of [-500, -300, -100]) road([[x, 160], [x, 320], [x, 480]], 6, 'Gali No. ' + (x / -100 | 0));
road([[-600, 400], [-400, 400], [-200, 400], [0, 400]], 6, 'Colony Gali');
road([[-600, 240], [-400, 240], [-200, 240], [0, 240]], 6, 'Mandir Gali');
// station forecourt road
road([[-260, -480], [-260, -560], [260, -560], [260, -480]], 4, 'Station Approach');

// NH-48 east: city → industrial area → airport
export const AIR = { x0: 1450, x1: 2900, z0: -700, z1: 520, rwz: -430, rwx0: 1550, rwx1: 2800, rww: 46 };
const NH = curve([[600, 0], [800, 0], [1000, -20], [1200, 30], [1380, 60], [1560, 60]], 16);
road(NH, 1, 'NH-48 Airport Expressway');
// airport landside loop (terminal frontage + parking)
road([[1560, 60], [1700, 140], [2300, 140], [2380, 200], [2300, 260], [1700, 260], [1620, 200], [1700, 140]], 3, 'Terminal Road');
road([[1560, 60], [1600, -60], [1600, -180]], 5, 'Cargo Road');
// industrial area spurs south of the highway
road([[900, -6], [900, 140], [900, 300]], 4, 'Udyog Marg');
road([[1100, 10], [1100, 140], [1100, 300]], 4, 'Factory Road');
road([[900, 140], [1100, 140]], 6, 'Godown Gali');
road([[900, 300], [1100, 300]], 6, 'Godown Gali 2');
// highway south loop back into the city ring (longer drives)
road(curve([[600, 480], [760, 520], [960, 460], [1100, 300]], 16), 3, 'Bypass Road');

// Gaon Road west to Rampur
export const VIL = { x0: -2600, x1: -1250, z0: -600, z1: 700, cx: -1820, cz: 90 };
const GR = curve([[-600, 0], [-800, 0], [-1000, 30], [-1200, 80], [-1420, 90], [-1650, 90], [-1820, 90]], 16);
road(GR, 3, 'Gaon Road (SH-12)');
// village lanes
road([[-1820, 90], [-1980, 90], [-2160, 110], [-2320, 160]], 5, 'Rampur Main Road');
road(curve([[-1820, 90], [-1830, -60], [-1870, -220], [-1960, -360]], 14), 5, 'Talab Road');
road(curve([[-1820, 90], [-1800, 240], [-1840, 380], [-1960, 500]], 14), 5, 'Khet Road');
road(curve([[-1650, 90], [-1640, -120], [-1580, -300], [-1500, -430]], 14), 7, 'Kaccha Rasta');
road(curve([[-1980, 90], [-1990, 240], [-2060, 330], [-2200, 400]], 14), 7, 'Farmhouse Rasta');
road(curve([[-1980, 90], [-2000, -80], [-2100, -180]], 14), 6, 'Kumhar Gali');
road(curve([[-2160, 110], [-2200, -30], [-2320, -120]], 14), 7, 'Kaccha Rasta 2');
road(curve([[-1830, -60], [-1700, -40], [-1650, -40]], 14), 6, 'Chaupal Gali');

// ------------------------------------------------------------------ zones (codes shared with the rest of the game)
// 0 open 1 colony 2 apartments 3 commercial 4 oldcity 7 village 8 industrial 9 institutional 10 park 11 forest 12 farmland 13 water 14 airport
export const ZONE_NAMES = { unknown: 0, colony: 1, apartments: 2, commercial: 3, oldcity: 4, lutyens: 5, slum: 6, village: 7, industrial: 8, institutional: 9, park: 10, forest: 11, farmland: 12, water: 13, airport: 14, military: 15, rail: 16 };
export const POND = { x: -1960, z: -250, rx: 70, rz: 48 };
export const FIELDS = [
  [-1760, -560, -1660, -140], [-1640, -560, -1420, -460], [-1560, -400, -1330, -160], [-1560, 130, -1330, 420],
  [-1780, 300, -1640, 640], [-2150, 470, -1900, 680], [-2560, -40, -2360, 300], [-2560, -560, -2240, -300], [-2160, -560, -2000, -380],
  [-1300, 160, -1100, 440], [-1300, -420, -1080, -150], [-2560, 350, -2330, 680],
];
export const FARMHOUSE = { x: -2260, z: 440, r: 120 };
export function zoneOf(x, z) {
  const dp = ((x - POND.x) / POND.rx) ** 2 + ((z - POND.z) / POND.rz) ** 2; if (dp < 1) return 13;
  if (x >= AIR.x0 && x <= AIR.x1 && z >= AIR.z0 && z <= AIR.z1) return 14;
  if (x >= 860 && x <= 1160 && z >= 40 && z <= 340) return 8;
  for (const f of FIELDS) if (x >= f[0] && x <= f[2] && z >= f[1] && z <= f[3]) return 12;
  if (x >= VIL.x0 && x <= VIL.x1 && z >= VIL.z0 && z <= VIL.z1) return 7;
  if (x >= CITY.x0 - 40 && x <= CITY.x1 + 40 && z >= CITY.z0 - 120 && z <= CITY.z1 + 40) {
    if (x > 200 && x < 400 && z > 160 && z < 320) return 10;                // Gandhi Park
    if (z > -40 && z < 40 || (x > 200 && z > -160 && z < 0)) return 3;      // MG Road bazaar / mall
    if (z < -160 && x >= 200) return 3;                                       // CBD
    if (z < -160 && x < -200) return 2;                                       // apartments
    if (z < -160) return 9;                                                   // civic
    if (z > 160 && x < 200) return 1;                                         // colony
    if (z > 0 && x >= 200) return 3;
    return 4;                                                                 // old bazaar blocks
  }
  if (Math.abs(z) > 650 || x > 2900 || x < -2600) return 11;
  return 0;
}

// ------------------------------------------------------------------ placements
export const PLACE = [];   // { m, x, z, ry, s? }
const occ = [];            // footprints [x0,z0,x1,z1]
const free = (x0, z0, x1, z1) => { for (const o of occ) if (x0 < o[2] && x1 > o[0] && z0 < o[3] && z1 > o[1]) return false; return true; };
let BB = null; // model bbox info, filled by setModelBounds before generate()
export function setModelBounds(bb) { BB = bb; }
function dims(m, s = 1) { const b = BB[CAT[m].f]; const k = CAT[m].h * s / (b.max[1] - b.min[1]); return [(b.max[0] - b.min[0]) * k, (b.max[2] - b.min[2]) * k]; }
// place with the model's front (+Z) facing direction ry; returns false if blocked
function put(m, x, z, ry = 0, o = {}) {
  const [w, d] = dims(m, o.s || 1); const q = Math.round(ry / (Math.PI / 2)) & 1; const hw = (q ? d : w) / 2, hd = (q ? w : d) / 2;
  if (!o.force && !free(x - hw, z - hd, x + hw, z + hd)) return false;
  if (CAT[m].k === 'b') occ.push([x - hw, z - hd, x + hw, z + hd]);
  PLACE.push({ m, x, z, ry, s: o.s || 1 }); return true;
}
const S = Math.PI, E = Math.PI / 2, W = -Math.PI / 2, N = 0; // facing: N = +z (south on map), etc.
const FACE = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 };

// road clearance (half width + footpath) for a class
export const HALF = [12, 9, 8.5, 7.5, 6.5, 4, 3.2, 2.6];
export const FOOT = [0, 0, 3.4, 3, 2.6, 0, 0, 0];
const SETBACK = (c) => HALF[c] + FOOT[c] + 1.2;

// frontage: walk along a block side and line it with buildings from a palette
function frontage(ax, az, bx, bz, faceKey, pal, o = {}) {
  const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L; let t = o.start ?? 4;
  const ry = FACE[faceKey]; const nx = Math.sin(ry), nz = Math.cos(ry);
  while (t < L - (o.end ?? 4)) {
    const m = pick(pal); const [w, d] = dims(m); const span = w;
    if (t + span > L - (o.end ?? 4)) { t += 6; continue; }
    const c = t + span / 2; const off = d / 2 + (o.back || 0) + R(0, o.jit || 0);
    const x = ax + ux * c - nx * off, z = az + uz * c - nz * off;
    if (put(m, x, z, ry + (o.rot ? R(-o.rot, o.rot) : 0))) t += span + (o.gap ?? R(1.5, 3.5)); else t += 5;
  }
}
// block between avenues/streets: (x0,z0)-(x1,z1) = road centrelines; cls of each side
function block(x0, z0, x1, z1, pal, o = {}) {
  const cN = o.cN ?? 4, cS = o.cS ?? 4, cW = o.cW ?? 4, cE = o.cE ?? 4;
  const iN = z0 + SETBACK(cN), iS = z1 - SETBACK(cS), iW = x0 + SETBACK(cW), iE = x1 - SETBACK(cE);
  const p = o.pal2 || pal;
  frontage(iW, iN, iE, iN, '-z', pal, o);   // north side faces north road
  frontage(iW, iS, iE, iS, '+z', pal, o);   // south side
  frontage(iW, iN, iW, iS, '-x', p, { ...o, start: 26, end: 26 });
  frontage(iE, iN, iE, iS, '+x', p, { ...o, start: 26, end: 26 });
}

export const LAMPS = [];   // lamp head positions (flat xyz) for night glow
export const NAMED = {};   // key -> {x, z, name}

export function generate() {
  _s = 1337; PLACE.length = 0; occ.length = 0; LAMPS.length = 0;
  // ---------------- landmarks first (they reserve space)
  put('station', 0, -610, 0, { force: true }); NAMED.station = { x: 0, z: -566, name: 'Sonapur Junction Railway Station' };
  put('busstand', -150, -600, 0); NAMED.busstand = { x: -150, z: -566, name: 'Sonapur ISBT' };
  put('mall', 300, -86, 0, { force: true }); NAMED.mall = { x: 300, z: -14, name: 'Phoenix Sonapur Mall' };
  put('cinema', 500, -96, 0); NAMED.cinema = { x: 500, z: -14, name: 'PVR Sonapur' };
  put('hospital', 100, -240, Math.PI); NAMED.hospital = { x: 100, z: -307, name: 'Sonapur Civil Hospital' };
  put('policest', -100, -236, Math.PI); NAMED.police = { x: -100, z: -307, name: 'Kotwali Police Station' };
  put('school', -300, -240, Math.PI); NAMED.college = { x: -300, z: -307, name: 'Sonapur Degree College' };
  put('gurdwara', -100, -400, 0); put('temple_s', -300, 80, 0);
  put('hotel', 500, -400, Math.PI); NAMED.hotel = { x: 500, z: -467, name: 'Taj Sonapur Hotel' };
  put('office_gl', 300, -390, Math.PI); NAMED.times = { x: 300, z: -467, name: 'Sonapur Times Tower' };
  put('office_mid', 300, -240, 0); put('tower', 500, -240, 0); put('apt_mod', 460, 240, -Math.PI / 2);
  put('pump', 640, 40, -Math.PI / 2, { force: true }); put('pump', -720, -40, Math.PI, { force: true }); put('pump', 1300, 80, 0, { force: true });
  // ---------------- city blocks
  const BAZ = ['shops', 'shops', 'kirana', 'h3st', 'marla5', 'shops', 'pharmacy'];
  const RES = ['house_in', 'marla10', 'marla5', 'h30x40', 'kanal', 'h2st', 'h3st', 'pucca', 'house_in'];
  const APT = ['apt_in', 'apt_brick', 'apt_small', 'apt_in', 'apt_mod'];
  const CBD = ['office_mid', 'apt_mod', 'hotel', 'office_gl', 'apt_brick'];
  for (let i = 0; i < AV.length - 1; i++) for (let j = 0; j < ST.length - 1; j++) {
    const x0 = AV[i], x1 = AV[i + 1], z0 = ST[j], z1 = ST[j + 1];
    const cls = (x, isAv) => isAv ? (Math.abs(x) === 600 ? 3 : x === 0 ? 2 : 4) : (Math.abs(x) === 480 ? 3 : x === 0 ? 2 : 4);
    const o = { cW: cls(x0, 1), cE: cls(x1, 1), cN: cls(z0, 0), cS: cls(z1, 0) };
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (cx > 200 && cx < 400 && cz > 160 && cz < 320) continue; // park
    if (cz < -160 && cx > 200) block(x0, z0, x1, z1, CBD, { ...o, gap: 8 });
    else if (cz < -160 && cx < -200) block(x0, z0, x1, z1, APT, { ...o, gap: 6 });
    else if (cz < -160) block(x0, z0, x1, z1, ['apt_small', 'h3st', 'market', 'apt_brick'], { ...o, gap: 6 });
    else if (cz > -160 && cz < 160) block(x0, z0, x1, z1, BAZ, { ...o, gap: R(0.5, 1.5), pal2: ['shops', 'kirana', 'h3st', 'fastfood', 'market'] });
    else if (cx < 200) block(x0, z0, x1, z1, RES, { ...o, gap: R(2, 4), back: 0.5, cN: z0 === 160 ? 4 : 6, cS: z1 === 480 ? 3 : 6, cW: Math.abs(x0) === 600 ? 3 : (x0 % 200 ? 6 : 4), cE: x1 % 200 ? 6 : 4 });
    else block(x0, z0, x1, z1, ['market', 'fastfood', 'apt_small', 'pharmacy', 'h3st', 'shops'], { ...o, gap: 5 });
  }
  // colony galis split the residential blocks: line both sides of each gali too
  for (const x of [-500, -300, -100]) for (const [z0, z1] of [[160, 240], [240, 320], [320, 400], [400, 480]]) {
    frontage(x - SETBACK(6), z0 + 10, x - SETBACK(6), z1 - 10, '+x', RES, { gap: 2, start: 4, end: 4 });
    frontage(x + SETBACK(6), z0 + 10, x + SETBACK(6), z1 - 10, '-x', RES, { gap: 2, start: 4, end: 4 });
  }
  // street vendors on MG Road
  for (let x = -560; x < 560; x += 60) if (Math.abs(x) > 30) { const z = rnd() < 0.5 ? -15.5 : 15.5; put(rnd() < 0.5 ? 'teastall' : 'foodcart', x + R(-8, 8), z, z < 0 ? 0 : Math.PI); }
  // Gandhi Park
  NAMED.seaface = { x: 300, z: 240, name: 'Gandhi Park' };
  for (let k = 0; k < 46; k++) { const x = R(214, 386), z = R(174, 306); if (Math.hypot(x - 300, z - 240) < 22) continue; put(pick(['neem', 'mango', 'neem', 'bpalm', 'banyan']), x, z, R(0, 6.28)); }
  for (let k = 0; k < 14; k++) { const a = k / 14 * 6.28; put('bench', 300 + Math.cos(a) * 28, 240 + Math.sin(a) * 28, -a + Math.PI / 2 + Math.PI); }
  put('mandir', 300, 240, 0, { force: true, s: 0.7 });
  for (let k = 0; k < 40; k++) put(pick(['shrub', 'shrub2', 'grass']), R(212, 388), R(172, 308), R(0, 6.28));
  // ---------------- street furniture along city roads (LED lamps, trees, bus stops, boxes)
  const avPts = []; for (const x of AV) for (let z = -470; z < 470; z += 32) avPts.push([x, z, 1]);
  const stPts = []; for (const z of ST) for (let x = -590; x < 590; x += 32) stPts.push([x, z, 0]);
  for (const [x, z, av] of [...avPts, ...stPts]) {
    if (AV.some(a => Math.abs((av ? z : x) - (av ? ST : AV).find(() => false) ?? 0) < 0)) continue;
    const along = av ? z : x; if ((av ? ST : AV).some(v => Math.abs(along - v) < 16)) continue; // keep junctions clear
    const c = av ? (Math.abs(x) === 600 ? 3 : x === 0 ? 2 : 4) : (Math.abs(z) === 480 ? 3 : z === 0 ? 2 : 4);
    const off = HALF[c] + 0.6; const side = (Math.round(along / 32) & 1) ? 1 : -1;
    const lx = av ? x + side * off : x, lz = av ? z : z + side * off;
    const ry = av ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : (side > 0 ? Math.PI : 0);
    put('led', lx, lz, ry + Math.PI / 2 * 0, { force: true }); LAMPS.push(lx - Math.sin(ry) * 1.8, 8.6, lz - Math.cos(ry) * 1.8);
    // trees on the opposite footpath of the big roads
    if (c <= 3 || rnd() < 0.5) { const tx = av ? x - side * (HALF[c] + FOOT[c] - 0.9) : x + R(-4, 4), tz = av ? z + R(-4, 4) : z - side * (HALF[c] + FOOT[c] - 0.9); put(pick(['neem', 'mango', 'neem', 'bpalm']), tx, tz, R(0, 6.28), { force: true }); }
    if (rnd() < 0.08) put('busstop', av ? x + side * (HALF[c] + FOOT[c] - 0.8) : x + 10, av ? z + 10 : z + side * (HALF[c] + FOOT[c] - 0.8), ry, { force: true });
    else if (rnd() < 0.1) put(pick(['ubox', 'bin', 'ebox']), av ? x - side * (HALF[c] + 0.6) : x + 6, av ? z + 6 : z - side * (HALF[c] + 0.6), ry, { force: true });
  }
  // city edge greenery (outside the ring)
  for (let k = 0; k < 160; k++) { const a = rnd() * 6.28, r = R(0, 1); const x = (rnd() < 0.5 ? -1 : 1) * R(640, 760), z = R(-560, 560); if (Math.abs(z) < 30 || Math.abs(z - 40) < 40) continue; put(pick(['neem', 'euca', 'mango', 'shrub']), x, z, R(0, 6.28)); }
  for (let k = 0; k < 120; k++) { const x = R(-640, 640), z = (rnd() < 0.5 ? R(-720, -640) : R(520, 640)); put(pick(['neem', 'euca', 'mango', 'shrub', 'datepalm']), x, z, R(0, 6.28)); }
  // ---------------- NH-48: eucalyptus rows + median barriers + highway lamps
  for (let i = 0; i < NH.length - 1; i++) {
    const [ax, az] = NH[i], [bx, bz] = NH[i + 1]; const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, nx = uz, nz = -ux;
    for (let t = 0; t < L; t += 1.56) { const x = ax + ux * t, z = az + uz * t; if (x > 640 && x < 1540 && Math.abs(x - 900) > 14 && Math.abs(x - 1100) > 14 && Math.abs(x - 1300) > 30) PLACE.push({ m: 'barrier', x, z, ry: Math.atan2(ux, uz) + Math.PI / 2, s: 1 }); }
    for (let t = 0; t < L; t += 9) { const x = ax + ux * t, z = az + uz * t; if (x < 650 || x > 1530 || Math.abs(x - 900) < 30 || Math.abs(x - 1100) < 30 || Math.abs(x - 1300) < 50) continue; for (const sd of [-1, 1]) if (rnd() < 0.8) put('euca', x + nx * sd * R(15, 19), z + nz * sd * R(15, 19), R(0, 6.28), { force: true }); }
    if (i % 3 === 0 && ax > 640) { const ry = Math.atan2(ux, uz); for (const sd of [-1, 1]) { const x = ax + nx * sd * 10.2, z = az + nz * sd * 10.2; PLACE.push({ m: 'led', x, z, ry: ry + (sd > 0 ? -Math.PI / 2 : Math.PI / 2), s: 1 }); LAMPS.push(x - nx * sd * 1.8, 8.6, z - nz * sd * 1.8); } }
  }
  put('dhaba', 1220, -50, Math.PI); NAMED.dhaba = { x: 1220, z: -24, name: 'Highway King Dhaba' };
  // ---------------- industrial area (godowns, sheds)
  NAMED.warehouse = { x: 1000, z: 220, name: 'Daggun Godown, Industrial Area' };
  for (const [x0, z0, x1, z1] of [[900, 20, 1100, 140], [900, 140, 1100, 300]]) block(x0, z0, x1, z1, ['tinshed', 'shack', 'tinshed', 'hangar'], { cN: z0 === 20 ? 1 : 6, cS: 6, cW: 4, cE: 4, gap: 6 });
  for (let k = 0; k < 40; k++) put(pick(['barrels', 'crate', 'tyre', 'crate']), R(910, 1090), R(150, 290), R(0, 6.28));
  // ---------------- airport
  NAMED.airport = { x: 2000, z: 162, name: 'Sonapur International Airport' };
  put('terminal', 2000, 80, Math.PI, { force: true });
  put('atc', 2480, -120, 0, { force: true }); put('hangar', 1640, -260, 0, { force: true }); put('hangar', 1720, -260, 0, { force: true });
  put('jet', 1870, -150, Math.PI / 2 * 0 + Math.PI, { force: true }); put('jet', 2120, -150, Math.PI, { force: true }); put('rjet', 2330, -160, Math.PI, { force: true });
  put('jetbridge', 1900, -30, Math.PI, { force: true }); put('jetbridge', 2100, -30, Math.PI, { force: true });
  for (const [m, x, z] of [['stairs', 2300, -130], ['fueltruck', 1930, -200], ['tug', 2150, -95], ['beltl', 1840, -110], ['bagcart', 1960, -100], ['bagcart', 1965, -96], ['shuttle', 2240, -80], ['afire', 2520, -60], ['fueltruck', 2180, -205]]) put(m, x, z, R(0, 6.28), { force: true });
  put('windsock', 2700, -500, 0, { force: true }); put('windsock', 1600, -500, 0, { force: true });
  for (let x = 1720; x <= 2280; x += 28) for (const z of [128, 272]) { put('palm', x, z, R(0, 6), { force: true }); }
  for (let x = 1720; x <= 2280; x += 40) { put('led', x, 200, 0, { force: true }); LAMPS.push(x, 8.6, 198); }
  // ---------------- Rampur village
  NAMED.village = { x: -1820, z: 90, name: 'Rampur Gaon' };
  put('banyan_pl', -1850, 130, 0, { force: true }); NAMED.chaupal = { x: -1850, z: 112, name: 'Rampur Chaupal (Bargad)' };
  put('mandir', -1790, 140, Math.PI, { force: true }); put('vschool', -1700, 140, Math.PI); NAMED.vschool = { x: -1700, z: 112, name: 'Rampur Sarkari School' };
  put('teastall', -1760, 70, 0); put('kirana', -1880, 64, 0); put('teastall', -1680, 68, 0); put('dhaba', -1520, 60, 0);
  NAMED.docks = { x: -1640, z: -40, name: 'Rampur Anaaj Mandi' };
  put('tinshed', -1620, -60, -Math.PI / 2); put('tinshed', -1680, -70, 0); put('shack', -1700, -20, Math.PI);
  const VH = ['vhouse', 'kutcha', 'vhouse2', 'vhouse3', 'vhouse', 'kutcha', 'pucca', 'tinshed'];
  const vroads = ROADS.filter(r => r.cls >= 5 && r.pts[0][0] < -1200);
  for (const r of vroads) for (let i = 0; i < r.pts.length - 1; i++) {
    const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1]; const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    for (let t = 3; t < L; t += R(10, 18)) {
      for (const sd of [-1, 1]) {
        if (rnd() < 0.35) continue; const m = pick(VH); const [w, d] = dims(m); const off = HALF[r.cls] + 3 + d / 2 + R(0, 4);
        const x = ax + ux * t + uz * sd * off, z = az + uz * t - ux * sd * off; const ry = Math.atan2(-uz * sd, ux * sd);
        if (zoneOf(x, z) === 12 || zoneOf(x, z) === 13) continue;
        if (put(m, x, z, ry + R(-0.12, 0.12)) && rnd() < 0.35) put(pick(['banana', 'neem', 'mango', 'coco']), x + R(-10, 10), z + R(-10, 10), R(0, 6.28));
      }
    }
  }
  // farmhouse (Daggun's haveli compound)
  NAMED.mansion = { x: FARMHOUSE.x, z: FARMHOUSE.z, name: 'Daggun Farmhouse' }; NAMED.islandGate = { x: -2200, z: 400, name: 'Daggun Farmhouse Gate' };
  put('haveli', FARMHOUSE.x - 10, FARMHOUSE.z + 20, Math.PI * 0.75, { force: true });
  for (let k = 0; k < 24; k++) { const a = k / 24 * 6.28; put(pick(['palm', 'coco', 'datepalm']), FARMHOUSE.x + Math.cos(a) * 62, FARMHOUSE.z + Math.sin(a) * 62, R(0, 6), { force: true }); }
  // pond: palms + buffalo
  for (let k = 0; k < 22; k++) { const a = rnd() * 6.28; put(pick(['coco', 'banana', 'neem', 'coco']), POND.x + Math.cos(a) * (POND.rx + R(8, 20)), POND.z + Math.sin(a) * (POND.rz + R(8, 20)), R(0, 6.28)); }
  for (let k = 0; k < 7; k++) { const a = rnd() * 6.28; put('buffalo', POND.x + Math.cos(a) * (POND.rx + 4), POND.z + Math.sin(a) * (POND.rz + 4), R(0, 6.28)); }
  // fields: tree lines on the bunds, cattle, haystack-ish shrubs
  for (const f of FIELDS) {
    for (let x = f[0] + 4; x < f[2]; x += R(16, 30)) { if (rnd() < 0.6) put(pick(['neem', 'euca', 'mango', 'datepalm']), x, f[1] - 3, R(0, 6)); }
    if (rnd() < 0.7) for (let k = 0; k < 3; k++) put('cow', R(f[0] + 8, f[2] - 8), R(f[1] + 8, f[3] - 8), R(0, 6.28));
  }
  // countryside trees between village and city
  for (let k = 0; k < 260; k++) { const x = R(-1300, -640), z = R(-650, 650); if (Math.abs(z - 40 - (x + 640) * -0.1) < 24) continue; if (zoneOf(x, z) === 12) continue; put(pick(['neem', 'euca', 'mango', 'banyan', 'shrub', 'rocks', 'shrub']), x, z, R(0, 6.28)); }
  for (let k = 0; k < 220; k++) { const x = R(-2580, -1300), z = R(-640, 680); const zn = zoneOf(x, z); if (zn === 12 || zn === 13) continue; put(pick(['neem', 'mango', 'euca', 'shrub', 'banana', 'boulder', 'grass', 'shrub2']), x, z, R(0, 6.28)); }
  // village power lines: Poly Haven street lamps along Gaon Road
  for (let i = 0; i < GR.length - 1; i += 2) { const [ax, az] = GR[i], [bx, bz] = GR[i + 1]; const L = Math.hypot(bx - ax, bz - az) || 1, nx = (bz - az) / L, nz = -(bx - ax) / L; const x = ax + nx * 9, z = az + nz * 9; put('lamp_ph', x, z, Math.atan2(-nx, -nz), { force: true }); LAMPS.push(x - nx * 0.6, 3.7, z - nz * 0.6); }
  // open land east of the city / around the airport
  for (let k = 0; k < 200; k++) { const x = R(640, 1450), z = R(-650, 650); if (zoneOf(x, z) === 8) continue; if (Math.abs(z - (x < 1200 ? 0 : 40)) < 30) continue; put(pick(['neem', 'euca', 'shrub', 'boulder', 'datepalm', 'grass']), x, z, R(0, 6.28)); }
  for (let k = 0; k < 120; k++) { const x = R(1450, 2900), z = rnd() < 0.5 ? R(330, 640) : R(-690, -560); put(pick(['neem', 'euca', 'shrub', 'grass']), x, z, R(0, 6.28)); }
  return PLACE;
}

// ------------------------------------------------------------------ places (map labels) + POIs
export const PLACES = [
  ['Sonapur City', 0, 0, 'town'], ['Sadar Bazaar', -400, 0, 'suburb'], ['Mall Road', 300, -110, 'suburb'], ['CBD', 400, -330, 'suburb'],
  ['Civil Lines', -100, -330, 'suburb'], ['Sonapur Heights', -400, -330, 'suburb'], ['Model Colony', -300, 320, 'suburb'], ['Gandhi Park', 300, 240, 'neighbourhood'],
  ['Station Road', 0, -540, 'neighbourhood'], ['Industrial Area', 1000, 200, 'suburb'], ['Sonapur Airport', 2050, -150, 'town'], ['Rampur Gaon', -1820, 90, 'village'],
  ['Rampur Talab', POND.x, POND.z, 'hamlet'], ['Daggun Farms', FARMHOUSE.x, FARMHOUSE.z, 'neighbourhood'], ['NH-48', 1100, -40, 'locality'], ['Rampur Khet', -1450, 280, 'locality'],
];
export const POIS = {
  fuel: [['BharatOil Ring Road', 640, 40], ['HinduPetro Gaon Road', -720, -40], ['Nayan Fuels NH-48', 1300, 80]],
  food: [['Sharma Chaat Bhandar', -380, 18], ['Bittu Tikki Wala', -120, -18], ['Chai Sutta Bar', 120, 18], ['Highway King Dhaba', 1220, -30], ['Rampur Chai Point', -1760, 76], ['Gaon ki Rasoi Dhaba', -1520, 66], ['Momo Point', 460, 18], ['Lassi Corner', -520, -18]],
  garage: [['Kabir Motors', -560, -170], ['Highway Puncture Wala', 1240, 30]],
};
export const LANDMARKS = [
  ['station', 'Sonapur Junction', 0, -610, 80], ['mall', 'Phoenix Sonapur Mall', 300, -86, 70], ['airport', 'Sonapur Airport', 2000, 80, 120], ['hospital', 'Civil Hospital', 100, -240, 40],
  ['police', 'Kotwali', -100, -236, 40], ['park', 'Gandhi Park', 300, 240, 60], ['chaupal', 'Rampur Chaupal', -1850, 130, 40], ['daggun', 'Daggun Farmhouse', FARMHOUSE.x, FARMHOUSE.z, 150, true],
];

// Old Delhi-era hard-coded spots (missions, venues, safehouses) are remapped onto the nearest Sonapur district.
const ANCH = [
  [-1300, -1800, 380, -300], [1100, -1700, 480, -250], [-1420, -1700, 260, -300], [1700, -250, 560, -100], [-1500, 1700, -480, -320], [-3800, -4400, -470, 20],
  [-1500, -3160, -160, -430], [-1120, -3290, 0, -540], [-1180, -6060, -120, -260], [-1550, -8400, -300, -260], [-5200, -10450, -1640, -40], [1250, 5000, -330, 330],
  [640, 6900, -120, 400], [2150, 6850, 450, -400], [4600, 8500, 1000, 220], [-1100, 9300, 300, -40], [-350, 10180, 500, 300], [-3500, 6560, 500, 120],
  [-1150, 11800, -2200, 400], [-9900, 7550, -2050, 300], [-12070, -1500, -1300, -440], [200, 70, 300, 240], [-1891, 5256, 100, -300], [-1679, -1367, -100, -300], [-2800, -3884, -150, -540],
];
export function relocate(x, z) {
  if (Math.abs(x) < 3000 && Math.abs(z) < 800 && !(Math.abs(x) > 800 || Math.abs(z) > 700)) return { x, z };
  let best = ANCH[0], bd = 1e18; for (const a of ANCH) { const d = (a[0] - x) ** 2 + (a[1] - z) ** 2; if (d < bd) { bd = d; best = a; } }
  return { x: best[2] + Math.max(-60, Math.min(60, (x - best[0]) * 0.12)), z: best[3] + Math.max(-60, Math.min(60, (z - best[1]) * 0.12)) };
}
