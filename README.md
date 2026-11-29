# BRIDGEWORKS — 搭一座桥，看它塌。

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/roserosie010820-pixel/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/roserosie010820-pixel/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)

一句话：**搭一座桥，看它塌。**

A complete physics sandbox game that plays offline in a desktop browser. Build bridges
from wood, steel and rope, drive a truck across three widening gaps, or play freely in
the sandbox — and watch it hold, or collapse into pieces.

## How to play

- **Build**: pick a part on the toolbar (1–9, or click), drag on the field to place it.
  The grid snaps your beams; the beams change colour green → yellow → red as they strain.
- **Drive**: press **Space** to send the truck. If the bridge holds, you score stars;
  if it snaps, press **Z** to undo and rebuild.
- **Tools**: wood beam, steel beam, rope, wheel, weight, erase, undo, clear, gravity switch.
- **Modes**: 3 levels (the gaps get wider, the truck gets heavier) + a free sandbox
  (press **S** on the title screen).
- **Keys**: Space drive · P pause · M mute · Z undo · G gravity · R rotate a beam while dragging.

## Physics

Hand-written verlet integration: particles + distance constraints + breakable joints
(bending damage with permanent fatigue) + gravity + ground and beam-segment collision,
fixed 1/60 s steps, seeded determinism (the same seed replays the same collapse).
No physics library, no network requests, no copied code.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Screenshots in `screenshots/` are real frames of the game running in headless Chrome,
staged by `game/src/shots.js` (`?shot=collapse|crossing|build|result&seed=1`).

## Entry

Competition: [best-physics-sandbox-game-20261129-0300](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
on [make.fun](https://make.fun).
