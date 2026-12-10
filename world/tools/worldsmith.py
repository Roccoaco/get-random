#!/usr/bin/env python3
"""worldsmith: the Python layer of the Open World pipeline.

  python3 world/tools/worldsmith.py import-pdf WORKBOOK.pdf --lang it|fr|en
      Parse a workbook ("Italiano da usare", "Le français en pratique", or an English edition
      with the same layout) into data/workbook_<lang>.json: 18 themes x 3 tracks + answer key.

  python3 world/tools/worldsmith.py build [--seed 7]
      curriculum.json + kits.json (+ workbooks, + assets.json) -> world.json, motion_cards.json.
      Lays out every vocabulary object on the map, checks the data and prints a report.

  python3 world/tools/worldsmith.py ingest-zip WORLD.zip
      Safely unpack a zip of 3D assets (.glb/.gltf + textures) into assets/zip/<name>/,
      read node names from each glTF and tag them with vocabulary ids (assets.json).
      The largest scene (or one named world/map/terrain) becomes the foundation layer.

  python3 world/tools/worldsmith.py up [--host 0.0.0.0] [--motion]
      The one command: imports any workbook PDFs and the newest .zip in world/sources/,
      builds, serves http://localhost:8000/world/ and rebuilds when sources or data change.
      --once builds and exits (deploys); --no-serve keeps rebuilding behind another server.

  python3 world/tools/worldsmith.py serve [--port 8000]
      Only serve the repository (no build).

  python3 world/tools/worldsmith.py atlas --world-atlas DIR --flags DIR
      countries.json (198 countries, borders, neighbours, map colours) + vendor/flags/*.svg,
      from the npm packages world-atlas (Natural Earth) and flag-icons.

  python3 world/tools/worldsmith.py voices [--dry-run] [--voice it=ID] [--max-chars N]
      ElevenLabs clips for every spoken line in IT/EN/FR/DE/ES (needs ELEVENLABS_API_KEY).

build also writes activities_<lang>.json: 6 cultural activities x 60 versions per language
(tools/culture.py, from data/culture.json and the game's own words and phrases), and, where a
workbook is imported, activities_<lang>.workbook.json with its audio passages (kept private).

Standard library only. pdftotext (poppler) is used for PDFs, with pypdf as a fallback.
"""
import argparse, json, math, os, random, re, shutil, struct, subprocess, sys, unicodedata, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
WORLD = os.path.dirname(HERE)
DATA = os.path.join(WORLD, 'data')


def load(name):
    with open(os.path.join(DATA, name), encoding='utf-8') as f:
        return json.load(f)


def save(name, obj, indent=None):
    with open(os.path.join(DATA, name), 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=indent, separators=None if indent else (',', ':'))
        f.write('\n')


# --------------------------------------------------------------------------------------------
# Workbook parser
# --------------------------------------------------------------------------------------------
TRACKS = ['primaria', 'secondaria1', 'secondaria2']
EN_THEMES = [
    'Greetings, languages and origins', 'Appearance, personality, emotions and talents',
    'Family, friendship and relationships', 'Numbers, colours, shapes and objects',
    'School, subjects, marks and living together', 'Routines, days, times and calendar',
    'Home, rooms and home technology', 'Food, drinks, canteen and restaurant',
    'Body, health and wellbeing', 'Clothes, shopping and money', 'City, directions and transport',
    'Weather, seasons, travel and holidays', 'Animals, nature and ecotourism',
    'Sport, games, hobbies, art and music', 'Technology, media and digital life',
    'Jobs, studies and future plans', 'Festivals, culture and community',
    'Services, housing and solidarity']

FORMATS = {
    'it': {
        'header': r'^(PRIMARIA|SECONDARIA DI PRIMO GRADO|SECONDARIA DI SECONDO GRADO) / (.+?) / TEMA (\d\d)$',
        'tracks': {'PRIMARIA': 0, 'SECONDARIA DI PRIMO GRADO': 1, 'SECONDARIA DI SECONDO GRADO': 2},
        'footer': r'^ITALIANO DA USARE \d+$', 'noise': [r'^MATERIALI PER CHI INSEGNA$'],
        'sections': {'Parole da usare': 'words', 'Leggi o ascolta': 'read', 'Prova la lingua': 'practice',
                     'Ora tocca a te': 'task', 'Rileggi o riascolta': 'review'},
        'title_first': True, 'solutions': ['Soluzioni'], 'lang_key': 'Lingua',
        'hints': ('Sottolinea', 'Indica anche'), 'word_instr': ('Scegli', 'Spiega'),
    },
    'fr': {
        'header': r'^(ÉCOLE PRIMAIRE|SECONDAIRE, PREMIER CYCLE|SECONDAIRE, SECOND CYCLE) / (.+?) / (\d\d)$',
        'tracks': {'ÉCOLE PRIMAIRE': 0, 'SECONDAIRE, PREMIER CYCLE': 1, 'SECONDAIRE, SECOND CYCLE': 2},
        'footer': r'^LE FRANÇAIS EN PRATIQUE \d+$', 'noise': [r'^FRANÇAIS LANGUE ÉTRANGÈRE$', r'^Le français en pratique$'],
        'sections': {'Mots à employer': 'words', 'Lis ou écoute': 'read', 'Entraîne-toi': 'practice',
                     'À toi de jouer': 'task', 'Entre langues et cultures': 'culture'},
        'title_first': False, 'solutions': ['Corrigés'], 'lang_key': 'Langue',
        'hints': ('Souligne', 'Indique'), 'word_instr': ('Choisis', 'Explique'),
    },
    'en': {  # an English edition with the same layout slots straight in
        'header': r'^(PRIMARY|LOWER SECONDARY|UPPER SECONDARY) / (.+?) / (?:THEME )?(\d\d)$',
        'tracks': {'PRIMARY': 0, 'LOWER SECONDARY': 1, 'UPPER SECONDARY': 2},
        'footer': r'^ENGLISH IN USE \d+$', 'noise': [],
        'sections': {'Words to use': 'words', 'Read or listen': 'read', 'Try the language': 'practice',
                     'Your turn': 'task', 'Read again or listen again': 'review', 'Between languages and cultures': 'culture'},
        'title_first': True, 'solutions': ['Answer key', 'Answers'], 'lang_key': 'Language',
        'hints': ('Underline', 'Point out'), 'word_instr': ('Choose', 'Explain'),
    },
}


