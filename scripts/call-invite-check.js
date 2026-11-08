#!/usr/bin/env node
// scripts/call-invite-check.js — Real WebSocket call:invite IDOR test
// Tests if a non-member user can send call:invite to a room they don't belong to

const WebSocket = require('ws');
const http = require('http');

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

function wsConnect(token) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL, { headers: { Origin: 'http://127.0.0.1:3000' } });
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

function wsCollectMessages(ws, durationMs) {
  return new Promise((resolve) => {
    const collected = [];
    const handler = (raw) => {
      try { collected.push(JSON.parse(raw.toString())); } catch {}
    };
    ws.on('message', handler);
    setTimeout(() => {
      ws.off('message', handler);
      resolve(collected);
    }, durationMs);
  });
}

(async () => {
  console.log('=== Call Invite IDOR Check ===\n');

  const uA = 'calla_' + Math.random().toString(36).slice(2, 8);
  const uB = 'callb_' + Math.random().toString(36).slice(2, 8);
  const uC = 'callc_' + Math.random().toString(36).slice(2, 8);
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

  const wsA = await wsConnect(tA);
  const wsB = await wsConnect(tB);
  const wsC = await wsConnect(tC);

  await wsWaitFor(wsA, 'ready', 3000);
  await wsWaitFor(wsB, 'ready', 3000);
  await wsWaitFor(wsC, 'ready', 3000);
  console.log('All users connected and authenticated\n');

  const dmRoom = 'dm:' + uA + '|' + uB;

  // Test 1: C sends call:invite to A-B room
  console.log('--- Test 1: C sends call:invite to A-B DM room ---');
  const messagesBeforeC = [];
  const handlerA = (raw) => { try { messagesBeforeC.push(JSON.parse(raw.toString())); } catch {} };
  wsA.on('message', handlerA);
  
  wsC.send(JSON.stringify({ type: 'call:invite', room: dmRoom, other: uA }));
  
  // Wait 2 seconds for any response
  await new Promise(r => setTimeout(r, 2000));
  wsA.off('message', handlerA);
  
  const callInvitesReceived = messagesBeforeC.filter(m => m.type === 'call:invite' || m.type === 'call:incoming');
  console.log('  C sent call:invite to A-B room');
  console.log('  A received messages:', messagesBeforeC.map(m => m.type).join(', ') || '(none)');
  console.log('  call:invite/call:incoming received by A:', callInvitesReceived.length);
  
  // Check what C received
  const cMessages = [];
  const handlerC = (raw) => { try { cMessages.push(JSON.parse(raw.toString())); } catch {} };
  wsC.on('message', handlerC);
  await new Promise(r => setTimeout(r, 1000));
  wsC.off('message', handlerC);
  const cResponse = cMessages.find(m => m.type === 'error' || m.type === 'call:invite');
  console.log('  C received response:', cResponse ? JSON.stringify(cResponse).slice(0, 200) : '(none)');
  
  // Assertions
  const test1Pass = callInvitesReceived.length === 0;
  console.log('  RESULT:', test1Pass ? 'PASS - C cannot send call:invite to A-B room' : 'FAIL - C sent call:invite to A-B room!');
  
  // Test 2: C sends call:invite with other = uB (still not in room)
  console.log('\n--- Test 2: C sends call:invite to A-B room (other = uB) ---');
  const messagesBeforeC2 = [];
  const handlerA2 = (raw) => { try { messagesBeforeC2.push(JSON.parse(raw.toString())); } catch {} };
  wsA.on('message', handlerA2);
  
  wsC.send(JSON.stringify({ type: 'call:invite', room: dmRoom, other: uB }));
  await new Promise(r => setTimeout(r, 2000));
  wsA.off('message', handlerA2);
  
  const callInvitesReceived2 = messagesBeforeC2.filter(m => m.type === 'call:invite' || m.type === 'call:incoming');
  console.log('  A received messages:', messagesBeforeC2.map(m => m.type).join(', ') || '(none)');
  console.log('  call:invite/call:incoming received by A:', callInvitesReceived2.length);
  const test2Pass = callInvitesReceived2.length === 0;
  console.log('  RESULT:', test2Pass ? 'PASS' : 'FAIL - C sent call:invite!');

  // Test 3: C tries call:accept for A-B room
  console.log('\n--- Test 3: C sends call:accept for A-B room ---');
  const messagesBeforeC3 = [];
  const handlerA3 = (raw) => { try { messagesBeforeC3.push(JSON.parse(raw.toString())); } catch {} };
  wsA.on('message', handlerA3);
  
  wsC.send(JSON.stringify({ type: 'call:accept', room: dmRoom, other: uA }));
  await new Promise(r => setTimeout(r, 2000));
  wsA.off('message', handlerA3);
  
  const callAcceptsReceived = messagesBeforeC3.filter(m => m.type === 'call:accept' || m.type === 'call:accepted');
  console.log('  A received messages:', messagesBeforeC3.map(m => m.type).join(', ') || '(none)');
  console.log('  RESULT:', callAcceptsReceived.length === 0 ? 'PASS' : 'FAIL');

  // Test 4: C tries call:end for A-B room
  console.log('\n--- Test 4: C sends call:end for A-B room ---');
  const messagesBeforeC4 = [];
  const handlerA4 = (raw) => { try { messagesBeforeC4.push(JSON.parse(raw.toString())); } catch {} };
  wsA.on('message', handlerA4);
  
  wsC.send(JSON.stringify({ type: 'call:end', room: dmRoom, other: uA }));
  await new Promise(r => setTimeout(r, 2000));
  wsA.off('message', handlerA4);
  
  const callEndsReceived = messagesBeforeC4.filter(m => m.type === 'call:end' || m.type === 'call:ended');
  console.log('  A received messages:', messagesBeforeC4.map(m => m.type).join(', ') || '(none)');
  console.log('  RESULT:', callEndsReceived.length === 0 ? 'PASS' : 'FAIL');

  // Positive control: B (real member) sends call:invite to A -- A MUST receive it
  console.log('\n--- Positive Control: B sends call:invite to A (should succeed) ---');
  let receivedByA = false;
  const posHandler = (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'call:invite') receivedByA = true;
    } catch {}
  };
  wsA.on('message', posHandler);
  wsB.send(JSON.stringify({ type: 'call:invite', room: dmRoom, other: uA }));
  await new Promise(r => setTimeout(r, 2000));
  wsA.off('message', posHandler);
  console.log('  A received call:invite from B:', receivedByA);
  const posPass = receivedByA === true;
  console.log('  RESULT:', posPass ? 'PASS - real member can invite' : 'FAIL - real member invite blocked!');

  // Cleanup
  wsA.close();
  wsB.close();
  wsC.close();

  console.log('\n=== Summary ===');
  console.log('Test 1 (call:invite):', test1Pass ? 'PASS' : 'FAIL');
  console.log('Test 2 (call:invite other=uB):', test2Pass ? 'PASS' : 'FAIL');
  console.log('Test 3 (call:accept):', callAcceptsReceived.length === 0 ? 'PASS' : 'FAIL');
  console.log('Test 4 (call:end):', callEndsReceived.length === 0 ? 'PASS' : 'FAIL');
  
  const allPass = test1Pass && test2Pass && callAcceptsReceived.length === 0 && callEndsReceived.length === 0 && posPass;
  console.log('\nPositive control (B->A invite):', posPass ? 'PASS' : 'FAIL');
  console.log('\nALL TESTS:', allPass ? 'PASSED' : 'FAILED');
  process.exit(allPass ? 0 : 1);
})();
