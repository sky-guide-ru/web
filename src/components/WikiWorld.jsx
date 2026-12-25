// Вики целиком (этап 2): главная, разделы предметов с фильтром как в «Аксессуарах», мобы, NPC, острова.
// Данные — /v1/wiki/* (core/wiki lists.js, world.js), здесь только вид. Предмет открывается карточкой (openItem).
import { ZoneMap, NPC_WORDS } from './ZoneMap.jsx';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ItemIcon } from './ItemIcon.jsx';
import { Empty } from './ui.jsx';
import { Rich } from '../guides/Rich.jsx';
import { coins, num, plural, RARITY_COLOR, RARITY_RU, getRecent } from '../api.js';
import { EN } from '../i18n.js';
import { pct } from './WikiItem.jsx';
import { useWikiMe, useAatrox, mfNow, dropBonus, MfButton, hereStage } from './WikiMe.jsx';
import './WikiWorld.css';

const cache = new Map();
/** GET /v1/wiki… с кэшем на сессию: { data, error }; path null — ничего не грузим */
export function useWiki(path) {
  const [st, setSt] = useState(() => ({ path, data: cache.get(path) || null, error: null }));
  useEffect(() => {
    if (path == null) return undefined; // null — запрос не нужен (например, гость)
    if (cache.has(path)) { setSt({ path, data: cache.get(path), error: null }); return undefined; }
    let alive = true;
    setSt({ path, data: null, error: null });
    fetch(`/v1/wiki${path}${EN ? (path.includes('?') ? '&' : '?') + 'lang=en' : ''}`, { signal: AbortSignal.timeout(20000) })
      .then(async r => { const j = await r.json().catch(() => null); if (!r.ok || !j) throw new Error(j?.code || String(r.status)); return j; })
      .then(d => { cache.set(path, d); if (cache.size > 60) cache.delete(cache.keys().next().value); if (alive) setSt({ path, data: d, error: null }); },
        e => alive && setSt({ path, data: null, error: e.message || 'ERROR' }));
    return () => { alive = false; };
  }, [path]);
  return st.path === path ? st : { path, data: null, error: null };
}

export const SECTION_L = { weapon: 'Оружие', armor: 'Броня', accessory: 'Аксессуары', pet: 'Питомцы', tool: 'Инструменты', equipment: 'Снаряжение', enchant_book: 'Книги чар', minion: 'Миньоны', potion: 'Зелья', material: 'Материалы', other: 'Остальное' };
const PATH_KINDS = ['weapon', 'armor', 'accessory', 'pet', 'tool'];
const STAGE_L = { novice: 'Начало', early: 'Ранняя', mid: 'Середина', late: 'Поздняя', endgame: 'Endgame' };
const BRANCH_L = { all: 'Все ветки', combat: 'Combat', dungeons: 'Dungeons', slayer: 'Slayers', mining: 'Mining', farming: 'Farming', fishing: 'Fishing', foraging: 'Foraging', hunting: 'Hunting', rift: 'Rift', misc: 'Разное' };
const SRC_L = { craft: 'крафт', drop: 'дроп', npc_shop: 'NPC', forge: 'Forge', kat: 'Kat', trade: 'обмен', dungeon_chest: 'сундук данжа', kuudra_chest: 'сундук Kuudra', fishing: 'рыбалка', found: 'добыча', event: 'событие', anvil: 'Anvil', lore: 'где найти', prestige: 'Prestige', obtainment: 'особый способ' };
const STAT_L = { damage: 'Damage', strength: 'Strength', health: 'Health', defense: 'Defense' };
const MOB_T = { mob: 'моб', boss: 'босс', miniboss: 'мини-босс', slayer: 'Slayer', dungeon: 'данж' };
const cap = s => String(s || '').toLowerCase().replace(/(^|_)(\w)/g, (m, a, b) => (a ? ' ' : '') + b.toUpperCase());
const rc = r => RARITY_COLOR[r] || RARITY_COLOR.COMMON;
const go = h => { location.hash = h; };

function Crumbs({ list }) {
  return <nav className="ww-crumbs">{list.map(([l, h], i) => (h && i < list.length - 1 ? <span key={i}><a href={h}>{l}</a><b>›</b></span> : <span key={i} className="cur">{l}</span>))}</nav>;
}
function Loading({ st, what }) {
  if (st.error === 'NOT_READY') return <Empty>Справочник ещё собирается, загляни через пару минут.</Empty>;
  if (st.error === 'NOT_FOUND' || st.error === '404') return <Empty>{what} не найден.</Empty>;
  if (st.error) return <Empty>Не удалось загрузить: нет связи с сервером.</Empty>;
  return <div className="loader"><div className="spinner" /></div>;
}
const ItemChip = ({ it, open, size = 28 }) => (
  <button type="button" className="ww-ichip" onClick={() => open(it.id)} title={it.name}>
    <ItemIcon id={it.id} size={size} /><span style={{ color: rc(it.rarity) }}>{it.name}</span>{it.count > 1 && <b>×{num(it.count)}</b>}
  </button>
);

