import { readLocal, saveLocal } from './storage.js';
import { useSyncExternalStore } from 'react';
import { slowMarked } from './lite.js';

// Новогодняя тема. Сезон — с 1 декабря по 14 января: в сезон тема включена всегда (зимний остров на «Обзоре», снег на знаке
// сайта, отсчёт до Нового года), вне сезона всё исчезает само. Отдельно включаются и выключаются только две вещи, которые
// двигаются: снег (ключ sb-snow) и гирлянда (sb-garland). Выбор хранится в localStorage вместе с годом сезона:
// на следующую зиму всё снова включится само, даже если этой зимой что-то выключили.
export const SNOW_KEY = 'sb-snow';
export const GARLAND_KEY = 'sb-garland';

// Год сезона (год его декабря) или null, если сейчас не сезон
export function snowSeason(now = new Date()) {
  const m = now.getMonth(), d = now.getDate(), y = now.getFullYear();
  if (m === 11) return y;
  if (m === 0 && d <= 14) return y - 1;
  return null;
}

// 'on' | 'off' — человек выбрал сам в этом сезоне; 'auto' — не выбирал
function pref(key, season) {
  const [v, y] = String(readLocal(key) || '').split(':');
  return (v === 'on' || v === 'off') && Number(y) === season ? v : 'auto';
}
export const snowPref = (season = snowSeason()) => pref(SNOW_KEY, season);

// Сам снег включается, только если он никому не мешает: человек не просил «меньше движения» и браузер рисует быстро
function autoSnow(w = typeof window === 'undefined' ? null : window) {
  try { return !w?.matchMedia?.('(prefers-reduced-motion: reduce)').matches && !slowMarked(); } catch { return true; }
}

export function snowOn(now = new Date()) {
  const season = snowSeason(now);
  if (season == null) return false;
  const p = snowPref(season);
  return p === 'on' || (p === 'auto' && autoSnow());
}
// Гирлянда горит, пока её не выключили: при «меньше движения» и в облегчённом режиме она просто не мигает (см. lite.css)
export function garlandOn(now = new Date()) {
  const season = snowSeason(now);
  return season != null && pref(GARLAND_KEY, season) !== 'off';
}

const subs = new Set();
const subscribe = f => { subs.add(f); return () => subs.delete(f); };
let version = 0;
function save(key, on) {
  const season = snowSeason();
  if (season == null) return;
  saveLocal(key, `${on ? 'on' : 'off'}:${season}`);
  version++;
  subs.forEach(f => f());
}
export const setSnow = on => save(SNOW_KEY, on);
export const setGarland = on => save(GARLAND_KEY, on);
// theme — идёт ли сезон (тогда включены неподвижные украшения); snow и garland — включены ли снег и гирлянда
export function useXmas() {
  useSyncExternalStore(subscribe, () => version, () => 0);
  const season = snowSeason();
  return { season, theme: season != null, snow: snowOn(), garland: garlandOn(), setSnow, setGarland };
}

// Сколько снежинок на экран: одна на ~14 000 px² (1440×900 — 93 штуки, не больше 120), в облегчённом режиме — 18–28
export function flakeCount(w, h, lite) {
  const n = Math.round((w * h) / 14000);
  return lite ? Math.max(18, Math.min(28, n)) : Math.max(30, Math.min(120, n));
}

// Снежинки для отрисовки в три слоя глубины. Все — резные шестилучевые снежинки (не точки), трёх форм: дальние — маленькие
// и тусклые, падают медленно; средние — покрупнее; ближние — большие, падают быстро и качаются шире (размах задаёт sway:
// пути в lite.css записаны в em). Изредка попадается золотая. Двигает их сам браузер: у каждой одна CSS-анимация transform —
// падение сразу с покачиванием и поворотом, три варианта пути. Страница не перерисовывается, скрипты не работают,
// в фоновой вкладке всё стоит.
export function makeFlakes(n, rnd = Math.random) {
  const r = (a, b) => a + rnd() * (b - a);
  const pick = k => Math.min(k - 1, Math.floor(rnd() * k));
  return Array.from({ length: n }, (_, i) => {
    const d = rnd(), layer = d < .5 ? 'far' : d < .85 ? 'mid' : 'near';
    const size = layer === 'far' ? r(7, 11) : layer === 'near' ? r(22, 32) : r(13, 18);
    const fall = layer === 'far' ? r(32, 52) : layer === 'near' ? r(11, 17) : r(18, 28);
    return { id: i, layer, shape: pick(3) + 1, gold: rnd() < .07, path: 'abc'[pick(3)], left: r(-2, 100), size,
      sway: layer === 'far' ? 9 : layer === 'near' ? 34 : 18,
      opacity: layer === 'far' ? r(.3, .55) : layer === 'near' ? r(.45, .7) : r(.4, .7), fall, delay: -r(0, fall) };
  });
}

// Сколько дней до Нового года (для строки в «Сейчас в игре»); null — уже наступил или не сезон
export function daysToNewYear(now = new Date()) {
  if (now.getMonth() !== 11) return null;
  return Math.ceil((new Date(now.getFullYear() + 1, 0, 1) - now) / 86400000);
}
