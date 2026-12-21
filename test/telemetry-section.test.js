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
