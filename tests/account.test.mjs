// Accounts end to end: the real store, account and server code, two pretend phones, no AWS.  Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AccountError, makeAccount } from '../js/account.js';
import { validChange } from '../server/core.mjs';
import { sendable } from '../js/sync.js';
import { standIn } from '../scripts/dev-accounts.mjs';

const CONFIG = { signIn: '/cognito', sync: '/sync', clientId: 'local' };
const PW = 'correct horse battery';
const json = (r) => ({ ok: r.status < 300, status: r.status, json: async () => r.body });
let n = 0;

// js/store.js reads localStorage when it's used, so point it at this phone's copy around every call.
async function phone(server) {
  const mem = {};
  const storage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
  globalThis.localStorage = storage;
  const { store } = await import(`../js/store.js?phone=${++n}`);
  const wrap = (o) => new Proxy(o, { get: (t, k) => {
    const v = t[k];
    if (v && typeof v === 'object' && k === 'sync') return wrap(v);
    return typeof v === 'function' ? (...a) => { globalThis.localStorage = storage; return v.apply(t, a); } : v;
  } });
  const net = { down: false, calls: 0, during: null };
  const fetch = async (url, { method, headers, body }) => {
    net.calls++;
    await new Promise((ok) => setTimeout(ok, 2)); // a network takes time; without this, whole syncs share a millisecond
    if (net.down) throw new TypeError('offline');
    const r = url === '/cognito' ? await server.cognito(headers['x-amz-target'], body) : await server.sync(method, headers.authorization, body);
    if (url === '/sync') { const f = net.during; net.during = null; f?.(); }
    return json(r);
  };
  const s = wrap(store);
  const account = makeAccount({ config: CONFIG, store: s, storage, fetch, setTimer: () => 1, clearTimer: () => {} });
  return { store: s, account, net, mem };
}
async function newAccount(p, email = 'ann@example.com') {
  assert.equal(await p.account.signUp(email, PW), 'code');
  await p.account.confirm(email, '123456');
  return p.account.signIn(email, PW);
}
const rows = (server) => [...server.data.values()][0];

test('progress made before signing up reaches a second phone, and changes flow both ways', async () => {
  const server = standIn(), a = await phone(server), b = await phone(server);
  a.store.setLearned('es:hello', true); a.store.review('es:hello', true); a.store.toggleFav('es:bye');
  a.store.setPref('badges', { es: { 'cafe:1': 5 } });
  assert.equal(await newAccount(a), 'done');
  assert.equal(await b.account.signIn('ANN@example.com ', PW), 'done');
  assert.equal(b.store.get().srs['es:hello'].box, 2);
  assert.ok(b.store.isFav('es:bye') && b.store.prefs().badges.es['cafe:1']);

  b.store.review('es:hello', true); b.store.toggleFav('es:bye'); b.store.setPref('theme', 'dark');
  await b.account.sync(); await a.account.sync();
  assert.equal(a.store.get().srs['es:hello'].box, 3);
  assert.equal(a.store.isFav('es:bye'), false);
  assert.equal(a.store.prefs().theme, 'dark');
  assert.deepEqual([a.store.sync.pending(), b.store.sync.pending()], [0, 0]);
});

test('un-learning reaches the other phone and does not come back', async () => {
  const server = standIn(), a = await phone(server), b = await phone(server);
  a.store.setLearned('es:hello', true);
  await newAccount(a); await b.account.signIn('ann@example.com', PW);
  b.store.setLearned('es:hello', false);
  await b.account.sync(); await a.account.sync(); await b.account.sync();
  assert.equal(a.store.isLearned('es:hello') || b.store.isLearned('es:hello'), false);
});

test('offline changes wait, then arrive; a refused or failed sync loses nothing', async () => {
  const server = standIn(), a = await phone(server);
  await newAccount(a);
  a.net.down = true;
  a.store.setLearned('es:hello', true);
  await a.account.sync();
  assert.ok(a.account.status().error && a.account.status().signedIn);
  assert.equal(a.store.sync.pending(), 1);
  a.net.down = false;
  await a.account.sync();
  assert.equal(a.account.status().error, null);
  assert.ok(rows(server).get('P#es:hello'));
});

test('a review made while a sync is on its way is not lost', async () => {
  const server = standIn(), a = await phone(server);
  a.store.setLearned('es:hello', true);
  await newAccount(a);
  a.store.review('es:hello', true);
  a.net.during = () => a.store.review('es:hello', true);
  await a.account.sync(); await a.account.sync();
  assert.equal(rows(server).get('P#es:hello').d.box, 3);
  assert.equal(a.store.sync.pending(), 0);
});

