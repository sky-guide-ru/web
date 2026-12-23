// Состояние способа в «Заработке» — одно на значок карточки и фильтр «Доступность», чтобы они не расходились:
// ready — можно начать (available и ready); soft — доступен, но чего-то не хватает: вещи (лопата, питомец…) или уровня;
// near — закрыт ровно одним жёстким требованием; locked — остальное (в том числе неизвестные требования).
export const methodState = mt => (mt.available && mt.ready ? 'ready' : mt.available ? 'soft' : mt.missingHard === 1 ? 'near' : 'locked');
export const STATE_TEXT = { ready: 'Можно начинать', soft: 'Можно, но не всё готово', near: 'Не хватает одного', locked: 'Пока закрыт' };
// Значение фильтра «Доступность» (сохранено у игроков как 'now' / 'near' / 'locked') — то же состояние, что на значке
export const availGroup = mt => { const s = methodState(mt); return s === 'ready' ? 'now' : s; };

const MONTH = 30 * 24 * 3600_000;
/** Строка ?sessions= из записей: суммы по способу за последние 30 дней. */
export function sessionsQuery(list, now = Date.now()) {
  const sum = new Map();
  for (const s of list) {
    if (s.ts < now - MONTH) continue;
    const a = sum.get(s.m) || { min: 0, c: 0, n: 0, actMin: 0, act: 0 };
    a.min += s.min; a.c += s.c; a.n += 1;
    if (s.a > 0) { a.actMin += s.min; a.act += s.a; }
    sum.set(s.m, a);
  }
  // id:минуты:монеты:сессий[:действий]. Действия записаны не у всех сессий — темп берём по тем, где записаны (≥30 минут),
  // и переводим на все минуты способа: сервер делит действия на общие минуты
  return [...sum].slice(0, 100).map(([m, a]) => {
    const min = Math.min(43200, Math.round(a.min));
    const act = a.actMin >= 30 ? Math.round(a.act * a.min / a.actMin) : 0;
    return `${m}:${min}:${Math.round(a.c)}:${Math.min(9999, a.n)}${act > 0 ? `:${Math.min(9999999, act)}` : ''}`;
  }).join(',');
}

// «12.5m», «800k», «1,2 млн», «3 400 000» → число монет; NaN — не разобрать
export function parseCoins(t) {
  let s = String(t || '').trim().toLowerCase().replace(/[\s\u00a0+]/g, '');
  // «1,200,000» и «1.200.000» — разделители тысяч; одна запятая — десятичная («1,5m»)
  if (/^-?\d{1,3}([.,]\d{3}){2,}$/.test(s) || /^-?\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
  else s = s.replace(',', '.');
  const m = /^(-?\d+(?:\.\d+)?)(k|к|тыс\.?|kk|кк|m|м|млн|b|млрд)?$/.exec(s);
  if (!m) return NaN;
  const k = { k: 1e3, к: 1e3, 'тыс': 1e3, 'тыс.': 1e3, kk: 1e6, кк: 1e6, m: 1e6, м: 1e6, млн: 1e6, b: 1e9, млрд: 1e9 }[m[2]] || 1;
  return Number(m[1]) * k;
}
