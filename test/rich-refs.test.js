import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureLexicon, subscribe, splitRefs } from '../src/guides/globalRefs.js';

test('подсказки сравнивают полные названия до разбиения текста', async t => {
  const item = 'Uncommon Mining Growth Boost';
  const local = new Map([['Mining', 'skill'], ['Mining Speed', 'local-speed'], ['Dolphin', 'mob'], ['Miner Armor', 'armor']]);
  const ctx = { re: /\b(Mining Speed|Mining|Dolphin|Miner Armor)\b/gu, lookup: s => local.get(s) };
  const refs = (s, auto = true) => {
    const parts = splitRefs(s, ctx, auto);
    assert.equal(parts.map(p => p.text ?? p).join(''), s);
    return parts.filter(p => p.ref).map(p => [p.text, p.ref]);
  };
  assert.deepEqual(refs(item), [['Mining', 'skill']]);
  t.mock.method(globalThis, 'fetch', async () => Response.json({ phrases: {
    [item]: 'boost', Uncommon: 'rarity', Growth: 'book', Mining: 'global-skill',
    'Dolphin Pet': 'pet', 'Mining Speed': 'global-speed', Miner: 'miner', "Miner's Pick": 'pick',
  } }));
  await new Promise(resolve => {
    const off = subscribe(() => { off(); resolve(); });
    ensureLexicon();
  });
  assert.deepEqual(refs(`Цена ${item}, ${item}!`), [[item, 'boost'], [item, 'boost']]);
  assert.deepEqual(refs('Dolphin Pet, Mining Speed, Miner Armor'), [
    ['Dolphin Pet', 'pet'], ['Mining Speed', 'local-speed'], ['Miner Armor', 'armor'],
  ]);
  assert.deepEqual(refs('Uncommon, Mining. Growth!'), [['Uncommon', 'rarity'], ['Mining', 'skill'], ['Growth', 'book']]);
  assert.deepEqual(refs('Miner’s Pick'), [['Miner’s Pick', 'pick']]);
  assert.deepEqual(refs(item, false), [['Mining', 'skill']]);
  assert.deepEqual(splitRefs(item, null), [{ text: item, ref: 'boost', global: true }]);
});
