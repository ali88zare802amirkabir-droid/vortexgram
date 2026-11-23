'use strict';
/** Fail if tracked files contain data/session dumps or credential-shaped secrets. */
const fs = require('fs'); const cp = require('child_process');
const root = require('path').resolve(__dirname, '..');
const files = cp.execSync('git ls-files', { cwd: root, encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
const problems = [];
const badPath = [
  /(^|\/)\.env$/i,
  /(^|\/)data\/db\.json$/i,
  /(^|\/)data\/db\.sessions\.json$/i,
  /\.sessions\.json$/i,
  /(^|\/)uploads\//i,
  /assets\/public\/uploads\//i,
  /\.(key|pem|p12)$/i,
  /(^|\/)db\.json\.bak/i,
];
for (const f of files) if (badPath.some(re => re.test(f))) problems.push('tracked sensitive path: ' + f);
const secretRe = [
  /eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}/, // JWT
  /\b(sk-[A-Za-z0-9]{24,}|ghp_[A-Za-z0-9]{30,}|AKIA[A-Z0-9]{16})\b/,
  /(LIVEKIT_API_SECRET|R2_SECRET_ACCESS_KEY|GROQ_API_KEYS_STR|KAVENEGAR_KEY)\s*=\s*['"][A-Za-z0-9_\-]{16,}['"]/i,
];
for (const f of files) {
  if (f === '.env.example' || f.startsWith('.agents/')) continue; // placeholders / vendored skill docs
  if (!/\.(js|ts|json|html|css|md|yaml|yml|txt|example|sh|ps1)$/i.test(f)) continue;
  let t; try { t = fs.readFileSync(require('path').join(root, f), 'utf8'); } catch (e) { continue; }
  const lines = t.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) for (const re of secretRe) if (re.test(lines[i])) problems.push(`secret-like in ${f}:${i + 1} (${re.source.slice(0, 24)}…)`);
}
if (problems.length) {
  console.error('REPO SECRET CHECK FAILED:\n' + problems.slice(0, 40).join('\n'));
  process.exit(1);
}
console.log('REPO SECRET CHECK OK — tracked files:', files.length);