/* ---------- главная ---------- */
// в пути питомец считается один раз на все редкости, броня — комплектом (core wikiHome)
const UNIT_L = { armor: 'компл.', pet: 'пит.' };
export function WikiHome({ open, state }) {
  const st = useWiki('');
  const me = useWikiMe(state);
  const [kind, setKind] = useState('weapon');
  const [branch, setBranch] = useState('all');
  const recent = getRecent();
  if (!st.data) return <Loading st={st} what="Раздел" />;
  const h = st.data;
  const branches = Object.keys(h.path[kind] || {}).sort((a, b) => Object.keys(BRANCH_L).indexOf(a) - Object.keys(BRANCH_L).indexOf(b));
  const br = branches.includes(branch) ? branch : branches[0];
  const p = h.path[kind]?.[br];
  const here = hereStage(me, br, h.stages);
  return <div className="ww-home">
    <div className="ww-block" data-news="wiki-path">
      <div className="ww-rowh"><h4 className="sub-h">Путь по этапам</h4>
        <div className="ww-scroll ww-chiprow">{PATH_KINDS.map(k => <button key={k} className={`chip ${kind === k ? 'active' : ''}`} onClick={() => setKind(k)}>{SECTION_L[k]}</button>)}</div></div>
      <div className="ww-scroll ww-chiprow">{branches.map(b => <button key={b} className={`chip ${br === b ? 'active' : ''}`} onClick={() => setBranch(b)}>{BRANCH_L[b] || cap(b)}</button>)}</div>
      {/* на телефоне вместо двух рядов кнопок, которые листаются вбок, — два списка в одну строку */}
      <div className="ww-pick">
        <label><span className="muted tiny">Вид</span><select value={kind} onChange={e => setKind(e.target.value)}>{PATH_KINDS.map(k => <option key={k} value={k}>{SECTION_L[k]}</option>)}</select></label>
        <label><span className="muted tiny">Ветка</span><select value={br} onChange={e => setBranch(e.target.value)}>{branches.map(b => <option key={b} value={b}>{BRANCH_L[b] || cap(b)}</option>)}</select></label>
      </div>
      {p && <PathStages p={p} h={h} kind={kind} br={br} me={me} here={here} open={open} />}
    </div>
    <div className="ww-block" data-news="wiki-sections">
      <h4 className="sub-h">Предметы</h4>
      <div className="ww-tiles">{h.sections.map(s => <a key={s.id} className="ww-tile" href={`#/wiki/list/${s.id}`}><b>{SECTION_L[s.id]}</b><span>{num(s.count)}</span></a>)}</div>
      <h4 className="sub-h">Мир</h4>
      <div className="ww-tiles">{[['mobs', 'Мобы', h.world.mobs], ['npcs', 'NPC', h.world.npcs], ['islands', 'Острова', h.world.islands]].map(([k, l, n]) => <a key={k} className="ww-tile" href={`#/wiki/${k}`}><b>{l}</b><span>{num(n)}</span></a>)}</div>
    </div>
    {recent.length > 0 && <div className="ww-block"><h4 className="sub-h">Недавно открытые</h4>
      <div className="ww-chips">{recent.map(r => <ItemChip key={r.id} it={{ id: r.id, name: r.name || r.id, rarity: r.rarity }} open={open} />)}</div></div>}
  </div>;
}

/** Этапы пути: у вошедшего — рамка «ты здесь», ✓ на своих вещах и «есть N» */
function PathStages({ p, h, kind, br, me, here, open }) {
  const units = useWiki(me ? `/path-units/${kind}` : null).data?.[br] || null;
  const own = new Set(me?.owned || []);
  const unitOwned = ids => ids.some(id => own.has(id));
  const itemOwned = id => (units ? Object.values(units).some(list => list.some(ids => ids.includes(id) && unitOwned(ids))) : own.has(id));
  return <div className="ww-stages">{h.stages.map(s => {
    const got = units?.[s] ? units[s].filter(unitOwned).length : null;
    const isHere = here?.stage === s;
    return <div key={s} className={`ww-st${isHere ? ' here' : ''}`}>
      {isHere && <span className="wm-here" title={here.label}>ты здесь</span>}
      <div className="ww-stn">{STAGE_L[s]}</div><div className="muted tiny">{p[s].count ? `${p[s].count} ${UNIT_L[kind] || 'вещ.'}` : 'нет'}</div>
      {got > 0 && <div className="tiny wm-got">есть {got}</div>}
      {isHere && <div className="tiny muted">{here.label}</div>}
      <div className="ww-slots">{p[s].items.map(it => <button key={it.id} type="button" className={`ww-slot${me && itemOwned(it.id) ? ' own' : ''}`} style={{ '--r': rc(it.rarity) }} title={it.name} onClick={() => open(it.id)}><ItemIcon id={it.id} size={30} /></button>)}</div>
      {p[s].count > 0 && <a className="link" href={`#/wiki/list/${kind}?stage=${s}${br === 'all' ? '' : `&branch=${br}`}`}>{UNIT_L[kind] ? 'Весь список' : `Все ${p[s].count}`} →</a>}
    </div>;
  })}</div>;
}

