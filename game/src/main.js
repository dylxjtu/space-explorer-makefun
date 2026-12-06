// Starfall Surveyor — a space exploration game (main loop and screens).
//
// You pilot the survey ship SSV Starfall Surveyor under a contract:
// chart 12 star systems and recover 3 lost Ark beacons within 90
// cycles. The exploration loop: plot warps across a star map of
// connected lanes (every jump burns fuel and can trigger an event),
// fly each system in real time, scan its planets with a three-pass
// timing minigame (better stops = richer data), then land a rover to
// harvest resource nodes against a draining battery and surface
// hazards. Meaningful choices throughout: which lane to risk with
// limited fuel, which planets are worth a scan or a landing, when to
// retreat to the lander, and how to spend credits at starbases —
// fuel, repairs, cargo sales, or five upgrade tracks (scanner, ion
// engine, cargo hold, rover battery, hull plating) that widen the
// frontier you can reach. Discoveries drive the run: anomaly signals
// pinpoint Ark beacons, derelict sites pay out alloys, and every
// finding lands in the ship's log. Hull or fuel at zero ends the
// survey; a finished contract scores the run. Every galaxy is seeded
// (?seed=N), so runs are reproducible and replayable.
//
// Screens: title → star map → system view → rover expeditions →
// starbase shop → contract win/lose. Keyboard + mouse; M mutes.

import { createInput, hitBox } from './input.js';
import { planetPosition } from './galaxy.js';
import {
  UPGRADES, addLog, buyFuel, buyUpgrade, canWarp, createRun, doScan, doWarp,
  finishExpedition, lootSite, repairHull, resolveEvent, scanSweetSpot,
  scoreRun, sellCargo, upgradeCost,
} from './state.js';
import {
  COLORS, H, W, button, drawArtCover, drawBackdrop, drawEndScreen, drawHud, drawLogPanel,
  drawPlanet, drawRoverScene, drawScanOverlay, drawScanResult, drawShip, drawStarMap, drawStation, drawSystemView, drawTitle,
  loadArt, makeStarfield, mapToScreen, panel, roundRect, wrapText,
} from './render.js';
import { initAudio, sfx, toggleMute } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 42);
const shotMode = params.get('shot');

makeStarfield(seed);
loadArt();
let run = createRun(seed);
const ui = {
  mouse: input.mouse,
  screen: 'title',
  hoverSystem: -1,
  selectedPlanet: null,
  ship: { x: W / 2 - 90, y: H / 2 + 160, vx: 0, vy: 0, angle: -Math.PI / 2, thrust: 0, trail: [] },
  scan: null,
  scanResult: null,
  rover: null,
  shopOpen: false,
  helpOpen: false,
  message: '',
  messageUntil: 0,
  warpAnim: 0,
  finalScore: 0,
  frozenTime: null,
  buttons: [],
};

function say(text, seconds = 3.2) {
  ui.message = text;
  ui.messageUntil = performance.now() / 1000 + seconds;
}

function systemHere() {
  return run.galaxy.systems[run.systemIndex];
}

function selectedPlanet() {
  if (!ui.selectedPlanet) return null;
  return systemHere().planets.find((p) => p.id === ui.selectedPlanet) ?? null;
}

function enterSystem() {
  ui.screen = 'system';
  ui.ship.x = W / 2 - 90;
  ui.ship.y = H / 2 + 170;
  ui.ship.vx = 0;
  ui.ship.vy = 0;
  ui.ship.trail = [];
  ui.selectedPlanet = systemHere().planets[0]?.id ?? null;
  ui.scanResult = null;
}

function startScan(planet) {
  ui.scanResult = null;
  ui.scan = {
    planet,
    position: 0,
    dir: 1,
    center: 0.5,
    sweet: scanSweetSpot(run),
    pass: 0,
    scores: [],
    speed: 0.85,
  };
  sfx.scanTick();
}