test('two changes in the same millisecond: the second waits instead of being dropped', async () => {
  let frozen = 0;
  const server = standIn({ now: () => frozen || Date.now() }), a = await phone(server);
  a.store.setLearned('es:hello', true);
  await newAccount(a);
  frozen = rows(server).get('P#es:hello').c; // the server's clock hasn't moved since the last save
  a.store.review('es:hello', true);
  await a.account.sync();
  assert.equal(rows(server).get('P#es:hello').d.box, 1);
  assert.equal(a.store.get().srs['es:hello'].box, 2);
  assert.ok(a.store.sync.pending() > 0 && a.net.calls < 12);
  frozen = 0;
  await a.account.sync();
  assert.equal(rows(server).get('P#es:hello').d.box, 2);
  assert.equal(a.store.sync.pending(), 0);
});

test('more than one batch, then nothing left to send', async () => {
  const server = standIn(), a = await phone(server), b = await phone(server);
  for (let i = 0; i < 450; i++) a.store.setLearned(`es:p${i}`, true);
  await newAccount(a);
  await b.account.signIn('ann@example.com', PW);
  assert.equal(Object.keys(b.store.get().learned).length, 450);
  assert.equal(a.store.sync.pending(), 0);
});

test('both hold progress: it asks first, and each answer does what it says', async () => {
  for (const keep of [true, false, 'cancel']) {
    const server = standIn(), a = await phone(server), b = await phone(server);
    a.store.setLearned('es:hello', true);
    await newAccount(a);
    b.store.setLearned('fr:bye', true); b.store.setLearned('es:hello', true); b.store.setLearned('es:hello', false); // removed here before signing in
    assert.equal(await b.account.signIn('ann@example.com', PW), 'choose');
    assert.equal(b.account.choice().theirs, 1);
    assert.equal(b.account.status().signedIn, false);
    if (keep === 'cancel') {
      b.account.cancel();
      assert.deepEqual(Object.keys(b.store.get().learned), ['fr:bye']);
      assert.equal(rows(server).has('P#fr:bye'), false);
      continue;
    }
    await b.account.choose(keep); await a.account.sync();
    assert.ok(b.store.isLearned('es:hello') && a.store.isLearned('es:hello'));
    assert.equal(b.store.isLearned('fr:bye'), keep);
    assert.equal(a.store.isLearned('fr:bye'), keep);
  }
});

test('signing out keeps progress here, and signing back in carries on without asking', async () => {
  const server = standIn(), a = await phone(server);
  a.store.setLearned('es:hello', true);
  await newAccount(a);
  await a.account.signOut();
  await new Promise((ok) => setTimeout(ok, 20)); // the old sign-in is cancelled in the background
  assert.equal(server.refresh.size, 0);
  assert.equal(a.mem['wayword:account'], undefined);
  a.store.review('es:hello', true);
  assert.equal(await a.account.signIn('ann@example.com', PW), 'done');
  assert.equal(rows(server).get('P#es:hello').d.box, 2);
});

test('someone else signing in on the same phone is asked, and can leave the first person’s progress out', async () => {
  const server = standIn(), a = await phone(server);
  a.store.setLearned('es:hello', true);
  await newAccount(a); await a.account.signOut();
  assert.equal(await newAccount(a, 'bob@example.com'), 'choose');
  await a.account.choose(false);
  assert.equal(a.store.isLearned('es:hello'), false);
  const bob = server.data.get(server.people.get('bob@example.com').sub);
  assert.equal(bob.has('P#es:hello'), false);
});

test('deleting removes the stored copy and the account, and leaves the phone alone', async () => {
  const server = standIn(), a = await phone(server);
  a.store.setLearned('es:hello', true);
  await newAccount(a);
  await a.account.remove();
  assert.equal(rows(server).size, 0);
  assert.equal(server.people.size, 0);
  assert.ok(a.store.isLearned('es:hello'));
  assert.equal(a.account.email(), null);
  await assert.rejects(a.account.signIn('ann@example.com', PW), AccountError);
});

test('a sign-in ended elsewhere signs this phone out, with progress and unsent changes kept', async () => {
  const server = standIn(), a = await phone(server);
  await newAccount(a);
  server.refresh.clear();
  const saved = JSON.parse(a.mem['wayword:account']); saved.expires = 0; a.mem['wayword:account'] = JSON.stringify(saved);
  a.account.reload();
  a.store.setLearned('es:hello', true);
  await a.account.sync();
  assert.deepEqual([a.account.status().signedIn, a.account.status().ended], [false, true]);
  assert.ok(a.store.isLearned('es:hello') && a.store.sync.pending());
});

