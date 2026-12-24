import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CAUSES, DUR_EDGES, createMarks, durIndex } from '../src/telemetryJank.js';
import { lowEnd, powerOf } from '../src/devicePower.js';

test('причина подвисания: пока сайт открывается — открытие; потом переход, нажатие, ответ сервера или ничего', () => {
  const m = createMarks();
  assert.equal(m.causeAt(500, 700), 'load'); // события load ещё не было
  m.loaded(3000); // load в 3 с: ещё 2 с — открытие сайта
  assert.equal(m.causeAt(4900, 5100), 'load');
  assert.equal(m.causeAt(5100, 5300), 'other'); // ничего не было: человек читает или листает
  m.mark('nav', 10_000);
  assert.equal(m.causeAt(14_000, 14_300), 'nav'); // переход держится 5 с: кусок страницы и данные
  assert.equal(m.causeAt(15_500, 15_700), 'other');
  m.mark('input', 20_050);
  assert.equal(m.causeAt(20_000, 20_400), 'input', 'нажатие внутри самой задачи — её причина');
  assert.equal(m.causeAt(21_100, 21_300), 'other', 'нажатие держится 1 с');
  assert.equal(m.causeAt(19_000, 19_500), 'other', 'нажатие после задачи — не её причина');
});

test('ответ сервера получает причину своего запроса, сам по себе — фоновое обновление', () => {
  const m = createMarks();
  m.response(100, 900); // запрос при открытии сайта
  m.loaded(1000);
  assert.equal(m.causeAt(3200, 3400), 'other');
  m.mark('nav', 10_000);
  m.response(10_050, 14_000); // данные для нового раздела пришли через 4 с
  assert.equal(m.causeAt(14_010, 14_400), 'nav');
  // Раз в минуту / событие цен: запрос начался сам по себе → фоновое обновление
  m.response(60_000, 60_300);
  assert.equal(m.causeAt(60_310, 60_900), 'data');
  assert.equal(m.causeAt(62_400, 62_600), 'other', 'ответ держится 2 с');
  // Цепочка: следом за фоновым ответом запросили части страницы — тоже фон
  m.response(60_350, 61_000);
  assert.equal(m.causeAt(61_010, 61_200), 'data');
  // Цепочка запросов после перехода не растягивает «переход» дальше: ответ держится 2 с, а не 5
  m.mark('nav', 100_000);
  m.response(100_100, 104_500); // ответ на переход
  m.response(105_000, 105_400); // следом за ним — части страницы: тоже переход
  assert.equal(m.causeAt(105_410, 105_600), 'nav');
  m.response(107_500, 107_700); // сам по себе через 7,5 с после перехода — фон
  assert.equal(m.causeAt(107_710, 108_000), 'data');
});

test('открытие сайта: ответы на запросы, начатые при открытии, — тоже открытие', () => {
  const m = createMarks();
  m.response(800, 7000); // профиль грузился 6 с на медленном телефоне
  m.loaded(2500);
  assert.equal(m.causeAt(7010, 7900), 'load');
});

test('отметки не копятся без конца', () => {
  const m = createMarks();
  for (let i = 0; i < 1000; i++) m.mark('input', i * 1000);
  assert.ok(m.size <= 200, String(m.size));
  m.prune(999_000);
  assert.equal(m.size, 1);
});

test('длительность: до 0,2 / 0,5 / 1 с / дольше', () => {
  assert.deepEqual(DUR_EDGES, [200, 500, 1000]);
  assert.deepEqual([100, 200, 201, 500, 999, 1000, 1001, 60_000].map(durIndex), [0, 0, 1, 1, 2, 2, 3, 3]);
  assert.deepEqual(CAUSES, ['load', 'nav', 'input', 'data', 'other']);
});

test('мощность устройства: одно слово; «слабое» — тот же порог, что у облегчённого режима', () => {
  assert.equal(powerOf({ deviceMemory: 2, hardwareConcurrency: 8 }), 'weak');
  assert.equal(powerOf({ deviceMemory: 0.5, hardwareConcurrency: 4 }), 'weak');
  assert.equal(powerOf({ deviceMemory: 4, hardwareConcurrency: 2 }), 'weak');
  assert.equal(powerOf({ deviceMemory: 4, hardwareConcurrency: 8 }), 'mid');
  assert.equal(powerOf({ deviceMemory: 8, hardwareConcurrency: 4 }), 'mid');
  assert.equal(powerOf({ deviceMemory: 8, hardwareConcurrency: 12 }), 'strong');
  assert.equal(powerOf({}), 'mid', 'браузер не сообщает — среднее');
  assert.equal(powerOf({ hardwareConcurrency: 16 }), 'mid');
  assert.equal(lowEnd({}), false);
  // Облегчённый режим берёт тот же порог, скрипт в index.html повторяет его своими словами
  assert.match(fs.readFileSync(new URL('../src/lite.js', import.meta.url), 'utf8'), /if \(lowEnd\(n\)\) return true/);
  assert.match(fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /n\.deviceMemory <= 2\) \|\| \(n\.hardwareConcurrency && n\.hardwareConcurrency <= 2\)/);
});

// Поля верхнего уровня в литерале объекта: «{ t: 'jank', s, x, pw: f(a, b) }» → t, s, x, pw
function topKeys(src) {
  const parts = [];
  let depth = 0, cur = '';
  for (const ch of src) {
    if ('([{'.includes(ch)) depth++;
    if (')]}'.includes(ch)) depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  parts.push(cur);
  return parts.map(p => p.trim().split(':')[0].trim()).filter(Boolean);
}

test('учёт подвисаний отправляет только поля из политики: без адресов, времени и того, что нажали', () => {
  const src = fs.readFileSync(new URL('../src/telemetry.js', import.meta.url), 'utf8');
  const jank = src.slice(src.indexOf('// ---------- Подвисания'));
  const at = jank.indexOf("push({ t: 'jank'");
  assert.ok(at > 0, 'запись подвисаний найдена');
  let depth = 0, end = at + 'push('.length;
  for (; end < jank.length; end++) { if (jank[end] === '{') depth++; if (jank[end] === '}' && --depth === 0) break; }
  // Новое поле — сначала строка в политике конфиденциальности (api src/legal.js и legal-en.js), потом сюда
  assert.deepEqual(topKeys(jank.slice(at + 'push({'.length, end)), ['t', 's', 'x', 'pw', 'b', 'c', 'lt']);
  assert.ok(!/\.name\b|\.url\b|e\.target|Date\.now|location\.href/.test(jank), 'без адреса запроса, цели нажатия и времени');
});
