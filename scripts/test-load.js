'use strict';
const { chromium } = require('playwright');
const http = require('http');

async function main() {
  const browser = await chromium.launch({ headless: true });
  const PORT = 3000;
  // wait for server up
  await new Promise(r => setTimeout(r, 5000));
  const results = [];
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`http://localhost:${PORT}/api/health`);
      const status = res.statusCode;
      results.push({ url: '/api/health', status });
    } catch (e) { results.push({ url: '/api/health', error: String(e) }); }
  }
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`http://localhost:${PORT}/api/me`);
      results.push({ url: '/api/me', status: res.statusCode });
    } catch (e) {}
  }
  console.log(JSON.stringify(results, null, 2));
  await browser.close();
}

main();
