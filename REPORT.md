# Starfall Surveyor — entry report

A complete, original space-exploration game for the make.fun bounty
"Make the best space exploration game"
(`best-space-exploration-game-20261204-1200`). No network, seeded
RNG (default seed 42, so screenshots and runs are reproducible).
Round 1 scored 494,213 (rank 4,537/8,971); the round-2 visual
upgrade reached rank 433/11,434. This final presentation pass
restages every screenshot at late-contract stakes for the final
heat — gameplay, rules and tests are unchanged.

## Final presentation pass

The seeded `?shot=map|scan|rover|shop` fixtures stage a late contract:
9/12 systems charted, 2/3 Ark beacons recovered, 18 cycles left.
They are frozen and separate from live play. This pass does not change
the survey rules, balance, or three painted backdrops.

| View | Staged decision or payoff |
| --- | --- |
| `map` | 22 fuel on board; the cover compares the real cost of an affordable stop with an unaffordable direct jump to the final Ark signal. Enlarged planets, ship, contract counters, and the discovery log frame that choice. |
| `scan` | 95% signal on the remaining Ark world: a planetary close-up, revealed node markers, floating data reward and an anomaly banner. The live game also shows scan results after the third pass. |
| `rover` | Three of four fuel nodes collected with 18 seconds of battery remaining. The rover faces the lander; storm labels, headlight, brighter terrain rim and a tall Ark signal distinguish the return route from the remaining lead. |
| `shop` | Ion Engine level II is marked **Just Installed**. The press-view panel shifts left to expose the painted ring station and docked ship, with 2/3 beacons visible above. |

The dossier outline now leads each game module with its job in the
exploration loop, with the existing contract limits stated at the top
of the rule module. The HTML flight deck and survey status are labeled.

**Final-pass verification (run after the pass, headless Chrome):**
the four screenshots were regenerated from the staged `?shot=`
scenes (1280×720 JPEG: `01-starmap.jpg` 143,877 B cover,
`02-scan.jpg` 151,896 B, `03-rover.jpg` 115,523 B,
`04-starbase.jpg` 173,095 B; all ≤ 256 KiB, zero console
errors) and reviewed at judge size (cover at 768 px, the rest
at ~256 px): the cover's route dilemma, beacon progress and
log read at a glance, and each small cell has one obvious
subject. Logic tests **57 passed, 0 failed**; browser E2E
**17 passed, 0 failed** (title → warp → event → thrust/drift
→ scan → rover → upgrade → win → restart, zero console
errors, zero external requests). Dossier dry run:
`dossier.json` 900,562 B (≤ 1.5 MiB), text 117,489 B
(≤ 163,840 B), two runs byte-identical; `vendor/makefun-game.ts`
unchanged; no network references in `game/`. The figures
below describe the prior revision.

## Prior revision

- **Painted backdrop art** (`game/assets/*.jpg`, loaded with a
  procedural fallback so the game never depends on it):
  `nebula.jpg` (AI-generated teal/violet nebula, 1280×714,
  138,473 B) behind every space view; `surface.jpg` (Gemini
  painting, 1280×714, 165,198 B — alien canyon under a ringed
  gas giant with glowing crystals) behind the rover scene, and
  `station.jpg` (Gemini painting, 1280×714, 210,348 B — a ring
  station with docking arms) behind the starbase shop. Gemini
  surface/station art integrated in this revision; procedural
  starfields, planets and UI render on top, and the rover scene's
  gameplay ground covers the painting's foreground so its painted
  rover never doubles the game's.
- **Richer rendering**: 680-star layered starfield with diffraction
  flares and vignette; planets with atmosphere rims, terminator
  shading, gas-giant rings and red spot, lava cracks, ice caps,
  cloud bands and moons; asteroid belts and ring stations in
  system views; scan beam cone with expanding rings and a
  signal-strength/pass readout; ship engine glow, gradient hull
  and blinking nav lights; star map with glowing lanes, animated
  plotted route, starbase ring icons, anomaly lead markers and
  fuel-price tags; rover scene with layered mountains, crystal
  outcrops, an anomaly light pillar, hazard labels and a rover
  headlight; HUD with resource chips and contract progress bars;
  corner-bracketed sci-fi panels throughout.
- **New screenshots** of the upgraded render (below), staged at
  the most legible moments: six systems charted with a plotted
  route, a scan reticle dead-centre at 95% signal, a rover
  mid-expedition on a jungle world, and the starbase upgrade shop
  over the station exterior.
- **Dossier text sharpened**: source headers now state the
  exploration loop, the meaningful choices, the discovery chain
  and the progression tracks in the judges' terms.

## The game

You captain the survey ship **SSV Starfall Surveyor** under a survey
contract: **chart 12 star systems and recover 3 lost Ark beacons
within 90 cycles**. The galaxy holds 26 procedurally placed systems
joined by warp lanes; fuel cost grows with distance and your warp
range caps each jump, so routing is a real decision. Systems hold
2–5 planets of eight types (temperate, jungle, desert, ice,
ocean, volcanic, barren, gas giant) and sometimes a survey site (derelict freighter, silent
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
  map, planets, ship, rover scene, HUD, log, title/end screens,
  plus the painted-backdrop loader (`game/assets/*.jpg`).
- `game/assets/` — three backdrop paintings (nebula, planet
  surface, station exterior); each is optional at runtime.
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
  1280×720 JPEG, all ≤ 256 KiB): `01-starmap.jpg` (158,747 B,
  cover), `02-scan.jpg` (138,426 B), `03-rover.jpg` (113,222 B),
  `04-starbase.jpg` (114,452 B). Each was visually inspected:
  resource numbers and the discovery log are legible in the map
  and scan shots; the rover shot shows the expedition over the
  Gemini canyon vista with the HUD readable, and the starbase
  shot shows the upgrade shop over the Gemini ring station.
- **Dossier dry run**: `MAKEFUN_OUTPUT_DIR=out node main.ts`
  produces `dossier.json` (816,307 B ≤ 1.5 MiB; text ~110 KiB
  ≤ 163,840 B; 9 source files, 3 asset images, 4 screenshots,
  cover index 0); two runs are byte-identical.
  `vendor/makefun-game.ts` is unchanged (git-clean).
