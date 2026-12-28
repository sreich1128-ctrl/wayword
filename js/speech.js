// Audio for phrases: natural recorded/generated voices when a language has them
// (content/audio/<lang>/manifest.json), otherwise the device's text-to-speech.
// One player for both: voice choice, speed, play / pause / resume / replay / loop.
// Anything can subscribe() to playback changes (the mini player and Listen buttons do).
import { store } from './store.js';
import { voiceGender } from './voices.js';
import { displayWords, estimateTimes, wordAt, wordAtChar } from './karaoke.js';

export const SPEEDS = [
  { id: 'x050', label: '0.5×', rate: 0.5 },
  { id: 'x075', label: '0.75×', rate: 0.72 },
  { id: 'x100', label: '1×', rate: 0.95 },
  { id: 'x125', label: '1.25×', rate: 1.2 },
  { id: 'x150', label: '1.5×', rate: 1.45 },
];
const LEGACY = { normal: 'x100', slow: 'x075', slower: 'x050' };

// Apple's novelty/"Eloquence" voices sound the most robotic, so rank them last.
const ROBOTIC = /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/i;

export const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
let voices = [];
const voiceListeners = new Set();

function loadVoices() {
  voices = speechSupported ? speechSynthesis.getVoices() : [];
  voiceListeners.forEach((fn) => fn());
}
if (speechSupported) {
  loadVoices();
  speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
}
export const onVoices = (fn) => { voiceListeners.add(fn); return () => voiceListeners.delete(fn); };

const norm = (l) => l.replace('_', '-').toLowerCase();

function score(v, bcp47, regions = []) {
  const lang = norm(v.lang);
  let s = 0;
  if (regions.some((r) => lang === r.toLowerCase())) s += 8;
  if (lang === bcp47.toLowerCase()) s += 4;
  if (/premium|enhanced|neural|natural|siri/i.test(v.name)) s += 6;
  if (/google/i.test(v.name)) s += 3;
  if (v.localService) s += 1; // works offline
  if (ROBOTIC.test(v.name)) s -= 10;
  return s;
}

export const inRegions = (v, regions = []) => regions.some((r) => norm(v.lang) === r.toLowerCase());

// Voices for a language, best-sounding first, each tagged with a gender when known.
export function voicesFor(lang) {
  const base = lang.bcp47.split('-')[0].toLowerCase();
  return voices
    .filter((v) => norm(v.lang).split('-')[0] === base)
    .sort((a, b) => score(b, lang.bcp47, lang.regions) - score(a, lang.bcp47, lang.regions))
    .map((v) => ({ voice: v, gender: voiceGender(v.name), levantine: inRegions(v, lang.regions), novelty: ROBOTIC.test(v.name) }))
    .filter((x, _, all) => !x.novelty || all.every((y) => y.novelty)); // hide novelty voices unless they're all there is
}

/* ---------- natural voices (audio files) ---------- */

// Manifest: { source, voices: [{ id, name, gender, native? }], files: { <conceptId>: { <voiceId>: 'f/hello.mp3' } } }
const natural = new Map();
const timings = new Map(); // code → { voices: { <voiceId>: { <id>: [[start, end], …] } } }
export async function loadNatural(code) {
  if (natural.has(code)) return natural.get(code);
  let m = null;
  try {
    const r = await fetch(`./content/audio/${code}/manifest.json`);
    if (r.ok) m = await r.json();
  } catch { m = null; }
  if (m && !(m.voices && m.voices.length)) m = null;
  if (m) { // word times for karaoke (optional: without them the timing is estimated)
    try { const r = await fetch(`./content/audio/${code}/timings.json`); if (r.ok) timings.set(code, await r.json()); } catch { /* estimate */ }
  }
  natural.set(code, m);
  return m;
}
export const naturalFor = (code) => natural.get(code) || null;

