// Checks content/ for structural problems. Never edits anything.
// Run: node scripts/validate.mjs
import { readFileSync, existsSync } from 'node:fs';
import { variantDefs } from '../js/variants.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../content/${p}`, import.meta.url), 'utf8'));
const errors = [];
const warn = [];

const languages = read('languages.json');
const concepts = read('concepts.json');
const categories = read('categories.json');
const tiers = read('tiers.json');
const scenarios = read('scenarios.json');
const patterns = read('patterns.json').patterns;
const meta = read('language-meta.json');
const flight = read('flight.json');

const ids = new Set(concepts.map((c) => c.id));
const vocab = read('vocab.json');
const replies = read('replies.json').replies;
const wordIds = new Set(vocab.words.map((w) => w.id));
const wordsById = new Map(vocab.words.map((w) => [w.id, w]));
const readAdded = (code) => (existsSync(new URL(`../content/added/${code}.json`, import.meta.url)) ? read(`added/${code}.json`) : null);
const catIds = new Set(categories.map((c) => c.id));
const prios = new Set(tiers.flatMap((t) => t.includes));

for (const c of concepts) {
  if (!catIds.has(c.category)) errors.push(`concept ${c.id}: category "${c.category}" missing from categories.json`);
  if (!prios.has(c.priority)) errors.push(`concept ${c.id}: priority "${c.priority}" not in any tier`);
}

const drafts = {};
for (const l of languages) {
  if (!meta[l.code]) warn.push(`${l.code}: no entry in language-meta.json (default theme used)`);
  if (!['ltr', 'rtl'].includes(l.direction)) errors.push(`${l.code}: direction must be ltr or rtl`);
  let file;
  try { file = read(`lang/${l.code}.json`); } catch (e) { if (l.draft_only) file = { entries: [] }; else { errors.push(`${l.code}: cannot read lang/${l.code}.json`); continue; } }
  const seen = new Set();
  for (const e of file.entries) {
    if (seen.has(e.id)) errors.push(`${l.code}: duplicate id ${e.id}`);
    seen.add(e.id);
    if (!ids.has(e.id)) warn.push(`${l.code}: ${e.id} is not in concepts.json`);
    if (!e.target) errors.push(`${l.code}: ${e.id} has no target text`);
    if (!e.pronunciation_easy) warn.push(`${l.code}: ${e.id} has no pronunciation`);
    const c = concepts.find((x) => x.id === e.id);
    if (c) for (const k of ['category', 'priority', 'type', 'english']) {
      if (c[k] !== e[k]) warn.push(`${l.code}: ${e.id}.${k} "${e[k]}" differs from concepts.json "${c[k]}"`);
    }
    if (c && c.type === 'pattern' && e.english.includes('___') && !e.target.includes('___')) {
      warn.push(`${l.code}: ${e.id} is a ___ pattern but the target has no blank`);
    }
  }
  // Drafts (content/added/<code>.json) cover what the vetted file doesn't have yet.
  const added = readAdded(l.code);
  // "partial": true = a language still being drafted: missing words, variations and replies are warnings, not errors.
  const need = added?.partial ? (m) => warn.push(`${m} (partial draft)`) : (m) => errors.push(m);
  const draftIds = new Set();
  if (added) {
    if (added.review !== 'draft') errors.push(`added/${l.code}: top-level "review" must be "draft"`);
    for (const e of added.entries || []) {
      if (!ids.has(e.id)) errors.push(`added/${l.code}: unknown concept ${e.id}`);
      if (seen.has(e.id)) warn.push(`added/${l.code}: ${e.id} is already in the vetted file (the vetted one wins; delete the draft)`);
      if (!e.target) errors.push(`added/${l.code}: ${e.id} has no target`);
      if (!e.pronunciation_easy) errors.push(`added/${l.code}: ${e.id} has no pronunciation`);
      if (l.code === 'ja' && !e.reading) errors.push(`added/ja: ${e.id} has no reading`);
      const c = concepts.find((x) => x.id === e.id);
      if (c?.type === 'pattern' && c.english.includes('___') && !e.target.includes('___')) errors.push(`added/${l.code}: ${e.id} is a ___ frame but the target has no blank`);
      draftIds.add(e.id);
    }
    for (const w of wordIds) {
      const v = added.vocab?.[w];
      if (!v?.target || !v?.pronunciation_easy) need(`added/${l.code}: word ${w} missing or incomplete`);
      else if (l.code === 'ja' && !v.reading) errors.push(`added/ja: word ${w} has no reading`);
    }
    for (const k of Object.keys(added.vocab || {})) if (!wordIds.has(k)) errors.push(`added/${l.code}: unknown word ${k}`);
    for (const [pid, p] of Object.entries(patterns)) {
      for (const def of variantDefs(p, wordsById)) {
        if (def.same_as) continue; // reuses an existing phrase
        const w = def.id;
        const x = (added.examples?.[pid] || []).find((e) => e.word === w);
        if (!x?.target || !x?.pronunciation_easy) need(`added/${l.code}: example ${pid} + ${w} missing`);
        else if (x.target.includes('___')) errors.push(`added/${l.code}: example ${pid} + ${w} still has a blank`);
        else if (l.code === 'ja' && !x.reading) errors.push(`added/ja: example ${pid} + ${w} has no reading`);
      }
    }
    for (const r of replies) {
      if (r.same_as) continue;
      const x = added.replies?.[r.id];
      if (!x?.target || !x?.pronunciation_easy) need(`added/${l.code}: reply ${r.id} missing`);
      else if (l.code === 'ja' && !x.reading) errors.push(`added/ja: reply ${r.id} has no reading`);
    }
  }
  const missing = [...ids].filter((id) => !seen.has(id) && !draftIds.has(id));
  if (missing.length) warn.push(`${l.code}: missing ${missing.length} concept(s): ${missing.join(', ')}`);
  if (draftIds.size) drafts[l.code] = draftIds.size;
}

