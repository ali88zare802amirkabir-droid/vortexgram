'use strict';
/* Pixel-diff baseline vs current skin-store screenshots via canvas in Chrome. */
const fs = require('fs'); const path = require('path'); const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const BASE = path.join(root, 'screenshots', 'pixel-baseline'), CUR = path.join(root, 'screenshots', 'pixel-current');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await browser.newPage();
  const out = {};
  for (const tag of ['1440', '390']) {
    const a = fs.readFileSync(path.join(BASE, 'store-' + tag + '.png')).toString('base64');
    const b = fs.readFileSync(path.join(CUR, 'store-' + tag + '.png')).toString('base64');
    const r = await p.evaluate(async ({ a, b }) => {
      const load = async (s) => { const bin = atob(s); const arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); return await createImageBitmap(new Blob([arr], { type: 'image/png' })); };
      const ia = await load(a), ib = await load(b);
      const w = Math.min(ia.width, ib.width), h = Math.min(ia.height, ib.height);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d');
      cx.drawImage(ia, 0, 0); const A = cx.getImageData(0, 0, w, h).data;
      cx.clearRect(0, 0, w, h); cx.drawImage(ib, 0, 0); const B = cx.getImageData(0, 0, w, h).data;
      let diff = 0, minx = w, miny = h, maxx = -1, maxy = -1;
      const rows = new Map();
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) + Math.abs(A[i + 3] - B[i + 3]) > 24) {
          diff++; if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
          rows.set(y, (rows.get(y) || 0) + 1);
        }
      }
      const top = [...rows.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([y, n]) => ({ y, changed: n }));
      return { size: [w, h], changedPixels: diff, pct: +(diff / (w * h) * 100).toFixed(3), bbox: maxx < 0 ? null : [minx, miny, maxx, maxy], topRows: top };
    }, { a, b });
    out[tag] = r; console.log(tag, JSON.stringify(r));
  }
  fs.writeFileSync(path.join(root, 'docs', 'store-pixel-diff.json'), JSON.stringify(out, null, 2), 'utf8');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
