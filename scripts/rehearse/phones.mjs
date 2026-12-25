import dns from 'node:dns'; import assert from 'node:assert/strict'; import { execSync } from 'node:child_process';
const real = dns.lookup; // keep every address on this Mac
dns.lookup = (h, o, cb) => { if (typeof o === 'function') { cb = o; o = {}; } if (!/localhost/.test(h)) return cb(new Error('blocked ' + h)); return o.all ? cb(null, [{ address: '127.0.0.1', family: 4 }]) : cb(null, '127.0.0.1', 4); };
const W = process.env.WAYWORD + '/', E = 'http://localhost:4566/';
const { makeAccount } = await import(W + 'js/account.js');
const out = JSON.parse(execSync('terraform output -json', { cwd: new URL('./infra', import.meta.url).pathname }));
const C = { signIn: E, sync: out.sync_url.value, clientId: out.client_id.value };
const PW = 'rehearsal-only-pass'; const tag = Date.now().toString(36); let n = 0, ok = 0, bad = 0;
const t = async (name, f) => { const s = Date.now(); try { await f(); ok++; console.log('ok  ', name, Date.now() - s + 'ms'); } catch (e) { bad++; console.log('FAIL', name, e.code || '', String(e.message).slice(0, 400)); } };
async function phone() {
  const mem = {}, storage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  globalThis.localStorage = storage; const { store } = await import(`${W}js/store.js?r=${tag}${++n}`);
  const wrap = o => new Proxy(o, { get: (x, k) => { const v = x[k]; if (v && typeof v === 'object' && k === 'sync') return wrap(v); return typeof v === 'function' ? (...a) => { globalThis.localStorage = storage; return v.apply(x, a); } : v; } });
  const s = wrap(store); return { store: s, mem, account: makeAccount({ config: C, store: s, storage, fetch, setTimer: () => 1, clearTimer: () => {} }) };
}
const mail = async (to) => { const m = (await (await fetch(E + '_aws/ses')).json()).messages.filter(x => x.Destination.ToAddresses.includes(to)); return m.at(-1).Body.text_part.match(/\d{6}/)[0]; };
const code = (c) => (e) => e.code === c;
const tok = (p) => JSON.parse(p.mem['wayword:account']);
const post = async (auth, body, method = 'POST') => { const r = await fetch(C.sync, { method, headers: { 'content-type': 'application/json', ...(auth && { authorization: 'Bearer ' + auth }) }, body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined }); return { status: r.status, body: await r.json().catch(() => null) }; };
const ann = `ann-${tag}@example.com`, bob = `bob-${tag}@example.com`;
const a = await phone(), b = await phone(), o = await phone();
await t('sign up, refuse unconfirmed and wrong code, then confirm', async () => {
  assert.equal(await a.account.signUp(ann, PW), 'code');
  await assert.rejects(a.account.signIn(ann, PW), code('UserNotConfirmedException'));
  const c = await mail(ann); await assert.rejects(a.account.confirm(ann, c === '000000' ? '111111' : '000000'), code('CodeMismatchException'));
  await a.account.confirm(ann, c); });
await t('same email in capitals is refused as already taken', () => assert.rejects(o.account.signUp(ann.toUpperCase(), PW), code('UsernameExistsException')));
await t('wrong password and unknown person look the same', async () => {
  const m = []; for (const e of [ann, `no-${tag}@example.com`]) await o.account.signIn(e, 'not the password').catch(x => m.push(x.message)); assert.equal(m.length, 2); assert.equal(m[0], m[1]); });
await t('progress reaches a second phone and changes flow back', async () => {
  a.store.setLearned('es:hello', true); a.store.review('es:hello', true); a.store.toggleFav('es:bye');
  assert.equal(await a.account.signIn(ann, PW), 'done'); assert.equal(await b.account.signIn(ann.toUpperCase(), PW), 'done');
  assert.equal(b.store.get().srs['es:hello'].box, 2); assert.ok(b.store.isFav('es:bye'));
  b.store.review('es:hello', true); b.store.setPref('theme', 'dark'); await b.account.sync(); await a.account.sync();
  assert.equal(a.store.get().srs['es:hello'].box, 3); assert.equal(a.store.prefs().theme, 'dark'); assert.equal(a.account.status().error, null); });