/* ---------- фильтр как в «Аксессуарах» ---------- */
function useNarrow() {
  const [narrow, setNarrow] = useState(() => typeof matchMedia === 'function' && matchMedia('(max-width: 900px)').matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined;
    const mq = matchMedia('(max-width: 900px)'), on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}
const urlParams = () => new URLSearchParams((location.hash.split('?')[1] || ''));

/**
 * Список с фильтрами: facets — [{ key, label, kind: 'check'|'rar'|'seg', options: [[v, l]], test(row, v) }],
 * columns — [{ id, l, cls, sort(row), cell(row) }], meta(row) — строка под названием на телефоне.
 */
function FilterList({ rows, facets, columns, meta, nameOf, onRow, rowKey, initial = {}, searchOf, empty = 'Ничего не подошло.' }) {
  const narrow = useNarrow();
  const [sheet, setSheet] = useState(false);
  const [q, setQ] = useState('');
  const [F, setF] = useState(() => Object.fromEntries(facets.map(f => [f.key, f.kind === 'seg' ? (initial[f.key] || 'all') : (initial[f.key] ? [initial[f.key]] : [])])));
  const [sort, setSort] = useState({ k: columns.find(c => c.sort)?.id, asc: true });
  const [shown, setShown] = useState(50);
  useEffect(() => setShown(50), [F, q, sort]);
  const ql = q.trim().toLowerCase();
  const passOne = (r, f) => (f.kind === 'seg' ? F[f.key] === 'all' || f.test(r, F[f.key]) : !F[f.key].length || F[f.key].some(v => f.test(r, v)));
  const pass = (r, skip) => (!ql || (searchOf || nameOf)(r).toLowerCase().includes(ql)) && facets.every(f => f.key === skip || passOne(r, f));
  const count = (f, v) => rows.filter(r => pass(r, f.key) && f.test(r, v)).length;
  const list = useMemo(() => {
    const out = rows.filter(r => pass(r));
    const col = columns.find(c => c.id === sort.k);
    if (col?.sort) out.sort((x, y) => { const a = col.sort(x), b = col.sort(y); const d = typeof a === 'string' ? a.localeCompare(b) : (a ?? -Infinity) - (b ?? -Infinity); return sort.asc ? d : -d; });
    return out;
  }, [rows, F, ql, sort]);
  const toggle = (k, v) => setF(x => ({ ...x, [k]: x[k].includes(v) ? x[k].filter(y => y !== v) : [...x[k], v] }));
  const reset = () => { setF(Object.fromEntries(facets.map(f => [f.key, f.kind === 'seg' ? 'all' : []]))); setQ(''); };
  const active = facets.flatMap(f => (f.kind === 'seg' ? (F[f.key] !== 'all' ? [[f.key, F[f.key], f.options.find(o => o[0] === F[f.key])?.[1]]] : []) : F[f.key].map(v => [f.key, v, f.options.find(o => o[0] === v)?.[1] || v])));
  const unset = (k, v) => setF(x => ({ ...x, [k]: Array.isArray(x[k]) ? x[k].filter(y => y !== v) : 'all' }));
  const sortBy = id => setSort(s => ({ k: id, asc: s.k === id ? !s.asc : true }));
  const side = (
    <aside className={`acc-side ${sheet ? 'open' : ''}`}>
      <div className="acc-sheet-head"><b>Фильтры</b><button className="acc-x" onClick={() => setSheet(false)} aria-label="Закрыть">×</button></div>
      <input className="search" placeholder="Название…" value={q} onChange={e => setQ(e.target.value)} />
      {narrow && <div className="acc-g"><div className="acc-gt">Сортировка</div><div className="acc-seg">
        {columns.filter(c => c.sort).slice(0, 4).map(c => <button key={c.id} className={sort.k === c.id ? 'active' : ''} onClick={() => sortBy(c.id)}>{c.l}{sort.k === c.id ? (sort.asc ? ' ▲' : ' ▼') : ''}</button>)}
      </div></div>}
      {facets.map(f => {
        const opts = f.options.map(([v, l]) => [v, l, count(f, v)]).filter(o => o[2] || f.kind === 'rar' || (Array.isArray(F[f.key]) ? F[f.key].includes(o[0]) : F[f.key] === o[0]));
        if (!opts.length) return null;
        return <div key={f.key} className="acc-g"><div className="acc-gt">{f.label}</div>
          {f.kind === 'seg' ? <div className="acc-seg">{[['all', 'Все', rows.filter(r => pass(r, f.key)).length], ...opts].map(([v, l, n]) => <button key={v} className={F[f.key] === v ? 'active' : ''} onClick={() => setF(x => ({ ...x, [f.key]: v }))}>{l} {n}</button>)}</div>
            : f.kind === 'rar' ? <div className="acc-rar">{opts.map(([v, l, n]) => <button key={v} className={`${F[f.key].includes(v) ? 'active' : ''}${n ? '' : ' off'}`} style={{ '--c': rc(v) }} onClick={() => toggle(f.key, v)}>{l} <small>{n}</small></button>)}</div>
              : <div className="acc-list">{opts.map(([v, l, n]) => <label key={v} className={n || F[f.key].includes(v) ? '' : 'off'}><input type="checkbox" checked={F[f.key].includes(v)} onChange={() => toggle(f.key, v)} />{l}<span className="n">{n}</span></label>)}</div>}
        </div>;
      })}
      <button className="btn ghost small" onClick={reset}>Сбросить фильтры</button>
      <button className="btn acc-apply" onClick={() => setSheet(false)}>Показать {list.length}</button>
    </aside>
  );
  return <div className="acc-lay ww-lay">
    {narrow ? createPortal(<>{side}{sheet && <div className="acc-back" onClick={() => setSheet(false)} />}</>, document.body) : side}
    <div className="acc-main">
      <div className="acc-mbar">
        <button className="btn ghost small acc-open" onClick={() => setSheet(true)}>{active.length ? `Фильтры · ${active.length}` : 'Фильтры'}</button>
        <div className="acc-active">{active.map(([k, v, l]) => <button key={k + v} onClick={() => unset(k, v)}>{l} ×</button>)}{active.length > 0 && <button className="clr" onClick={reset}>Сбросить</button>}</div>
        <span className="muted small ww-cnt">{num(list.length)} из {num(rows.length)}</span>
      </div>
      {!list.length ? <Empty>{empty}</Empty> : <div className="ww-tbl">
        <div className="ww-tr hd" style={{ '--cols': columns.map(c => c.w || '1fr').join(' ') }}>{columns.map(c => <span key={c.id} className={`${c.cls || ''} ${c.sort ? 'srt' : ''} ${sort.k === c.id ? 'on' : ''}`} onClick={c.sort ? () => sortBy(c.id) : undefined}>{c.l}{sort.k === c.id ? (sort.asc ? ' ▲' : ' ▼') : ''}</span>)}</div>
        {list.slice(0, shown).map(r => <div key={rowKey(r)} role="button" tabIndex={0} className="ww-tr" style={{ '--cols': columns.map(c => c.w || '1fr').join(' ') }} onClick={() => onRow(r)} onKeyDown={e => e.key === 'Enter' && onRow(r)}>
          {columns.map(c => <span key={c.id} className={c.cls || ''}>{c.cell(r)}</span>)}
          {meta && <span className="ww-meta">{meta(r)}</span>}
        </div>)}
        {list.length > shown && <button className="btn ghost small ww-more" onClick={() => setShown(s => s + 100)}>Показать ещё ({num(list.length - shown)})</button>}
      </div>}
    </div>
  </div>;
}

const RAR_ORDER = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'DIVINE', 'SPECIAL', 'VERY_SPECIAL'];
const uniq = (rows, f) => [...new Set(rows.flatMap(f))].filter(Boolean);

