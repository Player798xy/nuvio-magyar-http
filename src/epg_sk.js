/**
 * Slovak EPG layer (epg.lat XMLTV feed).
 *
 * The Hungarian guide comes from port.hu's JSON API; Slovak channels are not
 * covered there, so they use the community XMLTV feed at epg.lat instead:
 *
 *   https://epg.lat/files/sk.xml.gz   (~217 channels, ~5k programmes, hourly)
 *
 * The whole guide is fetched once, parsed into memory and refreshed every 6
 * hours. Channel resolution is by explicit XMLTV id (channel.epgId), with a
 * normalized display-name fallback.
 */

const zlib = require('zlib');

const FEED_URL = String(process.env.EPG_SK_URL || 'https://epg.lat/files/sk.xml.gz').trim();
const FEED_TTL_MS = 6 * 60 * 60 * 1000;
const FEED_RETRY_MS = Math.min(
  Math.max(Number(process.env.EPG_SK_RETRY_MS) || 5 * 60 * 1000, 30 * 1000),
  60 * 60 * 1000
);
const FEED_TIMEOUT_MS = 30000;
const USER_AGENT = 'NuvioMagyarTV/1.0 (+https://github.com/nairdam88/nuvio-magyar-http)';

const state = {
  programmesById: new Map(),
  idByNorm: new Map(),
  channels: 0,
  programmes: 0,
  builtAt: 0,
  building: false,
  error: null,
  unavailableUntil: 0,
  inflight: null
};

let timeFormatter = null;

function startHm(ms) {
  if (!timeFormatter) {
    timeFormatter = new Intl.DateTimeFormat('hu-HU', {
      timeZone: 'Europe/Bratislava',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    });
  }
  return timeFormatter.format(new Date(ms));
}

function normalizeName(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function nameKeys(name) {
  const norm = normalizeName(name);
  if (!norm) return [];
  const keys = [norm];
  const stripped = norm.replace(/\b(hd|sd|fhd|uhd|plus)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (stripped && stripped !== norm) keys.push(stripped);
  return keys;
}

function xmltvDateToMs(value) {
  const match = String(value || '').trim().match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-])(\d{2})(\d{2})/);
  if (!match) return NaN;
  const [, year, month, day, hour, minute, second, sign, offHour, offMinute] = match;
  const utc = Date.UTC(+year, +month - 1, +day, +hour, +minute, +second);
  const offset = (sign === '+' ? 1 : -1) * (+offHour * 60 + +offMinute) * 60000;
  return utc - offset;
}

function decodeEntities(value) {
  return String(value || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function tagText(block, tag) {
  const match = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(block);
  return match ? decodeEntities(match[1].replace(/<[^>]+>/g, '')).trim() : '';
}

function parseFeed(xml) {
  const programmesById = new Map();
  const idByNorm = new Map();
  let channels = 0;

  for (const match of xml.matchAll(/<channel\b[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/channel>/g)) {
    const id = decodeEntities(match[1]);
    const displayName = tagText(match[2], 'display-name') || id;
    channels += 1;
    for (const key of nameKeys(displayName)) {
      if (!idByNorm.has(key)) idByNorm.set(key, id);
    }
  }

  for (const match of xml.matchAll(/<programme\b([^>]*)>([\s\S]*?)<\/programme>/g)) {
    const attrs = match[1];
    const body = match[2];
    const idMatch = /channel="([^"]+)"/.exec(attrs);
    const startMatch = /start="([^"]+)"/.exec(attrs);
    const stopMatch = /stop="([^"]+)"/.exec(attrs);
    if (!idMatch || !startMatch) continue;

    const startMs = xmltvDateToMs(decodeEntities(startMatch[1]));
    const endMs = stopMatch ? xmltvDateToMs(decodeEntities(stopMatch[1])) : NaN;
    if (isNaN(startMs) || isNaN(endMs) || endMs <= startMs) continue;

    const title = tagText(body, 'title');
    if (!title) continue;

    const channelId = decodeEntities(idMatch[1]);
    const list = programmesById.get(channelId) || [];
    list.push({
      title,
      episodeTitle: tagText(body, 'sub-title'),
      shortDesc: tagText(body, 'desc'),
      startMs,
      endMs,
      startHm: startHm(startMs),
      endHm: startHm(endMs)
    });
    programmesById.set(channelId, list);
  }

  let programmes = 0;
  for (const list of programmesById.values()) {
    list.sort((a, b) => a.startMs - b.startMs);
    programmes += list.length;
  }

  return { programmesById, idByNorm, channels, programmes };
}

