/**
 * Live Hungarian TV EPG (Electronic Program Guide) via Port.hu JSON API.
 * Fetches channel schedules lazily per channel and caches daily timetables in memory
 * so "Now Playing" / "Up Next" is computed in real-time with minimal network calls.
 */

const INIT_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const SCHEDULE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_SCHEDULE_CACHE = 200;
const INIT_TIMEOUT_MS = 8000;
const SCHEDULE_TIMEOUT_MS = 8000;
const BULK_TIMEOUT_MS = 25000;

// port.hu refuses some consumer ISP ranges at TCP level, so an outbound proxy
// may be required. Only the port.hu requests go through it: relay, health
// probes and stream playback keep using the direct route.
const EPG_PROXY_URL = String(
  process.env.EPG_PROXY_URL || process.env.HTTPS_PROXY || process.env.https_proxy || ''
).trim();
const EPG_RETRY_MS = Math.min(
  Math.max(Number(process.env.EPG_RETRY_MS) || 5 * 60 * 1000, 30 * 1000),
  60 * 60 * 1000
);
// port.hu throttles bursts, so schedule requests are paced (~12/s by default)
// even when the guide fans out across channels.
const EPG_REQUEST_GAP_MS = (() => {
  const raw = Number(process.env.EPG_REQUEST_GAP_MS);
  const gap = Number.isFinite(raw) ? Math.max(raw, 0) : 80;
  return Math.min(gap, 2000);
})();
const EPG_MAX_CONSECUTIVE_FAILURES = 3;
// tvapi accepts repeated channel_id[] params, so a whole category can be
// fetched in a handful of requests instead of one per channel.
const SCHEDULE_BATCH_SIZE = (() => {
  const raw = Number(process.env.EPG_BATCH_SIZE);
  const size = Number.isFinite(raw) ? raw : 12;
  return Math.min(Math.max(size, 1), 30);
})();

const { ProxyAgent } = (() => {
  try { return require('undici'); } catch (e) { return {}; }
})();

const proxyAgent = EPG_PROXY_URL && ProxyAgent ? new ProxyAgent(EPG_PROXY_URL) : null;

const providerState = {
  available: true,
  lastError: null,
  unavailableUntil: 0,
  lastAttemptAt: 0,
  consecutiveFailures: 0
};

let portChannelsCache = { ts: 0, list: [], byNorm: new Map() };
let inflightPortInit = null;
const channelScheduleCache = new Map();
const inflightSchedules = new Map();

function providerReady() {
  return Date.now() >= providerState.unavailableUntil;
}

function markProviderUp() {
  providerState.consecutiveFailures = 0;
  // Requests already in flight when a 429 lands must not cancel the backoff.
  if (Date.now() < providerState.unavailableUntil) return;
  providerState.available = true;
  providerState.lastError = null;
  providerState.unavailableUntil = 0;
}

function markProviderDown(error, retryMs = EPG_RETRY_MS) {
  const waitMs = Math.min(Math.max(Number(retryMs) || EPG_RETRY_MS, 30 * 1000), 60 * 60 * 1000);
  providerState.available = false;
  providerState.lastError = String(error || 'port.hu nem elérhető');
  providerState.unavailableUntil = Date.now() + waitMs;
  providerState.consecutiveFailures = 0;
  console.warn(`[epg] port.hu nem elérhető (${providerState.lastError}) — ${Math.round(waitMs / 1000)}s szünet`);
}

function noteScheduleFailure(error) {
  providerState.consecutiveFailures += 1;
  if (providerState.consecutiveFailures >= EPG_MAX_CONSECUTIVE_FAILURES) {
    markProviderDown(error);
  }
}

function getEpgProviderStatus() {
  const ready = providerReady();
  return {
    provider: 'port.hu',
    proxy: Boolean(proxyAgent),
    available: ready,
    lastError: providerState.lastError,
    retryAt: ready ? null : (providerState.unavailableUntil || null),
    retryMs: EPG_RETRY_MS
  };
}

async function portFetch(url, timeoutMs) {
  return fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
    signal: AbortSignal.timeout(timeoutMs),
    ...(proxyAgent ? { dispatcher: proxyAgent } : {})
  });
}

let nextRequestAt = 0;

/** Spaces port.hu calls out so a 162-channel crawl does not trip the 429 limiter. */
async function pacePortRequests() {
  if (!EPG_REQUEST_GAP_MS) return;
  const now = Date.now();
  const wait = Math.max(0, nextRequestAt - now);
  nextRequestAt = Math.max(now, nextRequestAt) + EPG_REQUEST_GAP_MS;
  if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
}

function retryAfterMs(res) {
  const value = Number(res.headers.get('retry-after'));
  return Number.isFinite(value) && value > 0 ? value * 1000 : 0;
}

