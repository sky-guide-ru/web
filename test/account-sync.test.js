import test from 'node:test';
import assert from 'node:assert/strict';
import { flattenStorage, restoreStorage, favoriteList } from '../src/accountCodec.js';
import { fairyWithMarks, riftWithMarks, kingsWithMarks } from '../src/manualMarks.js';

test('imports merge nested marks and favorites without duplicates; removals remain tombstones', () => {
  const prefix = 'global/sb-favorites';
  const a = flattenStorage(prefix, JSON.stringify([{ player: 'Steve', profile: 'Apple' }]));
  const b = flattenStorage(prefix, JSON.stringify([{ player: 'steve', profile: 'apple' }, { player: 'Other', profile: 'Pear' }]));
  const merged = { ...b, ...a };
  assert.equal(JSON.parse(restoreStorage(prefix, merged)).length, 2);
  const empty = flattenStorage(prefix, '[]');
  for (const key of Object.keys(merged)) if (!Object.hasOwn(empty, key)) merged[key] = null;
  Object.assign(merged, empty);
  // Server import only accepts absent keys, so a previously removed item is never resurrected.
  for (const [key, value] of Object.entries(b)) if (!Object.hasOwn(merged, key)) merged[key] = value;
  assert.deepEqual(JSON.parse(restoreStorage(prefix, merged)), []);
  const cart = 'profile/one/sb-purchase-cart';
  const first = flattenStorage(cart, JSON.stringify({ skip: { one: { at: 1 } }, custom: { X: { qty: 2 } } }));
  const second = flattenStorage(cart, JSON.stringify({ skip: { two: { at: 2 } }, custom: { Y: { qty: 3 } } }));
  assert.deepEqual(JSON.parse(restoreStorage(cart, { ...first, ...second })), { skip: { one: { at: 1 }, two: { at: 2 } }, custom: { X: { qty: 2 }, Y: { qty: 3 } } });
});

test('codec preserves plain preferences, zero, false, Unicode and arrays; unsafe property names are ignored', () => {
  for (const raw of ['on', '0', 'false', 'null', '"русский"', '["A","B"]', '{"fetchur":0,"puzzler":123}', '{"__proto__":{"polluted":true},"safe":1}']) {
    const restored = restoreStorage('global/test', flattenStorage('global/test', raw));
    if (raw.includes('__proto__')) assert.deepEqual(JSON.parse(restored), { safe: 1 });
    else assert.equal(restored, raw);
  }
  assert.equal({}.polluted, undefined);
  assert.equal(restoreStorage('global/test', { 'global/test/corrupt': { type: 'object' } }), null);
});

test('Fairy/Rift browser marks preserve API-confirmed souls and do not inherit another browser’s manual marks', () => {
  const fairy = { collected: 1, max: 3, islands: [{ souls: [{ id: 'one', marked: true, status: 'found' }, { id: 'two' }] }] };
  const view = fairyWithMarks(fairy, { two: true });
  assert.equal(view.islands[0].souls[0].status, 'unknown');
  assert.equal(view.islands[0].souls[1].status, 'found');
  assert.equal(view.marked, 1);
  const rift = { souls: { list: [{ id: 'api', api: ['CODE'], marked: true, status: 'found' }, { id: 'manual', api: [], marked: true, status: 'found' }] }, areas: [] };
  const result = riftWithMarks(rift, { api: false }, ['code']);
  assert.equal(result.souls.list[0].status, 'found');
  assert.equal(result.souls.list[1].status, 'missing');
});

test('failed imports retry without losing the guest snapshot; later local removals sync and unrelated data stays local', async () => {
  const data = new Map(), before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), previousFetch = globalThis.fetch;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key), key: i => [...data.keys()][i], get length() { return data.size; } } });
  const { writeLocalRaw, saveLocal, readLocal } = await import('../src/storage.js');
  const { setAccountContext, syncAccount, accountStatus } = await import('../src/accountSync.js');
  const profile = 'b'.repeat(32), key = `sb-daily-marks@steve/${profile}`;
  writeLocalRaw(key, '{"fetchur":123}'); writeLocalRaw('sb-psurvey-draft', 'private draft'); writeLocalRaw('sb-state-cache', 'private profile');
  let doc = { revision: 0, entries: {} }, fail = true;
  globalThis.fetch = async (url, options) => {
    if (options.method === 'GET') return Response.json(doc);
    const body = JSON.parse(options.body);
    assert.ok(Object.keys(body.entries).every(k => !/draft|state-cache|secret/.test(k)));
    if (fail) throw new Error('offline');
    for (const [key, value] of Object.entries(body.entries)) if (!body.importing || !Object.hasOwn(doc.entries, key)) doc.entries[key] = value;
    return Response.json(doc = { ...doc, revision: doc.revision + 1 });
  };
  try {
    await setAccountContext({ player: 'steve', profile, user: 'a'.repeat(32), self: true, view: '' });
    assert.equal(accountStatus(), 'offline'); assert.equal(readLocal(key), '{"fetchur":123}');
    fail = false; await syncAccount();
    assert.equal(accountStatus(), 'saved'); assert.equal(JSON.parse(readLocal(key)).fetchur, 123);
    saveLocal(key, '{}'); await syncAccount();
    assert.equal(readLocal(key), '{}'); assert.ok(Object.values(doc.entries).includes(null));
    assert.ok(readLocal(`sb-sync-import@${'a'.repeat(32)}/${profile}`).includes('123'));
    saveLocal(key, '{"fetchur":123,"puzzler":100}'); await syncAccount();
    const root = `profile/${profile}/sb-daily-marks`;
    Object.assign(doc.entries, flattenStorage(root, '{"fetchur":123,"puzzler":999}'));
    saveLocal(key, '{"fetchur":0,"puzzler":100}'); await syncAccount();
    assert.deepEqual(JSON.parse(readLocal(key)), { fetchur: 0, puzzler: 999 }, 'editing one checkbox must not overwrite a different checkbox changed on another device');
    saveLocal('sb-lite', 'on'); await syncAccount();
    saveLocal('sb-lite', null); await syncAccount();
    writeLocalRaw('sb-lite', 'on'); await syncAccount();
    assert.equal(readLocal('sb-lite'), null, 'a server tombstone clears the old preference on another browser');
    await setAccountContext({ player: 'steve', profile: 'c'.repeat(32), user: null, self: false, view: 'other' });
    assert.equal(readLocal(`sb-daily-marks@steve/${'c'.repeat(32)}`), null);
  } finally {
    globalThis.fetch = previousFetch;
    if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage;
  }
});


