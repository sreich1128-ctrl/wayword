// Accounts: sign-in (Amazon Cognito, called directly) and sending progress to the sync server.
// No screens here (js/account-ui.js). Everything it needs is passed in, so it can be tested in Node.
//
// The phone stays the main copy: every failure here leaves progress as it was, and tries again later.

const KEY = 'wayword:account';
const BATCH = 200;              // the server's limit per request
const OVERLAP = 2 * 60_000;     // ask again for the last 2 minutes, in case another phone was mid-save
const EVERY = 60_000;           // while you're learning, send at most once a minute
const RETRY = [60_000, 5 * 60_000, 15 * 60_000];

export class AccountError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}
const OFFLINE = 'Couldn’t reach Wayword’s accounts. Check your connection and try again.';
const PAUSED = 'Syncing is paused for now. Your progress is safe on this phone.'; // the off switch, or a very busy moment

const MESSAGES = {
  UsernameExistsException: 'That email already has an account. Sign in instead.',
  UserNotFoundException: 'That email and password don’t match.',
  InvalidPasswordException: 'Choose a password with at least 10 characters, and no space at the start or end.',
  CodeMismatchException: 'That code isn’t right. Check the newest email.',
  ExpiredCodeException: 'That code has expired. Ask for a new one.',
  CodeDeliveryFailureException: 'We couldn’t send an email to that address. Check it and try again.',
  LimitExceededException: 'Too many tries. Wait a while, then try again.',
  TooManyRequestsException: 'Too many tries. Wait a while, then try again.',
  TooManyFailedAttemptsException: 'Too many tries. Wait a while, then try again.',
  UserNotConfirmedException: 'Confirm your email first.',
  PasswordResetRequiredException: 'This account needs a new password. Tap “Forgot your password?”.',
};

