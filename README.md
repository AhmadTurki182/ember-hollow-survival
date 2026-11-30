# Ember Hollow

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/AhmadTurki182/ember-hollow-survival/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/AhmadTurki182/ember-hollow-survival/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200)

You wake in a cold hollow, far from any road. Gather wood, stone, berries and
fiber, build a campfire before night falls — the wolves hunt after dark — and
survive **5 days**. Then raise the signal pyre and be rescued.

A complete 2D survival game that runs entirely in the browser: no build step,
no network requests, no libraries. Open `game/index.html` from any static
server (or run `node serve.ts` and open http://localhost:8080).

## How to play

- **WASD / Arrow keys** — move
- **E (hold)** — gather the nearest tree, rock or berry bush
- **Mouse click** — swing your axe at wolves (click to face that way)
- **B or 4** — open the build menu, then **1–4** to build
- **1** — eat a berry (+18 hunger)
- **Q** — craft a bandage from 2 fiber (+25 health)
- **C** — roast a berry at a lit campfire (+45 hunger)
- **P / Esc** — pause · **Space** — start / restart

## Features

- **Day/night cycle** — dawn, bright days, orange dusk, cold dark nights with
  drifting fog and firelight cutting through the dark.
- **Survival vitals** — health, hunger and warmth bars. Hunger drains all day;
  warmth drains at night unless you stand by a fire or in a shelter. Starving
  or freezing costs health; being fed and warm slowly heals you.
- **Gathering** — chop trees for wood and fiber, mine rocks for stone, pick
  berry bushes for food. Nodes regrow over time.
- **Building** — campfire (warmth + light), shelter (warmth + healing),
  spike wall (hurts wolves that push through), and the signal pyre.
- **Threats** — wolves spawn at night, chase you, and gnaw at your campfire if
  they reach it first.
- **Crafting** — bandages from fiber, roasted berries at the fire.
- **Win / lose** — survive 5 days and light the signal pyre to win; starve,
  freeze, or be slain by wolves and the hollow keeps you.
- **Sound** — all effects are synthesised with WebAudio (no audio files).
- **Deterministic screenshots** — `?shot=start|play|end&seed=1` stages each
  scene from the real game rules (see `shots.json`).

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Files

- `game/` — the whole game (static files, ES modules under `game/src/`)
- `screenshots/` — 1-start.jpg, 2-play.jpg, 3-end.jpg
- `main.ts` — hands the entry in (copies `game/` + `screenshots/` to `/output`)
