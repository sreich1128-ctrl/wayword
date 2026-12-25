// Try accounts and syncing on this computer, with no AWS:  npm run dev:accounts
//
// Serves the app plus a stand-in for Cognito, and runs the REAL sync rules (server/core.mjs) and the REAL
// token check (server/token.mjs) with an in-memory database. Everything is forgotten when it stops.
// http://localhost:5187 and http://127.0.0.1:5187 keep separate storage, so they act as two devices.
// Emails aren't sent: every code is 123456. Only this computer can reach it.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { handle } from '../server/core.mjs';
import { makeVerifier } from '../server/token.mjs';

const ROOT = join(fileURLToPath(import.meta.url), '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const CONFIG = "export const ACCOUNTS = { signIn: '/stand-in/cognito', sync: '/stand-in/sync', clientId: 'local' };\n";
const CODE = '123456';

export function standIn({ now = Date.now } = {}) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const people = new Map(), refresh = new Map(), data = new Map();
  const ISSUER = 'http://stand-in';
  const userFrom = makeVerifier({ issuer: ISSUER, clientId: 'local', now, getKeys: async () => ({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k' }] }) });
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const rows = (u) => data.get(u) || data.set(u, new Map()).get(u);
  const db = {
    all: async (u) => structuredClone([...rows(u).values()]),
    putIfNewer: async (u, i) => { const o = rows(u).get(i.k); if (o && !(o.c < i.c)) return false; rows(u).set(i.k, structuredClone(i)); return true; },
    remove: async (u, ks) => ks.forEach((k) => rows(u).delete(k)),
  };
  function tokens(p, old) {
    const m = `${enc({ alg: 'RS256', kid: 'k' })}.${enc({ iss: ISSUER, client_id: 'local', token_use: 'access', sub: p.sub, exp: Math.floor(now() / 1000) + 3600, jti: randomUUID() })}`;
    const RefreshToken = old ? undefined : randomUUID();
    if (RefreshToken) refresh.set(RefreshToken, p);
    return { AuthenticationResult: { AccessToken: `${m}.${sign('RSA-SHA256', Buffer.from(m), privateKey).toString('base64url')}`, ExpiresIn: 3600, TokenType: 'Bearer', RefreshToken } };
  }
  const no = (type, message = type) => { throw Object.assign(new Error(message), { type }); };
  const goodPassword = (p) => (typeof p === 'string' && p.length >= 10) || no('InvalidPasswordException');
  const goodCode = (c) => c === CODE || no('CodeMismatchException');

  const actions = {
    SignUp({ Username, Password }) {
      if (people.has(Username)) no('UsernameExistsException');
      goodPassword(Password);
      people.set(Username, { sub: randomUUID(), password: Password, confirmed: false });
      return { UserConfirmed: false };
    },
    ConfirmSignUp({ Username, ConfirmationCode }) { goodCode(ConfirmationCode); (people.get(Username) || no('CodeMismatchException')).confirmed = true; return {}; },
    ResendConfirmationCode: () => ({}),
    ForgotPassword: () => ({}),
    ConfirmForgotPassword({ Username, ConfirmationCode, Password }) { goodCode(ConfirmationCode); goodPassword(Password); (people.get(Username) || no('CodeMismatchException')).password = Password; return {}; },
    InitiateAuth({ AuthFlow, AuthParameters: a }) {
      if (AuthFlow === 'REFRESH_TOKEN_AUTH') return tokens(refresh.get(a.REFRESH_TOKEN) || no('NotAuthorizedException', 'Refresh Token has been revoked'), true);
      const p = people.get(a.USERNAME);
      if (!p || p.password !== a.PASSWORD) no('NotAuthorizedException', 'Incorrect username or password.');
      if (!p.confirmed) no('UserNotConfirmedException');
      return tokens(p);
    },
    RevokeToken({ Token }) { refresh.delete(Token); return {}; },
    async DeleteUser({ AccessToken }) {
      const sub = await userFrom(AccessToken) || no('NotAuthorizedException');
      for (const [k, p] of people) if (p.sub === sub) people.delete(k);
      for (const [k, p] of refresh) if (p.sub === sub) refresh.delete(k);
      return {};
    },
  };
  return {
    people, data, refresh,
    async cognito(target, body) {
      try { return { status: 200, body: await actions[String(target).split('.').pop()](JSON.parse(body)) }; }
      catch (e) { if (!e.type) throw e; return { status: 400, body: { __type: e.type, message: e.message } }; }
    },
    sync: async (method, authorization, body) => handle({ method, body, user: await userFrom(authorization), db, now: now() }),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const PORT = Number(process.env.PORT) || 5187;
  const server = standIn();
  createServer(async (req, res) => {
    const send = (status, type, body) => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body); };
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (path.startsWith('/stand-in/')) {
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const body = Buffer.concat(chunks).toString('utf8');
        const r = path.endsWith('cognito') ? await server.cognito(req.headers['x-amz-target'], body) : await server.sync(req.method, req.headers.authorization, body);
        return send(r.status, 'application/json', JSON.stringify(r.body));
      }
      if (path === '/js/config.js') return send(200, 'text/javascript', CONFIG);
      const file = normalize(join(ROOT, path === '/' ? 'index.html' : path));
      if (!file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep) || !TYPES[extname(file)]) return send(404, 'text/plain', 'Not found');
      send(200, TYPES[extname(file)], await readFile(file));
    } catch (e) { send(e.code === 'ENOENT' ? 404 : 500, 'text/plain', e.code === 'ENOENT' ? 'Not found' : 'Error'); }
  }).listen(PORT, '127.0.0.1', () => console.log(`Wayword with stand-in accounts: http://localhost:${PORT} and http://127.0.0.1:${PORT} (code: ${CODE})`));
}
