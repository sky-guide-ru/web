// Место в Accessory Bag в плане покупок: свободные слоты, пары у Jacobus, подарок за пятую покупку (src/bagMeter.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { bagMeter } from '../src/bagMeter.js';

const buy = { kind: 'buy' }, gift = { kind: 'buy', buys: 3 };
/** Пройти шаги подряд: сколько за каждый отдано Jacobus */
const walk = (meter, steps) => steps.map(s => { const r = meter.ask(s); meter.take(s); return r; });

test('свободные места — бесплатно, дальше слоты идут парами: платит первый из двух', () => {
  const r = walk(bagMeter({ free: 1, pairs: [10e6, 12e6] }), [buy, buy, { kind: 'recomb' }, buy, buy, buy, buy]);
  assert.deepEqual(r.map(x => x.pay), [0, 10e6, 0, 0, 12e6, 0, 12e6], 'дальше списка цен — последняя: у Jacobus она упирается в предел');
  assert.deepEqual(r.map(x => x.slot), [0, 5e6, 0, 5e6, 6e6, 6e6, 6e6]);
  assert.deepEqual(r.map(x => x.slots), [0, 2, 0, 0, 2, 0, 2]);
});

test('Jacobus Register: цена — покупки до пятой, после него места от них свободны', () => {
  const room = { free: 0, pairs: [5e5, 1e6, 15e5, 2e6] };
  const r = walk(bagMeter(room, 3), [gift, buy, buy, buy, buy, buy, buy]);
  assert.deepEqual([r[0].pay, r[0].slots], [3e6, 6]);
  assert.deepEqual(r.slice(1).map(x => x.pay), [0, 0, 0, 0, 0, 2e6], 'шесть слотов минус сам подарок');
  // часть покупок уже сделали другие шаги: подарку остаётся меньше
  const late = walk(bagMeter(room, 3), [buy, gift, buy]);
  assert.deepEqual(late.map(x => x.pay), [5e5, 25e5, 0]);
  // все пять уже куплены этими же шагами — подарок ничего не стоит и занимает место, как обычный аксессуар
  assert.deepEqual(walk(bagMeter(room, 1), [buy, gift, buy]).map(x => x.pay), [5e5, 0, 1e6]);
});

test('старый ответ сервера без цен слотов и Jacobus, у которого куплено всё, — без цены места', () => {
  assert.deepEqual(walk(bagMeter({ used: 10, known: 18, max: 34 }), [buy, buy]).map(x => x.pay), [0, 0]);
  assert.deepEqual(walk(bagMeter(null), [buy]).map(x => x.pay), [0]);
  assert.deepEqual(walk(bagMeter({ free: 0, pairs: [] }), [buy, buy]).map(x => x.pay), [0, 0]);
});
