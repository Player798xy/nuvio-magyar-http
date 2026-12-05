/**
 * Stremio / Nuvio addon protocol: manifest, catalog, meta, subtitles and stream routes
 * (plus the configurator's M3U playlist check).
 */
const {
  getCdnPublicBaseUrl,
  getManifest,
  getSubtitles,
  handleStreamRequest,
  rewriteMetaMediaUrls
} = require('../../addon');
const { createBoundedCache } = require('../../cache');
const { getWeeklyRotationSeed } = require('../../catalog-shelves');
const { formatEpgMetaText } = require('../../epg');
const { getHealthVersion } = require('../../livecheck');
const {
  M3U_ID_PREFIX,
  buildLiveChannelSet,
  forceRefreshM3uList,
  getLiveChannelEpg,
  getLiveConfigKey,
  getM3uListStatus,
  hasCustomLiveConfig,
  previewM3uList,
  selectLiveChannels,
  toLiveMetaPreview
} = require('../../livetv');
const { HUNGARIAN_CLASSIC_SERIES_IDS, getMeta, searchCatalog } = require('../../meta-search');
const { getOnlineStreamMeta } = require('../../scrapers/onlinestream');
const log = require('../../utils/logger');
const { getClientIp, getHostUrl, parseConfig } = require('../request');
const crypto = require('node:crypto');
const router = require('express').Router();

// 1. Default Manifest Route
router.get('/manifest.json', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Cache-Control', 'public, max-age=21600, s-maxage=43200, stale-while-revalidate=86400');
  const config = parseConfig(null, req.query);
  config.hostUrl = getHostUrl(req);
  res.json(getManifest(config));
});

// Adds the genres of the user's own M3U playlists to the "Magyar TV" catalog
async function addCustomLiveGenres(config) {
  if (config.liveCatalogs === false || !hasCustomLiveConfig(config)) return;
  try {
    const set = await buildLiveChannelSet(config);
    config.liveCustomGenres = set.customGenres;
  } catch (e) {}
}

// 2. Configured Manifest Route (/:config/manifest.json)
router.get('/:config/manifest.json', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  const config = parseConfig(req.params.config, req.query);
  config.hostUrl = getHostUrl(req);
  const customLive = hasCustomLiveConfig(config);
  res.setHeader('Cache-Control', customLive
    ? 'public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400'
    : 'public, max-age=21600, s-maxage=43200, stale-while-revalidate=86400');
  await addCustomLiveGenres(config);
  res.json(getManifest(config));
});

// M3U playlist check for the configurator (count, matched to built-in channels, new channels)
router.get('/api/m3u/preview', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const url = String(req.query.url || '').trim();
  if (!url) return res.status(400).json({ ok: false, error: 'Hiányzó link' });
  try {
    const summary = await previewM3uList(url);
    res.json({ ok: true, ...summary, ...getM3uListStatus(url) });
  } catch (err) {
    res.json({ ok: false, error: err.message || 'Ismeretlen hiba', ...getM3uListStatus(url) });
  }
});

// Manual playlist refresh from the configurator: re-downloads the list now
// (a download younger than 20 s is reused) and invalidates the live caches if it changed
router.post('/api/m3u/refresh', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const url = String(req.query.url || '').trim();
  if (!url) return res.status(400).json({ ok: false, error: 'Hiányzó link' });
  try {
    const result = await forceRefreshM3uList(url);
    const summary = await previewM3uList(url);
    res.json({ ok: true, ...summary, ...result });
  } catch (err) {
    res.json({ ok: false, error: err.message || 'Ismeretlen hiba', ...getM3uListStatus(url) });
  }
});

/**
 * Ensures strict Stremio stremio-core MetaPreview schema compliance
 * Never allows null posters, numeric releaseInfo, or missing id/type/name
 */
