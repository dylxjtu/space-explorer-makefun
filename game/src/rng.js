// Seeded randomness and procedural names for Starfall Surveyor.
// Everything in a run derives from one seed so a galaxy, its planets and
// its events are reproducible (the screenshots rely on this).

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function rngFor(seed, salt) {
  return mulberry32((seed ^ hashString(String(salt))) >>> 0);
}

export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

export function range(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

export function intRange(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

const SYLLABLES = [
  'vel', 'ka', 'or', 'tha', 'mi', 'ru', 'ze', 'an', 'do', 'li', 'es', 'ur',
  'na', 'ke', 'io', 'sa', 'tre', 'om', 'ax', 'il', 'ya', 'qo', 'br', 'en',
  'sol', 'mir', 'vex', 'tal', 'ori', 'jun', 'hal', 'cy', 'phe', 'dra',
];
const STAR_SUFFIX = ['Prime', 'Reach', 'Deep', 'Gate', 'Veil', 'Crown', 'Drift', 'Spur', 'Hollow', 'March'];
const PLANET_SUFFIX = ['a', 'b', 'c', 'd', 'e', 'f'];

export function starName(rng) {
  const parts = intRange(rng, 2, 3);
  let name = '';
  for (let i = 0; i < parts; i++) name += pick(rng, SYLLABLES);
  name = name.charAt(0).toUpperCase() + name.slice(1);
  if (rng() < 0.45) name += ' ' + pick(rng, STAR_SUFFIX);
  return name;
}

export function planetName(rng, star, index) {
  return `${star} ${PLANET_SUFFIX[index] ?? index + 1}`;
}
