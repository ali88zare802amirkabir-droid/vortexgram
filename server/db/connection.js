// VORTEXGRAM — single connection factory shared by db.js, migrate.js, migrate-pg.js and tests.
// Usage: const { poolFromEnv } = require('./db/connection');

const { Pool } = require('pg');

// node-pg treats `sslmode=require` as verify-full (cert validation the app does
// not want) and chokes on Neon's `channel_binding=require`. Normalize those out
// and drive TLS via the `ssl` option below instead.
function normalizeUrl(url) {
  const [base, query] = String(url || '').split('?');
  if (!query) return url;
  const keep = query.split('&').filter((p) => !/^(sslmode|channel_binding)=/i.test(p));
  return keep.length ? base + '?' + keep.join('&') : base;
}

function poolFromEnv(url) {
  const connectionString = url || process.env.DATABASE_URL;
  if (!connectionString) return null;
  const hadPlain = /(?:^|[?&])sslmode=disable/i.test(String(connectionString));
  // Local Postgres (docker-compose / embedded binaries) does not speak TLS.
  // Only opt remote hosts into SSL; otherwise migrations fail with
  // "The server does not support SSL connections" on localhost.
  let host = '';
  try { host = new URL(connectionString).hostname; } catch {}
  const isLocal = /^(localhost|127\.0\.0\.1|::1|\[::1\])$/i.test(host);
  const cfg = {
    connectionString: normalizeUrl(connectionString),
    max: 4,
    connectionTimeoutMillis: 15000,
    idleTimeoutMillis: 30000,
    // Windows Postgres defaults the client encoding to WIN1252, which rejects
    // Persian text in migrations and user data. Force UTF-8 on every connection.
    options: '-c client_encoding=UTF8',
  };
  if (!hadPlain && !isLocal) cfg.ssl = { rejectUnauthorized: false };
  const p = new Pool(cfg);
  p.on('error', (e) => console.error('DB pool error:', e.message));
  return p;
}

module.exports = { poolFromEnv };