import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fairyWithMarks } from '../src/manualMarks.js';

test('Fairy mark overlay preserves informational sources without attributing the aggregate difference', () => {
  const sources = [{ key: 'fishing', total: 3 }, { key: 'catacombs', total: 8 }];
  const f = { collected: 276, max: 289, left: 13, listed: 271, otherSources: sources, otherTotal: 18,
    islands: [{ id: 'hub', total: 2, souls: [{ id: 'hub:36,66,-35', n: 2 }, { id: 'hub:38,67,-36', n: 3 }] }] };
  const marks = { 'hub:36,66,-35': true };
  const after = fairyWithMarks(f, marks);
  assert.equal(after.left, 13);
  assert.equal(after.otherSources, sources);
  assert.equal(after.marked, 1);
  assert.deepEqual(after.islands[0].souls.map(s => [s.id, s.n, s.marked]), [
    ['hub:36,66,-35', 2, true], ['hub:38,67,-36', 3, false],
  ]);
  assert.deepEqual(marks, { 'hub:36,66,-35': true });
  assert.ok(sources.every(s => !('found' in s) && !('status' in s)));
});
