"""Curriculum layer (Python): reads the four workbooks and writes data/curriculum.json.

  python3 openworld/pipeline/curriculum.py WORKBOOK.pdf [...]       (needs pdftotext from poppler)

Each workbook has 18 themes x 3 school levels = 54 unit pages with the same five sections,
then three pages of answers. The parser keys everything by (theme, level) so the four
languages line up: the world asks for "theme 08, level 2" and gets it in it/fr/es/de.
"""
import json, re, subprocess, sys
from pathlib import Path

LANGS = {  # detected from the running footer
    'ITALIANO DA USARE': 'it', 'LE FRANÇAIS EN PRATIQUE': 'fr',
    'ESPAÑOL PARA USAR': 'es', 'DEUTSCH IM ALLTAG': 'de',
}
SECTIONS = {  # heading -> key; the fifth section is a re-read in Italian and a culture bridge elsewhere
    'it': {'Parole da usare': 'words', 'Leggi o ascolta': 'read', 'Prova la lingua': 'practice', 'Ora tocca a te': 'task', 'Rileggi o riascolta': 'review'},
    'fr': {'Mots à employer': 'words', 'Lis ou écoute': 'read', 'Entraîne-toi': 'practice', 'À toi de jouer': 'task', 'Entre langues et cultures': 'culture'},
    'es': {'Palabras para usar': 'words', 'Lee o escucha': 'read', 'Practica la lengua': 'practice', 'Ahora te toca': 'task', 'Entre lenguas y culturas': 'culture'},
    'de': {'Wörter zum Thema': 'words', 'Lies oder hör zu': 'read', 'Übe die Sprache': 'practice', 'Jetzt bist du dran': 'task', 'Zwischen Sprachen und Kulturen': 'culture'},
}
HEADER = re.compile(r'^(?P<school>.+?) / (?P<cefr>.+?) / (?:TEMA )?(?P<theme>\d\d)$')
LEVELS = ['primary', 'lower-secondary', 'upper-secondary']


def text_of(path: Path) -> str:
    if path.suffix == '.txt':
        return path.read_text(encoding='utf8')
    return subprocess.run(['pdftotext', '-layout', str(path), '-'], check=True, capture_output=True, text=True).stdout


def lines(page):
    return [re.sub(r'\s+', ' ', l).strip() for l in page.splitlines() if l.strip()]


def para(ls):
    """Join wrapped lines back into sentences; keep a break where a line ends a sentence and the next starts a new one."""
    out = []
    for l in ls:
        if out and not re.search(r'[.?!:»“”"…)]$', out[-1]):
            out[-1] += ' ' + l
        else:
            out.append(l)
    return out


def parse(path: Path):
    pages = text_of(path).split('\f')
    footer = lines(pages[0])[-1]
    lang = next(v for k, v in LANGS.items() if footer.startswith(k))
    heads = SECTIONS[lang]
    units, answer_pages = [], []
    toc = {int(n): t.strip() for n, t in re.findall(r'^\s*(\d\d)\. (.+?) / \d+ · \d+ · \d+\s*$', pages[1], re.M)}
    for pno, page in enumerate(pages, 1):
        ls = lines(page)
        if not ls:
            continue
        ls = ls[:-1]  # running footer
        m = HEADER.match(ls[0]) if ls else None
        if not m:
            if pno >= 58:
                answer_pages.append(ls)
            continue
        first = next(i for i, l in enumerate(ls) if l in heads)
        top = ls[1:first]
        theme_name = toc.get(int(m['theme']), '')
        joined = ' '.join(top if lang == 'it' else top[:-1])   # others end the block with the book's name
        title = joined[:-len(theme_name)].strip() if theme_name and joined.endswith(theme_name) and joined != theme_name else joined
        sec, cur = {}, None
        for l in ls[first:]:
            if l in heads:
                cur = heads[l]; sec[cur] = []
            elif cur:
                sec[cur].append(l)
        words_line = sec.get('words', [''])[0]
        units.append({
            'id': f"{m['theme']}-{len([u for u in units if u['theme'] == int(m['theme'])]) + 1}",
            'theme': int(m['theme']), 'level': LEVELS[len([u for u in units if u['theme'] == int(m['theme'])])],
            'school': m['school'].title(), 'cefr': m['cefr'], 'page': pno,
            'title': title, 'theme_name': theme_name,
            'words': [w.strip(' .') for w in words_line.split(',') if w.strip(' .')],
            'sections': {k: para(v[1:] if k == 'words' else v) for k, v in sec.items()},
        })
    # answers: "p. 05. text / Lingua: x" (it) or "05. text / Langue: x"
    answers = {}
    for idx, ls in enumerate(answer_pages):
        body = ' '.join(ls)
        for num, txt in re.findall(r'(?:p\. )?(\d\d)\. (.+?)(?=(?:\s(?:p\. )?\d\d\. (?!/))|$)', body):
            if ' / ' in txt:
                comp, lng = txt.split(' / ', 1)
                answers[int(num)] = {'comprehension': comp.strip(), 'language': re.sub(r'^\w+: ', '', lng).strip()}
    for u in units:
        if u['page'] in answers:
            u['answer'] = answers[u['page']]
    themes = toc
    return lang, {'book': footer.rsplit(' ', 1)[0].strip().title(), 'themes': themes, 'units': units}


def main(argv):
    out = {'languages': {}}
    for a in argv:
        lang, book = parse(Path(a))
        out['languages'][lang] = book
        print(f"{lang}: {len(book['units'])} units, {sum('answer' in u for u in book['units'])} with answers, {len(book['themes'])} themes")
    dest = Path(__file__).resolve().parents[1] / 'data' / 'curriculum.json'
    dest.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf8')
    print('wrote', dest)


if __name__ == '__main__':
    main(sys.argv[1:])