await t('another person sees none of it', async () => {
  await o.account.signUp(bob, PW); await o.account.confirm(bob, await mail(bob)); assert.equal(await o.account.signIn(bob, PW), 'done');
  const r = await post(tok(o).access, { since: 0, changes: [] }); assert.equal(r.status, 200); assert.deepEqual(r.body.changes.filter(x => x.k !== 'S'), []); assert.equal(o.store.isFav('es:bye'), false); });
await t('refuses no token, junk, changed token, ID token', async () => {
  const [h, p, s] = tok(a).access.split('.'); const c = JSON.parse(Buffer.from(p, 'base64url')); c.sub = tok(o).user;
  const id = (await (await fetch(E, { method: 'POST', headers: { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': 'AWSCognitoIdentityProviderService.InitiateAuth' }, body: JSON.stringify({ ClientId: C.clientId, AuthFlow: 'USER_PASSWORD_AUTH', AuthParameters: { USERNAME: ann, PASSWORD: PW } }) })).json()).AuthenticationResult.IdToken;
  for (const x of [null, 'junk', 'a.b.c', [h, Buffer.from(JSON.stringify(c)).toString('base64url'), s].join('.'), id]) assert.equal((await post(x, { since: 0, changes: [] })).status, 401); });
await t('refuses bad data and oversized data', async () => {
  const k = tok(a).access; assert.equal((await post(k, { since: 0, changes: [{ k: 'BUY#pro', c: 1, d: 1 }] })).status, 400); assert.equal((await post(k, 'x'.repeat(400001))).status, 413); assert.equal((await post(k, '{')).status, 400); });
await t('two phones save the same phrase at once: newest wins', async () => {
  const k = tok(a).access, now = Date.now(); const g = (c, d) => post(k, { since: 0, changes: [{ k: 'F#es:race', c, d }] });
  const R = await Promise.all(Array.from({ length: 12 }, (_, i) => g(now - 1000 + i, i + 1))); assert.ok(R.every(r => r.status === 200), R.map(r => r.status).join());
  const r = await post(k, { since: 0, changes: [] }); assert.equal(r.body.changes.find(x => x.k === 'F#es:race').d, 12); });
await t('1,000 phrases sync to a new phone', async () => {
  const c = await phone(); for (let i = 0; i < 1000; i++) a.store.toggleFav('es:w' + i); await a.account.sync(); assert.equal(a.account.status().error, null); assert.equal(a.store.sync.pending(), 0);
  await c.account.signIn(ann, PW); assert.ok(c.store.isFav('es:w0') && c.store.isFav('es:w999')); });
await t('renews an expired session', async () => { const s = tok(b), p = await phone(); p.mem['wayword:account'] = JSON.stringify({ ...s, expires: 0 }); p.account.reload(); await p.account.sync(); assert.equal(p.account.status().error, null); assert.equal(p.account.status().ended, false); assert.ok(tok(p).expires > Date.now()); });
await t('forgotten password', async () => { await b.account.forgot(ann); await b.account.reset(ann, await mail(ann), PW + '2'); const p = await phone(); await assert.rejects(p.account.signIn(ann, PW)); await p.account.signIn(ann, PW + '2'); });
await t('sign out ends that session', async () => { const p = await phone(); await p.account.signIn(ann, PW + '2'); const s = tok(p); await p.account.signOut(); await new Promise(r => setTimeout(r, 500)); p.mem['wayword:account'] = JSON.stringify({ ...s, expires: 0 }); p.account.reload(); await p.account.sync(); assert.equal(p.account.status().ended, true); });
await t('delete account removes everything, others untouched', async () => {
  const k = tok(a).access; await a.account.remove(); const r = await post(k, { since: 0, changes: [] }); console.log('     old token after deletion:', r.status, 'rows', r.body?.changes?.length);
  if (r.status === 200) assert.equal(r.body.changes.length, 0); assert.ok(a.store.isFav('es:w1')); await assert.rejects((await phone()).account.signIn(ann, PW + '2')); assert.equal((await post(tok(o).access, { since: 0, changes: [] })).status, 200); });
console.log(ok, 'passed', bad, 'failed');
process.exitCode = bad ? 1 : 0;
