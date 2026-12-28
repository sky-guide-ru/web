// Карточка King Talisman: отметки «с кем уже говорил», ближайший нужный король, готовый талисман (components/Kings.jsx)
import { test, expect } from '@playwright/test';
import { prepare, ready } from './setup.mjs';

const STEP = 20 * 60_000, EPOCH = 1560275700000;
const NAMES = ['Brammor', 'Emkam', 'Redros', 'Erren', 'Thormyr', 'Emmor', 'Grandan'];
const item = { id: 'KING_TALISMAN', name: 'King Talisman', rarity: 'COMMON', type: 'ACCESSORY', info: [], prices: {}, npc: 2000,
  loreRu: ['§7Accessory Power: §6+3', '', '§7Заказы (Commissions) дают §5+10 §7опыта HOTM.', '', '§8* Привязан к душе (Soulbound) *', '§7Работает в Accessory Bag!', '§f§lCOMMON ACCESSORY'],
  props: { salable: true, npc: 2000, tradeable: false, soulbound: 'SOLO', auctionable: false, bazaar: false, museum: false } };
const page0 = kings => ({ id: 'KING_TALISMAN', name: 'King Talisman', rarity: 'COMMON', kind: 'accessory', category: 'ACCESSORY', stage: 'early', branch: ['accessories'], role: [],
  soulbound: 'SOLO', tradeable: false, stats: [], gems: [], abilities: [], effects: [], requires: [], stars: null, upgradesTo: [], upgradesFrom: [], usedIn: [], usedInTotal: 0,
  ways: [{ kind: 'obtainment', count: 1, inputs: [], zone: 'Royal Palace', place: 'Dwarven Mines', coords: [{ x: 129, y: 196, z: 194, kind: 'npc' }], text: 'Награда за разговор со всеми Dwarven Kings (7): Dwarven Mines.' }], kings });

async function open(page, { owned = false, guest = false } = {}) {
  // очередь с текущего дня SkyBlock: сейчас король — Emkam, за ним по кругу
  const start = EPOCH + Math.floor((Date.now() - EPOCH) / STEP) * STEP;
  const kings = { names: NAMES, rebuy: { npc: 'Rusty', coins: 500000 }, start, step: STEP, order: Array.from({ length: 216 }, (_, i) => (i + 1) % 7).join('') };
  await page.route('**/v1/wiki/items/KING_TALISMAN*', r => r.fulfill({ json: page0(kings) }));
  await page.route('**/v1/wiki/items/KING_TALISMAN/upgrades*', r => r.fulfill({ status: 404, json: {} }));
  await page.route('**/api/item/KING_TALISMAN*', r => r.fulfill({ json: item }));
  await page.route('**/api/item/KING_TALISMAN/obtain*', r => r.fulfill({ json: { methods: [] } }));
  await page.route('**/api/item/KING_TALISMAN/upgrades*', r => r.fulfill({ json: { copies: [] } }));
  if (owned) await page.route('**/api/part/wiki*', async r => { const res = await r.fetch(), j = await res.json(); const d = j.data || j; d.owned = [...(d.owned || []), 'KING_TALISMAN']; await r.fulfill({ response: res, json: j }); });
  await page.addInitScript(() => history.replaceState({ item: 'KING_TALISMAN' }, ''));
  await page.goto(guest ? '/?player=Steve#/wiki' : '/#/wiki');
}
const shot = (page, info, name) => page.screenshot({ path: info.outputPath(`${name}.png`) });

test('отметка убирает короля из оставшихся, подсказывает ближайшего и переживает перезагрузку', async ({ page }, info) => {
  await ready(page); await prepare(page); await open(page);
  const box = page.locator('.wk-kings');
  await expect(box).toContainText('Осталось поговорить: 7 из 7');
  await expect(box).toContainText('Сейчас король — Emkam, с ним разговора ещё не было');
  await shot(page, info, 'kings-none');
  await box.getByLabel('Emkam').check();
  await box.getByLabel('Redros').check();
  await expect(box).toContainText('Осталось поговорить: 5 из 7');
  await expect(box).toContainText('Ближайший нужный — Erren');
  await expect(box.locator('.wk-king span')).toHaveText(NAMES);
  await shot(page, info, 'kings-some');
  await page.reload();
  await expect(box.getByLabel('Redros')).toBeChecked();
  for (const n of NAMES) await box.getByLabel(n).check();
  await expect(box).toContainText('Отмечены все семь королей');
  await box.getByRole('button', { name: 'Снять отметки' }).click();
  await expect(box).toContainText('Осталось поговорить: 7 из 7');
});

test('талисман уже есть — ни отметок, ни расписания', async ({ page }, info) => {
  await ready(page); await prepare(page); await open(page, { owned: true });
  await expect(page.locator('.wk-kings')).toContainText('King Talisman уже есть');
  await expect(page.locator('.wk-kings input')).toHaveCount(0);
  await shot(page, info, 'kings-owned');
});

test('телефон: гость отмечает в этом браузере, строки не шире экрана', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page); await prepare(page, { guest: true }); await open(page, { guest: true });
  const box = page.locator('.wk-kings');
  await box.getByLabel('Thormyr').check();
  await expect(box).toContainText('Отметки хранятся в этом браузере');
  await box.scrollIntoViewIfNeeded();
  await shot(page, info, 'kings-phone');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
