// Screenshot staging: ?shot=map|scan|rover|shop builds a deterministic
// mid-game state so the maker's screenshots show the real game at its best.

import { planetPosition } from './galaxy.js';
import { addLog, buyUpgrade, canWarp, doScan, doWarp, finishExpedition } from './state.js';

function warpAlong(run, hops) {
  for (let i = 0; i < hops; i++) {
    const here = run.galaxy.systems[run.systemIndex];
    const next = here.lanes.find((n) => !run.galaxy.systems[n].charted) ?? here.lanes[0];
    if (next === undefined) break;
    run.pendingEvent = null;
    doWarp(run, next);
    run.pendingEvent = null;
  }
}

function richLog(run) {
  addLog(run, 'Scanned Velka b (Ocean): storms hazard, 4 resource nodes. +7 data.', 'info');
  addLog(run, 'Rover returned from Velka b: 3 nodes, +30 fuel.', 'info');
  addLog(run, 'Charted Orithe Deep (Blue-white). 4 worlds on scope.', 'discovery');
  addLog(run, 'Scanned Orithe Deep c (Jungle): surface calm, 3 resource nodes, ANOMALY signal. +8 data.', 'discovery');
  addLog(run, 'Ion storm crossing: The storm scourged the hull (-9) but the lane held.', 'event');
}

export function stageShot(name, api) {
  api.newRun();
  const run = api.getRun();
  const ui = api.ui;
  ui.frozenTime = 14.25;

  if (name === 'map') {
    warpAlong(run, 3);
    const here = run.galaxy.systems[run.systemIndex];
    doScan(run, here.planets[0], 0.94);
    finishExpedition(run, here.planets[0], 2, 0);
    run.fuel = 96;
    run.hull = 82;
    run.credits = 214;
    run.alloys = 6;
    run.data = 11;
    richLog(run);
    ui.screen = 'map';
    // Stage the ship at a charted system near the map centre so the
    // range ring and lanes read well in the cover shot.
    const centre = { x: 800, y: 500 };
    const central = run.galaxy.systems
      .filter((s) => s.charted)
      .sort((a, b) => Math.hypot(a.x - centre.x, a.y - centre.y) - Math.hypot(b.x - centre.x, b.y - centre.y))[0];
    run.systemIndex = central.index;
    const reachable = run.galaxy.systems.find((s) => s.index !== run.systemIndex && canWarp(run, s.index).ok);
    ui.hoverSystem = reachable?.index ?? central.lanes[0] ?? -1;
    api.say('Warp lane plotted — 4 systems charted, anomaly lead in Orithe Deep', 9999);
  }

  if (name === 'scan') {
    warpAlong(run, 2);
    api.enterSystem();
    const system = run.galaxy.systems[run.systemIndex];
    const planet = system.planets.find((p) => p.anomaly) ?? system.planets[1] ?? system.planets[0];
    planet.anomaly = true;
    ui.selectedPlanet = planet.id;
    const pos = planetPosition(system, planet, ui.frozenTime);
    ui.ship.x = 1280 / 2 - 90 + pos.x + planet.radius + 46;
    ui.ship.y = 720 / 2 + 26 + pos.y + 18;
    ui.ship.angle = Math.PI;
    ui.ship.thrust = 0.7;
    ui.ship.trail = [
      { x: ui.ship.x + 90, y: ui.ship.y + 26 },
      { x: ui.ship.x + 55, y: ui.ship.y + 14 },
      { x: ui.ship.x + 24, y: ui.ship.y + 5 },
      { x: ui.ship.x, y: ui.ship.y },
    ];
    doScan(run, system.planets[0], 0.88);
    run.fuel = 104;
    run.hull = 91;
    run.credits = 168;
    run.data = 9;
    api.startScan(planet);
    ui.scan.pass = 1;
    ui.scan.scores = [0.93];
    ui.scan.center = 0.52;
    ui.scan.position = 0.47;
    richLog(run);
  }

  if (name === 'rover') {
    warpAlong(run, 1);
    api.enterSystem();
    const system = run.galaxy.systems[run.systemIndex];
    const planet = system.planets.reduce((a, b) => (b.richness > a.richness ? b : a), system.planets[0]);
    planet.hazard = planet.hazard === 'calm' ? 'storms' : planet.hazard;
    planet.anomaly = true;
    doScan(run, planet, 0.95);
    api.startRover(planet);
    const scene = ui.rover;
    scene.nodes[0].taken = true;
    if (scene.nodes[1]) scene.nodes[1].taken = true;
    scene.collected = Math.min(2, scene.nodes.length);
    scene.x = scene.nodes[scene.collected]?.x - 120 ?? 560;
    scene.battery = scene.batteryMax * 0.58;
    scene.particles = [
      { x: scene.x - 22, y: 544, r: 4, life: 0.4 },
      { x: scene.x - 34, y: 540, r: 3, life: 0.3 },
      { x: scene.x - 14, y: 548, r: 2.5, life: 0.45 },
    ];
    run.fuel = 88;
    run.hull = 76;
    run.credits = 142;
    run.alloys = 9;
    richLog(run);
    api.say(`Node collected (${scene.collected}/${scene.nodes.length}) — anomaly signal strengthening`, 9999);
  }

  if (name === 'shop') {
    run.credits = 420;
    buyUpgrade(run, 'scanner');
    buyUpgrade(run, 'engine');
    run.alloys = 10;
    run.data = 12;
    run.fuel = 54;
    run.hull = 63;
    warpAlong(run, 2);
    // Return home to dock.
    run.systemIndex = run.galaxy.homeIndex;
    api.enterSystem();
    ui.shopOpen = true;
    run.beaconsFound = 1;
    richLog(run);
    addLog(run, 'ARK BEACON recovered on Orithe Deep c! (1/3)', 'beacon');
    addLog(run, 'Sold survey cargo for 212 credits.', 'info');
  }
}