/* ---------- раздел предметов ---------- */
export function WikiSection({ id, open }) {
  const st = useWiki(`/sections/${encodeURIComponent(id)}`);
  const init = useMemo(() => { const p = urlParams(); return { stage: p.get('stage'), branch: p.get('branch') }; }, [id]);
  if (!st.data) return <><Crumbs list={[['Вики', '#/wiki'], [SECTION_L[id] || id]]} /><Loading st={st} what="Раздел" /></>;
  const rows = st.data.rows || [], stats = st.data.stats || [];
  const so = Object.keys(STAGE_L);
  const facets = [
    { key: 'type', label: 'Тип', kind: 'check', options: uniq(rows, r => [r[3]]).sort().map(t => [t, cap(t)]), test: (r, v) => r[3] === v },
    { key: 'stage', label: 'Этап', kind: 'check', options: so.map(s => [s, STAGE_L[s]]), test: (r, v) => r[4] === v },
    { key: 'rarity', label: 'Редкость', kind: 'rar', options: RAR_ORDER.map(r => [r, RARITY_RU[r]]), test: (r, v) => r[2] === v },
    { key: 'branch', label: 'Ветка', kind: 'check', options: uniq(rows, r => r[5]).sort((a, b) => Object.keys(BRANCH_L).indexOf(a) - Object.keys(BRANCH_L).indexOf(b)).map(b => [b, BRANCH_L[b] || cap(b)]), test: (r, v) => r[5].includes(v) },
    { key: 'src', label: 'Как получить', kind: 'check', options: uniq(rows, r => r[6]).map(s => [s, SRC_L[s] || cap(s)]), test: (r, v) => r[6].includes(v) },
  ];
  const columns = [
    { id: 'icon', l: '', w: '36px', cell: r => <ItemIcon id={r[0]} size={30} /> },
    { id: 'name', l: 'Название', w: 'minmax(0,2.4fr)', cls: 'nm', sort: r => r[1], cell: r => <span style={{ color: rc(r[2]) }}>{r[1]}</span> },
    { id: 'type', l: 'Тип', cls: 'opt', sort: r => r[3] || '', cell: r => cap(r[3]) },
    { id: 'stage', l: 'Этап', cls: 'opt', sort: r => (so.indexOf(r[4]) + 1) || 9, cell: r => STAGE_L[r[4]] || '—' },
    ...stats.map((k, i) => ({ id: k, l: STAT_L[k] || cap(k), w: '76px', cls: 'num opt', sort: r => -(r[7 + i] || 0), cell: r => (r[7 + i] ? num(r[7 + i]) : '—') })),
    { id: 'src', l: 'Как получить', w: '1.4fr', cls: 'opt', cell: r => <span className="ww-tags">{r[6].map(s => <span key={s} className="badge">{SRC_L[s] || cap(s)}</span>)}</span> },
  ];
  return <>
    <Crumbs list={[['Вики', '#/wiki'], [SECTION_L[id] || id]]} />
    <div className="ww-head"><h2>{SECTION_L[id] || id}</h2><span className="muted small">{num(rows.length)} вещ.</span></div>
    <FilterList key={id} rows={rows} facets={facets} columns={columns} rowKey={r => r[0]} nameOf={r => r[1]} onRow={r => open(r[0])} initial={init}
      meta={r => [cap(r[3]), STAGE_L[r[4]], ...stats.map((k, i) => (r[7 + i] ? `${STAT_L[k] || cap(k)} ${num(r[7 + i])}` : null)), r[6].map(s => SRC_L[s] || s).join(', ')].filter(Boolean).join(' · ')} />
  </>;
}

