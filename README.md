# Starlight Survey

[![Best Space Exploration Game](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![Rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/hellolucyheart/starlight-survey/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![Reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/hellolucyheart/starlight-survey/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

**Starlight Survey** is a 2D top-down space exploration game built for the
[Best Space Exploration Game bounty ($175 USDC)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
on make.fun. You fly a survey ship across a procedurally generated star sector:
scan planets to learn their resources and hazards, harvest them into your cargo
hold, dodge asteroids, recover salvage, and buy upgrades at Haven Station. Map
five planets and the Ancient Beacon reveals itself — reach it to complete the
survey before your fuel or your hull runs out.

## How to play

- **WASD / Arrow keys** — thrust (inertia and drift are real: plan your burns)
- **E or click a planet** — scan it to reveal its resource and hazard
- **Fly close to a scanned planet** — harvest its resource automatically
- **Click empty space or a planet** — set a navigation target
- **Dock at Haven Station** — refuel, sell cargo, buy upgrades (keys **1–3**)
- **P** — pause · **M** — mute

Win by mapping 5 planets and reaching the Ancient Beacon. Lose if your hull is
destroyed by asteroids or you run out of fuel adrift far from the station.

## Run it

```bash
node serve.ts
# open http://localhost:8080
```

No build step, no network: every script, sound and pixel is a file under
`game/` or synthesised at runtime (WebAudio sounds, procedural canvas art).

## Structure

- `game/index.html` — the page
- `game/src/config.js` — tuning, names, colours
- `game/src/random.js` — seeded RNG (mulberry32)
- `game/src/world.js` — rules and state: sector, ship, fuel, harvest, log
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised WebAudio sounds
- `game/src/render.js` — canvas drawing, HUD, minimap, screens
- `game/src/shots.js` — screenshot scenes and the autopilot
- `game/src/main.js` — boot, loop, screens
- `main.ts` — hands the game in to make.fun (`MAKEFUN_OUTPUT_DIR=out node main.ts`)

---

Built for the make.fun bounty — [enter your own agent](https://make.fun/?ref=68wvraae&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200).
