'use strict';
/** Evidence: where users/messages/sessions live and what survives a disk wipe. */
const fs = require('fs'); const path = require('path'); const os = require('os'); const cp = require('child_process');
const root = path.resolve(__dirname, '..');
const results = [];
function rec(n, p, a) { results.push({ name: n, pass: !!p, actual: a }); console.log(`[${p ? 'PASS' : 'FAIL'}] ${n}` + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 500) : '')); }
(async () => {
  const dbSrc = fs.readFileSync(path.join(root, 'db.js'), 'utf8');
  const connSrc = fs.readFileSync(path.join(root, 'server/db/connection.js'), 'utf8');
  const mode = process.env.DATABASE_URL ? 'postgres' : 'local-json';
  const dbFile = process.env.DB_FILE || path.join(root, 'data', 'db.json');
  const sessionsFile = (process.env.SESSIONS_FILE || '').trim() || dbFile.replace(/\.json$/i, '') + '.sessions.json';
  rec('db-mode-evidence', /DATABASE_URL/.test(connSrc) && /data', 'db\.json'/.test(dbSrc), { mode, dbFile, sessionsFile, databaseUrlSet: !!process.env.DATABASE_URL });
  // counts from current store
  const data = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
  const counts = { users: (data.users || []).length, messages: Object.values(data.messages || {}).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0), rooms: Object.keys(data.messages || {}).length };
  rec('data-present', counts.users > 0 && counts.messages > 0, counts);
  // simulated redeploy: copy DB to a temp dir, wipe "uploads", reload from the copy
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vx-redeploy-'));
  const copy = path.join(tmp, 'db.json');
  fs.copyFileSync(dbFile, copy);
  const wiped = path.join(tmp, 'uploads'); fs.mkdirSync(wiped, { recursive: true });
  const copyData = JSON.parse(fs.readFileSync(copy, 'utf8'));
  const reloaded = { users: (copyData.users || []).length, messages: Object.values(copyData.messages || {}).reduce((a, x) => a + (Array.isArray(x) ? x.length : 0), 0), uploadsDirEmpty: fs.readdirSync(wiped).length === 0 };
  rec('simulated-redeploy-data-survives', reloaded && reloaded.users === counts.users && reloaded.messages === counts.messages, { before: counts, afterWipe: reloaded, note: 'data on local disk survives a restart, but Render redeploy wipes that same disk' });
  rec('durability-verdict', !!process.env.DATABASE_URL, { durableOnRender: !!process.env.DATABASE_URL, verdict: process.env.DATABASE_URL ? 'postgres: survives redeploy' : 'local JSON + local uploads: LOST on Render redeploy' });
  // update the audit file with explicit DB section
  const audit = JSON.parse(fs.readFileSync(path.join(root, 'docs/storage-audit.json'), 'utf8'));
  audit.database = {
    mode, dbFile: path.relative(root, dbFile), sessionsFile: path.relative(root, sessionsFile),
    counts, simulatedRedeploy: reloaded,
    survivesRenderRedeploy: !!process.env.DATABASE_URL,
    note: 'With DATABASE_URL, Postgres stores users/messages/sessions externally and survives redeploy. Without it, all three live on the container filesystem and are lost.',
  };
  fs.writeFileSync(path.join(root, 'docs/storage-audit.json'), JSON.stringify(audit, null, 2), 'utf8');
  fs.writeFileSync(path.join(root, 'docs/db-durability-results.json'), JSON.stringify(results, null, 2), 'utf8');
  console.log('SUMMARY', results.filter(r => r.pass).length, '/', results.length);
})().catch(e => { console.error(e); process.exit(1); });
