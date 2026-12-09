import { LOCALE } from '../i18n.js';
// Рейтинг игроков: самые богатые, уровень SkyBlock, Catacombs, слееры, навыки.
// Hypixel не даёт общего списка игроков, поэтому в таблице только профили, которые посетители открывали на этом сайте.
// Убрать ник — запросом владельцу (кнопка «Убрать ник из рейтинга» внизу).
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { FeedbackModal } from '../components/Feedback.jsx';
import { Card, Empty } from '../components/ui.jsx';
import { coins, num, ago, setView, useHashTab, useView, plural } from '../api.js';
import GuildTag from '../components/GuildTag.jsx';

// Без заголовков открытого профиля: рейтинг общий и не зависит от того, чей профиль сейчас открыт
async function lb(path, opts) {
  const r = await fetch(`/api/leaderboard${path}`, opts);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Ошибка ${r.status}`);
  return j;
}

// Категории по группам. Сервер присылает counts (сколько игроков в каждой таблице): категории, где игроков
// меньше MIN_PLAYERS, прячем — на небольшой базе полупустая таблица ничего не говорит.
const MIN_PLAYERS = 10;
const SKILLS = ['Farming', 'Mining', 'Combat', 'Foraging', 'Fishing', 'Enchanting', 'Alchemy', 'Taming', 'Carpentry', 'Hunting', 'Runecrafting', 'Social'];
const SLAYERS = [['zombie', 'Revenant Horror'], ['spider', 'Tarantula Broodfather'], ['wolf', 'Sven Packmaster'], ['enderman', 'Voidgloom Seraph'], ['blaze', 'Inferno Demonlord'], ['vampire', 'Riftstalker Bloodfiend']];
const CLASSES = ['Healer', 'Mage', 'Berserk', 'Archer', 'Tank'];
const GROUPS = [
  { id: 'main', label: 'Общее', boards: [
    { id: 'level', label: 'SkyBlock Level', col: 'Уровень', fmt: 'int' },
    { id: 'networth', label: 'Networth', fmt: 'coins' },
    { id: 'ap', label: 'Accessory Power', fmt: 'int' },
    { id: 'souls', label: 'Fairy Souls', fmt: 'int' },
    { id: 'bestiary', label: 'Bestiary', col: 'Bestiary Milestone', fmt: 'int' },
    { id: 'pets', label: 'Питомцы', col: 'Pet Score', fmt: 'int' },
    { id: 'museum', label: 'Museum', col: 'Передано в Museum', fmt: 'int' },
  ] },
  { id: 'skills', label: 'Skills', boards: [
    { id: 'skills', label: 'Skill Average', fmt: 'avg' },
    ...SKILLS.map(n => ({ id: `skill-${n.toLowerCase()}`, label: n, col: `${n}, опыт`, fmt: 'xp' })),
  ] },
  { id: 'dungeons', label: 'Dungeons', boards: [
    { id: 'catacombs', label: 'Catacombs', col: 'Catacombs, опыт', fmt: 'xp' },
    { id: 'class-avg', label: 'Class Average', fmt: 'avg' },
    ...CLASSES.map(n => ({ id: `class-${n.toLowerCase()}`, label: n, col: `${n}, опыт`, fmt: 'xp' })),
    { id: 'secrets', label: 'Секреты', col: 'Найдено секретов', fmt: 'int' },
  ] },
  { id: 'slayers', label: 'Slayers', boards: [
    { id: 'slayer', label: 'Все Slayers', col: 'Опыт Slayers', fmt: 'coins' },
    ...SLAYERS.map(([k, n]) => ({ id: `slayer-${k}`, label: n, col: `${n}, опыт`, fmt: 'xp' })),
  ] },
  { id: 'mining', label: 'Mining', boards: [
    { id: 'hotm', label: 'Heart of the Mountain', col: 'HOTM, опыт', fmt: 'xp' },
    { id: 'powder-mithril', label: 'Mithril Powder', fmt: 'coins' },
    { id: 'powder-gemstone', label: 'Gemstone Powder', fmt: 'coins' },
    { id: 'powder-glacite', label: 'Glacite Powder', fmt: 'coins' },
  ] },
  { id: 'garden', label: 'Garden', boards: [
    { id: 'garden', label: 'Garden Level', col: 'Garden, опыт', fmt: 'xp' },
    { id: 'visitors', label: 'Посетители', col: 'Принято посетителей', fmt: 'int' },
    { id: 'jacob', label: 'Jacob\'s Contest', col: 'Участий в контестах', fmt: 'int' },
    { id: 'jacob-gold', label: 'Медали Gold и выше', col: 'Медалей', fmt: 'int' },
  ] },
  { id: 'crimson', label: 'Crimson Isle', boards: [
    { id: 'kuudra', label: 'Kuudra', col: 'Побед над Kuudra', fmt: 'int' },
    { id: 'trophy', label: 'Trophy Fish', col: 'Поймано Trophy Fish', fmt: 'int' },
  ] },
  { id: 'coll', label: 'Коллекции', boards: [] }, // список коллекций присылает сервер (data.collections), по группам как в игре
];
const MODES = [['all', 'Все профили'], ['normal', 'Обычные'], ['ironman', 'Ironman'], ['other', 'Stranded и Bingo']];
const MODE_LABEL = { ironman: 'Ironman', island: 'Stranded', bingo: 'Bingo' };
const PAGE = 50;

function fmtValue(fmt, r) {
  if (fmt === 'coins') return coins(r.value);
  if (fmt === 'avg') return r.value.toLocaleString(LOCALE, { maximumFractionDigits: 1 });
  // Таблицы по опыту: крупно уровень, мелко сам опыт — так сравнивать привычнее, а порядок всё равно по опыту
  if (fmt === 'xp') return <>{r.lvl ?? ''} <span className="muted tiny">({coins(r.value)})</span></>;
  return num(Math.floor(r.value));
}

function open(r) {
  setView({ player: r.name, profile: r.profile });
  location.hash = '#/overview';
}

// Убрать ник из рейтинга сам гость не может (иначе любой убирал бы чужие ники): кнопка открывает окно отзыва
// с типом «Убрать ник», запрос проверяет и выполняет владелец в разделе «Отзывы»
function RemoveNick({ nick }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lb-remove" data-news="remove">
      <button type="button" className="linklike small" onClick={() => setOpen(true)}>Убрать ник из рейтинга</button>
      {open && createPortal(<FeedbackModal initial={{ type: 'nick', target: nick }} onClose={() => setOpen(false)} />, document.body)}
    </div>
  );
}

export default function Leaderboard({ sub }) {
  const view = useView();
  const [data, setData] = useState(null);
  const colls = data?.collections || [];
  const all = useMemo(() => [
    ...GROUPS.flatMap(g => g.boards.map(b => ({ ...b, group: g.id }))),
    ...colls.map(c => ({ id: `coll-${c.id}`, label: c.label, col: `${c.label}, собрано`, fmt: 'int', group: 'coll', cat: c.cat })),
  ], [colls]);
  // Пока список коллекций не пришёл, адрес #/top/coll-… не сбрасываем
  const ids = useMemo(() => (colls.length ? all.map(b => b.id) : [...all.map(b => b.id), sub].filter(Boolean)), [all, colls.length, sub]);
  const [board, setBoard] = useHashTab('top', sub, ids, 'level');
  const [mode, setMode] = useState('all');
  const [unit, setUnit] = useState('players'); // коллекции: по игрокам или по островам (в коопе коллекция общая)
  const [find, setFind] = useState('');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [around, setAround] = useState(false); // показать соседей по месту вместо верха таблицы
  const [err, setErr] = useState(null);

  const B = all.find(b => b.id === board) || all[0];
  const isColl = B.group === 'coll';
  const who = query || view?.player || '';

  useEffect(() => { setShown(PAGE); setAround(false); }, [board, mode, unit, query]);
  useEffect(() => {
    let alive = true;
    setErr(null);
    const q = `?board=${board}&mode=${mode}&limit=${shown}${isColl ? `&unit=${unit}` : ''}${around ? '&around=1' : ''}${who ? `&find=${encodeURIComponent(who)}` : ''}`;
    lb(q)
      .then(d => { if (alive) setData(d); })
      .catch(e => { if (alive) setErr(e.message); });
    // Открытый рейтинг тихо обновляется раз в минуту (только с нашего сервера, пока вкладка видна): цифры и точки «в игре»
    const t = setInterval(() => { if (!document.hidden) lb(q).then(d => { if (alive) setData(d); }).catch(() => {}); }, 60_000);
    return () => { alive = false; clearInterval(t); };
  }, [board, mode, unit, shown, around, who, isColl]);

  const counts = data?.counts || {};
  const visible = b => b.id === board || counts[b.id] == null || counts[b.id] >= MIN_PLAYERS;
  const groupBoards = all.filter(b => b.group === B.group && visible(b));
  const cats = isColl ? [...new Set(colls.map(c => c.cat))] : [];
  const rows = data?.board === board ? data.rows : null;
  const meRow = data?.me;
  const mine = data?.mine || [];
  const pickGroup = g => { const first = all.find(b => b.group === g && visible(b)); if (first) setBoard(first.id); };

  const row = (r, extra = '') => {
    const isMe = meRow && r.key === meRow.key;
    return (
      <tr key={`${r.key}${extra}`} className={`clickable-row ${r.place <= 3 ? `lb-top lb-top${r.place}` : ''} ${isMe ? 'row-current' : ''}`} onClick={() => open(r)} title={`Открыть профиль ${r.name}`}>
        <td className="lb-place"><span className={`lb-medal m${r.place}`}>{r.place}</span></td>
        <td>
          <div className="lb-who">
            <img className="lb-head" width={28} height={28} src={`/api/head/${encodeURIComponent(r.uuid)}?size=56`} alt="" loading="lazy" onError={e => e.currentTarget.classList.add('broken')} />
            <div className="lb-name">
              <div>
                {r.rank?.id && r.rank.id !== 'NONE' && <span className={`rank-chip rank-${r.rank.id.toLowerCase()}`}>{r.rank.label}</span>}
                <b>{r.name}</b>
                {r.others?.length > 0 && <span className="muted">, {r.others.join(', ')}</span>}
                {r.more > 0 && <span className="muted"> и ещё {r.more}</span>}
                {r.online && <span className="lb-online" title={r.online.island ? `В игре: ${r.online.island}` : 'В игре'} aria-label="в игре" />}
                {r.guild && <GuildTag tag={r.guild.tag} name={r.guild.name} color={r.guild.color} />}
                {MODE_LABEL[r.mode] && <span className="mode-chip">{MODE_LABEL[r.mode]}</span>}
                {isMe && <span className="lb-here">ты здесь</span>}
              </div>
              <div className="muted tiny">{r.profile}{r.coop > 1 ? ` · кооп из ${r.coop}` : ''}{board !== 'level' && r.level ? ` · ${Math.floor(r.level)} ур.` : ''}{r.share != null ? ` · свой вклад ${Math.round(r.share * 100)}%` : ''}</div>
            </div>
          </div>
        </td>
        <td className="num lb-val">{fmtValue(B.fmt, r)}</td>
        <td className="num muted tiny lb-when">{ago(r.at)}</td>
      </tr>
    );
  };

  return (
    <>
      <Card title="Рейтинг игроков" right={data ? <span className="muted small">{num(data.total)} {unit === 'islands' && isColl ? plural(data.total, 'остров', 'острова', 'островов') : plural(data.total, 'игрок', 'игрока', 'игроков')} в таблице</span> : null}>
        <p className="muted small lb-note">
          Hypixel не даёт общего списка всех игроков, поэтому здесь только профили, которые кто-то открывал на этом сайте. Цифры обновляются, когда профиль открывают снова.
        </p>
        {mine.length > 0 && (
          <div className="lb-mine" data-news="mine">
            <span className="muted small">Лучшие места {data.mineName}:</span>
            {mine.map(x => <button key={x.board} className={`chip ${x.board === board ? 'active' : ''}`} onClick={() => setBoard(x.board)}><b>#{x.place}</b> {all.find(b => b.id === x.board)?.label || x.board}</button>)}
          </div>
        )}
        <div className="tabs lb-groups" role="tablist">
          {GROUPS.map(g => <button key={g.id} className={g.id === B.group ? 'active' : ''} onClick={() => pickGroup(g.id)} role="tab" aria-selected={g.id === B.group}>{g.label}</button>)}
        </div>
        {isColl ? (
          <div className="lb-cats" data-news="collections">
            <div className="row-gap lb-chips lb-scroll">
              {cats.map(c => <button key={c} className={`chip ${c === B.cat ? 'active' : ''}`} onClick={() => { const f = all.find(b => b.cat === c && visible(b)); if (f) setBoard(f.id); }}>{c}</button>)}
            </div>
            <select value={board} onChange={e => setBoard(e.target.value)} aria-label="Коллекция">
              {groupBoards.filter(b => b.cat === B.cat).map(b => <option key={b.id} value={b.id}>{b.label}</option>)}
            </select>
            <div className="seg">
              <button className={unit === 'players' ? 'active' : ''} onClick={() => setUnit('players')}>Игроки</button>
              <button className={unit === 'islands' ? 'active' : ''} onClick={() => setUnit('islands')}>Острова</button>
            </div>
          </div>
        ) : (
          <div className="lb-cats">
            <div className="row-gap lb-chips">
              {groupBoards.map(b => <button key={b.id} className={`chip ${b.id === board ? 'active' : ''}`} onClick={() => setBoard(b.id)}>{b.label}</button>)}
            </div>
            {/* На телефоне вместо ряда чипов — список: иначе категории занимают весь первый экран */}
            <select className="lb-pick" value={board} onChange={e => setBoard(e.target.value)} aria-label="Категория">
              {groupBoards.map(b => <option key={b.id} value={b.id}>{b.label}</option>)}
            </select>
          </div>
        )}
        <div className="lb-tools">
          <div className="row-gap">
            {MODES.filter(([id]) => id === 'all' || id === mode || !data?.modes || data.modes[id] > 0).map(([id, label]) => <button key={id} className={`chip ${mode === id ? 'active' : ''}`} onClick={() => setMode(id)}>{label}{data?.modes?.[id] != null && id !== 'all' ? <span className="muted"> {data.modes[id]}</span> : null}</button>)}
          </div>
          <form className="cmp-add" onSubmit={e => { e.preventDefault(); setQuery(find.trim()); }}>
            <input value={find} onChange={e => { setFind(e.target.value); if (!e.target.value.trim()) setQuery(''); }} placeholder="Найти игрока: ник" maxLength={16} spellCheck={false} autoComplete="off" aria-label="Найти игрока в рейтинге" />
            <button className="btn ghost" disabled={!find.trim()}>Найти</button>
          </form>
        </div>
        {data?.board === board && who && (
          meRow
            ? <div className="lb-found small">{meRow.name}: <b>{meRow.place} место</b> из {num(data.total)} в таблице «{B.label}».{' '}
                {meRow.next && <span className="muted">До {meRow.place - 1} места не хватает {coins(meRow.next)} </span>}
                {!rows?.some(r => r.key === meRow.key) || around ? <button type="button" className="linklike" onClick={() => setAround(a => !a)}>{around ? 'К началу таблицы' : 'Показать соседей'}</button> : null}
              </div>
            : query ? <div className="lb-found small muted">{query} пока нет в этой таблице. Открой профиль через поиск ника, и через минуту он появится здесь.</div> : null
        )}
        {err ? <Empty>Не удалось загрузить рейтинг: {err}</Empty>
          : !rows ? <div className="loader"><div className="spinner" /></div>
          : !rows.length ? <Empty>Пока пусто: в этой таблице ещё нет ни одного профиля. Открой любой ник через поиск, и он появится здесь.</Empty>
          : (
            <div className="table-scroll">
              <table className="table lb-table">
                <thead><tr><th>#</th><th>{unit === 'islands' && isColl ? 'Остров' : 'Игрок'}</th><th className="num">{B.col || B.label}</th><th className="num lb-when">Данные</th></tr></thead>
                <tbody>
                  {rows.map(r => row(r))}
                  {meRow && !around && !rows.some(r => r.key === meRow.key) && <>
                    <tr className="lb-gap"><td colSpan={4}>…</td></tr>
                    {row(meRow, '-me')}
                  </>}
                </tbody>
              </table>
            </div>
          )}
        {rows?.length > 0 && !around && data.total > rows.length && (
          <div className="lb-more"><button className="btn ghost" onClick={() => setShown(n => n + PAGE)}>Показать ещё {Math.min(PAGE, data.total - rows.length)}</button> <span className="muted small">показано {rows.length} из {num(data.total)}</span></div>
        )}
        {board === 'networth' && rows?.length > 0 && <p className="muted tiny lb-foot">Стоимость считается по ценам Bazaar и аукциона: предметы, питомцы, мешки, эссенции, монеты и музей. Профили с закрытым API инвентаря в эту таблицу не попадают, их стоимость не узнать.</p>}
        {isColl && unit === 'islands' && rows?.length > 0 && <p className="muted tiny lb-foot">Коллекция в коопе общая: остров стоит одной строкой с суммой всех участников. Названы только участники, чьи профили открывали на сайте.</p>}
        <RemoveNick nick={meRow?.name || query} />
      </Card>
    </>
  );
}
