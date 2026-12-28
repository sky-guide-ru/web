// Раскладка карточки предмета вики: плашки свойств в шапке, единый блок «Как получить», две колонки-стопки
// без пустот и «Улучшить и применить» вкладками. Данные — из core (/v1/wiki/items/:id, /item/:id/obtain), здесь только вид.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EN } from '../i18n.js';
import { Rich } from '../guides/Rich.jsx';
import { ItemIcon } from './ItemIcon.jsx';
import { coins, num, RARITY_COLOR } from '../api.js';
import { useQuotes, priceCoins } from './PriceDuo.jsx';
import { ObtainGuide } from './ObtainGuide.jsx';
import { wayLine, WayBody } from './WikiItem.jsx';
import { useMuseum } from './MuseumBadge.jsx';
import './WikiCard.css';

const cap = s => String(s || '').toLowerCase().replace(/(^|_)(\w)/g, (m, a, b) => (a ? ' ' : '') + b.toUpperCase());
const RARITY_EN = { COMMON: 'Common', UNCOMMON: 'Uncommon', RARE: 'Rare', EPIC: 'Epic', LEGENDARY: 'Legendary', MYTHIC: 'Mythic', DIVINE: 'Divine', SPECIAL: 'Special', 'VERY SPECIAL': 'Very Special' };
const GEM_C = { RUBY: '#e0414a', AMETHYST: '#b45ad6', JADE: '#5bc86e', SAPPHIRE: '#4d8fe0', AMBER: '#f0a030', TOPAZ: '#f5d742', JASPER: '#d9381e', OPAL: '#f2f2f2', ONYX: '#555', AQUAMARINE: '#40c0c8', CITRINE: '#e8c830', PERIDOT: '#8cc040',
  COMBAT: '#d9381e', OFFENSIVE: '#d9381e', DEFENSIVE: '#5bc86e', MINING: '#f0a030', UNIVERSAL: '#f2f2f2', CHISEL: '#aaa' };

/** Плашки свойств одной строкой: NPC · цена, обмен, AH или Bazaar, Museum · XP и маленькая ссылка на вики */
export function PropChips({ p, id, wiki }) {
  const mu = useMuseum(id);
  if (!p) return null;
  const chip = (ok, text) => <span className={`chip wc-chip ${ok ? 'ok' : 'no'}`}>{ok ? '✓' : '✕'} <Rich text={text} /></span>;
  return <div className="chips wc-chips">
    {chip(p.salable, p.salable && p.npc ? `NPC · ${coins(p.npc)}` : 'NPC')}
    {chip(p.tradeable, p.soulbound ? (p.soulbound === 'COOP' ? 'Co-op Soulbound' : 'Soulbound') : 'Обмен')}
    {p.bazaar ? chip(true, 'Bazaar') : chip(p.auctionable, 'AH')}
    {chip(p.museum, p.museum && mu?.xp ? `Museum · ${mu.xp} XP` : 'Museum')}
    {wiki && <a className="link wc-wiki" href={wiki} target="_blank" rel="noreferrer">Вики ↗</a>}
  </div>;
}

/** Одинаковые способы из справочника (например, два «Убивай X» с разными шансами) — одной строкой, шансы через « · » */
function groupWays(ways) {
  const out = [];
  for (const w of ways) {
    const line = wayLine(w);
    const same = out.find(o => o.line.title === line.title);
    if (same) { if (line.hit) same.line.hit = same.line.hit ? `${same.line.hit} · ${line.hit}` : line.hit; continue; }
    out.push({ w, line });
  }
  return out;
}