// The saved choice: 'audio:<voiceId>' for a natural voice, a device voiceURI otherwise.
// No choice yet: a natural voice if the language has them.
function naturalChoice(lang) {
  const m = naturalFor(lang.code);
  if (!m) return null;
  const saved = (store.prefs().voices || {})[lang.code];
  if (saved && !saved.startsWith('audio:')) return null;
  return m.voices.find((v) => `audio:${v.id}` === saved) || m.voices[0];
}

// The recording a phrase would play (null if it uses the device voice). Also used to save audio for offline.
export function naturalUrl(item) {
  const v = naturalChoice(item.lang);
  const byVoice = v && naturalFor(item.lang.code)?.files?.[item.id];
  // The chosen voice's recording, or whichever voice recorded this phrase (Spanish: one voice per level).
  const file = byVoice && (byVoice[v.id] || Object.values(byVoice)[0]);
  return file ? `./content/audio/${item.lang.code}/${file}` : null;
}

// What to show as "the voice" in the player and Audio settings.
export function voiceLabel(lang) {
  const v = naturalChoice(lang);
  if (v) return `${v.name} · ${v.native ? 'recorded' : 'natural'}`;
  return chosenVoice(lang)?.name || null;
}

export function chosenVoice(lang) {
  const list = voicesFor(lang);
  const saved = (store.prefs().voices || {})[lang.code];
  return (list.find((x) => x.voice.voiceURI === saved) || list[0] || {}).voice || null;
}

export function setVoice(lang, voiceURI) {
  store.setPref('voices', { ...(store.prefs().voices || {}), [lang.code]: voiceURI });
  if (state.item) replay();
}

export const speed = () => {
  const id = LEGACY[store.prefs().speed] || store.prefs().speed;
  return SPEEDS.find((s) => s.id === id) || SPEEDS[2];
};

const AUDIO_RATE = { x050: 0.5, x075: 0.75, x100: 1, x125: 1.25, x150: 1.5 };

export function setSpeed(id) {
  store.setPref('speed', id);
  emit();
  if (state.engine === 'audio' && audioEl) { audioEl.playbackRate = AUDIO_RATE[speed().id] || 1; return; } // files change speed live
  if (state.status === 'playing') replay(); // speech engines can't change rate mid-phrase
}

export function stepSpeed(dir) {
  const i = SPEEDS.indexOf(speed());
  const next = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, i + dir))];
  if (next !== speed()) setSpeed(next.id);
}

/* ---------- playback ---------- */

// item: { key, id, text, lang: { code, bcp47, regions } }
const state = { item: null, status: 'idle', loop: false, engine: null };
let audioEl = null; // one element, reused, so iOS keeps it unlocked after the first tap
const listeners = new Set();
let loopTimer = null;
let utterId = 0;

export const getState = () => state;
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
function emit() { listeners.forEach((fn) => fn(state)); }

function set(status) { state.status = status; emit(); }

function finished(item, id, onDone) {
  if (id !== utterId || state.status === 'paused') return;
  if (onDone) { onDone(); return; }
  if (state.loop) {
    set('gap');
    loopTimer = setTimeout(() => { if (state.loop && state.item === item) start(item); }, 1600);
  } else set('done');
}

// iPhone: play as media (full volume, ignores the silent switch), not in the quieter call mode.
const mediaMode = () => { try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch { /* unsupported */ } };

function start(item, onDone) {
  clearTimeout(loopTimer);
  endClip();
  mediaMode();
  const url = naturalUrl(item);
  if (url) { startAudio(item, url, onDone); return; }
  startSpeech(item, onDone);
}

function startAudio(item, url, onDone) {
  if (speechSupported) speechSynthesis.cancel();
  const id = ++utterId;
  audioEl ||= new Audio();
  const a = audioEl;
  a.onended = () => finished(item, id, onDone);
  a.onerror = () => { if (id === utterId && speechSupported) startSpeech(item, onDone); else if (id === utterId) set('done'); };
  a.src = url;
  a.preservesPitch = true;
  a.playbackRate = AUDIO_RATE[speed().id] || 1;
  state.item = item;
  state.engine = 'audio';
  set('playing');
  a.play().catch(() => { if (id === utterId) { if (speechSupported) startSpeech(item, onDone); else set('done'); } });
}

