// Galaxy generation: 26 star systems joined by warp lanes, each with
// 2–5 typed planets (terran, jungle, ocean, desert, ice, volcanic,
// barren, gas giant) carrying resource richness, surface hazards and
// anomaly flags; three systems hold starbases, three planets hide
// Ark beacons. Pure data built from a seed; the state module plays
// on it.

import { intRange, pick, planetName, range, rngFor, starName } from './rng.js';

export const MAP_W = 1600;
export const MAP_H = 1000;

export const STAR_TYPES = [
  { kind: 'G', label: 'Sunlike', color: '#ffd97a', glow: '#ffedb8' },
  { kind: 'K', label: 'Orange dwarf', color: '#ffb066', glow: '#ffd9b0' },
  { kind: 'M', label: 'Red dwarf', color: '#ff7a5c', glow: '#ffc4b0' },
  { kind: 'A', label: 'Blue-white', color: '#bcd6ff', glow: '#e6f0ff' },
  { kind: 'F', label: 'Pale yellow', color: '#fff3b0', glow: '#fffbe0' },
];

export const PLANET_TYPES = [
  { kind: 'terran', label: 'Terran', colors: ['#3f9e6e', '#2b6cb0', '#7fd08a'], rich: 'data' },
  { kind: 'ocean', label: 'Ocean', colors: ['#2b6cb0', '#63b3ed', '#bee3f8'], rich: 'volatiles' },
  { kind: 'desert', label: 'Desert', colors: ['#dd9b4d', '#b7791f', '#f6e05e'], rich: 'alloys' },
  { kind: 'ice', label: 'Ice', colors: ['#a8d8ea', '#eaf6fb', '#7fb3d5'], rich: 'volatiles' },
  { kind: 'volcanic', label: 'Volcanic', colors: ['#9b2c2c', '#dd6b20', '#fbd38d'], rich: 'alloys' },
  { kind: 'gas', label: 'Gas giant', colors: ['#b794f4', '#805ad5', '#e9d8fd'], rich: 'volatiles' },
  { kind: 'barren', label: 'Barren', colors: ['#8d8577', '#6b6257', '#c9c2b4'], rich: 'alloys' },
  { kind: 'jungle', label: 'Jungle', colors: ['#276749', '#48bb78', '#c6f6d5'], rich: 'data' },
];

export const SITE_KINDS = [
  { kind: 'derelict', label: 'Derelict hulk', yield: 'alloys' },
  { kind: 'ruins', label: 'Ancient ruins', yield: 'data' },
  { kind: 'geysers', label: 'Geyser field', yield: 'volatiles' },
  { kind: 'crystals', label: 'Crystal flats', yield: 'alloys' },
  { kind: 'reef', label: 'Shallow reef', yield: 'data' },
  { kind: 'wreck', label: 'Crashed probe', yield: 'data' },
];

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function makePlanet(rng, star, index, systemIndex) {
  const type = pick(rng, PLANET_TYPES);
  const hazardRoll = rng();
  const hazard = hazardRoll < 0.18 ? 'radiation' : hazardRoll < 0.34 ? 'storms' : hazardRoll < 0.44 ? 'quaking' : 'calm';
  const richness = 1 + Math.floor(rng() * 4); // 1..4 resource nodes on the surface
  const siteCount = rng() < 0.55 ? intRange(rng, 1, 2) : 0;
  const sites = [];
  for (let i = 0; i < siteCount; i++) {
    const site = pick(rng, SITE_KINDS);
    sites.push({ kind: site.kind, label: site.label, yield: site.yield, looted: false });
  }
  return {
    id: `p${systemIndex}-${index}`,
    name: planetName(rng, star.name, index),
    type: type.kind,
    typeLabel: type.label,
    colors: type.colors,
    rich: type.rich,
    orbitR: 105 + index * 68 + range(rng, -8, 14),
    orbitSpeed: range(rng, 0.05, 0.16) * (rng() < 0.5 ? 1 : -1),
    phase: range(rng, 0, Math.PI * 2),
    radius: range(rng, 13, 30),
    hazard,
    richness,
    sites,
    scanned: false,
    scanQuality: 0,
    landed: false,
    beacon: false,
    anomaly: false,
  };
}

