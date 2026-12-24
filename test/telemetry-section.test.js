import test from 'node:test';
import assert from 'node:assert/strict';
import { sectionOf } from '../src/telemetrySection.js';

test('раздел учёта: по # и по обычному адресу открытых разделов', () => {
  assert.equal(sectionOf('#/guides/mining', '/'), 'guides');
  assert.equal(sectionOf('#/money?x=1', '/'), 'money');
  assert.equal(sectionOf('', '/'), 'overview');
  assert.equal(sectionOf('', '/guides/hunting'), 'guides');
  assert.equal(sectionOf('', '/en/guides/hunting'), 'guides');
  assert.equal(sectionOf('', '/item/HYPERION'), 'wiki');
  assert.equal(sectionOf('', '/en/'), 'overview');
  assert.equal(sectionOf('', '/news'), 'news');
  assert.equal(sectionOf('#/skills', '/guides/mining'), 'skills'); // ушли с обычного адреса по ссылке
});

test('вкладка для подвисаний: только постоянные названия вкладок и id гайдов, ники и поиск — никогда', async () => {
  const { subsectionOf } = await import('../src/telemetrySection.js');
  assert.equal(subsectionOf('#/guides/hunting', '/'), 'guides/hunting');
  assert.equal(subsectionOf('#/guides/slayer-zombie?x=1', '/'), 'guides/slayer-zombie');
  assert.equal(subsectionOf('', '/guides/mining'), 'guides/mining');
  assert.equal(subsectionOf('', '/en/guides/mining'), 'guides/mining');
  assert.equal(subsectionOf('#/guides', '/'), 'guides');
  assert.equal(subsectionOf('#/roadmap/steps', '/'), 'roadmap/steps');
  assert.equal(subsectionOf('#/roadmap', '/'), 'roadmap/route', 'без вкладки в адресе открыта первая (useHashTab)');
  assert.equal(subsectionOf('#/roadmap/cat:slayer', '/'), 'roadmap/steps', 'ссылка на группу шагов открывает «Шаги»');
  assert.equal(subsectionOf('#/money/flips', '/'), 'money/flips');
  assert.equal(subsectionOf('#/money/whatever', '/'), 'money/methods');
  assert.equal(subsectionOf('#/stash/essence', '/'), 'stash/essence');
  assert.equal(subsectionOf('#/market/mine', '/'), 'market/mine');
  // Вторая часть адреса — данные человека: в учёт идёт только раздел
  assert.equal(subsectionOf('#/compare/Steve,Alex', '/'), 'compare');
  assert.equal(subsectionOf('#/wiki/HYPERION', '/'), 'wiki');
  assert.equal(subsectionOf('#/wiki/гиперион', '/'), 'wiki');
  assert.equal(subsectionOf('#/market/HYPERION', '/'), 'market');
  assert.equal(subsectionOf('', '/item/HYPERION'), 'wiki');
  assert.equal(subsectionOf('#/guides/Steve_123', '/'), 'guides');
  assert.equal(subsectionOf('#/overview', '/'), 'overview');
  assert.equal(subsectionOf('', '/'), 'overview');
});
