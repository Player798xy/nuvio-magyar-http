/**
 * Built-in live TV data (data/live-tv.json): format and consistency checks, so data mistakes
 * (a channel pointing at another channel's stream, a wrong category, a typo in a link) are caught
 * before they reach users.
 * Run: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const raw = require('../data/live-tv.json');
const { validateChannelData, channels, categories } = require('../src/channel-data');
const { normalizeStreamUrl } = require('../src/livetv');

test('data/live-tv.json passes the start-up validation', () => {
  assert.deepEqual(validateChannelData(raw), []);
  assert.ok(channels.length >= 150);
  assert.equal(categories.length, 6);
});

test('every category has channels and every channel a known category', () => {
  const ids = new Set(categories.map(c => c.id));
  for (const ch of channels) assert.ok(ids.has(ch.category), `${ch.name}: ${ch.category}`);
  for (const c of categories) assert.ok(channels.some(ch => ch.category === c.id), `${c.id} is empty`);
});

test('no stream link is shared by two different channels (except declared duplicates)', () => {
  // RTL Klub is a known duplicate of RTL and is merged into it at runtime (src/livetv.js)
  const declaredDuplicates = [['RTL', 'RTL Klub']];
  const allowed = new Set(declaredDuplicates.map(pair => pair.slice().sort().join('|')));
  const owners = new Map();
  for (const ch of channels) {
    for (const s of ch.streams) {
      for (const url of [s.url, s.onlineUrl]) {
        if (!url) continue;
        const key = normalizeStreamUrl(url);
        if (!owners.has(key)) owners.set(key, new Set());
        owners.get(key).add(ch.name);
      }
    }
  }
  const shared = [...owners].filter(([, names]) => names.size > 1)
    .filter(([, names]) => !allowed.has([...names].sort().join('|')));
  assert.deepEqual(shared.map(([url, names]) => `${[...names].join(' + ')}: ${url}`), []);
});

test('verified heights only refer to existing channels', () => {
  const channelIds = new Set(channels.map(ch => ch.channelId));
  for (const id of Object.keys(raw.channelHeights)) assert.ok(channelIds.has(id), `height for unknown channel ${id}`);
});

test('the validator rejects broken data', () => {
  const broken = JSON.parse(JSON.stringify(raw));
  broken.channels[0].category = 'nincs-ilyen';
  broken.channels[1].id = broken.channels[2].id;
  broken.channels[3].streams[0].url = 'ftp://rossz/link';
  const problems = validateChannelData(broken);
  assert.ok(problems.some(p => p.includes('unknown category')));
  assert.ok(problems.some(p => p.includes('duplicate id')));
  assert.ok(problems.some(p => p.includes('not an http(s) link')));
});
