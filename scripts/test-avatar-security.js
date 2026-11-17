'use strict';
/**
 * Security regression tests for profile avatar upload/delete (post-review hardening).
 * Run: node scripts/test-avatar-security.js
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const results = [];
function rec(name, pass, actual) { results.push({ name, pass: !!pass, actual }); console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}${actual ? ' ' + JSON.stringify(actual) : ''}`); }
function multipart(filename, mimeType, bytes) {
  const boundary = '----vx' + Math.random().toString(16).slice(2);
  const head = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mimeType}\r\n\r\n`);
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return { boundary, body: Buffer.concat([head, bytes, tail]) };
}
function raw(method, urlPath, { token, boundary, body } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(BASE + urlPath);
    const headers = { Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) };
    if (body) { headers['Content-Type'] = 'multipart/form-data; boundary=' + boundary; headers['Content-Length'] = body.length; }
    const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers }, (res) => {
      let buf = ''; res.on('data', c => buf += c); res.on('end', () => { let j; try { j = JSON.parse(buf); } catch { j = buf; } resolve({ status: res.statusCode, json: j }); });
    });
    r.on('error', reject); if (body) r.write(body); r.end();
  });
}
function api(method, urlPath, body, token) {
  return new Promise((resolve, reject) => {
    const u = new URL(BASE + urlPath); const d = body ? JSON.stringify(body) : null;
    const h = { 'Content-Type': 'application/json', Origin: BASE, ...(token ? { Authorization: 'Bearer ' + token } : {}) };
    if (d) h['Content-Length'] = Buffer.byteLength(d);
    const r = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname, headers: h }, (res) => { let b='';res.on('data',c=>b+=c);res.on('end',()=>{let j;try{j=JSON.parse(b)}catch{j=b}resolve({status:res.statusCode,json:j})})});
    r.on('error', reject); if (d) r.write(d); r.end();
  });
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');
(async () => {
  const run = 'as' + Date.now().toString(36).slice(-5);
  const reg = await api('POST', '/api/register', { username: run, password: 'Test12345!', displayName: run });
  const tok = reg.json.token;
  // 1) auth required on POST
  let x = multipart('a.png', 'image/png', PNG);
  let r = await raw('POST', '/api/profile/avatar', { boundary: x.boundary, body: x.body });
  rec('POST avatar requires auth', r.status === 401, { status: r.status });
  // 2) invalid MIME rejected
  x = multipart('a.txt', 'text/plain', Buffer.from('hello'));
  r = await raw('POST', '/api/profile/avatar', { token: tok, boundary: x.boundary, body: x.body });
  rec('POST avatar rejects disallowed MIME', r.status === 400, { status: r.status, json: r.json });
  // 3) fake magic bytes (text declared as png) rejected
  x = multipart('a.png', 'image/png', Buffer.from('not a png at all, just text .....................'));
  r = await raw('POST', '/api/profile/avatar', { token: tok, boundary: x.boundary, body: x.body });
  rec('POST avatar rejects fake magic bytes', r.status === 400, { status: r.status, json: r.json });
  // 4) oversize rejected (>5MB)
  x = multipart('big.png', 'image/png', Buffer.concat([PNG, Buffer.alloc(6 * 1024 * 1024, 0)]));
  r = await raw('POST', '/api/profile/avatar', { token: tok, boundary: x.boundary, body: x.body });
  rec('POST avatar rejects >5MB', r.status >= 400, { status: r.status });
  // 5) valid upload succeeds, returns safe /uploads/ name
  x = multipart('../../../evil.png', 'image/png', PNG);
  r = await raw('POST', '/api/profile/avatar', { token: tok, boundary: x.boundary, body: x.body });
  const url = r.json && r.json.avatar ? r.json.avatar : null;
  const safeName = !!url && /^\/uploads\/[\w.-]+$/.test(url) && !url.includes('..');
  rec('POST avatar stores safe generated filename', r.status === 200 && safeName, { status: r.status, url });
  // 6) DELETE requires auth
  r = await raw('DELETE', '/api/profile/avatar', {});
  rec('DELETE avatar requires auth', r.status === 401, { status: r.status });
  // 7) DELETE clears field + removes file from disk when unreferenced
  const uploadDir = path.join(__dirname, '..', 'public', 'uploads');
  const fileOnDisk = url ? path.join(uploadDir, path.basename(url)) : null;
  const existedBefore = fileOnDisk ? fs.existsSync(fileOnDisk) : false;
  r = await raw('DELETE', '/api/profile/avatar', { token: tok });
  const cleared = r.status === 200 && r.json && r.json.avatar === null && (!fileOnDisk || !fs.existsSync(fileOnDisk));
  rec('DELETE avatar clears field and removes file', cleared, { status: r.status, json: r.json, existedBefore, fileStillExists: fileOnDisk ? fs.existsSync(fileOnDisk) : null });
  const summary = { total: results.length, passed: results.filter(x=>x.pass).length, failed: results.filter(x=>!x.pass).length, results };
  fs.writeFileSync(path.join('docs', 'avatar-security-results.json'), JSON.stringify(summary, null, 2), 'utf8');
  console.log('SUMMARY', summary.passed, '/', summary.total);
  if (summary.failed) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
