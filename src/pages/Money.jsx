import { LOCALE, DEC } from '../i18n.js';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Card, Tabs, Empty, Badge } from '../components/ui.jsx';
import { ItemIcon } from '../components/ItemIcon.jsx';
import { coins, num, useApi, useHashTab, saveLocal, friendlyError, useProfileStore } from '../api.js';
import { useApp } from '../App.jsx';
import { PassiveTab } from './Wealth.jsx';
import MyItems from './MyItems.jsx';
import { RefsProvider, Rich } from '../guides/Rich.jsx';
import { openNewsLink } from '../newsLinks.jsx'; // «подсказки по тексту», как в гайдах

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
        <span className="muted tiny"><Rich text="Без инструмента в руке: броня, Equipment, Farming и Anita. Питомец и временные бонусы не входят. Расчёт при ~19,5 блока/с и 90% времени в фарме, только урожай без Pests." /></span>
      </div>
      <div className="table-wrap">
        <table className="table cr-table">
          <thead><tr><th>Культура</th><th>Fortune</th>{perCrop && <><th className="num">Инструмент</th><th className="num hide-sm">Crop Upgrade</th></>}<th className="num">В час</th><th className="hide-sm"></th>{perCrop && <th className="num hide-sm">Было</th>}</tr></thead>
          <tbody>{data.map((c, i) => {
            const f = c.ff;
            return (
              <tr key={c.id} className={i ? '' : 'row-current'}>
                <td><div className="cr-name"><ItemIcon id={c.id} size={28} /><div>{c.name}<div className="muted tiny">≈{num(c.items)} шт/ч · {c.unit ? `${c.unit.toLocaleString(LOCALE, { maximumFractionDigits: 2 })} за шт` : 'не продаётся'} · продавать: {c.sellAsName || c.name}</div>{c.volumeWarning && <div className="tiny crop-warn">⚠ {c.volumeWarning}</div>}</div></div></td>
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
                <td className="num">{n.kind === 'upgrade' ? 'Copper' : n.cost ? `~${coins(n.cost)}` : '—'}</td>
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
      {f.warning && <p className="red small">⚠ Похоже на накрутку: {f.warning}</p>}
      <div className="row-gap">
        <a className="chip" href={`#/market/${encodeURIComponent(f.id)}`}>📈 График на «Рынке» →</a>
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
          ? <>💡 Свободно ордеров: {orders - set.length}, денег осталось {coins(Math.max(0, budget - setInvest))}. <Rich text="Больше капитала — больше набор; Bazaar Flipper в Community Shop даёт +7 ордеров." /></>
          : <>✓ Все {orders} ордеров заняты, свободно {coins(Math.max(0, budget - setInvest))}.</>}</p>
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
      sub={<>{c.kind === 'forge' ? '⚒ Forge' : 'Крафт'} · {c.category}{c.locked ? <span className="mt-lock"> · 🔒 нужно {c.locked.join(', ')}</span> : ''}</>} /> },
    { key: 'cost', label: 'Себестоимость', cls: 'num', render: c => coins(c.cost) },
    { key: 'sell', label: 'Продажа', cls: 'num', title: 'Сколько получишь после налога', render: c => coins(c.sell) },
    { key: 'profit', label: 'Прибыль', cls: 'num green', render: c => coins(c.profit) },
    { key: 'pct', label: 'Маржа %', cls: 'num', render: c => pct(c.pct, 0) },
    { key: 'volumeDay', label: 'Продаж/день', cls: 'num', render: c => num(c.volumeDay) },
    { key: 'perHour', label: '~В час', cls: 'num gold', title: 'Крафт: сколько успеешь продать за час. Forge: доход одного слота в час с учётом спроса', sort: c => c.perHour * (c.slotFill ?? 1), render: c => coins(c.perHour * (c.slotFill ?? 1)) },
    { key: 'hotm', label: 'HotM', cls: 'num', title: 'Какой уровень Heart of the Mountain нужен для рецепта Forge', sort: c => c.hotm || 0,
      render: c => (c.hotm ? <span className={c.locked?.some(x => /HotM/i.test(x)) ? 'red' : ''}>{c.hotm}{c.locked?.some(x => /HotM/i.test(x)) ? ' 🔒' : ' ✓'}</span> : '—') },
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
      {c.warning && <p className="small gold">⚠ {c.warning}</p>}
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
      <p className="muted small">Лоты выкупают за секунды, а список обновляется раз в 3 минуты. Перед покупкой проверь звёзды, чары и перековку: цена рынка дана для обычного предмета.</p>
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
          {(r.market === 'Bazaar' || r.market === 'Auction House') && <a className="mv-chart" href={`#/market/${r.market === 'Bazaar' ? '' : 'ah:'}${encodeURIComponent(r.id)}`} onClick={e => e.stopPropagation()} title="Открыть график на «Рынке»" aria-label="График на «Рынке»">📈</a>}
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

const hours = h => (h < 1 ? 'меньше часа' : h < 48 ? `≈${Math.round(h)} ч` : `≈${Math.round(h / 24)} дн.`);
const methodState = mt => (mt.ready ? 'ready' : mt.available ? 'soft' : mt.missingHard === 1 ? 'near' : 'locked');
const STATE_TEXT = { ready: 'Можно начинать', soft: 'Можно, но с докупкой', near: 'Не хватает одного', locked: 'Пока закрыт' };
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
  if (!p) return null;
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
          <div><div className="mc-l">Сейчас</div><div className="mc-v">{coins(mt.coinsPerHour)}</div></div>
          {mt.future
            ? <div className="mc-f"><div className="mc-l">Если доулучшить</div><div className="mc-v">{coins(mt.future)}</div><div className="mc-s">{mt.upgrades?.[0]?.title}</div></div>
            : <div className="mc-f"><div className="mc-l">в час</div><div className="mc-s">{range ? `от ${coins(mt.coinsPerHourRange[0])} до ${coins(mt.coinsPerHourRange[1])}` : mt.source === 'personal' ? 'по твоим сессиям' : mt.source === 'estimate' ? 'ориентир' : ''}</div></div>}
        </div>
      ) : <div className="mc-nums"><div><div className="mc-l">Доход</div><div className="mc-v muted">зависит от дня</div></div></div>}
      <LuckBar mt={mt} />
      <Basis mt={mt} />
      {mt.mayorNote && <div className={`mt-mayor-badge ${mt.mayorFactor && mt.mayorFactor < 1 ? 'down' : ''}`} title={mt.mayorNote}>🏛️ {mt.mayorFactor ? `мэр: доход ${mt.mayorFactor > 1 ? '+' : '−'}${Math.round(Math.abs(mt.mayorFactor - 1) * 100)}%` : 'мэр помогает этому способу'}</div>}
      <div className="mc-meta">
        <span className={`mc-m ${st === 'ready' ? 'ok' : st === 'locked' ? 'no' : ''}`}>{st === 'ready' ? '✓ ' : ''}{STATE_TEXT[st]}{lacking.length ? `: ${lacking[0]}${lacking.length > 1 ? '…' : ''}` : ''}</span>
        {mt.effortText && <span className="mc-m">{mt.effortText}</span>}
        {mt.riskText && <span className={`mc-m ${RISK_CLS[mt.risk] || ''}`}>риск {mt.riskText}</span>}
        <span className="mc-m">{mt.startCost ? `старт ${coins(mt.startCost)}` : 'без вложений'}</span>
      </div>
    </div>
  );
}

