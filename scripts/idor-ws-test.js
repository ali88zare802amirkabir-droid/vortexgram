#!/usr/bin/env node
// scripts/idor-ws-test.js — WebSocket IDOR security test
// Tests real WebSocket connections with multiple users

const WebSocket = require('ws');
const http = require('http');

const BASE = 'http://127.0.0.1:3000';
const WS_URL = 'ws://127.0.0.1:3000';

function request(method, path, body, token) {
  return new Promise((resolve) => {
    const opts = { method, hostname: '127.0.0.1', port: 3000, path, headers: { 'Content-Type': 'application/json' } };
    if (token) opts.headers['Authorization'] = 'Bearer ' + token;
    const req = http.request(opts, (res) => {
      let data = '';
      res.on('data', (c) => data += c);
      res.on('end', () => { try { resolve({ status: res.statusCode, body: JSON.parse(data) }); } catch { resolve({ status: res.statusCode, body: data }); } });
    });
    req.on('error', (e) => resolve({ status: 0, body: { error: e.message } }));
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function wsConnect(token, origin) {
  return new Promise((resolve, reject) => {
    const headers = { 'Origin': origin || 'http://127.0.0.1:3000' };
    const ws = new WebSocket(WS_URL, { headers });
    const timeout = setTimeout(() => { ws.terminate(); reject(new Error('WS connect timeout')); }, 5000);
    ws.on('open', () => {
      clearTimeout(timeout);
      if (token) ws.send(JSON.stringify({ type: 'auth', token }));
      resolve(ws);
    });
    ws.on('error', (e) => { clearTimeout(timeout); reject(e); });
  });
}

function wsWaitFor(ws, type, timeoutMs) {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => resolve(null), timeoutMs || 3000);
    const handler = (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === type) {
          clearTimeout(timeout);
          ws.off('message', handler);
          resolve(msg);
        }
      } catch {}
    };
    ws.on('message', handler);
  });
}

function wsSend(ws, obj) {
  ws.send(JSON.stringify(obj));
}