def pdf_text(path):
    try:
        out = subprocess.run(['pdftotext', '-layout', path, '-'], capture_output=True, check=True)
        return out.stdout.decode('utf-8', 'replace')
    except (OSError, subprocess.CalledProcessError):
        try:
            import pypdf  # type: ignore
        except ImportError:
            sys.exit('Install poppler-utils (pdftotext) or pypdf to read PDFs.')
        return '\n'.join(p.extract_text() or '' for p in pypdf.PdfReader(path).pages)


def clean_lines(text):
    lines = []
    for raw in text.replace('\f', '\n').split('\n'):
        s = re.sub(r'\s+', ' ', raw).strip()
        if s:
            lines.append(s)
    return lines


def join_wrapped(lines):
    """Re-join lines that pdftotext wrapped, keeping real paragraph breaks."""
    out = []
    for s in lines:
        if out and not re.search(r'[.!?:»…)]$', out[-1]):
            out[-1] += ' ' + s
        else:
            out.append(s)
    return out


def split_question(body):
    """The question is the last sentence that ends in '?'."""
    q_end = body.rfind('?')
    if q_end < 0:
        return body.strip(), ''
    head = body[:q_end]
    cut = -1
    for m in re.finditer(r'[.!»?]\s+(?=[A-ZÀ-ÖØ-Þ¿¡«])', head):
        cut = m.end()
    if cut < 0:
        return '', body[:q_end + 1].strip()
    return body[:cut].strip(), body[cut:q_end + 1].strip()


def parse_choice(practice):
    """'Io (mi / ti) chiamo Ana.' -> options. Supports several groups and '___' blanks."""
    groups = [[o.strip() for o in g.split('/')] for g in re.findall(r'\(([^()]*?/[^()]*?)\)', practice)]
    return groups


def parse_workbook(text, lang):
    fmt = FORMATS[lang]
    lines = clean_lines(text)
    hdr = re.compile(fmt['header'])
    foot = re.compile(fmt['footer'])
    noise = [re.compile(n) for n in fmt['noise']]
    pages, cur = [], None
    sol_start = None
    for i, s in enumerate(lines):
        m = hdr.match(s)
        if m and int(m.group(3)) <= 18:
            if cur:
                pages.append(cur)
            cur = {'track': TRACKS[fmt['tracks'][m.group(1)]], 'level': m.group(2), 'theme': int(m.group(3)), 'lines': []}
            continue
        if cur is None:
            continue
        if s in fmt['solutions']:
            pages.append(cur)
            cur = None
            sol_start = i
            break
        if foot.match(s) or any(n.match(s) for n in noise):
            continue
        cur['lines'].append(s)
    if cur:
        pages.append(cur)

    index = {}
    for s in lines:
        m = re.match(r'^(\d\d)\. (.+?) / \d+ · \d+ · \d+$', s)
        if m:
            index[int(m.group(1))] = m.group(2)
    lessons = []
    for pg in pages:
        secs, pre, name = {}, [], None
        for s in pg['lines']:
            if s in fmt['sections']:
                name = fmt['sections'][s]
                secs[name] = []
            elif name:
                secs[name].append(s)
            else:
                pre.append(s)
        joined = ' '.join(pre)
        theme_name = index.get(pg['theme']) or (pre[-1] if pre else '')
        title = joined.replace(theme_name, '').strip() if theme_name in joined else (pre[0] if fmt['title_first'] and pre else '')
        lesson = {'page': 3 * pg['theme'] + 1 + TRACKS.index(pg['track']), 'theme': pg['theme'],
                  'track': pg['track'], 'level': pg['level'], 'title': title or theme_name,
                  'themeName': theme_name, 'themeEn': EN_THEMES[pg['theme'] - 1]}
        # words
        w = join_wrapped(secs.get('words', []))
        if w:
            words_line = w[0].rstrip('.')
            lesson['words'] = [x.strip() for x in words_line.split(',') if x.strip()]
            lesson['wordsHow'] = ' '.join(w[1:])
        # read
        r = join_wrapped(secs.get('read', []))
        hint = [x for x in r if x.startswith(fmt['hints'])]
        body = ' '.join(x for x in r if x not in hint)
        lesson['text'], lesson['question'] = split_question(body)
        if hint:
            lesson['hint'] = ' '.join(hint)
        # practice
        p = ' '.join(secs.get('practice', []))
        lesson['practice'] = p
        lesson['choices'] = parse_choice(p)
        # task + frames (last line with an ellipsis is the sentence frame)
        t = join_wrapped(secs.get('task', []))
        frames = [x for x in t if '…' in x and len(x) < 90]
        lesson['task'] = ' '.join(x for x in t if x not in frames)
        lesson['frames'] = frames
        for extra in ('review', 'culture'):
            if extra in secs:
                lesson[extra] = ' '.join(secs[extra])
        lessons.append(lesson)

    # answer key
    answers = {}
    if sol_start is not None:
        key = fmt['lang_key']
        last = None
        for s in lines[sol_start:]:
            if foot.match(s) or any(n.match(s) for n in noise) or s in fmt['solutions']:
                continue
            m = re.match(r'^(?:p\. )?(\d\d)\. (.+)$', s)
            if m and 4 <= int(m.group(1)) <= 57:
                last = int(m.group(1))
                answers[last] = m.group(2)
            elif last and not re.match(r'^(Primaria|Secondaria|École|Secondaire|Comprensione|Primary|Lower|Upper)', s):
                answers[last] += ' ' + s
        for pg, a in answers.items():
            parts = re.split(r'\s*/\s*' + key + r':\s*', a, maxsplit=1)
            answers[pg] = {'answer': parts[0].strip(), 'language': parts[1].strip() if len(parts) > 1 else ''}
    for les in lessons:
        a = answers.get(les['page'])
        if a:
            les['answer'] = a['answer']
            les['languageAnswer'] = a['language']
    lessons.sort(key=lambda l: l['page'])
    return lessons


def cmd_import_pdf(args):
    text = pdf_text(args.pdf)
    lessons = parse_workbook(text, args.lang)
    titles = {'it': 'Italiano da usare', 'fr': 'Le français en pratique', 'en': 'English in use'}
    out = {'lang': args.lang, 'title': titles[args.lang], 'source': os.path.basename(args.pdf), 'lessons': lessons}
    save('workbook_%s.json' % args.lang, out, indent=1)
    keyed = sum(1 for l in lessons if l.get('answer'))
    print('workbook_%s.json: %d lessons (%d with answers)' % (args.lang, len(lessons), keyed))
    if len(lessons) != 54:
        print('  warning: expected 54 lessons (18 themes x 3 tracks)')


