import test from 'node:test';
import assert from 'node:assert/strict';
import { availGroup } from '../src/pages/moneyFilters.js';

test('«Доступны сейчас» — только готовые к старту (available и ready)', () => {
  assert.equal(availGroup({ available: true, ready: true, missing: [] }), 'now');
  // Diana без лопаты: доступна по требованиям, но не готова — не «сейчас»
  assert.equal(availGroup({ available: true, ready: false, missing: ['Ancestral Spade'], missingHard: 0 }), 'near');
  assert.equal(availGroup({ available: false, ready: false, missing: ['Combat 24'], missingHard: 1 }), 'near');
  assert.equal(availGroup({ available: false, ready: false, missing: ['a', 'b'], missingHard: 2 }), 'locked');
  assert.equal(availGroup({ available: true, ready: false, missing: ['a', 'b'], missingHard: 0 }), 'locked');
});