export function generateGalaxy(seed) {
  const rng = rngFor(seed, 'galaxy');
  const systems = [];
  const usedNames = new Set();
  const count = 26;
  let guard = 0;
  while (systems.length < count && guard++ < 4000) {
    const x = range(rng, 90, MAP_W - 90);
    const y = range(rng, 90, MAP_H - 90);
    if (systems.some((s) => dist(s, { x, y }) < 150)) continue;
    let name = starName(rng);
    let tries = 0;
    while (usedNames.has(name) && tries++ < 20) name = starName(rng);
    usedNames.add(name);
    const star = pick(rng, STAR_TYPES);
    const index = systems.length;
    const planetCount = intRange(rng, 2, 5);
    const planets = [];
    for (let i = 0; i < planetCount; i++) planets.push(makePlanet(rng, { name }, i, index));
    systems.push({
      id: `s${index}`,
      index,
      name,
      x,
      y,
      star,
      planets,
      charted: false,
      visited: false,
      starbase: false,
      lanes: [],
      nebula: rng() < 0.3 ? pick(rng, ['#2b3a67', '#3d2b5c', '#173f35', '#4a2c3a']) : null,
    });
  }

  // Warp lanes: link each system to its nearest neighbours, then stitch
  // any orphan component back with the shortest bridge so the map is one web.
  const link = (a, b) => {
    if (!systems[a].lanes.includes(b)) systems[a].lanes.push(b);
    if (!systems[b].lanes.includes(a)) systems[b].lanes.push(a);
  };
  for (const s of systems) {
    const near = systems
      .filter((o) => o.index !== s.index)
      .sort((a, b) => dist(s, a) - dist(s, b))
      .slice(0, 3);
    for (const o of near) if (dist(s, o) < 430) link(s.index, o.index);
  }
  const componentOf = () => {
    const seen = new Set([0]);
    const queue = [0];
    while (queue.length) {
      const cur = queue.pop();
      for (const n of systems[cur].lanes) if (!seen.has(n)) { seen.add(n); queue.push(n); }
    }
    return seen;
  };
  let seen = componentOf();
  while (seen.size < systems.length) {
    let best = null;
    for (const a of systems) {
      if (!seen.has(a.index)) continue;
      for (const b of systems) {
        if (seen.has(b.index)) continue;
        const d = dist(a, b);
        if (!best || d < best.d) best = { a: a.index, b: b.index, d };
      }
    }
    link(best.a, best.b);
    seen = componentOf();
  }

  // Home system: the most connected system near the map centre.
  const centre = { x: MAP_W / 2, y: MAP_H / 2 };
  const home = [...systems].sort((a, b) => dist(a, centre) - dist(b, centre))[0];
  home.starbase = true;
  home.charted = true;
  home.visited = true;
  // Two more starbases at far reaches so refuelling is a routing decision.
  const byFar = [...systems].filter((s) => s !== home).sort((a, b) => dist(b, home) - dist(a, home));
  byFar[0].starbase = true;
  const mid = [...systems]
    .filter((s) => !s.starbase)
    .sort((a, b) => Math.abs(dist(a, home) - 620) - Math.abs(dist(b, home) - 620))[0];
  mid.starbase = true;

  // The contract: chart systems and recover three Ark beacons hidden on
  // planets at increasing distance from home. A scan anomaly hints at them.
  const candidates = [];
  for (const s of systems) {
    if (s === home) continue;
    for (const p of s.planets) candidates.push({ system: s, planet: p, d: dist(s, home) });
  }
  candidates.sort((a, b) => a.d - b.d);
  const beaconPicks = [
    candidates[Math.floor(candidates.length * 0.3)],
    candidates[Math.floor(candidates.length * 0.62)],
    candidates[candidates.length - 1],
  ];
  for (const pickB of beaconPicks) {
    pickB.planet.beacon = true;
    pickB.planet.anomaly = true;
  }
  // A few decoy anomalies so a scan signal is a lead, not a certainty.
  for (let i = 0; i < 4; i++) {
    const c = pick(rng, candidates);
    if (!c.planet.beacon) c.planet.anomaly = true;
  }

  return {
    seed,
    systems,
    homeIndex: home.index,
    contract: { chartTarget: 12, beaconTarget: 3, cycleLimit: 90 },
  };
}

export function laneDistance(a, b) {
  return dist(a, b);
}

export function planetPosition(system, planet, time) {
  const angle = planet.phase + time * planet.orbitSpeed;
  return {
    x: Math.cos(angle) * planet.orbitR,
    y: Math.sin(angle) * planet.orbitR * 0.62,
  };
}
