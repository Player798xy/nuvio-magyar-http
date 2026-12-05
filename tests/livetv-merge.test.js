/**
 * Merging the built-in channels with own playlists (served by a local HTTP server), link health
 * sorting, XMLTV parsing and the manifest catalogs.
 * Run: npm test
 */
process.env.M3U_ALLOW_PRIVATE_HOSTS = '1'; // the test playlists are served from 127.0.0.1
process.env.LIVE_CHECK = '1';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const zlib = require('node:zlib');

const livetv = require('../src/livetv');
const livecheck = require('../src/livecheck');
const xmltv = require('../src/xmltv');
const { getEnabledManifestCatalogs } = require('../src/catalog-shelves');

const PLAYLIST =
  '#EXTM3U url-tvg="http://127.0.0.1:{port}/guide.xml.gz"\n' +
  // same link as the built-in RTL -> merged, link not repeated
  '#EXTINF:-1 tvg-id="RTL.hu",RTL HD\nhttp://88.212.7.14/live/test_rtl_klub_hungary_1200_atk/playlist.m3u8\n' +
  // matched by name -> extra source for Hír TV
  '#EXTINF:-1,Hír TV HD\nhttps://new.example/hirtv.m3u8\n' +
  // new channels
  '#EXTINF:-1 tvg-id="Kiss.ro" tvg-logo="https://logo.example/kiss.png",Kiss TV HD\nhttps://new.example/kiss.m3u8\n' +
  '#EXTINF:-1 group-title="Zene",Zene TV\nhttps://new.example/zene.m3u8\n' +
  // same new channel again with another link -> one channel, two sources
  '#EXTINF:-1,Kiss TV\nhttps://new2.example/kiss.m3u8\n';

const GUIDE_XML = '<?xml version="1.0"?><tv>' +
  '<channel id="Kiss.ro"><display-name>Kiss TV</display-name></channel>' +
  '<programme start="{start}" stop="{stop}" channel="Kiss.ro"><title>Hit &amp; Run</title><desc>Zene</desc></programme>' +
  '</tv>';