/** «Как получить» одним блоком: способы строками, открыт только первый (лучший); способы справочника — такими же строками; top — личный блок над способами */
export function HowCard({ id, p, ways, guided, obtain, open, skip, extra, top = null }) {
  const rows = groupWays(ways || []);
  // книга чар: собрать на Anvil дешевле, чем купить, — плашка «выгоднее всего» уходит со способа покупки на Anvil
  const assemble = guided && !p?.noMarket && !!p?.chainDeal?.assemble;
  const isTop = w => assemble && w.kind === 'anvil';
  const row = ({ w, line }, i) => <details key={`w${i}`} className={`ob-method wc-way${isTop(w) ? ' ob-best' : ''}`} open={isTop(w) || (!guided && i === 0)}>
    <summary><span className="ob-title"><Rich text={line.title} /></span>{isTop(w) && <span className="ob-badge-best">выгоднее всего</span>}{line.hit && <span className="ob-total">{line.hit}</span>}</summary>
    <div className="wc-way-b"><WayBody w={w} p={p} open={open} /></div>
  </details>;
  const first = rows.filter(r => isTop(r.w)).map(row), wayRows = rows.filter(r => !isTop(r.w)).map(row);
  const guide = assemble && obtain?.data ? { ...obtain, data: { ...obtain.data, methods: obtain.data.methods.map(m => ({ ...m, best: false })) } } : obtain;
  return <div className="wk-card wc-how" data-news="wiki-ways">
    <h4 className="sub-h">Как получить</h4>
    {top}
    {guided ? <ObtainGuide id={id} open={open} guide={guide} skip={skip} extra={extra} bare before={first.length ? first : null} after={wayRows} />
      : wayRows.length ? wayRows : <div className="muted small">Способ получения в справочнике пока не указан.</div>}
  </div>;
}

/**
 * Две колонки-стопки без пустот: слева описание, справа «Как получить», плавающий блок — в ту колонку, что короче.
 * На телефоне одна колонка в порядке order (описание → как получить → остальное).
 */
export function Cols({ left, right, float }) {
  const F = useRef(null), A = useRef(null), B = useRef(null);
  // side: L/R — блок улучшений под левой/правой колонкой; S — обе стопки слева, улучшения справа (когда они высокие)
  const [side, setSide] = useState('R');
  // после первого нажатия внутри карточки колонку больше не меняем: блок не прыгает из-за открытой вкладки или строки
  const touched = useRef(false);
  useLayoutEffect(() => {
    if (!float) return undefined;
    const pick = () => {
      if (!A.current || !B.current || touched.current) return;
      const f = F.current?.offsetHeight || 0, hl = A.current.offsetHeight, hr = B.current.offsetHeight;
      const opts = { L: Math.max(hl + f, hr), R: Math.max(hl, hr + f), S: Math.max(hl + hr, f) };
      const want = Object.keys(opts).reduce((a, b) => (opts[b] < opts[a] - 8 ? b : a), side);
      if (want !== side) setSide(want);
    };
    pick();
    const ro = new ResizeObserver(pick);
    [A.current, B.current, F.current].forEach(e => e && ro.observe(e));
    return () => ro.disconnect();
  }, [float, side]);
  // порядок детей не меняется никогда: блоки не пересоздаются при смене колонки (вкладки и раскрытые строки не сбрасываются)
  return <div className={`wc-cols ${float ? `wc-${side}` : ''}`} onPointerDownCapture={() => { touched.current = true; }}>
    <div className="wc-o1" ref={A}>{left}</div>
    <div className="wc-o2" ref={B}>{right}</div>
    {float && <div ref={F} className="wc-float wc-o3">{float}</div>}
  </div>;
}

/** Строка улучшения: название (как в игре), количество, пояснение второй строкой, цена справа */
export function UpLine({ name, x, text, lead, cost, badge, onClick }) {
  return <div className="wc-line">
    <button type="button" className="wk-ref wc-pill" onClick={onClick} tabIndex={onClick ? 0 : -1}><Rich text={name} />{x && <b className="wk-x">{x}</b>}</button>
    {badge}
    {(text || lead) && <span className="wc-t">{badge && <span className="wc-b2">{badge}</span>}{lead && <b className="wc-g">{lead}</b>}{lead && text ? ' · ' : ''}{text && <Rich text={text} />}</span>}
    <span className="wc-pr">{cost > 0 ? `≈ ${priceCoins(cost)}` : cost === null ? <span className="muted">нет цены</span> : ''}</span>
  </div>;
}

