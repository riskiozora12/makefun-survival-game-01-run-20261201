// Keyboard and mouse state for Ashenvale, read once per frame by the game.
// Keys are tracked by their physical code (KeyW, ArrowUp, ...) so the layout
// never depends on the player's language settings.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    // Presses since the last frame, counted: three quick Tab taps in one
    // frame still cycle three slots instead of collapsing into one.
    pressed: new Map(),
    // The presses the current frame is reading. beginFrame() snapshots the
    // incoming presses here first, so a key that lands mid-frame is never
    // cleared before the game has seen it.
    consumed: new Map(),
    mouse: { x: 0, y: 0, down: false, clicked: false, queued: false, clickX: 0, clickY: 0 },
    // True while any of these movement keys is held.
    axis() {
      let x = 0;
      let y = 0;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
      if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
      return { x, y };
    },
    // Keys pressed since the last frame; the game consumes them once.
    wasPressed(code) { return (this.consumed.get(code) ?? 0) > 0; },
    // How many times a key was pressed since the last frame.
    pressCount(code) { return this.consumed.get(code) ?? 0; },
    // Snapshot the incoming presses for this frame; anything that arrives
    // after this stays queued for the next frame.
    beginFrame() {
      this.consumed = this.pressed;
      this.pressed = new Map();
      this.mouse.clicked = this.mouse.queued;
      this.mouse.queued = false;
    },
  };

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (!event.repeat) input.pressed.set(event.code, (input.pressed.get(event.code) ?? 0) + 1);
    input.keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
    input.mouse.down = true;
    input.mouse.queued = true;
    input.mouse.clickX = input.mouse.x;
    input.mouse.clickY = input.mouse.y;
  });
  window.addEventListener('mouseup', () => {
    input.mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  return input;
}
