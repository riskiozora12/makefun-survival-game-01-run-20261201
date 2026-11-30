// All sound in Ashenvale is synthesised with WebAudio: short oscillator and
// filtered-noise bursts, no audio files and no network. The context is created
// lazily on the first user gesture, so the page never asks for audio before
// the player has touched it.
let context = null;
let master = null;
let crackleNodes = null;
let unlocked = false;

function ensureContext() {
  // Audio only starts after a real user gesture (startRun calls unlock), so
  // the page never creates a suspended context on load.
  if (!unlocked) return null;
  if (context) {
    if (context.state === 'suspended') void context.resume();
    return context;
  }
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  context = new AudioContextClass();
  master = context.createGain();
  master.gain.value = 0.5;
  master.connect(context.destination);
  return context;
}

function tone(freq, dur, type, vol, slideTo) {
  const ctx = ensureContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + dur);
  gain.gain.setValueAtTime(vol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start();
  osc.stop(ctx.currentTime + dur + 0.02);
}

function noiseBurst(dur, vol, filterFreq) {
  const ctx = ensureContext();
  if (!ctx) return;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start();
}

export const sfx = {
  unlock() { unlocked = true; ensureContext(); },
  chop() { noiseBurst(0.09, 0.5, 900); tone(140, 0.08, 'triangle', 0.25, 70); },
  pickup() { tone(520, 0.09, 'sine', 0.3, 780); },
  eat() { tone(300, 0.12, 'sine', 0.3, 180); tone(420, 0.1, 'sine', 0.2, 260); },
  craft() { tone(440, 0.08, 'square', 0.15, 440); tone(660, 0.12, 'square', 0.15, 660); },
  build() { noiseBurst(0.18, 0.4, 500); tone(220, 0.15, 'triangle', 0.25, 160); },
  hurt() { tone(180, 0.25, 'sawtooth', 0.3, 60); },
  wolfGrowl() { tone(95, 0.5, 'sawtooth', 0.22, 55); noiseBurst(0.4, 0.12, 300); },
  wolfDie() { tone(220, 0.3, 'sawtooth', 0.2, 50); },
  boarSnort() { noiseBurst(0.15, 0.3, 400); tone(120, 0.12, 'square', 0.15, 80); },
  cook() { tone(500, 0.1, 'sine', 0.25, 700); tone(750, 0.14, 'sine', 0.2, 900); },
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.25), i * 130)); },
  lose() { [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.25), i * 180)); },
};

// A looping fire crackle that follows the nearest lit campfire: quiet far away,
// warm and close beside it. Started once, its gain is steered every frame.
export function updateFireSound(distanceToFire) {
  const ctx = ensureContext();
  if (!ctx) return;
  if (!crackleNodes) {
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
    crackleNodes = { gain };
  }
  const target = distanceToFire === null ? 0 : Math.max(0, 0.22 * (1 - distanceToFire / 420));
  crackleNodes.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.3);
}
