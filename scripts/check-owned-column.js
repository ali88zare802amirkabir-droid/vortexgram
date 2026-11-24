'use strict';
const { poolFromEnv } = require('../server/db/connection');
(async () => {
  process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres:postgres@127.0.0.1:55432/vortex_test';
  const p = poolFromEnv(); const c = await p.connect();
  const r = await c.query("SELECT column_name, data_type, column_default FROM information_schema.columns WHERE table_name='users' AND column_name='owned_skins'");
  console.log('column', JSON.stringify(r.rows));
  const m = await c.query("SELECT version FROM schema_migrations ORDER BY version");
  console.log('migrations', m.rows.map(x => x.version).join(','));
  await c.release(); await p.end();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
