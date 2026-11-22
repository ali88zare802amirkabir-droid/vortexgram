'use strict';
/** Calls: real network + fake media, two contexts, lifecycle, race guards. */
const fs = require('fs'); const path = require('path'); const http = require('http');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const OUT = path.join('screenshots', 'calls-network');
const RUN = 'cn' + Date.now().toString(36).slice(-5);
const results = [];
function rec(n, p, a) { results.push({ name: n, pass: !!p, actual: a }); console.log(`[${p ? 'PASS' : 'FAIL'}] ${n}` + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 420) : '')); }
function req(method, p, body, token) { return new Promise((res, rej) => { const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null; const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) }; if (d) h['Content-Length'] = Buffer.byteLength(d); const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, x => { let b = ''; x.on('data', c => b += c); x.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } res({ status: x.statusCode, json: j }); }); }); r.on('error', rej); if (d) r.write(d); r.end(); }); }
async function snap(p, n) { fs.mkdirSync(OUT, { recursive: true }); try { await p.screenshot({ path: path.join(OUT, n), animations: 'disabled' }); } catch (e) {} }
async function mk(browser, tok, me) { const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, permissions: ['microphone', 'camera'], locale: 'fa-IR' }); await c.addInitScript(() => {
  window.__rtcStats = [];
  window.__pcsAll = [];
  try { const OriginalPC = window.RTCPeerConnection; const Wrapped = function(...args){ const pc = new OriginalPC(...args); window.__pcsAll.push(pc); return pc; }; Wrapped.prototype = OriginalPC.prototype; window.RTCPeerConnection = Wrapped; } catch(e){}
  try { const orig = RTCPeerConnection.prototype.getStats; RTCPeerConnection.prototype.getStats = function(){ const p = orig.apply(this, arguments); if (p && p.then) p.then(r => { try { window.__rtcStats.push(r); } catch(e){} }).catch(()=>{}); return p; }; } catch(e){}
});
await c.addInitScript(({ tok, me }) => { localStorage.setItem('ft_token', tok); localStorage.setItem('ft_me', JSON.stringify(me)); localStorage.setItem('ft_me_ts', String(Date.now())); localStorage.setItem('vx_pwa_dismissed', '1'); localStorage.setItem('vx_lk_debug', '1'); }, { tok, me }); const p = await c.newPage(); const logs = []; p.on('console', m => logs.push(m.type() + ':' + m.text())); p.on('pageerror', e => logs.push('pageerror:' + e.message)); await p.goto(BASE + '/index.html?lkdebug=1', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1500); return { c, p, logs }; }

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const A = await req('POST', '/api/register', { username: RUN + 'a', password: 'Test12345!', displayName: 'آلیس تماس' });
  const B = await req('POST', '/api/register', { username: RUN + 'b', password: 'Test12345!', displayName: 'باب تماس' });
  const room = 'dm:' + [A.json.me.username, B.json.me.username].sort().join('|');
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const cfg = (await req('GET', '/api/calls/config')).json;
  const a = await mk(browser, A.json.token, A.json.me);
  const b = await mk(browser, B.json.token, B.json.me);
  try {
    await a.p.evaluate(r => openRoom(r), room); await b.p.evaluate(r => openRoom(r), room); await a.p.waitForTimeout(400);
    rec('config-env', cfg.enabled === true && typeof cfg.iceServers === 'object' && typeof cfg.forceRelay === 'boolean', cfg);
    // JWT name from real profile
    const tok = await req('POST', '/api/calls/token', { room, other: B.json.me.username }, A.json.token);
    const payload = tok.json && tok.json.token ? JSON.parse(Buffer.from(tok.json.token.split('.')[1], 'base64url').toString()) : null;
    rec('token-real-name', !!payload && payload.name === 'آلیس تماس' && !/vortex dev/i.test(payload.name), { name: payload && payload.name });
    // start call
    await a.p.click('#conv-call'); await a.p.waitForTimeout(700);
    const callState = await a.p.evaluate(() => ({ phase: CALL.phase, active: CALL.active, connecting: CALL.connecting }));
    rec('state-machine-outgoing', ['connecting', 'connected'].includes(callState.phase) && callState.active, callState);
    await b.p.waitForTimeout(900);
    const incoming = await b.p.evaluate(() => ({ shown: !document.getElementById('call-incoming').classList.contains('hidden'), name: document.getElementById('call-incoming-name').textContent }));
    rec('incoming-recv', incoming.shown && incoming.name.length > 0, incoming);
    await snap(b.p, 'incoming.png');
    // accept
    await b.p.evaluate(() => { if (typeof acceptCall === 'function') acceptCall(); else document.getElementById('call-accept').click(); });
    await a.p.waitForTimeout(10000); await b.p.waitForTimeout(8000);
    const conn = await Promise.all([a.p.evaluate(() => ({ phase: CALL.phase, state: CALL.lc && CALL.lc.state, joined: CALL.peerJoined })), b.p.evaluate(() => ({ phase: CALL.phase, state: CALL.lc && CALL.lc.state, joined: CALL.peerJoined }))]);
    rec('two-context-connected', conn[0].state === 'connected' && conn[1].state === 'connected', conn);
    // getStats
    const pcInfo = await a.p.evaluate(() => ({ pcs: (window.__pcsAll || []).length }));
    console.log('PCINFO', JSON.stringify(pcInfo));
    await a.p.evaluate(async () => { for (const pc of (window.__pcsAll || [])) { try { const r = await pc.getStats(); window.__rtcStats.push(r); } catch (e) {} } await new Promise(r => setTimeout(r, 1200)); for (const pc of (window.__pcsAll || [])) { try { const r = await pc.getStats(); window.__rtcStats.push(r); } catch (e) {} } });
    const stats = await a.p.evaluate(() => { let rx = 0, tx = 0, reports = (window.__rtcStats || []).length; (window.__rtcStats || []).forEach(rep => { rep.forEach(r => { if (r.type === 'inbound-rtp') rx += (r.bytesReceived || 0); if (r.type === 'outbound-rtp') tx += (r.bytesSent || 0); }); }); return { rx, tx, reports }; });
    rec('media-stats', !!stats && (stats.rx > 0 || stats.tx > 0), stats);
const ice = await a.p.evaluate(() => { const t = new Set(); (window.__rtcStats || []).forEach(rep => rep.forEach(r => { if (r.type === 'local-candidate' && r.candidateType) t.add(r.candidateType); })); return [...t]; });
    rec('ice-candidates', ice.length > 0, ice);
    const net = await a.p.evaluate(async () => { const out = {}; for (const host of ['meet-jdv715vs.livekit.cloud']) { try { const t0 = performance.now(); const r = await fetch('https://' + host + '/', { mode: 'no-cors' }); out[host] = { ok: true, ms: Math.round(performance.now() - t0) }; } catch (e) { out[host] = { error: e.message }; } } return out; });
    rec('browser-network', Object.values(net).every(x => x.ok), net);
    await snap(a.p, 'connected.png');
    // debug events
    const dbg = a.logs.filter(x => x.includes('[CALL-DBG]')).map(x => x.replace(/^log:/, ''));
    rec('lifecycle-debug', dbg.some(x => /SignalConnected|connected/.test(x)) || dbg.length > 3, dbg.slice(0, 12));
    // double accept guard (after hangup, trigger accept twice while idle)
    await a.p.evaluate(() => endCall()); await b.p.evaluate(() => endCall()); await a.p.waitForTimeout(500);
    const guard = await a.p.evaluate(() => { const p0 = CALL.phase; if (typeof acceptCall === 'function') { acceptCall(); acceptCall(); } return { before: p0, after: CALL.phase, connecting: CALL.connecting }; });
    rec('double-accept-guard', guard.after === 'idle' && !guard.connecting, guard);
    // hangup during connecting: no WebSocket race error
    const race = await a.p.evaluate(async () => {
      try { await startCall('dummy-peer', 'dm:a|dummy-peer'); } catch (e) {}
      const during = CALL.phase; endCall(); await new Promise(r => setTimeout(r, 800));
      return { during, after: CALL.phase };
    });
    const raceErr = a.logs.some(x => /WebSocket is closed before the connection is established/.test(x));
    rec('no-ws-race', !raceErr && race.after !== 'connecting', { ...race, wsRaceError: raceErr });
    rec('console-clean', a.logs.filter(x => /^error:/.test(x) && !/favicon|404|403 \(Forbidden\)/.test(x)).length === 0, a.logs.filter(x => /^error:/.test(x)).slice(0, 4));
  } catch (e) { rec('scenario', false, String(e).slice(0, 300)); }
  finally {
    fs.writeFileSync('docs/calls-network-results.json', JSON.stringify({ at: new Date().toISOString(), results }, null, 2), 'utf8');
    console.log('SUMMARY', results.filter(r => r.pass).length, '/', results.length);
    await a.c.close(); await b.c.close(); await browser.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
