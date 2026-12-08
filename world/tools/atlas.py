"""Atlas data: 198 countries (193 UN members + Vatican, Palestine, Kosovo, Taiwan, Western Sahara)
with simplified borders, neighbours, a map colour that differs from every neighbour, and flags.

  python3 world/tools/worldsmith.py atlas --world-atlas DIR --flags DIR

DIR for --world-atlas is the unpacked npm package world-atlas@2 (Natural Earth 1:50m, public
domain; package ISC). DIR for --flags is the unpacked npm package flag-icons (MIT). Writes
data/countries.json and vendor/flags/<cc>.svg (+ licences). The runtime never needs npm.
"""
import json, math, os, shutil

UN = ('AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CN CO KM '
      'CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HU IS '
      'IN ID IR IQ IE IL IT JM JP JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MG MW MY MV ML MT MH MR MU MX FM MD '
      'MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG MK NO OM PK PW PA PG PY PE PH PL PT QA RO RU RW KN LC VC WS SM ST SA SN '
      'RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VE VN '
      'YE ZM ZW').split()
EXTRA = ['VA', 'PS', 'XK', 'TW', 'EH']
# Countries too small for the 1:50m borders: a marker at the capital instead (lon, lat).
POINTS = {'TV': (179.2, -8.5), 'NR': (166.93, -0.53), 'MH': (171.38, 7.09), 'KI': (173.0, 1.33), 'FM': (158.16, 6.92),
          'PW': (134.48, 7.5), 'MV': (73.5, 4.17), 'SC': (55.45, -4.62), 'MT': (14.51, 35.9), 'SG': (103.82, 1.35),
          'AD': (1.52, 42.51), 'MC': (7.42, 43.74), 'SM': (12.45, 43.94), 'VA': (12.45, 41.9), 'LI': (9.52, 47.14),
          'BH': (50.58, 26.22), 'KN': (-62.72, 17.3), 'LC': (-60.98, 13.9), 'VC': (-61.2, 13.25), 'GD': (-61.68, 12.12),
          'DM': (-61.37, 15.41), 'AG': (-61.8, 17.07), 'BB': (-59.6, 13.1), 'ST': (6.73, 0.34), 'CV': (-23.51, 14.93),
          'KM': (43.25, -11.7), 'MU': (57.5, -20.16), 'TO': (-175.2, -21.14), 'WS': (-171.76, -13.83), 'TL': (125.57, -8.56)}
PALETTE = ['#c9a9d6', '#b9d59b', '#f3df8b', '#f2b6a5', '#efd6ad', '#a9cfe3']
NAME_FIX = {'Kosovo': 'XK', 'Somaliland': 'SO', 'N. Cyprus': 'CY'}


def decode(topo):
    tr = topo.get('transform')
    arcs = []
    for arc in topo['arcs']:
        x = y = 0
        pts = []
        for p in arc:
            if tr:
                x += p[0]; y += p[1]
                pts.append((x * tr['scale'][0] + tr['translate'][0], y * tr['scale'][1] + tr['translate'][1]))
            else:
                pts.append(tuple(p))
        arcs.append(pts)
    return arcs


def ring(arcs, idx):
    out = []
    for i in idx:
        a = arcs[i] if i >= 0 else arcs[~i][::-1]
        out.extend(a if not out else a[1:])
    return out


def simplify(pts, tol):
    if len(pts) < 8:
        return pts
    out = [pts[0]]
    for p in pts[1:-1]:
        if abs(p[0] - out[-1][0]) + abs(p[1] - out[-1][1]) >= tol:
            out.append(p)
    out.append(pts[-1])
    return out if len(out) >= 4 else pts


def area(r):
    return abs(sum(r[i][0] * r[i - 1][1] - r[i - 1][0] * r[i][1] for i in range(len(r)))) / 2


