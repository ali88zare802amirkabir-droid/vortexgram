'use strict';
/** Auto-verify that every inline <script> has its exact SHA-256 in the CSP header. */
const fs = require('fs'); const path = require('path'); const http = require('http');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const results = [];
function rec(n, p, a) { results.push({ name: n, pass: !!p, actual: a }); console.log(`[${p ? 'PASS' : 'FAIL'}] ${n}` + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 500) : '')); }
function req(method, p) { return new Promise((res, rej) => { const u = new URL(BASE + p); const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: { Origin: BASE } }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => res({ status: x.statusCode, headers: x.headers, body: b })); }); r.on('error', rej); r.end(); }); }
(async () => {
  const files = fs.readdirSync('public').filter(f => f.endsWith('.html'));
  for (const f of files) {
    // get the CSP actually served by the server (not a guessed header)
    const served = await req('GET', '/' + f);
    const csp = served.headers['content-security-policy'] || '';
    const allowed = new Set((csp.match(/'sha256-[^']+'/g) || []).map(x => x.replace(/'/g, '')));
    // HTML parser normalizes CRLF to LF before hashing
    const html = fs.readFileSync(path.join('public', f), 'utf8').replace(/\r\n/g, '\n');
    const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
    const inline = []; let m;
    while ((m = re.exec(html))) if (m[1].trim()) inline.push('sha256-' + require('crypto').createHash('sha256').update(m[1]).digest('base64'));
    const missing = inline.filter(h => !allowed.has(h));
    rec('csp-hashes-' + f.replace(/\W/g, ''), served.status === 200 && missing.length === 0, { inline: inline.length, allowed: allowed.size, missing });
  }
  console.log('SUMMARY', results.filter(r => r.pass).length, '/', results.length);
  fs.writeFileSync('docs/csp-hash-results.json', JSON.stringify(results, null, 2), 'utf8');
  if (results.some(r => !r.pass)) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
