// Ashenvale's rules: the day/night cycle, hunger and cold, gathering,
// crafting and building, and the creatures that hunt after dark. This file
// owns the whole simulation; render.js only draws what it returns.
import { mulberry32, range, rangeInt, chance } from './random.js';
import { createWorld, resourceAt, inPond, regrowAtDawn, HARVEST, RESOURCE_RADIUS } from './world.js';
import { sfx } from './audio.js';

export const DAY_LENGTH = 180; // seconds per full day/night cycle
export const NIGHTS_TO_WIN = 3;
export const FIRE_LIGHT_RADIUS = 170;
export const PLAYER_SPEED = 210;
export const REACH = 110;

export const ITEMS = ['wood', 'stone', 'fiber', 'berry', 'mushroom', 'meal', 'meat'];
export const ITEM_LABEL = {
  wood: 'Wood', stone: 'Stone', fiber: 'Fiber', berry: 'Berry',
  mushroom: 'Mushroom', meal: 'Cooked Meal', meat: 'Raw Meat',
};

export const RECIPES = [
  { key: 'Digit1', name: 'Stone Axe', cost: { wood: 3, stone: 2 }, desc: 'Chop twice as fast, fight wolves', once: true, id: 'axe' },
  { key: 'Digit2', name: 'Torch', cost: { wood: 1, fiber: 1 }, desc: 'A small light that follows you', once: true, id: 'torch' },
  { key: 'Digit3', name: 'Campfire', cost: { wood: 5, stone: 3 }, desc: 'Light, cooking, wolves keep away', id: 'campfire' },
  { key: 'Digit4', name: 'Wooden Wall', cost: { wood: 4 }, desc: 'Blocks wolves and the boar', id: 'wall' },
  { key: 'Digit5', name: 'Lean-to Shelter', cost: { wood: 8, fiber: 4 }, desc: 'Sleep warm: heals, blocks the cold', id: 'shelter' },
];

export function createGame(seed) {
  const rng = mulberry32(seed);
  const world = createWorld(seed);
  return {
    seed,
    rng,
    world,
    screen: 'title',
    day: 1,
    time: 0.08, // morning of day one
    elapsed: 0,
    player: {
      x: world.spawn.x, y: world.spawn.y, hp: 100, hunger: 100,
      facing: 1, moving: false, swing: 0, swingTarget: null,
      invuln: 0, walkPhase: 0, cold: false,
    },
    inv: { wood: 0, stone: 0, fiber: 0, berry: 0, mushroom: 0, meal: 0, meat: 0 },
    tools: { axe: false, torch: false },
    structures: [],
    wolves: [],
    boar: null,
    messages: [],
    selected: 0,
    buildOpen: false,
    nightsSurvived: 0,
    stats: { chopped: 0, gathered: 0, kills: 0, built: 0, cooked: 0 },
    nightSpawned: false,
    boarSpawned: false,
    won: false,
    over: false,
    hint: 'Gather wood and stone before nightfall',
    flicker: 0,
  };
}

export function isNight(state) {
  return state.time >= 0.65;
}

export function isDusk(state) {
  return state.time >= 0.55 && state.time < 0.65;
}

export function phaseName(state) {
  if (state.time < 0.1) return 'Dawn';
  if (state.time < 0.55) return 'Day';
  if (state.time < 0.65) return 'Dusk';
  return 'Night';
}

export function nearestFire(state, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const s of state.structures) {
    if (s.type !== 'campfire') continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestDist) { best = s; bestDist = d; }
  }
  return best ? { fire: best, dist: bestDist } : null;
}

export function nearShelter(state, x, y) {
  for (const s of state.structures) {
    if (s.type === 'shelter' && Math.hypot(s.x - x, s.y - y) < 120) return true;
  }
  return false;
}

export function say(state, text) {
  state.messages.push({ text, ttl: 4 });
  if (state.messages.length > 4) state.messages.shift();
}

export function canAfford(state, cost) {
  return Object.entries(cost).every(([item, n]) => state.inv[item] >= n);
}

function pay(state, cost) {
  for (const [item, n] of Object.entries(cost)) state.inv[item] -= n;
}

