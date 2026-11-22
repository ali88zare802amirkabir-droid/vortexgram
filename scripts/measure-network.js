'use strict';
/** Three-mode LiveKit reachability: Node(no proxy) / Browser(system) / proxy detection. */
const dns = require('dns'); const net = require('net'); const tls = require('tls'); const https = require('https'); const crypto = require('crypto');
const { chromium } = require('playwright');
const HOST = 'meet-jdv715vs.livekit.cloud';
const out = { at: new Date().toISOString(), host: HOST };
function timed(fn) { const t = Date.now(); return Promise.resolve(fn()).then(v => ({ ms: Date.now() - t, ...v })).catch(e => ({ ms: Date.now() - t, error: e.code || e.message })); }
(async () => {
  // (پ) proxy detection first
  const envKeys = ['HTTPS_PROXY','https_proxy','HTTP_PROXY','http_proxy','ALL_PROXY','all_proxy','NO_PROXY','no_proxy'];
  out.proxyEnv = {}; for (const k of envKeys) if (process.env[k]) out.proxyEnv[k] = process.env[k];
  try { const cp = require('child_process'); out.winHttpProxy = cp.execSync('netsh winhttp show proxy', { encoding: 'utf8' }).trim().split(/\r?\n/).filter(Boolean); } catch (e) { out.winHttpProxy = ['unavailable']; }
  const realProxyKeys = Object.keys(out.proxyEnv).filter(k => /^(HTTPS_PROXY|https_proxy|HTTP_PROXY|http_proxy|ALL_PROXY|all_proxy)$/.test(k));
  const winProxyActive = (out.winHttpProxy || []).some(x => /Proxy Server\s*:\s*(?!Direct)/.test(x)) && !(out.winHttpProxy || []).some(x => /Direct access/.test(x));
  out.proxyDetected = realProxyKeys.length > 0 || winProxyActive;
  out.proxyNote = 'NO_PROXY is an exclusion list, not a proxy; WinHTTP reports direct access => no system proxy/VPN.';

  // (الف) Node with all proxy env vars removed for the measurement
  const saved = { ...process.env };
  for (const k of envKeys) delete process.env[k];
  out.nodeNoProxy = {};
  out.nodeNoProxy.dns = await timed(() => dns.promises.lookup(HOST, { all: true }).then(a => ({ addrs: a.map(x => x.address) })));
  out.nodeNoProxy.tcp443 = await timed(() => new Promise((res, rej) => { const s = net.connect({ host: HOST, port: 443 }); const to = setTimeout(() => { s.destroy(); rej(new Error('TIMEOUT')); }, 8000); s.on('connect', () => { clearTimeout(to); s.end(); res({ ok: true }); }); s.on('error', e => { clearTimeout(to); rej(e); }); }));
  out.nodeNoProxy.tls = await timed(() => new Promise((res, rej) => { const s = tls.connect({ host: HOST, port: 443, servername: HOST, timeout: 8000 }, () => { const r = { ok: true, authorized: s.authorized, protocol: s.getProtocol() }; s.end(); res(r); }); s.on('error', rej); s.on('timeout', () => { s.destroy(); rej(new Error('TIMEOUT')); }); }));
  out.nodeNoProxy.wss = await timed(() => new Promise((res, rej) => {
    const s = tls.connect({ host: HOST, port: 443, servername: HOST, timeout: 10000 }, () => {
      const key = crypto.randomBytes(16).toString('base64');
      s.write(['GET /rtc/v1/ws?access_token=probe HTTP/1.1', 'Host: ' + HOST, 'Upgrade: websocket', 'Connection: Upgrade', 'Sec-WebSocket-Key: ' + key, 'Sec-WebSocket-Version: 13', '', ''].join('\r\n'));
      let buf = ''; s.on('data', d => { buf += d.toString('utf8', 0, Math.min(d.length, 1024)); if (/HTTP\/1\.1/.test(buf)) { const status = parseInt(buf.split(' ')[1], 10); s.destroy(); res({ status, upgradeOnly: status === 401 ? 'server-reachable-upgrade-not-verified' : status === 101 ? 'upgrade-confirmed' : 'unexpected' }); } });
    });
    s.on('error', rej); s.on('timeout', () => { s.destroy(); rej(new Error('TIMEOUT')); });
  }));
  Object.assign(process.env, saved);

  // (ب) Browser with system proxy settings (Playwright inherits env/system)
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const p = await browser.newPage();
    out.browserSystem = await timed(async () => {
      await p.goto('about:blank');
      const r = await p.evaluate(async (h) => { const t0 = performance.now(); try { const res = await fetch('https://' + h + '/', { mode: 'no-cors' }); return { ok: true, type: res.type, ms: Math.round(performance.now() - t0) }; } catch (e) { return { error: String(e.message), ms: Math.round(performance.now() - t0) }; } }, HOST);
      return r;
    });
  } catch (e) { out.browserSystem = { error: e.message }; }
  finally { if (browser) await browser.close(); }
  require('fs').writeFileSync('docs/network-three-modes.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2).slice(0, 4000));
})().catch(e => { console.error(e); process.exit(1); });
