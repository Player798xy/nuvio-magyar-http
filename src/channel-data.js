// @ts-check
/**
 * Loads and validates the built-in live TV data (data/live-tv.json).
 *
 * The data is checked once at start-up; an invalid file stops the server with a clear message
 * instead of failing later on a random request.
 */
const data = require('../data/live-tv.json');

const STREAM_KEYS = ['url', 'onlineUrl', 'playerUrl'];

/**
 * @param {object} raw - parsed data/live-tv.json
 * @returns {string[]} problems found (empty when valid)
 */
function validateChannelData(raw) {
  const problems = [];
  if (!raw || !Array.isArray(raw.categories) || !Array.isArray(raw.channels)) {
    return ['categories and channels must be arrays'];
  }
  const categoryIds = new Set();
  for (const c of raw.categories) {
    if (!c || typeof c.id !== 'string' || typeof c.name !== 'string') problems.push(`category without id/name: ${JSON.stringify(c)}`);
    else if (categoryIds.has(c.id)) problems.push(`duplicate category id ${c.id}`);
    else categoryIds.add(c.id);
  }
  if (raw.channelHeights && typeof raw.channelHeights !== 'object') problems.push('channelHeights must be an object');

  const ids = new Set();
  const channelIds = new Set();
  for (const ch of raw.channels) {
    const label = ch && (ch.id || ch.name) || JSON.stringify(ch);
    if (!ch || typeof ch.id !== 'string' || !ch.id.startsWith('onlinestream-live-')) problems.push(`${label}: id must start with onlinestream-live-`);
    if (!ch || typeof ch.name !== 'string' || !ch.name.trim()) problems.push(`${label}: missing name`);
    if (ch && ids.has(ch.id)) problems.push(`${label}: duplicate id`);
    if (ch && ch.channelId && channelIds.has(ch.channelId)) problems.push(`${label}: duplicate channelId ${ch.channelId}`);
    if (ch && !categoryIds.has(ch.category)) problems.push(`${label}: unknown category ${ch.category}`);
    if (ch && !Array.isArray(ch.streams)) problems.push(`${label}: streams must be an array`);
    for (const s of (ch && ch.streams) || []) {
      for (const k of STREAM_KEYS) {
        // An empty string means "no link of this kind"
        if (s[k] !== undefined && s[k] !== null && s[k] !== '' && !/^https?:\/\//i.test(String(s[k]))) {
          problems.push(`${label}: stream ${k} is not an http(s) link`);
        }
      }
      if (!s.url && !s.onlineUrl && !s.playerUrl) problems.push(`${label}: stream without any link`);
    }
    if (ch) {
      ids.add(ch.id);
      if (ch.channelId) channelIds.add(ch.channelId);
    }
  }
  return problems;
}

const problems = validateChannelData(data);
if (problems.length > 0) {
  throw new Error(`data/live-tv.json is invalid:\n- ${problems.slice(0, 20).join('\n- ')}`);
}

module.exports = {
  categories: data.categories,
  channelHeights: data.channelHeights || {},
  channels: data.channels,
  validateChannelData
};