/** Звёзды: нажать на звезду — посчитать эссенцию и цену до неё */
function Stars({ st }) {
  const ess = Object.keys(st.total)[0];
  const vals = st.steps.map(s => s.find(c => c.essence)?.amount || 0);
  const [sel, setSel] = useState(Math.min(vals.length, 5));
  const q = useQuotes([`ESSENCE_${String(ess).toUpperCase()}`]);
  const sum = vals.slice(0, sel).reduce((a, b) => a + b, 0);
  const price = q?.[`ESSENCE_${String(ess).toUpperCase()}`]?.buy || 0;
  return <>
    <div className="wc-stars">{vals.map((v, i) => <button type="button" key={i} className={`wc-star${i < sel ? ' on' : ''}`} onClick={() => setSel(i + 1)} title={`До ★${i + 1}`}><span>★</span><small>{num(v)}</small></button>)}</div>
    <div className="wc-line"><span>До ★{sel}: <b><Rich text={`${num(sum)} ${cap(ess)} Essence`} /></b></span><span className="wc-pr">{price ? `≈ ${priceCoins(sum * price)}` : ''}</span></div>
    <div className="muted small"><Rich text={`Нажми на звезду, чтобы посчитать до неё. Все ${vals.length}: ${num(st.total[ess])} ${cap(ess)} Essence.`} /></div>
  </>;
}

const unlockText = g => (g.unlock?.length ? g.unlock.map(u => (u.coins ? `${coins(u.coins)} монет` : u.item ? `${u.amount} × ${cap(u.item.replace(/_GEM$/, ''))} Gemstone` : '')).filter(Boolean) : []);

/** Слоты Gemstone: тип слота и чем открывается (или «открыт сразу») */
function Gems({ gems }) {
  return gems.map((g, i) => { const u = unlockText(g);
    return <div className="wc-gem" key={i}><span className="wk-gem" style={{ '--g': GEM_C[g.type] || '#aaa' }} /><b><Rich text={`Слот ${cap(g.type)}`} /></b>
      <div className="wc-gem-c">{u.length ? u.map((t, k) => <span key={k} className="wk-ref wc-pill"><Rich text={t} /></span>) : <span className="muted small">открыт сразу</span>}</div></div>; });
}

function Ref({ it, open }) {
  return <button type="button" className="wk-ref" onClick={() => open?.(it.id)} title={it.name}>
    <ItemIcon id={it.id} size={22} /><span style={{ color: RARITY_COLOR[it.rarity] }}>{it.name}</span>{it.count > 1 && <b className="wk-x">×{num(it.count)}</b>}</button>;
}

/** Тиры: прошлый → этот → следующий. У питомцев имена одинаковые — тогда это редкости */
function Tiers({ p, open }) {
  const all = [...p.upgradesFrom, ...p.upgradesTo];
  const rar = all.length > 0 && all.every(x => x.name === p.name);
  const lab = it => (rar ? { ...it, name: RARITY_EN[it.rarity] || it.name } : it);
  return <div className="wc-tier">
    {p.upgradesFrom.map(x => <Ref key={x.id} it={lab(x)} open={open} />)}{p.upgradesFrom.length > 0 && <span className="wc-arr">→</span>}
    <span className="wk-ref wc-this" style={{ color: RARITY_COLOR[p.rarity] }}>{rar ? RARITY_EN[p.rarity] : p.name}</span>
    {p.upgradesTo.length > 0 && <span className="wc-arr">→</span>}{p.upgradesTo.map(x => <Ref key={x.id} it={lab(x)} open={open} />)}
  </div>;
}