function sanitizeMetaPreview(item, defaultType = 'movie') {
  if (!item || !item.id || !item.name) return null;
  const id = String(item.id).trim();
  const name = String(item.name).trim();
  const type = String(item.type || defaultType).trim();
  if (!id || !name || !type) return null;

  const yearVal = item.releaseInfo || item.year;
  const releaseInfo = yearVal ? String(yearVal).trim() : undefined;

  let poster = item.poster ? String(item.poster).trim() : null;
  if (poster && (!poster.startsWith('http://') && !poster.startsWith('https://'))) {
    poster = null;
  }
  if (!poster && id.startsWith('tt')) {
    poster = `https://images.metahub.space/poster/medium/${id}/img`;
  }

  let background = item.background ? String(item.background).trim() : null;
  if (background && (!background.startsWith('http://') && !background.startsWith('https://'))) {
    background = null;
  }
  if (!background && poster) {
    background = poster;
  }

  const meta = {
    id,
    type,
    name
  };

  if (poster) meta.poster = poster;
  if (background) meta.background = background;
  if (item.logo) meta.logo = String(item.logo);
  if (item.description) meta.description = String(item.description);
  if (releaseInfo) {
    meta.releaseInfo = releaseInfo;
    meta.year = releaseInfo;
  }
  if (item.imdbRating) meta.imdbRating = String(item.imdbRating);
  if (item.posterShape) meta.posterShape = item.posterShape;
  if (item.genres && Array.isArray(item.genres)) meta.genres = item.genres.map(String);
  if (item.behaviorHints && typeof item.behaviorHints === 'object') meta.behaviorHints = item.behaviorHints;

  return meta;
}

// Pre-serialized HTTP catalog response cache (24h browse / weekly rotation key + 304 ETag hits)
const CATALOG_BROWSE_CACHE_MS = 24 * 60 * 60 * 1000;
const CATALOG_SEARCH_CACHE_MS = 30 * 60 * 1000;
const CATALOG_EMPTY_CACHE_MS = 2 * 60 * 1000;
const CATALOG_RESPONSE_CACHE = createBoundedCache({ maxEntries: 80, ttlMs: CATALOG_BROWSE_CACHE_MS });

