import { test, expect } from '@playwright/test';
import { prepare, ready } from './setup.mjs';
const sections = [['gear', 'gear'], ['acc', 'accessories'], ['petScore', 'pets'], ['extras', 'skills'], ['map', 'roadmap/map']];
for (const language of ['ru', 'en']) for (const [part, route] of sections) {
  test(`${language}: ${part} exposes a failed request and recovers with Retry`, async ({ page }) => {
    await ready(page); await prepare(page);
    let fail = true, requests = 0;
    await page.route(`**/api/part/${part}*`, async r => {
      requests++;
      if (fail) await r.fulfill({ status: 503, json: { error: 'Temporary upstream failure' } });
      else await r.continue();
    });
    await page.goto(`${language === 'en' ? '/en/' : '/'}#/${route}`);
    const alert = page.locator('.part-status[role="alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(language === 'en' ? 'Could not load this section.' : 'Не удалось загрузить данные раздела.');
    const retry = alert.getByRole('button', { name: language === 'en' ? 'Retry' : 'Повторить', exact: true });
    await expect(retry).toBeEnabled();
    fail = false; await retry.click();
    await expect.poll(() => requests).toBeGreaterThan(1);
    await expect(alert).toHaveCount(0);
    if (part === 'gear') await expect(page.locator('.worn')).toBeVisible();
  });
}

test('HTTP 200 status:error is retained and an online event retries it', async ({ page, context }) => {
  await ready(page); await prepare(page);
  let fail = true, requests = 0;
  await page.route('**/api/part/gear*', async r => {
    requests++;
    if (fail) await r.fulfill({ json: { status: 'error', error: 'Temporary profile failure' } });
    else await r.continue();
  });
  await page.goto('/#/gear');
  await expect(page.locator('.part-status[role="alert"]')).toBeVisible();
  fail = false;
  await context.setOffline(true); await context.setOffline(false);
  await expect(page.locator('.worn')).toBeVisible();
  await expect(page.locator('.part-status[role="alert"]')).toHaveCount(0);
  expect(requests).toBeGreaterThan(1);
});

test('STARTING responses still retry automatically without showing a permanent error', async ({ page }) => {
  await ready(page); await prepare(page); await page.clock.install();
  let requests = 0;
  await page.route('**/api/part/gear*', async r => {
    if (++requests === 1) await r.fulfill({ status: 503, json: { errorCode: 'STARTING', error: 'Starting' } });
    else await r.continue();
  });
  const failed = page.waitForResponse(r => r.url().includes('/api/part/gear') && r.status() === 503);
  await page.goto('/#/gear'); await failed; await page.waitForTimeout(100);
  await expect(page.locator('.part-status[role="alert"]')).toHaveCount(0);
  await page.clock.fastForward(5100);
  await expect(page.locator('.worn')).toBeVisible();
  expect(requests).toBeGreaterThan(1);
});

test('Pet Score errors remain visible even when the pet list is empty', async ({ page }) => {
  await ready(page); await prepare(page);
  await page.route('**/api/state*', async route => {
    const response = await route.fetch(), data = await response.json();
    if (data.member) data.member.pets = [];
    await route.fulfill({ response, json: data });
  });
  await page.route('**/api/part/petScore*', r => r.fulfill({ status: 503, json: { error: 'Temporary failure' } }));
  await page.goto('/#/pets');
  await expect(page.locator('.part-status[role="alert"]')).toBeVisible();
  await expect(page.locator('.part-status button')).toBeEnabled();
});

test('a refresh error keeps the last successful section content available', async ({ page }) => {
  await ready(page); await prepare(page);
  let generation = 0, fail = false;
  await page.route('**/api/state*', async route => {
    const response = await route.fetch(), data = await response.json();
    if (data.parts?.gear) { data.parts.gear = `test-generation-${generation}`; data.updatedAt = 1800000000000 + generation; }
    await route.fulfill({ response, json: data });
  });
  await page.route('**/api/part/gear*', r => fail ? r.fulfill({ status: 503, json: { error: 'Temporary failure' } }) : r.continue());
  await page.goto('/#/gear'); await expect(page.locator('.worn')).toBeVisible();
  generation = 1; fail = true;
  await page.getByRole('button', { name: 'Обновить', exact: true }).click();
  await expect(page.locator('.part-status[role="alert"]')).toBeVisible();
  await expect(page.locator('.worn')).toBeVisible();
  fail = false; await page.locator('.part-status button').click();
  await expect(page.locator('.part-status[role="alert"]')).toHaveCount(0);
  await expect(page.locator('.worn')).toBeVisible();
});
