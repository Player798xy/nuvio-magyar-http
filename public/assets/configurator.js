/* Configurator page logic (public/index.html). Functions are global: the page calls them from on* attributes. */
const privateMatch = window.location.pathname.match(/^(\/p\/[^/]+)/);
const privatePrefix = privateMatch ? privateMatch[1] : '';
// Shadows window.origin on purpose: the page origin including the private /p/<key> prefix
// eslint-disable-next-line no-redeclare
const origin = window.location.origin + privatePrefix;

const ALL_VOD_SOURCE_IDS = [
  'mediaklikk','videa','indavideo','hdmozi','filmvilag2','jobbmintatv',
  'netmozi','filmezek','onlinefilmek','dmdamedia','mesefilm','videakid','sorozatoknet'
];
const ALL_LIVE_SOURCE_IDS = ['mediaklikk', 'onlinestream', 'onlinestream_local'];
const ALL_SOURCE_IDS = [...ALL_VOD_SOURCE_IDS, 'onlinestream', 'onlinestream_local'];
const ALL_RES_IDS = ['1080p', '720p', '480p', '360p'];

const ALL_VOD_CATALOG_IDS = [
  'hu-mediaklikk-classics','hu-trending-movies',
  'hu-trending-series','hu-cinema-movies','hu-hungarian-movies','hu-hungarian-series',
  'hu-stream-netflix','hu-stream-max','hu-stream-disney','hu-stream-skyshowtime','hu-stream-prime'
];
const CORE_VOD_CATALOG_IDS = [
  'hu-mediaklikk-classics','hu-trending-movies',
  'hu-trending-series','hu-cinema-movies','hu-hungarian-movies','hu-hungarian-series'
];

const ALL_LIVE_CATALOG_IDS = [
  'hu-live-orszagos','hu-live-film','hu-live-doksi','hu-live-sport','hu-live-gyerek','hu-live-helyi'
];
const CORE_LIVE_CATALOG_IDS = [
  'hu-live-orszagos','hu-live-film','hu-live-doksi','hu-live-sport','hu-live-gyerek'
];

const DEFAULT_CATALOG_IDS = [...ALL_LIVE_CATALOG_IDS, ...ALL_VOD_CATALOG_IDS];

let lastFetchedStreams = [];
let activeResTab = 'all';
let currentConfigSlug = '';
let migrationNoticeActive = false;
let migrationTargetOrigin = '';

function getMigrationUrls() {
  const targetOrigin = (migrationTargetOrigin || '').replace(/\/+$/, '');
  const prefix = currentConfigSlug ? `/${currentConfigSlug}` : '';
  return {
    configureUrl: targetOrigin ? `${targetOrigin}${prefix}/configure` : `${origin}${prefix}/configure`,
    manifestUrl: targetOrigin ? `${targetOrigin}${prefix}/manifest.json` : `${origin}${prefix}/manifest.json`,
    qrPageUrl: `${origin}/uj-link.html${currentConfigSlug ? `?c=${encodeURIComponent(currentConfigSlug)}` : ''}`
  };
}

function updateMigrationBannerUi() {
  const bannerEl = document.getElementById('vercelMigrationBanner');
  if (!bannerEl) return;
  if (!migrationNoticeActive) {
    bannerEl.style.display = 'none';
    return;
  }
  bannerEl.style.display = 'block';
  const { manifestUrl, qrPageUrl } = getMigrationUrls();
  const urlBox = document.getElementById('migrationManifestUrl');
  const stremioBtn = document.getElementById('migrationStremioBtn');
  const openBtn = document.getElementById('migrationOpenBtn');

  if (urlBox) urlBox.textContent = manifestUrl;
  if (stremioBtn) stremioBtn.href = manifestUrl.replace(/^https?:\/\//i, 'stremio://');
  if (openBtn) openBtn.href = qrPageUrl;
}

async function copyMigrationManifest() {
  const { manifestUrl } = getMigrationUrls();
  const ok = await copyTextToClipboard(manifestUrl);
  showToast(ok
    ? '🟨 <strong>Új Render Manifest link kimásolva!</strong><br>Illeszd be Nuvio vagy Stremio Addonok közé.'
    : '⚠️ Másold ki a sárga keretből az új Manifest linket!', 3800);
}

async function installMigrationNuvio() {
  const { manifestUrl } = getMigrationUrls();
  const ok = await copyTextToClipboard(manifestUrl);
  showToast(ok
    ? '⚡ <strong>Új Render link másolva Nuvio-hoz!</strong><br>Nuvio → <b>Addons</b> → <b>+ Add Addon</b> → Illeszd be az új címet.'
    : '⚡ Másold ki az új linket a sárga dobozból, majd Nuvio → Addons!', 4800);
}

function showToast(html, duration = 3000) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.innerHTML = html;
  toast.classList.add('show');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, duration);
}

async function copyTextToClipboard(text) {
  if (!text || text === 'Betöltés...') return false;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {}
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return Boolean(ok);
  } catch (_) {
    return false;
  }
}

async function copyManifest() {
  const urlEl = document.getElementById('manifestUrl');
  const copyBtn = document.getElementById('copyBtn');
  const url = urlEl ? urlEl.textContent.trim() : `${origin}/manifest.json`;
  const ok = await copyTextToClipboard(url);
  if (copyBtn) {
    if (!copyBtn.dataset.origHtml) copyBtn.dataset.origHtml = copyBtn.innerHTML;
    copyBtn.innerHTML = ok ? '<span class="btn-ico">✓</span> Kimásolva!' : '<span class="btn-ico">📋</span> Kijelölve';
    clearTimeout(window._copyBtnTimer);
    window._copyBtnTimer = setTimeout(() => {
      copyBtn.innerHTML = copyBtn.dataset.origHtml;
    }, 2000);
  }
  showToast(
    ok
      ? '✅ <strong>Manifest link kimásolva!</strong><br>Illeszd be Nuvio vagy Stremio Addonok közé.'
      : '⚠️ Automatikus másolás sikertelen — jelöld ki és másold ki a fenti linket!',
    3800
  );
}

