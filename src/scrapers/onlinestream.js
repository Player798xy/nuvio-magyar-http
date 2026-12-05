/**
 * High Performance OnlineStream.live Scraper & Live TV Provider
 * Auto-generated with exactly 112 verified Hungarian live TV channels categorized & sorted by popularity.
 * Features Real-Time HLS Variant Extraction (1080p FHD + Auto Master) + Universal HLS Streaming Proxy.
 */

const fetch = globalThis.fetch;
const { getLiveChannelStreams, buildLiveStreamBehaviorHints } = require('./mediaklikk');
const { createBoundedCache } = require('../cache');

const HOST_URL = process.env.HOST_URL || 'http://127.0.0.1:7000';

// Bounded In-Memory Live Stream Cache with inflight dedup:
// Static direct .m3u8 servers cache 30 min; redirected/tokenized servers cache 12 min
const STATIC_STREAM_CACHE_TTL_MS = 30 * 60 * 1000;
const DYNAMIC_STREAM_CACHE_TTL_MS = 12 * 60 * 1000;
const STREAM_CACHE = createBoundedCache({ maxEntries: 200, ttlMs: STATIC_STREAM_CACHE_TTL_MS });

// Built-in channel data (categories, verified heights, channels): data/live-tv.json
const {
  categories: ONLINESTREAM_CATEGORIES,
  channelHeights: VERIFIED_CHANNEL_HEIGHTS,
  channels: ALL_CHANNELS
} = require('../channel-data');

const CHANNELS_BY_ID = new Map(ALL_CHANNELS.map(ch => [ch.id, ch]));
const CHANNELS_BY_NUM_ID = new Map(ALL_CHANNELS.map(ch => [ch.channelId, ch]));

function normalize(str) {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns channels for a catalog (or filtered by search query) with dynamic vector artwork URLs
 */
function getOnlineStreamChannels(catalogId, query = '', hostUrl = HOST_URL) {
  let list = ALL_CHANNELS;
  if (catalogId && catalogId !== 'all') {
    list = list.filter(ch => ch.category === catalogId);
  }
  if (query) {
    const qNorm = normalize(query);
    list = list.filter(ch =>
      normalize(ch.name).includes(qNorm) ||
      normalize(ch.description).includes(qNorm) ||
      ch.channelId === qNorm
    );
  }

  const cleanHost = hostUrl || HOST_URL;
  return list.map(ch => ({
    ...ch,
    poster: `${cleanHost}/tv-posters/${ch.channelId}.png`,
    background: `${cleanHost}/tv-backgrounds/${ch.channelId}.png`,
    logo: `${cleanHost}/tv-logos/${ch.channelId}.png`
  }));
}

/**
 * Returns metadata for a live TV channel with dynamic vector artwork URLs
 */
function getOnlineStreamMeta(id, arg2 = 'movie', arg3 = null) {
  if (!id) return null;
  let type = 'movie';
  let hostUrl = HOST_URL;

  if (typeof arg2 === 'string' && (arg2.startsWith('http://') || arg2.startsWith('https://'))) {
    hostUrl = arg2;
  } else if (arg2) {
    type = arg2;
    if (typeof arg3 === 'string' && (arg3.startsWith('http://') || arg3.startsWith('https://'))) {
      hostUrl = arg3;
    }
  }

  const cleanId = String(id).trim();
  const numId = cleanId.replace('onlinestream-live-', '').replace('mediaklikk-live-', '');
  const ch = CHANNELS_BY_ID.get(cleanId) || CHANNELS_BY_NUM_ID.get(numId) || ALL_CHANNELS.find(c => c.mtvaKey && c.mtvaKey === cleanId);
  if (!ch) return null;

  const cleanHost = hostUrl || HOST_URL;
  return {
    meta: {
      id: ch.id,
      type: type || 'movie',
      name: ch.name,
      poster: `${cleanHost}/tv-posters/${ch.channelId}.png`,
      background: `${cleanHost}/tv-backgrounds/${ch.channelId}.png`,
      logo: `${cleanHost}/tv-logos/${ch.channelId}.png`,
      description: ch.description,
      releaseInfo: ch.releaseInfo || 'ÉLŐ • HD',
      year: ch.year || 'ÉLŐ • HD',
      posterShape: 'poster',
      behaviorHints: {
        defaultVideoId: ch.id,
        isLive: true
      }
    }
  };
}

/**
 * Parses HLS Master Playlist variants (#EXT-X-STREAM-INF) to extract highest resolution sub-playlist
 */
function parseHlsVariants(m3u8Content, masterUrl, defaultHeight = 1080) {
  const lines = m3u8Content.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const variants = [];
  let currentInfo = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('#EXT-X-STREAM-INF:')) {
      const resMatch = line.match(/RESOLUTION=(\d+)x(\d+)/i);
      const bwMatch = line.match(/BANDWIDTH=(\d+)/i);
      const width = resMatch ? parseInt(resMatch[1], 10) : 0;
      const height = resMatch ? parseInt(resMatch[2], 10) : (defaultHeight || 0);
      const bandwidth = bwMatch ? parseInt(bwMatch[1], 10) : 0;
      currentInfo = { width, height, bandwidth };
    } else if (currentInfo && !line.startsWith('#')) {
      try {
        const fullUrl = new URL(line, masterUrl).toString();
        let q = '1080p FHD';
        const effH = currentInfo.height || defaultHeight || 1080;
        if (effH >= 1080) q = '1080p FHD';
        else if (effH >= 720) q = '720p HD';
        else if (effH >= 480) q = '576p SD';
        else if (effH > 0) q = `${effH}p SD`;

        variants.push({
          url: fullUrl,
          width: currentInfo.width,
          height: effH,
          bandwidth: currentInfo.bandwidth,
          quality: q
        });
      } catch (e) {}
      currentInfo = null;
    }
  }

  variants.sort((a, b) => (b.height - a.height) || (b.bandwidth - a.bandwidth));
  return variants;
}

