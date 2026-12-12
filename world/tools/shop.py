#!/usr/bin/env python3
"""Writes data/shop.json: the clothes shop and beauty salon vocabulary in EN/IT/FR/DE.

Clothes carry gender and number per language so that colours agree:
  IT  la maglietta rossa · i pantaloni neri      (noun with article + adjective m/f, sing/plur)
  FR  la veste verte · les chaussures noires
  DE  die rote Jacke · den roten Pullover        (accusative after "Ich möchte")
"""
import json, pathlib

COLORS = {  # id: en, it [ms, fs, mp, fp], fr [ms, fs, mp, fp], de stem (or invariable)
  'red':    ('red',    ['rosso', 'rossa', 'rossi', 'rosse'],       ['rouge', 'rouge', 'rouges', 'rouges'],     'rot'),
  'blue':   ('blue',   ['blu'] * 4,                                ['bleu', 'bleue', 'bleus', 'bleues'],       'blau'),
  'green':  ('green',  ['verde', 'verde', 'verdi', 'verdi'],       ['vert', 'verte', 'verts', 'vertes'],       'grün'),
  'yellow': ('yellow', ['giallo', 'gialla', 'gialli', 'gialle'],   ['jaune', 'jaune', 'jaunes', 'jaunes'],     'gelb'),
  'black':  ('black',  ['nero', 'nera', 'neri', 'nere'],           ['noir', 'noire', 'noirs', 'noires'],       'schwarz'),
  'white':  ('white',  ['bianco', 'bianca', 'bianchi', 'bianche'], ['blanc', 'blanche', 'blancs', 'blanches'], 'weiß'),
  'grey':   ('grey',   ['grigio', 'grigia', 'grigi', 'grigie'],    ['gris', 'grise', 'gris', 'grises'],        'grau'),
  'brown':  ('brown',  ['marrone', 'marrone', 'marroni', 'marroni'], ['marron'] * 4,                           'braun'),
  'pink':   ('pink',   ['rosa'] * 4,                               ['rose', 'rose', 'roses', 'roses'],         'rosa'),
  'purple': ('purple', ['viola'] * 4,                              ['violet', 'violette', 'violets', 'violettes'], 'lila'),
}
DE_INV = {'rosa', 'lila'}
# id, slot, price, colours, en noun, it (noun with article, g, n), fr (…), de (article, noun, g: m/f/n/pl)
CLOTHES = [
  ('tshirt',   'top',    20, 'all', 'T-shirt',    ('la maglietta', 'f', 's'),  ('le t-shirt', 'm', 's'),  ('das', 'T-Shirt', 'n')),
  ('shirt',    'top',    25, 'all', 'shirt',      ('la camicia', 'f', 's'),    ('la chemise', 'f', 's'),  ('das', 'Hemd', 'n')),
  ('sweater',  'top',    30, 'all', 'jumper',     ('il maglione', 'm', 's'),   ('le pull', 'm', 's'),     ('der', 'Pullover', 'm')),
  ('jacket',   'top',    40, 'all', 'jacket',     ('la giacca', 'f', 's'),     ('la veste', 'f', 's'),    ('die', 'Jacke', 'f')),
  ('dress',    'top',    35, 'all', 'dress',      ('il vestito', 'm', 's'),    ('la robe', 'f', 's'),     ('das', 'Kleid', 'n')),
  ('trousers', 'bottom', 25, 'all', 'trousers',   ('i pantaloni', 'm', 'p'),   ('le pantalon', 'm', 's'), ('die', 'Hose', 'f')),
  ('jeans',    'bottom', 30, ['blue', 'black', 'grey', 'white'], 'jeans', ('i jeans', 'm', 'p'), ('le jean', 'm', 's'), ('die', 'Jeans', 'f')),
  ('shorts',   'bottom', 20, 'all', 'shorts',     ('i pantaloncini', 'm', 'p'), ('le short', 'm', 's'),   ('die', 'Shorts', 'pl')),
  ('skirt',    'bottom', 25, 'all', 'skirt',      ('la gonna', 'f', 's'),      ('la jupe', 'f', 's'),     ('der', 'Rock', 'm')),
  ('shoes',    'shoes',  30, 'all', 'shoes',      ('le scarpe', 'f', 'p'),     ('les chaussures', 'f', 'p'), ('die', 'Schuhe', 'pl')),
  ('trainers', 'shoes',  30, 'all', 'trainers',   ('le scarpe da ginnastica', 'f', 'p'), ('les baskets', 'f', 'p'), ('die', 'Turnschuhe', 'pl')),
  ('boots',    'shoes',  35, 'all', 'boots',      ('gli stivali', 'm', 'p'),   ('les bottes', 'f', 'p'),  ('die', 'Stiefel', 'pl')),
  ('sandals',  'shoes',  20, 'all', 'sandals',    ('i sandali', 'm', 'p'),     ('les sandales', 'f', 'p'), ('die', 'Sandalen', 'pl')),
  ('cap',      'head',   15, 'all', 'cap',        ('il cappellino', 'm', 's'), ('la casquette', 'f', 's'), ('die', 'Kappe', 'f')),
  ('hat',      'head',   25, 'all', 'hat',        ('il cappello', 'm', 's'),   ('le chapeau', 'm', 's'),  ('der', 'Hut', 'm')),
  ('beanie',   'head',   15, 'all', 'woolly hat', ('il berretto', 'm', 's'),   ('le bonnet', 'm', 's'),   ('die', 'Mütze', 'f')),
  ('glasses',  'face',   20, ['black', 'brown', 'red', 'blue', 'purple', 'grey'], 'glasses', ('gli occhiali', 'm', 'p'), ('les lunettes', 'f', 'p'), ('die', 'Brille', 'f')),
  ('sunglasses', 'face', 25, ['black', 'brown', 'red', 'blue', 'white', 'pink'], 'sunglasses', ('gli occhiali da sole', 'm', 'p'), ('les lunettes de soleil', 'f', 'p'), ('die', 'Sonnenbrille', 'f')),
]
IDX = {('m', 's'): 0, ('f', 's'): 1, ('m', 'p'): 2, ('f', 'p'): 3}
DE_ACC = {'m': 'den', 'f': 'die', 'n': 'das', 'pl': 'die'}
DE_END = {'m': 'en', 'f': 'e', 'n': 'e', 'pl': 'en'}

