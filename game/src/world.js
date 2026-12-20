// Emberline valley: one long canyon, a scoop lake at the south end, six fire
// fronts chewing up the pine slopes, and the tanker base strip at the north.
// Coordinates are metres on a flat map, x east, y north. The plane starts over
// the lake heading north, straight at the first smoke column.

export const WORLD = {
  width: 9000,
  length: 15000,
  lake: { x: 4500, y: 1500, rx: 1500, ry: 950, name: 'MIRROR LAKE' },
  runway: { x: 4500, y: 13800, heading: 0, length: 1900, width: 90, name: 'EMBER BASE RWY 36' },
  start: { x: 4500, y: 600, alt: 420, heading: 0, speed: 118 },
};

// Six fire fronts. Each has a health pool; a centred water drop takes most of
// it, a glancing one only knocks the flames down. intensity drives flame size,
// smoke column height and the heat that cooks the hull when you fly through it.
export const FIRES = [
  { id: 1, name: 'FIRE 1 - PINECREST', x: 3900, y: 3600, radius: 330, health: 100 },
  { id: 2, name: 'FIRE 2 - CINDER GULCH', x: 5300, y: 5400, radius: 380, health: 120 },
  { id: 3, name: 'FIRE 3 - ASH RIDGE', x: 3500, y: 7200, radius: 420, health: 140 },
  { id: 4, name: 'FIRE 4 - EMBER FALLS', x: 5600, y: 9000, radius: 450, health: 160 },
  { id: 5, name: 'FIRE 5 - SMOKE HOLLOW', x: 4000, y: 10700, radius: 480, health: 180 },
  { id: 6, name: 'FIRE 6 - CROWN FIRE', x: 5000, y: 12300, radius: 540, health: 220 },
];

// Canyon gates: threading one pays bonus points and proves you flew the valley
// instead of sightseeing above it. They sit low, between the walls.
export const GATES = [
  { id: 1, x: 4500, y: 2700, alt: 380 },
  { id: 2, x: 4700, y: 4500, alt: 420 },
  { id: 3, x: 4300, y: 6300, alt: 460 },
  { id: 4, x: 4800, y: 8100, alt: 500 },
  { id: 5, x: 4400, y: 9900, alt: 540 },
  { id: 6, x: 4700, y: 11600, alt: 560 },
  { id: 7, x: 4500, y: 13100, alt: 480 },
];

// Deterministic scatter so every run and every screenshot sees the same valley.
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry(20261220);

// Pine forest: dense on the valley floor, thinning up the canyon walls.
export const TREES = [];
for (let i = 0; i < 2600; i++) {
  const y = rng() * WORLD.length;
  const spread = 700 + rng() * 2600;
  const side = rng() < 0.5 ? -1 : 1;
  const x = 4500 + side * Math.pow(rng(), 0.7) * spread;
  if (x < 150 || x > WORLD.width - 150) continue;
  const dLake = ((x - WORLD.lake.x) / WORLD.lake.rx) ** 2 + ((y - WORLD.lake.y) / WORLD.lake.ry) ** 2;
  if (dLake < 1.15) continue;
  if (Math.abs(x - WORLD.runway.x) < 260 && y > WORLD.runway.y - 1300) continue;
  TREES.push({ x, y, s: 0.7 + rng() * 0.9, tone: rng() });
}

// Rocky spires and lookout towers that give the canyon its skyline.
export const SPIRES = [];
for (let i = 0; i < 90; i++) {
  const y = rng() * WORLD.length;
  const side = rng() < 0.5 ? -1 : 1;
  const x = 4500 + side * (2300 + rng() * 1900);
  SPIRES.push({ x, y, h: 500 + rng() * 900, w: 260 + rng() * 420, tone: rng() });
}

export const TOWERS = [
  { x: 2900, y: 4700, name: 'LOOKOUT A' },
  { x: 6200, y: 8300, name: 'LOOKOUT B' },
  { x: 3000, y: 11200, name: 'LOOKOUT C' },
];

// Terrain height in feet-ish units: valley floor near 0, walls rising hard
// past 2.4 km from the centreline. Used for collision and for the altimeter's
// radar readout, so skimming the pines reads as low as it looks.
export function terrainAt(x, y) {
  const dx = Math.abs(x - 4500);
  const wall = Math.max(0, dx - 2100);
  let h = (wall * wall) / 5200;
  h += 90 * Math.sin(y / 1700) * Math.cos(x / 2300);
  const dLake = ((x - WORLD.lake.x) / WORLD.lake.rx) ** 2 + ((y - WORLD.lake.y) / WORLD.lake.ry) ** 2;
  if (dLake < 1) h = Math.min(h, -12);
  if (Math.abs(x - WORLD.runway.x) < 500 && y > WORLD.runway.y - 1400) h = Math.min(h, 4);
  return h;
}

export function overLake(x, y) {
  const d = ((x - WORLD.lake.x) / WORLD.lake.rx) ** 2 + ((y - WORLD.lake.y) / WORLD.lake.ry) ** 2;
  return d < 0.92;
}
