// Little sounds and buzzes that make answers feel answered. Made with Web Audio (no files, no
// downloads). Muted with More → Sounds. Call only from a tap: phones only allow audio after one.
import { store } from './store.js';

let ctx = null;
const on = () => store.prefs().sfx !== false;

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume?.();
  return ctx;
}

// One soft note: sine with a quick attack and a gentle fade.
function note(freq, start, dur = 0.14, gain = 0.12, type = 'sine') {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + start;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

// Only after a real tap (browsers refuse otherwise); iPhones don't vibrate for web apps at all.
const buzz = (pattern) => { try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(pattern); } catch { /* not supported */ } };

// Room tone for a conversation scene: a soft murmur with the odd cup clink, footstep and
// espresso hiss. Synthesised (no files). Starts from a tap; muted with More → Sounds.
let amb = null;
function noiseBuffer(a) {
  const buf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}
function burst(a, dest, { type, freq, dur, gain, delay = 0 }) {
  const t = a.currentTime + delay;
  const src = a.createBufferSource(); src.buffer = noiseBuffer(a);
  const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(t); src.stop(t + dur + 0.05);
}
const ping = (a, d, freqs, { gain = 0.03, gap = 0.05, len = 0.35 } = {}) => {
  const t = a.currentTime;
  freqs.forEach((fr, i) => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = fr; g.gain.setValueAtTime(0.0001, t + i * gap); g.gain.exponentialRampToValueAtTime(gain, t + i * gap + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + i * gap + len); o.connect(g).connect(d); o.start(t + i * gap); o.stop(t + i * gap + len + 0.05); });
};
const EV = {
  clink: (a, d) => ping(a, d, [2637, 3520]),
  steps: (a, d) => [0, 0.42, 0.84].forEach((delay, i) => burst(a, d, { type: 'lowpass', freq: 240, dur: 0.12, gain: 0.07 - i * 0.01, delay })),
  hiss: (a, d) => burst(a, d, { type: 'highpass', freq: 3500, dur: 1.1, gain: 0.025 }),
  chime: (a, d) => ping(a, d, [880, 1175], { gain: 0.035, gap: 0.22, len: 0.9 }),
  announce: (a, d) => ping(a, d, [659, 523, 659], { gain: 0.03, gap: 0.3, len: 0.7 }),
  bell: (a, d) => ping(a, d, [1568, 2093], { gain: 0.03, gap: 0.12, len: 0.8 }),
  whoosh: (a, d) => burst(a, d, { type: 'bandpass', freq: 700, dur: 1.6, gain: 0.05 }),
  snip: (a, d) => [0, 0.16, 0.32, 0.6].forEach((delay) => burst(a, d, { type: 'highpass', freq: 5000, dur: 0.05, gain: 0.04, delay })),
};
// kind -> [murmur centre Hz, murmur level, events that happen now and then]
const AMBIENCE = {
  cafe: { murmur: [520, 0.05], events: ['clink', 'steps', 'hiss'] },
  restaurant: { murmur: [480, 0.055], events: ['clink', 'clink', 'steps'] },
  bar: { murmur: [440, 0.07], events: ['clink', 'clink', 'steps'] },
  station: { murmur: [380, 0.05], events: ['announce', 'steps', 'whoosh'] },
  airport: { murmur: [360, 0.045], events: ['announce', 'steps', 'chime'] },
  street: { murmur: [300, 0.04], events: ['whoosh', 'steps'] },
  hotel: { murmur: [420, 0.025], events: ['chime', 'steps', 'bell'] },
  shop: { murmur: [450, 0.03], events: ['bell', 'steps'] },
  barber: { murmur: [460, 0.035], events: ['snip', 'steps', 'clink'] },
};

export const sfx = {
  // Room tone for a scene ('cafe'). Safe to call twice; stop() fades it out.
  ambience(kind) {
    this.stopAmbience();
    const def = AMBIENCE[kind];
    const a = on() && def ? audio() : null;
    if (!a) return;
    const master = a.createGain(); master.gain.value = 0.0001; master.connect(a.destination);
    master.gain.exponentialRampToValueAtTime(1, a.currentTime + 1.2);
    const src = a.createBufferSource(); src.buffer = noiseBuffer(a); src.loop = true;
    const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = def.murmur[0]; bp.Q.value = 0.7;
    const g = a.createGain(); g.gain.value = def.murmur[1];
    const lfo = a.createOscillator(); lfo.frequency.value = 0.18;
    const lg = a.createGain(); lg.gain.value = def.murmur[1] * 0.5;
    lfo.connect(lg).connect(g.gain);
    src.connect(bp).connect(g).connect(master);
    src.start(); lfo.start();
    amb = { a, master, src, lfo, timer: 0, on: true };
    const next = () => {
      if (!amb?.on) return;
      EV[def.events[Math.floor(Math.random() * def.events.length)]](a, master);
      amb.timer = setTimeout(next, 1800 + Math.random() * 3800);
    };
    amb.timer = setTimeout(next, 1500);
  },
  stopAmbience() {
    if (!amb) return;
    const { a, master, src, lfo, timer } = amb;
    amb.on = false; clearTimeout(timer);
    try { master.gain.setTargetAtTime(0.0001, a.currentTime, 0.15); src.stop(a.currentTime + 0.8); lfo.stop(a.currentTime + 0.8); } catch { /* already stopped */ }
    amb = null;
  },
  ambienceOn() { return !!amb; },
  enabled: on,
  set(onOff) { store.setPref('sfx', !!onOff); },
  // A light tick for placing a tile or a chip.
  tap() { if (!on()) return; note(660, 0, 0.05, 0.05, 'triangle'); },
  // Right: a quick rising pair.
  right() { if (!on()) return; note(784, 0, 0.12); note(1175, 0.09, 0.2); buzz(12); },
  // Not quite: one low, soft note (never harsh).
  wrong() { if (!on()) return; note(220, 0, 0.22, 0.1, 'triangle'); buzz([25, 40, 25]); },
  // Combo milestone: three bright notes.
  combo() { if (!on()) return; [988, 1319, 1568].forEach((f, i) => note(f, i * 0.07, 0.16, 0.09)); },
  // Session finished: a small arpeggio.
  done() { if (!on()) return; [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.1, 0.28, 0.1)); buzz([15, 60, 15]); },
};
