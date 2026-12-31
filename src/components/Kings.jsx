// Карточка King Talisman: с кем из семи Dwarven Kings осталось поговорить, кто король сейчас и когда придёт нужный.
// С кем игрок уже говорил, Hypixel не отдаёт, поэтому отметки ставит он сам — хранятся так же, как у Fairy Souls (useProfileStore).
import { me, num, useProfileStore } from '../api.js';
import { LOCALE } from '../i18n.js';
import { useNow, left as span } from '../pages/Events.jsx';
import { kingsWithMarks } from '../manualMarks.js';
import { Rich } from '../guides/Rich.jsx';
import { AccountNotice } from './AccountNotice.jsx';

const clock = t => new Date(t).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });

/** kings — очередь королей с сервера, have — King Talisman у игрока уже есть */
export function Kings({ kings, state, have }) {
  const [marks, setMarks] = useProfileStore('sb-king-marks', {});
  const now = useNow(10_000);
  if (have) return <div className="wk-kings" data-news="kings"><b className="green">✓ King Talisman уже есть</b><div className="wk-w">Со всеми семью королями разговор был.</div></div>;
  // чужой профиль: только расписание (как отметки Fairy Souls в «Души и коллекции»)
  const readOnly = !me.guest && !state?.view?.owner;
  const { rows, left, next, current } = kingsWithMarks(kings, readOnly ? {} : marks, now);
  const mark = (name, on) => setMarks({ ...(marks || {}), [name]: on });
  const when = r => (r.now ? `сейчас, ещё ${span(r.to - now)}` : `через ${span(r.from - now)}, в ${clock(r.from)}`);
  return <div className="wk-kings" data-news="kings">
    {!readOnly && <b>{left.length ? `Осталось поговорить: ${left.length} из ${rows.length}` : 'Отмечены все семь королей'}</b>}
    {current && <div className="wk-w"><Rich text={readOnly || !next ? `Сейчас король — ${current.name}, ещё ${span(current.to - now)}.`
      : next.now ? `Сейчас король — ${current.name}, с ним разговора ещё не было. Осталось ${span(current.to - now)}.`
        : `Сейчас король — ${current.name}, он уже отмечен. Ближайший нужный — ${next.name}, ${when(next)}.`} /></div>}
    {state?.member?.apiDisabled && <div className="wk-w"><Rich text="Inventory API выключен, поэтому не видно, есть ли уже King Talisman." /></div>}
    {!current && <div className="wk-w">Расписание устарело. Обнови страницу.</div>}
    {!left.length && <div className="wk-w"><Rich text={`King Talisman приходит в инвентарь сам. Не пришёл — проверь отметки. Уже был и пропал — ${kings.rebuy.npc} продаёт его снова за ${num(kings.rebuy.coins)} монет.`} /></div>}
    <div className="wk-king-list">{rows.map(r => <label key={r.name} className={`check wk-king${readOnly ? ' ro' : ''}${r.now ? ' now' : ''}${r.marked ? ' done' : ''}`}>
      {!readOnly && <input type="checkbox" checked={r.marked} onChange={e => mark(r.name, e.target.checked)} />}
      <span>{r.name}</span>{r.from != null && <small>{when(r)}</small>}
    </label>)}</div>
    <div className="wk-w"><Rich text={readOnly ? 'Отметить, с кем уже был разговор, можно в своём профиле.'
      : 'Hypixel не сообщает, с кем из королей был разговор, поэтому отметки ставятся вручную. Не помнишь, с кем уже был? Поговори с нынешним и отметь его: если он новый, игра напишет в чат, сколько королей уже есть.'} /></div>
    {!readOnly && rows.some(r => r.marked) && <><button type="button" className="link small wk-more" onClick={() => setMarks(Object.fromEntries(rows.map(r => [r.name, false])))}>Снять отметки</button><AccountNotice /></>}
  </div>;
}