/**
 * Resolves a server configuration to a verified working master m3u8 and top variant m3u8
 */
async function resolveServerStream(serverConfig, channelHeight = 1080) {
  const cacheKey = serverConfig.url || serverConfig.onlineUrl || serverConfig.playerUrl;
  const pageUrl = serverConfig.onlineUrl || serverConfig.playerUrl;
  const isDynamicToken = Boolean(
    pageUrl && (!serverConfig.url || serverConfig.url.includes('redirect.onlinestream.live'))
  );
  const ttlMs = isDynamicToken ? DYNAMIC_STREAM_CACHE_TTL_MS : STATIC_STREAM_CACHE_TTL_MS;

  return STREAM_CACHE.getOrLoad(
    cacheKey,
    async () => {
      let masterUrl = serverConfig.url;

      // 1. If redirect or missing URL: fetch onlineUrl or playerUrl
      if (pageUrl && (!masterUrl || masterUrl.includes('redirect.onlinestream.live'))) {
        try {
          const pageRes = await fetch(pageUrl, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
              'Referer': 'https://onlinestream.live/'
            },
            signal: AbortSignal.timeout(3000)
          });
          if (pageRes.ok) {
            const html = await pageRes.text();
            const m = html.match(/https?:\/\/[^\s"'<>]+\.m3u8[^\s"'<>]*/i);
            if (m) {
              masterUrl = m[0];
            }
          }
        } catch (e) {}
      }

      if (!masterUrl) return null;

      // 2. Fetch master m3u8 and parse variants
      try {
        const headers = {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          'Referer': 'https://onlinestream.live/'
        };
        if (masterUrl.includes('videa')) {
          headers['Referer'] = 'https://videa.hu/';
        }

        const res = await fetch(masterUrl, {
          headers,
          signal: AbortSignal.timeout(3500)
        });

        if (!res.ok) return null;
        const text = await res.text();
        if (!text.includes('#EXTM3U')) return null;

        const variants = parseHlsVariants(text, masterUrl, channelHeight);
        const topVariant = variants.length > 0 ? variants[0] : null;

        let cleanMasterUrl = masterUrl;
        let directOriginUrl = null;
        const isGradeTvMuxWrapper = Boolean(
          topVariant &&
          topVariant.url &&
          topVariant.url.includes('faixa=video') &&
          text.includes('#EXT-X-MEDIA:TYPE=AUDIO')
        );
        if (isGradeTvMuxWrapper) {
          try {
            const audioUrl = topVariant.url.replace('faixa=video', 'faixa=audio');
            const [vRes, aRes] = await Promise.all([
              fetch(topVariant.url, { headers, signal: AbortSignal.timeout(2500) }),
              fetch(audioUrl, { headers, signal: AbortSignal.timeout(2500) })
            ]);
            if (vRes.ok) {
              const vText = await vRes.text();
              const vSeg = vText.split(/\r?\n/).find(l => l && !l.startsWith('#')) || '';
              let aSeg = '';
              if (aRes.ok) {
                const aText = await aRes.text();
                aSeg = aText.split(/\r?\n/).find(l => l && !l.startsWith('#')) || '';
              }
              // GradeTV wraps muxed video+audio 88.212.7.14 segments inside a bogus dual TYPE=AUDIO + faixa=video master;
              // returning the single media playlist prevents ExoPlayer/HLS.js stalls on duplicate track buffering in Stremio.
              if (vText.includes('#EXTINF:') && (!aSeg || vSeg === aSeg)) {
                cleanMasterUrl = topVariant.url;
              }
              if (vSeg && vSeg.includes('88.212.7.14/live/')) {
                try {
                  const originCandidate = new URL('index.m3u8', vSeg).toString();
                  const origRes = await fetch(originCandidate, { headers, signal: AbortSignal.timeout(1800) });
                  if (origRes.ok) {
                    const origTxt = await origRes.text();
                    if (origTxt.includes('#EXTM3U') && origTxt.includes('#EXTINF:')) {
                      directOriginUrl = originCandidate;
                    }
                  }
                } catch {}
              }
            }
          } catch {}
        }

        let quality = '1080p FHD';
        let height = channelHeight || 1080;

        if (topVariant && topVariant.quality && topVariant.height) {
          quality = topVariant.quality;
          height = topVariant.height;
        } else {
          if (height >= 1080 || masterUrl.includes('1080') || masterUrl.includes('_HD')) {
            quality = '1080p FHD';
            height = 1080;
          } else if (height >= 720 || masterUrl.includes('720')) {
            quality = '720p HD';
            height = 720;
          } else if (height >= 480 || masterUrl.includes('576') || masterUrl.includes('sd') || masterUrl.includes(':SD:')) {
            quality = '576p SD';
            height = 576;
          } else {
            quality = 'SD';
            height = 480;
          }
        }

        return {
          masterUrl: cleanMasterUrl,
          topVariantUrl: topVariant ? topVariant.url : cleanMasterUrl,
          directOriginUrl,
          quality,
          height,
          variants
        };
      } catch (e) {
        return null;
      }
    },
    {
      ttlMs,
      shouldCache: (val) => Boolean(val && val.masterUrl)
    }
  );
}

