import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pieceRanges, piecesOf, spokenPiece } from '../js/pieces.js';
import { buildTokens } from '../js/plan.js';

const texts = (t, pron) => piecesOf(t, pron).map((p) => p.text);

test('short phrases, frames and languages without spaces get no pieces', () => {
  assert.deepEqual(pieceRanges('¿Dónde está el baño?'), [], '4 words');
  assert.deepEqual(pieceRanges('Um café com leite, obrigado'), [], '5 words');
  assert.deepEqual(pieceRanges('¿Dónde está la ___ más cercana de aquí?'), [], 'a frame with a blank');
  assert.deepEqual(pieceRanges('バス停 は どこ です か 教えて ください', { noSpaces: true }), []);
  assert.deepEqual(piecesOf('Sim'), []);
});

test('6 to 8 words: two pieces; 9 or more: three; every piece has two words or more', () => {
  assert.equal(pieceRanges('uno dos tres cuatro cinco seis').length, 2);
  assert.equal(pieceRanges('uno dos tres cuatro cinco seis siete ocho').length, 2);
  assert.equal(pieceRanges('uno dos tres cuatro cinco seis siete ocho nueve').length, 3);
  for (let n = 6; n <= 14; n++) {
    const r = pieceRanges(Array.from({ length: n }, (_, i) => `palabra${i}`).join(' '));
    assert.equal(r[0][0], 0);
    assert.equal(r[r.length - 1][1], n, 'covers the whole phrase');
    r.forEach(([a, b], i) => { assert.ok(b - a >= 2, `${n} words, piece ${i}`); if (i) assert.equal(a, r[i - 1][1], 'no gap'); });
  }
});

test('a comma inside the phrase is the cut', () => {
  assert.deepEqual(texts('Un corte de pelo, por favor.'), ['Un corte de pelo,', 'por favor.']);
  assert.deepEqual(texts('Un boleto a la estación de tren, por favor.'), ['Un boleto', 'a la estación de tren,', 'por favor.']);
});

test('a far-off comma does not make a lopsided cut when the middle is clean', () => {
  assert.deepEqual(texts('Llévame a la estación de tren, por favor.'), ['Llévame a la estación', 'de tren, por favor.']);
});

test('a very short word is not left at the end of a piece', () => {
  assert.deepEqual(texts('¿Dónde está la estación de tren?'), ['¿Dónde está', 'la estación de tren?']);
  assert.deepEqual(texts('Perdí la llave de mi habitación.'), ['Perdí la llave', 'de mi habitación.']);
  assert.deepEqual(texts('Je peux payer avec Apple Pay'), ['Je peux payer', 'avec Apple Pay']);
});

test('pieces keep the phrase as written, including a mark standing alone', () => {
  assert.deepEqual(texts('Le prochain part à quelle heure ?'), ['Le prochain part', 'à quelle heure ?']);
  assert.deepEqual(texts('¿ Me lo puedes mostrar en el mapa ?'), ['¿ Me lo puedes', 'mostrar en el mapa ?']);
  const t = 'אני רוצה קפה בלי חלב, בבקשה.';
  assert.equal(texts(t).join(' '), t, 'right-to-left text is only split, never reordered');
});

test('the pronunciation line is cut at the same words, or left whole when it does not line up', () => {
  const ps = piecesOf('¿Dónde está la estación de tren?', 'DOHN-deh ehs-TAH lah ehs-tah-SYOHN deh trehn');
  assert.deepEqual(ps.map((p) => p.pron), ['DOHN-deh ehs-TAH', 'lah ehs-tah-SYOHN deh trehn']);
  assert.deepEqual(piecesOf('¿Dónde está la estación de tren?', 'DOHN-deh ehs-TAH lah').map((p) => p.pron), [null, null]);
});

test('word numbers match the Build it tiles, and the spoken piece has no marks', () => {
  const t = '¿Me das una copa de vino, por favor?';
  const ps = piecesOf(t);
  assert.equal(ps[ps.length - 1].to, buildTokens(t).length);
  assert.deepEqual(buildTokens(t).slice(0, ps[0].to), ['Me', 'das', 'una', 'copa']);
  assert.equal(spokenPiece(t, ps[1].from, ps[1].to), 'de vino, por favor');
});

test('Finish it: the last piece gets a decoy even when it is two words', async () => {
  const { buildTiles } = await import('../js/plan.js');
  assert.equal(buildTiles('del wifi', { decoyFrom: ['Un café, por favor.'] }).length, 2, 'Build it as before');
  const tiles = buildTiles('del wifi', { decoyFrom: ['Un café, por favor.'], decoyAt: 2 });
  assert.equal(tiles.length, 3);
  assert.equal(tiles.filter((t) => t.decoy).length, 1);
});
