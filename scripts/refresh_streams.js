#!/usr/bin/env node
/**
 * Refresh live TV mirrors from the GradeTV public API.
 *
 * Every candidate URL is probed (HTTP 200 + a real #EXTM3U playlist) and only
 * playable mirrors are written. The output is an overlay file, so the curated
 * catalog (names, categories, descriptions) is never rewritten:
 *
 *   npm run streams:refresh -- --country=SK
 *   npm run streams:refresh -- --country=HU,SK
 *
 * The server merges the overlay at boot and after each Git catalog sync
 * (src/stream_overlay.js). Commit data/streams.refresh.json afterwards.
 */

const fs = require('fs');
const path = require('path');
const { ALL_CHANNELS } = require('../src/scrapers/onlinestream');

const ROOT = path.join(__dirname, '..');
const DEFAULT_OUT = path.join(ROOT, 'data', 'streams.refresh.json');
const API = 'https://gradetv.net/api/channels';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) NuvioMagyarTV/1.0';
const DETAIL_CONCURRENCY = 4;
const PROBE_CONCURRENCY = 6;
const PROBE_TIMEOUT_MS = 9000;
const MAX_MIRRORS = 8;

function parseArgs(argv) {
  const args = { countries: ['SK'], out: DEFAULT_OUT, dryRun: false };
  for (const raw of argv) {
    if (raw.startsWith('--country=')) {
      args.countries = raw.slice('--country='.length).split(',').map(c => c.trim().toUpperCase()).filter(Boolean);
    } else if (raw.startsWith('--out=')) {
      args.out = path.resolve(ROOT, raw.slice('--out='.length));
    } else if (raw === '--dry-run') {
      args.dryRun = true;
    } else if (raw === '--help' || raw === '-h') {
      console.log('Usage: npm run streams:refresh -- [--country=SK|HU,SK] [--out=path] [--dry-run]');
      process.exit(0);
    }
  }
  return args;
}

function normalizeName(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' ')
    .replace(/\b(hd|sd|fhd|uhd)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchJson(url, timeoutMs = 20000) {
  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length || 1) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
      // GradeTV throttles bursts of detail calls.
      await sleep(120);
    }
  });
  await Promise.all(runners);
  return results;
}

async function listCountry(country) {
  const items = [];
  for (let offset = 0; offset < 2000; offset += 50) {
    const page = await fetchJson(`${API}?country=${encodeURIComponent(country)}&limit=50&offset=${offset}`);
    const batch = Array.isArray(page.items) ? page.items : [];
    items.push(...batch);
    const total = Number(page.total) || items.length;
    if (!batch.length || items.length >= total) break;
  }
  return items;
}

async function probe(url) {
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Referer: 'https://gradetv.net/' },
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS)
    });
    if (!response.ok) return { ok: false, status: response.status };
    const type = String(response.headers.get('content-type') || '').toLowerCase();
    if (!/mpegurl|text\/plain|application\/octet-stream|video\//.test(type)) {
      return { ok: false, status: response.status, contentType: type };
    }
    const text = (await response.text()).slice(0, 400);
    return { ok: text.includes('#EXTM3U'), status: response.status };
  } catch (error) {
    return { ok: false, error: error.name === 'TimeoutError' ? 'timeout' : error.message };
  }
}

function buildCatalogIndex() {
  const bySourceId = new Map();
  const byName = new Map();
  for (const channel of ALL_CHANNELS) {
    if (channel.sourceId) bySourceId.set(String(channel.sourceId), channel);
    const key = normalizeName(channel.name);
    if (key && !byName.has(key)) byName.set(key, channel);
  }
  return { bySourceId, byName };
}