// 3. Catalog Routes (Enables searching and browsing Hungarian movies/series in Nuvio & Stremio)
async function handleCatalog(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  const { type, id } = req.params;
  const cleanId = (id || '').replace(/\.json$/, '');
  // Read the extra segment from the raw URL: req.params is already decoded, so a "%26" inside a
  // genre name (e.g. "Film & Sorozat") would otherwise split the value
  let extraStr = '';
  if (req.params.extra) {
    const rawPath = String(req.originalUrl || req.url || '').split('?')[0];
    extraStr = (rawPath.split('/').pop() || '').replace(/\.json$/, '');
  }

  let searchQuery = req.query.search || '';
  let skip = parseInt(req.query.skip || '0', 10) || 0;
  let genre = req.query.genre || '';

  if (extraStr) {
    const params = new URLSearchParams(extraStr);
    if (params.has('genre')) genre = params.get('genre');
    if (params.has('search')) {
      searchQuery = params.get('search');
    } else if (extraStr.startsWith('search=')) {
      searchQuery = decodeURIComponent(extraStr.slice('search='.length).split('&')[0]);
    }
    if (params.has('skip')) {
      skip = parseInt(params.get('skip'), 10) || 0;
    } else if (extraStr.includes('skip=')) {
      const m = extraStr.match(/skip=(\d+)/);
      if (m) skip = parseInt(m[1], 10) || 0;
    }
  }

  const cdnBase = getCdnPublicBaseUrl();
  const hostUrl = getHostUrl(req);
  const normSearch = String(searchQuery || '').trim().toLowerCase();
  const cacheHostKey = cdnBase ? `cdn:${cdnBase}` : `host:${hostUrl}`;
  const weekSeed = getWeeklyRotationSeed();
  // Live TV catalogs ("Magyar TV" + category rows) come from the merged channel set
  // (built-in channels unless switched off + the user's M3U playlists)
  const isLiveCatalog = cleanId.startsWith('hu-live-');
  const liveConfig = isLiveCatalog ? parseConfig(req.params.config, req.query) : null;
  const liveKey = isLiveCatalog ? `:live=${getLiveConfigKey(liveConfig)}:g=${String(genre || '').toLowerCase()}:h${getHealthVersion()}` : '';
  const respCacheKey = `${type}:${cleanId}:${skip}:${normSearch}:w${weekSeed}:${cacheHostKey}${liveKey}`;

  const loadLiveMetas = async () => {
    const set = await buildLiveChannelSet(liveConfig);
    let channels = selectLiveChannels(set, cleanId, genre);
    if (normSearch) {
      const q = normSearch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      channels = channels.filter(ch => String(ch.name).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q));
    }
    if (skip > 0) channels = channels.slice(skip);
    return channels.map(ch => toLiveMetaPreview(ch, type, hostUrl));
  };

  try {
    const entry = await CATALOG_RESPONSE_CACHE.getOrLoad(
      respCacheKey,
      async () => {
        const rawMetas = isLiveCatalog
          ? await loadLiveMetas()
          : await searchCatalog(type, searchQuery, cleanId, { skip, search: searchQuery, hostUrl });
        const metas = (rawMetas || [])
          .map(m => sanitizeMetaPreview(m, type))
          .filter(Boolean)
          .map(m => rewriteMetaMediaUrls(m, cdnBase));
        const json = JSON.stringify({ metas });
        const etag = `W/"${crypto.createHash('sha1').update(json).digest('hex').slice(0, 16)}"`;
        // Catalogs built from the user's own playlists must follow list updates quickly
        const customLiveCatalog = isLiveCatalog && liveConfig && hasCustomLiveConfig(liveConfig);
        const cacheControl = metas.length === 0
          ? 'public, max-age=120, s-maxage=300'
          : customLiveCatalog
            ? 'public, max-age=600, s-maxage=600, stale-while-revalidate=3600'
            : isLiveCatalog
              ? 'public, max-age=1800, s-maxage=1800, stale-while-revalidate=3600'
            : (normSearch
              ? 'public, max-age=1800, s-maxage=7200, stale-while-revalidate=86400'
              : 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800');
        return { json, etag, cacheControl, count: metas.length };
      },
      {
        ttlMs: (val) => (val?.count > 0
          ? (isLiveCatalog && liveConfig && hasCustomLiveConfig(liveConfig) ? 10 * 60 * 1000 : (normSearch ? CATALOG_SEARCH_CACHE_MS : CATALOG_BROWSE_CACHE_MS))
          : CATALOG_EMPTY_CACHE_MS),
        shouldCache: (val) => Boolean(val && typeof val.json === 'string')
      }
    );

    res.setHeader('Cache-Control', entry.cacheControl);
    res.setHeader('ETag', entry.etag);
    const ifNoneMatch = String(req.headers['if-none-match'] || '').trim();
    if (ifNoneMatch && (ifNoneMatch === entry.etag || ifNoneMatch.replace(/^W\//, '') === entry.etag.replace(/^W\//, ''))) {
      return res.status(304).end();
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.send(entry.json);
  } catch (err) {
    log.error('[Server] Catalog error:', err);
    res.json({ metas: [] });
  }
}

router.get(['/catalog/:type/:id.json', '/catalog/:type/:id'], handleCatalog);
router.get(['/catalog/:type/:id/:extra.json', '/catalog/:type/:id/:extra'], handleCatalog);
router.get(['/:config/catalog/:type/:id.json', '/:config/catalog/:type/:id'], handleCatalog);
router.get(['/:config/catalog/:type/:id/:extra.json', '/:config/catalog/:type/:id/:extra'], handleCatalog);

// 4. Meta Route (Provides episode lists and details for Hungarian series/movies)
async function handleMeta(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  const { type, prefix } = req.params;
  const combinedId = prefix ? `${prefix}/${req.params.id || ''}` : (req.params.id || '');
  let rawId = combinedId.replace(/\.json$/, '');
  try {
    rawId = decodeURIComponent(rawId);
  } catch (e) {}

  // Offload standard IMDb tt... metadata directly to Cinemeta (0 bytes JSON + 0 outbound scraper traffic)
  const imdbBaseMatch = rawId.match(/^(tt\d+)(?::\d+:\d+)?$/i);
  if (imdbBaseMatch && !HUNGARIAN_CLASSIC_SERIES_IDS.has(imdbBaseMatch[1])) {
    const cinemetaType = type === 'series' ? 'series' : 'movie';
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800');
    return res.redirect(302, `https://v3-cinemeta.strem.io/meta/${cinemetaType}/${imdbBaseMatch[1]}.json`);
  }

  try {
    // Channels that only exist in the user's own M3U playlist
    if (rawId.startsWith(M3U_ID_PREFIX)) {
      const set = await buildLiveChannelSet(parseConfig(req.params.config, req.query));
      const ch = set.byId.get(rawId);
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=180, stale-while-revalidate=300');
      if (!ch) return res.json({ meta: null });
      const m = toLiveMetaPreview(ch, type === 'movie' ? 'movie' : 'tv', getHostUrl(req));
      const epg = await getLiveChannelEpg(ch, ch.name, ch.id).catch(() => null);
      const epgText = formatEpgMetaText(epg);
      if (epgText) m.description = `${epgText}\n\n${m.description || ''}`.trim();
      Object.keys(m).forEach(k => m[k] === undefined && delete m[k]);
      return res.json({ meta: m });
    }

    const metaObj = await getMeta(type, rawId, getHostUrl(req));
    if (metaObj) {
      const m = metaObj.meta ? { ...metaObj.meta } : { ...metaObj };
      if (!m.id) m.id = rawId;
      if (!m.type) m.type = type;
      if (m.releaseInfo !== undefined && m.releaseInfo !== null) {
        m.releaseInfo = String(m.releaseInfo);
      }
      if (m.poster && !String(m.poster).startsWith('http')) delete m.poster;
      if (m.background && !String(m.background).startsWith('http')) delete m.background;
      if (Array.isArray(m.videos)) {
        m.videos = m.videos.map(v => {
          const cleanV = { ...v };
          cleanV.title = String(cleanV.title || cleanV.name || 'Epizód');
          // Stremio Rust engine (stremio-core) defines `#[serde(alias = "name")] pub title: String` on Video.
          // Having both `title` and `name` causes serde to fail with `duplicate field 'title'`!
          delete cleanV.name;
          delete cleanV.number;
          if (cleanV.season !== undefined) cleanV.season = Math.max(1, Number(cleanV.season) || 1);
          if (cleanV.episode !== undefined) cleanV.episode = Math.max(1, Number(cleanV.episode) || 1);
          if (!cleanV.released) {
            const sNum = cleanV.season || 1;
            const epNum = cleanV.episode || 1;
            cleanV.released = new Date(Date.UTC(2020, (sNum - 1) % 12, Math.min(28, epNum), 12, 0, 0)).toISOString();
          }
          return cleanV;
        });
      }
      const isLiveChannelMeta = type === 'tv' || type === 'channel' || rawId.startsWith('onlinestream-live-') || rawId.startsWith('mediaklikk-live-');
      res.setHeader(
        'Cache-Control',
        isLiveChannelMeta
          ? 'public, max-age=60, s-maxage=180, stale-while-revalidate=300'
          : 'public, max-age=7200, s-maxage=86400, stale-while-revalidate=604800'
      );
      return res.json({ meta: rewriteMetaMediaUrls(m, getCdnPublicBaseUrl()) });
    }
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
    res.json({ meta: null });
  } catch (err) {
    log.error('[Server] Meta error:', err);
    res.json({ meta: null });
  }
}

router.get(['/meta/:type/:id.json', '/meta/:type/:id'], handleMeta);
router.get(['/meta/:type/:prefix/:id.json', '/meta/:type/:prefix/:id'], handleMeta);
router.get(['/:config/meta/:type/:id.json', '/:config/meta/:type/:id'], handleMeta);
router.get(['/:config/meta/:type/:prefix/:id.json', '/:config/meta/:type/:prefix/:id'], handleMeta);

// 4b. Subtitles Routes (Hungarian OpenSubtitles v3 + TMDB->IMDb Bridge)
async function handleSubtitles(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');

  const configParam = req.params.config || req.query.config || null;
  const config = parseConfig(configParam, req.query);
  if (config.subtitles === false) {
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
    return res.json({ subtitles: [] });
  }

  const { type, id } = req.params;
  let cleanId = String(id || '').replace(/\.json$/i, '');
  try {
    cleanId = decodeURIComponent(cleanId);
  } catch {}

  try {
    const subtitles = await getSubtitles(type, cleanId);
    res.setHeader(
      'Cache-Control',
      subtitles.length > 0
        ? 'public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400'
        : 'public, max-age=300, s-maxage=900'
    );
    res.json({ subtitles });
  } catch (err) {
    log.error('[Server] Subtitles error:', err);
    res.json({ subtitles: [] });
  }
}

const subtitleRoutes = [
  '/subtitles/:type/:id.json',
  '/subtitles/:type/:id',
  '/subtitles/:type/:id/:extra.json',
  '/subtitles/:type/:id/:extra'
];
const configuredSubtitleRoutes = [
  '/:config/subtitles/:type/:id.json',
  '/:config/subtitles/:type/:id',
  '/:config/subtitles/:type/:id/:extra.json',
  '/:config/subtitles/:type/:id/:extra'
];
router.get(subtitleRoutes, handleSubtitles);
router.get(configuredSubtitleRoutes, handleSubtitles);

// 5. Default and Configured Stream Routes (/stream/:type/:id.json)
async function handleStream(req, res) {
  try {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    const { config: configParam, type, prefix } = req.params;
    const rawId = prefix ? `${prefix}/${req.params.id || ''}` : (req.params.id || '');
    let cleanId = rawId.replace(/\.json$/, '');
    try {
      cleanId = decodeURIComponent(cleanId);
    } catch (e) {}

    const config = parseConfig(configParam, req.query);
    config.hostUrl = getHostUrl(req);
    config.clientIp = getClientIp(req);
    const result = await handleStreamRequest(type, cleanId, config);
    const cleanStreams = (result.streams || []).map(s => {
      const copy = { ...s };
      // Stremio Rust engine (stremio-core) defines `#[serde(alias = "title")] pub description: Option<String>` on Stream.
      // Having both `title` and `description` causes serde to fail with `duplicate field 'description'`!
      if (copy.title && copy.description) {
        delete copy.description;
      }
      return copy;
    });

    const isLive = type === 'tv' || type === 'channel' || cleanId.startsWith('onlinestream-live-') || cleanId.startsWith('mediaklikk-live-') || cleanId.startsWith(M3U_ID_PREFIX);
    res.locals.statStreamType = isLive ? 'stream_live' : 'stream_vod';
    if (isLive) {
      const tvMeta = getOnlineStreamMeta(cleanId, config.hostUrl);
      const chName = tvMeta?.meta?.name;
      if (chName) res.locals.statLabel = `${chName} [Élő TV]`;
    } else if (result.metaInfo && (result.metaInfo.hungarianTitle || result.metaInfo.englishTitle)) {
      const mTitle = result.metaInfo.hungarianTitle || result.metaInfo.englishTitle;
      const mYear = result.metaInfo.year ? ` (${result.metaInfo.year})` : '';
      res.locals.statLabel = `${mTitle}${mYear}`;
    }

    if (config.previewMigration) {
      res.setHeader('Cache-Control', 'no-store');
    } else if (cleanStreams.length === 0) {
      res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=120, stale-while-revalidate=300');
    } else if (cleanId.startsWith('mediaklikk-live-')) {
      res.setHeader('Cache-Control', 'private, max-age=60');
    } else if (isLive) {
      res.setHeader('Cache-Control', 'public, max-age=180, s-maxage=300, stale-while-revalidate=600');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=1800, stale-while-revalidate=3600');
    }

    res.json({ streams: cleanStreams });
  } catch (err) {
    log.error('[Server] Stream error:', err);
    res.json({ streams: [] });
  }
}

const streamRoutes = [
  '/stream/:type/:id.json',
  '/stream/:type/:id',
  '/stream/:type/:prefix/:id.json',
  '/stream/:type/:prefix/:id'
];
const configuredStreamRoutes = [
  '/:config/stream/:type/:id.json',
  '/:config/stream/:type/:id',
  '/:config/stream/:type/:prefix/:id.json',
  '/:config/stream/:type/:prefix/:id'
];
router.get(streamRoutes, handleStream);
router.get(configuredStreamRoutes, handleStream);

module.exports = router;
module.exports.sanitizeMetaPreview = sanitizeMetaPreview;