/* ---------- списки мира ---------- */
export function WikiMobs() {
  const st = useWiki('/mobs');
  if (!st.data) return <><Crumbs list={[['Вики', '#/wiki'], ['Мобы']]} /><Loading st={st} what="Список" /></>;
  const rows = st.data;
  const islands = uniq(rows, r => [r[4]]).sort();
  const facets = [
    { key: 'type', label: 'Вид', kind: 'check', options: Object.entries(MOB_T), test: (r, v) => r[6] === v },
    { key: 'island', label: 'Остров', kind: 'check', options: islands.map(i => [i, i]), test: (r, v) => r[4] === v },
  ];
  const columns = [
    { id: 'name', l: 'Моб', w: 'minmax(0,2.4fr)', cls: 'nm', sort: r => r[1], cell: r => r[1] },
    { id: 'level', l: 'Уровень', w: '90px', cls: 'num', sort: r => -(r[2] || 0), cell: r => (r[2] ? `Lv ${r[2]}` : '—') },
    { id: 'island', l: 'Остров', cls: 'opt', sort: r => r[4] || '', cell: r => r[4] || '—' },
    { id: 'type', l: 'Вид', w: '100px', cls: 'opt', cell: r => MOB_T[r[6]] || r[6] },
    { id: 'drops', l: 'Дроп', w: '80px', cls: 'num opt', sort: r => -r[5], cell: r => (r[5] ? `${r[5]} вещ.` : '—') },
  ];
  return <>
    <Crumbs list={[['Вики', '#/wiki'], ['Мобы']]} />
    <div className="ww-head"><h2>Мобы</h2><span className="muted small">{num(rows.length)}</span></div>
    <FilterList rows={rows} facets={facets} columns={columns} rowKey={r => r[0]} nameOf={r => r[1]} onRow={r => go(`#/wiki/mob/${r[0]}`)} initial={{ level: null }}
      meta={r => [r[4], MOB_T[r[6]], r[5] ? `дроп ${r[5]}` : null].filter(Boolean).join(' · ')} />
  </>;
}

