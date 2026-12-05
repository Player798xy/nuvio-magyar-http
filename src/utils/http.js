// @ts-check
/**
 * Outbound HTTP policy in one place: a drop-in replacement for the global fetch().
 *
 * - Every request gets a timeout (DEFAULT_TIMEOUT_MS) unless the caller passes its own signal.
 * - TMDB GET requests are retried once on 429 / 5xx / network errors (honouring Retry-After,
 *   at most RETRY_MAX_DELAY_MS) - TMDB rate-limits bursts such as catalog warm-ups.
 * - Everything else is passed through unchanged (scrapers set their own site-specific headers).
 */
const log = require('./logger');

const DEFAULT_TIMEOUT_MS = 10 * 1000;
const RETRY_STATUSES = new Set([429, 500, 502, 503, 504]);
const RETRY_BASE_DELAY_MS = 400;
const RETRY_MAX_DELAY_MS = 2000;
const RETRY_HOSTS = new Set(['api.themoviedb.org']);

const BROWSER_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

const nativeFetch = globalThis.fetch;

function hostOf(input) {
  try {
    return new URL(typeof input === 'string' ? input : input.url).hostname;
  } catch (e) {
    return '';
  }
}

function retryDelayMs(res) {
  const header = res && res.headers && res.headers.get('retry-after');
  const seconds = header ? Number(header) : NaN;
  if (!isNaN(seconds) && seconds >= 0) return Math.min(seconds * 1000, RETRY_MAX_DELAY_MS);
  return RETRY_BASE_DELAY_MS;
}

const sleep = (ms, signal) => new Promise((resolve, reject) => {
  if (signal && signal.aborted) return reject(signal.reason);
  const t = setTimeout(resolve, ms);
  if (signal) signal.addEventListener('abort', () => { clearTimeout(t); reject(signal.reason); }, { once: true });
});

/**
 * fetch() with the policy above. Same arguments and result as the global fetch.
 * @param {string | URL | Request} input
 * @param {RequestInit} [init]
 * @returns {Promise<Response>}
 */
async function fetch(input, init = {}) {
  const options = { ...init };
  if (!options.signal) options.signal = AbortSignal.timeout(DEFAULT_TIMEOUT_MS);

  const method = String(options.method || 'GET').toUpperCase();
  const retryable = method === 'GET' && RETRY_HOSTS.has(hostOf(input));
  if (!retryable) return nativeFetch(input, options);

  try {
    const res = await nativeFetch(input, options);
    if (!RETRY_STATUSES.has(res.status)) return res;
    const delay = retryDelayMs(res);
    try { await res.body?.cancel(); } catch (e) {}
    log.debug(`[HTTP] ${hostOf(input)} answered ${res.status}, retrying in ${delay} ms`);
    await sleep(delay, options.signal);
  } catch (err) {
    if (options.signal.aborted) throw err; // timeout / caller abort: no retry
    log.debug(`[HTTP] ${hostOf(input)} request failed (${err.message}), retrying`);
    await sleep(RETRY_BASE_DELAY_MS, options.signal);
  }
  return nativeFetch(input, options);
}

module.exports = {
  fetch,
  _internal: { RETRY_HOSTS },
  BROWSER_USER_AGENT,
  DEFAULT_TIMEOUT_MS
};
