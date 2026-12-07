"""World composer (Python): lays out the open world and decides how each zone mixes the four toolchains.

    python3 openworld/pipeline/composer.py          ->  openworld/data/world.json

The world is one walkable map of 15 zones in three groups: nature, city and culture & food.
Each zone has a recipe: a target share for each of the four sources of content:

    py    Python      this file: architecture as box lists, layouts, signs, menus, timetables, learning stations, riddles
    3js   Three.js    runtime systems: water and wave shaders, terrain, wind, crowds, pigeons, traffic, boats, orbits, light
    bl    Blender     meshes modelled in Blender: blender/build_props.py plus the Painted Front foundation's props
    mc    Motion C.   animated canvases rendered from motion/ (painter homages, the label brushstroke)

A zone has a budget of content units. Every unit is credited to the tool that authored what you see or use,
and has a weight for its authoring effort (a room is 4, a water shader 8, a chair 1). The allocator below
fills each tool's quota from that zone's catalogue, round robin, until the measured shares match the recipe
as closely as the weights allow. The runtime counts the units it actually builds and shows target against
measured in the HUD, so the mix is something you can check, not a claim.
"""
import json, math, random, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lexicon import LEX, LANGS, entry  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
TOOLS = ('py', '3js', 'bl', 'mc')
BOUNDS = {'x0': -320, 'x1': 320, 'z0': -240, 'z1': 240}
RIVER = {'z0': 12, 'z1': 32, 'bridges': [-230, -40, 150, 260]}
SEA_Z = 205

# ------------------------------------------------------------------ painters
# palette keys used by Python-built boxes: wall, trim, roof, floor, accent, accent2, dark, path, ground
PAINTERS = {
    'monet':     {'name': 'Claude Monet', 'note': 'broken colour, light on water, lilac shade',
                  'pal': {'wall': '#d9cbe0', 'trim': '#a7c4b5', 'roof': '#8fa9c7', 'floor': '#cfd8c0', 'accent': '#e7a9c0', 'accent2': '#9fc3c9', 'dark': '#5b6f7c', 'path': '#d8cdb5', 'ground': '#8fb07d'},
                  'sky': '#bcd3e0', 'fog': '#cfdce4', 'css': 'saturate(.9) brightness(1.05) contrast(.95)', 'flat': False, 'canvas': 'monet'},
    'manet':     {'name': 'Édouard Manet', 'note': 'black as a colour, white linen, boating light',
                  'pal': {'wall': '#e9e2d0', 'trim': '#1b1b1d', 'roof': '#2b2f36', 'floor': '#5a4632', 'accent': '#e6e3dc', 'accent2': '#3f6f8f', 'dark': '#111214', 'path': '#b9ad94', 'ground': '#6f8a5a'},
                  'sky': '#a9c0cf', 'fog': '#c3cdd2', 'css': 'contrast(1.18) saturate(.9) brightness(.97)', 'flat': False, 'canvas': 'monet'},
    'miro':      {'name': 'Joan Miró', 'note': 'stars, eyes and threads on a pale field',
                  'pal': {'wall': '#ece4cf', 'trim': '#111111', 'roof': '#1b3c8c', 'floor': '#e2d8bf', 'accent': '#c8202a', 'accent2': '#f2c230', 'dark': '#111111', 'path': '#d9cfb6', 'ground': '#a7b77a'},
                  'sky': '#cfe0ec', 'fog': '#e3e3d6', 'css': 'saturate(1.2) contrast(1.05)', 'flat': False, 'canvas': 'miro'},
    'dali':      {'name': 'Salvador Dalí', 'note': 'long shadows, clear distance, time that melts',
                  'pal': {'wall': '#e8c99a', 'trim': '#7a4a2a', 'roof': '#c46a3a', 'floor': '#d8b27a', 'accent': '#3a6fb0', 'accent2': '#e8e0c8', 'dark': '#3a2a1e', 'path': '#d7b98a', 'ground': '#c9a46a'},
                  'sky': '#8fb6d8', 'fog': '#e9d3ad', 'css': 'contrast(1.12) saturate(1.1) sepia(.12)', 'flat': False, 'canvas': 'miro'},
    'picasso':   {'name': 'Pablo Picasso', 'note': 'cubist facets: the same object from several sides',
                  'pal': {'wall': '#c9b79a', 'trim': '#6d5a47', 'roof': '#8a7a6a', 'floor': '#b8a888', 'accent': '#3f5f7f', 'accent2': '#b06a4a', 'dark': '#2f2a26', 'path': '#bfae90', 'ground': '#9a9a6a'},
                  'sky': '#a8b8c0', 'fog': '#c4c0b2', 'css': 'contrast(1.15) saturate(.85)', 'flat': True, 'canvas': 'kandinsky'},
    'kandinsky': {'name': 'Wassily Kandinsky', 'note': 'circles, diagonals and colour as sound',
                  'pal': {'wall': '#efe6cf', 'trim': '#151515', 'roof': '#1d3a8a', 'floor': '#e4d8bc', 'accent': '#c2362b', 'accent2': '#e0a21a', 'dark': '#151515', 'path': '#ddd0b2', 'ground': '#9bb07a'},
                  'sky': '#c6dbee', 'fog': '#e6e0cf', 'css': 'saturate(1.25) contrast(1.05) hue-rotate(-6deg)', 'flat': False, 'canvas': 'kandinsky'},
    'mondrian':  {'name': 'Piet Mondrian', 'note': 'a grid of black lines with primary blocks',
                  'pal': {'wall': '#f4f1e8', 'trim': '#111111', 'roof': '#111111', 'floor': '#e8e4d8', 'accent': '#c8102e', 'accent2': '#0a3d91', 'dark': '#111111', 'path': '#dcd8cc', 'ground': '#9fae8a'},
                  'sky': '#cfe2f2', 'fog': '#e6e9ea', 'css': 'saturate(1.3) contrast(1.15)', 'flat': True, 'canvas': 'mondrian'},
    'matisse':   {'name': 'Henri Matisse', 'note': 'flat cut-out colour, coral and ultramarine',
                  'pal': {'wall': '#f0e9da', 'trim': '#1f4fa8', 'roof': '#e2674a', 'floor': '#f2c230', 'accent': '#e2674a', 'accent2': '#2f7d3a', 'dark': '#1f2a44', 'path': '#efdcb8', 'ground': '#7fae6a'},
                  'sky': '#9cc8ec', 'fog': '#f1e4cc', 'css': 'saturate(1.4) contrast(1.05)', 'flat': True, 'canvas': 'matisse'},
    'vangogh':   {'name': 'Vincent van Gogh', 'note': 'thick strokes, cobalt and chrome yellow, cypress flames',
                  'pal': {'wall': '#f2d27a', 'trim': '#2a4a9a', 'roof': '#1f5a8a', 'floor': '#d9b25a', 'accent': '#f6d55c', 'accent2': '#2f6a3a', 'dark': '#14285a', 'path': '#d8b878', 'ground': '#5f8a3a'},
                  'sky': '#5f8fd0', 'fog': '#9fb6d8', 'css': 'saturate(1.35) contrast(1.1)', 'flat': False, 'canvas': 'vangogh'},
}

