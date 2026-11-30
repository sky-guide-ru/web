import { expect } from '@playwright/test';
export async function prepare(page, { invite = false, guest = false } = {}) {
  if (guest) await page.setExtraHTTPHeaders({ 'X-Forwarded-For': '203.0.113.7' });
  const latest = (await (await page.request.get('/api/news/latest')).json()).latest;
  await page.addInitScript(({ latest, invite }) => {
    if (latest) localStorage.setItem('sb-news-popup', latest);
    if (!invite) localStorage.setItem('sb-psurvey-ask', JSON.stringify({ asked: Date.now(), until: Date.now() + 86400000 }));
  }, { latest, invite });
  await page.route('**/v1/election*', async route => {
    const response = await route.fetch(), data = await response.json();
    const keys = [data.year, data.lastResult?.year].filter(Number.isFinite).flatMap(y => [`open-${y}`, `final-${y}`, `result-${y}`]);
    await page.evaluate(keys => { try { localStorage.setItem('sb-election-pop', JSON.stringify(keys)); } catch {} }, keys);
    await route.fulfill({ response });
  });
}
export async function ready(page) {
  await expect.poll(async () => (await (await page.request.get('/api/state')).json()).member != null, { timeout: 90_000 }).toBe(true);
}