// Книги и Recombobulator — по виду предмета (статы за книгу — из вики Hypixel SkyBlock)
const BOOKS = {
  weapon: [['HOT_POTATO_BOOK', 'Hot Potato Book', 10, '+2 Damage и +2 Strength за книгу'], ['FUMING_POTATO_BOOK', 'Fuming Potato Book', 5, 'ещё +2 Damage и +2 Strength за книгу, после 10 Hot Potato'], ['RECOMBOBULATOR_3000', 'Recombobulator 3000', 1, 'редкость на ступень выше']],
  armor: [['HOT_POTATO_BOOK', 'Hot Potato Book', 10, '+4 Health и +2 Defense за книгу'], ['FUMING_POTATO_BOOK', 'Fuming Potato Book', 5, 'ещё +4 Health и +2 Defense за книгу, после 10 Hot Potato'], ['RECOMBOBULATOR_3000', 'Recombobulator 3000', 1, 'редкость на ступень выше']],
  rest: [['RECOMBOBULATOR_3000', 'Recombobulator 3000', 1, 'редкость на ступень выше']],
};
const RECOMB_KINDS = new Set(['weapon', 'armor', 'accessory', 'tool', 'equipment']);

function Books({ kind, open }) {
  const list = BOOKS[kind] || BOOKS.rest;
  const q = useQuotes(list.map(b => b[0]));
  return list.map(([id, name, n, text]) => <UpLine key={id} name={name} x={n > 1 ? `×${n}` : ''} text={text} cost={q ? (q[id]?.buy || 0) * n : 0} onClick={() => open?.(id)} />);
}

/** Вкладки; если вкладка одна — без переключателя */
export function Tabs({ tabs, start = 0 }) {
  const [i, setI] = useState(start);
  const cur = Math.min(i, tabs.length - 1);
  if (!tabs.length) return null;
  return <>
    {tabs.length > 1 && <div className="tabs wc-tabs">{tabs.map(([t], k) => <button type="button" key={t} className={k === cur ? 'active' : ''} onClick={() => setI(k)}>{t}</button>)}</div>}
    <div className="wc-pane">{tabs[cur][1]}</div>
  </>;
}


// ---------- Улучшения с точным приростом (/v1/wiki/items/:id/upgrades, расчёт в core/wiki/upgrades.js) ----------

const upCache = new Map();
/** Улучшения вещи: шаги с приростом и ценой, все чары, reforges, у брони — весь сет. null — ответа ещё нет, false — расчёта для вещи нет */
export function useUpgrades(id) {
  const [st, setSt] = useState(() => upCache.get(id) || null);
  useEffect(() => {
    let alive = true;
    if (upCache.has(id)) { setSt(upCache.get(id)); return undefined; }
    setSt(null);
    fetch(`/v1/wiki/items/${encodeURIComponent(id)}/upgrades${EN ? '?lang=en' : ''}`, { signal: AbortSignal.timeout(20000) })
      .then(r => (r.ok ? r.json() : null)).then(d => { if (d) { upCache.set(id, d); if (upCache.size > 40) upCache.delete(upCache.keys().next().value); } if (alive) setSt(d || false); }, () => { if (alive) setSt(false); });
    return () => { alive = false; };
  }, [id]);
  return st;
}

const MARK = { have: ['стоит', 'var(--green)'], good: ['выгодно', 'var(--green)'], bad: ['дорого за мало', 'var(--red)'], small: ['мелкая прибавка', 'var(--muted)'], core: ['основа', 'var(--gold)'], situational: ['по ситуации', 'var(--link)'] };
const Mark = ({ m }) => (MARK[m] ? <span className="badge wc-mk" style={{ '--badge': MARK[m][1] }}>{MARK[m][0]}</span> : null);
const pctS = v => `+${String(Math.round(v * 10) / 10).replace('.', ',')}%`;
/** «+12% урона · +24% EHP» */
function gainText(g, metric) {
  if (!g) return '';
  if (metric?.key === 'melee+ehp') return [g.pct > 0 ? `${pctS(g.pct)} урона` : '', g.pct2 > 0 ? `${pctS(g.pct2)} EHP` : ''].filter(Boolean).join(' · ');
  if (metric?.key === 'melee') return `${pctS(g.pct)} урона`;
  return `${pctS(g.pct)} ${metric?.label || ''}`.trim();
}

