// Survey contract (set in galaxy.js): chart 12 systems and recover 3 Ark
// beacons in 90 cycles. Warp range caps each jump; distance sets fuel cost.
// Scan quality sets data yield, and anomaly leads tell you where to land.
// Surface hazards drain battery and scar the hull; return to bank the haul.
// Trade fuel, repairs and cargo against five upgrades to reach farther.
// Pure game rules: the UI and Node tests call the same functions.

import { generateGalaxy, laneDistance } from './galaxy.js';
import { rngFor } from './rng.js';

export const UPGRADES = [
  { id: 'scanner', name: 'Scanner Array', desc: 'Wider scan sweet spot, richer scan data', max: 3, base: 60 },
  { id: 'engine', name: 'Ion Engine', desc: 'Longer warp range, cheaper jumps', max: 3, base: 70 },
  { id: 'cargo', name: 'Cargo Hold', desc: 'Carry more alloys and data cores', max: 3, base: 50 },
  { id: 'rover', name: 'Rover Battery', desc: 'Longer surface expeditions', max: 3, base: 45 },
  { id: 'plating', name: 'Hull Plating', desc: '+25 max hull per level', max: 3, base: 65 },
];

export const PRICES = { fuelPerUnit: 1.6, repairPerUnit: 1.2, alloySell: 9, dataSell: 14 };

export function createRun(seed) {
  const galaxy = generateGalaxy(seed);
  const home = galaxy.systems[galaxy.homeIndex];
  return {
    seed,
    galaxy,
    rng: rngFor(seed, 'events'),
    screen: 'title',
    systemIndex: home.index,
    cycles: 0,
    fuel: 120,
    fuelMax: 160,
    hull: 100,
    hullMax: 100,
    credits: 120,
    alloys: 0,
    data: 0,
    cargoMax: 24,
    upgrades: { scanner: 0, engine: 0, cargo: 0, rover: 0, plating: 0 },
    chartedCount: 1,
    beaconsFound: 0,
    planetsScanned: 0,
    landings: 0,
    log: [],
    pendingEvent: null,
    over: null,
    stats: { warps: 0, scans: 0, scansPerfect: 0, nodesCollected: 0, eventsSeen: 0 },
  };
}

export function addLog(run, text, kind = 'info') {
  run.log.push({ cycle: run.cycles, text, kind });
  if (run.log.length > 80) run.log.shift();
}

export function warpRange(run) {
  return 430 + run.upgrades.engine * 90;
}

export function warpCost(run, from, to) {
  const d = laneDistance(from, to);
  const efficiency = 1 - run.upgrades.engine * 0.12;
  return Math.max(4, Math.round((d / 14) * efficiency));
}

export function canWarp(run, toIndex) {
  const from = run.galaxy.systems[run.systemIndex];
  const to = run.galaxy.systems[toIndex];
  if (!to || toIndex === run.systemIndex) return { ok: false, reason: 'same' };
  if (laneDistance(from, to) > warpRange(run)) return { ok: false, reason: 'range' };
  const cost = warpCost(run, from, to);
  if (run.fuel < cost) return { ok: false, reason: 'fuel', cost };
  return { ok: true, cost };
}

export function reachableSystems(run) {
  return run.galaxy.systems.filter((s) => canWarp(run, s.index).ok);
}

export function doWarp(run, toIndex) {
  const check = canWarp(run, toIndex);
  if (!check.ok) return check;
  const to = run.galaxy.systems[toIndex];
  run.fuel -= check.cost;
  run.cycles += 1;
  run.stats.warps += 1;
  run.systemIndex = toIndex;
  const firstVisit = !to.visited;
  to.visited = true;
  if (!to.charted) {
    to.charted = true;
    run.chartedCount += 1;
    addLog(run, `Charted ${to.name} (${to.star.label}). ${to.planets.length} worlds on scope.`, 'discovery');
  } else if (firstVisit) {
    addLog(run, `Arrived at ${to.name}.`, 'info');
  }
  maybeEvent(run);
  checkEnd(run);
  return { ok: true, cost: check.cost, firstVisit };
}

// A scan is scored 0..1 by how close the reticle stops to the sweet spot.
// Quality scales the data yield and whether surface nodes are pinpointed.
export function scanSweetSpot(run) {
  return 0.16 + run.upgrades.scanner * 0.07;
}

