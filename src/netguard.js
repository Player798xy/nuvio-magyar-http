// @ts-check
/**
 * Guards for server-side requests to user-supplied URLs (own M3U playlists, their stream
 * links, XMLTV guides): http/https only, no credentials, public hosts only, bounded reads.
 *
 * Self-hosted installs may allow the local network (e.g. a NAS) with M3U_ALLOW_PRIVATE_HOSTS=1.
 */
const dns = require('dns').promises;
const net = require('net');

function isPrivateAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v.startsWith('::ffff:')) return isPrivateAddress(v.slice(7));
    return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
  }
  return true;
}

function privateHostsAllowed() {
  return /^(1|true|yes)$/i.test(String(process.env.M3U_ALLOW_PRIVATE_HOSTS || ''));
}

async function assertPublicUrl(rawUrl) {
  let u;
  try {
    u = new URL(String(rawUrl || '').trim());
  } catch (e) {
    throw new Error('Érvénytelen link');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Csak http(s) link adható meg');
  if (u.username || u.password) throw new Error('A link nem tartalmazhat jelszót');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (!host) throw new Error('Érvénytelen link');
  if (privateHostsAllowed()) return u;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Belső hálózati cím nem engedélyezett');
  }
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true }).catch(() => []);
  if (addrs.length === 0) throw new Error('A szerver nem található');
  if (addrs.some(a => isPrivateAddress(a.address))) throw new Error('Belső hálózati cím nem engedélyezett');
  return u;
}

/**
 * fetch() that re-checks every redirect target with assertPublicUrl.
 * @param {string} url
 * @param {{headers?: Object<string, string>, signal?: AbortSignal, maxRedirects?: number}} [options]
 * @returns {Promise<Response>}
 */
async function guardedFetch(url, { headers = {}, signal, maxRedirects = 3 } = {}) {
  let current = url;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const u = await assertPublicUrl(current);
    const res = await fetch(u.toString(), { redirect: 'manual', signal, headers });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      try { await res.body?.cancel(); } catch (e) {}
      current = new URL(res.headers.get('location'), u).toString();
      continue;
    }
    return res;
  }
  throw new Error('Túl sok átirányítás');
}

/**
 * Reads at most maxBytes of a response body. With truncate=false a bigger body throws.
 */
async function readLimitedBuffer(res, maxBytes, { truncate = false, tooBigMessage = 'A válasz túl nagy' } = {}) {
  const reader = res.body && res.body.getReader ? res.body.getReader() : null;
  if (!reader) {
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > maxBytes) {
      if (truncate) return buf.subarray(0, maxBytes);
      throw new Error(tooBigMessage);
    }
    return buf;
  }
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    chunks.push(Buffer.from(value));
    if (total > maxBytes) {
      try { await reader.cancel(); } catch (e) {}
      if (truncate) return Buffer.concat(chunks).subarray(0, maxBytes);
      throw new Error(tooBigMessage);
    }
  }
  return Buffer.concat(chunks);
}

module.exports = {
  isPrivateAddress,
  assertPublicUrl,
  guardedFetch,
  readLimitedBuffer
};
