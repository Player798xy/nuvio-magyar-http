/**
 * JSDoc types of the Stremio addon protocol objects this addon produces.
 * Used by files with `// @ts-check` (npm run typecheck); this file has no runtime code.
 * Protocol: https://github.com/Stremio/stremio-addon-sdk/tree/master/docs/api/responses
 */

/**
 * @typedef {'movie'|'series'|'tv'|'channel'} ContentType
 */

/**
 * @typedef {Object} CatalogExtra
 * @property {string} name - "search", "skip" or "genre"
 * @property {boolean} [isRequired] - a required extra keeps the catalog off the home screen
 * @property {string[]} [options]
 */

/**
 * @typedef {Object} ManifestCatalog
 * @property {ContentType|string} type
 * @property {string} id
 * @property {string} name
 * @property {CatalogExtra[]} [extra]
 * @property {string[]} [genres]
 * @property {string[]} [extraRequired]
 * @property {string[]} [extraSupported]
 * @property {boolean} [showInHome]
 */

/**
 * @typedef {Object} MetaPreview
 * @property {string} id
 * @property {ContentType|string} type
 * @property {string} name
 * @property {string} [poster]
 * @property {string} [background]
 * @property {string} [logo]
 * @property {string} [description]
 * @property {string} [releaseInfo]
 * @property {string} [year]
 * @property {string[]} [genres]
 * @property {'poster'|'square'|'landscape'} [posterShape]
 * @property {{defaultVideoId?: string, isLive?: boolean}} [behaviorHints]
 */

/**
 * @typedef {Object} StreamBehaviorHints
 * @property {boolean} [notWebReady]
 * @property {string} [bingeGroup]
 * @property {{request?: Object<string, string>}} [proxyHeaders]
 */

/**
 * @typedef {Object} Stream
 * @property {string} [name]
 * @property {string} [title]
 * @property {string} [url]
 * @property {string} [externalUrl]
 * @property {StreamBehaviorHints} [behaviorHints]
 */

module.exports = {};
