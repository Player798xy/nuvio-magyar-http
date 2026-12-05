// @ts-check
/**
 * Live stream health checker.
 *
 * Probes live TV stream links (built-in channels and the user's own M3U playlists): a link is
 * alive when it answers with a playable HLS/DASH playlist (and the first variant playlist of a
 * master playlist answers too). Results carry the response time, so working links can be sorted
 * by speed and dead ones hidden.
 *
 * - A failed probe is retried once before the link counts as dead.
 * - Alive results are kept for 30 min, dead ones for 10 min.
 * - A periodic sweep (LIVE_CHECK_MINUTES, default 30; LIVE_CHECK=0 disables checking) keeps the
 *   results fresh; it does not run on serverless (Vercel) deployments.
 * - Safety: when most probed links look dead (e.g. the server's own network or region is
 *   blocked), nothing is hidden, links are only sorted.
 */
const { guardedFetch, readLimitedBuffer } = require('./netguard');

const PROBE_TIMEOUT_MS = 6000;
const RETRY_DELAY_MS = 1500;
const ALIVE_TTL_MS = 30 * 60 * 1000;
const DEAD_TTL_MS = 10 * 60 * 1000;
const CONCURRENCY = 6;
const MAX_RESULTS = 3000;
const SAFETY_MIN_SAMPLE = 20;
const SAFETY_DEAD_RATIO = 0.7;

const RESULTS = new Map(); // normUrl -> { status: 'alive'|'dead', ms, checkedAt }
const QUEUE = [];
const QUEUED = new Set();
let running = 0;
// Bumped whenever a link changes between alive and dead; part of the live catalog cache keys
let healthVersion = 0;
let sweepTimer = null;

function isEnabled() {
  return !/^(0|false|no|off)$/i.test(String(process.env.LIVE_CHECK || '1'));
}

function normUrl(url) {
  const raw = String(url || '').trim();
  try {
    const u = new URL(raw);
    if ((u.protocol === 'http:' && u.port === '80') || (u.protocol === 'https:' && u.port === '443')) u.port = '';
    u.hash = '';
    return u.toString().replace(/\/$/, '').toLowerCase();
  } catch (e) {
    return raw.toLowerCase();
  }
}

/** Links that are resolved on demand (player pages, token redirects) cannot be probed directly. */
function isProbeable(url) {
  const u = String(url || '');
  return /^https?:\/\//i.test(u) && !u.includes('redirect.onlinestream.live');
}

async function probeOnce(url, headers = {}) {
  const started = Date.now();
  const signal = AbortSignal.timeout(PROBE_TIMEOUT_MS);
  const reqHeaders = {
    'User-Agent': headers['User-Agent'] || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
    ...(headers.Referer ? { Referer: headers.Referer } : {}),
    ...(headers.Origin ? { Origin: headers.Origin } : {})
  };
  const res = await guardedFetch(url, { signal, headers: reqHeaders });
  const ms = Date.now() - started;
  if (!res.ok) {
    try { await res.body?.cancel(); } catch (e) {}
    return { ok: false, ms };
  }
  const ctype = String(res.headers.get('content-type') || '').toLowerCase();
  const body = (await readLimitedBuffer(res, 256 * 1024, { truncate: true })).toString('utf8');

  if (body.includes('#EXTM3U')) {
    // Master playlist: the first variant must answer as well
    if (body.includes('#EXT-X-STREAM-INF')) {
      const lines = body.split(/\r?\n/).map(l => l.trim());
      const idx = lines.findIndex(l => l.startsWith('#EXT-X-STREAM-INF'));
      const variant = lines.slice(idx + 1).find(l => l && !l.startsWith('#'));
      if (variant) {
        const variantUrl = new URL(variant, url).toString();
        const vRes = await guardedFetch(variantUrl, { signal, headers: reqHeaders });
        const vOk = vRes.ok;
        try { await vRes.body?.cancel(); } catch (e) {}
        return { ok: vOk, ms };
      }
    }
    return { ok: true, ms };
  }
  // DASH manifests and raw MPEG-TS streams
  if (body.includes('<MPD') || /mpegurl|dash\+xml|video\/|mp2t|octet-stream/.test(ctype)) return { ok: true, ms };
  return { ok: false, ms };
}

async function probe(url, headers) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await probeOnce(url, headers);
      if (r.ok) return { status: 'alive', ms: r.ms };
    } catch (e) {}
    if (attempt === 0) await new Promise(r => setTimeout(r, RETRY_DELAY_MS));
  }
  return { status: 'dead', ms: null };
}

function store(key, result) {
  const prev = RESULTS.get(key);
  if (!prev || prev.status !== result.status) healthVersion++;
  RESULTS.delete(key);
  RESULTS.set(key, { ...result, checkedAt: Date.now() });
  while (RESULTS.size > MAX_RESULTS) RESULTS.delete(RESULTS.keys().next().value);
}

function isFresh(entry) {
  if (!entry) return false;
  const ttl = entry.status === 'alive' ? ALIVE_TTL_MS : DEAD_TTL_MS;
  return Date.now() - entry.checkedAt < ttl;
}

