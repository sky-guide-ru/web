import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fairyWithMarks } from '../src/manualMarks.js';
import { flattenStorage, restoreStorage } from '../src/accountCodec.js';

const sources = [
  { key: 'fishing', total: 3, souls: [{ id: 'extra:fishing:treasure-2' }, { id: 'extra:fishing:treasure-9' }, { id: 'extra:fishing:treasure-24' }] },
  { key: 'catacombs', total: 1, souls: [{ id: 'extra:catacombs:diagonal' }] },
];
const f = { collected: 276, max: 289, left: 13, listed: 271, otherSources: sources, otherTotal: 4,
  islands: [{ id: 'hub', total: 2, souls: [{ id: 'hub:36,66,-35', n: 2 }, { id: 'hub:38,67,-36', n: 3 }] }] };

test('Fairy overlay counts explicit extra marks, preserves island IDs/numbers and does not infer the rest', () => {
  const marks = { 'hub:36,66,-35': true, 'extra:fishing:treasure-2': true, 'extra:catacombs:diagonal': false, 'extra:unknown': true };
  const before = structuredClone(marks);
  const after = fairyWithMarks(f, marks);
  assert.equal(after.left, 13);
  assert.equal(after.marked, 2);
  assert.equal(after.otherMarked, 1);
  assert.equal(after.otherFound, 1);
  assert.equal(after.otherSources[0].found, 1);
  assert.equal(after.otherSources[1].found, 0);
  assert.deepEqual(after.islands[0].souls.map(s => [s.id, s.n, s.marked]), [
    ['hub:36,66,-35', 2, true], ['hub:38,67,-36', 3, false],
  ]);
  assert.deepEqual(marks, before);
  assert.ok(!sources[0].souls[0].marked, 'input guide is not mutated');
  assert.equal(fairyWithMarks(f, { ...marks, 'extra:fishing:treasure-2': false }).otherFound, 0);
});

test('A complete aggregate confirms extras but a partial one never attributes them to a source', () => {
  assert.equal(fairyWithMarks(f, {}).otherFound, 0);
  const all = fairyWithMarks({ ...f, collected: 289 }, {});
  assert.equal(all.otherFound, 4);
  assert.equal(all.marked, 0);
  assert.equal(all.unmarkedFound, 0);
  assert.equal(fairyWithMarks({ ...f, otherSources: undefined }, {}).otherFound, 0, 'old core responses remain supported');
});

test('Existing preference codec preserves old and extra Fairy marks across profiles and imports', () => {
  const first = 'profile/' + 'a'.repeat(32) + '/sb-fairy-marks';
  const second = 'profile/' + 'b'.repeat(32) + '/sb-fairy-marks';
  const old = { 'hub:36,66,-35': true, 'hub:38,67,-36': false };
  const extra = { 'extra:fishing:treasure-2': true, 'extra:catacombs:diagonal': true };
  const entries = { ...flattenStorage(first, JSON.stringify({ ...old, ...extra })), ...flattenStorage(second, JSON.stringify({ 'extra:grotto:first': true })) };
  assert.deepEqual(JSON.parse(restoreStorage(first, entries)), { ...old, ...extra });
  assert.deepEqual(JSON.parse(restoreStorage(second, entries)), { 'extra:grotto:first': true });
  const merged = { ...flattenStorage(first, JSON.stringify(old)), ...flattenStorage(first, JSON.stringify(extra)) };
  assert.deepEqual(JSON.parse(restoreStorage(first, merged)), { ...old, ...extra });
});
