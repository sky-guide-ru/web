import { test, expect } from '@playwright/test';
import { prepare, ready } from './setup.mjs';

for (const language of ['ru', 'en']) test(`${language}: denied localStorage does not crash Market, Auction House or Pets`, async ({ page }) => {
  await ready(page); await prepare(page);
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('Storage denied', 'SecurityError'); } }));
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && /SecurityError/.test(message.text())) errors.push(message.text()); });
  const prefix = language === 'en' ? '/en/' : '/';
  await page.goto(prefix + '#/market');
  await expect(page.locator('.mk')).toBeVisible();
  await expect(page.locator('.page-error')).toHaveCount(0);
  await page.goto(prefix + '#/market/mine');
  await expect(page.locator('.page-error')).toHaveCount(0);
  await expect(page.locator('main')).toContainText('Auction House');
  await page.goto(prefix + '#/pets');
  await expect(page.locator('.pets-tools')).toBeVisible();
  expect(errors).toEqual([]);
});

for (const language of ['ru', 'en']) test(`${language}: page render failure leaves the shell alive and recovers on navigation or Retry`, async ({ page }) => {
  await ready(page); await prepare(page);
  let fail = true;
  await page.route('**/api/part/gear*', route => fail ? route.fulfill({ json: { status: 'ok', data: { worn: null } } }) : route.continue());
  const prefix = language === 'en' ? '/en/' : '/';
  await page.goto(prefix + '#/gear');
  const error = page.locator('.page-error');
  await expect(error).toContainText(language === 'en' ? 'Could not open this section.' : 'Не удалось открыть раздел.');
  await expect(page.locator('.topbar')).toBeVisible();
  await expect(page.locator('.sidebar nav')).toBeVisible();
  await error.locator('a[href="#/overview"]').click();
  await expect(page.locator('.next-step').first()).toBeVisible();
  await expect(error).toHaveCount(0);
  await page.goto(prefix + '#/gear');
  await expect(error).toBeVisible();
  fail = false;
  await error.getByRole('button', { name: language === 'en' ? 'Retry' : 'Повторить', exact: true }).click();
  await expect(page.locator('.worn')).toBeVisible();
  await expect(error).toHaveCount(0);
});