test('imported favorites have safe defaults, support old name lists and deduplicate player/profile pairs', () => {
  assert.deepEqual(favoriteList([null, 'Steve', { player: 'steve', profile: '' }, { player: 'Other', profile: null }, { player: 7 }]), [{ player: 'Steve', profile: '' }, { player: 'Other', profile: '' }]);
  assert.deepEqual(favoriteList({ player: 'Steve' }), []);
});

test('Rift guide: real guide shape (souls as array) and empty data do not crash', () => {
  const rift = {
    motes: 10, found: 2, total: 3, unexplained: 0,
    souls: [{ id: 'a', area: 'woods', status: 'found', marked: false }, { id: 'b', area: 'woods', status: 'missing', marked: false }, { id: 'c', area: 'farm', status: 'missing', marked: false }],
    areas: [{ id: 'woods', souls: { found: 1, maybe: 0, total: 2 } }, { id: 'farm', souls: { found: 0, maybe: 0, total: 1 } }],
    charms: [], eyes: [], cats: 0, vamp: { level: 0, max: 5 },
  };
  const view = riftWithMarks(rift, { b: true }, ['X', 'Y']);
  assert.ok(Array.isArray(view.souls));
  assert.equal(view.souls[1].status, 'found');
  assert.equal(view.areas[0].souls.found, 2);
  assert.equal(view.found, 2);
  for (const empty of [{}, { souls: null, areas: null }, { souls: { list: null } }]) {
    const r = riftWithMarks(empty, null, null);
    assert.deepEqual(r.areas, []);
    assert.equal(r.charms.length, 0);
  }
  assert.deepEqual(fairyWithMarks({ collected: 0, max: 0 }, {}).islands, []);
});

test('короли Royal Palace: отметки игрока, ближайший нужный и конец очереди', () => {
  const step = 20 * 60_000, start = 1_000 * step;
  // 30-е, 31-е, затем 1-е число: после Emkam круг перескакивает на Grandan
  const kings = { names: ['Brammor', 'Emkam', 'Redros', 'Erren', 'Thormyr', 'Emmor', 'Grandan'], start, step, order: '01601234560' };
  const at = start + 8 * 60_000;
  const empty = kingsWithMarks(kings, null, at);
  assert.equal(empty.left.length, 7);
  assert.deepEqual([empty.current.name, empty.next.name], ['Brammor', 'Brammor']);
  assert.equal(empty.rows[2].from, start + 5 * step, 'Redros — через перескок, а не через два дня');
  const v = kingsWithMarks(kings, { Brammor: true, Emkam: true, Grandan: false, Erren: true }, at);
  assert.deepEqual(v.left.map(r => r.name), ['Redros', 'Thormyr', 'Emmor', 'Grandan'], 'false — отметка снята');
  assert.equal(v.next.name, 'Grandan');
  assert.equal(v.next.from, start + 2 * step);
  assert.deepEqual(v.rows.map(r => r.name), kings.names, 'строки не меняют порядок');
  const later = kingsWithMarks(kings, {}, start + 2 * step);
  assert.equal(later.current.name, 'Grandan', 'сменился в начале дня');
  const over = kingsWithMarks(kings, { Emkam: true }, start + 50 * step);
  assert.deepEqual([over.current, over.next, over.left.length], [null, null, 6], 'очередь кончилась — без времени, отметки на месте');
  assert.equal(kingsWithMarks(kings, {}, start - 1).current.name, 'Brammor', 'часы игрока чуть отстают — расписание не пропадает');
  assert.equal(kingsWithMarks(kings, {}, start - 2 * step).current, null);
});
