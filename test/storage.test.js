import test from 'node:test';
import assert from 'node:assert/strict';
import { readLocal, saveLocal } from '../src/storage.js';

test('storage defaults cover missing keys, denied reads/writes and denied property access', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => { if (original) Object.defineProperty(globalThis, 'localStorage', original); else delete globalThis.localStorage; });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => key === 'set' ? 'level' : null, setItem() {} } });
  assert.equal(readLocal('set', 'fallback'), 'level');
  assert.equal(readLocal('missing', 'fallback'), 'fallback');
  globalThis.localStorage.getItem = () => { throw new Error('SecurityError'); };
  globalThis.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal(readLocal('set', 'fallback'), 'fallback');
  assert.doesNotThrow(() => saveLocal('set', 'new value'));
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  assert.equal(readLocal('set', ''), 'new value', 'denied storage keeps the current tab usable');
  assert.doesNotThrow(() => saveLocal('set', 'new value'));
});
