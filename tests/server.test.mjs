// The sync server's rules, with a pretend database.  Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { MAX_CHANGES, handle, validChange } from '../server/core.mjs';
import { makeVerifier } from '../server/token.mjs';
import { emptyStamps, mergeChanges, sharedPrefs, toChanges } from '../js/sync.js';

const NOW = Date.UTC(2026, 11, 23, 12), H = 3600_000;
function fakeDb() {
  const data = new Map(); // user -> Map(k -> item)
  const of = (u) => data.get(u) || data.set(u, new Map()).get(u);
  return {
    data,
    all: async (u) => [...of(u).values()].map((i) => structuredClone(i)),
    putIfNewer: async (u, i) => { const o = of(u).get(i.k); if (o && !(o.c < i.c)) return false; of(u).set(i.k, structuredClone(i)); return true; },
    remove: async (u, ks) => ks.forEach((k) => of(u).delete(k)),
  };
}
const post = (db, user, changes, { since = 0, now = NOW } = {}) => handle({ method: 'POST', body: JSON.stringify({ since, changes }), user, db, now });
const learning = (box, last) => ({ box, due: last + 24 * H, last, met: last, learned: last });

test('two phones end up with the same progress, through the server', async () => {
  const db = fakeDb();
  const phone = { fav: { 'es:hello': NOW - 9 * H }, learned: { 'es:hello': 5 }, srs: { 'es:hello': { box: 2, due: NOW, last: NOW - 5 * H, met: 5 } }, locked: {}, prefs: {} };
  const laptop = { fav: {}, learned: { 'es:hello': 5, 'fr:bye': 7 }, locked: { 'fr:bye': 8 }, prefs: {},
    srs: { 'es:hello': { box: 1, due: NOW, last: NOW - 8 * H, met: 5 }, 'fr:bye': { keep: true, stage: 1, due: NOW, last: 9, met: 7 } } };
  await post(db, 'ann', toChanges(phone, emptyStamps()));
  const b = (await post(db, 'ann', toChanges(laptop, emptyStamps()), { now: NOW + 1 })).body;
  const a = (await post(db, 'ann', [], { since: NOW, now: NOW + 2 })).body;
  const onLaptop = mergeChanges(laptop, emptyStamps(), b.changes, NOW + 1).state;
  const onPhone = mergeChanges(phone, emptyStamps(), a.changes, NOW + 2).state;
  assert.deepEqual(onPhone, onLaptop);
  assert.equal(onPhone.srs['es:hello'].box, 2);
  assert.ok(onPhone.locked['fr:bye'] && onLaptop.fav['es:hello']);
});

test('older changes lose, and the phone that lost is told the right answer', async () => {
  const db = fakeDb();
  await post(db, 'ann', [{ k: 'P#es:hello', c: NOW - H, d: learning(3, NOW - H) }], { now: NOW - H });
  const r = await post(db, 'ann', [{ k: 'P#es:hello', c: NOW - 9 * H, d: learning(1, 1) }], { since: NOW });
  assert.equal(r.body.changes[0].d.box, 3);
  assert.equal(db.data.get('ann').get('P#es:hello').d.box, 3);
});

test('a clock set in the future is pulled back to now', async () => {
  const db = fakeDb();
  await post(db, 'ann', [{ k: 'F#es:hello', c: NOW + 9e9, d: 5 }]);
  assert.equal(db.data.get('ann').get('F#es:hello').c, NOW);
});

test('nobody reaches anyone else’s progress, and signed out means refused', async () => {
  const db = fakeDb();
  await post(db, 'ann', [{ k: 'F#es:hello', c: 1, d: 5 }]);
  assert.deepEqual((await post(db, 'bob', [])).body.changes, []);
  await handle({ method: 'DELETE', user: 'bob', db });
  assert.equal(db.data.get('ann').size, 1);
  assert.equal((await post(db, null, [])).status, 401);
  assert.equal((await handle({ method: 'DELETE', user: null, db })).status, 401);
  await handle({ method: 'DELETE', user: 'ann', db });
  assert.equal(db.data.get('ann').size, 0);
});

test('bad input is refused whole, and nobody can write themselves a purchase', async () => {
  const db = fakeDb(), good = { k: 'F#es:hello', c: 1, d: 5 };
  for (const bad of [{ k: 'PAID', c: 1, d: {} }, { k: 'P#es:x', c: 1, d: { box: 9 } }, { k: 'P#es:x', c: 1, d: { ...learning(1, 1), extra: 1 } },
    { k: 'P#nolang', c: 1, d: null }, { k: 'F#es:x', c: 'soon', d: 1 }, { k: 'S', c: 1, d: { big: 'x'.repeat(100_001) } }, null]) {
    assert.equal(validChange(bad), false, JSON.stringify(bad)?.slice(0, 60));
    assert.equal((await post(db, 'ann', [good, bad])).status, 400);
  }
  assert.equal((await post(db, 'ann', Array(MAX_CHANGES + 1).fill(good))).status, 400);
  assert.equal((await handle({ method: 'POST', body: '{', user: 'ann', db })).status, 400);
  assert.equal((await handle({ method: 'POST', body: 'x'.repeat(400_001), user: 'ann', db })).status, 413);
  assert.equal(db.data.get('ann')?.size ?? 0, 0);
  assert.ok(validChange({ k: 'S', c: 1, d: sharedPrefs({ tier: 'core', micMode: 'x' }) }));
});

test('only a real, current token for this app is accepted', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
  let lookups = 0;
  const userFrom = makeVerifier({ issuer: 'https://pool', clientId: 'app', now: () => NOW,
    getKeys: async () => { lookups++; return { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }] }; } });
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const claims = { iss: 'https://pool', client_id: 'app', token_use: 'access', sub: 'ann', exp: NOW / 1000 + 60 };
  const token = (over = {}, head = {}, key = privateKey) => {
    const m = `${enc({ alg: 'RS256', kid: 'k1', ...head })}.${enc({ ...claims, ...over })}`;
    return `Bearer ${m}.${sign('RSA-SHA256', Buffer.from(m), key).toString('base64url')}`;
  };
  assert.equal(await userFrom(token()), 'ann');
  for (const bad of [token({ exp: NOW / 1000 - 1 }), token({ iss: 'https://evil' }), token({ client_id: 'x' }), token({ token_use: 'id' }),
    token({}, { alg: 'none' }), token({}, {}, other.privateKey), token({}, { kid: 'k2' }), token({}, { kid: 'k3' }), 'Bearer a.b.c', '', undefined]) {
    assert.equal(await userFrom(bad), null);
  }
  assert.equal(lookups, 1);
});