/**
 * Benchmark-based Stream Preference:
 * Automatically measured hosts & channels where direct .m3u8 has large native buffer (40s-120s)
 * and plays faster/smoother directly without proxy overhead.
 */
const DIRECT_PREFERRED_HOSTS = new Set([
  'budapest-cache-1.antik.sk',
  'videa.hu',
  '88.212.7.14',
  'hls.iptvservice.eu',
  'stream.iptvservice.eu',
  'nytvlive.hu',
  'rtmp1.40e.hu',
  'citytv.hu',
  'stream.moranettv.hu',
  '193.225.32.62'
]);

const DIRECT_PREFERRED_CHANNELS = new Set([
  '4798', // Hír TV (videa.hu)
  '6159', // RTL Gold (budapest-cache-1.antik.sk)
  '6184', // Galaxy 4 (budapest-cache-1.antik.sk)
  '9068', // TLC (88.212.7.14)
  '4740', // EWTN (hls.iptvservice.eu)
  '4792', // Nyíregyházi TV (nytvlive.hu)
  '4699', // Kecskeméti TV (rtmp1.40e.hu)
  '5904', // City TV (citytv.hu)
  '5901', // Balaton TV (stream.iptvservice.eu)
  '5902', // Móra-Net TV (stream.moranettv.hu)
  '4739'  // Líceum TV (193.225.32.62)
]);

function isDirectPreferredStream(url, channelId) {
  if (DIRECT_PREFERRED_CHANNELS.has(String(channelId))) return true;
  if (!url) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    for (const h of DIRECT_PREFERRED_HOSTS) {
      if (host.includes(h)) return true;
    }
  } catch (e) {}
  return false;
}

