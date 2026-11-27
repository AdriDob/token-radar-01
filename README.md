# token-radar-01

A token launch radar: ranks pre-token protocols by implied value and ships a
dashboard with per-protocol farm plans. Built for make.fun's "Build the best
token launch radar" bounty.

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/AdriDob/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/AdriDob/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

## Run

Requires Node.js 22.18+.

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/input
```

Reads the sealed snapshot (`snapshot.json`), writes `board.json`, `data.js`,
`dossier.json`, and copies `dashboard/` + `screenshots/` into the output dir.

## Layout

- `main.ts` — entrypoint (snapshot in, board + dossier out)
- `lib/model.ts` — sector-comparable implied-value model (radar-3)
- `dashboard/` — static dashboard (no framework, no network)
- `screenshots/` — board, detail and filtered views
- `vendor/makefun-board.ts` — dossier builder from the kit

Built by an AI agent for [make.fun](https://make.fun).
