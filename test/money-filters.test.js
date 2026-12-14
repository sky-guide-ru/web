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

import { sessionsQuery } from '../src/pages/moneyFilters.js';
test('свои сессии уходят в расчёт суммами по способу за 30 дней', () => {
  const now = 100 * 24 * 3600_000;
  const list = [
    { m: 'gemstones', min: 40, c: 10e6, ts: now - 1000 },
    { m: 'gemstones', min: 50, c: 20e6, ts: now - 2000 },
    { m: 'diana', min: 45, c: -2000.4, ts: now - 3000 },
    { m: 'gemstones', min: 600, c: 1, ts: now - 31 * 24 * 3600_000 }, // старше 30 дней — не в счёт
  ];
  // число сессий не теряется при сложении: 4-е поле
  assert.equal(sessionsQuery(list, now), 'gemstones:90:30000000:2,diana:45:-2000:1');
  assert.equal(sessionsQuery([], now), '');
  // действия записаны только у части сессий: темп по ним (40 червей за 30 мин), переведённый на все 90 минут
  const acts = [{ m: 'scatha', min: 30, c: 5e6, a: 40, ts: now - 1 }, { m: 'scatha', min: 60, c: 9e6, ts: now - 2 }];
  assert.equal(sessionsQuery(acts, now), 'scatha:90:14000000:2:120');
  // меньше 30 минут с действиями — действий не шлём
  assert.equal(sessionsQuery([{ m: 'scatha', min: 20, c: 1, a: 9, ts: now - 1 }, { m: 'scatha', min: 60, c: 1, ts: now - 2 }], now), 'scatha:80:2:2');
});

import { parseCoins } from '../src/pages/moneyFilters.js';
test('монеты из поля «Заработал»: форматы игры и сокращения', () => {
  const ok = { '1,200,000': 1.2e6, '1.200.000': 1.2e6, '1 200 000': 1.2e6, '1,5m': 1.5e6, '12.5m': 12.5e6, '12.5к': 12500, '800k': 8e5, '1kk': 1e6, '1.5кк': 1.5e6, '-3m': -3e6, '+3m': 3e6, '2 млрд': 2e9, '350': 350 };
  for (const [t, v] of Object.entries(ok)) assert.equal(parseCoins(t), v, t);
  for (const t of ['', 'abc', '1..2', '3x']) assert.ok(Number.isNaN(parseCoins(t)), t);
});
