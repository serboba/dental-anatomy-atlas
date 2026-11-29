#!/usr/bin/env bash
# Headless screenshot of the running dev server (software WebGL).
# usage: pipeline/shot.sh "<query>" <out.png> [width] [height]
set -euo pipefail
q="$1"; out="$2"; w="${3:-1400}"; h="${4:-860}"
google-chrome --headless=new --no-sandbox --disable-gpu-sandbox \
  --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist \
  --hide-scrollbars --window-size="${w},${h}" --virtual-time-budget=20000 \
  --screenshot="$out" "http://localhost:5199/${q}" 2>/dev/null
