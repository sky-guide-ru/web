// Разделы без пометки prices: true получают на событие цен прежний объект состояния (App.jsx useSteadyState),
// поэтому раздел, который читает время цен (state.pricesAt, pricesLoaded), обязан быть помечен — иначе его цены
// перестанут обновляться. Сторож: файл, где встречается pricesAt, принадлежит помеченному разделу.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const src = new URL('../src/', import.meta.url).pathname;
const app = readFileSync(join(src, 'App.jsx'), 'utf8');

// Файлы, которые открываются не из LOAD, а внутри другого раздела
const INSIDE = { 'pages/MarketAuction.jsx': 'market' };
// Сами механизмы: api.js приносит pricesAt, App.jsx раздаёт его разделам
const SKIP = new Set(['api.js', 'App.jsx']);

const files = dir => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : [p]; });

test('раздел, который читает время цен, помечен prices: true', () => {
  const pageOf = { ...INSIDE };
  for (const [, id, file] of app.matchAll(/^\s*'?([\w-]+)'?:\s*\(\(\)\s*=>\s*import\('\.\/([^']+)'\)\)/gm)) pageOf[file] = id;
  const priced = new Set([...app.matchAll(/\{ id: '([\w-]+)'[^\n]*\bprices: true\b/g)].map(m => m[1]));
  assert.ok(priced.has('market') && priced.size >= 5, 'пометки prices: true в PAGES не нашлись — поменялся вид App.jsx?');
  const readers = files(src).filter(p => /\.(jsx?|mjs)$/.test(p) && !SKIP.has(relative(src, p)) && /\bpricesAt\b|\bpricesLoaded\b/.test(readFileSync(p, 'utf8')));
  assert.ok(readers.length > 0);
  for (const p of readers) {
    const file = relative(src, p);
    const page = pageOf[file];
    assert.ok(page, `${file} читает время цен, а какого он раздела — неизвестно: добавь его в INSIDE этого теста`);
    assert.ok(priced.has(page), `${file} читает время цен: у раздела «${page}» в PAGES (App.jsx) нужна пометка prices: true`);
  }
});