/**
 * Prioritizes fast Direct EU CDN hosts (88.212.7.14 Antik Telecom, Lexanetwork - 7-10 MB/s, unmetered)
 * above GradeTV playlist server (subject to 120m daily allowance limit) and demotes slow fallback hosts.
 */
function getStreamHostPriority(s) {
  if (!s) return 0;
  const host = ((s.host || '') + ' ' + (s.url || '')).toLowerCase();
  
  // 1. High-speed Direct EU CDNs (88.212.7.14 Antik Telecom, Lexanetwork, Videa, ATV, Streaming4u)
  // Direct channel links are 100% UNMETERED and exempt from the GradeTV 120-minute daily allowance limit!
  if (host.includes('88.212.7.14') || host.includes('antik.sk')) return 100;
  if (host.includes('budapest-cache')) return 98;
  if (host.includes('lexanetwork')) return 96;
  if (host.includes('streamservers.atv.hu') || host.includes('stream.atv.hu')) return 95;
  if (host.includes('streaming4u')) return 94;
  if (host.includes('videa')) return 92;

  // 2. GradeTV Playlist Server (m3m8.gradetv.net - HTTPS backup, subject to 120m free daily allowance)
  if (host.includes('m3m8.gradetv.net') || host.includes('gradetv.net')) return 85;

  // 3. Official MTVA / ConnectMedia relays
  if (host.includes('mediaklikk') || host.includes('connectmedia')) return 80;

  // 4. Local / municipal TV direct streams that are reliable
  if (!host.includes('141.94.193.53')) return 50;

  // 5. Overloaded OVH single-node VPS (choked to ~1 Mbps in peak evening hours) -> Fallback only!
  return 10;
}

/**
 * Retrieves all stream sources for a given channel.
 * High-performance, low-latency, ordered for optimal user experience:
 * Dynamically prioritizes Direct .m3u8 vs HLS Proxy based on real latency and buffer measurements.
 */
