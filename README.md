# Tumbleworks

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/competitions/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/nonicon/Tumbleworks/rank.svg)](https://make.fun/competitions/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/nonicon/Tumbleworks/reward.svg)](https://make.fun/competitions/best-physics-sandbox-game-20261129-0300)

Tumbleworks is an original 2D physics sandbox game that runs entirely from
static files — no build step, no network requests, no libraries. It ships a
custom rigid-body engine (circles and convex boxes, gravity, contact solving,
pin / rope / spring / weld joints, sleep) written from scratch for this game.

## Play

Serve `game/` with any static server, or run `node serve.ts` and open
http://localhost:8080. Play with mouse and keyboard.

- **Sandbox** — a free-play scene with a wooden castle, a cart, a glass pane,
  TNT and loose balls. Build, then smash.
- **Tower Takedown** — launch wrecking balls and knock down at least 70% of
  the tower.
- **Bridge the Gap** — span the ravine with planks and roll the crate to the
  flag.
- **Catapult** — drop the metal weight on the arm and land the payload on the
  landing pad.

## Tools

Grab and drag any part; spawn boxes and balls in seven materials
(wood, stone, rubber, ice, glass, metal, balloon); place TNT; connect parts
with rope, pin, spring and weld joints; launch wrecking balls; erase loose
parts. Rubber bounces, ice slides, glass shatters on a hard knock, balloons
float, and metal hits hard.

Keys: `1`–`4` switch challenges, `Space` pauses, `G` grab, `B` box, `T` TNT.

## How it is built

| File | Job |
| --- | --- |
| `game/index.html` | Page and toolbar (challenges, tools, materials, stats) |
| `game/src/main.js` | Browser entry: game loop, input, screenshot staging |
| `game/src/physics.js` | Rigid-body engine: contacts, solver, joints, sleep |
| `game/src/world.js` | Game state, challenge scenes, scoring, explosions |
| `game/src/render.js` | Canvas drawing: materials, joints, markers, effects |
| `game/src/tools.js` | Pointer tools: grab, spawn, joints, erase |
| `game/src/shots.js` | Screenshot staging for the four cover scenes |
| `game/src/audio.js` | Procedural WebAudio sound effects |
| `game/src/particles.js` | Impact, explosion and confetti particles |
| `game/src/config.js` | Field size, step and material properties |

Screenshots are taken from the game itself with `?shot=cover|bridge|vehicle|blast`.

## License

MIT — see [LICENSE](LICENSE).
