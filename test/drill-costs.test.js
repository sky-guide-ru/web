import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cheapestForgeCost } from '../src/guides/drillCosts.js';

test('drill price comparison includes a cheaper full forge chain', () => {
  const plan = { purchaseCost: 80, cost: 20, readyPrice: 60 };
  assert.equal(cheapestForgeCost(plan), 20);
  assert.ok(cheapestForgeCost(plan) < plan.readyPrice, 'ready-made must not be recommended over the cheaper chain');
});

test('drill price comparison includes cheaper purchased components', () => {
  assert.equal(cheapestForgeCost({ purchaseCost: 20, cost: 80 }), 20);
});

test('drill comparison distinguishes missing quotes from free routes', () => {
  assert.equal(cheapestForgeCost({ purchaseCost: null, cost: 30 }), 30);
  assert.equal(cheapestForgeCost({ purchaseCost: 30, cost: null }), 30);
  assert.equal(cheapestForgeCost({ purchaseCost: null, cost: null }), null);
  assert.equal(cheapestForgeCost({ purchaseCost: 30, cost: 0 }), 0);
  assert.equal(cheapestForgeCost({ purchaseCost: NaN, cost: undefined }), null);
});
