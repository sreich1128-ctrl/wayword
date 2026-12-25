// Checks a Cognito access token: signed by our user pool, for our app, not expired.
import { createPublicKey, verify } from 'node:crypto';

const parse = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));

export function makeVerifier({ issuer, clientId, getKeys, now = () => Date.now() }) {
  let keys = null, fetchedAt = -Infinity;
  async function keyFor(kid) {
    // Unknown key: look again, but at most every 5 minutes, so junk tokens can't cause a flood of lookups.
    if (!keys?.[kid] && now() - fetchedAt > 300_000) {
      fetchedAt = now();
      keys = Object.fromEntries((await getKeys()).keys.map((k) => [k.kid, createPublicKey({ key: k, format: 'jwk' })]));
    }
    return keys?.[kid];
  }
  return async function userFrom(header) {
    try {
      const [h, p, sig, extra] = String(header || '').replace(/^Bearer /, '').split('.');
      if (!h || !p || !sig || extra !== undefined) return null;
      const { alg, kid } = parse(h);
      if (alg !== 'RS256') return null;
      const c = parse(p);
      if (c.iss !== issuer || c.client_id !== clientId || c.token_use !== 'access' || !(c.exp * 1000 > now())) return null;
      const key = await keyFor(kid);
      if (!key || !verify('RSA-SHA256', Buffer.from(`${h}.${p}`), key, Buffer.from(sig, 'base64url'))) return null;
      return typeof c.sub === 'string' && c.sub ? c.sub : null;
    } catch { return null; }
  };
}
