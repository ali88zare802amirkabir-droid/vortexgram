import { test, expect, Page } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const SCREENS = [
  'group-info',
  'channel-info',
  'edit',
  'type',
  'permissions',
  'admin-rights',
  'administrators',
  'members',
  'add-members',
  'invite-links',
  'reactions',
  'recent-actions',
  'user-profile',
  'edit-contact',
  'settings-home',
  'edit-profile',
  'privacy',
  'notifications',
];

const VIEWPORTS = [
  { width: 390, height: 844, label: '390' },
  { width: 1440, height: 900, label: '1440' },
];

async function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

test.describe('Telegram Fidelity', () => {
  for (const screen of SCREENS) {
    for (const vp of VIEWPORTS) {
      test(`${screen} @ ${vp.label}`, async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto('/app?room=group:test&uid=1');
        await page.waitForTimeout(2000);

        // Set RTL
        await page.evaluate(() => {
          document.documentElement.setAttribute('dir', 'rtl');
          document.documentElement.setAttribute('lang', 'fa');
        });

        // Take screenshot
        const outDir = path.join('design-reference', 'out');
        await ensureDir(outDir);
        await page.screenshot({ path: path.join(outDir, `${screen}-${vp.label}.png`), fullPage: true });

        // Basic assertions
        // 1. No horizontal overflow
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
        expect(overflow).toBe(false);

        // 2. Top bar height (if exists)
        const topbar = await page.$('.tg-topbar, .conv-head, .ri-card .ri-close');
        if (topbar) {
          const box = await topbar.boundingBox();
          if (box) {
            expect(box.height).toBeGreaterThanOrEqual(50);
            expect(box.height).toBeLessThanOrEqual(62);
          }
        }

        // 3. Check no glass/blur/gradient on rows
        const violations = await page.evaluate(() => {
          const els = document.querySelectorAll('.tg-row, .tg-cell, .tg-btn, .tg-input, .tg-tab');
          const issues: string[] = [];
          els.forEach((el) => {
            const s = getComputedStyle(el);
            if (s.boxShadow !== 'none') issues.push(`box-shadow: ${s.boxShadow}`);
            if (s.backdropFilter !== 'none' && s.backdropFilter !== '') issues.push(`backdrop-filter: ${s.backdropFilter}`);
            const fw = parseInt(s.fontWeight);
            if (fw > 500) issues.push(`font-weight: ${fw}`);
          });
          return issues;
        });
        if (violations.length > 0) {
          console.log('Violations:', violations.slice(0, 10));
        }
        expect(violations.length).toBe(0);
      });
    }
  }
});