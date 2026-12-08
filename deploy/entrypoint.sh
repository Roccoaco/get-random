#!/bin/sh
set -e
W=/usr/share/nginx/html/world
# 1. import PDFs / zip from the mounted drop folder and build (fails loudly if the data is broken)
python3 $W/tools/worldsmith.py up --once --sources $W/sources
# 2. keep watching: drop a new PDF or zip into the folder and the world rebuilds, no restart needed
python3 $W/tools/worldsmith.py up --no-serve --sources $W/sources &
# 3. serve
exec nginx -g 'daemon off;'
