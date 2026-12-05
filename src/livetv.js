// @ts-check
/**
 * Live TV channel set: the built-in channel list merged with the user's own M3U playlists.
 *
 * - M3U playlists are fetched server-side (http/https only, public hosts only, size + time limits)
 *   and cached for an hour.
 * - Every M3U entry is matched to a built-in channel by identical stream URL, then by tvg-id,
 *   then by exact (normalised) name. A matched entry adds its URL as an extra source of that
 *   channel; an unmatched entry becomes a new channel ("m3u-live-..." id).
 * - The same stream URL is never listed twice for a channel.
 */
const { assertPublicUrl, guardedFetch, readLimitedBuffer } = require('./netguard');
const crypto = require('crypto');
const { ONLINESTREAM_CATEGORIES, ALL_CHANNELS } = require('./scrapers/onlinestream');
const { createBoundedCache } = require('./cache');
const livecheck = require('./livecheck');
const xmltv = require('./xmltv');
const { getChannelEpg } = require('./epg');

// Playlists are re-downloaded in the background when older than this (env M3U_REFRESH_MINUTES, min 5)
const M3U_REFRESH_MS = Math.max(5, parseInt(process.env.M3U_REFRESH_MINUTES || '60', 10) || 60) * 60 * 1000;
const M3U_ERROR_CACHE_TTL_MS = 2 * 60 * 1000;
const M3U_MIN_FORCE_INTERVAL_MS = 20 * 1000;
const M3U_MAX_BYTES = 2 * 1024 * 1024;
const M3U_TIMEOUT_MS = 8000;
const M3U_MAX_REDIRECTS = 3;
const M3U_MAX_LISTS = 5;
const M3U_MAX_ENTRIES = 3000;

const CUSTOM_GENRE_FALLBACK = 'Saját lista';
const M3U_ID_PREFIX = 'm3u-live-';
const HOME_LIST_CATALOG_PREFIX = 'hu-live-m3u-';

// Built-in channels that are duplicates of another built-in channel: alias name -> canonical name
const BUILTIN_DUPLICATES = {
  'RTL Klub': 'RTL'
};

// url -> { entries, hash, fetchedAt, checkedAt, changedAt, error, errorAt, refreshing }
const M3U_STORE = new Map();
const M3U_STORE_MAX = 20;
// Bumped whenever a playlist's content changes; part of every cache key built from playlists
let liveDataVersion = 0;
const CHANNEL_SET_CACHE = createBoundedCache({ maxEntries: 20, ttlMs: 10 * 60 * 1000 });

// ---------------------------------------------------------------------------
// Normalisation helpers
// ---------------------------------------------------------------------------

function normalizeStreamUrl(url) {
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

function normalizeChannelName(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(hd|fhd|uhd|sd|4k|hungary|magyar|hu|tv|televizio|channel|csatorna)\b/g, '')
    .replace(/[^a-z0-9+]/g, '');
}

