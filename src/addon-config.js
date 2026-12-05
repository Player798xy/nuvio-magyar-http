// @ts-check
/**
 * Addon configuration: one field table instead of hand-written parsing per format.
 *
 * A configuration can come from three places, applied in this order (later wins):
 *   1. query string          ?sources=videa,indavideo&subtitles=false
 *   2. base64url JSON slug   /eyJzb3VyY2VzIjpbInZpZGVhIl19/manifest.json
 *   3. pipe-delimited slug   /sources=videa|res=1080p|timeout=20/manifest.json  (when the slug is not JSON)
 *
 * Every field is declared once in FIELDS with its type and the names it is read under in each
 * format; adding a setting means adding one entry here.
 */
const { normalizeM3uConfig } = require('./livetv');

/**
 * Reads a boolean flag ("false", "off", "no", "ki", "0" / "true", "on", "yes", "be", "1").
 * @returns {boolean} the flag, or fallback when the value is not recognised
 */
function parseBoolFlag(val, fallback = true) {
  if (typeof val === 'boolean') return val;
  if (val === 0 || val === '0') return false;
  if (val === 1 || val === '1') return true;
  const s = String(val || '').trim().toLowerCase();
  if (['false', 'off', 'no', 'ki', 'disabled'].includes(s)) return false;
  if (['true', 'on', 'yes', 'be', 'enabled'].includes(s)) return true;
  return fallback;
}

/** Timeout in seconds (<= 60) or milliseconds; undefined when not a number. */
function parseTimeoutMs(val) {
  const t = parseInt(val, 10);
  if (isNaN(t)) return undefined;
  return t <= 60 ? t * 1000 : t;
}

function splitList(val, lowercase) {
  return String(val).split(',').map(s => (lowercase ? s.trim().toLowerCase() : s.trim())).filter(Boolean);
}

/**
 * Field types. Each reader gets the raw value and the field, and returns the parsed value or
 * undefined (= leave the current value).
 *  - query / pipe values are strings; json values keep their JSON type.
 */
const TYPES = {
  list: {
    query: (v, f) => splitList(v, f.lowercase),
    pipe: (v, f) => splitList(v, f.lowercase),
    json: (v, f) => {
      if (!Array.isArray(v)) return undefined;
      if (f.jsonKeepEmpty) return v.map(x => String(x).trim()).filter(Boolean);
      return v.length > 0 ? v : undefined; // an empty list keeps the default
    }
  },
  bool: {
    query: (v, f) => parseBoolFlag(v, f.fallback),
    pipe: (v, f) => parseBoolFlag(v, f.fallback),
    json: (v, f, current) => parseBoolFlag(v, f.jsonFallbackCurrent ? current : f.fallback)
  },
  timeout: {
    query: v => parseTimeoutMs(v),
    pipe: v => parseTimeoutMs(v),
    json: v => parseTimeoutMs(v)
  },
  lowerString: {
    query: v => String(v).trim().toLowerCase()
  },
  m3u: {
    query: v => normalizeM3uConfig([].concat(v)),
    json: v => (Array.isArray(v) ? normalizeM3uConfig(v) : undefined)
  }
};

/**
 * name      - key in the parsed config object
 * type      - one of TYPES
 * query / pipe / json - names the value is read under (first present one wins; pipe names are lower-case)
 * inverted  - names whose value is negated (noSubs)
 * Booleans: fallback is the result for unrecognised values.
 * Query values are read when truthy, except booleans which are read whenever present.
 */
