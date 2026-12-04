// All canvas drawing for Starfall Surveyor: starfields, nebulae, the star
// map, system views, planet renders, the rover surface, HUD and panels.
// Everything is procedural — no image assets anywhere.

import { MAP_H, MAP_W, planetPosition } from './galaxy.js';
import { rngFor } from './rng.js';
import { contractProgress, warpCost, warpRange } from './state.js';

export const W = 1280;
export const H = 720;

export const COLORS = {
  ink: '#e8f1ff',
  dim: '#93a7c9',
  faint: '#5d7196',
  panel: 'rgba(10, 18, 36, 0.88)',
  panelEdge: '#2e4a7a',
  accent: '#6ee7ff',
  gold: '#ffd166',
  good: '#7be495',
  bad: '#ff7a7a',
  fuel: '#ffb454',
};

let starfieldCache = null;

export function makeStarfield(seed) {
  const rng = rngFor(seed, 'starfield');
  const stars = [];
  for (let i = 0; i < 420; i++) {
    stars.push({
      x: rng() * W,
      y: rng() * H,
      r: 0.4 + rng() * 1.5,
      tw: rng() * Math.PI * 2,
      hue: rng() < 0.12 ? '#ffd9a0' : rng() < 0.2 ? '#a8c8ff' : '#ffffff',
    });
  }
  const nebulae = [];
  const nebColors = ['#233a6e', '#3d2560', '#14453c', '#57283e', '#1d4e63'];
  for (let i = 0; i < 7; i++) {
    nebulae.push({
      x: rng() * W,
      y: rng() * H,
      r: 130 + rng() * 260,
      color: nebColors[i % nebColors.length],
    });
  }
  starfieldCache = { stars, nebulae };
  return starfieldCache;
}

