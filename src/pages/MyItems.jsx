// «Твои вещи» (Заработок): что из вещей игрока можно продать без вреда для плана и как изменились цены его вещей.
// Данные: /api/my-items (расчёт core market/my-items.js). «Нужно мне» прячет вещь из списка в этом браузере (свой список у каждого профиля).
import { useState } from 'react';
import { Empty, Tabs } from '../components/ui.jsx';
import { ItemIcon } from '../components/ItemIcon.jsx';
import { coins, num, useApi, useProfileStore } from '../api.js';
import { DEC } from '../i18n.js';
import { Rich } from '../guides/Rich.jsx';

const signed = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${coins(Math.abs(v))}`;
const pctTxt = p => `${p > 0 ? '+' : p < 0 ? '−' : ''}${String(Math.abs(p)).replace('.', DEC)}%`;

function Stat({ label, value, sub, cls = '' }) {
  return (
    <div className="mi-stat">
      <div className="muted small">{label}</div>
      <div className={`mi-stat-v ${cls}`}>{value}</div>
      {sub && <div className="muted tiny">{sub}</div>}
    </div>
  );
}

export default function MyItems({ openItem }) {
  const { data, error } = useApi('/my-items', []);
  const [hidden, setHidden] = useProfileStore('sb-mine-hidden', []);
  const [period, setPeriod] = useState('d1');
  const [last, setLast] = useState(null);
  if (error) return <Empty>Не удалось загрузить вещи: {error}</Empty>;
  if (!data) return <div className="loader"><div className="spinner" /></div>;
  if (data.apiDisabled) return <Empty>У профиля закрыт доступ к инвентарю в настройках API Hypixel: вещи не видны.</Empty>;
  if (!data.market) return <Empty>На этом профиле Bazaar и аукцион недоступны: продавать можно только NPC — это на странице «Запасы» → «Что продать».</Empty>;

  const hide = new Set(hidden || []);
  const idle = data.idle.filter(x => !hide.has(x.id));
  const sellSum = idle.reduce((s, x) => s + x.sell, 0) + data.totals.sacks;
  const moves = data.moves?.[period] || [];
  const total = data.moveTotal?.d1 || 0;
  const nw = data.networth;
  const hideOne = x => { setHidden([...(hidden || []), x.id]); setLast(x); };
  const undo = () => { setHidden((hidden || []).filter(id => id !== last?.id)); setLast(null); };

  return (
    <div className="mi" data-news="my-items">
      <div className="mi-stats">
        <Stat label="Можно продать сейчас" value={coins(sellSum)} sub="вещи без дела и мешки, после налога" cls="gold" />
        <Stat label="Твои вещи за сутки" value={signed(total)} sub="по вещам с живым рынком" cls={total > 0 ? 'green' : total < 0 ? 'red' : ''} />
        {nw && <Stat label="Стоимость профиля" value={coins(nw.total)} sub={`вещи ${coins(nw.items)} · питомцы ${coins(nw.pets)} · мешки ${coins(nw.sacks)}`} />}
      </div>

      <section className="mi-card">
        <h4 className="sub-h">Лежит без дела</h4>
        <p className="muted small"><Rich text="Снаряжение в рюкзаках и Ender Chest, которое не нужно ни одному шагу плана: заменено лучшим, лишняя копия или не входит в рабочие наборы. Museum и Soulbound сюда не попадают. «Вложено» больше цены продажи: камни, чары и звёзды покупатели доплачивают не полностью." /></p>
        {idle.length ? idle.map(x => (
          <div key={x.id + x.where} className="mi-idle">
            <button className="mt-item-btn" onClick={() => openItem(x.id)} title="Открыть карточку предмета"><ItemIcon id={x.id} size={34} /></button>
            <div className="mi-name">
              <button className="link-btn" onClick={() => openItem(x.id)}>{x.name}</button>
              <div className="muted tiny">{x.where}{x.sold24 ? ` · продаж в сутки: ${num(x.sold24)}` : ''}</div>
              <span className={`mi-reason ${x.kind}`}><Rich text={x.reason} /></span>
            </div>
            <div className="mi-num gold">{coins(x.sell)}<small>продашь за</small></div>
            <div className="mi-num">{x.invested ? coins(x.invested) : '—'}<small>вложено</small></div>
            <button className="chip" onClick={() => hideOne(x)}>Нужно мне</button>
          </div>
        )) : <Empty>Лишнего снаряжения дороже 5 млн не нашлось.</Empty>}
        {last && <div className="mi-undo small">Скрыто: {last.name}. <button className="chip" onClick={undo}>Вернуть</button></div>}
        {!last && hide.size > 0 && <div className="mi-undo small muted">Скрыто вещей: {hide.size}. <button className="chip" onClick={() => setHidden([])}>Показать все</button></div>}
      </section>

      <div className="mi-two">
        <section className="mi-card">
          <h4 className="sub-h">Подорожало и подешевело у тебя</h4>
          <p className="muted small"><Rich text="Только вещи из профиля и только с живым рынком: на аукционе от 10 продаж в сутки. Сумма — по твоему количеству." /></p>
          <Tabs value={period} onChange={setPeriod} tabs={[{ id: 'd1', label: 'За сутки' }, { id: 'd7', label: 'За неделю' }]} />
          {moves.length ? moves.map(m => (
            <div key={m.id} className="item-line" onClick={() => openItem(m.id)}>
              <ItemIcon id={m.id} size={26} />
              <div className="grow">{m.name}{m.count > 1 && <span className="muted tiny"> ×{num(m.count)}</span>}</div>
              <span className="muted tiny">{signed(m.delta)}</span>
              <b className={m.pct > 0 ? 'green' : 'red'}>{pctTxt(m.pct)}</b>
            </div>
          )) : <Empty>Цены твоих вещей почти не менялись.</Empty>}
        </section>
        <section className="mi-card">
          <h4 className="sub-h">Мешки: что продать</h4>
          <p className="muted small"><Rich text="Самое дорогое из Sacks. Sell Offer на Bazaar даёт чуть больше, но надо подождать." /></p>
          {data.sacks.length ? data.sacks.map(s => (
            <div key={s.id} className="item-line" onClick={() => openItem(s.id)}>
              <ItemIcon id={s.id} size={26} />
              <div className="grow">{s.name} <span className="muted tiny">×{num(s.count)}</span></div>
              <b className="gold">{coins(s.now)}</b>
              {s.wait > s.now && <span className="muted tiny">ордером {coins(s.wait)}</span>}
            </div>
          )) : <Empty>В мешках нет ничего дорогого.</Empty>}
          <p className="muted tiny"><a href="#/stash/sell">Всё, что можно продать, — «Запасы» → «Что продать»</a></p>
        </section>
      </div>

      <p className="muted tiny mi-foot">
        Надетое снаряжение, Wardrobe, Accessory Bag и рабочие наборы сюда не попадают. Общий рынок:{' '}
        <a href="#/money/snipes">дешёвые лоты AH</a> и <a href="#/money/movers">движение цен</a>.
      </p>
    </div>
  );
}
