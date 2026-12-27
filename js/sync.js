// Synced progress: how two devices' copies become one, as pure functions (no storage, no
// network), so it can be tested in Node. js/store.js uses these; js/account.js does the sending.
//
// Phrases: the newest change wins, phrase by phrase, and the star has its own clock.
// Progress you earned (levels, badges, scores, history) is only ever added together.
// Choices (trip, theme, speed…) come from whichever device changed one last.
// `stamps` is { progress: { key: ms }, fav: { key: ms }, settings: ms }: when each last changed here.

export const emptyStamps = () => ({ progress: {}, fav: {}, settings: 0 });

// Progress saved before stamps existed is dated by its last review.
export function progressStamp(state, stamps, key) {
  return stamps.progress[key] ?? Math.max(state.srs[key]?.last || 0, state.locked[key] || 0, state.learned[key] || 0);
}
export const favStamp = (state, stamps, key) => stamps.fav[key] ?? (state.fav[key] || 0);

// Phrases as the server stores them (server/core.mjs): { k: what, c: when it changed, d: value or null }.
export function toChanges(state, stamps) {
  const out = [];
  for (const key of new Set([...Object.keys(state.srs), ...Object.keys(stamps.progress)])) {
    const r = state.srs[key];
    let d = null;
    if (r) {
      const learned = state.learned[key] || r.met || r.last;
      d = { due: r.due, last: r.last, met: r.met || learned, learned };
      if (r.via) d.via = r.via;
      if (r.keep) { d.stage = r.stage; d.locked = state.locked[key] || r.last; } else d.box = r.box;
    }
    out.push({ k: `P#${key}`, c: progressStamp(state, stamps, key), d });
  }
  for (const key of new Set([...Object.keys(state.fav), ...Object.keys(stamps.fav)])) {
    out.push({ k: `F#${key}`, c: favStamp(state, stamps, key), d: state.fav[key] ?? null });
  }
  return out;
}

// Take in changes from the server. Returns new { state, stamps }; the originals are untouched.
export function mergeChanges(state, stamps, changes, now = Date.now()) {
  const s = { ...state, fav: { ...state.fav }, learned: { ...state.learned }, srs: { ...state.srs }, locked: { ...state.locked } };
  const st = { ...stamps, progress: { ...stamps.progress }, fav: { ...stamps.fav } };
  for (const { k, c, d } of changes) {
    const key = k.slice(2);
    // min(…, now): a fast clock here can't make this device's copy win for ever.
    if (k.startsWith('P#') && c > Math.min(progressStamp(s, st, key), now)) {
      delete s.srs[key]; delete s.learned[key]; delete s.locked[key];
      if (d) {
        const { learned, locked, stage, box, ...r } = d;
        s.learned[key] = learned;
        if (stage !== undefined) { s.srs[key] = { keep: true, stage, ...r }; s.locked[key] = locked; } else s.srs[key] = { box, ...r };
      }
      st.progress[key] = c;
    } else if (k.startsWith('F#') && c > Math.min(favStamp(s, st, key), now)) {
      if (d) s.fav[key] = d; else delete s.fav[key];
      st.fav[key] = c;
    }
  }
  return { state: s, stamps: st };
}

// ---- Settings ----
// Everything not listed stays on its own device (microphone, voices, sound, last backup…).
export const CHOICES = ['showEnglish', 'showPron', 'tier', 'theme', 'trips', 'focus', 'noType', 'sceneSpeak', 'speed', 'reminder'];
export const EARNED = ['unlocked', 'levelSeen', 'badges', 'scores', 'history'];

const langs = (a, b, fn) => Object.fromEntries([...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].map((c) => [c, fn(a?.[c], b?.[c])]));
const earliest = (a, b) => langs(a, b, (x, y) => Math.min(x ?? Infinity, y ?? Infinity));
const most = (a, b) => Math.max(a || 0, b || 0);
const fastest = (a, b) => { const v = Math.min(a || Infinity, b || Infinity); return Number.isFinite(v) ? v : null; };

// Totals take the larger device, not the sum: adding would double-count on every sync.
function mergeScores(a = {}, b = {}) {
  const race = a.race || b.race ? {
    plays: most(a.race?.plays, b.race?.plays), best: most(a.race?.best, b.race?.best), fastest: fastest(a.race?.fastest, b.race?.fastest),
  } : null;
  return {
    sessions: most(a.sessions, b.sessions), totalRight: most(a.totalRight, b.totalRight),
    bestCombo: most(a.bestCombo, b.bestCombo), bestRight: most(a.bestRight, b.bestRight),
    fastestPerfect: fastest(a.fastestPerfect, b.fastestPerfect), days: { ...a.days, ...b.days }, race,
  };
}
const mergeHistory = (a = [], b = []) => [...new Map([...a, ...b].map((e) => [e.at, e])).values()].sort((x, y) => x.at - y.at).slice(-120);

export const sharedPrefs = (prefs) => Object.fromEntries([...CHOICES, ...EARNED].filter((k) => prefs[k] !== undefined).map((k) => [k, prefs[k]]));

export function mergePrefs(prefs, mine, remote, theirs, now = Date.now()) {
  const out = { ...prefs };
  // On a tie the server's copy wins, so two phones can't keep swapping theirs for ever.
  if (theirs >= Math.min(mine || 0, now)) for (const k of CHOICES) { if (remote[k] !== undefined) out[k] = remote[k]; else delete out[k]; }
  const has = (k) => prefs[k] || remote[k];
  if (has('unlocked')) out.unlocked = langs(prefs.unlocked, remote.unlocked, earliest);
  if (has('badges')) out.badges = langs(prefs.badges, remote.badges, earliest);
  if (has('levelSeen')) out.levelSeen = langs(prefs.levelSeen, remote.levelSeen, most);
  if (has('scores')) out.scores = langs(prefs.scores, remote.scores, mergeScores);
  if (has('history')) out.history = langs(prefs.history, remote.history, mergeHistory);
  out.trips = { ...(out.trips || {}) }; // the store expects this to exist
  return out;
}

// ---- What goes over the network ----

// The same checks the server makes (server/core.mjs), so one damaged entry can't hold up the rest.
const num = (x) => Number.isFinite(x) && x >= 0;
export function sendable({ k, c, d }) {
  if (!/^[PF]#[A-Za-z-]{2,20}:[^\s]{1,100}$/.test(k) || !num(c)) return false;
  if (d === null) return true;
  if (k[0] === 'F') return num(d);
  return [d.due, d.last, d.met, d.learned].every(num) && (d.via === undefined || (typeof d.via === 'string' && d.via.length <= 40))
    && (d.stage === undefined ? [1, 2, 3, 4].includes(d.box) : Number.isInteger(d.stage) && d.stage >= 0 && num(d.locked));
}

// Settings travel as one item. `at` is when a choice last changed, separate from when the item was sent.
// History is shortened if needed: the server takes 100,000 characters.
export function settingsToSend(prefs, at, max = 90_000) {
  const d = { ...sharedPrefs(prefs), at };
  for (let keep = 60; JSON.stringify(d).length > max && keep >= 1; keep = Math.floor(keep / 2)) d.history = langs(prefs.history, {}, (h) => h.slice(-keep));
  return JSON.parse(JSON.stringify(d));
}
const sorted = (x) => (Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sorted(x[k])])) : x);
export const sameSettings = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
