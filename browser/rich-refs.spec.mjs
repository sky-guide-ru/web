import { test, expect } from '@playwright/test';
import { prepare, ready } from './setup.mjs';

for (const lang of ['ru', 'en']) {
  test(`${lang}: a local skill inside an item name does not split the news link`, async ({ page }) => {
    await ready(page);
    await prepare(page);
    const name = 'Uncommon Mining Growth Boost', id = 'PET_ITEM_MINING_SKILL_BOOST_UNCOMMON';
    const ref = 'i:' + id, skill = 't:skill_mining';
    const refs = { phrases: { Mining: skill }, data: { [skill]: { kind: 'skill', title: 'Mining' } } };
    const post = { id: 'test', stage: 'live', title: 'SkyBlock', date: '2026-12-15', lead: name, top: ['[Mining](guides/mining) /warp hub'] };
    await page.route('**/api/news', r => r.fulfill({ json: { refs, entries: [], hypixel: [post] } }));
    await page.route('**/api/refs/lexicon', r => r.fulfill({ json: { ready: true, phrases: { [name]: ref, Mining: skill, Growth: 'i:GROWTH;7' } } }));
    await page.route('**/api/refs/data?*', r => r.fulfill({ json: { [ref]: { kind: 'item', id, name } } }));
    await page.goto((lang === 'en' ? '/en/' : '/') + '#/news/hypixel');
    const article = page.locator('#hn-test');
    await expect(article.locator('a.news-link')).toHaveAttribute('href', '#/guides/mining');
    await expect(article.locator('code').first()).toContainText('/warp hub');
    const link = article.locator('.hn-lead .gref');
    await expect(link).toHaveText([name]);
    await link.hover();
    await expect(page.locator('.gref-tip-head b')).toHaveText(name);
    await link.click();
    await expect.poll(() => page.evaluate(() => history.state?.item)).toBe(id);
  });
}