function stopScanPass() {
  const scan = ui.scan;
  const dist = Math.abs(scan.position - scan.center);
  const quality = Math.max(0, Math.min(1, 1 - dist / 0.3));
  scan.scores.push(quality);
  if (quality > 0.85) sfx.scanGood();
  else if (quality < 0.35) sfx.scanMiss();
  else sfx.scanTick();
  scan.pass += 1;
  if (scan.pass >= 3) {
    const avg = scan.scores.reduce((a, b) => a + b, 0) / scan.scores.length;
    const result = doScan(run, scan.planet, avg);
    if (result.perfect) sfx.scanPerfect();
    ui.scanResult = { planet: scan.planet, quality: avg, dataGain: result.dataGain, started: performance.now() / 1000 };
    ui.scan = null;
  } else {
    scan.position = scan.pass % 2 === 0 ? 0 : 1;
    scan.dir = scan.pass % 2 === 0 ? 1 : -1;
    scan.speed += 0.35;
    scan.center = 0.3 + Math.random() * 0.4;
  }
}

function startRover(planet) {
  const rng = (n) => {
    const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const nodes = [];
  for (let i = 0; i < planet.richness; i++) {
    nodes.push({ x: 220 + rng(i + 1) * (W - 340), y: 536, taken: false });
  }
  nodes.sort((a, b) => a.x - b.x);
  const hazards = [];
  if (planet.hazard !== 'calm') {
    for (let i = 0; i < 2; i++) hazards.push({ x: 320 + rng(i + 11) * (W - 520), r: 46 + rng(i + 21) * 30, kind: planet.hazard, cooldown: 0 });
  }
  ui.rover = {
    planet,
    seed: rng(3) * 10,
    x: 130,
    vx: 0,
    battery: 42 + run.upgrades.rover * 16,
    batteryMax: 42 + run.upgrades.rover * 16,
    nodes,
    hazards,
    collected: 0,
    hazardHits: 0,
    landerX: 130,
    particles: [],
    done: false,
  };
  ui.screen = 'rover';
  say(`Rover away on ${planet.name}. Collect nodes, mind the ${planet.hazard} zones, get back to the lander.`, 4.5);
}

function endRover(recalled) {
  const scene = ui.rover;
  const collected = recalled ? Math.floor(scene.collected / 2) : scene.collected;
  const result = finishExpedition(run, scene.planet, collected, scene.hazardHits + (recalled ? 1 : 0));
  if (result.beacon) sfx.beacon();
  else sfx.arrive();
  say(
    recalled
      ? `Emergency recall from ${scene.planet.name}: salvaged ${collected} nodes, hull -${result.hullLoss}.`
      : `Expedition complete: +${result.gained} ${scene.planet.rich === 'volatiles' ? 'fuel' : scene.planet.rich}${result.beacon ? ' · ARK BEACON!' : ''}`,
    4.5,
  );
  ui.rover = null;
  ui.screen = 'system';
}

function tryWarp(toIndex) {
  const check = canWarp(run, toIndex);
  if (!check.ok) {
    sfx.denied();
    say(check.reason === 'fuel' ? `Not enough fuel (need ${check.cost}). Scoop volatiles or reach a starbase.` : 'That system is beyond warp range. Upgrade the engine or hop closer.', 3.5);
    return;
  }
  sfx.warp();
  ui.warpAnim = 0.75;
  ui.warpTarget = toIndex;
}

function finishWarp() {
  const result = doWarp(run, ui.warpTarget);
  if (result.ok) {
    sfx.arrive();
    const to = systemHere();
    say(`Arrived at ${to.name} (-${result.cost} fuel)${to.starbase ? ' · starbase in orbit' : ''}`, 3);
    if (run.pendingEvent) sfx.event();
  }
  ui.warpTarget = null;
}

function newRun() {
  run = createRun(seed);
  ui.screen = 'map';
  ui.shopOpen = false;
  ui.installedUpgrade = null;
  ui.scan = null;
  ui.scanResult = null;
  ui.rover = null;
  ui.selectedPlanet = null;
  addLog(run, 'Survey contract accepted at ' + systemHere().name + ' Starbase. Chart 12 systems, recover 3 Ark beacons.', 'info');
  addLog(run, 'Long-range scope shows 26 systems. Green lanes are in warp range.', 'info');
}

function handleButtons() {
  for (const b of ui.buttons) {
    if (hitBox(input.mouse, b.x, b.y, b.w, b.h)) {
      sfx.click();
      b.action();
      return true;
    }
  }
  return false;
}

function update(dt, time) {
  const pressed = input.takePressed();
  const clicked = input.takeClick();
  // ui.buttons is rebuilt by draw() each frame; update() consumes the
  // previous frame's list, so it must not clear it here.

  if (pressed.has('m')) {
    initAudio();
    say(toggleMute() ? 'Sound off' : 'Sound on', 1.2);
  }
  if (pressed.has('h')) ui.helpOpen = !ui.helpOpen;
  if (pressed.has('escape')) {
    if (ui.shopOpen) ui.shopOpen = false;
    else if (ui.helpOpen) ui.helpOpen = false;
    else if (ui.screen === 'system' && !ui.scan) ui.screen = 'map';
  }

  if (run.over && ui.screen !== 'end') {
    ui.screen = 'end';
    ui.finalScore = scoreRun(run);
    if (run.over.win) sfx.win();
    else sfx.lose();
  }

  if (ui.scanResult && time - ui.scanResult.started > 4) ui.scanResult = null;

  if (ui.warpAnim > 0) {
    ui.warpAnim -= dt;
    if (ui.warpAnim <= 0 && ui.warpTarget !== null && ui.warpTarget !== undefined) finishWarp();
    return;
  }

  switch (ui.screen) {
    case 'title': {
      if (clicked && hitBox(input.mouse, W / 2 - 130, 566, 260, 44)) { initAudio(); newRun(); }
      if (pressed.has('enter') || pressed.has(' ')) { initAudio(); newRun(); }
      break;
    }
    case 'map': updateMap(dt, pressed, clicked); break;
    case 'system': updateSystem(dt, pressed, clicked, time); break;
    case 'rover': updateRover(dt, pressed); break;
    case 'end': {
      if (pressed.has('r') || (clicked && hitBox(input.mouse, W / 2 - 140, 648, 280, 42))) newRun();
      break;
    }
  }
}

function updateMap(dt, pressed, clicked) {
  ui.hoverSystem = -1;
  for (const s of run.galaxy.systems) {
    const p = mapToScreen(s.x, s.y);
    if (Math.hypot(input.mouse.x - p.x, input.mouse.y - p.y) < 22) ui.hoverSystem = s.index;
  }
  if (run.pendingEvent) {
    if (clicked) handleButtons();
    return;
  }
  if (clicked) {
    if (handleButtons()) return;
    if (ui.hoverSystem >= 0 && ui.hoverSystem !== run.systemIndex) tryWarp(ui.hoverSystem);
  }
  if (pressed.has('enter') || pressed.has('e')) enterSystem();
  if (pressed.has('tab')) {
    const reachable = run.galaxy.systems.filter((s) => canWarp(run, s.index).ok);
    if (reachable.length) {
      const next = reachable[(reachable.findIndex((s) => s.index === ui.hoverSystem) + 1) % reachable.length];
      ui.hoverSystem = next.index;
    }
  }
  if (pressed.has(' ') && ui.hoverSystem >= 0) tryWarp(ui.hoverSystem);
}

function updateSystem(dt, pressed, clicked, time) {
  const ship = ui.ship;
  const axis = input.axis();
  const thrustPower = 260;
  ship.vx += axis.x * thrustPower * dt;
  ship.vy += axis.y * thrustPower * dt;
  ship.vx *= Math.pow(0.32, dt);
  ship.vy *= Math.pow(0.32, dt);
  ship.x = Math.max(24, Math.min(W - 24, ship.x + ship.vx * dt));
  ship.y = Math.max(120, Math.min(H - 40, ship.y + ship.vy * dt));
  ship.thrust = Math.hypot(axis.x, axis.y) > 0 ? 1 : Math.max(0, ship.thrust - dt * 3);
  if (Math.hypot(ship.vx, ship.vy) > 12) ship.angle = Math.atan2(ship.vy, ship.vx);
  ship.trail.push({ x: ship.x, y: ship.y });
  if (ship.trail.length > 26) ship.trail.shift();

  const system = systemHere();
  const cx = W / 2 - 90;
  const cy = H / 2 + 26;
  let nearest = null;
  let nearestDist = Infinity;
  for (const planet of system.planets) {
    const pos = planetPosition(system, planet, time);
    const px = cx + pos.x;
    const py = cy + pos.y;
    const d = Math.hypot(ship.x - px, ship.y - py);
    if (d < nearestDist) { nearestDist = d; nearest = planet; }
    if (clicked && Math.hypot(input.mouse.x - px, input.mouse.y - py) < planet.radius * 1.55 + 12) {
      ui.selectedPlanet = planet.id;
      sfx.click();
    }
  }
  if (nearest && nearestDist < 110) ui.selectedPlanet = nearest.id;

  if (ui.scan) {
    const scan = ui.scan;
    scan.position += scan.dir * scan.speed * dt;
    if (scan.position > 1) { scan.position = 1; scan.dir = -1; }
    if (scan.position < 0) { scan.position = 0; scan.dir = 1; }
    if (pressed.has(' ') || clicked) stopScanPass();
    return;
  }
  if (run.pendingEvent) {
    if (clicked) handleButtons();
    return;
  }
  if (clicked && handleButtons()) return;
  const planet = selectedPlanet();
  if (pressed.has('e') && planet) {
    if (nearestDist < 130) startScan(planet);
    else say(`Fly closer to ${planet.name} to scan (WASD to thrust).`, 2.5);
  }
  if (pressed.has('l') && planet) {
    if (!planet.scanned) say('Scan the planet before landing.', 2.5);
    else if (nearestDist < 130) startRover(planet);
    else say(`Fly closer to ${planet.name} to deploy the rover.`, 2.5);
  }
  if (pressed.has('b') && system.starbase) ui.shopOpen = true;
}

function updateRover(dt, pressed) {
  const scene = ui.rover;
  if (!scene || scene.done) return;
  const axis = input.axis();
  const speed = 190;
  scene.vx = axis.x * speed;
  scene.x = Math.max(30, Math.min(W - 30, scene.x + scene.vx * dt));
  const moving = Math.abs(scene.vx) > 1;
  scene.battery -= dt * (moving ? 1.35 : 0.55);
  if (moving && Math.random() < 0.4) {
    scene.particles.push({ x: scene.x - Math.sign(scene.vx) * 16, y: 546, r: 2 + Math.random() * 3, life: 0.5 });
  }
  for (const p of scene.particles) { p.life -= dt; p.y -= dt * 8; }
  scene.particles = scene.particles.filter((p) => p.life > 0);
  for (const node of scene.nodes) {
    if (!node.taken && Math.abs(scene.x - node.x) < 26) {
      node.taken = true;
      scene.collected += 1;
      sfx.collect();
      say(`Node collected (${scene.collected}/${scene.nodes.length})`, 1.6);
    }
  }
  for (const hz of scene.hazards) {
    hz.cooldown = Math.max(0, hz.cooldown - dt);
    if (Math.abs(scene.x - hz.x) < hz.r && hz.cooldown <= 0) {
      hz.cooldown = 1.6;
      scene.hazardHits += 1;
      scene.battery -= 4;
      sfx.hazard();
      say(`${hz.kind === 'radiation' ? 'Radiation surge' : hz.kind === 'storms' ? 'Dust storm' : 'Ground quake'}! Battery and hull stressed.`, 2.2);
    }
  }
  if (Math.abs(scene.x - scene.landerX) < 30 && (scene.collected > 0 || pressed.has('e'))) {
    scene.done = true;
    endRover(false);
    return;
  }
  if (scene.battery <= 0) {
    scene.done = true;
    endRover(true);
  }
}

function drawEventModal() {
  const event = run.pendingEvent;
  if (!event) return;
  ctx.fillStyle = 'rgba(3,5,12,0.72)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 280, 210, 560, 240, event.title.toUpperCase());
  ctx.font = '500 16px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'left';
  const lines = wrapText(ctx, event.text, 510);
  lines.forEach((line, i) => ctx.fillText(line, W / 2 - 255, 262 + i * 24));
  event.choices.forEach((choice, i) => {
    const x = W / 2 - 255 + i * 262;
    const y = 352;
    button(ctx, input.mouse, x, y, 248, 48, choice.label, { size: 14 });
    ui.buttons.push({ x, y, w: 248, h: 48, action: () => { const out = resolveEvent(run, i); say(out, 4); } });
  });
}

function drawShop(time) {
  // Draw after the flight view, but before the HUD so the survey contract
  // stays visible at the dock. No procedural ring over the painted ring.
  if (!drawArtCover(ctx, 'station')) {
    drawBackdrop(ctx, time);
    drawPlanet(ctx, 800, 550, { id: 'dock', type: 'ocean', colors: ['#2b6cb0', '#63b3ed', '#bee3f8'] }, 115, time);
    drawStation(ctx, 950, 330, time, 3.8);
  }
  ctx.fillStyle = 'rgba(3,5,12,0.17)';
  ctx.fillRect(0, 0, W, H);
  drawShip(ctx, 746, 482, -0.27, 2.9, 0, time);
  // Keep the live shop's existing control positions; the press view
  // shifts the same panel away from the ring for the wider composition.
  const x = ui.frozenTime === null ? W / 2 - 330 : 24;
  const y = ui.frozenTime === null ? 120 : 138;
  panel(ctx, x, y, 660, 470, `${systemHere().name.toUpperCase()} STARBASE — DOCK SERVICES`);
  ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'left';
  ctx.fillText(`Credits ${Math.floor(run.credits)}    Fuel ${Math.floor(run.fuel)}/${run.fuelMax}    Hull ${Math.floor(run.hull)}/${run.hullMax}    Cargo: ${run.alloys} alloys, ${run.data} data`, x + 18, y + 44);
  const sellValue = run.alloys * 9 + run.data * 14;
  button(ctx, input.mouse, x + 18, y + 66, 200, 40, `Sell cargo (+${sellValue} cr)`, { disabled: sellValue === 0 });
  ui.buttons.push({ x: x + 18, y: y + 66, w: 200, h: 40, action: () => { const g = sellCargo(run); if (g > 0) { sfx.buy(); say(`Sold cargo for ${g} credits.`); } } });
  button(ctx, input.mouse, x + 230, y + 66, 200, 40, 'Fill fuel tank', { disabled: run.fuel >= run.fuelMax });
  ui.buttons.push({ x: x + 230, y: y + 66, w: 200, h: 40, action: () => { const r = buyFuel(run, run.fuelMax); if (r.ok) { sfx.buy(); say(`Refuelled +${r.units} for ${r.cost} credits.`); } else { sfx.denied(); say('Not enough credits to refuel.'); } } });
  button(ctx, input.mouse, x + 442, y + 66, 200, 40, 'Repair hull', { disabled: run.hull >= run.hullMax });
  ui.buttons.push({ x: x + 442, y: y + 66, w: 200, h: 40, action: () => { const r = repairHull(run); if (r.ok) { sfx.buy(); say(`Hull repaired for ${r.cost} credits.`); } else { sfx.denied(); say('Not enough credits to repair.'); } } });

  ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.accent;
  ctx.textAlign = 'left';
  ctx.fillText('UPGRADES', x + 18, y + 126);
  UPGRADES.forEach((def, i) => {
    const ry = y + 150 + i * 56;
    const level = run.upgrades[def.id];
    const cost = upgradeCost(run, def.id);
    const installed = ui.installedUpgrade === def.id;
    if (installed) {
      ctx.fillStyle = '#173c40';
      roundRect(ctx, x + 9, ry - 10, 642, 50, 6);
      ctx.fill();
      ctx.fillStyle = COLORS.good;
      ctx.fillRect(x + 9, ry - 8, 4, 46);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = installed ? '800 20px system-ui, sans-serif' : '700 16px system-ui, sans-serif';
    ctx.fillStyle = installed ? COLORS.good : COLORS.ink;
    ctx.fillText(`${def.name}  ${'◆'.repeat(level)}${'◇'.repeat(def.max - level)}`, x + 18, ry);
    ctx.font = '500 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(def.desc, x + 18, ry + 18);
    button(ctx, input.mouse, x + 470, ry - 6, 172, 38, cost === null ? 'MAXED' : `Buy · ${cost} cr`, { disabled: cost === null || run.credits < cost });
    if (cost !== null) ui.buttons.push({ x: x + 470, y: ry - 6, w: 172, h: 38, action: () => { const r = buyUpgrade(run, def.id); if (r.ok) { ui.installedUpgrade = def.id; sfx.buy(); say(`${def.name} upgraded.`); } } });
    if (installed) {
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillStyle = COLORS.good;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText('JUST INSTALLED', x + 451, ry + 11);
    }
  });
  button(ctx, input.mouse, x + 230, y + 412, 200, 42, 'Undock (Esc)');
  ui.buttons.push({ x: x + 230, y: y + 412, w: 200, h: 42, action: () => { ui.shopOpen = false; } });
}

function drawHelp() {
  ctx.fillStyle = 'rgba(3,5,12,0.78)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 340, 110, 680, 500, 'SURVEYOR HANDBOOK');
  ctx.font = '500 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'left';
  const lines = [
    'STAR MAP — click a system in the dashed range ring to warp (fuel = distance).',
    'ENTER SYSTEM button or E key opens the local view. TAB cycles reachable systems.',
    '',
    'SYSTEM VIEW — WASD / arrows thrust the ship (it drifts). Fly near a planet:',
    'E scans it (stop the reticle in the green band, 3 passes), L lands the rover.',
    'Click a planet to select it. Scans reveal nodes, hazards and anomaly signals.',
    '',
    'ROVER — A/D drives. Collect gold nodes, avoid ⚠ hazard zones, and get back',
    'to the lander before the battery dies. Volatile worlds refill fuel; desert and',
    'volcanic worlds yield alloys; living worlds yield data. Sell at starbases.',
    '',
    'CONTRACT — chart 12 systems and recover 3 Ark beacons (anomaly planets,',
    'collect a node there) within 90 cycles. Hull 0, an empty tank with nowhere',
    'to go, or the deadline ends the survey. Stumbles and storms await between stars.',
    '',
    'H help · M mute · Esc back · B dock at a starbase',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2 - 312, 152 + i * 24));
  button(ctx, input.mouse, W / 2 - 100, 548, 200, 40, 'Close (H)');
  ui.buttons.push({ x: W / 2 - 100, y: 548, w: 200, h: 40, action: () => { ui.helpOpen = false; } });
}

function drawMapSide() {
  const x = W - 300;
  const system = run.galaxy.systems[ui.hoverSystem >= 0 ? ui.hoverSystem : run.systemIndex];
  panel(ctx, x, 118, 286, 176, system.charted ? system.name.toUpperCase() : 'UNCHARTED SYSTEM');
  ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'left';
  const lines = [
    `${system.star.label} star · ${system.planets.length} planets`,
    system.starbase ? 'Starbase: fuel, repairs, upgrades' : 'No starbase',
    system.charted ? `Scanned: ${system.planets.filter((p) => p.scanned).length}/${system.planets.length} worlds` : 'Warp in to chart it',
  ];
  if (system.planets.some((p) => p.anomaly && p.scanned)) lines.push('⚠ Anomaly signal on scope');
  lines.forEach((line, i) => ctx.fillText(line, x + 14, 160 + i * 20));
  const here = run.galaxy.systems[run.systemIndex];
  if (system.index === here.index) {
    button(ctx, input.mouse, x + 14, 244, 258, 40, 'Enter system (E)');
    ui.buttons.push({ x: x + 14, y: 244, w: 258, h: 40, action: enterSystem });
  } else {
    const check = canWarp(run, system.index);
    button(ctx, input.mouse, x + 14, 244, 258, 40, check.ok ? `Warp here · ${check.cost} fuel` : check.reason === 'fuel' ? `Need ${check.cost} fuel` : 'Out of warp range', { disabled: !check.ok });
    if (check.ok) ui.buttons.push({ x: x + 14, y: 244, w: 258, h: 40, action: () => tryWarp(system.index) });
  }
  drawLogPanel(ctx, run, x, 306, 286, 330);
}

function drawSystemSide(time) {
  const x = W - 300;
  const planet = selectedPlanet();
  panel(ctx, x, 118, 286, 250, planet ? planet.name.toUpperCase() : 'NO TARGET');
  if (planet) drawPlanet(ctx, x + 240, 182, planet, 25, time);
  ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'left';
  if (planet) {
    const lines = planet.scanned
      ? [
          `${planet.typeLabel} world`,
          `Surface: ${planet.hazard}`,
          `Resource nodes: ${planet.richness} (${planet.rich})`,
          `Scan quality: ${Math.round(planet.scanQuality * 100)}%`,
          planet.anomaly ? '⚠ ANOMALY — beacon lead' : 'No anomaly detected',
          planet.landed ? 'Rover has landed here' : 'Not yet landed',
        ]
      : ['Unscanned world.', 'Fly close and press E to scan.', 'A scan reveals nodes, hazards', 'and any anomaly signal.'];
    lines.forEach((line, i) => ctx.fillText(line, x + 14, 160 + i * 20));
    button(ctx, input.mouse, x + 14, 288, 124, 38, planet.scanned ? 'Rescan (E)' : 'Scan (E)');
    ui.buttons.push({ x: x + 14, y: 288, w: 124, h: 38, action: () => startScan(planet) });
    button(ctx, input.mouse, x + 148, 288, 124, 38, 'Land (L)', { disabled: !planet.scanned });
    if (planet.scanned) ui.buttons.push({ x: x + 148, y: 288, w: 124, h: 38, action: () => startRover(planet) });
    const site = planet.sites.find((s) => !s.looted);
    if (site && planet.scanned) {
      button(ctx, input.mouse, x + 14, 332, 258, 32, `Salvage: ${site.label}`, { size: 13 });
      ui.buttons.push({ x: x + 14, y: 332, w: 258, h: 32, action: () => { const r = lootSite(run, planet, site); if (r.ok) { sfx.collect(); say(`Salvaged +${r.gained}.`); } } });
    }
  }
  const system = systemHere();
  if (system.starbase) {
    button(ctx, input.mouse, x, 380, 286, 42, '⚓ Dock at starbase (B)');
    ui.buttons.push({ x, y: 380, w: 286, h: 42, action: () => { ui.shopOpen = true; } });
  }
  button(ctx, input.mouse, x, 432, 286, 38, '← Star map (Esc)');
  ui.buttons.push({ x, y: 432, w: 286, h: 38, action: () => { ui.screen = 'map'; } });
  drawLogPanel(ctx, run, x, 482, 286, 154);
}

function drawWarpStreaks(time) {
  ctx.fillStyle = 'rgba(4,6,16,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(160,220,255,0.8)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 60; i++) {
    const y = (i * 53 + time * 900) % H;
    const len = 60 + (i % 7) * 22;
    ctx.beginPath();
    ctx.moveTo((i * 197) % W, y);
    ctx.lineTo(((i * 197) % W) + len, y);
    ctx.stroke();
  }
  ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.accent;
  ctx.textAlign = 'center';
  ctx.fillText('WARPING…', W / 2, H / 2);
}

