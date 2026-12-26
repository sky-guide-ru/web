// Страница предмета вики на справочнике (/v1/wiki/items/:id, core/wiki itemPage): характеристики как игровая подсказка
// со способностями, «Как получить» шагами, «Улучшить». Расчёты — в core, здесь только вид.
import { useEffect, useState } from 'react';
import { ItemIcon } from './ItemIcon.jsx';
import { Rich } from '../guides/Rich.jsx';
import { coins, num, RARITY_COLOR } from '../api.js';
import { EN } from '../i18n.js';
import { priceCoins } from './PriceDuo.jsx';
import { withMe } from './WikiMe.jsx';
import { openNewsLink } from '../newsLinks.jsx';
import { ZoneMap, NPC_WORDS } from './ZoneMap.jsx';
import './WikiItem.css';

const cache = new Map();
/** Страница вики: { data, error } (error 'NOT_READY' — справочник ещё собирается, тогда показываем старую карточку) */
export function useWikiItem(id) {
  const [st, setSt] = useState(() => ({ id, data: cache.get(id) || null, error: null }));
  useEffect(() => {
    if (cache.has(id)) { setSt({ id, data: cache.get(id), error: null }); return; }
    let alive = true;
    setSt({ id, data: null, error: null });
    fetch(`/v1/wiki/items/${encodeURIComponent(id)}${EN ? '?lang=en' : ''}`, { signal: AbortSignal.timeout(15000) })
      .then(async r => { const j = await r.json().catch(() => null); if (!r.ok || !j) throw new Error(j?.code || String(r.status)); return j; })
      .then(d => { cache.set(id, d); if (cache.size > 80) cache.delete(cache.keys().next().value); if (alive) setSt({ id, data: d, error: null }); },
        e => alive && setSt({ id, data: null, error: e.message || 'ERROR' }));
    return () => { alive = false; };
  }, [id]);
  return st.id === id ? st : { id, data: null, error: null };
}

