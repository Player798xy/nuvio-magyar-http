/**
 * JSON APIs of the configurator: episodes, search, stream tester, provider test, runtime info.
 */
const {
  ALL_SCRAPERS,
  getCdnPublicBaseUrl,
  getRuntimeNoticeMeta,
  handleStreamRequest,
  rewriteMetaMediaUrls
} = require('../../addon');
const { searchCatalog } = require('../../meta-search');
const { getSeriesEpisodes } = require('../../utils/meta');
const { getClientIp, getHostUrl, parseConfig } = require('../request');
const router = require('express').Router();

// 8. Episodes API for Season/Episode selector
router.get('/api/episodes', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const id = (req.query.id || '').trim();
  if (!id) return res.status(400).json({ error: 'Missing id param' });
  try {
    let targetId = id;
    if (!id.startsWith('tt') && !id.startsWith('tmdb:') && !id.startsWith('mediaklikk:') && !id.startsWith('netmozi:') && !id.startsWith('tvdb:')) {
      const seriesResults = await searchCatalog('series', id);
      const cleanQ = id.toLowerCase().trim();
      const best = (seriesResults || []).find(s => s.name.toLowerCase().includes(cleanQ)) || seriesResults?.[0];
      if (best && best.id) {
        targetId = best.id;
      }
    }
    const data = await getSeriesEpisodes(targetId);
    if (data) {
      res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
      return res.json(data);
    }
    res.json({ meta: null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function scoreSearchRelevance(itemTitle, query, itemId = '') {
  if (!itemTitle || !query) return 0;
  const normTitle = (itemTitle || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const normQuery = query.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  let baseScore = 0;
  if (normTitle === normQuery) baseScore = 1000;
  else if (normTitle.startsWith(normQuery)) baseScore = 500;
  else if (normTitle.includes(normQuery)) baseScore = 300;
  else {
    const cleanT = normTitle.replace(/[^a-z0-9]/g, '');
    const cleanQ = normQuery.replace(/[^a-z0-9]/g, '');
    if (cleanT === cleanQ) baseScore = 1000;
    else if (cleanT.includes(cleanQ)) baseScore = 850;
    else if (cleanQ.includes(cleanT)) baseScore = 750;
    else {
      let fusedBonus = 0;
      if (cleanQ.includes('hoho') && cleanT.includes('hoho')) fusedBonus += 300;
      if (cleanQ.includes('horgasz') && cleanT.includes('horgasz')) fusedBonus += 500;
      if (fusedBonus > 0) return fusedBonus;

      const queryWords = normQuery.split(/\s+/).filter(w => w.length > 1);
      if (queryWords.length === 0) return 0;

      let matchedWords = 0;
      for (const w of queryWords) {
        if (normTitle.includes(w)) matchedWords++;
      }

      if (matchedWords === queryWords.length) {
        baseScore = 200 + (matchedWords * 25);
      } else {
        baseScore = matchedWords * 10;
      }
    }
  }

  if (itemId && itemId.startsWith('tt')) {
    baseScore += 50;
  }

  return baseScore;
}

// 9. Search API for web landing page
router.get('/api/search', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=1800, s-maxage=7200, stale-while-revalidate=86400');
  const query = req.query.q || '';
  const filterType = req.query.type;
  const sendCdnResults = (items) => {
    const cdnBase = getCdnPublicBaseUrl();
    return res.json({ results: cdnBase ? (items || []).map(m => rewriteMetaMediaUrls(m, cdnBase)) : items });
  };
  try {
    if (filterType === 'tv') {
      const results = await searchCatalog('tv', query);
      return sendCdnResults(results);
    }
    if (filterType === 'movie') {
      const results = await searchCatalog('movie', query);
      return sendCdnResults(results);
    }
    if (filterType === 'classics') {
      const results = await searchCatalog('series', query, 'hu-mediaklikk-classics');
      return sendCdnResults(results);
    }
    if (filterType === 'series') {
      const results = await searchCatalog('series', query);
      return sendCdnResults(results);
    }

    const [tvResults, movieResults, seriesResults] = await Promise.all([
      searchCatalog('tv', query),
      searchCatalog('movie', query),
      searchCatalog('series', query)
    ]);

    if (!query) {
      const topPicks = [
        tvResults.find(x => x.id === 'mediaklikk-live-m4'),
        seriesResults.find(x => x.id === 'tt0154077'),
        seriesResults.find(x => x.id === 'tt0861751'),
        movieResults.find(x => x.id === 'tt0179955'),
        movieResults.find(x => x.id === 'tt0121403'),
        seriesResults.find(x => x.id === 'tt0129719'),
        seriesResults.find(x => x.id === 'tt0056789'),
        tvResults.find(x => x.id === 'mediaklikk-live-m1'),
        movieResults.find(x => x.id === 'tt0131636'),
        seriesResults.find(x => x.id === 'tt8111088'),
        movieResults.find(x => x.id === 'tt0257290'),
        seriesResults.find(x => x.id === 'tt0136650'),
        tvResults.find(x => x.id === 'mediaklikk-live-duna'),
        tvResults.find(x => x.id === 'mediaklikk-live-m2'),
      ].filter(Boolean);

      const seen = new Set(topPicks.map(x => x.id));
      const combined = [...topPicks];
      for (const item of [...tvResults, ...seriesResults, ...movieResults]) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          combined.push(item);
        }
      }
      return sendCdnResults(combined);
    }

    const seen = new Set();
    const combined = [];
    for (const item of [...tvResults, ...seriesResults, ...movieResults]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        combined.push(item);
      }
    }
    if (query) {
      combined.sort((a, b) => scoreSearchRelevance(b.name, query, b.id) - scoreSearchRelevance(a.name, query, a.id));
    }
    sendCdnResults(combined);
  } catch (err) {
    res.status(500).json({ error: err.message, results: [] });
  }
});

// 10. Diagnostic & Live Test API for the web landing page
router.get('/api/test', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  let id = (req.query.id || 'tt0179955').trim();
  const typeParam = req.query.type;
  const reqSeason = req.query.season ? parseInt(req.query.season, 10) : null;
  const reqEpisode = req.query.episode ? parseInt(req.query.episode, 10) : null;
  const config = parseConfig(null, req.query);
  config.hostUrl = getHostUrl(req);
  config.clientIp = getClientIp(req);

  const startMs = Date.now();

  if (id.startsWith('mediaklikk-live-') || id.startsWith('onlinestream-live-')) {
    try {
      const liveResult = await handleStreamRequest('movie', id, config);
      return res.json({
        streams: liveResult.streams || [],
        queryId: id,
        durationMs: Date.now() - startMs
      });
    } catch (e) {
      return res.status(500).json({ error: e.message, streams: [] });
    }
  }

  let matchedItem = null;
  if (!id.startsWith('tt') && !id.startsWith('tmdb:') && !id.startsWith('mediaklikk:') && !id.startsWith('netmozi:') && !id.startsWith('tvdb:') && !id.startsWith('onlinestream-live-')) {
    try {
      const [movies, series] = await Promise.all([
        typeParam === 'series' ? Promise.resolve([]) : searchCatalog('movie', id),
        typeParam === 'movie' ? Promise.resolve([]) : searchCatalog('series', id)
      ]);
      const cleanId = id.toLowerCase().trim();
      const exactMovie = (movies || []).find(m => m.name.toLowerCase().includes(cleanId));
      const exactSeries = (series || []).find(s => s.name.toLowerCase().includes(cleanId));

      matchedItem = typeParam === 'series'
        ? (exactSeries || series?.[0])
        : typeParam === 'movie'
        ? (exactMovie || movies?.[0])
        : (exactMovie || exactSeries || movies?.[0] || series?.[0]);

      if (matchedItem) {
        id = matchedItem.id;
      }
    } catch (e) {}
  }

  if (id.startsWith('mediaklikk-live-') || id.startsWith('onlinestream-live-')) {
    try {
      const liveResult = await handleStreamRequest('movie', id, config);
      return res.json({
        streams: liveResult.streams || [],
        matchedItem,
        queryId: id,
        durationMs: Date.now() - startMs
      });
    } catch (e) {
      return res.status(500).json({ error: e.message, streams: [] });
    }
  }

  const isSeries = typeParam === 'series' ||
    (matchedItem && matchedItem.type === 'series') ||
    (id.includes(':') && !id.startsWith('mediaklikk:program:')) ||
    id.startsWith('mediaklikk:program:') ||
    id.startsWith('netmozi:series:');

  let seriesBaseId = null;
  let targetSeason = reqSeason || 1;
  let targetEpisode = reqEpisode || 1;

  if (isSeries) {
    if (id.startsWith('mediaklikk:program:')) {
      const parts = id.split(':');
      if (parts.length >= 5) {
        seriesBaseId = parts.slice(0, parts.length - 2).join(':');
        targetSeason = reqSeason || parseInt(parts[parts.length - 2], 10) || 1;
        targetEpisode = reqEpisode || parseInt(parts[parts.length - 1], 10) || 1;
      } else {
        seriesBaseId = id;
      }
      id = `${seriesBaseId}:${targetSeason}:${targetEpisode}`;
    } else if (id.startsWith('netmozi:series:')) {
      const parts = id.split(':');
      seriesBaseId = `netmozi:series:${parts[2]}`;
      if (parts.length >= 5 && /^\d+$/.test(parts[3]) && /^\d+$/.test(parts[4])) {
        targetSeason = reqSeason || parseInt(parts[3], 10) || 1;
        targetEpisode = reqEpisode || parseInt(parts[4], 10) || 1;
      }
      id = `${seriesBaseId}:${targetSeason}:${targetEpisode}`;
    } else if (id.startsWith('tt') || id.startsWith('tmdb:') || id.startsWith('tvdb:')) {
      const parts = id.split(':');
      seriesBaseId = parts[0];
      if (id.startsWith('tmdb:')) seriesBaseId = `tmdb:${parts[1]}`;
      if (id.startsWith('tvdb:')) seriesBaseId = `tvdb:${parts[1]}`;
      if (parts.length >= 3 && /^\d+$/.test(parts[parts.length - 2]) && /^\d+$/.test(parts[parts.length - 1])) {
        targetSeason = reqSeason || parseInt(parts[parts.length - 2], 10) || 1;
        targetEpisode = reqEpisode || parseInt(parts[parts.length - 1], 10) || 1;
      }
      id = `${seriesBaseId}:${targetSeason}:${targetEpisode}`;
    } else {
      seriesBaseId = id.split(':')[0];
      id = `${seriesBaseId}:${targetSeason}:${targetEpisode}`;
    }
  }

  const type = isSeries ? 'series' : (typeParam || 'movie');
  try {
    const [result, seriesMeta] = await Promise.all([
      handleStreamRequest(type, id, config),
      isSeries && seriesBaseId ? getSeriesEpisodes(seriesBaseId) : Promise.resolve(null)
    ]);
    const durationMs = Date.now() - startMs;
    const seriesEpisodes = seriesMeta ? {
      id: seriesBaseId,
      name: seriesMeta.name,
      seasons: seriesMeta.seasons,
      currentSeason: targetSeason,
      currentEpisode: targetEpisode
    } : null;

    res.json({
      ...result,
      queryId: id,
      matchedItem,
      seriesEpisodes,
      durationMs
    });
  } catch (err) {
    res.status(500).json({ error: err.message, streams: [] });
  }
});