def build(world_atlas_dir, flags_dir, data_dir, vendor_dir):
    topo = json.load(open(os.path.join(world_atlas_dir, 'countries-50m.json')))
    iso = json.load(open('/usr/share/iso-codes/json/iso_3166-1.json')) if os.path.exists('/usr/share/iso-codes/json/iso_3166-1.json') else None
    fi = {c['code'].upper(): c for c in json.load(open(os.path.join(flags_dir, 'country.json')))}
    num2a = {}
    names = {}
    if iso:
        for c in iso['3166-1']:
            num2a[c['numeric']] = c['alpha_2']
            names[c['alpha_2']] = c.get('common_name') or c['name']
    for cc, c in fi.items():
        names.setdefault(cc, c['name'])
    names['XK'] = 'Kosovo'
    want = UN + EXTRA
    assert len(want) == 198, len(want)
    arcs = decode(topo)
    geoms = topo['objects']['countries']['geometries']
    shapes, arcsOf = {}, {}
    for g in geoms:
        cc = num2a.get(g.get('id')) or NAME_FIX.get(g['properties']['name'])
        if cc not in want or g['type'] not in ('Polygon', 'MultiPolygon'):
            continue
        polys = [g['arcs']] if g['type'] == 'Polygon' else g['arcs']
        for poly in polys:
            for k, idx in enumerate(poly):
                r = ring(arcs, idx)
                if k == 0 and area(r) < 0.02:
                    continue          # specks
                shapes.setdefault(cc, []).append((k > 0, r))
                arcsOf.setdefault(cc, set()).update(i if i >= 0 else ~i for i in idx)
    owner = {}
    for cc, s in arcsOf.items():
        for a in s:
            owner.setdefault(a, set()).add(cc)
    nb = {cc: set() for cc in want}
    for a, ccs in owner.items():
        for x in ccs:
            nb[x] |= ccs - {x}
    # greedy colouring, biggest countries first, so neighbours never share a colour
    size = {cc: sum(area(r) for hole, r in shapes.get(cc, []) if not hole) for cc in want}
    colour, count = {}, [0] * len(PALETTE)
    for cc in sorted(want, key=lambda c: (-len(nb[c]), -size[c], c)):
        used = {colour[n] for n in nb[cc] if n in colour}
        # of the colours its neighbours don't use, take the least used so the map stays balanced
        colour[cc] = min((i for i in range(len(PALETTE)) if i not in used), key=lambda i: (count[i], i))
        count[colour[cc]] += 1
    out = []
    for cc in sorted(want):
        rings = []
        for hole, r in shapes.get(cc, []):
            s = simplify(r, 0.3 if size[cc] > 30 else 0.1 if size[cc] > 2 else 0.03)
            rings.append({'h': 1} if hole else {})
            rings[-1]['p'] = [round(v, 2) for xy in s for v in xy]
        xs = [r['p'][i] for r in rings if not r.get('h') for i in range(0, len(r['p']), 2)]
        ys = [r['p'][i] for r in rings if not r.get('h') for i in range(1, len(r['p']), 2)]
        if rings:
            # label point: centre of the largest outer ring's bounding box
            big = max((r for r in rings if not r.get('h')), key=lambda r: area(list(zip(r['p'][::2], r['p'][1::2]))))
            bx, by = big['p'][::2], big['p'][1::2]
            c = [round((min(bx) + max(bx)) / 2, 2), round((min(by) + max(by)) / 2, 2)]
            bbox = [min(xs), min(ys), max(xs), max(ys)]
        else:
            if cc not in POINTS:
                raise SystemExit('no geometry and no point for ' + cc)
            c = list(POINTS[cc]); bbox = [c[0] - 0.3, c[1] - 0.3, c[0] + 0.3, c[1] + 0.3]
        if cc in POINTS and not rings:
            pass
        out.append({'cc': cc, 'name': names.get(cc, cc), 'continent': fi.get(cc, {}).get('continent', ''),
                    'capital': fi.get(cc, {}).get('capital', ''), 'c': c, 'bbox': bbox, 'col': colour[cc],
                    'nb': sorted(nb[cc]), 'rings': rings, **({'point': 1} if cc in POINTS and size[cc] < 0.5 else {})})
    data = {'about': '198 countries: Natural Earth 1:50m borders (public domain) via world-atlas, simplified; flags from flag-icons (MIT).',
            'palette': PALETTE, 'countries': out}
    with open(os.path.join(data_dir, 'countries.json'), 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    fd = os.path.join(vendor_dir, 'flags')
    os.makedirs(fd, exist_ok=True)
    for cc in want:
        shutil.copyfile(os.path.join(flags_dir, 'flags', '4x3', cc.lower() + '.svg'), os.path.join(fd, cc.lower() + '.svg'))
    shutil.copyfile(os.path.join(flags_dir, 'LICENSE'), os.path.join(fd, 'LICENSE-flag-icons'))
    with open(os.path.join(fd, 'README.md'), 'w') as f:
        f.write('Flags: flag-icons (https://github.com/lipis/flag-icons), MIT licence, see LICENSE-flag-icons.\n'
                'Borders in ../../data/countries.json: Natural Earth (public domain) via world-atlas (ISC).\n')
    pts = sum(len(r['p']) // 2 for c in out for r in c['rings'])
    print('countries.json: %d countries, %d border points, %d without borders (markers); %d flags' % (
        len(out), pts, sum(1 for c in out if not c['rings']), len(want)))
