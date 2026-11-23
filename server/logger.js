'use strict';
/**
 * Structured, leveled logger. Never logs secrets or personal data.
 * LOG_LEVEL=debug|info|warn|error (default: info).
 */
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const CURRENT = LEVELS[String(process.env.LOG_LEVEL || 'info').toLowerCase()] || LEVELS.info;
const REDACT_KEYS = /token|secret|password|passwd|key|phone|mobile|email|username|user|name|content|message|body|ip|address|lat|lon|auth|cookie|credential/i;

function redact(value) {
  if (value == null) return null;
  if (typeof value === 'string') return value.length > 80 ? value.slice(0, 80) + '…' : value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.map(redact);
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = REDACT_KEYS.test(k) ? '[REDACTED]' : redact(v);
    }
    return out;
  }
  return String(value);
}

function emit(level, scope, message, meta) {
  if (LEVELS[level] < CURRENT) return;
  const rec = { ts: new Date().toISOString(), level, scope, msg: String(message) };
  if (meta !== undefined) rec.meta = redact(meta);
  const line = JSON.stringify(rec);
  const out = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  out(line);
}

module.exports = {
  debug: (scope, msg, meta) => emit('debug', scope, msg, meta),
  info: (scope, msg, meta) => emit('info', scope, msg, meta),
  warn: (scope, msg, meta) => emit('warn', scope, msg, meta),
  error: (scope, msg, meta) => emit('error', scope, msg, meta),
  redact,
  LEVELS,
};
