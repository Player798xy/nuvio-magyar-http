/**
 * Outbound HTTP policy (src/utils/http.js).
 * Run: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { fetch, _internal } = require('../src/utils/http');

let server;
let base;
let hits = {};

test.before(async () => {
  server = http.createServer((req, res) => {
    hits[req.url] = (hits[req.url] || 0) + 1;
    if (req.url === '/flaky' && hits[req.url] === 1) {
      res.statusCode = 429;
      res.setHeader('Retry-After', '0');
      return res.end('slow down');
    }
    if (req.url === '/slow') {
      setTimeout(() => res.end('late'), 1500);
      return;
    }
    if (req.url === '/down') {
      res.statusCode = 503;
      return res.end('down');
    }
    res.end('ok');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => {
  server.closeAllConnections();
  server.close();
});
test.beforeEach(() => { hits = {}; });

test('retry hosts: a 429 is retried once and the second answer is returned', async () => {
  _internal.RETRY_HOSTS.add('127.0.0.1');
  try {
    const res = await fetch(`${base}/flaky`);
    assert.equal(res.status, 200);
    assert.equal(await res.text(), 'ok');
    assert.equal(hits['/flaky'], 2);
    const down = await fetch(`${base}/down`);
    assert.equal(down.status, 503, 'after one retry the last answer is returned');
    assert.equal(hits['/down'], 2);
  } finally {
    _internal.RETRY_HOSTS.delete('127.0.0.1');
  }
});

test('other hosts and non-GET requests are not retried', async () => {
  const res = await fetch(`${base}/flaky`);
  assert.equal(res.status, 429);
  assert.equal(hits['/flaky'], 1);
  _internal.RETRY_HOSTS.add('127.0.0.1');
  try {
    hits = {};
    const post = await fetch(`${base}/flaky`, { method: 'POST', body: 'x' });
    assert.equal(post.status, 429);
    assert.equal(hits['/flaky'], 1);
  } finally {
    _internal.RETRY_HOSTS.delete('127.0.0.1');
  }
});

test('a caller timeout is respected (no retry after an abort)', async () => {
  _internal.RETRY_HOSTS.add('127.0.0.1');
  try {
    const started = Date.now();
    await assert.rejects(fetch(`${base}/slow`, { signal: AbortSignal.timeout(300) }));
    assert.ok(Date.now() - started < 1000, 'aborted at the caller timeout');
    assert.equal(hits['/slow'], 1, 'not retried');
  } finally {
    _internal.RETRY_HOSTS.delete('127.0.0.1');
  }
});
