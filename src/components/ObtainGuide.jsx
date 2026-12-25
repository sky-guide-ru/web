import { LOCALE } from '../i18n.js';
// «Как получить — пошагово»: каждый способ (рынок, NPC, крафт, Forge, Kat, дроп) — отдельная
// карточка с шагами: куда идти (остров, телепорт, координаты), что нужно открыть (с проверкой по профилю),
// сколько стоит по живым ценам, дерево ингредиентов с источником каждого и ссылка на вики.
import { useState } from 'react';
import { ItemIcon } from './ItemIcon.jsx';
import { coins, useApi } from '../api.js';
import { Rich } from '../guides/Rich.jsx';
import { quoteTitle, priceCoins } from './PriceDuo.jsx';
import { Ico, Px } from './Icons.jsx';
import { chestCostKind, sortChests, chestKey, provDates } from '../chests.js';
import './ObtainGuide.css';

const KIND = {
  market: { ico: 'gold_ingot', cls: 'ob-market' }, npc: { ico: 'emerald', cls: 'ob-npc' }, craft: { ico: 'crafting_table', cls: 'ob-craft' },
  forge: { ico: 'anvil', cls: 'ob-forge' }, 'dark-auction': { ico: 'ender_eye', cls: 'ob-da' }, kat: { ico: 'bone', cls: 'ob-kat' }, drop: { ico: 'iron_sword', cls: 'ob-drop' }, rift: { ico: 'ender_pearl', cls: 'ob-rift' }, trade: { ico: 'paper', cls: 'ob-trade' },
};
const VIA = { bazaar: 'Bazaar', ah: 'аукцион', npc: 'NPC', craft: 'крафт', forge: 'Forge', drop: 'дроп', coins: '', currency: 'валюта', rift: 'Rift', none: '?' };
const SLOTS = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3'];

function Req({ req }) {
  if (!req) return null;
  const cls = req.ok === true ? 'ok' : req.ok === false ? 'bad' : 'unk';
  const mark = req.ok === true ? '✔ уже открыто' : req.ok === false ? `✖ пока не открыто${req.missing?.length ? `: не хватает ${req.missing.join(', ')}` : ''}` : '';
  return <>
    {(mark || req.have) && <div className={`ob-req ob-req-${cls}`}>{mark}{mark && req.have ? ' · ' : ''}{req.have}</div>}
    {req.hint && req.ok !== true && <div className="ob-req-hint"><Rich text={req.hint} /></div>}
  </>;
}

// Одна строка ингредиента: иконка, количество, где взять и почём; внутри — из чего крафтится
function Node({ n, open, depth = 0 }) {
  const [show, setShow] = useState(depth < 1 && !!n.children && n.via === 'craft');
  const clickable = !['coins', 'currency'].includes(n.via);
  const viaText = n.via === 'currency' ? n.viaRu : n.via === 'drop' || n.via === 'rift' || n.via === 'none' || (n.via === 'npc' && n.unit == null) || n.via === 'forge' && n.unit == null ? n.viaRu : n.viaRu || VIA[n.via];
  return (
    <li className="ob-node">
      <div className="ob-node-row">
        {n.children ? <button className="ob-tog" onClick={() => setShow(s => !s)} aria-label={show ? 'Свернуть' : 'Из чего крафтится'}>{show ? '▾' : '▸'}</button> : <span className="ob-tog-sp" />}
        {clickable ? <ItemIcon id={n.id} size={26} onClick={() => open(n.id)} title={n.name} /> : <span className="ob-coin"><Px t="gold_nugget" size={20} /></span>}
        <span className="ob-node-name">
          {n.via === 'coins' ? <b>{coins(n.count)} монет</b> : <>
            <b>{n.count.toLocaleString(LOCALE)}×</b>{' '}
            {clickable ? <a className="link" onClick={() => open(n.id)} role="button" tabIndex={0}>{n.name}</a> : n.name}
          </>}
          {viaText && n.via !== 'coins' && !(n.have > 0 && !n.need) && <span className={`ob-via ob-via-${n.via}`}>{viaText}</span>}
          {n.reqRu && <span className="muted tiny"> · нужно: {n.reqRu}</span>}
        </span>
        {n.have > 0 && <span className={`ob-have ${n.need ? '' : 'full'}`} title={n.from ? `У тебя: ${n.from}` : undefined}>{n.need ? `есть ${n.have.toLocaleString(LOCALE)} · нужно ещё ${n.need.toLocaleString(LOCALE)}` : `✔ есть${n.from ? ` · ${n.from}` : ''}`}</span>}
        {n.via !== 'coins' && <span className="ob-price">{n.have > 0 && !n.need ? '' : n.rest != null && n.total != null ? <span title={`Без запасов: ${coins(n.total)}`}>{n.rest ? coins(n.rest) : '0'}</span> : n.total != null ? coins(n.total) : n.partial ? 'часть без цены' : ''}</span>}
      </div>
      {n.alt?.unit != null && n.unit != null && Math.abs(n.alt.unit - n.unit) / n.unit > 0.03 && (
        <div className="muted tiny ob-alt">{n.alt.viaRu === 'скрафтить' ? 'Скрафтить' : `Купить (${n.alt.viaRu})`}: {coins(n.alt.unit * n.count)}{n.alt.unit > n.unit ? ` — дороже на ${coins((n.alt.unit - n.unit) * n.count)}` : ''}</div>
      )}
      {show && n.children && <ul className="ob-tree">{n.children.map((c, i) => <Node key={i} n={c} open={open} depth={depth + 1} />)}</ul>}
    </li>
  );
}

