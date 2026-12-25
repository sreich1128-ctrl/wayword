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
const zed = `zed-${tag}@example.com`, p = await phone(); const run = (c) => execSync(c, { cwd: new URL('./infra', import.meta.url).pathname, shell: '/bin/zsh' }).toString();
const AU = (x) => ({ authorization: `AWS4-HMAC-SHA256 Credential=test/20260101/eu-north-1/${x}/aws4_request, SignedHeaders=host, Signature=x` });
const off = async () => { // the real path: message on the stop topic -> stop function -> 0
  await fetch(E, { method: 'POST', headers: AU('sns'), body: new URLSearchParams({ Action: 'Publish', Version: '2010-03-31', TopicArn: 'arn:aws:sns:eu-north-1:000000000000:wayword-stop', Message: 'x' }) });
  for (let i = 0; i < 40; i++) { if ((await (await fetch(E + '2019-09-30/functions/wayword-sync/concurrency', { headers: AU('lambda') })).text()).includes(':0')) return console.log('     syncing is off'); await new Promise(r => setTimeout(r, 500)); }
  throw new Error('never switched off'); };
await off();
await t('sign-in while syncing is off fails kindly, progress kept', async () => { p.store.toggleFav('es:keep'); await p.account.signUp(zed, PW); await p.account.confirm(zed, await mail(zed)); await assert.rejects(p.account.signIn(zed, PW), e => { console.log('     message:', e.message, '| code', e.code); return true; }); assert.ok(p.store.isFav('es:keep')); });
run('terraform plan -input=false -out=x.plan >/dev/null && terraform apply -input=false x.plan');
await t('works again after terraform apply', async () => { assert.equal(await p.account.signIn(zed, PW), 'done'); assert.equal(p.store.sync.pending(), 0); });
await off();
await t('signed in while off: change waits, still signed in, delete refused', async () => { p.store.toggleFav('es:wait'); await p.account.sync(); const s = p.account.status(); console.log('     status:', JSON.stringify(s)); assert.ok(s.signedIn && s.pending === 1); await assert.rejects(p.account.remove(), e => { console.log('     delete says:', e.message); return true; }); assert.ok(p.account.status().signedIn); });
run('terraform plan -input=false -out=x.plan >/dev/null && terraform apply -input=false x.plan');
await t('waiting change goes through', async () => { await p.account.sync(); assert.equal(p.account.status().pending, 0); assert.equal(p.account.status().error, null); });
console.log(ok, 'passed', bad, 'failed');
process.exitCode = bad ? 1 : 0;