function normalizeTvgId(id) {
  return String(id || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'csatorna';
}

function shortHash(str) {
  return crypto.createHash('sha1').update(String(str)).digest('hex').slice(0, 6);
}

function getLiveGenreName(categoryId) {
  const cat = ONLINESTREAM_CATEGORIES.find(c => c.id === categoryId);
  return cat ? cat.name.replace(/^.*?Élő TV:\s*/, '').trim() : null;
}

// ---------------------------------------------------------------------------
// Built-in indexes (built once)
// ---------------------------------------------------------------------------

let builtinIndex = null;

function getBuiltinIndex() {
  if (builtinIndex) return builtinIndex;
  const byName = new Map();
  for (const ch of ALL_CHANNELS) byName.set(ch.name, ch);

  // Canonical channel for every built-in channel (duplicates point to their canonical one)
  const canonical = new Map();
  const aliasesOf = new Map();
  for (const ch of ALL_CHANNELS) {
    const target = BUILTIN_DUPLICATES[ch.name] ? byName.get(BUILTIN_DUPLICATES[ch.name]) : null;
    const canon = target || ch;
    canonical.set(ch.id, canon);
    if (canon !== ch) {
      if (!aliasesOf.has(canon.id)) aliasesOf.set(canon.id, []);
      aliasesOf.get(canon.id).push(ch);
    }
  }

  const urlOwners = new Map();
  const tvgOwners = new Map();
  const nameOwners = new Map();
  const addOwner = (map, key, ch) => {
    if (!key) return;
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(canonical.get(ch.id));
  };

  for (const ch of ALL_CHANNELS) {
    addOwner(nameOwners, normalizeChannelName(ch.name), ch);
    for (const s of ch.streams || []) {
      for (const u of [s.url, s.onlineUrl]) {
        if (!u) continue;
        addOwner(urlOwners, normalizeStreamUrl(u), ch);
        // GradeTV links carry the tvg-id style channel id: /api/s/RTL.hu%3A...
        const m = String(u).match(/gradetv\.net(?::\d+)?\/api\/s\/([^/?%]+?)(?:%3A|:)/i);
        if (m) addOwner(tvgOwners, normalizeTvgId(decodeURIComponent(m[1])), ch);
      }
    }
  }

  // Only unambiguous keys are usable for matching (a few built-in channels share a URL)
  const unique = (map) => {
    const out = new Map();
    for (const [k, set] of map) if (set.size === 1) out.set(k, [...set][0]);
    return out;
  };

  builtinIndex = {
    canonical,
    aliasesOf,
    byUrl: unique(urlOwners),
    byTvg: unique(tvgOwners),
    byName: unique(nameOwners),
    builtinUrlSet: new Set(urlOwners.keys())
  };
  return builtinIndex;
}

function matchBuiltin(entry) {
  const idx = getBuiltinIndex();
  const byUrl = idx.byUrl.get(normalizeStreamUrl(entry.url));
  if (byUrl) return { channel: byUrl, by: 'url' };
  const byTvg = entry.tvgId ? idx.byTvg.get(normalizeTvgId(entry.tvgId)) : null;
  if (byTvg) return { channel: byTvg, by: 'tvg-id' };
  const byName = idx.byName.get(normalizeChannelName(entry.name));
  if (byName) return { channel: byName, by: 'név' };
  return null;
}

// ---------------------------------------------------------------------------
// M3U fetching (SSRF-safe) and parsing
// ---------------------------------------------------------------------------

async function downloadM3u(url) {
  const res = await guardedFetch(url, {
    signal: AbortSignal.timeout(M3U_TIMEOUT_MS),
    maxRedirects: M3U_MAX_REDIRECTS,
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MagyarStreamingPro/2.8; +M3U)' }
  });
  if (!res.ok) throw new Error(`A lista nem tölthető le (HTTP ${res.status})`);
  const text = (await readLimitedBuffer(res, M3U_MAX_BYTES, { tooBigMessage: 'A lista túl nagy (max 2 MB)' })).toString('utf8');
  if (!/^\uFEFF?\s*#EXTM3U/i.test(text)) throw new Error('Nem M3U lista (#EXTM3U hiányzik)');
  return text;
}

/**
 * Guide links of a playlist header: #EXTM3U url-tvg="a,b" (or x-tvg-url). http(s) only, max 3.
 */
function parseM3uGuideUrls(text) {
  const first = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] || '';
  if (!/^#EXTM3U/i.test(first.trim())) return [];
  const attrs = parseAttrs(first);
  const raw = attrs['url-tvg'] || attrs['x-tvg-url'] || '';
  return raw.split(',').map(u => u.trim()).filter(u => /^https?:\/\//i.test(u)).slice(0, 3);
}

/**
 * Program guide of a live channel: port.hu by channel name first, then the XMLTV guide of the
 * playlist the channel came from.
 */
async function getLiveChannelEpg(ch, channelName, channelId) {
  const name = channelName || (ch && ch.name) || '';
  const portEpg = name ? await getChannelEpg(name, channelId).catch(() => null) : null;
  if (portEpg) return portEpg;
  if (ch && ch.guide) {
    return xmltv.getGuideEpg(ch.guide.epgUrls, { tvgId: ch.guide.tvgId, name }).catch(() => null);
  }
  return null;
}

function parseAttrs(str) {
  const attrs = {};
  const re = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
  let m;
  while ((m = re.exec(str))) attrs[m[1].toLowerCase()] = m[2];
  return attrs;
}

function parseM3u(text) {
  const lines = String(text || '').split(/\r?\n/);
  const entries = [];
  let cur = null;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF')) {
      const commaIdx = line.lastIndexOf(',');
      const attrs = parseAttrs(commaIdx >= 0 ? line.slice(0, commaIdx) : line);
      cur = {
        url: '',
        name: (commaIdx >= 0 ? line.slice(commaIdx + 1) : '').trim() || attrs['tvg-name'] || '',
        tvgId: attrs['tvg-id'] || '',
        logo: attrs['tvg-logo'] || '',
        group: (attrs['group-title'] || '').trim(),
        headers: {}
      };
    } else if (line.startsWith('#EXTVLCOPT:') && cur) {
      const opt = line.slice('#EXTVLCOPT:'.length);
      const eq = opt.indexOf('=');
      if (eq > 0) {
        const key = opt.slice(0, eq).trim().toLowerCase();
        const val = opt.slice(eq + 1).trim();
        if (key === 'http-user-agent') cur.headers['User-Agent'] = val;
        if (key === 'http-referrer' || key === 'http-referer') cur.headers['Referer'] = val;
        if (key === 'http-origin') cur.headers['Origin'] = val;
      }
    } else if (!line.startsWith('#')) {
      if (cur && /^https?:\/\//i.test(line) && cur.name) {
        cur.url = line;
        entries.push(cur);
        if (entries.length >= M3U_MAX_ENTRIES) break;
      }
      cur = null;
    }
  }
  return entries;
}

