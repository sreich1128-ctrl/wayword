import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gapIndex, gapBlocks, tooClose, commonWords } from '../js/pieces.js';
import { buildTokens } from '../js/plan.js';

const hidden = (t) => buildTokens(t)[gapIndex(t)];

test('the longest word is hidden; the later one when two are equally long', () => {
  assert.equal(hidden('¿Cómo estás?'), 'estás');
  assert.equal(hidden('Buenos días'), 'Buenos');
  assert.equal(hidden('¿Dónde está el baño?'), 'Dónde');
  assert.equal(hidden('Una mesa para dos'), 'para', 'mesa and para tie: the later one');
  assert.equal(hidden('¿Dónde está la estación de tren?'), 'estación');
});

test('marks around a word do not count as letters', () => {
  assert.equal(hidden('¿Qué tal?'), 'tal', '"¿Qué" is three letters, like "tal?": the later one');
  assert.equal(hidden('Quelle heure est-il ?'), 'Quelle');
});

test('nothing to ask: one word, a frame with a blank, no spaces between words', () => {
  assert.equal(gapIndex('Hola'), -1);
  assert.equal(gapIndex('¿Dónde está ___?'), -1);
  assert.equal(gapIndex('バス停 は どこ', { noSpaces: true }), -1);
});

test('right-to-left and other scripts work the same way', () => {
  assert.equal(hidden('איפה השירותים?'), 'השירותים');
  assert.equal(hidden('Где аптека?'), 'аптека');
});

test('a near-twin of the answer is never a wrong block', () => {
  assert.equal(tooClose('estás', 'está'), true);
  assert.equal(tooClose('estás', 'Estas'), true, 'accents and capitals do not make it different');
  assert.equal(tooClose('estás', 'estoy'), true, 'two letters apart');
  assert.equal(tooClose('estás', 'tienes'), false);
  for (let i = 0; i < 30; i++) {
    const blocks = gapBlocks('estás', ['Cómo', 'estás'], ['está', 'Estas', 'cómo', 'tienes', 'baño', 'gracias', 'tienes']);
    assert.equal(blocks.length, 3);
    assert.equal(blocks.filter((b) => b.ok).length, 1);
    assert.deepEqual(blocks.filter((b) => !b.ok).map((b) => b.text).sort(), ['baño', 'gracias', 'tienes'].filter((w) => blocks.some((b) => b.text === w)).sort());
    for (const b of blocks.filter((x) => !x.ok)) assert.ok(['tienes', 'baño', 'gracias'].includes(b.text), b.text);
    assert.equal(new Set(blocks.map((b) => b.text)).size, 3, 'no repeats');
  }
});

test('fewer wrong blocks when the other phrases have little to offer; the answer is always there', () => {
  const blocks = gapBlocks('estás', ['Cómo', 'estás'], ['está', 'baño']);
  assert.deepEqual(blocks.map((b) => b.text).sort(), ['baño', 'estás']);
  assert.deepEqual(gapBlocks('estás', ['Cómo', 'estás'], []).map((b) => b.ok), [true]);
});

test('the blocks are shuffled', () => {
  const firsts = new Set();
  for (let i = 0; i < 60; i++) firsts.add(gapBlocks('estás', ['Cómo', 'estás'], ['tienes', 'baño'])[0].text);
  assert.equal(firsts.size, 3);
});

test('everyday filler words are passed over when the phrase has another word', () => {
  const phrases = ['Un café, por favor.', 'Agua, por favor.', 'La cuenta, por favor.', 'La carta, por favor.', 'Otro, por favor.', 'Por favor'];
  const common = commonWords(phrases);
  assert.deepEqual([...common].sort(), ['favor', 'por']);
  const pick = (t) => buildTokens(t)[gapIndex(t, { common })];
  assert.equal(pick('Un café, por favor.'), 'café');
  assert.equal(pick('La cuenta, por favor.'), 'cuenta');
  assert.equal(pick('Por favor'), 'favor', 'only filler words: the longest, as before');
});

test('wrong blocks start with a capital only when the answer does', () => {
  assert.deepEqual(gapBlocks('Buenos', ['Buenos', 'días'], ['tienes', 'baño']).map((b) => b.text).sort(), ['Baño', 'Buenos', 'Tienes']);
  assert.deepEqual(gapBlocks('estás', ['Cómo', 'estás'], ['Tienes', 'Baño']).map((b) => b.text).sort(), ['baño', 'estás', 'tienes']);
  assert.deepEqual(gapBlocks('השירותים', ['איפה', 'השירותים'], ['בבקשה']).map((b) => b.text).sort(), ['בבקשה', 'השירותים'].sort());
});
