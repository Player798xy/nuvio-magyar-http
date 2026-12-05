/**
 * Shared text helpers (src/utils/text.js).
 * Run: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { foldText, normalizeSearchText } = require('../src/utils/text');

test('foldText lower-cases and removes accents', () => {
  assert.equal(foldText('Élő Mozi ŐŰ'), 'elo mozi ou');
  assert.equal(foldText(null), '');
  assert.equal(foldText(12), '12');
});

test('normalizeSearchText keeps letters and digits separated by single spaces', () => {
  assert.equal(normalizeSearchText('A Pál utcai fiúk (1969)!'), 'a pal utcai fiuk 1969');
  assert.equal(normalizeSearchText('  Dűne:   Második rész  '), 'dune masodik resz');
  assert.equal(normalizeSearchText('Deadpool & Rozsomák'), 'deadpool rozsomak');
  assert.equal(normalizeSearchText(''), '');
  assert.equal(normalizeSearchText(undefined), '');
});