function xmltvTime(ms) {
  const d = new Date(ms);
  const p = n => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}00 +0000`;
}

let server;
let base;

test.before(async () => {
  server = http.createServer((req, res) => {
    const port = server.address().port;
    if (req.url === '/list.m3u') return res.end(PLAYLIST.replace('{port}', port));
    if (req.url === '/guide.xml.gz') {
      const now = Date.now();
      const xml = GUIDE_XML.replace('{start}', xmltvTime(now - 30 * 60000)).replace('{stop}', xmltvTime(now + 30 * 60000));
      return res.end(zlib.gzipSync(xml));
    }
    res.statusCode = 404;
    res.end('nincs');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());

test('built-in + playlist: matched channels merged, new ones added, no duplicate links', async () => {
  const set = await livetv.buildLiveChannelSet({ m3u: [{ url: `${base}/list.m3u`, enabled: true, name: 'teszt' }] });

  const rtl = set.channels.find(ch => ch.name === 'RTL');
  assert.ok(rtl, 'RTL is present');
  assert.equal(rtl.extraSources.length, 0, 'the RTL link is already a built-in link');
  assert.ok(!set.channels.some(ch => ch.name === 'RTL Klub'), 'the built-in RTL Klub duplicate is merged into RTL');

  const hir = set.channels.find(ch => ch.name === 'Hír TV');
  assert.deepEqual(hir.extraSources.map(s => s.url), ['https://new.example/hirtv.m3u8']);

  const kiss = set.channels.find(ch => ch.name === 'Kiss TV');
  assert.equal(kiss.category, 'custom');
  assert.equal(kiss.genre, 'teszt', 'no group-title: the playlist name is the genre');
  assert.equal(kiss.extraSources.length, 2, 'the same new channel twice gives one channel with two links');
  assert.match(kiss.id, /^m3u-live-kiss-tv-hd-[0-9a-f]{6}$/);

  const zene = set.channels.find(ch => ch.name === 'Zene TV');
  assert.equal(zene.genre, 'Zene', 'group-title becomes the genre');
  assert.deepEqual(set.customGenres.sort(), ['Zene', 'teszt']);
});

test('built-in list off: only playlist channels remain, matched ones keep their category', async () => {
  const set = await livetv.buildLiveChannelSet({ builtinLive: false, m3u: [{ url: `${base}/list.m3u`, enabled: true }] });
  assert.deepEqual(set.channels.map(ch => ch.name).sort(), ['Hír TV', 'Kiss TV', 'RTL', 'Zene TV']);
  const rtl = set.channels.find(ch => ch.name === 'RTL');
  assert.equal(rtl.useBuiltinStreams, false);
  assert.equal(rtl.category, 'hu-live-orszagos');
  assert.equal(rtl.extraSources.length, 1, 'with the built-in list off the playlist link is the only source');
});

test('catalog selection: genres, category rows and the playlist home row', async () => {
  const cfg = { m3u: [{ url: `${base}/list.m3u`, enabled: true, name: 'teszt', home: true }] };
  const set = await livetv.buildLiveChannelSet(cfg);
  assert.deepEqual(livetv.selectLiveChannels(set, 'hu-live-tv', 'Zene').map(c => c.name), ['Zene TV']);
  assert.ok(livetv.selectLiveChannels(set, 'hu-live-tv', 'Összes').length > 150);
  assert.ok(livetv.selectLiveChannels(set, 'hu-live-orszagos').some(c => c.name === 'RTL'));
  const [row] = livetv.getHomeListCatalogs(cfg);
  assert.deepEqual(livetv.selectLiveChannels(set, row.id).map(c => c.name).sort(), ['Kiss TV', 'Zene TV']);
});

test('playlist guide (url-tvg, gzip XMLTV) gives the program of a new channel', async () => {
  const set = await livetv.buildLiveChannelSet({ m3u: [{ url: `${base}/list.m3u`, enabled: true, name: 'teszt' }] });
  const kiss = set.channels.find(ch => ch.name === 'Kiss TV');
  assert.deepEqual(kiss.guide.epgUrls, [`${base}/guide.xml.gz`]);
  const epg = await xmltv.getGuideEpg(kiss.guide.epgUrls, { tvgId: kiss.guide.tvgId, name: kiss.name }, { wait: true });
  assert.equal(epg.current.title, 'Hit & Run');
  assert.equal(epg.current.shortDesc, 'Zene');
  // lookup by display name when the tvg-id is unknown
  const byName = await xmltv.getGuideEpg(kiss.guide.epgUrls, { tvgId: '', name: 'Kiss TV HD' });
  assert.equal(byName.current.title, 'Hit & Run');
});

test('XMLTV parser: chunked input, entities, time zones, time window', () => {
  const now = Date.parse('2026-12-05T17:30:00Z');
  const p = xmltv.createXmltvParser(now);
  const xml = '<tv><channel id="A.hu"><display-name>Alfa &amp; Béta</display-name></channel>' +
    '<programme start="20261205180000 +0100" stop="20261205190000 +0100" channel="A.hu"><title>Most &lt;élő&gt;</title><sub-title>1. rész</sub-title></programme>' +
    '<programme start="20261201180000 +0100" stop="20261201190000 +0100" channel="A.hu"><title>Régi</title></programme>' +
    '</tv>';
  for (let i = 0; i < xml.length; i += 5) p.push(xml.slice(i, i + 5));
  const { byId, byName } = p.finish();
  const list = byId.get('a.hu');
  assert.equal(list.length, 1, 'programmes outside the window are dropped');
  assert.equal(list[0].title, 'Most <élő>');
  assert.equal(list[0].episodeTitle, '1. rész');
  assert.equal(new Date(list[0].startMs).toISOString(), '2026-12-05T17:00:00.000Z');
  assert.equal(byName.size, 1);
});

test('link health: dead links dropped, working ones by speed, pinned first, backups after', () => {
  const { store } = livecheck._internal;
  store(livecheck._internal.normUrl('https://h.example/slow.m3u8'), { status: 'alive', ms: 300 });
  store(livecheck._internal.normUrl('https://h.example/fast.m3u8'), { status: 'alive', ms: 20 });
  store(livecheck._internal.normUrl('https://h.example/dead.m3u8'), { status: 'dead', ms: null });
  store(livecheck._internal.normUrl('https://h.example/backup.m3u8'), { status: 'alive', ms: 5 });
  const streams = [
    { name: 'a', title: 'a', url: 'https://h.example/slow.m3u8' },
    { name: 'b', title: 'b', url: 'https://h.example/dead.m3u8' },
    { name: 'c', title: 'c', url: 'https://h.example/unknown.m3u8' },
    { name: 'MTVA', title: 'MTVA', url: 'https://mtva.example/live.m3u8' },
    { name: 'd [Tartalék]', title: 'd', url: 'https://h.example/backup.m3u8' },
    { name: 'e', title: 'e', url: 'https://h.example/fast.m3u8' }
  ];
  const out = livecheck.sortAndFilterStreams(streams, s => s.name === 'MTVA', s => /Tartalék/.test(s.name));
  assert.deepEqual(out.map(s => s.name), ['MTVA', 'e', 'a', 'c', 'd [Tartalék]']);
  assert.match(out[1].title, /Válaszidő: 20 ms/);
});

test('link health safety: when most links look dead nothing is hidden', () => {
  const { store, normUrl, RESULTS } = livecheck._internal;
  RESULTS.clear();
  for (let i = 0; i < 30; i++) store(normUrl(`https://dead${i}.example/x.m3u8`), { status: 'dead', ms: null });
  store(normUrl('https://ok.example/x.m3u8'), { status: 'alive', ms: 10 });
  assert.equal(livecheck.hidingAllowed(), false);
  assert.equal(livecheck.isDead('https://dead1.example/x.m3u8'), false);
  const out = livecheck.sortAndFilterStreams([
    { name: 'x', title: 'x', url: 'https://dead1.example/x.m3u8' },
    { name: 'y', title: 'y', url: 'https://ok.example/x.m3u8' }
  ]);
  assert.deepEqual(out.map(s => s.name), ['y', 'x'], 'dead links are only moved to the end');
  RESULTS.clear();
});

