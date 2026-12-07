#!/bin/sh
# Open World: rebuilds every layer from its source. Each step can also run on its own.
#   sh openworld/build.sh WORKBOOK.pdf ... [--foundation path/to/painted-front-foundation/foundation/dist/body.html]
# Needs: python3 + pdftotext (curriculum), bpy (Blender props), node + npm (Motion Canvas), playwright (sheet render).
set -e
cd "$(dirname "$0")"
PDFS=""; FOUND=""
while [ $# -gt 0 ]; do case "$1" in --foundation) FOUND="$2"; shift 2;; *) PDFS="$PDFS $1"; shift;; esac; done
[ -n "$PDFS" ] && python3 -I pipeline/curriculum.py $PDFS                      # Python: workbooks -> data/curriculum.json
[ -n "$FOUND" ] && python3 -I pipeline/foundation_props.py "$FOUND"           # Python: the foundation's Blender props
python3 -c "import bpy" 2>/dev/null && python3 blender/build_props.py \
  || echo "skip: Blender props (pip install bpy, or run: blender -b -P openworld/blender/build_props.py)"   # Blender
(cd motion && npm install --no-audit --no-fund && node render.mjs) \
  || echo "skip: Motion Canvas sheets (needs node, npm and playwright)"      # Motion Canvas -> web/assets/mc
python3 -I pipeline/composer.py                                              # Python: zones, layouts, mix -> data/world.json
echo "done. Serve the openworld folder (python3 -m http.server) and open /web/index.html"
