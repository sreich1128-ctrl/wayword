// Progress lives in this browser (localStorage), and that copy is the main one. Signing in (js/account.js)
// keeps a second copy on the server; `sync` below records what changed when, so the two can be merged.
// Keys are "<lang>:<concept id>"
// so the same concept can be learned separately in each language.
//
// Lock it in (see js/schedule.js and docs/lock-it-in.md). A phrase has one of two labels:
//   Learning  - started (passed once, or marked by hand) and in the review queue
//   Locked in - passed all its reviews; it leaves the queue for good
// `learned` holds every started phrase (Learning or Locked in), so progress rings count both.

import { CHOICES, EARNED, emptyStamps, mergeChanges, mergePrefs, progressStamp, favStamp, sameSettings, sendable, settingsToSend, toChanges } from './sync.js';
import { DAY, gapsFor, gapFor, afterPass, daysUntil, endOfToday, migrateOld, keepGap } from './schedule.js';

const KEY = 'wayword:v1';
const SYNC_KEY = 'wayword:sync';
const VERSION = 2;

const defaults = () => ({
  v: VERSION,
  fav: {},
  learned: {}, // key -> first started (Learning or Locked in)
  srs: {},     // key -> { box 1..4, due, last, met, via } while Learning; { keep: true, stage, due, last, met } once Locked in
  locked: {},  // key -> when it was Locked in
  prefs: { showEnglish: true, showPron: true, tier: 'core', lastLang: null, theme: 'auto', trips: {} },
});

const langOf = (key) => key.slice(0, key.indexOf(':'));

function gapsForLang(state, lang) {
  const trip = state.prefs.trips?.[lang];
  const d = trip ? daysUntil(trip) : null;
  return gapsFor(d != null && d >= 0 ? d : null);
}

function recompute(state, lang) {
  const gaps = gapsForLang(state, lang);
  for (const [k, r] of Object.entries(state.srs)) {
    if (langOf(k) === lang && !r.keep) r.due = r.last + gapFor(r.box, gaps);
  }
}

function read() {
  let state;
  try {
    const raw = localStorage.getItem(KEY);
    const s = raw ? JSON.parse(raw) : {};
    const d = defaults();
    state = { ...d, ...s, prefs: { ...d.prefs, ...(s.prefs || {}) }, srs: s.srs || {}, locked: s.locked || {}, learned: s.learned || {} };
    state.prefs.trips = { ...(state.prefs.trips || {}) };
  } catch {
    state = defaults();
  }
  // Migrate the earlier review model (boxes 0-4, gaps 1/3/7/16/35 days) and phrases learned before reviews.
  if (state.v !== VERSION) {
    for (const [k, at] of Object.entries(state.learned)) {
      const learnedAt = typeof at === 'number' ? at : Date.now();
      if (state.locked[k]) continue;
      const old = state.srs[k];
      state.srs[k] = old && typeof old.box === 'number' && old.last === undefined
        ? migrateOld(old, learnedAt)
        : old && old.last !== undefined ? old : { box: 1, due: learnedAt + DAY, last: learnedAt, met: learnedAt, via: 'migrated' };
    }
    state.v = VERSION;
  }
  // Locked in phrases from before keep checks existed: first check 30 days after locking.
  for (const [k, at] of Object.entries(state.locked)) {
    if (!state.srs[k]) state.srs[k] = { keep: true, stage: 0, due: (typeof at === 'number' ? at : Date.now()) + keepGap(0), last: at, met: state.learned[k] || at };
  }
  dropPastTrips(state);
  return state;
}

// Trip dates that have passed go back to the normal schedule.
function dropPastTrips(state) {
  for (const [lang, iso] of Object.entries(state.prefs.trips)) {
    if (daysUntil(iso) < 0) { delete state.prefs.trips[lang]; recompute(state, lang); }
  }
}

// What syncing needs to remember. user: whose account this copy belongs to (null = never signed in).
// dirty: changes the server hasn't got. since: the server's clock at the last sync. offset: how far off this clock is.
const blankSync = () => ({ user: null, since: 0, offset: 0, seenS: 0, stamps: emptyStamps(), dirty: {} });
function readSync() {
  try {
    const m = JSON.parse(localStorage.getItem(SYNC_KEY)) || {};
    return { ...blankSync(), ...m, stamps: { ...emptyStamps(), ...m.stamps }, dirty: { ...m.dirty } };
  } catch { return blankSync(); }
}

