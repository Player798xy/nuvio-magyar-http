/**
 * Pages and service endpoints: migration / support pages, robots.txt, sitemap, stats, health
 * and the configurator HTML.
 */
const pkg = require('../../../package.json');
const { hasTmdbKey } = require('../../config');
const {
  exportStatsBackup,
  getStatsSnapshot,
  importStatsBackup,
  isAuthorizedStatsRequest,
  renderStatsHtml
} = require('../../stats');
const { isVercelRequest } = require('../middleware');
const { getHostUrl } = require('../request');
const express = require('express');
const crypto = require('node:crypto');
const fs = require('fs');
const path = require('path');
const CACHE = require('../cache-control');
const router = express.Router();
const ROOT_DIR = path.join(__dirname, '..', '..', '..');

// Static Migration & Ko-fi TV QR Pages
router.get(['/uj-link', '/uj-link.html'], (req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex, follow');
  res.setHeader('Cache-Control', CACHE.PAGE);
  res.sendFile(path.join(ROOT_DIR, 'public', 'uj-link.html'));
});

router.get(['/tamogatas', '/tamogatas.html'], (req, res) => {
  res.setHeader('Cache-Control', CACHE.PAGE);
  res.sendFile(path.join(ROOT_DIR, 'public', 'tamogatas.html'));
});

// SEO: robots.txt & sitemap.xml for private / custom self-hosted deployments
router.get('/robots.txt', (req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', CACHE.HOURLY);
  if (isVercelRequest(req)) {
    return res.send('User-agent: *\nDisallow: /\n');
  }
  const hostUrl = getHostUrl(req);
  res.send(`User-agent: *\nAllow: /\n\nSitemap: ${hostUrl}/sitemap.xml\n`);
});

router.get('/sitemap.xml', (req, res) => {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', CACHE.HOURLY);
  if (isVercelRequest(req)) {
    res.setHeader('X-Robots-Tag', 'noindex, follow');
  }
  const hostUrl = getHostUrl(req);
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${hostUrl}/</loc>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${hostUrl}/configure</loc>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
</urlset>
`);
});

// Private Usage Statistics Dashboard & JSON API (/api/stats)
router.get('/api/stats', async (req, res) => {
  res.setHeader('Cache-Control', CACHE.NO_STORE_STRICT);
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (!isAuthorizedStatsRequest(req)) {
    return res.status(401).json({ error: 'Unauthorized (invalid or missing STATS_KEY)' });
  }

  try {
    const snapshot = await getStatsSnapshot();
    const wantsHtml = req.query.format === 'html' || (req.query.format !== 'json' && String(req.headers.accept || '').includes('text/html'));
    if (wantsHtml) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(renderStatsHtml(snapshot, String(req.query.key || '')));
    }
    res.json(snapshot);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Download full anonymous stats backup JSON
router.get('/api/stats/backup', (req, res) => {
  res.setHeader('Cache-Control', CACHE.NO_STORE_STRICT);
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (!isAuthorizedStatsRequest(req)) {
    return res.status(401).json({ error: 'Unauthorized (invalid or missing STATS_KEY)' });
  }

  const backup = exportStatsBackup();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="nuvio-stats-backup-${backup.dayKey}.json"`);
  res.send(JSON.stringify(backup, null, 2));
});

// Restore previously saved stats backup JSON (strictly requires configured STATS_KEY)
router.post('/api/stats/import', express.json({ limit: '512kb' }), (req, res) => {
  res.setHeader('Cache-Control', CACHE.NO_STORE_STRICT);
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  const configuredKey = String(process.env.STATS_KEY || '').trim();
  if (!configuredKey) {
    return res.status(403).json({ error: 'Set STATS_KEY environment variable before importing stats backups' });
  }
  if (!isAuthorizedStatsRequest(req)) {
    return res.status(401).json({ error: 'Unauthorized (invalid STATS_KEY)' });
  }

  try {
    const restored = importStatsBackup(req.body);
    res.json(restored);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Health check endpoint
router.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    version: pkg.version || '2.8.0',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    // false: TMDB_API_KEY is not set, TMDB-based catalogs/search/metadata are off
    tmdb: hasTmdbKey()
  });
});

let cachedIndexHtml = null;

/** Short content hash of the configurator's CSS + JS, so a new release is never served from cache. */
function getConfiguratorAssetVersion() {
  const hash = crypto.createHash('sha1');
  for (const file of ['configurator.css', 'configurator.js']) {
    hash.update(fs.readFileSync(path.join(ROOT_DIR, 'public', 'assets', file)));
  }
  return hash.digest('hex').slice(0, 10);
}

/**
 * Cloudflare Web Analytics only when the operator configures their own token
 * (CF_ANALYTICS_TOKEN); self-hosted pages no longer report to someone else's account.
 */
function getAnalyticsSnippet() {
  const token = String(process.env.CF_ANALYTICS_TOKEN || '').trim();
  if (!/^[a-f0-9]{16,64}$/i.test(token)) return '';
  return `<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${token}"}'></script>`;
}

function sendConfiguratorHtml(req, res) {
  if (!cachedIndexHtml) {
    cachedIndexHtml = fs.readFileSync(path.join(ROOT_DIR, 'public', 'index.html'), 'utf8')
      .replace(/__ASSET_VERSION__/g, getConfiguratorAssetVersion())
      .replace('<!--__ANALYTICS__-->', getAnalyticsSnippet());
  }
  const prefix = req._privatePrefix || '';
  if (!prefix) {
    res.setHeader('Cache-Control', CACHE.PAGE);
    return res.type('html').send(cachedIndexHtml);
  }
  res.setHeader('Cache-Control', 'private, no-store');
  const rewritten = cachedIndexHtml.replace(
    /(href|src)="\/(assets\/|logo\.svg|logo\.png|favicon\.ico|configure|playlist\.xspf|playlist\.m3u|live_stream_speed_benchmark\.xlsx|live_tv_1080p_audit\.xlsx)/g,
    `$1="${prefix}/$2`
  );
  return res.type('html').send(rewritten);
}

// Configure & Index Routes
router.get(['/configure', '/:config/configure'], (req, res) => {
  return sendConfiguratorHtml(req, res);
});

// Catch-all route to serve index.html for root
router.get('/', (req, res) => {
  return sendConfiguratorHtml(req, res);
});

module.exports = router;