function errorMessage(err) {
  return err && err.name === 'TimeoutError' ? 'Időtúllépés a lista letöltésekor' : (err?.message || 'Ismeretlen hiba');
}

/**
 * Downloads a playlist and stores it in M3U_STORE. Bumps liveDataVersion when the content changed.
 * On failure the last good copy is kept (only the error is recorded).
 */
function refreshM3uList(url) {
  const existing = M3U_STORE.get(url);
  if (existing && existing.refreshing) return existing.refreshing;

  const state = existing || { url, entries: null, hash: null, fetchedAt: 0, checkedAt: 0, error: null, errorAt: 0 };
  state.refreshing = (async () => {
    try {
      const text = await downloadM3u(url);
      const hash = shortHash(text);
      const changed = state.hash !== null && state.hash !== hash;
      if (state.hash !== hash) {
        state.entries = parseM3u(text);
        state.epgUrls = parseM3uGuideUrls(text);
        state.hash = hash;
        state.changedAt = Date.now();
        liveDataVersion++;
      }
      state.fetchedAt = Date.now();
      state.checkedAt = state.fetchedAt;
      state.error = null;
      state.errorAt = 0;
      return { ok: true, changed };
    } catch (err) {
      state.error = errorMessage(err);
      state.errorAt = Date.now();
      state.checkedAt = state.errorAt;
      return { ok: false, error: state.error };
    } finally {
      state.refreshing = null;
    }
  })();

  // Bounded store: drop the least recently used playlist
  M3U_STORE.delete(url);
  M3U_STORE.set(url, state);
  while (M3U_STORE.size > M3U_STORE_MAX) M3U_STORE.delete(M3U_STORE.keys().next().value);
  return state.refreshing;
}

