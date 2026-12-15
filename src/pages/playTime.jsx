// Сроки окупаемости в «Заработке»: всегда в часах активной игры; календарные дни — только по выбранным часам в день.
// Настройка общая для окна способа и «Подобрать вещи» и запоминается в браузере.
import { useEffect, useState } from 'react';
import { profileKey, readLocal, saveLocal } from '../api.js';
import { LOCALE } from '../i18n.js';
import { sessionsQuery } from './moneyFilters.js';

export { sessionsQuery };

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

// Diana: своё число нор в час (без него способ — общий ориентир). Хранится в браузере отдельно для каждого игрока
// и профиля по UUID и ID профиля (см. setPaceOwner), уходит в расчёт ?dianaBurrows=
const DKEY = 'sb-money-diana-burrows';
const DEV = 'sb-money-diana-burrows';
// Чьё число нор: по UUID игрока и ID профиля (ник можно сменить, UUID — нет). Ставит страница «Заработок» из состояния.
let paceOwner = null;
/** Ключ игрока и профиля «uuid/profileId» (без дефисов, строчными) или null. */
export const ownerKey = (uuid, profileId) => (uuid && profileId ? `${String(uuid).replace(/-/g, '').toLowerCase()}/${String(profileId).replace(/-/g, '').toLowerCase()}` : null);
export function setPaceOwner(uuid, profileId) {
  const next = ownerKey(uuid, profileId);
  if (next === paceOwner) return;
  paceOwner = next;
  if (next) {
    // перенос один раз: раньше число хранилось по нику и профилю
    const key = `${DKEY}@${next}`;
    const legacy = readLocal(profileKey(DKEY));
    if (readLocal(key) == null && legacy != null) saveLocal(key, legacy);
  }
  window.dispatchEvent(new Event(DEV));
}
const readBurrows = () => { try { return paceOwner ? Number(JSON.parse(readLocal(`${DKEY}@${paceOwner}`) ?? '0')) || 0 : 0; } catch { return 0; } };

export function useDianaBurrows() {
  const [raw, setRaw] = useState(readBurrows);
  useEffect(() => {
    const on = () => setRaw(readBurrows());
    window.addEventListener(DEV, on);
    on();
    return () => window.removeEventListener(DEV, on);
  }, []);
  const v = Math.round(Number(raw)) || 0;
  const set = x => {
    if (!paceOwner) return;
    saveLocal(`${DKEY}@${paceOwner}`, JSON.stringify(Math.max(0, Math.min(400, Math.round(Number(x) || 0)))));
    window.dispatchEvent(new Event(DEV));
  };
  return [v > 0 && v <= 400 ? v : 0, set];
}

export function DianaBurrowsPick() {
  const [v, set] = useDianaBurrows();
  const [draft, setDraft] = useState(v ? String(v) : '');
  useEffect(() => { setDraft(v ? String(v) : ''); }, [v]);
  return (
    <label className="tiny muted play-day">
      Нор в час (своё число):{' '}
      <input type="number" min="0" max="400" inputMode="numeric" style={{ width: 70 }} value={draft}
        onChange={e => setDraft(e.target.value)} onBlur={() => set(draft)} onKeyDown={e => { if (e.key === 'Enter') set(draft); }} />
    </label>
  );
}

// Свои сессии заработка — у любого игрока: хранятся в браузере отдельно для каждого игрока и профиля (как число нор Diana),
// в расчёт уходят суммами по способу за 30 дней (?sessions=id:минуты:монеты). Способ с 30+ минутами считается по ним.
const SKEY = 'sb-money-sessions';
const SEV = 'sb-money-sessions';
const readSessions = (owner = paceOwner) => {
  try {
    const list = owner ? JSON.parse(readLocal(`${SKEY}@${owner}`) ?? '[]') : [];
    return Array.isArray(list) ? list.filter(s => s && /^[a-z0-9-]{1,40}$/.test(s.m) && s.min > 0 && Number.isFinite(s.c) && s.ts > 0) : [];
  } catch { return []; }
};
const writeSessions = list => { if (paceOwner) { saveLocal(`${SKEY}@${paceOwner}`, JSON.stringify(list.slice(-300))); window.dispatchEvent(new Event(SEV)); } };
// owner — ключ ownerKey() текущего игрока: страница передаёт его явно, чтобы первый же запрос не взял сессии прошлого игрока
export function useMoneySessions(owner) {
  const [list, setList] = useState(() => readSessions(owner === undefined ? paceOwner : owner));
  useEffect(() => {
    const on = () => setList(readSessions(owner === undefined ? paceOwner : owner));
    window.addEventListener(SEV, on);
    window.addEventListener(DEV, on); // сменился игрок или профиль
    on();
    return () => { window.removeEventListener(SEV, on); window.removeEventListener(DEV, on); };
  }, [owner]);
  // actions — сколько действий за сессию (червей, ранов, боссов); пусто — не считал
  const add = (m, minutes, coins, actions) => {
    const min = Math.round(Number(minutes)), c = Math.round(Number(coins)), a = Math.round(Number(actions) || 0);
    if (!paceOwner || !(min >= 1 && min <= 1440) || !Number.isFinite(c) || Math.abs(c) > 1e11 || !(a >= 0 && a <= 100000)) return false;
    writeSessions([...readSessions(), { m, min, c, ...(a > 0 ? { a } : {}), ts: Date.now() }]);
    return true;
  };
  const remove = ts => writeSessions(readSessions().filter(s => s.ts !== ts));
  return [list, add, remove, !!paceOwner];
}
