"""ElevenLabs voices: pre-generate one MP3 per spoken line, per language.

  ELEVENLABS_API_KEY=... python3 world/tools/worldsmith.py voices [--langs it,en,fr,es,de] [--dry-run]

Collects every line a player can hear (vocabulary, zone names and phrases, and all six cultural
activities), skips lines already on disk, and calls the ElevenLabs text-to-speech API for the
rest. Files go to world/audio/<lang>/<id>.mp3 and data/voices.json lists what exists. The browser
plays these files and falls back to its own voice for anything missing, so the API key never
leaves the machine that runs this command.

Voice per language: --voice it=VOICE_ID, or ELEVENLABS_VOICE_IT, or ELEVENLABS_VOICE for all.
"""
import json, os, sys, time, urllib.request, urllib.error

API = 'https://api.elevenlabs.io/v1/text-to-speech/%s?output_format=mp3_44100_128'
DEFAULT_VOICE = '21m00Tcm4TlvDq8ikWAM'   # a stock ElevenLabs voice; the multilingual model speaks all five languages


def fnv(lang, text):
    """FNV-1a 32-bit of 'lang|text' (UTF-8). js/voice.js computes the same id."""
    h = 0x811c9dc5
    for b in (lang + '|' + text).encode('utf-8'):
        h ^= b
        h = (h * 0x01000193) & 0xffffffff
    return '%08x' % h


def lines(data_dir, lang):
    import culture
    out = set()
    w = json.load(open(os.path.join(data_dir, 'world.json'), encoding='utf-8'))
    for d in w['words'].values():
        if d['w'].get(lang):
            out.add(d['w'][lang])
    for z in w['zones']:
        out.add(z['name'][lang]); out.add(z['phrase'][lang])
    for name in ('activities_%s.json', 'activities_%s.workbook.json'):
        p = os.path.join(data_dir, name % lang)
        if os.path.exists(p):
            d = json.load(open(p, encoding='utf-8'))
            out |= culture.speech_strings({k: d.get(k, []) for k in ('gaps', 'story', 'debate', 'bingo', 'memory', 'audio')})
    return sorted(s for s in out if s.strip())


def run(args, data_dir, world_dir):
    key = os.environ.get('ELEVENLABS_API_KEY', '')
    langs = [l.strip() for l in args.langs.split(',') if l.strip()]
    vmap = dict(v.split('=', 1) for v in args.voice)
    man_path = os.path.join(data_dir, 'voices.json')
    man = json.load(open(man_path)) if os.path.exists(man_path) else {'model': args.model, 'langs': {}}
    todo, chars = [], 0
    for lang in langs:
        have = set(man['langs'].get(lang, []))
        for t in lines(data_dir, lang):
            i = fnv(lang, t)
            f = os.path.join(world_dir, 'audio', lang, i + '.mp3')
            if os.path.exists(f):
                have.add(i)
                continue
            todo.append((lang, t, i, f)); chars += len(t)
        man['langs'][lang] = sorted(have)
    print('voices: %d lines to generate (%d characters) in %s' % (len(todo), chars, ', '.join(langs)))
    if args.dry_run:
        return
    if not key:
        sys.exit('Set ELEVENLABS_API_KEY to generate audio (nothing was sent).')
    spent = 0
    try:
        for n, (lang, t, i, f) in enumerate(todo, 1):
            if spent + len(t) > args.max_chars:
                print('stopping at --max-chars %d' % args.max_chars)
                break
            voice = vmap.get(lang) or os.environ.get('ELEVENLABS_VOICE_' + lang.upper()) or os.environ.get('ELEVENLABS_VOICE') or DEFAULT_VOICE
            body = json.dumps({'text': t, 'model_id': args.model, 'language_code': lang}).encode()
            req = urllib.request.Request(API % voice, data=body, method='POST', headers={
                'xi-api-key': key, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
            for attempt in range(4):
                try:
                    with urllib.request.urlopen(req, timeout=60) as r:
                        audio = r.read()
                    break
                except urllib.error.HTTPError as e:
                    if e.code in (429, 500, 502, 503) and attempt < 3:
                        time.sleep(2 ** attempt * 2); continue
                    sys.exit('ElevenLabs error %d for %r: %s' % (e.code, t[:60], e.read()[:300]))
            os.makedirs(os.path.dirname(f), exist_ok=True)
            with open(f, 'wb') as fh:
                fh.write(audio)
            man['langs'].setdefault(lang, []).append(i)
            spent += len(t)
            if n % 25 == 0:
                print('  %d/%d' % (n, len(todo)))
    finally:
        man['model'] = args.model
        for lang in man['langs']:
            man['langs'][lang] = sorted(set(man['langs'][lang]))
        with open(man_path, 'w') as fh:
            json.dump(man, fh)
        print('data/voices.json: %s' % ', '.join('%s %d' % (l, len(v)) for l, v in man['langs'].items()))
    print('Run the build again so the world knows voices are available.')
