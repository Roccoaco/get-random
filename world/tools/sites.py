"""Explore sites: pack Painted Front's Blender city models (pf-blender.zip) for the Explore section.

    python tools/sites.py path/to/pf-blender.zip        (or the unpacked folder)

Reads models/<city>.json (one per city, plus canvas.json for the twelve painted planets and urban.json
for street furniture) and writes explore/sites/<city>.zip for each: a zip archive holding one deflated file, site.pack, which is:

    uint32 header length | header JSON (utf-8) | padding to 4 bytes | the geometry, part after part

The header lists every model: {name: {parts: [[part, vertexCount, indexCount, i32, offset, min xyz, size xyz]],
col: coarse walls, vox: fine colliders}}. A part's bytes are, in order and each padded to 4 bytes:
positions as uint16 xyz across the part's own bounding box, normals as int8 xyz, ambient occlusion as
uint8, and the indices (uint16, or uint32 when i32). The browser unzips it with DecompressionStream('deflate-raw').
Units are metres, +y up, north -z, exactly as in the Blender export.
"""
import base64, json, struct, sys, zipfile, io
from pathlib import Path
from array import array

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'explore' / 'sites'
SKIP = {'index.json', 'models.json'}   # models.json holds the game's soldiers and weapons: not part of a site


def sources(src):
    src = Path(src)
    if src.is_dir():
        for p in sorted(src.rglob('models/*.json')):
            if p.name not in SKIP and not p.name.startswith('apt_'):
                yield p.stem, p.read_bytes()
        return
    with zipfile.ZipFile(src) as z:
        for n in sorted(z.namelist()):
            name = n.rsplit('/', 1)[-1]
            if '/models/' in '/' + n and name.endswith('.json') and name not in SKIP and not name.startswith('apt_'):
                yield name[:-5], z.read(n)


def pad4(b):
    return b + b'\0' * (-len(b) % 4)


def pack(raw):
    J = json.loads(raw)
    models, blob = {}, bytearray()
    for key in J:
        name, part = key.rsplit('.', 1)
        m = models.setdefault(name, {'parts': []})
        e = J[key]
        if part in ('col', 'vox'):
            m[part] = [[round(float(v), 2) for v in b] for b in e]
            continue
        if part == 'meta' or not isinstance(e, dict) or 'p' not in e:
            continue
        v = int(e['v'])
        pos = array('f'); pos.frombytes(base64.b64decode(e['p']))
        nrm = base64.b64decode(e['n']); ao = base64.b64decode(e['a']); idx = base64.b64decode(e['i'])
        i32 = e.get('i32') in (True, 'True', 1)
        assert len(pos) == 3 * v and len(nrm) == 3 * v and len(ao) == v, key
        assert len(idx) % (4 if i32 else 2) == 0, key
        lo = [min(pos[k::3]) for k in range(3)]; hi = [max(pos[k::3]) for k in range(3)]
        size = [max(hi[k] - lo[k], 1e-6) for k in range(3)]
        q = array('H', (int(round((pos[j] - lo[j % 3]) / size[j % 3] * 65535)) for j in range(len(pos))))
        off = len(blob)
        blob += pad4(q.tobytes()) + pad4(nrm) + pad4(ao) + pad4(idx)
        m['parts'].append([part, v, len(idx) // (4 if i32 else 2), 1 if i32 else 0, off,
                           [round(x, 4) for x in lo], [round(x, 5) for x in size]])
    models = {k: v for k, v in models.items() if v['parts']}
    head = json.dumps({'v': 1, 'models': models}, separators=(',', ':')).encode()
    body = struct.pack('<I', len(head)) + pad4(head) + bytes(blob)
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        info = zipfile.ZipInfo('site.pack', date_time=(2026, 1, 1, 0, 0, 0)); info.compress_type = zipfile.ZIP_DEFLATED
        z.writestr(info, body)
    return out.getvalue(), len(models)


def main(src):
    OUT.mkdir(parents=True, exist_ok=True)
    total = 0
    for city, raw in sources(src):
        data, n = pack(raw)
        (OUT / f'{city}.zip').write_bytes(data)
        total += len(data)
        print(f'{city:12s} {n:3d} models  {len(raw) / 1e6:6.1f} MB -> {len(data) / 1e6:5.1f} MB')
    print(f'total {total / 1e6:.1f} MB in {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