/** Окно способа в стиле карточки предмета: шапка, 4 плашки, «посчитано с», расчёт, шаги; справа — «Как поднять доход до максимума». */
function MethodView({ mt, openItem, onClose }) {
  const st = methodState(mt);
  const buys = [...(mt.upgrade || []).filter(u => u.cheapest).map(u => ({ text: u.text, cheapest: u.cheapest, owned: false })),
    ...(mt.kit || []).filter(k => !k.capital && k.owned === false && k.cheapest)];
  const owned = (mt.kit || []).filter(k => k.owned);
  const p = luckParts(mt);
  const done = pctDone(mt);
  // переход после закрытия окна: окно при закрытии возвращает прокрутку страницы, и она не должна перебить переход
  const goGuide = g => { onClose(); setTimeout(() => openNewsLink(g.path, g.anchor), 60); };
  const income1 = mt.coinsPerHour ? coins(mt.coinsPerHour) : null;
  const totalCost = (mt.upgrades || []).reduce((a, u) => a + (u.cost || 0), 0);
  return (
    <div className="method-pane">
      <div className="item-view-head">
        <ItemIcon id={methodIcon(mt)} size={96} />
        <div>
          <h2>{mt.title}</h2>
          <div className="muted">{mt.tag}{mt.effortText ? ` · ${mt.effortText}` : ''}</div>
          <div className={`small method-state ${st}`}>{st === 'ready' ? '✔ ' : ''}{STATE_TEXT[st]}</div>
          <div className="price-tags">
            {income1 && <Badge color="#f5c542">Сейчас {income1}/ч</Badge>}
            {mt.future && <Badge color="#4ade80">С улучшениями {coins(mt.future)}/ч</Badge>}
            {mt.mayorNote && <Badge color="#a78bfa">🏛️ {mt.mayorFactor ? `мэр ${mt.mayorFactor > 1 ? '+' : '−'}${Math.round(Math.abs(mt.mayorFactor - 1) * 100)}%` : 'мэр помогает'}</Badge>}
          </div>
          {owned.length > 0 && <div className="owned small">✔ У тебя: {owned.map(k => k.text).join(', ')}</div>}
        </div>
      </div>
      <div className="item-props">
        <div className="ip-cell"><div className="ip-label">Сейчас</div><div className="ip-val gold">{income1 ? `${income1}/ч` : 'зависит от дня'}</div></div>
        <div className="ip-cell"><div className="ip-label">С улучшениями</div><div className="ip-val">{mt.future ? <span className="green">{coins(mt.future)}/ч</span> : <span className="muted">—</span>}</div></div>
        <div className="ip-cell"><div className="ip-label">Стабильно / удача</div><div className="ip-val">{p ? (mt.luckShare === 0 ? 'весь стабильный' : `${Math.round((1 - mt.luckShare) * 100)}% / ${Math.round(mt.luckShare * 100)}%`) : '—'}</div></div>
        <div className="ip-cell"><div className="ip-label">Вложить на старте</div><div className="ip-val">{mt.startCost ? coins(mt.startCost) : 'нет'}</div></div>
      </div>
      <p className="desc-ru"><Rich text={mt.desc} /></p>
      <div className="item-view-body">
        <div>
          {mt.basis?.length > 0 && (<>
            <h4 className="sub-h">Посчитано с твоими вещами</h4>
            <div className="mm-chips">{mt.basis.map((b, i) => b.item
              ? <button key={i} className="chip have" onClick={() => openItem(b.item)}>✓ {b.text}</button>
              : <span key={i} className={`chip ${b.typical ? '' : 'have'}`}>{b.typical ? '' : '✓ '}{b.text}</span>)}</div>
          </>)}
          {mt.detail && (<><h4 className="sub-h">Как посчитано</h4><p className="small mm-detail"><Rich text={mt.detail} /></p></>)}
          {mt.top?.length > 0 && !mt.breakdown?.length && (
            <div className="mm-calc">{mt.top.map(t => (
              <div key={t.id} className="mm-cr"><button className="link-btn" onClick={() => openItem(t.id)}><ItemIcon id={t.id} size={20} /> {t.name}</button><b>{coins(t.perHour)}/ч</b></div>
            ))}</div>
          )}
          {mt.steps?.length > 0 && (<>
            <h4 className="sub-h">Как делать — пошагово</h4>
            <ol className="mm-how">{mt.steps.map((s, i) => <li key={i}><span className="mm-how-n">{i + 1}</span><div className="grow small"><Rich text={s} /></div></li>)}</ol>
          </>)}
          {(buys.length > 0 || mt.capital > 0) && (
            <details className="obtain-more" open={!mt.available || buys.length > 0}>
              <summary className="sub-h">Что докупить для старта</summary>
              <div className="mm-calc">
                {buys.map((k, i) => <div key={i} className="mm-cr"><span><Rich text={k.text} /></span><button className="link-btn" onClick={() => openItem(k.cheapest.id)}>{k.cheapest.name}: {coins(k.cheapest.price)}</button></div>)}
                {(mt.kit || []).filter(k => k.capital).map((k, i) => <div key={'c' + i} className="mm-cr"><span><Rich text={k.text} /></span><b>{coins(k.capital)}</b></div>)}
                {mt.paybackHours != null && <div className="mm-cr tot"><span>Покупки окупятся</span><b>{hours(mt.paybackHours)} игры</b></div>}
              </div>
            </details>
          )}
          {mt.xp && <details className="obtain-more"><summary className="sub-h">Что прокачивается</summary><p className="small"><Rich text={mt.xp} /></p></details>}
        </div>
        <div>
          {mt.upgrades?.length > 0 && (<>
            <h4 className="sub-h">Как поднять доход до максимума</h4>
            <div className="upg">
              <div className="upg-head">
                <div className="progress-wrap">
                  <div className="progress-labels"><span>Выжато на {done}%</span><span className="muted">по гайдам</span></div>
                  <div className="progress"><div className="progress-fill" style={{ width: `${done}%`, background: 'linear-gradient(90deg,#4ade80,#f5c542)' }} /></div>
                </div>
                <div className="small">До максимума: <b className="gold">+{coins(mt.future - mt.coinsPerHour)}/ч</b>{mt.futurePayback ? ` · окупится за ${hours(mt.futurePayback)}` : ''}{totalCost ? ` · вложить ≈${coins(totalCost)}` : ''}</div>
              </div>
              <ol className="upg-list">{mt.upgrades.map((u, i) => (
                <li key={i} className="upg-step mm-upg">
                  <span className="upg-num">{i + 1}</span>
                  <div className="grow">
                    <div className="upg-title">{u.item ? <button className="gref gref-item mm-ref" onClick={() => openItem(u.item)}>{u.title}</button> : u.title}</div>
                    {u.why && <div className="muted tiny"><Rich text={u.why} /></div>}
                    <div className="upg-gain tiny">+{coins(u.gainPerHour)}/ч</div>
                    {u.need && <div className="muted tiny">Что нужно: <Rich text={u.need} /></div>}
                    {u.guide && <a className="link-btn tiny" href={`#/${u.guide.path}`} onClick={e => { e.preventDefault(); goGuide(u.guide); }}>{u.guide.text} ›</a>}
                  </div>
                  <div className="upg-cost">{u.cost ? coins(u.cost) : u.free || 'бесплатно'}<div className="tiny muted">{u.paybackHours ? `окупится за ${hours(u.paybackHours)}` : u.cost ? '' : 'бесплатно'}</div></div>
                </li>
              ))}</ol>
            </div>
          </>)}
          {!mt.upgrades?.length && mt.available && mt.coinsPerHour > 0 && (<>
            <h4 className="sub-h">Как поднять доход до максимума</h4>
            <p className="small muted">Улучшений из гайдов, которые заметно поднимут доход, не нашлось: нужное уже есть или для этого способа прибавку пока не считаем.</p>
          </>)}
          {mt.breakdown?.length > 0 && (
            <details className="obtain-more" open>
              <summary className="sub-h">Откуда деньги</summary>
              <div className="mm-calc">{mt.breakdown.map(b => (
                <div key={b.id} className="mm-cr">
                  <span><button className="link-btn" onClick={() => openItem(b.id)}><ItemIcon id={b.id} size={20} /> {b.name}</button>{b.rare && <Badge color="#f5c542">удача</Badge>}
                    <div className="tiny muted">шанс {fmtChance(b.chance)} за {mt.breakdownUnit || 'раз'}{fmtEvery(b.everyHours) ? `, в среднем раз в ${fmtEvery(b.everyHours)}` : ''}</div></span>
                  <b>{b.perHour != null ? `${coins(b.perHour)}/ч` : coins(b.perKill)}</b>
                </div>
              ))}</div>
              <p className="muted tiny">Шансы с вики × цены сейчас. «Удача» — шанс меньше 5%: в среднем за долгий срок, а не каждый час.</p>
            </details>
          )}
          {mt.meter && <details className="obtain-more"><summary className="sub-h">RNG-метр</summary><NucleusMeter meter={mt.meter} openItem={openItem} /></details>}
          {mt.reqs?.length > 0 && (
            <details className="obtain-more" open={!mt.available}>
              <summary className="sub-h">Требования · {mt.reqDone}/{mt.reqTotal}</summary>
              <div className="req">{mt.reqs.map((r, i) => <ReqLine key={i} r={r} />)}</div>
            </details>
          )}
          {mt.risks?.length > 0 && (
            <details className="obtain-more">
              <summary className="sub-h">Риски{mt.riskText ? ` · ${mt.riskText}` : ''}</summary>
              <ul className="md-risks">{mt.risks.map((r, i) => <li key={i}><Rich text={r} /></li>)}</ul>
            </details>
          )}
          {mt.dropPrices?.length > 0 && (
            <details className="obtain-more">
              <summary className="sub-h">Что падает и почём сейчас</summary>
              <div className="drops">{mt.dropPrices.map(d => (
                <div key={d.id} className="drop" onClick={() => openItem(d.id)} title={d.name}><ItemIcon id={d.id} size={30} /><span className="tiny drop-name">{d.name}</span><span className="tiny">{coins(d.price)}</span>{d.d7 != null && <span className={`tiny ${d.d7 >= 0 ? 'green' : 'red'}`} title="изменение за неделю">{d.d7 >= 0 ? '▲' : '▼'}{Math.abs(d.d7).toFixed(0)}%</span>}</div>
              ))}</div>
            </details>
          )}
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
      if (e.key === 'Escape') { if (!tip) onClose(); return; }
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

function MoneyMethods({ openItem }) {
  const { data, error, errorText } = useApi('/market/money', []);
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
      && (!avail || (avail === 'now' ? mt.available : avail === 'near' ? !mt.available && mt.missingHard <= 1 : !mt.available))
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
      {plan.summary && <div className="plan-summary"><img src="/api/texture/gold_ingot" alt="" className="plan-ico" /><span>{plan.summary}</span></div>}
      <div className="mt-filters">
        <input className="search mt-search" placeholder="Поиск метода: слеер, данж, гемы…" value={q} onChange={e => setQ(e.target.value)} />
        <Pick label="Доступность" value={avail} onChange={setAvail} options={[['', 'Все'], ['now', 'Доступны сейчас'], ['near', 'Не хватает одного'], ['locked', 'Пока закрыты']]} />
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
  return (
    <div className="grid">
      <Card className="span-12" title="Как заработать с твоим профилем" right={<Tabs value={shown} onChange={setTab} tabs={[{ id: 'methods', label: 'Методы' }, { id: 'crops', label: 'Культуры' }, { id: 'flips', label: 'Флипы Bazaar', market: true }, { id: 'crafts', label: 'Крафт и Forge' }, { id: 'mine', label: 'Твои вещи', market: true }, { id: 'passive', label: 'Пассивное' }].filter(t => !t.market || st?.member?.mode?.market !== false)} />}>
        {st?.member?.mode && !st.member.mode.market && <div className="mode-banner">⚠️ Профиль {st.member.mode.label}: {st.member.mode.note}. Флипы скрыты, доход посчитан по ценам продажи NPC.</div>}
        {tab === 'methods' && <MoneyMethods openItem={openItem} />}
        {tab === 'crops' && <Crops />}
        {tab === 'flips' && <Flips openItem={openItem} liquid={liquidM(st?.member)} />}
        {tab === 'crafts' && <Crafts openItem={openItem} liquid={liquidM(st?.member)} />}
        {tab === 'mine' && <MyItems openItem={openItem} />}
        {(tab === 'snipes' || tab === 'movers') && <p className="small"><a href="#/money/mine">← Твои вещи</a></p>}
        {tab === 'snipes' && <Snipes openItem={openItem} pricesAt={st.pricesAt} />}
        {tab === 'movers' && <Movers openItem={openItem} />}
        {shown === 'passive' && <PassiveTab openItem={openItem} />}
      </Card>
    </div>
  );
}
