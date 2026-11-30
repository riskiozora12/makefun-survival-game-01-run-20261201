// Everything Ashenvale shows: the valley, its creatures, the campfire light,
// the day/night sky, and a HUD drawn in the same flat-colour art as the world.
import { isNight, isDusk, phaseName, nearestFire, RECIPES, ITEMS, ITEM_LABEL, canAfford, FIRE_LIGHT_RADIUS } from './game.js';
import { RESOURCE, RESOURCE_RADIUS } from './world.js';
import { hash2 } from './random.js';

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

export function computeCamera(state) {
  const p = state.player;
  const x = Math.max(0, Math.min(state.world.width - VIEW_WIDTH, p.x - VIEW_WIDTH / 2));
  const y = Math.max(0, Math.min(state.world.height - VIEW_HEIGHT, p.y - VIEW_HEIGHT / 2));
  return { x, y };
}

function skyTint(state) {
  const t = state.time;
  if (t < 0.1) return { r: 255, g: 214, b: 150, dark: 0.08 }; // dawn
  if (t < 0.55) return { r: 255, g: 255, b: 255, dark: 0 }; // day
  if (t < 0.65) return { r: 255, g: 150, b: 90, dark: 0.18 }; // dusk
  return { r: 30, g: 40, b: 90, dark: 0.55 }; // night
}

function drawGround(ctx, state, cam) {
  const { world } = state;
  const tint = skyTint(state);
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
  g.addColorStop(0, `rgb(${Math.round(122 * tint.r / 255 + 20)}, ${Math.round(168 * tint.g / 255 + 30)}, ${Math.round(84 * tint.b / 255 + 20)})`);
  g.addColorStop(1, `rgb(${Math.round(96 * tint.r / 255 + 14)}, ${Math.round(138 * tint.g / 255 + 22)}, ${Math.round(66 * tint.b / 255 + 14)})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  // Ground flecks.
  for (const f of world.flecks) {
    const sx = f.x - cam.x;
    const sy = f.y - cam.y;
    if (sx < -8 || sx > VIEW_WIDTH + 8 || sy < -8 || sy > VIEW_HEIGHT + 8) continue;
    ctx.fillStyle = f.tone === 0 ? 'rgba(60,110,50,0.35)' : f.tone === 1 ? 'rgba(150,190,90,0.3)' : 'rgba(120,150,70,0.3)';
    ctx.beginPath();
    ctx.arc(sx, sy, f.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // The pond.
  const pond = world.pond;
  ctx.fillStyle = '#4d8fb8';
  ctx.beginPath();
  ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.ellipse(pond.x - cam.x - pond.rx * 0.25, pond.y - cam.y - pond.ry * 0.3, pond.rx * 0.45, pond.ry * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawTree(ctx, x, y, size, sway, hp, maxHp) {
  const lean = Math.sin(sway) * 2;
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(x - 4 * size, y - 6 * size, 8 * size, 16 * size);
  ctx.fillStyle = hp < maxHp ? '#3f7a3a' : '#2f7a33';
  ctx.beginPath();
  ctx.arc(x + lean, y - 26 * size, 22 * size, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hp < maxHp ? '#4c8a44' : '#3a8a3e';
  ctx.beginPath();
  ctx.arc(x + lean - 12 * size, y - 14 * size, 14 * size, 0, Math.PI * 2);
  ctx.arc(x + lean + 12 * size, y - 14 * size, 14 * size, 0, Math.PI * 2);
  ctx.fill();
  if (hp < maxHp) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${hp}/${maxHp}`, x, y - 52 * size);
  }
}

