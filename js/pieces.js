// Long phrases in pieces (ADR 0003): where to cut a long phrase so it can be learned one piece at
// a time. One rule for every language written with spaces between words; nothing here knows any
// grammar, and no language text is written: a piece is always some of the phrase's own words.
//
// The rule:
//   - 6 words or more gets pieces: two for 6 to 8 words, three for 9 or more
//   - a cut right after a comma (or other mark inside the phrase) is preferred
//   - otherwise near the middle, never leaving a very short word ("el", "de", "à") at the end of a
//     piece: it belongs with the word after it
//   - every piece has at least two words
// No DOM here, so it can be tested in Node. Word i matches js/karaoke.js displayWords.

import { displayWords } from './karaoke.js';

export const PIECES = { min: 6, three: 9, shortWord: 3 };

const MARK_END = /[,;:.!?…،؛。、]["»”’)]*$/u;
const LETTER = /[\p{L}\p{N}]/u;
const letters = (w) => w.replace(/[^\p{L}\p{N}]/gu, '');

// The cost of cutting before word c, when the ideal spot is `ideal`.
function cutCost(words, c, ideal) {
  const before = words[c - 1];
  let cost = Math.abs(c - ideal);
  if (MARK_END.test(before)) cost -= 1.5;                                   // a pause is already there
  else if ([...letters(before)].length <= PIECES.shortWord) cost += 1.6;   // "…de | la" leaves "de" hanging
  return cost;
}

// Where the pieces start and end, as [from, to) word ranges: [[0, 3], [3, 7]]. Empty when the
// phrase is short, has a blank to fill (a frame), or is written without spaces.
export function pieceRanges(target, { noSpaces = false } = {}) {
  if (noSpaces || /_{2,}/.test(String(target))) return [];
  const words = displayWords(target);
  const n = words.length;
  if (n < PIECES.min) return [];
  if (n < PIECES.three) {
    let best = 2;
    let bestCost = Infinity;
    for (let c = 2; c <= n - 2; c++) {
      const cost = cutCost(words, c, n / 2);
      if (cost < bestCost) { best = c; bestCost = cost; }
    }
    return [[0, best], [best, n]];
  }
  let best = [3, 6];
  let bestCost = Infinity;
  for (let a = 2; a <= n - 4; a++) {
    for (let b = a + 2; b <= n - 2; b++) {
      const cost = cutCost(words, a, n / 3) + cutCost(words, b, (2 * n) / 3);
      if (cost < bestCost) { best = [a, b]; bestCost = cost; }
    }
  }
  return [[0, best[0]], [best[0], best[1]], [best[1], n]];
}

// The pieces of a phrase: [{ from, to, text, pron }]. `text` is the piece as written, marks and
// all (a mark standing alone, like the French " ?", stays with the word before it). `pron` is that
// piece of the pronunciation line, when the line has one word per written word (otherwise null and
// the line is shown whole).
export function piecesOf(target, pron = '', opts = {}) {
  const ranges = pieceRanges(target, opts);
  if (!ranges.length) return [];
  const written = []; // per word, how it is written
  for (const t of String(target).split(/\s+/).filter(Boolean)) {
    if (LETTER.test(t)) written.push(written.lead ? `${written.lead} ${t}` : t), written.lead = '';
    else if (written.length) written[written.length - 1] += ` ${t}`;
    else written.lead = written.lead ? `${written.lead} ${t}` : t;
  }
  const said = String(pron || '').split(/\s+/).filter(Boolean);
  const lined = said.length === written.length;
  return ranges.map(([from, to]) => ({
    from, to,
    text: written.slice(from, to).join(' '),
    pron: lined ? said.slice(from, to).join(' ') : null,
  }));
}

// What the phone's voice is given for a piece: its words, without the marks at either end (a comma
// inside stays: it is a pause).
export const spokenPiece = (target, from, to) => displayWords(target).slice(from, to).join(' ')
  .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/* ---------- Fill the gap (ADR 0004): one word hidden, pick the block that fills it ---------- */

// Which word to hide: the longest one, and the later one when two are equally long, so it is
// usually a word that carries meaning rather than "el" or "de". Words the language's phrases use
// again and again (`common`: "por", "favor", "puedo") are passed over when there is another, so
// "Un café, por favor" hides "café". -1 when there is nothing to ask: one word, a frame with a
// blank, or a language written without spaces.
export function gapIndex(target, { noSpaces = false, common = null } = {}) {
  if (noSpaces || /_{2,}/.test(String(target))) return -1;
  const words = displayWords(target);
  if (words.length < 2) return -1;
  const pick = (ok) => {
    let best = -1;
    let len = 0;
    words.forEach((w, i) => { const n = [...letters(w)].length; if (ok(w) && n >= len) { best = i; len = n; } });
    return best;
  };
  const rare = common ? pick((w) => !common.has(plain(w))) : -1;
  return rare >= 0 ? rare : pick(() => true);
}

// The words that `min` or more of a language's phrases use (each phrase counts a word once).
export function commonWords(targets, min = 5) {
  const count = new Map();
  for (const t of targets) for (const k of new Set(displayWords(t).map(plain))) count.set(k, (count.get(k) || 0) + 1);
  return new Set([...count].filter(([k, n]) => k && n >= min).map(([k]) => k));
}

const plain = (w) => letters(w).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
function editDistance(a, b) {
  const x = [...a];
  const y = [...b];
  let row = y.map((_, j) => j + 1);
  for (let i = 0; i < x.length; i++) {
    let prev = i;
    const next = [];
    for (let j = 0; j < y.length; j++) {
      const v = Math.min((j ? next[j - 1] : i + 1) + 1, row[j] + 1, prev + (x[i] === y[j] ? 0 : 1));
      prev = row[j];
      next.push(v);
    }
    row = next;
  }
  return y.length ? row[y.length - 1] : x.length;
}
// Too close to the answer to be offered as a wrong block: the same word, or one that differs by a
// letter or two ("está" beside "estás" could be right too, and the app can't tell).
export const tooClose = (answer, word) => {
  const a = plain(answer);
  const b = plain(word);
  return a === b || editDistance(a, b) <= 2;
};

// The blocks to choose from: the hidden word and up to `n` wrong ones from other phrases' words.
// Never a near-twin of the answer, never a word that is already in the phrase, no repeats.
export function gapBlocks(answer, phraseWords, otherWords, { n = 2, rand = Math.random } = {}) {
  const taken = new Set(phraseWords.map(plain));
  const pool = [];
  for (const w of otherWords) {
    const k = plain(w);
    if (!k || taken.has(k) || tooClose(answer, w)) continue;
    taken.add(k);
    pool.push(w);
  }
  // A capital letter must not give the answer away: wrong blocks start the way the answer does.
  const first = [...answer].find((c) => LETTER.test(c)) || '';
  const upper = first !== first.toLowerCase();
  const cased = (w) => w.replace(/[\p{L}]/u, (c) => (upper ? c.toUpperCase() : c.toLowerCase()));
  const blocks = [{ id: 'ok', text: answer, ok: true }];
  for (let i = 0; i < n && pool.length; i++) blocks.push({ id: `no${i}`, text: cased(pool.splice(Math.floor(rand() * pool.length), 1)[0]), ok: false });
  for (let i = blocks.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [blocks[i], blocks[j]] = [blocks[j], blocks[i]]; }
  return blocks;
}