async function installNuvio() {
  const urlEl = document.getElementById('manifestUrl');
  const url = urlEl ? urlEl.textContent.trim() : `${origin}/manifest.json`;
  const ok = await copyTextToClipboard(url);
  showToast(
    ok
      ? '⚡ <strong>Manifest link másolva Nuvio-hoz!</strong><br>Nuvio app → <b>Addons</b> → <b>+ Add Addon</b> → Illeszd be a linket.'
      : '⚡ <strong>Nuvio telepítés:</strong><br>Másold ki a fenti Manifest linket, majd Nuvio → Addons → Illeszd be!',
    4800
  );
}

function getSubtitlesEnabled() {
  const cb = document.getElementById('subtitlesToggle');
  return cb ? Boolean(cb.checked) : true;
}

const M3U_MAX_LISTS = 5;

// Same rule as the server: GitHub/GitLab link -> repository name, else file name, else host
function deriveM3uListName(url) {
  try {
    const u = new URL(String(url || '').trim());
    const parts = u.pathname.split('/').filter(Boolean).map(p => decodeURIComponent(p));
    const host = u.hostname.toLowerCase();
    if (['raw.githubusercontent.com', 'github.com', 'www.github.com', 'gitlab.com'].includes(host) && parts.length >= 2) return parts[1];
    const file = parts.length ? parts[parts.length - 1].replace(/\.(m3u8?|txt)$/i, '') : '';
    if (file && !/^(index|playlist|lista|list|get|get\.php)$/i.test(file)) return file;
    return host.replace(/^www\./, '');
  } catch (e) {
    return 'Saját lista';
  }
}

function updateM3uNamePlaceholder(row) {
  const url = row.querySelector('.m3u-url').value.trim();
  row.querySelector('.m3u-name').placeholder = url ? deriveM3uListName(url) : 'Lista neve';
}

function addM3uRow(url = '', enabled = true, focus = false, name = '', home = false) {
  const wrap = document.getElementById('m3uLists');
  if (!wrap || wrap.children.length >= M3U_MAX_LISTS) return;
  const row = document.createElement('div');
  row.className = 'm3u-row';
  row.innerHTML = `
    <div class="m3u-row-line">
      <input type="text" class="text-input m3u-name" placeholder="Lista neve" maxlength="40" spellcheck="false" aria-label="Lista neve" />
      <input type="url" class="text-input m3u-url" placeholder="https://.../lista.m3u" spellcheck="false" />
      <span class="switch-pill" title="Lista be/ki">
        <input type="checkbox" class="m3u-enabled" aria-label="M3U lista engedélyezése" />
        <span class="switch-slider" aria-hidden="true"></span>
      </span>
      <label class="m3u-home" title="A lista új csatornái külön sávként a kezdőképernyőn"><input type="checkbox" class="m3u-home-cb" /> Sáv</label>
      <button type="button" class="btn-chip chip-mini m3u-check">Ellenőrzés</button>
      <button type="button" class="btn-chip chip-mini m3u-refresh" title="A lista újratöltése a forrásból most">↻ Frissítés</button>
      <button type="button" class="btn-chip chip-mini m3u-remove" aria-label="Lista törlése">✕</button>
    </div>
    <p class="m3u-status"></p>`;
  const urlInput = row.querySelector('.m3u-url');
  const enabledCb = row.querySelector('.m3u-enabled');
  const nameInput = row.querySelector('.m3u-name');
  urlInput.value = url;
  nameInput.value = name;
  enabledCb.checked = enabled;
  updateM3uNamePlaceholder(row);
  urlInput.addEventListener('input', () => { setM3uStatus(row, '', ''); updateM3uNamePlaceholder(row); onConfigChange(); });
  nameInput.addEventListener('input', onConfigChange);
  const homeCb = row.querySelector('.m3u-home-cb');
  homeCb.checked = home;
  homeCb.addEventListener('change', onConfigChange);
  urlInput.addEventListener('change', () => { if (urlInput.value.trim()) checkM3uRow(row); });
  enabledCb.addEventListener('change', onConfigChange);
  row.querySelector('.m3u-check').addEventListener('click', () => checkM3uRow(row));
  row.querySelector('.m3u-refresh').addEventListener('click', () => checkM3uRow(row, 'refresh'));
  row.querySelector('.m3u-remove').addEventListener('click', () => { row.remove(); updateM3uAddBtn(); onConfigChange(); });
  wrap.appendChild(row);
  updateM3uAddBtn();
  if (focus) urlInput.focus();
  if (url) checkM3uRow(row);
}

function updateM3uAddBtn() {
  const btn = document.getElementById('m3uAddBtn');
  const count = document.querySelectorAll('#m3uLists .m3u-row').length;
  if (btn) btn.disabled = count >= M3U_MAX_LISTS;
}

function setM3uStatus(row, text, kind) {
  const el = row.querySelector('.m3u-status');
  el.textContent = text;
  el.classList.toggle('is-ok', kind === 'ok');
  el.classList.toggle('is-err', kind === 'err');
}

