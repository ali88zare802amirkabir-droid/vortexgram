'use strict';
/** Bug D regression: self-hosted fonts, LiveKit connect-src wildcard, WS early-disconnect guard. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const root = path.resolve(__dirname, '..');
function get(p) {
  return new Promise((res, rej) => {
    http.get(BASE + p, (r) => {
      let b = '';
      r.on('data', (c) => (b += c));
      r.on('end', () => res({ status: r.statusCode, body: b, csp: r.headers['content-security-policy'] || '' }));
    }).on('error', rej);
  });
}
const results = [];
function rec(n, ok, a) { results.push({ n, ok }); console.log((ok ? '[PASS] ' : '[FAIL] ') + n + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 240) : '')); }
(async () => {
  const idx = await get('/index.html');
  const csp = idx.csp;
  const html = idx.body;
  const fontsExternal = /fonts\.googleapis|fonts\.gstatic|@import\s+url\(/i.test(html);
  rec('no-external-font-in-html', !fontsExternal, { fontsExternal });
  const cssFiles = ['public/style.css', 'public/shell.css', 'public/future.css', 'public/group-settings.css', 'public/design.css'].filter((f) => fs.existsSync(path.join(root, f)));
  const cssHits = cssFiles.filter((f) => /fonts\.googleapis|fonts\.gstatic|@import\s+url\(/i.test(fs.readFileSync(path.join(root, f), 'utf8')));
  rec('no-external-font-in-css', cssHits.length === 0, { cssHits });
  rec('font-src-self', /font-src[^;]*'self'/.test(csp), { fontSrc: (csp.match(/font-src[^;]*/) || [''])[0] });
  const connect = (csp.match(/connect-src([^;]*)/) || ['', ''])[1];
  rec('connect-src-livekit-wildcard', /wss:\/\/\*\.livekit\.cloud/.test(connect), { connect: connect.trim() });
  rec('connect-src-exact-host-preserved', /wss:\/\/meet-[a-z0-9-]+\.livekit\.cloud/.test(connect), {});
  const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
  const guard = /pendingDisconnect\s*=\s*CALL\.lc/.test(app) && /if\s*\(CALL\.pendingDisconnect\)/.test(app) && /phase\s*===\s*'connecting'/.test(app);
  rec('ws-early-disconnect-guard', guard, {});
  const pass = results.filter((r) => r.ok).length;
  console.log('\nSUMMARY ' + pass + ' / ' + results.length);
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(root, 'docs/call-csp-results.json'), JSON.stringify({ pass, total: results.length, results, csp }, null, 2), 'utf8');
  if (pass !== results.length) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exit(1); });
