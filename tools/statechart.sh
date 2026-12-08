#!/bin/sh
# Run the vendored statechart skill (TLA+ model check + Mermaid chart) without mise.
#   tools/statechart.sh SPEC.tla [--view FILE] [--out DIR]
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/odont"
JAR="$CACHE/tla2tools-1.7.4.jar"
SUM=936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88
if [ ! -f "$JAR" ]; then
  mkdir -p "$CACHE"
  curl -sSL -o "$JAR.tmp" https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar
  echo "$SUM  $JAR.tmp" | sha256sum -c - >/dev/null || { echo "tla2tools checksum mismatch" >&2; rm -f "$JAR.tmp"; exit 2; }
  mv "$JAR.tmp" "$JAR"
fi
TLA2TOOLS="$JAR" exec "$ROOT/.claude/skills/statechart/scripts/statechart" "$@"