function startSpeech(item, onDone) {
  if (!speechSupported) return;
  audioEl?.pause();
  speechSynthesis.cancel();
  state.engine = 'speech';
  const id = ++utterId;
  const text = item.text.replace(/_{2,}/g, ' … ');
  const u = new SpeechSynthesisUtterance(text);
  u.lang = item.lang.bcp47;
  u.voice = chosenVoice(item.lang);
  u.rate = speed().rate;
  // Karaoke: the phone's word events where it sends them (not reliable on iPhone), else an estimate.
  sp = { text, i: -1, got: false, t0: 0, pausedAt: 0, times: estimateTimes(item.text, (text.length * 0.068) / u.rate) };
  u.onstart = () => { sp.t0 = performance.now(); };
  u.onboundary = (e) => { if (e.name && e.name !== 'word') return; sp.got = true; sp.i = wordAtChar(text, e.charIndex); };
  u.onend = () => finished(item, id, onDone);
  u.onerror = () => { if (id === utterId) set('done'); };
  state.item = item;
  set('playing');
  speechSynthesis.speak(u);
}

// Tap once to play, again to pause, again to resume. A different phrase interrupts.
export const canPlay = (lang) => speechSupported || !!naturalFor(lang.code);

export function toggle(item) {
  if (!canPlay(item.lang) || !item.text) return;
  const same = state.item && state.item.key === item.key;
  if (same && state.status === 'playing') pause();
  else if (same && state.status === 'paused') resume();
  else start(item);
}

export function play(item, onDone) { if (canPlay(item.lang) && item.text) start(item, onDone); }

export function pause() {
  if (state.status === 'gap') { clearTimeout(loopTimer); set('paused'); return; }
  if (sp) sp.pausedAt = performance.now();
  if (state.engine === 'audio') audioEl?.pause();
  else speechSynthesis.pause();
  set('paused');
}

export function resume() {
  if (state.engine === 'audio' && audioEl && audioEl.src && !audioEl.ended) { audioEl.play().catch(() => replay()); set('playing'); return; }
  // Some browsers treat pause as stop; replay the phrase in that case.
  if (speechSupported && speechSynthesis.paused && speechSynthesis.speaking) {
    if (sp?.pausedAt) { sp.t0 += performance.now() - sp.pausedAt; sp.pausedAt = 0; }
    speechSynthesis.resume(); set('playing');
  }
  else replay();
}

export function replay() { if (state.item) start(state.item); }

export function setLoop(on) {
  state.loop = on;
  emit();
  if (on && state.item && (state.status === 'done' || state.status === 'idle')) start(state.item);
}

export function stop() {
  clearTimeout(loopTimer);
  endClip();
  utterId++;
  if (speechSupported) speechSynthesis.cancel();
  audioEl?.pause();
  state.item = null;
  state.engine = null;
  state.loop = false;
  set('idle');
}

/* ---------- karaoke and tap-to-hear ---------- */

let sp = null;   // the phone voice's current utterance: word events or an estimated clock
let clip = null; // a single word playing: { key, i, end }

function recordedTimes(item) {
  const v = naturalChoice(item.lang);
  return (v && timings.get(item.lang.code)?.voices?.[v.id]?.[item.id]) || null;
}

// The word being said right now: { key, i } (i = word index, -1 before the first), or null.
export function currentWord() {
  if (clip) return { key: clip.key, i: clip.i };
  const it = state.item;
  if (!it || (state.status !== 'playing' && state.status !== 'paused')) return null;
  if (state.engine === 'audio' && audioEl) {
    const d = audioEl.duration;
    const times = recordedTimes(it) || (Number.isFinite(d) && d > 0 ? estimateTimes(it.text, d * 0.94) : null);
    return times ? { key: it.key, i: wordAt(times, audioEl.currentTime) } : null;
  }
  if (state.engine === 'speech' && sp) {
    if (sp.got) return { key: it.key, i: sp.i };
    if (!sp.t0) return { key: it.key, i: -1 };
    const now = sp.pausedAt || performance.now();
    return { key: it.key, i: wordAt(sp.times, (now - sp.t0) / 1000) };
  }
  return null;
}