export function WikiNpcs() {
  const st = useWiki('/npcs');
  if (!st.data) return <><Crumbs list={[['Вики', '#/wiki'], ['NPC']]} /><Loading st={st} what="Список" /></>;
  const rows = st.data;
  const facets = [
    { key: 'shop', label: 'Показать', kind: 'seg', options: [['yes', 'С магазином']], test: r => r[4] > 0 || r[5] > 0 },
    { key: 'island', label: 'Остров', kind: 'check', options: uniq(rows, r => [r[3]]).sort().map(i => [i, i]), test: (r, v) => r[3] === v },
  ];
  const columns = [
    { id: 'name', l: 'NPC', w: 'minmax(0,2.4fr)', cls: 'nm', sort: r => r[1], cell: r => r[1] },
    { id: 'island', l: 'Остров', cls: 'opt', sort: r => r[3] || '', cell: r => r[3] || '—' },
    { id: 'shop', l: 'Продаёт', w: '100px', cls: 'num', sort: r => -r[4], cell: r => (r[4] ? `${r[4]} вещ.` : r[5] ? `обмен ${r[5]}` : '—') },
  ];
  return <>
    <Crumbs list={[['Вики', '#/wiki'], ['NPC']]} />
    <div className="ww-head"><h2>NPC</h2><span className="muted small">{num(rows.length)}</span></div>
    <FilterList rows={rows} facets={facets} columns={columns} rowKey={r => r[0]} nameOf={r => r[1]} onRow={r => go(`#/wiki/npc/${r[0]}`)} meta={r => r[3] || ''} />
  </>;
}

export function WikiIslands() {
  const st = useWiki('/islands');
  return <>
    <Crumbs list={[['Вики', '#/wiki'], ['Острова']]} />
    <div className="ww-head"><h2>Острова</h2></div>
    {!st.data ? <Loading st={st} what="Список" /> : <div className="ww-isl">{st.data.map(i => <a key={i.id} href={`#/wiki/island/${i.id}`}>
      <b>{i.name}</b><span>{[i.mobs && `${i.mobs} ${plural(i.mobs, 'моб', 'моба', 'мобов')}`, i.npcs && `${i.npcs} NPC`, i.souls && `${i.souls} Fairy Souls`].filter(Boolean).join(' · ')}</span></a>)}</div>}
  </>;
}

/* ---------- страница моба ---------- */
const DROP_G = { always: 'Всегда', common: 'Часто', rare: 'Редко', veryRare: 'Почти никогда', unknown: 'Шанс не указан' };
function MobStep({ s, mob }) {
  switch (s.kind) {
    case 'appears': return <><b><Rich text={`Убивай ${s.from.map(m => m.name).join(' или ')}`} /></b><small><Rich text={`${s.place ? `${s.place}. ` : ''}Примерно 1 из ${num(s.oneIn)} превращается в ${mob.name}.`} /></small></>;
    case 'get': return <><b><Rich text={`Добудь ${s.item.name}`} /></b>{s.from && <small>Падает с <a href={`#/wiki/mob/${s.from.id}`}>{s.from.name}</a>{s.oneIn ? <Rich text={`. Он появляется вместо обычного моба примерно 1 раз из ${num(s.oneIn)}.`} /> : '.'}</small>}</>;
    case 'summon': return <><b><Rich text={`Положи ${s.count} ${s.item.name}`} /></b><small><Rich text={`${s.place}${s.shared ? ' — можно вместе с другими игроками.' : '.'}`} /></small></>;
    case 'random': return <><b>Вид выбирается случайно</b><small><Rich text={`${mob.name} — один из ${s.of} видов ${s.group}.`} /></small></>;
    case 'slayer': return <><b><Rich text={`Slayer-квест: ${s.name}`} /></b><small><Rich text="Квест берётся у Maddox the Slayer в Hub, босс появляется после набора опыта на мобах." /></small></>;
    case 'floor': return <><b><Rich text={`Босс этажа ${s.floors.join(' или ')}`} /></b><small><Rich text="Catacombs, в конце этажа." /></small></>;
    default: return null;
  }
}
export function WikiMob({ id, open, state }) {
  const st = useWiki(`/mobs/${encodeURIComponent(id)}`);
  const me = useWikiMe(state);
  const aatrox = useAatrox();
  const crumbs = [['Вики', '#/wiki'], ['Мобы', '#/wiki/mobs'], [st.data?.name || id]];
  if (!st.data) return <><Crumbs list={crumbs} /><Loading st={st} what="Моб" /></>;
  const m = st.data;
  const slayer = m.steps.find(s => s.kind === 'slayer')?.slayer || null;
  const mf = mfNow(me, { slayer, aatrox });
  const plus = d => { const b = d.noMf ? 0 : dropBonus(d.chance, me, mf, d.item.pet); return b > 0 ? <span className="wm-add">(+{pct(b)})</span> : null; };
  const rw = [[m.reward.combatXp, 'Combat XP'], [m.reward.fishingXp, 'Fishing XP'], [m.reward.coins, 'монет'], [m.reward.xp, 'XP']].filter(x => x[0] > 0);
  return <>
    <Crumbs list={crumbs} />
    <div className="ww-card">
      <h2>{m.name}</h2>
      <div className="ww-sub"><span className="badge warn">{MOB_T[m.type] || m.type}</span>{m.level && <span>Lv {m.level}</span>}
        {m.island && <a href={`#/wiki/island/${m.island.id}`}>{m.island.name}</a>}{m.warps?.slice(0, 2).map(w => <code key={w} className="ww-warp">/warp {w}</code>)}</div>
      {m.variants.length > 1 && <div className="ww-scroll">{m.variants.map(v => <a key={v.id} className={`chip ${v.id === m.id ? 'active' : ''}`} href={`#/wiki/mob/${v.id}`}>{v.name}</a>)}</div>}
    </div>
    <div className="ww-grid2">
      {m.steps.length > 0 && <div className="ww-card"><h4 className="sub-h">Как найти</h4><ol className="ww-steps">{m.steps.map((s, i) => <li key={i}><span className="ww-n">{i + 1}</span><div><MobStep s={s} mob={m} /></div></li>)}</ol></div>}
      {rw.length > 0 && <div className="ww-card"><h4 className="sub-h">За убийство</h4><div className="ww-stats">{rw.map(([v, l]) => <div key={l}><b>{num(v)}</b><span>{l}</span></div>)}</div>
        {!m.drops.every(d => d.noMf) && <MfButton me={me} slayer={slayer} aatrox={aatrox} />}</div>}
    </div>
    <div className="ww-card" data-news="wiki-mob-drops"><h4 className="sub-h">Дроп</h4>
      {!m.drops.length && <div className="muted small">Дроп этого моба в справочнике пока не указан.</div>}
      {m.dropGroups.map(g => <div key={g} className="ww-dg"><div className="ww-dgh"><span>{DROP_G[g]}</span>{g === 'rare' && m.drops.some(d => d.group === g && d.per) && <span>шанс за каждый свой {m.drops.find(d => d.per).perName}</span>}</div>
        {m.drops.filter(d => d.group === g).map((d, i) => <button key={i} type="button" className="ww-drop" onClick={() => open(d.item.id)}>
          <ItemIcon id={d.item.id} size={28} /><span className="nm" style={{ color: rc(d.item.rarity) }}>{d.item.name}{d.item.count > 1 ? ` ×${num(d.item.count)}` : ''}</span>
          <span className="ch">{d.chance == null ? (d.text || '—') : d.per ? <><b>{pct(d.chance)} за глаз</b>{plus(d)}</> : <>{d.chance >= 1 ? '100%' : pct(d.chance)}{plus(d)}</>}</span></button>)}</div>)}
    </div>
  </>;
}