function draw(time) {
  ui.buttons = [];
  if (ui.screen === 'title') {
    drawTitle(ctx, run, ui, time);
  } else if (ui.screen === 'end') {
    drawEndScreen(ctx, run, ui, time);
  } else if (ui.screen === 'rover') {
    drawRoverScene(ctx, run, ui, time);
    drawHud(ctx, run, ui, { shipPanel: false });
  } else {
    if (ui.shopOpen) {
      drawShop(time);
    } else {
      drawFlightView(time);
    }
    drawHud(ctx, run, ui);
  }
  drawOverlays(time);
}

function drawFlightView(time) {
  drawBackdrop(ctx, time, ui.screen === 'system' ? -ui.ship.x * 0.02 : 0, 0);
  if (ui.screen === 'map') {
    drawStarMap(ctx, run, ui, time);
    drawMapSide();
  } else {
    drawSystemView(ctx, run, ui, time);
    drawSystemSide(time);
    if (ui.scan) drawScanOverlay(ctx, run, ui);
    else if (ui.scanResult) drawScanResult(ctx, run, ui, time);
  }
}

function drawOverlays(time) {
  if (ui.warpAnim > 0) drawWarpStreaks(time);
  if (run.pendingEvent && ui.screen !== 'title') drawEventModal();
  if (ui.helpOpen) drawHelp();
  if (ui.message && performance.now() / 1000 < ui.messageUntil) {
    ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(ui.message).width + 36;
    ctx.fillStyle = 'rgba(8,14,30,0.92)';
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.beginPath();
    ctx.roundRect(W / 2 - w / 2, 118, w, 34, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ui.message, W / 2, 136);
  }
  const status = document.getElementById('status');
  if (status) {
    status.textContent = `${ui.screen} · fuel ${Math.floor(run.fuel)} · hull ${Math.floor(run.hull)} · charted ${run.chartedCount} · beacons ${run.beaconsFound}`;
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const time = ui.frozenTime ?? now / 1000;
  if (!shotMode) update(dt, time);
  draw(time);
  requestAnimationFrame(frame);
}

if (shotMode) {
  stageShot(shotMode, { getRun: () => run, ui, newRun, enterSystem, startScan, startRover, say });
}
requestAnimationFrame(frame);

// Test hooks: the E2E suite drives the real game through these.
window.__game = {
  get run() { return run; },
  ui,
  newRun,
  enterSystem,
  startScan,
  startRover,
  tryWarp,
  finishWarp,
  stopScanPass,
  endRover,
  say,
};
