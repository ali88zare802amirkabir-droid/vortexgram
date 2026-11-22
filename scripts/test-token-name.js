'use strict';
/** Audit: no "vortex dev" placeholder; JWT name comes from each user's real displayName. */
const fs = require('fs'); const path = require('path'); const http = require('http');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const results = [];
function rec(n, p, a) { results.push({ name: n, pass: !!p, actual: a }); console.log(`[${p ? 'PASS' : 'FAIL'}] ${n}` + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 500) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) }; if (d) h['Content-Length'] = Buffer.byteLength(d); const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
(async () => {
  // 1) full-repo grep, excluding this test and reports that merely discuss the string
  const roots = ['public', 'server', 'ai', 'scripts', 'tests', 'docs'];
  const files = ['server.js', 'db.js', 'migrate-pg.js', '.env.example', 'render.yaml', 'package.json'];
  const hits = [];
  function scan(p) {
    if (!fs.existsSync(p)) return;
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      for (const n of fs.readdirSync(p)) {
        if (n === 'node_modules' || n === '.git' || n === 'uploads' || n === 'emoji-effects' || n === 'vendor' || n === 'fonts') continue;
        scan(path.join(p, n));
      }
    } else if (/\.(js|ts|html|css|json|yaml|yml|md|example)$/.test(p) || /\.env/.test(p)) {
      let t; try { t = fs.readFileSync(p, 'utf8'); } catch (e) { return; }
      if (/vortex dev/i.test(t)) hits.push(path.relative(process.cwd(), p));
    }
  }
  roots.forEach(scan); files.forEach(scan);
  const codeHits = hits.filter(h => /^(public|server|ai)[\\/]/.test(h) || /^(server\.js|db\.js|migrate-pg\.js|\.env\.example|render\.yaml|package\.json)$/.test(h));
  rec('no-vortex-dev-in-code', codeHits.length === 0, { hits, codeHits });
  // SDK default name check
  const sdk = fs.readFileSync('node_modules/livekit-server-sdk/dist/AccessToken.js', 'utf8');
  rec('sdk-no-default-name', !/vortex dev/i.test(sdk) && /options\.name/.test(sdk), { hasNameOption: /options\.name/.test(sdk) });
  // 2) source line evidence
  const serverSrc = fs.readFileSync('server.js', 'utf8');
  const li = serverSrc.split(/\r?\n/).findIndex(l => /new AccessToken\(/.test(l));
  const ni = serverSrc.split(/\r?\n/).findIndex(l => /name: callerUser\.displayName/.test(l));
  rec('token-name-source', li >= 0 && ni >= 0, { accessTokenLine: li + 1, nameLine: ni + 1, nameExpr: ni >= 0 ? serverSrc.split(/\r?\n/)[ni].trim() : null });
  // 3) two users, distinct display names
  const run = 'tn' + Date.now().toString(36).slice(-4);
  const names = ['آلیس حقیقی', 'باب حقیقی'];
  const A = await req('POST', '/api/register', { username: run + 'a', password: 'Test12345!', displayName: names[0] });
  const B = await req('POST', '/api/register', { username: run + 'b', password: 'Test12345!', displayName: names[1] });
  const room = 'dm:' + [A.json.me.username, B.json.me.username].sort().join('|');
  const payloads = [];
  for (const [who, target] of [[A, B.json.me.username], [B, A.json.me.username]]) {
    const r = await req('POST', '/api/calls/token', { room, other: target }, who.json.token);
    const payload = r.json && r.json.token ? JSON.parse(Buffer.from(r.json.token.split('.')[1], 'base64url').toString()) : null;
    payloads.push({ status: r.status, name: payload && payload.name, sub: payload && payload.sub });
  }
  rec('jwt-name-per-user', payloads.length === 2 && payloads[0].name === names[0] && payloads[1].name === names[1] && payloads[0].sub !== payloads[1].sub, payloads);
  console.log('SUMMARY', results.filter(r => r.pass).length, '/', results.length);
  fs.writeFileSync('docs/token-name-results.json', JSON.stringify(results, null, 2), 'utf8');
})().catch(e => { console.error(e); process.exit(1); });
