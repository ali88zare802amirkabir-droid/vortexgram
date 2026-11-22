'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const serverSrc = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const cspMatch = serverSrc.match(/res\.setHeader\('Content-Security-Policy',\s*"([\s\S]*?)"\s*\);/);
assert.ok(cspMatch, 'CSP header not found in server.js');
const csp = cspMatch[1]
  .replace(/\"\s*\+\s*connectSrc\s*\+\s*\"/g, '')
  .replace(/\s*\+\s*connectSrc\s*\+\s*/g, '');
const allowed = new Set((csp.match(/'sha256-[^']+'/g) || []).map(x => x.replace(/'/g, '')));

const htmlFiles = fs.readdirSync(path.join(root, 'public')).filter(f => f.endsWith('.html'));
for (const f of htmlFiles) {
  test('CSP hash covers inline scripts of ' + f, () => {
    const html = fs.readFileSync(path.join(root, 'public', f), 'utf8').replace(/\r\n/g, '\n');
    const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
    const hashes = []; let m;
    while ((m = re.exec(html))) {
      if (!m[1].trim()) continue;
      hashes.push('sha256-' + crypto.createHash('sha256').update(m[1]).digest('base64'));
    }
    for (const h of hashes) assert.ok(allowed.has(h), `${f}: inline script hash ${h} missing from CSP`);
  });
}
test('CSP has no unsafe-inline for scripts and fonts stay self-hosted', () => {
  assert.ok(!/script-src[^;]*unsafe-inline/.test(csp), 'script-src must not allow unsafe-inline');
  assert.ok(/font-src 'self'/.test(csp), 'font-src must stay self');
});
