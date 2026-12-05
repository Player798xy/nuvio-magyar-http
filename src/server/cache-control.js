// @ts-check
/**
 * Named Cache-Control policies used by more than one route.
 *
 * max-age: browsers / apps, s-maxage: CDN (Vercel Edge), stale-while-revalidate: how long a stale
 * copy may be served while a fresh one is fetched. One-off values stay next to their route.
 */
module.exports = Object.freeze({
  /** Images, icons and other files that change only with a release. */
  STATIC_ASSET: 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800',
  /** Static HTML files (served by express.static). */
  STATIC_HTML: 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
  /** Rarely changing HTML pages (configurator, migration / support pages). */
  PAGE: 'public, max-age=300, s-maxage=86400, stale-while-revalidate=604800',
  /** Manifest without own M3U playlists. */
  MANIFEST: 'public, max-age=21600, s-maxage=43200, stale-while-revalidate=86400',
  /** Live channel metadata (programme guide changes). */
  LIVE_META: 'public, max-age=60, s-maxage=180, stale-while-revalidate=300',
  /** Catalog search results. */
  SEARCH: 'public, max-age=1800, s-maxage=7200, stale-while-revalidate=86400',
  /** Hourly data (playlists, sitemap, robots). */
  HOURLY: 'public, max-age=3600, s-maxage=86400',
  /** Never cache (diagnostics, private data). */
  NO_STORE: 'no-store',
  /** Never cache, also for old proxies (retired public host, stats). */
  NO_STORE_STRICT: 'no-store, no-cache, must-revalidate, max-age=0'
});