// Сетка верстака 3×3 → результат. Клетки одного размера, число — в углу клетки, как в игре
function Grid({ grid, open, result }) {
  return (
    <div className="ob-bench">
      <div className="ob-grid">
        {SLOTS.map(k => {
          const s = grid[k];
          if (!s) return <div key={k} className="ob-cell" />;
          const i = String(s).lastIndexOf(':');
          const id = i > 0 ? s.slice(0, i) : s, n = i > 0 ? s.slice(i + 1) : 1;
          return (
            <div key={k} className="ob-cell full">
              <ItemIcon id={id} size={30} onClick={() => open(id)} title={id} />
              {Number(n) > 1 && <span className="ob-cnt">{n}</span>}
            </div>
          );
        })}
      </div>
      {result && <><span className="ob-bench-arrow" aria-hidden="true">➜</span><div className="ob-cell full res"><ItemIcon id={result} size={30} /></div></>}
    </div>
  );
}

// Сундуки наград боссов Catacombs: все варианты, шанс без бонусов и с максимальными — отдельными колонками, не смешиваются
const CHEST_TEX = { Wood: 'oak_planks', Gold: 'gold_block', Diamond: 'diamond_block', Emerald: 'emerald_block', Obsidian: 'obsidian', Bedrock: 'bedrock' };
const pct = x => (x == null ? '—' : `${(x * 100).toLocaleString(LOCALE, { maximumFractionDigits: 4 })}%`);
const day = t => (t ? new Date(t).toLocaleDateString(LOCALE) : '—');
// Иконка из сервера текстур: если не загрузилась, скрываем её без битого изображения
function TexIcon({ t, size }) {
  const [bad, setBad] = useState(false);
  if (bad) return null;
  return <img className="px-ico" src={`/api/texture/${t}`} width={size} height={size} alt="" aria-hidden="true" loading="lazy" decoding="async" onError={() => setBad(true)} />;
}
export function ChestTable({ m }) {
  const rows = sortChests(m.chests);
  const dates = provDates(m.chestsProv);
  const best = rows[0];
  return (
    <div className="ob-chests" data-floor={m.floor} data-mode={m.mode}>
      <div className="ob-chests-scroll">
        <table>
          <thead><tr><th>Сундук</th><th className="num">Цена</th><th className="num">Базовый шанс</th><th className="num">С макс. бонусами</th></tr></thead>
          <tbody>
            {rows.map(c => {
              const key = chestKey(c.chest);
              const cost = chestCostKind(c.coins);
              return (
                <tr key={c.chest} className={c === best ? 'best' : ''}>
                  <td><TexIcon t={CHEST_TEX[key] || 'oak_planks'} size={18} /> {key || c.chest}{c === best && <span className="ob-badge-best" title="Наибольший базовый шанс">★<span className="ob-chest-best-txt"> лучший шанс</span></span>}</td>
                  <td className="num">{cost === 'unknown' ? <span className="muted">нет данных</span> : cost === 'free' ? 'бесплатно' : <><TexIcon t="gold_nugget" size={14} /> {c.coins.toLocaleString(LOCALE)}</>}</td>
                  <td className="num">{pct(c.chance)}</td>
                  <td className="num">{pct(c.chanceMax)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <details className="ob-chests-info">
        <summary className="muted tiny">Как читать таблицу</summary>
        <div className="muted tiny">
          <p>Выделен сундук с наибольшим базовым шансом: чем он выше, тем реже нужно повторять забег. Цена — монеты за открытие сундука.</p>
          <p>«Базовый шанс» — без бонусов. «С макс. бонусами» — с максимальными бонусами (S+, Treasure Talisman и другие); он бывает и ниже базового — так указано на вики. Числа не складываются и не смешиваются.</p>
          {m.chestsProv && <p>Источник: {m.chestsProv.site}, таблица {m.chestsProv.table}. Данные выгружены {day(dates.exported)}. {dates.verified ? `Сверены с вики ${day(dates.verified)}.` : 'Эти значения с вики не сверены.'}</p>}
          {dates.built && <p>Справочник собран {day(dates.built)}; пересборка не означает сверку.</p>}
        </div>
      </details>
    </div>
  );
}

function Method({ m, id, open, startOpen }) {
  const k = KIND[m.kind] || KIND.trade;
  return (
    <details className={`ob-method ${k.cls}${m.best ? ' ob-best' : ''}`} open={startOpen}>
      <summary>
        <span className="ob-ico"><Px t={k.ico} size={20} /></span>
        <span className="ob-title">{m.title}</span>
        {m.best && <span className="ob-badge-best">выгоднее всего</span>}
        {m.req?.ok === false && <span className="ob-badge-lock"><Ico name="lock" size={12} /> не открыто</span>}
        {m.quote ? <span className="ob-total ob-duo" title={quoteTitle(m.quote)}>
          <span>купить <b>{priceCoins(m.quote.buy)}</b></span>
          {m.quote.sell > 0 && <span className="muted">{m.quote.market === 'ah' && m.quote.sellFrom === 'sales' ? 'продают за' : 'продать'} {priceCoins(m.quote.sell)}</span>}
        </span>
          : <span className="ob-total">{m.total != null ? coins(m.total) : m.minBid ? `ставка от ${coins(m.minBid)}` : m.chance ? `${m.amountRu ? `${m.amountRu} · ` : ''}шанс ${m.chance}` : ''}</span>}
      </summary>
      <ol className="ob-steps">
        {m.steps.map((s, i) => (
          <li key={i} className={s.warn ? 'ob-warn' : ''}>
            <div><Rich text={s.text} /></div>
            {s.note && <div className="muted tiny"><Rich text={s.note} /></div>}
            <Req req={s.req} />
            {s.items?.length > 0 && !(s.items.length === 1 && s.items[0].via === 'coins') && <ul className="ob-tree">{s.items.map((n, j) => <Node key={j} n={n} open={open} />)}</ul>}
            {s.tree && <ul className="ob-tree">{s.tree.map((n, j) => <Node key={j} n={n} open={open} />)}</ul>}
          </li>
        ))}
      </ol>
      {m.chests?.length > 0 && <ChestTable m={m} />}
      {m.fromStock > 0 && <div className="ob-stock small">Из своих запасов: −{coins(m.fromStock)}{m.total != null ? `, докупить на ${coins(Math.max(0, m.total - m.fromStock))}` : ''}</div>}
      {m.grid && <div className="ob-grid-wrap"><div className="muted tiny">Как разложить на верстаке:</div><Grid grid={m.grid} open={open} result={id} /></div>}
      {m.guide && <a className="link small" href={`#/guides/${m.guide}`}>Подробный гайд на сайте →</a>}
    </details>
  );
}

/** extra — строки items-ru, которых нет в шагах (например, «Community Shop», «Источник: …» у книг) */
// guide — уже загруженный ответ /item/:id/obtain (карточка берёт его сама ради блока «Весь сет»); без него грузим здесь
// bare — внутри общего блока «Как получить» карточки вики: без сводки и кнопки вики, открыт только первый способ, before и after — строки до и после способов
export function ObtainGuide({ id, open, extra = [], fallbackText, guide, skip = [], bare = false, before = null, after = null }) {
  const own = useApi(guide === undefined ? `/item/${encodeURIComponent(id)}/obtain` : null, [id]);
  const { data, error } = guide === undefined ? own : guide;
  if (error && !/404/.test(error)) return <div className="muted small">Не удалось загрузить способы получения: {error}</div>;
  if (!data && !error) return <div className="loader"><div className="spinner" /></div>;
  const methods0 = (data?.methods || []).filter(m => !skip.includes(m.kind));
  const methods = bare ? [...methods0].sort((a, b) => Number(!!b.best) - Number(!!a.best)) : methods0;
  const wiki = bare ? null : data?.wiki;
  return (
    <div className="obtain">
      {/* core выбирает способ по тому, сколько докупить (left = цена − свои запасы): ту же сумму и показываем */}
      {!bare && data?.cheapest && methods.length > 1 && (data.cheapest.left != null
        ? <div className="ob-summary">Дешевле всего сейчас: <b>{data.cheapest.title.replace(/^./, c => c.toLowerCase())}</b> — докупить на {coins(data.cheapest.left)} монет, остальное у тебя уже есть</div>
        : <div className="ob-summary">Дешевле всего сейчас: <b>{data.cheapest.title.replace(/^./, c => c.toLowerCase())}</b> — {coins(data.cheapest.total)} монет</div>
      )}
      {before}
      {methods.map((m, i) => <Method key={`${id}-${i}`} m={m} id={id} open={open} startOpen={bare ? i === 0 && !before : m.best || i === 0 || (methods.length <= 3 && m.kind !== 'trade')} />)}
      {after}
      {extra.length > 0 && (
        <ul className="where">
          {extra.map((w, i) => <li key={i} className={`where-${w.kind}`}><span>{w.textRu}</span></li>)}
        </ul>
      )}
      {!methods.length && !extra.length && !after && <div className="muted small">{fallbackText || 'В базе нет способа получения для этого предмета.'}</div>}
      {wiki && (
        <div className="ob-wiki">
          {wiki.page
            ? <a className="btn-wiki" href={wiki.page} target="_blank" rel="noreferrer"><Ico name="book" size={14} /> Полная страница на вики Hypixel SkyBlock →</a>
            : <a className="btn-wiki" href={wiki.search} target="_blank" rel="noreferrer"><Ico name="book" size={14} /> Найти на вики Hypixel SkyBlock →</a>}
          <span className="muted tiny"> вики на английском</span>
        </div>
      )}
    </div>
  );
}