export function drawBackdrop(ctx, time, driftX = 0, driftY = 0) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#060a18');
  grad.addColorStop(0.55, '#0a1128');
  grad.addColorStop(1, '#05070f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  if (!starfieldCache) makeStarfield(1);
  for (const n of starfieldCache.nebulae) {
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, n.color + '55');
    g.addColorStop(0.6, n.color + '22');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
  }
  for (const s of starfieldCache.stars) {
    const x = (s.x + driftX * (0.2 + s.r * 0.2)) % W;
    const y = (s.y + driftY * (0.2 + s.r * 0.2)) % H;
    const tw = 0.55 + 0.45 * Math.sin(time * 1.7 + s.tw);
    ctx.globalAlpha = tw;
    ctx.fillStyle = s.hue;
    ctx.beginPath();
    ctx.arc(x < 0 ? x + W : x, y < 0 ? y + H : y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function panel(ctx, x, y, w, h, title = null) {
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  if (title) {
    ctx.fillStyle = COLORS.accent;
    ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(title, x + 14, y + 10);
    ctx.strokeStyle = '#22365c';
    ctx.beginPath();
    ctx.moveTo(x + 12, y + 34);
    ctx.lineTo(x + w - 12, y + 34);
    ctx.stroke();
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function bar(ctx, x, y, w, h, frac, color, label, valueText) {
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  const f = Math.max(0, Math.min(1, frac));
  ctx.fillStyle = f < 0.22 ? COLORS.bad : color;
  if (f > 0) {
    roundRect(ctx, x, y, Math.max(6, w * f), h, 4);
    ctx.fill();
  }
  ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.dim;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(label, x, y - 2);
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w, y - 2);
}

export function button(ctx, mouse, x, y, w, h, label, opts = {}) {
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  const disabled = opts.disabled;
  ctx.fillStyle = disabled ? 'rgba(40,52,80,0.5)' : hover ? '#1d3a66' : '#14264a';
  ctx.strokeStyle = disabled ? '#33415e' : hover ? COLORS.accent : COLORS.panelEdge;
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = disabled ? COLORS.faint : COLORS.ink;
  ctx.font = `600 ${opts.size ?? 14}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  return hover;
}

export function drawShip(ctx, x, y, angle, scale = 1, thrust = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  if (thrust > 0) {
    const flame = 10 + thrust * 14 + Math.sin(performance.now() / 40) * 3;
    const g = ctx.createLinearGradient(-12, 0, -12 - flame, 0);
    g.addColorStop(0, 'rgba(160,230,255,0.95)');
    g.addColorStop(0.5, 'rgba(80,160,255,0.55)');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-11, -4);
    ctx.lineTo(-12 - flame, 0);
    ctx.lineTo(-11, 4);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a survey frigate — long prow, swept wings, sensor dome.
  ctx.fillStyle = '#cfd9ea';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(6, -5);
  ctx.lineTo(-4, -15);
  ctx.lineTo(-10, -15);
  ctx.lineTo(-12, -5);
  ctx.lineTo(-13, 5);
  ctx.lineTo(-10, 15);
  ctx.lineTo(-4, 15);
  ctx.lineTo(6, 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8fa5c4';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(6, -5);
  ctx.lineTo(6, 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6ee7ff';
  ctx.beginPath();
  ctx.arc(4, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-13, -13, 3, 4);
  ctx.fillRect(-13, 9, 3, 4);
  ctx.restore();
}

export function drawStar(ctx, x, y, star, r, time) {
  const pulse = 1 + Math.sin(time * 2.1 + x) * 0.04;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 4.2 * pulse);
  glow.addColorStop(0, star.glow);
  glow.addColorStop(0.25, star.color + '88');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 4.5, y - r * 4.5, r * 9, r * 9);
  ctx.fillStyle = star.color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
}

export function drawPlanet(ctx, x, y, planet, r, time) {
  const [c1, c2, c3] = planet.colors;
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, c3);
  g.addColorStop(0.45, c1);
  g.addColorStop(1, c2);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  // Surface bands / continents, seeded per planet so they stay put.
  const rng = rngFor(planet.id.length * 7919, planet.id);
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = c2;
  for (let i = 0; i < 5; i++) {
    const bx = x + (rng() - 0.5) * r * 1.4;
    const by = y + (rng() - 0.5) * r * 1.4;
    ctx.beginPath();
    ctx.ellipse(bx, by, r * (0.18 + rng() * 0.3), r * (0.1 + rng() * 0.16), rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (planet.type === 'gas') {
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = c3;
    for (let i = -2; i <= 2; i++) ctx.fillRect(x - r, y + i * r * 0.32 - 2, r * 2, 4);
  }
  // Night side.
  const shade = ctx.createLinearGradient(x - r, y, x + r, y);
  shade.addColorStop(0, 'transparent');
  shade.addColorStop(0.75, 'transparent');
  shade.addColorStop(1, 'rgba(2,4,12,0.55)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
  ctx.strokeStyle = 'rgba(190,220,255,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  if (planet.anomaly && planet.scanned) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 3);
    ctx.strokeStyle = `rgba(255,209,102,${0.4 + pulse * 0.5})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r + 6 + pulse * 3, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function mapToScreen(x, y) {
  const padX = 56;
  const padY = 118;
  const w = W - padX * 2 - 300;
  const h = H - padY - 86;
  return { x: padX + (x / MAP_W) * w, y: padY + (y / MAP_H) * h };
}

export function drawStarMap(ctx, run, ui, time) {
  const { systems } = run.galaxy;
  const here = systems[run.systemIndex];
  const range = warpRange(run);
  // Lanes
  for (const s of systems) {
    const a = mapToScreen(s.x, s.y);
    for (const n of s.lanes) {
      if (n <= s.index) continue;
      const b = mapToScreen(systems[n].x, systems[n].y);
      const fromHere = s.index === here.index || n === here.index;
      const d = Math.hypot(s.x - systems[n].x, s.y - systems[n].y);
      ctx.strokeStyle = fromHere && d <= range ? 'rgba(110,231,255,0.55)' : 'rgba(90,120,180,0.22)';
      ctx.lineWidth = fromHere ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  // Warp range ring around the ship's system.
  const hp = mapToScreen(here.x, here.y);
  const scaleX = (W - 56 * 2 - 300) / MAP_W;
  ctx.strokeStyle = 'rgba(110,231,255,0.25)';
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(hp.x, hp.y, range * scaleX, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const s of systems) {
    const p = mapToScreen(s.x, s.y);
    const isHere = s.index === here.index;
    const hovered = ui.hoverSystem === s.index;
    const known = s.charted;
    const r = isHere ? 9 : hovered ? 8 : 6;
    drawStar(ctx, p.x, p.y, s.star, r, time + s.index);
    if (s.starbase) {
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(p.x - 11, p.y - 11, 22, 22);
    }
    if (s.planets.some((pl) => pl.anomaly && pl.scanned)) {
      ctx.fillStyle = COLORS.gold;
      ctx.font = '700 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', p.x + 13, p.y - 8);
    }
    ctx.font = `${isHere || hovered ? '700' : '500'} 12px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = isHere ? COLORS.accent : known ? COLORS.ink : COLORS.faint;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(known ? s.name : '· · ·', p.x, p.y + 13);
    if (hovered && !isHere) {
      const cost = warpCost(run, here, s);
      const inRange = Math.hypot(here.x - s.x, here.y - s.y) <= range;
      ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = inRange && run.fuel >= cost ? COLORS.good : COLORS.bad;
      ctx.fillText(inRange ? `warp ${cost} fuel` : 'out of range', p.x, p.y + 28);
    }
  }
  drawShip(ctx, hp.x, hp.y - 24, -Math.PI / 2 + Math.sin(time * 1.3) * 0.12, 1.05, 0.3);
}

export function drawHud(ctx, run, ui, opts = {}) {
  if (opts.shipPanel !== false) {
    panel(ctx, 14, 12, 336, 108);
  ctx.fillStyle = COLORS.accent;
  ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('SSV STARFALL SURVEYOR', 28, 20);
  bar(ctx, 28, 64, 138, 10, run.fuel / run.fuelMax, COLORS.fuel, 'FUEL', `${Math.floor(run.fuel)}/${run.fuelMax}`);
  bar(ctx, 196, 64, 138, 10, run.hull / run.hullMax, COLORS.good, 'HULL', `${Math.floor(run.hull)}/${run.hullMax}`);
  ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`Credits ${Math.floor(run.credits)}`, 28, 84);
  ctx.fillText(`Alloys ${run.alloys} · Data ${run.data} · Cargo ${run.alloys + run.data}/${run.cargoMax}`, 150, 84);
  ctx.fillText(`Cycle ${run.cycles}`, 28, 102);
  }

  const p = contractProgress(run);
  panel(ctx, W - 314, 12, 300, 96, 'SURVEY CONTRACT');
  ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.fillText(`Systems charted  ${p.charted} / ${p.chartTarget}`, W - 300, 46);
  ctx.fillText(`Ark beacons  ${p.beacons} / ${p.beaconTarget}`, W - 300, 66);
  ctx.fillStyle = p.cyclesLeft < 15 ? COLORS.bad : COLORS.dim;
  ctx.fillText(`Cycles left  ${p.cyclesLeft}`, W - 300, 86);

  // Latest log line as a ticker along the bottom.
  const last = run.log[run.log.length - 1];
  if (last) {
    ctx.fillStyle = 'rgba(6,10,24,0.82)';
    ctx.fillRect(0, H - 30, W, 30);
    ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = last.kind === 'beacon' ? COLORS.gold : COLORS.dim;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`▸ ${last.text}`, 16, H - 15);
  }
}

export function drawLogPanel(ctx, run, x, y, w, h) {
  panel(ctx, x, y, w, h, "SHIP'S LOG");
  ctx.font = '500 12.5px "Segoe UI", system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  // Keep whole entries: accumulate wrapped lines from the newest entry
  // backwards until the panel is full, so no orphan wrap line leads.
  const maxLines = Math.floor((h - 52) / 17);
  const blocks = [];
  let total = 0;
  for (let i = run.log.length - 1; i >= 0; i--) {
    const entry = run.log[i];
    const wrapped = wrapText(ctx, `[${entry.cycle}] ${entry.text}`, w - 28);
    if (total + wrapped.length > maxLines && blocks.length > 0) break;
    blocks.unshift(wrapped.map((line) => ({ line, kind: entry.kind })));
    total += wrapped.length;
  }
  let ly = y + 42;
  for (const block of blocks) {
    for (const { line, kind } of block) {
      ctx.fillStyle = kind === 'beacon' ? COLORS.gold : kind === 'discovery' ? '#a7e8c8' : kind === 'event' ? '#f2c9a0' : COLORS.dim;
      ctx.fillText(line, x + 14, ly);
      ly += 17;
    }
  }
}

export function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const trial = current ? `${current} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = trial;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function drawSystemView(ctx, run, ui, time) {
  const system = run.galaxy.systems[run.systemIndex];
  const cx = W / 2 - 90;
  const cy = H / 2 + 26;
  // Orbit rings
  for (const planet of system.planets) {
    ctx.strokeStyle = 'rgba(110,150,220,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, planet.orbitR, planet.orbitR * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawStar(ctx, cx, cy, system.star, 30, time);
  ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'center';
  ctx.fillText(system.name, cx, cy - 58);
  ctx.font = '500 12px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(`${system.star.label} star${system.starbase ? ' · STARBASE' : ''}`, cx, cy - 42);

  for (const planet of system.planets) {
    const pos = planetPosition(system, planet, time);
    const px = cx + pos.x;
    const py = cy + pos.y;
    const selected = ui.selectedPlanet === planet.id;
    drawPlanet(ctx, px, py, planet, planet.radius, time);
    if (selected) {
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, planet.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = 'center';
    ctx.fillText(planet.name, px, py + planet.radius + 6);
    ctx.font = '500 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = planet.scanned ? COLORS.dim : COLORS.faint;
    ctx.fillText(planet.scanned ? `${planet.typeLabel} · ${planet.richness} nodes` : 'unscanned', px, py + planet.radius + 20);
  }

  // The ship flies with thrust and drift inside the system.
  drawShip(ctx, ui.ship.x, ui.ship.y, ui.ship.angle, 1, ui.ship.thrust);
  if (ui.ship.trail.length > 1) {
    ctx.strokeStyle = 'rgba(110,231,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ui.ship.trail[0].x, ui.ship.trail[0].y);
    for (const t of ui.ship.trail) ctx.lineTo(t.x, t.y);
    ctx.stroke();
  }
}

export function drawScanOverlay(ctx, run, ui) {
  const scan = ui.scan;
  const w = 560;
  const x = W / 2 - w / 2;
  const y = H - 190;
  panel(ctx, x, y, w, 128, `SCANNING ${scan.planet.name.toUpperCase()}`);
  const trackX = x + 30;
  const trackW = w - 60;
  const trackY = y + 66;
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  roundRect(ctx, trackX, trackY, trackW, 18, 6);
  ctx.fill();
  const sweet = scan.sweet;
  const sweetX = trackX + (scan.center - sweet / 2) * trackW;
  ctx.fillStyle = 'rgba(123,228,149,0.5)';
  roundRect(ctx, sweetX, trackY, sweet * trackW, 18, 6);
  ctx.fill();
  ctx.fillStyle = COLORS.good;
  ctx.fillRect(trackX + scan.center * trackW - 1, trackY - 4, 2, 26);
  const pos = scan.position;
  ctx.fillStyle = COLORS.accent;
  ctx.beginPath();
  ctx.moveTo(trackX + pos * trackW, trackY - 8);
  ctx.lineTo(trackX + pos * trackW - 7, trackY - 20);
  ctx.lineTo(trackX + pos * trackW + 7, trackY - 20);
  ctx.closePath();
  ctx.fill();
  ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'center';
  ctx.fillText('Press SPACE (or click) when the reticle crosses the green band', W / 2, y + 98);
  ctx.font = '500 12px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(`Pass ${scan.pass + 1} of 3 — closer to centre, better data`, W / 2, y + 116);
}

export function drawRoverScene(ctx, run, ui, time) {
  const scene = ui.rover;
  const planet = scene.planet;
  // Sky: starfield with a tint of the planet's atmosphere.
  drawBackdrop(ctx, time, scene.x * 0.01, 0);
  ctx.fillStyle = planet.colors[1] + '2e';
  ctx.fillRect(0, 0, W, H);
  drawPlanet(ctx, W - 290, 178, planet, 54, time);
  // Distant hills
  ctx.fillStyle = 'rgba(20,28,52,0.9)';
  ctx.beginPath();
  ctx.moveTo(0, 470);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 470 - Math.sin(x * 0.008 + scene.seed) * 26 - Math.cos(x * 0.02) * 10);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.fill();
  // Ground with seeded rocks and craters for texture.
  ctx.fillStyle = '#131a30';
  ctx.fillRect(0, 520, W, H - 520);
  ctx.fillStyle = planet.colors[1] + '44';
  ctx.fillRect(0, 520, W, 5);
  const rockRng = rngFor(97, planet.id);
  ctx.fillStyle = 'rgba(140,160,200,0.16)';
  for (let i = 0; i < 26; i++) {
    const rx = rockRng() * W;
    const ry = 532 + rockRng() * 130;
    ctx.beginPath();
    ctx.ellipse(rx, ry, 6 + rockRng() * 22, 3 + rockRng() * 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(200,215,245,0.10)';
  for (let i = 0; i < 40; i++) {
    ctx.fillRect(rockRng() * W, 528 + rockRng() * 150, 2, 2);
  }
  // Resource nodes
  for (const node of scene.nodes) {
    if (node.taken) continue;
    const bob = Math.sin(time * 2.4 + node.x) * 3;
    const g = ctx.createRadialGradient(node.x, node.y + bob, 0, node.x, node.y + bob, 26);
    g.addColorStop(0, 'rgba(255,209,102,0.55)');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(node.x - 26, node.y + bob - 26, 52, 52);
    ctx.fillStyle = COLORS.gold;
    ctx.save();
    ctx.translate(node.x, node.y + bob);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
  }
  // Hazards
  for (const hz of scene.hazards) {
    ctx.fillStyle = hz.kind === 'radiation' ? 'rgba(255,90,90,0.25)' : hz.kind === 'storms' ? 'rgba(160,120,255,0.25)' : 'rgba(255,150,80,0.25)';
    ctx.beginPath();
    ctx.ellipse(hz.x, 540, hz.r, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.bad;
    ctx.font = '700 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠', hz.x, 528);
  }
  // Lander
  ctx.fillStyle = '#9db4d8';
  ctx.fillRect(scene.landerX - 22, 492, 44, 26);
  ctx.fillStyle = '#6ee7ff';
  ctx.fillRect(scene.landerX - 14, 498, 28, 8);
  ctx.strokeStyle = '#9db4d8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(scene.landerX - 16, 518);
  ctx.lineTo(scene.landerX - 24, 538);
  ctx.moveTo(scene.landerX + 16, 518);
  ctx.lineTo(scene.landerX + 24, 538);
  ctx.stroke();
  ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.dim;
  ctx.textAlign = 'center';
  ctx.fillText('LANDER', scene.landerX, 478);
  // Rover (drawn a touch large so its silhouette reads at a glance).
  const rx = scene.x;
  const ry = 540;
  ctx.save();
  ctx.translate(rx, ry);
  ctx.scale(1.3, 1.3);
  ctx.fillStyle = '#d7e3f5';
  roundRect(ctx, -20, -16, 40, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#6ee7ff';
  ctx.fillRect(-6, -26, 12, 10);
  ctx.strokeStyle = '#d7e3f5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(6, -38);
  ctx.stroke();
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.arc(7, -39, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#31456e';
  for (const wx of [-14, 0, 14]) {
    ctx.beginPath();
    ctx.arc(wx, 2, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8fa5c4';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(wx - 4, 2);
    ctx.lineTo(wx + 4, 2);
    ctx.stroke();
  }
  ctx.restore();
  // Dust puffs
  for (const p of scene.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = '#a8b8d8';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Expedition HUD
  panel(ctx, 14, 12, 460, 118, `ROVER EXPEDITION — ${planet.name.toUpperCase()}`);
  bar(ctx, 28, 66, 190, 10, scene.battery / scene.batteryMax, COLORS.accent, 'BATTERY', `${Math.ceil(scene.battery)}`);
  ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`Nodes ${scene.collected}/${scene.nodes.length} · Fuel ${Math.floor(run.fuel)} · Hull ${Math.floor(run.hull)}`, 238, 52);
  ctx.fillText('Return to the lander before the battery dies', 28, 84);
  if (planet.anomaly) {
    ctx.fillStyle = COLORS.gold;
    ctx.fillText('Anomaly signal strong here — collect a node to pinpoint it', 28, 102);
  }
}

export function drawTitle(ctx, run, ui, time) {
  drawBackdrop(ctx, time, Math.sin(time * 0.05) * 20, 0);
  // A hero planet and the ship crossing it.
  const hero = { id: 'hero', type: 'terran', colors: ['#3f9e6e', '#2b6cb0', '#7fd08a'], anomaly: false, scanned: false };
  drawPlanet(ctx, W / 2 + 250, 330, hero, 150, time);
  drawStar(ctx, 190, 150, { color: '#ffd97a', glow: '#ffedb8' }, 16, time);
  drawShip(ctx, W / 2 - 190 + Math.sin(time * 0.7) * 8, 320 + Math.cos(time * 0.9) * 6, 0.1, 2.1, 0.8);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.accent;
  ctx.font = '700 21px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('S S V', W / 2, 92);
  ctx.fillStyle = COLORS.ink;
  ctx.font = '800 64px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('STARFALL SURVEYOR', W / 2, 118);
  ctx.font = '500 19px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('Chart a lost sector. Recover the Ark beacons. Come home.', W / 2, 196);
  panel(ctx, W / 2 - 330, 470, 660, 150);
  ctx.font = '500 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'center';
  const lines = [
    'Warp the star lanes, scan strange worlds, land your rover,',
    'and bring back alloys, data and fuel enough to go further.',
    'Contract: chart 12 systems and recover 3 Ark beacons in 90 cycles.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 492 + i * 24));
  button(ctx, ui.mouse, W / 2 - 130, 566, 260, 44, '▶  BEGIN SURVEY', { size: 18 });
  ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.faint;
  ctx.fillText('Keyboard + mouse · H for help · M mute', W / 2, 640);
}

export function drawEndScreen(ctx, run, ui, time) {
  drawBackdrop(ctx, time);
  const win = run.over?.win;
  const hero = { id: 'end', type: 'ocean', colors: ['#2b6cb0', '#63b3ed', '#bee3f8'], anomaly: false, scanned: false };
  drawPlanet(ctx, W / 2, 250, hero, 110, time);
  drawShip(ctx, W / 2 + 170, 210, -0.4, 1.4, win ? 0.7 : 0);
  ctx.textAlign = 'center';
  ctx.fillStyle = win ? COLORS.gold : COLORS.bad;
  ctx.font = '800 48px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(win ? 'CONTRACT COMPLETE' : 'SURVEY LOST', W / 2, 400);
  ctx.font = '500 17px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.ink;
  const reasons = {
    contract: 'The sector is charted and the Ark beacons sing again. The guild pays in full.',
    hull: 'The Starfall broke apart under accumulated damage. The charts were never recovered.',
    deadline: 'Ninety cycles gone. The guild closes the contract and writes off the sector.',
    stranded: 'Out of fuel, out of reach. The distress beacon fades into the dark.',
  };
  ctx.fillText(reasons[run.over?.reason] ?? '', W / 2, 436);
  panel(ctx, W / 2 - 260, 470, 520, 130, 'EXPEDITION RECORD');
  ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  const rows = [
    `Systems charted: ${run.chartedCount}   Planets scanned: ${run.planetsScanned}   Landings: ${run.landings}`,
    `Beacons: ${run.beaconsFound}/3   Perfect scans: ${run.stats.scansPerfect}   Nodes: ${run.stats.nodesCollected}`,
    `Cycles used: ${run.cycles}   Credits: ${Math.floor(run.credits)}   Hull: ${Math.floor(run.hull)}`,
  ];
  rows.forEach((row, i) => ctx.fillText(row, W / 2 - 240, 508 + i * 26));
  ctx.fillStyle = COLORS.gold;
  ctx.font = '800 22px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`SCORE  ${ui.finalScore}`, W / 2, 628);
  button(ctx, ui.mouse, W / 2 - 140, 648, 280, 42, '↻  NEW SURVEY (R)', { size: 16 });
}