function drawRock(ctx, x, y, size, hp, maxHp) {
  ctx.fillStyle = '#8d8d94';
  ctx.beginPath();
  ctx.moveTo(x - 22 * size, y + 8 * size);
  ctx.lineTo(x - 12 * size, y - 14 * size);
  ctx.lineTo(x + 8 * size, y - 18 * size);
  ctx.lineTo(x + 22 * size, y + 6 * size);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a9a9b0';
  ctx.beginPath();
  ctx.moveTo(x - 12 * size, y - 14 * size);
  ctx.lineTo(x + 8 * size, y - 18 * size);
  ctx.lineTo(x + 4 * size, y - 4 * size);
  ctx.lineTo(x - 8 * size, y - 2 * size);
  ctx.closePath();
  ctx.fill();
  if (hp < maxHp) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${hp}/${maxHp}`, x, y - 26 * size);
  }
}

function drawBush(ctx, x, y, size, hp) {
  ctx.fillStyle = '#2e6b2f';
  ctx.beginPath();
  ctx.arc(x - 10 * size, y, 13 * size, 0, Math.PI * 2);
  ctx.arc(x + 10 * size, y, 13 * size, 0, Math.PI * 2);
  ctx.arc(x, y - 8 * size, 14 * size, 0, Math.PI * 2);
  ctx.fill();
  if (hp > 0) {
    ctx.fillStyle = '#e04040';
    for (const [ox, oy] of [[-8, -4], [6, -8], [10, 2], [-2, 4]]) {
      ctx.beginPath();
      ctx.arc(x + ox * size, y + oy * size, 3.5 * size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawMushroom(ctx, x, y, size) {
  ctx.fillStyle = '#f0e6d2';
  ctx.fillRect(x - 2 * size, y - 4 * size, 4 * size, 10 * size);
  ctx.fillStyle = '#d84a4a';
  ctx.beginPath();
  ctx.arc(x, y - 4 * size, 9 * size, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x - 4 * size, y - 7 * size, 2 * size, 0, Math.PI * 2);
  ctx.arc(x + 3 * size, y - 9 * size, 2 * size, 0, Math.PI * 2);
  ctx.fill();
}

function drawGrassTuft(ctx, x, y, size) {
  ctx.strokeStyle = '#7fae4e';
  ctx.lineWidth = 2.5;
  for (const [ox, top] of [[-8, -14], [-3, -18], [3, -16], [8, -12]]) {
    ctx.beginPath();
    ctx.moveTo(x + ox * size, y);
    ctx.quadraticCurveTo(x + ox * size + 2, y - 8 * size, x + (ox + 3) * size, y + top * size);
    ctx.stroke();
  }
}

function drawResource(ctx, res, cam, flicker) {
  const x = res.x - cam.x;
  const y = res.y - cam.y;
  if (x < -60 || x > VIEW_WIDTH + 60 || y < -70 || y > VIEW_HEIGHT + 60) return;
  if (res.hp <= 0) return;
  const sway = Math.sin(flicker * 0.7 + res.sway) * 0.03;
  if (res.kind === RESOURCE.TREE) drawTree(ctx, x, y, res.size, sway, res.hp, res.maxHp);
  else if (res.kind === RESOURCE.ROCK) drawRock(ctx, x, y, res.size, res.hp, res.maxHp);
  else if (res.kind === RESOURCE.BUSH) drawBush(ctx, x, y, res.size, res.hp);
  else if (res.kind === RESOURCE.MUSHROOM) drawMushroom(ctx, x, y, res.size);
  else drawGrassTuft(ctx, x, y, res.size);
}

function drawCampfire(ctx, s, cam, flicker) {
  const x = s.x - cam.x;
  const y = s.y - cam.y;
  ctx.fillStyle = 'rgba(255,180,80,0.25)';
  ctx.beginPath();
  ctx.arc(x, y, 46 + Math.sin(flicker * 6) * 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a7a80';
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 14, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#5a3a1e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 12, y + 6);
  ctx.lineTo(x + 12, y - 6);
  ctx.moveTo(x + 12, y + 6);
  ctx.lineTo(x - 12, y - 6);
  ctx.stroke();
  const fl = 1 + Math.sin(flicker * 9) * 0.12 + Math.sin(flicker * 13.7) * 0.08;
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.moveTo(x, y - 26 * fl);
  ctx.quadraticCurveTo(x + 12, y - 6, x, y + 4);
  ctx.quadraticCurveTo(x - 12, y - 6, x, y - 26 * fl);
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(x, y - 15 * fl);
  ctx.quadraticCurveTo(x + 7, y - 2, x, y + 4);
  ctx.quadraticCurveTo(x - 7, y - 2, x, y - 15 * fl);
  ctx.fill();
}

function drawWall(ctx, s, cam) {
  const x = s.x - cam.x;
  const y = s.y - cam.y;
  ctx.fillStyle = '#8a6a42';
  ctx.fillRect(x - 32, y - 14, 64, 26);
  ctx.fillStyle = '#6e5232';
  ctx.fillRect(x - 32, y - 2, 64, 3);
  ctx.fillRect(x - 32, y + 8, 64, 3);
  ctx.fillStyle = '#5a4226';
  ctx.fillRect(x - 34, y - 16, 6, 30);
  ctx.fillRect(x + 28, y - 16, 6, 30);
}

function drawShelter(ctx, s, cam) {
  const x = s.x - cam.x;
  const y = s.y - cam.y;
  ctx.fillStyle = '#7a5a34';
  ctx.beginPath();
  ctx.moveTo(x - 44, y + 16);
  ctx.lineTo(x, y - 34);
  ctx.lineTo(x + 44, y + 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5d4526';
  ctx.beginPath();
  ctx.moveTo(x - 44, y + 16);
  ctx.lineTo(x, y - 34);
  ctx.lineTo(x, y + 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a2a16';
  ctx.beginPath();
  ctx.moveTo(x - 20, y + 16);
  ctx.lineTo(x, y - 14);
  ctx.lineTo(x + 20, y + 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(x, y + 2, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, state, cam) {
  const p = state.player;
  const x = p.x - cam.x;
  const y = p.y - cam.y;
  const bob = p.moving ? Math.sin(p.walkPhase) * 2 : 0;
  const blink = p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 16, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  ctx.fillStyle = '#3a3f5a';
  const legSwing = p.moving ? Math.sin(p.walkPhase) * 5 : 0;
  ctx.fillRect(x - 9, y + 4 + Math.max(0, legSwing) * 0.4, 7, 12);
  ctx.fillRect(x + 2, y + 4 + Math.max(0, -legSwing) * 0.4, 7, 12);
  // Body: a green tunic.
  ctx.fillStyle = '#4a7a3f';
  ctx.beginPath();
  ctx.roundRect(x - 13, y - 12 + bob, 26, 20, 6);
  ctx.fill();
  // Backpack.
  ctx.fillStyle = '#7a5a34';
  ctx.beginPath();
  ctx.roundRect(x - (p.facing > 0 ? 18 : 8), y - 10 + bob, 10, 14, 3);
  ctx.fill();
  // Head and straw hat.
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath();
  ctx.arc(x, y - 20 + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d8b25e';
  ctx.beginPath();
  ctx.ellipse(x, y - 26 + bob, 15, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(x - 8, y - 34 + bob, 16, 8);
  // Axe swing.
  if (p.swing > 0 && p.swingTarget) {
    const a = Math.atan2(p.swingTarget.y - p.y, p.swingTarget.x - p.x);
    const reach = 30 + (0.22 - p.swing) * 60;
    const hx = x + Math.cos(a) * reach;
    const hy = y - 6 + bob + Math.sin(a) * reach;
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + p.facing * 10, y - 6 + bob);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.fillStyle = '#b8bcc4';
    ctx.beginPath();
    ctx.arc(hx, hy, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  if (state.tools.torch) {
    ctx.fillStyle = 'rgba(255,190,90,0.18)';
    ctx.beginPath();
    ctx.arc(x, y - 10, 70, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWolf(ctx, w, cam) {
  const x = w.x - cam.x;
  const y = w.y - cam.y;
  const run = Math.sin(w.phase) * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6e6e78';
  ctx.beginPath();
  ctx.ellipse(x, y + run * 0.3, 20, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 18, y - 6 + run * 0.3, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 12, y - 14);
  ctx.lineTo(x + 15, y - 22);
  ctx.lineTo(x + 19, y - 13);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff5040';
  ctx.beginPath();
  ctx.arc(x + 21, y - 8 + run * 0.3, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6e6e78';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 18, y + 2);
  ctx.lineTo(x - 26, y + 8 + run);
  ctx.moveTo(x - 18, y + 6);
  ctx.lineTo(x - 25, y + 12 - run);
  ctx.stroke();
  // Health pips above a hurt wolf.
  if (w.hp < 3) {
    ctx.fillStyle = '#ff5040';
    for (let i = 0; i < w.hp; i += 1) ctx.fillRect(x - 12 + i * 9, y - 30, 7, 4);
  }
}

function drawBoar(ctx, b, cam) {
  const x = b.x - cam.x;
  const y = b.y - cam.y;
  const run = b.state === 'charge' ? Math.sin(b.phase) * 4 : Math.sin(b.phase * 0.5) * 1.5;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 14, 18, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b4a2f';
  ctx.beginPath();
  ctx.ellipse(x, y + run * 0.3, 24, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 22, y - 4 + run * 0.3, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f0e6d2';
  ctx.beginPath();
  ctx.moveTo(x + 28, y - 10);
  ctx.lineTo(x + 36, y - 14);
  ctx.lineTo(x + 34, y - 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2b1d12';
  ctx.beginPath();
  ctx.arc(x + 25, y - 7 + run * 0.3, 2.4, 0, Math.PI * 2);
  ctx.fill();
  if (b.angry) {
    ctx.fillStyle = '#ff5040';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', x, y - 26);
  }
}

function drawNight(ctx, state, cam) {
  if (!isNight(state) && !isDusk(state)) return;
  const tint = skyTint(state);
  const dark = tint.dark;
  if (dark <= 0.01) return;
  // Darkness as an offscreen layer with light holes punched out.
  const layer = document.createElement('canvas');
  layer.width = VIEW_WIDTH;
  layer.height = VIEW_HEIGHT;
  const lctx = layer.getContext('2d');
  lctx.fillStyle = `rgba(8, 10, 34, ${dark})`;
  lctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const punch = (wx, wy, radius) => {
    const sx = wx - cam.x;
    const sy = wy - cam.y;
    const g = lctx.createRadialGradient(sx, sy, 10, sx, sy, radius);
    g.addColorStop(0, 'rgba(8,10,34,0)');
    g.addColorStop(1, 'rgba(8,10,34,1)');
    lctx.globalCompositeOperation = 'destination-out';
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(sx, sy, radius, 0, Math.PI * 2);
    lctx.fill();
    lctx.globalCompositeOperation = 'source-over';
  };
  for (const s of state.structures) {
    if (s.type === 'campfire') punch(s.x, s.y, FIRE_LIGHT_RADIUS + 30);
  }
  punch(state.player.x, state.player.y, state.tools.torch ? 150 : 95);
  ctx.drawImage(layer, 0, 0);
  // Stars.
  if (isNight(state)) {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 60; i += 1) {
      const sx = hash2(i, 7) * VIEW_WIDTH;
      const sy = hash2(i, 13) * VIEW_HEIGHT * 0.5;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(state.flicker * 2 + i));
      ctx.globalAlpha = tw * 0.8;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // Vignette.
  const v = ctx.createRadialGradient(VIEW_WIDTH / 2, VIEW_HEIGHT / 2, VIEW_HEIGHT * 0.42, VIEW_WIDTH / 2, VIEW_HEIGHT / 2, VIEW_HEIGHT * 0.85);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, `rgba(0,0,0,${0.35 * dark / 0.55})`);
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
}

function drawBar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.roundRect(x - 2, y - 2, w + 4, h + 4, 5);
  ctx.fill();
  ctx.fillStyle = '#2a2a2a';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, Math.max(0, w * Math.min(1, frac)), h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + h - 4);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 6, y + h - 4);
}

function drawDial(ctx, x, y, state) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.arc(x, y, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d8b25e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, 22, 0, Math.PI * 2);
  ctx.stroke();
  const a = -Math.PI / 2 + state.time * Math.PI * 2;
  ctx.fillStyle = isNight(state) ? '#cdd6ff' : '#ffd23e';
  ctx.beginPath();
  ctx.arc(x + Math.cos(a) * 15, y + Math.sin(a) * 15, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(phaseName(state), x, y + 40);
}

const ITEM_COLOR = {
  wood: '#8a6a42', stone: '#8d8d94', fiber: '#7fae4e', berry: '#e04040',
  mushroom: '#d84a4a', meal: '#e8a13a', meat: '#c46a6a',
};

// Short labels that fit inside a hotbar slot.
const ITEM_SHORT = {
  wood: 'Wood', stone: 'Stone', fiber: 'Fiber', berry: 'Berry',
  mushroom: 'Shroom', meal: 'Meal', meat: 'Meat',
};

function drawHud(ctx, state) {
  const p = state.player;
  // Top-left: day + dial.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 150, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Day ${state.day} of ${3}`, 22, 36);
  drawDial(ctx, 1160, 40, state);
  // Health and hunger.
  drawBar(ctx, 12, 54, 220, 18, p.hp / 100, p.hp < 30 ? '#e04040' : '#57b24a', 'HEALTH', `${Math.ceil(p.hp)}`);
  drawBar(ctx, 12, 78, 220, 18, p.hunger / 100, p.hunger < 30 ? '#e08a3a' : '#e8c33a', 'HUNGER', `${Math.ceil(p.hunger)}`);
  if (p.cold) {
    ctx.fillStyle = '#7ec8ff';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('❄ FREEZING — get to fire or shelter!', 12, 118);
  }
  // Objective hint.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  const hintW = ctx.measureText(state.hint).width + 24;
  ctx.beginPath();
  ctx.roundRect(VIEW_WIDTH / 2 - hintW / 2, 12, hintW, 28, 8);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.hint, VIEW_WIDTH / 2, 31);
  // Messages.
  ctx.textAlign = 'center';
  state.messages.forEach((m, i) => {
    ctx.globalAlpha = Math.min(1, m.ttl);
    ctx.fillStyle = '#fff';
    ctx.font = '15px sans-serif';
    ctx.fillText(m.text, VIEW_WIDTH / 2, VIEW_HEIGHT - 96 - (state.messages.length - 1 - i) * 22);
  });
  ctx.globalAlpha = 1;
  // Hotbar.
  const slot = 48;
  const total = ITEMS.length * slot + 8;
  const x0 = (VIEW_WIDTH - total) / 2;
  const y0 = VIEW_HEIGHT - 66;
  ITEMS.forEach((item, i) => {
    const x = x0 + i * slot;
    const selected = state.selected === i;
    ctx.fillStyle = selected ? 'rgba(255,210,62,0.9)' : 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.roundRect(x, y0, slot - 6, 54, 8);
    ctx.fill();
    ctx.fillStyle = ITEM_COLOR[item];
    ctx.beginPath();
    ctx.arc(x + 21, y0 + 25, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(state.inv[item]), x + 21, y0 + 49);
    ctx.font = '9px sans-serif';
    ctx.fillStyle = '#ddd';
    ctx.fillText(ITEM_SHORT[item], x + 21, y0 + 10);
  });
  ctx.fillStyle = '#fff';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD move · Click chop/fight · E gather · F eat · C cook · B build · Esc pause', 12, VIEW_HEIGHT - 8);
  if (state.tools.axe) {
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('🪓 Stone Axe', VIEW_WIDTH - 12, VIEW_HEIGHT - 78);
  }
  if (state.tools.torch) {
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('🔥 Torch', VIEW_WIDTH - 12, VIEW_HEIGHT - 96);
  }
  // Build menu.
  if (state.buildOpen) {
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.beginPath();
    ctx.roundRect(VIEW_WIDTH / 2 - 230, 120, 460, 44 + RECIPES.length * 34, 10);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Build & Craft  (B to close)', VIEW_WIDTH / 2, 150);
    RECIPES.forEach((r, i) => {
      const y = 178 + i * 34;
      const afford = canAfford(state, r.cost) && !(r.once && state.tools[r.id]);
      ctx.fillStyle = afford ? '#fff' : '#999';
      ctx.font = '15px sans-serif';
      ctx.textAlign = 'left';
      const cost = Object.entries(r.cost).map(([k, n]) => `${n} ${ITEM_LABEL[k]}`).join(' + ');
      ctx.fillText(`${i + 1}  ${r.name} — ${cost}`, VIEW_WIDTH / 2 - 210, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#bbb';
      ctx.font = '12px sans-serif';
      ctx.fillText(r.desc, VIEW_WIDTH / 2 + 210, y);
    });
  }
}