const CHANNEL_ALIASES = {
  'duna': ['duna televizio', 'duna tv'],
  'duna world / m4 sport+': ['duna world', 'm4 sport+'],
  'duna world': ['duna world'],
  'm1 hirado': ['m1'],
  'm2 gyerek & petofi tv': ['m2 / petofi tv', 'm2'],
  'm4 sport+': ['m4 sport+', 'duna world'],
  'cool tv': ['cool'],
  'rtl ii': ['rtl ketto'],
  'rtl 2': ['rtl ketto'],
  'rtl kettő': ['rtl ketto'],
  'rtl iii': ['rtl harom'],
  'rtl 3': ['rtl harom'],
  'super tv2': ['supertv2'],
  'sport 1': ['sport1'],
  'sport 2': ['sport2'],
  'spiler 1': ['spiler1 tv'],
  'spiler1': ['spiler1 tv'],
  'spiler 2': ['spiler2 tv'],
  'spiler2': ['spiler2 tv'],
  'match 4': ['match4'],
  'arena 4': ['arena4'],
  'atv spirit': ['atv extra'],
  'nat geo': ['national geographic'],
  'nat geo wild': ['national geographic wild'],
  'discovery': ['discovery channel'],
  'life tv': ['lifetv'],
  'ozone tv': ['ozonetv'],
  'pax tv': ['pax tv'],
  'tv2 sef': ['tv2 sef'],
  'comedy central': ['comedy central'],
  'film cafe': ['filmcafe'],
  'film plusz': ['film+'],
  'mozi plusz': ['mozi+'],
  'kecskemeti tv': ['kecskemeti televizio'],
  'szeged tv': ['szeged televizio'],
  'balaton tv': ['balaton televizio'],
  'fecske tv': ['fecske tv']
};