export function doScan(run, planet, quality) {
  planet.scanned = true;
  planet.scanQuality = Math.max(planet.scanQuality, quality);
  run.planetsScanned += 1;
  run.stats.scans += 1;
  const perfect = quality >= 0.92;
  if (perfect) run.stats.scansPerfect += 1;
  const dataGain = Math.round((2 + quality * 5) * (1 + run.upgrades.scanner * 0.25));
  const room = Math.max(0, run.cargoMax - run.alloys - run.data);
  const gained = Math.min(room, dataGain);
  run.data += gained;
  const hazardText = planet.hazard === 'calm' ? 'surface calm' : `${planet.hazard} hazard`;
  addLog(
    run,
    `Scanned ${planet.name} (${planet.typeLabel}): ${hazardText}, ${planet.richness} resource nodes${planet.anomaly ? ', ANOMALY signal' : ''}. +${gained} data.`,
    planet.anomaly ? 'discovery' : 'info',
  );
  checkEnd(run);
  return { dataGain: gained, perfect };
}

// Surface expedition outcome: nodes collected by the rover convert to the
// planet's rich resource; hazards bite hull or battery. `collected` and
// `hazardHits` come from the rover mini-game (or the tests).
export function finishExpedition(run, planet, collected, hazardHits) {
  planet.landed = true;
  run.landings += 1;
  run.stats.nodesCollected += collected;
  const perNode = planet.rich === 'alloys' ? 3 : planet.rich === 'data' ? 2 : 10;
  const room = Math.max(0, run.cargoMax - run.alloys - run.data);
  let gained = 0;
  if (planet.rich === 'volatiles') {
    gained = Math.min(run.fuelMax - run.fuel, collected * perNode);
    run.fuel += gained;
  } else if (planet.rich === 'alloys') {
    gained = Math.min(room, collected * perNode);
    run.alloys += gained;
  } else {
    gained = Math.min(room, collected * perNode);
    run.data += gained;
  }
  let hullLoss = 0;
  if (hazardHits > 0) {
    hullLoss = hazardHits * (planet.hazard === 'radiation' ? 7 : planet.hazard === 'storms' ? 5 : 4);
    run.hull = Math.max(0, run.hull - hullLoss);
  }
  let beacon = false;
  if (planet.beacon && collected > 0) {
    planet.beacon = false;
    beacon = true;
    run.beaconsFound += 1;
    addLog(run, `ARK BEACON recovered on ${planet.name}! (${run.beaconsFound}/3)`, 'beacon');
  }
  const resourceName = planet.rich === 'volatiles' ? 'fuel' : planet.rich;
  addLog(
    run,
    `Rover returned from ${planet.name}: ${collected} nodes, +${gained} ${resourceName}${hullLoss ? `, hull -${hullLoss}` : ''}.`,
    beacon ? 'beacon' : 'info',
  );
  checkEnd(run);
  return { gained, hullLoss, beacon };
}

export function lootSite(run, planet, site) {
  if (site.looted) return { ok: false };
  site.looted = true;
  const room = Math.max(0, run.cargoMax - run.alloys - run.data);
  let gained = 0;
  if (site.yield === 'volatiles') {
    gained = Math.min(run.fuelMax - run.fuel, 18);
    run.fuel += gained;
  } else if (site.yield === 'alloys') {
    gained = Math.min(room, 6);
    run.alloys += gained;
  } else {
    gained = Math.min(room, 5);
    run.data += gained;
  }
  addLog(run, `Salvaged ${site.label} on ${planet.name}: +${gained} ${site.yield === 'volatiles' ? 'fuel' : site.yield}.`, 'discovery');
  return { ok: true, gained };
}

export function upgradeCost(run, id) {
  const def = UPGRADES.find((u) => u.id === id);
  const level = run.upgrades[id];
  if (level >= def.max) return null;
  return Math.round(def.base * (1 + level * 0.9));
}

export function buyUpgrade(run, id) {
  const cost = upgradeCost(run, id);
  if (cost === null) return { ok: false, reason: 'maxed' };
  if (run.credits < cost) return { ok: false, reason: 'credits', cost };
  run.credits -= cost;
  run.upgrades[id] += 1;
  if (id === 'cargo') run.cargoMax += 14;
  if (id === 'plating') {
    run.hullMax += 25;
    run.hull += 25;
  }
  const def = UPGRADES.find((u) => u.id === id);
  addLog(run, `Installed ${def.name} Mk ${run.upgrades[id]}.`, 'info');
  return { ok: true, cost };
}

export function sellCargo(run) {
  const gained = run.alloys * PRICES.alloySell + run.data * PRICES.dataSell;
  run.credits += gained;
  run.alloys = 0;
  run.data = 0;
  if (gained > 0) addLog(run, `Sold survey cargo for ${gained} credits.`, 'info');
  return gained;
}

export function buyFuel(run, units) {
  const want = Math.max(0, Math.min(units, run.fuelMax - run.fuel));
  const cost = Math.ceil(want * PRICES.fuelPerUnit);
  if (run.credits < cost) return { ok: false, reason: 'credits', cost };
  run.credits -= cost;
  run.fuel += want;
  return { ok: true, units: want, cost };
}

