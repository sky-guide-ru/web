import { readLocal, saveLocal } from './storage.js';
import { useSyncExternalStore } from 'react';
import { slowMarked } from './lite.js';

// Новогодняя тема: падающий снег поверх фона. Сезон — с 1 декабря по 14 января, вне сезона тема и её переключатель
// исчезают сами. Выбор человека (включить/выключить) хранится в localStorage под ключом sb-snow вместе с годом сезона:
// на следующую зиму снег снова включится сам, даже если этой зимой его выключили.
export const SNOW_KEY = 'sb-snow';

// Год сезона (год его декабря) или null, если сейчас не сезон
export function snowSeason(now = new Date()) {
  const m = now.getMonth(), d = now.getDate(), y = now.getFullYear();
  if (m === 11) return y;
  if (m === 0 && d <= 14) return y - 1;
  return null;
}

// 'on' | 'off' — человек выбрал сам в этом сезоне; 'auto' — не выбирал
export function snowPref(season = snowSeason()) {
  const [v, y] = String(readLocal(SNOW_KEY) || '').split(':');
  return (v === 'on' || v === 'off') && Number(y) === season ? v : 'auto';
}

// Сам снег включается, только если он никому не мешает: человек не просил «меньше движения» и браузер рисует быстро
function autoSnow(w = typeof window === 'undefined' ? null : window) {
  try { return !w?.matchMedia?.('(prefers-reduced-motion: reduce)').matches && !slowMarked(); } catch { return true; }
}

export function snowOn(now = new Date()) {
  const season = snowSeason(now);
  if (season == null) return false;
  const pref = snowPref(season);
  return pref === 'on' || (pref === 'auto' && autoSnow());
}

const subs = new Set();
const subscribe = f => { subs.add(f); return () => subs.delete(f); };
let version = 0;
export function setSnow(on) {
  const season = snowSeason();
  if (season == null) return;
  saveLocal(SNOW_KEY, `${on ? 'on' : 'off'}:${season}`);
  version++;
  subs.forEach(f => f());
}
export function useSnow() {
  useSyncExternalStore(subscribe, () => version, () => 0);
  return { season: snowSeason(), on: snowOn(), set: setSnow };
}

// Сколько снежинок на экран: одна на ~30 000 px² (1440×900 — 43 штуки, не больше 60), в облегчённом режиме — 10–16
export function flakeCount(w, h, lite) {
  const n = Math.round((w * h) / 30000);
  return lite ? Math.max(10, Math.min(16, Math.round(n / 2))) : Math.max(16, Math.min(60, n));
}

// Снежинки для отрисовки: место, размер, скорость и сдвиг по времени у каждой свои. Двигает их сам браузер: у каждой одна
// CSS-анимация transform (см. .snow в lite.css) — падение сразу с покачиванием, три варианта пути. Страница при этом
// не перерисовывается, скрипты не работают, а в фоновой вкладке всё стоит.
export function makeFlakes(n, rnd = Math.random) {
  const r = (a, b) => a + rnd() * (b - a);
  return Array.from({ length: n }, (_, i) => {
    const big = rnd() < .22, size = big ? r(10, 15) : r(2.5, 6), fall = big ? r(22, 30) : r(26, 48) - size * 2;
    return { id: i, big, gold: !big && rnd() < .1, path: 'abc'[Math.floor(rnd() * 3) % 3], left: r(0, 100), size, opacity: big ? r(.35, .6) : r(.3, .7), fall, delay: -r(0, fall) };
  });
}

// Сколько дней до Нового года (для строки в «Сейчас в игре»); null — уже наступил или не сезон
export function daysToNewYear(now = new Date()) {
  if (now.getMonth() !== 11) return null;
  return Math.ceil((new Date(now.getFullYear() + 1, 0, 1) - now) / 86400000);
}
