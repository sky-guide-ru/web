// Сроки окупаемости в «Заработке»: всегда в часах активной игры; календарные дни — только по выбранным часам в день.
// Настройка общая для окна способа и «Подобрать вещи» и запоминается в браузере.
import { useEffect, useState } from 'react';
import { saveLocal } from '../api.js';
import { LOCALE } from '../i18n.js';

const KEY = 'sb-money-hours-day';
const EV = 'sb-money-hours-day';
/** 0 — показывать только часы игры */
export const PLAY_DAY_OPTIONS = [0, 1, 2, 3, 4, 6, 8];

const read = () => { try { const v = Number(localStorage.getItem(KEY)); return PLAY_DAY_OPTIONS.includes(v) ? v : 0; } catch { return 0; } };

export function usePlayDay() {
  const [v, setV] = useState(read);
  useEffect(() => {
    const on = () => setV(read());
    window.addEventListener(EV, on);
    return () => window.removeEventListener(EV, on);
  }, []);
  const set = x => { saveLocal(KEY, String(x)); setV(x); window.dispatchEvent(new Event(EV)); };
  return [v, set];
}

const n = x => Math.round(x).toLocaleString(LOCALE);
/** «≈1 193 ч игры», с днями: «≈1 193 ч игры (≈299 дн. по 4 ч)». */
export function playTime(h, perDay = 0) {
  if (!(h > 0) || !isFinite(h)) return null;
  const base = h < 1 ? 'меньше часа игры' : `≈${n(h)} ч игры`;
  return perDay > 0 && h >= perDay ? `${base} (≈${n(Math.ceil(h / perDay))} дн. по ${perDay} ч)` : base;
}

export function PlayDayPick() {
  const [v, set] = usePlayDay();
  return (
    <label className="tiny muted play-day">
      Играю в день:{' '}
      <select value={v} onChange={e => set(Number(e.target.value))}>
        {PLAY_DAY_OPTIONS.map(o => <option key={o} value={o}>{o ? `${o} ч` : 'не считать дни'}</option>)}
      </select>
    </label>
  );
}
