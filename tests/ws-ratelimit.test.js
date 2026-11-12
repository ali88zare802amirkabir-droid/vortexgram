// WS handshake rate-limit regression tests (security/ws-ratelimit-fix)
// Run: node --test tests/ws-ratelimit.test.js

const { test } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const WebSocket = require('ws');

const ROOT = path.join(__dirname, '..');
const PORT = 41995;
const BASE = 'http://127.0.0.1:' + PORT;
const BASE_WS = 'ws://127.0.0.1:' + PORT;

function startServer(env) {
  return spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    env: { ...process.env, DATABASE_URL: '', NODE_ENV: 'development', GROQ_API_KEYS_STR: '', ALLOW_DEV_OTP: '1', VX_HIDE_CODE: '0', VX_DISABLE_PHONE_AUTH: '0', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}
function waitForBanner(child, port, ms = 15000) {
  return new Promise((resolve, reject) => {
    const to = setTimeout(() => reject(new Error('server boot timeout')), ms);
    let acc = '';
    child.stdout.on('data', (d) => { acc += d.toString(); if (acc.includes('vortexgram on http://localhost:' + port)) { clearTimeout(to); resolve(); } });
    child.on('exit', (c) => reject(new Error('server exited early ' + c)));
    child.on('error', reject);
  });
}
async function api(method, pathname, token, body, headers = {}) {
  const h = { ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + pathname, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ct = r.headers.get('content-type') || '';
  let d = null;
  if (ct.includes('application/json')) { try { d = await r.json(); } catch {} } else { try { d = await r.text(); } catch {} }
  return { status: r.status, headers: r.headers, d };
}
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function wsOpenOnce(headers = {}) {
  return new Promise((resolve) => {
    const ws = new WebSocket(BASE_WS, { headers: { Origin: BASE, ...headers } });
    let done = false;
    const finish = (v) => { if (done) return; done = true; resolve(v); };
    ws.on('open', () => finish({ ok: true, ws }));
    ws.on('unexpected-response', (_req, res) => {
      const ra = res.headers['retry-after'];
      finish({ ok: false, status: res.statusCode, retryAfter: ra });
      try { ws.terminate(); } catch {}
    });
    ws.on('error', () => { /* unexpected-response or close will resolve */ });
    ws.on('close', () => { /* if not resolved, treat as failure */ setTimeout(() => finish({ ok: false, status: 0 }), 10); });
    setTimeout(() => { try { ws.terminate(); } catch {} finish({ ok: false, status: 0, timeout: true }); }, 5000);
  });
}
function wsConnectAuth(token, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(BASE_WS, { headers: { Origin: BASE, ...extraHeaders } });
    const to = setTimeout(() => { try { ws.terminate(); } catch {} reject(new Error('ws auth timeout')); }, 8000);
    ws.on('open', () => { ws.send(JSON.stringify({ type: 'auth', token })); });
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'ready' || msg.type === 'auth-ok') { clearTimeout(to); resolve(ws); }
      } catch {}
    });
    ws.on('unexpected-response', (_req, res) => { clearTimeout(to); reject(new Error('unexpected-response ' + res.statusCode)); });
    ws.on('error', (e) => { clearTimeout(to); reject(e); });
  });
}
function wsWait(ws, type, ms = 5000) {
  return new Promise((resolve) => {
    const to = setTimeout(() => resolve(null), ms);
    const h = (raw) => {
      try { const m = JSON.parse(raw.toString()); if (m.type === type) { clearTimeout(to); ws.off('message', h); resolve(m); } } catch {}
    };
    ws.on('message', h);
  });
}
function wsSend(ws, obj) { ws.send(JSON.stringify(obj)); }