async function buildFeed() {
  if (state.building && state.inflight) return state.inflight;

  state.building = true;
  state.inflight = (async () => {
    try {
      const response = await fetch(FEED_URL, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(FEED_TIMEOUT_MS)
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const buffer = Buffer.from(await response.arrayBuffer());
      const xml = buffer[0] === 0x1f && buffer[1] === 0x8b
        ? zlib.gunzipSync(buffer).toString('utf8')
        : buffer.toString('utf8');

      const parsed = parseFeed(xml);
      if (!parsed.programmes) throw new Error('üres műsorlista');

      state.programmesById = parsed.programmesById;
      state.idByNorm = parsed.idByNorm;
      state.channels = parsed.channels;
      state.programmes = parsed.programmes;
      state.builtAt = Date.now();
      state.error = null;
      state.unavailableUntil = 0;
      console.log(`[epg-sk] epg.lat betöltve: ${parsed.channels} csatorna, ${parsed.programmes} műsor`);
    } catch (error) {
      state.error = error && error.name === 'TimeoutError' ? 'időtúllépés' : (error && error.message) || 'betöltési hiba';
      state.unavailableUntil = Date.now() + FEED_RETRY_MS;
      console.warn(`[epg-sk] epg.lat hiba: ${state.error} — ${Math.round(FEED_RETRY_MS / 1000)}s szünet`);
    } finally {
      state.building = false;
      state.inflight = null;
    }
    return state;
  })();

  return state.inflight;
}

async function ensureFeed() {
  const fresh = state.builtAt && Date.now() - state.builtAt < FEED_TTL_MS && state.programmesById.size;
  if (fresh) return state;
  if (state.unavailableUntil > Date.now() && !state.programmesById.size) return state;
  await buildFeed();
  return state;
}

function resolveFeedId(epgId, channelName) {
  const explicit = String(epgId || '').trim();
  if (explicit && state.programmesById.has(explicit)) return explicit;
  for (const key of nameKeys(channelName)) {
    const found = state.idByNorm.get(key);
    if (found) return found;
  }
  return explicit || null;
}

async function getSkChannelSchedule(epgId, channelName) {
  await ensureFeed();
  if (!state.programmesById.size) return null;
  const id = resolveFeedId(epgId, channelName);
  const programmes = id ? state.programmesById.get(id) : null;
  if (!programmes || !programmes.length) return null;
  return { feedId: id, programs: programmes };
}

async function getSkChannelEpg(epgId, channelName) {
  const schedule = await getSkChannelSchedule(epgId, channelName);
  if (!schedule) return null;

  const nowMs = Date.now();
  let current = null;
  const upcoming = [];
  for (const program of schedule.programs) {
    if (program.startMs <= nowMs && program.endMs > nowMs) {
      if (!current) current = program;
    } else if (program.startMs > nowMs && upcoming.length < 3) {
      upcoming.push(program);
    }
  }

  if (!current && upcoming.length === 0) return null;
  return { current, upcoming };
}

function getSkProviderStatus() {
  const available = Date.now() >= state.unavailableUntil;
  return {
    provider: 'epg.lat',
    feed: FEED_URL,
    available,
    lastError: state.error,
    retryAt: available ? null : state.unavailableUntil,
    retryMs: FEED_RETRY_MS,
    channels: state.channels,
    programmes: state.programmes,
    builtAt: state.builtAt || null
  };
}

module.exports = {
  getSkChannelEpg,
  getSkChannelSchedule,
  getSkProviderStatus,
  xmltvDateToMs
};