function endClip() {
  if (!clip) return;
  clip = null;
  audioEl?.pause();
  emit();
}

// A piece of a long phrase (js/pieces.js): words from..to-1. Cut from the phrase recording when
// there are word times, else the phone's voice says `text` (the piece's own words).
export const canPlayPart = (item) => !!(naturalUrl(item) && recordedTimes(item)) || speechSupported;
export function playPart(item, from, to, text) {
  stop();
  mediaMode();
  const url = naturalUrl(item);
  const times = url && recordedTimes(item);
  if (times && times[from] && times[to - 1]) {
    const s = times[from][0];
    const e = times[to - 1][1];
    audioEl ||= new Audio();
    const a = audioEl;
    const id = ++utterId;
    clip = { key: item.key, i: -1, end: e + 0.06 };
    a.onended = () => { if (id === utterId) endClip(); };
    a.onerror = null;
    const go = () => {
      if (id !== utterId) return;
      a.currentTime = Math.max(0, s - 0.04);
      a.playbackRate = AUDIO_RATE[speed().id] || 1;
      a.play().catch(() => endClip());
      const watch = () => { if (clip && id === utterId) { if (a.currentTime >= clip.end) endClip(); else requestAnimationFrame(watch); } };
      requestAnimationFrame(watch);
    };
    if (!a.src.endsWith(url.replace(/^\./, ''))) { a.src = url; a.preservesPitch = true; a.addEventListener('loadedmetadata', go, { once: true }); a.load(); } else go();
    emit();
    return;
  }
  if (!speechSupported || !text) return;
  speechSynthesis.cancel();
  const id = ++utterId;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = item.lang.bcp47;
  u.voice = chosenVoice(item.lang);
  u.rate = speed().rate * 0.9;
  clip = { key: item.key, i: -1, end: Infinity };
  u.onend = u.onerror = () => { if (id === utterId) endClip(); };
  speechSynthesis.speak(u);
  emit();
}

// Tap a word: play just that word. From the phrase recording when there are word times (the sound
// inside the phrase, as you'd hear it), else the phone's voice says the word on its own.
export function playWord(item, i) {
  const word = displayWords(item.text)[i];
  if (!word) return;
  stop();
  mediaMode();
  const url = naturalUrl(item);
  const times = url && recordedTimes(item);
  if (times && times[i]) {
    const [s, e] = times[i];
    audioEl ||= new Audio();
    const a = audioEl;
    const id = ++utterId;
    clip = { key: item.key, i, end: e + 0.06 };
    a.onended = () => { if (id === utterId) endClip(); };
    a.onerror = null;
    const go = () => {
      if (id !== utterId) return;
      a.currentTime = Math.max(0, s - 0.04);
      a.playbackRate = (AUDIO_RATE[speed().id] || 1) * (e - s < 0.25 ? 0.85 : 1); // very short words: a touch slower
      a.play().catch(() => endClip());
      const watch = () => { if (clip && id === utterId) { if (a.currentTime >= clip.end) endClip(); else requestAnimationFrame(watch); } };
      requestAnimationFrame(watch);
    };
    if (!a.src.endsWith(url.replace(/^\./, ''))) { a.src = url; a.preservesPitch = true; a.addEventListener('loadedmetadata', go, { once: true }); a.load(); } else go();
    emit();
    return;
  }
  if (!speechSupported) return;
  speechSynthesis.cancel();
  const id = ++utterId;
  const u = new SpeechSynthesisUtterance(word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''));
  u.lang = item.lang.bcp47;
  u.voice = chosenVoice(item.lang);
  u.rate = speed().rate * 0.9;
  clip = { key: item.key, i, end: Infinity };
  u.onend = u.onerror = () => { if (id === utterId) endClip(); };
  speechSynthesis.speak(u);
  emit();
}