let state = read();
let sync = readSync();
const listeners = new Set();

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    localStorage.setItem(SYNC_KEY, JSON.stringify(sync));
  } catch { /* private mode: keep in memory */ }
  listeners.forEach((fn) => fn(state));
}
save();

// Another tab saved: use its copy, or this tab's next save would undo it.
globalThis.addEventListener?.('storage', (e) => {
  if (e.key === KEY) state = read();
  else if (e.key === SYNC_KEY) sync = readSync();
});

const clock = () => Date.now() + sync.offset;
const mark = (k) => { if (sync.user) sync.dirty[k] = 1; };
// Always later than the last change to the same thing, even if this phone's clock runs slow.
function touch(key) { sync.stamps.progress[key] = Math.max(clock(), progressStamp(state, sync.stamps, key) + 1); mark(`P#${key}`); }
function touchFav(key) { sync.stamps.fav[key] = Math.max(clock(), favStamp(state, sync.stamps, key) + 1); mark(`F#${key}`); }
function touchPref(k) {
  if (CHOICES.includes(k)) sync.stamps.settings = Math.max(clock(), sync.stamps.settings + 1);
  if (CHOICES.includes(k) || EARNED.includes(k)) mark('S');
}

export const store = {
  get: () => state,

  // Backup: everything (progress in every language, settings) as one piece of text. Progress lives
  // only in this browser, and removing the app from the Home Screen deletes it.
  exportData() { return JSON.stringify({ app: 'wayword', exported: new Date().toISOString(), ...state }); },
  // Replace what's here with a backup. Throws if the text isn't a Wayword backup.
  importData(text) {
    const s = JSON.parse(text);
    if (!s || s.app !== 'wayword' || typeof s.learned !== 'object' || typeof s.srs !== 'object') throw new Error('Not a Wayword backup');
    delete s.app; delete s.exported;
    const before = state;
    localStorage.setItem(KEY, JSON.stringify(s));
    state = read();
    // A restore replaces what's here, so it counts as changing everything, removals included.
    for (const k of new Set([...Object.keys(before.srs), ...Object.keys(state.srs)])) touch(k);
    for (const k of new Set([...Object.keys(before.fav), ...Object.keys(state.fav)])) touchFav(k);
    touchPref('trips');
    save();
    return Object.keys(state.learned).length;
  },
  prefs: () => state.prefs,
  setPref(k, v) { state.prefs[k] = v; touchPref(k); save(); },
  isFav: (key) => !!state.fav[key],
  toggleFav(key) { touchFav(key); state.fav[key] ? delete state.fav[key] : (state.fav[key] = Date.now()); save(); },

  // Started = Learning or Locked in.
  isLearned: (key) => !!state.learned[key],
  status: (key) => (state.locked[key] ? 'locked' : state.learned[key] ? 'learning' : null),

  // A first-try pass (or the manual button) starts a phrase: Learning, box 1.
  setLearned(key, on, via = 'manual') {
    touch(key);
    if (on) {
      const now = Date.now();
      if (!state.learned[key]) state.learned[key] = now;
      if (!state.locked[key] && !state.srs[key]) { // (a Locked in phrase keeps its keep-check entry)
        state.srs[key] = { box: 1, due: now + gapFor(1, gapsForLang(state, langOf(key))), last: now, met: now, via };
      }
    } else {
      delete state.learned[key];
      delete state.srs[key];
      delete state.locked[key];
    }
    save();
  },
  toggleLearned(key) { this.setLearned(key, !state.learned[key]); },

  // A review result. Passed: up a box, or Locked in after the last. Missed: back to box 1.
  // Locked in phrases still get keep checks (30, 60, 120, 180 days); a miss there means Learning again.
  review(key, passed) {
    const r = state.srs[key];
    if (!r) return null; // not started
    touch(key);
    const now = Date.now();
    const gaps = gapsForLang(state, langOf(key));
    if (r.keep) {
      if (passed) {
        r.stage += 1;
        r.last = now;
        r.due = now + keepGap(r.stage);
        save();
        return { locked: true, keep: true, due: r.due };
      }
      delete state.locked[key];
      state.srs[key] = { box: 1, due: now + gapFor(1, gaps), last: now, met: r.met || now, via: 'relearn' };
      save();
      return { locked: false, box: 1, due: state.srs[key].due, relearn: true };
    }
    if (passed) {
      const next = afterPass(r.box, gaps);
      if (next.locked) {
        state.srs[key] = { keep: true, stage: 0, due: now + keepGap(0), last: now, met: r.met };
        state.locked[key] = now;
        save();
        return { locked: true };
      }
      r.box = next.box;
    } else {
      r.box = 1;
    }
    r.last = now;
    r.due = now + gapFor(r.box, gaps);
    save();
    return { locked: false, box: r.box, due: r.due };
  },
  // What passing this review would do, for the hint under a flipped card.
  previewPass(key) {
    const r = state.srs[key];
    if (!r) return null;
    if (r.keep) return { locked: true, keep: true, inMs: keepGap(r.stage + 1) };
    const gaps = gapsForLang(state, langOf(key));
    const next = afterPass(r.box, gaps);
    return next.locked ? { locked: true } : { locked: false, inMs: gapFor(next.box, gaps) };
  },
  isDue: (key, now = Date.now()) => !!(state.srs[key] && state.srs[key].due <= endOfToday(now)),
  // Due before the end of today (local), most overdue first.
  dueToday(lang, { cap = Infinity, now = Date.now() } = {}) {
    const end = endOfToday(now);
    return Object.entries(state.srs)
      .filter(([k, r]) => langOf(k) === lang && r.due <= end)
      .sort((a, b) => a[1].due - b[1].due)
      .slice(0, cap)
      .map(([k]) => k);
  },
  dueTodayByLang(now = Date.now()) {
    const end = endOfToday(now);
    const out = {};
    for (const [k, r] of Object.entries(state.srs)) if (r.due <= end) out[langOf(k)] = (out[langOf(k)] || 0) + 1;
    return out;
  },
  nextDue(lang) {
    const dues = Object.entries(state.srs).filter(([k]) => langOf(k) === lang).map(([, r]) => r.due);
    return dues.length ? Math.min(...dues) : null;
  },
  counts(lang) {
    const learning = Object.keys(state.srs).filter((k) => langOf(k) === lang && !state.locked[k]).length;
    const locked = Object.keys(state.locked).filter((k) => langOf(k) === lang).length;
    return { learning, locked, started: learning + locked };
  },

  // Trip date per language ('YYYY-MM-DD' or null). Re-plans every queued phrase in that language.
  trip: (lang) => state.prefs.trips?.[lang] || null,
  gaps: (lang) => gapsForLang(state, lang),
  setTrip(lang, iso) {
    if (iso) state.prefs.trips[lang] = iso; else delete state.prefs.trips[lang];
    recompute(state, lang);
    touchPref('trips');
    save();
  },

  countFor(map, lang) { return Object.keys(state[map]).filter((k) => k.startsWith(lang + ':')).length; },
  reset(lang) {
    for (const k of Object.keys(state.srs)) if (langOf(k) === lang) touch(k);
    for (const k of Object.keys(state.fav)) if (langOf(k) === lang) touchFav(k);
    for (const map of ['fav', 'learned', 'srs', 'locked']) {
      for (const k of Object.keys(state[map])) if (k.startsWith(lang + ':')) delete state[map][k];
    }
    save();
  },

  // ---- Syncing (used by js/account.js only) ----
  sync: {
    user: () => sync.user,
    since: () => sync.since,
    pending: () => Object.keys(sync.dirty).length,
    hasProgress: () => !!(Object.keys(state.learned).length || Object.keys(state.fav).length || Object.keys(state.prefs.history || {}).length),

    // Tie this copy to an account. keep: add what's on this phone to it. Otherwise the phone starts
    // clean, ready for the account's copy. The same person signing back in just carries on.
    link(user, { keep = true } = {}) {
      if (sync.user === user && keep) return;
      const { offset, stamps } = sync;
      sync = { ...blankSync(), user, offset };
      if (keep) {
        // Things removed here before signing in must not remove them from the account.
        sync.stamps.settings = stamps.settings;
        for (const { k, c, d } of toChanges(state, stamps)) {
          if (d === null) continue;
          sync.stamps[k[0] === 'P' ? 'progress' : 'fav'][k.slice(2)] = c;
          sync.dirty[k] = 1;
        }
      } else {
        const prefs = { ...state.prefs, trips: {} };
        for (const k of [...EARNED, 'focus']) delete prefs[k];
        state = { ...defaults(), prefs };
      }
      sync.dirty.S = 1;
      save();
    },
    unlink() { sync = { ...blankSync(), stamps: sync.stamps, offset: sync.offset }; save(); },

    // Phrases and stars the server hasn't got yet, a batch at a time.
    outgoing(max) {
      const mine = toChanges(state, sync.stamps).filter((x) => sync.dirty[x.k]);
      const good = mine.filter(sendable);
      // Damaged entries stay on this phone: one of them would make the server refuse the whole batch.
      for (const x of mine) if (!sendable(x)) delete sync.dirty[x.k];
      return good.slice(0, max);
    },
    settings() {
      if (!sync.dirty.S) return null;
      return { k: 'S', c: Math.max(clock(), sync.seenS + 1), d: settingsToSend(state.prefs, sync.stamps.settings) };
    },

    synced(since) { sync.since = since; save(); },

    // The server's answer to `sent`. Anything changed again since it was sent stays waiting.
    // Returns true if something on this phone changed.
    receive(sent, { changes, now }) {
      const st = sync.stamps;
      const back = new Map(changes.map((x) => [x.k, x.c]));
      for (const { k, c, d } of sent) {
        const key = k.slice(2);
        // Refused although ours is newer (the server's clock hadn't moved on yet): keep it for another try.
        if (k !== 'S' && back.get(k) < c && back.get(k) >= Math.min(c, now)) continue;
        if (k === 'S') {
          if (sameSettings(d, settingsToSend(state.prefs, st.settings))) delete sync.dirty.S;
          sync.seenS = Math.min(c, now);
        } else if ((k[0] === 'P' ? progressStamp(state, st, key) : favStamp(state, st, key)) === c) {
          delete sync.dirty[k];
          st[k[0] === 'P' ? 'progress' : 'fav'][key] = Math.min(c, now); // the server pulls a fast clock back too
        }
      }
      sync.offset = now - Date.now();
      if (Math.abs(sync.offset) < 5000) sync.offset = 0; // that's travel time, not a wrong clock
      st.settings = Math.min(st.settings, now);

      const before = JSON.stringify([state.srs, state.fav, state.prefs]);
      const m = mergeChanges(state, st, changes.filter((x) => x.k !== 'S'), now);
      const langs = new Set();
      for (const { k } of changes) {
        const map = k[0] === 'P' ? 'progress' : 'fav', key = k.slice(2);
        if (k === 'S' || m.stamps[map][key] === st[map][key]) continue;
        delete sync.dirty[k]; // theirs was newer
        if (k[0] === 'P') langs.add(langOf(key));
      }
      state = m.state;
      sync.stamps = m.stamps;

      const s = changes.find((x) => x.k === 'S');
      if (s?.d) {
        const trips = { ...state.prefs.trips };
        const at = s.d.at || 0;
        state.prefs = mergePrefs(state.prefs, sync.stamps.settings, s.d, at, now);
        if (at >= Math.min(sync.stamps.settings, now)) sync.stamps.settings = at;
        sync.seenS = Math.max(sync.seenS, s.c);
        for (const lang of new Set([...Object.keys(trips), ...Object.keys(state.prefs.trips)])) if (trips[lang] !== state.prefs.trips[lang]) langs.add(lang);
        dropPastTrips(state);
        if (sameSettings(s.d, settingsToSend(state.prefs, sync.stamps.settings))) delete sync.dirty.S; else sync.dirty.S = 1;
      }
      for (const lang of langs) recompute(state, lang); // due dates follow this phone's trip dates
      save();
      return JSON.stringify([state.srs, state.fav, state.prefs]) !== before;
    },
  },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};