/** Пояснение без повторов: «по ситуации» уже на пометке, «+50% к урону оружия» — в приросте */
const clean = s => { const t = String(s.text || '').replace(/^по ситуации: /, '');
  return s.gain ? t.replace(/^\+[\d.,]+% к урону оружия$/, '').replace(/^\+[\d.,]+%,\s*/, '').replace(/^\+[\d.,]+% (?=на )/, '') : t; };

function StepRow({ s, metric, open }) {
  const g = gainText(s.gain, metric);
  const per = s.perPct ? `${priceCoins(s.perPct)} за +1%` : '';
  const text = [clean(s), per].filter(Boolean).join(' · ');
  const x = [s.x, s.n > 1 ? `×${s.n}` : ''].filter(Boolean).join(' ');
  return <UpLine name={s.name || s.title} x={x} lead={g} text={text} cost={s.cost} badge={MARK[s.mark] && <Mark m={s.mark} />} onClick={s.itemId ? () => open?.(s.itemId) : undefined} />;
}

/** Сводка: выгодно / дорого за мало / всё до максимума */
function Summary({ steps, pieces }) {
  const box = (cls, head, list, sub) => {
    const sum = list.reduce((a, s) => a + (s.cost || 0), 0);
    return <div className={`wc-sum ${cls}`}><div className="wc-sum-h"><b>{head} · {list.length}</b><span className="wc-pr">{sum ? `≈ ${priceCoins(sum)}` : ''}</span></div>
      {sub && <div className="muted small"><Rich text={sub} /></div>}</div>;
  };
  const good = steps.filter(s => s.mark === 'good'), bad = steps.filter(s => s.mark === 'bad'), all = steps.filter(s => !s.locked && s.cost > 0);
  const names = l => l.map(s => [s.name || s.title, s.x].filter(Boolean).join(' ')).join(', ');
  return <>
    {good.length > 0 && box('good', 'Выгодно', good, names(good))}
    {bad.length > 0 && box('bad', 'Дорого за мало', bad, names(bad))}
    {all.length > 0 && box('', 'Всё до максимума', all, pieces > 1 ? `на ${pieces} куска` : '')}
  </>;
}

function Best({ steps, metric, open, pieces }) {
  const top = steps.filter(s => !s.locked && (s.gain || s.mark === 'core')).slice(0, 8);
  const rest = steps.filter(s => !top.includes(s));
  return <>
    <Summary steps={steps} pieces={pieces} />
    {top.map(s => <StepRow key={s.key} s={s} metric={metric} open={open} />)}
    {rest.length > 0 && <details className="wc-more"><summary>Остальные {rest.length} по порядку</summary>{rest.map(s => <StepRow key={s.key} s={s} metric={metric} open={open} />)}</details>}
    <div className="muted small wc-note"><Rich text="Порядок — по прибавке за монеты. «Дорого за мало» — цена за ту же прибавку в 2,5 раза выше средней по этой вещи." /></div>
  </>;
}

function Ench({ list, metric }) {
  const main = list.filter(e => !e.done && (e.common || e.gain)), done = list.filter(e => e.done), rest = list.filter(e => !main.includes(e) && !e.done);
  const row = e => <UpLine key={e.id} name={e.name} x={e.max} cost={e.done ? undefined : e.cost} badge={e.done ? <Mark m="have" /> : MARK[e.mark] && <Mark m={e.mark} />}
    lead={e.done ? '' : gainText(e.gain, metric)} text={e.done ? '' : [e.have ? `сейчас ${e.have}` : '', e.ultimate ? 'Ultimate: только одна на вещь' : '', clean(e), e.conflicts?.length ? `не вместе с ${e.conflicts.join(', ')}` : ''].filter(Boolean).join(' · ')} />;
  return <>
    <div className="muted small wc-note"><Rich text="Максимальный уровень книгой. Цена — книга или книги ниже уровнем, объединённые на наковальне." /></div>
    {main.map(row)}
    {done.length > 0 && <details className="wc-more"><summary>Уже на максимуме · {done.length}</summary>{done.map(row)}</details>}
    {rest.length > 0 && <details className="wc-more"><summary>Остальные чары · {rest.length}</summary>{rest.map(row)}</details>}
  </>;
}