export function repairHull(run) {
  const missing = run.hullMax - run.hull;
  const cost = Math.ceil(missing * PRICES.repairPerUnit);
  if (missing <= 0) return { ok: false, reason: 'full' };
  if (run.credits < cost) return { ok: false, reason: 'credits', cost };
  run.credits -= cost;
  run.hull = run.hullMax;
  addLog(run, 'Hull patched to full at the dockyard.', 'info');
  return { ok: true, cost };
}

const EVENTS = [
  {
    id: 'storm',
    title: 'Ion storm crossing',
    text: 'A charged front sits across the lane. Ride it out or burn fuel to skirt it?',
    choices: [
      { label: 'Ride it out', apply(run) { run.hull = Math.max(0, run.hull - 9); return 'The storm scourged the hull (-9) but the lane held.'; } },
      { label: 'Skirt it (-8 fuel)', apply(run) { run.fuel = Math.max(0, run.fuel - 8); return 'A wide, safe arc around the front.'; } },
    ],
  },
  {
    id: 'derelict',
    title: 'Drifting derelict',
    text: 'A silent hauler tumbles nearby, cargo pods still sealed. Board it?',
    choices: [
      { label: 'Board and salvage', apply(run) { const g = Math.min(Math.max(0, run.cargoMax - run.alloys - run.data), 5); run.alloys += g; return `Cut free ${g} alloy ingots from the pods.`; } },
      { label: 'Log and move on', apply(run) { run.data = Math.min(run.cargoMax, run.data + 2); return 'Logged its drift for the charts (+2 data).'; } },
    ],
  },
  {
    id: 'comet',
    title: 'Comet tail',
    text: 'An icy comet crosses ahead. The scoop can skim volatiles from its tail.',
    choices: [
      { label: 'Scoop the tail', apply(run) { const g = Math.min(run.fuelMax - run.fuel, 16); run.fuel += g; return `Scooped +${g} fuel from the tail.`; } },
      { label: 'Keep course', apply() { return 'The comet slides past, beautiful and useless.'; } },
    ],
  },
];

export function maybeEvent(run) {
  if (run.pendingEvent || run.over) return null;
  if (run.rng() > 0.3) return null;
  const event = EVENTS[Math.floor(run.rng() * EVENTS.length)];
  run.pendingEvent = event;
  run.stats.eventsSeen += 1;
  return event;
}

export function resolveEvent(run, choiceIndex) {
  const event = run.pendingEvent;
  if (!event) return null;
  const choice = event.choices[choiceIndex] ?? event.choices[0];
  const outcome = choice.apply(run);
  run.pendingEvent = null;
  addLog(run, `${event.title}: ${outcome}`, 'event');
  checkEnd(run);
  return outcome;
}

export function contractProgress(run) {
  const c = run.galaxy.contract;
  return {
    charted: run.chartedCount,
    chartTarget: c.chartTarget,
    beacons: run.beaconsFound,
    beaconTarget: c.beaconTarget,
    cyclesLeft: c.cycleLimit - run.cycles,
  };
}

export function checkEnd(run) {
  if (run.over) return run.over;
  const c = run.galaxy.contract;
  if (run.chartedCount >= c.chartTarget && run.beaconsFound >= c.beaconTarget) {
    run.over = { win: true, reason: 'contract' };
    addLog(run, 'Contract complete: the sector is charted and the Ark beacons sing again.', 'beacon');
    return run.over;
  }
  if (run.hull <= 0) {
    run.over = { win: false, reason: 'hull' };
    return run.over;
  }
  if (run.cycles >= c.cycleLimit) {
    run.over = { win: false, reason: 'deadline' };
    return run.over;
  }
  // Stranded: cannot afford any warp and the current system offers no
  // fuel (no starbase, no unscanned volatile source left to harvest).
  const here = run.galaxy.systems[run.systemIndex];
  const canMove = run.galaxy.systems.some((s) => canWarp(run, s.index).ok);
  const localFuel = here.starbase || here.planets.some((p) => p.rich === 'volatiles' && !p.landed);
  if (!canMove && !localFuel) {
    run.over = { win: false, reason: 'stranded' };
    return run.over;
  }
  return null;
}

export function scoreRun(run) {
  const p = contractProgress(run);
  let score = run.chartedCount * 120 + run.beaconsFound * 500 + run.planetsScanned * 35 + run.landings * 60;
  score += run.stats.scansPerfect * 25 + run.stats.nodesCollected * 12;
  score += Math.round(run.credits / 2) + run.hull;
  if (run.over?.win) score += 800 + p.cyclesLeft * 8;
  return score;
}