function pump() {
  while (running < CONCURRENCY && QUEUE.length > 0) {
    const job = QUEUE.shift();
    running++;
    probe(job.url, job.headers)
      .then(result => store(job.key, result))
      .catch(() => {})
      .finally(() => {
        running--;
        QUEUED.delete(job.key);
        job.resolve();
        pump();
      });
  }
}

/**
 * Queues links for checking (skips fresh results and links already queued).
 * @param {{url: string, headers?: object}[]} items
 * @returns {Promise<void>} resolves when every queued link of this call has been checked
 */
function checkLinks(items) {
  if (!isEnabled()) return Promise.resolve();
  const waits = [];
  for (const item of items || []) {
    if (!item || !isProbeable(item.url)) continue;
    const key = normUrl(item.url);
    if (isFresh(RESULTS.get(key))) continue;
    if (QUEUED.has(key)) {
      const pending = QUEUE.find(j => j.key === key);
      if (pending) waits.push(pending.promise);
      continue;
    }
    QUEUED.add(key);
    let resolve;
    const promise = new Promise(r => { resolve = r; });
    QUEUE.push({ key, url: item.url, headers: item.headers || {}, resolve, promise });
    waits.push(promise);
  }
  pump();
  return Promise.all(waits).then(() => {});
}

/**
 * @param {string} url
 * @returns {{status: 'alive'|'dead'|'unknown'|'checking', ms: number|null}}
 */
function getLinkHealth(url) {
  if (!isEnabled() || !isProbeable(url)) return { status: 'unknown', ms: null };
  const entry = RESULTS.get(normUrl(url));
  if (!entry) return { status: QUEUED.has(normUrl(url)) ? 'checking' : 'unknown', ms: null };
  // Stale results still count until re-checked, but a stale "dead" is treated as unknown
  if (!isFresh(entry) && entry.status === 'dead') return { status: 'unknown', ms: null };
  return { status: entry.status, ms: entry.ms };
}

/** False when most probed links look dead: then the server's own network is the likely cause. */
function hidingAllowed() {
  let alive = 0;
  let dead = 0;
  for (const entry of RESULTS.values()) {
    if (!isFresh(entry)) continue;
    if (entry.status === 'alive') alive++;
    else dead++;
  }
  const total = alive + dead;
  if (total < SAFETY_MIN_SAMPLE) return true;
  return dead / total < SAFETY_DEAD_RATIO;
}

function isDead(url) {
  return getLinkHealth(url).status === 'dead' && hidingAllowed();
}

/**
 * Drops dead links and orders the rest: pinned (official) streams first, then working links by
 * response time, then links without a result in their original order. Demoted links (known
 * throttled backup servers: fast to answer, slow to stream) come after the working ones.
 * @param {object[]} streams - Stremio stream objects
 * @param {(s: object) => boolean} isPinned
 * @param {(s: object) => boolean} isDemoted
 */
function sortAndFilterStreams(streams, isPinned = () => false, isDemoted = () => false) {
  if (!isEnabled() || !Array.isArray(streams)) return streams;
  const canHide = hidingAllowed();
  const rows = streams.map((s, i) => ({ s, i, h: getLinkHealth(s && s.url), pinned: isPinned(s), demoted: isDemoted(s) }));
  const kept = rows.filter(r => r.pinned || !(canHide && r.h.status === 'dead'));
  // Never return nothing just because every link looked dead
  const list = kept.length > 0 ? kept : rows;
  const rank = r => (r.pinned ? 0 : r.h.status === 'dead' ? 4 : r.demoted ? 3 : r.h.status === 'alive' ? 1 : 2);
  list.sort((a, b) => rank(a) - rank(b) || (rank(a) === 1 ? a.h.ms - b.h.ms : 0) || a.i - b.i);
  return list.map(r => {
    if (r.h.status !== 'alive' || r.h.ms == null || !r.s.title) return r.s;
    return { ...r.s, title: `${r.s.title}\n⚡ Válaszidő: ${r.h.ms} ms` };
  });
}

/**
 * Counts link states for a set of links (configurator summary).
 */
function summarizeLinks(urls) {
  const out = { alive: 0, dead: 0, unknown: 0, checking: 0 };
  for (const url of urls) {
    const st = getLinkHealth(url).status;
    out[st] = (out[st] || 0) + 1;
  }
  return out;
}

/**
 * Starts the periodic sweep. collectFn returns the links to check: [{url, headers}].
 */
function startSweep(collectFn) {
  if (sweepTimer || !isEnabled() || process.env.VERCEL) return;
  const minutes = Math.max(5, parseInt(process.env.LIVE_CHECK_MINUTES || '30', 10) || 30);
  const run = () => {
    let items = [];
    try { items = collectFn() || []; } catch (e) {}
    checkLinks(items).catch(() => {});
  };
  setTimeout(run, 30 * 1000).unref();
  sweepTimer = setInterval(run, minutes * 60 * 1000);
  sweepTimer.unref();
}

function getHealthVersion() {
  return healthVersion;
}

module.exports = {
  getHealthVersion,
  checkLinks,
  getLinkHealth,
  isDead,
  hidingAllowed,
  sortAndFilterStreams,
  summarizeLinks,
  startSweep,
  isProbeable,
  _internal: { RESULTS, store, normUrl }
};