function formatM3uTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = n => String(n).padStart(2, '0');
  const sameDay = d.toDateString() === new Date().toDateString();
  return (sameDay ? '' : `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}. `) + `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// mode: 'check' = stored copy (downloads on first use), 'refresh' = download the list again now
async function checkM3uRow(row, mode = 'check') {
  const url = row.querySelector('.m3u-url').value.trim();
  if (!/^https?:\/\//i.test(url)) {
    setM3uStatus(row, 'Adj meg egy http(s) kezdetű M3U linket.', 'err');
    return;
  }
  // 'poll' keeps the current text while the link counts update
  if (mode !== 'poll') {
    row._m3uPolls = 0;
    setM3uStatus(row, mode === 'refresh' ? 'Lista újratöltése…' : 'Lista ellenőrzése…', '');
  }
  try {
    const base = window.location.origin + privatePrefix;
    const res = mode === 'refresh'
      ? await fetch(`${base}/api/m3u/refresh?url=${encodeURIComponent(url)}`, { method: 'POST' })
      : await fetch(`${base}/api/m3u/preview?url=${encodeURIComponent(url)}`);
    const data = await res.json();
    if (row.querySelector('.m3u-url').value.trim() !== url) return;
    if (!data.ok) {
      setM3uStatus(row, `❌ ${data.error || 'Hiba a lista betöltésekor'}`, 'err');
      return;
    }
    const groups = data.groups && data.groups.length ? ` · csoportok: ${data.groups.join(', ')}` : '';
    const sample = data.newChannels && data.newChannels.length
      ? ` (pl. ${data.newChannels.slice(0, 6).join(', ')}${data.newCount > 6 ? ', …' : ''})`
      : '';
    let when = data.fetchedAt ? ` · letöltve: ${formatM3uTime(data.fetchedAt)}` : '';
    if (mode === 'refresh') {
      when += data.changed ? ' · ✨ a lista megváltozott, a csatornák frissültek' : ' · nem változott';
    }
    if (data.lastError) when += ` · ⚠️ utolsó frissítés hibás (${data.lastError}), a korábbi változat él`;
    let linkLine = '';
    let pending = 0;
    if (data.linkCheckEnabled && data.links) {
      const l = data.links;
      pending = (l.checking || 0) + (l.unknown || 0);
      linkLine = `\n🔗 Linkek: ${l.alive || 0} működik · ${l.dead || 0} nem működik` +
        (pending ? ` · ${pending} ellenőrzés alatt…` : '') +
        (l.dead ? ' (a nem működők el vannak rejtve)' : '');
    }
    let guideLine = '';
    if (Array.isArray(data.guides) && data.guides.length > 0) {
      const loaded = data.guides.filter(g => g.loaded);
      const loading = data.guides.some(g => g.loading || (!g.loaded && !g.error));
      if (loading) pending += 1;
      const channels = loaded.reduce((n, g) => n + (g.channels || 0), 0);
      const err = data.guides.find(g => g.error && !g.loaded);
      guideLine = '\n📺 Műsorújság a listából: ' + (loaded.length
        ? `betöltve (${channels} csatorna műsora)`
        : (loading ? 'letöltés alatt…' : `nem érhető el${err ? ` (${err.error})` : ''}`));
    }
    setM3uStatus(row, `✅ ${data.total} csatorna · ${data.matched} azonos a beépítettel · ${data.newCount} új${sample}${groups}${when}${linkLine}${guideLine}`, 'ok');
    // While links are being checked, refresh the counts every 3 s (max ~2 min)
    if (pending > 0) {
      const polls = (row._m3uPolls || 0) + 1;
      row._m3uPolls = polls;
      if (polls <= 40) {
        clearTimeout(row._m3uPollTimer);
        row._m3uPollTimer = setTimeout(() => {
          if (row.isConnected && row.querySelector('.m3u-url').value.trim() === url) checkM3uRow(row, 'poll');
        }, 3000);
      }
    } else {
      row._m3uPolls = 0;
    }
  } catch (e) {
    setM3uStatus(row, '❌ A lista ellenőrzése nem sikerült.', 'err');
  }
}

function getM3uConfig() {
  return [...document.querySelectorAll('#m3uLists .m3u-row')]
    .map(row => {
      const item = {
        url: row.querySelector('.m3u-url').value.trim(),
        enabled: row.querySelector('.m3u-enabled').checked
      };
      // The name is only stored when it differs from the automatic one
      const name = row.querySelector('.m3u-name').value.trim();
      if (name && name !== deriveM3uListName(item.url)) item.name = name;
      if (row.querySelector('.m3u-home-cb').checked) item.home = true;
      return item;
    })
    .filter(item => /^https?:\/\/\S+$/i.test(item.url));
}

function getCatalogGroupEnabled(group) {
  const cb = document.getElementById(group + 'CatalogsToggle');
  return cb ? Boolean(cb.checked) : true;
}

function updateCatalogGroupToggleUi(group, enabled) {
  const card = document.getElementById(group + 'CatalogsToggleCard');
  const badge = document.getElementById(group + 'CatalogsToggleBadge');
  const wrap = document.getElementById(group + 'CatalogsDropdownWrap');
  if (card) card.classList.toggle('is-off', !enabled);
  if (badge) badge.textContent = enabled ? 'BEKAPCSOLVA' : 'KIKAPCSOLVA';
  if (wrap) wrap.classList.toggle('is-disabled', !enabled);
}

function updateSubtitleToggleUi(enabled) {
  const card = document.getElementById('subtitleToggleCard');
  const badge = document.getElementById('subtitlesStateBadge');
  if (card) card.classList.toggle('is-off', !enabled);
  if (badge) badge.textContent = enabled ? 'BEKAPCSOLVA' : 'KIKAPCSOLVA';
}

function getSelectedVodSources() {
  return [...document.querySelectorAll('#sourcesGrid input[type="checkbox"]:checked')].map(cb => cb.value);
}

function getSelectedLiveSources() {
  return [...document.querySelectorAll('#liveSourcesGrid input[type="checkbox"]:checked')].map(cb => cb.value);
}

function getSelectedSources() {
  const vod = getSelectedVodSources();
  const live = getSelectedLiveSources();
  return [...new Set([...vod, ...live])];
}

function getSelectedResolutions() {
  return [...document.querySelectorAll('#resolutionsGrid input[type="checkbox"]:checked')].map(cb => cb.value);
}

function getSelectedVodCatalogs() {
  return [...document.querySelectorAll('#vodCatalogsGrid input[type="checkbox"]:checked')].map(cb => cb.value);
}

function getSelectedLiveCatalogs() {
  return [...document.querySelectorAll('#liveCatalogsGrid input[type="checkbox"]:checked')].map(cb => cb.value);
}

function getSelectedCatalogs() {
  return [...getSelectedLiveCatalogs(), ...getSelectedVodCatalogs()];
}

function onConfigChange() {
  updateManifestUrl();
  if (lastFetchedStreams.length > 0) {
    renderStreams();
  }
}

function updateManifestUrl() {
  const selectedVodSources = getSelectedVodSources();
  const selectedLiveSources = getSelectedLiveSources();
  const selectedSources = getSelectedSources();
  const selectedRes = getSelectedResolutions();
  const selectedVodCats = getSelectedVodCatalogs();
  const selectedLiveCats = getSelectedLiveCatalogs();
  const selectedCats = getSelectedCatalogs();
  const subtitlesEnabled = getSubtitlesEnabled();
  updateSubtitleToggleUi(subtitlesEnabled);
  const vodCatalogsEnabled = getCatalogGroupEnabled('vod');
  const liveCatalogsEnabled = getCatalogGroupEnabled('live');
  updateCatalogGroupToggleUi('vod', vodCatalogsEnabled);
  updateCatalogGroupToggleUi('live', liveCatalogsEnabled);
  const builtinLiveCb = document.getElementById('builtinLiveToggle');
  const builtinLiveEnabled = builtinLiveCb ? builtinLiveCb.checked : true;
  const builtinCard = document.getElementById('builtinLiveToggleCard');
  const builtinBadge = document.getElementById('builtinLiveToggleBadge');
  if (builtinCard) builtinCard.classList.toggle('is-off', !builtinLiveEnabled);
  if (builtinBadge) builtinBadge.textContent = builtinLiveEnabled ? 'BEKAPCSOLVA' : 'KIKAPCSOLVA';
  const liveSourcesBox = document.getElementById('liveSourcesBox');
  if (liveSourcesBox) liveSourcesBox.classList.toggle('is-disabled', !liveCatalogsEnabled);
  const m3uConfig = getM3uConfig();
  const activeCatCount = (vodCatalogsEnabled ? selectedVodCats.length : 0) + (liveCatalogsEnabled ? selectedLiveCats.length : 0);

  // Top summary badge
  const summaryEl = document.getElementById('activeSummaryBadge');
  if (summaryEl) {
    summaryEl.textContent = `${selectedSources.length} forrás · ${activeCatCount} katalógus · ${selectedRes.length} felbontás · HU felirat ${subtitlesEnabled ? 'BE' : 'KI'}`;
  }

  // 1. VOD Sources Dropdown badge & preview
  const sourcesCountEl = document.getElementById('sourcesDropdownCount');
  const sourcesPreviewEl = document.getElementById('sourcesDropdownPreview');
  if (sourcesCountEl) {
    sourcesCountEl.textContent = `${selectedVodSources.length} / ${ALL_VOD_SOURCE_IDS.length} aktív`;
  }
  if (sourcesPreviewEl) {
    if (selectedVodSources.length === ALL_VOD_SOURCE_IDS.length) {
      sourcesPreviewEl.textContent = 'Minden VOD forrás aktív (13/13)';
    } else if (selectedVodSources.length === 0) {
      sourcesPreviewEl.textContent = 'Nincs VOD forrás kiválasztva';
    } else {
      const nameMap = {
        'mediaklikk': 'MédiaKlikk', 'jobbmintatv': 'JobbMintATv', 'filmezek': 'Filmezek',
        'videa': 'Videa', 'indavideo': 'Indavideo', 'filmvilag2': 'Filmvilág2',
        'mesefilm': 'MeseKincstár', 'videakid': 'Videakid', 'netmozi': 'NetMozi',
        'onlinefilmek': 'OnlineFilmek', 'sorozatoknet': 'Sorozatok.net', 'hdmozi': 'HDMozi',
        'dmdamedia': 'DMDamedia'
      };
      const names = selectedVodSources.map(s => nameMap[s] || s);
      sourcesPreviewEl.textContent = names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} +${names.length - 3}`;
    }
  }

  // 2. Live Sources Dropdown badge & preview
  const liveSourcesCountEl = document.getElementById('liveSourcesDropdownCount');
  const liveSourcesPreviewEl = document.getElementById('liveSourcesDropdownPreview');
  if (liveSourcesCountEl) {
    liveSourcesCountEl.textContent = `${selectedLiveSources.length} / ${ALL_LIVE_SOURCE_IDS.length} csomag aktív`;
  }
  if (liveSourcesPreviewEl) {
    if (selectedLiveSources.length === ALL_LIVE_SOURCE_IDS.length) {
      liveSourcesPreviewEl.textContent = 'Minden IPTV forrás aktív (MTVA + OnlineStream)';
    } else if (selectedLiveSources.length === 0) {
      liveSourcesPreviewEl.textContent = 'Nincs élő TV forrás kiválasztva';
    } else if (!selectedLiveSources.includes('onlinestream_local')) {
      liveSourcesPreviewEl.textContent = 'MTVA + OnlineStream Országos (helyi nélkül)';
    } else {
      liveSourcesPreviewEl.textContent = `${selectedLiveSources.length} IPTV forrás aktív`;
    }
  }

  // 3. VOD Catalogs Dropdown badge & preview
  const vodCatsCountEl = document.getElementById('vodCatalogsDropdownCount');
  const vodCatsPreviewEl = document.getElementById('vodCatalogsDropdownPreview');
  if (vodCatsCountEl) {
    vodCatsCountEl.textContent = `${selectedVodCats.length} / ${ALL_VOD_CATALOG_IDS.length} aktív`;
  }
  if (vodCatsPreviewEl) {
    if (selectedVodCats.length === ALL_VOD_CATALOG_IDS.length) {
      vodCatsPreviewEl.textContent = 'Mind a 11 VOD katalógus aktív';
    } else if (selectedVodCats.length === 0) {
      vodCatsPreviewEl.textContent = 'Nincs VOD katalógus kiválasztva';
    } else {
      const catNameMap = {
        'hu-mediaklikk-classics': 'MédiaKlikk', 'hu-trending-movies': 'Heti Filmek',
        'hu-trending-series': 'Heti Sorozatok', 'hu-cinema-movies': 'Friss Mozifilmek',
        'hu-hungarian-movies': 'Magyar Filmek', 'hu-hungarian-series': 'Magyar Sorozatok',
        'hu-stream-netflix': 'Netflix', 'hu-stream-max': 'Max', 'hu-stream-disney': 'Disney+',
        'hu-stream-skyshowtime': 'SkyShowtime', 'hu-stream-prime': 'Prime'
      };
      const names = selectedVodCats.map(c => catNameMap[c] || c);
      vodCatsPreviewEl.textContent = names.length <= 3 ? names.join(', ') : `${names.slice(0, 3).join(', ')} +${names.length - 3}`;
    }
  }

  // 4. Live Catalogs Dropdown badge & preview
  const liveCatsCountEl = document.getElementById('liveCatalogsDropdownCount');
  const liveCatsPreviewEl = document.getElementById('liveCatalogsDropdownPreview');
  if (liveCatsCountEl) {
    liveCatsCountEl.textContent = `${selectedLiveCats.length} / ${ALL_LIVE_CATALOG_IDS.length} aktív`;
  }
  if (liveCatsPreviewEl) {
    if (selectedLiveCats.length === ALL_LIVE_CATALOG_IDS.length) {
      liveCatsPreviewEl.textContent = 'Mind a 6 kategória aktív (162 élő adó)';
    } else if (selectedLiveCats.length === 0) {
      liveCatsPreviewEl.textContent = 'Nincs élő TV kategória kiválasztva';
    } else if (!selectedLiveCats.includes('hu-live-helyi') && selectedLiveCats.length === 5) {
      liveCatsPreviewEl.textContent = 'Országos, Film, Doksi, Sport, Gyerek (helyi nélkül)';
    } else {
      const liveNameMap = {
        'hu-live-orszagos': 'Országos', 'hu-live-film': 'Film & Sorozat',
        'hu-live-doksi': 'Doksi', 'hu-live-sport': 'Sport & Zene',
        'hu-live-gyerek': 'Gyerek', 'hu-live-helyi': 'Helyi TV-k'
      };
      const names = selectedLiveCats.map(c => liveNameMap[c] || c);
      liveCatsPreviewEl.textContent = names.join(', ');
    }
  }

  // Manifest URL assembly
  let manifestUrl = `${origin}/manifest.json`;
  const cfgObj = {};
  if (selectedSources.length > 0 && selectedSources.length < ALL_SOURCE_IDS.length) {
    cfgObj.sources = selectedSources;
  }
  if (selectedRes.length > 0 && selectedRes.length < ALL_RES_IDS.length) {
    cfgObj.qualities = selectedRes;
  }
  const isDefaultCats = selectedCats.length === DEFAULT_CATALOG_IDS.length && DEFAULT_CATALOG_IDS.every(c => selectedCats.includes(c));
  if (!isDefaultCats) {
    // An empty array is explicit: "no catalogs" (must not fall back to the defaults)
    cfgObj.catalogs = selectedCats;
  }
  if (!subtitlesEnabled) {
    cfgObj.subtitles = false;
  }
  if (!vodCatalogsEnabled) {
    cfgObj.vodCatalogs = false;
  }
  if (!liveCatalogsEnabled) {
    cfgObj.liveCatalogs = false;
  }
  if (!builtinLiveEnabled) {
    cfgObj.builtinLive = false;
  }
  if (m3uConfig.length > 0) {
    cfgObj.m3u = m3uConfig;
  }

  currentConfigSlug = '';
  if (Object.keys(cfgObj).length > 0) {
    const b64 = btoa(JSON.stringify(cfgObj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    currentConfigSlug = b64;
    manifestUrl = `${origin}/${b64}/manifest.json`;
  }

  const urlEl = document.getElementById('manifestUrl');
  const prevUrl = urlEl.textContent;
  urlEl.textContent = manifestUrl;
  if (prevUrl && prevUrl !== 'Betöltés...' && prevUrl !== manifestUrl) {
    urlEl.classList.remove('url-flash');
    void urlEl.offsetWidth;
    urlEl.classList.add('url-flash');
  }
  document.getElementById('stremioInstallBtn').href = manifestUrl.replace(/^https?:\/\//, 'stremio://');
  updateMigrationBannerUi();
}

function setResolutions(resList) {
  const set = new Set(resList);
  document.querySelectorAll('#resolutionsGrid input[type="checkbox"]').forEach(cb => {
    cb.checked = set.has(cb.value);
  });
  onConfigChange();
}

function toggleAllVodSources(state) {
  document.querySelectorAll('#sourcesGrid input[type="checkbox"]').forEach(cb => {
    cb.checked = state;
  });
  onConfigChange();
}

function toggleAllLiveSources(mode) {
  document.querySelectorAll('#liveSourcesGrid input[type="checkbox"]').forEach(cb => {
    if (mode === 'all') cb.checked = true;
    else if (mode === 'none') cb.checked = false;
    else if (mode === 'no_local') cb.checked = cb.value !== 'onlinestream_local';
  });
  onConfigChange();
}

function setVodCatalogPreset(mode) {
  const set = new Set(mode === 'core' ? CORE_VOD_CATALOG_IDS : ALL_VOD_CATALOG_IDS);
  document.querySelectorAll('#vodCatalogsGrid input[type="checkbox"]').forEach(cb => {
    cb.checked = mode === 'all' ? true : (mode === 'none' ? false : set.has(cb.value));
  });
  onConfigChange();
}

function setLiveCatalogPreset(mode) {
  const set = new Set(mode === 'no_local' ? CORE_LIVE_CATALOG_IDS : ALL_LIVE_CATALOG_IDS);
  document.querySelectorAll('#liveCatalogsGrid input[type="checkbox"]').forEach(cb => {
    cb.checked = mode === 'all' ? true : (mode === 'none' ? false : set.has(cb.value));
  });
  onConfigChange();
}

function toggleDropdown(type) {
  const map = {
    'sources': { wrap: 'sourcesDropdownWrap', trigger: 'sourcesDropdownTrigger' },
    'liveSources': { wrap: 'liveSourcesDropdownWrap', trigger: 'liveSourcesDropdownTrigger' },
    'vodCatalogs': { wrap: 'vodCatalogsDropdownWrap', trigger: 'vodCatalogsDropdownTrigger' },
    'liveCatalogs': { wrap: 'liveCatalogsDropdownWrap', trigger: 'liveCatalogsDropdownTrigger' },
    'tvTools': { wrap: 'tvToolsDropdownWrap', trigger: 'tvToolsDropdownTrigger' }
  };
  const item = map[type];
  if (!item) return;
  const wrap = document.getElementById(item.wrap);
  const trigger = document.getElementById(item.trigger);
  if (!wrap) return;
  const isOpen = wrap.classList.toggle('is-open');
  if (trigger) {
    trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }
}

function openDropdown(type) {
  const map = {
    'sources': { wrap: 'sourcesDropdownWrap', trigger: 'sourcesDropdownTrigger' },
    'liveSources': { wrap: 'liveSourcesDropdownWrap', trigger: 'liveSourcesDropdownTrigger' },
    'vodCatalogs': { wrap: 'vodCatalogsDropdownWrap', trigger: 'vodCatalogsDropdownTrigger' },
    'liveCatalogs': { wrap: 'liveCatalogsDropdownWrap', trigger: 'liveCatalogsDropdownTrigger' },
    'tvTools': { wrap: 'tvToolsDropdownWrap', trigger: 'tvToolsDropdownTrigger' }
  };
  const item = map[type];
  if (!item) return;
  const wrap = document.getElementById(item.wrap);
  const trigger = document.getElementById(item.trigger);
  if (!wrap) return;
  wrap.classList.add('is-open');
  if (trigger) {
    trigger.setAttribute('aria-expanded', 'true');
  }
}

function isNoticeStream(s) {
  return Boolean(s && s.externalUrl && !s.url);
}

function getStreamBucket(s) {
  if (isNoticeStream(s)) return 'notice';
  const h = s.height || 0;
  const q = String(s.quality || '').toLowerCase();
  const name = String(s.name || '');
  if (h >= 1080 || q === '1080p' || name.includes('1080')) return '1080p';
  if (h >= 720 || q === '720p' || name.includes('720')) return '720p';
  if (h >= 480 || q === '480p' || name.includes('480')) return '480p';
  return '360p';
}

function setActiveResTab(res) {
  activeResTab = res;
  document.querySelectorAll('#liveResTabs button').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-res') === res);
  });
  renderStreams();
}

