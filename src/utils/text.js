// @ts-check
/**
 * Shared text helpers.
 */

// Unicode combining diacritical marks (left behind by NFD normalisation)
const COMBINING_MARKS = /[\u0300-\u036f]/g;

/** Lower-case text without accents: "Élő Mozi" -> "elo mozi". */
function foldText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(COMBINING_MARKS, '');
}

/**
 * Text for title search and comparison: lower-case, no accents, anything other than letters and
 * digits becomes a single space. "A Pál utcai fiúk (1969)!" -> "a pal utcai fiuk 1969"
 */
function normalizeSearchText(str) {
  return foldText(str)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

module.exports = {
  foldText,
  normalizeSearchText
};
