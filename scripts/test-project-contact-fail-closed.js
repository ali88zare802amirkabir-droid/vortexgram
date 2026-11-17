'use strict';
/**
 * Step 0 (privacy hardening): projectContactFor must be fail-closed when canAccess throws.
 * Uses VX_TEST_CANACCESS_THROW env hook in server.js to force canAccess exception for a specific DM room.
 * Run: node scripts/test-project-contact-fail-closed.js
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const WebSocket = require('ws');
const http = require('http');

const ROOT = path.join(__dirname, '..');
const PORT = 41997;
const BASE = 'http://127.0.0.1:' + PORT;
const WS = 'ws://127.0.0.1:' + PORT;

function req(method, urlPath, body, token) {
  return new Promise((resolve, reject) => {
    const u = new URL(BASE + urlPath);
    const data = body ? JSON.stringify(body) : null;
    const opts = { method, hostname: u.hostname, port: u.port, path: u.pathname + u.search, headers: { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) } };
    if (data) opts.headers['Content-Length'] = Buffer.byteLength(data);
    const r = http.request(opts, (res) => { let buf = ''; res.on('data', c => buf += c); res.on('end', () => { let j; try { j = JSON.parse(buf); } catch { j = buf; } resolve({ status: res.statusCode, json: j, raw: buf }); }); });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function startServer(env) {
  return spawn(process.execPath, [path.join(ROOT, 'server.js')], { env: { ...process.env, DATABASE_URL: '', NODE_ENV: 'development', GROQ_API_KEYS_STR: '', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
}
function waitFor(child, port, ms = 15000) {
  return new Promise((resolve, reject) => {
    const to = setTimeout(() => reject(new Error('boot timeout')), ms);
    let acc = '';
    child.stdout.on('data', d => { acc += d.toString(); if (acc.includes('vortexgram on http://localhost:' + port)) { clearTimeout(to); resolve(); } });
    child.stderr.on('data', d => { acc += d.toString(); });
    child.on('exit', c => reject(new Error('exit ' + c + ' ' + acc.slice(-400))));
  });
}
function wsConnect(token) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS, { headers: { Origin: BASE } });
    const to = setTimeout(() => { try { ws.terminate(); } catch {} reject(new Error('ws timeout')); }, 8000);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'auth', token })));
    ws.on('message', raw => { try { const m = JSON.parse(raw.toString()); if (m.type === 'ready' || m.type === 'auth-ok') { clearTimeout(to); resolve(ws); } } catch {} });
    ws.on('unexpected-response', (_, res) => { clearTimeout(to); reject(new Error('unexpected ' + res.statusCode)); });
    ws.on('error', e => { clearTimeout(to); reject(e); });
  });
}
function wsWait(ws, pred, ms = 7000) {
  return new Promise(resolve => {
    const to = setTimeout(() => { ws.off('message', h); resolve(null); }, ms);
    function h(raw) { try { const m = JSON.parse(raw.toString()); if (pred(m)) { clearTimeout(to); ws.off('message', h); resolve(m); } } catch {} }
    ws.on('message', h);
  });
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vx-pcf-'));
  const dbFile = path.join(tmp, 'db.json');
  fs.writeFileSync(dbFile, JSON.stringify({ users: [], groups: [], messages: {}, pinned: {}, scheduled: [], renameRequests: [], messageDeletions: [], sessions: {} }));
  const roomId = 'dm:pcfa|pcfb';
  const child = startServer({ DB_FILE: dbFile, SESSIONS_FILE: path.join(tmp, 'sessions.json'), UPLOAD_DIR: path.join(tmp, 'uploads'), PORT: String(PORT), VX_TEST_CANACCESS_THROW: roomId });
  let pass = false, detail = {};
  try {
    await waitFor(child, PORT);
    const a = await req('POST', '/api/register', { username: 'pcfa', password: 'Test12345!', displayName: 'A' });
    const b = await req('POST', '/api/register', { username: 'pcfb', password: 'Test12345!', displayName: 'B' });
    if (a.status >= 400 || b.status >= 400) throw new Error('register failed ' + a.status + ' ' + b.status + ' ' + JSON.stringify(a.json) + ' ' + JSON.stringify(b.json));
    const aTok = a.json.token || a.json.accessToken;
    const bTok = b.json.token || b.json.accessToken;
    const wsA = await wsConnect(aTok);
    const wsB = await wsConnect(bTok);
    wsA.send(JSON.stringify({ type: 'message', roomId, kind: 'contact', contact: { username: 'pcfb', name: 'B Contact' }, content: 'B Contact' }));
    const msgA = await wsWait(wsA, m => m.type === 'message' && m.message && m.message.kind === 'contact');
    const msgB = await wsWait(wsB, m => m.type === 'message' && m.message && m.message.kind === 'contact');
    const canOpenA = msgA && msgA.message && msgA.message.contact ? msgA.message.contact.canOpen : undefined;
    const canOpenB = msgB && msgB.message && msgB.message.contact ? msgB.message.contact.canOpen : undefined;
    detail = { canOpenA, canOpenB, gotA: !!msgA, gotB: !!msgB, contactA: msgA && msgA.message && msgA.message.contact, contactB: msgB && msgB.message && msgB.message.contact };
    // Fail-closed: when canAccess throws during projection, canOpen must be false (for at least the projected view(s) that hit the throw).
    pass = (canOpenA === false) || (canOpenB === false);
    try { wsA.close(); wsB.close(); } catch {}
  } finally {
    try { child.kill(); } catch {}
    await sleep(150);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
  console.log(JSON.stringify({ pass, detail }, null, 2));
  if (!pass) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
