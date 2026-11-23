'use strict';
/** Logger: level filtering + redaction of secrets/PII. */
const cp = require('child_process'); const path = require('path');
const root = path.resolve(__dirname, '..');
const logger = require(path.join(root, 'server/logger.js'));
const r = logger.redact({ token: 'eyJABC', password: 'hunter2', phone: '0912', username: 'ali', scope: 'sms', count: 3, nested: { secret: 'x', ok: 1 } });
const safe = r.token === '[REDACTED]' && r.password === '[REDACTED]' && r.phone === '[REDACTED]' && r.username === '[REDACTED]' && r.nested.secret === '[REDACTED]' && r.count === 3 && r.scope === 'sms';
console.log('redaction', JSON.stringify(r));
// level gate: debug suppressed at info (default)
const code = `const L=require(${JSON.stringify(path.join(root, 'server/logger.js'))}); L.debug('t','hidden'); L.info('t','shown');`;
const out = cp.execFileSync(process.execPath, ['-e', code], { cwd: root, encoding: 'utf8', env: { ...process.env, LOG_LEVEL: 'info' } });
const levelOk = !/hidden/.test(out) && /shown/.test(out);
console.log('level gate', JSON.stringify({ out: out.trim().split('\n') }));
const ok = safe && levelOk;
console.log(ok ? 'PASS logger' : 'FAIL logger');
process.exitCode = ok ? 0 : 1;
