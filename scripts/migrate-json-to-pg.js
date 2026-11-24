'use strict';
/**
 * Migrate data/db.json -> Postgres. DRY RUN by default.
 * Usage: node scripts/migrate-json-to-pg.js [--apply] [--db-file <path>]
 * Never deletes/overwrites the source file. Idempotent: existing PKs are skipped.
 */
const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const fi = args.indexOf('--db-file');
const DB_FILE = (fi >= 0 && args[fi + 1]) ? path.resolve(args[fi + 1]) : (process.env.DB_FILE || path.join(root, 'data', 'db.json'));
if (!fs.existsSync(DB_FILE)) { console.error('Source not found: ' + DB_FILE); process.exit(1); }
const src = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
const counts = {
  users: (src.users || []).length,
  messages: Object.values(src.messages || {}).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0),
  rooms: Object.keys(src.messages || {}).length,
  sessions: Object.keys(src.sessions || {}).length,
};
console.log('[migrate] source:', DB_FILE);
console.log('[migrate] counts:', JSON.stringify(counts));
if (!apply) {
  console.log('[migrate] DRY RUN — no destination writes. Re-run with --apply after DATABASE_URL is configured.');
  console.log('[migrate] source file is never deleted or modified.');
  process.exit(0);
}
const url = String(process.env.DATABASE_URL || '').trim();
if (!url) { console.error('[migrate] DATABASE_URL is required for --apply'); process.exit(1); }
const { poolFromEnv } = require('../server/db/connection');
const pool = poolFromEnv(url);
(async () => {
  const started = Date.now();
  const report = { inserted: { conversations: 0, users: 0, messages: 0 }, skipped: { conversations: 0, users: 0, messages: 0 }, errors: [] };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Conversations must exist first: messages.conversation_id is a FK.
    for (const roomId of Object.keys(src.messages || {})) {
      const type = /^group:/.test(roomId) ? 'group' : /^channel:/.test(roomId) ? 'channel' : 'dm';
      const r = await client.query('INSERT INTO conversations (id, type) VALUES ($1,$2) ON CONFLICT (id) DO NOTHING', [roomId, type]);
      r.rowCount ? report.inserted.conversations++ : report.skipped.conversations++;
    }
    for (const u of (src.users || [])) {
      const r = await client.query('INSERT INTO users (username, display_name, created_at, owned_skins) VALUES ($1,$2,$3,$4) ON CONFLICT (username) DO NOTHING', [u.username, u.displayName || u.username, u.createdAt || Date.now(), JSON.stringify(Array.isArray(u.ownedSkins) ? u.ownedSkins : [])]);
      r.rowCount ? report.inserted.users++ : report.skipped.users++;
    }
    for (const [roomId, msgs] of Object.entries(src.messages || {})) {
      for (const m of (Array.isArray(msgs) ? msgs : [])) {
        const r = await client.query('INSERT INTO messages (id, conversation_id, sender_id, "from", content, time) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING', [m.id, roomId, m.from || '', m.from || 'unknown', String(m.content || ''), m.time || Date.now()]);
        r.rowCount ? report.inserted.messages++ : report.skipped.messages++;
      }
    }
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); report.errors.push(String(e.message)); }
  finally { client.release(); await pool.end(); }
  report.ms = Date.now() - started;
  console.log('[migrate] report:', JSON.stringify(report));
  console.log('[migrate] source untouched:', fs.existsSync(DB_FILE));
  if (report.errors.length) process.exit(1);
})();