function Reforges({ list, metric, open }) {
  return list.map(r => <UpLine key={r.stone} name={`Reforge ${r.name}`} cost={r.current ? undefined : r.cost} badge={r.current ? <Mark m="have" /> : r.best ? <Mark m="good" /> : MARK[r.mark] && r.mark !== 'good' ? <Mark m={r.mark} /> : null} onClick={() => open?.(r.stone)}
    lead={gainText(r.gain, metric)} text={[r.stoneName, r.ability].filter(Boolean).join(' · ')} />);
}

const GROUP_TAB = [['stars', 'Звёзды'], ['gems', 'Gemstone'], ['books', 'Книги'], ['scrolls', 'Свитки'], ['parts', 'Детали'], ['pet', 'Питомец'], ['fuel', 'Топливо'], ['upgrade', 'Улучшения миньона']];

/** Вкладки улучшений по ответу сервера; у брони — переключатель «Этот кусок / Весь сет» */
export function useUpgradeTabs(p, open, mine = null) {
  // своя вещь: шаги от того, что уже вложено в экземпляр игрока (ответ /api/item/:id/upgrades → copies[].wiki)
  const common = useUpgrades(p.id);
  const u = mine || common;
  const [scope, setScope] = useState('piece');
  if (!u) return { tabs: [], head: null, none: u === false };
  const set = u.set && scope === 'set';
  const steps = set ? u.set.steps : u.steps;
  const pieces = set ? u.set.ids.length : 1;
  const tabs = [];
  const gearLike = !['pet', 'minion'].includes(u.kind);
  if (gearLike && steps.some(s => s.gain)) tabs.push(['Выгодное', <Best steps={steps} metric={u.metric} open={open} pieces={pieces} />]);
  for (const [g, t] of GROUP_TAB) {
    const l = steps.filter(s => s.group === g);
    if (!l.length) continue;
    const extra = g === 'stars' && p.stars && !set ? <Stars st={p.stars} /> : g === 'gems' && p.gems?.length && !set ? <Gems gems={p.gems} /> : null;
    tabs.push([t, <>{extra}{l.map(s => <StepRow key={s.key} s={s} metric={u.metric} open={open} />)}</>]);
    if (g === 'stars' && gearLike && u.ench?.length && !set) tabs.push(['Чары', <Ench list={u.ench} metric={u.metric} />]);
  }
  if (!tabs.some(t => t[0] === 'Чары') && u.ench?.length && !set) tabs.splice(Math.min(2, tabs.length), 0, ['Чары', <Ench list={u.ench} metric={u.metric} />]);
  if (u.reforges?.length && !set) tabs.splice(Math.min(3, tabs.length), 0, ['Reforge', <Reforges list={u.reforges} metric={u.metric} open={open} />]);
  const head = <>
    {u.set && <div className="mon-seg wc-scope">{[['piece', 'Этот кусок'], ['set', `Весь сет · ${u.set.ids.length}`]].map(([k, t]) => <button type="button" key={k} className={scope === k ? 'on' : ''} onClick={() => setScope(k)}>{t}</button>)}</div>}
  </>;
  const foot = u.basis ? <div className="muted small wc-note"><Rich text={u.basis} /></div> : null;
  return { tabs, head, foot, key: `${p.id}:${scope}` };
}

