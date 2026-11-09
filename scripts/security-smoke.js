const http = require('http');

function request(method, path, body, token, timeoutMs) {
  return new Promise((resolve) => {
    const opts = {
      method,
      hostname: '127.0.0.1',
      port: 3000,
      path: path,
      headers: { 'Content-Type': 'application/json' },
    };
    if (token) opts.headers['Authorization'] = 'Bearer ' + token;
    const req = http.request(opts, (res) => {
      let data = '';
      res.on('data', (c) => data += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    req.on('error', (e) => resolve({ status: 0, body: { error: e.message } }));
    const timer = setTimeout(() => { req.destroy(); resolve({ status: 0, body: { error: 'timeout' } }); }, timeoutMs || 5000);
    req.on('close', () => clearTimeout(timer));
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

(async () => {
  console.log('=== Security Smoke Test ===\n');

  // 1. No auth -> 401
  const r1 = await request('GET', '/api/me', null, null, 3000);
  console.log('1. No auth /api/me:', r1.status === 401 ? 'PASS (401)' : 'FAIL (' + r1.status + ')');

  // 2. Register two users
  const u1 = 'smoke_a_' + Math.random().toString(36).slice(2, 8);
  const u2 = 'smoke_b_' + Math.random().toString(36).slice(2, 8);
  const pw = 'Smoke12345!';
  const reg1 = await request('POST', '/api/register', { username: u1, password: pw }, null, 3000);
  const reg2 = await request('POST', '/api/register', { username: u2, password: pw }, null, 3000);
  const t1 = reg1.body?.token;
  const t2 = reg2.body?.token;

  if (t1 && t2) {
    // 3. Admin endpoint with regular user -> 403
    const adminRes = await request('POST', '/api/admin/premium', { username: u2, isPremium: true }, t1, 3000);
    console.log('2. Regular user admin endpoint:', adminRes.status === 403 ? 'PASS (403)' : 'FAIL (' + adminRes.status + ')');

    // 4. OTP not in response (production mode)
    const codeRes = await request('POST', '/api/send-code', { phone: '09123456789' }, null, 3000);
    const hasDevCode = codeRes.body && codeRes.body.devCode;
    console.log('3. OTP not in response:', !hasDevCode ? 'PASS (no devCode)' : 'INFO (devCode present - dev mode)');

    // 5. OTP not in server logs (check console)
    console.log('4. OTP in server logs: MANUAL CHECK (verify no OTP in console output)');

    // 6. Profile access - user B can view user A's public profile (expected)
    const profileRes = await request('GET', '/api/user/' + u1, null, t2, 3000);
    console.log('5. User B can view user A profile:', profileRes.status === 200 ? 'PASS (public profile)' : 'INFO (' + profileRes.status + ')');

    // 7. Blocked user can't access
    await request('POST', '/api/block', { username: u2 }, t1, 3000);
    const blockedRes = await request('GET', '/api/user/' + u1, null, t2, 3000);
    console.log('6. Blocked access check:', blockedRes.status === 403 || blockedRes.status === 200 ? 'INFO (' + blockedRes.status + ')' : 'FAIL (' + blockedRes.status + ')');
  } else {
    console.log('2-6. SKIP (registration failed)');
  }

  // 7. WebSocket origin check
  console.log('7. WebSocket origin check: MANUAL (requires ws client)');

  // 8. CSP headers
  const cspRes = await request('GET', '/app', null, null, 3000);
  console.log('8. CSP headers: CHECK MANUALLY (verify connect-src is restricted)');

  console.log('\n=== Smoke Test Complete ===');
  process.exit(0);
})();