# --------------------------------------------------------------------------------------------
# Terrain: must stay identical to heightAt() in js/terrain.js
# --------------------------------------------------------------------------------------------
TERRAIN = {
    'size': 520, 'base': 1.5, 'water': 0.0, 'noise': 0.5,
    'hill': {'c': [90, -150], 'h': 26, 's': 32},
    'coast': {'z0': 110, 'z1': 160, 'depth': 5},
    'river': {'pts': [[-10, -260], [20, -120], [110, -60], [160, 40], [190, 140], [200, 260]], 'w': 7, 'bed': -1.5},
    'roads': [[[-160, 45], [150, 45]], [[0, -70], [0, 110]], [[-110, -5], [115, -5]], [[115, 45], [115, 62]]],
    'roadW': 2.6,
}


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def seg_dist(px, pz, a, b):
    ax, az = a; bx, bz = b
    dx, dz = bx - ax, bz - az
    L = dx * dx + dz * dz
    t = 0.0 if L == 0 else max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / L))
    cx, cz = ax + t * dx, az + t * dz
    return math.hypot(px - cx, pz - cz), (cx, cz), (dx, dz), t


def poly_dist(px, pz, pts):
    best = (1e9, None, None)
    for i in range(len(pts) - 1):
        d, c, dirv, _ = seg_dist(px, pz, pts[i], pts[i + 1])
        if d < best[0]:
            best = (d, c, dirv)
    return best


def height_at(x, z, T, flats):
    hill = T['hill']
    h = T['base'] + hill['h'] * math.exp(-((x - hill['c'][0]) ** 2 + (z - hill['c'][1]) ** 2) / (2 * hill['s'] ** 2))
    h += T['noise'] * math.sin(x * 0.05) * math.cos(z * 0.045)
    for fx, fz, fr in flats:
        f = smoothstep(fr, fr * 0.7, math.hypot(x - fx, z - fz))
        h += (T['base'] - h) * f
    c = T['coast']
    h -= smoothstep(c['z0'], c['z1'], z) * c['depth']
    rv = T['river']
    d = poly_dist(x, z, rv['pts'])[0]
    if d < rv['w']:
        f = smoothstep(rv['w'], rv['w'] * 0.35, d)
        h += (rv['bed'] - h) * f
    return h


def road_dist(x, z, T):
    return min(seg_dist(x, z, a, b)[0] for a, b in T['roads'])


# --------------------------------------------------------------------------------------------
# Kits: footprint radius from part recipes
# --------------------------------------------------------------------------------------------
def kit_parts(kits, kind):
    k = kits[kind]
    return k['parts'] if isinstance(k, dict) else k


def footprint(kits, kind):
    ext = 0.3
    for part in kit_parts(kits, kind):
        shape, dims, pos = part[0], part[1], part[2]
        opts = part[4] if len(part) > 4 else {}
        sc = opts.get('k', [1, 1, 1])
        if shape == 'box':
            half = math.hypot(dims[0] * sc[0], dims[2] * sc[2]) / 2
        elif shape == 'cyl':
            half = max(dims[0], dims[1]) * max(sc[0], sc[2])
            if 'r' in opts and (opts['r'][0] or opts['r'][2]):
                half = max(half, dims[2] / 2)
        elif shape == 'sph':
            half = dims[0] * max(sc[0], sc[2])
        elif shape == 'cone':
            half = dims[0]
            if 'r' in opts and (opts['r'][0] or opts['r'][2]):
                half = max(half, dims[1] / 2)
        else:
            half = dims[0] + dims[1]
        ext = max(ext, math.hypot(pos[0], pos[2]) + half)
    return round(ext, 2)


# --------------------------------------------------------------------------------------------
# Layout
# --------------------------------------------------------------------------------------------
HINTS = {  # zone-relative (dx, dz, yaw degrees) for objects that need a designed position
    'train': [(0, -7, 0)], 'platform': [(0, -3, 0)], 'windmill': [(0, 0, 0)], 'chapel': [(13, 9, -30)],
    'fountain': [(0, 0, 0)], 'blackboard': [(0, -7, 0)], 'ticketmachine': [(-9, 1.5, 0)], 'clock': [(7, 1, 0)],
    'schooldesk': [(-2, -2, 0), (2, -2, 0), (-2, 1.5, 0), (2, 1.5, 0)], 'checkout': [(6, 4, 0)],
    'painting': [(-7, -2, 20), (0, -4, 0), (7, -2, -20)],
}


