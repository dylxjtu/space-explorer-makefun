// Canvas draw systems: star map and warp prices; orbital flight and scan
// reticle/reveal; rover terrain, hazards and lander; starbase exterior;
// ship instruments, beacon progress and discovery log. Painted backdrops
// have procedural fallbacks. Drawing does not change the survey rules.

import { MAP_H, MAP_W, planetPosition } from './galaxy.js';
import { rngFor } from './rng.js';
import { canWarp, contractProgress, warpCost, warpRange } from './state.js';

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

// Optional painted backdrop art (game/assets/*.jpg). Each layer falls back
// to the procedural render until its image has loaded, so the game
// plays identically with or without the art files.
const artLayers = { nebula: null, surface: null, station: null };
let artStarted = false;

export function loadArt() {
  if (artStarted || typeof Image === 'undefined') return;
  artStarted = true;
  const files = { nebula: 'assets/nebula.jpg', surface: 'assets/surface.jpg', station: 'assets/station.jpg' };
  for (const [key, src] of Object.entries(files)) {
    const img = new Image();
    img.onload = () => { artLayers[key] = img; };
    img.onerror = () => { artLayers[key] = null; };
    img.src = src;
  }
}

export function artReady(key) {
  const img = artLayers[key];
  return Boolean(img && img.complete && img.naturalWidth > 0);
}

// Draws an art layer cover-fit to the canvas; returns false (drawing
// nothing) when the layer is not loaded yet.
export function drawArtCover(ctx, key, alpha = 1) {
  if (!artReady(key)) return false;
  const img = artLayers[key];
  const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  ctx.restore();
  return true;
}

export function makeStarfield(seed) {
  const rng = rngFor(seed, 'starfield');
  const stars = [];
  for (let i = 0; i < 680; i++) {
    stars.push({
      x: rng() * W,
      y: rng() * H,
      r: 0.4 + rng() * 1.7,
      tw: rng() * Math.PI * 2,
      hue: rng() < 0.12 ? '#ffd9a0' : rng() < 0.2 ? '#a8c8ff' : '#ffffff',
    });
  }
  // A handful of bright stars with diffraction flares anchor the field.
  const flares = [];
  for (let i = 0; i < 9; i++) {
    flares.push({ x: rng() * W, y: rng() * H, r: 1.8 + rng() * 1.6, tw: rng() * Math.PI * 2, hue: rng() < 0.5 ? '#cfe4ff' : '#ffe9c4' });
  }
  const nebulae = [];
  const nebColors = ['#2b4a8f', '#5b3380', '#1a6b57', '#7a2d4e', '#21617e', '#3a3f8f'];
  for (let i = 0; i < 9; i++) {
    nebulae.push({
      x: rng() * W,
      y: rng() * H,
      r: 150 + rng() * 320,
      color: nebColors[i % nebColors.length],
      blobs: 3 + Math.floor(rng() * 3),
      seed: rng() * 100,
    });
  }
  starfieldCache = { stars, flares, nebulae };
  return starfieldCache;
}

