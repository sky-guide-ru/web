import test from 'node:test';
import assert from 'node:assert/strict';
import { snowSeason, snowPref, snowOn, garlandOn, flakeCount, makeFlakes, SNOW_KEY, GARLAND_KEY } from '../src/snow.js';
import { writeLocalRaw } from '../src/storage.js';

const d = (y, m, day) => new Date(y, m - 1, day, 12);

test('сезон снега: с 1 декабря по 14 января', () => {
  assert.equal(snowSeason(d(2026, 11, 30)), null);
  assert.equal(snowSeason(d(2026, 12, 1)), 2026);
  assert.equal(snowSeason(d(2026, 12, 31)), 2026);
  assert.equal(snowSeason(d(2027, 1, 14)), 2026);
  assert.equal(snowSeason(d(2027, 1, 15)), null);
  assert.equal(snowSeason(d(2027, 7, 1)), null);
});

test('выбор человека действует только в своём сезоне', () => {
  writeLocalRaw(SNOW_KEY, 'off:2026');
  assert.equal(snowPref(2026), 'off');
  assert.equal(snowOn(d(2026, 12, 20)), false);
  assert.equal(snowPref(2027), 'auto'); // следующей зимой снег снова включится сам
  assert.equal(snowOn(d(2027, 12, 20)), true);
  writeLocalRaw(SNOW_KEY, 'on:2026');
  assert.equal(snowOn(d(2026, 12, 20)), true);
  assert.equal(snowOn(d(2027, 3, 1)), false); // вне сезона снега нет даже у включившего
  writeLocalRaw(SNOW_KEY, null);
  assert.equal(snowOn(d(2026, 12, 20)), true);
});

test('гирлянда выключается отдельно от снега и только на свой сезон', () => {
  writeLocalRaw(SNOW_KEY, 'off:2026');
  assert.equal(garlandOn(d(2026, 12, 20)), true); // снег выключен, гирлянда горит
  writeLocalRaw(GARLAND_KEY, 'off:2026');
  assert.equal(garlandOn(d(2026, 12, 20)), false);
  assert.equal(garlandOn(d(2027, 12, 20)), true);
  assert.equal(garlandOn(d(2027, 6, 1)), false);
  writeLocalRaw(SNOW_KEY, null); writeLocalRaw(GARLAND_KEY, null);
});

test('снежинок в меру, в облегчённом режиме — заметно меньше', () => {
  assert.equal(flakeCount(1440, 900, false), 93);
  assert.equal(flakeCount(3840, 2160, false), 120);
  assert.equal(flakeCount(390, 844, true), 24);
  assert.ok(flakeCount(1920, 1080, true) <= 28);
  const f = makeFlakes(400);
  assert.equal(f.length, 400);
  assert.ok(f.every(x => x.fall >= 11 && x.delay <= 0 && x.left <= 100 && 'abc'.includes(x.path) && [1, 2, 3].includes(x.shape) && x.size >= 7));
  for (const layer of ['far', 'mid', 'near']) assert.ok(f.some(x => x.layer === layer), layer);
  assert.ok(f.filter(x => x.layer === 'near').every(x => x.size >= 22));
});
