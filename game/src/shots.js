// The deterministic screenshot scenes behind ?shot=start|gather|night|base.
// Each one builds a fresh game with seed=1, scripts the player through the
// real rules for a fixed number of ticks (no random input, no wall clock),
// and then renders one frame — so the same URL always shows the same frame.
import { createGame, startRun, updateGame, strikeAt, gatherNearest, craft, cookMeal, RECIPES, isNight } from './game.js';
import { resourceAt } from './world.js';

const STEP = 1 / 60;

function stepGame(state, input, n) {
  for (let i = 0; i < n; i += 1) {
    // A quiet input: no keys, no clicks, so only the scripted actions move it.
    const quiet = {
      keys: new Set(), pressed: new Set(),
      axis: () => ({ x: 0, y: 0 }),
      wasPressed: () => false,
      pressCount: () => 0,
      mouse: { clicked: false, x: 0, y: 0 },
      endFrame() {},
    };
    // Reuse the game's own update through a minimal stand-in.
    state.screen = 'play';
    updateGame(state, quiet, STEP, { x: state.player.x, y: state.player.y });
  }
}

function walkTo(state, tx, ty) {
  const p = state.player;
  let guard = 0;
  while (Math.hypot(tx - p.x, ty - p.y) > 24 && guard < 600) {
    guard += 1;
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    const speed = 210 * STEP;
    p.x += (dx / d) * Math.min(d, speed);
    p.y += (dy / d) * Math.min(d, speed);
    p.moving = true;
    p.walkPhase += STEP * 10;
    p.facing = dx >= 0 ? 1 : -1;
    state.time += STEP / 180;
  }
  p.moving = false;
}

function nearestOfKind(state, kind) {
  let best = null;
  let bestDist = Infinity;
  for (const res of state.world.resources) {
    if (res.kind !== kind || res.hp <= 0) continue;
    const d = Math.hypot(res.x - state.player.x, res.y - state.player.y);
    if (d < bestDist) { best = res; bestDist = d; }
  }
  return best;
}

function chopUntilGone(state, res) {
  let guard = 0;
  while (res.hp > 0 && guard < 12) {
    guard += 1;
    strikeAt(state, res.x, res.y);
    state.player.swing = 0;
  }
}

function buildCamp(state) {
  // Campfire, two walls and a lean-to, in a neat little camp.
  const p = state.player;
  const spots = [
    ['campfire', 0, 60],
    ['wall', -70, 60],
    ['wall', 70, 60],
    ['shelter', 0, 130],
  ];
  for (const [type, ox, oy] of spots) {
    state.structures.push({ type, x: p.x + ox, y: p.y + oy, lit: type === 'campfire' });
  }
  state.stats.built += 4;
}

export function applyShot(state, name) {
  startRun(state);
  const p = state.player;
  if (name === 'start') {
    // Day 1 morning, fresh valley, full HUD, nothing gathered yet.
    state.time = 0.12;
    state.inv.wood = 0;
    stepGame(state, null, 30);
    return;
  }
  if (name === 'gather') {
    state.time = 0.22;
    const tree = nearestOfKind(state, 'tree');
    if (tree) {
      walkTo(state, tree.x - 50, tree.y + 20);
      chopUntilGone(state, tree);
    }
    const bush = nearestOfKind(state, 'bush');
    if (bush) {
      walkTo(state, bush.x - 40, bush.y + 10);
      gatherNearest(state);
    }
    const rock = nearestOfKind(state, 'rock');
    if (rock) {
      walkTo(state, rock.x - 50, rock.y);
      chopUntilGone(state, rock);
    }
    const grass = nearestOfKind(state, 'grass');
    if (grass) {
      walkTo(state, grass.x - 30, grass.y);
      gatherNearest(state);
    }
    // Mid-swing on a second tree so the frame reads as "chopping".
    const tree2 = nearestOfKind(state, 'tree');
    if (tree2) {
      walkTo(state, tree2.x - 60, tree2.y + 10);
      strikeAt(state, tree2.x, tree2.y);
    }
    stepGame(state, null, 20);
    return;
  }
  if (name === 'night') {
    state.time = 0.78; // deep night
    state.inv.wood = 9;
    state.inv.stone = 6;
    state.inv.berry = 3;
    state.inv.meat = 1;
    state.inv.meal = 1;
    // A lit camp, a few walls, and wolves circling just outside the light.
    buildCamp(state);
    state.nightSpawned = true;
    const angles = [0.3, 2.2, 4.1];
    angles.forEach((a, i) => {
      state.wolves.push({
        x: p.x + Math.cos(a) * 210, y: p.y + Math.sin(a) * 210,
        hp: 3, speed: 110, biteCd: 0, growled: true, dead: false, phase: i * 1.7,
      });
    });
    p.hp = 82;
    p.hunger = 61;
    state.hint = 'Night: stay in the firelight, watch for wolves';
    stepGame(state, null, 30);
    state.messages = [];
    return;
  }
  if (name === 'base') {
    // Day 2: a lived-in camp, stocked inventory, the boar grazing nearby.
    state.day = 2;
    state.time = 0.3;
    state.inv.wood = 14;
    state.inv.stone = 9;
    state.inv.fiber = 6;
    state.inv.berry = 5;
    state.inv.mushroom = 2;
    state.inv.meal = 2;
    state.inv.meat = 1;
    buildCamp(state);
    state.boar = {
      x: p.x + 260, y: p.y - 140, hp: 5, speed: 70,
      state: 'wander', tx: p.x + 200, ty: p.y - 100, cd: 2, angry: false, phase: 0,
    };
    p.hp = 94;
    p.hunger = 78;
    state.hint = 'Day 2 — gather, build, rest before the next night';
    stepGame(state, null, 30);
    state.messages = [];
    return;
  }
  // Unknown shot name: plain morning start.
  state.time = 0.12;
  stepGame(state, null, 30);
}

export function shotNames() {
  return ['start', 'gather', 'night', 'base'];
}

export { isNight };
