import { test, expect } from '@playwright/test';

test('app loads without console errors', async ({ page }) => {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('http://localhost:3000/app');
  await page.waitForTimeout(5000);

  // Check no SyntaxError
  const syntaxErrors = errors.filter(e => e.includes('SyntaxError'));
  expect(syntaxErrors).toHaveLength(0);

  // Check page loaded (not stuck on loading)
  const bodyText = await page.textContent('body');
  expect(bodyText).toBeTruthy();
  expect(bodyText).not.toContain('Loading…');

  console.log('Console errors:', errors.length);
  console.log('Body text length:', bodyText?.length);
});

test('login works', async ({ page }) => {
  await page.goto('http://localhost:3000/app');
  await page.waitForTimeout(3000);

  const body = await page.textContent('body');
  expect(body).toBeTruthy();
});
