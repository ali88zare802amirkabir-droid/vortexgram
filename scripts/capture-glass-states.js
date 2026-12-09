/**
 * Captures the floating-glass chrome states for the parity report.
 *   node scripts/capture-glass-states.js [outDir]
 */
const { chromium } = require('D:/Projects/Vortex/messenger/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE_URL || 'http://localhost:3100';
const TOKENS = 'C:/Users/PC-ali/AppData/Local/Temp/opencode/seed-tokens.json';
const GLA = 'glaqrmsq';
const RID = 'dm:' + [GLA, 'sara_test'].sort().join('|');
const OUT = path.resolve(process.argv[2] || 'screenshots/parity-v436');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const tokens = JSON.parse(fs.readFileSync(TOKENS, 'utf8'));
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'fa-IR',
  });
  await ctx.addCookies([{ name: 'ft_sess', value: tokens[GLA], url: BASE }]);
  const page = await ctx.newPage();
  await page.goto(BASE + '/app');
  await page.evaluate((tk) => {
    localStorage.setItem('ft_token', tk);
    localStorage.setItem('ft_me_ts', String(Date.now()));
    localStorage.setItem('vx_theme', 'night');
    localStorage.setItem('vx_theme_pref', 'night');
    localStorage.setItem('vx_pwa_dismissed', '1');
  }, tokens[GLA]);
  await page.goto(BASE + '/app');
  await page.waitForTimeout(4000);
  await page.waitForFunction(() => typeof switchNav === 'function', null, { timeout: 30000 }).catch(() => {});
  const clean = () => page.evaluate(() => document.querySelectorAll('.pwa-banner').forEach((e) => e.remove()));
  const shot = (n) => page.screenshot({ path: path.join(OUT, n), animations: 'disabled' });

  await clean();
  await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'night'); switchNav('chats'); });
  await page.waitForTimeout(900);
  await shot('21_list_top_glass.png');
  await page.evaluate(() => { document.getElementById('cl-items').scrollTop = 240; });
  await page.waitForTimeout(500);
  await shot('22_list_scrolled_glass.png');

  await page.evaluate((r) => openRoom(r), RID);
  await page.waitForTimeout(2400);
  await page.evaluate(() => {
    const rid = state.room;
    const all = (state.rooms[rid] || {}).messages || [];
    const img = all.filter((m) => (m.kind === 'image' || m.kind === 'gif' || m.kind === 'video') && (m.url || m.src)).slice(-1)[0];
    const txt = all.filter((m) => m.kind === 'text').slice(-1)[0];
    state.pinned[rid] = [img && img.id, txt && txt.id].filter(Boolean);
    _pinIdx = 0;
    renderPinBar();
    const box = document.getElementById('messages');
    box.scrollTop = box.scrollHeight;
  });
  await page.waitForTimeout(600);
  await shot('23_thread_pinned_glass.png');

  await page.evaluate(() => {
    const ta = document.getElementById('composer-input');
    ta.value = 'سلام';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForTimeout(400);
  await shot('24_thread_typing_glass.png');

  await page.evaluate(() => {
    const box = document.getElementById('messages');
    box.scrollTop = Math.max(0, box.scrollTop - 1400);
    box.dispatchEvent(new Event('scroll'));
  });
  await page.waitForTimeout(600);
  await shot('25_thread_scroll_fab_glass.png');

  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'day'));
  await page.waitForTimeout(600);
  await shot('26_thread_day_glass.png');

  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'night');
    document.getElementById('composer').classList.add('rec-mode');
    document.getElementById('rec-inline').classList.remove('hidden');
  });
  await page.waitForTimeout(500);
  await shot('27_thread_recording_glass.png');

  await page.evaluate(() => {
    document.getElementById('composer').classList.remove('rec-mode');
    document.getElementById('rec-inline').classList.add('hidden');
  });
  await browser.close();
  console.log('captured to ' + OUT);
})();