for (const s of scenarios) {
  for (const id of s.concepts) if (!ids.has(id)) errors.push(`scenario ${s.id}: unknown concept ${id}`);
  for (const id of s.counts || []) if (!s.concepts.includes(id)) errors.push(`scenario ${s.id}: counts ${id}, which isn't in its concepts`);
}
const patternIds = new Set(concepts.filter((c) => c.type === 'pattern').map((c) => c.id));
const replyIds = new Set(replies.map((r) => r.id));
const sitIds = new Set(scenarios.map((x) => x.id));
const sceneShape = (sid, lvl, turns) => {
  turns.forEach((t, i) => { if (t.who === 'you' && turns[i - 1]?.who === 'you') errors.push(`scene ${sid}/${lvl}: two answers in a row at turn ${i + 1}; they should reply in between`); });
};
const scenes = existsSync(new URL('../content/scenes.json', import.meta.url)) ? read('scenes.json').scenes : {};
for (const [sid, sc] of Object.entries(scenes)) {
  if (!sitIds.has(sid)) errors.push(`scenes.json: unknown situation ${sid}`);
  for (const lvl of ['1', '2']) {
    const turns = sc[lvl]?.turns;
    if (!turns) continue;
    if (!turns.some((t) => t.who === 'you')) errors.push(`scene ${sid}/${lvl}: no turn for you`);
    sceneShape(sid, lvl, turns);
    for (const t of turns) {
      if (t.who === 'them') { if (!replyIds.has(t.reply) && !ids.has(t.reply)) errors.push(`scene ${sid}/${lvl}: unknown line ${t.reply}`); }
      else if (t.who === 'you') { if (!ids.has(t.say) && !replyIds.has(t.say)) errors.push(`scene ${sid}/${lvl}: unknown concept ${t.say}`); if (patternIds.has(t.say)) errors.push(`scene ${sid}/${lvl}: ${t.say} is a pattern with a blank; use a whole phrase`); if (!t.cue) errors.push(`scene ${sid}/${lvl}: ${t.say} needs a cue`); for (const x of t.also || []) if (!ids.has(x) && !replyIds.has(x)) errors.push(`scene ${sid}/${lvl}: unknown also ${x}`); }
      else errors.push(`scene ${sid}/${lvl}: a turn needs who: you or them`);
    }
  }
}
for (const w of vocab.words) for (const b of w.banks) if (!vocab.banks[b]) errors.push(`vocab ${w.id}: unknown bank ${b}`);
for (const r of replies) if (r.same_as && !ids.has(r.same_as)) errors.push(`reply ${r.id}: same_as unknown concept ${r.same_as}`);
for (const id of flight.rescue || []) if (!ids.has(id)) errors.push(`flight.json: unknown rescue concept ${id}`);
for (const [pid, p] of Object.entries(patterns)) {
  if (!ids.has(pid)) errors.push(`patterns.json: unknown pattern ${pid}`);
  for (const id of p.related || []) if (!ids.has(id)) errors.push(`patterns.json ${pid}: unknown related ${id}`);
  for (const v of p.examples || []) {
    if (typeof v === 'string') { if (!wordIds.has(v)) errors.push(`patterns.json ${pid}: unknown example word ${v}`); continue; }
    if (!v.id || !v.label) errors.push(`patterns.json ${pid}: a variant needs an id and a label`);
    if (v.same_as && !ids.has(v.same_as)) errors.push(`patterns.json ${pid}: variant ${v.id} same_as unknown concept ${v.same_as}`);
    if (!v.same_as && !v.english) errors.push(`patterns.json ${pid}: variant ${v.id} needs its English sentence`);
  }
}

// Sound guides: every example must be a real concept, and any highlighted text must appear in that phrase.
for (const l of languages) {
  let guide;
  try { guide = read(`sounds/${l.code}.json`); } catch { warn.push(`${l.code}: no sound guide`); continue; }
  let file; try { file = read(`lang/${l.code}.json`); } catch { file = { entries: [] }; }
  const byId = new Map(file.entries.map((e) => [e.id, e]));
  if (l.draft_only) for (const e of readAdded(l.code)?.entries || []) byId.set(e.id, e); // text lives in added/ only
  for (const id of Object.keys(guide.tips || {})) if (!byId.has(id)) errors.push(`sounds/${l.code}: tip for unknown phrase ${id}`);
  for (const snd of guide.sounds) for (const ex of snd.examples) {
    const e = byId.get(ex.id);
    if (!e) errors.push(`sounds/${l.code}: "${snd.name}" uses unknown phrase ${ex.id}`);
    else if (ex.mark && !e.target.includes(ex.mark)) errors.push(`sounds/${l.code}: "${ex.mark}" not found in ${ex.id} (${e.target})`);
  }
}

const counts = Object.fromEntries(tiers.map((t) => [t.label, concepts.filter((c) => t.includes.includes(c.priority)).length]));
console.log(`${languages.length} languages, ${concepts.length} concepts, ${scenarios.length} scenarios`);
console.log('Tier sizes:', counts);
console.log(`Words: ${vocab.words.length} · replies: ${replies.length} · drafts per language:`, drafts);
warn.forEach((w) => console.log('warn:', w));
errors.forEach((e) => console.log('ERROR:', e));
process.exit(errors.length ? 1 : 0);