test('manifest catalogs: group switches, home rows, playlist rows and genres', () => {
  const all = getEnabledManifestCatalogs(null, { liveExtraGenres: ['teszt'], liveHomeLists: [{ id: 'hu-live-m3u-abc123', name: 'teszt' }] });
  const tv = all.find(c => c.id === 'hu-live-tv');
  assert.equal(tv.type, 'tv');
  assert.equal(tv.name, 'Magyar TV');
  assert.equal(tv.extra[0].isRequired, true, 'Magyar TV is discover-only');
  assert.deepEqual(tv.extra[0].options.slice(0, 2), ['Összes', 'Országos & Kereskedelmi']);
  assert.equal(tv.extra[0].options.at(-1), 'teszt');
  assert.ok(all.some(c => c.id === 'hu-live-m3u-abc123' && c.name === '📺 teszt' && !c.extra.some(e => e.isRequired)));

  assert.equal(getEnabledManifestCatalogs(null, { vod: false, live: false }).length, 0);
  assert.ok(getEnabledManifestCatalogs(null, { live: false }).every(c => c.type !== 'tv'));

  const noneTicked = getEnabledManifestCatalogs([]);
  assert.ok(noneTicked.length > 0, 'with nothing ticked everything stays in Discover');
  assert.ok(noneTicked.every(c => c.extra.some(e => e.isRequired)), 'but nothing is on the home screen');
});

test('netguard: only public http(s) hosts', async () => {
  const { assertPublicUrl } = require('../src/netguard');
  const saved = process.env.M3U_ALLOW_PRIVATE_HOSTS;
  delete process.env.M3U_ALLOW_PRIVATE_HOSTS;
  try {
    for (const bad of ['file:///etc/passwd', 'http://localhost/x', 'http://127.0.0.1:7000/x', 'http://192.168.1.1/x', 'http://10.0.0.5/x', 'http://[::1]/x', 'http://user:pw@example.com/x']) {
      await assert.rejects(assertPublicUrl(bad), undefined, bad);
    }
    await assert.doesNotReject(assertPublicUrl('http://88.212.7.14/live/x.m3u8'));
  } finally {
    process.env.M3U_ALLOW_PRIVATE_HOSTS = saved;
  }
});
