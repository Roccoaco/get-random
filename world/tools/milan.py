#!/usr/bin/env python3
"""Milan: turn the Painted Front Milan map (painted-front-milan.zip) into an explorable zone of the
Open World, laid out as a real geographical area.

    python tools/milan.py ingest path/to/painted-front-milan.zip   (or the unpacked folder)

Reads models/milan.json from the zip (the Blender landmark models: base64 float32 positions, int8
normals, uint8 ambient occlusion, uint16/uint32 indices, plus voxel colliders) and writes:

  assets/milan.bin    every mesh, positions quantised to int16 inside its own bounding box
  data/milan.json     the index: mesh offsets, ground-level colliders, and the geography

The geography is real. One unit is one metre; x points east, -z points north; the origin is the
Duomo (45.46420 N, 9.19190 E), and positions come from latitude and longitude through an
equirectangular projection, which is accurate to well under a metre across the 8 km of the zone.
The Painted Front arena had shrunk the landmarks to fit a 200 m battlefield; here each one is
scaled back to its real footprint and height (s, sy) and turned to its real bearing (ry), so
Milano Centrale is 2.6 km from the Duomo and San Siro 5 km to the west, as they are.
"""
import base64, json, math, os, struct, sys, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LAT0, LON0 = 45.46420, 9.19190
KX = 111320 * math.cos(math.radians(LAT0))          # metres per degree of longitude here
KZ = 111132                                         # metres per degree of latitude
def xz(lat, lon): return [round((lon - LON0) * KX, 1), round(-(lat - LAT0) * KZ, 1)]
def deg(b): return round(math.radians(b), 4)        # ry so that the model's local -z faces compass bearing b

