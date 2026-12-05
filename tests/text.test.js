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

test('logger drops messages below LOG_LEVEL', () => {
  const log = require('../src/utils/logger');
  const seen = [];
  const orig = { log: console.log, warn: console.warn, error: console.error };
  console.log = (...a) => seen.push(['log', ...a]);
  console.warn = (...a) => seen.push(['warn', ...a]);
  console.error = (...a) => seen.push(['error', ...a]);
  const saved = process.env.LOG_LEVEL;
  try {
    process.env.LOG_LEVEL = 'warn';
    log.debug('d'); log.info('i'); log.warn('w'); log.error('e');
    process.env.LOG_LEVEL = 'debug';
    log.debug('d2');
  } finally {
    Object.assign(console, orig);
    if (saved === undefined) delete process.env.LOG_LEVEL; else process.env.LOG_LEVEL = saved;
  }
  assert.deepEqual(seen, [['warn', 'w'], ['error', 'e'], ['log', 'd2']]);
});