export function drawBackdrop(ctx, time, driftX = 0, driftY = 0) {
  const grad = ctx.createLinearGradient(0, 0, W * 0.3, H);
  grad.addColorStop(0, '#0a1230');
  grad.addColorStop(0.5, '#0c1738');
  grad.addColorStop(1, '#05070f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Painted nebula layer under the procedural stars when present.
  const painted = drawArtCover(ctx, 'nebula', 0.85);
  if (painted) {
    ctx.fillStyle = 'rgba(5,8,20,0.34)';
    ctx.fillRect(0, 0, W, H);
  }
  if (!starfieldCache) makeStarfield(1);
  // Layered nebula clouds: several offset blobs per cloud so they read
  // as gas, not as flat discs.
  for (const n of starfieldCache.nebulae) {
    for (let b = 0; b < n.blobs; b++) {
      const bx = n.x + Math.sin(n.seed + b * 2.4) * n.r * 0.42;
      const by = n.y + Math.cos(n.seed * 1.3 + b * 1.9) * n.r * 0.3;
      const br = n.r * (0.45 + (b % 3) * 0.18);
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      g.addColorStop(0, n.color + '6e');
      g.addColorStop(0.55, n.color + '2e');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.fillRect(bx - br, by - br, br * 2, br * 2);
    }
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
  for (const f of starfieldCache.flares) {
    const tw = 0.7 + 0.3 * Math.sin(time * 1.3 + f.tw);
    ctx.globalAlpha = tw;
    ctx.fillStyle = f.hue;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = f.hue;
    ctx.lineWidth = 1;
    const len = f.r * 7 * tw;
    ctx.beginPath();
    ctx.moveTo(f.x - len, f.y);
    ctx.lineTo(f.x + len, f.y);
    ctx.moveTo(f.x, f.y - len);
    ctx.lineTo(f.x, f.y + len);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Gentle vignette so panels and ships pop against the field.
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.72);
  vg.addColorStop(0, 'transparent');
  vg.addColorStop(1, 'rgba(2,4,10,0.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

export function panel(ctx, x, y, w, h, title = null) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, 'rgba(10,20,40,0.98)');
  g.addColorStop(1, 'rgba(5,10,23,0.97)');
  ctx.fillStyle = g;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  // Sci-fi corner ticks and a lit top edge.
  ctx.strokeStyle = 'rgba(110,231,255,0.55)';
  ctx.lineWidth = 2;
  const t = 12;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + t); ctx.lineTo(x + 2, y + 2); ctx.lineTo(x + t, y + 2);
  ctx.moveTo(x + w - t, y + 2); ctx.lineTo(x + w - 2, y + 2); ctx.lineTo(x + w - 2, y + t);
  ctx.moveTo(x + 2, y + h - t); ctx.lineTo(x + 2, y + h - 2); ctx.lineTo(x + t, y + h - 2);
  ctx.moveTo(x + w - t, y + h - 2); ctx.lineTo(x + w - 2, y + h - 2); ctx.lineTo(x + w - 2, y + h - t);
  ctx.stroke();
  if (title) {
    ctx.fillStyle = COLORS.accent;
    ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(title, x + 14, y + 10);
    const tw = ctx.measureText(title).width;
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(x + 16 + tw, y + 16, 5, 5);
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
  const fill = f < 0.22 ? COLORS.bad : color;
  if (f > 0) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, fill);
    g.addColorStop(1, fill);
    ctx.fillStyle = g;
    roundRect(ctx, x, y, Math.max(6, w * f), h, 4);
    ctx.fill();
    // Segment ticks so the fill reads as an instrument, not a blob.
    ctx.fillStyle = 'rgba(5,8,18,0.35)';
    for (let sx = x + 12; sx < x + w * f - 2; sx += 12) ctx.fillRect(sx, y + 1, 1.5, h - 2);
  }
  ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.dim;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(label, x, y - 2);
  ctx.fillStyle = COLORS.ink;
  ctx.font = '800 22px system-ui, sans-serif';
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

export function drawShip(ctx, x, y, angle, scale = 1, thrust = 0, time = performance.now() / 1000) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  if (thrust > 0) {
    // Engine glow orb + layered flame with a white-hot core.
    const glow = ctx.createRadialGradient(-13, 0, 0, -13, 0, 16 + thrust * 10);
    glow.addColorStop(0, 'rgba(170,235,255,0.85)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(-34 - thrust * 12, -22, 44 + thrust * 12, 44);
    const flame = 18 + thrust * 34 + Math.sin(time * 25) * 4;
    const g = ctx.createLinearGradient(-12, 0, -12 - flame, 0);
    g.addColorStop(0, 'rgba(230,250,255,0.98)');
    g.addColorStop(0.35, 'rgba(120,200,255,0.8)');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-11, -4.5);
    ctx.lineTo(-12 - flame, 0);
    ctx.lineTo(-11, 4.5);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a survey frigate — long prow, swept wings, sensor dome.
  const hull = ctx.createLinearGradient(0, -16, 0, 16);
  hull.addColorStop(0, '#eef3fb');
  hull.addColorStop(0.5, '#c3d2e8');
  hull.addColorStop(1, '#8fa5c4');
  ctx.fillStyle = hull;
  ctx.strokeStyle = 'rgba(20,34,60,0.65)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(21, 0);
  ctx.lineTo(6, -5);
  ctx.lineTo(-4, -16);
  ctx.lineTo(-11, -16);
  ctx.lineTo(-13, -5);
  ctx.lineTo(-14, 5);
  ctx.lineTo(-11, 16);
  ctx.lineTo(-4, 16);
  ctx.lineTo(6, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Wing panels + spine stripe.
  ctx.fillStyle = '#5f7ca6';
  ctx.beginPath();
  ctx.moveTo(-4, -15); ctx.lineTo(-11, -15); ctx.lineTo(-12, -6); ctx.lineTo(-5, -6); ctx.closePath();
  ctx.moveTo(-4, 15); ctx.lineTo(-11, 15); ctx.lineTo(-12, 6); ctx.lineTo(-5, 6); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-2, -1.2, 14, 2.4);
  // Sensor dome with a bright core.
  const dome = ctx.createRadialGradient(3, -1, 0, 4, 0, 4.4);
  dome.addColorStop(0, '#eaffff');
  dome.addColorStop(0.5, '#6ee7ff');
  dome.addColorStop(1, '#2b7ea6');
  ctx.fillStyle = dome;
  ctx.beginPath();
  ctx.arc(4, 0, 3.8, 0, Math.PI * 2);
  ctx.fill();
  // Blinking navigation lights: port red, starboard green, tail white.
  const blink = Math.sin(time / 0.26) > 0;
  ctx.fillStyle = blink ? '#ff6b6b' : '#7a2e2e';
  ctx.beginPath(); ctx.arc(-10, -15, 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = blink ? '#57e389' : '#2e6b42';
  ctx.beginPath(); ctx.arc(-10, 15, 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = blink ? '#ffffff' : '#8fa5c4';
  ctx.beginPath(); ctx.arc(-13, 0, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// A docked starbase: central hub, rotating habitat ring, docking arms
// and solar wings, with blinking beacons. Drawn in system view and
// behind the shop so the station reads as a place, not a menu.
export function drawStation(ctx, x, y, time, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // Soft dock glow.
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 95);
  glow.addColorStop(0, 'rgba(110,231,255,0.16)');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(-95, -95, 190, 190);
  // Solar wings.
  ctx.fillStyle = '#2b4a7a';
  ctx.strokeStyle = '#6ee7ff';
  ctx.lineWidth = 1;
  for (const dir of [-1, 1]) {
    ctx.fillRect(dir > 0 ? 34 : -84, -9, 50, 18);
    ctx.strokeRect(dir > 0 ? 34 : -84, -9, 50, 18);
    ctx.beginPath();
    for (let i = 1; i < 4; i++) {
      const px = dir > 0 ? 34 + i * 12.5 : -84 + i * 12.5;
      ctx.moveTo(px, -9); ctx.lineTo(px, 9);
    }
    ctx.stroke();
  }
  // Habitat ring (slowly rotating dashes) + spokes.
  ctx.strokeStyle = '#c9d8ef';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 46, 30, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 14]);
  ctx.lineDashOffset = -time * 6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 46, 30, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#8fa5c4';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-46, 0); ctx.lineTo(46, 0);
  ctx.moveTo(0, -30); ctx.lineTo(0, 30);
  ctx.stroke();
  // Central hub tower.
  const hub = ctx.createLinearGradient(-9, 0, 9, 0);
  hub.addColorStop(0, '#8fa5c4');
  hub.addColorStop(0.5, '#eef3fb');
  hub.addColorStop(1, '#7d94b8');
  ctx.fillStyle = hub;
  roundRect(ctx, -9, -34, 18, 68, 5);
  ctx.fill();
  ctx.fillStyle = '#6ee7ff';
  for (let i = 0; i < 5; i++) ctx.fillRect(-5, -26 + i * 12, 10, 3.5);
  // Docking arm + beacon.
  ctx.strokeStyle = '#c9d8ef';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 34); ctx.lineTo(0, 52);
  ctx.stroke();
  const blink = Math.sin(time * 4) > 0;
  ctx.fillStyle = blink ? '#ffd166' : '#8a6d2f';
  ctx.beginPath(); ctx.arc(0, -40, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = blink ? '#ff6b6b' : '#7a2e2e';
  ctx.beginPath(); ctx.arc(-46, 0, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = blink ? '#57e389' : '#2e6b42';
  ctx.beginPath(); ctx.arc(46, 0, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawStar(ctx, x, y, star, r, time) {
  const pulse = 1 + Math.sin(time * 2.1 + x) * 0.04;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 5.2 * pulse);
  glow.addColorStop(0, star.glow);
  glow.addColorStop(0.22, star.color + '99');
  glow.addColorStop(0.55, star.color + '33');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 5.5, y - r * 5.5, r * 11, r * 11);
  // Diffraction spikes.
  ctx.strokeStyle = star.color;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1.2;
  const len = r * 3.4 * pulse;
  ctx.beginPath();
  ctx.moveTo(x - len, y); ctx.lineTo(x + len, y);
  ctx.moveTo(x, y - len); ctx.lineTo(x, y + len);
  ctx.stroke();
  ctx.globalAlpha = 1;
  const core = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.45, star.color);
  core.addColorStop(1, star.color);
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function drawPlanet(ctx, x, y, planet, r, time) {
  const [c1, c2, c3] = planet.colors;
  // Atmosphere halo behind the limb.
  const atmo = ctx.createRadialGradient(x, y, r * 0.9, x, y, r * 1.45);
  atmo.addColorStop(0, c3 + '55');
  atmo.addColorStop(0.6, c1 + '22');
  atmo.addColorStop(1, 'transparent');
  ctx.fillStyle = atmo;
  ctx.fillRect(x - r * 1.5, y - r * 1.5, r * 3, r * 3);
  // Ring system for gas giants (back half first).
  const ringed = planet.type === 'gas';
  if (ringed) {
    ctx.strokeStyle = c3 + '88';
    ctx.lineWidth = Math.max(2, r * 0.14);
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.65, r * 0.42, -0.18, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(x - r * 0.42, y - r * 0.42, r * 0.08, x, y, r);
  g.addColorStop(0, c3);
  g.addColorStop(0.42, c1);
  g.addColorStop(1, c2);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  // Surface detail, seeded per planet so it stays put.
  const rng = rngFor(planet.id.length * 7919, planet.id);
  ctx.globalAlpha = 0.38;
  ctx.fillStyle = c2;
  for (let i = 0; i < 6; i++) {
    const bx = x + (rng() - 0.5) * r * 1.4;
    const by = y + (rng() - 0.5) * r * 1.4;
    ctx.beginPath();
    ctx.ellipse(bx, by, r * (0.16 + rng() * 0.3), r * (0.09 + rng() * 0.16), rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (planet.type === 'gas') {
    ctx.globalAlpha = 0.55;
    for (let i = -2; i <= 2; i++) {
      ctx.fillStyle = i % 2 ? c3 : c1;
      ctx.fillRect(x - r, y + i * r * 0.3 - r * 0.07, r * 2, r * 0.14);
    }
    // Great storm oval.
    ctx.fillStyle = '#ff9d7a';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.25, y + r * 0.28, r * 0.24, r * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (planet.type === 'terran' || planet.type === 'ocean' || planet.type === 'jungle') {
    // Cloud swirls.
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) {
      const cy = y + (rng() - 0.5) * r * 1.3;
      ctx.beginPath();
      ctx.ellipse(x + (rng() - 0.5) * r, cy, r * (0.3 + rng() * 0.35), r * 0.07, (rng() - 0.5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (planet.type === 'ice') {
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(x, y - r * 0.86, r * 0.55, r * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.9, r * 0.4, r * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (planet.type === 'volcanic') {
    // Glowing lava cracks.
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = Math.max(1, r * 0.05);
    for (let i = 0; i < 4; i++) {
      let lx = x + (rng() - 0.5) * r;
      let ly = y + (rng() - 0.5) * r;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      for (let s = 0; s < 3; s++) { lx += (rng() - 0.5) * r * 0.5; ly += (rng() - 0.5) * r * 0.5; ctx.lineTo(lx, ly); }
      ctx.stroke();
    }
  }
  if (planet.type === 'desert') {
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = c3;
    ctx.lineWidth = Math.max(1, r * 0.06);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(x, y + r * (0.2 + i * 0.25), r * (0.7 - i * 0.12), r * 0.12, 0, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  }
  // Night side terminator + specular glint.
  const shade = ctx.createLinearGradient(x - r, y, x + r, y);
  shade.addColorStop(0, 'transparent');
  shade.addColorStop(0.62, 'transparent');
  shade.addColorStop(1, 'rgba(2,4,12,0.62)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.38, y - r * 0.42, r * 0.16, r * 0.09, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (ringed) {
    ctx.strokeStyle = c3 + 'aa';
    ctx.lineWidth = Math.max(2, r * 0.14);
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.65, r * 0.42, -0.18, 0, Math.PI);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(200,228,255,0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  if (planet.anomaly && planet.scanned) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 3);
    ctx.strokeStyle = `rgba(255,209,102,${0.45 + pulse * 0.5})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(x, y, r + 7 + pulse * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLORS.gold;
    ctx.font = `700 ${Math.max(12, r * 0.5)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('!', x + r * 0.75, y - r * 0.75);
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
  const hp = mapToScreen(here.x, here.y);
  // Regional nebula glow behind systems that sit in one.
  for (const s of systems) {
    if (!s.nebula) continue;
    const p = mapToScreen(s.x, s.y);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 85);
    g.addColorStop(0, s.nebula + '66');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(p.x - 85, p.y - 85, 170, 170);
  }
  // Warp range ring around the ship's system (double ring).
  const scaleX = (W - 56 * 2 - 300) / MAP_W;
  ctx.strokeStyle = 'rgba(110,231,255,0.32)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([8, 6]);
  ctx.lineDashOffset = -time * 8;
  ctx.beginPath();
  ctx.arc(hp.x, hp.y, range * scaleX, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(110,231,255,0.12)';
  ctx.beginPath();
  ctx.arc(hp.x, hp.y, range * scaleX * 0.66, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // Lanes: a soft glow pass under a bright core; reachable lanes from
  // here carry animated dashes so the route choice reads at a glance.
  for (const pass of [0, 1]) {
    for (const s of systems) {
      const a = mapToScreen(s.x, s.y);
      for (const n of s.lanes) {
        if (n <= s.index) continue;
        const b = mapToScreen(systems[n].x, systems[n].y);
        const fromHere = s.index === here.index || n === here.index;
        const d = Math.hypot(s.x - systems[n].x, s.y - systems[n].y);
        const live = fromHere && d <= range;
        const plotted = ui.hoverSystem >= 0 && ((s.index === here.index && n === ui.hoverSystem) || (n === here.index && s.index === ui.hoverSystem));
        if (pass === 0) {
          ctx.strokeStyle = plotted ? 'rgba(110,231,255,0.35)' : live ? 'rgba(110,231,255,0.14)' : 'rgba(90,120,180,0.07)';
          ctx.lineWidth = plotted ? 9 : live ? 6 : 3;
        } else {
          ctx.strokeStyle = plotted ? '#a5f3ff' : live ? 'rgba(110,231,255,0.75)' : 'rgba(110,145,205,0.3)';
          ctx.lineWidth = plotted ? 3 : live ? 2 : 1.2;
          if (live) { ctx.setLineDash([7, 5]); ctx.lineDashOffset = -time * 22; }
        }
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  for (const s of systems) {
    const p = mapToScreen(s.x, s.y);
    const isHere = s.index === here.index;
    const hovered = ui.hoverSystem === s.index;
    const known = s.charted;
    const r = isHere ? 11 : hovered ? 10 : 7.5;
    if (!known && !isHere) ctx.globalAlpha = 0.55;
    drawStar(ctx, p.x, p.y, s.star, r, time + s.index);
    ctx.globalAlpha = 1;
    // Charted systems show their worlds as tiny orbiting dots.
    if (known) {
      s.planets.forEach((pl, i) => {
        const ang = time * 0.5 + i * 2.1 + s.index;
        ctx.fillStyle = pl.colors[0];
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(ang) * (r + 7), p.y + Math.sin(ang) * (r + 7) * 0.7, 2.2, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    if (s.starbase) {
      // Station glyph: ring + hub, gold for starbases.
      ctx.strokeStyle = COLORS.gold;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 16, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = COLORS.gold;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('STARBASE', p.x, p.y - 22);
    }
    if (s.planets.some((pl) => pl.anomaly && pl.scanned)) {
      const pulse = 0.6 + 0.4 * Math.sin(time * 4);
      ctx.fillStyle = `rgba(255,209,102,${pulse})`;
      ctx.font = '800 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', p.x + 15, p.y - 10);
    }
    ctx.font = `${isHere || hovered ? '700' : '600'} 12.5px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = isHere ? COLORS.accent : known ? COLORS.ink : COLORS.faint;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(known ? s.name : '· · ·', p.x, p.y + 15);
    if (hovered && !isHere) {
      const cost = warpCost(run, here, s);
      const inRange = Math.hypot(here.x - s.x, here.y - s.y) <= range;
      const label = inRange ? `warp ${cost} fuel` : 'out of range';
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      const tw = ctx.measureText(label).width + 16;
      ctx.fillStyle = 'rgba(8,16,34,0.92)';
      roundRect(ctx, p.x - tw / 2, p.y + 30, tw, 20, 6);
      ctx.fill();
      ctx.fillStyle = inRange && run.fuel >= cost ? COLORS.good : COLORS.bad;
      ctx.fillText(label, p.x, p.y + 34);
    }
  }
  // A lit, labeled pair of alternatives for the frozen cover shot.
  if (ui.routeFocus) {
    for (const [index, lead] of [[ui.routeFocus.detour, false], [ui.routeFocus.beacon, true]]) {
      const s = systems[index];
      if (!s || s === here) continue;
      const p = mapToScreen(s.x, s.y);
      const color = lead ? COLORS.gold : COLORS.accent;
      const check = canWarp(run, index);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      if (lead) ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.moveTo(hp.x, hp.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.setLineDash([]);
      drawStar(ctx, p.x, p.y, s.star, 15, time);
      s.planets.forEach((planet, i) => {
        const angle = -Math.PI + i * Math.PI / Math.max(1, s.planets.length - 1);
        drawPlanet(ctx, p.x + Math.cos(angle) * 46, p.y + Math.sin(angle) * 34, planet, 9 + i % 3 * 3, time);
      });
      const label = lead ? 'FINAL ARK SIGNAL' : s.starbase ? 'REFUEL AT STARBASE' : 'SHORT JUMP';
      panel(ctx, p.x - 103, p.y + 18, 206, 48);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillStyle = color;
      ctx.fillText(label, p.x, p.y + 23);
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillStyle = COLORS.ink;
      ctx.fillText(`${check.cost} fuel · ${check.ok ? 'IN REACH' : 'SHORT ON FUEL'}`, p.x, p.y + 43);
    }
  }
  // The ship, large enough to read as the player's vessel, with a
  // pulsing locator ring.
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.6);
  ctx.strokeStyle = `rgba(110,231,255,${0.35 + pulse * 0.4})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(hp.x, hp.y - 26, 24 + pulse * 3, 0, Math.PI * 2);
  ctx.stroke();
  drawShip(ctx, hp.x, hp.y - 26, -Math.PI / 2 + Math.sin(time * 1.3) * 0.12, ui.routeFocus ? 2.35 : 1.8, 0.65, time);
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
  // Resource chips: credits, alloys, data, cargo — each with its own
  // colour swatch so the figures read at a glance.
  const chips = [
    ['#ffd166', `Credits ${Math.floor(run.credits)}`],
    ['#ffb454', `Alloys ${run.alloys}`],
    ['#6ee7ff', `Data ${run.data}`],
    ['#a7e8c8', `Cargo ${run.alloys + run.data}/${run.cargoMax}`],
  ];
  ctx.font = '600 12.5px "Segoe UI", system-ui, sans-serif';
  ctx.textBaseline = 'top';
  let chipX = 28;
  for (const [color, text] of chips) {
    const tw = ctx.measureText(text).width + 22;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRect(ctx, chipX, 82, tw, 18, 5);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillRect(chipX + 6, 87, 7, 7);
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = 'left';
    ctx.fillText(text, chipX + 17, 84);
    chipX += tw + 6;
  }
  ctx.font = '600 12.5px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(`Cycle ${run.cycles}`, 28, 103);
  }

  const p = contractProgress(run);
  panel(ctx, W - 314, 12, 300, 106, 'SURVEY CONTRACT');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.fillText('SYSTEMS CHARTED', W - 300, 59);
  ctx.fillText('ARK BEACONS', W - 300, 83);
  ctx.fillStyle = p.cyclesLeft < 15 ? COLORS.bad : COLORS.dim;
  ctx.fillText(`${p.cyclesLeft} cycles left`, W - 300, 105);
  ctx.textAlign = 'right';
  ctx.font = '800 23px system-ui, sans-serif';
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(`${p.charted}/${p.chartTarget}`, W - 31, 59);
  ctx.fillStyle = COLORS.gold;
  ctx.fillText(`${p.beacons}/${p.beaconTarget}`, W - 31, 84);
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText('◆'.repeat(p.beacons) + '◇'.repeat(Math.max(0, p.beaconTarget - p.beacons)), W - 94, 83);

  // Latest log line as a ticker along the bottom.
  const last = run.log[run.log.length - 1];
  if (last) {
    ctx.fillStyle = 'rgba(6,10,24,0.85)';
    ctx.fillRect(0, H - 30, W, 30);
    ctx.fillStyle = last.kind === 'beacon' ? COLORS.gold : COLORS.accent;
    ctx.fillRect(0, H - 30, 3, 30);
    ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = last.kind === 'beacon' ? COLORS.gold : COLORS.dim;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`▸ ${last.text}`, 16, H - 15);
  }
}

export function drawLogPanel(ctx, run, x, y, w, h) {
  panel(ctx, x, y, w, h, "SHIP'S LOG");
  const lineHeight = h >= 200 ? 22 : 17;
  ctx.font = `600 ${h >= 200 ? 16 : 13}px system-ui, sans-serif`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  // Keep whole entries: accumulate wrapped lines from the newest entry
  // backwards until the panel is full, so no orphan wrap line leads.
  const maxLines = Math.floor((h - 52) / lineHeight);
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
      ly += lineHeight;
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

function drawOrbitalScene(ctx, system, ui, time) {
  const cx = W / 2 - 90;
  const cy = H / 2 + 26;
  const VIS = 1.55; // planets render larger than their logic radius
  // Orbit rings + a dust belt on the widest orbit.
  for (const planet of system.planets) {
    ctx.strokeStyle = 'rgba(110,150,220,0.22)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, planet.orbitR, planet.orbitR * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const beltR = Math.max(...system.planets.map((p) => p.orbitR)) + 26;
  const beltRng = rngFor(system.index * 31 + 7, 'belt');
  ctx.fillStyle = 'rgba(190,205,235,0.5)';
  for (let i = 0; i < 70; i++) {
    const ang = beltRng() * Math.PI * 2;
    const rr = beltR + (beltRng() - 0.5) * 14;
    ctx.fillRect(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr * 0.62, 1.8, 1.8);
  }
  drawStar(ctx, cx, cy, system.star, 34, time);
  ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'center';
  ctx.fillText(system.name, cx, cy - 64);
  ctx.font = '500 12px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(`${system.star.label} star${system.starbase ? ' · STARBASE' : ''}`, cx, cy - 47);
  // The starbase station orbits beside the star when this system has one.
  if (system.starbase) {
    const sx = cx + 118;
    const sy = cy - 88;
    drawStation(ctx, sx, sy, time, 0.85);
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = COLORS.gold;
    ctx.fillText('STARBASE', sx, sy + 62);
  }

  for (const planet of system.planets) {
    const pos = planetPosition(system, planet, time);
    const px = cx + pos.x;
    const py = cy + pos.y;
    const vr = planet.radius * VIS;
    const selected = ui.selectedPlanet === planet.id;
    drawPlanet(ctx, px, py, planet, vr, time);
    // A moon for the larger worlds.
    if (planet.radius > 23) {
      const ma = time * 0.9 + planet.phase * 3;
      const mx = px + Math.cos(ma) * (vr + 14);
      const my = py + Math.sin(ma) * (vr + 14) * 0.6;
      ctx.fillStyle = '#c9d4e6';
      ctx.beginPath();
      ctx.arc(mx, my, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(90,110,150,0.6)';
      ctx.beginPath();
      ctx.arc(mx - 1, my - 1, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (selected) {
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 2;
      ctx.setLineDash([9, 6]);
      ctx.lineDashOffset = -time * 14;
      ctx.beginPath();
      ctx.arc(px, py, vr + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // Target brackets.
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 2.4;
      const b = vr + 16;
      const L = 12;
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.moveTo(px + sx * b, py + sy * b - sy * L);
        ctx.lineTo(px + sx * b, py + sy * b);
        ctx.lineTo(px + sx * b - sx * L, py + sy * b);
      }
      ctx.stroke();
    }
    // Name label on a dark chip so it survives shrinking.
    const label = planet.name;
    const sub = planet.scanned ? `${planet.typeLabel} · ${planet.richness} nodes` : 'unscanned';
    ctx.font = '700 12.5px "Segoe UI", system-ui, sans-serif';
    const tw = Math.max(ctx.measureText(label).width, ctx.measureText(sub).width) + 14;
    ctx.fillStyle = 'rgba(6,11,24,0.78)';
    roundRect(ctx, px - tw / 2, py + vr + 6, tw, 32, 6);
    ctx.fill();
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = 'center';
    ctx.fillText(label, px, py + vr + 9);
    ctx.font = '500 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = planet.scanned ? '#a7e8c8' : COLORS.faint;
    ctx.fillText(sub, px, py + vr + 23);
  }

}

export function drawSystemView(ctx, run, ui, time) {
  const system = run.galaxy.systems[run.systemIndex];
  if (ui.scanCloseup && ui.scanResult) {
    drawPlanet(ctx, 385, 335, ui.scanResult.planet, 154, time);
    ctx.strokeStyle = 'rgba(110,231,255,0.65)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(385, 335, 174, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    drawOrbitalScene(ctx, system, ui, time);
  }

  // Scan beam: a pulsing cone from the ship to the planet under scan,
  // with expanding reticle rings where it lands.
  const scan = ui.scan ?? ui.scanResult;
  if (scan) {
    const { planet } = scan;
    const pos = planetPosition(system, planet, time);
    const px = ui.scanCloseup ? 385 : W / 2 - 90 + pos.x;
    const py = ui.scanCloseup ? 335 : H / 2 + 26 + pos.y;
    const vr = ui.scanCloseup ? 154 : planet.radius * 1.55;
    const beam = ctx.createLinearGradient(ui.ship.x, ui.ship.y, px, py);
    beam.addColorStop(0, 'rgba(110,231,255,0.5)');
    beam.addColorStop(1, 'rgba(110,231,255,0.06)');
    ctx.fillStyle = beam;
    const ang = Math.atan2(py - ui.ship.y, px - ui.ship.x);
    const spread = ui.scanCloseup ? 0.62 : 0.24;
    ctx.beginPath();
    ctx.moveTo(ui.ship.x, ui.ship.y);
    ctx.lineTo(px + Math.cos(ang + Math.PI / 2) * vr * spread, py + Math.sin(ang + Math.PI / 2) * vr * spread);
    ctx.lineTo(px - Math.cos(ang + Math.PI / 2) * vr * spread, py - Math.sin(ang + Math.PI / 2) * vr * spread);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(165,243,255,0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ui.ship.x, ui.ship.y);
    ctx.lineTo(px, py);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const phase = (time * 0.9 + i / 3) % 1;
      ctx.strokeStyle = `rgba(110,231,255,${0.65 * (1 - phase)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, vr + 4 + phase * 26, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // The ship flies with thrust and drift inside the system.
  if (ui.ship.trail.length > 1) {
    for (let i = 1; i < ui.ship.trail.length; i++) {
      const t0 = ui.ship.trail[i - 1];
      const t1 = ui.ship.trail[i];
      const frac = i / ui.ship.trail.length;
      ctx.strokeStyle = `rgba(110,231,255,${0.12 + frac * 0.65})`;
      ctx.lineWidth = 2 + frac * (ui.scanCloseup ? 9 : 4);
      ctx.beginPath();
      ctx.moveTo(t0.x, t0.y);
      ctx.lineTo(t1.x, t1.y);
      ctx.stroke();
    }
  }
  drawShip(ctx, ui.ship.x, ui.ship.y, ui.ship.angle, ui.scanCloseup ? 3.1 : 1.75, ui.ship.thrust, time);
}

export function drawScanResult(ctx, run, ui, time) {
  const { planet, dataGain, quality, started } = ui.scanResult;
  const age = Math.max(0, time - started);
  const system = run.galaxy.systems[run.systemIndex];
  const pos = planetPosition(system, planet, time);
  const px = ui.scanCloseup ? 385 : W / 2 - 90 + pos.x;
  const py = ui.scanCloseup ? 335 : H / 2 + 26 + pos.y;
  for (let i = 0; i < planet.richness; i++) {
    const a = 2.7 + i * 1.85;
    const d = (0.25 + (i % 3) * 0.15) * (ui.scanCloseup ? 154 : planet.radius * 1.55);
    const size = ui.scanCloseup ? 10 : 4;
    ctx.save();
    ctx.translate(px + Math.cos(a) * d, py + Math.sin(a) * d);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = COLORS.gold;
    ctx.strokeStyle = '#102138';
    ctx.lineWidth = ui.scanCloseup ? 3 : 1.5;
    ctx.fillRect(-size, -size, 2 * size, 2 * size);
    ctx.strokeRect(-size, -size, 2 * size, 2 * size);
    ctx.restore();
  }
  if (ui.scanCloseup) {
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.accent;
    ctx.fillText(`+${dataGain} DATA`, 717, 290 - Math.min(1, age) * 30);
  }
  const w = ui.scanCloseup ? 740 : 490;
  const x = ui.scanCloseup ? 112 : (W - w) / 2;
  const y = ui.scanCloseup ? 546 : 563;
  panel(ctx, x, y, w, ui.scanCloseup ? 111 : 88);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${ui.scanCloseup ? 43 : 26}px system-ui, sans-serif`;
  ctx.fillStyle = planet.anomaly ? COLORS.gold : COLORS.accent;
  ctx.fillText(planet.anomaly ? 'ANOMALY DETECTED' : 'SCAN COMPLETE', x + w / 2, y + 32);
  ctx.font = `700 ${ui.scanCloseup ? 24 : 16}px system-ui, sans-serif`;
  ctx.fillStyle = COLORS.ink;
  const yieldText = ui.scanCloseup ? '' : ` · +${dataGain} data`;
  ctx.fillText(`${Math.round(quality * 100)}% signal · ${planet.richness} nodes revealed${yieldText}`, x + w / 2, y + (ui.scanCloseup ? 77 : 63));
}

export function drawScanOverlay(ctx, run, ui) {
  const scan = ui.scan;
  const w = 560;
  const x = W / 2 - w / 2;
  const y = H - 190;
  panel(ctx, x, y, w, 128, `SCANNING ${scan.planet.name.toUpperCase()}`);
  // Pass pips + live quality readout.
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < scan.scores.length ? COLORS.good : i === scan.pass ? COLORS.accent : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(x + w - 92 + i * 22, y + 22, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.dim;
  ctx.textAlign = 'right';
  const liveQ = Math.max(0, Math.min(1, 1 - Math.abs(scan.position - scan.center) / 0.3));
  ctx.fillText(`signal ${Math.round(liveQ * 100)}%`, x + w - 130, y + 14);
  const trackX = x + 30;
  const trackW = w - 60;
  const trackY = y + 66;
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  roundRect(ctx, trackX, trackY, trackW, 18, 6);
  ctx.fill();
  // Tick marks along the track.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let i = 1; i < 10; i++) ctx.fillRect(trackX + (trackW / 10) * i, trackY + 3, 1.5, 12);
  const sweet = scan.sweet;
  const sweetX = trackX + (scan.center - sweet / 2) * trackW;
  const sg = ctx.createLinearGradient(sweetX, trackY, sweetX + sweet * trackW, trackY);
  sg.addColorStop(0, 'rgba(123,228,149,0.35)');
  sg.addColorStop(0.5, 'rgba(123,228,149,0.85)');
  sg.addColorStop(1, 'rgba(123,228,149,0.35)');
  ctx.fillStyle = sg;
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
  ctx.fillRect(trackX + pos * trackW - 1, trackY, 2, 18);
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
  // Painted surface vista as the sky/horizon backdrop when present;
  // the procedural sky is the fallback and the gameplay ground (y>=520)
  // is always drawn over it so nodes and hazards stay readable.
  const painted = drawArtCover(ctx, 'surface', 0.92);
  if (!painted) {
    drawBackdrop(ctx, time, scene.x * 0.01, 0);
  } else {
    ctx.fillStyle = 'rgba(6,9,22,0.18)';
    ctx.fillRect(0, 0, W, 540);
  }
  const sky = ctx.createLinearGradient(0, 0, 0, 540);
  sky.addColorStop(0, planet.colors[1] + '14');
  sky.addColorStop(0.7, planet.colors[0] + '2e');
  sky.addColorStop(1, planet.colors[0] + '4d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, 540);
  if (!painted) {
    drawPlanet(ctx, W - 300, 168, planet, 62, time);
    ctx.fillStyle = '#d7e0f0';
    ctx.beginPath();
    ctx.arc(W - 150, 96, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(110,130,170,0.55)';
    ctx.beginPath();
    ctx.arc(W - 154, 92, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Two mountain layers for depth, the far one hazed by atmosphere.
  const ridge = (base, amp, seedOff, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, base);
    for (let x = 0; x <= W; x += 32) {
      ctx.lineTo(x, base - Math.abs(Math.sin(x * 0.006 + scene.seed + seedOff)) * amp - Math.cos(x * 0.017 + seedOff) * amp * 0.3);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();
  };
  // Over painted art the far ridge drops to a faint haze so the
  // painted canyon stays the midground; the near ridge still grounds
  // the gameplay strip (and hides the painting's own foreground).
  ridge(486, painted ? 56 : 92, 2.1, planet.colors[1] + (painted ? '2b' : '59'));
  ridge(516, 58, 0, 'rgba(16,24,48,0.96)');
  // Ground: planet-tinted strata with a lit horizon line.
  const ground = ctx.createLinearGradient(0, 520, 0, H);
  ground.addColorStop(0, '#1a2444');
  ground.addColorStop(0.25, '#131a30');
  ground.addColorStop(1, '#0a0f20');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 520, W, H - 520);
  ctx.fillStyle = planet.colors[2] + 'b3';
  ctx.fillRect(0, 520, W, 4);
  ctx.strokeStyle = 'rgba(140,165,215,0.13)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 556 + i * 38);
    for (let x = 0; x <= W; x += 64) ctx.lineTo(x, 556 + i * 38 + Math.sin(x * 0.01 + i * 2) * 4);
    ctx.stroke();
  }
  const rockRng = rngFor(97, planet.id);
  ctx.fillStyle = 'rgba(150,170,215,0.18)';
  for (let i = 0; i < 30; i++) {
    const rx = rockRng() * W;
    const ry = 532 + rockRng() * 130;
    ctx.beginPath();
    ctx.ellipse(rx, ry, 6 + rockRng() * 24, 3 + rockRng() * 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(210,225,250,0.12)';
  for (let i = 0; i < 46; i++) {
    ctx.fillRect(rockRng() * W, 528 + rockRng() * 150, 2, 2);
  }
  // Crystal outcrops tinted by the planet's richest resource.
  for (let i = 0; i < 7; i++) {
    const cxp = rockRng() * W;
    const s = 7 + rockRng() * 11;
    ctx.fillStyle = planet.colors[2] + 'b3';
    ctx.beginPath();
    ctx.moveTo(cxp - s, 536);
    ctx.lineTo(cxp, 536 - s * 1.9);
    ctx.lineTo(cxp + s, 536);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.moveTo(cxp, 536 - s * 1.9);
    ctx.lineTo(cxp + s * 0.4, 536);
    ctx.lineTo(cxp, 536);
    ctx.closePath();
    ctx.fill();
  }
  // Mark the unresolved lead separately from the volatile pickup icons.
  if (planet.anomaly && scene.nodes.length) {
    const bx = Math.max(115, Math.min(W - 115, scene.beaconX ?? scene.nodes.at(-1).x));
    const beam = ctx.createLinearGradient(0, 181, 0, 536);
    beam.addColorStop(0, 'rgba(255,209,102,0.10)');
    beam.addColorStop(1, 'rgba(255,209,102,0.85)');
    ctx.fillStyle = beam;
    ctx.fillRect(bx - 13, 181, 26, 355);
    ctx.fillStyle = 'rgba(255,246,195,0.82)';
    ctx.fillRect(bx - 3, 188, 6, 348);
    panel(ctx, bx - 106, 139, 212, 42);
    ctx.font = '900 25px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLORS.gold;
    ctx.fillText('ARK SIGNAL', bx, 160);
  }
  // Resource nodes
  for (const node of scene.nodes) {
    if (node.taken) continue;
    const bob = Math.sin(time * 2.4 + node.x) * 3;
    const g = ctx.createRadialGradient(node.x, node.y + bob, 0, node.x, node.y + bob, 30);
    g.addColorStop(0, 'rgba(255,209,102,0.6)');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(node.x - 30, node.y + bob - 30, 60, 60);
    ctx.fillStyle = COLORS.gold;
    ctx.save();
    ctx.translate(node.x, node.y + bob);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-8, -8, 16, 16);
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(-8, -8, 8, 8);
    ctx.restore();
    // Sparkle cross.
    const sp = 0.5 + 0.5 * Math.sin(time * 3.4 + node.x);
    ctx.strokeStyle = `rgba(255,240,190,${sp})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(node.x - 13, node.y + bob); ctx.lineTo(node.x + 13, node.y + bob);
    ctx.moveTo(node.x, node.y + bob - 13); ctx.lineTo(node.x, node.y + bob + 13);
    ctx.stroke();
  }
  // Hazards
  for (const hz of scene.hazards) {
    const hzColor = hz.kind === 'radiation' ? '255,90,90' : hz.kind === 'storms' ? '170,130,255' : '255,160,80';
    ctx.fillStyle = `rgba(${hzColor},0.22)`;
    ctx.beginPath();
    ctx.ellipse(hz.x, 540, hz.r, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(${hzColor},0.75)`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 5]);
    ctx.lineDashOffset = -time * 12;
    ctx.beginPath();
    ctx.ellipse(hz.x, 540, hz.r, 16, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const hx = Math.max(76, Math.min(W - 76, hz.x));
    panel(ctx, hx - 70, 573, 140, 32);
    ctx.fillStyle = COLORS.bad;
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`⚠ ${hz.kind.toUpperCase()}`, hx, 589);
  }
  // Lander with a blinking beacon and a pool of light.
  const pool = ctx.createRadialGradient(scene.landerX, 540, 0, scene.landerX, 540, 70);
  pool.addColorStop(0, 'rgba(160,220,255,0.2)');
  pool.addColorStop(1, 'transparent');
  ctx.fillStyle = pool;
  ctx.fillRect(scene.landerX - 70, 500, 140, 60);
  ctx.fillStyle = '#aebfe0';
  roundRect(ctx, scene.landerX - 26, 488, 52, 30, 5);
  ctx.fill();
  ctx.fillStyle = '#6ee7ff';
  ctx.fillRect(scene.landerX - 16, 495, 32, 9);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(scene.landerX - 26, 512, 52, 4);
  ctx.strokeStyle = '#aebfe0';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(scene.landerX - 18, 518);
  ctx.lineTo(scene.landerX - 28, 540);
  ctx.moveTo(scene.landerX + 18, 518);
  ctx.lineTo(scene.landerX + 28, 540);
  ctx.stroke();
  ctx.fillStyle = Math.sin(time * 4) > 0 ? '#ff6b6b' : '#7a2e2e';
  ctx.beginPath();
  ctx.arc(scene.landerX, 484, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.dim;
  ctx.textAlign = 'center';
  ctx.fillText('LANDER', scene.landerX, 472);
  // Rover (drawn large so its silhouette reads at a glance), with a
  // headlight cone toward its heading.
  const rx = scene.x;
  const ry = 540;
  const facing = scene.vx < -1 ? -1 : 1;
  const cone = ctx.createLinearGradient(rx + facing * 50, ry - 33, rx + facing * 238, ry + 25);
  cone.addColorStop(0, 'rgba(255,242,195,0.83)');
  cone.addColorStop(0.45, 'rgba(255,230,145,0.36)');
  cone.addColorStop(1, 'transparent');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(rx + facing * 50, ry - 33);
  ctx.lineTo(rx + facing * 238, ry - 66);
  ctx.lineTo(rx + facing * 238, ry + 23);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.translate(rx, ry);
  ctx.scale(2.8, 2.8);
  ctx.fillStyle = '#e2ebf9';
  roundRect(ctx, -20, -16, 40, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#5f7ca6';
  ctx.fillRect(-20, -6, 40, 3);
  ctx.fillStyle = '#6ee7ff';
  ctx.fillRect(-6, -26, 12, 10);
  ctx.fillStyle = '#eaffff';
  ctx.fillRect(-4, -24, 4, 4);
  ctx.strokeStyle = '#e2ebf9';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(6, -38);
  ctx.stroke();
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.arc(7, -39, 3, 0, Math.PI * 2);
  ctx.fill();
  // Sample arm.
  ctx.strokeStyle = '#c9d8ef';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(facing * 18, -10);
  ctx.lineTo(facing * 28, -2);
  ctx.lineTo(facing * 32, 4);
  ctx.stroke();
  ctx.fillStyle = '#31456e';
  for (const wx of [-14, 0, 14]) {
    ctx.beginPath();
    ctx.arc(wx, 2, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#aebfe0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(wx - 4, 2);
    ctx.lineTo(wx + 4, 2);
    ctx.moveTo(wx, -2);
    ctx.lineTo(wx, 6);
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
  panel(ctx, 14, 12, 500, 137, 'ROVER EXPEDITION');
  bar(ctx, 28, 88, 190, 12, scene.battery / scene.batteryMax, COLORS.accent, 'BATTERY', `${Math.ceil(scene.battery)} s`);
  ctx.font = '800 29px system-ui, sans-serif';
  ctx.fillStyle = COLORS.gold;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${scene.collected}/${scene.nodes.length} NODES`, 260, 76);
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillStyle = COLORS.ink;
  ctx.fillText(scene.collected ? '← Return to lander to bank cargo' : 'Collect nodes and return to the lander', 28, 122);
  if (scene.justCollected) {
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.fillStyle = COLORS.gold;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#081222';
    ctx.lineWidth = 5;
    ctx.strokeText('+1 FUEL NODE', rx, ry - 126);
    ctx.fillText('+1 FUEL NODE', rx, ry - 126);
  }
}

export function drawTitle(ctx, run, ui, time) {
  drawBackdrop(ctx, time, Math.sin(time * 0.05) * 20, 0);
  // A hero ringed planet and the ship crossing it with a lit trail.
  const hero = { id: 'hero', type: 'gas', colors: ['#7a5fd0', '#4a3a8f', '#c9b8ff'], anomaly: false, scanned: false };
  drawPlanet(ctx, W / 2 + 270, 320, hero, 155, time);
  const terran = { id: 'hero2', type: 'terran', colors: ['#3f9e6e', '#2b6cb0', '#7fd08a'], anomaly: false, scanned: false };
  drawPlanet(ctx, 215, 470, terran, 52, time);
  drawStar(ctx, 190, 150, { color: '#ffd97a', glow: '#ffedb8' }, 16, time);
  const shipX = W / 2 - 190 + Math.sin(time * 0.7) * 8;
  const shipY = 320 + Math.cos(time * 0.9) * 6;
  ctx.strokeStyle = 'rgba(110,231,255,0.4)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(shipX - 120, shipY + 26);
  ctx.quadraticCurveTo(shipX - 50, shipY + 10, shipX - 18, shipY + 2);
  ctx.stroke();
  drawShip(ctx, shipX, shipY, 0.1, 2.3, 0.85);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.accent;
  ctx.font = '700 21px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('S S V', W / 2, 92);
  ctx.save();
  ctx.shadowColor = 'rgba(110,231,255,0.65)';
  ctx.shadowBlur = 22;
  ctx.fillStyle = COLORS.ink;
  ctx.font = '800 64px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('STARFALL SURVEYOR', W / 2, 118);
  ctx.restore();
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