export function craft(state, recipe) {
  if (recipe.once && state.tools[recipe.id]) {
    say(state, `You already have a ${recipe.name}`);
    return false;
  }
  if (!canAfford(state, recipe.cost)) {
    say(state, `Need ${Object.entries(recipe.cost).map(([i, n]) => `${n} ${ITEM_LABEL[i]}`).join(' + ')}`);
    return false;
  }
  pay(state, recipe.cost);
  if (recipe.id === 'axe' || recipe.id === 'torch') {
    state.tools[recipe.id] = true;
    say(state, `Crafted a ${recipe.name}!`);
    sfx.craft();
    return true;
  }
  // Structures are placed in front of the player.
  const px = state.player.x + state.player.facing * 70;
  const py = state.player.y + 30;
  const x = Math.max(80, Math.min(state.world.width - 80, px));
  const y = Math.max(80, Math.min(state.world.height - 80, py));
  state.structures.push({ type: recipe.id, x, y, lit: recipe.id === 'campfire' });
  state.stats.built += 1;
  say(state, `Built a ${recipe.name}!`);
  sfx.build();
  if (recipe.id === 'campfire') state.hint = 'Cook meat at the fire with C — wolves fear its light';
  return true;
}

export function cookMeal(state) {
  const near = nearestFire(state, state.player.x, state.player.y);
  if (!near || near.dist > 130) {
    say(state, 'Stand by a campfire to cook');
    return false;
  }
  if (state.inv.meat > 0) {
    state.inv.meat -= 1;
    state.inv.meal += 1;
    state.stats.cooked += 1;
    say(state, 'Cooked a hearty meal (+45 hunger, +8 health)');
    sfx.cook();
    return true;
  }
  if (state.inv.mushroom > 0) {
    state.inv.mushroom -= 1;
    state.inv.meal += 1;
    state.stats.cooked += 1;
    say(state, 'Roasted mushrooms into a meal');
    sfx.cook();
    return true;
  }
  say(state, 'Nothing to cook — bring raw meat or mushrooms');
  return false;
}

export function eatSelected(state) {
  const item = ITEMS[state.selected];
  if (item === 'berry' && state.inv.berry > 0) {
    state.inv.berry -= 1;
    state.player.hunger = Math.min(100, state.player.hunger + 14);
    say(state, 'Ate berries (+14 hunger)');
    sfx.eat();
    return true;
  }
  if (item === 'mushroom' && state.inv.mushroom > 0) {
    state.inv.mushroom -= 1;
    state.player.hunger = Math.min(100, state.player.hunger + 8);
    say(state, 'Ate a mushroom (+8 hunger)');
    sfx.eat();
    return true;
  }
  if (item === 'meal' && state.inv.meal > 0) {
    state.inv.meal -= 1;
    state.player.hunger = Math.min(100, state.player.hunger + 45);
    state.player.hp = Math.min(100, state.player.hp + 8);
    say(state, 'Ate a cooked meal (+45 hunger, +8 health)');
    sfx.eat();
    return true;
  }
  return false;
}

// Strike toward a world point: chop or mine a resource, or fight a creature.
export function strikeAt(state, wx, wy) {
  const p = state.player;
  p.swing = 0.22;
  p.swingTarget = { x: wx, y: wy };
  p.facing = wx >= p.x ? 1 : -1;
  const wolf = nearestWolf(state, wx, wy, 70);
  if (wolf) {
    wolf.hp -= state.tools.axe ? 2 : 1;
    sfx.chop();
    if (wolf.hp <= 0) {
      wolf.dead = true;
      state.stats.kills += 1;
      state.inv.meat += 1;
      say(state, 'Wolf down! +1 raw meat — cook it at a fire');
      sfx.wolfDie();
    }
    return 'fight';
  }
  if (state.boar && Math.hypot(state.boar.x - wx, state.boar.y - wy) < 60) {
    state.boar.hp -= state.tools.axe ? 2 : 1;
    state.boar.angry = true;
    sfx.chop();
    if (state.boar.hp <= 0) {
      state.boar = null;
      state.stats.kills += 1;
      state.inv.meat += 2;
      say(state, 'Boar down! +2 raw meat');
      sfx.wolfDie();
    }
    return 'fight';
  }
  const res = resourceAt(state.world, wx, wy, REACH + 30);
  if (!res) return 'miss';
  const dist = Math.hypot(res.x - p.x, res.y - p.y);
  if (dist > REACH + RESOURCE_RADIUS[res.kind]) return 'far';
  const rule = HARVEST[res.kind];
  res.hp -= 1;
  const gain = rule.perHit + (res.kind === 'tree' && state.tools.axe ? rule.bonusAxe : 0);
  state.inv[rule.drop] += gain;
  state.stats.gathered += gain;
  if (res.kind === 'tree') state.stats.chopped += 1;
  sfx.chop();
  if (res.hp <= 0) {
    say(state, `${res.kind === 'tree' ? 'Tree felled' : res.kind === 'rock' ? 'Rock broken' : 'Picked clean'}: +${gain} ${ITEM_LABEL[rule.drop]}`);
  }
  return 'gather';
}