// 11. Provider Diagnostic / Tester Endpoint
router.get('/api/provider-test', async (req, res) => {
  const providerId = (req.query.provider || '').toLowerCase().trim();
  const rawTitle = (req.query.title || 'Macskafogó').trim();
  const type = req.query.type || 'movie';
  const season = req.query.season ? parseInt(req.query.season, 10) : null;
  const episode = req.query.episode ? parseInt(req.query.episode, 10) : null;
  const clientIp = getClientIp(req);

  const scraper = ALL_SCRAPERS.find(s => s.id === providerId);
  if (!scraper) {
    return res.status(400).json({
      ok: false,
      error: `Ismeretlen szolgáltató: ${providerId}`,
      available: ALL_SCRAPERS.map(s => s.id)
    });
  }

  const t0 = Date.now();
  try {
    const meta = {
      hungarianTitle: rawTitle,
      englishTitle: rawTitle,
      searchTitles: [rawTitle],
      type,
      season,
      episode,
      hostUrl: getHostUrl(req),
      clientIp
    };

    const streams = await Promise.race([
      scraper.fn(meta),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Időtúllépés (15s)')), 15000))
    ]);

    const durationMs = Date.now() - t0;
    res.json({
      ok: true,
      provider: scraper.id,
      name: scraper.name,
      title: rawTitle,
      count: (streams || []).length,
      durationMs,
      streams: streams || []
    });
  } catch (err) {
    const durationMs = Date.now() - t0;
    res.json({
      ok: false,
      provider: scraper.id,
      name: scraper.name,
      title: rawTitle,
      count: 0,
      durationMs,
      error: err.message,
      streams: []
    });
  }
});

// Runtime & Migration Metadata API (used by configurator & /uj-link migration page)
router.get('/api/runtime-info', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const cfg = parseConfig(null, req.query);
  cfg.hostUrl = getHostUrl(req);
  if (cfg.previewMigration) {
    res.setHeader('Cache-Control', 'no-store');
  } else {
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400');
  }
  res.json(getRuntimeNoticeMeta(cfg));
});

module.exports = router;