function normalizeChannelName(name) {
  return String(name || '')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s*Élő$/i, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9+/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactKey(norm) {
  return norm.replace(/\s+/g, '');
}

async function ensurePortChannelsLoaded() {
  if (portChannelsCache.list.length > 0 && Date.now() - portChannelsCache.ts < INIT_CACHE_TTL_MS) {
    return portChannelsCache;
  }
  if (inflightPortInit) return inflightPortInit;
  // A refused/unreachable port.hu must not be retried for every channel.
  if (!providerReady()) return portChannelsCache;

  inflightPortInit = (async () => {
    providerState.lastAttemptAt = Date.now();
    try {
      await pacePortRequests();
      const res = await portFetch('https://port.hu/tvapi/init', INIT_TIMEOUT_MS);
      if (!res.ok) {
        markProviderDown(`HTTP ${res.status}`, res.status === 429 ? retryAfterMs(res) : undefined);
        return portChannelsCache;
      }
      const data = await res.json();
      const list = Array.isArray(data?.channels) ? data.channels : [];
      const byNorm = new Map();

      for (const ch of list) {
        if (!ch?.id || !ch?.name) continue;
        const norm = normalizeChannelName(ch.name);
        if (norm && !byNorm.has(norm)) byNorm.set(norm, ch.id);
        const cmp = compactKey(norm);
        if (cmp && !byNorm.has(cmp)) byNorm.set(cmp, ch.id);
      }

      if (list.length > 0) {
        portChannelsCache = { ts: Date.now(), list, byNorm };
        markProviderUp();
      } else {
        markProviderDown('üres csatornalista');
      }
    } catch (error) {
      markProviderDown(error && error.name === 'TimeoutError' ? 'időtúllépés' : (error && error.message));
    }
    return portChannelsCache;
  })();

  try {
    return await inflightPortInit;
  } finally {
    inflightPortInit = null;
  }
}

async function resolvePortChannelId(channelName, channelId = '') {
  if (!providerReady() && portChannelsCache.list.length === 0) return null;
  const { byNorm } = await ensurePortChannelsLoaded();
  if (byNorm.size === 0) return null;

  // Special static overrides for MTVA live IDs
  const lowerId = String(channelId || '').toLowerCase();
  if (lowerId.includes('mediaklikk-live-m1') || lowerId.endsWith('-m1')) return 'tvchannel-1';
  if (lowerId.includes('mediaklikk-live-m2') || lowerId.endsWith('-m2')) return 'tvchannel-2';
  if (lowerId.includes('mediaklikk-live-duna') && !lowerId.includes('world')) return 'tvchannel-6';
  if (lowerId.includes('mediaklikk-live-dunaworld')) return 'tvchannel-103';
  if (lowerId.includes('mediaklikk-live-m5')) return 'tvchannel-301';

  const norm = normalizeChannelName(channelName);
  const candidates = [norm, compactKey(norm)];

  const aliases = CHANNEL_ALIASES[norm] || [];
  for (const a of aliases) {
    candidates.push(a, compactKey(a));
  }

  // Fallback without trailing "tv" / "hd"
  const stripped = norm.replace(/\b(tv|hd|magyarorszag)\b/g, '').replace(/\s+/g, ' ').trim();
  if (stripped && stripped.length >= 2) {
    candidates.push(stripped, compactKey(stripped));
  }

  for (const c of candidates) {
    if (byNorm.has(c)) return byNorm.get(c);
  }
  return null;
}

function getBudapestDateStrings() {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Budapest',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const todayStr = fmt.format(now);
  const tomorrowStr = fmt.format(new Date(now.getTime() + 24 * 3600 * 1000));
  return { todayStr, tomorrowStr };
}

function formatHm(isoStr) {
  if (!isoStr) return '';
  const m = String(isoStr).match(/T(\d{2}:\d{2})/);
  return m ? m[1] : '';
}

function parsePrograms(rawPrograms) {
  return rawPrograms
    .map(p => ({
      title: String(p.title || '').trim(),
      episodeTitle: p.episode_title ? String(p.episode_title).trim() : '',
      shortDesc: p.short_description ? String(p.short_description).trim() : '',
      startMs: Date.parse(p.start_datetime),
      endMs: Date.parse(p.end_datetime),
      startHm: formatHm(p.start_datetime),
      endHm: formatHm(p.end_datetime)
    }))
    .filter(p => p.title && !isNaN(p.startMs) && !isNaN(p.endMs))
    .sort((a, b) => a.startMs - b.startMs);
}

/** Flattens the tvapi response (date buckets → channels → programs) into id → programs. */
function programsByChannelId(data) {
  const map = new Map();
  for (const val of Object.values(data || {})) {
    const chList = Array.isArray(val?.channels) ? val.channels : [];
    for (const chObj of chList) {
      if (!chObj || !chObj.id || !Array.isArray(chObj.programs)) continue;
      const list = map.get(chObj.id) || [];
      list.push(...chObj.programs);
      map.set(chObj.id, list);
    }
  }
  return map;
}

function scheduleCacheValid(portId, todayStr) {
  const cached = channelScheduleCache.get(portId);
  return Boolean(cached && cached.dayStr === todayStr && Date.now() - cached.ts < SCHEDULE_CACHE_TTL_MS);
}

function cacheSchedule(portId, dayStr, programs) {
  if (channelScheduleCache.size >= MAX_SCHEDULE_CACHE) {
    const firstKey = channelScheduleCache.keys().next().value;
    if (firstKey !== undefined) channelScheduleCache.delete(firstKey);
  }
  channelScheduleCache.set(portId, { ts: Date.now(), dayStr, programs });
}

async function fetchChannelSchedule(portId) {
  const { todayStr, tomorrowStr } = getBudapestDateStrings();
  const cached = channelScheduleCache.get(portId);
  if (cached && cached.dayStr === todayStr && Date.now() - cached.ts < SCHEDULE_CACHE_TTL_MS) {
    return cached.programs;
  }

  const inflightKey = `${portId}:${todayStr}`;
  if (inflightSchedules.has(inflightKey)) {
    return inflightSchedules.get(inflightKey);
  }

  const fetchPromise = (async () => {
    if (!providerReady()) return cached ? cached.programs : [];
    try {
      const url = `https://port.hu/tvapi?channel_id[]=${encodeURIComponent(portId)}&i_datetime_from=${todayStr}&i_datetime_to=${tomorrowStr}`;
      await pacePortRequests();
      const res = await portFetch(url, SCHEDULE_TIMEOUT_MS);
      if (!res.ok) {
        noteScheduleFailure(`HTTP ${res.status}`);
        if (res.status === 429) markProviderDown('HTTP 429', retryAfterMs(res) || undefined);
        return cached ? cached.programs : [];
      }
      const data = await res.json();
      const parsed = parsePrograms(programsByChannelId(data).get(portId) || []);

      cacheSchedule(portId, todayStr, parsed);
      markProviderUp();
      return parsed;
    } catch (error) {
      noteScheduleFailure(error && error.name === 'TimeoutError' ? 'időtúllépés' : (error && error.message));
      return cached ? cached.programs : [];
    }
  })();

  inflightSchedules.set(inflightKey, fetchPromise);
  try {
    return await fetchPromise;
  } finally {
    inflightSchedules.delete(inflightKey);
  }
}

/**
 * One tvapi call for up to SCHEDULE_BATCH_SIZE channels. Populates the same
 * per-channel cache the single-channel path uses, so callers never notice.
 */
async function fetchScheduleBatch(portIds) {
  const { todayStr, tomorrowStr } = getBudapestDateStrings();
  const missing = (portIds || []).filter(id => !scheduleCacheValid(id, todayStr));
  if (!missing.length || !providerReady()) return;

  const params = missing.map(id => `channel_id[]=${encodeURIComponent(id)}`).join('&');
  try {
    await pacePortRequests();
    const res = await portFetch(
      `https://port.hu/tvapi?${params}&i_datetime_from=${todayStr}&i_datetime_to=${tomorrowStr}`,
      BULK_TIMEOUT_MS
    );
    if (!res.ok) {
      noteScheduleFailure(`HTTP ${res.status}`);
      if (res.status === 429) markProviderDown('HTTP 429', retryAfterMs(res) || undefined);
      return;
    }

    const byId = programsByChannelId(await res.json());
    for (const id of missing) {
      cacheSchedule(id, todayStr, parsePrograms(byId.get(id) || []));
    }
    markProviderUp();
  } catch (error) {
    noteScheduleFailure(error && error.name === 'TimeoutError' ? 'időtúllépés' : (error && error.message));
  }
}

/**
 * Warms the schedule cache for a whole category/guide in a few batched calls.
 * Returns the number of channels port.hu knows about.
 */
let prefetchChain = Promise.resolve();

function prefetchSchedules(channels) {
  // Serialize concurrent guide/grid/XMLTV warmups so they share the cache
  // instead of firing duplicate batches.
  const task = () => prefetchSchedulesInner(channels);
  const run = prefetchChain.then(task, task);
  prefetchChain = run.then(() => undefined, () => undefined);
  return run;
}

async function prefetchSchedulesInner(channels) {
  if (!providerReady()) return 0;

  const ids = [];
  const seen = new Set();
  for (const channel of channels || []) {
    const id = await resolvePortChannelId(channel.name, channel.channelId || channel.id);
    if (id && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }

  const { todayStr } = getBudapestDateStrings();
  const missing = ids.filter(id => !scheduleCacheValid(id, todayStr));
  for (let i = 0; i < missing.length; i += SCHEDULE_BATCH_SIZE) {
    if (!providerReady()) break;
    await fetchScheduleBatch(missing.slice(i, i + SCHEDULE_BATCH_SIZE));
  }
  return ids.length;
}

/**
 * Returns the full cached daily schedule of a channel (used by the XMLTV builder
 * and the /tv programme guide). Same 6h cache as getChannelEpg, no extra calls.
 */
async function getChannelSchedule(channelName, channelId = '') {
  const portId = await resolvePortChannelId(channelName, channelId);
  if (!portId) return null;
  const programs = await fetchChannelSchedule(portId);
  if (!programs || !programs.length) return null;
  return { portId, programs };
}

/**
 * Returns the currently airing show (`now`) and upcoming shows (`upcoming`) for a channel.
 */
async function getChannelEpg(channelName, channelId = '') {
  const portId = await resolvePortChannelId(channelName, channelId);
  if (!portId) return null;

  const programs = await fetchChannelSchedule(portId);
  if (!programs || programs.length === 0) return null;

  const nowMs = Date.now();
  let current = null;
  const upcoming = [];

  for (const p of programs) {
    if (p.startMs <= nowMs && p.endMs > nowMs) {
      if (!current) current = p;
    } else if (p.startMs > nowMs && upcoming.length < 3) {
      upcoming.push(p);
    }
  }

  if (!current && upcoming.length === 0) return null;
  return { current, upcoming };
}

function formatProgramLine(p) {
  if (!p) return '';
  const epPart = p.episodeTitle ? ` – ${p.episodeTitle}` : '';
  return `${p.startHm}–${p.endHm} • ${p.title}${epPart}`;
}

function formatEpgStreamBanner(epg) {
  if (!epg) return '';
  const lines = [];
  if (epg.current) {
    lines.push(`📺 Most: ${formatProgramLine(epg.current)}`);
  }
  if (epg.upcoming && epg.upcoming[0]) {
    const next = epg.upcoming[0];
    const epPart = next.episodeTitle ? ` – ${next.episodeTitle}` : '';
    lines.push(`⏭️ Következő: ${next.startHm} • ${next.title}${epPart}`);
  }
  return lines.join('\n');
}

function formatEpgMetaText(epg) {
  if (!epg) return '';
  const parts = [];
  if (epg.current) {
    const info = epg.current.shortDesc ? ` (${epg.current.shortDesc})` : '';
    parts.push(`📺 Most a műsoron: ${formatProgramLine(epg.current)}${info}`);
  }
  if (epg.upcoming && epg.upcoming.length > 0) {
    const nextList = epg.upcoming
      .slice(0, 3)
      .map(u => `${u.startHm} ${u.title}`)
      .join(' | ');
    parts.push(`⏭️ Következő: ${nextList}`);
  }
  return parts.join('\n');
}

module.exports = {
  getChannelEpg,
  getChannelSchedule,
  prefetchSchedules,
  getEpgProviderStatus,
  formatEpgStreamBanner,
  formatEpgMetaText,
  resolvePortChannelId
};