// Pick up the closest harvestable thing without aiming at it.
export function gatherNearest(state) {
  const p = state.player;
  const res = resourceAt(state.world, p.x, p.y, REACH + 20);
  if (!res) { say(state, 'Nothing to gather nearby'); return false; }
  const rule = HARVEST[res.kind];
  res.hp -= 1;
  const gain = rule.perHit + (res.kind === 'tree' && state.tools.axe ? rule.bonusAxe : 0);
  state.inv[rule.drop] += gain;
  state.stats.gathered += gain;
  p.swing = 0.22;
  p.swingTarget = { x: res.x, y: res.y };
  sfx.pickup();
  if (res.hp <= 0) say(state, `+${gain} ${ITEM_LABEL[rule.drop]}`);
  return true;
}

function nearestWolf(state, x, y, range) {
  let best = null;
  let bestDist = range;
  for (const w of state.wolves) {
    if (w.dead) continue;
    const d = Math.hypot(w.x - x, w.y - y);
    if (d < bestDist) { best = w; bestDist = d; }
  }
  return best;
}

function spawnWolves(state) {
  const count = rangeInt(state.rng, 2, 4);
  for (let i = 0; i < count; i += 1) {
    const angle = state.rng() * Math.PI * 2;
    const dist = range(state.rng, 420, 560);
    state.wolves.push({
      x: Math.max(60, Math.min(state.world.width - 60, state.player.x + Math.cos(angle) * dist)),
      y: Math.max(60, Math.min(state.world.height - 60, state.player.y + Math.sin(angle) * dist)),
      hp: 3, speed: range(state.rng, 95, 125), biteCd: 0, growled: false, dead: false,
      phase: state.rng() * Math.PI * 2,
    });
  }
  say(state, `Night falls — ${count} wolves are hunting! Stay near firelight.`);
  sfx.wolfGrowl();
}

function spawnBoar(state) {
  const angle = state.rng() * Math.PI * 2;
  state.boar = {
    x: Math.max(80, Math.min(state.world.width - 80, state.player.x + Math.cos(angle) * 380)),
    y: Math.max(80, Math.min(state.world.height - 80, state.player.y + Math.sin(angle) * 380)),
    hp: 5, speed: 70, state: 'wander', tx: 0, ty: 0, cd: 0, angry: false, phase: 0,
  };
}

function blockedByWall(state, x, y) {
  for (const s of state.structures) {
    if (s.type !== 'wall') continue;
    if (Math.abs(x - s.x) < 34 && Math.abs(y - s.y) < 16) return true;
  }
  return false;
}

function moveCreature(state, c, tx, ty, speed, dt) {
  const dx = tx - c.x;
  const dy = ty - c.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return;
  const step = Math.min(d, speed * dt);
  const nx = c.x + (dx / d) * step;
  const ny = c.y + (dy / d) * step;
  if (!blockedByWall(state, nx, ny)) { c.x = nx; c.y = ny; }
  else if (!blockedByWall(state, nx, c.y)) { c.x = nx; }
  else if (!blockedByWall(state, c.x, ny)) { c.y = ny; }
  c.phase += dt * 8;
}