/**
 * Returns the parsed entries of a playlist.
 * - First use: downloads it (throws with a Hungarian message on failure).
 * - Older than the refresh interval: serves the stored copy and re-downloads it in the background.
 * - force: re-downloads now (used by the configurator's "Frissítés" button).
 */
async function loadM3uList(url, { force = false } = {}) {
  const key = String(url || '').trim();
  let state = M3U_STORE.get(key);
  const now = Date.now();

  if (!state || !state.entries || force) {
    // Recent failure without a good copy: don't hammer the host
    if (!force && state && !state.entries && state.error && now - state.errorAt < M3U_ERROR_CACHE_TTL_MS) {
      throw new Error(state.error);
    }
    const result = await refreshM3uList(key);
    state = M3U_STORE.get(key);
    if (!state || !state.entries) throw new Error(result.error || 'A lista nem tölthető le');
    return state.entries;
  }

  if (now - state.checkedAt >= M3U_REFRESH_MS) {
    refreshM3uList(key).catch(() => {});
  }
  return state.entries;
}

/**
 * Re-downloads a playlist now. A second manual refresh of the same list within
 * M3U_MIN_FORCE_INTERVAL_MS reuses the previous one. Returns the playlist status.
 */
async function forceRefreshM3uList(url) {
  const key = String(url || '').trim();
  const state = M3U_STORE.get(key);
  let changed = false;
  let error = null;
  if (state && state.entries && state.forcedAt && Date.now() - state.forcedAt < M3U_MIN_FORCE_INTERVAL_MS) {
    // Manual refreshes of the same list are limited to one per 20 s
  } else {
    await assertPublicUrl(key);
    const result = await refreshM3uList(key);
    const after = M3U_STORE.get(key);
    if (after) after.forcedAt = Date.now();
    changed = Boolean(result.changed);
    error = result.ok ? null : result.error;
  }
  const after = M3U_STORE.get(key);
  if (!after || !after.entries) throw new Error(error || 'A lista nem tölthető le');
  return { changed, error, ...getM3uListStatus(key) };
}

function getM3uListStatus(url) {
  const state = M3U_STORE.get(String(url || '').trim());
  if (!state) return { fetchedAt: null, changedAt: null, lastError: null, guides: [] };
  const epgUrls = state.epgUrls || [];
  if (epgUrls.length > 0) xmltv.warmGuides(epgUrls);
  return {
    guides: epgUrls.map(u => ({ url: u, ...xmltv.getGuideStatus(u) })),
    fetchedAt: state.fetchedAt ? new Date(state.fetchedAt).toISOString() : null,
    changedAt: state.changedAt ? new Date(state.changedAt).toISOString() : null,
    lastError: state.error || null,
    refreshMinutes: Math.round(M3U_REFRESH_MS / 60000)
  };
}

function getLiveDataVersion() {
  return liveDataVersion;
}

// ---------------------------------------------------------------------------
// Config helpers
// ---------------------------------------------------------------------------

/**
 * Default display name of a playlist: the repository name for GitHub links
 * (raw.githubusercontent.com/<user>/<repo>/..., github.com/<user>/<repo>/...),
 * otherwise the file name without extension, otherwise the host name.
 */
function deriveM3uListName(url) {
  try {
    const u = new URL(String(url || '').trim());
    const parts = u.pathname.split('/').filter(Boolean).map(p => decodeURIComponent(p));
    const host = u.hostname.toLowerCase();
    if ((host === 'raw.githubusercontent.com' || host === 'github.com' || host === 'www.github.com' || host === 'gitlab.com') && parts.length >= 2) {
      return parts[1];
    }
    const file = parts.length ? parts[parts.length - 1].replace(/\.(m3u8?|txt)$/i, '') : '';
    if (file && !/^(index|playlist|lista|list|get|get\.php)$/i.test(file)) return file;
    return host.replace(/^www\./, '');
  } catch (e) {
    return CUSTOM_GENRE_FALLBACK;
  }
}