function updateTabCounts(streams) {
  const counts = { all: 0, '1080p': 0, '720p': 0, '480p': 0, '360p': 0 };
  streams.forEach(s => {
    const b = getStreamBucket(s);
    if (b === 'notice') return;
    counts.all++;
    counts[b] = (counts[b] || 0) + 1;
  });
  const labels = {
    all: `Összes (${counts.all})`,
    '1080p': `1080p FHD (${counts['1080p']})`,
    '720p': `720p HD (${counts['720p']})`,
    '480p': `480p SD (${counts['480p']})`,
    '360p': `360p (${counts['360p']})`
  };
  document.querySelectorAll('#liveResTabs button').forEach(btn => {
    const r = btn.getAttribute('data-res');
    if (labels[r]) btn.textContent = labels[r];
  });
}

function renderStreams() {
  const out = document.getElementById('testOutput');
  const selectedResSet = new Set(getSelectedResolutions());

  const allowedByCheckbox = lastFetchedStreams.filter(s => isNoticeStream(s) || selectedResSet.has(getStreamBucket(s)));
  updateTabCounts(allowedByCheckbox);

  const filtered = activeResTab === 'all'
    ? allowedByCheckbox
    : allowedByCheckbox.filter(s => isNoticeStream(s) || getStreamBucket(s) === activeResTab);

  if (filtered.length === 0) {
    out.innerHTML = '<div class="results-empty">Nincs találat a kiválasztott felbontás-szűrővel.</div>';
    return;
  }

  let mediaIdx = 0;
  out.innerHTML = filtered.map((s, idx) => {
    const notice = isNoticeStream(s);
    const bucket = getStreamBucket(s);
    const badgeClass = notice ? 'qinfo' : (bucket === '1080p' ? 'q1080' : bucket === '720p' ? 'q720' : bucket === '480p' ? 'q480' : 'q360');
    const num = notice ? '!' : String(++mediaIdx).padStart(2, '0');
    const delayMs = Math.min(idx * 35, 350);
    const badgeLabel = notice ? 'INFÓ' : (s.quality || (s.height ? s.height + 'p' : bucket));
    const btnLabel = notice ? 'QR / Új link →' : 'Megnyitás →';
    return `
      <div class="stream-row${notice ? ' is-notice' : ''}" style="animation-delay: ${delayMs}ms">
        <div class="stream-main">
          <div class="stream-title-line">
            <span class="stream-idx">${num}</span>
            <span>${(s.name || '').replace(/\n/g, ' — ')}</span>
            <span class="q-tag ${badgeClass}">${badgeLabel}</span>
          </div>
          <div class="stream-sub-line">${(s.title || '').replace(/\n/g, ' · ')}</div>
        </div>
        <a class="btn-chip" style="text-decoration:none" href="${s.playerUrl || s.externalUrl || s.url}" target="_blank" rel="noopener">${btnLabel}</a>
      </div>
    `;
  }).join('');
}

