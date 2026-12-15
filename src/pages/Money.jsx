import { closeOnEscape } from '../dialogs.js';
import { LOCALE, DEC } from '../i18n.js';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Card, Tabs, Empty, Badge } from '../components/ui.jsx';
import { ItemIcon } from '../components/ItemIcon.jsx';
import { coins, num, useApi, useHashTab, saveLocal, friendlyError, useProfileStore } from '../api.js';
import { useApp } from '../App.jsx';
import { PassiveTab } from './Wealth.jsx';
import MyItems from './MyItems.jsx';
import MethodLoadout from './MoneyLoadout.jsx';
import { RefsProvider, Rich } from '../guides/Rich.jsx';
import { openNewsLink } from '../newsLinks.jsx'; // «подсказки по тексту», как в гайдах
import { Ico, Px } from '../components/Icons.jsx';
import { isNoMarket, noMarketMoney } from '../noMarket.js';
import { availGroup, methodState, STATE_TEXT, parseCoins } from './moneyFilters.js';
import { playTime, useDianaBurrows, DianaBurrowsPick, usePlayDay, PlayDayPick, setPaceOwner, useMoneySessions, sessionsQuery, ownerKey } from './playTime.jsx';

// ---------- общие помощники вкладки ----------

/** Фильтр, который запоминается в браузере: не нужно выставлять заново при каждом заходе */
function useStored(key, init) {
  const [v, setV] = useState(() => {
    try { const s = localStorage.getItem('sb-money-' + key); return s == null ? init : JSON.parse(s); } catch { return init; }
  });
  const set = x => { setV(x); saveLocal('sb-money-' + key, JSON.stringify(x)); };
  return [v, set];
}

const PRICE_BANDS = [
  ['', 'Любая цена'], ['0-100000', 'до 100 тыс.'], ['0-1000000', 'до 1 млн'], ['0-10000000', 'до 10 млн'],
  ['0-100000000', 'до 100 млн'], ['1000000-100000000', '1–100 млн'], ['100000000-', 'от 100 млн'],
];
const inBand = (v, band) => {
  if (!band) return true;
  const [lo, hi] = band.split('-').map(x => (x === '' ? null : Number(x)));
  return (lo == null || v >= lo) && (hi == null || v <= hi);
};
const pct = (v, d = 1) => (v == null || isNaN(v) ? '—' : `${v.toFixed(d).replace('.', DEC)}%`);
const lc = s => String(s || '').toLowerCase();
// время ковки Forge: улучшения буров и часть деталей куются за секунды — «0,02 ч» не читается
const forgeDur = h => (h >= 1 ? `${(Math.round(h * 100) / 100).toLocaleString(LOCALE)} ч` : h * 60 >= 1 ? `${Math.round(h * 60)} мин` : `${Math.max(1, Math.round(h * 3600))} с`);
const RISK_CLS = { низкий: 'low', средний: 'mid', высокий: 'high', low: 'low', mid: 'mid', high: 'high' };