# name: IT, sub: a short description in English (the noun carries the language), noun: key into NOUNS,
# at: lat, lon of the model origin; b: compass bearing of the model's local -z; s: footprint scale; sy: height scale
PLACES = [
  dict(id='duomo', name='Duomo di Milano', noun='cathedral', sub='The golden Madonnina stands on the tallest spire, 108 m up.', at=(45.46420, 9.19150), b=82, s=3.0, sy=2.7, r=120),
  dict(id='vitt', name='Monumento a Vittorio Emanuele II', noun='monument', sub='The equestrian statue in the middle of Piazza del Duomo.', at=(45.46410, 9.18985), b=82, s=1.7, sy=1.7, r=40, label=False),
  dict(id='galleria', name='Galleria Vittorio Emanuele II', noun='arcade', sub='Glass and iron arcade of 1877; spin on the bull for luck.', at=(45.46585, 9.19000), b=352, s=2.6, sy=2.2, r=80),
  dict(id='leo', name='Monumento a Leonardo', noun='monument', sub='Leonardo and four pupils, by Pietro Magni (1872).', at=(45.46685, 9.19010), b=0, s=0.8, sy=0.8, r=30, label=False),
  dict(id='scala', name='Teatro alla Scala', noun='theatre', sub='The opera house, opened in 1778.', at=(45.46720, 9.18960), b=315, s=2.2, sy=1.4, r=80),
  dict(id='brera', name='Pinacoteca di Brera', noun='museum', sub='Mantegna, Raphael, Hayez’s The Kiss.', at=(45.47190, 9.18800), b=0, s=2.8, sy=1.3, r=70),
  dict(id='castello', name='Castello Sforzesco', noun='castle', sub='The Sforza castle; Michelangelo’s Rondanini Pietà is inside.', at=(45.47050, 9.17950), b=315, s=4.2, sy=1.95, r=170),
  dict(id='arco', name='Arco della Pace', noun='arch', sub='The Arch of Peace at the end of Parco Sempione.', at=(45.47560, 9.17240), b=315, s=1.05, sy=1.05, r=60),
  dict(id='grazie', name='Santa Maria delle Grazie', noun='church', sub='Leonardo’s Last Supper is in the refectory.', at=(45.46600, 9.17100), b=90, s=2.2, sy=1.4, r=80),
  dict(id='maurizio', name='San Maurizio al Monastero Maggiore', noun='church', sub='Every wall is painted with frescoes.', at=(45.46550, 9.17860), b=0, s=2.4, sy=1.25, r=60),
  dict(id='ambrogio', name="Sant'Ambrogio", noun='church', sub='Basilica of Saint Ambrose, the patron saint of Milan.', at=(45.46230, 9.17530), b=90, s=1.9, sy=1.5, r=70),
  dict(id='lorenzo', name='Colonne di San Lorenzo', noun='column', sub='Sixteen Roman columns in front of the basilica.', at=(45.45800, 9.18170), b=270, s=2.2, sy=1.6, r=70),
  dict(id='lavandai', name='Vicolo dei Lavandai', noun='washhouse', sub='Where washerwomen scrubbed linen in the canal.', at=(45.45160, 9.17400), b=340, s=1.3, sy=1.3, r=40),
  dict(id='ringhiera0', name='Casa di ringhiera', noun='house', sub='Old courtyard houses with long iron balconies.', at=(45.45185, 9.17560), b=340, s=1.6, sy=1.3, r=30, label=False),
  dict(id='ringhiera1', name='Casa di ringhiera', noun='house', sub='Old courtyard houses with long iron balconies.', at=(45.45130, 9.17250), b=160, s=1.6, sy=1.3, r=30, label=False),
  dict(id='footbridge', name='Ponte dello Scodellino', noun='bridge', sub='An iron footbridge over the Naviglio Grande.', at=(45.45150, 9.17470), b=70, s=1.9, sy=1.2, r=30, label=False, solid=False),
  dict(id='gae', name='Piazza Gae Aulenti', noun='square', sub='The round piazza of Porta Nuova, with fountains.', at=(45.48370, 9.19020), b=0, s=2.8, sy=1.0, r=70, solid=False),
  dict(id='unicredit', name='UniCredit Tower', noun='skyscraper', sub='231 m with its spire: the tallest building in Italy.', at=(45.48440, 9.19010), b=0, s=1.6, sy=2.06, r=60),
  dict(id='bosco0', name='Bosco Verticale', noun='tower', sub='The Vertical Forest: about 900 trees on two towers.', at=(45.48580, 9.19010), b=0, s=2.4, sy=2.35, r=60),
  dict(id='bosco1', name='Bosco Verticale', noun='tower', sub='The Vertical Forest: about 900 trees on two towers.', at=(45.48530, 9.19110), b=0, s=2.3, sy=2.08, r=40, label=False),
  dict(id='sansiro', name='Stadio San Siro', noun='stadium', sub='Giuseppe Meazza stadium, with its spiral ramps.', at=(45.47810, 9.12400), b=20, s=2.0, sy=1.2, r=180),
  dict(id='centrale', name='Milano Centrale', noun='station', sub='The central station: trains back to the village leave from here.', at=(45.48480, 9.20300), b=40, s=3.0, sy=2.4, r=170),
  dict(id='train', name='Treno', noun='train', sub='', at=(45.48600, 9.20470), b=40, s=1.5, sy=1.5, r=0, label=False, copies=[(-12, 0), (12, 0)]),
]
# Places without a Painted Front model: drawn on the ground and named, so they can be found too.
SITES = [
  dict(id='sempione', name='Parco Sempione', noun='park', sub='The big park between the castle and the arch.', at=(45.47300, 9.17620), r=320),
  dict(id='darsena', name='Darsena', noun='canal', sub='The old harbour where the Navigli canals meet.', at=(45.45250, 9.17900), r=140),
  dict(id='naviglio', name='Naviglio Grande', noun='canal', sub='The canal to Lake Maggiore, lined with cafés.', at=(45.44960, 9.16800), r=200),
  dict(id='piazzaduomo', name='Piazza del Duomo', noun='square', sub='The heart of Milan; every distance is measured from here.', at=(45.46410, 9.19000), r=70),
  dict(id='repubblica', name='Piazza della Repubblica', noun='square', sub='Between the station and the Porta Nuova towers.', at=(45.48000, 9.20000), r=80),
  dict(id='portavenezia', name='Porta Venezia', noun='gate', sub='A city gate of 1828, on the old Spanish walls.', at=(45.47460, 9.20520), r=70),
  dict(id='portaticinese', name='Porta Ticinese', noun='gate', sub='The gate towards Pavia, by the Darsena.', at=(45.45370, 9.18010), r=50),
]
NOUNS = {
  'cathedral': {'en': 'the cathedral', 'it': 'il duomo', 'fr': 'la cathédrale', 'es': 'la catedral', 'de': 'der Dom', 'da': 'domkirken'},
  'monument': {'en': 'the monument', 'it': 'il monumento', 'fr': 'le monument', 'es': 'el monumento', 'de': 'das Denkmal', 'da': 'monumentet'},
  'arcade': {'en': 'the arcade', 'it': 'la galleria', 'fr': 'la galerie', 'es': 'la galería', 'de': 'die Passage', 'da': 'passagen'},
  'theatre': {'en': 'the theatre', 'it': 'il teatro', 'fr': 'le théâtre', 'es': 'el teatro', 'de': 'das Theater', 'da': 'teatret'},
  'museum': {'en': 'the museum', 'it': 'il museo', 'fr': 'le musée', 'es': 'el museo', 'de': 'das Museum', 'da': 'museet'},
  'castle': {'en': 'the castle', 'it': 'il castello', 'fr': 'le château', 'es': 'el castillo', 'de': 'die Burg', 'da': 'slottet'},
  'arch': {'en': 'the arch', 'it': "l'arco", 'fr': "l'arc", 'es': 'el arco', 'de': 'der Bogen', 'da': 'buen'},
  'church': {'en': 'the church', 'it': 'la chiesa', 'fr': "l'église", 'es': 'la iglesia', 'de': 'die Kirche', 'da': 'kirken'},
  'column': {'en': 'the columns', 'it': 'le colonne', 'fr': 'les colonnes', 'es': 'las columnas', 'de': 'die Säulen', 'da': 'søjlerne'},
  'washhouse': {'en': 'the washhouse', 'it': 'il lavatoio', 'fr': 'le lavoir', 'es': 'el lavadero', 'de': 'das Waschhaus', 'da': 'vaskehuset'},
  'house': {'en': 'the house', 'it': 'la casa', 'fr': 'la maison', 'es': 'la casa', 'de': 'das Haus', 'da': 'huset'},
  'bridge': {'en': 'the bridge', 'it': 'il ponte', 'fr': 'le pont', 'es': 'el puente', 'de': 'die Brücke', 'da': 'broen'},
  'square': {'en': 'the square', 'it': 'la piazza', 'fr': 'la place', 'es': 'la plaza', 'de': 'der Platz', 'da': 'pladsen'},
  'skyscraper': {'en': 'the skyscraper', 'it': 'il grattacielo', 'fr': 'le gratte-ciel', 'es': 'el rascacielos', 'de': 'das Hochhaus', 'da': 'højhuset'},
  'tower': {'en': 'the tower', 'it': 'la torre', 'fr': 'la tour', 'es': 'la torre', 'de': 'der Turm', 'da': 'tårnet'},
  'stadium': {'en': 'the stadium', 'it': 'lo stadio', 'fr': 'le stade', 'es': 'el estadio', 'de': 'das Stadion', 'da': 'stadionet'},
  'station': {'en': 'the station', 'it': 'la stazione', 'fr': 'la gare', 'es': 'la estación', 'de': 'der Bahnhof', 'da': 'stationen'},
  'train': {'en': 'the train', 'it': 'il treno', 'fr': 'le train', 'es': 'el tren', 'de': 'der Zug', 'da': 'toget'},
  'park': {'en': 'the park', 'it': 'il parco', 'fr': 'le parc', 'es': 'el parque', 'de': 'der Park', 'da': 'parken'},
  'canal': {'en': 'the canal', 'it': 'il canale', 'fr': 'le canal', 'es': 'el canal', 'de': 'der Kanal', 'da': 'kanalen'},
  'gate': {'en': 'the city gate', 'it': 'la porta', 'fr': 'la porte', 'es': 'la puerta', 'de': 'das Stadttor', 'da': 'byporten'},
  'street': {'en': 'the street', 'it': 'la via', 'fr': 'la rue', 'es': 'la calle', 'de': 'die Straße', 'da': 'gaden'},
  'metro': {'en': 'the underground', 'it': 'la metropolitana', 'fr': 'le métro', 'es': 'el metro', 'de': 'die U-Bahn', 'da': 'metroen'},
}
# Phrases for finding the way, said by the guide panel
PHRASES = {
  'where': {'en': 'Where is {p}?', 'it': "Dov'è {p}?", 'fr': 'Où est {p} ?', 'es': '¿Dónde está {p}?', 'de': 'Wo ist {p}?', 'da': 'Hvor er {p}?'},
  'n': {'en': 'north', 'it': 'nord', 'fr': 'nord', 'es': 'norte', 'de': 'Norden', 'da': 'nord'},
  'e': {'en': 'east', 'it': 'est', 'fr': 'est', 'es': 'este', 'de': 'Osten', 'da': 'øst'},
  's': {'en': 'south', 'it': 'sud', 'fr': 'sud', 'es': 'sur', 'de': 'Süden', 'da': 'syd'},
  'w': {'en': 'west', 'it': 'ovest', 'fr': 'ouest', 'es': 'oeste', 'de': 'Westen', 'da': 'vest'},
  'ahead': {'en': 'straight ahead', 'it': 'sempre dritto', 'fr': 'tout droit', 'es': 'todo recto', 'de': 'geradeaus', 'da': 'ligeud'},
  'left': {'en': 'on the left', 'it': 'a sinistra', 'fr': 'à gauche', 'es': 'a la izquierda', 'de': 'links', 'da': 'til venstre'},
  'right': {'en': 'on the right', 'it': 'a destra', 'fr': 'à droite', 'es': 'a la derecha', 'de': 'rechts', 'da': 'til højre'},
  'behind': {'en': 'behind you', 'it': 'dietro di te', 'fr': 'derrière toi', 'es': 'detrás de ti', 'de': 'hinter dir', 'da': 'bag dig'},
  'here': {'en': 'You are here.', 'it': 'Sei qui.', 'fr': 'Tu es ici.', 'es': 'Estás aquí.', 'de': 'Du bist hier.', 'da': 'Du er her.'},
  'arrive': {'en': 'Welcome to Milan!', 'it': 'Benvenuto a Milano!', 'fr': 'Bienvenue à Milan !', 'es': '¡Bienvenido a Milán!', 'de': 'Willkommen in Mailand!', 'da': 'Velkommen til Milano!'},
  'ticket': {'en': 'A ticket to Milan, please.', 'it': 'Un biglietto per Milano, per favore.', 'fr': 'Un billet pour Milan, s’il vous plaît.', 'es': 'Un billete para Milán, por favor.', 'de': 'Eine Fahrkarte nach Mailand, bitte.', 'da': 'En billet til Milano, tak.'},
}
# Streets, canals and parks as lat/lon polylines (approximate, drawn by hand from the city plan)
STREETS = [
  ('Cerchia dei Navigli', 18, [(45.4729, 9.1868), (45.4733, 9.1925), (45.4708, 9.1985), (45.4668, 9.2008), (45.4612, 9.2003), (45.4572, 9.1952), (45.4561, 9.1870), (45.4580, 9.1782), (45.4628, 9.1752), (45.4672, 9.1758), (45.4712, 9.1800), (45.4729, 9.1868)]),
  ('Bastioni', 26, [(45.4812, 9.1850), (45.4800, 9.1950), (45.4800, 9.2005), (45.4746, 9.2056), (45.4680, 9.2090), (45.4610, 9.2098), (45.4545, 9.2050), (45.4510, 9.1960), (45.4525, 9.1810), (45.4545, 9.1700), (45.4590, 9.1668), (45.4660, 9.1668), (45.4720, 9.1690), (45.4770, 9.1745), (45.4800, 9.1790), (45.4812, 9.1850)]),
  ('Via Dante', 22, [(45.4641, 9.1897), (45.4652, 9.1868), (45.4683, 9.1820), (45.4693, 9.1800)]),
  ('Corso Magenta', 16, [(45.4652, 9.1850), (45.4657, 9.1790), (45.4660, 9.1720), (45.4665, 9.1668)]),
  ('Corso Sempione', 30, [(45.4762, 9.1716), (45.4810, 9.1660), (45.4870, 9.1580)]),
  ('Via Torino', 16, [(45.4637, 9.1892), (45.4610, 9.1850), (45.4598, 9.1830), (45.4580, 9.1822), (45.4545, 9.1808), (45.4528, 9.1805)]),
  ('Via Manzoni', 18, [(45.4677, 9.1905), (45.4705, 9.1930), (45.4730, 9.1953), (45.4770, 9.1985), (45.4800, 9.2005), (45.4825, 9.2018), (45.4846, 9.2030)]),
  ('Corso Garibaldi', 16, [(45.4677, 9.1893), (45.4700, 9.1885), (45.4721, 9.1872), (45.4760, 9.1855), (45.4812, 9.1850), (45.4830, 9.1885), (45.4837, 9.1902)]),
  ('Corso Vittorio Emanuele II', 22, [(45.4645, 9.1930), (45.4658, 9.1965), (45.4665, 9.1990), (45.4700, 9.2020), (45.4746, 9.2056)]),
  ('Via Vercelli', 22, [(45.4665, 9.1668), (45.4680, 9.1590), (45.4710, 9.1520), (45.4760, 9.1450), (45.4790, 9.1420), (45.4786, 9.1330), (45.4783, 9.1270)]),
  ('Viale Gorizia', 22, [(45.4525, 9.1805), (45.4490, 9.1790), (45.4440, 9.1770)]),
  ('Via Vittor Pisani', 34, [(45.4800, 9.2005), (45.4846, 9.2032)]),
  ('Viale Monte Grappa', 22, [(45.4812, 9.1850), (45.4840, 9.1875), (45.4860, 9.1960), (45.4850, 9.2010)]),
]
WATER = [
  ('Darsena', 'poly', [(45.4535, 9.1770), (45.4537, 9.1808), (45.4517, 9.1812), (45.4512, 9.1780), (45.4520, 9.1760)]),
  ('Naviglio Grande', 22, [(45.4518, 9.1762), (45.4510, 9.1700), (45.4498, 9.1640), (45.4480, 9.1580), (45.4450, 9.1500)]),
  ('Naviglio Pavese', 16, [(45.4513, 9.1795), (45.4480, 9.1785), (45.4420, 9.1770)]),
]
PARKS = [
  ('Parco Sempione', [(45.4712, 9.1800), (45.4762, 9.1730), (45.4740, 9.1690), (45.4705, 9.1735), (45.4690, 9.1770)]),
  ('Giardini Montanelli', [(45.4755, 9.1990), (45.4760, 9.2045), (45.4725, 9.2040), (45.4720, 9.1995)]),
  ('Biblioteca degli Alberi', [(45.4855, 9.1915), (45.4858, 9.1985), (45.4835, 9.1985), (45.4838, 9.1925)]),
  ('Parco Guido Vergani', [(45.4762, 9.1365), (45.4775, 9.1440), (45.4745, 9.1445), (45.4738, 9.1380)]),
]
PLAZAS = [  # paved squares: lat, lon, radius in metres
  (45.4641, 9.1900, 70), (45.4673, 9.1902, 40), (45.4848, 9.2022, 75), (45.4837, 9.1902, 50), (45.4800, 9.2000, 70), (45.4702, 9.1813, 55), (45.4600, 9.1830, 30),
]
METRO = [
  ('Duomo', 'M1 M3', 45.4640, 9.1900), ('Cordusio', 'M1', 45.4654, 9.1860), ('Cairoli Castello', 'M1', 45.4683, 9.1818), ('Cadorna', 'M1 M2', 45.4680, 9.1760),
  ('Conciliazione', 'M1', 45.4667, 9.1695), ('Sant’Ambrogio', 'M2', 45.4616, 9.1747), ('Porta Genova', 'M2', 45.4535, 9.1700), ('Lanza', 'M2', 45.4720, 9.1845),
  ('Montenapoleone', 'M3', 45.4690, 9.1940), ('Repubblica', 'M3', 45.4800, 9.2000), ('Porta Venezia', 'M1', 45.4745, 9.2050), ('Centrale', 'M2 M3', 45.4853, 9.2040),
  ('Garibaldi FS', 'M2 M5', 45.4840, 9.1875), ('Missori', 'M3', 45.4605, 9.1890), ('San Siro Stadio', 'M5', 45.4776, 9.1218), ('Lotto', 'M1 M5', 45.4790, 9.1430),
]