def build_layout(cur, kits, seed):
    rng = random.Random(seed)
    T = TERRAIN
    flats = [(z['center'][0], z['center'][1], z['radius']) for z in cur['zones'] if z.get('paved')]
    T['flats'] = flats
    zones = {z['id']: z for z in cur['zones']}
    occ = []  # (x, z, r)
    objs = []
    support_slots = {}  # object index -> free slots
    fp = {k: footprint(kits['kinds'], k) for k in kits['kinds']}

    def free(x, z, r, gap=0.6):
        # big things keep a path between them (at least ~1.2 m once either side is over 2 m across)
        return all(math.hypot(x - ox, z - oz) > r + orr + max(gap, 1.2 if max(r, orr) > 2 else gap) for ox, oz, orr in occ)

    def add(vid, kind, x, z, yaw=0.0, y=None, scale=1.0, zone=None, tint=None, r=None, float_=False, label=None):
        if y is None:
            y = T['water'] if float_ else height_at(x, z, T, flats)
        o = {'v': vid, 'k': kind, 'p': [round(x, 2), round(y, 2), round(z, 2)], 'yaw': round(yaw, 3), 'zone': zone}
        if scale != 1:
            o['s'] = scale
        if tint:
            o['t'] = tint
        if float_:
            o['float'] = 1
        objs.append(o)
        rr = fp[kind] * scale if r is None else r
        occ.append((x, z, rr))
        top = kits['kinds'][kind].get('top') if isinstance(kits['kinds'][kind], dict) else None
        if top:
            support_slots[len(objs) - 1] = list(top['slots'])
        return o

    def ok_ground(x, z, r, allow_road=False):
        if abs(x) > T['size'] / 2 - 12 or abs(z) > T['size'] / 2 - 12:
            return False
        if height_at(x, z, T, flats) < 0.6:
            return False
        if poly_dist(x, z, T['river']['pts'])[0] < T['river']['w'] + r + 1.5:
            return False
        if not allow_road and road_dist(x, z, T) < T['roadW'] + r + 0.5:
            return False
        return free(x, z, r)

    def sample(zone, r, inner=0.0):
        cx, cz = zone['center']
        R = zone['radius'] * 0.9
        for gap_try in range(3):
            for _ in range(500):
                a = rng.random() * math.tau
                d = R * math.sqrt(inner + (1 - inner) * rng.random())
                x, z = cx + math.cos(a) * d, cz + math.sin(a) * d
                if ok_ground(x, z, r * (1 - 0.25 * gap_try)):
                    return x, z
        return None

    # 1) landmark buildings (label = zone name) and notice boards (workbook missions)
    for z in cur['zones']:
        cx, cz = z['center']
        if z.get('landmark'):
            add('zone:' + z['id'], 'building', cx, cz - z['radius'] * 0.7, zone=z['id'], tint=z['ground'], label=True)
    board_zones = set(cur.get('workbook', {}).get('themeZones', {}).values())
    for z in cur['zones']:
        if z['id'] in board_zones:
            cx, cz = z['center']
            spot = None
            for dx, dz in ((5, 7), (-5, 7), (7, 3), (-7, 3), (0, 9), (9, -2)):
                x, zz = cx + dx, cz + dz
                if ok_ground(x, zz, fp['noticeboard']):
                    spot = (x, zz)
                    break
            spot = spot or sample(z, fp['noticeboard'], inner=0.0)
            if spot:
                add('noticeboard', 'noticeboard', spot[0], spot[1], yaw=math.atan2(cx - spot[0], cz - spot[1]), zone=z['id'])

    # Designed arrangements: where a real place has an order (houses on a street, stalls round a
    # square, shelves in aisles, tables in a grid, benches round the fountain), follow it, and turn
    # each object's front (+z in kits.json) to what it serves. Returns (x, z, yaw) or None.
    def designed(v, z, i, r):
        kind, (cx, cz), R = v['kind'], z['center'], z['radius']
        face = lambda x, zz, tx, tz: math.atan2(tx - x, tz - zz)
        cands = []
        if kind == 'house' and z.get('paved'):
            for a, b in T['roads']:
                dx, dz = b[0] - a[0], b[1] - a[1]
                L = math.hypot(dx, dz)
                ux, uz = dx / L, dz / L
                t0 = (cx - a[0]) * ux + (cz - a[1]) * uz
                for s in (0, 1, -1, 2, -2, 3, -3):
                    for side in (1, -1):
                        t = t0 + s * (2 * r + 1.6)
                        if not 0 < t < L:
                            continue
                        px, pz = a[0] + ux * t, a[1] + uz * t
                        off = T['roadW'] + r + 2.2           # a pavement between the road and the door
                        x, zz = px - uz * off * side, pz + ux * off * side
                        if math.hypot(x - cx, zz - cz) < R * 0.9:
                            cands.append((x, zz, face(x, zz, px, pz)))
        elif kind == 'stall':
            n = v.get('n', 1)
            for k in range(n * 3):
                a = math.tau * (i + k * 0.37) / n + 0.5
                x, zz = cx + math.cos(a) * R * 0.42, cz + math.sin(a) * R * 0.42
                cands.append((x, zz, face(x, zz, cx, cz)))
        elif kind == 'shelf':
            for dx in (-3.5, 3.5, -7, 7):
                x, zz = cx + dx, cz - 4 + i * 3.4
                cands.append((x, zz, 0.0))
        elif kind == 'table':
            for k in range(8):
                j = i + k
                x, zz = cx - 3.2 + 6.4 * (j % 2), cz - 3 + 5 * (j // 2)
                cands.append((x, zz, face(x, zz, cx, cz + 20)))
        elif kind in ('bench', 'statue'):
            n = max(3, v.get('n', 1))
            for k in range(12):
                a = math.tau * (i + k * 0.5) / n + 0.3
                rad = 6.5 if kind == 'bench' else 7.5
                x, zz = cx + math.cos(a) * rad, cz + math.sin(a) * rad
                cands.append((x, zz, face(x, zz, cx, cz)))
        for x, zz, yaw in cands:
            if ok_ground(x, zz, r):
                return x, zz, yaw
        return None

    # 2) vocabulary: supports first, then free-standing, then things that sit on supports
    order = sorted([v for v in cur['vocab'] if v['zone'] != '*'], key=lambda v: (1 if v.get('on') else 0))
    missing = []
    for v in order:
        z = zones[v['zone']]
        cx, cz = z['center']
        sc = v.get('scale', 1)
        r = fp[v['kind']] * sc
        place = v.get('place')
        for i in range(v.get('n', 1)):
            hint = HINTS.get(v['id'])
            if hint and i < len(hint):
                dx, dz, yaw = hint[i]
                add(v['id'], v['kind'], cx + dx, cz + dz, math.radians(yaw), scale=sc, zone=z['id'], tint=v.get('tint'))
                continue
            if place == 'bridge':
                d, c, dv = poly_dist(cx, cz, T['river']['pts'])
                yaw = math.atan2(-dv[1], dv[0])
                add(v['id'], v['kind'], c[0], c[1], yaw, y=T['water'], zone=z['id'], tint=v.get('tint'), r=2)
                continue
            if place in ('river', 'sea'):
                for _ in range(400):
                    if place == 'river':
                        a = rng.random() * math.tau
                        d = z['radius'] * math.sqrt(rng.random())
                        x, zz = cx + math.cos(a) * d, cz + math.sin(a) * d
                        dist, c, dv = poly_dist(x, zz, T['river']['pts'])
                        L = math.hypot(*dv) or 1
                        off = (rng.random() - 0.5) * T['river']['w'] * 0.5
                        x, zz = c[0] - dv[1] / L * off, c[1] + dv[0] / L * off
                        yaw = math.atan2(-dv[1], dv[0]) + (math.pi if rng.random() < 0.5 else 0)
                    else:
                        x = cx + (rng.random() - 0.5) * z['radius'] * 1.6
                        zz = 172 + rng.random() * 30
                        yaw = rng.random() * math.tau
                    if free(x, zz, r * 0.6, 0.3) and math.hypot(x - cx, zz - cz) < z['radius'] + 80:
                        add(v['id'], v['kind'], x, zz, yaw, scale=sc, zone=z['id'], tint=v.get('tint'), float_=True, r=r * 0.6)
                        break
                else:
                    missing.append(v['id'])
                continue
            if place in ('road', 'roadside'):
                done = False
                for _ in range(600):
                    a, b = rng.choice(T['roads'])
                    t = rng.random()
                    x, zz = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
                    if math.hypot(x - cx, zz - cz) > z['radius'] * 0.95:
                        continue
                    dx, dz = b[0] - a[0], b[1] - a[1]
                    L = math.hypot(dx, dz)
                    yaw = math.atan2(-dz, dx)
                    if place == 'roadside':
                        side = 1 if rng.random() < 0.5 else -1
                        off = T['roadW'] + 1.6
                        x, zz = x - dz / L * off * side, zz + dx / L * off * side
                        yaw = math.atan2(-dz, dx) + (math.pi / 2 if side > 0 else -math.pi / 2)
                        if not ok_ground(x, zz, r * 0.5, allow_road=True):
                            continue
                    elif not free(x, zz, r):
                        continue
                    add(v['id'], v['kind'], x, zz, yaw, scale=sc, zone=z['id'], tint=v.get('tint'), r=r if place == 'road' else r * 0.5)
                    done = True
                    break
                if not done:
                    missing.append(v['id'])
                continue
            if v.get('on'):
                sup = [(idx, o) for idx, o in enumerate(objs) if o['v'] == v['on'] and o['zone'] == z['id'] and support_slots.get(idx)]
                if sup:
                    idx, o = rng.choice(sup)
                    sx, sz = support_slots[idx].pop(rng.randrange(len(support_slots[idx])))
                    cy, sy = math.cos(o['yaw']), math.sin(o['yaw'])
                    x = o['p'][0] + sx * cy + sz * sy
                    zz = o['p'][2] - sx * sy + sz * cy
                    top = kits['kinds'][o['k']]['top']['y'] * o.get('s', 1)
                    objs.append({'v': v['id'], 'k': v['kind'], 'p': [round(x, 2), round(o['p'][1] + top, 2), round(zz, 2)],
                                 'yaw': round(o['yaw'] + (rng.random() - 0.5) * 0.6, 3), 'zone': z['id'], 'on': idx,
                                 **({'s': sc} if sc != 1 else {}), **({'t': v['tint']} if v.get('tint') else {})})
                    continue
            if v['id'] == 'chair':
                tables = [o for o in objs if o['v'] == 'table' and o['zone'] == z['id']]
                if tables:
                    tb = tables[i % len(tables)]
                    for _ in range(40):
                        a = rng.random() * math.tau
                        x, zz = tb['p'][0] + math.sin(a) * 1.05, tb['p'][2] + math.cos(a) * 1.05
                        if free(x, zz, 0.3, 0.1):
                            add('chair', 'chair', x, zz, a + math.pi, zone=z['id'], r=0.35)
                            break
                    continue
            d = designed(v, z, i, r)
            if d:
                add(v['id'], v['kind'], d[0], d[1], d[2], scale=sc, zone=z['id'], tint=v.get('tint'))
                continue
            spot = sample(z, r)
            if spot:
                add(v['id'], v['kind'], spot[0], spot[1], rng.random() * math.tau, scale=sc, zone=z['id'], tint=v.get('tint'))
            else:
                missing.append(v['id'])
    return objs, missing


# --------------------------------------------------------------------------------------------
# Build
# --------------------------------------------------------------------------------------------
def strip_article(word, arts):
    for a in sorted(arts, key=len, reverse=True):
        if a.endswith("'") and word.lower().startswith(a):
            return word[len(a):]
        if word.lower().startswith(a + ' '):
            return word[len(a) + 1:]
    return word


def validate(cur, kits):
    errs = []
    n = len(cur['order'])
    for z in cur['zones']:
        for f in ('name', 'at', 'phrase'):
            if len(z[f]) != n:
                errs.append('zone %s: %s has %d languages' % (z['id'], f, len(z[f])))
    zone_ids = {z['id'] for z in cur['zones']} | {'*'}
    vocab_ids = set()
    for v in cur['vocab'] + cur['surfaces']:
        if len(v['w']) != n:
            errs.append('word %s has %d languages' % (v['id'], len(v['w'])))
        if v['id'] in vocab_ids:
            errs.append('duplicate id %s' % v['id'])
        vocab_ids.add(v['id'])
    for v in cur['vocab']:
        if v['zone'] not in zone_ids:
            errs.append('word %s: unknown zone %s' % (v['id'], v['zone']))
        if v['kind'] not in kits['kinds']:
            errs.append('word %s: no kit "%s"' % (v['id'], v['kind']))
        if v.get('on') and v['on'] not in vocab_ids:
            errs.append('word %s: support %s unknown' % (v['id'], v['on']))
    for r in cur['recipes']:
        for ing in r['ingredients']:
            if ing not in vocab_ids:
                errs.append('recipe %s: ingredient %s is not in the world' % (r['id'], ing))
    for g in {z['grammar'] for z in cur['zones']}:
        if g not in cur['grammar']:
            errs.append('grammar %s undefined' % g)
    return errs


def cmd_build(args):
    cur = load('curriculum.json')
    kits = load('kits.json')
    errs = validate(cur, kits)
    if errs:
        print('\n'.join('ERROR ' + e for e in errs))
        sys.exit(1)
    order = cur['order']
    objs, missing = build_layout(cur, kits, args.seed)

    def langs(arr):
        return dict(zip(order, arr))

    words = {}
    for v in cur['vocab'] + cur['surfaces']:
        words[v['id']] = {'w': langs(v['w']), 'theme': v['theme'], 'cefr': v['cefr'], 'zone': v.get('zone')}
    for z in cur['zones']:
        words['zone:' + z['id']] = {'w': langs(z['name']), 'theme': 'places', 'cefr': z['cefr'], 'zone': z['id']}
    nouns = {vid: {l: strip_article(w, cur['articles'][l]) for l, w in d['w'].items()} for vid, d in words.items()}

    workbooks, missions = {}, {}
    for lang in ('it', 'fr', 'en'):
        p = os.path.join(DATA, 'workbook_%s.json' % lang)
        if os.path.exists(p):
            wb = load('workbook_%s.json' % lang)
            workbooks[lang] = {'title': wb['title'], 'lessons': len(wb['lessons'])}
    tz = cur.get('workbook', {}).get('themeZones', {})
    for t, zid in tz.items():
        missions.setdefault(zid, []).append(int(t))

    world = {
        'version': 1, 'seed': args.seed, 'order': order,
        'languages': cur['languages'], 'levels': cur['levels'], 'themes': cur['themes'], 'grammar': cur['grammar'],
        'units': cur['units'], 'recipes': [dict(r, title=langs(r['title']), steps=[langs(s) for s in r['steps']]) for r in cur['recipes']],
        'culture': cur['culture'], 'workbook': dict(cur.get('workbook', {}), editions=workbooks, enThemes=EN_THEMES),
        'missions': missions,
        'assets': os.path.exists(os.path.join(DATA, 'assets.json')),
        'terrain': TERRAIN,
        'zones': [dict({k: v for k, v in z.items() if k not in ('name', 'at', 'phrase')},
                       name=langs(z['name']), at=langs(z['at']), phrase=langs(z['phrase'])) for z in cur['zones']],
        'words': words, 'nouns': nouns,
        'spawn': [cur['zones'][[z['id'] for z in cur['zones']].index('city')]['center'][0], 14, 0],
        'objects': objs,
        'activities': [],
        'voices': os.path.exists(os.path.join(DATA, 'voices.json')),
        'atlas': os.path.exists(os.path.join(DATA, 'countries.json')),
        'earth': os.path.exists(os.path.join(WORLD, 'assets', 'earth.glb')),   # blender/build_kits.py --earth
    }

    # Cultural activities: 60 versions of each of the six activities per language (tools/culture.py)
    import culture
    cul = load('culture.json')
    cerrs = culture.validate(cur, cul, kits)
    if cerrs:
        print('\n'.join('ERROR ' + e for e in cerrs))
        sys.exit(1)
    books = {l: load('workbook_%s.json' % l) for l in workbooks}
    acts = {}
    for lang in culture.LANGS:
        a = culture.build(cur, cul, kits, books, lang)
        wb = a.pop('audioWorkbook', None)
        save('activities_%s.json' % lang, a)
        overlay = os.path.join(DATA, 'activities_%s.workbook.json' % lang)
        if wb:
            save('activities_%s.workbook.json' % lang, {'audio': wb})
        elif os.path.exists(overlay):
            os.remove(overlay)          # the workbook was removed: drop its derived text too
        acts[lang] = dict(a, audioWorkbook=wb or [])
    world['activities'] = culture.LANGS
    world['activitiesWorkbook'] = [l for l in culture.LANGS if acts[l]['audioWorkbook']]
    save('world.json', world)

    # Motion Canvas feed: word cards + zone intros + workbook theme cards (IT / EN / FR)
    cards = {'tokens': load('motion_tokens.json'), 'words': [], 'zones': [], 'themes': []}
    for v in cur['vocab']:
        cards['words'].append({'id': v['id'], 'zone': v['zone'], 'w': langs(v['w'])})
    for z in cur['zones']:
        cards['zones'].append({'id': z['id'], 'name': langs(z['name']), 'phrase': langs(z['phrase']),
                               'grammar': cur['grammar'][z['grammar']]['label']})
    for i, en in enumerate(EN_THEMES, 1):
        row = {'n': i, 'en': en}
        for lang in ('it', 'fr'):
            if lang in workbooks:
                les = [l for l in load('workbook_%s.json' % lang)['lessons'] if l['theme'] == i]
                if les:
                    row[lang] = les[0]['themeName']
        cards['themes'].append(row)
    with open(os.path.join(DATA, 'motion_cards.json'), 'w', encoding='utf-8') as f:
        json.dump(cards, f, ensure_ascii=False, indent=1)

    count = {}
    for o in objs:
        count[o['zone']] = count.get(o['zone'], 0) + 1
    print('world.json: %d objects, %d words, %d zones, workbooks: %s' % (
        len(objs), len(words), len(cur['zones']), ', '.join('%s (%d)' % (k, v['lessons']) for k, v in workbooks.items()) or 'none'))
    print('  per zone: ' + ', '.join('%s %d' % kv for kv in sorted(count.items())))
    if missing:
        print('  could not place: ' + ', '.join(sorted(set(missing))))
    for lang, a in acts.items():
        wb = sum(1 for x in a['audioWorkbook'] if x.get('source') == 'workbook')
        print('activities_%s.json: 6 activities x %d versions (A1/A2), %d audio items from the workbook, %d spoken lines' % (
            lang, a['per'], wb, len(culture.speech_strings(a))))
    print('motion_cards.json: %d word cards, %d zone intros, %d theme cards' % (len(cards['words']), len(cards['zones']), len(cards['themes'])))


# --------------------------------------------------------------------------------------------
# Zip ingestion (the user's 3D open-world foundation layer)
# --------------------------------------------------------------------------------------------
ALLOWED = {'.glb', '.gltf', '.bin', '.png', '.jpg', '.jpeg', '.webp', '.ktx2', '.json', '.txt', '.md'}
MAX_FILE = 200 * 1024 * 1024
MAX_TOTAL = 600 * 1024 * 1024


def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def gltf_nodes(path):
    with open(path, 'rb') as f:
        data = f.read()
    if data[:4] == b'glTF':
        length = struct.unpack_from('<I', data, 12)[0]
        doc = json.loads(data[20:20 + length].decode('utf-8'))
    else:
        doc = json.loads(data.decode('utf-8'))
    names = [n.get('name', '') for n in doc.get('nodes', [])]
    return [n for n in names if n], len(doc.get('meshes', []))


def cmd_ingest_zip(args):
    cur = load('curriculum.json')
    stem = re.sub(r'[^A-Za-z0-9_-]+', '-', os.path.splitext(os.path.basename(args.zip))[0]).strip('-') or 'world'
    dest_rel = 'assets/zip/%s' % stem
    dest = os.path.join(WORLD, dest_rel)
    if os.path.exists(dest):
        shutil.rmtree(dest)
    os.makedirs(dest)
    total, kept, skipped = 0, [], []
    with zipfile.ZipFile(args.zip) as zf:
        for info in zf.infolist():
            name = info.filename
            if info.is_dir():
                continue
            parts = [p for p in name.replace('\\', '/').split('/') if p not in ('', '.')]
            if not parts or '..' in parts or name.startswith('/') or re.match(r'^[A-Za-z]:', name):
                skipped.append(name + ' (unsafe path)')
                continue
            if (info.external_attr >> 16) & 0o170000 == 0o120000:
                skipped.append(name + ' (symlink)')
                continue
            if parts[0] == '__MACOSX' or parts[-1].startswith('.'):
                continue
            ext = os.path.splitext(parts[-1])[1].lower()
            if ext not in ALLOWED:
                skipped.append(name + ' (type)')
                continue
            if info.file_size > MAX_FILE or total + info.file_size > MAX_TOTAL:
                skipped.append(name + ' (too large)')
                continue
            out = os.path.join(dest, *parts)
            if not os.path.realpath(out).startswith(os.path.realpath(dest) + os.sep):
                skipped.append(name + ' (outside)')
                continue
            os.makedirs(os.path.dirname(out), exist_ok=True)
            with zf.open(info) as src, open(out, 'wb') as dst:
                shutil.copyfileobj(src, dst)
            total += info.file_size
            kept.append('/'.join(parts))

    # dictionary of every spelling that should map to a vocabulary id
    lookup = {}
    for v in cur['vocab'] + cur['surfaces']:
        keys = {v['id'], v.get('kind', '')}
        for lang, w in zip(cur['order'], v['w']):
            keys.add(w)
            keys.add(strip_article(w, cur['articles'][lang]))
        for k in keys:
            if k:
                lookup.setdefault(norm(k), v['id'])
    for z in cur['zones']:   # landmark buildings: "zone_market", "il mercato", "Markt" …
        lookup.setdefault(norm('zone ' + z['id']), 'zone:' + z['id'])
        for lang, w in zip(cur['order'], z['name']):
            lookup.setdefault(norm(w), 'zone:' + z['id'])
            lookup.setdefault(norm(strip_article(w, cur['articles'][lang])), 'zone:' + z['id'])
    for k in ('terrain', 'ground', 'landscape', 'lawn'):
        lookup.setdefault(k, 'grass')

    def match(node):
        n = norm(re.sub(r'([a-z])([A-Z])', r'\1 \2', node))
        n = re.sub(r'\b(sm|mesh|geo|obj|lod\d*|\d+)\b', ' ', n)
        n = re.sub(r'\s+', ' ', n).strip()
        if n.startswith('zone ') and n in lookup:
            return lookup[n]
        if n in lookup:
            return lookup[n]
        for tok in sorted(n.split(), key=len, reverse=True):
            if tok in lookup and len(tok) > 2:
                return lookup[tok]
        return None

    scenes, tags, unmatched = [], {}, []
    for rel in kept:
        if rel.lower().endswith(('.glb', '.gltf')):
            p = os.path.join(dest, *rel.split('/'))
            try:
                nodes, meshes = gltf_nodes(p)
            except (ValueError, UnicodeDecodeError, struct.error) as e:
                skipped.append(rel + ' (unreadable: %s)' % e)
                continue
            scenes.append((rel, os.path.getsize(p), meshes))
            t = {}
            for node in nodes:
                vid = match(node)
                if vid:
                    t[node] = vid
                else:
                    unmatched.append(node)
            if t:
                tags[dest_rel + '/' + rel] = t
    if not scenes:
        print('No .glb/.gltf found in the zip. Kept %d files.' % len(kept))
    named = [s for s in scenes if re.search(r'world|map|terrain|level|scene|ground', s[0], re.I)]
    foundation = max(named or scenes, key=lambda s: s[1]) if scenes else None
    kinds = {}
    for rel, size, meshes in scenes:
        vid = match(os.path.splitext(os.path.basename(rel))[0])
        if vid and (not foundation or rel != foundation[0]):
            kinds[vid] = dest_rel + '/' + rel
    assets = {'source': os.path.basename(args.zip),
              'foundation': {'path': dest_rel + '/' + foundation[0], 'scale': args.scale, 'replaceTerrain': args.replace_terrain, 'replaceObjects': args.replace_objects} if foundation else None,
              'byWord': kinds, 'nodeTags': tags, 'unmatched': sorted(set(unmatched))[:500]}
    save('assets.json', assets, indent=1)
    print('Unpacked %d files to world/%s (%.1f MB)' % (len(kept), dest_rel, total / 1e6))
    if foundation:
        print('Foundation layer: %s' % foundation[0])
    print('Tagged %d nodes with vocabulary; %d unmatched (see assets.json)' % (sum(len(t) for t in tags.values()), len(set(unmatched))))
    for s in skipped[:20]:
        print('  skipped ' + s)
    print('Next: python3 world/tools/worldsmith.py build')


# --------------------------------------------------------------------------------------------
# up: one command that syncs world/sources/, builds, serves and rebuilds on change
# --------------------------------------------------------------------------------------------
SOURCES = os.path.join(WORLD, 'sources')
STAMP = os.path.join(DATA, '.sources.json')
WATCHED = ['curriculum.json', 'kits.json', 'motion_tokens.json', 'culture.json']
MARKERS = {'it': ('ITALIANO DA USARE', 'ITALIANO L2'), 'fr': ('LE FRANÇAIS EN PRATIQUE', 'FRANÇAIS LANGUE'), 'en': ('ENGLISH IN USE',)}


def detect_lang(path):
    n = norm(os.path.basename(path))
    for lang, keys in (('it', ('italian',)), ('fr', ('francais', 'french')), ('en', ('english', 'inglese', 'anglais'))):
        if any(k in n for k in keys):
            return lang
    head = pdf_text(path)[:4000].upper()
    for lang, keys in MARKERS.items():
        if any(k in head for k in keys):
            return lang
    return None


def sig(path):
    st = os.stat(path)
    return [int(st.st_mtime), st.st_size]


def sync_sources(src, opts):
    """Import new or changed PDFs and the newest zip from the drop folder. Returns True if anything changed."""
    stamp = json.load(open(STAMP)) if os.path.exists(STAMP) else {}
    files = sorted(os.listdir(src)) if os.path.isdir(src) else []
    changed = False
    for f in files:
        p = os.path.join(src, f)
        if f.lower().endswith('.pdf') and stamp.get(f) != sig(p):
            lang = detect_lang(p)
            if not lang:
                print('  ? %s: could not tell its language (put "italiano", "francais" or "english" in the file name)' % f)
                continue
            cmd_import_pdf(argparse.Namespace(pdf=p, lang=lang))
            stamp[f] = sig(p)
            changed = True
    zips = sorted((f for f in files if f.lower().endswith('.zip')), key=lambda f: os.path.getmtime(os.path.join(src, f)))
    settings = {}
    sp = os.path.join(src, 'settings.json')
    if os.path.exists(sp):
        settings = json.load(open(sp, encoding='utf-8'))
    want = (zips[-1], sig(os.path.join(src, zips[-1])), settings) if zips else None
    have = stamp.get('_zip')
    if want and list(want) != have:
        cmd_ingest_zip(argparse.Namespace(zip=os.path.join(src, want[0]), scale=settings.get('scale', 1.0),
                                          replace_terrain=settings.get('replaceTerrain', opts.replace_terrain),
                                          replace_objects=settings.get('replaceObjects', opts.replace_objects)))
        stamp['_zip'] = list(want)
        changed = True
    elif not want and have:   # the zip was removed: back to the built-in map
        ap = os.path.join(DATA, 'assets.json')
        if os.path.exists(ap):
            os.remove(ap)
        shutil.rmtree(os.path.join(WORLD, 'assets', 'zip'), ignore_errors=True)
        del stamp['_zip']
        print('Zip removed from sources: using the built-in map again.')
        changed = True
    with open(STAMP, 'w') as f:
        json.dump(stamp, f)
    return changed


def snapshot(src):
    out = {w: sig(os.path.join(DATA, w)) for w in WATCHED if os.path.exists(os.path.join(DATA, w))}
    if os.path.isdir(src):
        out.update({'src/' + f: sig(os.path.join(src, f)) for f in os.listdir(src)})
    return out


def rebuild(src, args):
    try:
        sync_sources(src, args)
        cmd_build(argparse.Namespace(seed=args.seed))
        return True
    except SystemExit:
        print('Build failed: fix the errors above; the last good world keeps being served.')
    except Exception as e:  # keep the server alive while someone edits the data
        print('Build failed: %s' % e)
    return False


def watch(src, args):
    import time
    last = snapshot(src)
    while True:
        time.sleep(1.5)
        now = snapshot(src)
        if now != last:
            time.sleep(0.8)            # let a copy or a save finish
            now = snapshot(src)
            print('\nChange detected, rebuilding…')
            rebuild(src, args)
            last = snapshot(src)


def start_motion(args):
    mdir = os.path.join(WORLD, 'motion')
    npm = shutil.which('npm')
    if not npm:
        print('Motion Canvas skipped: install Node.js 18+ to use --motion.')
        return None
    if not os.path.isdir(os.path.join(mdir, 'node_modules')):
        subprocess.run([npm, 'install', '--no-audit', '--no-fund'], cwd=mdir, check=True)
    print('Motion Canvas editor: http://localhost:9000/')
    return subprocess.Popen([npm, 'start', '--', '--host', args.host, '--port', '9000'], cwd=mdir)


def serve(args):
    import http.server, functools

    class Handler(http.server.SimpleHTTPRequestHandler):
        extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                          '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json'}

        def end_headers(self):
            if '/world/data/' in self.path or self.path.endswith(('.html', '/')):
                self.send_header('Cache-Control', 'no-cache')
            super().end_headers()

        def do_GET(self):
            if self.path.startswith(('/world/sources', '/world/tools', '/world/blender', '/world/motion')):
                return self.send_error(404)
            return super().do_GET()

        def log_message(self, fmt, *a):
            if args.verbose:
                super().log_message(fmt, *a)

    root = os.path.dirname(WORLD)
    httpd = http.server.ThreadingHTTPServer((args.host, args.port), functools.partial(Handler, directory=root))
    shown = 'localhost' if args.host in ('127.0.0.1', '0.0.0.0') else args.host
    print('\nOpen World: http://%s:%d/world/   (Get Random app: http://%s:%d/)   Ctrl+C to stop' % (shown, args.port, shown, args.port))
    httpd.serve_forever()


