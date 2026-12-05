/**
 * Network-free tests of the scraper helpers that decide which video is accepted for a title
 * (title / year / runtime / episode matching, page metadata) and of the payload unpackers.
 * When a site changes and a scraper stops finding videos, these tell whether the shared
 * matching logic is still right. Fixtures: tests/fixtures/.
 * Run: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const videa = require('../src/scrapers/videa');
const { unpackPacker } = require('../src/utils/crypto_decoders');
const { isDownloadOnlyHost, isUrlIpLocked, inferHeight } = require('../src/utils/netmozi_hosters');
const { sanitizeSlug } = require('../src/scrapers/mediaklikk');

const fixture = name => fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8');

test('isTitleMatch accepts the right movie and rejects sequels, other years and junk', () => {
  const ok = (t, c, y, s = false) => assert.equal(videa.isTitleMatch(t, c, y, s), true, c);
  const no = (t, c, y, s = false) => assert.equal(videa.isTitleMatch(t, c, y, s), false, c);
  ok('Dűne: Második rész', 'Dűne: Második rész (2024) teljes film magyarul', '2024');
  ok('A Pál utcai fiúk', 'A Pál utcai fiúk 1969 teljes film', '1968'); // ±1 year
  ok('1917', '1917 (2019) teljes film', '2019'); // a year in the title itself is not a release year
  ok('Macskafogó', 'Macskafogo 1986 rajzfilm', '1986'); // accents ignored
  ok('Trónok harca', 'Trónok harca 1. évad 3. rész', '2011', true);
  ok('Shrek', 'Shrek teljes film magyarul', '2001');
  no('Dűne: Második rész', 'Dűne 2 teljes film', '2024');
  no('Dűne: Második rész', 'Dűne (1984) teljes film', '2024');
  no('Shrek', 'Shrek 2 teljes film', '2001');
  no('Shrek', 'Shrek filmzene', '2001'); // soundtrack, not the movie
});

test('year helpers', () => {
  assert.deepEqual(videa.extractCandidateYears('1917 (2019) teljes film', '1917'), [2019]);
  assert.deepEqual(videa.extractCandidateYears('Film 2012 - 2013', ''), [2012, 2013]);
  assert.equal(videa.hasVerifiedYearInTitle('Dűne (2024)', '2025'), true);
  assert.equal(videa.hasVerifiedYearInTitle('Dűne (2021)', '2024'), false);
  assert.equal(videa.extractUploadYearFromText('<upload_date>2019-05-01</upload_date>'), 2019);
  assert.equal(videa.extractUploadYearFromText('{"datePublished":"2021-02-03"}'), 2021);
  assert.equal(videa.extractUploadYearFromText('Feltöltve: 2017.03.04'), 2017);
  assert.equal(videa.extractUploadYearFromText('nincs dátum'), null);
});

test('isValidRuntime: ±10 min around the official runtime (PAL speed-up allowed)', () => {
  const movie = { type: 'movie', runtimeMinutes: 166 };
  assert.equal(videa.isValidRuntime(166 * 60, movie), true);
  assert.equal(videa.isValidRuntime(Math.round(166 * 60 * 0.96), movie), true, 'PAL 25 fps');
  assert.equal(videa.isValidRuntime(120 * 60, movie), false, 'too short: another cut or a different video');
  assert.equal(videa.isValidRuntime(0, {}), true, 'unknown duration is not rejected');
  assert.equal(videa.isValidRuntime(25 * 60, null), false, 'a 25-minute video is not a movie');
  assert.equal(videa.isValidRuntime(45 * 60, { type: 'series', season: 1, runtimeMinutes: 50 }), true);
  assert.equal(videa.isValidRuntime(200, { type: 'series', season: 1, runtimeMinutes: 50 }), false);
});

test('matchesEpisode', () => {
  assert.equal(videa.matchesEpisode('Trónok harca S01E03', 1, 3), true);
  assert.equal(videa.matchesEpisode('Trónok harca 1x03', 1, 3), true);
  assert.equal(videa.matchesEpisode('Trónok harca 3. rész', 1, 3), true);
  assert.equal(videa.matchesEpisode('Trónok harca S01E04', 1, 3), false);
  assert.equal(videa.matchesEpisode('Trónok harca 2. évad 3. rész', 1, 3), false, 'other season');
  assert.equal(videa.matchesEpisode('Trónok harca 1. rész', 2, 1), false, 'bare "1. rész" is season 1');
});

test('checkPageMetadata reads the IMDb link or the release year of a detail page', () => {
  const imdbPage = fixture('movie-page-imdb.html');
  assert.deepEqual(videa.checkPageMetadata(imdbPage, { imdbId: 'tt15239678', type: 'movie' }), { match: true, verified: true, reason: 'imdb' });
  assert.deepEqual(videa.checkPageMetadata(imdbPage, { imdbId: 'tt0000001', type: 'movie' }), { match: false, verified: true, reason: 'imdb_mismatch' });
  const yearPage = fixture('movie-page-year.html');
  assert.deepEqual(videa.checkPageMetadata(yearPage, { year: '2017', type: 'movie' }), { match: true, verified: true, reason: 'year' });
  assert.deepEqual(videa.checkPageMetadata(yearPage, { year: '2010', type: 'movie' }), { match: false, verified: true, reason: 'year_mismatch' });
  assert.deepEqual(videa.checkPageMetadata('<p>semmi</p>', { year: '2024', type: 'movie' }), { match: true, verified: false });
});

test('unpackPacker decodes eval(function(p,a,c,k,e,d)...) payloads', () => {
  const packed = "eval(function(p,a,c,k,e,d){}('0 1 2',3,3,'hello|world|ok'.split('|'),0,{}))";
  assert.equal(unpackPacker(packed), 'hello world ok');
  assert.equal(unpackPacker('no packer here'), null);
});

test('hoster helpers', () => {
  assert.equal(isDownloadOnlyHost('https://frdl.io/x'), true);
  assert.equal(isDownloadOnlyHost('https://videa.hu/x'), false);
  assert.equal(isUrlIpLocked('https://delivery.voe.sx/x?i=1.2.3.4'), true);
  assert.equal(isUrlIpLocked('https://videa.hu/x'), false);
  assert.equal(inferHeight('Film 1080p'), 1080);
  assert.equal(inferHeight('4K UHD', 480), 2160);
  assert.equal(inferHeight('nincs'), 720);
  assert.equal(sanitizeSlug('https://mediaklikk.hu/musor/susu-a-sarkany/'), 'susu-a-sarkany');
});