def load_models(src):
    src = Path(src)
    if src.is_dir():
        p = next(src.rglob('models/milan.json'))
        return json.loads(p.read_text())
    with zipfile.ZipFile(src) as z:
        name = next(n for n in z.namelist() if n.endswith('models/milan.json'))
        return json.loads(z.read(name))


def ingest(src):
    models = load_models(src)
    blob, meshes, col = bytearray(), {}, {}
    align = lambda: blob.extend(b'\0' * (-len(blob) % 4))
    for key, m in models.items():
        _, lm, part = key.split('.', 2)
        if part == 'col':
            continue
        if part == 'vox':   # voxel walls: keep those that stop a walker at ground level
            col[lm] = [[round(v, 2) for v in b] for b in m if b[2] < 1.2 and b[3] > 0.6]
            continue
        n = m['v']
        p = struct.unpack(f'<{n * 3}f', base64.b64decode(m['p']))
        lo = [min(p[i::3]) for i in range(3)]
        hi = [max(p[i::3]) for i in range(3)]
        sp = [max(1e-6, hi[i] - lo[i]) for i in range(3)]
        q = [round((p[k] - lo[k % 3]) / sp[k % 3] * 65535) - 32768 for k in range(n * 3)]
        rec = {'v': n, 'lo': [round(v, 4) for v in lo], 'sp': [round(v, 4) for v in sp]}
        align(); rec['p'] = len(blob); blob += struct.pack(f'<{n * 3}h', *q)
        nb = base64.b64decode(m['n']); align(); rec['n'] = len(blob); blob += nb
        ab = base64.b64decode(m['a']); align(); rec['a'] = len(blob); blob += ab
        ib = base64.b64decode(m['i']); align(); rec['i'] = len(blob); rec['ic'] = len(ib) // (4 if m.get('i32') else 2); rec['i32'] = bool(m.get('i32')); blob += ib
        meshes.setdefault(lm, {})[part] = rec
    places = []
    for pl in PLACES:
        if pl['id'] not in meshes:
            continue
        o = {k: v for k, v in pl.items() if k not in ('at', 'b')}
        o.update(lat=pl['at'][0], lon=pl['at'][1], p=xz(*pl['at']), ry=deg(-pl['b']))
        places.append(o)
    sites = [{**{k: v for k, v in s.items() if k != 'at'}, 'lat': s['at'][0], 'lon': s['at'][1], 'p': xz(*s['at'])} for s in SITES]
    poly = lambda pts: [xz(*q) for q in pts]
    out = {
        'version': 1, 'source': 'Painted Front, Milan (place 13): landmark models from blender/build_milan.py',
        'origin': {'lat': LAT0, 'lon': LON0, 'kx': round(KX, 3), 'kz': KZ},
        'bounds': [xz(45.4920, 9.1150)[0], xz(45.4920, 9.1150)[1], xz(45.4400, 9.2150)[0], xz(45.4400, 9.2150)[1]],
        'spawn': xz(45.48455, 9.20240), 'home': 'centrale',
        'meshes': meshes, 'colliders': col, 'places': places, 'sites': sites, 'nouns': NOUNS, 'phrases': PHRASES,
        'streets': [{'name': n, 'w': w, 'pts': poly(p)} for n, w, p in STREETS],
        'water': [{'name': n, 'w': (0 if w == 'poly' else w), 'pts': poly(p)} for n, w, p in WATER],
        'parks': [{'name': n, 'pts': poly(p)} for n, p in PARKS],
        'plazas': [xz(a, b) + [r] for a, b, r in PLAZAS],
        'metro': [{'name': n, 'lines': l, 'lat': a, 'lon': b, 'p': xz(a, b)} for n, l, a, b in METRO],
        'bin': {'path': 'assets/milan.bin', 'bytes': len(blob)},
    }
    (ROOT / 'assets').mkdir(exist_ok=True)
    (ROOT / 'assets/milan.bin').write_bytes(bytes(blob))
    (ROOT / 'data/milan.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    print(f'milan: {len(places)} landmarks, {sum(len(v) for v in meshes.values())} meshes, '
          f'{sum(len(v) for v in col.values())} colliders, {len(blob) / 1e6:.1f} MB -> assets/milan.bin, data/milan.json')


if __name__ == '__main__':
    if len(sys.argv) < 3 or sys.argv[1] != 'ingest':
        sys.exit(__doc__)
    ingest(sys.argv[2])