const FIELDS = [
  { name: 'sources', type: 'list', lowercase: true, query: ['sources'], pipe: ['sources'], json: ['sources'] },
  {
    name: 'qualities', type: 'list', lowercase: true,
    query: ['resolutions', 'qualities'], pipe: ['resolutions', 'res', 'qualities'], json: ['qualities', 'resolutions']
  },
  // An explicit empty JSON list means "no catalogs", not "use the defaults"
  { name: 'catalogs', type: 'list', lowercase: false, jsonKeepEmpty: true, query: ['catalogs'], pipe: ['catalogs', 'cat'], json: ['catalogs'] },
  {
    name: 'subtitles', type: 'bool', fallback: true, jsonFallbackCurrent: true,
    query: ['subtitles', 'subs'], pipe: ['subtitles', 'subs'], json: ['subtitles', 'subs'],
    inverted: { query: ['noSubs'], pipe: ['nosubs'], json: ['noSubs'] }
  },
  { name: 'vodCatalogs', type: 'bool', fallback: true, query: ['vodCatalogs'], pipe: ['vodcatalogs', 'vod'], json: ['vodCatalogs'] },
  { name: 'liveCatalogs', type: 'bool', fallback: true, query: ['liveCatalogs'], pipe: ['livecatalogs', 'live'], json: ['liveCatalogs'] },
  { name: 'builtinLive', type: 'bool', fallback: true, query: ['builtinLive'], json: ['builtinLive'] },
  { name: 'm3u', type: 'm3u', query: ['m3u'], json: ['m3u'] },
  { name: 'timeoutMs', type: 'timeout', query: ['timeout'], pipe: ['timeout'], json: ['timeout'] },
  { name: 'stage', type: 'lowerString', query: ['stage'] },
  { name: 'previewMigration', type: 'bool', fallback: false, query: ['previewMigration'] }
];

/**
 * Which values count as "given" (mirrors the original hand-written parser):
 * booleans whenever present, everything else when truthy.
 */
function isPresent(raw, field) {
  if (raw === undefined) return false;
  return field.type === 'bool' ? true : Boolean(raw);
}

/** Applies a query object or a JSON object to the config (first present alias wins). */
function applyObject(config, values, format) {
  for (const field of FIELDS) {
    const reader = TYPES[field.type][format];
    if (!reader) continue;

    const name = (field[format] || []).find(n => isPresent(values[n], field));
    if (name !== undefined) {
      const parsed = reader(values[name], field, config[field.name]);
      if (parsed !== undefined) config[field.name] = parsed;
      continue;
    }
    const invertedName = ((field.inverted && field.inverted[format]) || []).find(n => values[n] !== undefined);
    if (invertedName !== undefined) config[field.name] = !parseBoolFlag(values[invertedName], false);
  }
}

/**
 * Applies a pipe-delimited slug: "sources=videa|res=1080p;cat=a,b&timeout=20".
 * Pairs are applied in their order, so a later key overrides an earlier alias.
 */
function applyPipeSlug(config, slug) {
  for (const part of decodeURIComponent(slug).split(/[|&;]/)) {
    const [rawKey, rawVal] = part.split(/[=:]/);
    if (!rawKey || !rawVal) continue;
    const key = rawKey.trim().toLowerCase();
    const val = rawVal.trim();
    for (const field of FIELDS) {
      const reader = TYPES[field.type].pipe;
      if (!reader) continue;
      if ((field.pipe || []).includes(key)) {
        const parsed = reader(val, field, config[field.name]);
        if (parsed !== undefined) config[field.name] = parsed;
      } else if (field.inverted && (field.inverted.pipe || []).includes(key)) {
        config[field.name] = !parseBoolFlag(val, false);
      }
    }
  }
}

/** Decodes a base64url JSON slug; null when the slug is not JSON. */
function parseJsonSlug(slug) {
  try {
    const decoded = Buffer.from(slug, 'base64url').toString('utf-8');
    if (decoded.startsWith('{') && decoded.endsWith('}')) return JSON.parse(decoded);
  } catch (e) {}
  return null;
}

/**
 * @param {object} defaults - DEFAULT_CONFIG of the addon
 * @param {string|null} configStr - the slug from the URL (/:config/...)
 * @param {object} query - req.query
 */
function parseConfig(defaults, configStr, query = {}) {
  const config = {
    sources: [...defaults.sources],
    catalogs: [...defaults.catalogs],
    qualities: [...defaults.qualities],
    subtitles: defaults.subtitles,
    vodCatalogs: defaults.vodCatalogs,
    liveCatalogs: defaults.liveCatalogs,
    builtinLive: defaults.builtinLive,
    m3u: [],
    timeoutMs: 6500,
    maxResults: 25
  };

  applyObject(config, query || {}, 'query');
  if (!configStr) return config;
  config.configSlug = String(configStr);

  const json = parseJsonSlug(configStr);
  if (json) {
    applyObject(config, json, 'json');
    return config;
  }
  applyPipeSlug(config, configStr);
  return config;
}

module.exports = {
  FIELDS,
  parseConfig,
  parseBoolFlag,
  parseTimeoutMs
};
