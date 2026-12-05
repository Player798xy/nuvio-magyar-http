/**
 * Addon configuration parsing: base64url JSON, pipe-delimited and query-string formats.
 * These tests pin the existing behaviour (including its quirks) so the parser can be refactored safely.
 * Run: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseConfig, DEFAULT_CONFIG, getManifest } = require('../src/addon');

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');

test('defaults without any configuration', () => {
  const c = parseConfig(null, {});
  assert.deepEqual(c.sources, DEFAULT_CONFIG.sources);
  assert.deepEqual(c.catalogs, DEFAULT_CONFIG.catalogs);
  assert.deepEqual(c.qualities, ['1080p', '720p', '480p', '360p']);
  assert.equal(c.subtitles, true);
  assert.equal(c.vodCatalogs, true);
  assert.equal(c.liveCatalogs, true);
  assert.equal(c.builtinLive, true);
  assert.deepEqual(c.m3u, []);
  assert.equal(c.timeoutMs, 6500);
  assert.equal(c.maxResults, 25);
  assert.equal(c.configSlug, undefined);
});

test('base64url JSON config', () => {
  const c = parseConfig(b64({
    sources: ['videa', 'Indavideo'],
    resolutions: ['1080P'],
    catalogs: [' hu-live-film ', '', 'hu-trending-movies'],
    subtitles: 'ki',
    vodCatalogs: false,
    liveCatalogs: 'no',
    builtinLive: 0,
    m3u: [{ url: 'https://a.example/x.m3u', name: 'Lista', home: true }, 'ftp://rossz'],
    timeout: 20
  }));
  assert.deepEqual(c.sources, ['videa', 'Indavideo'], 'JSON lists are kept as given');
  assert.deepEqual(c.qualities, ['1080P']);
  assert.deepEqual(c.catalogs, ['hu-live-film', 'hu-trending-movies']);
  assert.equal(c.subtitles, false);
  assert.equal(c.vodCatalogs, false);
  assert.equal(c.liveCatalogs, false);
  assert.equal(c.builtinLive, false);
  assert.deepEqual(c.m3u, [{ url: 'https://a.example/x.m3u', enabled: true, name: 'Lista', home: true }]);
  assert.equal(c.timeoutMs, 20000);
  assert.equal(c.configSlug, b64({
    sources: ['videa', 'Indavideo'], resolutions: ['1080P'], catalogs: [' hu-live-film ', '', 'hu-trending-movies'],
    subtitles: 'ki', vodCatalogs: false, liveCatalogs: 'no', builtinLive: 0,
    m3u: [{ url: 'https://a.example/x.m3u', name: 'Lista', home: true }, 'ftp://rossz'], timeout: 20
  }));
});

test('JSON: empty sources/qualities keep the defaults, empty catalogs means none', () => {
  const c = parseConfig(b64({ sources: [], qualities: [], catalogs: [] }));
  assert.deepEqual(c.sources, DEFAULT_CONFIG.sources);
  assert.deepEqual(c.qualities, DEFAULT_CONFIG.qualities);
  assert.deepEqual(c.catalogs, []);
});

test('JSON: qualities wins over resolutions; subs / noSubs aliases', () => {
  assert.deepEqual(parseConfig(b64({ qualities: ['720p'], resolutions: ['1080p'] })).qualities, ['720p']);
  assert.equal(parseConfig(b64({ subs: false })).subtitles, false);
  assert.equal(parseConfig(b64({ noSubs: true })).subtitles, false);
  assert.equal(parseConfig(b64({ noSubs: false })).subtitles, true);
  assert.equal(parseConfig(b64({ subtitles: true, noSubs: true })).subtitles, true, 'subtitles wins over noSubs');
  assert.equal(parseConfig(b64({ subtitles: 'valami' })).subtitles, true, 'unknown value keeps the current value');
});

test('JSON: timeout in seconds (<= 60) or milliseconds', () => {
  assert.equal(parseConfig(b64({ timeout: 60 })).timeoutMs, 60000);
  assert.equal(parseConfig(b64({ timeout: 9000 })).timeoutMs, 9000);
  assert.equal(parseConfig(b64({ timeout: 'x' })).timeoutMs, 6500);
});

test('pipe-delimited config', () => {
  const c = parseConfig('sources=Videa,MEDIAKLIKK|res=1080P,720p|cat=hu-live-film|subs=off|vod=0|live=ki|timeout=15');
  assert.deepEqual(c.sources, ['videa', 'mediaklikk'], 'pipe lists are lower-cased');
  assert.deepEqual(c.qualities, ['1080p', '720p']);
  assert.deepEqual(c.catalogs, ['hu-live-film']);
  assert.equal(c.subtitles, false);
  assert.equal(c.vodCatalogs, false);
  assert.equal(c.liveCatalogs, false);
  assert.equal(c.timeoutMs, 15000);
  assert.equal(c.configSlug, 'sources=Videa,MEDIAKLIKK|res=1080P,720p|cat=hu-live-film|subs=off|vod=0|live=ki|timeout=15');
});

test('pipe-delimited: other separators, aliases, nosubs, empty values ignored', () => {
  const c = parseConfig('catalogs:hu-a,hu-b;resolutions=480p&nosubs=1&sources=&livecatalogs=yes&vodcatalogs=no');
  assert.deepEqual(c.catalogs, ['hu-a', 'hu-b']);
  assert.deepEqual(c.qualities, ['480p']);
  assert.equal(c.subtitles, false);
  assert.deepEqual(c.sources, DEFAULT_CONFIG.sources, 'an empty value is ignored');
  assert.equal(c.liveCatalogs, true);
  assert.equal(c.vodCatalogs, false);
  assert.deepEqual(parseConfig('qualities=360P').qualities, ['360p']);
  assert.equal(parseConfig('subtitles=no').subtitles, false);
});

test('pipe-delimited: URL-encoded slug is decoded first', () => {
  assert.deepEqual(parseConfig(encodeURIComponent('sources=videa|res=720p')).qualities, ['720p']);
});

test('query string', () => {
  const c = parseConfig(null, {
    sources: 'Videa, Indavideo',
    qualities: '1080P',
    catalogs: 'hu-live-film,,hu-x',
    subs: 'false',
    vodCatalogs: 'off',
    liveCatalogs: '0',
    builtinLive: 'no',
    m3u: 'https://a.example/1.m3u',
    stage: ' Beta ',
    previewMigration: '1',
    timeout: '30'
  });
  assert.deepEqual(c.sources, ['videa', 'indavideo']);
  assert.deepEqual(c.qualities, ['1080p']);
  assert.deepEqual(c.catalogs, ['hu-live-film', 'hu-x']);
  assert.equal(c.subtitles, false);
  assert.equal(c.vodCatalogs, false);
  assert.equal(c.liveCatalogs, false);
  assert.equal(c.builtinLive, false);
  assert.deepEqual(c.m3u, [{ url: 'https://a.example/1.m3u', enabled: true }]);
  assert.equal(c.stage, 'beta');
  assert.equal(c.previewMigration, true);
  assert.equal(c.timeoutMs, 30000);
});

test('query string: resolutions wins over qualities; subtitles > subs > noSubs', () => {
  assert.deepEqual(parseConfig(null, { resolutions: '720p', qualities: '1080p' }).qualities, ['720p']);
  assert.equal(parseConfig(null, { subtitles: 'true', subs: 'false' }).subtitles, true);
  assert.equal(parseConfig(null, { noSubs: 'true' }).subtitles, false);
  assert.equal(parseConfig(null, { previewMigration: 'valami' }).previewMigration, false);
  assert.equal(parseConfig(null, { sources: '' }).sources.length, DEFAULT_CONFIG.sources.length);
});

test('the slug overrides the query string', () => {
  const c = parseConfig(b64({ subtitles: true }), { subtitles: 'false', sources: 'videa' });
  assert.equal(c.subtitles, true);
  assert.deepEqual(c.sources, ['videa'], 'query values not in the slug stay');
});

test('a slug that is not JSON is read as pipe-delimited', () => {
  assert.deepEqual(parseConfig('bm90IGpzb24').sources, DEFAULT_CONFIG.sources);
  assert.equal(parseConfig('bm90IGpzb24').configSlug, 'bm90IGpzb24');
});

test('manifest reflects the configuration', () => {
  const m = getManifest(parseConfig(b64({ subtitles: false, qualities: ['1080p'] })));
  assert.equal(m.version, require('../package.json').version);
  assert.ok(!m.resources.some(r => r.name === 'subtitles'));
  assert.match(m.name, /felirat KI/);
  assert.match(m.name, /1080p/);
  assert.equal(getManifest(parseConfig(b64({ vodCatalogs: false, liveCatalogs: false }))).catalogs.length, 0);
});
