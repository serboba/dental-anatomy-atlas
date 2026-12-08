# Source

Vendored from poteto's pstack (MIT, © 2026 Lauren Tan — see LICENSE):
https://github.com/cursor/plugins/tree/main/pstack/skills/statechart at commit faa9c56d (2026-12-08).
The upstream test corpus (`scripts/test/`) is left out. Update by copying the folder again.

## Odont setup
TLC needs Java 11+ and `tla2tools.jar`. Instead of mise, run `tools/statechart.sh` from the repo root:
it downloads tla2tools v1.7.4 once into `~/.cache/odont/` (checksum-verified) and calls the skill with
`TLA2TOOLS` set. Odont uses it to check surgery procedures (`src/surgery/`), see `docs/SURGERY.md`.
