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
  return (
    <section className="aset">
      <div className="aset-head">
        <h4 className="sub-h">Весь сет · <Rich text={set.name} /></h4>
        <div className="aset-sum small">
          {set.haveCount != null && <span>есть <b>{set.haveCount} из {n}</b></span>}
          {set.total != null && <span>весь сет <b className="aset-gold">{coins(set.total)}</b></span>}
          {set.left != null && set.haveCount > 0 && set.haveCount < n && <span>докупить <b className="aset-gold">{coins(set.left)}</b></span>}
        </div>
      </div>
      <div className="aset-pieces">{set.pieces.map(p => <Piece key={p.id} p={p} open={open} />)}</div>
      <Totals t={set.totals} n={set.pieces.length} open={open} />
      {set.bonus && (
        <div className="aset-bonus">
          <span className="aset-label">{set.bonus.kind}</span> <b><Rich text={set.bonus.name} /></b>
          {set.bonus.text && <div className="muted small"><Rich text={EN ? set.bonus.textEn : set.bonus.text} /></div>}
        </div>
      )}
      {set.wear?.length > 0 && (
        <div className="aset-wear">
          <span className="aset-label">Чтобы надеть</span>
          <div className="aset-reqs">{set.wear.map(w => <Wear key={w.raw} w={w} />)}</div>
        </div>
      )}
      <div className="aset-label aset-how-h">Где взять и крафт каждого куска</div>
      <div className="aset-hows">{set.pieces.map(p => <PieceHow key={p.id} p={p} open={open} />)}</div>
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