def cmd_up(args):
    import threading
    src = os.path.abspath(args.sources)
    os.makedirs(src, exist_ok=True)
    print('Sources folder: %s' % src)
    if not rebuild(src, args) and args.once:
        sys.exit(1)
    if args.once:
        return
    if not args.no_watch:
        threading.Thread(target=watch, args=(src, args), daemon=True).start()
    motion = start_motion(args) if args.motion else None
    try:
        if args.no_serve:
            threading.Event().wait()
        serve(args)
    except KeyboardInterrupt:
        print('\nStopped.')
    finally:
        if motion:
            motion.terminate()


def cmd_atlas(args):
    import atlas
    atlas.build(args.world_atlas, args.flags, DATA, os.path.join(WORLD, 'vendor'))


def cmd_voices(args):
    import voices
    voices.run(args, DATA, WORLD)


def cmd_serve(args):
    serve(args)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    p = sub.add_parser('import-pdf'); p.add_argument('pdf'); p.add_argument('--lang', required=True, choices=sorted(FORMATS))
    p.set_defaults(fn=cmd_import_pdf)
    p = sub.add_parser('build'); p.add_argument('--seed', type=int, default=7); p.set_defaults(fn=cmd_build)
    p = sub.add_parser('ingest-zip'); p.add_argument('zip'); p.add_argument('--scale', type=float, default=1.0)
    p.add_argument('--replace-terrain', action='store_true', help='hide the procedural ground and walk on the zip scene')
    p.add_argument('--replace-objects', action='store_true', help='hide the built-in objects: the zip scene brings its own tagged objects')
    p.set_defaults(fn=cmd_ingest_zip)
    p = sub.add_parser('atlas', help='countries.json + flags for the world map from world-atlas and flag-icons')
    p.add_argument('--world-atlas', required=True); p.add_argument('--flags', required=True); p.set_defaults(fn=cmd_atlas)
    p = sub.add_parser('voices', help='pre-generate ElevenLabs audio for every spoken line (needs ELEVENLABS_API_KEY)')
    p.add_argument('--langs', default='it,en,fr,de'); p.add_argument('--model', default='eleven_multilingual_v2')
    p.add_argument('--voice', action='append', default=[], help='lang=VOICE_ID (repeatable); default from ELEVENLABS_VOICE_<LANG> or ELEVENLABS_VOICE')
    p.add_argument('--max-chars', type=int, default=200000, help='stop after this many characters (credit guard)')
    p.add_argument('--dry-run', action='store_true'); p.set_defaults(fn=cmd_voices)
    p = sub.add_parser('serve'); p.add_argument('--port', type=int, default=8000); p.add_argument('--host', default='127.0.0.1')
    p.add_argument('--verbose', action='store_true'); p.set_defaults(fn=cmd_serve)
    p = sub.add_parser('up', help='sync world/sources, build, serve and rebuild on change (the one command to run)')
    p.add_argument('--sources', default=SOURCES, help='drop folder for workbook PDFs, a world .zip and settings.json')
    p.add_argument('--host', default='127.0.0.1', help='0.0.0.0 to let other devices on your network connect')
    p.add_argument('--port', type=int, default=8000)
    p.add_argument('--seed', type=int, default=7)
    p.add_argument('--once', action='store_true', help='sync and build, then exit (for deploys and CI)')
    p.add_argument('--no-serve', action='store_true', help='keep watching and rebuilding, let another server serve the files')
    p.add_argument('--no-watch', action='store_true')
    p.add_argument('--motion', action='store_true', help='also start the Motion Canvas editor on port 9000')
    p.add_argument('--replace-terrain', action='store_true'); p.add_argument('--replace-objects', action='store_true')
    p.add_argument('--verbose', action='store_true')
    p.set_defaults(fn=cmd_up)
    a = ap.parse_args()
    a.fn(a)


if __name__ == '__main__':
    main()
