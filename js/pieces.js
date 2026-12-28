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