test('a phone with a wrong clock still gets the other phone’s changes, and its own count', async (t) => {
  const server = standIn(), a = await phone(server), b = await phone(server);
  const real = Date.now;
  const at = async (skew, fn) => { Date.now = () => real() + skew; try { return await fn(); } finally { Date.now = real; } };
  t.after(() => { Date.now = real; });
  const srv = server.sync; // the server keeps the right time
  server.sync = (...x) => { const d = Date.now; Date.now = real; const r = srv(...x); Date.now = d; return r; };
  const YEAR = 365 * 86400_000;
  await at(YEAR, async () => { a.store.setLearned('es:hello', true); await a.account.signUp('ann@example.com', PW); });
  await a.account.confirm('ann@example.com', '123456');
  await a.account.signIn('ann@example.com', PW);
  await b.account.signIn('ann@example.com', PW);
  b.store.review('es:hello', true);
  await b.account.sync(); await a.account.sync();
  assert.equal(a.store.get().srs['es:hello'].box, 2);
  await at(-YEAR, async () => { b.store.review('es:hello', true); });
  await b.account.sync(); await a.account.sync();
  assert.equal(a.store.get().srs['es:hello'].box, 3);
});

test('settings settle: once both phones agree, a sync is one request each', async () => {
  const server = standIn(), a = await phone(server), b = await phone(server);
  a.store.setPref('theme', 'dark'); b.store.setPref('theme', 'light');
  b.store.setPref('history', { es: [{ at: 2 }] }); a.store.setPref('history', { es: [{ at: 1 }] });
  await newAccount(a);
  assert.equal(await b.account.signIn('ann@example.com', PW), 'choose');
  await b.account.choose(true);
  for (let i = 0; i < 2; i++) { await a.account.sync(); await b.account.sync(); }
  assert.deepEqual(a.store.prefs().history, b.store.prefs().history);
  assert.equal(a.store.prefs().theme, b.store.prefs().theme);
  const before = [a.net.calls, b.net.calls];
  await a.account.sync(); await b.account.sync();
  assert.deepEqual([a.net.calls - before[0], b.net.calls - before[1]], [1, 1]);
});

test('restoring a backup while signed in replaces the account’s copy too', async () => {
  const server = standIn(), a = await phone(server), b = await phone(server);
  a.store.setLearned('es:hello', true);
  const backup = a.store.exportData();
  assert.equal(backup.includes('stamps'), false);
  await newAccount(a); await b.account.signIn('ann@example.com', PW);
  a.store.setLearned('fr:bye', true); await a.account.sync(); await b.account.sync();
  assert.ok(b.store.isLearned('fr:bye'));
  a.store.importData(backup);
  await a.account.sync(); await b.account.sync();
  assert.deepEqual(Object.keys(b.store.get().learned), ['es:hello']);
});

test('the phone’s own check agrees with the server’s, so a damaged entry can’t block the rest', async () => {
  const ok = { box: 1, due: 1, last: 1, met: 1, learned: 1 };
  for (const x of [{ k: 'P#es:x', c: 1, d: ok }, { k: 'P#es:x', c: 1, d: { ...ok, box: 7 } }, { k: 'P#es:x', c: 1, d: { ...ok, due: NaN } }, { k: 'P#es:x', c: NaN, d: null },
    { k: 'F#es:x', c: 1, d: true }, { k: 'F#es:x', c: 1, d: null }, { k: 'P#bad key', c: 1, d: null }, { k: 'P#es:x', c: 1, d: { stage: 1, locked: 1, due: 1, last: 1, met: 1, learned: 1 } }]) {
    assert.equal(sendable(x), validChange(x), JSON.stringify(x));
  }
  const server = standIn(), a = await phone(server);
  a.store.setLearned('es:hello', true); a.store.setLearned('es:broken', true);
  a.store.get().srs['es:broken'].box = 9;
  await newAccount(a);
  assert.equal(a.account.status().error, null);
  assert.ok(rows(server).has('P#es:hello') && !rows(server).has('P#es:broken'));
});

test('while syncing is switched off, the app says so and keeps the change for later', async () => {
  const server = standIn(), a = await phone(server);
  await newAccount(a);
  const real = server.sync;
  server.sync = async () => ({ status: 429, body: {} });
  a.store.toggleFav('es:wait');
  await a.account.sync();
  const s = a.account.status();
  assert.match(s.error, /paused/);
  assert.deepEqual([s.signedIn, s.pending], [true, 1]);
  server.sync = real;
  await a.account.sync();
  assert.deepEqual([a.account.status().error, a.account.status().pending], [null, 0]);
});