def phrase(item, cid):
  _, _, _, _, en, it, fr, de = item
  c = COLORS[cid]
  stem = c[3]; adj = stem if stem in DE_INV else stem + DE_END[de[2]]
  return {'en': f'the {c[0]} {en}', 'it': f'{it[0]} {c[1][IDX[(it[1], it[2])]]}',
          'fr': f'{fr[0]} {c[2][IDX[(fr[1], fr[2])]]}', 'de': f'{DE_ACC[de[2]]} {adj} {de[1]}'}

BEAUTY = {
  'hairColor': {'price': 15, 'title': {'en': 'Hair colour', 'it': 'Il colore dei capelli', 'fr': 'La couleur des cheveux', 'de': 'Die Haarfarbe'}, 'opts': [
    ('blond', {'en': 'blond hair', 'it': 'i capelli biondi', 'fr': 'les cheveux blonds', 'de': 'blonde Haare'}),
    ('brown', {'en': 'brown hair', 'it': 'i capelli castani', 'fr': 'les cheveux bruns', 'de': 'braune Haare'}),
    ('black', {'en': 'black hair', 'it': 'i capelli neri', 'fr': 'les cheveux noirs', 'de': 'schwarze Haare'}),
    ('red',   {'en': 'red hair', 'it': 'i capelli rossi', 'fr': 'les cheveux roux', 'de': 'rote Haare'}),
    ('grey',  {'en': 'grey hair', 'it': 'i capelli grigi', 'fr': 'les cheveux gris', 'de': 'graue Haare'}),
    ('blue',  {'en': 'blue hair', 'it': 'i capelli blu', 'fr': 'les cheveux bleus', 'de': 'blaue Haare'}),
    ('pink',  {'en': 'pink hair', 'it': 'i capelli rosa', 'fr': 'les cheveux roses', 'de': 'rosa Haare'})]},
  'hairStyle': {'price': 20, 'title': {'en': 'Hairstyle', 'it': 'La pettinatura', 'fr': 'La coiffure', 'de': 'Die Frisur'}, 'opts': [
    ('short',    {'en': 'short hair', 'it': 'i capelli corti', 'fr': 'les cheveux courts', 'de': 'kurze Haare'}),
    ('long',     {'en': 'long hair', 'it': 'i capelli lunghi', 'fr': 'les cheveux longs', 'de': 'lange Haare'}),
    ('curly',    {'en': 'curly hair', 'it': 'i capelli ricci', 'fr': 'les cheveux bouclés', 'de': 'lockige Haare'}),
    ('ponytail', {'en': 'a ponytail', 'it': 'la coda di cavallo', 'fr': 'une queue de cheval', 'de': 'einen Pferdeschwanz'}),
    ('bun',      {'en': 'a bun', 'it': 'lo chignon', 'fr': 'un chignon', 'de': 'einen Dutt'}),
    ('shaved',   {'en': 'a shaved head', 'it': 'i capelli rasati', 'fr': 'les cheveux rasés', 'de': 'kurz rasierte Haare'})]},
  'eyes': {'price': 10, 'title': {'en': 'Eye colour', 'it': 'Il colore degli occhi', 'fr': 'La couleur des yeux', 'de': 'Die Augenfarbe'}, 'opts': [
    ('blue',  {'en': 'blue eyes', 'it': 'gli occhi azzurri', 'fr': 'les yeux bleus', 'de': 'blaue Augen'}),
    ('green', {'en': 'green eyes', 'it': 'gli occhi verdi', 'fr': 'les yeux verts', 'de': 'grüne Augen'}),
    ('brown', {'en': 'brown eyes', 'it': 'gli occhi castani', 'fr': 'les yeux marron', 'de': 'braune Augen'}),
    ('grey',  {'en': 'grey eyes', 'it': 'gli occhi grigi', 'fr': 'les yeux gris', 'de': 'graue Augen'}),
    ('dark',  {'en': 'dark eyes', 'it': 'gli occhi neri', 'fr': 'les yeux noirs', 'de': 'dunkle Augen'})]},
  'skin': {'price': 10, 'title': {'en': 'Skin tone', 'it': 'La carnagione', 'fr': 'Le teint', 'de': 'Der Hautton'}, 'opts': [
    ('veryfair', {'en': 'very fair skin', 'it': 'la pelle molto chiara', 'fr': 'la peau très claire', 'de': 'sehr helle Haut'}),
    ('fair',     {'en': 'fair skin', 'it': 'la pelle chiara', 'fr': 'la peau claire', 'de': 'helle Haut'}),
    ('olive',    {'en': 'olive skin', 'it': 'la pelle olivastra', 'fr': 'la peau mate', 'de': 'olivfarbene Haut'}),
    ('tanned',   {'en': 'tanned skin', 'it': 'la pelle ambrata', 'fr': 'la peau dorée', 'de': 'gebräunte Haut'}),
    ('dark',     {'en': 'dark skin', 'it': 'la pelle scura', 'fr': 'la peau foncée', 'de': 'dunkle Haut'}),
    ('verydark', {'en': 'very dark skin', 'it': 'la pelle molto scura', 'fr': 'la peau très foncée', 'de': 'sehr dunkle Haut'})]},
}

