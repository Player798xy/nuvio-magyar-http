/**
 * Live TV helpers: legacy HLS redirect, VLC / IPTV playlists, generated channel artwork and the
 * MTVA live HLS endpoint.
 */
const { getCdnPublicBaseUrl, rewriteStaticAssetUrl } = require('../../addon');
const { getLiveHlsStream, getRewrittenMasterPlaylist } = require('../../scrapers/mediaklikk');
const { getOnlineStreamMeta } = require('../../scrapers/onlinestream');
const { generateTvBackgroundSvg, generateTvLogoSvg, generateTvPosterSvg } = require('../../tv_graphics');
const log = require('../../utils/logger');
const { getClientIp, getHostUrl } = require('../request');
const fs = require('fs');
const path = require('path');
const router = require('express').Router();
const ROOT_DIR = path.join(__dirname, '..', '..', '..');

// 7. Live TV HLS Master Playlist Rewriter (Orders 1080p Full HD first so Nuvio starts in 1080p)

// 7b. Zero-Proxy Redirect Endpoint (legacy /proxy/hls URLs redirect directly with 0 server transfer)
router.all(['/proxy/hls.m3u8', '/proxy/hls'], (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).send('Method Not Allowed');
  }

  const targetUrl = String(req.query.url || '').trim();
  if (!/^https?:\/\//i.test(targetUrl)) {
    return res.status(400).send('#EXTM3U\n#EXT-X-ERROR: Missing or invalid url param\n');
  }

  return res.redirect(302, targetUrl);
});

// 7b2. XSPF Playlist Endpoint for VLC Media Player and Kodi
router.get(['/playlist.xspf', '/tv.xspf'], async (req, res) => {
  res.setHeader('Content-Type', 'application/xspf+xml; charset=utf-8');
  res.setHeader('Content-Disposition', 'inline; filename="nuvio-magyar-tv.xspf"');
  res.setHeader('Access-Control-Allow-Origin', '*');

  const hostUrl = getHostUrl(req);
  const { ALL_CHANNELS, ONLINESTREAM_CATEGORIES } = require('./src/scrapers/onlinestream');
  const catMap = new Map(ONLINESTREAM_CATEGORIES.map(c => [c.id, c.name]));

  const escapeXml = (unsafe) => (unsafe || '').replace(/[<>&'"]/g, c => {
    switch (c) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case '\'': return '&apos;';
      case '"': return '&quot;';
    }
  });

  const tracks = [];
  for (const ch of ALL_CHANNELS) {
    const catName = catMap.get(ch.category) || 'Magyar TV';
    let targetStream = '';

    if (ch.channelId === '4740') {
      targetStream = 'https://videa.hu/static/live/8.3754346.2530409.1.0.1.1/index.m3u8';
    } else if (ch.streams && ch.streams.length > 0) {
      targetStream = ch.streams[0].url || ch.streams[0].playerUrl;
    }

    if (!targetStream && ch.mtvaKey) {
      targetStream = `${hostUrl}/api/live/mtv1live.m3u8`;
    }

    if (targetStream) {
      const logoUrl = rewriteStaticAssetUrl(`${hostUrl}/tv-logos/${ch.channelId}.png`, getCdnPublicBaseUrl());
      tracks.push(`    <track>
      <title>${escapeXml(ch.name)}</title>
      <creator>${escapeXml(catName)}</creator>
      <album>Nuvio Magyar TV</album>
      <location>${escapeXml(targetStream)}</location>
      <image>${escapeXml(logoUrl)}</image>
      <annotation>${escapeXml(ch.description)}</annotation>
    </track>`);
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<playlist version="1" xmlns="http://xspf.org/ns/0/">
  <title>Nuvio Magyar TV - Élő TV Csatornák (112 Adó)</title>
  <creator>Nuvio Magyar Streaming Pro</creator>
  <info>${hostUrl}</info>
  <trackList>
${tracks.join('\n')}
  </trackList>
</playlist>`;

  res.send(xml);
});

// 7b3. M3U / M3U8 Playlist Endpoint for IPTV Players
router.get(['/playlist.m3u', '/playlist.m3u8', '/tv.m3u', '/tv.m3u8'], async (req, res) => {
  res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
  res.setHeader('Content-Disposition', 'inline; filename="nuvio-magyar-tv.m3u"');
  res.setHeader('Access-Control-Allow-Origin', '*');

  const hostUrl = getHostUrl(req);
  const { ALL_CHANNELS, ONLINESTREAM_CATEGORIES } = require('./src/scrapers/onlinestream');
  const catMap = new Map(ONLINESTREAM_CATEGORIES.map(c => [c.id, c.name]));

  const lines = ['#EXTM3U name="Nuvio Magyar TV"'];

  for (const ch of ALL_CHANNELS) {
    const catName = catMap.get(ch.category) || 'Magyar TV';
    let targetStream = '';

    if (ch.channelId === '4740') {
      targetStream = 'https://videa.hu/static/live/8.3754346.2530409.1.0.1.1/index.m3u8';
    } else if (ch.streams && ch.streams.length > 0) {
      targetStream = ch.streams[0].url || ch.streams[0].playerUrl;
    }

    if (targetStream) {
      const logoUrl = rewriteStaticAssetUrl(`${hostUrl}/tv-logos/${ch.channelId}.png`, getCdnPublicBaseUrl());
      lines.push(`#EXTINF:-1 tvg-id="${ch.channelId}" tvg-name="${ch.name}" tvg-logo="${logoUrl}" group-title="${catName}",${ch.name}`);
      lines.push(targetStream);
    }
  }

  res.send(lines.join('\n'));
});