export function makeAccount({ config, store, storage, fetch, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let session = null;  // { email, user, access, expires, refresh }
  let choice = null;   // signed in, waiting for "keep this phone's progress?"
  let running = null;  // the sync in progress
  let timer = null, fails = 0;
  let state = { busy: false, last: 0, error: null, ended: false };
  const listeners = new Set();
  const tell = (over = {}, changed = false) => { state = { ...state, ...over }; listeners.forEach((fn) => fn(changed)); };

  const load = () => { try { session = JSON.parse(storage.getItem(KEY)); } catch { session = null; } };
  const keep = () => { try { if (session) storage.setItem(KEY, JSON.stringify(session)); else storage.removeItem(KEY); } catch { /* private mode: until the app closes */ } };
  if (config) load();

  // ---- Cognito ----
  async function cognito(action, body) {
    let res, data;
    try {
      res = await fetch(config.signIn, {
        method: 'POST', body: JSON.stringify(body),
        headers: { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': `AWSCognitoIdentityProviderService.${action}` },
      });
      data = await res.json().catch(() => ({}));
    } catch { throw new AccountError(OFFLINE, 'offline'); }
    if (res.ok) return data;
    const code = String(data.__type || '').split('#').pop();
    if (code === 'NotAuthorizedException') throw new AccountError(/exceeded/i.test(data.message) ? MESSAGES.LimitExceededException : 'That email and password don’t match.', code);
    throw new AccountError(MESSAGES[code] || (res.status >= 500 ? OFFLINE : 'That didn’t work. Check what you typed and try again.'), code || 'unknown');
  }
  const client = () => ({ ClientId: config.clientId });
  const clean = (email) => String(email).trim().toLowerCase();
  function fromTokens(r, old = {}) {
    const claims = JSON.parse(atob(r.AccessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return { ...old, user: claims.sub, access: r.AccessToken, expires: now() + r.ExpiresIn * 1000, refresh: r.RefreshToken || old.refresh };
  }
  async function renew(s) {
    const r = await cognito('InitiateAuth', { ...client(), AuthFlow: 'REFRESH_TOKEN_AUTH', AuthParameters: { REFRESH_TOKEN: s.refresh } });
    Object.assign(s, fromTokens(r.AuthenticationResult, s));
    if (s === session) keep();
  }
  const revoke = (s) => cognito('RevokeToken', { ...client(), Token: s.refresh }).catch(() => {}); // best effort: it also expires by itself

  const renewFor = (s) => renew(s).catch((e) => {
    throw e.code === 'NotAuthorizedException' || e.code === 'UserNotFoundException' ? new AccountError('Please sign in again.', 401) : e;
  });

  // ---- The sync server ----
  async function call(s, method, body, retried = false) {
    if (s.expires - now() < 60_000) await renewFor(s);
    const text = body && JSON.stringify(body);
    let res, data;
    try {
      res = await fetch(config.sync, {
        method, body: text, headers: { 'content-type': 'application/json', authorization: `Bearer ${s.access}` },
        keepalive: !text || text.length < 60_000, // finishes even if the app is closed; browsers cap these at 64 KB
      });
      data = await res.json().catch(() => ({}));
    } catch { throw new AccountError(OFFLINE, 'offline'); }
    if (res.status === 401 && !retried) { await renewFor(s); return call(s, method, body, true); }
    if (!res.ok) throw new AccountError(data.error || (res.status === 429 ? PAUSED : OFFLINE), res.status);
    return data;
  }

  async function run() {
    const s = session;
    const gone = () => session !== s; // signed out, or someone else signed in, while we waited
    let changed = false, first = null, stuck = 0;
    tell({ busy: true });
    try {
      // Phrases and stars, then settings. Settings go last because they're merged with the server's copy first.
      for (let i = 0; i < 200; i++) {
        const sent = store.sync.outgoing(BATCH);
        if (!sent.length && first !== null) break;
        const waiting = store.sync.pending();
        const r = await call(s, 'POST', { since: first ?? Math.max(0, store.sync.since() - OVERLAP), changes: sent });
        if (gone()) return;
        first ??= r.now;
        changed = store.sync.receive(sent, r) || changed;
        if (sent.length && store.sync.pending() >= waiting && ++stuck > 2) break; // no headway: leave it for the next sync
      }
      for (let i = 0; i < 3; i++) {
        const mine = store.sync.settings();
        if (!mine) break;
        const r = await call(s, 'POST', { since: first, changes: [mine] });
        if (gone()) return;
        const refused = r.changes.some((x) => x.k === 'S'); // another phone got there first: merge, then send again
        changed = store.sync.receive(refused ? [] : [mine], r) || changed;
      }
      store.sync.synced(first);
      fails = 0;
      tell({ busy: false, last: now(), error: null }, changed);
    } catch (e) {
      if (gone()) return;
      if (e.code === 401) {
        session = null; keep();
        tell({ busy: false, error: null, ended: true }, changed);
        return;
      }
      if (!(e instanceof AccountError)) console.error(e);
      tell({ busy: false, error: e instanceof AccountError ? e.message : OFFLINE }, changed);
      later(RETRY[Math.min(fails++, RETRY.length - 1)]);
      return;
    }
    if (store.sync.pending()) later();
  }
  function sync() {
    if (!session) return Promise.resolve();
    clearTimer(timer); timer = null;
    running ??= run().finally(() => { running = null; });
    return running;
  }
  function later(ms = EVERY) {
    if (!session || timer) return;
    timer = setTimer(() => { timer = null; sync(); }, ms);
  }

  async function finish(s, pulled, keepPhone) {
    choice = null;
    store.sync.link(s.user, { keep: keepPhone });
    const changed = store.sync.receive([], pulled);
    store.sync.synced(pulled.now);
    session = s;
    keep();
    tell({ error: null, ended: false }, changed);
    await sync();
    return 'done';
  }

  if (config) store.subscribe(() => { if (session && !running && store.sync.pending()) later(); });

  return {
    on: !!config,
    email: () => session?.email || null,
    status: () => ({ ...state, signedIn: !!session, pending: store.sync.pending() }),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    reload() { load(); tell(); }, // another tab signed in or out
    sync,

    async signUp(email, password) {
      email = clean(email);
      const r = await cognito('SignUp', { ...client(), Username: email, Password: password, UserAttributes: [{ Name: 'email', Value: email }] });
      return r.UserConfirmed ? 'confirmed' : 'code';
    },
    confirm: (email, code) => cognito('ConfirmSignUp', { ...client(), Username: clean(email), ConfirmationCode: code.trim() }),
    resend: (email) => cognito('ResendConfirmationCode', { ...client(), Username: clean(email) }),
    forgot: (email) => cognito('ForgotPassword', { ...client(), Username: clean(email) }),
    reset: (email, code, password) => cognito('ConfirmForgotPassword', { ...client(), Username: clean(email), ConfirmationCode: code.trim(), Password: password }),

    // 'done', or 'choose' when this phone and the account might both hold progress.
    async signIn(email, password) {
      email = clean(email);
      const r = await cognito('InitiateAuth', { ...client(), AuthFlow: 'USER_PASSWORD_AUTH', AuthParameters: { USERNAME: email, PASSWORD: password } });
      if (!r.AuthenticationResult) throw new AccountError('This account needs a step Wayword doesn’t support yet.', 'challenge');
      const s = fromTokens(r.AuthenticationResult, { email });
      const pulled = await call(s, 'POST', { since: 0, changes: [] }); // nothing on this phone has changed yet
      const theirs = pulled.changes.filter((x) => x.k[0] === 'P' && x.d).length;
      const before = store.sync.user();
      if (store.sync.hasProgress() && before !== s.user && (before || pulled.changes.some((x) => x.d))) {
        choice = { s, theirs };
        return 'choose';
      }
      return finish(s, pulled, true);
    },
    choice: () => choice && { email: choice.s.email, theirs: choice.theirs },
    async choose(keepPhone) {
      if (!choice) return 'done';
      const { s } = choice;
      return finish(s, await call(s, 'POST', { since: 0, changes: [] }), keepPhone); // fetched again: they may have taken a while to decide
    },
    cancel() { if (choice) { revoke(choice.s); choice = null; } },

    // Progress stays on the phone. Anything unsent is remembered for the next sign-in.
    async signOut() {
      const s = session;
      if (!s) return;
      if (store.sync.pending()) await sync();
      session = null; keep();
      clearTimer(timer); timer = null;
      tell({ error: null, ended: false });
      revoke(s);
    },
    // Deletes the stored progress, then the account. What's on this phone stays.
    async remove() {
      const s = session;
      if (!s) return;
      await running;
      clearTimer(timer); timer = null;
      await call(s, 'DELETE');
      session = null; keep();
      store.sync.unlink();
      tell({ error: null, ended: false });
      try { await cognito('DeleteUser', { AccessToken: s.access }); } catch {
        throw new AccountError('Your synced progress is deleted, but closing the account didn’t finish. Sign in and delete it again.', 'half');
      }
    },
  };
}