let currentSeriesData = null;
let currentSelectedSeason = 1;
let currentSelectedEpisode = 1;
let lastTestedSeriesQuery = '';

function onMediaTypeChange() {
  const type = document.getElementById('mediaType').value;
  const bar = document.getElementById('seriesSelectorBar');
  if (type === 'series') {
    if (bar) bar.style.display = 'flex';
    const query = document.getElementById('searchInput').value.trim();
    if (query && !currentSeriesData) {
      testStreams();
    }
  } else {
    if (bar) bar.style.display = 'none';
  }
}

function populateSeriesSelector(seriesMeta, seasonToSelect = null, episodeToSelect = null) {
  if (!seriesMeta || !seriesMeta.seasons || Object.keys(seriesMeta.seasons).length === 0) {
    return;
  }
  currentSeriesData = seriesMeta;
  const bar = document.getElementById('seriesSelectorBar');
  if (bar) bar.style.display = 'flex';

  const seasonKeys = Object.keys(seriesMeta.seasons).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  const totalSeasons = seasonKeys.length;
  let totalEpisodes = 0;
  seasonKeys.forEach(k => {
    totalEpisodes += (seriesMeta.seasons[k] || []).length;
  });

  const badgeTitle = document.getElementById('seriesTitleLabel');
  if (badgeTitle) {
    badgeTitle.textContent = `${seriesMeta.name || 'Sorozat'} · ${totalSeasons} évad · ${totalEpisodes} epizód`;
  }

  const sSelect = document.getElementById('seasonSelect');
  const activeS = seasonToSelect != null ? String(seasonToSelect) : (sSelect.value || seasonKeys[0] || '1');
  sSelect.innerHTML = seasonKeys.map(sNum => {
    const epCount = (seriesMeta.seasons[sNum] || []).length;
    return `<option value="${sNum}">${sNum}. évad (${epCount} rész)</option>`;
  }).join('');

  if (seasonKeys.includes(String(activeS))) {
    sSelect.value = String(activeS);
  } else {
    sSelect.value = seasonKeys[0];
  }
  currentSelectedSeason = parseInt(sSelect.value, 10) || 1;

  populateEpisodeDropdown(episodeToSelect);
}

