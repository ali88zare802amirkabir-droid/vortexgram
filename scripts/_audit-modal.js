const { chromium } = require('playwright');
const BASE = 'http://localhost:3000';
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const c = await b.newContext({ viewport: { width: 1200, height: 800 }, locale: 'fa-IR', colorScheme: 'dark' });
  await c.addInitScript(() => { localStorage.setItem('vx_theme_pref', 'dark'); localStorage.setItem('vx_theme', 'night'); localStorage.setItem('vx_theme_auto', 'off'); });
  const p = await c.newPage();
  await p.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1500);
  const diag = await p.evaluate(() => {
    // create a modal element directly
    const ov = document.createElement('div'); ov.className = 'modal-ov open'; ov.style.zIndex = '1400';
    const m = document.createElement('div'); m.className = 'modal attach-preview-modal'; m.innerHTML = '<div class="modal-body"><textarea class="input" rows="2">x</textarea></div>';
    ov.appendChild(m); document.body.appendChild(ov);
    const cs = getComputedStyle(m); const ts = getComputedStyle(m.querySelector('textarea'));
    return {
      dataTheme: document.documentElement.getAttribute('data-theme'),
      modalBg: cs.backgroundColor,
      surfaceContainer: getComputedStyle(document.documentElement).getPropertyValue('--surface-container').trim(),
      textareaBg: ts.backgroundColor,
      textareaColor: ts.color,
      modalClass: m.className,
    };
  });
  console.log(JSON.stringify(diag, null, 2));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
