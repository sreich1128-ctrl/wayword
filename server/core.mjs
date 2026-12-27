// Wayword sync: the rules, with the database passed in so they can be tested without AWS.
//
//   POST   { since, changes: [{ k, c, d }] }  ->  { changes: [...], now, refused }
//   DELETE                                    ->  { ok: true }   (removes everything stored for this person)
//
// k = what changed ("P#es:hello" progress, "F#es:hello" star, "S" settings)
// c = when it changed (ms); the newest wins      d = the value, or null for removed

export const MAX_BODY = 400_000, MAX_CHANGES = 200, MAX_ITEMS = 12_000, MAX_SETTINGS = 100_000;

const num = (x) => Number.isFinite(x) && x >= 0;
const only = (o, keys) => Object.keys(o).every((k) => keys.includes(k));

export function validChange(x) {
  if (!x || typeof x !== 'object' || typeof x.k !== 'string' || !num(x.c)) return false;
  const { k, d } = x;
  if (k === 'S') return !!d && typeof d === 'object' && !Array.isArray(d) && JSON.stringify(d).length <= MAX_SETTINGS;
  if (!/^[PF]#[A-Za-z-]{2,20}:[^\s]{1,100}$/.test(k)) return false; // nothing else can be written, a purchase record included
  if (d === null) return true;
  if (k[0] === 'F') return num(d);
  return typeof d === 'object' && !Array.isArray(d) && only(d, ['box', 'stage', 'due', 'last', 'met', 'learned', 'locked', 'via'])
    && [d.due, d.last, d.met, d.learned].every(num) && (d.via === undefined || (typeof d.via === 'string' && d.via.length <= 40))
    && (d.stage === undefined
      ? [1, 2, 3, 4].includes(d.box) && d.locked === undefined
      : Number.isInteger(d.stage) && d.stage >= 0 && d.box === undefined && num(d.locked));
}

const answer = (status, body) => ({ status, body });
const fail = (status, error) => answer(status, { error });

// `user` comes from the checked sign-in token, never from the request.
// `db`: all(user) -> items, putIfNewer(user, item) -> bool, remove(user, keys)
export async function handle({ method, body, user, db, now = Date.now() }) {
  if (!user) return fail(401, 'Please sign in again.');
  if (method === 'DELETE') {
    await db.remove(user, (await db.all(user)).map((i) => i.k));
    return answer(200, { ok: true });
  }
  if (method !== 'POST') return fail(405, 'That isn’t something Wayword can do.');
  if (typeof body !== 'string' || body.length > MAX_BODY) return fail(413, 'That’s too much to save at once.');
  let req;
  try { req = JSON.parse(body); } catch { return fail(400, 'Wayword couldn’t read that.'); }
  const { since = 0, changes = [] } = req || {};
  if (!num(since) || !Array.isArray(changes) || changes.length > MAX_CHANGES) return fail(400, 'Wayword couldn’t read that.');
  if (!changes.every(validChange)) return fail(400, 'Some of that progress doesn’t look right, so nothing was saved.');

  const before = await db.all(user);
  const known = new Map(before.map((i) => [i.k, i]));
  const added = new Set(changes.filter((x) => !known.has(x.k)).map((x) => x.k)).size;
  if (added && known.size + added > MAX_ITEMS) return fail(409, 'This account is full.');

  const saved = new Set();
  // Skip what is plainly older; the database checks again, so two phones syncing at once can't clash.
  const newer = changes.filter((x) => Math.min(x.c, now) > (known.get(x.k)?.c ?? -1));
  for (let i = 0; i < newer.length; i += 20) {
    await Promise.all(newer.slice(i, i + 20).map(async (x) => {
      const item = { k: x.k, c: Math.min(x.c, now), s: now, d: x.d }; // a fast clock can't claim the future
      if (await db.putIfNewer(user, item)) saved.add(x.k);
    }));
  }
  // What this phone hasn't seen: anything stored since it last asked, and anything it tried to save but lost.
  const sent = new Set(changes.map((x) => x.k));
  const out = before.filter((i) => !saved.has(i.k) && (i.s > since || sent.has(i.k))).map(({ k, c, d }) => ({ k, c, d }));
  return answer(200, { changes: out, now });
}