async function withServer(env, run) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vx-wsrl-'));
  const dbFile = path.join(tmp, 'db.json');
  fs.writeFileSync(dbFile, JSON.stringify({ users: [], groups: [], messages: {}, pinned: {}, scheduled: [], renameRequests: [], messageDeletions: [], sessions: {} }));
  const child = startServer({ DB_FILE: dbFile, SESSIONS_FILE: path.join(tmp, 'sessions.json'), UPLOAD_DIR: path.join(tmp, 'uploads'), PORT: String(PORT), ...env });
  try {
    await waitForBanner(child, PORT);
    await run({ base: BASE, ws: BASE_WS, dbFile, tmp });
  } finally {
    try { child.kill(); } catch {}
    await sleep(100);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

test('ws-ratelimit: (الف) 10 consecutive normal WS connections succeed', async () => {
  await withServer({}, async () => {
    const sockets = [];
    try {
      for (let i = 0; i < 10; i++) {
        const r = await wsOpenOnce();
        assert.strictEqual(r.ok, true, 'handshake ' + i + ' should succeed');
        sockets.push(r.ws);
      }
      console.log('WS_NORMAL_10_OK', sockets.length);
    } finally {
      for (const ws of sockets) { try { ws.close(); } catch {} }
    }
  });
});

test('ws-ratelimit: (ب) 200 rapid attempts -> 429 with Retry-After, then reconnect after window', async () => {
  await withServer({ TRUST_PROXY: '1', WS_HANDSHAKE_WINDOW_MS: '2000', WS_HANDSHAKE_LIMIT: '30' }, async () => {
    const hdr = { 'X-Forwarded-For': '203.0.113.50' };
    const opened = [];
    let saw429 = null;
    let first429At = -1;
    const attempts = 200;
    // Fire attempts rapidly; close successful sockets to avoid concurrent-cap interference.
    const tasks = [];
    for (let i = 0; i < attempts; i++) {
      tasks.push((async (idx) => {
        const r = await wsOpenOnce(hdr);
        if (r.ok) {
          opened.push(r.ws);
          try { r.ws.close(); } catch {}
          return { idx, ok: true };
        }
        if (r.status === 429 && !saw429) { saw429 = r; first429At = idx; }
        return { idx, ok: false, status: r.status, retryAfter: r.retryAfter };
      })(i));
    }
    const results = await Promise.all(tasks);
    for (const ws of opened) { try { ws.close(); } catch {} }
    const okCount = results.filter(r => r.ok).length;
    const r429 = results.filter(r => r.status === 429);
    console.log('WS_RAPID_RESULTS', JSON.stringify({ attempts, okCount, count429: r429.length, first429At, retryAfter: saw429 ? saw429.retryAfter : null }));
    assert.ok(saw429, 'expected at least one 429 from rapid attempts');
    assert.strictEqual(saw429.status, 429, '429 status');
    assert.ok(saw429.retryAfter !== undefined && saw429.retryAfter !== null && String(saw429.retryAfter).length > 0, 'Retry-After header present');
    assert.ok(Number(saw429.retryAfter) >= 1, 'Retry-After >= 1');

    await sleep(2600);
    const after = await wsOpenOnce(hdr);
    console.log('WS_AFTER_WINDOW', JSON.stringify({ ok: after.ok, status: after.status || null }));
    assert.strictEqual(after.ok, true, 'connection succeeds again after window');
    try { after.ws.close(); } catch {}
  });
});

test('ws-ratelimit: (پ) normal login and message exchange between two users works', async () => {
  await withServer({}, async () => {
    const uA = 'wsrl_a_' + Date.now().toString(36);
    const uB = 'wsrl_b_' + Date.now().toString(36);
    const pw = 'Test12345!';
    const rA = await api('POST', '/api/register', null, { username: uA, password: pw, displayName: 'A' });
    const rB = await api('POST', '/api/register', null, { username: uB, password: pw, displayName: 'B' });
    assert.strictEqual(rA.status, 200, 'register A');
    assert.strictEqual(rB.status, 200, 'register B');
    assert.ok(rA.d && rA.d.token && rB.d && rB.d.token, 'tokens');

    const wsA = await wsConnectAuth(rA.d.token);
    const wsB = await wsConnectAuth(rB.d.token);
    try {
      const dmRoom = 'dm:' + [uA, uB].sort().join('|');
      const msgContent = 'ws-rl-msg-' + Date.now();
      wsSend(wsA, { type: 'message', roomId: dmRoom, kind: 'text', content: msgContent });
      const got = await wsWait(wsB, 'message', 6000);
      console.log('WS_MSG_EXCHANGE', JSON.stringify({ sentRoom: dmRoom, gotType: got && got.type, gotRoom: got && got.message && got.message.roomId, contentMatch: !!(got && got.message && got.message.content === msgContent) }));
      assert.ok(got, 'B receives message');
      assert.strictEqual(got.type, 'message', 'message type');
      assert.ok(got.message && got.message.content === msgContent, 'message content matches');
    } finally {
      try { wsA.close(); } catch {}
      try { wsB.close(); } catch {}
    }
  });
});