function cleanListName(name) {
  // Control characters are stripped on purpose
  // eslint-disable-next-line no-control-regex
  return String(name || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
}

/**
 * Normalises config.m3u into [{ url, enabled, name }] (max 5, http/https only).
 */
function normalizeM3uConfig(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seen = new Set();
  for (const item of value) {
    const url = String(typeof item === 'string' ? item : (item?.url || item?.u || '')).trim();
    if (!/^https?:\/\//i.test(url) || url.length > 1000 || seen.has(url)) continue;
    seen.add(url);
    const enabled = typeof item === 'object' && item !== null
      ? !(item.enabled === false || item.on === false || item.off === true)
      : true;
    const name = cleanListName(typeof item === 'object' && item !== null ? (item.name || item.n) : '');
    const home = typeof item === 'object' && item !== null && item.home === true;
    const norm = name ? { url, enabled, name } : { url, enabled };
    if (home) norm.home = true;
    out.push(norm);
    if (out.length >= M3U_MAX_LISTS) break;
  }
  return out;
}

function getActiveM3uLists(config = {}) {
  return normalizeM3uConfig(config.m3u)
    .filter(l => l.enabled)
    .map(l => ({ url: l.url, home: Boolean(l.home), name: l.name || cleanListName(deriveM3uListName(l.url)) || CUSTOM_GENRE_FALLBACK }));
}

/**
 * Home-screen rows of own playlists (playlist rows ticked "Sáv a kezdőképernyőn"):
 * [{ id: 'hu-live-m3u-<hash>', name }]; a row lists the playlist's new channels.
 */
function getHomeListCatalogs(config = {}) {
  return getActiveM3uLists(config)
    .filter(l => l.home)
    .map(l => ({ id: `${HOME_LIST_CATALOG_PREFIX}${shortHash(l.url)}`, name: l.name }));
}

function getActiveM3uUrls(config = {}) {
  return getActiveM3uLists(config).map(l => l.url);
}

function hasCustomLiveConfig(config = {}) {
  return config.builtinLive === false || getActiveM3uUrls(config).length > 0;
}

/** Short cache key describing the live channel set of a config. */
function getLiveConfigKey(config = {}) {
  const lists = getActiveM3uLists(config);
  const urls = lists.map(l => `${l.url}|${l.name}`);
  if (config.builtinLive !== false && urls.length === 0) return 'builtin';
  return `${config.builtinLive === false ? 'nobuiltin' : 'builtin'}:${shortHash(urls.join('\n'))}:v${liveDataVersion}`;
}

// ---------------------------------------------------------------------------
// Channel set
// ---------------------------------------------------------------------------

/**
 * Builds the merged live channel set for a config.
 * @returns {Promise<{channels: object[], byId: Map, customGenres: string[], errors: object[]}>}
 */
async function buildLiveChannelSet(config = {}) {
  const key = getLiveConfigKey(config);
  return CHANNEL_SET_CACHE.getOrLoad(key, () => buildLiveChannelSetUncached(config), {
    ttlMs: (val) => (val && val.errors.length === 0 ? 10 * 60 * 1000 : 60 * 1000)
  });
}

async function buildLiveChannelSetUncached(config) {
  const idx = getBuiltinIndex();
  const builtinOn = config.builtinLive !== false;
  const activeLists = getActiveM3uLists(config);

  const channels = [];
  const byId = new Map();
  const addChannel = (ch) => {
    channels.push(ch);
    byId.set(ch.id, ch);
    return ch;
  };

  const builtinEntry = (b) => {
    if (byId.has(b.id)) return byId.get(b.id);
    return addChannel({
      id: b.id,
      name: b.name,
      category: b.category,
      genre: getLiveGenreName(b.category),
      builtinId: b.id,
      builtinAliases: (idx.aliasesOf.get(b.id) || []).map(a => a.id),
      useBuiltinStreams: builtinOn,
      description: b.description,
      extraSources: []
    });
  };

  if (builtinOn) {
    for (const b of ALL_CHANNELS) {
      if (idx.canonical.get(b.id) === b) builtinEntry(b);
    }
  }

  // Two lists with the same name get a number so their sources stay distinguishable
  const nameCount = {};
  activeLists.forEach(l => { nameCount[l.name] = (nameCount[l.name] || 0) + 1; });
  const nameSeen = {};
  const lists = await Promise.all(activeLists.map(async ({ url, name }) => {
    nameSeen[name] = (nameSeen[name] || 0) + 1;
    const label = nameCount[name] > 1 ? `${name} ${nameSeen[name]}` : name;
    try {
      const entries = await loadM3uList(url);
      return { url, label, entries, epgUrls: (M3U_STORE.get(url) || {}).epgUrls || [] };
    } catch (err) {
      return { url, label, entries: [], epgUrls: [], error: err.message };
    }
  }));

  const errors = lists.filter(l => l.error).map(l => ({ url: l.url, error: l.error }));
  const customByName = new Map();
  const customGenres = [];

  for (const list of lists) {
    const listLabel = list.label;
    const listKey = shortHash(list.url);
    if (list.epgUrls.length > 0) xmltv.warmGuides(list.epgUrls);
    for (const entry of list.entries) {
      const source = { url: entry.url, headers: entry.headers, listLabel, entryName: entry.name };
      const match = matchBuiltin(entry);
      let ch;
      if (match) {
        ch = builtinEntry(match.channel);
      } else {
        const nameKey = normalizeChannelName(entry.name) || entry.url;
        ch = customByName.get(nameKey);
        if (!ch) {
          // New channels: the playlist's own group, else the playlist name
          const genre = entry.group || listLabel;
          if (!customGenres.includes(genre)) customGenres.push(genre);
          ch = addChannel({
            id: `${M3U_ID_PREFIX}${slugify(entry.name)}-${shortHash(nameKey)}`,
            name: entry.name.replace(/\s+(HD|FHD|SD)$/i, '').trim() || entry.name,
            category: 'custom',
            genre,
            listKey,
            logo: /^https?:\/\//i.test(entry.logo) ? entry.logo : null,
            description: `${entry.name} élő adása (${listLabel}).`,
            useBuiltinStreams: false,
            extraSources: []
          });
          customByName.set(nameKey, ch);
        }
      }
      // Program guide of the playlist (fallback when port.hu has no schedule for the channel)
      if (!ch.guide && list.epgUrls.length > 0) ch.guide = { tvgId: entry.tvgId || '', epgUrls: list.epgUrls };
      const norm = normalizeStreamUrl(entry.url);
      const duplicate = ch.extraSources.some(s => normalizeStreamUrl(s.url) === norm) ||
        (ch.useBuiltinStreams && idx.builtinUrlSet.has(norm) && builtinChannelHasUrl(ch, norm));
      if (!duplicate) ch.extraSources.push(source);
    }
  }

  // Built-in channels that are off and got no source from a list are dropped
  const visible = channels.filter(ch => ch.useBuiltinStreams || ch.extraSources.length > 0);
  const visibleById = new Map(visible.map(ch => [ch.id, ch]));
  return { channels: visible, byId: visibleById, customGenres, errors };
}

function builtinChannelHasUrl(ch, normUrl) {
  const ids = [ch.builtinId, ...(ch.builtinAliases || [])];
  return ALL_CHANNELS.some(b => ids.includes(b.id) &&
    (b.streams || []).some(s => normalizeStreamUrl(s.url) === normUrl || normalizeStreamUrl(s.onlineUrl) === normUrl));
}

/**
 * Picks the channels of a live catalog request.
 * @param {object} set - result of buildLiveChannelSet
 * @param {string} catalogId - "hu-live-tv" or a category id ("hu-live-orszagos", ...)
 * @param {string} genre - genre name for "hu-live-tv" ("Összes"/empty = all)
 */
function selectLiveChannels(set, catalogId, genre = '') {
  let list = set.channels;
  if (catalogId && catalogId.startsWith(HOME_LIST_CATALOG_PREFIX)) {
    const key = catalogId.slice(HOME_LIST_CATALOG_PREFIX.length);
    list = list.filter(ch => ch.category === 'custom' && ch.listKey === key);
  } else if (catalogId === 'hu-live-tv') {
    const g = String(genre || '').trim().toLowerCase();
    if (g && g !== 'összes') {
      list = list.filter(ch => String(ch.genre || '').toLowerCase() === g || ch.category === g);
    }
  } else if (catalogId && catalogId.startsWith('hu-live-')) {
    list = list.filter(ch => ch.category === catalogId);
  }
  // Channels whose every link is dead are hidden (see livecheck.js for the safety rules)
  return list.filter(ch => !isChannelDead(ch));
}

/** Every stream link of a channel: built-in links (when used) and playlist links. */
function getChannelLinks(ch) {
  const links = [];
  if (ch.useBuiltinStreams && ch.builtinId) {
    const ids = [ch.builtinId, ...(ch.builtinAliases || [])];
    for (const b of ALL_CHANNELS) {
      if (!ids.includes(b.id)) continue;
      for (const s of b.streams || []) {
        links.push({ url: s.url || s.onlineUrl || s.playerUrl, headers: {} });
      }
    }
  }
  for (const src of ch.extraSources || []) links.push({ url: src.url, headers: src.headers || {} });
  return links.filter(l => l.url);
}

function isChannelDead(ch) {
  if (ch.useBuiltinStreams && ch.builtinId) {
    const b = ALL_CHANNELS.find(x => x.id === ch.builtinId);
    if (b && b.mtvaKey) return false; // official MTVA streams are resolved on demand
  }
  const links = getChannelLinks(ch);
  if (links.length === 0) return false;
  return links.every(l => livecheck.isProbeable(l.url) && livecheck.isDead(l.url));
}

/**
 * Links for the periodic health sweep: every built-in link plus the links of the playlists
 * held in memory (the ones users have used).
 */
function getLiveCheckItems() {
  const items = [];
  for (const b of ALL_CHANNELS) {
    if (b.mtvaKey) continue;
    for (const s of b.streams || []) if (s.url) items.push({ url: s.url, headers: {} });
  }
  for (const state of M3U_STORE.values()) {
    for (const e of state.entries || []) items.push({ url: e.url, headers: e.headers || {} });
  }
  return items;
}

/**
 * Catalog/meta preview object for a channel of the set.
 */
/**
 * @param {any} ch - channel of the merged set
 * @param {string} type
 * @param {string} hostUrl
 * @returns {import('./types').MetaPreview}
 */
function toLiveMetaPreview(ch, type, hostUrl) {
  if (ch.category !== 'custom') {
    const b = ALL_CHANNELS.find(x => x.id === ch.builtinId);
    return {
      id: ch.id,
      name: ch.name,
      type,
      poster: `${hostUrl}/tv-posters/${b.channelId}.png`,
      background: `${hostUrl}/tv-backgrounds/${b.channelId}.png`,
      logo: `${hostUrl}/tv-logos/${b.channelId}.png`,
      description: ch.description,
      releaseInfo: b.releaseInfo || 'ÉLŐ • TV',
      year: b.year || 'ÉLŐ • TV',
      genres: ch.genre ? [ch.genre] : undefined,
      posterShape: 'poster',
      behaviorHints: { defaultVideoId: ch.id, isLive: true }
    };
  }
  return {
    id: ch.id,
    name: ch.name,
    type,
    poster: ch.logo || undefined,
    logo: ch.logo || undefined,
    description: ch.description,
    releaseInfo: 'ÉLŐ • TV',
    year: 'ÉLŐ • TV',
    genres: [ch.genre],
    posterShape: 'square',
    behaviorHints: { defaultVideoId: ch.id, isLive: true }
  };
}

/**
 * Stream objects for a channel's M3U sources, skipping URLs already in `existingStreams`.
 * @param {{name: string, extraSources?: Array<{url: string, headers?: Object<string, string>, listLabel: string, entryName?: string}>}} ch
 * @param {Array<{url?: string}>} [existingStreams]
 * @param {(url: string) => import('./types').StreamBehaviorHints} [buildHints]
 * @returns {import('./types').Stream[]}
 */
function buildM3uStreams(ch, existingStreams = [], buildHints = () => ({})) {
  const seen = new Set(existingStreams.map(s => normalizeStreamUrl(s.url)));
  const out = [];
  for (const src of ch.extraSources || []) {
    const norm = normalizeStreamUrl(src.url);
    if (seen.has(norm)) continue;
    seen.add(norm);
    let host = '';
    try { host = new URL(src.url).hostname; } catch (e) {}
    /** @type {import('./types').StreamBehaviorHints} */
    const hints = { ...buildHints(src.url) };
    // Only forward headers the stream really needs (Referer/Origin); a plain browser UA is not passed on
    if (src.headers && (src.headers.Referer || src.headers.Origin)) {
      hints.proxyHeaders = { request: { ...src.headers } };
    }
    out.push({
      name: `📺 [HU] ${ch.name} — ${src.listLabel}`,
      title: `📡 ${src.entryName || ch.name} • ${host}\nÉlő HLS adás (.m3u8) • ${src.listLabel}`,
      url: src.url,
      behaviorHints: hints
    });
  }
  return out;
}

/**
 * Summary used by the configurator's "Ellenőrzés" button.
 */
async function previewM3uList(url) {
  const entries = await loadM3uList(url);
  return summarizeM3uEntries(entries);
}

function summarizeM3uEntries(entries) {
  let matched = 0;
  const matchedBy = { url: 0, 'tvg-id': 0, 'név': 0 };
  const groups = new Set();
  const newChannels = [];
  for (const e of entries) {
    const m = matchBuiltin(e);
    if (m) {
      matched++;
      matchedBy[m.by]++;
    } else {
      newChannels.push(e.name);
      if (e.group) groups.add(e.group);
    }
  }
  // Link health of the playlist (checks start in the background; the configurator polls)
  const linkItems = entries.map(e => ({ url: e.url, headers: e.headers || {} }));
  livecheck.checkLinks(linkItems).catch(() => {});
  const links = livecheck.summarizeLinks(entries.map(e => e.url));
  return {
    total: entries.length,
    matched,
    matchedBy,
    newCount: newChannels.length,
    newChannels: newChannels.slice(0, 40),
    groups: [...groups],
    links,
    linkCheckEnabled: !/^(0|false|no|off)$/i.test(String(process.env.LIVE_CHECK || '1'))
  };
}

module.exports = {
  M3U_ID_PREFIX,
  CUSTOM_GENRE_FALLBACK,
  parseM3u,
  matchBuiltin,
  loadM3uList,
  normalizeM3uConfig,
  getActiveM3uUrls,
  hasCustomLiveConfig,
  getHomeListCatalogs,
  HOME_LIST_CATALOG_PREFIX,
  deriveM3uListName,
  getLiveConfigKey,
  buildLiveChannelSet,
  selectLiveChannels,
  toLiveMetaPreview,
  buildM3uStreams,
  previewM3uList,
  forceRefreshM3uList,
  getM3uListStatus,
  getLiveDataVersion,
  summarizeM3uEntries,
  parseM3uGuideUrls,
  getLiveChannelEpg,
  getLiveCheckItems,
  getChannelLinks,
  isChannelDead,
  normalizeStreamUrl
};