/** Несколько страниц вики сразу (куски сета для таблицы статов): { [id]: data } — что уже пришло */
export function useWikiItems(ids) {
  const key = ids.join(',');
  const [map, setMap] = useState({});
  useEffect(() => {
    let alive = true;
    setMap(Object.fromEntries(ids.filter(id => cache.has(id)).map(id => [id, cache.get(id)])));
    for (const id of ids) {
      if (cache.has(id)) continue;
      fetch(`/v1/wiki/items/${encodeURIComponent(id)}${EN ? '?lang=en' : ''}`, { signal: AbortSignal.timeout(15000) })
        .then(r => (r.ok ? r.json() : null)).then(d => { if (!d) return; cache.set(id, d); if (alive) setMap(m => ({ ...m, [id]: d })); }, () => {});
    }
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return map;
}

const LOC = EN ? 'en-US' : 'ru-RU';
/** Доля → «30%», «3%», «0,19%» */
export const pct = x => (x == null ? '' : `${(x * 100).toLocaleString(LOC, { maximumSignificantDigits: x >= 0.01 ? 3 : 2 })}%`);
const STAGE = { novice: 'начало игры', early: 'ранняя игра', mid: 'середина игры', late: 'поздняя игра', endgame: 'Endgame' };
const BUTTON = { right: 'ПКМ', left: 'ЛКМ', middle: 'СКМ', sneak: 'Shift', jump: 'Прыжок', shoot: 'Выстрел', dig: 'Копать', passive: 'Пассивно', other: 'Особое' };
const ROLE = { melee: 'удар оружием', mage: 'урон способностью', archer: 'стрельба', tank: 'танк', healer: 'лечение', miner: 'Mining', farmer: 'Farming', fisher: 'Fishing', forager: 'Foraging', utility: 'полезное' };
// Цвета статов как в игре
const STAT_C = { damage: '#ff5555', strength: '#ff5555', health: '#ff5555', ferocity: '#ff5555', crit_chance: '#7f8cff', critical_chance: '#7f8cff', crit_damage: '#7f8cff', critical_damage: '#7f8cff',
  defense: '#55ff55', true_defense: '#f5f5f5', intelligence: '#55ffff', magic_find: '#55ffff', pet_luck: '#ff55ff', sea_creature_chance: '#5bc8ff', bonus_attack_speed: '#ffff55', attack_speed: '#ffff55', ability_damage: '#ff5555' };
const GEM_C = { RUBY: '#e0414a', AMETHYST: '#b45ad6', JADE: '#5bc86e', SAPPHIRE: '#4d8fe0', AMBER: '#f0a030', TOPAZ: '#f5d742', JASPER: '#d9381e', OPAL: '#f2f2f2', ONYX: '#555', AQUAMARINE: '#40c0c8', CITRINE: '#e8c830', PERIDOT: '#8cc040',
  COMBAT: '#d9381e', OFFENSIVE: '#d9381e', DEFENSIVE: '#5bc86e', MINING: '#f0a030', UNIVERSAL: '#f2f2f2', CHISEL: '#aaa' };
const cap = s => String(s || '').toLowerCase().replace(/(^|_)(\w)/g, (m, a, b) => (a ? ' ' : '') + b.toUpperCase());
const statVal = s => `${s.value > 0 ? '+' : ''}${Number(s.value).toLocaleString(LOC, { maximumFractionDigits: 2 })}${/chance|crit|speed_bonus|percent/.test(s.key) && !/^crit_damage|critical_damage$/.test(s.key) ? '%' : /crit_damage|critical_damage/.test(s.key) ? '%' : ''}`;

function Ref({ it, open, size = 22 }) {
  if (!it) return null;
  return <button type="button" className="wk-ref" onClick={() => open?.(it.id)} title={it.name}>
    <ItemIcon id={it.id} size={size} /><span style={{ color: RARITY_COLOR[it.rarity] }}>{it.name}</span>{it.count > 1 && <b className="wk-x">×{num(it.count)}</b>}
  </button>;
}
const mobNames = list => list.map(m => m.name).join(', ');
const hours = s => (s >= 86400 ? `${Math.round(s / 8640) / 10} д` : s >= 3600 ? `${Math.round(s / 360) / 10} ч` : s >= 60 ? `${Math.round(s / 60)} мин` : `${s} сек`);

function Ability({ a }) {
  return <div className={`wk-ab${a.button === 'passive' ? ' wk-pass' : ''}`}>
    <div className="wk-ab-top"><span className="wk-key">{BUTTON[a.button] || BUTTON.other}</span><span className="wk-ab-nm">{a.name}</span></div>
    {a.desc && <p><Rich text={a.desc} /></p>}
    <div className="wk-meta">
      {a.damage > 0 && <span><Rich text={`Урон ${num(a.damage)}`} /></span>}
      {a.manaCost > 0 && <span>Mana {num(a.manaCost)}</span>}
      {a.manaPct > 0 && <span>Mana {a.manaPct}%</span>}
      {a.cooldown > 0 && <span><Rich text={`перезарядка ${a.cooldown} с`} /></span>}
      {a.soulflow > 0 && <span>Soulflow {num(a.soulflow)}</span>}
      {a.damage > 0 && a.scalesWith === 'intelligence' && a.scaling > 0 && <span><Rich text="урон растёт от Intelligence" /></span>}
    </div>
    {a.you > 0 && <div className="wk-you"><Rich text={`У тебя ≈ ${num(a.you)} урона (Intelligence ${num(a.youInt)})`} /></div>}
  </div>;
}

/** Под описанием как в игре — то, чего в описании нет: твой урон способности, чем бьёт, требования с отметками ✓/✕ */
export function WikiStatsExtra({ p, me = null }) {
  const req = (p.requires || []).map(r => withMe(r, me));
  const fight = (p.role || []).filter(r => ROLE[r]);
  const you = (p.abilities || []).filter(a => a.you > 0);
  if (!you.length && !(fight.length && p.kind === 'weapon') && !p.requires?.length) return null;
  return <div className="wk-extra">
    {you.map((a, i) => <div key={i} className="wk-you"><Rich text={`${a.name}: у тебя ≈ ${num(a.you)} урона (Intelligence ${num(a.youInt)})`} /></div>)}
    {fight.length > 0 && p.kind === 'weapon' && <div className="wk-role"><span className="muted">Чем бьёт:</span>{fight.map(r => <i key={r}><Rich text={ROLE[r]} /></i>)}</div>}
    {req.length > 0 && <div className="wk-req">{req.map((r, i) =>
      <span key={i} className={r.ok === true ? 'ok' : r.ok === false ? 'no' : ''}>{r.ok === true ? '✓ ' : r.ok === false ? '✕ ' : ''}<Rich text={r.text} />{r.have != null && <span className="muted"> · у тебя {r.have}</span>}</span>)}</div>}
  </div>;
}

/** Характеристики: статы и гемы как в игре, способности карточками, чем бьёт, требования */
export function WikiStats({ p, effects = true }) {
  const fight = (p.role || []).filter(r => ROLE[r]);
  return <div className="wk-card" data-news="wiki-stats">
    <h4 className="sub-h">Характеристики</h4>
    <div className="wk-tt">
      {p.stats.length > 0 ? p.stats.map(s => <div className="wk-st" key={s.key}><span>{s.name}</span><b style={{ color: STAT_C[s.key] || '#ededed' }}>{statVal(s)}</b></div>)
        : <div className="muted small">Статов нет</div>}
      {p.gems.length > 0 && <div className="wk-gems">{p.gems.map((g, i) => <span key={i} className="wk-gem" style={{ '--g': GEM_C[g.type] || '#aaa' }} />)}
        <span><Rich text={`Слоты Gemstone: ${p.gems.map(g => cap(g.type)).join(', ')}`} /></span></div>}
      {p.abilities.map((a, i) => <Ability key={i} a={a} />)}
      {p.setBonus && <div className="wk-eff"><Rich text={typeof p.setBonus === 'string' ? p.setBonus : p.setBonus.name || ''} /></div>}
      {effects && p.effects?.length > 0 && <ul className="wk-effects">{p.effects.map((e, i) => <li key={i}><Rich text={e} /></li>)}</ul>}
    </div>
    {fight.length > 0 && p.kind === 'weapon' && <div className="wk-role"><span className="muted">Чем бьёт:</span>{fight.map(r => <i key={r}><Rich text={ROLE[r]} /></i>)}</div>}
    {p.requires.length > 0 && <div className="wk-req">{p.requires.map((r, i) =>
      <span key={i} className={r.ok === true ? 'ok' : r.ok === false ? 'no' : ''}>{r.ok === true ? '✓ ' : r.ok === false ? '✕ ' : ''}<Rich text={r.text} />{r.have != null && <span className="muted"> · у тебя {r.have}</span>}</span>)}</div>}
  </div>;
}

/** Заголовок шага «кого убить»; what — источник не моб: дерево, труп в Glacite Mineshaft, подарок */
function killTitle(s, isl) {
  const who = s.group || mobNames(s.mobs);
  return s.what === 'tree' ? `Руби деревья: ${who}${isl}` : s.what === 'corpse' ? `Открывай ${who}${isl}` : s.what === 'gift' ? `Дари ${who} другим игрокам` : `Убивай ${who}${isl}`;
}

/** Один шаг способа: заголовок, пояснение, шанс */
function Step({ s, open }) {
  const isl = s.island?.name ? ` (${s.island.name})` : '';
  switch (s.kind) {
    case 'appears': return <><b><Rich text={`Убивай ${mobNames(s.from)}`} /></b>
      <div className="wk-w"><Rich text={`${s.place ? `${s.place}${s.mob.island ? `, ${s.mob.island.name}` : ''}. ` : ''}Примерно 1 из ${num(s.oneIn)} превращается в ${s.mob.name}.`} /></div></>;
    case 'get': return <><b><Rich text={`Добудь ${s.item.name}`} /></b>
      <div className="wk-w"><Rich text={s.chance >= 1 ? `С ${s.from.name} падает всегда.` : `С ${s.from.name}: ${pct(s.chance)}.`} /></div></>;
    case 'summon': return <><b><Rich text={`Положи ${s.item.name} в алтарь`} /></b>
      <div className="wk-w"><Rich text={`${s.place}. Нужно ${s.item.count} шт.${s.shared ? ' — можно вместе с другими игроками.' : ''}`} /></div></>;
    case 'kill': return <><b><Rich text={killTitle(s, isl)} /></b>
      {s.group && s.mobs.length > 1 && <div className="wk-w"><Rich text={`Любой из ${s.mobs.length}: ${s.mobs.map(m => m.name.replace(` ${s.group}`, '')).join(', ')}`} /></div>}
      {s.floors?.length > 0 && <div className="wk-w"><Rich text={`Этажи: ${s.floors.join(', ')}`} /></div>}
      <Chance w={s} /></>;
    case 'floor': return <><b><Rich text={`Пройди ${s.floors.join(' или ')}`} /></b>
      {s.boss && <div className="wk-w"><Rich text={`Catacombs, босс ${s.boss.name}.`} /></div>}</>;
    case 'chest': return <><b><Rich text={`Открой ${s.chest}`} /></b>
      {s.cost > 0 && <div className="wk-w"><Rich text={`Сундук после босса, открыть стоит ${coins(s.cost)} монет.`} /></div>}
      <Chance w={s} unit="за сундук" /></>;
    default: return null;
  }
}

function Chance({ w, unit }) {
  if (w.chance == null && !w.chanceText) return null;
  const range = w.chanceMax && w.chanceMax !== w.chance ? `${pct(w.chance)}–${pct(w.chanceMax)}` : pct(w.chance);
  const text = w.chance == null ? w.chanceText : w.per ? `${pct(w.chance)} за каждый свой ${w.per.name}` : `${w.chance >= 1 ? 'всегда' : `шанс ${range}`}${unit && w.chance < 1 ? ` ${unit}` : ''}`;
  return <span className="wk-hit"><Rich text={text} /></span>;
}

function Inputs({ list, open }) {
  return <div className="wk-in">{list.map((i, k) => <Ref key={k} it={i} open={open} />)}</div>;
}

/** Место способа словами: зона и остров («Royal Mines, Dwarven Mines»); сырой ключ справочника игроку не показываем */
function wayPlace(w) {
  const place = w.place ?? (w.where ? cap(String(w.where).replace(/^(event|floor|kuudra|island):/, '')) : null);
  return [...new Set([w.zone, place].filter(Boolean))].join(', ');
}
/** «Рыбалка в лаве: Mystic Marsh или Scarleton (Crimson Isle)» */
function fishingHead(w) {
  if (w.kind !== 'fishing') return 'Рыбалка';
  const zones = w.zones?.length ? w.zones.join(' или ') : null;
  const spot = zones ? `${zones}${w.place ? ` (${w.place})` : ''}` : w.place || null;
  const head = w.liquid === 'lava' ? 'Рыбалка в лаве' : w.liquid === 'water' ? 'Рыбалка в воде' : 'Рыбалка';
  return spot ? `${head}: ${spot}` : head;
}

const WAY_HEAD = w => ({
    craft: w.station === 'furnace' ? 'Переплавить в печи' : 'Скрафтить', forge: 'Forge', npc_shop: w.npc ? `Купить у ${w.npc.name}${w.npc.island ? ` (${w.npc.island.name})` : ''}` : 'Купить у NPC',
    trade: w.npc ? `Обмен у ${w.npc.name}` : 'Обмен', kat: 'Kat улучшает питомца', anvil: w.inputs?.length === 1 && w.inputs[0].count === 2 ? 'Объединить две книги на Anvil' : 'Объединить на Anvil', lore: 'Где найти', event: 'Событие', found: 'Где найти', fishing: fishingHead(w),
    dungeon_chest: 'Сундук Catacombs', kuudra_chest: 'Сундук Kuudra', prestige: 'Prestige у Kuudra', obtainment: 'Где взять',
  }[w.kind] || cap(w.kind));

/** Виды способа, заголовок которых — просто «Где найти» или «Где взять» (по виду, а не по словам: в /en/ они другие) */
const BARE_HEAD = new Set(['lore', 'found', 'obtainment']);

/** Заголовок шага (жирная строка) — для свёрнутой строки способа */
function stepTitle(s) {
  const isl = s.island?.name ? ` (${s.island.name})` : '';
  switch (s.kind) {
    case 'appears': return `Убивай ${mobNames(s.from)}`;
    case 'get': return `Добудь ${s.item.name}`;
    case 'summon': return `Положи ${s.item.name} в алтарь`;
    case 'kill': return killTitle(s, isl);
    case 'floor': return `Пройди ${s.floors.join(' или ')}`;
    case 'chest': return `Открой ${s.chest}`;
    default: return '';
  }
}

/** Свёрнутая строка способа: { title, hit } — заголовок и короткий шанс справа */
export function wayLine(w) {
  if (w.steps) {
    const main = w.steps.find(s => s.kind === 'kill' || s.kind === 'chest' || s.kind === 'floor') || w.steps[0];
    const withChance = [...w.steps].reverse().find(s => s.chance != null);
    return { title: stepTitle(main), hit: withChance ? (withChance.chance >= 1 ? 'всегда' : pct(withChance.chance)) : '' };
  }
  let title = WAY_HEAD(w);
  // «Где найти / Где взять» сами по себе ничего не говорят — дописываем начало пояснения (длинное — до целого слова)
  if (BARE_HEAD.has(w.kind) && w.text) { const t = String(w.text).split(/[.\n]/)[0]; title = `${title}: ${t.length > 60 ? `${t.slice(0, 60).replace(/[\s,:]+\S*$/, '')}…` : t}`; }
  return { title, hit: w.chance != null && w.chance < 1 ? pct(w.chance) : '' };
}

/** Тело способа без заголовка — внутри раскрывающейся строки */
export function WayBody({ w, p, open }) {
  return <><Way w={w} open={open} bare />{w.kind === 'anvil' && p?.chain && <WikiChain p={p} open={open} />}</>;
}

/** Ссылка из карточки в блок гайда: карточка закрывается, гайд открывается на нужном блоке */
function goGuide(g) {
  const go = () => openNewsLink(g.path, g.block);
  if (history.state?.item) { addEventListener('popstate', go, { once: true }); history.back(); } else go();
}

/** Способ без шагов: крафт, Forge, NPC, обмен, Kat, прочее — одна строка с пояснением */
function Way({ w, open, bare = false }) {
  if (w.steps) return <ol className="wk-steps">{w.steps.map((s, i) => <li key={i}><span className="wk-n">{i + 1}</span><div><Step s={s} open={open} /></div></li>)}</ol>;
  const head = WAY_HEAD(w);
  const note = [
    w.kind === 'craft' && w.req && `Рецепт открывает ${w.req}`,
    w.kind === 'forge' && w.duration > 0 && `${hours(w.duration)} в Forge`,
    (w.kind === 'npc_shop' || w.kind === 'kat' || w.kind === 'forge') && w.coins > 0 && `${coins(w.coins)} монет`,
    w.kind === 'kat' && w.duration > 0 && hours(w.duration),
    w.kind !== 'fishing' && wayPlace(w),
    w.count > 1 && `выходит ${w.count} шт.`,
    w.kind === 'prestige' && w.note,
    w.kind === 'prestige' && w.essence?.length > 0 && w.essence.map(e => `${num(e.amount)} ${cap(e.type.toLowerCase())} Essence`).join(', '),
  ].filter(Boolean).join(' · ');
  return <div className="wk-way1">{!bare && <b><Rich text={head} /></b>}{note && <div className="wk-w"><Rich text={note} /></div>}{w.text && <div className="wk-w"><Rich text={w.text} /></div>}
    {w.notes?.map((t, i) => <div className="wk-w" key={i}><Rich text={t} /></div>)}
    {w.coords?.length > 0 && <div className="wk-up wk-coords"><span className="muted small">{w.coords[0].kind === 'geyser' ? 'Гейзер, x y z' : 'Координаты, x y z'}</span>
      {w.coords.map((c, i) => <span className="wk-xyz" key={i} title={c.zone || undefined}>{[c.x, c.y, c.z].map(n => String(n).replace('-', '−')).join(' ')}
        {c.kind === 'zone' ? <small> метка зоны</small> : w.zones?.length > 1 && c.zone && <small> {c.zone}</small>}</span>)}</div>}
    {w.map && <ZoneMap island={w.map} zones={w.zones} coords={w.coords} words={w.coords?.[0]?.kind === 'npc' ? NPC_WORDS : undefined} />}
    {w.bait && <div className="wk-up"><span className="muted small">Наживка</span><Inputs list={[w.bait]} open={open} /></div>}
    {w.inputs?.length > 0 && <Inputs list={w.inputs} open={open} />}{(w.chance != null || w.chanceText) && <Chance w={w} unit={w.kind === 'fishing' ? 'за улов' : undefined} />}
    {w.guide && <a className="link small wk-guide" href={`#/${w.guide.path}`} onClick={e => { e.preventDefault(); goGuide(w.guide); }}><Rich text={`${w.guide.label} →`} /></a>}</div>;
}

/** Как получить: главный способ шагами, остальные — строками под ним; покупка — в шапке карточки (PriceDuo) */
export function WikiWays({ p, open, guide, title = 'Как получить' }) {
  const [all, setAll] = useState(false);
  const ways = p.ways || [];
  if (!ways.length) return <div className="wk-card"><h4 className="sub-h">{title}</h4><div className="muted small">Способ получения в справочнике пока не указан.</div></div>;
  const shown = all ? ways : ways.slice(0, 3);
  return <div className="wk-card" data-news="wiki-ways">
    <h4 className="sub-h">{title}</h4>
    {shown.map((w, i) => <div key={i} className="wk-way">{i > 0 && <div className="wk-or">или</div>}<Way w={w} open={open} />
      {w.kind === 'anvil' && p.chain && <WikiChain p={p} open={open} />}</div>)}
    {ways.length > 3 && <button type="button" className="link small wk-more" onClick={() => setAll(!all)}>{all ? 'Свернуть' : `Ещё способы (${ways.length - 3})`}</button>}
    {guide}
  </div>;
}

/** Улучшить: звёзды Essence, слоты гемов, во что улучшается, где используется */
export function WikiUpgrade({ p, open }) {
  const st = p.stars;
  const ess = st ? Object.keys(st.total)[0] : null;
  // следующий тир уже показан строкой выше — в «Идёт в крафт» его не повторяем
  const usedIn = p.usedIn.filter(x => !p.upgradesTo.some(u => u.id === x.id));
  const has = st || p.gems.some(g => g.unlock?.length) || p.upgradesTo.length || p.upgradesFrom.length || usedIn.length;
  if (!has) return null;
  return <div className="wk-card wk-wide">
    <h4 className="sub-h">Улучшить и применить</h4>
    {st && <div className="wk-up"><div className="wk-stars">{st.steps.map((s, i) => <div className="wk-star" key={i}><span>★</span><small>{num(s.find(c => c.essence)?.amount || 0)}</small></div>)}</div>
      <span className="muted small"><Rich text={`${st.steps.length} звёзд за ${cap(ess)} Essence: всего ${num(st.total[ess])}`} /></span></div>}
    {p.gems.filter(g => g.unlock?.length).map((g, i) => <div className="wk-up" key={i}><span className="wk-gem" style={{ '--g': GEM_C[g.type] || '#aaa' }} />
      <span><Rich text={`Слот ${cap(g.type)}: ${g.unlock.map(u => (u.coins ? `${coins(u.coins)} монет` : u.item ? `${u.amount} × ${cap(u.item.replace(/_GEM$/, ''))} Gemstone` : '')).filter(Boolean).join(' + ')}`} /></span></div>)}
    {p.upgradesFrom.length > 0 && <div className="wk-up"><span className="muted small">Прошлый тир</span><div className="wk-in">{p.upgradesFrom.map(x => <Ref key={x.id} it={x} open={open} />)}</div></div>}
    {p.upgradesTo.length > 0 && <div className="wk-up"><span className="muted small">Следующий тир</span><div className="wk-in">{p.upgradesTo.map(x => <Ref key={x.id} it={x} open={open} />)}</div></div>}
    {usedIn.length > 0 && <div className="wk-up"><span className="muted small">{p.usedInTotal > p.usedIn.length ? `Идёт в крафт (${p.usedInTotal}, первые ${p.usedIn.length})` : 'Идёт в крафт'}</span>
      <div className="wk-in">{usedIn.map(x => <Ref key={x.id} it={x} open={open} />)}</div></div>}
  </div>;
}

/** Книга чар (внутри способа «Anvil» в «Как получить»): вся цепочка на Anvil от I уровня и одно сравнение «купить или собрать» (p.chainDeal считает сервер) */
export function WikiChain({ p, open }) {
  const chain = p.chain;
  if (!chain) return null;
  // Ironman, Stranded, Bingo (p.noMarket): книги не купить — цепочка без цен и без сравнения
  const d = p.noMarket ? null : p.chainDeal;
  const top = chain[chain.length - 1];
  const nameOf = id => chain.find(x => x.id === id)?.name || id;
  const what = s => (s.from === top.id ? top.name : `${s.count} × ${nameOf(s.from)}`);
  // одна строка на способ оплаты: сразу — с ценой «сразу», заявкой — с ценой заявки
  const line = (s, now) => {
    if (!s) return null;
    const t = priceCoins(s.total);
    if (s.from === top.id) return now ? `Купить сразу: выгоднее взять ${top.name} за ${t}, чем собирать.` : `Заявкой на покупку: выгоднее взять ${top.name} за ${t}, чем собирать.`;
    if (s.save > 0) return now ? `Купить сразу: выгоднее собрать из ${what(s)} за ${t} — на ${priceCoins(s.save)} дешевле, чем ${top.name} за ${priceCoins(s.top)}.`
      : `Заявкой на покупку: выгоднее собрать из ${what(s)} за ${t} — на ${priceCoins(s.save)} дешевле, чем ${top.name} за ${priceCoins(s.top)}.`;
    return now ? `Купить сразу: ${top.name} не продаётся, дешевле всего собрать из ${what(s)} за ${t}.` : `Заявкой на покупку: ${top.name} не продаётся, дешевле всего собрать из ${what(s)} за ${t}.`;
  };
  const sums = d ? [line(d.buy, true), line(d.order, false)].filter(Boolean) : [];
  return <div className="wk-chain-box">
    <b>Собрать с нуля</b>
    <div className="wk-w">Две книги одного уровня на Anvil дают книгу уровнем выше. Начать можно с любого шага, уровни опыта на объединение не тратятся.</div>
    <ol className="wk-steps wk-chain">
      {chain.map(x => { const r = d?.rows.find(y => y.id === x.id), isFrom = d?.assemble && x.id === d.from, isTop = x.id === top.id;
        return <li key={x.id} className={isFrom ? 'best' : ''}>
          <span className="wk-n">×{num(x.count)}</span>
          <div className="wk-chain-r">
            <div className="wk-chain-l"><Ref it={{ id: x.id, name: x.name, rarity: x.rarity }} open={isTop ? null : open} />
              {isFrom && <span className="wk-hit wk-best">начать отсюда</span>}</div>
            <div className="wk-chain-p">{p.noMarket ? null : !r || !(r.buyTotal || r.orderTotal) ? <small className="muted">не продаётся</small> : <>
              {r.buyTotal > 0 && <b title={x.count > 1 ? `по ${priceCoins(r.buy)} за штуку` : undefined}>{priceCoins(r.buyTotal)}</b>}
              {r.orderTotal > 0 && <small className="muted" title={x.count > 1 ? `по ${priceCoins(r.order)} за штуку` : undefined}>заявкой {priceCoins(r.orderTotal)}</small>}</>}</div>
          </div>
        </li>; })}
    </ol>
    {sums.length > 0 && <div className="wk-chain-sum">{sums.map((t, i) => <div key={i}><Rich text={t} /></div>)}</div>}
  </div>;
}

/** Строка под названием: редкость · вид · этап и метки */
export function wikiSub(p) {
  return [p.rarity && cap(p.rarity), p.category && cap(p.category), p.stage && STAGE[p.stage]].filter(Boolean).join(' · ');
}