const ISLAND_WORDS = { mark: 'NPC, нажми, чтобы открыть', zone: '' };
/* ---------- страница NPC ---------- */
export function WikiNpc({ id, open }) {
  const st = useWiki(`/npcs/${encodeURIComponent(id)}`);
  const crumbs = [['Вики', '#/wiki'], ['NPC', '#/wiki/npcs'], [st.data?.name || id]];
  if (!st.data) return <><Crumbs list={crumbs} /><Loading st={st} what="NPC" /></>;
  const n = st.data;
  const price = s => [s.coins > 0 && coins(s.coins), ...s.inputs.map(i => `${i.count > 1 ? `${num(i.count)} × ` : ''}${i.name}`)].filter(Boolean).join(' + ');
  return <>
    <Crumbs list={crumbs} />
    <div className="ww-card"><h2>{n.name}</h2>
      <div className="ww-sub">{n.island && <a href={`#/wiki/island/${n.island.id}`}>{n.island.name}</a>}{n.pos && <span>x {n.pos.x}, y {n.pos.y}, z {n.pos.z}</span>}
        {n.warp && <span>рядом <code className="ww-warp">/warp {n.warp.warp}</code></span>}</div>
      {n.map && n.pos && <ZoneMap island={n.map} coords={[n.pos]} words={NPC_WORDS} title={`${n.name}: где стоит`} />}</div>
    {n.shop.length > 0 && <div className="ww-card"><div className="ww-rowh"><h4 className="sub-h">Продаёт · {n.shopCount}</h4><span className="muted tiny">цена в монетах или вещах</span></div>
      <div className="ww-shop">{n.shop.map((g, gi) => <div key={gi} className="ww-set"><div className="ww-seth"><b>{g.group || 'Остальное'}</b>{g.group && g.items.every(s => !s.inputs.length) && <span>{coins(g.items.reduce((a, s) => a + s.coins, 0))} за всё</span>}</div>
        {g.items.map((s, i) => <button key={i} type="button" className="ww-sale" onClick={() => open(s.item.id)}><ItemIcon id={s.item.id} size={26} /><span style={{ color: rc(s.item.rarity) }}>{s.item.name}{s.item.count > 1 ? ` ×${s.item.count}` : ''}</span><span className="pr">{price(s)}</span></button>)}</div>)}</div>
      <div className="muted tiny ww-later"><Rich text="Ironman-профили тоже могут купить всё это: покупка у NPC разрешена." /></div></div>}
    {n.trades.length > 0 && <div className="ww-card"><h4 className="sub-h">Обмен</h4>
      {n.trades.map((s, i) => <button key={i} type="button" className="ww-sale" onClick={() => open(s.item.id)}><ItemIcon id={s.item.id} size={26} /><span style={{ color: rc(s.item.rarity) }}>{s.item.name}</span><span className="pr">{price(s)}</span></button>)}</div>}
    {!n.shop.length && !n.trades.length && <div className="ww-card muted small">Магазина и обменов у этого NPC в справочнике нет.</div>}
  </>;
}

