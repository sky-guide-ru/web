import test from 'node:test';
import assert from 'node:assert/strict';
import { adviceFacts } from '../src/components/adviceFacts.js';

test('факты советчика: строка вместо списка не роняет «Обзор»', () => {
  assert.deepEqual(adviceFacts(['a', 'b']), ['a', 'b']);
  assert.deepEqual(adviceFacts(undefined), []);
  assert.deepEqual(adviceFacts('один факт'), ['один факт']);
  assert.deepEqual(adviceFacts('["a"]\n["b"]'), ['a', 'b']);
  assert.deepEqual(adviceFacts('["a","b"]'), ['a', 'b']);
  assert.deepEqual(adviceFacts([null, 'x', '']), ['x']);
});
