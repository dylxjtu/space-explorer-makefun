# Starfall Surveyor — entry report

A complete, original space-exploration game for the make.fun bounty
"Make the best space exploration game"
(`best-space-exploration-game-20261204-1200`). Everything is
procedural: no assets, no network, seeded RNG (default seed 42, so
screenshots and runs are reproducible).

## The game

You captain the survey ship **SSV Starfall Surveyor** under a survey
contract: **chart 12 star systems and recover 3 lost Ark beacons
within 90 cycles**. The galaxy holds 26 procedurally placed systems
joined by warp lanes; fuel cost grows with distance and your warp
range caps each jump, so routing is a real decision. Systems hold
2–5 planets of six types (temperate, jungle, desert, ice, ocean,
gas giant) and sometimes a survey site (derelict freighter, silent
relay, ice-mining hulk, comet cache).

Core loop, each step feeding the next:

1. **Star map** — pick a destination lane; green lanes are in range.
   Warping burns fuel, advances one cycle, charts the system, and
   may trigger a lane event (ion storm, drifting wreck, comet tail)
   with a two-way choice.
2. **System view** — fly the ship with thrust and drift (WASD /
   arrows). Approach a planet and scan it: a three-pass timing
   reticle where stopping inside the green band sets scan quality,
   which sets data yield and how many resource nodes the scan
   reveals. A strong anomaly signal means an Ark beacon may be
   buried there — one of three, hidden among decoy anomalies.
3. **Rover expedition** — land on a scanned world and drive the
   rover along the surface collecting gold resource nodes before
   the battery dies. Hazard zones (radiation, storms, quakes) drain
   the battery faster and damage the hull. Collecting a node on an
   anomaly world recovers its Ark beacon. Running the battery dry
   means an emergency recall that forfeits half the haul.
4. **Starbase** — sell alloys and data cores, refuel, repair, and
   buy five three-level upgrades (scanner array, ion engine, cargo
   hold, rover battery, hull plating).
5. **Ship's log** — every chart, scan, expedition, event and beacon
   is written to the journal with its cycle number; the latest
   entry runs as a ticker.

**Win:** chart 12 systems and recover all 3 beacons. **Lose:** hull
reaches zero, you are stranded (no fuel and no local volatile
source), or the 90-cycle contract expires. The end screen grades
the run (score from charting, beacons, cargo value, hull and
cycles to spare). Pause/help overlay (H / ?), mute (M), restart
(R), WebAudio-generated sound effects, keyboard + mouse throughout.

## Structure (one job per file)

- `game/index.html` — canvas shell, module entry.
- `game/src/rng.js` — seeded mulberry32 RNG, star/planet names.
- `game/src/galaxy.js` — 26-system galaxy, lanes, beacons, orbits.
- `game/src/state.js` — pure rules: warp/fuel, scans, expeditions,
  economy, upgrades, events, contract win/lose, scoring.
- `game/src/render.js` — all canvas drawing: starfield, nebulae,
  map, planets, ship, rover scene, HUD, log, title/end screens.
- `game/src/input.js` — keyboard/mouse state and hit testing.
- `game/src/audio.js` — WebAudio-synthesised sound effects.
- `game/src/main.js` — screens and the game loop.
- `game/src/shots.js` — deterministic `?shot=` scenes used to take
  the entry screenshots with the game's own renderer.
- `main.ts` — dossier handoff via the kit's `vendor/makefun-game.ts`
  (byte-identical to the kit starter).

## Validation (all run locally, headless Chrome)

- **Logic unit tests** (`tests/test-game.mjs`): **57 passed,
  0 failed** — galaxy shape/connectivity/determinism, warp fuel and
  range rules, scan quality and cargo caps, expedition conversion
  and hazard damage, beacon recovery, site loot, economy and
  upgrade pricing, event resolution, all four win/lose paths, and
  a greedy-pilot full-contract simulation that wins in 16 cycles
  (score 13,733), proving the contract is comfortably achievable
  inside 90 cycles.
- **Browser E2E** (`tools/e2e.mjs`, puppeteer-core +
  chrome-headless-shell, network intercepted to localhost only):
  **17 passed, 0 failed** — title → start → warp and chart → lane
  event resolved by click → system view → keyboard thrust with
  visible drift → scan completed for data → rover node collected →
  resources banked on return → starbase upgrade bought → contract
  completed to the win screen → R restarts. Zero console errors,
  zero external requests.
- **Screenshots** (real renders of the staged `?shot=` scenes,
  1280×720 JPEG, all ≤ 256 KiB): `01-starmap.jpg` (110,820 B,
  cover), `02-scan.jpg` (94,320 B), `03-rover.jpg` (65,779 B),
  `04-starbase.jpg` (85,434 B). Each was visually inspected.
- **Dossier dry run**: `MAKEFUN_OUTPUT_DIR=out node main.ts`
  produces `dossier.json` (561,371 B ≤ 1.5 MiB; text 83,181 B
  ≤ 163,840 B; 9 source files, 4 images, cover index 0); two runs
  are byte-identical. `vendor/makefun-game.ts` sha256 matches the
  kit starter exactly.
