// The valley of Ashenvale: its size, its pond, and every gatherable thing in
// it. Generation is pure: the same seed always grows the same valley, so a
// screenshot taken with seed=1 shows the same trees every time.
import { mulberry32, range, rangeInt, chance } from './random.js';

export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 1900;

export const RESOURCE = {
  TREE: 'tree',
  ROCK: 'rock',
  BUSH: 'bush',
  MUSHROOM: 'mushroom',
  GRASS: 'grass',
};

// How many hits a resource takes, and what each hit drops.
export const HARVEST = {
  [RESOURCE.TREE]: { hits: 3, drop: 'wood', perHit: 1, bonusAxe: 1 },
  [RESOURCE.ROCK]: { hits: 3, drop: 'stone', perHit: 1, bonusAxe: 0 },
  [RESOURCE.BUSH]: { hits: 1, drop: 'berry', perHit: 2, bonusAxe: 0 },
  [RESOURCE.MUSHROOM]: { hits: 1, drop: 'mushroom', perHit: 1, bonusAxe: 0 },
  [RESOURCE.GRASS]: { hits: 1, drop: 'fiber', perHit: 1, bonusAxe: 0 },
};

export const RESOURCE_RADIUS = {
  [RESOURCE.TREE]: 26,
  [RESOURCE.ROCK]: 24,
  [RESOURCE.BUSH]: 20,
  [RESOURCE.MUSHROOM]: 12,
  [RESOURCE.GRASS]: 14,
};

function farFromPond(pond, x, y, margin) {
  const dx = (x - pond.x) / (pond.rx + margin);
  const dy = (y - pond.y) / (pond.ry + margin);
  return dx * dx + dy * dy > 1;
}

function scatter(rng, pond, count, minGap, placed) {
  const out = [];
  let guard = 0;
  while (out.length < count && guard < count * 40) {
    guard += 1;
    const x = range(rng, 90, WORLD_WIDTH - 90);
    const y = range(rng, 90, WORLD_HEIGHT - 90);
    if (!farFromPond(pond, x, y, 40)) continue;
    let ok = true;
    for (const other of placed) {
      const dx = other.x - x;
      const dy = other.y - y;
      if (dx * dx + dy * dy < minGap * minGap) { ok = false; break; }
    }
    if (!ok) continue;
    out.push({ x, y });
    placed.push({ x, y });
  }
  return out;
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const pond = { x: range(rng, 700, 1900), y: range(rng, 500, 1400), rx: range(rng, 150, 210), ry: range(rng, 100, 140) };
  const placed = [{ x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 }];
  const resources = [];
  const kinds = [
    [RESOURCE.TREE, 46, 64],
    [RESOURCE.ROCK, 26, 70],
    [RESOURCE.BUSH, 22, 80],
    [RESOURCE.MUSHROOM, 18, 60],
    [RESOURCE.GRASS, 34, 56],
  ];
  for (const [kind, count, gap] of kinds) {
    for (const spot of scatter(rng, pond, count, gap, placed)) {
      const rule = HARVEST[kind];
      resources.push({
        kind,
        x: spot.x,
        y: spot.y,
        hp: rule.hits,
        maxHp: rule.hits,
        sway: rng() * Math.PI * 2,
        size: range(rng, 0.85, 1.2),
      });
    }
  }
  // Decorative ground flecks, drawn from a coordinate hash so they cost no
  // memory and never shift between frames.
  const flecks = [];
  for (let i = 0; i < 420; i += 1) {
    flecks.push({
      x: range(rng, 20, WORLD_WIDTH - 20),
      y: range(rng, 20, WORLD_HEIGHT - 20),
      r: range(rng, 1.5, 4),
      tone: rangeInt(rng, 0, 2),
    });
  }
  // A ring of pines hems the valley in, so the player always knows the edge.
  const border = [];
  for (let x = 40; x < WORLD_WIDTH; x += 72) {
    border.push({ x, y: 34 });
    border.push({ x, y: WORLD_HEIGHT - 34 });
  }
  for (let y = 110; y < WORLD_HEIGHT - 60; y += 72) {
    border.push({ x: 34, y });
    border.push({ x: WORLD_WIDTH - 34, y });
  }
  return {
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    pond,
    resources,
    flecks,
    border,
    // Where a new day's wanderers appear, and where the player wakes up.
    spawn: { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 },
  };
}

export function resourceAt(world, wx, wy, reach) {
  let best = null;
  let bestDist = reach;
  for (const res of world.resources) {
    if (res.hp <= 0) continue; // a picked-clean resource gives nothing more
    const dx = res.x - wx;
    const dy = res.y - wy;
    const d = Math.hypot(dx, dy);
    if (d < bestDist) { best = res; bestDist = d; }
  }
  return best;
}

export function inPond(world, x, y) {
  const dx = (x - world.pond.x) / world.pond.rx;
  const dy = (y - world.pond.y) / world.pond.ry;
  return dx * dx + dy * dy < 1;
}

// Resources slowly regrow a little each dawn, so a long run never runs dry.
export function regrowAtDawn(world, rng) {
  for (const res of world.resources) {
    if (res.hp <= 0 && chance(rng, 0.25)) res.hp = res.maxHp;
  }
  void rng;
}