# ------------------------------------------------------------------ city skins
CITIES = {
    'milano':    {'name': 'Milano', 'lang': 'it', 'voice': 'it-IT', 'river': 'Naviglio Grande', 'beach': 'Idroscalo', 'station': 'Milano Centrale', 'landmark': 'spires', 'dish': 'risotto', 'note': 'Duomo-like spires on the hill; trams; the Navigli for the river'},
    'paris':     {'name': 'Paris', 'lang': 'fr', 'voice': 'fr-FR', 'river': 'la Seine', 'beach': 'Paris Plages', 'station': 'Gare de Lyon', 'landmark': 'lattice', 'dish': 'croissant', 'note': 'a lattice tower on the hill; quays and bouquinistes on the river'},
    'berlin':    {'name': 'Berlin', 'lang': 'de', 'voice': 'de-DE', 'river': 'die Spree', 'beach': 'Wannsee', 'station': 'Berlin Hauptbahnhof', 'landmark': 'needle', 'dish': 'pretzel', 'note': 'a TV-tower sphere on a needle; S-Bahn on the viaduct'},
    'barcelona': {'name': 'Barcelona', 'lang': 'es', 'voice': 'es-ES', 'river': 'el Besòs', 'beach': 'la Barceloneta', 'station': 'Barcelona Sants', 'landmark': 'basilica', 'dish': 'paella', 'note': 'a cluster of tall basilica spires; the sea front for the beach'},
    'basel':     {'name': 'Basel', 'lang': 'de', 'voice': 'de-CH', 'river': 'der Rhein', 'beach': 'Rheinbad', 'station': 'Basel SBB', 'landmark': 'minster', 'dish': 'laeckerli', 'note': 'twin red minster towers; reaction ferries on the Rhine; three languages at the border'},
    'wien':      {'name': 'Wien', 'lang': 'de', 'voice': 'de-AT', 'river': 'die Donau', 'beach': 'Donauinsel', 'station': 'Wien Hauptbahnhof', 'landmark': 'wheel', 'dish': 'sachertorte', 'note': 'a giant Ferris wheel on the hill; coffee houses for the restaurant'},
}

# ------------------------------------------------------------------ zones
# rect = [x0, z0, x1, z1]; mix = target shares (sum 100); themes = workbook themes taught there
ZONES = [
    # nature
    ('bosco',         'nature',  [-320, -240, -150, -95], 'vangogh',   {'bl': 55, '3js': 30, 'py': 10, 'mc': 5},  [13, 12],      False),
    ('parco',         'nature',  [-320, -85, -165, 5],    'monet',     {'py': 50, 'bl': 30, '3js': 15, 'mc': 5},  [13, 14, 3],   False),
    ('spiaggia',      'nature',  [-320, 165, 320, 240],   'matisse',   {'3js': 60, 'bl': 20, 'py': 15, 'mc': 5},  [12, 9],       False),
    # city
    ('collina',       'city',    [120, -240, 320, -112],  'picasso',   {'3js': 50, 'py': 30, 'bl': 15, 'mc': 5},  [12, 11, 13],  False),
    ('fiume',         'city',    [-320, 8, 320, 36],      'manet',     {'3js': 55, 'bl': 25, 'py': 15, 'mc': 5},  [11, 13],      False),
    ('piazza',        'city',    [-60, -75, 60, 0],       'mondrian',  {'py': 40, 'bl': 30, '3js': 20, 'mc': 10}, [1, 2, 3, 17], False),
    ('stazione',      'city',    [40, 48, 310, 150],      'dali',      {'bl': 45, '3js': 30, 'py': 20, 'mc': 5},  [11, 6, 12],   False),
    ('servizi',       'city',    [175, -100, 310, -5],    'picasso',   {'py': 55, 'bl': 20, '3js': 15, 'mc': 10}, [18, 9, 15],   True),
    ('scuola',        'city',    [-60, -205, 15, -125],   'kandinsky', {'py': 50, '3js': 20, 'bl': 20, 'mc': 10}, [5, 6, 16],    True),
    ('casa',          'city',    [25, -205, 105, -125],   'matisse',   {'py': 45, 'bl': 35, '3js': 15, 'mc': 5},  [7, 3],        True),
    # culture and food
    ('ristorante',    'culture', [-152, 52, -104, 104],    'manet',     {'py': 70, 'bl': 15, '3js': 10, 'mc': 5},  [8],           True),
    ('mercato',       'culture', [-300, 48, -175, 135],   'vangogh',   {'bl': 45, 'py': 35, '3js': 10, 'mc': 10}, [8, 10, 4],    False),
    ('supermercato',  'culture', [-75, 50, 25, 125],      'mondrian',  {'py': 60, 'bl': 30, '3js': 5, 'mc': 5},   [8, 10, 4],    True),
    ('museo_arte',    'culture', [70, -95, 160, -20],     'kandinsky', {'mc': 55, '3js': 20, 'bl': 15, 'py': 10}, [14, 17, 2],   True),
    ('museo_scienza', 'culture', [-150, -85, -75, -15],   'miro',      {'3js': 60, 'mc': 15, 'py': 15, 'bl': 10}, [15, 16, 4],   True),
]
NAMES = {
    'bosco': ('il bosco', 'la forêt', 'el bosque', 'der Wald'), 'parco': ('il parco', 'le parc', 'el parque', 'der Park'),
    'spiaggia': ('la spiaggia', 'la plage', 'la playa', 'der Strand'), 'collina': ('la collina', 'la colline', 'la colina', 'der Hügel'),
    'fiume': ('il fiume', 'le fleuve', 'el río', 'der Fluss'), 'piazza': ('la piazza', 'la place', 'la plaza', 'der Platz'),
    'stazione': ('la stazione', 'la gare', 'la estación', 'der Bahnhof'), 'servizi': ('il municipio e la farmacia', 'la mairie et la pharmacie', 'el ayuntamiento y la farmacia', 'das Rathaus und die Apotheke'),
    'scuola': ('la scuola', "l'école", 'la escuela', 'die Schule'), 'casa': ('la casa', 'la maison', 'la casa', 'das Haus'),
    'ristorante': ('il ristorante', 'le restaurant', 'el restaurante', 'das Restaurant'), 'mercato': ('il mercato', 'le marché', 'el mercado', 'der Markt'),
    'supermercato': ('il supermercato', 'le supermarché', 'el supermercado', 'der Supermarkt'), 'museo_arte': ("il museo d'arte", "le musée d'art", 'el museo de arte', 'das Kunstmuseum'),
    'museo_scienza': ('il museo della scienza', 'le musée des sciences', 'el museo de la ciencia', 'das Wissenschaftsmuseum'),
}


# ------------------------------------------------------------------ helpers
class Zone:
    def __init__(self, zid, group, rect, painter, mix, themes, indoor, rng):
        self.id, self.group, self.rect, self.painter, self.mix, self.themes, self.indoor = zid, group, rect, painter, mix, themes, indoor
        self.rng = rng; self.units = []; self.taken = []
        x0, z0, x1, z1 = rect; self.cx, self.cz = (x0 + x1) / 2, (z0 + z1) / 2
        self.door = None

    # placement: free spots inside the rect, kept apart from what is already there
    def spot(self, r=1.5, inset=3, rect=None, tries=200):
        x0, z0, x1, z1 = rect or self.rect
        for _ in range(tries):
            x, z = self.rng.uniform(x0 + inset, x1 - inset), self.rng.uniform(z0 + inset, z1 - inset)
            if all(math.hypot(x - a, z - b) > r + c for a, b, c in self.taken) and not in_river(x, z, r) and not (z + r > SEA_Z and self.id != 'spiaggia'):
                self.taken.append((x, z, r)); return round(x, 2), round(z, 2)
        return None

    def reserve(self, x, z, r): self.taken.append((x, z, r))

    def add(self, src, t, weight=1, word=None, **kw):
        u = {'src': src, 't': t, 'wt': weight, **kw}
        if word: u['word'] = word
        self.units.append(u); return u


def in_river(x, z, r=0):
    if RIVER['z0'] - r < z < RIVER['z1'] + r:
        return not any(abs(x - b) < 6 for b in RIVER['bridges'])
    return False