function populateEpisodeDropdown(episodeToSelect = null) {
  if (!currentSeriesData || !currentSeriesData.seasons) return;
  const sNum = String(currentSelectedSeason);
  const episodes = currentSeriesData.seasons[sNum] || [];
  const epSelect = document.getElementById('episodeSelect');

  if (episodes.length === 0) {
    epSelect.innerHTML = '<option value="1">1. rész</option>';
    currentSelectedEpisode = 1;
    updateStepButtons();
    return;
  }

  const activeEp = episodeToSelect != null ? parseInt(episodeToSelect, 10) : (parseInt(epSelect.value, 10) || episodes[0].episode || 1);

  epSelect.innerHTML = episodes.map(ep => {
    const epNum = ep.episode;
    const epName = ep.name ? ` — ${ep.name}` : '';
    return `<option value="${epNum}">${epNum}. rész${epName}</option>`;
  }).join('');

  const epExists = episodes.some(e => e.episode === activeEp);
  if (epExists) {
    epSelect.value = String(activeEp);
    currentSelectedEpisode = activeEp;
  } else {
    epSelect.value = String(episodes[0].episode);
    currentSelectedEpisode = episodes[0].episode;
  }

  updateStepButtons();
}

function updateStepButtons() {
  if (!currentSeriesData || !currentSeriesData.seasons) return;
  const sNum = String(currentSelectedSeason);
  const eps = currentSeriesData.seasons[sNum] || [];
  const currentIdx = eps.findIndex(e => e.episode === currentSelectedEpisode);

  const prevBtn = document.getElementById('prevEpBtn');
  const nextBtn = document.getElementById('nextEpBtn');

  const seasonKeys = Object.keys(currentSeriesData.seasons).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  const sIdx = seasonKeys.indexOf(sNum);

  const hasPrev = currentIdx > 0 || sIdx > 0;
  const hasNext = (currentIdx >= 0 && currentIdx < eps.length - 1) || sIdx < seasonKeys.length - 1;

  if (prevBtn) prevBtn.disabled = !hasPrev;
  if (nextBtn) nextBtn.disabled = !hasNext;
}

