'use strict';
/** Real backup/restore drill: logical dump -> empty DB -> restore -> byte-level comparison. */
const { Client } = require('pg');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { poolFromEnv } = require('../server/db/connection');
const SRC = 'postgres://postgres:postgres@127.0.0.1:55432/vortex_test';
const DST = 'postgres://postgres:postgres@127.0.0.1:55432/vortex_restore_test';
const ADMIN = 'postgres://postgres:postgres@127.0.0.1:55432/postgres';
const DUMP = path.join(__dirname, '..', 'docs', 'backup-drill-dump.json');
const results = [];
function rec(n, ok, a) { results.push({ n, ok }); console.log((ok ? '[PASS] ' : '[FAIL] ') + n + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 300) : '')); }
function norm(v) { return typeof v === 'bigint' ? v.toString() : v instanceof Date ? v.toISOString() : v; }
function rowsToJson(rows) { return JSON.stringify(rows, (k, v) => norm(v)); }
function fingerprint(dump) {
  const h = crypto.createHash('sha256');
  for (const name of Object.keys(dump.tables).sort()) {
    h.update(name); h.update(rowsToJson(dump.tables[name]));
  }
  return h.digest('hex');
}
async function admin(sql, params) {
  const c = new Client({ connectionString: ADMIN }); await c.connect();
  try { return await c.query(sql, params); } finally { await c.end(); }
}
async function dumpDb(url) {
  process.env.DATABASE_URL = url;
  const pool = poolFromEnv(url); const c = await pool.connect();
  try {
    const t0 = Date.now();
    const tables = (await c.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name")).rows.map(r => r.table_name);
    const out = { createdAt: new Date().toISOString(), tables: {} };
    for (const t of tables) {
      const q = 'SELECT * FROM "' + t.replace(/"/g, '""') + '"';
      out.tables[t] = (await c.query(q)).rows;
    }
    out.fingerprint = fingerprint(out); out.dumpMs = Date.now() - t0;
    return out;
  } finally { c.release(); await pool.end(); }
}
async function restore(dump, url) {
  process.env.DATABASE_URL = url;
  const pool = poolFromEnv(url); const c = await pool.connect();
  try {
    const t0 = Date.now();
    await c.query('SET session_replication_role = replica');
    await c.query('BEGIN');
    // The target already has migration bookkeeping rows from the schema build;
    // the dump carries its own copy, so clear it before replaying.
    await c.query('DELETE FROM schema_migrations');
    let inserted = 0;
    for (const [t, rows] of Object.entries(dump.tables)) {
      if (!rows.length) continue;
      const cols = Object.keys(rows[0]).map(x => '"' + x.replace(/"/g, '""') + '"');
      for (const row of rows) {
        const vals = cols.map((_, i) => '$' + (i + 1));
        await c.query('INSERT INTO "' + t.replace(/"/g, '""') + '" (' + cols.join(',') + ') VALUES (' + vals.join(',') + ')', Object.values(row).map(norm));
        inserted++;
      }
    }
    await c.query('COMMIT');
    await c.query('SET session_replication_role = origin');
    return { inserted, ms: Date.now() - t0 };
  } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; }
  finally { c.release(); await pool.end(); }
}
(async () => {
  try {
    await admin('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1', [path.basename(DST)]);
    await admin('DROP DATABASE IF EXISTS ' + path.basename(DST));
    await admin("CREATE DATABASE " + path.basename(DST) + " ENCODING 'UTF8' TEMPLATE template0 LC_COLLATE 'C' LC_CTYPE 'C'");
    rec('empty-db-created', true, { db: DST });
    const dump = await dumpDb(SRC);
    fs.writeFileSync(DUMP, JSON.stringify(dump, null, 1), 'utf8');
    rec('logical-dump', Object.keys(dump.tables).length > 0 && !!dump.fingerprint, { tables: Object.keys(dump.tables).length, rows: Object.values(dump.tables).reduce((s, r) => s + r.length, 0), dumpMs: dump.dumpMs, fingerprint: dump.fingerprint.slice(0, 16) });
    // Build schema in the empty DB with the real runner, then restore data.
    const { execFileSync } = require('child_process');
    execFileSync(process.execPath, [path.join(__dirname, '..', 'server', 'db', 'migrate.js'), 'up'], { cwd: path.join(__dirname, '..'), env: { ...process.env, DATABASE_URL: DST }, encoding: 'utf8' });
    rec('schema-migrated-on-target', true, {});
    const r = await restore(dump, DST);
    rec('data-restored', r.inserted > 0, r);
    const after = await dumpDb(DST);
    rec('fingerprint-match', after.fingerprint === dump.fingerprint, { source: dump.fingerprint.slice(0, 16), restored: after.fingerprint.slice(0, 16) });
    const counts = {};
    for (const t of Object.keys(dump.tables).sort()) counts[t] = [dump.tables[t].length, after.tables[t] ? after.tables[t].length : -1];
    rec('per-table-counts', Object.values(counts).every(([a, b]) => a === b), counts);
  } catch (e) { rec('scenario', false, String(e && e.message).slice(0, 300)); }
  const pass = results.filter(x => x.ok).length;
  console.log('\nSUMMARY', pass, '/', results.length);
  fs.writeFileSync(path.join(__dirname, '..', 'docs', 'backup-restore-results.json'), JSON.stringify({ pass, total: results.length, results }, null, 2), 'utf8');
  if (pass !== results.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