/** Чипы категорий с количеством: «Все 40 · Farming 12 · Добыча 7…» */
function CatChips({ rows, value, onChange, field = 'category', allLabel = 'Все' }) {
  const counts = useMemo(() => {
    const m = new Map();
    for (const r of rows || []) { const c = r[field] || 'Прочее'; m.set(c, (m.get(c) || 0) + 1); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [rows, field]);
  if (counts.length < 2) return null;
  return (
    <div className="chips mt-chips" role="group" aria-label="Категория">
      <button className={`chip ${!value ? 'active' : ''}`} onClick={() => onChange('')}>{allLabel} <span className="mt-count">{rows.length}</span></button>
      {counts.map(([c, n]) => <button key={c} className={`chip ${value === c ? 'active' : ''}`} onClick={() => onChange(value === c ? '' : c)}>{c} <span className="mt-count">{n}</span></button>)}
    </div>
  );
}

function Pick({ label, value, onChange, options }) {
  return (
    <label className="mt-pick"><span>{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </label>
  );
}

function Toggle({ checked, onChange, children }) {
  return <label className="mt-toggle"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />{children}</label>;
}

/**
 * Таблица с сортировкой по любому столбцу и раскрывающимися строками.
 * cols: { key, label, sort?: row => число|строка (по умолчанию row[key]), render?: row => узел, cls?, title?, nosort? }
 * Клик по заголовку: по убыванию → по возрастанию → как было. На телефоне — выпадающий список сортировки.
 */
function SortTable({ cols, rows, rowKey, expand, storeKey, empty = 'Ничего не подходит под фильтры.' }) {
  const [sort, setSort] = useStored('sort-' + storeKey, null); // { key, dir }
  const [open, setOpen] = useState(null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = cols.find(c => c.key === sort.key);
    if (!col) return rows;
    const get = col.sort || (r => r[col.key]);
    return [...rows].sort((a, b) => {
      const x = get(a), y = get(b);
      if (typeof x === 'string' || typeof y === 'string') return String(x ?? '').localeCompare(String(y ?? ''), LOCALE) * sort.dir;
      return ((x ?? -Infinity) - (y ?? -Infinity)) * sort.dir || 0;
    });
  }, [rows, sort, cols]);
  const isText = key => { const c = cols.find(x => x.key === key); return c?.text; };
  const click = key => setSort(!sort || sort.key !== key ? { key, dir: isText(key) ? 1 : -1 } : sort.dir === (isText(key) ? 1 : -1) ? { key, dir: -sort.dir } : null);
  const sortable = cols.filter(c => !c.nosort && c.label);
  return (
    <>
      <label className="bz-sort-m muted small">Сортировка:{' '}
        <select value={sort ? `${sort.key}:${sort.dir}` : ''} onChange={e => { const [key, dir] = e.target.value.split(':'); setSort(key ? { key, dir: Number(dir) } : null); }}>
          <option value="">как советует сайт</option>
          {sortable.flatMap(c => c.text
            ? [<option key={c.key + '1'} value={`${c.key}:1`}>{c.label}: А→Я</option>]
            : [<option key={c.key + '-1'} value={`${c.key}:-1`}>{c.label}: больше</option>, <option key={c.key + '1'} value={`${c.key}:1`}>{c.label}: меньше</option>])}
        </select>
      </label>
      {!sorted.length ? <Empty>{empty}</Empty> : (
        <div className="table-wrap">
          <table className="table mt">
            <thead><tr>
              {expand && <th aria-label="Подробнее" />}
              {cols.map(c => c.nosort || !c.label
                ? <th key={c.key} className={c.cls} title={c.title}>{c.label}</th>
                : <th key={c.key} className={`sortable ${c.cls || ''}`} title={c.title || 'Сортировать'} onClick={() => click(c.key)} aria-sort={sort?.key === c.key ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined}>
                    {c.label}{sort?.key === c.key ? (sort.dir > 0 ? ' ▲' : ' ▼') : ''}
                  </th>)}
            </tr></thead>
            <tbody>{sorted.map(r => {
              const k = rowKey(r);
              const isOpen = open === k;
              return (
                <Fragment key={k}>
                  <tr className={`clickable-row ${isOpen ? 'mt-open' : ''}`} onClick={() => expand && setOpen(isOpen ? null : k)} aria-expanded={expand ? isOpen : undefined}>
                    {expand && <td className="mt-chev" aria-hidden="true">{isOpen ? '▾' : '▸'}</td>}
                    {cols.map(c => <td key={c.key} className={c.cls} data-label={c.label || undefined}>{c.render ? c.render(r) : r[c.key]}</td>)}
                  </tr>
                  {isOpen && <tr className="mt-detail"><td colSpan={cols.length + 1}>{expand(r)}</td></tr>}
                </Fragment>
              );
            })}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

/** Ячейка «иконка + название»: клик по ним открывает карточку предмета, а не раскрывает строку */
function ItemCell({ id, name, sub, openItem }) {
  return (
    <span className="mt-item">
      <button className="mt-item-btn" onClick={e => { e.stopPropagation(); openItem(id); }} title="Открыть карточку предмета"><ItemIcon id={id} size={30} /></button>
      <span className="mt-item-name"><button className="link-btn" onClick={e => { e.stopPropagation(); openItem(id); }}>{name}</button>{sub && <span className="muted tiny">{sub}</span>}</span>
    </span>
  );
}

function Count({ shown, total }) {
  return <div className="muted tiny mt-shown">Показано {shown} из {total}. Нажми на строку, чтобы раскрыть подробности; на название — чтобы открыть предмет.</div>;
}

// ---------- Культуры ----------

const fmtFF = v => num(Math.round(v || 0));

function Crops() {
  // Общий Farming Fortune по умолчанию сайт считает по снаряжению профиля; своё число запоминается у каждого профиля.
  // Fortune культуры = общий + инструмент этой культуры + Crop Upgrade — считается на сервере (core market/crop-fortune.js).
  const [ffRaw, setFf] = useProfileStore('sb-farming-general', null);
  const stored = Number(ffRaw) || null;
  const { data } = useApi(stored ? `/market/crops?fortune=${stored}` : '/market/crops', [], { keep: true });
  if (!data) return <div className="loader"><div className="spinner" /></div>;
  if (!data.length) return <Empty>Цены Bazaar загружаются…</Empty>;
  const g = data[0].general;
  const perCrop = !!data[0].ff;
  const ff = stored || g?.used || data[0].fortune || 1500;
  const max = Math.max(...data.map(c => c.perHour || 0)) || 1;
  const ffMax = Math.max(...data.map(c => c.fortune || 0)) || 1;
  const best = data[0];
  const next = data.flatMap(c => (c.next || []).map(n => ({ ...n, name: c.name }))).filter(n => n.gain > 0).sort((a, b) => b.gain - a.gain).slice(0, 5);
  return (
    <div className="cr" data-news="crops">
      <div className="mi-stats">
        <div className="mi-stat"><div className="muted small">Лучшая культура</div><div className="mi-stat-v gold">{best.name}</div><div className="muted tiny">{coins(best.perHour)}/ч · Fortune {fmtFF(best.fortune)}</div></div>
        {g && <div className="mi-stat"><div className="muted small">Общий Farming Fortune</div><div className="mi-stat-v">≈{fmtFF(g.used)}</div><div className="muted tiny">{g.custom ? 'своё значение' : g.note || 'по снаряжению профиля'}</div></div>}
        {perCrop && <div className="mi-stat"><div className="muted small">Было в расчёте</div><div className="mi-stat-v muted">{fmtFF(best.wasFortune)}</div><div className="muted tiny">одно число на все культуры</div></div>}
      </div>
      <div className="budget">
        <span>Общий Farming Fortune:</span>
        <input type="range" min="0" max="2500" step="10" value={ff} onChange={e => setFf(+e.target.value)} aria-label="Общий Farming Fortune" />
        <b>{fmtFF(ff)}</b>
        {stored && <button className="chip" onClick={() => setFf(null)}>по снаряжению</button>}
        <span className="muted tiny"><Rich text="Без инструмента в руке: броня, Equipment, аксессуары, питомец, Farming и Anita. Бонусы сетов и временные бонусы не входят: если в Stats больше, поставь своё число. Расчёт при ~19,5 блока/с и 90% времени в фарме, только урожай без Pests." /></span>
      </div>
      <div className="table-wrap">
        <table className="table cr-table">
          <thead><tr><th>Культура</th><th>Fortune</th>{perCrop && <><th className="num">Инструмент</th><th className="num hide-sm">Crop Upgrade</th></>}<th className="num">В час</th><th className="hide-sm"></th>{perCrop && <th className="num hide-sm">Было</th>}</tr></thead>
          <tbody>{data.map((c, i) => {
            const f = c.ff;
            return (
              <tr key={c.id} className={i ? '' : 'row-current'}>
                <td><div className="cr-name"><ItemIcon id={c.id} size={28} /><div>{c.name}<div className="muted tiny">≈{num(c.items)} шт/ч · {c.unit ? `${c.unit.toLocaleString(LOCALE, { maximumFractionDigits: 2 })} за шт` : 'не продаётся'} · продавать: {c.sellAsName || c.name}</div>{c.volumeWarning && <div className="tiny crop-warn">{c.volumeWarning}</div>}</div></div></td>
                <td><div className="cr-ff">{f && <div className="cr-parts" title={`${fmtFF(f.general)} + ${fmtFF(f.tool + f.toolFF)} + ${f.upgrade}`}><i className="p1" style={{ width: `${f.general / ffMax * 100}%` }} /><i className="p2" style={{ width: `${(f.tool + f.toolFF) / ffMax * 100}%` }} /><i className="p3" style={{ width: `${f.upgrade / ffMax * 100}%` }} /></div>}<b>{fmtFF(c.fortune)}</b></div></td>
                {perCrop && <><td className="num">{f.toolId ? <span title={f.toolName}>+{fmtFF(f.tool + f.toolFF)}<div className="muted tiny">{f.toolName}</div></span> : <span className="muted tiny">нет</span>}</td>
                  <td className="num hide-sm">{f.upgradeLvl}/9</td></>}
                <td className="num gold"><b>{coins(c.perHour)}</b></td>
                <td className="hide-sm"><div className="cr-bar"><div style={{ width: `${(c.perHour / max) * 100}%` }} /></div></td>
                {perCrop && <td className="num hide-sm muted">{c.wasPerHour != null ? <>{coins(c.wasPerHour)} <span className={c.perHour >= c.wasPerHour ? 'green' : 'red'}>{c.perHour >= c.wasPerHour ? '▲' : '▼'}</span></> : '—'}</td>}
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      {perCrop && <div className="cr-legend muted tiny"><span className="p1">общий Fortune</span><span className="p2">инструмент культуры</span><span className="p3">Crop Upgrade (+5 за уровень)</span></div>}
      {next.length > 0 && <>
        <h4 className="sub-h">Что поднять дальше</h4>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Шаг</th><th className="num">Fortune</th><th className="num">Цена</th><th className="num">+ в час</th><th className="num hide-sm">Окупится</th></tr></thead>
            <tbody>{next.map(n => (
              <tr key={n.kind + n.crop}>
                <td><div className="cr-name"><ItemIcon id={n.kind === 'tool' ? n.to : n.crop} size={24} /><span>{n.kind === 'tool' ? `${n.name}: инструмент Mk. III` : `Crop Upgrade: ${n.name} ${n.from} → ${n.to}`}</span></div></td>
                <td className="num">{n.approx ? '~' : ''}+{fmtFF(n.fortune)}</td>
                <td className="num">{n.kind === 'upgrade' ? 'Brass' : n.cost ? `~${coins(n.cost)}` : '—'}</td>
                <td className="num green">+{coins(n.gain)}</td>
                <td className="num hide-sm">{n.payback ? (n.payback < 48 ? `${num(Math.ceil(n.payback))} ч` : `${num(Math.ceil(n.payback / 24))} дн.`) : '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className="muted tiny"><Rich text="Mk. III примерно даёт столько Fortune культуры, сколько твои другие Mk. III. Цена — лот на аукционе минус продажа нынешнего инструмента." /></p>
      </>}
    </div>
  );
}

// ---------- Флипы Bazaar ----------

/** Свободные монеты профиля в млн: кошелёк + банк (кооп и личный). Нет данных — 50 млн. */
const liquidM = m => {
  const v = (Number(m?.purse) || 0) + (Number(m?.bank) || 0) + (Number(m?.personalBank) || 0);
  return v > 0 ? Math.max(1, Math.round(v / 1e6)) : 50;
};

function Flips({ openItem, liquid = 50 }) {
  const [risky, setRisky] = useStored('flips-risky', false);
  // Капитал по умолчанию — твои монеты; своё число запоминается
  const [capitalStored, setCapital] = useStored('flips-capital-v2', null);
  const capital = capitalStored ?? liquid;
  const [cat, setCat] = useStored('flips-cat', '');
  const [band, setBand] = useStored('flips-band', '');
  const [minWeek, setMinWeek] = useStored('flips-week', '');
  const [q, setQ] = useState('');
  const budget = Math.max(1, Number(capital) || 50) * 1e6;
  const [orders, setOrders] = useStored('flips-orders', 14);
  const { data } = useApi(`/market/flips/bazaar?limit=150&budget=${budget}&orders=${orders}${risky ? '&risky=1' : ''}`, [risky, budget, orders], { keep: true });
  const rows = useMemo(() => (data || []).filter(f =>
    (!cat || f.category === cat) && inBand(f.buyAt, band) && (!minWeek || f.weeklyCoins >= Number(minWeek)) && (!q || lc(f.name).includes(lc(q)) || lc(f.id).includes(lc(q)))), [data, cat, band, minWeek, q]);
  if (!data) return <div className="loader"><div className="spinner" /></div>;
  const cols = [
    { key: 'name', label: 'Товар', text: true, render: f => <ItemCell id={f.id} name={f.name} sub={f.category} openItem={openItem} /> },
    { key: 'buyAt', label: 'Ордер на покупку', cls: 'num', render: f => coins(f.buyAt) },
    { key: 'sellAt', label: 'Продавать по', cls: 'num', render: f => coins(f.sellAt) },
    { key: 'margin', label: 'Маржа', cls: 'num green', render: f => coins(f.margin) },
    { key: 'marginPct', label: 'Маржа %', cls: 'num', render: f => pct(f.marginPct) },
    { key: 'weeklyCoins', label: 'Оборот/нед.', cls: 'num', title: 'Сколько монет проходит через товар за неделю (по меньшей стороне)', render: f => coins(f.weeklyCoins) },
    { key: 'risk', label: 'Риск', sort: f => ({ низкий: 1, средний: 2, высокий: 3 }[f.risk] || 0), render: f => <span className={`mt-risk ${RISK_CLS[f.risk] || ''}`}>{f.risk}</span> },
    { key: 'perHour', label: '~Прибыль/ч', cls: 'num gold', render: f => coins(f.perHour) },
  ];
  const expand = f => (
    <div className="mt-more">
      <p>{f.howRu}</p>
      <div className="mt-facts">
        <span><b>{num(f.weekly)}</b> шт. в неделю продают и покупают</span>
        <span><b>{f.unitsPerHour >= 1 ? `~${num(f.unitsPerHour)}` : 'меньше 1'}</b> шт. в час реально успеть ({f.sharePct ?? 2}% часового оборота{f.capitalLimited ? ', упирается в капитал' : ', в пределах капитала'})</span>
        <span><b>{coins(f.invest)}</b> в ордерах за час</span>
        <span>Конкуренты: <b>{num(f.competition?.buyOrders)}</b> ордеров на покупку, <b>{num(f.competition?.sellOrders)}</b> на продажу</span>
      </div>
      {f.warning && <p className="red small">Похоже на накрутку: {f.warning}</p>}
      <div className="row-gap">
        <a className="chip" href={`#/market/${encodeURIComponent(f.id)}`}><Ico name="chart" size={14} /> График на «Рынке» →</a>
        <button className="chip" onClick={() => openItem(f.id)}>Карточка предмета →</button>
      </div>
    </div>
  );
  const set = data.filter(f => f.set).sort((a, b) => a.set - b.set);
  const setHour = set.reduce((s, f) => s + f.perHour, 0), setInvest = set.reduce((s, f) => s + f.invest, 0);
  return (
    <>
      <section className="fs" data-news="flip-set">
        <div className="mi-stats">
          <div className="mi-stat"><div className="muted small">Капитал</div><div className="mi-stat-v gold">{coins(budget)}</div><div className="muted tiny">{capitalStored == null ? 'кошелёк и банк профиля' : 'своё значение'}</div></div>
          <div className="mi-stat"><div className="muted small">Набор ордеров</div><div className="mi-stat-v">{set.length} из {orders}</div><div className="muted tiny">лимит Bazaar: 14, Bazaar Flipper +7 за уровень</div></div>
          <div className="mi-stat"><div className="muted small">Набор в час</div><div className="mi-stat-v green">≈{coins(setHour)}</div><div className="muted tiny">если перевыставлять, когда выкупят</div></div>
        </div>
        <div className="fs-row">
          <label className="small muted">Капитал, млн: <input type="range" min="1" max="500" step="1" value={Math.min(500, Number(capital) || 1)} onChange={e => setCapital(e.target.value)} aria-label="Капитал, млн" /> <b>{num(Number(capital) || 0)}</b></label>
          <div className="row-gap" role="group" aria-label="Лимит ордеров">{[14, 21, 28].map(n => <button key={n} className={`chip ${orders === n ? 'active' : ''}`} onClick={() => setOrders(n)}>{n} ордеров</button>)}</div>
        </div>
        <div className="fs-slots" style={{ gridTemplateColumns: `repeat(${Math.min(orders, 14)}, minmax(0, 1fr))` }} aria-label="Занятые ордера">
          {Array.from({ length: orders }, (_, i) => set[i]
            ? <button key={i} className="fs-slot on" title={set[i].name} onClick={() => openItem(set[i].id)}><ItemIcon id={set[i].id} size={22} /></button>
            : <div key={i} className="fs-slot">—</div>)}
        </div>
        {set.length > 0 && <div className="table-wrap"><table className="table">
          <thead><tr><th>Товар</th><th className="num hide-sm">Ордер</th><th className="num hide-sm">Штук</th><th className="num">Вложить</th><th className="num hide-sm">Маржа/шт</th><th className="num">В час</th></tr></thead>
          <tbody>{set.map(f => (
            <tr key={f.id} className="clickable-row" onClick={() => openItem(f.id)}>
              <td><div className="cr-name"><ItemIcon id={f.id} size={24} /><span>{f.name}</span></div></td>
              <td className="num hide-sm">{coins(f.buyAt)}</td>
              <td className="num hide-sm">{num(Math.round(f.invest / f.buyAt))}</td>
              <td className="num">{coins(f.invest)}</td>
              <td className="num hide-sm">{coins(f.realMargin)}</td>
              <td className="num green"><b>{coins(f.perHour)}</b></td>
            </tr>
          ))}</tbody>
        </table></div>}
        <p className="small">{set.length < orders
          ? <>Свободно ордеров: {orders - set.length}, денег осталось {coins(Math.max(0, budget - setInvest))}. <Rich text="Больше капитала — больше набор; Bazaar Flipper в Community Shop даёт +7 ордеров." /></>
          : <>Все {orders} ордеров заняты, свободно {coins(Math.max(0, budget - setInvest))}.</>}</p>
        <p className="muted tiny">Набор подбирается по доходу на вложенную монету: дорогие флипы, которые съедают весь капитал, уступают нескольким дешёвым. Полный список — ниже.</p>
      </section>
      <h4 className="sub-h">Все флипы</h4>
      <div className="mt-filters">
        <input className="search mt-search" placeholder="Поиск товара…" value={q} onChange={e => setQ(e.target.value)} />
        <label className="mt-pick" title="По умолчанию — твой кошелёк и банк"><span>Мой капитал, млн</span><input type="number" min="1" step="1" value={capital} onChange={e => setCapital(e.target.value)} /></label>
        <Pick label="Цена товара" value={band} onChange={setBand} options={PRICE_BANDS} />
        <Pick label="Оборот за неделю" value={minWeek} onChange={setMinWeek} options={[['', 'любой'], ['1000000000', 'от 1 млрд'], ['10000000000', 'от 10 млрд'], ['50000000000', 'от 50 млрд']]} />
        <Toggle checked={risky} onChange={setRisky}>Показать рискованные</Toggle>
      </div>
      <CatChips rows={data} value={cat} onChange={setCat} />
      <Count shown={rows.length} total={data.length} />
      <SortTable storeKey="flips" cols={cols} rows={rows} rowKey={f => f.id} expand={expand}
        empty={data.length ? 'Ничего не подходит под фильтры.' : 'Нет выгодных флипов прямо сейчас (или цены ещё грузятся).'} />
    </>
  );
}

// ---------- Крафт и Forge ----------

function Crafts({ openItem, liquid = Infinity }) {
  const { data } = useApi('/market/flips/craft?forge=1&limit=150', []);
  const [affordable, setAffordable] = useStored('crafts-afford', true);
  const [kind, setKind] = useStored('crafts-kind', '');
  const [market, setMarket] = useStored('crafts-market', '');
  const [band, setBand] = useStored('crafts-band', '');
  const [hideLocked, setHideLocked] = useStored('crafts-locked', false);
  const [showOdd, setShowOdd] = useStored('crafts-odd', false);
  const [cat, setCat] = useStored('crafts-cat', '');
  const [q, setQ] = useState('');
  const rows = useMemo(() => (data || []).filter(c =>
    (!kind || c.kind === kind) && (!market || c.market === market) && inBand(c.cost, band) && (!hideLocked || !c.locked) && (!cat || c.category === cat)
    && (!affordable || c.cost <= liquid * 1e6)
    && (showOdd || !c.suspicious) && (!q || lc(c.name).includes(lc(q)) || lc(c.id).includes(lc(q)))), [data, kind, market, band, hideLocked, showOdd, cat, q, affordable, liquid]);
  if (!data) return <div className="loader"><div className="spinner" /></div>;
  if (!data.length) return <Empty>Выгодных крафтов не найдено (или цены ещё грузятся).</Empty>;
  const cols = [
    { key: 'name', label: 'Предмет', text: true, render: c => <ItemCell id={c.id} openItem={openItem} name={<>{c.name}{c.count > 1 ? ` ×${c.count}` : ''}</>}
      sub={<>{c.kind === 'forge' ? 'Forge' : 'Крафт'} · {c.category}{c.locked ? <span className="mt-lock"> · нужно {c.locked.join(', ')}</span> : ''}</>} /> },
    { key: 'cost', label: 'Себестоимость', cls: 'num', render: c => coins(c.cost) },
    { key: 'sell', label: 'Продажа', cls: 'num', title: 'Сколько получишь после налога', render: c => coins(c.sell) },
    { key: 'profit', label: 'Прибыль', cls: 'num green', render: c => coins(c.profit) },
    { key: 'pct', label: 'Маржа %', cls: 'num', render: c => pct(c.pct, 0) },
    { key: 'volumeDay', label: 'Продаж/день', cls: 'num', render: c => num(c.volumeDay) },
    { key: 'perHour', label: '~В час', cls: 'num gold', title: 'Крафт: сколько успеешь продать за час. Forge: доход одного слота в час с учётом спроса', sort: c => c.perHour * (c.slotFill ?? 1), render: c => coins(c.perHour * (c.slotFill ?? 1)) },
    { key: 'hotm', label: 'HotM', cls: 'num', title: 'Какой уровень Heart of the Mountain нужен для рецепта Forge', sort: c => c.hotm || 0,
      render: c => (c.hotm ? <span className={c.locked?.some(x => /HotM/i.test(x)) ? 'red' : ''}>{c.hotm}{c.locked?.some(x => /HotM/i.test(x)) ? ' — закрыто' : ' ✓'}</span> : '—') },
    { key: 'durationH', label: 'Время', cls: 'num', sort: c => c.durationH ?? 0, render: c => (c.durationH ? forgeDur(c.durationH) : 'сразу') },
    { key: 'market', label: 'Где продать', text: true },
  ];
  const expand = c => (
    <div className="mt-more">
      <div className="mt-parts">
        {(c.parts || []).map(p => (
          <button key={p.id} className="mt-part" onClick={() => openItem(p.id)} title="Открыть ингредиент">
            <ItemIcon id={p.id} size={26} /><span>{p.n}× {p.name}</span>
            <span className="muted tiny">{coins(p.unit)} за шт · {p.via === 'craft' ? 'дешевле скрафтить' : p.market || 'рынок'}</span>
          </button>
        ))}
      </div>
      <div className="mt-facts">
        <span>Себестоимость <b>{coins(c.cost)}</b> → продажа <b>{coins(c.sell)}</b> = <b className="green">+{coins(c.profit)}</b></span>
        {c.kind === 'forge' ? <span>Ковка <b>{forgeDur(c.durationH)}</b> на слот, доход слота ≈ <b>{coins((c.perHourLow || 0) * (c.slotFill ?? 1))}–{coins(c.perHour * (c.slotFill ?? 1))}/ч</b>{c.slotFill < 1 ? ' (спроса хватает не на весь слот)' : ''}</span>
          : <span>Продать реально ≈ <b>{(c.craftsPerHour || 0).toLocaleString(LOCALE, { maximumFractionDigits: 1 })}</b> шт. в час, доход ≈ <b>{coins(c.perHourLow)}–{coins(c.perHour)}/ч</b></span>}
        {c.demandDay != null && <span>Спрос: реально продать ≈ <b>{c.demandDay < 1 ? c.demandDay.toLocaleString(LOCALE, { maximumFractionDigits: 1 }) : num(c.demandDay)}</b> шт. в день{c.kind === 'forge' && c.maxSlots != null ? `, слотов под него: ${c.maxSlots < 1 ? 'меньше одного' : Math.round(c.maxSlots)}` : ''}</span>}
        {c.req && <span>{c.req}</span>}
      </div>
      {c.subCrafts?.length > 0 && <p className="muted small">Часть ингредиентов выгоднее скрафтить самому: они отмечены «дешевле скрафтить».</p>}
      {c.warning && <p className="small gold">{c.warning}</p>}
      <button className="chip" onClick={() => openItem(c.id)}>Карточка предмета и рецепт →</button>
    </div>
  );
  return (
    <>
      <div className="mt-filters">
        <input className="search mt-search" placeholder="Поиск предмета…" value={q} onChange={e => setQ(e.target.value)} />
        <Pick label="Тип" value={kind} onChange={setKind} options={[['', 'Крафт и Forge'], ['craft', 'Только крафт'], ['forge', 'Только Forge']]} />
        <Pick label="Где продавать" value={market} onChange={setMarket} options={[['', 'Везде'], ['Bazaar', 'Bazaar'], ['Auction House', 'Auction House']]} />
        <Pick label="Себестоимость" value={band} onChange={setBand} options={PRICE_BANDS} />
        <Toggle checked={affordable} onChange={setAffordable}>{`По карману (до ${num(liquid)} млн)`}</Toggle>
        <Toggle checked={hideLocked} onChange={setHideLocked}>Только открытые рецепты</Toggle>
        <Toggle checked={showOdd} onChange={setShowOdd}>Показать подозрительные</Toggle>
      </div>
      <CatChips rows={data} value={cat} onChange={setCat} />
      <Count shown={rows.length} total={data.length} />
      <SortTable storeKey="crafts" cols={cols} rows={rows} rowKey={c => c.id + c.kind} expand={expand} />
    </>
  );
}

// ---------- Дешёвые лоты AH ----------

function Snipes({ openItem, pricesAt }) {
  const { data } = useApi('/market/flips/snipes?limit=150', []);
  const [cat, setCat] = useStored('snipes-cat', '');
  const [band, setBand] = useStored('snipes-band', '');
  const [minPct, setMinPct] = useStored('snipes-pct', '');
  const [q, setQ] = useState('');
  const rows = useMemo(() => (data || []).filter(f => (!cat || f.category === cat) && inBand(f.price, band) && (!minPct || f.pct >= Number(minPct))
    && (!q || lc(f.name).includes(lc(q)) || lc(f.id).includes(lc(q)))), [data, cat, band, minPct, q]);
  if (!data) return <div className="loader"><div className="spinner" /></div>;
  // Аукцион не загрузился — это не «дешёвых лотов нет», а «не видно лотов вообще»
  if (!data.length && pricesAt?.auctionsError && !pricesAt?.auctions) return <Empty>Не удалось загрузить аукцион: {friendlyError(pricesAt.auctionsError)}. Сервер попробует снова через 3 минуты.</Empty>;
  if (!data.length) return <Empty>Сейчас нет лотов заметно дешевле рынка (скан раз в 3 минуты).</Empty>;
  const copy = (e, cmd) => { e.stopPropagation(); navigator.clipboard?.writeText(cmd); };
  const cols = [
    { key: 'name', label: 'Предмет', text: true, render: f => <ItemCell id={f.id} name={f.name} sub={f.category} openItem={openItem} /> },
    { key: 'price', label: 'Цена лота', cls: 'num', render: f => coins(f.price) },
    { key: 'second', label: 'Следующий лот', cls: 'num', render: f => coins(f.second) },
    { key: 'median', label: 'Медиана продаж', cls: 'num', render: f => coins(f.median) },
    { key: 'sold24h', label: 'Продаж/сутки', cls: 'num', render: f => num(f.sold24h) },
    { key: 'profit', label: 'Выгода', cls: 'num green', title: 'После комиссии аукциона', render: f => coins(f.profit) },
    { key: 'pct', label: 'Выгода %', cls: 'num', render: f => pct(f.pct, 0) },
    { key: 'command', label: 'Команда', nosort: true, render: f => f.command ? <code onClick={e => copy(e, f.command)} title="Нажми, чтобы скопировать">{f.command}</code> : '—' },
  ];
  const expand = f => (
    <div className="mt-more">
      <p>Лот стоит <b>{coins(f.price)}</b>, а следующий по цене — <b>{coins(f.second)}</b>; за сутки такие продавались <b>{num(f.sold24h)}</b> раз по медиане <b>{coins(f.median)}</b>. Если купить и перевыставить по меньшей из двух цен, после комиссии останется ≈<b className="green">{coins(f.profit)}</b>.</p>
      <p className="muted small">Лоты выкупают за секунды, а список обновляется раз в 3 минуты. Перед покупкой проверь звёзды, чары и Reforge: цена рынка дана для обычного предмета.</p>
      <div className="chips">
        {f.command && <button className="chip" onClick={e => copy(e, f.command)}>Скопировать {f.command}</button>}
        <button className="chip" onClick={() => openItem(f.id)}>Карточка предмета →</button>
      </div>
    </div>
  );
  return (
    <>
      <div className="mt-filters">
        <input className="search mt-search" placeholder="Поиск предмета…" value={q} onChange={e => setQ(e.target.value)} />
        <Pick label="Цена лота" value={band} onChange={setBand} options={PRICE_BANDS} />
        <Pick label="Выгода" value={minPct} onChange={setMinPct} options={[['', 'любая'], ['10', 'от 10%'], ['25', 'от 25%'], ['50', 'от 50%']]} />
      </div>
      <CatChips rows={data} value={cat} onChange={setCat} />
      <Count shown={rows.length} total={data.length} />
      <SortTable storeKey="snipes" cols={cols} rows={rows} rowKey={f => f.id + f.auction} expand={expand} />
    </>
  );
}

// ---------- Движение цен ----------

function Movers({ openItem }) {
  const [period, setPeriod] = useState('d1');
  const [market, setMarket] = useStored('movers-market', '');
  const [cat, setCat] = useStored('movers-cat', '');
  const [q, setQ] = useState('');
  const { data } = useApi(`/market/movers?period=${period}`, [period]);
  const all = useMemo(() => [...(data?.up || []), ...(data?.down || [])], [data]);
  const keep = r => (!market || r.market === market) && (!cat || r.category === cat) && (!q || lc(r.name).includes(lc(q)) || lc(r.id).includes(lc(q)));
  const col = (title, rows, up) => (
    <div className="grow">
      <h4 className="sub-h">{title}</h4>
      {rows?.length ? rows.map(r => (
        <div key={r.id} className="item-line" onClick={() => openItem(r.id)}>
          <ItemIcon id={r.id} size={30} /><div className="grow">{r.name}<div className="muted tiny">{r.category ? `${r.category} · ` : ''}{r.market}{r.weekly ? ` · оборот ${coins(r.weekly)}/нед` : r.lots ? ` · лотов: ${r.lots}` : ''}</div></div>
          <div className="tiny muted">{coins(r.from)} → {coins(r.now)}</div><b className={up ? 'green' : 'red'}>{r.pct > 0 ? '+' : ''}{r.pct.toFixed(1).replace('.', DEC)}%</b>
          {(r.market === 'Bazaar' || r.market === 'Auction House') && <a className="mv-chart" href={`#/market/${r.market === 'Bazaar' ? '' : 'ah:'}${encodeURIComponent(r.id)}`} onClick={e => e.stopPropagation()} title="Открыть график на «Рынке»" aria-label="График на «Рынке»"><Ico name="chart" size={16} /></a>}
        </div>
      )) : <Empty>{data && all.length ? 'Ничего не подходит под фильтры.' : 'История цен ещё копится.'}</Empty>}
    </div>
  );
  return (
    <>
      <Tabs value={period} onChange={setPeriod} tabs={[{ id: 'd1', label: 'За сутки' }, { id: 'd7', label: 'За неделю' }]} />
      <div className="muted tiny" style={{ margin: '4px 0 8px' }}>Сравниваем с медианой цены вокруг начала периода. Скачки больше ±100% показываем только у товаров с оборотом от 1 млрд в неделю, а на аукционе — у вещей от 1 млн с 20+ продажами в сутки: на тонком рынке это обычно один лот или ордер, а не движение цены.</div>
      {all.length > 0 && (
        <>
          <div className="mt-filters">
            <input className="search mt-search" placeholder="Поиск товара…" value={q} onChange={e => setQ(e.target.value)} />
            <Pick label="Рынок" value={market} onChange={setMarket} options={[['', 'Bazaar и аукцион'], ['Bazaar', 'Bazaar'], ['Auction House', 'Auction House']]} />
          </div>
          <CatChips rows={all} value={cat} onChange={setCat} />
        </>
      )}
      <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>{col('Растут', data?.up?.filter(keep), true)}{col('Падают', data?.down?.filter(keep), false)}</div>
    </>
  );
}

// ---------- Методы ----------

// Требование метода: статус от сервера (ok/no/soft/unk) и то, что есть у игрока сейчас
function ReqLine({ r }) {
  return <span className={`req-line ${r.status}`}><i /><span><Rich text={r.text} />{r.have && <span className="req-have"> — {r.have}</span>}{r.soft && r.status !== 'ok' ? <span className="req-have"> (желательно)</span> : ''}</span></span>;
}

// Окупаемость — в часах игры (playTime.js); здесь только короткий формат для остальных сроков
const hours = h => (h < 1 ? 'меньше часа' : `≈${num(Math.round(h))} ч`);
// «без вложений» не пишем: если что-то неизвестно (цена, закрытый инвентарь, требование), так и говорим
// Насколько расчёт личный (core: fit, paceTypical) — метка на каждой карточке
const FIT_TEXT = { sessions: 'по твоим сессиям', profile: 'по профилю', market: 'по ценам, темп типичный', estimate: 'общий ориентир' };
const fitLabel = mt => (mt.fit === 'profile' && mt.paceTypical ? 'по профилю, темп типичный' : FIT_TEXT[mt.fit] || null);
const startLabel = mt => (mt.startCost ? `старт ${coins(mt.startCost)}${mt.startKnown === false ? '+' : ''}` : mt.startKnown === false ? 'вложения неизвестны' : mt.ready ? 'вещи уже есть' : 'без покупок');
const RISK_ORDER = { low: 1, mid: 2, high: 3 };


const METHOD_SORTS = {
  '': ['как советует сайт', null],
  income: ['доход в час', (a, b) => (b.coinsPerHour || 0) - (a.coinsPerHour || 0)],
  start: ['меньше вложений', (a, b) => (a.startCost || 0) - (b.startCost || 0) || (b.coinsPerHour || 0) - (a.coinsPerHour || 0)],
  payback: ['быстрее окупается', (a, b) => (a.paybackHours ?? (a.buyCost ? Infinity : 0)) - (b.paybackHours ?? (b.buyCost ? Infinity : 0)) || (b.coinsPerHour || 0) - (a.coinsPerHour || 0)],
  reqs: ['ближе к открытию', (a, b) => (a.missingHard || 0) - (b.missingHard || 0) || (b.reqDone / (b.reqTotal || 1)) - (a.reqDone / (a.reqTotal || 1))],
  risk: ['меньше риска', (a, b) => (RISK_ORDER[a.risk] || 9) - (RISK_ORDER[b.risk] || 9) || (b.coinsPerHour || 0) - (a.coinsPerHour || 0)],
  name: ['по названию', (a, b) => a.title.localeCompare(b.title, LOCALE)],
};

const fmtChance = c => (c >= 1 ? '100%' : `${(c * 100).toLocaleString(LOCALE, { maximumFractionDigits: c < 0.00001 ? 5 : c < 0.0001 ? 4 : c < 0.001 ? 3 : 2 })}%`);
/** «раз в 3 ч», «раз в 420 ч (~18 дней игры по 24 ч)»: как часто в среднем выпадает дроп при расчётном темпе. */
const fmtEvery = h => {
  if (!(h > 0) || !isFinite(h)) return null;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} мин`;
  const r = h < 10 ? Math.round(h * 10) / 10 : Math.round(h);
  return h >= 48 ? `${num(r)} ч (это ~${num(Math.round(h / 24))} сут. непрерывной игры)` : `${num(r)} ч`;
};

const TAG_ICON = { Mining: 'DIAMOND_PICKAXE', Slayers: 'REVENANT_FLESH', Dungeons: 'WITHER_SKELETON_SKULL', 'Crimson Isle': 'MAGMA_CREAM', Fishing: 'FISHING_ROD', Farming: 'WHEAT', Торговля: 'GOLD_INGOT', Перепродажа: 'ANVIL', Мобы: 'IRON_SWORD', Ивенты: 'CAKE', Питомцы: 'BONE', Миньоны: 'COBBLESTONE', Сбор: 'JUNGLE_LOG', Rift: 'ENDER_EYE', Ежедневно: 'CLOCK' };
const methodIcon = mt => mt.top?.[0]?.id || mt.breakdown?.[0]?.id || TAG_ICON[mt.tag] || 'GOLD_INGOT';
/** Доля удачи 0..1 → стабильная и удачная части дохода в час */
const luckParts = mt => (mt.luckShare != null && mt.coinsPerHour ? [mt.coinsPerHour * (1 - mt.luckShare), mt.coinsPerHour * mt.luckShare] : null);
const pctDone = mt => (mt.future && mt.coinsPerHour ? Math.max(1, Math.min(100, Math.round(mt.coinsPerHour / mt.future * 100))) : null);

function LuckBar({ mt }) {
  const p = luckParts(mt);
  // доля удачи неизвестна (нет разбора «откуда деньги») — не выдаём её за «весь стабильный»
  if (!p) return mt.coinsPerHour > 0 && mt.luckShare == null ? <div className="mc-luck-t tiny muted mc-luck-unk">доля удачи неизвестна</div> : null;
  const st = Math.round((1 - mt.luckShare) * 100);
  return (
    <>
      <div className="mc-luck" aria-hidden="true"><i className="st" style={{ width: `${st}%` }} /><i className="lk" style={{ width: `${100 - st}%` }} /></div>
      <div className="mc-luck-t tiny muted">{mt.luckShare === 0 ? <span>весь доход стабильный</span> : <><span>{p[0] < 1000 ? 'почти всё — удача' : `стабильно ${coins(p[0])}`}</span><span>удача {coins(p[1])}</span></>}</div>
    </>
  );
}

function Basis({ mt, max = 3 }) {
  const b = mt.basis || [];
  if (!b.length) return null;
  const own = b.filter(x => !x.typical), typ = b.filter(x => x.typical);
  return (
    <div className="mc-basis tiny">
      {own.length > 0 && <><span className="mc-own me">твоё</span><b>{own.slice(0, max).map(x => x.text).join(' · ')}</b></>}
      {typ.length > 0 && <span className="mc-own typ">{typ[0].text}</span>}
    </div>
  );
}

function MethodCard({ mt, onOpen }) {
  const st = methodState(mt);
  const lacking = st === 'ready' ? [] : (mt.reqs || []).filter(r => r.status === (mt.available ? 'soft' : 'no')).map(r => r.text);
  const range = mt.coinsPerHourRange && mt.coinsPerHourRange[1] > mt.coinsPerHourRange[0] * 1.1 && !mt.future;
  return (
    // Вся карточка — кнопка: окно способа открывается поверх страницы
    <div className={`method method-click ${mt.available ? 'ok' : 'locked'}`} id={`method-${mt.id}`} role="button" tabIndex={0}
      aria-haspopup="dialog" aria-label={`${mt.title}: открыть окно способа`}
      onClick={onOpen} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}>
      <div className="method-head"><h4>{mt.title}</h4><Badge>{mt.tag}</Badge></div>
      {mt.coinsPerHour ? (
        <div className="mc-nums">
          <div title={METRIC_TEXT}><div className="mc-l">Сейчас, в час ⓘ</div><div className="mc-v">≈{coins(mt.coinsPerHour)}</div></div>
          {mt.future
            ? <div className="mc-f"><div className="mc-l">После первого шага</div><div className="mc-v">{coins(mt.coinsPerHour + (mt.upgrades?.[0]?.gainPerHour || 0))}</div><div className="mc-s">{mt.upgrades?.[0]?.title}{mt.future > mt.coinsPerHour + (mt.upgrades?.[0]?.gainPerHour || 0) ? ` · весь набор ${coins(mt.future)}` : ''}</div></div>
            : <div className="mc-f"><div className="mc-l">{range ? 'разброс' : 'в час'}</div><div className="mc-s">{range ? `от ${coins(mt.coinsPerHourRange[0])} до ${coins(mt.coinsPerHourRange[1])}` : mt.source === 'personal' ? 'по твоим сессиям' : mt.source === 'estimate' ? 'ориентир' : ''}</div></div>}
        </div>
      ) : <div className="mc-nums"><div><div className="mc-l">Доход</div><div className="mc-v muted">зависит от дня</div></div></div>}
      <LuckBar mt={mt} />
      <Basis mt={mt} />
      {mt.mayorNote && <div className={`mt-mayor-badge ${mt.mayorFactor && mt.mayorFactor < 1 ? 'down' : ''}`} title={mt.mayorNote}>{mt.mayorFactor ? `мэр: доход ${mt.mayorFactor > 1 ? '+' : '−'}${Math.round(Math.abs(mt.mayorFactor - 1) * 100)}%` : 'мэр помогает этому способу'}</div>}
      <div className="mc-meta">
        <span className={`mc-m ${st === 'ready' ? 'ok' : st === 'locked' ? 'no' : ''}`}>{st === 'ready' ? '✓ ' : ''}{STATE_TEXT[st]}{lacking.length ? `: ${lacking[0]}${lacking.length > 1 ? '…' : ''}` : ''}</span>
        {mt.effortText && <span className="mc-m">{mt.effortText}</span>}
        {mt.riskText && <span className={`mc-m ${RISK_CLS[mt.risk] || ''}`}>риск {mt.riskText}</span>}
        <span className="mc-m">{startLabel(mt)}</span>
        {fitLabel(mt) && <span className={`mc-m mc-fit ${mt.fit || ''}`} title="Насколько расчёт учитывает твой профиль">{fitLabel(mt)}</span>}
      </div>
    </div>
  );
}

/** Окно способа в стиле карточки предмета: шапка, 4 плашки, «посчитано с», расчёт, шаги; справа — «Как поднять доход до максимума». */
// Окно способа: блоками вместо абзацев — две главные цифры, вещи плитками, таблица с полосками, шаги по строке,
// улучшения с прибавкой и ценой, второстепенное свёрнуто (в заголовке видно главное).
const STAT_RE = /^(.+?)\s([\d\s .,]+)$/;
const STAT_IC = [[/Speed/i, 'sugar'], [/Fortune/i, 'golden_carrot'], [/Pristine/i, 'prismarine_crystals'], [/Magic Find/i, 'rabbit_foot'], [/Strength|Damage/i, 'blaze_powder'], [/Farming/i, 'wheat']];
const statIcon = s => { const t = (STAT_IC.find(([re]) => re.test(s)) || [])[1]; return t ? <Px t={t} size={18} /> : '•'; };
const GEM_COLOR = { RUBY: '#ef4444', AMBER: '#f59e0b', SAPPHIRE: '#3b82f6', JADE: '#22c55e', AMETHYST: '#a855f7', TOPAZ: '#facc15', ONYX: '#a2a2a2', AQUAMARINE: '#7cc8ff', CITRINE: '#fb923c', PERIDOT: '#84cc16', JASPER: '#ec4899', OPAL: '#e5e7eb' };
const barColor = id => GEM_COLOR[Object.keys(GEM_COLOR).find(g => String(id || '').includes(g))] || 'linear-gradient(90deg,#3fa437,#62d14b)';
const pct1 = x => Number(x).toLocaleString(LOCALE, { maximumFractionDigits: 0 });

function Sec({ ic, title, right, news, children }) {
  return (
    <section className="mm2-sec" data-news={news}>
      <h4 className="mm2-h">{ic && <Px t={ic} size={18} className="mm2-hi" />}{title}{right != null && <span className="mm2-hr">{right}</span>}</h4>
      {children}
    </section>
  );
}

function Fold({ ic, title, badge, tone, open, children }) {
  return (
    <details className="mm2-fold" open={open}>
      <summary>{ic && <Px t={ic} size={18} className="mm2-hi" />}<span className="grow">{title}</span>{badge != null && badge !== '' && <span className={`mm2-badge ${tone || ''}`}>{badge}</span>}</summary>
      <div className="mm2-fb">{children}</div>
    </details>
  );
}

/** Строки с полоской: лучший сверху подсвечен, первые 5 видны, остальные по кнопке. */
function BarRows({ rows, openItem, unit = '/ч' }) {
  const [all, setAll] = useState(false);
  const max = Math.max(...rows.map(r => r.value || 0), 1);
  const shown = all ? rows : rows.slice(0, 5);
  return (
    <div className="mm2-box">
      {shown.map((r, i) => (
        <div key={r.id + i} className={`mm2-row ${i === 0 ? 'best' : ''}`}>
          <button className="mm2-rn link-btn" onClick={() => openItem(r.id)}><ItemIcon id={r.id} size={22} /><span className="grow">{r.name}{r.tag && <span className="mm2-rtag">{r.tag}</span>}</span></button>
          <b className="mm2-rv">{r.value != null ? `${coins(r.value)}${unit}` : r.alt}</b>
          <div className="mm2-bar"><i style={{ width: `${Math.max(3, Math.round((r.value || 0) / max * 100))}%`, background: barColor(r.id) }} /></div>
          {r.note && <div className="mm2-rnote tiny muted">{r.note}</div>}
        </div>
      ))}
      {rows.length > 5 && <button className="mm2-more link-btn" onClick={() => setAll(!all)}>{all ? 'Свернуть' : `Ещё ${rows.length - 5}`}</button>}
    </div>
  );
}

// Гемы: «сейчас надето» против «лучшего из имеющегося», статы по источникам, порог тиков, продажа по каналам, чувствительность
function GemDetails({ gem, now }) {
  const n = v => Math.round(v || 0).toLocaleString('ru-RU');
  const s = gem.sensitivity || {};
  return (
    <Fold ic="emerald" title="Гемы: вещи, статы и продажа">
      {gem.worn && <p className="small"><Rich text={`Сейчас надето (${[gem.worn.tool, gem.worn.armor, gem.worn.pet].filter(Boolean).join(', ')}): ≈${coins(gem.worn.perHour)}/ч. Расчёт выше — с лучшими вещами из всех мест хранения.`} /></p>}
      {gem.sources?.length > 0 && (
        <table className="tiny mm-gem-src"><thead><tr><th>Откуда</th><th>Mining Speed</th><th>Fortune</th><th>Pristine</th></tr></thead>
          <tbody>{gem.sources.map((r, i) => <tr key={i}><td><Rich text={r.label} /></td><td>{n(r.mining_speed)}</td><td>{n((r.mining_fortune || 0) + (r.gemstone_fortune || 0))}</td><td>{r.pristine ? r.pristine.toLocaleString('ru-RU', { maximumFractionDigits: 1 }) : '—'}</td></tr>)}</tbody>
        </table>
      )}
      {gem.tick && <p className="small"><Rich text={`Блок ломается за ${gem.tick.ticks} тиков; до ${gem.tick.next} не хватает ${n(gem.tick.missing)} Mining Speed. Вне способности меньшая прибавка скорости доход не поднимает.`} /></p>}
      {gem.channels?.length > 0 && (
        <div className="small">Продажа: {gem.channels.map((c, i) => <div key={i} className="mm-cr"><span><Rich text={`${c.name} — ${c.units.toLocaleString('ru-RU')} шт./ч (${c.market})`} /></span><b>{coins(c.perHour)}/ч</b></div>)}</div>
      )}
      {(s.normalPrice != null || s.halfDemand != null) && (
        <p className="muted tiny">
          {s.normalPrice != null && s.priceChange != null && Math.abs(s.priceChange) >= 5 && <>При обычной за неделю цене ({s.priceChange > 0 ? 'сейчас выше' : 'сейчас ниже'} на {Math.abs(s.priceChange)}%): ≈{coins(s.normalPrice)}/ч. </>}
          {s.halfDemand != null && s.halfDemand < now && <>Если рынок возьмёт вдвое меньше: ≈{coins(s.halfDemand)}/ч. </>}
          Доля рынка — оценка, цена меняется каждый час.
        </p>
      )}
      <p className="muted tiny">{gem.uptimeAssumed ? `Считаем, что копаешь ${Math.round(gem.uptime * 100)}% часа (допущение). Своё значение — в «Подобрать вещи» → «Темп».` : `Копаешь ${Math.round(gem.uptime * 100)}% часа — по твоей оценке.`}</p>
    </Fold>
  );
}

// Свои сессии способа: сколько играл и сколько заработал. 30+ минут за 30 дней — и доход считается по ним (метка «по твоим сессиям»)
function MySessions({ mt }) {
  const [list, add, remove, ok] = useMoneySessions();
  const [min, setMin] = useState('');
  const [got, setGot] = useState('');
  const [act, setAct] = useState('');
  if (!ok) return null;
  const now = Date.now();
  const mine = list.filter(s => s.m === mt.id && s.ts >= now - 30 * 24 * 3600_000);
  const minutes = mine.reduce((a, s) => a + s.min, 0);
  const total = mine.reduce((a, s) => a + s.c, 0);
  // null — редкий дроп так редок, что по одним монетам свой расчёт не делаем (нужно больше 100 часов)
  const need = mt.sessionsNeed === null ? null : mt.sessionsNeed || 30;
  // способ на удаче: можно записать число действий — тогда считается свой темп, а редкие дропы — по шансам, и хватает 30 минут
  const actLabel = mt.action?.label;
  const actMin = mine.filter(s => s.a > 0).reduce((a, s) => a + s.min, 0);
  const byPace = actLabel && actMin >= 30;
  const save = () => { if (add(mt.id, min, parseCoins(got), act)) { setMin(''); setGot(''); setAct(''); } };
  return (
    <Fold ic="clock" title="Мои сессии" badge={mine.length ? `${mine.length} · ${minutes} мин` : null} open={mine.length > 0}>
      <p className="muted tiny">Сколько минут играл этим способом и сколько монет вышло (вместе с проданным дропом). {need == null ? 'По одним монетам свой расчёт у этого способа не делаем: главный редкий дроп выпадает так редко, что даже за 100 часов результат — скорее везение.' : <>Когда за 30 дней наберётся {need >= 120 ? `${Math.round(need / 60)} ч` : `${need} мин`} игры, доход считается по твоим сессиям{need > 30 ? ` (у способа много удачи: главный редкий дроп выпадает в среднем раз в ${Math.round(need / 180)} ч, нужно хотя бы три таких срока)` : ''}.</>}{actLabel ? ` Если записывать ещё и число ${actLabel}, хватит 30 минут: доход посчитается по твоему темпу, а редкие дропы — по их шансам (в среднем ≈${num(Math.round(mt.action.rate?.[0] || 0))}–${num(Math.round(mt.action.rate?.[1] || 0))} ${actLabel} в час в типичном расчёте).` : ''} Записи хранятся в этом браузере.</p>
      <div className="mm-sess-form small">
        <label>Минут <input type="number" min="1" max="1440" inputMode="numeric" value={min} onChange={e => setMin(e.target.value)} /></label>
        <label>Заработал <input type="text" inputMode="decimal" placeholder="напр. 12.5m" value={got} onChange={e => setGot(e.target.value)} /></label>
        {actLabel && <label>{actLabel[0].toUpperCase() + actLabel.slice(1)} <input type="number" min="0" max="100000" inputMode="numeric" placeholder="необяз." value={act} onChange={e => setAct(e.target.value)} /></label>}
        <button className="btn sm" disabled={!(Number(min) >= 1) || !Number.isFinite(parseCoins(got))} onClick={save}>Записать</button>
      </div>
      {mine.length > 0 && (
        <div className="mm-calc">
          {mine.slice(-5).reverse().map(s => (
            <div key={s.ts} className="mm-cr"><span>{new Date(s.ts).toLocaleDateString(LOCALE)} · {s.min} мин{s.a > 0 ? ` · ${s.a} ${actLabel || ''}` : ''}</span><b>{coins(s.c)}</b><button className="link-btn" aria-label="Удалить запись" onClick={() => remove(s.ts)}>×</button></div>
          ))}
          <div className="mm-cr tot"><span>Вышло у тебя за {minutes} мин, в час</span><b>{minutes > 0 ? coins(total / (minutes / 60)) : '—'}</b></div>
          <div className="mm-cr tot"><span>{byPace ? `Твой темп: ${num(Math.round(mine.filter(s => s.a > 0).reduce((a, s) => a + s.a, 0) / (actMin / 60)))} ${actLabel} в час — доход в шапке по нему, редкие дропы по шансам` : need == null ? 'Свой расчёт — только по числу действий' : minutes >= need ? 'Доход в шапке — по твоим сессиям' : `Ещё ${need - minutes} мин до своего расчёта`}</span></div>
        </div>
      )}
    </Fold>
  );
}

function MethodView({ mt, openItem, onClose }) {
  // Вкладка «Подобрать вещи» — у способов с расчётом по вещам (гемы, фарм, слееры по Magic Find)
  const [tab, setTab] = useState('over');
  const st = methodState(mt);
  const buys = [...(mt.upgrade || []).filter(u => u.cheapest).map(u => ({ text: u.text, cheapest: u.cheapest, owned: false })),
    ...(mt.kit || []).filter(k => !k.capital && k.owned === false && k.cheapest)];
  const owned = (mt.kit || []).filter(k => k.owned);
  const p = luckParts(mt);
  const done = pctDone(mt);
  // переход после закрытия окна: окно при закрытии возвращает прокрутку страницы, и она не должна перебить переход
  const goGuide = g => { onClose(); setTimeout(() => openNewsLink(g.path, g.anchor), 60); };
  const income1 = mt.coinsPerHour ? coins(mt.coinsPerHour) : null;
  const set = mt.upgradeSet;
  const totalCost = set ? set.cost : (mt.upgrades || []).reduce((a, u) => a + (u.cost || 0), 0);
  const [perDay] = usePlayDay();
  const range = mt.coinsPerHourRange && mt.coinsPerHourRange[1] > mt.coinsPerHourRange[0] * 1.05 ? mt.coinsPerHourRange : null;
  const basis = mt.basis || [];
  const stats = basis.filter(b => !b.typical && !b.item && STAT_RE.test(b.text)).map(b => { const m = STAT_RE.exec(b.text); return { label: m[1], value: m[2] }; });
  const gear = basis.filter(b => !b.typical && (b.item || !STAT_RE.test(b.text)));
  const typical = basis.filter(b => b.typical);
  const luck = p ? (mt.luckShare === 0 ? 'весь стабильный' : mt.luckShare >= 0.95 ? 'почти всё — удача' : `стабильно ${Math.round((1 - mt.luckShare) * 100)}%`) : null;
  const moveTop = (mt.dropPrices || []).filter(d => d.d7 != null).sort((a, b) => Math.abs(b.d7) - Math.abs(a.d7))[0];
  const reqOk = mt.reqTotal && mt.reqDone === mt.reqTotal;
  const mayor = mt.mayorNote ? (mt.mayorFactor ? `мэр ${mt.mayorFactor > 1 ? '+' : '−'}${Math.round(Math.abs(mt.mayorFactor - 1) * 100)}%` : 'мэр помогает') : null;
  const topRows = (mt.top || []).map(t => ({ id: t.id, name: t.name, value: t.perHour }));
  const bdRows = (mt.breakdown || []).map(b => ({ id: b.id, name: b.name, value: b.perHour, alt: coins(b.perKill), tag: b.rare ? 'удача' : null,
    note: `шанс ${fmtChance(b.chance)} за ${mt.breakdownUnit || 'раз'}${fmtEvery(b.everyHours) ? `, раз в ${fmtEvery(b.everyHours)}` : ''}` }));
  const head = (
      <div className="mm2-head">
        <div className="mm2-ic"><ItemIcon id={methodIcon(mt)} size={44} /></div>
        <div className="grow">
          <h2>{mt.title}</h2>
          <div className="mm2-tags">
            <span className="mm2-tag">{mt.tag}</span>
            {mt.effortText && <span className="mm2-tag">{mt.effortText}</span>}
            <span className={`mm2-tag st-${st}`}>{st === 'ready' ? '✓ ' : ''}{STATE_TEXT[st]}</span>
          </div>
        </div>
      </div>
  );
  const tabs = mt.tryable && (
    <div className="ml-tabs" role="tablist">
      <button role="tab" aria-selected={tab === 'over'} className={tab === 'over' ? 'on' : ''} onClick={() => setTab('over')}>Обзор</button>
      <button role="tab" aria-selected={tab === 'calc'} className={tab === 'calc' ? 'on' : ''} onClick={() => setTab('calc')}>Подобрать вещи</button>
    </div>
  );
  if (tab === 'calc') return <div className="method-pane mm2">{head}{tabs}<MethodLoadout mt={mt} openItem={openItem} /></div>;
  return (
    <div className="method-pane mm2">
      {head}
      {tabs}

      <div className="mm2-hero">
        <div className="mm2-num now">
          <div className="l">Сейчас</div>
          <div className="v">{income1 ? `${income1}/ч` : 'зависит от дня'}</div>
          <div className="s">{range ? `от ${coins(range[0])} до ${coins(range[1])}` : mt.source === 'personal' ? 'по твоим сессиям' : mt.source === 'estimate' ? 'ориентир' : ' '}</div>
        </div>
        <div className={`mm2-num max ${mt.future ? '' : 'off'}`}>
          <div className="l">Весь набор улучшений</div>
          <div className="v">{mt.future ? `${coins(mt.future)}/ч` : '—'}</div>
          <div className="s">{mt.future ? `+${coins(mt.future - mt.coinsPerHour)}${totalCost ? ` · вложить ${coins(totalCost)}${set?.unpriced ? '+' : ''}` : set?.unpriced ? ' · цена неизвестна' : ''}` : income1 ? 'улучшений не нашлось' : ' '}</div>
        </div>
      </div>
      <div className="mm2-pills">
        {luck && <span className="mm2-pill">{luck}</span>}
        <span className="mm2-pill">старт: <b>{startLabel(mt)}</b></span>
        {mt.riskText && <span className="mm2-pill">риск: <b>{mt.riskText}</b></span>}
        {mayor && <span className="mm2-pill mayor" title={mt.mayorNote}>{mayor}</span>}
      </div>
      {mt.tryable && (
        <button className="ml-try" onClick={() => setTab('calc')}>
          <Px t="brewing_stand" size={26} className="ml-try-ic" />
          <span className="grow"><b>Подобрать вещи</b><span className="tiny muted">Примерь другой бур, броню или питомца — и сразу увидишь доход и цену набора</span></span>
          <span className="ml-try-arr" aria-hidden>›</span>
        </button>
      )}
      {owned.length > 0 && <div className="mm2-own small">✓ У тебя: {owned.map(k => k.text).join(', ')}</div>}
      <p className="mm2-desc"><Rich text={mt.desc} /></p>

      <div className="item-view-body">
        <div>
          {(gear.length > 0 || stats.length > 0 || typical.length > 0) && (
            <Sec ic="chest" title={gear.length || stats.length ? 'Посчитано с твоими вещами' : 'Как посчитано'}>
              <div className="mm2-box">
                {gear.length > 0 && <div className="mm2-gear">{gear.map((b, i) => (
                  <button key={i} className="mm2-g" onClick={b.item ? () => openItem(b.item) : undefined} disabled={!b.item}>
                    {b.item ? <ItemIcon id={b.item} size={30} /> : <span className="mm2-ge">✓</span>}
                    <span className="mm2-gn">{b.text}</span>
                  </button>
                ))}</div>}
                {stats.length > 0 && <div className="mm2-stats">{stats.map((s, i) => (
                  <div key={i} className="mm2-st"><span className="mm2-se" aria-hidden>{statIcon(s.label)}</span><div><div className="mm2-sk">{s.label}</div><div className="mm2-sv">{s.value}</div></div></div>
                ))}</div>}
                {typical.length > 0 && <div className="mm2-typ tiny muted">{typical.map(t => t.text).join(' · ')}</div>}
              </div>
            </Sec>
          )}
          {topRows.length > 0 && !bdRows.length && <Sec ic="map" title="Что выгоднее сейчас" right="в час"><BarRows rows={topRows} openItem={openItem} /></Sec>}
          {bdRows.length > 0 && (
            <Sec ic="gold_nugget" title="Откуда деньги" right={p && mt.luckShare > 0 ? `удача ${Math.round(mt.luckShare * 100)}%` : null}>
              <BarRows rows={bdRows} openItem={openItem} />
              <p className="muted tiny mm2-foot">Шансы с вики × цены сейчас. «Удача» — шанс меньше 5%: в среднем за долгий срок, а не каждый час.</p>
            </Sec>
          )}
          {mt.gem && <GemDetails gem={mt.gem} now={mt.coinsPerHour} />}
          {mt.id === 'diana' && <p className="small"><DianaBurrowsPick /> <span className="muted tiny">Сколько нор раскапываешь за час. Без этого числа доход — общий ориентир и в «Лучшее для тебя» не попадает.</span></p>}
          {mt.mode === 'active' && <MySessions mt={mt} />}
          {mt.detail && <Fold ic="paper" title="Как посчитано"><p className="small"><Rich text={mt.detail} /></p></Fold>}
          {mt.steps?.length > 0 && (
            <Sec ic="compass" title="Как делать">
              <ol className="mm2-steps">{mt.steps.map((s, i) => <li key={i}><span className="mm2-sn">{i + 1}</span><div className="grow small"><Rich text={s} /></div></li>)}</ol>
            </Sec>
          )}
          {(buys.length > 0 || mt.capital > 0) && (
            <Fold ic="emerald" title="Что докупить для старта" badge={mt.startCost ? coins(mt.startCost) : null} tone="y" open={!mt.available || buys.length > 0}>
              <div className="mm-calc">
                {buys.map((k, i) => <div key={i} className="mm-cr"><span><Rich text={k.text} /></span><button className="link-btn" onClick={() => openItem(k.cheapest.id)}>{k.cheapest.name}: {coins(k.cheapest.price)}</button></div>)}
                {(mt.kit || []).filter(k => k.capital).map((k, i) => <div key={'c' + i} className="mm-cr"><span><Rich text={k.text} /></span><b>{coins(k.capital)}</b></div>)}
                {mt.startUnknown?.length > 0 && <div className="mm-cr"><span className="muted">Не знаем: {mt.startUnknown.join('; ')}</span></div>}
                {mt.paybackHours != null && <div className="mm-cr tot"><span>Покупки окупятся</span><b>{playTime(mt.paybackHours, perDay)}</b></div>}
              </div>
            </Fold>
          )}
        </div>
        <div>
          {mt.upgrades?.length > 0 && (
            <Sec ic="experience_bottle" title="Как поднять доход">
              <div className="mm2-box">
                <div className="mm2-prog"><i style={{ width: `${done}%` }} /></div>
                <div className="small muted mm2-upsum">
                  {done ? `Сейчас ${done}% от дохода со всем набором ниже. ` : ''}
                  Весь набор: <b className="green">+{coins(mt.future - mt.coinsPerHour)}/ч</b>
                  {mt.futurePayback ? ` · окупится за ${playTime(mt.futurePayback, perDay)}` : set?.unpriced ? ' · у части шагов нет цены, срок не считаем' : ''}
                </div>
                <PlayDayPick />
                {mt.upgrades.map((u, i) => (
                  <div key={i} className="mm2-up">
                    <span className="mm2-ui">{u.item ? <ItemIcon id={u.item} size={26} /> : <span aria-hidden>{statIcon(u.why || u.title)}</span>}</span>
                    <div className="grow">
                      <div className="mm2-ut">{u.item ? <button className="gref gref-item mm-ref" onClick={() => openItem(u.item)}>{u.title}</button> : u.title}</div>
                      {(u.why || u.need) && <div className="tiny muted">{u.why && <Rich text={u.why} />}{u.why && u.need ? ' · ' : ''}{u.need && <Rich text={u.need} />}</div>}
                      {u.guide && <a className="link-btn tiny" href={`#/${u.guide.path}`} onClick={e => { e.preventDefault(); goGuide(u.guide); }}>{u.guide.text} ›</a>}
                    </div>
                    <div className="mm2-uc">
                      <div className="mm2-ug">+{coins(u.gainPerHour)}/ч</div>
                      <div className="tiny muted">{u.cost ? coins(u.cost) : u.free || (u.unpriced ? 'нет цены' : 'бесплатно')}{u.paybackHours ? ` · ${playTime(u.paybackHours, perDay)}` : ''}</div>
                      {u.resource?.left > 0 && <div className="tiny muted">{u.resource.name}: есть {coins(u.resource.have)}, не хватает {coins(u.resource.left)}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </Sec>
          )}
          {!mt.upgrades?.length && mt.available && mt.coinsPerHour > 0 && (
            <Sec ic="experience_bottle" title="Как поднять доход">
              <p className="small muted mm2-box">Улучшений из гайдов, которые заметно поднимут доход, не нашлось: нужное уже есть или для этого способа прибавку пока не считаем.</p>
            </Sec>
          )}
          {mt.meter && <Fold ic="ender_eye" title="RNG-метр"><NucleusMeter meter={mt.meter} openItem={openItem} /></Fold>}
          {mt.reqs?.length > 0 && (
            <Fold ic={reqOk ? 'lime_dye' : 'tripwire_hook'} title="Требования" badge={`${mt.reqDone}/${mt.reqTotal}`} tone={reqOk ? '' : 'y'} open={!mt.available}>
              <div className="req">{mt.reqs.map((r, i) => <ReqLine key={i} r={r} />)}</div>
            </Fold>
          )}
          {mt.risks?.length > 0 && (
            <Fold ic="redstone_torch" title="Риски" badge={mt.riskText} tone={mt.risk === 'high' ? 'r' : mt.risk === 'mid' ? 'y' : ''}>
              <ul className="md-risks">{mt.risks.map((r, i) => <li key={i}><Rich text={r} /></li>)}</ul>
            </Fold>
          )}
          {mt.dropPrices?.length > 0 && (
            <Fold ic="name_tag" title="Что падает и почём" badge={moveTop && Math.abs(moveTop.d7) >= 5 ? `${moveTop.d7 >= 0 ? '▲' : '▼'}${pct1(Math.abs(moveTop.d7))}% за неделю` : null} tone={moveTop && moveTop.d7 < 0 ? 'r' : ''}>
              <div className="drops">{mt.dropPrices.map(d => (
                <div key={d.id} className="drop" onClick={() => openItem(d.id)} title={d.name}><ItemIcon id={d.id} size={30} /><span className="tiny drop-name">{d.name}</span><span className="tiny">{coins(d.price)}</span>{d.d7 != null && <span className={`tiny ${d.d7 >= 0 ? 'green' : 'red'}`} title="изменение за неделю">{d.d7 >= 0 ? '▲' : '▼'}{pct1(Math.abs(d.d7))}%</span>}</div>
              ))}</div>
            </Fold>
          )}
          {mt.xp && <Fold ic="enchanted_book" title="Что прокачивается"><p className="small"><Rich text={mt.xp} /></p></Fold>}
          {mt.sourceText && <p className="muted tiny mm-src">{mt.sourceText[0].toUpperCase() + mt.sourceText.slice(1)}.</p>}
        </div>
      </div>
    </div>
  );
}

/** Разбор метода в окне поверх страницы: Esc и клик мимо закрывают, Tab ходит внутри окна. */
/** Как в игре: шанс выбранного предмета растёт в 1 + 2 × заполнение раз, на полной шкале — гарантия. Считает остаток цикла с текущего места. */
const runsWord = n => (n % 10 === 1 && n % 100 !== 11 ? 'ран' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'рана' : 'ранов');
const dec = x => x.toLocaleString(LOCALE, { maximumFractionDigits: 1 });
function meterLeft(pRoll, rolls, runs, done) {
  const n = Math.max(1, Math.round(runs));
  let alive = 1, cycle = 0;
  for (let k = Math.max(0, Math.floor(done)); k < n; k++) { cycle += alive; alive *= Math.pow(1 - Math.min(1, pRoll * (1 + 2 * k / n)), rolls); }
  return { cycle, before: 1 - alive };
}

/** RNG-метр Crystal Nucleus: выбор цели и сколько осталось до гарантированного дропа. Прогресс из профиля, если Hypixel его отдаёт, иначе вводит игрок. */
function NucleusMeter({ meter, openItem }) {
  const [saved, setSaved] = useStored('nucleus-meter', { target: null, xp: 0 });
  const fromApi = meter.progress && Number.isFinite(meter.progress.xp);
  const targetId = (fromApi && meter.progress.selected) || saved.target || meter.best;
  const t = meter.targets.find(x => x.id === targetId) || meter.targets[0];
  if (!t) return null;
  const bestT = meter.targets.find(x => x.id === meter.best);
  const xp = Math.min(t.xp, Math.max(0, Number(fromApi ? meter.progress.xp : saved.xp) || 0));
  const per = meter.xpPerRun, total = t.xp / per, done = Math.floor(xp / per), left = Math.max(0, Math.ceil((t.xp - xp) / per));
  const [lo, hi] = meter.runsPerHour;
  const now = t.pRoll * (1 + 2 * xp / t.xp);
  const rest = meterLeft(t.pRoll, meter.rolls, total, done);
  const text = `Шкала ${num(xp)} из ${num(t.xp)} очков (${Math.floor(xp / t.xp * 100)}%)${t.known ? '' : ', размер шкалы — оценка по редкости, сверь с игрой'}. `
    + `До гарантированного ${t.name} осталось ${num(left)} ${runsWord(left)} — это от ${hours(left / hi)} до ${hours(left / lo)} игры при ${dec(lo)}–${dec(hi)} рана в час. `
    + `Шанс за бросок сейчас ${fmtChance(now)} (без метра ${fmtChance(t.pRoll)}), за ран с ${meter.rolls} бросками ≈${fmtChance(1 - Math.pow(1 - now, meter.rolls))}. `
    + `С этого места предмет выпадет в среднем через ${num(Math.round(rest.cycle))} ${runsWord(Math.round(rest.cycle))}, с вероятностью ${Math.round(rest.before * 100)}% ещё до гарантии. `
    + `В среднем за долгий срок метр на эту цель добавляет ≈${coins(t.extraPerRun)} за ран (${coins(t.extraPerHour[0])}–${coins(t.extraPerHour[1])} в час).`
    + (bestT && bestT.id !== t.id ? ` Доход метода выше посчитан с самой выгодной целью — ${bestT.name}; с этой целью он меньше на ${coins(bestT.extraPerHour[0] - t.extraPerHour[0])}–${coins(bestT.extraPerHour[1] - t.extraPerHour[1])} в час.` : ' Эта прибавка уже входит в доход метода выше.');
  return (
    <div className="md-meter">
      <h5>RNG-метр Crystal Nucleus</h5>
      <div className="md-meter-row">
        <label>Цель{' '}
          <select value={t.id} disabled={!!(fromApi && meter.progress.selected)} onChange={e => setSaved({ ...saved, target: e.target.value })}>
            {meter.targets.map(x => <option key={x.id} value={x.id}>{x.name} — +{coins(x.extraPerRun)} за ран</option>)}
          </select>
        </label>
        <label>Очков на шкале{' '}
          <input type="number" min="0" step="1000" max={t.xp} value={xp} disabled={fromApi} onChange={e => setSaved({ ...saved, target: t.id, xp: Number(e.target.value) || 0 })} />
        </label>
        <button className="link-btn" onClick={() => openItem(t.id)}><ItemIcon id={t.id} size={20} /> {coins(t.unit)}</button>
      </div>
      <div className="md-meter-bar" title={`${Math.floor(xp / t.xp * 100)}%`}><div style={{ width: `${(xp / t.xp) * 100}%` }} /></div>
      <p className="small"><Rich text={text} /></p>
      <p className="muted tiny"><Rich text={fromApi ? 'Прогресс взят из профиля.' : 'Прогресс шкалы Hypixel в профиль не отдаёт: посмотри его в игре (Crystal Nucleus Guide → Crystal Nucleus RNG Meter) и впиши сюда, сайт запомнит. Каждый ран даёт 1000 очков.'} /></p>
    </div>
  );
}

function MethodModal({ mt, refs, onClose, openItem }) {
  const box = useRef(null);
  const downOnBg = useRef(false);
  useEffect(() => {
    const prev = document.activeElement;
    box.current?.focus({ preventScroll: true });
    // Страница под окном не прокручивается и не ловит касания (на телефоне прокрутка «проваливалась» в фон):
    // body фиксируется на месте, после закрытия возвращаем ту же прокрутку
    const html = document.documentElement, body = document.body, y = scrollY;
    const was = { ho: html.style.overflow, bp: body.style.position, bt: body.style.top, bw: body.style.width };
    html.style.overflow = 'hidden';
    body.style.position = 'fixed'; body.style.top = `-${y}px`; body.style.width = '100%';
    return () => {
      html.style.overflow = was.ho; body.style.position = was.bp; body.style.top = was.bt; body.style.width = was.bw;
      scrollTo(0, y);
      prev?.focus?.({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    // поверх может открыться карточка предмета: Esc и Tab тогда относятся к ней, а не к разбору
    const onTop = () => [...document.querySelectorAll('.modal-bg')].every(el => el === box.current?.parentElement);
    const f = e => {
      if (!box.current || !onTop()) return;
      // закреплённая подсказка термина живёт в body: Esc сначала закрывает её (это делает Rich), Tab ходит и по ней
      const tip = document.querySelector('.gref-tip.pinned');
      if (e.key === 'Escape') { closeOnEscape(e, box.current, onClose); return; }
      if (e.key !== 'Tab') return;
      const sel = 'button, a[href], input, select, textarea, [tabindex="0"]';
      const els = [...box.current.querySelectorAll(sel), ...(tip ? tip.querySelectorAll(sel) : [])].filter(el => !el.disabled && el.offsetParent !== null);
      if (!els.length) { e.preventDefault(); return; }
      const first = els[0], last = els[els.length - 1];
      const inside = box.current.contains(document.activeElement) || !!tip?.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current || !inside)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [onClose]);
  // в body: у страницы бывают анимации с transform, и position: fixed внутри них уезжает
  return createPortal(
    // Закрываем, только если касание и началось, и кончилось на фоне: конец прокрутки окна не считается нажатием мимо
    <div className="modal-bg method-modal-bg" onPointerDown={e => { downOnBg.current = e.target === e.currentTarget; }}
      onClick={e => { if (e.target === e.currentTarget && downOnBg.current) onClose(); downOnBg.current = false; }}>
      <div className="modal card method-modal" role="dialog" aria-modal="true" aria-label={mt.title} tabIndex={-1} ref={box} onClick={e => e.stopPropagation()}>
        <div className="modal-tools"><button className="x-btn modal-x" onClick={onClose} aria-label="Закрыть">×</button></div>
        <RefsProvider refs={refs}><MethodView mt={mt} openItem={openItem} onClose={onClose} /></RefsProvider>
      </div>
    </div>,
    document.body,
  );
}

/** Что значит главная цифра дохода — одна и та же в подсказке, подборках и карточках */
const METRIC_TEXT = 'Главная цифра — середина между осторожной и хорошей оценкой (среднее геометрическое). Редкие дропы входят в неё по среднему ожиданию: за час их обычно нет, за много часов — набегает.';
const luckChip = l => (l == null ? 'доля удачи неизвестна' : l >= 0.95 ? 'почти всё — удача' : l > 0 ? `удача ${Math.round(l * 100)}%` : 'весь доход стабильный');
// окупаемость в монетах: шаг только за Powder или без цены идёт после посчитанных, а не первым
const paybackKey = p => p.paybackHours ?? (p.coins || p.resources?.length || p.unpriced ? Infinity : 0);
const PERSP_SORTS = { gain: ['по приросту', (a, b) => b.gainPerHour - a.gainPerHour], payback: ['по окупаемости', (a, b) => (paybackKey(a) - paybackKey(b)) || b.gainPerHour - a.gainPerHour] };
const KIND_TEXT = { upgrades: 'улучшения', buy: 'докупить вещи', unlock: 'открыть способ' };

/** «Что выбрать сейчас»: три подборки плана (core moneyPlan → picks). Сворачивается, состояние помнит браузер. */
function MoneyPicks({ picks, methods, onOpen }) {
  const [open, setOpen] = useStored('picks-open', false);
  const [tab, setTab] = useStored('picks-tab', 'best');
  const [psort, setPsort] = useStored('picks-sort', 'gain');
  const [fit, setFit] = useStored('picks-fit', false);
  if (!picks) return null;
  const byId = id => methods.find(m => m.id === id) || { id };
  const b = picks.budget || {};
  const persp = (picks.perspective || []).filter(p => !fit || p.affordable).sort((PERSP_SORTS[psort] || PERSP_SORTS.gain)[1]).slice(0, 3);
  const Row = ({ id, title, main, sub, chips, icon }) => (
    <button className="mp-row" onClick={() => onOpen(id)}>
      <ItemIcon id={icon || methodIcon(byId(id))} size={30} />
      <span className="mp-txt"><span className="mp-t">{title}</span>{sub && <span className="mp-s">{sub}</span>}</span>
      <b className="mp-v">{main}</b>
      {chips?.length > 0 && <span className="mp-c">{chips.filter(Boolean).map((c, i) => <i key={i} className={c.cls || ''}>{c.t || c}</i>)}</span>}
    </button>
  );
  const cols = {
    best: ['Выгодное', 'Готово к старту, порядок — по главной цифре.', picks.best.map(x => <Row key={x.id} id={x.id} title={x.title} main={`≈${coins(x.coinsPerHour)}/ч`}
      sub={x.range && x.range[1] > x.range[0] * 1.1 ? `разброс ${coins(x.range[0])}–${coins(x.range[1])}` : null} chips={[luckChip(x.luckShare), fitLabel(byId(x.id))]} />)],
    reliable: ['Надёжное', `Готово к старту, удача известна и не больше ${Math.round((picks.reliableLuck || 0.2) * 100)}%, риск не высокий.`, [
      ...picks.reliable.map(x => <Row key={x.id} id={x.id} title={x.title} main={`${coins(x.stablePerHour)}/ч`} sub={`стабильно; осторожно от ${coins(x.carefulPerHour)}/ч`}
        chips={[luckChip(x.luckShare), x.risk === 'low' ? 'риск низкий' : x.risk === 'mid' ? 'риск средний' : null]} />),
      picks.unknownLuck?.length ? <div key="unk" className="mp-note">Ещё {picks.unknownLuck.length} готовых: доля удачи неизвестна, сюда не попали ({picks.unknownLuck.slice(0, 3).map(x => x.title).join(', ')}{picks.unknownLuck.length > 3 ? '…' : ''}).</div> : null]],
    persp: ['Перспективное', null, [
      <div key="ctl" className="mp-ctl">
        <span className="mp-budget" title={b.bank == null ? 'Банк в API закрыт настройкой профиля' : 'Банк кооператива общий для всех участников'}>Бюджет: {coins(b.total || 0)}{b.bank != null ? ` (кошелёк ${coins(b.purse || 0)} + банк ${coins(b.bank)}${b.personalBank ? ` + личный банк ${coins(b.personalBank)}` : ''})` : ' (только кошелёк)'}</span>
        <span className="mp-sw">{Object.entries(PERSP_SORTS).map(([k, [l]]) => <button key={k} className={psort === k ? 'on' : ''} onClick={() => setPsort(k)}>{l}</button>)}
          <label><input type="checkbox" checked={!!fit} onChange={e => setFit(e.target.checked)} /> по карману</label></span>
      </div>,
      ...persp.map(p => <Row key={p.id + p.kind} id={p.id} icon={p.first?.item} title={p.title} main={`+${coins(p.gainPerHour)}/ч`}
        sub={p.kind === 'upgrades' ? `${KIND_TEXT.upgrades}: ${p.steps} шт. → ${coins(p.futurePerHour)}/ч${p.first ? `; первый шаг: ${p.first.title}` : ''}` : `${KIND_TEXT[p.kind]}: ${(p.missing || []).slice(0, 2).join(', ')}`}
        chips={[
          { t: p.coins ? `${coins(p.coins)}${p.unpriced ? '+' : ''}` : p.unpriced ? 'цена неизвестна' : 'без монет', cls: p.affordable ? 'ok' : 'no' },
          ...(p.resources || []).map(r => ({ t: `${num(r.need)} ${r.name}${r.left ? `, не хватает ${num(r.left)}` : r.have != null ? ', хватает' : ''}`, cls: 'res' })),
          p.paybackHours ? `окупится ≈${Math.max(1, Math.round(p.paybackHours))} ч игры` : null,
          !p.affordable && p.coins ? { t: `не хватает ${coins(p.coins - (b.total || 0))}`, cls: 'no' } : null,
        ]} />),
      !persp.length ? <div key="none" className="mp-note">{fit ? 'По бюджету сейчас ничего — сними «по карману».' : 'Улучшений с прибавкой не найдено.'}</div> : null]],
  };
  return (
    <section className={`mp ${open ? 'open' : ''}`} data-news="picks" data-tab={tab}>
      <button className="mp-head" onClick={() => setOpen(!open)} aria-expanded={!!open}>
        <span>Что выбрать сейчас</span><span className="mp-hint">{open ? 'свернуть' : 'развернуть'} {open ? '▴' : '▾'}</span>
      </button>
      {open && <>
        <div className="mp-tabs" role="tablist">{Object.entries(cols).map(([k, [t]]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}</div>
        <div className="mp-grid">
          {Object.entries(cols).map(([k, [t, why, items]]) => (
            <div key={k} className={`mp-col mp-${k} ${tab === k ? 'on' : ''}`}>
              <div className="mp-h">{t}</div>
              {why && <div className="mp-why">{why}</div>}
              {items.filter(Boolean).length ? items : <div className="mp-note">Пока нечего показать.</div>}
            </div>
          ))}
        </div>
        <div className="mp-foot" title={METRIC_TEXT}>ⓘ {METRIC_TEXT}</div>
      </>}
    </section>
  );
}

function MoneyMethods({ openItem, mode, owner }) {
  const [dianaBurrows] = useDianaBurrows();
  const [sessions] = useMoneySessions(owner || null);
  const sq = owner ? sessionsQuery(sessions) : '';
  const qs = [dianaBurrows ? `dianaBurrows=${dianaBurrows}` : '', sq ? `sessions=${encodeURIComponent(sq)}` : ''].filter(Boolean).join('&');
  const { data: raw, error, errorText } = useApi(qs ? `/market/money?${qs}` : '/market/money', [qs], { keep: true });
  // Ironman, Stranded, Bingo: из шагов и описаний убраны советы про Bazaar и аукцион
  const data = useMemo(() => noMarketMoney(raw, mode), [raw, mode]);
  const [cat, setCat] = useStored('methods-cat', '');
  const [avail, setAvail] = useStored('methods-avail', '');
  const [effort, setEffort] = useStored('methods-effort', '');
  const [risk, setRisk] = useStored('methods-risk', '');
  const [sort, setSort] = useStored('methods-sort', '');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const methods = data?.methods || [];
  const rows = useMemo(() => {
    const list = methods.filter(mt => (!cat || mt.tag === cat)
      && (!avail || availGroup(mt) === avail)
      && (!effort || mt.effort === effort) && (!risk || mt.risk === risk)
      && (!q || lc(mt.title + ' ' + mt.desc + ' ' + mt.tag).includes(lc(q))));
    const fn = METHOD_SORTS[sort]?.[1];
    return fn ? [...list].sort(fn) : list;
  }, [methods, cat, avail, effort, risk, sort, q]);
  // Раньше ошибка тут терялась и загрузка крутилась бесконечно (например, сразу после обновления сайта)
  if (!data && error) return <Empty>Способы заработка не загрузились: <Rich text={errorText || error} /></Empty>;
  if (!data) return <div className="loader"><div className="spinner" />{errorText && <p className="small muted">{errorText}</p>}</div>;
  const plan = data.plan || {};
  const openMt = methods.find(mt => mt.id === open);
  return (
    <>
      {plan.summary && <div className="plan-summary"><img src="/api/texture/gold_ingot" alt="" className="plan-ico" /><span>{plan.summary}{(cat || avail || effort || risk || q) ? ' Подсказка — по всем способам профиля, фильтры её не меняют.' : ''}</span></div>}
      <MoneyPicks picks={plan.picks} methods={methods} onOpen={id => setOpen(id)} />
      <div className="mt-filters">
        <input className="search mt-search" placeholder="Поиск метода: слеер, данж, гемы…" value={q} onChange={e => setQ(e.target.value)} />
        <Pick label="Доступность" value={avail} onChange={setAvail} options={[['', 'Все'], ['now', 'Доступны сейчас'], ['soft', 'С докупкой'], ['near', 'Не хватает одного'], ['locked', 'Пока закрыты']]} />
        <Pick label="Формат" value={effort} onChange={setEffort} options={[['', 'Любой'], ['afk', 'Пассивно'], ['semi', 'Спокойная игра'], ['focus', 'Активная игра'], ['party', 'Нужна команда'], ['daily', 'Раз в день']]} />
        <Pick label="Риск" value={risk} onChange={setRisk} options={[['', 'Любой'], ['low', 'Низкий'], ['mid', 'Средний'], ['high', 'Высокий']]} />
        <Pick label="Сортировка" value={sort} onChange={setSort} options={Object.entries(METHOD_SORTS).map(([k, [l]]) => [k, l])} />
      </div>
      <CatChips rows={methods} value={cat} onChange={setCat} field="tag" allLabel="Все методы" />
      {!rows.length ? <Empty>Ни один метод не подходит под фильтры.</Empty> : (
        <div className="methods">
          {rows.map(mt => <MethodCard key={mt.id} mt={mt} onOpen={() => setOpen(mt.id)} />)}
        </div>
      )}
      {openMt && <MethodModal mt={openMt} refs={data.refs} onClose={() => setOpen(null)} openItem={openItem} />}
    </>
  );
}

export default function Money({ state: appState, sub }) {
  const { openItem } = useApp();
  // «Мои лоты» переехали на «Рынок» → Auction House: старый адрес (и ссылка из новости) ведёт туда
  useEffect(() => { if (sub === 'auctions') location.replace('#/market/mine'); }, [sub]);
  const [tab, setTab] = useHashTab('money', sub, ['methods', 'crops', 'flips', 'crafts', 'mine', 'passive', 'snipes', 'movers', 'bank', 'bits'], 'methods');
  // Bank и Bits теперь одна вкладка «Пассивное»: старые адреса #/money/bank и #/money/bits открывают её
  const shown = tab === 'bank' || tab === 'bits' ? 'passive' : tab;
  const st = appState;
  useEffect(() => { setPaceOwner(st?.player?.uuid, st?.member?.profileId); }, [st?.player?.uuid, st?.member?.profileId]);
  // Вкладки, которые держатся на Bazaar и аукционе: у Ironman, Stranded и Bingo их нет (и по старой ссылке тоже)
  const noMarket = isNoMarket(st?.member?.mode);
  const marketTab = noMarket && ['flips', 'crafts', 'mine', 'snipes', 'movers'].includes(tab);
  return (
    <div className="grid">
      <Card className="span-12" title="Как заработать с твоим профилем" right={<Tabs value={marketTab ? 'methods' : shown} onChange={setTab} tabs={[{ id: 'methods', label: 'Методы' }, { id: 'crops', label: 'Культуры' }, { id: 'flips', label: 'Флипы Bazaar', market: true }, { id: 'crafts', label: 'Крафт и Forge', market: true }, { id: 'mine', label: 'Твои вещи', market: true }, { id: 'passive', label: 'Пассивное' }].filter(t => !t.market || st?.member?.mode?.market !== false)} />}>
        {st?.member?.mode && !st.member.mode.market && <div className="mode-banner">Профиль {st.member.mode.label}: {st.member.mode.note}. Флипы скрыты, доход посчитан по ценам продажи NPC.</div>}
        {(tab === 'methods' || marketTab) && <MoneyMethods openItem={openItem} mode={st?.member?.mode} owner={ownerKey(st?.player?.uuid, st?.member?.profileId)} />}
        {tab === 'crops' && <Crops />}
        {!marketTab && tab === 'flips' && <Flips openItem={openItem} liquid={liquidM(st?.member)} />}
        {!marketTab && tab === 'crafts' && <Crafts openItem={openItem} liquid={liquidM(st?.member)} />}
        {!marketTab && tab === 'mine' && <MyItems openItem={openItem} />}
        {!marketTab && (tab === 'snipes' || tab === 'movers') && <p className="small"><a href="#/money/mine">← Твои вещи</a></p>}
        {!marketTab && tab === 'snipes' && <Snipes openItem={openItem} pricesAt={st.pricesAt} />}
        {!marketTab && tab === 'movers' && <Movers openItem={openItem} />}
        {shown === 'passive' && <PassiveTab openItem={openItem} />}
      </Card>
    </div>
  );
}
