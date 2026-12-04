// «Весь сет» в карточке куска брони: все 4 куска с иконками, что уже есть, цена каждого и сумма,
// бонус сета, что нужно, чтобы надеть (с проверкой по профилю), где взять и из чего скрафтить каждый кусок,
// во что сет улучшается дальше. Данные считает core (analysis/armor-set.js) — поле set в «Как получить».
import { ItemIcon } from './ItemIcon.jsx';
import { coins } from '../api.js';
import { EN, LOCALE } from '../i18n.js';
import { Rich } from '../guides/Rich.jsx';
import { useEffect, useState } from 'react';
import { ObtainGuide } from './ObtainGuide.jsx';
import { prefetchItem, useItemApi } from '../itemCache.js';
import { useWikiItems } from './WikiItem.jsx';
import './ArmorSet.css';

function Piece({ p, open }) {
  return (
    <button type="button" className={`aset-piece${p.current ? ' cur' : ''}${p.have ? ' have' : ''}`} onClick={() => !p.current && open(p.id)} aria-current={p.current || undefined}>
      <span className="aset-slot">{p.slotRu}</span>
      <ItemIcon id={p.id} size={44} />
      <span className="aset-pname"><Rich text={p.name} item={p.id} /></span>
      <span className="aset-pprice">{p.price != null ? coins(p.price) : '—'}</span>
      {p.have != null && <span className={`aset-pmark ${p.have ? 'ok' : ''}`}>{p.have ? `✔ есть${p.where?.[0] ? ` · ${p.where[0]}` : ''}` : 'нет'}</span>}
    </button>
  );
}

function Wear({ w }) {
  const cls = w.ok === true ? 'ok' : w.ok === false ? 'bad' : '';
  return (
    <span className={`aset-req ${cls}`}>
      {w.ok === true ? '✔ ' : w.ok === false ? '✖ ' : ''}<Rich text={w.text} />{w.have && w.ok === false ? <span className="muted"> · {w.have}</span> : null}
    </span>
  );
}

// Все способы получить один кусок — те же, что в его собственной карточке («Как получить — пошагово»):
// аукцион, NPC (где стоит и почём), крафт с деревом ингредиентов, дропы. Грузится при раскрытии (обычно уже подгружено заранее)
function PieceObtain({ id, open }) {
  const g = useItemApi(`/item/${encodeURIComponent(id)}/obtain`);
  return <ObtainGuide id={id} open={open} guide={g} />;
}

function PieceHow({ p, open }) {
  const [shown, setShown] = useState(false);
  return (
    <details className="aset-how" onToggle={e => setShown(e.currentTarget.open)}>
      <summary>
        <ItemIcon id={p.id} size={26} />
        <span className="aset-how-name"><b>{p.slotRu}</b> <span className="muted">· {p.how ? p.how.title : 'способы получения'}</span>{p.how?.where && <span className="muted tiny"> · {p.how.where}</span>}</span>
        <span className="aset-how-price">{p.price != null ? coins(p.price) : ''}</span>
      </summary>
      {shown && <div className="aset-obtain"><PieceObtain id={p.id} open={open} /></div>}
    </details>
  );
}

