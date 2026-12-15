import test from 'node:test';
import assert from 'node:assert/strict';
import { chestCostKind, sortChests, chestKey, provDates } from '../src/chests.js';

test('цена сундука: нет данных, бесплатно только при подтверждённом нуле', () => {
  assert.equal(chestCostKind(null), 'unknown');
  assert.equal(chestCostKind(undefined), 'unknown');
  assert.equal(chestCostKind(0), 'free');
  assert.equal(chestCostKind(1250000), 'paid');
});

test('сундуки: первый — с наибольшим базовым шансом, без шанса — в конце', () => {
  const list = [{ chest: 'Diamond Chest', chance: 0.005 }, { chest: 'Wood Chest' }, { chest: 'Obsidian Chest', chance: 0.04 }];
  assert.deepEqual(sortChests(list).map(c => c.chest), ['Obsidian Chest', 'Diamond Chest', 'Wood Chest']);
  assert.deepEqual(sortChests(null), []);
  assert.equal(chestKey('Obsidian Chest'), 'Obsidian');
});

test('даты: выгрузка, сверка и пересборка раздельно; без записи о сверке verified = null', () => {
  assert.deepEqual(provDates({ dataAt: 1, verifiedAt: '2026-12-15', builtAt: 3 }), { exported: 1, verified: '2026-12-15', built: 3 });
  assert.equal(provDates({ dataAt: 1, builtAt: 3 }).verified, null);
  assert.deepEqual(provDates(null), { exported: null, verified: null, built: null });
});
