// @ts-check
/**
 * Minimal levelled logger (no dependencies).
 *
 * LOG_LEVEL=error|warn|info|debug (default: info). Messages below the level are dropped, so
 * e.g. LOG_LEVEL=warn keeps the Docker logs to problems only.
 */
const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };

function currentLevel() {
  const name = String(process.env.LOG_LEVEL || 'info').trim().toLowerCase();
  return LEVELS[name] !== undefined ? LEVELS[name] : LEVELS.info;
}

function emit(level, args) {
  if (LEVELS[level] > currentLevel()) return;
  const sink = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  sink(...args);
}

module.exports = {
  error: (...args) => emit('error', args),
  warn: (...args) => emit('warn', args),
  info: (...args) => emit('info', args),
  debug: (...args) => emit('debug', args),
  LEVELS
};
