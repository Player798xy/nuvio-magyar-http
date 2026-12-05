// @ts-check
/**
 * XMLTV program guides of the user's own M3U playlists (#EXTM3U url-tvg="...").
 *
 * - Downloaded through the public-host guard, gzip or plain XML, parsed as a stream so a large
 *   guide never sits in memory as one string.
 * - Only programmes from 3 hours ago to 30 hours ahead are kept (title, sub-title, short desc).
 * - Kept for GUIDE_REFRESH_MS; older guides are served while a fresh copy downloads.
 * - Lookup by tvg-id first, then by the channel's display name.
 */
const zlib = require('zlib');
const { guardedFetch } = require('./netguard');

const GUIDE_REFRESH_MS = 6 * 60 * 60 * 1000;
const GUIDE_ERROR_RETRY_MS = 10 * 60 * 1000;
const GUIDE_TIMEOUT_MS = 60 * 1000;
const GUIDE_MAX_COMPRESSED = 25 * 1024 * 1024;
const GUIDE_MAX_XML = 200 * 1024 * 1024;
const GUIDE_MAX_GUIDES = 5;
const KEEP_PAST_MS = 3 * 60 * 60 * 1000;
const KEEP_AHEAD_MS = 30 * 60 * 60 * 1000;

const GUIDES = new Map(); // url -> { byId: Map, byName: Map, loadedAt, error, errorAt, loading }

function decodeEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

function normName(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\b(hd|fhd|uhd|sd|4k|hu|tv|channel)\b/g, '')
    .replace(/[^a-z0-9+]/g, '');
}

/** "20261205180000 +0100" -> epoch ms */
function parseXmltvTime(str) {
  const m = String(str || '').trim().match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{4})?/);
  if (!m) return NaN;
  const [, y, mo, d, h, mi, s = '00', tz = '+0000'] = m;
  const sign = tz[0] === '-' ? -1 : 1;
  const offMin = sign * (parseInt(tz.slice(1, 3), 10) * 60 + parseInt(tz.slice(3, 5), 10));
  return Date.UTC(+y, +mo - 1, +d, +h, +mi, +s) - offMin * 60 * 1000;
}

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i'));
  return m ? decodeEntities(m[1]) : '';
}

function childText(xml, name) {
  const m = xml.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decodeEntities(m[1]) : '';
}

/**
 * Incremental XMLTV parser: feed text chunks, collects channels and programmes in the window.
 */
function createXmltvParser(nowMs = Date.now()) {
  const byId = new Map();   // channel id (lower) -> programmes[]
  const names = new Map();  // normalised display name -> channel id (lower)
  let buf = '';
  const from = nowMs - KEEP_PAST_MS;
  const to = nowMs + KEEP_AHEAD_MS;

  const handle = (el, kind) => {
    const open = el.slice(0, el.indexOf('>') + 1);
    if (kind === 'channel') {
      const id = attr(open, 'id').toLowerCase();
      if (!id) return;
      const re = /<display-name\b[^>]*>([\s\S]*?)<\/display-name>/gi;
      let m;
      while ((m = re.exec(el))) {
        const key = normName(decodeEntities(m[1]));
        if (key && !names.has(key)) names.set(key, id);
      }
      return;
    }
    const start = parseXmltvTime(attr(open, 'start'));
    const stop = parseXmltvTime(attr(open, 'stop'));
    if (isNaN(start) || isNaN(stop) || stop < from || start > to) return;
    const channel = attr(open, 'channel').toLowerCase();
    const title = childText(el, 'title');
    if (!channel || !title) return;
    if (!byId.has(channel)) byId.set(channel, []);
    byId.get(channel).push({
      title,
      episodeTitle: childText(el, 'sub-title'),
      shortDesc: childText(el, 'desc').slice(0, 240),
      startMs: start,
      endMs: stop
    });
  };

  return {
    push(text) {
      buf += text;
      for (;;) {
        const ci = buf.indexOf('<channel');
        const pi = buf.indexOf('<programme');
        if (ci < 0 && pi < 0) {
          // Keep only a tail that may hold the start of the next element
          if (buf.length > 64) buf = buf.slice(-64);
          return;
        }
        const isChannel = ci >= 0 && (pi < 0 || ci < pi);
        const startIdx = isChannel ? ci : pi;
        const closeTag = isChannel ? '</channel>' : '</programme>';
        const endIdx = buf.indexOf(closeTag, startIdx);
        if (endIdx < 0) {
          buf = buf.slice(startIdx);
          if (buf.length > 2 * 1024 * 1024) buf = ''; // malformed element: skip it
          return;
        }
        handle(buf.slice(startIdx, endIdx + closeTag.length), isChannel ? 'channel' : 'programme');
        buf = buf.slice(endIdx + closeTag.length);
      }
    },
    finish() {
      for (const list of byId.values()) list.sort((a, b) => a.startMs - b.startMs);
      return { byId, byName: names };
    }
  };
}

