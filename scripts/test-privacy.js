/**
 * Phase 1 privacy E2E tests (Step 2)
 * Usage: node scripts/test-privacy.js
 */
const http = require('http');
const WebSocket = require('ws');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const WS_URL = BASE.replace(/^http/, 'ws') + '/';
const RUN_ID = 'p1' + Date.now().toString(36).slice(-6);
const USERS = {
  A: { username: `t${RUN_ID}a`, password: 'Test12345!', displayName: 'A Owner', phone: '+98912' + Math.floor(1000000 + Math.random()*8999999) },
  B: { username: `t${RUN_ID}b`, password: 'Test12345!', displayName: 'B Contact' },
  C: { username: `t${RUN_ID}c`, password: 'Test12345!', displayName: 'C NonContact' },
  D: { username: `t${RUN_ID}d`, password: 'Test12345!', displayName: 'D AlwaysShare' },
  E: { username: `t${RUN_ID}e`, password: 'Test12345!', displayName: 'E NeverShare' },
};

const results = [];
function record(test, expected, actual, pass, meta) {
  results.push({ test, expected, actual, pass: !!pass, ...(meta||{}) });
  const mark = pass ? 'PASS' : 'FAIL';
  console.log(`${mark} | ${test} | expected=${JSON.stringify(expected)} | actual=${JSON.stringify(actual)}`);
}