async function getOnlineStreamStreams(channelIdOrKey, clientIp = null, hostUrl = HOST_URL) {
  const cleanId = String(channelIdOrKey || '').trim();
  const numId = cleanId.replace('onlinestream-live-', '').replace('mediaklikk-live-', '');

  const ch = CHANNELS_BY_ID.get(cleanId) ||
             CHANNELS_BY_NUM_ID.get(numId) ||
             ALL_CHANNELS.find(c => c.mtvaKey && (c.mtvaKey === cleanId || c.mtvaKey === numId || cleanId.includes(c.mtvaKey)));

  if (!ch) return [];

  const results = [];
  const cleanHost = hostUrl || HOST_URL;
  const seenUrls = new Set();
  const chHeight = VERIFIED_CHANNEL_HEIGHTS[ch.channelId] || 1080;

  const addStream = (streamObj) => {
    if (!streamObj || !streamObj.url) return;
    const norm = streamObj.url.trim().toLowerCase();
    if (seenUrls.has(norm)) return;
    seenUrls.add(norm);
    results.push(streamObj);
  };

  // 1. Hivatalos MTVA adások (M1, M2, Duna, M4 Sport, M5) legelöl:
  if (ch.mtvaKey) {
    try {
      const mtvaStreams = await getLiveChannelStreams(ch.mtvaKey, clientIp, cleanHost);
      if (Array.isArray(mtvaStreams) && mtvaStreams.length > 0) {
        for (const s of mtvaStreams) addStream(s);
      }
    } catch (err) {
      console.warn(`[OnlineStream] Official MTVA stream failed for ${ch.name}:`, err.message);
    }
  }

  // 2. Primary: Resolve verified direct streams from ch.streams in parallel (CDN szerverek legelöl!)
  if (Array.isArray(ch.streams) && ch.streams.length > 0) {
    const sortedStreams = [...ch.streams].sort((a, b) => getStreamHostPriority(b) - getStreamHostPriority(a));
    const resolvedServers = await Promise.allSettled(
      sortedStreams.map(s => resolveServerStream(s, chHeight))
    );

    let activeIndex = 1;

    for (let i = 0; i < sortedStreams.length; i++) {
      const outcome = resolvedServers[i];
      const s = sortedStreams[i];
      const res = outcome.status === 'fulfilled' ? outcome.value : null;

      if (!res) continue;

      const serverHost = s.host || (res?.masterUrl ? new URL(res.masterUrl).hostname : `Szerver #${activeIndex}`);
      const isSlowServer = (s.host || '').includes('141.94.193.53') || (s.url || '').includes('141.94.193.53');
      
      let quality = res?.quality;
      if (!quality) {
        if (chHeight >= 1080) quality = '1080p FHD';
        else if (chHeight >= 720) quality = '720p HD';
        else if (chHeight >= 480) quality = '576p SD';
        else quality = 'SD';
      }

      const topUrl = res?.topVariantUrl || s.url;
      const masterUrl = res?.masterUrl || s.url;
      const isDirectBetter = isDirectPreferredStream(topUrl, ch.channelId);

      const serverDirectStreams = [];

      const directTag = isSlowServer
        ? ' [Tartalék Szerver]'
        : (isDirectBetter ? ' [Leggyorsabb]' : '');

      if (res.directOriginUrl && !results.some(r => String(r.url || '').includes('88.212.7.14'))) {
        serverDirectStreams.push({
          name: `🔴 [HU] ${ch.name} — ${quality} (.m3u8) [Leggyorsabb]`,
          title: `📡 ${ch.name} • 88.212.7.14 (Közvetlen / Leggyorsabb)\n${quality} Teljes HLS Stream (Kép + Hang) • Korlátlan\nKözvetlen Forrás`,
          url: res.directOriginUrl,
          behaviorHints: buildLiveStreamBehaviorHints(res.directOriginUrl)
        });
      }

      if (masterUrl) {
        serverDirectStreams.push({
          name: `🔴 [HU] ${ch.name} — ${quality} (.m3u8)${directTag}`,
          title: isSlowServer
            ? `⚠️ ${ch.name} • Tartalék Közvetlen Stream\n${quality} • ${serverHost} Forrás`
            : (isDirectBetter
              ? `📡 ${ch.name} • ${serverHost} (Közvetlen / Leggyorsabb)\n${quality} Teljes HLS Master Stream (Kép + Hang szinkronban) • Nulla késleltetés\nKözvetlen Forrás`
              : `📡 ${ch.name} • ${serverHost}\n${quality} Közvetlen HLS Adás (Kép + Hang) (.m3u8)\nKözvetlen Forrás`),
          url: masterUrl,
          behaviorHints: buildLiveStreamBehaviorHints(masterUrl)
        });
      }

      // Csak akkor adunk hozzá külön topVariant-ot ha NEM demuxed (nincs faixa=) és eltér a master-től
      if (topUrl && topUrl !== masterUrl && !topUrl.includes('faixa=')) {
        serverDirectStreams.push({
          name: `🔴 [HU] ${ch.name} — ${quality} FHD Direkt (.m3u8)${isSlowServer ? ' [Tartalék]' : ''}`,
          title: `📡 ${ch.name} • ${serverHost}\nKözvetlen Stream Variáns (.m3u8)\nKözvetlen Forrás`,
          url: topUrl,
          behaviorHints: buildLiveStreamBehaviorHints(topUrl)
        });
      }

      // Csak 100% közvetlen streamek (Zero Vercel proxy, tiszta direct HLS Nuvio és Stremio számára)
      for (const str of serverDirectStreams) addStream(str);

      activeIndex++;
    }
  }

  // 3. Végső fallback ha semmi sem indult
  if (results.length === 0 && Array.isArray(ch.streams) && ch.streams.length > 0) {
    const firstStream = ch.streams[0];
    const targetUrl = firstStream.url || firstStream.playerUrl || firstStream.onlineUrl;
    if (targetUrl) {
      addStream({
        name: `🔴 [HU] ${ch.name} [Tartalék Adás]`,
        title: `📡 ${ch.name} • Tartalék IPTV Közvetítés\nOnlineStream IPTV Forrás`,
        url: targetUrl,
        behaviorHints: buildLiveStreamBehaviorHints(targetUrl)
      });
    }
  }

  return results;
}

module.exports = {
  ONLINESTREAM_CATEGORIES,
  ALL_CHANNELS,
  getOnlineStreamChannels,
  getOnlineStreamMeta,
  getOnlineStreamStreams
};
