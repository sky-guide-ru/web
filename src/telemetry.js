// Свой учёт посещений и ошибок: события уходят только на наш сервер (POST /api/t), без cookie и сторонних счётчиков.
// Что отправляется: раздел сайта (#/money → money), откуда пришли и метки utm (только при входе), время загрузки страницы,
// гость или вошедший, тексты ошибок JavaScript и подвисания страницы (сколько раз и насколько браузер был занят
// дольше 0,1 с, по разделам и вкладкам; что было перед подвисанием; мощность устройства одним словом, версия сайта,
// облегчённый режим — подробно ниже). Если в браузере включено «Не отслеживать» — просмотры и подвисания не считаются.
/* global __BUILD__ */
import { me } from './api.js';
import { powerOf } from './devicePower.js';
import { LANG } from './i18n.js';
import { CAUSES, DUR_EDGES, createMarks, durIndex } from './telemetryJank.js';
import { sectionOf, subsectionOf } from './telemetrySection.js';

const dnt = navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true;
// Метки utm из адреса входа (?utm_source=discord) — запоминаем сразу, пока страница не поменяла адрес
const utm = /[?&]utm_source=/.test(location.search) ? location.search.slice(0, 500) : '';
const section = () => sectionOf(location.hash, location.pathname);
const queue = [];
let timer = null;