function panel(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(10,16,10,0.82)';
  ctx.beginPath();
  ctx.roundRect(VIEW_WIDTH / 2 - 300, 130, 600, 380, 14);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, VIEW_WIDTH / 2, 190);
  ctx.fillStyle = '#fff';
  ctx.font = '17px sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW_WIDTH / 2, 240 + i * 30));
}

function drawTitle(ctx, state) {
  drawGround(ctx, state, computeCamera(state));
  for (const res of state.world.resources) drawResource(ctx, res, computeCamera(state), state.flicker);
  ctx.fillStyle = 'rgba(6,12,8,0.55)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ASHENVALE', VIEW_WIDTH / 2, 170);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Survive the Long Night', VIEW_WIDTH / 2, 208);
  ctx.font = '17px sans-serif';
  const lines = [
    'Gather wood, stone and food by day. Build a campfire before dark.',
    'Wolves hunt at night and fear firelight. A boar roams the meadow by day.',
    'Eat to stay fed, stay warm, and live through 3 nights to win.',
    '',
    'WASD / Arrows — move      Click — chop, mine, fight',
    'E — gather nearby      F — eat      C — cook at a fire',
    'B — build & craft      1-5 — craft      Q / Tab — pick food      Esc — pause',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_WIDTH / 2, 270 + i * 28));
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 20px sans-serif';
  const blink = Math.floor(state.flicker * 2) % 2 === 0;
  if (blink) ctx.fillText('Press ENTER or click to begin', VIEW_WIDTH / 2, 500);
}