def building(z, rect, h=5.5, door='s', door_w=4, color='wall', roof=True, wall=.4):
    """Python architecture: a room as a list of boxes with a door gap. Returns boxes [cx, y0, cz, w, h, d, colorKey]."""
    x0, z0, x1, z1 = rect; w, d = x1 - x0, z1 - z0; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2; B = []
    def side(axis, fixed, a0, a1, gap):
        segs = [(a0, a1)] if not gap else [(a0, gap[0]), (gap[1], a1)]
        for s0, s1 in segs:
            if s1 - s0 < .05: continue
            m = (s0 + s1) / 2
            B.append([m, 0, fixed, s1 - s0, h, wall, color] if axis == 'x' else [fixed, 0, m, wall, h, s1 - s0, color])
        if gap: B.append(([ (gap[0] + gap[1]) / 2, 2.6, fixed, gap[1] - gap[0], h - 2.6, wall, color] if axis == 'x' else [fixed, 2.6, (gap[0] + gap[1]) / 2, wall, h - 2.6, gap[1] - gap[0], color]))
    gx = (cx - door_w / 2, cx + door_w / 2); gz = (cz - door_w / 2, cz + door_w / 2)
    side('x', z0, x0, x1, gx if door == 'n' else None); side('x', z1, x0, x1, gx if door == 's' else None)
    side('z', x0, z0, z1, gz if door == 'w' else None); side('z', x1, z0, z1, gz if door == 'e' else None)
    B.append([cx, 0, cz, w, .06, d, 'floor'])
    if roof: B.append([cx, h, cz, w + .6, .3, d + .6, 'roof'])
    z.door = {'n': [cx, z0 - 2], 's': [cx, z1 + 2], 'w': [x0 - 2, cz], 'e': [x1 + 2, cz]}[door]
    for k in range(int(w // 6)):   # windows: a trim strip on the long walls
        x = x0 + 3 + k * 6
        if abs(x - cx) > door_w: B.append([x, 1.4, z1 + wall / 2 + .02, 1.6, 1.4, .06, 'trim'])
    return B


def r2(v): return round(v, 2)


# ------------------------------------------------------------------ catalogues: what each tool can contribute to each zone
# Each generator adds one unit to the zone and returns its weight, or 0 when it has nothing left to add.

def common_py(z):
    """Python units every zone can take: learning stations (one per theme), riddle points, signs."""
    state = {'st': list(z.themes), 'rd': 0}
    def station():
        if not state['st']: return 0
        th = state['st'].pop(0); p = z.spot(2.2)
        if not p: return 0
        z.add('py', 'station', 3, word='noticeboard', x=p[0], z=p[1], theme=th); return 3
    def riddle():
        if state['rd'] >= 3: return 0
        p = z.spot(1.5)
        if not p: return 0
        state['rd'] += 1; z.add('py', 'riddle', 1, x=p[0], z=p[1], kind=['listen', 'find', 'say'][state['rd'] - 1]); return 1
    return [station, riddle]


def bl_scatter(z, models, cap=40, r=1.6, rect=None, s=(1, 1)):
    n = {'k': 0}
    def gen():
        if n['k'] >= cap: return 0
        m, word = models[n['k'] % len(models)]; p = z.spot(r, rect=rect)
        if not p: return 0
        n['k'] += 1; z.add('bl', 'bl', 1, word=word, m=m, x=p[0], z=p[1], ry=r2(z.rng.uniform(0, 6.283)), s=r2(z.rng.uniform(*s))); return 1
    return gen


def once(fn, w):
    done = {'d': False}
    def gen():
        if done['d']: return 0
        done['d'] = True; fn(); return w
    return gen


def repeat(fn, w, cap):
    n = {'k': 0}
    def gen():
        if n['k'] >= cap: return 0
        if fn(n['k']) is False: return 0
        n['k'] += 1; return w
    return gen


def mc_canvas(z, sheets, cap=4, wall=None):
    n = {'k': 0}
    def gen():
        if n['k'] >= cap: return 0
        k = n['k']; n['k'] += 1; sheet = sheets[k % len(sheets)]
        if wall:
            x, y, zz, ry = wall(k)
            z.add('mc', 'canvas', 3, word='painting', sheet=sheet, x=x, y=y, z=zz, ry=ry, size=2.6)
        else:
            p = z.spot(1.5)
            if not p: return 0
            z.add('mc', 'canvas', 3, word='painting', sheet=sheet, x=p[0], y=1.6, z=p[1], ry=r2(z.rng.uniform(0, 6.283)), size=1.6, easel=True)
        return 3
    return gen


def mc_flourish(z):
    return once(lambda: z.add('mc', 'flourish', 2, sheet='brush'), 2)


# ------------------------------------------------------------------ zone recipes
def build_bosco(z):
    p = PAINTERS[z.painter]
    trees = [('prop.tree', 'tree'), ('prop.pine', 'pine'), ('prop.pine', 'pine'), ('prop.rock0', 'rock'), ('prop.tree', 'tree'), ('prop.rock1', 'rock')]
    return {
        'bl': [bl_scatter(z, trees, cap=140, r=2.6, s=(1.5, 2.6))],
        '3js': [once(lambda: z.add('3js', 'wind', 8), 8), once(lambda: z.add('3js', 'fireflies', 10, word='firefly', n=160), 10), once(lambda: z.add('3js', 'grass', 8, word='grass', x=z.cx, z=z.cz, n=3000, spread=80), 8), once(lambda: z.add('3js', 'flowers', 6, word='flower', n=400), 6),
                once(lambda: z.add('3js', 'stream', 6, word='river', x0=z.rect[0] + 10, x1=z.rect[2] - 10, z=z.cz + 8), 6), once(lambda: z.add('3js', 'flock', 5, word='pigeon', x=z.cx, z=z.cz - 20), 5), once(lambda: z.add('3js', 'mist', 4, n=24), 4)],
        'py': common_py(z) + [once(lambda: z.add('py', 'boxes', 2, word='sign', boxes=[[z.cx, 0, z.rect[3] - 4, .2, 2.2, .2, 'dark'], [z.cx, 1.7, z.rect[3] - 4, 1.6, .6, .1, 'accent']]), 2),
                              once(lambda: z.add('py', 'boxes', 4, word='street', walk=True, solid=False, boxes=[[z.cx + 30 * math.sin(k / 3), 0, z.rect[3] - 6 - k * 6, 3, .05, 6.2, 'path'] for k in range(22)]), 4)],
        'mc': [mc_flourish(z), mc_canvas(z, ['vangogh'], cap=1)],
    }


def build_parco(z):
    x0, z0, x1, z1 = z.rect
    def paths():   # a cross of gravel paths and a round pond, as Python geometry
        z.add('py', 'boxes', 4, word='street', walk=True, boxes=[[z.cx, 0, z.cz, x1 - x0 - 6, .04, 4, 'path'], [z.cx, 0, z.cz, 4, .04, z1 - z0 - 6, 'path']])
        z.reserve(z.cx, z.cz, 8)
    def pond():
        px, pz = x0 + 30, z.cz + 18; z.reserve(px, pz, 10)
        z.add('py', 'pond', 3, word='fountain', x=px, z=pz, r=8)
    def playground():
        p = z.spot(5)
        if p: z.add('py', 'swing', 3, word='swing', x=p[0], z=p[1])
    benches = [('urb.bench', 'bench'), ('prop.tree', 'tree'), ('urb.planter', 'planter'), ('prop.lamp', 'lamp'), ('urb.bin', 'bin'), ('prop.tree', 'tree')]
    return {
        'py': common_py(z) + [once(paths, 4), once(pond, 3), once(playground, 3), repeat(lambda k: z.add('py', 'kite', 2, word='kite', x=r2(z.rng.uniform(x0 + 10, x1 - 10)), z=r2(z.rng.uniform(z0 + 10, z1 - 10)), y=r2(z.rng.uniform(12, 20))), 2, 3),
               repeat(lambda k: z.add('py', 'ball', 1, word='ball', x=r2(z.cx + 10 + k * 3), z=r2(z.cz - 12)), 1, 2),
               repeat(lambda k: z.add('py', 'flowerbed', 2, word='flower', x=r2(z.cx + (k - 1.5) * 14), z=r2(z.cz + 10), w=8, d=3), 2, 4)],
        'bl': [bl_scatter(z, benches, cap=60, r=2.4)],
        '3js': [once(lambda: z.add('3js', 'flock', 5, word='pigeon', x=z.cx + 12, z=z.cz - 8), 5), once(lambda: z.add('3js', 'crowd', 6, word='person', n=8), 6), once(lambda: z.add('3js', 'wind', 4), 4)],
        'mc': [mc_canvas(z, ['monet'], cap=1)],
    }


def build_spiaggia(z):
    x0, z0, x1, z1 = z.rect
    sand = [x0 + 8, z0 + 4, x1 - 8, SEA_Z - 4]
    return {
        '3js': [once(lambda: z.add('3js', 'sea', 14, word='sea', z0=SEA_Z), 14), once(lambda: z.add('3js', 'dunes', 8, word='sand', z0=z0 + 2, z1=SEA_Z), 8),
                once(lambda: z.add('3js', 'sunset', 6, word='sun'), 6), once(lambda: z.add('3js', 'crowd', 6, word='person', n=10, rect=sand), 6),
                once(lambda: z.add('3js', 'shells', 4, word='shell', n=40), 4), once(lambda: z.add('3js', 'drifter', 4, word='boat', path=[[-200, 0, 222], [0, 0, 232], [200, 0, 222], [0, 0, 214]], model='boat'), 4)],
        'bl': [bl_scatter(z, [('umbrella', 'umbrella'), ('deckchair', 'deckchair'), ('prop.palm', 'palm'), ('deckchair', 'deckchair')], cap=40, r=3, rect=sand)],
        'py': common_py(z) + [once(lambda: z.add('py', 'boxes', 3, word='kiosk', boxes=[[0, 0, z0 + 10, 6, 3, 4, 'accent'], [0, 3, z0 + 10, 7, .3, 5, 'roof']]), 3),
                              once(lambda: z.add('py', 'boxes', 3, word='stairs', walk=True, boxes=[[x, 0, z0 + 1, 4, .3, 2, 'path'] for x in (-150, 60, 210)]), 3)],
        'mc': [mc_canvas(z, ['matisse'], cap=1)],
    }


def build_collina(z):
    """Python terraces form the hill; Three.js adds the terrain skirt, the landmark and the view."""
    x0, z0, x1, z1 = z.rect; hx, hz = (x0 + x1) / 2 + 10, z0 + 55
    def terraces():
        boxes = []
        for k in range(6):   # stacked plateaus, each 1.6 m higher and smaller: a stepped hill
            w, d = 150 - k * 22, 100 - k * 15
            boxes.append([hx, k * 1.6, hz, w, 1.6, d])
        z.add('py', 'terraces', 8, word='hill', list=boxes, color='ground')
        stairs = []
        for k in range(6):   # a straight stair up the south face, one flight per terrace
            d = 100 - k * 15
            stairs.append({'x': hx, 'z': hz + d / 2 + 4.2, 'dir': 'n', 'rise': 1.6, 'steps': 4, 'run': 1.05, 'width': 5, 'y0': k * 1.6})
        z.add('py', 'stairs', 4, word='stairs', list=stairs)
        z.reserve(hx, hz, 80)
    def belvedere():
        z.add('py', 'boxes', 3, word='view', boxes=[[hx - 18, 9.6, hz + 6, .3, 1.1, 14, 'trim'], [hx + 18, 9.6, hz + 6, .3, 1.1, 14, 'trim']], solid=True)
    return {
        'py': [once(terraces, 12), once(belvedere, 3)] + common_py(z),
        '3js': [once(lambda: z.add('3js', 'landmark', 14, word='tower', x=hx, z=hz - 12, y=9.6), 14), once(lambda: z.add('3js', 'grass', 6, word='grass', x=hx, z=hz, n=1400), 6),
                once(lambda: z.add('3js', 'flock', 5, word='pigeon', x=hx - 30, z=hz + 50), 5), once(lambda: z.add('3js', 'clouds', 6, n=14), 6), once(lambda: z.add('3js', 'wind', 4), 4)],
        'bl': [repeat(lambda k: z.add('bl', 'bl', 1, word='telescope', m='telescope', x=hx - 10 + k * 20, z=hz + 10, y=9.6, ry=3.14), 1, 2),
               repeat(lambda k: z.add('bl', 'bl', 1, word='bench', m='urb.bench', x=hx - 30 + k * 12, z=hz + 30, y=4.8, ry=0), 1, 6),
               bl_scatter(z, [('prop.pine', 'pine'), ('prop.rock2', 'rock')], cap=20, r=3, rect=[x0, z0, x1, z1])],
        'mc': [mc_flourish(z)],
    }


def build_fiume(z):
    zc = (RIVER['z0'] + RIVER['z1']) / 2
    def bridges():
        for b in RIVER['bridges']:
            z.add('py', 'bridge', 3, word='bridge', x=b, z0=RIVER['z0'] - 3, z1=RIVER['z1'] + 3, w=10)
        return None
    return {
        '3js': [once(lambda: z.add('3js', 'river', 16, word='river', z0=RIVER['z0'], z1=RIVER['z1'], bridges=RIVER['bridges']), 16),
                repeat(lambda k: z.add('3js', 'drifter', 4, word='boat', model='boat', path=[[-300 + k * 150, 0, zc - 4], [-160 + k * 150, 0, zc - 4], [-160 + k * 150, 0, zc + 4], [-300 + k * 150, 0, zc + 4]], speed=2.2), 4, 3),
                once(lambda: z.add('3js', 'ducks', 4, n=12), 4)],
        'bl': [repeat(lambda k: z.add('bl', 'bl', 1, word='lamp', m='prop.lamp', x=-300 + k * 30, z=RIVER['z0'] - 2.5, ry=0), 1, 21),
               repeat(lambda k: z.add('bl', 'bl', 1, word='bench', m='urb.bench', x=-285 + k * 60, z=RIVER['z0'] - 4.5, ry=3.14), 1, 10)],
        'py': [once(bridges, 12)] + common_py(z),
        'mc': [mc_flourish(z)],
    }


def build_piazza(z):
    x0, z0, x1, z1 = z.rect
    def facades():
        """Mondrian blocks: the square's buildings as Python boxes, black grid lines and primary panels."""
        B = []
        for side, zz in (('n', z0 - 6), ):
            for k in range(6):
                x = x0 + 10 + k * 20; h = 10 + (k * 7) % 9
                B += [[x, 0, zz, 18, h, 10, 'wall'], [x, 0, zz + 5.1, .5, h, .2, 'trim'], [x - 9, 0, zz + 5.1, .5, h, .2, 'trim'],
                      [x, h * .55, zz + 5.1, 18, .5, .2, 'trim'], [x - 4, h * .7, zz + 5.15, 6, h * .25, .1, ['accent', 'accent2', 'wall'][k % 3]]]
        z.add('py', 'boxes', 10, word='window', boxes=B)
    def paving(): z.add('py', 'boxes', 3, word='square', walk=True, boxes=[[z.cx, 0, z.cz, x1 - x0, .03, z1 - z0, 'path']])
    def fountain(): z.reserve(z.cx, z.cz, 7); z.add('py', 'pond', 3, word='fountain', x=z.cx, z=z.cz, r=5, spout=True)
    def clock(): z.add('py', 'clocktower', 4, word='clock', x=x1 - 8, z=z0 + 6)
    def notice(): p = z.spot(2); p and z.add('py', 'sign', 2, word='noticeboard', x=p[0], z=p[1], kind='festival')
    urban = [('urb.bench', 'bench'), ('prop.lamp', 'lamp'), ('urb.bikes', 'bike'), ('urb.news', 'kiosk'), ('urb.bin', 'bin'), ('urb.planter', 'planter'), ('urb.hydrant', 'hydrant'), ('urb.bollard', 'sign')]
    return {
        'py': [once(facades, 10), once(paving, 3), once(fountain, 3), once(clock, 4), repeat(lambda k: notice(), 2, 2)] + common_py(z),
        'bl': [bl_scatter(z, urban, cap=40, r=2)],
        '3js': [once(lambda: z.add('3js', 'crowd', 8, word='person', n=18), 8), once(lambda: z.add('3js', 'flock', 6, word='pigeon', x=z.cx + 10, z=z.cz + 10), 6), once(lambda: z.add('3js', 'traffic', 8, word='car'), 8)],
        'mc': [mc_canvas(z, ['mondrian', 'kandinsky'], cap=2, wall=lambda k: (x0 + 30 + k * 40, 5, z0 - .7, 0)), mc_flourish(z)],
    }


def build_stazione(z):
    x0, z0, x1, z1 = z.rect; tz = [80, 100, 120]
    def platforms():
        B = []
        for k, t in enumerate(tz):
            B.append([(x0 + x1) / 2 + 20, 0, t - 6, 200, 1.0, 5, 'path'])
        z.add('py', 'platforms', 6, word='platform', boxes=B, tracks=tz, x0=x0 + 10, x1=x1 - 5)
        for t in tz: z.reserve((x0 + x1) / 2 + 20, t, 4)
        for t in tz:
            for x in range(int(x0 + 10), int(x1 - 5), 12): z.reserve(x, t, 2.5)
    def hall(): z.add('py', 'boxes', 6, word='door', boxes=building(z, [x0 + 4, z0 + 4, x0 + 50, z0 + 24], h=8, door='n', door_w=6)); z.reserve(x0 + 27, z0 + 14, 14)
    def timetable(): z.add('py', 'sign', 3, word='timetable', x=x0 + 27, z=z0 + 22, kind='timetable')
    def clock(): z.add('py', 'meltclock', 3, word='clock', x=x0 + 60, z=z0 + 10)
    return {
        'bl': [repeat(lambda k: z.add('bl', 'bl', 1, word='bus_stop', m='urb.shelter', x=x0 + 70 + k * 40, z=tz[k % 3] - 6, y=1, ry=0) , 1, 6),
               repeat(lambda k: z.add('bl', 'bl', 1, word='ticket_machine', m='ticket', x=x0 + 20 + k * 6, z=z0 + 8, ry=0), 1, 3),
               repeat(lambda k: z.add('bl', 'bl', 1, word='sign', m='urb.sign', x=x0 + 60 + k * 30, z=tz[k % 3] - 4, y=1, ry=0), 1, 8),
               repeat(lambda k: z.add('bl', 'bl', 1, word='bench', m='urb.bench', x=x0 + 75 + k * 25, z=tz[k % 3] - 7.5, y=1, ry=0), 1, 9),
               repeat(lambda k: z.add('bl', 'bl', 1, word='container', m='prop.container', x=x1 - 15, z=z0 + 6 + k * 7, ry=1.57), 1, 2),
               bl_scatter(z, [('prop.lamp', 'lamp'), ('urb.bin', 'bin'), ('urb.bikes', 'bike')], cap=12, r=2, rect=[x0, z0, x0 + 60, z0 + 40])],
        '3js': [once(lambda: z.add('3js', 'trains', 14, word='train', tracks=tz, x0=x0, x1=x1), 14), once(lambda: z.add('3js', 'crowd', 8, word='person', n=14, rect=[x0, z0, x1, z0 + 40]), 8), once(lambda: z.add('3js', 'traffic', 6, word='car'), 6)],
        'py': [once(platforms, 6), once(hall, 6), once(timetable, 3), once(clock, 3)] + common_py(z),
        'mc': [mc_flourish(z)],
    }


def interior(z, door='s', h=5.5):
    x0, z0, x1, z1 = z.rect
    return lambda: z.add('py', 'boxes', 6, word='door', boxes=building(z, [x0 + 2, z0 + 2, x1 - 2, z1 - 2], h=h, door=door, door_w=4.5), interior=[x0 + 2, z0 + 2, x1 - 2, z1 - 2])


def build_ristorante(z):
    x0, z0, x1, z1 = z.rect; IN = [x0 + 4, z0 + 14, x1 - 4, z1 - 6]
    def kitchen():
        B = [[(x0 + x1) / 2, 0, z0 + 9, x1 - x0 - 8, 1.0, 1.2, 'dark'], [(x0 + x1) / 2, 1.0, z0 + 9, x1 - x0 - 8, .08, 1.4, 'accent']]
        B += [[x0 + 8 + k * 5, 0, z0 + 4.2, 3, 2.2, 1.2, 'trim'] for k in range(4)]
        z.add('py', 'boxes', 4, word='counter', boxes=B)
    def oven(): z.add('py', 'oven', 3, word='oven', x=x1 - 8, z=z0 + 4.5)
    def bar(): z.add('py', 'boxes', 4, word='counter', boxes=[[x1 - 6, 0, (z0 + z1) / 2 + 6, 1.2, 1.1, 18, 'dark'], [x1 - 3.2, 0, (z0 + z1) / 2 + 6, .4, 2.6, 18, 'trim']])
    def bottles(): z.add('py', 'bottlewall', 4, word='bottle', x=x1 - 3.0, z=(z0 + z1) / 2 + 6, n=60)
    def menu(): z.add('py', 'sign', 3, word='menu', x=(x0 + x1) / 2 - 10, z=z1 - 3, kind='menu')
    def board(): z.add('py', 'sign', 3, word='price', x=(x0 + x1) / 2 + 10, z=z1 - 3, kind='specials')
    def cards(k):
        if k >= sum(u.get('m') == 'table' for u in z.units): return False
        tx, tz = tables[k]; z.add('py', 'placecard', 1, word='bill', x=tx, z=tz)
    dishes_list = ['risotto', 'croissant', 'pretzel', 'paella', 'laeckerli', 'sachertorte', 'pasta', 'soup', 'salad', 'icecream']
    def recipe(k):   # a recipe card on the wall: the dish, its ingredients, the steps, in the target language
        if k >= len(dishes_list): return False
        z.add('py', 'sign', 2, word=dishes_list[k], x=r2(x0 + 8 + k * 5), z=z0 + 2.6, y=2.6, kind='recipe', dish=dishes_list[k], small=True)
    def staff(k): z.add('py', 'npc', 3, word=['waiter', 'cook'][k], x=x1 - 8 if k == 0 else x0 + 12, z=(z0 + z1) / 2 + 2 if k == 0 else z0 + 6, role=['waiter', 'cook'][k])
    tables = [(IN[0] + 4 + i * 6.5, IN[1] + 4 + j * 6) for i in range(6) for j in range(5) if IN[0] + 4 + i * 6.5 < x1 - 12]
    def table(k):
        if k >= len(tables): return False
        tx, tz = tables[k]; z.reserve(tx, tz, 2)
        z.add('bl', 'bl', 1, word='table', m='table', x=tx, z=tz, ry=0)
    def chairs(k):
        if k >= len(tables) * 2: return False
        tx, tz = tables[k // 2]; s = 1 if k % 2 else -1
        z.add('bl', 'bl', 1, word='chair', m='chair', x=tx, z=r2(tz + s * .75), ry=0 if s < 0 else 3.14)
    def dishes(k):
        if k >= len(tables): return False
        tx, tz = tables[k]; z.add('bl', 'bl', 1, word=['plate', 'cup', 'bowl'][k % 3], m='dishes', x=tx, z=tz, y=.79, ry=0, s=1)
    return {
        'py': [once(interior(z), 6), once(kitchen, 4), once(oven, 3), once(bar, 4), once(bottles, 4), once(menu, 3), once(board, 3), repeat(staff, 3, 2), repeat(cards, 1, 30), repeat(recipe, 2, 10)] + common_py(z),
        'bl': [repeat(table, 1, 30), repeat(chairs, 1, 60), repeat(dishes, 1, 30), repeat(lambda k: z.add('bl', 'bl', 1, word='bread', m='bread', x=x0 + 10 + k * 4, z=z0 + 9, y=1.08, ry=.3), 1, 3)],
        '3js': [once(lambda: z.add('3js', 'lights', 4, word='lampshade', n=6, rect=IN, warm=True), 4), once(lambda: z.add('3js', 'steam', 3, x=x1 - 8, z=z0 + 4.5), 3), once(lambda: z.add('3js', 'mirror', 4, x=(x0 + x1) / 2, z=z0 + 2.4), 4)],
        'mc': [mc_canvas(z, ['monet'], cap=1, wall=lambda k: (x0 + 2.25, 2.8, (z0 + z1) / 2, 1.57)), mc_flourish(z)],
    }


def build_mercato(z):
    x0, z0, x1, z1 = z.rect
    rows = [(x0 + 14 + i * 16, z0 + 14 + j * 18) for j in range(4) for i in range(7) if x0 + 14 + i * 16 < x1 - 8]
    def stall(k):
        if k >= len(rows): return False
        x, zz = rows[k]; z.reserve(x, zz, 3.5); z.add('bl', 'bl', 1, word='stall', m='stall', x=x, z=zz, ry=0)
    def produce(k):   # the crates' fruit gets its own words via Python labels on each crate
        if k >= sum(u.get('m') == 'stall' for u in z.units) * 3: return False
        x, zz = rows[k // 3]; z.add('py', 'produce', 1, word=['apple', 'orange', 'lemon'][k % 3], x=r2(x - .75 + (k % 3) * .75), z=r2(zz - .1), y=1.15)
    def price(k):
        if k >= sum(u.get('m') == 'stall' for u in z.units): return False
        x, zz = rows[k]; z.add('py', 'sign', 1, word='price', x=x, z=r2(zz - .7), y=1.25, kind='price', small=True)
    def awning_paving(): z.add('py', 'boxes', 3, word='square', walk=True, boxes=[[z.cx, 0, z.cz, x1 - x0, .03, z1 - z0, 'path']])
    return {
        'bl': [repeat(stall, 1, 28), repeat(lambda k: z.add('bl', 'bl', 1, word='crate', m='prop.crate', x=r2(rows[k % len(rows)][0] + 1.8), z=r2(rows[k % len(rows)][1] + 1.2), ry=.2 * k), 1, 14),
               repeat(lambda k: z.add('bl', 'bl', 1, word='bread', m='bread', x=r2(rows[k][0] - .4), z=r2(rows[k][1] - .3), y=1.0, ry=0), 1, 4),
               repeat(lambda k: z.add('bl', 'bl', 1, word='bottle', m='bottle', x=r2(rows[5 + k][0] - .9 + k * .25), z=r2(rows[5 + k][1] + .2), y=.93, ry=0), 1, 5)],
        'py': [once(awning_paving, 3), repeat(produce, 1, 84), repeat(price, 1, 28)] + common_py(z),
        '3js': [once(lambda: z.add('3js', 'crowd', 8, word='person', n=16), 8), once(lambda: z.add('3js', 'flock', 4, word='pigeon', x=x1 - 10, z=z1 - 8), 4)],
        'mc': [mc_canvas(z, ['vangogh', 'matisse'], cap=2), mc_flourish(z)],
    }


def build_supermercato(z):
    x0, z0, x1, z1 = z.rect
    aisles = [x0 + 12 + k * 8 for k in range(int((x1 - x0 - 20) // 8))]
    def planogram(k):
        """Python decides what goes on which shelf: an aisle per category, each labelled."""
        if k >= len(aisles): return False
        cat = ['food', 'dish', 'food', 'home', 'school', 'food', 'dish', 'shop', 'food', 'home', 'play'][k % 11]
        z.add('py', 'aisle', 3, word='shelf', x=aisles[k], z0=z0 + 16, z1=z1 - 16, cat=cat)
    def tills(k): z.add('py', 'boxes', 2, word='till', boxes=[[x0 + 14 + k * 9, 0, z1 - 10, 2.5, 1.0, 5, 'dark'], [x0 + 14 + k * 9, 1.0, z1 - 12, .6, .4, .4, 'accent']])
    def trolleys(k): z.add('py', 'trolley', 1, word='trolley', x=r2(x1 - 10 - (k % 3) * 1.2), z=r2(z1 - 8 - (k // 3) * 1.6))
    def signs(k):
        if k >= len(aisles): return False
        z.add('py', 'sign', 1, word='sign', x=aisles[k], z=z0 + 13, y=3.6, kind='aisle', aisle=k, small=True)
    return {
        'py': [once(interior(z, door='s', h=6), 6), repeat(planogram, 3, 12), repeat(tills, 2, 4), repeat(trolleys, 1, 9), repeat(signs, 1, 12), once(lambda: z.add('py', 'sign', 3, word='price', x=z.cx, z=z1 - 4, kind='offers'), 3)] + common_py(z),
        'bl': [repeat(lambda k: (k < len(aisles) * 3) and z.add('bl', 'bl', 1, word='shelf', m='shelf', x=aisles[k // 3], z=r2(z0 + 22 + (k % 3) * 2.2 * 1 + (k % 3) * 8), ry=1.57) or (k < len(aisles) * 3) or False, 1, 40),
               repeat(lambda k: z.add('bl', 'bl', 1, word='crate', m='prop.crate', x=r2(x1 - 6), z=r2(z0 + 10 + k * 3), ry=0), 1, 4)],
        '3js': [once(lambda: z.add('3js', 'lights', 4, word='lampshade', n=8, rect=[x0 + 4, z0 + 4, x1 - 4, z1 - 4], warm=False), 4), once(lambda: z.add('3js', 'crowd', 4, word='person', n=6, rect=[x0 + 6, z0 + 14, x1 - 6, z1 - 14]), 4)],
        'mc': [mc_canvas(z, ['mondrian'], cap=1, wall=lambda k: (z.cx, 4.2, z0 + 2.25, 0))],
    }


def build_museo_arte(z):
    """Mostly Motion Canvas: every painter animated on the gallery walls, Three.js light, Blender easels."""
    x0, z0, x1, z1 = z.rect; ix0, iz0, ix1, iz1 = x0 + 2, z0 + 2, x1 - 2, z1 - 2
    sheets = ['kandinsky', 'mondrian', 'vangogh', 'monet', 'miro', 'matisse']
    walls = []
    for k in range(6): walls.append((r2(ix0 + 8 + k * 13), 2.8, iz0 + .3, 0))
    for k in range(4): walls.append((ix0 + .3, 2.8, r2(iz0 + 10 + k * 14), 1.57))
    for k in range(4): walls.append((ix1 - .3, 2.8, r2(iz0 + 10 + k * 14), -1.57))
    for k in range(2): walls.append((r2(z.cx - 12 + k * 24), 2.8, z.cz + .25, 0))
    def partition(): z.add('py', 'boxes', 2, word='frame', boxes=[[z.cx, 0, z.cz, 40, 5, .3, 'wall']]); z.reserve(z.cx, z.cz, 20)
    def labels(k): z.add('py', 'sign', 1, word='frame', x=walls[k][0], z=walls[k][2], y=1.2, ry=walls[k][3], kind='artlabel', painter=sheets[k % 6], small=True)
    return {
        'mc': [mc_canvas(z, sheets, cap=16, wall=lambda k: walls[k]), mc_flourish(z)],
        '3js': [once(lambda: z.add('3js', 'lights', 8, word='lampshade', n=12, rect=[ix0, iz0, ix1, iz1], warm=True, spots=True), 8), once(lambda: z.add('3js', 'crowd', 5, word='person', n=7, rect=[ix0 + 3, iz0 + 3, ix1 - 3, iz1 - 3]), 5), once(lambda: z.add('3js', 'statue', 6, word='statue', x=z.cx, z=z.cz + 16), 6)],
        'bl': [repeat(lambda k: z.add('bl', 'bl', 1, word='easel', m='easel', x=r2(ix0 + 10 + k * 9), z=iz1 - 8, ry=3.14), 1, 7), repeat(lambda k: z.add('bl', 'bl', 1, word='bench', m='urb.bench', x=r2(z.cx - 15 + k * 15), z=z.cz - 9, ry=0), 1, 3)],
        'py': [once(interior(z, door='s', h=6.5), 6), once(partition, 2), repeat(labels, 1, 16)] + common_py(z),
    }


def build_museo_scienza(z):
    x0, z0, x1, z1 = z.rect
    return {
        '3js': [once(lambda: z.add('3js', 'orbits', 18, word='planet', x=z.cx, z=z.cz - 4, n=8), 18), once(lambda: z.add('3js', 'globe', 8, word='globe', x=z.cx, z=z.cz + 14), 8),
                once(lambda: z.add('3js', 'lights', 6, word='lampshade', n=8, rect=[x0 + 4, z0 + 4, x1 - 4, z1 - 4], warm=False, spots=True), 6), once(lambda: z.add('3js', 'pendulum', 6, x=x0 + 12, z=z1 - 14), 6),
                once(lambda: z.add('3js', 'crowd', 4, word='person', n=5, rect=[x0 + 6, z0 + 6, x1 - 6, z1 - 10]), 4)],
        'mc': [mc_canvas(z, ['miro', 'kandinsky'], cap=3, wall=lambda k: (r2(x0 + 14 + k * 22), 3.0, z0 + 2.75, 0)), mc_flourish(z)],
        'py': [once(interior(z, door='s', h=8), 6), repeat(lambda k: z.add('py', 'boxes', 2, word=['screen', 'computer', 'book'][k], boxes=[[x1 - 8, 0, z0 + 14 + k * 10, 2, 1, 3, 'dark'], [x1 - 8, 1, z0 + 14 + k * 10, .2, 1.2, 2.4, 'accent2']]), 2, 3)] + common_py(z),
        'bl': [repeat(lambda k: z.add('bl', 'bl', 1, word='telescope', m='telescope', x=r2(x0 + 10 + k * 6), z=z0 + 12, ry=0), 1, 3), repeat(lambda k: z.add('bl', 'bl', 1, word='bench', m='urb.bench', x=r2(z.cx - 8 + k * 8), z=z.cz + 4, ry=0), 1, 3)],
    }


def build_scuola(z):
    x0, z0, x1, z1 = z.rect; IN = [x0 + 6, z0 + 14, x1 - 6, z1 - 8]
    desks = [(IN[0] + 4 + i * 5, IN[1] + 6 + j * 5) for i in range(int((IN[2] - IN[0] - 6) // 5)) for j in range(int((IN[3] - IN[1] - 8) // 5))]
    def desk(k):
        if k >= len(desks): return False
        x, zz = desks[k]; z.reserve(x, zz, 1.5); z.add('py', 'boxes', 1, word='desk', boxes=[[x, 0, zz, 1.4, .75, .7, 'trim'], [x, .75, zz, 1.5, .05, .8, 'floor']])
    return {
        'py': [once(interior(z, door='s'), 6), once(lambda: z.add('py', 'boxes', 3, word='blackboard', boxes=[[z.cx, 1, z0 + 2.6, 10, 2.5, .15, 'dark']]), 3),
               once(lambda: z.add('py', 'sign', 3, word='timetable', x=x0 + 8, z=z0 + 3, kind='schooltimetable'), 3), repeat(desk, 1, 40),
               repeat(lambda k: z.add('py', 'item', 1, word=['book', 'notebook', 'backpack'][k % 3], x=desks[k][0], z=desks[k][1], y=.8), 1, 12)] + common_py(z),
        '3js': [once(lambda: z.add('3js', 'lights', 6, word='lampshade', n=6, rect=IN, warm=False), 6), once(lambda: z.add('3js', 'globe', 6, word='globe', x=x1 - 6, z=z0 + 6, small=True), 6), once(lambda: z.add('3js', 'crowd', 4, word='person', n=5, rect=IN), 4)],
        'bl': [repeat(lambda k: (k < len(desks)) and z.add('bl', 'bl', 1, word='chair', m='chair', x=desks[k][0], z=r2(desks[k][1] + .8), ry=3.14) and True, 1, 40)],
        'mc': [mc_canvas(z, ['kandinsky'], cap=1, wall=lambda k: (x1 - 2.25, 2.8, z.cz, -1.57)), mc_flourish(z)],
    }


def build_casa(z):
    x0, z0, x1, z1 = z.rect
    rooms = {'kitchen': [x0 + 4, z0 + 4, z.cx, z.cz], 'living': [z.cx, z0 + 4, x1 - 4, z.cz], 'bedroom': [x0 + 4, z.cz, z.cx, z1 - 4]}
    def walls(): z.add('py', 'boxes', 4, word='wall', boxes=[[z.cx, 0, z.cz, x1 - x0 - 8, 3, .2, 'trim'], [z.cx, 0, z0 + 12, .2, 3, 14, 'trim']])
    furniture = [('sofa', rooms['living'], [[0, 0, 0, 3.2, .8, 1.2, 'accent'], [0, .8, -.5, 3.2, .7, .25, 'accent']]),
                 ('bed', rooms['bedroom'], [[0, 0, 0, 2, .5, 2.6, 'wall'], [0, .5, 0, 2, .2, 2.6, 'accent2'], [0, 0, -1.25, 2, 1.1, .15, 'trim']]),
                 ('wardrobe', rooms['bedroom'], [[0, 0, 0, 2, 2.4, .7, 'trim']]), ('fridge', rooms['kitchen'], [[0, 0, 0, .9, 2, .8, 'wall']]),
                 ('carpet', rooms['living'], [[0, 0, 0, 4, .03, 3, 'accent2']]), ('window', rooms['living'], [[0, 1, 0, 2, 1.4, .1, 'accent2']])]
    def piece(k):
        if k >= len(furniture): return False
        word, r, B = furniture[k]; p = z.spot(2.2, rect=r)
        if not p: return False
        z.add('py', 'boxes', 2, word=word, boxes=[[b[0] + p[0], b[1], b[2] + p[1], *b[3:]] for b in B])
    return {
        'py': [once(interior(z, door='s', h=4), 6), once(walls, 4), repeat(piece, 2, 6)] + common_py(z),
        'bl': [repeat(lambda k: z.add('bl', 'bl', 1, word=['table', 'chair', 'chair', 'dishes', 'bottle', 'bread'][k], m=['table', 'chair', 'chair', 'dishes', 'bottle', 'bread'][k],
                                       x=r2(rooms['kitchen'][0] + 8 + (k % 3) * .8 * (k > 0)), z=r2(rooms['kitchen'][1] + 8 + (.75 if k == 1 else -.75 if k == 2 else 0)), y=.79 if k > 2 else 0, ry=3.14 if k == 1 else 0), 1, 6),
               bl_scatter(z, [('urb.planter', 'planter'), ('prop.lamp', 'lamp')], cap=10, r=1.6, rect=[x0, z1 - 4, x1, z1 + 6])],
        '3js': [once(lambda: z.add('3js', 'lights', 4, word='lampshade', n=4, rect=[x0 + 4, z0 + 4, x1 - 4, z1 - 4], warm=True), 4), once(lambda: z.add('3js', 'tv', 4, word='screen', x=x1 - 6, z=z0 + 6), 4)],
        'mc': [mc_canvas(z, ['matisse'], cap=1, wall=lambda k: (x1 - 2.25, 2.0, z0 + 14, -1.57))],
    }


def build_servizi(z):
    x0, z0, x1, z1 = z.rect; mid = (x0 + x1) / 2
    def townhall(): z.add('py', 'boxes', 8, word='town_hall', boxes=building(z, [x0 + 2, z0 + 2, mid - 2, z1 - 2], h=9, door='w', door_w=5), interior=[x0 + 2, z0 + 2, mid - 2, z1 - 2])
    def pharmacy():
        d0 = z.door; B = building(z, [mid + 4, z0 + 20, x1 - 4, z1 - 20], h=5, door='w', door_w=4); z.pharm_door = z.door; z.door = d0
        B.append([mid + 3.8, 4.2, (z0 + z1) / 2, .2, 1.2, 1.2, 'accent2'])
        z.add('py', 'boxes', 6, word='pharmacy', boxes=B, interior=[mid + 4, z0 + 20, x1 - 4, z1 - 20])
    def counters(k): z.add('py', 'boxes', 2, word='desk_counter', boxes=[[x0 + 12 + k * 12, 0, z1 - 14, 8, 1.1, 1.2, 'dark'], [x0 + 12 + k * 12, 1.1, z1 - 14, 8, 1.2, .1, 'accent2']])
    def forms(k): z.add('py', 'sign', 2, word=['form', 'noticeboard', 'medicine'][k], x=[x0 + 8, x0 + 30, mid + 12][k], z=[z0 + 3, z0 + 3, z0 + 22][k], kind=['form', 'services', 'pharmacy'][k])
    return {
        'py': [once(townhall, 8), once(pharmacy, 6), repeat(counters, 2, 4), repeat(forms, 2, 3), repeat(lambda k: z.add('py', 'boxes', 1, word='shelf', boxes=[[x1 - 6, 0, z0 + 24 + k * 6, .5, 2.2, 4, 'trim']]), 1, 6)] + common_py(z),
        'bl': [bl_scatter(z, [('urb.bench', 'bench'), ('prop.lamp', 'lamp'), ('urb.planter', 'planter'), ('urb.bin', 'bin')], cap=16, r=1.8, rect=[mid - 4, z0, mid + 4, z1])],
        '3js': [once(lambda: z.add('3js', 'crowd', 6, word='person', n=8, rect=[x0 + 4, z0 + 4, mid - 4, z1 - 4]), 6), once(lambda: z.add('3js', 'lights', 4, word='lampshade', n=6, rect=[x0 + 4, z0 + 4, mid - 4, z1 - 4], warm=False), 4)],
        'mc': [mc_canvas(z, ['kandinsky'], cap=1, wall=lambda k: (x0 + 2.25, 3.0, (z0 + z1) / 2 - 10, 1.57)), mc_flourish(z)],
    }


BUILD = {k[0]: globals()['build_' + k[0]] for k in ZONES}
BUDGET = {'bosco': 150, 'parco': 80, 'spiaggia': 90, 'collina': 70, 'fiume': 70, 'piazza': 90, 'stazione': 100, 'servizi': 60,
          'scuola': 80, 'casa': 50, 'ristorante': 110, 'mercato': 130, 'supermercato': 90, 'museo_arte': 80, 'museo_scienza': 70}


def allocate(z, cat, budget):
    """Fill each tool's quota (target share x budget) from its catalogue, round robin, never overshooting by more than half a unit."""
    quota = {t: budget * z.mix.get(t, 0) / 100 for t in TOOLS}; got = {t: 0 for t in TOOLS}
    for t in ('bl', '3js', 'mc', 'py'):   # Python last: its signs, cards and labels describe what the others placed
        gens = list(cat.get(t, []))
        while gens and got[t] < quota[t]:
            for g in list(gens):
                if got[t] >= quota[t]: break
                before = len(z.units); w = g()
                if not w or len(z.units) == before: gens.remove(g); continue
                if got[t] + w - quota[t] > max(.5, w / 2) and got[t] > 0:   # this unit would overshoot: take it back
                    z.units.pop(); gens.remove(g); continue
                got[t] += w
    total = sum(got.values()) or 1
    return {t: round(100 * got[t] / total, 1) for t in TOOLS}, total


def compose(seed=20261207):
    zones = []
    for zid, group, rect, painter, mix, themes, indoor in ZONES:
        z = Zone(zid, group, rect, painter, mix, themes, indoor, random.Random(f'{seed}-{zid}'))
        measured, total = allocate(z, BUILD[zid](z), BUDGET[zid])
        words = sorted({u['word'] for u in z.units if 'word' in u})
        zones.append({'id': zid, 'group': group, 'rect': rect, 'center': [r2(z.cx), r2(z.cz)], 'door': z.door, 'indoor': indoor,
                      'name': dict(zip(LANGS, NAMES[zid])), 'painter': painter, 'themes': themes,
                      'target': mix, 'measured': measured, 'weight': total, 'words': words, 'units': z.units})
        print(f"{zid:14s} {painter:10s} target {fmt(mix)}  measured {fmt(measured)}  ({len(z.units)} units, weight {total}, {len(words)} words)")
    used = {w for zn in zones for w in zn['words']} | {'risotto', 'croissant', 'pretzel', 'paella', 'laeckerli', 'sachertorte', 'pasta', 'soup', 'salad', 'coffee', 'juice', 'icecream', 'cheese', 'tomato', 'fish', 'water', 'coin', 'ticket', 'map', 'guitar', 'wave', 'museum', 'orbit', 'street', 'bridge', 'river', 'sea', 'sun'}
    world = {'version': 1, 'seed': seed, 'bounds': BOUNDS, 'river': RIVER, 'seaZ': SEA_Z, 'tools': {'py': 'Python', '3js': 'Three.js', 'bl': 'Blender', 'mc': 'Motion Canvas'},
             'painters': PAINTERS, 'cities': CITIES, 'lexicon': {k: entry(k) for k in sorted(used) if k in LEX}, 'zones': zones,
             'roads': [[-320, 38, 320, 46], [-320, 0, 320, 8], [-70, -240, -62, 0], [108, -240, 116, 0], [30, 46, 38, 165], [-170, 46, -162, 165], [162, -110, 170, 8]]}
    out = ROOT / 'data' / 'world.json'
    out.write_text(json.dumps(world, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print('wrote', out, out.stat().st_size, 'bytes;', len(world['lexicon']), 'words')


def fmt(m): return ' '.join(f"{t}:{m.get(t, 0):>4}" for t in TOOLS)


if __name__ == '__main__':
    compose()