(async () => {
  console.log('=== WebSocket IDOR Security Test ===\n');

  const uA = 'wsa_' + Math.random().toString(36).slice(2, 8);
  const uB = 'wsb_' + Math.random().toString(36).slice(2, 8);
  const uC = 'wsc_' + Math.random().toString(36).slice(2, 8);
  const pw = 'Test12345!';

  const regA = await request('POST', '/api/register', { username: uA, password: pw });
  const regB = await request('POST', '/api/register', { username: uB, password: pw });
  const regC = await request('POST', '/api/register', { username: uC, password: pw });

  if (!regA.body?.token || !regB.body?.token || !regC.body?.token) {
    console.log('FAIL: Could not register users');
    process.exit(1);
  }

  const tA = regA.body.token;
  const tB = regB.body.token;
  const tC = regC.body.token;

  let passed = 0, failed = 0, total = 0;
  function test(name, condition, expected, actual) {
    total++;
    if (condition) { passed++; console.log(`  PASS: ${name} (got ${actual}, expected ${expected})`); }
    else { failed++; console.log(`  FAIL: ${name} (got ${actual}, expected ${expected})`); }
  }

  const wsA = await wsConnect(tA);
  const wsB = await wsConnect(tB);
  const wsC = await wsConnect(tC);

  await wsWaitFor(wsA, 'ready', 3000);
  await wsWaitFor(wsB, 'ready', 3000);
  await wsWaitFor(wsC, 'ready', 3000);
  console.log('All users connected and authenticated\n');

  const dmRoom = 'dm:' + uA + '|' + uB;

  // Test 1: C cannot get A-B DM history
  console.log('--- 1. History Access ---');
  wsSend(wsC, { type: 'history', roomId: dmRoom });
  const histC = await wsWaitFor(wsC, 'history', 2000);
  test('C cannot get A-B DM history', !histC || !histC.messages || histC.messages.length === 0, 'empty/no response', histC ? (histC.messages?.length || 0) + ' messages' : 'no response');

  // Test 2: C cannot send message to A-B DM as A
  console.log('\n--- 2. Message Spoofing ---');
  wsSend(wsC, { type: 'message', roomId: dmRoom, content: 'spoofed message', from: uA });
  await new Promise(r => setTimeout(r, 1000));
  wsA.send(JSON.stringify({ type: 'history', roomId: dmRoom }));
  const histA = await wsWaitFor(wsA, 'history', 2000);
  const spoofed = histA && histA.messages && histA.messages.some(m => m.content === 'spoofed message');
  test('C cannot spoof message as A', !spoofed, 'no spoofed message', spoofed ? 'spoofed!' : 'clean');

  // Test 3: Invalid token
  console.log('\n--- 3. Invalid Token ---');
  try {
    const wsBad = await wsConnect(null, 'http://127.0.0.1:3000');
    wsBad.send(JSON.stringify({ type: 'auth', token: 'invalid-token-12345' }));
    const authFail = await wsWaitFor(wsBad, 'auth-failed', 2000);
    test('Invalid token rejected', !!authFail, 'auth-failed', authFail ? 'auth-failed' : 'no response');
    wsBad.close();
  } catch (e) {
    test('Invalid token rejected', true, 'connection rejected', 'rejected: ' + e.message);
  }

  // Test 4: Foreign Origin (CSWSH)
  console.log('\n--- 4. Foreign Origin (CSWSH) ---');
  try {
    const wsForeign = await wsConnect(tC, 'https://evil.com');
    test('Foreign origin rejected', false, 'connection refused', 'connected!');
    wsForeign.close();
  } catch (e) {
    test('Foreign origin rejected', true, 'connection refused', 'rejected');
  }

  // Test 5: Same-host Origin (should work)
  console.log('\n--- 5. Same-host Origin ---');
  try {
    const wsSame = await wsConnect(tC, 'http://127.0.0.1:3000');
    const ready = await wsWaitFor(wsSame, 'ready', 3000);
    test('Same-host origin accepted', !!ready, 'ready', ready ? 'ready' : 'no response');
    wsSame.close();
  } catch (e) {
    test('Same-host origin accepted', false, 'ready', 'rejected: ' + e.message);
  }

  // Test 6: call:invite to foreign room - verify A does NOT receive call:invite
  console.log('\n--- 6. Call Invite to Foreign Room ---');
  let receivedInvite = false;
  const inviteHandler = (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'call:invite' && msg.room === dmRoom) receivedInvite = true;
    } catch {}
  };
  wsA.on('message', inviteHandler);
  wsSend(wsC, { type: 'call:invite', room: dmRoom, other: uA });
  await new Promise(r => setTimeout(r, 1500));
  wsA.off('message', inviteHandler);
  test('C call:invite to A-B room rejected (A receives nothing)', !receivedInvite, 'no call:invite received', receivedInvite ? 'call:invite RECEIVED!' : 'no invite');

  // Test 7: Edit message by non-author
  console.log('\n--- 7. Edit Message by Non-Author ---');
  wsSend(wsA, { type: 'message', roomId: dmRoom, content: 'A message to edit' });
  await new Promise(r => setTimeout(r, 500));
  wsA.send(JSON.stringify({ type: 'history', roomId: dmRoom }));
  const histForEdit = await wsWaitFor(wsA, 'history', 2000);
  const msgToEdit = histForEdit && histForEdit.messages && histForEdit.messages.find(m => m.content === 'A message to edit');
  if (msgToEdit) {
    wsSend(wsB, { type: 'edit-message', roomId: dmRoom, msgId: msgToEdit.id, content: 'B edited A message' });
    await new Promise(r => setTimeout(r, 1000));
    wsA.send(JSON.stringify({ type: 'history', roomId: dmRoom }));
    const histAfterEdit = await wsWaitFor(wsA, 'history', 2000);
    const edited = histAfterEdit && histAfterEdit.messages && histAfterEdit.messages.find(m => m.id === msgToEdit.id);
    test('B cannot edit A message', !edited || edited.content !== 'B edited A message', 'not edited', edited ? edited.content : 'unknown');
  } else {
    console.log('  SKIP: Could not find message to edit');
  }

  // Test 8: Delete message by non-author
  console.log('\n--- 8. Delete Message by Non-Author ---');
  wsSend(wsA, { type: 'message', roomId: dmRoom, content: 'A message to delete' });
  await new Promise(r => setTimeout(r, 500));
  wsA.send(JSON.stringify({ type: 'history', roomId: dmRoom }));
  const histForDel = await wsWaitFor(wsA, 'history', 2000);
  const msgToDel = histForDel && histForDel.messages && histForDel.messages.find(m => m.content === 'A message to delete');
  if (msgToDel) {
    wsSend(wsB, { type: 'delete-message', roomId: dmRoom, msgId: msgToDel.id });
    await new Promise(r => setTimeout(r, 1000));
    wsA.send(JSON.stringify({ type: 'history', roomId: dmRoom }));
    const histAfterDel = await wsWaitFor(wsA, 'history', 2000);
    const deleted = histAfterDel && histAfterDel.messages && !histAfterDel.messages.find(m => m.id === msgToDel.id);
    test('B cannot delete A message', !deleted, 'not deleted', deleted ? 'deleted!' : 'still present');
  } else {
    console.log('  SKIP: Could not find message to delete');
  }

  wsA.close();
  wsB.close();
  wsC.close();

  console.log('\n=== Results ===');
  console.log(`Total: ${total}, Passed: ${passed}, Failed: ${failed}`);
  console.log(failed === 0 ? 'ALL TESTS PASSED' : 'SOME TESTS FAILED');
  process.exit(failed > 0 ? 1 : 0);
})();
