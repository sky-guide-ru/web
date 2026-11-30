import { test, expect } from '@playwright/test';
import { prepare, ready } from './setup.mjs';

test('invitation waits for feedback and native dialogs; Escape preserves the lower draft', async ({ page }) => {
  await ready(page); await prepare(page, { invite: true, guest: true });
  await page.clock.install();
  const checked = page.waitForResponse(r => r.url().includes('/api/progress-survey?') && r.url().includes('check=1'));
  await page.goto('/?player=Steve#/overview'); await checked;
  await expect(page.locator('.next-step').first()).toBeVisible();
  await page.getByRole('button', { name: 'Сообщить об ошибке', exact: true }).first().click();
  await page.locator('.fb-text').fill('Unsent regression draft');
  await page.clock.fastForward(16000);
  await expect(page.locator('.psv-invite-bg')).toHaveCount(0);
  await expect(page.locator('.fb-text')).toBeFocused();
  await expect(page.locator('.fb-text')).toHaveValue('Unsent regression draft');
  // A real native top-layer dialog must consume Escape before the feedback window below it.
  await page.evaluate(() => { const d = document.createElement('dialog'); d.id = 'native-dialog'; d.textContent = 'Upper dialog'; document.body.append(d); d.showModal(); });
  await page.keyboard.press('Escape');
  await expect(page.locator('#native-dialog')).not.toHaveAttribute('open', '');
  await expect(page.locator('.fb-text')).toHaveValue('Unsent regression draft');
  await expect(page.locator('.psv-invite-bg')).toHaveCount(0);
  // After the lower dialog is deliberately closed, show the already-due invitation without another 15s wait.
  await page.locator('.fb-modal .modal-x').click();
  await expect(page.locator('.psv-invite-bg')).toBeVisible();
  await page.evaluate(() => document.querySelector('#native-dialog').showModal());
  await page.keyboard.press('Escape');
  await expect(page.locator('.psv-invite-bg')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.psv-invite-bg')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sb-psurvey-ask')).until > Date.now())).toBe(true);
});

test('mobile sheet postpones invitation; inert closed sheet does not postpone it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page); await prepare(page, { invite: true, guest: true });
  await page.clock.install();
  const checked = page.waitForResponse(r => r.url().includes('/api/progress-survey?') && r.url().includes('check=1'));
  await page.goto('/?player=Steve#/overview'); await checked;
  await page.locator('.bn-more').click();
  await expect(page.locator('.more-sheet')).toHaveClass(/open/);
  await expect(page.locator('.more-sheet')).toBeInViewport();
  await page.clock.fastForward(16000);
  await expect(page.locator('.psv-invite-bg')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.more-sheet')).not.toHaveClass(/open/);
  await expect(page.locator('.psv-invite-bg')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.psv-invite-bg')).toHaveCount(0);
});
