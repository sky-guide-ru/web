// Карточка профиля не должна ждать зависшую картинку бесконечно (отзыв игрока: выбрано 9 плиток, на картинке 6)
import test from 'node:test';
import assert from 'node:assert/strict';

const made = [];
globalThis.Image = class { constructor() { made.push(this); } };
const { loadImg, within } = await import('../src/components/shareImages.js');

test('загруженная картинка берётся из памяти, вторая загрузка не нужна', async () => {
  const p = loadImg('/a'); made.at(-1).onload();
  const img = await p;
  assert.ok(img);
  const n = made.length;
  assert.equal(await loadImg('/a'), img);
  assert.equal(made.length, n);
});

test('ошибка — null, и в следующий раз пробуем снова', async () => {
  const p = loadImg('/b'); made.at(-1).onerror();
  assert.equal(await p, null);
  const n = made.length;
  const again = loadImg('/b');
  assert.equal(made.length, n + 1);
  made.at(-1).onload();
  assert.ok(await again);
});

test('зависшая картинка — null после ожидания, следующая отрисовка её уже не ждёт, опоздавшая появляется', async () => {
  assert.equal(await loadImg('/c', 30), null);
  const t = Date.now();
  assert.equal(await loadImg('/c', 30), null);
  assert.ok(Date.now() - t < 25);
  made.at(-1).onload();
  assert.ok(await loadImg('/c', 30));
});

test('within: быстрый ответ и предел ожидания', async () => {
  assert.equal(await within(Promise.resolve(5), 1000), 5);
  assert.equal(await within(new Promise(() => {}), 10), null);
});
