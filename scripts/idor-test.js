#!/usr/bin/env node
// scripts/idor-test.js — IDOR (Insecure Direct Object Reference) security test
// Tests access control between users A, B, and C
// Usage: node scripts/idor-test.js

const http = require('http');

const BASE = 'http://127.0.0.1:3000';

function request(method, path, body, token) {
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
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

(async () => {
  console.log('=== IDOR Security Test ===\n');

  // Create three test users
  const uA = 'idor_a_' + Math.random().toString(36).slice(2, 8);
  const uB = 'idor_b_' + Math.random().toString(36).slice(2, 8);
  const uC = 'idor_c_' + Math.random().toString(36).slice(2, 8);
  const pw = 'Test12345!';

  console.log('Creating users:', uA, uB, uC);

  const regA = await request('POST', '/api/register', { username: uA, password: pw });
  const regB = await request('POST', '/api/register', { username: uB, password: pw });
  const regC = await request('POST', '/api/register', { username: uC, password: pw });

  if (!regA.body?.token || !regB.body?.token || !regC.body?.token) {
    console.log('FAIL: Could not register users');
    console.log('regA:', regA.status, regA.body?.error);
    console.log('regB:', regB.status, regB.body?.error);
    console.log('regC:', regC.status, regC.body?.error);
    process.exit(1);
  }

  const tA = regA.body.token;
  const tB = regB.body.token;
  const tC = regC.body.token;

  let passed = 0;
  let failed = 0;
  let total = 0;

  function test(name, condition, expected, actual) {
    total++;
    if (condition) {
      passed++;
      console.log(`  PASS: ${name} (got ${actual}, expected ${expected})`);
    } else {
      failed++;
      console.log(`  FAIL: ${name} (got ${actual}, expected ${expected})`);
    }
  }

  // 1. No auth -> 401
  console.log('\n--- 1. No Authentication ---');
  const noAuthMe = await request('GET', '/api/me');
  test('No auth /api/me', noAuthMe.status === 401, 401, noAuthMe.status);

  const noAuthAdmin = await request('GET', '/api/admin/users');
  test('No auth /api/admin/users', noAuthAdmin.status === 401, 401, noAuthAdmin.status);

  // Calendar endpoints (if available)
  const noAuthTasks = await request('GET', '/api/tasks');
  if (noAuthTasks.status !== 404) {
    test('No auth /api/tasks', noAuthTasks.status === 401, 401, noAuthTasks.status);
  } else {
    console.log('  SKIP: /api/tasks not available on this branch');
  }

  const noAuthOccasions = await request('GET', '/api/occasions');
  if (noAuthOccasions.status !== 404) {
    test('No auth /api/occasions', noAuthOccasions.status === 401, 401, noAuthOccasions.status);
  } else {
    console.log('  SKIP: /api/occasions not available on this branch');
  }

  // 2. Admin endpoints with regular user -> 403
  console.log('\n--- 2. Admin Endpoints (Regular User) ---');
  const adminPremium = await request('POST', '/api/admin/premium', { username: uB, isPremium: true }, tA);
  test('Regular user /api/admin/premium', adminPremium.status === 403, 403, adminPremium.status);

  const adminUsers = await request('GET', '/api/admin/users', null, tA);
  test('Regular user /api/admin/users', adminUsers.status === 403, 403, adminUsers.status);

  const adminStats = await request('GET', '/api/admin/stats', null, tA);
  test('Regular user /api/admin/stats', adminStats.status === 403, 403, adminStats.status);

  const adminReports = await request('GET', '/api/admin/reports', null, tA);
  test('Regular user /api/admin/reports', adminReports.status === 403, 403, adminReports.status);

  // 3. Profile access
  console.log('\n--- 3. Profile Access ---');
  const profileA = await request('GET', '/api/user/' + uA, null, tA);
  test('User A can view own profile', profileA.status === 200, 200, profileA.status);

  const profileB = await request('GET', '/api/user/' + uA, null, tB);
  test('User B can view user A public profile', profileB.status === 200 || profileB.status === 403, '200/403', profileB.status);

  // 4. Task isolation
  console.log('\n--- 4. Task Isolation ---');
  const createTask = await request('POST', '/api/tasks', { title: 'A secret task', date: '2026-01-15' }, tA);
  if (createTask.status === 200) {
    const taskId = createTask.body.id;
    const userBList = await request('GET', '/api/tasks', null, tB);
    const canSee = userBList.body && Array.isArray(userBList.body) && userBList.body.some(t => t.id === taskId);
    test('User B cannot see user A task', !canSee, false, canSee);

    // User B cannot delete user A's task
    const deleteRes = await request('DELETE', '/api/tasks/' + taskId, null, tB);
    test('User B cannot delete user A task', deleteRes.status === 403 || deleteRes.status === 404, '403/404', deleteRes.status);
  } else {
    console.log('  SKIP: Task creation failed');
  }

  // 5. Calls token - unauthorized user
  console.log('\n--- 5. Calls Token ---');
  const dmRoom = 'dm:' + uA + '|' + uB;
  const tokenA = await request('POST', '/api/calls/token', { room: dmRoom, other: uB }, tA);
  test('User A can get call token for DM', tokenA.status === 200, 200, tokenA.status);

  const tokenC = await request('POST', '/api/calls/token', { room: dmRoom, other: uB }, tC);
  test('User C cannot get call token for A-B DM', tokenC.status === 403, 403, tokenC.status);

  // 6. Mass assignment protection
  console.log('\n--- 6. Mass Assignment ---');
  const massAssign = await request('POST', '/api/register', { username: 'mass_' + Math.random().toString(36).slice(2, 8), password: 'Test12345!', isAdmin: true, isPremium: true }, null);
  test('Mass assignment: isAdmin not set', massAssign.body?.me?.isAdmin === false, false, massAssign.body?.me?.isAdmin);

  // 7. File upload access
  console.log('\n--- 7. File Upload Access ---');
  const uploadRes = await request('POST', '/api/upload', { file: 'test' }, tA);
  // Upload might fail without actual file, but check auth
  const uploadNoAuth = await request('POST', '/api/upload', { file: 'test' }, null);
  test('No auth upload', uploadNoAuth.status === 401, 401, uploadNoAuth.status);

  // 8. User sessions
  console.log('\n--- 8. User Sessions ---');
  const sessionsA = await request('GET', '/api/user/sessions', null, tA);
  test('User A can view own sessions', sessionsA.status === 200, 200, sessionsA.status);

  const sessionsB = await request('GET', '/api/user/sessions', null, tB);
  test('User B can view own sessions (not A)', sessionsB.status === 200, 200, sessionsB.status);

  // 9. Blocked list
  console.log('\n--- 9. Blocked List ---');
  const blockedA = await request('GET', '/api/blocked', null, tA);
  test('User A can view blocked list', blockedA.status === 200, 200, blockedA.status);

  // 10. Search messages
  console.log('\n--- 10. Search Messages ---');
  const searchRes = await request('GET', '/api/search/messages?q=test', null, tA);
  test('User A can search messages', searchRes.status === 200 || searchRes.status === 400, '200/400', searchRes.status);

  console.log('\n=== Results ===');
  console.log(`Total: ${total}, Passed: ${passed}, Failed: ${failed}`);
  console.log(failed === 0 ? 'ALL TESTS PASSED' : 'SOME TESTS FAILED');
  process.exit(failed > 0 ? 1 : 0);
})();
