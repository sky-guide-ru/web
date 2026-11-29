// «Весь сет» в карточке куска брони: все 4 куска с иконками, что уже есть, цена каждого и сумма,
// бонус сета, что нужно, чтобы надеть (с проверкой по профилю), где взять и из чего скрафтить каждый кусок,
// во что сет улучшается дальше. Данные считает core (analysis/armor-set.js) — поле set в «Как получить».
import { ItemIcon } from './ItemIcon.jsx';
import { coins } from '../api.js';
import { LOCALE, EN } from '../i18n.js';
import { Rich } from '../guides/Rich.jsx';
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

// Где взять и из чего скрафтить один кусок: способ подешевле и ингредиенты рецепта
function PieceHow({ p, open }) {
  const c = p.craft;
  return (
    <details className="aset-how" open={p.current}>
      <summary>
        <ItemIcon id={p.id} size={26} />
        <span className="aset-how-name"><b>{p.slotRu}</b> <span className="muted">· {p.how ? p.how.title : 'где взять — в карточке'}</span></span>
        <span className="aset-how-price">{p.price != null ? coins(p.price) : ''}</span>
      </summary>
      {c ? (
        <div className="aset-craft">
          <div className="aset-craft-h">
            <span>{c.kind === 'forge' ? 'Выковать в Forge' : 'Крафт'}{c.total != null ? <> — ингредиенты на <b className="aset-gold">{coins(c.total)}</b></> : ''}</span>
            {c.req && <Wear w={c.req} />}
          </div>
          <ul className="aset-inputs">
            {c.inputs.map(n => (
              <li key={n.id}>
                {n.via === 'coins' ? <span className="aset-coin" aria-hidden="true">◎</span> : <ItemIcon id={n.id} size={24} onClick={() => open(n.id)} title={n.name} />}
                <span className="aset-in-name">
                  {n.via === 'coins' ? <b>{coins(n.count)} монет</b> : <><b>{n.count.toLocaleString(LOCALE)}×</b> <a className="link" role="button" tabIndex={0} onClick={() => open(n.id)}>{n.name}</a></>}
                  {n.viaRu && n.via !== 'coins' && <span className="muted tiny"> · {n.viaRu}</span>}
                  {n.have > 0 && <span className="aset-gold tiny"> · есть {n.have.toLocaleString(LOCALE)}</span>}
                </span>
                <span className="aset-in-price">{n.via !== 'coins' && n.total != null ? coins(n.total) : ''}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : <div className="muted small aset-nocraft">Не крафтится. Все способы — в карточке куска.</div>}
      {!p.current && <button type="button" className="link-btn small" onClick={() => open(p.id)}>Пошагово в карточке →</button>}
    </details>
  );
}

export function ArmorSet({ set, open }) {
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