out = {
  'colors': {k: {'en': v[0], 'it': v[1][0], 'fr': v[2][0], 'de': v[3]} for k, v in COLORS.items()},
  'slots': {'top': {'en': 'Tops', 'it': 'Sopra', 'fr': 'Hauts', 'de': 'Oberteile'}, 'bottom': {'en': 'Bottoms', 'it': 'Sotto', 'fr': 'Bas', 'de': 'Hosen und Röcke'},
            'shoes': {'en': 'Shoes', 'it': 'Scarpe', 'fr': 'Chaussures', 'de': 'Schuhe'}, 'head': {'en': 'Hats', 'it': 'Cappelli', 'fr': 'Chapeaux', 'de': 'Hüte'},
            'face': {'en': 'Glasses', 'it': 'Occhiali', 'fr': 'Lunettes', 'de': 'Brillen'}},
  'clothes': [], 'beauty': {},
  'frames': {
    'buy':   {'en': "I'd like {x}, please.", 'it': 'Vorrei {x}, per favore.', 'fr': 'Je voudrais {x}, s\'il vous plaît.', 'de': 'Ich möchte {x}, bitte.'},
    'have':  {'en': 'I have {x}.', 'it': 'Ho {x}.', 'fr': "J'ai {x}.", 'de': 'Ich habe {x}.'},
    'wear':  {'en': "I'm wearing {x}.", 'it': 'Indosso {x}.', 'fr': 'Je porte {x}.', 'de': 'Ich trage {x}.'},
  },
  'lines': {
    'helloShop':  {'en': 'Hello! Can I help you?', 'it': 'Buongiorno! Posso aiutarti?', 'fr': 'Bonjour ! Je peux t\'aider ?', 'de': 'Hallo! Kann ich dir helfen?'},
    'helloSalon': {'en': 'Hello! How would you like your look today?', 'it': 'Ciao! Come vuoi cambiare oggi?', 'fr': 'Bonjour ! Qu\'est-ce qu\'on change aujourd\'hui ?', 'de': 'Hallo! Was möchtest du heute ändern?'},
    'price':      {'en': 'That costs {n} points.', 'it': 'Costa {n} punti.', 'fr': 'Ça coûte {n} points.', 'de': 'Das kostet {n} Punkte.'},
    'here':       {'en': 'Here you are. It suits you!', 'it': 'Ecco a te. Ti sta benissimo!', 'fr': 'Voilà. Ça te va très bien !', 'de': 'Bitte schön. Das steht dir super!'},
    'noPoints':   {'en': "You haven't got enough points yet.", 'it': 'Non hai ancora abbastanza punti.', 'fr': "Tu n'as pas encore assez de points.", 'de': 'Du hast noch nicht genug Punkte.'},
  },
  'places': {
    'shop':  {'en': 'the clothes shop', 'it': 'il negozio di vestiti', 'fr': 'la boutique de vêtements', 'de': 'das Kleidergeschäft'},
    'salon': {'en': 'the beauty salon', 'it': 'il salone di bellezza', 'fr': 'le salon de beauté', 'de': 'der Schönheitssalon'},
  },
}
for it in CLOTHES:
  iid, slot, price, cols, en, i_, f_, d_ = it
  cols = list(COLORS) if cols == 'all' else cols
  out['clothes'].append({'id': iid, 'slot': slot, 'p': price, 'colors': cols,
    'name': {'en': 'the ' + en, 'it': i_[0], 'fr': f_[0], 'de': f'{d_[0] if d_[2] != "pl" else "die"} {d_[1]}'},
    'with': {c: phrase(it, c) for c in cols}})
for k, v in BEAUTY.items():
  out['beauty'][k] = {'p': v['price'], 'title': v['title'], 'opts': [{'id': i, 'name': n} for i, n in v['opts']]}
p = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'shop.json'
p.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print(p, p.stat().st_size, 'bytes,', len(out['clothes']), 'clothes,', sum(len(v['opts']) for v in out['beauty'].values()), 'looks')
