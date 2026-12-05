/**
 * Entry point: creates the Express app and mounts the middleware and route modules in order.
 * Route modules live in src/server/ (the order below is the request matching order).
 */
const express = require('express');
const log = require('./src/utils/logger');
const { getLiveCheckItems } = require('./src/livetv');
const { startSweep: startLiveLinkSweep } = require('./src/livecheck');
const { warnIfTmdbKeyMissing } = require('./src/config');

const app = express();
const PORT = process.env.PORT || 7000;

// Prevent unexpected upstream disconnects or pipe errors from crashing the server
process.on('uncaughtException', (err) => {
  log.warn('[Server Warning] Uncaught exception:', err.message);
});
process.on('unhandledRejection', (reason) => {
  log.warn('[Server Warning] Unhandled rejection:', reason);
});

app.use(require('./src/server/middleware'));
app.use(require('./src/server/routes/addon'));
app.use(require('./src/server/routes/live'));
app.use(require('./src/server/routes/api'));
app.use(require('./src/server/routes/pages'));

if (require.main === module) {
  const server = app.listen(PORT, () => {
    log.info(`\n======================================================`);
    log.info(`🚀 Nuvio & Stremio Hungarian Addon is running!`);
    log.info(`📡 Local Port: http://localhost:${PORT}`);
    log.info(`📋 Manifest URL: http://localhost:${PORT}/manifest.json`);
    log.info(`⚙️ Configurator: http://localhost:${PORT}/configure`);
    log.info(`======================================================\n`);
    // Periodic live link health sweep (built-in channels + playlists in use)
    startLiveLinkSweep(getLiveCheckItems);
    warnIfTmdbKeyMissing();
  });

  const shutdown = (signal) => {
    log.info(`\n[Server] ${signal} received, closing HTTP server...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

module.exports = app;