function updateWolves(state, dt) {
  const p = state.player;
  for (const w of state.wolves) {
    if (w.dead) continue;
    w.biteCd = Math.max(0, w.biteCd - dt);
    const fire = nearestFire(state, w.x, w.y);
    const distToPlayer = Math.hypot(p.x - w.x, p.y - w.y);
    // Wolves will not step into campfire light.
    if (fire && fire.dist < FIRE_LIGHT_RADIUS - 10) {
      if (!w.growled) { w.growled = true; sfx.wolfGrowl(); }
      const away = Math.atan2(w.y - fire.fire.y, w.x - fire.fire.x);
      moveCreature(state, w, w.x + Math.cos(away) * 120, w.y + Math.sin(away) * 120, w.speed * 0.6, dt);
      continue;
    }
    w.growled = false;
    if (distToPlayer > 26) {
      moveCreature(state, w, p.x, p.y, w.speed, dt);
    } else if (w.biteCd <= 0 && p.invuln <= 0) {
      w.biteCd = 1.2;
      p.hp -= 9;
      p.invuln = 0.8;
      say(state, 'A wolf bit you! (-9 health)');
      sfx.hurt();
    }
  }
  state.wolves = state.wolves.filter((w) => !w.dead);
}

function updateBoar(state, dt) {
  const b = state.boar;
  if (!b) return;
  const p = state.player;
  b.cd = Math.max(0, b.cd - dt);
  const dist = Math.hypot(p.x - b.x, p.y - b.y);
  if (b.angry || dist < 110) {
    b.state = 'charge';
    moveCreature(state, b, p.x, p.y, 165, dt);
    if (dist < 30 && b.cd <= 0 && p.invuln <= 0) {
      b.cd = 1.4;
      p.hp -= 7;
      p.invuln = 0.8;
      say(state, 'The boar gored you! (-7 health)');
      sfx.hurt();
      sfx.boarSnort();
    }
    if (dist > 320) b.angry = false;
  } else {
    b.state = 'wander';
    if (Math.hypot(b.tx - b.x, b.ty - b.y) < 20 || b.cd <= 0) {
      b.tx = Math.max(80, Math.min(state.world.width - 80, b.x + range(state.rng, -220, 220)));
      b.ty = Math.max(80, Math.min(state.world.height - 80, b.y + range(state.rng, -220, 220)));
      b.cd = range(state.rng, 2, 5);
    }
    moveCreature(state, b, b.tx, b.ty, b.speed, dt);
  }
}

function updatePlayer(state, input, dt) {
  const p = state.player;
  const move = input.axis();
  p.moving = move.x !== 0 || move.y !== 0;
  if (p.moving) {
    p.walkPhase += dt * 10;
    p.facing = move.x !== 0 ? Math.sign(move.x) : p.facing;
    const nx = p.x + move.x * PLAYER_SPEED * dt;
    const ny = p.y + move.y * PLAYER_SPEED * dt;
    const inWater = inPond(state.world, nx, ny);
    if (!inWater && !blockedByWall(state, nx, ny)) { p.x = nx; p.y = ny; }
    else if (!inWater && !blockedByWall(state, nx, p.y)) { p.x = nx; }
    else if (!inWater && !blockedByWall(state, p.x, ny)) { p.y = ny; }
    p.x = Math.max(40, Math.min(state.world.width - 40, p.x));
    p.y = Math.max(40, Math.min(state.world.height - 40, p.y));
  }
  p.swing = Math.max(0, p.swing - dt);
  p.invuln = Math.max(0, p.invuln - dt);
}

// Hunger drains over a few minutes; health follows food, warmth and rest.
function updateNeeds(state, dt) {
  const p = state.player;
  p.hunger = Math.max(0, p.hunger - dt * 0.32);
  const fire = nearestFire(state, p.x, p.y);
  const warm = (fire && fire.dist < FIRE_LIGHT_RADIUS) || nearShelter(state, p.x, p.y) || state.tools.torch;
  const coldNow = isNight(state) && !warm;
  p.cold = coldNow;
  if (coldNow) p.hp -= dt * 1.1;
  if (p.hunger <= 0) p.hp -= dt * 1.6;
  else if (p.hunger > 70 && !coldNow) p.hp = Math.min(100, p.hp + dt * 0.9);
  if (nearShelter(state, p.x, p.y)) p.hp = Math.min(100, p.hp + dt * 1.2);
  if (p.hp <= 0) {
    p.hp = 0;
    state.over = true;
    state.screen = 'over';
    sfx.lose();
  }
}

