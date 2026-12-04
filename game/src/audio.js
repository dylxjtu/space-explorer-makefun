// Procedural WebAudio sounds: engine hums, scan pings, warp whooshes and
// discovery chimes. No audio assets; everything is synthesized.

let ctx = null;
let master = null;
let muted = false;

export function initAudio() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.32;
  master.connect(ctx.destination);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.32;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type = 'sine', vol = 0.5, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function noise(dur, vol = 0.3, from = 400, to = 2400, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.1;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
}

export const sfx = {
  click() { tone(660, 0.07, 'triangle', 0.25); },
  warp() { noise(0.9, 0.5, 200, 3200); tone(110, 0.9, 'sawtooth', 0.12, 440); },
  arrive() { tone(523, 0.18, 'sine', 0.3); tone(784, 0.24, 'sine', 0.25, null, 0.1); },
  scanTick() { tone(1180, 0.05, 'square', 0.08); },
  scanGood() { tone(880, 0.12, 'sine', 0.3); tone(1318, 0.2, 'sine', 0.28, null, 0.08); },
  scanPerfect() { [880, 1174, 1568, 2093].forEach((f, i) => tone(f, 0.22, 'sine', 0.3, null, i * 0.07)); },
  scanMiss() { tone(220, 0.25, 'triangle', 0.3, 140); },
  collect() { tone(990, 0.09, 'triangle', 0.3, 1480); },
  hazard() { noise(0.3, 0.4, 900, 200); tone(160, 0.3, 'sawtooth', 0.2, 70); },
  buy() { tone(740, 0.1, 'triangle', 0.3); tone(1108, 0.16, 'triangle', 0.3, null, 0.08); },
  denied() { tone(196, 0.2, 'square', 0.18, 147); },
  beacon() { [659, 880, 1108, 1318, 1760].forEach((f, i) => tone(f, 0.35, 'sine', 0.32, null, i * 0.11)); },
  event() { tone(392, 0.2, 'sine', 0.28); tone(392, 0.2, 'sine', 0.28, null, 0.28); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.5, 'triangle', 0.32, null, i * 0.14)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.3, null, i * 0.18)); },
};
