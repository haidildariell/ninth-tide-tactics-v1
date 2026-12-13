# The Ninth Tide — Reef Tactics

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/haidildariell/ninth-tide-tactics-v1/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/haidildariell/ninth-tide-tactics-v1/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Bounty: https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600

Turn-based tactics on the drowned reef city of Vessal. Five heroes hold a
12×9 grid against crabs, lancers, spitters, husks — and Vesskar, the Ninth
Mouth. The twist: a **tide gauge** fills every round, and on every third
round the sea rises and takes the low ground. Units caught in the water take
damage and lose AP; spires and reef rock stay dry and grant range and cover.

## How to play

- Pick a mission (rout the steps, survive the spires, or slay the boss).
- Click a hero: blue tiles are movement (1 AP), red tiles are attacks (1 AP).
  Hover a foe for a damage forecast (hit %, damage, counter-attack).
- Each hero has 3 AP and 2 abilities: Surge Wave, Pinning Shot, Reef Slam,
  Glass Volley, Mend and more. End the round and the enemy AI moves.
- Terrain matters: spire +1 range, reef rock +3 defence, coral heals,
  ruin walls block, low basins drown at high tide.
- Keyboard: arrows/WASD cursor, Enter confirm, Esc cancel, Tab cycle hero,
  Space end round, 1–4 actions, H help, M mute.

## Run locally

```sh
node serve.ts   # then open http://localhost:8080
```

Fully offline, no assets, no network calls — procedural canvas art and a
WebAudio synth for sound. Screenshot staging: `?shot=start|play|boss|end&seed=1`.

## Layout

- `game/` — the static game (`index.html`, `src/data.js`, `src/audio.js`,
  `src/render.js`, `src/main.js`)
- `main.ts` — builds the submission dossier into `MAKEFUN_OUTPUT_DIR`
- `serve.ts` — tiny static server on port 8080
- `screenshots/` — the four staged shots listed in `shots.json`

License: MIT (see `LICENSE`).
