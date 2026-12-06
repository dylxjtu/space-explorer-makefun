// Frozen press views: late-contract routing, scan payoff, a low-battery
// expedition, and a starbase upgrade. These fixtures never run in live play.
import { addLog, buyUpgrade, canWarp, doScan, finishExpedition } from './state.js';
import { mapToScreen } from './render.js';

const SHOT_TIME = 14.25;
const LATE_CYCLE = 72;

function beaconWorlds(run) {
  return run.galaxy.systems.flatMap((system) => system.planets.filter((planet) => planet.beacon)
    .map((planet) => ({ system, planet })));
}

function stageContract(run, here, lead, extra) {
  const recoveries = beaconWorlds(run).filter(({ planet }) => planet !== lead.planet);
  const known = new Set([run.galaxy.homeIndex, here.index, lead.system.index, extra?.index,
    ...recoveries.map(({ system }) => system.index)].filter(Number.isInteger));
  const nearby = [...run.galaxy.systems].sort((a, b) =>
    Math.hypot(a.x - here.x, a.y - here.y) - Math.hypot(b.x - here.x, b.y - here.y));
  for (const system of nearby) if (known.size < 9) known.add(system.index);
  for (const system of run.galaxy.systems) system.charted = system.visited = known.has(system.index);
  run.chartedCount = known.size;
  run.systemIndex = here.index;
  run.fuel = run.fuelMax;
  run.cycles = LATE_CYCLE - 6;
  for (const { planet } of recoveries) {
    doScan(run, planet, 0.93);
    finishExpedition(run, planet, 2, 0);
  }
  Object.assign(run, { cycles: LATE_CYCLE, fuel: 41, hull: 68, credits: 214, alloys: 6, data: 5, log: [] });
  addLog(run, 'Ark beacon #2 secured', 'beacon');
  addLog(run, 'Rover haul: +30 fuel', 'info');
  addLog(run, 'Ion storm: hull −9', 'event');
}

function pickCoverRoute(run) {
  // At stock range, two in-range jumps can straddle a tight fuel budget
  // only below ~31 units. Use real prices rather than hand-labeling lanes.
  run.fuel = 22;
  const options = [];
  for (const lead of beaconWorlds(run)) {
    const bp = mapToScreen(lead.system.x, lead.system.y);
    if (bp.x < 170 || bp.x > 800 || bp.y < 230 || bp.y > 555) continue;
    for (const here of run.galaxy.systems) {
      run.systemIndex = here.index;
      const blocked = canWarp(run, lead.system.index);
      const hp = mapToScreen(here.x, here.y);
      if (blocked.reason !== 'fuel' || hp.x < 160 || hp.x > 770 || hp.y < 250 || hp.y > 540) continue;
      for (const stop of run.galaxy.systems) {
        const jump = canWarp(run, stop.index);
        const sp = mapToScreen(stop.x, stop.y);
        if (!jump.ok || sp.y < 200 || sp.y > 570 || sp.x < 130 || sp.x > 820) continue;
        const separation = Math.hypot(sp.x - bp.x, sp.y - bp.y);
        const score = (stop.starbase ? 210 : 0) + Math.min(separation, 330)
          - Math.hypot(hp.x - 480, hp.y - 390) * 0.65 - Math.max(0, 85 - Math.hypot(sp.x - hp.x, sp.y - hp.y)) * 3;
        options.push({ lead, here, stop, score });
      }
    }
  }
  return options.sort((a, b) => b.score - a.score)[0];
}

export function stageShot(name, api) {
  api.newRun();
  const run = api.getRun();
  const { ui } = api;
  ui.frozenTime = SHOT_TIME;
  const home = run.galaxy.systems[run.galaxy.homeIndex];
  const cover = pickCoverRoute(run);
  const lead = cover?.lead ?? beaconWorlds(run)[0];

  if (name === 'map') {
    const here = cover?.here ?? home;
    stageContract(run, here, lead, cover?.stop);
    run.fuel = 22;
    doScan(run, lead.planet, 0.95);
    run.log.pop();
    addLog(run, 'Final Ark signal located', 'discovery');
    ui.screen = 'map';
    ui.hoverSystem = cover?.stop.index ?? -1;
    ui.routeFocus = { detour: cover?.stop.index, beacon: lead.system.index };
  }

  if (name === 'scan' || name === 'rover') {
    stageContract(run, lead.system, lead);
    api.enterSystem();
    const planet = lead.planet;
    ui.selectedPlanet = planet.id;
    if (name === 'scan') {
      run.upgrades.scanner = 1;
      const quality = 0.95;
      const { dataGain } = doScan(run, planet, quality);
      ui.scanResult = { planet, quality, dataGain, started: SHOT_TIME - 0.6 };
      ui.scanCloseup = true;
      Object.assign(ui.ship, { x: 827, y: 410, angle: -2.85, thrust: 1,
        trail: [{ x: 1055, y: 502 }, { x: 983, y: 473 }, { x: 902, y: 439 }, { x: 827, y: 410 }] });
    } else {
      // Dress a volatile expedition to fit the painted canyon. The tally,
      // pickups and hazard renderer still read the real rover state.
      Object.assign(planet, { richness: 4, rich: 'volatiles', hazard: 'storms' });
      doScan(run, planet, 0.95);
      api.startRover(planet);
      const scene = ui.rover;
      scene.nodes.forEach((node, i) => { node.x = [270, 420, 615, 1015][i]; node.taken = i < 3; });
      scene.hazards.forEach((hazard, i) => { hazard.x = [376, 845][i]; });
      Object.assign(scene, { collected: 3, x: 610, vx: -120, battery: 18, beaconX: 1105, justCollected: true,
        particles: [{ x: 662, y: 544, r: 6, life: 0.55 }, { x: 679, y: 538, r: 4, life: 0.32 }] });
      ui.message = '';
      addLog(run, 'Third fuel node collected · Cargo banks on return', 'discovery');
    }
  }

  if (name === 'shop') {
    stageContract(run, home, lead);
    Object.assign(run, { credits: 520, alloys: 10, data: 12 });
    buyUpgrade(run, 'engine');
    buyUpgrade(run, 'engine');
    api.enterSystem();
    ui.shopOpen = true;
    ui.installedUpgrade = 'engine';
  }
}
