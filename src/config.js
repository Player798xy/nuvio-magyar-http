// @ts-check
/**
 * Central runtime configuration read from environment variables.
 *
 * Secrets (API keys) live only in the environment, never in the source code.
 */

const TMDB_API_KEY = String(process.env.TMDB_API_KEY || '').trim();
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';

/** True when a TMDB API key is configured (TMDB-based catalogs, search and metadata work). */
function hasTmdbKey() {
  return TMDB_API_KEY.length > 0;
}

let tmdbWarningShown = false;

/** Logs once that TMDB features are disabled because no key is configured. */
function warnIfTmdbKeyMissing(warn = require('./utils/logger').warn) {
  if (hasTmdbKey() || tmdbWarningShown) return;
  tmdbWarningShown = true;
  warn('[Config] TMDB_API_KEY nincs beállítva: a TMDB-alapú film/sorozat katalógusok, keresés és adatlapok nem működnek. ' +
    'Ingyenes kulcs: https://www.themoviedb.org/settings/api');
}

module.exports = {
  TMDB_API_KEY,
  TMDB_BASE_URL,
  hasTmdbKey,
  warnIfTmdbKeyMissing
};
