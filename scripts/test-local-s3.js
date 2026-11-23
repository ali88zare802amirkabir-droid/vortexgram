'use strict';
/** S3-compatible storage end-to-end: upload, Range/206, delete. Uses s3rver (MinIO-compatible local stand-in). */
const fs = require('fs'); const path = require('path'); const http = require('http');
const { spawn } = require('child_process'); const S3rver = require('s3rver');
const { S3Client, HeadObjectCommand } = require('@aws-sdk/client-s3');
const root = path.resolve(__dirname, '..');
const PORT = 3100; const BASE = 'http://127.0.0.1:' + PORT;
const S3DIR = path.join(root, '.tmp-s3data'); const BUCKET = 'vortexgram';
const results = [];
function rec(n, ok, a) { results.push({ n, ok }); console.log((ok ? '[PASS] ' : '[FAIL] ') + n + (a !== undefined ? ' ' + JSON.stringify(a).slice(0, 260) : '')); }
function req(method, p, body, token, extraHeaders) {
  return new Promise((res, rej) => {
    const u = new URL(BASE + p); const d = body ? JSON.stringify(body) : null;
    const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(extraHeaders || {}) };
    if (d) h['Content-Length'] = Buffer.byteLength(d);
    const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname + u.search, headers: h }, (x) => {
      const chunks = []; x.on('data', (c) => chunks.push(c)); x.on('end', () => {
        const buf = Buffer.concat(chunks); let j; try { j = JSON.parse(buf.toString()); } catch { j = buf.toString(); }
        res({ status: x.statusCode, headers: x.headers, json: j, raw: buf });
      });
    });
    r.on('error', rej); if (d) r.write(d); r.end();
  });
}
async function uploadMultipart(p, token, bytes, filename) {
  const fd = new FormData(); fd.append('file', new Blob([bytes], { type: 'image/png' }), filename);
  const r = await fetch(BASE + p, { method: 'POST', headers: { Authorization: 'Bearer ' + token, Origin: BASE }, body: fd });
  let j; try { j = await r.json(); } catch { j = {}; }
  return { status: r.status, json: j };
}
function waitBanner(child) {
  return new Promise((resolve, reject) => {
    let acc = ''; const to = setTimeout(() => reject(new Error('server boot timeout')), 20000);
    child.stdout.on('data', (d) => { acc += d.toString(); if (acc.includes('vortexgram on http://localhost:' + PORT)) { clearTimeout(to); resolve(); } });
    child.on('error', reject);
  });
}
(async () => {
  fs.mkdirSync(S3DIR, { recursive: true });
  const s3 = new S3rver({ address: '127.0.0.1', port: 9000, silent: true, directory: S3DIR, configureBuckets: [{ name: BUCKET }], vhostBuckets: false });
  await new Promise((res, rej) => s3.run((e) => e ? rej(e) : res()));
  rec('s3rver-running', true, { port: 9000, bucket: BUCKET });
  const env = { ...process.env, PORT: String(PORT), NODE_ENV: 'development', DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:55432/vortex_test', DB_FILE: '', R2_ACCOUNT_ID: 'minio', R2_ACCESS_KEY_ID: 'S3RVER', R2_SECRET_ACCESS_KEY: 'S3RVER', R2_BUCKET: BUCKET, R2_ENDPOINT: 'http://127.0.0.1:9000', R2_FORCE_PATH_STYLE: '1', R2_PUBLIC_BASE: '', ALLOW_DEV_OTP: '1', GROQ_API_KEYS_STR: '' };
  const child = spawn(process.execPath, [path.join(root, 'server.js')], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  const awss3 = new S3Client({ region: 'auto', endpoint: 'http://127.0.0.1:9000', forcePathStyle: true, credentials: { accessKeyId: 'S3RVER', secretAccessKey: 'S3RVER' } });
  try {
    await waitBanner(child); rec('app-boot-with-s3', true, {});
    const uname = 's3test' + Date.now().toString(36).slice(-6);
    const reg = await req('POST', '/api/register', { username: uname, password: 'Test12345!', displayName: 'آلیس S3' });
    rec('register', reg.status === 200, { status: reg.status });
    const token = reg.json.token;
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');
    const up = await uploadMultipart('/api/profile/avatar', token, PNG, 's3-test.png');
    rec('upload-avatar-to-s3', up.status === 200 && /\/uploads\//.test(up.json.avatar || ''), { status: up.status, avatar: up.json.avatar });
    const filename = path.basename(String(up.json.avatar || ''));
    const key = 'uploads/' + filename;
    let head = null; try { head = await awss3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key })); } catch (e) { head = null; }
    rec('object-exists-in-s3', !!head, { key, size: head && head.ContentLength });
    const range = await req('GET', '/uploads/' + filename, null, token, { Range: 'bytes=0-9' });
    rec('range-206', range.status === 206 && /^bytes 0-9\//.test(range.headers['content-range'] || ''), { status: range.status, cr: range.headers['content-range'], len: range.headers['content-length'] });
    await req('DELETE', '/api/profile/avatar', null, token);
    await new Promise(r => setTimeout(r, 400));
    let gone = false; try { await awss3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key })); } catch { gone = true; }
    rec('delete-object-from-s3', gone, { key });
  } catch (e) { rec('scenario', false, String(e && e.message).slice(0, 240)); }
  finally { child.kill(); try { await s3.close(); } catch {} }
  const pass = results.filter(r => r.ok).length;
  console.log('\nSUMMARY', pass, '/', results.length);
  fs.writeFileSync(path.join(root, 'docs/local-s3-results.json'), JSON.stringify({ pass, total: results.length, results, note: 's3rver used as local MinIO-compatible S3 server because Docker/MinIO binary unavailable in this environment' }, null, 2), 'utf8');
  if (pass !== results.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