function matchChannel(index, gradeChannel) {
  const direct = index.bySourceId.get(String(gradeChannel.id));
  if (direct) return direct;
  return index.byName.get(normalizeName(gradeChannel.name)) || null;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const index = buildCatalogIndex();
  const output = {
    generatedAt: new Date().toISOString(),
    sources: ['gradetv.net'],
    countries: args.countries,
    channels: {}
  };

  let matched = 0;
  let playableChannels = 0;
  let mirrorCount = 0;
  const unmatchedPlayable = [];

  for (const country of args.countries) {
    console.log(`\n[${country}] GradeTV lista letöltése…`);
    let list;
    try {
      list = await listCountry(country);
    } catch (error) {
      console.error(`[${country}] lista hiba: ${error.message}`);
      continue;
    }
    console.log(`[${country}] ${list.length} csatorna az API-ban, részletek…`);

    const details = await mapPool(list, DETAIL_CONCURRENCY, async (entry) => {
      try {
        return await fetchJson(`${API}/${encodeURIComponent(entry.id)}`);
      } catch (error) {
        console.warn(`  ! ${entry.id}: ${error.message}`);
        return null;
      }
    });

    for (const detail of details) {
      if (!detail) continue;
      const catalogChannel = matchChannel(index, detail);
      if (!catalogChannel) continue;
      matched += 1;

      const candidates = [];
      for (const stream of detail.streams || []) {
        for (const url of [stream.url, stream.provider_url]) {
          const clean = String(url || '').trim();
          if (/^https?:\/\//i.test(clean) && !candidates.some(item => item.url === clean)) {
            candidates.push({
              url: clean,
              quality: stream.quality || detail.quality || '',
              needsHeaders: Boolean(stream.needs_headers)
            });
          }
        }
      }

      const probes = await mapPool(candidates, PROBE_CONCURRENCY, async (candidate) => ({
        ...candidate,
        ...(await probe(candidate.url))
      }));
      const playable = probes.filter(item => item.ok).slice(0, MAX_MIRRORS);
      if (!playable.length) {
        console.log(`  – ${catalogChannel.name}: nincs működő tükör`);
        continue;
      }

      playableChannels += 1;
      mirrorCount += playable.length;
      output.channels[catalogChannel.channelId] = {
        name: catalogChannel.name,
        source: detail.id,
        checkedAt: output.generatedAt,
        mirrors: playable.map(item => ({
          url: item.url,
          host: (() => { try { return new URL(item.url).hostname; } catch (e) { return ''; } })(),
          quality: item.quality || '',
          needsHeaders: item.needsHeaders
        }))
      };
      console.log(`  ✓ ${catalogChannel.name}: ${playable.length}/${probes.length} tükör`);
    }

    // Channels that play but are not in our curated catalog (informational).
    for (const detail of details) {
      if (!detail || matchChannel(index, detail)) continue;
      const any = (detail.streams || []).some(stream => stream.playable_hint || (stream.health_ext || {}).status === 'online');
      if (any) unmatchedPlayable.push(`${country}: ${detail.name} (${detail.id})`);
    }
  }

  console.log(`\nEredmény: ${playableChannels} csatorna / ${mirrorCount} playable tükör (${matched} egyezés a katalógusból)`);
  if (unmatchedPlayable.length) {
    console.log('\nNem katalogizált, működőnek jelzett adók (ha kellenek, vedd fel a katalógusba):');
    for (const line of unmatchedPlayable.slice(0, 40)) console.log('  + ' + line);
  }

  if (!playableChannels) {
    console.error('\nNincs playable tükör — az overlay nem íródott felül.');
    process.exitCode = 1;
    return;
  }

  if (args.dryRun) {
    console.log('\n--dry-run: nem írok fájlt.');
    return;
  }

  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  fs.writeFileSync(args.out, `${JSON.stringify(output, null, 1)}\n`, 'utf8');
  console.log(`\nOverlay kiírva: ${path.relative(ROOT, args.out)} (${Object.keys(output.channels).length} csatorna)`);
  console.log('Következő lépés: npm run assets && git add data/streams.refresh.json public && git commit');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