/** «Улучшить и применить»: только вкладки, которые подходят к вещи */
export function UpgradeCard({ p, open, mine = null }) {
  const st = p.stars;
  p = { ...p, usedIn: p.usedIn || [], upgradesTo: p.upgradesTo || [], upgradesFrom: p.upgradesFrom || [], gems: p.gems || [] };
  const usedIn = p.usedIn.filter(x => !p.upgradesTo.some(u => u.id === x.id));
  const up = useUpgradeTabs(p, open, mine);
  const tabs = [...up.tabs];
  if (st && !tabs.some(t => t[0] === 'Звёзды')) tabs.push(['Звёзды', <Stars st={st} />]);
  if (p.gems.length && !tabs.some(t => t[0] === 'Gemstone')) tabs.push(['Gemstone', <Gems gems={p.gems} />]);
  // общий список книг — только когда расчёта нет: он уже знает, что Codex не рекомбобулируется, а в свою вещь всё вложено
  if (up.none && RECOMB_KINDS.has(p.kind)) tabs.push(['Книги', <Books kind={p.kind} open={open} />]);
  if (p.upgradesFrom.length || p.upgradesTo.length) {
    const rar = [...p.upgradesFrom, ...p.upgradesTo].every(x => x.name === p.name);
    tabs.push([rar ? 'Редкости' : 'Тиры', <Tiers p={p} open={open} />]);
  }
  const groups = usedGroups(usedIn);
  groups.forEach(([via, list], gi) => tabs.push([USED[via][0], <><div className="wk-in">{list.map(x => <Ref key={x.id} it={x} open={open} />)}</div>
    {gi === groups.length - 1 && p.usedInTotal > p.usedIn.length && <div className="muted small wc-note"><Rich text={`Всего вещей: ${p.usedInTotal}, показаны первые ${p.usedIn.length}.`} /></div>}</>]));
  if (!tabs.length) return null;
  const only = tabs.length === 1 && groups.length === 1 ? USED[groups[0][0]][0] : null;
  return <div className="wk-card wc-up">
    <h4 className="sub-h">{only || 'Улучшить и применить'}</h4>
    {up.head}
    <Tabs tabs={tabs} key={up.key || p.id} />
    {up.foot}
  </div>;
}

// Во что идёт вещь — по виду рецепта (core wiki/item.js отдаёт via у каждой вещи в usedIn): мутация — не крафт
const USED = {
  craft: ['Идёт в крафт', 'идёт в крафт'], mutation: ['Идёт в мутации', 'идёт в мутации'], forge: ['Идёт в Forge', 'идёт в Forge'],
  anvil: ['Идёт в Anvil', 'идёт в Anvil'], prestige: ['Идёт в Prestige', 'идёт в Prestige'], fusion: ['Идёт в Fusion', 'идёт в Fusion'],
};
const usedGroups = list => {
  const m = new Map();
  for (const x of list) { const v = USED[x.via] ? x.via : 'craft'; (m.get(v) || m.set(v, []).get(v)).push(x); }
  return [...m];
};

const GEAR = new Set(['weapon', 'armor', 'equipment', 'accessory', 'pet', 'tool', 'minion', 'enchant_book', 'cosmetic', 'potion', 'rune', 'pet_item', 'reforge_stone', 'shard']);

/** «Для чего» у деталей и материалов: во что идёт (понятным языком, первыми — самые известные вещи) */
export function Purpose({ p, open }) {
  if (GEAR.has(p.kind) || !p.usedIn?.length) return null;
  const groups = usedGroups(p.usedIn.slice(0, 4));
  const link = x => <a key={x.id} className="link" onClick={() => open?.(x.id)} style={{ color: RARITY_COLOR[x.rarity] }}>{x.name}</a>;
  return <div className="wc-for"><span className="muted">Для чего: </span>{groups.map(([via, list], gi) => <span key={via}>{gi ? ', ' : ''}{USED[via][1]} {list.map((x, i) => <span key={x.id}>{i ? ', ' : ''}{link(x)}</span>)}</span>)}
    {p.usedInTotal > 4 ? ` и ещё ${p.usedInTotal - 4}` : ''}.</div>;
}
