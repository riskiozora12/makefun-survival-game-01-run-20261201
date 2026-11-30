// Ashenvale bootstrap: size the canvas, run the frame loop, turn screen
// clicks into world clicks, and expose the game for play-testing. A
// ?shot=<name>&seed=1 URL renders one deterministic scene instead of
// starting the title screen.
import { createGame, startRun, updateGame, nearestFire } from './game.js';
import { drawGame, VIEW_WIDTH, VIEW_HEIGHT, computeCamera } from './render.js';
import { createInput } from './input.js';
import { applyShot } from './shots.js';
import { updateFireSound } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_WIDTH, window.innerHeight / VIEW_HEIGHT);
  canvas.width = Math.round(VIEW_WIDTH * scale * window.devicePixelRatio);
  canvas.height = Math.round(VIEW_HEIGHT * scale * window.devicePixelRatio);
  canvas.style.width = `${Math.round(VIEW_WIDTH * scale)}px`;
  canvas.style.height = `${Math.round(VIEW_HEIGHT * scale)}px`;
  ctx.setTransform(canvas.width / VIEW_WIDTH, 0, 0, canvas.height / VIEW_HEIGHT, 0, 0);
}

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0
  ? Math.floor(seedParam)
  : Math.floor(Math.random() * 2147483647);

const game = createGame(seed);
const input = createInput(canvas);
let shotMode = false;

if (shotName) {
  shotMode = true;
  applyShot(game, shotName);
  fitCanvas();
  drawGame(ctx, game);
  document.title = `Ashenvale — ${shotName}`;
} else {
  fitCanvas();
  window.addEventListener('resize', fitCanvas);
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // Snapshot this frame's input first, so nothing that lands mid-frame is
    // cleared before the game has seen it.
    input.beginFrame();
    const cam = computeCamera(game);
    // Mouse position in world coordinates, for chopping and fighting.
    const scaleX = VIEW_WIDTH / canvas.getBoundingClientRect().width;
    const scaleY = VIEW_HEIGHT / canvas.getBoundingClientRect().height;
    const mouseWorld = {
      x: cam.x + input.mouse.x * scaleX,
      y: cam.y + input.mouse.y * scaleY,
    };
    if (game.screen === 'title') {
      game.flicker += dt;
      if (input.wasPressed('Enter') || input.mouse.clicked) startRun(game);
    } else if (game.screen === 'pause') {
      if (input.wasPressed('Enter') || input.wasPressed('Escape')) game.screen = 'play';
      if (input.wasPressed('KeyR')) restart();
    } else if (game.screen === 'over' || game.screen === 'win') {
      if (input.wasPressed('KeyR') || input.wasPressed('Enter')) restart();
    } else {
      updateGame(game, input, dt, mouseWorld);
    }
    const fire = nearestFire(game, game.player.x, game.player.y);
    updateFireSound(fire ? fire.dist : null);
    drawGame(ctx, game);
    status.textContent = `Ashenvale, day ${game.day}, ${game.screen}. Health ${Math.ceil(game.player.hp)}, hunger ${Math.ceil(game.player.hunger)}.`;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function restart() {
  const fresh = createGame(Math.floor(Math.random() * 2147483647));
  Object.keys(game).forEach((k) => delete game[k]);
  Object.assign(game, fresh);
  startRun(game);
}

// Play-test hook: the game state, read-only from the outside.
window.__game = game;
window.__ashenvale = { shotMode, seed };