function onSeasonChanged() {
  const sSelect = document.getElementById('seasonSelect');
  currentSelectedSeason = parseInt(sSelect.value, 10) || 1;
  populateEpisodeDropdown(1);
  testStreams(true);
}

function onEpisodeChanged() {
  const epSelect = document.getElementById('episodeSelect');
  currentSelectedEpisode = parseInt(epSelect.value, 10) || 1;
  updateStepButtons();
  testStreams(true);
}

function stepEpisode(delta) {
  if (!currentSeriesData || !currentSeriesData.seasons) return;
  const seasonKeys = Object.keys(currentSeriesData.seasons).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  const sNum = String(currentSelectedSeason);
  const eps = currentSeriesData.seasons[sNum] || [];
  const epIdx = eps.findIndex(e => e.episode === currentSelectedEpisode);
  const sIdx = seasonKeys.indexOf(sNum);

  let newEp = null;
  let newSeason = null;

  if (delta > 0) {
    if (epIdx >= 0 && epIdx < eps.length - 1) {
      newSeason = currentSelectedSeason;
      newEp = eps[epIdx + 1].episode;
    } else if (sIdx < seasonKeys.length - 1) {
      newSeason = parseInt(seasonKeys[sIdx + 1], 10);
      const nextEps = currentSeriesData.seasons[String(newSeason)] || [];
      newEp = nextEps[0]?.episode || 1;
    }
  } else if (delta < 0) {
    if (epIdx > 0) {
      newSeason = currentSelectedSeason;
      newEp = eps[epIdx - 1].episode;
    } else if (sIdx > 0) {
      newSeason = parseInt(seasonKeys[sIdx - 1], 10);
      const prevEps = currentSeriesData.seasons[String(newSeason)] || [];
      newEp = prevEps[prevEps.length - 1]?.episode || 1;
    }
  }

  if (newSeason != null && newEp != null) {
    currentSelectedSeason = newSeason;
    currentSelectedEpisode = newEp;
    const sSelect = document.getElementById('seasonSelect');
    if (sSelect) sSelect.value = String(newSeason);
    populateEpisodeDropdown(newEp);
    testStreams(true);
  }
}

function runPreset(type, query) {
  document.getElementById('mediaType').value = type;
  document.getElementById('searchInput').value = query;
  onMediaTypeChange();
  testStreams();
}

async function testStreams(isEpisodeChange = false) {
  const type = document.getElementById('mediaType').value;
  const query = document.getElementById('searchInput').value.trim();
  const out = document.getElementById('testOutput');
  const banner = document.getElementById('matchedBanner');
  const sources = getSelectedSources().join(',');

  if (type === 'movie') {
    const bar = document.getElementById('seriesSelectorBar');
    if (bar) bar.style.display = 'none';
  }

  if (!isEpisodeChange && query !== lastTestedSeriesQuery) {
    lastTestedSeriesQuery = query;
    currentSeriesData = null;
    currentSelectedSeason = 1;
    currentSelectedEpisode = 1;
  }

  banner.style.display = 'none';
  out.innerHTML = '<div class="results-empty">Keresés folyamatban...</div>';

  try {
    let url = `${origin}/api/test?type=${encodeURIComponent(type)}&id=${encodeURIComponent(query)}&sources=${encodeURIComponent(sources)}`;
    if (type === 'series' || currentSeriesData) {
      url += `&season=${encodeURIComponent(currentSelectedSeason)}&episode=${encodeURIComponent(currentSelectedEpisode)}`;
    }
    const pageParams = new URLSearchParams(window.location.search);
    if (pageParams.get('previewMigration')) {
      url += '&previewMigration=1';
    }

    const res = await fetch(url);
    const data = await res.json();
    lastFetchedStreams = data.streams || [];

    if (data.seriesEpisodes && data.seriesEpisodes.seasons) {
      populateSeriesSelector(data.seriesEpisodes, data.seriesEpisodes.currentSeason || currentSelectedSeason, data.seriesEpisodes.currentEpisode || currentSelectedEpisode);
    }

    if (data.metaInfo && (data.metaInfo.hungarianTitle || data.metaInfo.englishTitle)) {
      const epLabel = (type === 'series' || data.seriesEpisodes) ? ` · ${currentSelectedSeason}. évad ${currentSelectedEpisode}. rész` : '';
      banner.style.display = 'block';
      banner.innerHTML = `[OK] Feloldott cím: <strong>${data.metaInfo.hungarianTitle || data.metaInfo.englishTitle}</strong>${epLabel} ${data.metaInfo.englishTitle && data.metaInfo.englishTitle !== data.metaInfo.hungarianTitle ? `(${data.metaInfo.englishTitle})` : ''} ${data.metaInfo.year ? `[${data.metaInfo.year}]` : ''} · ${lastFetchedStreams.length} találat`;
    } else if (data.matchedItem) {
      const epLabel = (type === 'series' || data.seriesEpisodes) ? ` · ${currentSelectedSeason}. évad ${currentSelectedEpisode}. rész` : '';
      banner.style.display = 'block';
      banner.innerHTML = `[OK] Katalógus találat: <strong>${data.matchedItem.name}</strong>${epLabel} ${data.matchedItem.year ? `[${data.matchedItem.year}]` : ''} · ${lastFetchedStreams.length} találat`;
    }

    if (lastFetchedStreams.length === 0) {
      updateTabCounts([]);
      out.innerHTML = '<div class="results-empty">Nem található közvetlen magyar stream ehhez a címhez és epizódhoz.</div>';
      return;
    }
    renderStreams();
  } catch (e) {
    out.innerHTML = '<div class="results-empty">Hiba: ' + e.message + '</div>';
  }
}

