'use strict';
const fs = require('fs'); const os = require('os'); const path = require('path'); const cp = require('child_process');
const root = path.resolve(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vx-mig-'));
const synthetic = path.join(tmp, 'db.json');
fs.writeFileSync(synthetic, JSON.stringify({ users: [{ username: 'u1', displayName: 'One' }, { username: 'u2', displayName: 'Two' }], messages: { 'dm:u1|u2': [{ id: 'm1', from: 'u1', content: 'hi', time: 1 }, { id: 'm2', from: 'u2', content: 'yo', time: 2 }] }, sessions: { tok: { username: 'u1', exp: 9999999999999 } } }));
const before = fs.readFileSync(synthetic, 'utf8');
function run(args, env) { return cp.spawnSync(process.execPath, [path.join(root, 'scripts/migrate-json-to-pg.js'), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, DATABASE_URL: '', ...env } }); }
const dry = run(['--db-file', synthetic]);
console.log('DRY', dry.stdout.split('\n').slice(0, 3).join(' | '));
const applyNoPg = run(['--apply', '--db-file', synthetic]);
console.log('APPLY-NO-PG', applyNoPg.status, applyNoPg.stderr.trim().split('\n').pop());
const ok = dry.status === 0 && /DRY RUN/.test(dry.stdout) && /"users":2/.test(dry.stdout) && /"messages":2/.test(dry.stdout) && applyNoPg.status === 1 && /DATABASE_URL is required/.test(applyNoPg.stderr) && fs.readFileSync(synthetic, 'utf8') === before;
console.log(ok ? 'PASS migration-synthetic' : 'FAIL migration-synthetic');
process.exitCode = ok ? 0 : 1;
