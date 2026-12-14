// Состояние способа в «Заработке» — одно на значок карточки и фильтр «Доступность», чтобы они не расходились:
// ready — можно начать (available и ready); soft — доступен, но нужна докупка (лопата, питомец…);
// near — закрыт ровно одним жёстким требованием; locked — остальное (в том числе неизвестные требования).
export const methodState = mt => (mt.available && mt.ready ? 'ready' : mt.available ? 'soft' : mt.missingHard === 1 ? 'near' : 'locked');
export const STATE_TEXT = { ready: 'Можно начинать', soft: 'Можно, но с докупкой', near: 'Не хватает одного', locked: 'Пока закрыт' };
// Значение фильтра «Доступность» (сохранено у игроков как 'now' / 'near' / 'locked') — то же состояние, что на значке
export const availGroup = mt => { const s = methodState(mt); return s === 'ready' ? 'now' : s; };

const MONTH = 30 * 24 * 3600_000;
/** Строка ?sessions= из записей: суммы по способу за последние 30 дней. */
export function sessionsQuery(list, now = Date.now()) {
  const sum = new Map();
  for (const s of list) {
    if (s.ts < now - MONTH) continue;
    const a = sum.get(s.m) || [0, 0];
    sum.set(s.m, [a[0] + s.min, a[1] + s.c]);
  }
  return [...sum].slice(0, 100).map(([m, [min, c]]) => `${m}:${Math.min(43200, Math.round(min))}:${Math.round(c)}`).join(',');
}