// Итог по кускам, которых нет: материалы на крафт всего и три суммы — скрафтить всё, купить всё готовым, самый дешёвый путь
function Totals({ t, n, open }) {
  if (!t || (!t.materials.length && t.buy == null && t.cheapest == null)) return null;
  const opts = [['Скрафтить всё', t.craft], ['Купить всё готовым', t.buy], ['Дешевле всего', t.cheapest]].filter(([, v]) => v != null);
  return (
    <div className="aset-totals">
      <span className="aset-label">{t.pieces === n ? `Итого за весь сет (${n} шт.)` : `Итого за недостающие (${t.pieces} из ${n})`}</span>
      {opts.length > 0 && (
        <div className="aset-opts">
          {opts.map(([label, v]) => <div key={label} className={`aset-opt${v === Math.min(...opts.map(o => o[1])) ? ' best' : ''}`}><span>{label}</span><b>{coins(v)}</b></div>)}
        </div>
      )}
      {t.materials.length > 0 && (
        <>
          <span className="aset-label">Материалы на крафт</span>
          <ul className="aset-mats">
            {t.materials.map(m => (
              <li key={m.id}>
                <ItemIcon id={m.id} size={24} onClick={() => open(m.id)} title={m.name} />
                <span className="aset-mat-name"><b>{m.count.toLocaleString(LOCALE)}×</b> <a className="link" role="button" tabIndex={0} onClick={() => open(m.id)}>{m.name}</a>{m.viaRu && <span className="muted tiny"> · {m.viaRu}</span>}</span>
                <span className="aset-gold">{m.total != null ? coins(m.total) : ''}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

// Статы для таблицы сета: что есть хотя бы у одного куска, в порядке как в игре
const SET_STATS = [['damage', 'Damage'], ['health', 'Health'], ['defense', 'Defense'], ['true_defense', 'True Defense'], ['strength', 'Strength'], ['critical_chance', 'Crit Chance'], ['critical_damage', 'Crit Damage'],
  ['intelligence', 'Intelligence'], ['speed', 'Speed'], ['ferocity', 'Ferocity'], ['magic_find', 'Magic Find'], ['mining_fortune', 'Mining Fortune'], ['mining_speed', 'Mining Speed'], ['farming_fortune', 'Farming Fortune'],
  ['sea_creature_chance', 'Sea Creature Chance'], ['fishing_speed', 'Fishing Speed']];
const SHORT = { Шлем: 'Шлем', Нагрудник: 'Нагр.', Поножи: 'Пон.', Ботинки: 'Бот.' };

/** Статы каждого куска и сумма по сету (без звёзд, камней и бонуса сета) */
function StatTable({ pieces }) {
  const pages = useWikiItems(pieces.map(p => p.id));
  const val = (id, k) => pages[id]?.stats?.find(s => s.key === k)?.value || 0;
  const rows = SET_STATS.filter(([k]) => pieces.some(p => val(p.id, k)));
  if (!rows.length) return <div className="muted small">{Object.keys(pages).length < pieces.length ? 'Загружаю…' : 'Статов нет'}</div>;
  const n = v => Number(v).toLocaleString(LOCALE, { maximumFractionDigits: 1 });
  return <>
    <table className="aset-tb"><thead><tr><th />{pieces.map(p => <th key={p.id}>{SHORT[p.slotRu] || p.slotRu}</th>)}<th>Сет</th></tr></thead>
      <tbody>{rows.map(([k, name]) => <tr key={k}><td><Rich text={name} /></td>{pieces.map(p => <td key={p.id}>{val(p.id, k) ? n(val(p.id, k)) : '—'}</td>)}
        <td><b>{n(pieces.reduce((a, p) => a + val(p.id, k), 0))}</b></td></tr>)}</tbody></table>
    <div className="muted small aset-tb-note">Без звёзд, камней и бонуса сета.</div>
  </>;
}

/** Вкладки блока сета */
function SetTabs({ tabs }) {
  const [i, setI] = useState(0);
  return <>
    <div className="tabs aset-tabs">{tabs.map(([t], k) => <button type="button" key={t} className={k === i ? 'active' : ''} onClick={() => setI(k)}>{t}</button>)}</div>
    <div>{tabs[Math.min(i, tabs.length - 1)][1]}</div>
  </>;
}

export function ArmorSet({ set, open }) {
  // остальные куски подгружаем заранее: переключение между ними — сразу, без загрузки карточки
  const ids = (set?.pieces || []).filter(p => !p.current).map(p => p.id).join();
  useEffect(() => {
    if (!ids) return;
    const t = setTimeout(() => ids.split(',').forEach(prefetchItem), 300);
    return () => clearTimeout(t);
  }, [ids]);
  if (!set?.pieces?.length) return null;
  const n = set.pieces.length;
  const tabs = [['Характеристики', <StatTable pieces={set.pieces} />]];
  if (set.totals && (set.totals.materials.length || set.totals.buy != null || set.totals.cheapest != null)) tabs.push(['Цена сета', <Totals t={set.totals} n={n} open={open} />]);
  tabs.push(['Каждый кусок', <div className="aset-hows">{set.pieces.map(p => <PieceHow key={p.id} p={p} open={open} />)}</div>]);
  return (
    <section className="wk-card aset">
      <div className="aset-head">
        <h4 className="sub-h">Сет · <Rich text={set.name} /></h4>
        <div className="aset-sum small">
          {set.haveCount != null && <span>есть <b>{set.haveCount} из {n}</b></span>}
          {set.total != null && <span>весь сет <b className="aset-gold">{coins(set.total)}</b></span>}
          {set.left != null && set.haveCount > 0 && set.haveCount < n && <span>докупить <b className="aset-gold">{coins(set.left)}</b></span>}
        </div>
      </div>
      <div className="aset-pieces">{set.pieces.map(p => <Piece key={p.id} p={p} open={open} />)}</div>
      {set.bonus && (
        <div className="aset-bonus">
          <b><Rich text={set.bonus.name} /></b> <span className="muted small">{set.bonus.kind}</span>
          {set.bonus.text && <div className="muted small"><Rich text={EN ? set.bonus.textEn : set.bonus.text} /></div>}
        </div>
      )}
      {set.wear?.length > 0 && <div className="aset-reqs aset-wear">{set.wear.map(w => <Wear key={w.raw} w={w} />)}</div>}
      <SetTabs tabs={tabs} />
      {set.upgrades?.length > 0 && (
        <div className="aset-up">
          <span className="aset-label">Дальше улучшается в</span>
          {set.upgrades.map(u => (
            <button key={u.id} type="button" className="aset-up-item" onClick={() => open(u.id)}>
              <ItemIcon id={u.id} size={24} /> <Rich text={u.name} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
