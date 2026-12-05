/**
 * Playlist parsing, config normalisation and built-in channel matching.
 * Run: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseM3u,
  parseM3uGuideUrls,
  normalizeStreamUrl,
  deriveM3uListName,
  normalizeM3uConfig,
  matchBuiltin,
  getLiveConfigKey,
  getHomeListCatalogs,
  buildM3uStreams
} = require('../src/livetv');

test('parseM3u reads name, tvg-id, logo, group, headers and url', () => {
  const text = '\uFEFF#EXTM3U url-tvg="https://e.example/hu.xml.gz"\n' +
    '#EXTINF:-1 tvg-id="RTL.hu" tvg-logo="https://e.example/rtl.png" group-title="Országos",RTL HD\n' +
    '#EXTVLCOPT:http-user-agent=TestAgent/1.0\n' +
    '#EXTVLCOPT:http-referrer=https://ref.example/\n' +
    'http://stream.example/rtl/index.m3u8\n' +
    '#EXTINF:-1,Nincs link\n' +
    '#EXTINF:-1,Második\r\n' +
    'https://stream.example/b.m3u8\r\n';
  const entries = parseM3u(text);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries[0], {
    name: 'RTL HD',
    tvgId: 'RTL.hu',
    logo: 'https://e.example/rtl.png',
    group: 'Országos',
    headers: { 'User-Agent': 'TestAgent/1.0', Referer: 'https://ref.example/' },
    url: 'http://stream.example/rtl/index.m3u8'
  });
  assert.equal(entries[1].name, 'Második');
  assert.equal(entries[1].url, 'https://stream.example/b.m3u8');
});

test('parseM3u ignores non-http links and lines without #EXTINF', () => {
  const entries = parseM3u('#EXTM3U\nhttp://orphan.example/x.m3u8\n#EXTINF:-1,A\nrtmp://x/y\n#EXTINF:-1,B\nfile:///etc/passwd\n');
  assert.equal(entries.length, 0);
});

test('parseM3uGuideUrls reads url-tvg / x-tvg-url (http only, max 3)', () => {
  assert.deepEqual(
    parseM3uGuideUrls('#EXTM3U url-tvg="https://a.example/1.xml.gz, https://b.example/2.xml,ftp://c/3,https://d/4,https://e/5"\n'),
    ['https://a.example/1.xml.gz', 'https://b.example/2.xml', 'https://d/4']
  );
  assert.deepEqual(parseM3uGuideUrls('#EXTM3U x-tvg-url="https://x.example/g.xml"\n'), ['https://x.example/g.xml']);
  assert.deepEqual(parseM3uGuideUrls('#EXTINF:-1,A\nhttp://x\n'), []);
});

test('normalizeStreamUrl ignores default ports, trailing slash and case', () => {
  assert.equal(normalizeStreamUrl('http://141.94.193.53:80/RTL_HD/index.m3u8'), normalizeStreamUrl('http://141.94.193.53/RTL_HD/index.m3u8'));
  assert.equal(normalizeStreamUrl('https://A.example:443/x/'), normalizeStreamUrl('https://a.example/x'));
  assert.notEqual(normalizeStreamUrl('http://a.example:8080/x'), normalizeStreamUrl('http://a.example/x'));
});

test('deriveM3uListName: repository for GitHub/GitLab, else file name, else host', () => {
  assert.equal(deriveM3uListName('https://raw.githubusercontent.com/SilverHalo56942/huntv/main/hun.m3u'), 'huntv');
  assert.equal(deriveM3uListName('https://github.com/user/iptv-hu/raw/main/list.m3u'), 'iptv-hu');
  assert.equal(deriveM3uListName('https://gitlab.com/user/tv/-/raw/main/a.m3u'), 'tv');
  assert.equal(deriveM3uListName('https://example.com/lists/magyar.m3u8'), 'magyar');
  assert.equal(deriveM3uListName('https://www.iptv.example.org/playlist.m3u'), 'iptv.example.org');
  assert.equal(deriveM3uListName('nem link'), 'Saját lista');
});

test('normalizeM3uConfig keeps http(s) links, dedupes, cleans names, max 5 lists', () => {
  const cfg = normalizeM3uConfig([
    'https://a.example/1.m3u',
    { url: 'https://a.example/1.m3u', name: 'dupla' },
    { url: 'ftp://b.example/2.m3u' },
    { url: 'https://c.example/3.m3u', enabled: false, name: '  Saját   <b>lista</b> ', home: true },
    { url: 'https://d.example/4.m3u' },
    { url: 'https://e.example/5.m3u' },
    { url: 'https://f.example/6.m3u' },
    { url: 'https://g.example/7.m3u' }
  ]);
  assert.equal(cfg.length, 5);
  assert.deepEqual(cfg[0], { url: 'https://a.example/1.m3u', enabled: true });
  assert.deepEqual(cfg[1], { url: 'https://c.example/3.m3u', enabled: false, name: 'Saját blista/b', home: true });
  assert.deepEqual(normalizeM3uConfig('nem tömb'), []);
});

test('getLiveConfigKey: built-in only vs. own playlists', () => {
  assert.equal(getLiveConfigKey({}), 'builtin');
  assert.match(getLiveConfigKey({ builtinLive: false }), /^nobuiltin:/);
  const a = getLiveConfigKey({ m3u: [{ url: 'https://a.example/1.m3u', enabled: true }] });
  const b = getLiveConfigKey({ m3u: [{ url: 'https://a.example/1.m3u', enabled: true, name: 'más név' }] });
  assert.notEqual(a, b, 'the list name is part of the key');
  assert.equal(getLiveConfigKey({ m3u: [{ url: 'https://a.example/1.m3u', enabled: false }] }), 'builtin');
});

test('getHomeListCatalogs: one row per playlist ticked for the home screen', () => {
  const rows = getHomeListCatalogs({ m3u: [
    { url: 'https://raw.githubusercontent.com/SilverHalo56942/huntv/main/hun.m3u', enabled: true, home: true },
    { url: 'https://a.example/x.m3u', enabled: true },
    { url: 'https://b.example/y.m3u', enabled: false, home: true }
  ] });
  assert.equal(rows.length, 1);
  assert.match(rows[0].id, /^hu-live-m3u-[0-9a-f]{6}$/);
  assert.equal(rows[0].name, 'huntv');
});

// --- Matching against the built-in channel list -------------------------------------------

const entry = (name, url, tvgId = '') => ({ name, url, tvgId, logo: '', group: '', headers: {} });

test('match by identical stream URL (default port ignored)', () => {
  const m = matchBuiltin(entry('Akármi', 'http://88.212.7.14/live/test_rtl_klub_hungary_1200_atk/playlist.m3u8'));
  assert.equal(m.channel.name, 'RTL');
  assert.equal(m.by, 'url');
  const m2 = matchBuiltin(entry('Akármi', 'http://141.94.193.53/M1_HD/index.m3u8'));
  assert.equal(m2.channel.name, 'M1');
});

test('match by tvg-id taken from the GradeTV links', () => {
  const m = matchBuiltin(entry('Teljesen más név', 'https://new.example/rtl.m3u8', 'RTL.hu'));
  assert.equal(m.channel.name, 'RTL');
  assert.equal(m.by, 'tvg-id');
});

test('match by exact normalised name (HD/SD suffix ignored)', () => {
  const m = matchBuiltin(entry('Hír TV HD', 'https://new.example/hirtv.m3u8'));
  assert.equal(m.channel.name, 'Hír TV');
  assert.equal(m.by, 'név');
});

test('different channels with similar names are not merged', () => {
  assert.equal(matchBuiltin(entry('Eurosport 2 HD', 'https://new.example/es2.m3u8')), null, 'Eurosport 2 is not EuroSport1');
  assert.equal(matchBuiltin(entry('AXN HD', 'https://new.example/axn.m3u8')), null, 'AXN is not AXN Black');
  assert.equal(matchBuiltin(entry('Kiss TV HD', 'https://new.example/kiss.m3u8')), null);
});

test('HBO and HBO 2 links resolve to their own channels', () => {
  // HBO 2 used to point at the HBO stream in the built-in data
  assert.equal(matchBuiltin(entry('Ismeretlen', 'http://141.94.193.53/HBO_HD/index.m3u8')).channel.name, 'HBO');
  assert.equal(matchBuiltin(entry('Ismeretlen', 'http://141.94.193.53/HBO2_HD/index.m3u8')).channel.name, 'HBO 2');
});

test('the built-in "RTL Klub" duplicate resolves to RTL', () => {
  const m = matchBuiltin(entry('Akármi', 'https://m3m8.gradetv.net/api/s/RTLKlub.hu%3Afree-tv%3Ahb6282b6588e8583806e959bb0a3682f9.m3u8'));
  assert.equal(m.channel.name, 'RTL');
});

test('buildM3uStreams skips links already listed and labels the playlist', () => {
  const ch = {
    name: 'RTL',
    extraSources: [
      { url: 'http://141.94.193.53:80/RTL_HD/index.m3u8', headers: {}, listLabel: 'huntv', entryName: 'RTL HD' },
      { url: 'https://new.example/rtl.m3u8', headers: { 'User-Agent': 'X' }, listLabel: 'huntv', entryName: 'RTL HD' },
      { url: 'https://new.example/rtl2.m3u8', headers: { Referer: 'https://r.example/' }, listLabel: 'huntv', entryName: 'RTL HD' }
    ]
  };
  const existing = [{ url: 'http://141.94.193.53/RTL_HD/index.m3u8' }];
  const out = buildM3uStreams(ch, existing, () => ({ notWebReady: true }));
  assert.equal(out.length, 2);
  assert.equal(out[0].name, '📺 [HU] RTL — huntv');
  assert.equal(out[0].behaviorHints.proxyHeaders, undefined, 'a plain user agent is not forwarded');
  assert.deepEqual(out[1].behaviorHints.proxyHeaders, { request: { Referer: 'https://r.example/' } });
});