function drawPause(ctx, state) {
  panel(ctx, 'Paused', ['Take a breath. The valley waits.', '', 'Enter — keep playing', 'R — start a new run'], '#d8b25e');
}

function drawOver(ctx, state) {
  panel(ctx, 'The night took you', [
    `You survived ${state.day - 1} night${state.day - 1 === 1 ? '' : 's'} in Ashenvale.`,
    `Gathered ${state.stats.gathered} · Built ${state.stats.built} · Wolves slain ${state.stats.kills}`,
    '',
    'Press R to try again',
  ], '#e04040');
}

function drawWin(ctx, state) {
  panel(ctx, 'Dawn of Day 4 — You Lived!', [
    'Three nights behind you, the valley is yours.',
    `Gathered ${state.stats.gathered} · Built ${state.stats.built} · Wolves slain ${state.stats.kills}`,
    '',
    'Press R to play again',
  ], '#57b24a');
}

export function drawGame(ctx, state) {
  ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  if (state.screen === 'title') { drawTitle(ctx, state); return; }
  const cam = computeCamera(state);
  drawGround(ctx, state, cam);
  // World objects sorted by y so nearer things overlap farther ones.
  const drawables = [];
  for (const res of state.world.resources) drawables.push({ y: res.y, draw: () => drawResource(ctx, res, cam, state.flicker) });
  for (const s of state.structures) {
    if (s.type === 'campfire') drawables.push({ y: s.y, draw: () => drawCampfire(ctx, s, cam, state.flicker) });
    else if (s.type === 'wall') drawables.push({ y: s.y, draw: () => drawWall(ctx, s, cam) });
    else drawables.push({ y: s.y, draw: () => drawShelter(ctx, s, cam) });
  }
  if (state.boar) drawables.push({ y: state.boar.y, draw: () => drawBoar(ctx, state.boar, cam) });
  for (const w of state.wolves) drawables.push({ y: w.y, draw: () => drawWolf(ctx, w, cam) });
  drawables.push({ y: state.player.y, draw: () => drawPlayer(ctx, state, cam) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  // Border pines frame the world.
  for (const b of state.world.border) {
    const x = b.x - cam.x;
    const y = b.y - cam.y;
    if (x < -40 || x > VIEW_WIDTH + 40 || y < -40 || y > VIEW_HEIGHT + 40) continue;
    drawTree(ctx, x, y, 1.1, 0, 3, 3);
  }
  drawNight(ctx, state, cam);
  drawHud(ctx, state);
  if (state.screen === 'pause') drawPause(ctx, state);
  else if (state.screen === 'over') drawOver(ctx, state);
  else if (state.screen === 'win') drawWin(ctx, state);
}