function updateClock(state, dt) {
  state.time += dt / DAY_LENGTH;
  state.elapsed += dt;
  state.flicker += dt;
  if (state.time >= 1) {
    state.time -= 1;
    state.day += 1;
    state.nightSpawned = false;
    state.boarSpawned = false;
    regrowAtDawn(state.world, state.rng);
    // Dawn sends the night's wolves home — once, at the day's turn.
    if (state.wolves.length > 0) {
      state.wolves = [];
      say(state, 'Dawn breaks — the wolves melt back into the trees');
    }
    if (state.day > NIGHTS_TO_WIN) {
      state.won = true;
      state.screen = 'win';
      sfx.win();
      return;
    }
    say(state, `Day ${state.day} — the valley wakes again`);
  }
  // Night brings wolves; dawn sends them home.
  if (isNight(state) && !state.nightSpawned) {
    state.nightSpawned = true;
    state.nightsSurvived += 1;
    spawnWolves(state);
  }
  if (!isNight(state) && !state.boarSpawned && !state.boar) {
    state.boarSpawned = true;
    spawnBoar(state);
  }
  for (const m of state.messages) m.ttl -= dt;
  state.messages = state.messages.filter((m) => m.ttl > 0);
}

function updateHints(state) {
  const p = state.player;
  if (state.screen !== 'play') return;
  if (state.inv.wood < 5) state.hint = 'Gather wood — click a tree, or press E nearby';
  else if (!state.structures.some((s) => s.type === 'campfire')) state.hint = 'Build a campfire (press 3) before nightfall';
  else if (p.hunger < 45) state.hint = 'You are hungry — eat berries (select, then F) or cook a meal (C)';
  else if (isNight(state)) state.hint = 'Night: stay in the firelight, watch for wolves';
  else if (state.day < NIGHTS_TO_WIN) state.hint = `Survive ${NIGHTS_TO_WIN - state.day + 1} more night${NIGHTS_TO_WIN - state.day + 1 > 1 ? 's' : ''} — gather, build, rest`;
  else state.hint = 'Last night tonight — hold the fire until dawn';
}

export function updateGame(state, input, dt, mouseWorld) {
  if (state.screen !== 'play') return;
  updateClock(state, dt);
  if (state.screen !== 'play') return;
  updatePlayer(state, input, dt);
  updateNeeds(state, dt);
  if (state.screen !== 'play') return;
  updateWolves(state, dt);
  updateBoar(state, dt);
  updateHints(state);
  // Hotbar selection first, so a Tab and an F in the same frame eat the
  // newly selected food instead of the old one.
  for (let i = 0; i < ITEMS.length; i += 1) {
    if (input.wasPressed(`Digit${i + 1}`) && i >= RECIPES.length) state.selected = i;
  }
  for (let t = 0; t < input.pressCount('KeyQ'); t += 1) state.selected = (state.selected + ITEMS.length - 1) % ITEMS.length;
  // Tab cycles the hotbar; rapid taps count one by one.
  for (let t = 0; t < input.pressCount('Tab'); t += 1) state.selected = (state.selected + 1) % ITEMS.length;
  if (input.mouse.clicked) {
    const result = strikeAt(state, mouseWorld.x, mouseWorld.y);
    if (result === 'far') say(state, 'Too far — walk closer');
  }
  if (input.wasPressed('KeyE')) gatherNearest(state);
  if (input.wasPressed('KeyC')) cookMeal(state);
  if (input.wasPressed('KeyF')) eatSelected(state);
  if (input.wasPressed('KeyB')) state.buildOpen = !state.buildOpen;
  if (input.wasPressed('Escape')) { state.screen = 'pause'; state.buildOpen = false; }
  for (let i = 0; i < RECIPES.length; i += 1) {
    if (input.wasPressed(RECIPES[i].key)) craft(state, RECIPES[i]);
  }
}

export function startRun(state) {
  state.screen = 'play';
  say(state, 'Day 1 — gather wood and stone before nightfall');
  sfx.unlock();
}