async function downloadGuide(url) {
  const res = await guardedFetch(url, {
    signal: AbortSignal.timeout(GUIDE_TIMEOUT_MS),
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MagyarStreamingPro/2.8; +XMLTV)', 'Accept-Encoding': 'gzip' }
  });
  if (!res.ok) throw new Error(`A műsorújság nem tölthető le (HTTP ${res.status})`);

  const reader = res.body.getReader();
  const parser = createXmltvParser();
  let compressed = 0;
  let xmlBytes = 0;
  let gunzip = null;
  let decoder = null;
  let firstChunk = true;

  const feedXml = (buf) => {
    xmlBytes += buf.length;
    if (xmlBytes > GUIDE_MAX_XML) throw new Error('A műsorújság túl nagy');
    parser.push(decoder.write(buf));
  };

  const { StringDecoder } = require('string_decoder');
  decoder = new StringDecoder('utf8');
  let gunzipError = null;
  const pending = [];

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = Buffer.from(value);
    compressed += chunk.length;
    if (compressed > GUIDE_MAX_COMPRESSED) {
      try { await reader.cancel(); } catch (e) {}
      throw new Error('A műsorújság túl nagy');
    }
    if (firstChunk) {
      firstChunk = false;
      if (chunk[0] === 0x1f && chunk[1] === 0x8b) {
        gunzip = zlib.createGunzip();
        gunzip.on('data', (d) => { try { feedXml(d); } catch (e) { gunzipError = e; } });
        gunzip.on('error', (e) => { gunzipError = e; });
      }
    }
    if (gunzip) {
      pending.push(new Promise(r => gunzip.write(chunk, r)));
    } else {
      feedXml(chunk);
    }
    if (gunzipError) throw gunzipError;
  }
  if (gunzip) {
    await Promise.all(pending);
    await new Promise((resolve, reject) => {
      gunzip.once('end', resolve);
      gunzip.once('error', reject);
      gunzip.end();
    });
    if (gunzipError) throw gunzipError;
  }
  parser.push(decoder.end());
  return parser.finish();
}

function refreshGuide(url) {
  const existing = GUIDES.get(url);
  if (existing && existing.loading) return existing.loading;
  const state = existing || { byId: null, byName: null, loadedAt: 0, error: null, errorAt: 0 };
  state.loading = downloadGuide(url)
    .then(({ byId, byName }) => {
      state.byId = byId;
      state.byName = byName;
      state.loadedAt = Date.now();
      state.error = null;
    })
    .catch((err) => {
      state.error = err && err.name === 'TimeoutError' ? 'Időtúllépés a műsorújság letöltésekor' : (err?.message || 'Hiba');
      state.errorAt = Date.now();
    })
    .finally(() => { state.loading = null; });
  GUIDES.delete(url);
  GUIDES.set(url, state);
  while (GUIDES.size > GUIDE_MAX_GUIDES) GUIDES.delete(GUIDES.keys().next().value);
  return state.loading;
}

/**
 * Starts (or refreshes) the download of guides in the background.
 */
function warmGuides(urls) {
  for (const url of urls || []) {
    const st = GUIDES.get(url);
    const now = Date.now();
    if (st && st.loading) continue;
    if (st && st.byId && now - st.loadedAt < GUIDE_REFRESH_MS) continue;
    if (st && !st.byId && st.error && now - st.errorAt < GUIDE_ERROR_RETRY_MS) continue;
    refreshGuide(url).catch(() => {});
  }
}

function formatHm(ms) {
  return new Date(ms).toLocaleTimeString('hu-HU', { timeZone: 'Europe/Budapest', hour: '2-digit', minute: '2-digit' });
}

/**
 * Current and upcoming programmes of a channel from the given guides (same shape as epg.js).
 * @param {string[]} guideUrls
 * @param {{tvgId?: string, name?: string}} channel
 * @param {{wait?: boolean}} options - wait for a guide that is still downloading
 */
async function getGuideEpg(guideUrls, channel, { wait = false } = {}) {
  if (!guideUrls || guideUrls.length === 0) return null;
  warmGuides(guideUrls);
  if (wait) {
    await Promise.all(guideUrls.map(u => GUIDES.get(u)?.loading).filter(Boolean));
  }
  const id = String(channel.tvgId || '').trim().toLowerCase();
  const nameKey = normName(channel.name);
  for (const url of guideUrls) {
    const st = GUIDES.get(url);
    if (!st || !st.byId) continue;
    let list = id ? st.byId.get(id) : null;
    if (!list && nameKey && st.byName.has(nameKey)) list = st.byId.get(st.byName.get(nameKey));
    if (!list || list.length === 0) continue;

    const now = Date.now();
    let current = null;
    const upcoming = [];
    for (const p of list) {
      if (p.startMs <= now && p.endMs > now) {
        if (!current) current = p;
      } else if (p.startMs > now && upcoming.length < 3) {
        upcoming.push(p);
      }
    }
    if (!current && upcoming.length === 0) continue;
    const fmt = p => p && { ...p, startHm: formatHm(p.startMs), endHm: formatHm(p.endMs) };
    return { current: fmt(current), upcoming: upcoming.map(fmt), source: 'xmltv' };
  }
  return null;
}

function getGuideStatus(url) {
  const st = GUIDES.get(url);
  if (!st) return { loaded: false };
  return {
    loaded: Boolean(st.byId),
    loading: Boolean(st.loading),
    channels: st.byId ? st.byId.size : 0,
    loadedAt: st.loadedAt ? new Date(st.loadedAt).toISOString() : null,
    error: st.error || null
  };
}

module.exports = {
  getGuideEpg,
  warmGuides,
  getGuideStatus,
  createXmltvParser,
  parseXmltvTime,
  decodeEntities
};
