/**
 * HTTP server wiring (server.js + src/server/*): middleware order, CORS, private prefix, routes.
 * No external network needed.
 * Run: npm test
 */
process.env.LIVE_CHECK = '0';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../server');

let server;
let base;
test.before(async () => {
  server = http.createServer(app);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => {
  server.closeAllConnections();
  server.close();
});

test('health answers with the package version and CORS headers', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  assert.equal(res.headers.get('access-control-allow-methods'), 'GET, POST, OPTIONS');
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.version, require('../package.json').version);
  assert.equal(typeof body.tmdb, 'boolean');
});

test('CORS preflight', async () => {
  const res = await fetch(`${base}/manifest.json`, { method: 'OPTIONS', headers: { Origin: 'https://web.stremio.com', 'Access-Control-Request-Method': 'GET' } });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
});

test('manifest, configured manifest and configurator page', async () => {
  const m = await (await fetch(`${base}/manifest.json`)).json();
  assert.equal(m.id, 'org.nuvio.magyar.http');
  assert.ok(m.catalogs.some(c => c.id === 'hu-live-tv'));
  const slug = Buffer.from(JSON.stringify({ vodCatalogs: false, liveCatalogs: false })).toString('base64url');
  const configured = await (await fetch(`${base}/${slug}/manifest.json`)).json();
  assert.equal(configured.catalogs.length, 0);
  const page = await fetch(`${base}/configure`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match(await page.text(), /Magyar Streaming/);
});

test('static files are served from public/', async () => {
  const res = await fetch(`${base}/logo.svg`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('cache-control'), /max-age=86400/);
});

test('ACCESS_KEY: only the /p/<key>/ prefix works', async () => {
  process.env.ACCESS_KEY = 'titok123';
  try {
    assert.equal((await fetch(`${base}/manifest.json`)).status, 404);
    const ok = await fetch(`${base}/p/titok123/manifest.json`);
    assert.equal(ok.status, 200);
    assert.equal((await fetch(`${base}/api/health`)).status, 200, 'health stays public');
  } finally {
    delete process.env.ACCESS_KEY;
  }
});

test('configurator assets are versioned by content and served', async () => {
  const html = await (await fetch(`${base}/configure`)).text();
  const css = html.match(/\/assets\/configurator\.css\?v=([a-f0-9]{10})/);
  const js = html.match(/\/assets\/configurator\.js\?v=([a-f0-9]{10})/);
  assert.ok(css && js, 'versioned asset links');
  assert.equal(css[1], js[1]);
  assert.ok(!html.includes('__ASSET_VERSION__'));
  assert.equal((await fetch(`${base}/assets/configurator.js`)).status, 200);
  assert.equal((await fetch(`${base}/assets/configurator.css`)).status, 200);
});

test('no third-party analytics unless CF_ANALYTICS_TOKEN is set', async () => {
  const html = await (await fetch(`${base}/configure`)).text();
  assert.ok(!html.includes('cloudflareinsights'));
  assert.ok(!html.includes('__ANALYTICS__'));
});
