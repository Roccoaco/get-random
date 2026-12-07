"""Lifts the Blender-built props out of a Painted Front foundation build (dist/body.html) into
web/assets/bl/foundation.json: trees, pines, palms, rocks, lamps, crates, benches, bikes, bins,
planters, bus shelters, news kiosks, hydrants, signs and pigeons (48 meshes, about 1 MB).

    python3 openworld/pipeline/foundation_props.py path/to/painted-front-foundation/foundation/dist/body.html
"""
import json, sys
from pathlib import Path

src = Path(sys.argv[1]).read_text(encoding='utf8')
dec = json.JSONDecoder()
models = {}
for marker in ('const BL_MODELS=', 'Object.assign(BL_MODELS,'):
    obj, _ = dec.raw_decode(src, src.index(marker) + len(marker))
    models.update({k: v for k, v in obj.items() if not k.endswith('.meta') and not k.startswith('urb.pigeon')})
dest = Path(__file__).resolve().parents[1] / 'web' / 'assets' / 'bl' / 'foundation.json'
dest.write_text(json.dumps(models, separators=(',', ':')))
print(len(models), 'meshes ->', dest, dest.stat().st_size, 'bytes')