function flush() {
  clearTimeout(timer); timer = null;
  if (!queue.length) return;
  // Пачка не больше ~6 КБ (сервер принимает до 16 КБ): иначе при всплеске ошибок вся пачка отклонится и потеряется
  const batch = [];
  let size = 2;
  while (queue.length && batch.length < 10) {
    const n = new Blob([JSON.stringify(queue[0])]).size + 1;
    if (batch.length && size + n > 6000) break;
    batch.push(queue.shift()); size += n;
  }
  const body = JSON.stringify(batch);
  // Строка уходит как text/plain — простой запрос без лишних проверок браузера; sendBeacon доходит и при закрытии вкладки
  if (!(navigator.sendBeacon && navigator.sendBeacon('/api/t', body))) {
    fetch('/api/t', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
  }
  if (queue.length) timer = setTimeout(flush, 1000);
}
function push(e) {
  queue.push(e);
  if (!timer) timer = setTimeout(flush, 1500);
}
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

// ---------- Просмотры ----------
let lastSection = null;
function view(extra = {}) {
  const p = section();
  if (p === lastSection && !extra.ms) return;
  lastSection = p;
  push({ t: 'view', p, g: me.guest ? 1 : 0, dnt: dnt ? 1 : 0, l: LANG, ...extra });
}
function firstView() {
  const nav = performance.getEntriesByType?.('navigation')?.[0];
  const ms = Math.round(nav ? (nav.loadEventEnd || nav.domContentLoadedEventEnd || nav.duration) : performance.now());
  view({ ms, r: document.referrer || '', ...(utm ? { u: utm } : {}) });
}
if (document.readyState === 'complete') setTimeout(firstView, 0);
else addEventListener('load', () => setTimeout(firstView, 0), { once: true });
let hashTimer = null;
addEventListener('hashchange', () => { clearTimeout(hashTimer); hashTimer = setTimeout(() => { if (lastSection !== null) view(); }, 400); });

// ---------- Ошибки ----------
const sent = new Map();
let total = 0;
const NOISE = /ResizeObserver loop|^Script error\.?$|Non-Error promise rejection captured|Load failed$|Failed to fetch$|NetworkError when attempting|AbortError|The operation was aborted/i;
export function reportError(err, kind = 'error') {
  try {
    const msg = String(err?.message || err?.reason?.message || err || '').slice(0, 500);
    const stack = String(err?.stack || '').slice(0, 1500);
    if (!msg || NOISE.test(msg)) return;
    if (/(chrome|moz|safari(-web)?)-extension:\/\//.test(stack)) return; // ошибки расширений браузера — не наши
    const k = `${kind}|${msg}`;
    const n = sent.get(k) || 0;
    if (n >= 3 || total >= 20) return; // одна и та же ошибка в цикле не должна заваливать сервер
    sent.set(k, n + 1); total++;
    push({ t: 'err', k: kind, m: msg, s: stack, p: section() });
  } catch { /* учёт ошибок сам не должен ломать страницу */ }
}
addEventListener('error', e => {
  if (e.target && e.target !== window) return; // не загрузилась картинка — это не ошибка кода
  reportError(e.error || e.message, 'error');
});
addEventListener('unhandledrejection', e => reportError(e.reason instanceof Error ? e.reason : String(e.reason ?? ''), 'promise'));

// ---------- Подвисания ----------
// Браузер выполняет код страницы в одном потоке: пока идёт долгая задача, клики и прокрутка ждут.
// Считаем задачи дольше 0,1 с (столько человек уже замечает) по разделам и вкладкам («Гайды → Hunting», «Что делать →
// Шаги»): сколько секунд вкладка была открыта, сколько раз подвисла, самое долгое и суммарное подвисание; что было
// перед каждым подвисанием — открытие сайта, переход, нажатие или фоновое обновление данных (telemetryJank.js) —
// и сколько оно длилось: до 0,2 / 0,5 / 1 с / дольше. К записи — мощность устройства одним словом (слабое, среднее,
// мощное — devicePower.js), версия сайта и включён ли облегчённый режим. Что именно нажали, адреса запросов, время
// и модель устройства не отправляются. Один посетитель или многие — сервер считает сам по хешу дня (monitor jank).
// Отправляем одной записью при уходе со вкладки и раз в 5 минут. Работает в Chrome, Edge, Opera и на Android;
// Safari и Firefox такого замера не дают.
const JANK_MIN = 100;
const BUILD = typeof __BUILD__ !== 'undefined' ? __BUILD__ : {};
if (!dnt && typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
  const marks = createMarks();
  const CAUSE0 = 4, DUR0 = CAUSE0 + CAUSES.length, WIDTH = DUR0 + DUR_EDGES.length + 1;
  // вкладка → [секунд открыта, подвисаний, самое долгое мс, всего мс, причины (CAUSES), длительности (DUR_EDGES и дольше)]
  const acc = {};
  const row = k => (acc[k] ||= Array(WIDTH).fill(0));
  const where = () => subsectionOf(location.hash, location.pathname);
  let shown = document.hidden ? 0 : performance.now();
  let shownIn = where();
  const tick = () => {
    if (shown) { row(shownIn)[0] += (performance.now() - shown) / 1000; shown = document.hidden ? 0 : performance.now(); }
    shownIn = where();
  };
  // Причину подвисания ищем через 2,5 с: о пришедшем ответе сервера браузер сообщает чуть позже, чем о самом подвисании
  const pending = [];
  let later = null;
  const settle = (all = false) => {
    clearTimeout(later); later = null;
    const ready = performance.now() - 2000;
    while (pending.length && (all || pending[0].end < ready)) {
      const p = pending.shift(), r = row(p.key);
      r[1]++; r[2] = Math.max(r[2], p.ms); r[3] += p.ms;
      r[CAUSE0 + CAUSES.indexOf(marks.causeAt(p.start, p.end))]++;
      r[DUR0 + durIndex(p.ms)]++;
    }
    marks.prune(performance.now() - 15_000);
    if (pending.length) later = setTimeout(settle, 2500);
  };
  try {
    new PerformanceObserver(list => {
      const key = where(); // вкладка, где подвисло (после нажатия на вкладку адрес уже новый)
      for (const e of list.getEntries()) {
        if (e.duration < JANK_MIN) continue;
        pending.push({ key, start: e.startTime, end: e.startTime + e.duration, ms: Math.round(e.duration) });
      }
      if (pending.length && !later) later = setTimeout(settle, 2500);
    }).observe({ type: 'longtask' });
  } catch { /* старый браузер */ }
  // Ответы сервера: адрес не нужен — только когда начался запрос и когда пришёл ответ (картинки, скрипты и сам учёт не в счёт)
  try {
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) if (e.initiatorType === 'fetch' || e.initiatorType === 'xmlhttprequest') marks.response(e.startTime, e.responseEnd);
    }).observe({ type: 'resource', buffered: true });
  } catch { /* без этого фоновое обновление попадёт в «без действия» */ }
  if (document.readyState === 'complete') marks.loaded(performance.now());
  else addEventListener('load', () => marks.loaded(performance.now()), { once: true });
  const nav = () => { marks.mark('nav', performance.now()); tick(); };
  // Нажатие: что именно нажали, не записывается. Вкладки разделов меняют адрес без hashchange (useHashTab,
  // history.replaceState) — после нажатия сверяем, не открылась ли другая вкладка
  const input = () => { marks.mark('input', performance.now()); setTimeout(() => { if (where() !== shownIn) tick(); }, 0); };
  addEventListener('hashchange', nav);
  addEventListener('popstate', nav);
  addEventListener('click', input, { capture: true, passive: true });
  addEventListener('keydown', input, { capture: true, passive: true });
  const send = () => {
    settle(true);
    tick();
    // По вкладкам (x) и, как раньше, по разделам (s): сервер до 24.12.2026 читает только s
    const x = {}, s = {};
    for (const [k, r] of Object.entries(acc)) {
      if (!(r[0] >= 3 || r[1])) continue;
      x[k] = [Math.round(r[0]), ...r.slice(1)];
      const t = (s[k.split('/')[0]] ||= [0, 0, 0, 0]);
      t[0] += r[0]; t[1] += r[1]; t[2] = Math.max(t[2], r[2]); t[3] += r[3];
    }
    for (const k of Object.keys(acc)) delete acc[k];
    for (const t of Object.values(s)) t[0] = Math.round(t[0]);
    if (Object.keys(x).length) {
      push({ t: 'jank', s, x, pw: powerOf(navigator), b: String(BUILD.sha || '').slice(0, 7), c: String(BUILD.core || ''),
        lt: document.documentElement.classList.contains('lite') ? 1 : 0 });
    }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { send(); flush(); } else { shown = performance.now(); shownIn = where(); } });
  addEventListener('pagehide', () => { send(); flush(); });
  setInterval(send, 5 * 60_000);
}
