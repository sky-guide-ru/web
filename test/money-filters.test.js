import test from 'node:test';
import assert from 'node:assert/strict';
import { availGroup, methodState } from '../src/pages/moneyFilters.js';

const cases = [
  [{ available: true, ready: true, missing: [] }, 'now'],
  // Diana без лопаты: доступна по требованиям, но не готова — не «сейчас», а «с докупкой»
  [{ available: true, ready: false, missing: ['Ancestral Spade'], missingHard: 0 }, 'soft'],
  [{ available: true, ready: false, missing: ['a', 'b'], missingHard: 0 }, 'soft'],
  [{ available: false, ready: false, missing: ['Combat 24'], missingHard: 1 }, 'near'],
  [{ available: false, ready: false, missing: ['Combat 24', 'Spade'], missingHard: 1 }, 'near'],
  [{ available: false, ready: false, missing: ['a', 'b'], missingHard: 2 }, 'locked'],
  // закрыт неизвестным требованием (мэр не известен): списка нехватки нет, но это не «не хватает одного»
  [{ available: false, ready: false, missing: [], missingHard: 0 }, 'locked'],
  // ready без available не бывает «сейчас»
  [{ available: false, ready: true, missing: ['x'], missingHard: 1 }, 'near'],
];

test('«Доступны сейчас» — только готовые к старту (available и ready)', () => {
  for (const [mt, want] of cases) assert.equal(availGroup(mt), want, JSON.stringify(mt));
});

test('фильтр «Доступность» и значок карточки дают одно состояние', () => {
  for (const [mt] of cases) assert.equal(availGroup(mt), methodState(mt) === 'ready' ? 'now' : methodState(mt));
});