/* ---------- страница острова ---------- */
const MOB_G = { boss: 'Боссы и мини-боссы', slayer: 'Slayer', mob: 'Мобы' };
export function WikiIsland({ id, open }) {
  const st = useWiki(`/islands/${encodeURIComponent(id)}`);
  const crumbs = [['Вики', '#/wiki'], ['Острова', '#/wiki/islands'], [st.data?.name || id]];
  if (!st.data) return <><Crumbs list={crumbs} /><Loading st={st} what="Остров" /></>;
  const i = st.data;
  return <>
    <Crumbs list={crumbs} />
    <div className="ww-card"><h2>{i.name}</h2>
      <div className="ww-sub"><span>{[i.mobCount && `${i.mobCount} ${plural(i.mobCount, 'моб', 'моба', 'мобов')}`, i.npcs.length && `${i.npcs.length} NPC`, i.souls && `${i.souls} Fairy Souls`].filter(Boolean).join(' · ')}</span></div>
      {i.requires.length > 0 && <div className="ww-chips" style={{ marginTop: 8 }}>{i.requires.map((r, k) => <span key={k} className="badge warn"><Rich text={r.text || String(r)} /></span>)}</div>}
    </div>
    {i.map && i.npcs.some(n => n.pos) && <div className="ww-card" data-news="map"><h4 className="sub-h">Карта острова</h4>
      <ZoneMap island={i.map} marks={i.npcs.filter(n => n.pos).map(n => ({ x: n.pos.x, z: n.pos.z, name: n.name, label: n.name, href: `#/wiki/npc/${n.id}` }))} words={ISLAND_WORDS} title={i.name} /></div>}
    <div className="ww-grid2">
      {(i.warps.length > 0 || i.travel.length > 0) && <div className="ww-card"><h4 className="sub-h">Как попасть</h4><ol className="ww-steps">
        {i.warps.length > 0 && <li><span className="ww-n">1</span><div><b>Быстро: {i.warps.map(w => <code key={w.warp} className="ww-warp">/warp {w.warp}</code>)}</b></div></li>}
        {i.travel.map((t, k) => <li key={k}><span className="ww-n">{(i.warps.length ? 2 : 1) + k}</span><div><b>{t.via === 'portal' ? 'Портал из ' : 'Из '}<a href={`#/wiki/island/${t.from.id}`}>{t.from.name}</a></b>{t.pos && <small>x {t.pos.x}, y {t.pos.y}, z {t.pos.z}</small>}</div></li>)}
      </ol></div>}
      {i.highlights.length > 0 && <div className="ww-card"><h4 className="sub-h">Главное на острове</h4>
        {i.highlights.map((h, k) => <button key={k} type="button" className="ww-drop" onClick={() => open(h.item.id)}><ItemIcon id={h.item.id} size={28} /><span className="nm" style={{ color: rc(h.item.rarity) }}>{h.item.name}</span><span className="ch">{h.from.name}</span></button>)}</div>}
    </div>
    {i.mobGroups.length > 0 && <div className="ww-card"><h4 className="sub-h">Мобы</h4><div className="ww-mg">{i.mobGroups.map(g => <div key={g.group} className="ww-mgr"><b>{MOB_G[g.group]}</b>
      {g.mobs.map(m => <a key={m.id} href={`#/wiki/mob/${m.id}`}>{m.name}<span>{m.level ? `Lv ${m.level}` : ''}</span></a>)}</div>)}</div></div>}
    {i.npcs.length > 0 && <div className="ww-card"><h4 className="sub-h">NPC</h4><div className="ww-chips">{i.npcs.map(n => <a key={n.id} className="chip" href={`#/wiki/npc/${n.id}`}>{n.name}{n.shop ? ` · ${n.shop}` : ''}</a>)}</div></div>}
  </>;
}

/** #/wiki/<sub>: какой экран вики открыть, или null — тогда это поисковый запрос */
export function parseWikiView(sub) {
  const s = String(sub || '').split('?')[0];
  const m = /^(list|mob|npc|island)\/(.+)$/.exec(s);
  if (m) return { view: m[1], id: m[2] };
  if (['mobs', 'npcs', 'islands'].includes(s)) return { view: s };
  return null;
}
