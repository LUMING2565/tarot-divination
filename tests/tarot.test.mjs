import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { deck, spreads, categories, shuffleDeck, pickCard, validateReading, readingContext, localInterpretation } from '../src/tarot/index.js';

test('78 distinct RWS cards have local imagery and complete knowledge fields', async () => {
  assert.equal(deck.length, 78);
  assert.equal(new Set(deck.map(({ id }) => id)).size, 78);
  assert.equal(deck.filter(({ arcana }) => arcana === 'major').length, 22);
  assert.equal(deck.filter(({ arcana }) => arcana === 'minor').length, 56);
  assert.equal(new Set(deck.map(({ image }) => image)).size, 78);
  for (const suit of ['wands', 'cups', 'swords', 'pentacles']) assert.equal(deck.filter((card) => card.suit === suit).length, 14);
  for (const card of deck) {
    for (const field of ['id', 'name', 'en', 'rank', 'element', 'scene', 'numerology', 'action']) assert.ok(card[field], card.id + ': ' + field);
    assert.ok(card.symbols.length);
    await access(new URL('../public/' + card.image, import.meta.url));
    for (const orientation of [card.upright, card.reversed]) {
      assert.ok(orientation.keywords.length);
      assert.ok(orientation.meaning);
    }
    assert.notEqual(card.upright.meaning, card.reversed.meaning);
    for (const domain of ['love', 'career', 'study', 'relationships', 'growth']) assert.ok(card.domains[domain]);
  }
});

test('shuffled decks contain unique picks, fixed orientations, and varying orders', () => {
  const first = shuffleDeck();
  const second = shuffleDeck();
  assert.equal(new Set(first.map(({ id }) => id)).size, 78);
  assert.notDeepEqual(first.map(({ id }) => id), second.map(({ id }) => id));
  const pick = pickCard(first, 4, 0);
  assert.deepEqual(pick, pickCard(first, 4, 0));
  assert.strictEqual(typeof pick.reversed, 'boolean');
  assert.throws(() => pickCard(first, 100, 0), /抽牌位置/);
});

test('all six spreads preserve orientation and position across local interpretation', () => {
  assert.deepEqual(spreads.map((spread) => spread.positions.length), [1, 3, 3, 5, 7, 10]);
  assert.equal(categories.length, 7);
  for (const spread of spreads) {
    const reading = {
      question: '怎样安排这周的复习？',
      category: 'study',
      spreadId: spread.id,
      cards: spread.positions.map((_, index) => ({ id: deck[index].id, reversed: index % 2 === 0 })),
    };
    assert.deepEqual(validateReading(reading), reading);
    const context = readingContext(reading);
    assert.deepEqual(context.cards.map(({ position }) => position), spread.positions);
    assert.equal(context.cards[0].meaning.meaning, deck[0].reversed.meaning);
    if (context.cards.length > 1) assert.equal(context.cards[1].meaning.meaning, deck[1].upright.meaning);
    const result = localInterpretation(reading);
    assert.equal(result.cards.length, spread.positions.length);
    assert.match(result.cards[0].connection, /这周的复习/);
    assert.ok(result.overview.theme && result.relationships.length && result.specialized.length && result.actions.now && result.summary);
  }
});

test('invalid counts, duplicate IDs, and forged orientation are rejected', () => {
  const card = { id: deck[0].id, reversed: false };
  const request = { question: '', category: 'daily', spreadId: 'three', cards: [card, card, card] };
  assert.throws(() => validateReading(request));
  assert.throws(() => validateReading({ ...request, cards: [card] }));
  assert.throws(() => validateReading({ ...request, spreadId: 'single', cards: [{ ...card, reversed: 'false' }] }));
});