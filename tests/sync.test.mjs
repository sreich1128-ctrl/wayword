// Synced progress: two devices' copies become one without losing work.  Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY } from '../js/schedule.js';
import { emptyStamps, mergeChanges, mergePrefs, sharedPrefs, toChanges } from '../js/sync.js';

const NOW = Date.UTC(2026, 11, 23, 12);
const ago = (d) => NOW - d * DAY;
const blank = () => ({ v: 2, fav: {}, learned: {}, srs: {}, locked: {}, prefs: { trips: {} } });
const learning = (key, box, last) => ({ ...blank(), learned: { [key]: ago(20) }, srs: { [key]: { box, due: last + DAY, last, met: ago(20), via: 'session' } } });
const rowsOf = (s, st = emptyStamps()) => toChanges(s, st);

test('a new phone gets everything back exactly', () => {
  const old = learning('es:hello', 3, ago(2));
  old.learned['fr:bye'] = ago(90); old.locked['fr:bye'] = ago(40);
  old.srs['fr:bye'] = { keep: true, stage: 1, due: ago(-20), last: ago(10), met: ago(90) };
  old.fav['it:reply~yes'] = ago(5);
  const { state } = mergeChanges(blank(), emptyStamps(), rowsOf(old), NOW);
  assert.deepEqual(state, old);
});

test('the newest review wins, in either order', () => {
  const phone = learning('es:hello', 3, ago(1));
  const laptop = learning('es:hello', 1, ago(6));
  assert.equal(mergeChanges(laptop, emptyStamps(), rowsOf(phone), NOW).state.srs['es:hello'].box, 3);
  assert.equal(mergeChanges(phone, emptyStamps(), rowsOf(laptop), NOW).state.srs['es:hello'].box, 3);
});

test('starring on one device keeps the review from the other', () => {
  const phone = learning('es:hello', 3, ago(1));
  const laptop = { ...blank(), fav: { 'es:hello': NOW } };
  const { state } = mergeChanges(phone, emptyStamps(), rowsOf(laptop), NOW);
  assert.equal(state.srs['es:hello'].box, 3);
  assert.equal(state.fav['es:hello'], NOW);
});

test('un-learning travels to the other device, and an old copy cannot bring it back', () => {
  const stamps = { ...emptyStamps(), progress: { 'es:hello': ago(1) } };
  const phone = learning('es:hello', 2, ago(4));
  const gone = mergeChanges(phone, emptyStamps(), rowsOf(blank(), stamps), NOW);
  assert.equal(gone.state.srs['es:hello'], undefined);
  assert.equal(gone.state.learned['es:hello'], undefined);
  assert.equal(mergeChanges(gone.state, gone.stamps, rowsOf(phone), NOW).state.srs['es:hello'], undefined);
});

test('a fast clock does not block later changes; merging twice changes nothing; inputs untouched', () => {
  const fast = learning('es:hello', 1, ago(3));
  const st = { ...emptyStamps(), progress: { 'es:hello': NOW + 365 * DAY } };
  const before = structuredClone(fast);
  const rows = rowsOf(learning('es:hello', 4, NOW + 1000));
  const once = mergeChanges(fast, st, rows, NOW);
  assert.equal(once.state.srs['es:hello'].box, 4);
  assert.deepEqual(mergeChanges(once.state, once.stamps, rows, NOW + 2000), once);
  assert.deepEqual(fast, before);
});

test('earned things add up; choices follow the latest device; microphone settings stay put', () => {
  const sc = (o) => ({ sessions: 0, totalRight: 0, bestCombo: 0, bestRight: 0, fastestPerfect: null, days: {}, race: null, ...o });
  const phone = { trips: { es: '2027-02-01' }, micMode: 'hold', unlocked: { es: { course: 5 } }, badges: { es: { 'cafe:1': 9 } }, scores: { es: sc({ sessions: 8, fastestPerfect: 900, days: { a: true } }) }, history: { es: [{ at: 1 }, { at: 3 }] } };
  const laptop = { trips: {}, theme: 'dark', micMode: 'tap', unlocked: { fr: { course: 7 } }, badges: { es: { 'cafe:1': 4, 'hotel:1': 6 } }, scores: { es: sc({ sessions: 5, fastestPerfect: 700, days: { b: true } }) }, history: { es: [{ at: 2 }, { at: 3 }] } };
  const m = mergePrefs(phone, ago(2), sharedPrefs(laptop), ago(1), NOW);
  assert.equal(m.theme, 'dark');
  assert.deepEqual(m.trips, {});
  assert.equal(m.micMode, 'hold');
  assert.deepEqual(m.unlocked, { es: { course: 5 }, fr: { course: 7 } });
  assert.deepEqual(m.badges.es, { 'cafe:1': 4, 'hotel:1': 6 });
  assert.equal(m.scores.es.sessions, 8);
  assert.equal(m.scores.es.fastestPerfect, 700);
  assert.deepEqual(m.scores.es.days, { a: true, b: true });
  assert.deepEqual(m.history.es.map((e) => e.at), [1, 2, 3]);
  assert.deepEqual(mergePrefs(phone, ago(1), sharedPrefs(laptop), ago(2), NOW).trips, { es: '2027-02-01' });
});