// 7c. High-Resolution Dynamic TV Artwork (600x900 PNG Poster, 1280x720 PNG Backdrop, 500x500 PNG Logo)
router.get(['/tv-poster/:id', '/tv-poster/:id.png', '/tv-poster/:id.svg'], (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800');
  const rawId = (req.params.id || '').replace(/\.(svg|png)$/i, '');
  const pngPath = path.join(ROOT_DIR, 'public', 'tv-posters', `${rawId}.png`);
  if (fs.existsSync(pngPath)) {
    const cdnBase = getCdnPublicBaseUrl();
    if (cdnBase) return res.redirect(302, `${cdnBase}/tv-posters/${rawId}.png`);
    res.setHeader('Content-Type', 'image/png');
    return res.sendFile(pngPath);
  }
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  const meta = getOnlineStreamMeta(rawId, getHostUrl(req));
  const chData = meta?.meta || { name: 'Élő TV', category: 'hu-live-orszagos' };
  res.send(generateTvPosterSvg(chData));
});

router.get(['/tv-background/:id', '/tv-background/:id.png', '/tv-background/:id.svg'], (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800');
  const rawId = (req.params.id || '').replace(/\.(svg|png)$/i, '');
  const pngPath = path.join(ROOT_DIR, 'public', 'tv-backgrounds', `${rawId}.png`);
  if (fs.existsSync(pngPath)) {
    const cdnBase = getCdnPublicBaseUrl();
    if (cdnBase) return res.redirect(302, `${cdnBase}/tv-backgrounds/${rawId}.png`);
    res.setHeader('Content-Type', 'image/png');
    return res.sendFile(pngPath);
  }
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  const meta = getOnlineStreamMeta(rawId, getHostUrl(req));
  const chData = meta?.meta || { name: 'Élő TV', category: 'hu-live-orszagos' };
  res.send(generateTvBackgroundSvg(chData));
});

router.get(['/tv-logo/:id', '/tv-logo/:id.png', '/tv-logo/:id.svg'], (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800');
  const rawId = (req.params.id || '').replace(/\.(svg|png)$/i, '');
  const pngPath = path.join(ROOT_DIR, 'public', 'tv-logos', `${rawId}.png`);
  if (fs.existsSync(pngPath)) {
    const cdnBase = getCdnPublicBaseUrl();
    if (cdnBase) return res.redirect(302, `${cdnBase}/tv-logos/${rawId}.png`);
    res.setHeader('Content-Type', 'image/png');
    return res.sendFile(pngPath);
  }
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  const meta = getOnlineStreamMeta(rawId, getHostUrl(req));
  const chData = meta?.meta || { name: 'Élő TV', category: 'hu-live-orszagos' };
  res.send(generateTvLogoSvg(chData));
});

router.get(['/api/live/:streamId', '/hls/live/:streamId'], async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  const rawStreamId = (req.params.streamId || 'mtv4live').replace(/\.m3u8$/i, '');
  const quality = req.query.q || '1080p';
  const clientIp = getClientIp(req);

  try {
    const playlist = await getRewrittenMasterPlaylist(rawStreamId, quality, clientIp);
    if (playlist) {
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      return res.send(playlist);
    }

    const originalUrl = await getLiveHlsStream(rawStreamId, clientIp);
    if (originalUrl) {
      return res.redirect(originalUrl);
    }

    res.status(404).send('#EXTM3U\n#EXT-X-ERROR: Stream not found\n');
  } catch (err) {
    log.error(`[Server] Live stream error for ${rawStreamId}:`, err);
    res.status(500).send('#EXTM3U\n#EXT-X-ERROR: Failed to load stream\n');
  }
});

module.exports = router;
