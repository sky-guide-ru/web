// Правила Hypixel: свежие данные игрока — только по действию человека (открыл ник, перезагрузил, «Обновить»).
// Возврат на вкладку, таймеры и переподключения читают только то, что уже есть на сервере (без X-SB-Open)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('возврат на вкладку не открывает профиль заново', () => {
  const src = read('src/api.js');
  const vis = src.match(/const vis = \(\) => \{([^\n]*)\};/);
  assert.ok(vis, 'обработчик возврата на вкладку найден');
  assert.ok(!/OPEN/.test(vis[1]), 'возврат на вкладку — без load(OPEN)');
  for (const m of src.matchAll(/(setInterval|addEventListener\('[a-z]+')[^\n]*/g)) assert.ok(!/load\(OPEN\)/.test(m[0]), m[0]);
});

test('лента и графики прячутся у профилей без истории', () => {
  assert.match(read('src/pages/Overview.jsx'), /\{tracked && \(\n\s*<Card title="Живая лента"/);
  assert.match(read('src/pages/Skills.jsx'), /state\.tracked !== false && <HistoryCharts/);
});