function hydrateConfigFromUrl() {
  try {
    let cfg = null;
    const cleanPathname = privatePrefix && window.location.pathname.startsWith(privatePrefix)
      ? (window.location.pathname.slice(privatePrefix.length) || '/')
      : window.location.pathname;
    const pathMatch = cleanPathname.match(/^\/([^/]+)\/configure\/?$/);
    if (pathMatch && pathMatch[1]) {
      const rawB64 = decodeURIComponent(pathMatch[1]).replace(/-/g, '+').replace(/_/g, '/');
      const padded = rawB64 + '='.repeat((4 - (rawB64.length % 4)) % 4);
      const decoded = atob(padded);
      if (decoded.startsWith('{') && decoded.endsWith('}')) {
        cfg = JSON.parse(decoded);
      }
    }
    const params = new URLSearchParams(window.location.search);
    if (params.has('subtitles') || params.has('subs') || params.has('noSubs')) {
      cfg = cfg || {};
      if (params.has('subtitles')) cfg.subtitles = !['0', 'false', 'off', 'no'].includes(String(params.get('subtitles')).toLowerCase());
      else if (params.has('subs')) cfg.subtitles = !['0', 'false', 'off', 'no'].includes(String(params.get('subs')).toLowerCase());
      else cfg.subtitles = ['0', 'false', 'off', 'no'].includes(String(params.get('noSubs')).toLowerCase());
    }
    if (!cfg) return;

    if (Array.isArray(cfg.sources) && cfg.sources.length > 0) {
      const set = new Set(cfg.sources.map(s => String(s).toLowerCase()));
      document.querySelectorAll('#sourcesGrid input[type="checkbox"], #liveSourcesGrid input[type="checkbox"]').forEach(cb => {
        cb.checked = set.has(cb.value);
      });
    }
    const quals = cfg.qualities || cfg.resolutions;
    if (Array.isArray(quals) && quals.length > 0) {
      const set = new Set(quals.map(q => String(q).toLowerCase()));
      document.querySelectorAll('#resolutionsGrid input[type="checkbox"]').forEach(cb => {
        cb.checked = set.has(cb.value);
      });
    }
    if (Array.isArray(cfg.catalogs)) {
      const set = new Set(cfg.catalogs);
      document.querySelectorAll('#vodCatalogsGrid input[type="checkbox"], #liveCatalogsGrid input[type="checkbox"]').forEach(cb => {
        cb.checked = set.has(cb.value);
      });
    }
    if (typeof cfg.builtinLive === 'boolean') {
      const builtinCb = document.getElementById('builtinLiveToggle');
      if (builtinCb) builtinCb.checked = cfg.builtinLive;
    }
    if (Array.isArray(cfg.m3u)) {
      const wrap = document.getElementById('m3uLists');
      if (wrap) wrap.innerHTML = '';
      cfg.m3u.forEach(item => {
        const url = typeof item === 'string' ? item : (item && item.url) || '';
        const enabled = !(item && typeof item === 'object' && item.enabled === false);
        const name = (item && typeof item === 'object' && item.name) || '';
        const home = Boolean(item && typeof item === 'object' && item.home === true);
        if (url) addM3uRow(url, enabled, false, name, home);
      });
    }
    ['vod', 'live'].forEach(group => {
      const val = cfg[group + 'Catalogs'];
      const groupCb = document.getElementById(group + 'CatalogsToggle');
      if (groupCb && typeof val === 'boolean') groupCb.checked = val;
    });
    if (typeof cfg.subtitles === 'boolean') {
      const subCb = document.getElementById('subtitlesToggle');
      if (subCb) subCb.checked = cfg.subtitles;
    } else if (typeof cfg.subs === 'boolean') {
      const subCb = document.getElementById('subtitlesToggle');
      if (subCb) subCb.checked = cfg.subs;
    }
  } catch (_) {}
}

// Navlink auto-open helper
document.querySelectorAll('a[href="#ch02"]').forEach(a => {
  a.addEventListener('click', () => {
    openDropdown('sources');
    openDropdown('liveSources');
  });
});
document.querySelectorAll('a[href="#ch03"]').forEach(a => {
  a.addEventListener('click', () => {
    openDropdown('vodCatalogs');
    openDropdown('liveCatalogs');
  });
});
document.querySelectorAll('a[href="#tvToolsSec"]').forEach(a => {
  a.addEventListener('click', () => {
    openDropdown('tvTools');
  });
});

async function initMigrationBanner() {
  if (window.location.hostname.toLowerCase().includes('.onrender.com')) {
    migrationNoticeActive = false;
    updateMigrationBannerUi();
    return;
  }
  const pageParams = new URLSearchParams(window.location.search);
  const previewFlag = pageParams.get('previewMigration') ? '?previewMigration=1' : '';
  try {
    const res = await fetch(`${origin}/api/runtime-info${previewFlag}`);
    if (res.ok) {
      const info = await res.json();
      migrationNoticeActive = Boolean(info && info.showMigrationBanner);
      if (info && info.migrationTargetUrl) {
        migrationTargetOrigin = String(info.migrationTargetUrl).replace(/\/+$/, '');
      }
      updateMigrationBannerUi();
    }
  } catch (_) {}
}

hydrateConfigFromUrl();
updateManifestUrl();
initMigrationBanner();
