"""Cultural activities generator (used by worldsmith.py build).

Turns data/culture.json + the game's own text (curriculum vocabulary, zone phrases, workbooks)
into 60 versions of each of the six activities, per language and tiered by level:
versions 1-20 are A1, 21-40 A2, 41-60 B1. Output: data/activities_<lang>.json.

Version n uses the same random seed in every language, so a class working in Italian, French
and English on "Bingo 12" sees the same card, each in their own language.
"""
import random, re

LANGS = ['it', 'en', 'fr', 'es', 'de']
TIERS = ['A1', 'A2', 'B1']
PER = 60
SPEAK = ('say', 'q', 'choices', 'passage', 'motion', 'text', 'call', 'w', 'gloss', 'name', 'region', 'bank')


def tier(v):
    return TIERS[min(2, v // (PER // 3))]


def cap(s):
    """Capitalise the first letter, after any opening ¿ ¡ « „ or quote."""
    m = re.match(r'^([¿¡«„"\'\s]*)(.)', s)
    return s if not m else s[:m.end(1)] + m.group(2).upper() + s[m.end(2):]


def acc_de(w):
    return 'den ' + w[4:] if w.startswith('der ') else w


def fill(t, lang, the='', at=''):
    s = t.replace('{the}', the).replace('{acc}', acc_de(the) if lang == 'de' else the).replace('{at}', at)
    return cap(s)


def L(d, lang):
    return d[lang] if isinstance(d, dict) else d


class Ctx:
    def __init__(self, cur, cul, kits, books, lang):
        self.cur, self.cul, self.kits, self.books, self.lang = cur, cul, kits, books, lang
        self.li = cur['order'].index(lang)
        self.zones = {z['id']: z for z in cur['zones']}
        self.vocab = [v for v in cur['vocab'] if v['zone'] != '*']
        self.byid = {v['id']: v for v in cur['vocab']}
        self.arts = cur['articles'][lang]

    def w(self, vid):
        return self.byid[vid]['w'][self.li]

    def noun(self, vid):
        w = self.w(vid)
        for a in sorted(self.arts, key=len, reverse=True):
            if a.endswith("'") and w.lower().startswith(a):
                return w[len(a):]
            if w.lower().startswith(a + ' '):
                return w[len(a) + 1:]
        return w

    def at(self, zid):
        return self.zones[zid]['at'][self.li]

    def zname(self, zid):
        return self.zones[zid]['name'][self.li]

    def pool(self, level):
        lv = self.cur['levels']
        return [v for v in self.vocab if lv.index(v['cefr']) <= lv.index(level)]

    def aspect(self, key):
        return self.cul['aspects'][key][self.lang]


# ------------------------------------------------------------------------------------------- 1 gaps
def gaps(c, v):
    rng = random.Random('gaps:%d' % v)
    level, k = tier(v), v % (PER // 3)
    cul = c.cul['gaps']
    els = [(r, e) for r in cul['regions'] for e in r['elements']]
    if k < 8:
        area = ['north', 'centre', 'south', 'islands'][k % 4]
        pool = [x for x in els if x[0]['area'] == area]
        title = c.cul['areas'][area][c.lang]
    elif k < 16:
        groups = [['food'], ['landscape'], ['art', 'heritage'], ['tradition', 'music', 'craft'],
                  ['food', 'industry'], ['landscape', 'heritage'], ['art', 'craft', 'industry'], ['tradition', 'music', 'transport']]
        g = groups[k - 8]
        pool = [x for x in els if x[1]['aspect'] in g]
        title = ' · '.join(c.aspect(a) for a in g)
    else:
        pool, title = els[:], 'Italia'
    rng.shuffle(pool)
    pick, seen = [], set()
    for r, e in pool:                         # one element per region first, then fill up
        if r['id'] not in seen:
            pick.append((r, e)); seen.add(r['id'])
    for x in pool:
        if x not in pick:
            pick.append(x)
    pick = pick[:6]
    aspects = sorted({e['aspect'] for _, e in els})
    items = []
    for r, e in pick:
        others = [a for a in aspects if a != e['aspect']]
        rng.shuffle(others)
        opts = [e['aspect']] + others[:2]
        rng.shuffle(opts)
        items.append({'region': r['name'][c.lang], 'rid': r['id'], 'tile': r['tile'], 'name': e['name'],
                      'aspect': e['aspect'], 'label': c.aspect(e['aspect']), 'gloss': e['gloss'][c.lang],
                      'word': e.get('word'), 'options': [{'k': a, 'label': c.aspect(a)} for a in opts],
                      'say': '%s. %s.' % (e['name'], cap(e['gloss'][c.lang]))})
    return {'v': v + 1, 'level': level, 'title': title, 'items': items,
            'marks': {k2: m[c.lang] for k2, m in cul['marks'].items()},
            'compare': cul['frames']['compare'][c.lang], 'ask': cul['frames']['ask'][c.lang],
            'mode': {'A1': 'mark', 'A2': 'aspect', 'B1': 'compare'}[level]}


# ------------------------------------------------------------------------------------------ 2 story
def story_sentence(c, rng, vid, level, need_at=False, avoid=None):
    T = c.cul['story']['templates']
    allowed = {'A1': ['A1'], 'A2': ['A2', 'A1'], 'B1': ['B1', 'A2']}[level]
    ts = [t[c.lang] for lv in allowed for t in T[lv]]
    if need_at:
        ts = [t for t in ts if '{at}' in t] or [t[c.lang] for t in T['A1']]
    if avoid is not None:                      # no template twice in a row
        ts = [t for t in ts if t not in avoid[-2:]] or ts
    t = rng.choice(ts)
    if avoid is not None:
        avoid.append(t)
    v = c.byid[vid]
    return fill(t, c.lang, c.w(vid), c.at(v['zone']))


def story(c, v):
    rng = random.Random('story:%d' % v)
    level = tier(v)
    n = {'A1': 4, 'A2': 5, 'B1': 6}[level]
    pool = c.pool(level)
    zones = sorted({x['zone'] for x in pool})
    rng.shuffle(zones)
    zs = zones[:1 if level == 'A1' else 2]
    cand = [x for x in pool if x['zone'] in zs]
    rng.shuffle(cand)
    picked, used = [], set()
    for x in cand:
        if c.noun(x['id']).lower() not in used:
            picked.append(x); used.add(c.noun(x['id']).lower())
        if len(picked) == n:
            break
    sents = [{'t': c.zones[zs[0]]['phrase'][c.li], 'gap': None, 'aspect': c.aspect('places'), 'say': c.zones[zs[0]]['phrase'][c.li]}]
    recent = []
    for x in picked:
        t = story_sentence(c, rng, x['id'], level, avoid=recent)
        nn = c.noun(x['id'])
        i = t.rfind(nn)
        shown = t[:i] + '____' + t[i + len(nn):] if i >= 0 else t
        asp = c.cul['themeAspect'].get(x['theme'], 'places')
        sents.append({'t': shown, 'gap': nn if i >= 0 else None, 'word': x['id'], 'aspect': c.aspect(asp), 'say': t})
    distract = [c.noun(x['id']) for x in pool if x['zone'] not in zs and c.noun(x['id']).lower() not in used]
    rng.shuffle(distract)
    bank = [s['gap'] for s in sents if s['gap']] + distract[:2]
    rng.shuffle(bank)
    return {'v': v + 1, 'level': level, 'title': fill(c.cul['story']['title'][c.lang], c.lang, at=c.at(zs[0])),
            'zones': zs, 'bank': bank, 'sentences': sents, 'write': level == 'B1'}


# ----------------------------------------------------------------------------------------- 3 debate
def debate(c, v):
    level = tier(v)
    D = c.cul['debate']
    m = D['motions'][v % len(D['motions'])]
    names = D['names'][c.lang]
    off = v % len(names)
    nm = [names[(off + i) % len(names)] for i in range(4)]
    o = D['open'][level]
    parts = [{'name': nm[0], 'stance': 'yes', 'text': o['yes'][c.lang] + ' ' + m['pro'][c.lang]},
             {'name': nm[1], 'stance': 'no', 'text': o['no'][c.lang] + ' ' + m['con'][c.lang]}]
    if level == 'B1':
        parts.append({'name': nm[2], 'stance': 'nuance', 'text': ' '.join([D['nuance'][c.lang], m['pro'][c.lang], D['other'][c.lang], m['con'][c.lang]])})
    ev = [{'id': e, 'w': c.w(e), 'zone': c.byid[e]['zone']} for e in m['evidence'] if e in c.byid]
    return {'v': v + 1, 'level': level, 'id': m['id'], 'motion': m['motion'][c.lang], 'participants': parts,
            'you': level != 'A1' or True, 'frames': D['frames'][level][c.lang], 'evidence': ev}


# ------------------------------------------------------------------------------------------ 4 bingo
def bingo(c, v):
    rng = random.Random('bingo:%d' % v)
    level = tier(v)
    size = {'A1': 3, 'A2': 4, 'B1': 5}[level]
    B = c.cul['bingo']
    items = [(cc, it) for cc, d in sorted(B['countries'].items()) for it in d['items']]
    rng.shuffle(items)
    card, seen = [], set()
    for cc, it in items:
        key = (cc, it['cat'])
        if key in seen:
            continue
        seen.add(key)
        card.append((cc, it))
        if len(card) == size * size:
            break
    sq = []
    for cc, it in card:
        country = B['countries'][cc]['name'][c.lang]
        cat = B['categories'][it['cat']][c.lang]
        name = L(it['name'], c.lang)
        call = '%s: %s' % (country, name) if level == 'A1' else '%s · %s' % (country, cat)
        sq.append({'cc': cc, 'country': country, 'name': name, 'cat': it['cat'], 'catLabel': cat, 'call': call})
    order = list(range(len(sq)))
    rng.shuffle(order)
    return {'v': v + 1, 'level': level, 'size': size, 'squares': sq, 'calls': order,
            'flags': level != 'B1', 'audioOnly': level == 'B1'}


# ----------------------------------------------------------------------------------------- 5 memory
def memory_words(c):
    out = {}
    for key, s in c.cul['memory']['sets'].items():
        ws = []
        for x in s['words']:
            if 'vocab' in x:
                vv = c.byid[x['vocab']]
                ws.append({'id': vv['id'], 'kit': vv['kind'], 'tint': vv.get('tint'), 'w': c.w(vv['id'])})
            else:
                ws.append({'id': x['id'], 'kit': x['kit'], 'tint': x.get('tint'), 'w': x['w'][c.lang]})
        out[key] = {'label': s['label'][c.lang], 'words': ws}
    return out


def memory(c, v, sets):
    rng = random.Random('memory:%d' % v)
    level, k = tier(v), v % (PER // 3)
    keys = list(sets)
    if k < len(keys):
        use = [keys[k]]
    else:
        a = keys[(k * 3) % len(keys)]
        b = keys[(k * 5 + 1) % len(keys)]
        use = [a, b] if a != b else [a, keys[(keys.index(a) + 1) % len(keys)]]
    words = [dict(w, set=s) for s in use for w in sets[s]['words']]
    rng.shuffle(words)
    n = {'A1': 6, 'A2': 8, 'B1': 10}[level]
    return {'v': v + 1, 'level': level, 'title': ' + '.join(sets[s]['label'] for s in use), 'sets': use,
            'pairs': words[:n], 'mode': {'A1': 'flat-flat', 'A2': 'flat-3d', 'B1': '3d-word'}[level]}


# ------------------------------------------------------------------------------------------ 6 audio
def qword(q):
    q = re.sub(r'^[¿¡«"\s]+', '', q.lower())
    return (q.split() or [''])[0].strip("'’")


KINDS = {
    'place': {'dove', 'dov', 'dov’è', "dov'è", 'où', 'where', 'dónde', 'wo', 'wohin'},
    'person': {'chi', 'con', 'qui', 'avec', 'who', 'quién', 'wer'},
    'number': {'quanti', 'quante', 'quanto', 'quanta', 'combien', 'how', 'cuántos', 'wie'},
    'time': {'quando', 'quand', 'depuis', 'when', 'cuándo', 'wann'},
    'reason': {'perché', 'pourquoi', 'why', 'por', 'warum'},
    'manner': {'come', 'comment'},
}


def qkind(q):
    """The kind of answer a question expects, from its first word(s)."""
    low = re.sub(r'^[¿¡«"\s]+', '', q.lower())
    if re.match(r"(quel|quelle)\s+âge|quanti anni|how old|how many|how much", low):
        return 'number'
    w = qword(q)
    for k, ws in KINDS.items():
        if w in ws:
            return k
    return 'what'


def from_lesson(c, rng, les, others, v, level):
    qs = []
    if les.get('question') and les.get('answer'):
        ans = les['answer'].strip()
        kind = qkind(les['question'])
        pool = [o for o in others if o is not les and o.get('answer')]
        same = [o['answer'].strip() for o in pool if qkind(o.get('question', '')) == kind]
        general = [o['answer'].strip() for o in pool if qkind(o.get('question', '')) == 'what']
        rest = [o['answer'].strip() for o in pool]
        rng.shuffle(same); rng.shuffle(general); rng.shuffle(rest)
        wrong = []
        # same kind of answer first (a place for "where", a person for "who"), then general answers;
        # only if both run dry, anything else
        for a in same + (general if kind in ('what', 'manner', 'reason') else []) + (rest if len(same) < 1 else []):
            if a.lower() != ans.lower() and a not in wrong and len(a) < 90:
                wrong.append(a)
            if len(wrong) == 3:
                break
        if kind == 'person' and len(wrong) < 3 and len(ans.split()) <= 2:   # "Chi …? Tea." -> other names
            names = [n + '.' for n in c.cul['debate']['names'][c.lang] if n.lower() not in ans.lower()]
            rng.shuffle(names)
            wrong += names[:3 - len(wrong)]
        ch = [ans] + wrong
        rng.shuffle(ch)
        qs.append({'q': les['question'], 'choices': ch, 'answer': ch.index(ans)})
    ch = les.get('choices') or []
    la = (les.get('languageAnswer') or '').strip()
    if len(ch) == 1 and la in ch[0] and les.get('practice'):
        qs.append({'q': les['practice'], 'choices': ch[0], 'answer': ch[0].index(la), 'grammar': True})
    return {'v': v + 1, 'level': level, 'title': les.get('title') or les.get('themeName', ''), 'source': 'workbook',
            'page': les.get('page'), 'passage': [les['text']], 'questions': qs}


def generated_audio(c, v, level):
    rng = random.Random('audio:%d' % v)
    pool = c.pool(level)
    zones = sorted({x['zone'] for x in pool})
    rng.shuffle(zones)
    n = {'A1': 2, 'A2': 3, 'B1': 4}[level]
    picks, used = [], set()
    for z in zones:
        cand = [x for x in pool if x['zone'] == z and c.noun(x['id']).lower() not in used]
        if cand:
            x = rng.choice(cand); picks.append(x); used.add(c.noun(x['id']).lower())
        if len(picks) == n:
            break
    recent = []
    passage = [c.zones[picks[0]['zone']]['phrase'][c.li]] + [story_sentence(c, rng, x['id'], level, need_at=True, avoid=recent) for x in picks]
    Q = c.cul['audio']['questions']
    qs = []
    tgt = rng.choice(picks)
    wrong = [cap(c.at(z)) for z in zones if z != tgt['zone'] and c.at(z) != c.at(tgt['zone'])]
    rng.shuffle(wrong)
    ch = [cap(c.at(tgt['zone']))] + wrong[:3]
    rng.shuffle(ch)
    qs.append({'q': fill(Q['where'][c.lang], c.lang, c.w(tgt['id'])), 'choices': ch, 'answer': ch.index(cap(c.at(tgt['zone'])))})
    if level != 'A1':
        t2 = rng.choice([p for p in picks if p is not tgt] or picks)
        obj = (lambda w: cap(acc_de(w))) if c.lang == 'de' else cap      # "Was sehe ich …?" -> "Den Zug"
        wrong = sorted({obj(c.w(x['id'])) for x in pool if x['zone'] != t2['zone'] and x['id'] not in [p['id'] for p in picks]})
        rng.shuffle(wrong)
        right = obj(c.w(t2['id']))
        ch = [right] + [w for w in wrong if w != right][:3]
        rng.shuffle(ch)
        qs.append({'q': fill(Q['what'][c.lang], c.lang, at=c.at(t2['zone'])), 'choices': ch, 'answer': ch.index(right)})
    return {'v': v + 1, 'level': level, 'title': cap(c.zname(picks[0]['zone'])), 'source': 'world', 'passage': passage, 'questions': qs,
            'zones': [p['zone'] for p in picks]}


def audio(c, v, lessons_by_tier):
    level, k = tier(v), v % (PER // 3)
    les = lessons_by_tier.get(level, [])
    if k < len(les) and k < 18:
        rng = random.Random('audio-wb:%d' % v)
        allL = [x for t in lessons_by_tier.values() for x in t]
        item = from_lesson(c, rng, les[k], allL, v, level)
        if item['questions']:
            return item
    return generated_audio(c, v, level)


# ----------------------------------------------------------------------------------------- driver
def build(cur, cul, kits, books, lang):
    c = Ctx(cur, cul, kits, books, lang)
    sets = memory_words(c)
    tracks = {'primaria': 'A1', 'secondaria1': 'A2', 'secondaria2': 'B1'}
    by_tier = {}
    if lang in books:
        for les in sorted(books[lang]['lessons'], key=lambda x: (x['track'], x['theme'])):
            by_tier.setdefault(tracks.get(les['track'], 'A1'), []).append(les)
    out = {
        'lang': lang, 'per': PER, 'tiers': TIERS,
        'aspects': {k: a[lang] for k, a in cul['aspects'].items()},
        'memoryModes': {k: m[lang] for k, m in cul['memory']['modes'].items()},
        'memorySets': {k: s['label'] for k, s in sets.items()},
        'regions': [{'id': r['id'], 'name': r['name'][lang], 'tile': r['tile'], 'area': r['area']} for r in cul['gaps']['regions']],
        'gaps': [gaps(c, v) for v in range(PER)],
        'story': [story(c, v) for v in range(PER)],
        'debate': [debate(c, v) for v in range(PER)],
        'bingo': [bingo(c, v) for v in range(PER)],
        'memory': [memory(c, v, sets) for v in range(PER)],
        'audio': [audio(c, v, {}) for v in range(PER)],      # from the open world only: safe to publish
    }
    if by_tier:
        # workbook passages and questions go to a separate overlay (activities_<lang>.workbook.json),
        # kept private like workbook_<lang>.json; the game swaps it in when it is there
        out['audioWorkbook'] = [audio(c, v, by_tier) for v in range(PER)]
    return out


def validate(cur, cul, kits):
    errs = []
    ids = {v['id'] for v in cur['vocab']}
    for l in LANGS:
        if l not in cur['order']:
            errs.append('culture language %s is not in curriculum order' % l)
    for r in cul['gaps']['regions']:
        for e in r['elements']:
            if e.get('word') and e['word'] not in ids:
                errs.append('region %s element %s: unknown word %s' % (r['id'], e['name'], e['word']))
    for m in cul['debate']['motions']:
        for e in m['evidence']:
            if e not in ids:
                errs.append('motion %s: unknown evidence word %s' % (m['id'], e))
    for k, s in cul['memory']['sets'].items():
        for x in s['words']:
            if 'vocab' in x and x['vocab'] not in ids:
                errs.append('memory %s: unknown word %s' % (k, x['vocab']))
            if 'kit' in x and x['kit'] not in kits['kinds']:
                errs.append('memory %s: no kit %s' % (k, x['kit']))
            if 'w' in x and any(l not in x['w'] for l in LANGS):
                errs.append('memory %s/%s: missing a language' % (k, x.get('id')))
    return errs


def speech_strings(obj):
    """Every string a player can hear in an activities file (for voice pre-generation)."""
    out = set()

    def walk(o, key=None):
        if isinstance(o, dict):
            for k, v in o.items():
                walk(v, k)
        elif isinstance(o, list):
            for v in o:
                walk(v, key)
        elif isinstance(o, str) and key in SPEAK and o.strip() and '____' not in o:
            out.add(o.strip())
    walk({k: obj[k] for k in ('gaps', 'story', 'debate', 'bingo', 'memory', 'audio', 'audioWorkbook') if k in obj})
    return out
