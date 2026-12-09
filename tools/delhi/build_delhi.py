#!/usr/bin/env python3
"""Real Delhi world builder for Sonapur.

Reads an OpenStreetMap extract of Delhi (Geofabrik northern-zone -> osmium extract) and writes the
compact game data in assets/delhi/:

  meta.json        projection, bounds, tile grid, names, POIs by category, place labels, landmarks
  roads.bin        every drivable road (motorway .. residential) as a node/way graph with bridge
                   elevations (flyovers ramp up/down), lanes, one-way, names
  rails.bin        railway + metro lines (elevated viaducts keep their height, tunnels flagged)
  t/<i>_<j>.bin    1 km tiles: zone raster (25 m), building footprints, ground areas (triangulated)

Usage:
  osmium extract -b 77.02,28.49,77.34,28.74 northern-zone-latest.osm.pbf -o delhi.pbf
  python3 tools/delhi/build_delhi.py delhi.pbf assets/delhi

Map data (c) OpenStreetMap contributors, ODbL 1.0.
"""
import sys, os, math, json, struct, re, collections, random
import numpy as np
import osmium
import shapely
from shapely.geometry import Polygon, MultiPolygon, LineString, Point, box
from shapely import wkb as swkb
from shapely.strtree import STRtree

SRC = sys.argv[1] if len(sys.argv) > 1 else 'delhi.pbf'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'assets/delhi'
LAT0, LON0 = 28.6129, 77.2295          # India Gate = world origin
KX = 111320 * math.cos(math.radians(LAT0)); KZ = 110574
S, W, N, E = 28.49, 77.02, 28.74, 77.34
def P(lon, lat): return ((lon - LON0) * KX, (LAT0 - lat) * KZ)
X0, Z0 = P(W, N); X1, Z1 = P(E, S)
X0 = math.floor(X0 / 1000) * 1000; Z0 = math.floor(Z0 / 1000) * 1000
X1 = math.ceil(X1 / 1000) * 1000; Z1 = math.ceil(Z1 / 1000) * 1000
TS = 1000; NI = int((X1 - X0) // TS); NJ = int((Z1 - Z0) // TS)
ZR = 25; ZN = TS // ZR
print('world', X0, Z0, X1, Z1, 'tiles', NI, NJ)

def proj_geom(g):
    return shapely.transform(g, lambda c: np.column_stack(((c[:, 0] - LON0) * KX, (LAT0 - c[:, 1]) * KZ)))

names = ['']; name_ix = {'': 0}
def nm(s):
    if not s: return 0
    s = s.strip()[:60]
    if s not in name_ix: name_ix[s] = len(names); names.append(s)
    return name_ix[s]

ROAD_CLS = {'motorway': 0, 'trunk': 1, 'primary': 2, 'secondary': 3, 'tertiary': 4, 'unclassified': 5, 'residential': 6, 'living_street': 7}
DEF_LANES = [3, 3, 2, 2, 1, 1, 1, 1]  # per direction on divided / one-way roads
wkbf = osmium.geom.WKBFactory()

roads = []        # dict(cls, link, oneway, bridge, layer, lanes, name, nodes[ids])
node_ll = {}      # osm id -> (x, z)
node_use = collections.Counter()
rails = []        # dict(kind, bridge, tunnel, layer, nodes, colour)
lines_water = []  # (LineString xy, width)
lines_air = []    # (LineString xy, width, cls)
buildings = []    # (Polygon xy, tags dict)
areas = collections.defaultdict(list)   # cls -> [geom]
zones = []        # (geom, zone code, priority)
pois = collections.defaultdict(list)
places = []
way_colour = {}
landmark_hits = collections.defaultdict(list)

# metro line colours from route relations
for r in osmium.FileProcessor(SRC, osmium.osm.RELATION):
    if r.tags.get('route') in ('subway', 'light_rail', 'train', 'monorail'):
        col = r.tags.get('colour') or r.tags.get('color')
        if not col: continue
        for m in r.members:
            if m.type == 'w': way_colour.setdefault(m.ref, col)

ZONE = dict(unknown=0, colony=1, apartments=2, commercial=3, oldcity=4, lutyens=5, slum=6, village=7, industrial=8,
            institutional=9, park=10, forest=11, farmland=12, water=13, airport=14, military=15, rail=16)
AREA = dict(grass=1, forest=2, farmland=3, water=4, sand=5, plaza=6, dirt=7, runway=8, rail=9, pitch=10, golf=11, apron=12, scrub=13, parking=14)

SLUM_RE = re.compile(r'\b(jj|j\.j\.|jhuggi|jhuggis|basti|camp|slum|jhopri|jhopdi)\b', re.I)
APT_RE = re.compile(r'(apartment|apartments|society|cghs|heights|residency|towers|flats|awas|enclave apartments|green|vihar apartments|group housing)', re.I)

def cat_of(t):
    a = t.get('amenity'); sh = t.get('shop'); tour = t.get('tourism'); rw = t.get('railway'); pt = t.get('public_transport')
    if sh in ('mall', 'department_store'): return 'mall'
    if a == 'cinema': return 'cinema'
    if a == 'hospital': return 'hospital'
    if a == 'police': return 'police'
    if a == 'fire_station': return 'fire'
    if a in ('school', 'kindergarten'): return 'school'
    if a in ('college', 'university'): return 'college'
    if a == 'fuel': return 'fuel'
    if a in ('restaurant', 'fast_food', 'cafe', 'food_court'): return 'food'
    if tour in ('hotel', 'guest_house', 'hostel', 'motel'): return 'hotel'
    if a == 'bus_station' or t.get('highway') == 'bus_station': return 'bus'
    if a == 'place_of_worship': return 'temple'
    if sh in ('car_repair', 'tyres', 'motorcycle_repair', 'car') or a == 'car_wash' or t.get('craft') == 'mechanic': return 'garage'
    if a == 'marketplace': return 'market'
    if a == 'bank': return 'bank'
    if t.get('aeroway') in ('terminal',): return 'airport'
    if rw in ('station', 'halt') or pt == 'station':
        st = t.get('station', ''); sub = t.get('subway') == 'yes' or st in ('subway', 'light_rail', 'monorail') or 'metro' in (t.get('name', '') + t.get('network', '')).lower() or 'dmrc' in t.get('operator', '').lower()
        if sub: return 'metro'
        if t.get('train') == 'yes' or rw in ('station', 'halt'):
            return 'railway' if (rw in ('station', 'halt') and st not in ('subway',)) else None
    if tour in ('attraction', 'museum', 'monument') or t.get('historic') in ('monument', 'memorial', 'fort', 'tomb', 'castle', 'archaeological_site', 'ruins'): return 'sight'
    if t.get('leisure') == 'park': return 'park'
    return None

def lane_count(t, cls):
    try: return max(1, min(5, int(str(t.get('lanes', '0')).split(';')[0])))
    except Exception: return 0

def add_zone(g, code, pri):
    if g is None or g.is_empty: return
    zones.append((g, code, pri))

class H(osmium.SimpleHandler):
    pass

print('pass 1: ways / nodes / areas')
fp = osmium.FileProcessor(SRC).with_locations().with_areas()
for o in fp:
    t = o.tags
    if o.is_node():
        c = cat_of(t); name = t.get('name:en') or t.get('name')
        try: x, z = P(o.location.lon, o.location.lat)
        except Exception: continue
        if c and (name or c in ('fuel', 'police', 'fire', 'hospital', 'metro', 'railway', 'bus', 'temple', 'garage', 'cinema', 'mall')):
            pois[c].append([name or '', round(x, 1), round(z, 1), t.get('religion', '') if c == 'temple' else (t.get('brand', '') or t.get('operator', ''))[:20]])
        pl = t.get('place')
        if pl in ('suburb', 'neighbourhood', 'quarter', 'village', 'hamlet', 'locality', 'town') and name:
            places.append([name, round(x), round(z), pl])
        continue
    if o.is_way():
        hw = t.get('highway')
        cls = None; link = False
        if hw in ROAD_CLS: cls = ROAD_CLS[hw]
        elif hw and hw.endswith('_link') and hw[:-5] in ROAD_CLS: cls = ROAD_CLS[hw[:-5]]; link = True
        rw = t.get('railway')
        if cls is None and rw not in ('rail', 'subway', 'light_rail', 'monorail', 'narrow_gauge') and t.get('waterway') not in ('river', 'canal', 'drain', 'stream') and t.get('aeroway') not in ('runway', 'taxiway'):
            continue
        try: ids = [n.ref for n in o.nodes]; pts = [P(n.lon, n.lat) for n in o.nodes]
        except Exception: continue
        if len(ids) < 2: continue
        if cls is not None:
            if t.get('tunnel') in ('yes', 'building_passage', 'culvert') and t.get('tunnel') != 'culvert':
                continue
            if t.get('access') in ('private', 'no') and cls >= 5: continue
            if t.get('area') == 'yes': continue
            ow = t.get('oneway'); rb = t.get('junction') in ('roundabout', 'circular')
            oneway = ow in ('yes', '1', 'true') or rb or (hw == 'motorway' and ow != 'no')
            if ow == '-1': ids = ids[::-1]; pts = pts[::-1]; oneway = True
            try: layer = int(t.get('layer', '1' if t.get('bridge') else '0'))
            except Exception: layer = 1 if t.get('bridge') else 0
            for i, p in zip(ids, pts): node_ll[i] = p; node_use[i] += 1
            node_use[ids[0]] += 1; node_use[ids[-1]] += 1
            ln = lane_count(t, cls)
            roads.append(dict(cls=cls, link=link, oneway=oneway, rb=rb, bridge=t.get('bridge') in ('yes', 'viaduct', 'cantilever') and layer > 0,
                              layer=max(0, min(4, layer)), lanes=ln, name=nm(t.get('name:en') or t.get('name') or t.get('ref')), ids=ids))
        elif rw:
            kind = 0 if rw in ('rail', 'narrow_gauge') else 1
            if t.get('service') in ('yard', 'siding', 'spur') and kind == 0 and len(ids) < 4: continue
            try: layer = int(t.get('layer', '1' if t.get('bridge') else '0'))
            except Exception: layer = 1
            tun = t.get('tunnel') == 'yes' or layer < 0
            for i, p in zip(ids, pts): node_ll[i] = p
            rails.append(dict(kind=kind, bridge=t.get('bridge') in ('yes', 'viaduct') and layer > 0, tunnel=tun, layer=layer, ids=ids, colour=way_colour.get(o.id, '')))
        elif t.get('waterway'):
            w = {'river': 60, 'canal': 14, 'drain': 7, 'stream': 5}[t.get('waterway')]
            lines_water.append((LineString(pts), w))
        elif t.get('aeroway'):
            try: wd = float(t.get('width', '45' if t.get('aeroway') == 'runway' else '23'))
            except Exception: wd = 45
            lines_air.append((LineString(pts), wd, t.get('aeroway')))
        continue
    if o.is_area():
        try: g = swkb.loads(wkbf.create_multipolygon(o), hex=True)
        except Exception: continue
        g = proj_geom(g)
        if not g.is_valid: g = g.buffer(0)
        if g.is_empty: continue
        name = t.get('name:en') or t.get('name') or ''
        if 'building' in t and t.get('building') not in ('no', 'construction', 'roof') or t.get('building') == 'roof':
            for pg in (g.geoms if isinstance(g, MultiPolygon) else [g]):
                if pg.area >= 6: buildings.append((pg, dict(b=t.get('building'), lv=t.get('building:levels'), h=t.get('height'), name=name, a=t.get('amenity'), shop=t.get('shop'), tour=t.get('tourism'), rel=t.get('religion'))))
        lu = t.get('landuse'); le = t.get('leisure'); na = t.get('natural'); am = t.get('amenity'); ae = t.get('aeroway')
        c = cat_of(t)
        if c and c not in ('park',) and not ('building' in t and c in ('food',)):
            ct = g.representative_point(); pois[c].append([name, round(ct.x, 1), round(ct.y, 1), t.get('religion', '') if c == 'temple' else ''])
        if le == 'park' and name and g.area > 3000:
            ct = g.representative_point(); pois['park'].append([name, round(ct.x, 1), round(ct.y, 1), int(g.area)])
        # ground areas
        if na == 'water' or lu in ('reservoir', 'basin') or t.get('waterway') == 'riverbank' or t.get('water'):
            areas['water'].append(g); add_zone(g, ZONE['water'], 90)
        elif le in ('park', 'garden', 'playground', 'common', 'dog_park') or lu in ('grass', 'village_green', 'recreation_ground', 'meadow', 'cemetery', 'greenfield', 'flowerbed') or am == 'grave_yard':
            areas['grass'].append(g); add_zone(g, ZONE['park'], 60)
        elif le == 'golf_course': areas['golf'].append(g); add_zone(g, ZONE['park'], 60)
        elif le in ('pitch', 'stadium', 'track', 'sports_centre') and g.area < 400000:
            areas['pitch'].append(g)
        elif lu in ('forest',) or na in ('wood',) or le == 'nature_reserve':
            areas['forest'].append(g); add_zone(g, ZONE['forest'], 55)
        elif na in ('scrub', 'grassland', 'heath'): areas['scrub'].append(g); add_zone(g, ZONE['forest'], 50)
        elif na in ('sand', 'beach', 'bare_rock', 'wetland', 'mud') : areas['sand'].append(g); add_zone(g, ZONE['park'], 50)
        elif lu in ('farmland', 'farmyard', 'orchard', 'plant_nursery', 'allotments', 'vineyard'):
            areas['farmland'].append(g); add_zone(g, ZONE['farmland'], 50)
        elif ae in ('apron',): areas['apron'].append(g)
        elif am == 'parking' and g.area > 300: areas['parking'].append(g)
        elif lu in ('construction', 'brownfield', 'landfill', 'quarry'): areas['dirt'].append(g)
        elif lu == 'railway': areas['rail'].append(g); add_zone(g, ZONE['rail'], 40)
        elif t.get('place') in ('square',) or am in ('marketplace',) and g.area < 60000: areas['plaza'].append(g)
        # zones
        if ae == 'aerodrome': add_zone(g, ZONE['airport'], 70)
        if lu == 'military': add_zone(g, ZONE['military'], 45)
        if lu == 'industrial': add_zone(g, ZONE['industrial'], 30)
        if lu in ('commercial', 'retail'): add_zone(g, ZONE['commercial'], 25)
        if lu == 'residential':
            if t.get('residential') in ('slum', 'informal') or SLUM_RE.search(name): add_zone(g, ZONE['slum'], 35)
            elif t.get('residential') in ('apartments',) or APT_RE.search(name): add_zone(g, ZONE['apartments'], 22)
            elif t.get('residential') in ('rural', 'village') or 'village' in name.lower() or 'gaon' in name.lower(): add_zone(g, ZONE['village'], 26)
            else: add_zone(g, ZONE['colony'], 20)
        if am in ('university', 'college', 'school', 'hospital') or lu in ('education', 'institutional', 'religious') or am == 'place_of_worship' and g.area > 5000:
            add_zone(g, ZONE['institutional'], 28)
        if t.get('place') in ('village', 'hamlet'): add_zone(g, ZONE['village'], 27)

print('roads', len(roads), 'rails', len(rails), 'buildings', len(buildings), 'areas', {k: len(v) for k, v in areas.items()})

# ------------------------------------------------------------------ hand-tuned historic zones
def ll_box(s, w, n, e): a = P(w, n); b = P(e, s); return box(a[0], a[1], b[0], b[1])
add_zone(ll_box(28.643, 77.212, 28.667, 77.245), ZONE['oldcity'], 33)        # Shahjahanabad / Chandni Chowk
add_zone(Polygon([P(77.188, 28.620), P(77.222, 28.6255), P(77.239, 28.616), P(77.236, 28.588), P(77.203, 28.580), P(77.183, 28.592)]), ZONE['lutyens'], 21)
# villages from place nodes (urban villages: Munirka, Mahipalpur, Hauz Khas Village, Shahpur Jat ...)
for p in places:
    if p[3] in ('village', 'hamlet'): add_zone(Point(p[1], p[2]).buffer(170 if p[3] == 'village' else 110), ZONE['village'], 27)
for g, w in lines_water: areas['water'].append(g.buffer(w / 2, cap_style='flat'))
for g, w, k in lines_air: areas['runway' if k == 'runway' else 'apron'].append(g.buffer(w / 2, cap_style='flat'))

# ------------------------------------------------------------------ zone raster (25 m)
print('zone raster')
ZW = NI * ZN; ZH = NJ * ZN
zr = np.zeros((ZH, ZW), np.uint8); zp = np.zeros((ZH, ZW), np.uint8)
gx = X0 + (np.arange(ZW) + 0.5) * ZR; gz = Z0 + (np.arange(ZH) + 0.5) * ZR
for g, code, pri in zones:
    x0, z0, x1, z1 = g.bounds
    i0 = max(0, int((x0 - X0) // ZR)); i1 = min(ZW, int((x1 - X0) // ZR) + 1)
    j0 = max(0, int((z0 - Z0) // ZR)); j1 = min(ZH, int((z1 - Z0) // ZR) + 1)
    if i1 <= i0 or j1 <= j0: continue
    XX, ZZ = np.meshgrid(gx[i0:i1], gz[j0:j1])
    m = shapely.contains_xy(g, XX, ZZ)
    sub_p = zp[j0:j1, i0:i1]; sub_r = zr[j0:j1, i0:i1]
    upd = m & (sub_p < pri)
    sub_r[upd] = code; sub_p[upd] = pri

# road density -> unknown cells near roads become colony
rd = np.zeros((ZH, ZW), np.uint16)
for r in roads:
    for i in r['ids']:
        x, z = node_ll[i]; ii = int((x - X0) // ZR); jj = int((z - Z0) // ZR)
        if 0 <= ii < ZW and 0 <= jj < ZH: rd[jj, ii] += 1
from numpy.lib.stride_tricks import sliding_window_view
pad = np.pad(rd, 2); nb = sliding_window_view(pad, (5, 5)).sum(axis=(2, 3))
zr[(zr == 0) & (nb >= 2)] = ZONE['colony']
# Dwarka sub-city sectors are mostly group-housing apartments
dw = ll_box(28.555, 77.015, 28.615, 77.075)
XX, ZZ = np.meshgrid(gx, gz)
m = shapely.contains_xy(dw, XX, ZZ) & (zr == ZONE['colony']); zr[m] = ZONE['apartments']

# ------------------------------------------------------------------ road graph + bridge elevations
print('road graph')
keep = set()
for r in roads:
    ids = r['ids']; keep.add(ids[0]); keep.add(ids[-1])
    for i in ids:
        if node_use[i] > 1: keep.add(i)
def rdp(pts, eps):
    if len(pts) < 3: return list(range(len(pts)))
    a = np.array(pts[0]); b = np.array(pts[-1]); ab = b - a; L = np.hypot(*ab) or 1e-9
    d = [abs(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / L for p in pts[1:-1]]
    k = int(np.argmax(d)) + 1
    if d[k - 1] > eps:
        l = rdp(pts[:k + 1], eps); rr = rdp(pts[k:], eps); return l + [x + k for x in rr[1:]]
    return [0, len(pts) - 1]
for r in roads:
    ids = r['ids']; out = []; seg = [0]
    for k in range(1, len(ids)):
        if ids[k] in keep or k == len(ids) - 1:
            sub = ids[seg[0]:k + 1]; idx = rdp([node_ll[i] for i in sub], 1.2)
            out.extend(sub[i] for i in idx[(1 if out else 0):]); seg = [k]
    r['ids'] = out
    for i in out: keep.add(i)
# elevations
elev = collections.defaultdict(float)
bridge_adj = collections.defaultdict(list); ground_adj = collections.defaultdict(list)
bnodes = set(); bh = {}
def seglen(a, b): pa = node_ll[a]; pb = node_ll[b]; return math.hypot(pa[0] - pb[0], pa[1] - pb[1])
for r in roads:
    ids = r['ids']
    for a, b in zip(ids, ids[1:]):
        (bridge_adj if r['bridge'] else ground_adj)[a].append((b, seglen(a, b)))
        (bridge_adj if r['bridge'] else ground_adj)[b].append((a, seglen(a, b)))
    if r['bridge']:
        H = min(14.0, 6.8 * max(1, r['layer']))
        for i in ids: bnodes.add(i); bh[i] = max(bh.get(i, 0), H)
# components of bridge subgraph -> drop tiny culverts
comp = {}; comps = []
for s in bnodes:
    if s in comp: continue
    st = [s]; comp[s] = len(comps); mem = [s]; L = 0
    while st:
        u = st.pop()
        for v, l in bridge_adj[u]:
            L += l
            if v not in comp: comp[v] = comp[s]; st.append(v); mem.append(v)
    comps.append((mem, L / 2))
import heapq
for mem, L in comps:
    if L < 90: continue
    ms = set(mem)
    abut = [u for u in mem if u in ground_adj and len(ground_adj[u]) > 0 and not (len(bridge_adj[u]) > 1 and all(len(bridge_adj[v]) > 0 for v, _ in ground_adj[u]))]
    abut = [u for u in mem if ground_adj.get(u)]
    # nodes where the bridge meets ground roads; a bridge touching ground roads mid-span via link roads
    # keeps that link elevated (handled in the ground pass). Abutments = ground contact at deck ends.
    ends = [u for u in mem if len(bridge_adj[u]) == 1]
    src = [u for u in ends if ground_adj.get(u)] or ends
    dist = {u: 0.0 for u in src}; pq = [(0.0, u) for u in src]
    while pq:
        d, u = heapq.heappop(pq)
        if d > dist.get(u, 1e18): continue
        for v, l in bridge_adj[u]:
            nd = d + l
            if nd < dist.get(v, 1e18): dist[v] = nd; heapq.heappush(pq, (nd, v))
    for u in mem:
        H = bh[u]; slope = 0.075
        elev[u] = min(H, slope * dist.get(u, 1e9), max(H * 0.3, L * slope * 0.45))
# ground ways hanging off elevated nodes ramp down (link roads)
pq = [(-elev[u], u) for u in list(elev.keys()) if elev[u] > 0.5]
heapq.heapify(pq)
while pq:
    ne, u = heapq.heappop(pq); e = -ne
    if e < elev[u] - 1e-6: continue
    for v, l in ground_adj.get(u, []):
        if v in bnodes: continue
        nv = e - 0.075 * l
        if nv > elev[v] + 0.05: elev[v] = nv; heapq.heappush(pq, (-nv, v))

# node table
order = sorted(keep); nidx = {k: i for i, k in enumerate(order)}
os.makedirs(OUT + '/t', exist_ok=True)
with open(OUT + '/roads.bin', 'wb') as f:
    f.write(struct.pack('<4sII', b'DLR1', len(order), len(roads)))
    xs = np.array([node_ll[k][0] for k in order]); zs = np.array([node_ll[k][1] for k in order])
    f.write(np.round(xs * 10).astype('<i4').tobytes()); f.write(np.round(zs * 10).astype('<i4').tobytes())
    f.write(np.round(np.array([elev.get(k, 0.0) for k in order]) * 100).astype('<i2').tobytes())
    for r in roads:
        fl = (1 if r['oneway'] else 0) | (2 if r['bridge'] else 0) | (4 if r['rb'] else 0) | (8 if r['link'] else 0)
        f.write(struct.pack('<BBBBHH', r['cls'], fl, r['lanes'], r['layer'], r['name'], len(r['ids'])))
        f.write(np.array([nidx[i] for i in r['ids']], '<u4').tobytes())
print('roads.bin', os.path.getsize(OUT + '/roads.bin'))

# rails
with open(OUT + '/rails.bin', 'wb') as f:
    f.write(struct.pack('<4sI', b'DLT1', len(rails)))
    # rail elevations: per way, ramp in from ends if bridge
    for r in rails:
        pts = [node_ll[i] for i in r['ids']]
        idx = rdp(pts, 1.0); pts = [pts[i] for i in idx]
        L = [0.0]
        for a, b in zip(pts, pts[1:]): L.append(L[-1] + math.hypot(a[0] - b[0], a[1] - b[1]))
        tot = L[-1]
        if r['bridge']:
            H = 11.0 if r['kind'] == 1 else 6.5
            ev = [min(H, 0.04 * min(l, tot - l) + (H if tot > 600 else 0) * 0) for l in L]
            ev = [H for l in L]  # viaduct chains are long; ends meet adjoining bridge ways (continuity handled by height)
        else: ev = [0.0] * len(L)
        fl = (1 if r['bridge'] else 0) | (2 if r['tunnel'] else 0)
        col = r['colour'][:7] if r['colour'].startswith('#') else ''
        f.write(struct.pack('<BBH7s', r['kind'], fl, len(pts), col.encode().ljust(7, b'\0')))
        f.write(np.round(np.array(pts) * 10).astype('<i4').tobytes()); f.write(np.round(np.array(ev) * 100).astype('<i2').tobytes())
print('rails.bin', os.path.getsize(OUT + '/rails.bin'))

# ------------------------------------------------------------------ landmarks (custom models replace OSM footprints)
LANDMARKS = [
    ('indiagate', 'India Gate', 28.61294, 77.22953, 70), ('rashtrapati', 'Rashtrapati Bhavan', 28.61436, 77.19937, 260),
    ('northsouth', 'North & South Block', 28.61500, 77.20850, 0), ('parliament', 'Sansad Bhavan', 28.61722, 77.20806, 130),
    ('redfort', 'Lal Qila (Red Fort)', 28.65610, 77.24100, 420), ('jamamasjid', 'Jama Masjid', 28.65070, 77.23340, 95),
    ('qutub', 'Qutub Minar', 28.52445, 77.18550, 70), ('lotus', 'Lotus Temple', 28.55350, 77.25880, 90),
    ('akshardham', 'Swaminarayan Akshardham', 28.61270, 77.27730, 160), ('humayun', "Humayun's Tomb", 28.59330, 77.25070, 120),
    ('signature', 'Signature Bridge', 28.70490, 77.23230, 0), ('banglasahib', 'Gurudwara Bangla Sahib', 28.62640, 77.20910, 70),
    ('birla', 'Laxminarayan (Birla) Mandir', 28.63270, 77.19990, 60), ('jantar', 'Jantar Mantar', 28.62710, 77.21660, 40),
    ('cp', 'Connaught Place', 28.63150, 77.21670, 0), ('hanuman', 'Jhandewalan Hanuman', 28.64410, 77.19950, 20),
    ('ndls', 'New Delhi Railway Station', 28.64270, 77.21970, 0), ('isbt', 'ISBT Kashmere Gate', 28.66790, 77.22860, 0),
    ('t3', 'IGI Airport Terminal 3', 28.55550, 77.08700, 0), ('aiims', 'AIIMS', 28.56720, 77.21000, 0),
    ('iskcon', 'ISKCON Temple', 28.55720, 77.24390, 45), ('purana', 'Purana Qila', 28.60960, 77.24370, 0),
    ('lodhi', 'Lodhi Garden', 28.59310, 77.21960, 0), ('jlnstadium', 'JLN Stadium', 28.58040, 77.23370, 0),
    ('safdarjung', 'Safdarjung Tomb', 28.58940, 77.21060, 50), ('kalkaji', 'Kalkaji Mandir', 28.55010, 77.25930, 0),
    ('chhatarpur', 'Chhatarpur Mandir', 28.50330, 77.17920, 0), ('rajghat', 'Raj Ghat', 28.64060, 77.24940, 0),
    ('dhaulakuan', 'Dhaula Kuan', 28.59180, 77.16100, 0), ('selectcity', 'Select Citywalk', 28.52860, 77.21910, 0),
]
lm_out = []
for k, title, lat, lon, clr in LANDMARKS:
    x, z = P(lon, lat); lm_out.append([k, title, round(x, 1), round(z, 1), clr])
clear_pts = [(l[2], l[3], l[4]) for l in lm_out if l[4] > 0]

# ------------------------------------------------------------------ building classification
print('buildings')
TYPES = dict(house=0, apartment=1, shop=2, office=3, industrial=4, hut=5, village=6, heritage=7, worship=8, school=9, hospital=10, hotel=11, mall=12, station=13, police=14, fire=15, cinema=16, roof=17, shed=18, govt=19, tank=20)
def zone_at(x, z):
    ii = int((x - X0) // ZR); jj = int((z - Z0) // ZR)
    if 0 <= ii < ZW and 0 <= jj < ZH: return int(zr[jj, ii])
    return 0
rng = random.Random(42)
tiles = collections.defaultdict(lambda: dict(b=[], a=collections.defaultdict(list)))
for pg, t in buildings:
    c = pg.centroid; x, z = c.x, c.y
    if not (X0 <= x < X1 and Z0 <= z < Z1): continue
    if any((x - lx) ** 2 + (z - lz) ** 2 < r * r for lx, lz, r in clear_pts): continue
    zc = zone_at(x, z); b = t['b'] or 'yes'; A = pg.area
    a = t['a']; sh = t['shop']; tr = t['tour']
    ty = None
    if b in ('temple', 'mosque', 'church', 'gurudwara', 'shrine', 'religious', 'cathedral', 'chapel') or a == 'place_of_worship': ty = 'worship'
    elif b in ('hospital',) or a in ('hospital', 'clinic'): ty = 'hospital'
    elif b in ('school', 'college', 'university', 'kindergarten', 'dormitory') or a in ('school', 'college', 'university'): ty = 'school'
    elif b in ('hotel',) or tr in ('hotel', 'guest_house'): ty = 'hotel'
    elif sh in ('mall', 'department_store') or (b == 'retail' and A > 6000): ty = 'mall'
    elif b in ('train_station', 'transportation') or a == 'bus_station': ty = 'station'
    elif a == 'police': ty = 'police'
    elif a == 'fire_station': ty = 'fire'
    elif a == 'cinema': ty = 'cinema'
    elif b == 'roof' or a == 'fuel': ty = 'roof'
    elif b in ('industrial', 'warehouse', 'factory', 'manufacture', 'hangar'): ty = 'industrial'
    elif b in ('shed', 'garage', 'garages', 'service', 'kiosk', 'toilets', 'cabin'): ty = 'shed'
    elif b in ('storage_tank', 'silo', 'water_tower'): ty = 'tank'
    elif b in ('hut',): ty = 'hut'
    elif b in ('office',): ty = 'office'
    elif b in ('government', 'public', 'civic'): ty = 'govt'
    elif b in ('commercial', 'retail', 'supermarket'): ty = 'shop' if A < 2500 else 'office'
    elif b in ('apartments',): ty = 'apartment'
    elif b in ('house', 'detached', 'semidetached_house', 'terrace', 'bungalow', 'residential'): ty = 'house'
    if ty is None:
        if zc == ZONE['slum']: ty = 'hut' if A < 60 else 'house'
        elif zc == ZONE['village']: ty = 'village'
        elif zc == ZONE['apartments']: ty = 'apartment' if A > 250 else 'house'
        elif zc == ZONE['commercial']: ty = 'shop' if A < 1500 else 'office'
        elif zc == ZONE['industrial']: ty = 'industrial'
        elif zc == ZONE['oldcity']: ty = 'shop'
        elif zc == ZONE['lutyens']: ty = 'heritage' if A > 1500 else 'house'
        elif zc == ZONE['institutional']: ty = 'school' if A > 400 else 'house'
        elif zc == ZONE['airport']: ty = 'industrial'
        elif zc == ZONE['military']: ty = 'govt'
        else: ty = 'apartment' if A > 700 else 'house'
    try: lv = float(str(t['lv']).split(';')[0]) if t['lv'] else None
    except Exception: lv = None
    try: hh = float(str(t['h']).replace('m', '').split(';')[0]) if t['h'] else None
    except Exception: hh = None
    if hh is None:
        if lv is None:
            base = dict(house=(2, 4), apartment=(4, 13), shop=(2, 4), office=(4, 10), industrial=(1, 2), hut=(1, 1), village=(1, 3), heritage=(1, 2), worship=(1, 3), school=(2, 4),
                        hospital=(3, 8), hotel=(4, 12), mall=(3, 5), station=(1, 3), police=(2, 4), fire=(2, 3), cinema=(2, 4), roof=(1, 1), shed=(1, 1), govt=(2, 5), tank=(2, 4))[ty]
            if ty == 'apartment' and A < 500: base = (4, 6)
            if ty == 'house' and zc == ZONE['oldcity']: base = (3, 5)
            lv = rng.randint(*base)
        hh = lv * (3.0 if ty in ('house', 'hut', 'village', 'shop') else 3.4) + (0.6 if ty not in ('hut', 'roof') else 0)
        if ty == 'hut': hh = 2.4 + rng.random() * 0.8
        if ty == 'roof': hh = 5.8
        if ty == 'industrial': hh = 6 + rng.random() * 6
    hh = max(2.2, min(hh, 160))
    pg = pg.simplify(0.35, preserve_topology=True)
    if pg.is_empty or not isinstance(pg, Polygon): continue
    ring = list(pg.exterior.coords)[:-1]
    if len(ring) < 3 or len(ring) > 400: continue
    if Polygon(ring).exterior.is_ccw: ring = ring[::-1]   # store clockwise in x/z (= CCW seen from above)
    i = int((x - X0) // TS); j = int((z - Z0) // TS)
    tiles[(i, j)]['b'].append((TYPES[ty], hh, nm(t['name']) if t['name'] else 0, ring))

# ------------------------------------------------------------------ ground areas: clip per tile + triangulate
print('areas')
AORDER = ['farmland', 'scrub', 'forest', 'grass', 'golf', 'sand', 'dirt', 'rail', 'parking', 'plaza', 'pitch', 'apron', 'runway', 'water']
for cname in AORDER:
    geoms = [g.simplify(0.8) for g in areas.get(cname, [])]
    geoms = [g for g in geoms if not g.is_empty]
    if not geoms: continue
    u = shapely.union_all(geoms) if cname in ('water', 'runway', 'apron', 'grass', 'forest') else None
    src = [u] if u is not None else geoms
    tree = STRtree(src)
    for i in range(NI):
        for j in range(NJ):
            tb = box(X0 + i * TS, Z0 + j * TS, X0 + (i + 1) * TS, Z0 + (j + 1) * TS)
            for gi in tree.query(tb):
                g = src[gi].intersection(tb)
                if g.is_empty or g.area < 20: continue
                for pg in (g.geoms if hasattr(g, 'geoms') else [g]):
                    if not isinstance(pg, Polygon) or pg.area < 20: continue
                    tri = shapely.constrained_delaunay_triangles(pg)
                    for tg in tri.geoms:
                        cs = list(tg.exterior.coords)[:3]
                        tiles[(i, j)]['a'][AREA[cname]].append(cs)

# ------------------------------------------------------------------ write tiles
print('write tiles')
tl = []
for i in range(NI):
    for j in range(NJ):
        tdat = tiles.get((i, j)); cx = X0 + (i + 0.5) * TS; cz = Z0 + (j + 0.5) * TS
        zsub = zr[j * ZN:(j + 1) * ZN, i * ZN:(i + 1) * ZN]
        if tdat is None and not zsub.any(): continue
        bl = tdat['b'] if tdat else []; al = tdat['a'] if tdat else {}
        buf = bytearray(); buf += struct.pack('<4sIII', b'DLT1', len(bl), len(al), 0)
        buf += zsub.astype(np.uint8).tobytes()
        for ty, hh, nmi, ring in bl:
            buf += struct.pack('<BBHH', ty, 0, int(round(hh * 10)), nmi) + struct.pack('<H', len(ring))
            buf += np.round((np.array(ring) - [cx, cz]) * 10).clip(-32767, 32767).astype('<i2').tobytes()
        for cls, tris in al.items():
            buf += struct.pack('<BI', cls, len(tris))
            buf += np.round((np.array(tris).reshape(-1, 2) - [cx, cz]) * 10).clip(-32767, 32767).astype('<i2').tobytes()
        with open(f'{OUT}/t/{i}_{j}.bin', 'wb') as f: f.write(buf)
        tl.append([i, j, len(bl)])

# POI cleanup: dedupe near-identical
for c in list(pois):
    seen = set(); out = []
    for p in pois[c]:
        k = (p[0], round(p[1] / 60), round(p[2] / 60))
        if k in seen: continue
        seen.add(k)
        if X0 <= p[1] < X1 and Z0 <= p[2] < Z1: out.append(p)
    pois[c] = out
places = [p for p in places if X0 <= p[1] < X1 and Z0 <= p[2] < Z1]
meta = dict(v=1, attribution='Map data (c) OpenStreetMap contributors, ODbL', lat0=LAT0, lon0=LON0, kx=KX, kz=KZ,
            x0=X0, z0=Z0, x1=X1, z1=Z1, ts=TS, ni=NI, nj=NJ, zr=ZR, zones=ZONE, areas=AREA, types=TYPES,
            tiles=tl, names=names, pois=pois, places=places, landmarks=lm_out)
with open(OUT + '/meta.json', 'w') as f: json.dump(meta, f, separators=(',', ':'), ensure_ascii=False)
print('meta', os.path.getsize(OUT + '/meta.json'), {k: len(v) for k, v in pois.items()})
print('tiles', len(tl), 'buildings', sum(t[2] for t in tl))