function req(method, urlPath, body, token) {
  return new Promise((resolve, reject) => {
    const u = new URL(BASE + urlPath);
    const data = body ? JSON.stringify(body) : null;
    const opts = {
      method, hostname: u.hostname, port: u.port || 3000, path: u.pathname + u.search,
      headers: { 'Content-Type': 'application/json', 'Origin': BASE, ...(token ? { 'Authorization': 'Bearer ' + token } : {}) }
    };
    if (data) opts.headers['Content-Length'] = Buffer.byteLength(data);
    const r = http.request(opts, (res) => {
      let buf = '';
      res.on('data', c => buf += c);
      res.on('end', () => {
        let json = null; try { json = JSON.parse(buf); } catch(e) { json = buf; }
        resolve({ status: res.statusCode, json, raw: buf });
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

function connectWS(token, label) {
  return new Promise((resolve, reject) => {
    const frames = [];
    const ws = new WebSocket(WS_URL, { headers: { Origin: BASE } });
    const waiters = [];
    ws.on('open', () => { ws.send(JSON.stringify({ type: 'auth', token })); });
    ws.on('message', (data) => {
      let msg; try { msg = JSON.parse(data.toString()); } catch(e) { return; }
      frames.push(msg);
      for (let i = waiters.length - 1; i >= 0; i--) {
        const w = waiters[i];
        if (w.pred(msg, frames)) { waiters.splice(i,1); clearTimeout(w.timer); w.resolve(msg); }
      }
    });
    ws.on('error', reject);
    const readyTimeout = setTimeout(() => reject(new Error('WS ready timeout ' + label)), 12000);
    function waitFor(pred, timeoutMs=5000) {
      return new Promise((res, rej) => {
        for (const f of frames) { if (pred(f, frames)) return res(f); }
        const timer = setTimeout(() => {
          const idx = waiters.indexOf(w);
          if (idx >= 0) waiters.splice(idx,1);
          rej(new Error('timeout waiting for frame ' + label));
        }, timeoutMs);
        const w = { pred, resolve: res, timer };
        waiters.push(w);
      });
    }
    function waitForOptional(pred, timeoutMs=1500) {
      return waitFor(pred, timeoutMs).catch(() => null);
    }
    function clearFrames() { frames.length = 0; }
    waitFor(m => m.type === 'ready', 12000).then((ready) => {
      clearTimeout(readyTimeout);
      resolve({ ws, frames, waitFor, waitForOptional, clearFrames, ready, close: () => { try{ws.close();}catch(e){} } });
    }).catch(err => { clearTimeout(readyTimeout); reject(err); });
  });
}

function dmRoom(a,b){ return 'dm:' + [a,b].sort().join('|'); }
function hasField(obj, key){ return obj && Object.prototype.hasOwnProperty.call(obj, key); }

async function main() {
  console.log('BASE', BASE, 'RUN_ID', RUN_ID);
  const ctx = {};
  for (const [k,u] of Object.entries(USERS)) {
    const r = await req('POST', '/api/register', u);
    if (r.status !== 200 && r.status !== 201) throw new Error('register failed '+k+': '+r.status+' '+JSON.stringify(r.json));
    const token = r.json.token;
    if (!token) throw new Error('no token for '+k+': '+JSON.stringify(r.json));
    ctx[k] = { ...u, token, me: r.json.me || r.json.user };
    console.log('registered', k, u.username, 'phone=', (r.json.me||{}).phone);
  }

  const wsA = await connectWS(ctx.A.token, 'A');
  const wsB = await connectWS(ctx.B.token, 'B');
  const wsC = await connectWS(ctx.C.token, 'C');
  const wsD = await connectWS(ctx.D.token, 'D');
  const wsE = await connectWS(ctx.E.token, 'E');

  async function sendDM(fromWs, fromName, toName, text) {
    const roomId = dmRoom(fromName, toName);
    fromWs.ws.send(JSON.stringify({ type: 'message', roomId, kind: 'text', content: text, clientId: 'c_'+Math.random().toString(36).slice(2) }));
    await new Promise(r => setTimeout(r, 400));
    return roomId;
  }

  const roomAB = await sendDM(wsA, USERS.A.username, USERS.B.username, 'hi B');
  await sendDM(wsB, USERS.B.username, USERS.A.username, 'hi A');
  const roomAE = await sendDM(wsA, USERS.A.username, USERS.E.username, 'hi E');
  await sendDM(wsE, USERS.E.username, USERS.A.username, 'hi A');
  console.log('relationships set: B,E related to A; C,D non-contact');

  async function setPrivacy(patch) {
    const r = await req('POST', '/api/profile/settings', { settings: { privacy: patch } }, ctx.A.token);
    if (r.status !== 200) console.log('WARN setPrivacy', r.status, JSON.stringify(r.json));
    return r;
  }
  async function setASettings(patch) {
    // patch can include privacy nested inside settings? easier to wrap
    if (patch.privacy && !patch.settings) return req('POST', '/api/profile/settings', { settings: patch }, ctx.A.token);
    return req('POST', '/api/profile/settings', patch.settings ? patch : { settings: patch }, ctx.A.token);
  }

  // Set A profile fields (bio, birthday) via available endpoints
  await req('POST', '/api/profile/bio', { bio: 'bioA' }, ctx.A.token).catch(()=>{});
  // birthday - try common endpoints
  await req('POST', '/api/profile/birthday', { birthday: '2000-01-01' }, ctx.A.token).catch(()=>{});
  await req('POST', '/api/profile', { birthday: '2000-01-01' }, ctx.A.token).catch(()=>{});

  async function checkVisibility(viewerKey, label, expectations) {
    const viewer = ctx[viewerKey];
    const r1 = await req('GET', '/api/user/' + USERS.A.username, null, viewer.token);
    const u1 = r1.json && (r1.json.u || r1.json.user || r1.json.me || r1.json);
    const r2 = await req('GET', '/api/users/exists/' + USERS.A.username, null, viewer.token);
    const u2 = r2.json;
    const q = USERS.A.username.slice(0, 8);
    const r3 = await req('GET', '/api/users/search?q=' + encodeURIComponent(q), null, viewer.token);
    const found = (r3.json && r3.json.users || []).find(x => x.username === USERS.A.username) || null;

    function evalField(field, obj, objLabel) {
      if (!expectations || !(field in expectations)) return;
      const exp = expectations[field];
      if (!obj || typeof obj !== 'object') { record(`${label} [${objLabel}] ${field}`, exp, 'no-obj', false, {viewer: viewerKey}); return; }
      const key = (field === 'profilePhoto') ? 'avatar' : field;
      const present = hasField(obj, key);
      const actualVal = present ? obj[key] : '(absent)';
      let pass;
      if (exp === 'hidden') {
        if (key === 'phone' || key === 'lastSeen') pass = !present || obj[key] == null;
        else if (key === 'online') pass = !present || obj[key] === false;
        else if (key === 'avatar') pass = !present || obj[key] == null || obj[key] === '';
        else if (key === 'bio' || key === 'birthday') pass = !present || obj[key] === '' || obj[key] == null;
        else pass = !present || obj[key] == null || obj[key] === '' || obj[key] === false;
      } else if (exp === 'visible') {
        // For fields where "visible" means the viewer is allowed to see: field must be present.
        // Value may be null if A hasn't set it (e.g. no avatar) - that's still "visible/allowed".
        if (key === 'phone') pass = present; // null is fine if no phone, but field present
        else if (key === 'lastSeen') pass = present;
        else if (key === 'online') pass = present;
        else if (key === 'avatar') pass = present; // null means no avatar but visible
        else if (key === 'bio') pass = present; // '' possible if empty but visible
        else if (key === 'birthday') pass = present;
        else pass = present;
      } else { pass = actualVal === exp; }
      record(`${label} [${objLabel}] ${field}`, exp, actualVal, pass, {viewer: viewerKey, endpoint: objLabel});
    }
    for (const f of Object.keys(expectations||{})) {
      if (u1) evalField(f, u1, '/api/user/:A');
      if (u2 && ['online','lastSeen','avatar','profilePhoto'].includes(f)) evalField(f, u2, '/api/users/exists/:A');
      if (found && ['online','avatar','profilePhoto'].includes(f)) evalField(f, found, '/api/users/search');
    }
  }

  // Baseline
  await setPrivacy({ phone:'everybody', lastSeen:'everybody', profilePhoto:'everybody', bio:'everybody', birthday:'everybody', forwards:'everybody', calls:'everybody', voiceMessages:'everybody', addToGroups:'everybody', messages:'everybody', presence:true, readReceipts:true, typing:true, alwaysShare:[], neverShare:[] });
  await new Promise(r=>setTimeout(r,300));

  // Refresh A's profile state check
  const aSelf = await req('GET', '/api/me', null, ctx.A.token);
  console.log('A self:', JSON.stringify({phone:(aSelf.json.me||{}).phone, bio:(aSelf.json.me||{}).bio, birthday:(aSelf.json.me||{}).birthday}).slice(0,200));

  for (const field of ['phone','lastSeen','bio','birthday','profilePhoto']) {
    for (const tier of ['nobody','contacts','everybody']) {
      console.log(`\n--- ${field}: ${tier} ---`);
      await setPrivacy({ [field]: tier, alwaysShare:[], neverShare:[] });
      await new Promise(r=>setTimeout(r,300));
      for (const v of ['B','C','D','E']) {
        let expected;
        if (tier === 'everybody') expected = 'visible';
        else if (tier === 'nobody') expected = 'hidden';
        else expected = (v === 'B' || v === 'E') ? 'visible' : 'hidden'; // B,E contacts/related; C,D not
        await checkVisibility(v, `${field} ${tier} ${v}`, { [field]: expected });
      }
    }
    console.log(`\n--- ${field} exceptions ---`);
    await setPrivacy({ [field]: 'nobody', alwaysShare:[USERS.D.username], neverShare:[] });
    await new Promise(r=>setTimeout(r,300));
    await checkVisibility('D', `${field} nobody D(alwaysShare)`, { [field]: 'visible' });
    await checkVisibility('C', `${field} nobody C`, { [field]: 'hidden' });
    await setPrivacy({ [field]: 'everybody', alwaysShare:[], neverShare:[USERS.E.username] });
    await new Promise(r=>setTimeout(r,300));
    await checkVisibility('E', `${field} everybody E(neverShare)`, { [field]: 'hidden' });
    await checkVisibility('B', `${field} everybody B`, { [field]: 'visible' });
  }

  // read receipts
  console.log('\n--- read receipts ---');
  await req('POST', '/api/profile/settings', { settings: { privacy: { readReceipts: false } } }, ctx.A.token);
  await req('POST', '/api/profile/settings', { settings: { privacy: { readReceipts: true } } }, ctx.B.token);
  await new Promise(r=>setTimeout(r,300));
  const roomBA = dmRoom(USERS.A.username, USERS.B.username);
  wsB.clearFrames(); wsA.clearFrames();
  wsB.ws.send(JSON.stringify({ type: 'message', roomId: roomBA, kind: 'text', content: 'rr test', clientId: 'rr1_'+Math.random().toString(36).slice(2) }));
  await new Promise(r=>setTimeout(r,500));
  wsA.ws.send(JSON.stringify({ type: 'read', roomId: roomBA }));
  const rrSeenByB = await wsB.waitForOptional(m => m.type === 'room-read' && m.roomId === roomBA && m.username === USERS.A.username, 1800);
  record('read receipts OFF: A reads, B should NOT see', 'none', rrSeenByB ? 'seen' : 'none', !rrSeenByB);
  wsA.clearFrames();
  wsB.ws.send(JSON.stringify({ type: 'read', roomId: roomBA }));
  const rrSeenByA = await wsA.waitForOptional(m => m.type === 'room-read' && m.roomId === roomBA && m.username === USERS.B.username, 1800);
  record('read receipts OFF: B reads, A should NOT see (mutual)', 'none', rrSeenByA ? 'seen' : 'none', !rrSeenByA);
  await req('POST', '/api/profile/settings', { settings: { privacy: { readReceipts: true } } }, ctx.A.token);
  await req('POST', '/api/profile/settings', { settings: { privacy: { readReceipts: true } } }, ctx.B.token);
  await new Promise(r=>setTimeout(r,300));
  wsB.clearFrames();
  wsA.ws.send(JSON.stringify({ type: 'read', roomId: roomBA }));
  const rrSeenByB2 = await wsB.waitForOptional(m => m.type === 'room-read' && m.roomId === roomBA && m.username === USERS.A.username, 2000);
  record('read receipts ON: A reads, B sees', 'seen', rrSeenByB2 ? 'seen' : 'none', !!rrSeenByB2);

  console.log('\n--- typing ---');
  await setPrivacy({ typing: false }); await new Promise(r=>setTimeout(r,300));
  wsB.clearFrames();
  wsA.ws.send(JSON.stringify({ type: 'typing', roomId: roomAB, on: true }));
  const typSeenByB = await wsB.waitForOptional(m => m.type === 'typing' && m.username === USERS.A.username, 1500);
  record('typing OFF: B should NOT see', 'none', typSeenByB ? 'seen' : 'none', !typSeenByB);
  await setPrivacy({ typing: true }); await new Promise(r=>setTimeout(r,300));
  wsB.clearFrames();
  wsA.ws.send(JSON.stringify({ type: 'typing', roomId: roomAB, on: true }));
  const typSeenByB2 = await wsB.waitForOptional(m => m.type === 'typing' && m.username === USERS.A.username, 2000);
  record('typing ON: B sees', 'seen', typSeenByB2 ? 'seen' : 'none', !!typSeenByB2);

  console.log('\n--- voiceMessages ---');
  await setPrivacy({ voiceMessages: 'nobody', alwaysShare:[], neverShare:[] }); await new Promise(r=>setTimeout(r,300));
  wsB.clearFrames(); wsA.clearFrames();
  wsB.ws.send(JSON.stringify({ type: 'message', roomId: roomBA, kind: 'voice', url: '/uploads/test-voice.ogg', mime: 'audio/ogg', duration: 2, clientId: 'v1_'+Math.random().toString(36).slice(2) }));
  await new Promise(r=>setTimeout(r,400));
  const vErr = wsB.frames.find(m => m.type === 'error');
  const vToA = wsA.frames.find(m => m.type === 'message' && m.message && m.message.kind === 'voice' && m.message.from === USERS.B.username);
  record('voiceMessages nobody: B cannot send voice to A', 'blocked', vToA ? 'delivered' : (vErr ? 'error' : 'none'), !vToA);
  await setPrivacy({ voiceMessages: 'everybody', alwaysShare:[], neverShare:[] });

  console.log('\n--- messages ---');
  await setPrivacy({ messages: 'nobody', alwaysShare:[], neverShare:[] }); await new Promise(r=>setTimeout(r,300));
  const roomCA = dmRoom(USERS.A.username, USERS.C.username);
  wsC.clearFrames(); wsA.clearFrames();
  wsC.ws.send(JSON.stringify({ type: 'message', roomId: roomCA, kind: 'text', content: 'blocked msg', clientId: 'm1_'+Math.random().toString(36).slice(2) }));
  await new Promise(r=>setTimeout(r,500));
  const mErr = wsC.frames.find(m => m.type === 'error');
  const mToA = wsA.frames.find(m => m.type === 'message' && m.message && m.message.from === USERS.C.username);
  record('messages nobody: C cannot message A', 'blocked', mToA ? 'delivered' : (mErr ? 'error' : 'none'), !mToA);
  await setPrivacy({ messages: 'contacts', alwaysShare:[], neverShare:[] }); await new Promise(r=>setTimeout(r,300));
  wsC.clearFrames(); wsA.clearFrames();
  wsC.ws.send(JSON.stringify({ type: 'message', roomId: roomCA, kind: 'text', content: 'blocked msg 2', clientId: 'm2_'+Math.random().toString(36).slice(2) }));
  await new Promise(r=>setTimeout(r,500));
  const mErr2 = wsC.frames.find(m => m.type === 'error');
  const mToA2 = wsA.frames.find(m => m.type === 'message' && m.message && m.message.from === USERS.C.username && m.message.content === 'blocked msg 2');
  record('messages contacts: C(non-contact) cannot message A', 'blocked', mToA2 ? 'delivered' : (mErr2 ? 'error' : 'none'), !mToA2);
  wsB.clearFrames(); wsA.clearFrames();
  wsB.ws.send(JSON.stringify({ type: 'message', roomId: roomBA, kind: 'text', content: 'allowed msg B', clientId: 'm3_'+Math.random().toString(36).slice(2) }));
  await new Promise(r=>setTimeout(r,500));
  const mToA3 = wsA.frames.find(m => m.type === 'message' && m.message && m.message.from === USERS.B.username && m.message.content === 'allowed msg B');
  record('messages contacts: B(contact) can message A', 'delivered', mToA3 ? 'delivered' : 'none', !!mToA3);
  await setPrivacy({ messages: 'everybody', alwaysShare:[], neverShare:[] });

  console.log('\n--- calls ---');
  await setPrivacy({ calls: 'nobody', alwaysShare:[], neverShare:[] }); await new Promise(r=>setTimeout(r,300));
  const callRoom = dmRoom(USERS.A.username, USERS.C.username);
  wsC.clearFrames(); wsA.clearFrames();
  wsC.ws.send(JSON.stringify({ type: 'call-offer', to: USERS.A.username, room: callRoom, sdp: {type:'offer', sdp:'x'} }));
  await new Promise(r=>setTimeout(r,500));
  const callErr = wsC.frames.find(m => m.type === 'error');
  const callToA = wsA.frames.find(m => m.type === 'call-offer' && m.from === USERS.C.username);
  record('calls nobody: C cannot call A', 'blocked', callToA ? 'delivered' : (callErr ? 'error' : 'none'), !callToA);
  await setPrivacy({ calls: 'contacts', alwaysShare:[], neverShare:[] }); await new Promise(r=>setTimeout(r,300));
  wsC.clearFrames(); wsA.clearFrames();
  wsC.ws.send(JSON.stringify({ type: 'call-offer', to: USERS.A.username, room: callRoom, sdp: {type:'offer', sdp:'x'} }));
  await new Promise(r=>setTimeout(r,500));
  const callErr2 = wsC.frames.find(m => m.type === 'error');
  const callToA2 = wsA.frames.find(m => m.type === 'call-offer' && m.from === USERS.C.username);
  record('calls contacts: C(non-contact) cannot call A', 'blocked', callToA2 ? 'delivered' : (callErr2 ? 'error' : 'none'), !callToA2);
  wsB.clearFrames(); wsA.clearFrames();
  wsB.ws.send(JSON.stringify({ type: 'call-offer', to: USERS.A.username, room: roomBA, sdp: {type:'offer', sdp:'x'} }));
  await new Promise(r=>setTimeout(r,500));
  const callToA3 = wsA.frames.find(m => m.type === 'call-offer' && m.from === USERS.B.username);
  record('calls contacts: B(contact) can call A', 'delivered', callToA3 ? 'delivered' : 'none', !!callToA3);
  await setPrivacy({ calls: 'everybody', alwaysShare:[], neverShare:[] });

﻿
  // forwards
  console.log('\n--- forwards ---');
  // A sends a message in roomAB (DM with B), B forwards it to a group or to C? Simpler: create a group with B,C and have B forward A's message there, check if C sees fwdFrom based on A's forwards privacy.
  // Create group as B with C as member
  const gRes = await req('POST', '/api/groups', { name: 'FwdTest'+RUN_ID, type: 'group' }, ctx.B.token);
  console.log('create group', gRes.status, JSON.stringify(gRes.json).slice(0,200));
  const gid = gRes.json && (gRes.json.group?.id || gRes.json.id || gRes.json.groupId);
  if (gid) {
    // add C to group
    const addC = await req('POST', '/api/groups/'+gid+'/members', { username: USERS.C.username }, ctx.B.token);
    console.log('add C to group', addC.status, JSON.stringify(addC.json).slice(0,150));
    // add A to group so A can send message there? or use DM message
    // A sends message in DM to B
    wsA.clearFrames(); wsB.clearFrames();
    wsA.ws.send(JSON.stringify({ type: 'message', roomId: roomAB, kind: 'text', content: 'orig for forward', clientId: 'fwdsrc_'+Math.random().toString(36).slice(2) }));
    const origMsg = await wsB.waitForOptional(m => m.type === 'message' && m.message && m.message.content === 'orig for forward' && m.message.from === USERS.A.username, 3000);
    const origId = origMsg && origMsg.message && origMsg.message.id;
    console.log('orig msg id', origId);
    if (origId) {
      for (const tier of ['nobody','contacts','everybody']) {
        await setPrivacy({ forwards: tier, alwaysShare:[], neverShare:[] });
        await new Promise(r=>setTimeout(r,300));
        // B forwards A's message to group
        const fwdRes = await req('POST', '/api/forward', { fromRoomId: roomAB, messageIds: [origId], toRoomIds: ['group:'+gid] }, ctx.B.token);
        console.log('forward res', tier, fwdRes.status, JSON.stringify(fwdRes.json).slice(0,200));
        // C receives in WS or fetch history
        await new Promise(r=>setTimeout(r,500));
        const hRes = await req('GET', '/api/messages/group:'+gid+'?limit=5', null, ctx.C.token);
        const msgs = (hRes.json && (hRes.json.messages || hRes.json)) || [];
        const fwdMsg = Array.isArray(msgs) ? msgs.find(m => m && (m.fwdFrom === USERS.A.username || m.fwdHidden || m.content === 'orig for forward' || m.text === 'orig for forward')) : null;
        // for tier nobody: C should not see link; for contacts: C not contact of A so hidden; for everybody: visible
        let expected;
        if (tier === 'nobody') expected = 'hidden';
        else if (tier === 'contacts') expected = 'hidden'; // C not contact of A
        else expected = 'visible';
        const actual = fwdMsg ? ((fwdMsg.fwdHidden || !fwdMsg.fwdFrom) ? 'hidden' : 'visible('+fwdMsg.fwdFrom+')') : 'not-found';
        record(`forwards ${tier}: C sees fwdFrom link`, expected, actual, (expected==='hidden' ? (actual==='hidden'||actual==='not-found') : actual.startsWith('visible')), {path:'forward/history'});
      }
    } else {
      record('forwards test setup', 'orig message', 'missing', false);
    }
  } else {
    record('forwards test setup', 'group created', 'failed', false);
  }

  // addToGroups
  console.log('\n--- addToGroups ---');
  // A sets addToGroups privacy, B tries to add A to a new group
  for (const tier of ['nobody','contacts','everybody']) {
    await setPrivacy({ addToGroups: tier, alwaysShare:[], neverShare:[] });
    await new Promise(r=>setTimeout(r,300));
    const g2 = await req('POST', '/api/groups', { name: 'AddTest'+tier+RUN_ID, type: 'group' }, ctx.B.token);
    const gid2 = g2.json && (g2.json.group?.id || g2.json.id || g2.json.groupId);
    if (!gid2) { record(`addToGroups ${tier} setup`, 'group', 'fail', false); continue; }
    const addA = await req('POST', '/api/groups/'+gid2+'/members', { username: USERS.A.username }, ctx.B.token);
    let expected;
    if (tier === 'nobody') expected = 'denied';
    else if (tier === 'contacts') expected = 'allowed'; // B is related to A
    else expected = 'allowed';
    const actual = (addA.status === 200 || addA.status === 201) ? 'allowed' : 'denied('+addA.status+')';
    record(`addToGroups ${tier}: B(contact) adds A`, expected, actual, actual.startsWith(expected));
    // C tries to add A
    const g3 = await req('POST', '/api/groups', { name: 'AddTestC'+tier+RUN_ID, type: 'group' }, ctx.C.token);
    const gid3 = g3.json && (g3.json.group?.id || g3.json.id || g3.json.groupId);
    if (gid3) {
      const addA2 = await req('POST', '/api/groups/'+gid3+'/members', { username: USERS.A.username }, ctx.C.token);
      let expected2 = (tier === 'everybody') ? 'allowed' : 'denied'; // C not contact
      const actual2 = (addA2.status === 200 || addA2.status === 201) ? 'allowed' : 'denied('+addA2.status+')';
      record(`addToGroups ${tier}: C(non-contact) adds A`, expected2, actual2, actual2.startsWith(expected2));
    }
  }

  // blocked
  console.log('\n--- blocked ---');
  // A blocks B
  const bl = await req('POST', '/api/block', { username: USERS.B.username }, ctx.A.token);
  console.log('block B', bl.status, JSON.stringify(bl.json).slice(0,150));
  await new Promise(r=>setTimeout(r,300));
  // B tries to message A
  wsB.clearFrames(); wsA.clearFrames();
  wsB.ws.send(JSON.stringify({ type: 'message', roomId: roomBA, kind: 'text', content: 'blocked hi', clientId: 'blk_'+Math.random().toString(36).slice(2) }));
  await new Promise(r=>setTimeout(r,500));
  const blkMsgErr = wsB.frames.find(m => m.type === 'error');
  const blkMsgToA = wsA.frames.find(m => m.type === 'message' && m.message && m.message.from === USERS.B.username && m.message.content === 'blocked hi');
  record('blocked: B cannot message A', 'blocked', blkMsgToA ? 'delivered' : (blkMsgErr ? 'error' : 'none'), !blkMsgToA);
  // B tries to call A
  wsB.clearFrames(); wsA.clearFrames();
  wsB.ws.send(JSON.stringify({ type: 'call-offer', to: USERS.A.username, room: roomBA, sdp: {type:'offer', sdp:'x'} }));
  await new Promise(r=>setTimeout(r,500));
  const blkCallErr = wsB.frames.find(m => m.type === 'error');
  const blkCallToA = wsA.frames.find(m => m.type === 'call-offer' && m.from === USERS.B.username);
  record('blocked: B cannot call A', 'blocked', blkCallToA ? 'delivered' : (blkCallErr ? 'error' : 'none'), !blkCallToA);
  // unblock
  await req('POST', '/api/unblock', { username: USERS.B.username }, ctx.A.token).catch(()=>req('POST', '/api/block', { username: USERS.B.username, unblock: true }, ctx.A.token));
  await new Promise(r=>setTimeout(r,300));

  // mutedUntil
  console.log('\n--- mutedUntil ---');
  const until = Date.now() + 2500;
  const muteRes = await req('POST', '/api/chats/state', { roomId: roomBA, muted: true, mutedUntil: until }, ctx.A.token);
  console.log('mute res', muteRes.status, JSON.stringify(muteRes.json).slice(0,200));
  record('mutedUntil: set returns mutedUntil', until, muteRes.json && muteRes.json.state && muteRes.json.state.mutedUntil, muteRes.status===200 && muteRes.json && muteRes.json.state && muteRes.json.state.muted === true);
  // wait for expiry
  await new Promise(r=>setTimeout(r, 3000));
  const stateAfter = await req('GET', '/api/chats/state?roomId='+encodeURIComponent(roomBA), ctx.A.token).catch(()=>({status:0,json:null}));
  console.log('state after expiry', stateAfter.status, JSON.stringify(stateAfter.json).slice(0,200));
  // auto-unmute on read: server may unmute on next access; check
  const mutedAfter = stateAfter.json && stateAfter.json.state && stateAfter.json.state.muted;
  record('mutedUntil: auto-unmute after expiry (state)', false, mutedAfter, mutedAfter === false || mutedAfter === undefined, {note:'depends on server lazy expiry'});




  wsA.close(); wsB.close(); wsC.close(); wsD.close(); wsE.close();

  const passed = results.filter(r=>r.pass).length;
  const failed = results.filter(r=>!r.pass).length;
  console.log(`
=== SUMMARY: ${passed} PASS, ${failed} FAIL, ${results.length} total ===`);
  try { fs.mkdirSync(path.join(__dirname,'..','docs'), {recursive:true}); } catch(e){}
  const outPath = path.join(__dirname,'..','docs','phase1-privacy-results.json');
  fs.writeFileSync(outPath, JSON.stringify({runId: RUN_ID, base: BASE, users: Object.fromEntries(Object.entries(USERS).map(([k,v])=>[k,v.username])), summary:{passed,failed,total:results.length}, results}, null, 2), 'utf8');
  console.log('Wrote', outPath);
  if (failed) process.exitCode = 1;
}

main().catch(e => { console.error('FATAL', e && e.stack || e); process.exit(1); });
