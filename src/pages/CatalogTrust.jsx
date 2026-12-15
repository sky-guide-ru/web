// «Владельцу → Справочник»: насколько можно верить справочнику, споры Hypixel и NEU, поиск вещи, источники.
// Данные — /api/admin/catalog/health, /disputes, /find (api src/catalog.js, расчёт — core catalog/disputes.js); здесь только вид.
// На телефоне — карточки вместо широких таблиц (catalog-trust.css).
import { useEffect, useState } from 'react';
import { LOCALE } from '../i18n.js';
import { Card, Empty } from '../components/ui.jsx';
import { can } from '../api.js';
import './catalog-trust.css';

const num = n => (n == null ? '—' : Number(n).toLocaleString('ru-RU'));
const pct = (n, of) => (of ? `${Math.round((n / of) * 100)}%` : '—');
const date = t => (t ? new Date(t).toLocaleString(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'неизвестно');
const day = t => (t ? new Date(t).toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'неизвестно');
const getJson = url => fetch(url).then(r => r.json().then(j => (r.ok ? j : Promise.reject(new Error(j.error || r.statusText)))));
const STAT = k => String(k).split('_').map(w => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');
const RAR = r => (r ? String(r).replace(/_/g, ' ').toLowerCase().replace(/(^| )\w/g, m => m.toUpperCase()) : '—');
const val = (d, v) => (v == null ? '—' : d.field === 'rarity' ? RAR(v) : String(v).replace('.', ','));
const fieldName = d => (d.field === 'rarity' ? 'Редкость' : STAT(d.stat));

// Группы показателей: подписи говорят, что именно считается, а не «достоверность всего справочника»
const GROUPS = [
  ['source', 'Откуда данные', 'Сколько полей взято из официальных данных игры, а сколько держится только на NEU.'],
  ['gap', 'Подтверждённые пробелы', 'Нет ни способа получения, ни причины, почему его нет.'],
  ['guess', 'Не проверено: подобрано правилом', 'Классификация по признакам вещи, никто её не сверял.'],
  ['fact', 'Сверено', 'Причина взята из фактов, проверенных по вики.'],
  ['na', 'Неприменимо', 'Косметика, мебель и служебные записи. В счёт выше не входят.'],
];

/** Плитки показателей; нажатие открывает список вещей показателя */
export function HealthCard({ h, onFind }) {
  const [open, setOpen] = useState(null);
  const [list, setList] = useState(null);
  useEffect(() => {
    if (!open) return;
    setList(null);
    getJson(`/api/admin/catalog/health/${open}`).then(setList).catch(e => setList({ error: e.message }));
  }, [open]);
  if (!h) return null;
  const m = Object.fromEntries(h.metrics.map(x => [x.key, x]));
  return (
    <Card title="Откуда данные и что не проверено" icon="🩺" news="catalog-health">
      <p className="muted small">Вещей {num(h.total)}, в счёт идут {num(h.applicable)}: без косметики, мебели и служебных записей. Нажмите на показатель, чтобы увидеть вещи.</p>
      {GROUPS.map(([g, title, hint]) => {
        const items = h.metrics.filter(x => x.group === g);
        if (!items.length) return null;
        return (
          <div key={g} className="ct-group">
            <p className="small"><b>{title}</b> <span className="muted">· {hint}</span></p>
            <div className="ct-tiles">
              {items.map(x => (
                <button key={x.key} type="button" className={`ct-tile ct-${g} ${open === x.key ? 'active' : ''}`} onClick={() => setOpen(open === x.key ? null : x.key)} aria-expanded={open === x.key}>
                  <span className="ct-label">{x.label}</span>
                  <span className="ct-value">{num(x.n)}{x.key !== 'not_applicable' && x.of ? <small> из {num(x.of)} · {pct(x.n, x.of)}</small> : null}</span>
                  <span className="ct-hint">{x.hint}</span>
                </button>
              ))}
            </div>
            {open && items.some(x => x.key === open) ? <MetricList m={m[open]} list={list} onFind={onFind} /> : null}
          </div>
        );
      })}
    </Card>
  );
}

function MetricList({ m, list, onFind }) {
  if (!list) return <p className="muted small">Загружаю список…</p>;
  if (list.error) return <p className="small ct-bad">{list.error}</p>;
  return (
    <div className="ct-list">
      <p className="small"><b>{m.label}: {num(list.count)}</b>{list.count > list.items.length ? <span className="muted"> · показаны первые {list.items.length}</span> : null}</p>
      <ul>
        {list.items.map(x => (
          <li key={x.id}><button type="button" className="linklike" onClick={() => onFind?.(x.id)}>{x.name}</button> <span className="muted small">{x.id}{x.detail ? ` · ${x.detail}` : ''}</span></li>
        ))}
      </ul>
    </div>
  );
}

const STATE = { open: ['ждёт решения', 'badge warn'], deferred: ['отложено', 'badge'], decided: ['решено', 'badge'] };
const ACT = { hypixel: 'оставлен Hypixel', neu: 'взят NEU', own: 'своё значение', defer: 'отложено' };
const FILTERS = [['open', 'Ждут решения'], ['deferred', 'Отложенные'], ['decided', 'Решённые'], ['all', 'Все']];

/** Споры Hypixel и NEU: список карточками, раскрытие — даты, ссылки, прошлые значения, патчи, влияние; решения */
export function DisputesCard() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState('open');
  const [open, setOpen] = useState(null);
  const load = () => getJson('/api/admin/catalog/disputes').then(x => { setD(x); setErr(''); }).catch(e => setErr(e.message));
  useEffect(() => { load(); }, []);
  if (err) return <Card title="Споры источников" icon="⚖️"><Empty>{err}</Empty></Card>;
  if (!d) return <Card title="Споры источников" icon="⚖️"><p className="muted">Загружаю…</p></Card>;
  const rows = d.rows.filter(r => filter === 'all' || r.state === filter);
  return (
    <Card title="Споры источников" icon="⚖️" news="catalog-disputes">
      <p className="muted small">Hypixel и NEU по-разному пишут редкость или стат. Пока вы не решите, на сайте значение Hypixel.
        Данные Hypixel от <b>{date(d.dates.hypixel)}</b>, NEU скачан <b>{date(d.dates.neu)}</b>{d.dates.lastPatch ? <>, последний патч — <b>{day(d.dates.lastPatch)}</b></> : null}.</p>
      {d.stale ? <p className="small ct-warn"><b>Данные Hypixel старше последнего патча.</b> Вариант Hypixel может быть устаревшим — сверьте с вики, прежде чем его оставлять.</p> : null}
      <div className="ct-filters" role="tablist">
        {FILTERS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={filter === k} className={`chip ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>{l} · {k === 'all' ? d.rows.length : d.counts[k] || 0}</button>)}
      </div>
      {!rows.length ? <p className="small muted">Здесь пусто.</p> : rows.map(r => (
        <div key={r.key} className="ct-item">
          <button type="button" className="ct-row" onClick={() => setOpen(open === r.key ? null : r.key)} aria-expanded={open === r.key}>
            <span className="ct-name"><b>{r.name}</b> <span className="muted small">{fieldName(r)}</span></span>
            <span className="ct-pair">
              <span><span className="ct-src">Hypixel</span> {val(r, r.hypixel)}</span>
              <span><span className="ct-src">NEU</span> {val(r, r.neu)}</span>
              <span><span className="ct-src">На сайте</span> <b>{val(r, r.now)}</b></span>
            </span>
            <span>{r.patched ? <span className="badge warn" title="После данных Hypixel вышел пост, где названа эта вещь">патч после Hypixel</span> : null} <span className={STATE[r.state][1]}>{r.decision ? ACT[r.decision.act] : STATE[r.state][0]}</span></span>
          </button>
          {open === r.key ? <DisputeDetail k={r.key} onDone={load} /> : null}
        </div>
      ))}
    </Card>
  );
}

function DisputeDetail({ k, onDone }) {
  const [x, setX] = useState(null);
  const [err, setErr] = useState('');
  const [own, setOwn] = useState(false);
  const [form, setForm] = useState({ value: '', reason: '', source: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { getJson(`/api/admin/catalog/disputes/${encodeURIComponent(k)}`).then(setX).catch(e => setErr(e.message)); }, [k]);
  const send = body => {
    setBusy(true); setErr('');
    fetch(`/api/admin/catalog/disputes/${encodeURIComponent(k)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(r => r.json().then(j => (r.ok ? j : Promise.reject(new Error(j.error)))))
      .then(j => { setX(j); setOwn(false); onDone?.(); }).catch(e => setErr(e.message)).finally(() => setBusy(false));
  };
  if (err && !x) return <p className="small ct-bad">{err}</p>;
  if (!x) return <p className="muted small">Загружаю…</p>;
  const mayDecide = can('catalog.review');
  const imp = x.impact || {};
  return (
    <div className="ct-detail">
      <div className="ct-facts">
        <div><span className="ct-src">Hypixel</span> <b>{val(x, x.hypixel)}</b> <span className="muted small">· данные от {date(x.dates.hypixel)}</span></div>
        <div><span className="ct-src">NEU</span> <b>{val(x, x.neu)}</b> <span className="muted small">· скачан {date(x.dates.neu)}{x.dates.neuCommit ? `, коммит ${x.dates.neuCommit}` : ''} · <a href={x.links.neu} target="_blank" rel="noreferrer">файл вещи</a></span></div>
        <div><span className="ct-src">Вики</span> {x.links.wiki ? <a href={x.links.wiki} target="_blank" rel="noreferrer">страница вещи</a> : <span className="muted">ссылки нет</span>} <span className="muted small">· сверьте значение и историю правок страницы</span></div>
        <div><span className="ct-src">Прошлая сборка</span> {x.prev ? <>{val(x, x.prev.value)}{x.prev.neu != null ? <span className="muted small"> · NEU тогда: {val(x, x.prev.neu)}</span> : null}</> : <span className="muted">нет данных</span>}</div>
        <div><span className="ct-src">На сайте</span> <b>{val(x, x.now)}</b> · <a href={`#${x.links.site}`}>карточка в вики сайта</a></div>
      </div>
      {x.patches?.length ? (
        <div className="small"><b>Посты Hypixel о вещи</b>
          <ul className="ct-patches">{x.patches.map(p => <li key={p.id}>{day(Date.parse(p.date))} · {p.source ? <a href={p.source} target="_blank" rel="noreferrer">{p.title}</a> : p.title}{p.patch ? <span className="badge">патч</span> : null}</li>)}</ul>
        </div>
      ) : <p className="small muted">Постов Hypixel, где названа вещь, нет.</p>}
      <p className="small"><b>Что затронет решение</b> <span className="muted">· по графу справочника</span><br />
        {x.stage ? <>Этап вещи: {x.stage}. </> : null}
        Рецептов вещи: {num(imp.recipes)} · она ингредиент в {num(imp.usedIn)} · открывает: {num(imp.unlocks)} · где её дают: {num(imp.obtain)}.
        <span className="muted"> Решение действует сразу. Что оно поменяло в «Что делать», Заработке и гайдах, покажет кнопка «Пересчитать» в блоке «Что изменит сборка»: она сравнит прошлую сборку с нынешней, вместе с решением.</span></p>
      {x.history?.length ? (
        <details className="small"><summary>Правки этого поля ({x.history.length})</summary>
          <ul>{x.history.map(h => <li key={h.at + h.version}>{date(h.at)} · {h.from}{h.summary ? ` · ${h.summary}` : ''}</li>)}</ul>
        </details>
      ) : null}
      {x.decision ? <p className="small">Решение: <b>{ACT[x.decision.act]}</b>{x.decision.value != null ? ` — ${val(x, x.decision.value)}` : ''}{x.decision.reason ? ` · ${x.decision.reason}` : ''} <span className="muted">({date(x.decision.at)})</span></p> : null}
      {mayDecide ? (
        <>
          {/* Все варианты одного веса: интерфейс не подталкивает ни к Hypixel, ни к NEU */}
          {x.stale || x.patched ? <p className="small ct-warn">{x.patched ? 'После данных Hypixel вышел пост, где названа эта вещь.' : 'Данные Hypixel старше последнего патча.'} Значение Hypixel могло устареть: сверьте с вики.</p> : null}
          <div className="ct-btns">
            <button type="button" className="btn small ghost" disabled={busy} onClick={() => send({ act: 'hypixel' })}>Оставить Hypixel ({val(x, x.hypixel)})</button>
            <button type="button" className="btn small ghost" disabled={busy} onClick={() => send({ act: 'neu' })}>Взять NEU ({val(x, x.neu)})</button>
            {can('catalog.facts') ? <button type="button" className="btn small ghost" disabled={busy} onClick={() => setOwn(!own)}>Своё значение…</button> : null}
            <button type="button" className="btn small ghost" disabled={busy} onClick={() => send({ act: 'defer' })}>Отложить</button>
          </div>
          {own ? (
            <form className="ct-own" onSubmit={e => { e.preventDefault(); send({ act: 'own', ...form }); }}>
              <label>Значение<input value={form.value} onChange={e => setForm({ ...form, value: e.target.value })} placeholder={x.field === 'rarity' ? 'например RARE' : 'число'} required /></label>
              <label>Обоснование<input value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} placeholder="почему так: что проверили" required /></label>
              <label>Источник<input value={form.source} onChange={e => setForm({ ...form, source: e.target.value })} placeholder="ссылка на вики, пост или «проверено в игре»" /></label>
              <button type="submit" className="btn small" disabled={busy}>Сохранить</button>
            </form>
          ) : null}
        </>
      ) : <p className="muted small">Решать споры может владелец или роль с правом «Справочник: проверка».</p>}
      {err ? <p className="small ct-bad">{err}</p> : null}
    </div>
  );
}

/** Поиск вещи по id и названию: откуда каждое поле, споры, причина и её основание */
export function ItemSearch({ q: q0 }) {
  const [q, setQ] = useState(q0 || '');
  const [res, setRes] = useState(null);
  useEffect(() => { if (q0) setQ(q0); }, [q0]);
  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) { setRes(null); return undefined; }
    const t = setTimeout(() => getJson(`/api/admin/catalog/find?q=${encodeURIComponent(s)}`).then(j => setRes(j.items)).catch(() => setRes([])), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <Card title="Найти вещь" icon="🔎">
      <input className="ct-search" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="ID или название: BACKWATER_CLOAK, Backwater Cloak, гиперион" aria-label="Найти вещь по ID или названию" />
      {res && !res.length ? <p className="muted small">Ничего не нашлось.</p> : null}
      {(res || []).map(x => (
        <div key={x.id} className="ct-item ct-found">
          <div className="ct-row static">
            <span className="ct-name"><b>{x.name}</b> <span className="muted small">{x.id}</span></span>
            <span className="muted small">{[x.kind, x.rarity && RAR(x.rarity), x.stage && `этап ${x.stage}`, x.in.join(' + ')].filter(Boolean).join(' · ')}</span>
            <a className="small" href={`#/wiki/${encodeURIComponent(x.id)}`}>карточка</a>
          </div>
          <p className="small muted">
            {x.na ? <>Неприменимо: {x.na}. </> : null}
            {x.sources ? <>Способов получения: {x.sources}. </> : x.noSource ? <>Нет способа получения: {x.noSource} ({x.why?.noSource === 'fact' ? 'сверено' : 'подобрано правилом'}). </> : <b>Пробел: нет ни способа, ни причины. </b>}
            Откуда поля: {Object.entries(x.from || {}).map(([f, s]) => `${f} — ${s}`).join(', ') || '—'}.
            {x.alt ? <> <b>Спор:</b> {Object.keys(x.alt).join(', ')}.</> : null}
          </p>
        </div>
      ))}
    </Card>
  );
}

/** Источники: от какого числа данные и что берём */
export function SourcesCard({ d, h }) {
  const dt = h?.dates || {};
  const rows = [
    ['Hypixel API', `данные от ${date(d.hypixel?.updatedAt)}`, d.hypixel?.checkedAt ? `проверка раз в ${d.hypixel.everyMin} мин, последняя ${date(d.hypixel.checkedAt)}` : `проверка раз в ${d.hypixel?.everyMin || 15} мин`, 'вещи, редкость, статы, требования, скиллы, коллекции, мэры, Bingo', 'главный, если данные свежее последнего патча', 'официальные данные игры'],
    ['Факты справочника', 'в коде core', 'файлы *-facts.json, у записей — дата сверки', 'способы получения, этапы, Slayer и то, чего нет в API', 'главный', 'свои'],
    ['NEU-REPO', `скачан ${date(dt.neu)}`, dt.neuCommit ? `коммит ${dt.neuCommit}` : 'архив раз в сутки', 'способности, сет-бонусы, дроп, рецепты, питомцы', 'сверять', 'MIT'],
    ['SkyHanni-REPO', 'при сборке', 'файлы раз в сутки', 'дроп Diana, брони, рыбалки, события, графы островов', 'сверять', 'MIT'],
    ['Вики Hypixel SkyBlock', 'при сборке', 'таблицы раз в сутки', 'таблицы дропа, шансов и мест', 'сверять', 'CC BY-NC-SA 3.0: только некоммерческое'],
  ];
  return (
    <Card title="Источники" icon="🗂">
      <div className="ct-cards">
        {rows.map(([name, at, check, takes, trust, lic]) => (
          <div key={name} className="ct-item">
            <div className="ct-row static"><span className="ct-name"><b>{name}</b></span><span className={trust === 'сверять' ? 'badge warn' : 'badge'}>{trust}</span></div>
            <p className="small">{at} <span className="muted">· {check}</span></p>
            <p className="small muted">Берём: {takes}. Лицензия: {lic}.</p>
          </div>
        ))}
      </div>
    </Card>
  );
}

const KIND = { plan: 'Что делать', roadmap: 'Советы плана', gear: 'Снаряжение', greenhouse: 'Greenhouse', money: 'Заработок', guide: 'Гайд', wiki: 'Вики' };
const CHANGE = { added: 'появилось', removed: 'пропало', changed: 'изменилось' };
const PROBLEM = { impossible: 'Невозможный совет', no_source: 'Недоступная вещь', broken_requirement: 'Нарушенное требование', cycle: 'Требования по кругу', missing: 'Нет в справочнике' };
const FIELD = { card: 'карточка', rarity: 'редкость', stats: 'статы', requires: 'требования', sources: 'способы получения', npcSell: 'цена NPC', noSource: 'причина «нет способа»', stage: 'этап', gameStage: 'этап Hypixel', name: 'название', effects: 'описание', node: 'узел' };
const short = v => { const s = v == null ? '—' : typeof v === 'string' ? v : Array.isArray(v) && v.every(x => typeof x !== 'object') ? v.join(', ') : JSON.stringify(v); return s.length > 90 ? `${s.slice(0, 90)}…` : s; };
const coins = v => (typeof v === 'number' ? `${num(v)}/ч` : v);
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
/** Факт «было → стало» по-человечески: у объекта — только сменившиеся ключи, у списка — что ушло и что пришло */
function factParts(f) {
  const { before: a, after: b } = f;
  if (isObj(a) && isObj(b)) return Object.keys({ ...a, ...b }).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => `${k}: ${short(a[k])} → ${short(b[k])}`);
  if (Array.isArray(a) && Array.isArray(b)) {
    const sa = new Set(a.map(x => JSON.stringify(x))), sb = new Set(b.map(x => JSON.stringify(x)));
    const gone = a.filter(x => !sb.has(JSON.stringify(x))), add = b.filter(x => !sa.has(JSON.stringify(x)));
    return [...gone.map(x => `убрано: ${short(x)}`), ...add.map(x => `добавлено: ${short(x)}`)];
  }
  return [`${short(a)} → ${short(b)}`];
}

function Facts({ list, label }) {
  if (!list?.length) return null;
  return (
    <div className="small"><span className="muted">{label}</span>
      <ul className="ct-patches">{list.map(f => <li key={f.id + f.field}><b>{f.id}</b> · {FIELD[f.field] || f.field}: {factParts(f).join('; ')}</li>)}</ul>
    </div>
  );
}

/** Одинаковые изменения у разных профилей — одной строкой со списком профилей */
function groupBy(rows, key, list) {
  const m = new Map();
  for (const p of rows) for (const c of p[list]) { const k = key(c); if (!m.has(k)) m.set(k, { ...c, who: [] }); if (!m.get(k).who.includes(p.label)) m.get(k).who.push(p.label); }
  return [...m.values()];
}

function Change({ c, all }) {
  return (
    <div className="ct-change">
      <p className="small"><span className="badge">{KIND[c.kind] || c.kind}</span> <b>{c.title}</b> · {CHANGE[c.change]}
        {c.before != null || c.after != null ? <span className="muted"> · {short(coins(c.before))} → {short(coins(c.after))}{c.pct != null ? ` (${c.pct > 0 ? '+' : ''}${c.pct}%)` : ''}</span> : null}
        <br /><span className="muted">{c.who.length === all ? 'у всех профилей' : c.who.join(' · ')}</span></p>
      {c.text ? (c.text.gone.length || c.text.new.length ? (
        <div className="small"><span className="muted">Текст гайда:</span>
          <ul className="ct-patches">{c.text.gone.map(t => <li key={`-${t}`} className="ct-gone">было: {t}</li>)}{c.text.new.map(t => <li key={`+${t}`}>стало: {t}</li>)}</ul>
        </div>
      ) : <p className="small muted">Текст гайда тот же: поменялись ссылки, значки или порядок блоков.</p>) : null}
      {c.explained ? <Facts list={c.because} label="Связано: у вещей этой рекомендации в справочнике поменялось" />
        : <><p className="small ct-warn">Прямой причины у этой рекомендации не нашлось: сдвинулось глубже по графу, проверить вручную.</p><Facts list={c.maybe} label="Что поменялось рядом у вещей этого профиля" /></>}
    </div>
  );
}

/** Что сборка изменила в расчётах сайта: пересчёт контрольных профилей (подтверждено) и, отдельно, оценка по постам Hypixel */
export function ImpactCard() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const load = () => getJson('/api/admin/catalog/impact').then(x => { setD(x); setErr(''); }).catch(e => setErr(e.message));
  useEffect(() => { load(); }, []);
  useEffect(() => { if (!d?.status?.running) return undefined; const t = setInterval(load, 5000); return () => clearInterval(t); }, [d?.status?.running]);
  if (err) return <Card title="Что изменит сборка" icon="🧮"><Empty>{err}</Empty></Card>;
  if (!d) return <Card title="Что изменит сборка" icon="🧮"><p className="muted">Загружаю…</p></Card>;
  const rep = d.report;
  const rerun = () => fetch('/api/admin/catalog/impact/run', { method: 'POST' }).then(r => r.json()).then(j => (j.error ? setErr(j.error) : load())).catch(e => setErr(e.message));
  return (
    <>
      <Card title="Что изменит сборка" icon="🧮" news="catalog-impact" right={can('catalog.rebuild') && d.enabled ? <button type="button" className="btn small ghost" disabled={d.status?.running} onClick={rerun}>{d.status?.running ? 'Считаю…' : 'Пересчитать'}</button> : null}>
        <p className="muted small">Подтверждено пересчётом: шесть закреплённых профилей без имён (новичок, середина, поздний, Ironman, Stranded, Bingo) считаются на прошлой и новой сборке
          с одними ценами, часами и данными NEU. Меняется только справочник, поэтому каждое отличие — от него. Считается в фоне, сайт не ждёт.</p>
        {!d.enabled ? <Empty>Пересчёт профилей не подключён в этой версии сервера.</Empty> : null}
        {d.status?.running ? <p className="small ct-warn">Идёт пересчёт для сборки {d.status.to}, начат {date(d.status.startedAt)}.</p> : null}
        {d.status?.error ? <p className="small ct-bad">Последний пересчёт не удался: {d.status.error}</p> : null}
        {d.enabled && !rep && !d.status?.running ? <p className="small muted">Пересчётов ещё не было: он идёт после каждой новой сборки.</p> : null}
        {rep ? (
          <>
            <p className="small">Сборка <b>{rep.from}</b> → <b>{rep.to}</b> · посчитано {date(rep.at)} за {Math.round(rep.ms / 1000)} с.
              Изменений: <b>{num(rep.total)}</b> · проблем в советах: <b>{num(rep.problems)}</b>{rep.cycles ? <> · циклов в требованиях справочника: <b>{num(rep.cycles)}</b></> : null}</p>
            {rep.sameInputs === false ? <p className="small ct-warn">Прогоны шли на разных входных данных: сравнение неточное.</p> : null}
            {rep.codeChanged ? <p className="small ct-warn">Сборки собраны разными версиями core ({rep.catalogCore?.prev} и {rep.catalogCore?.next}): часть отличий — от кода сборки, а не от данных источников.</p> : null}
            <div className="ct-filters">
              {rep.profiles.map(p => <span key={p.id} className="chip">{p.label}: {p.changes.length ? `изменений ${p.changes.length}` : 'без изменений'}{p.problems.length ? `, проблем ${p.problems.length}` : ''}{p.missing ? ', не посчитан' : ''}</span>)}
            </div>
            {(() => {
              const all = rep.profiles.length;
              const changes = groupBy(rep.profiles, c => `${c.kind}|${c.id}|${c.where || ''}|${c.change}|${JSON.stringify([c.before, c.after])}`, 'changes');
              const problems = groupBy(rep.profiles, q => `${q.kind}|${q.ref}|${q.title}`, 'problems');
              return (
                <>
                  <p className="small"><b>Изменения рекомендаций ({changes.filter(c => c.kind !== 'wiki').length})</b></p>
                  {changes.filter(c => c.kind !== 'wiki').map(c => <Change key={`${c.kind}|${c.id}|${c.where || ''}|${c.change}`} c={c} all={all} />)}
                  {!changes.some(c => c.kind !== 'wiki') ? <p className="small muted">Расчёты «Что делать», Заработка, Greenhouse и гайдов не поменялись.</p> : null}
                  {changes.some(c => c.kind === 'wiki') ? (
                    <details className="small"><summary><b>Вики: поменялись карточки {changes.filter(c => c.kind === 'wiki').length} вещей</b>, которые советуют профилям</summary>
                      {changes.filter(c => c.kind === 'wiki').map(c => <Change key={`wiki|${c.id}`} c={c} all={all} />)}
                    </details>
                  ) : null}
                  <p className="small"><b>Проблемы в советах ({problems.length})</b> <span className="muted">· по новой сборке</span></p>
                  {problems.length ? (
                    <ul className="ct-patches small">{problems.map(q => <li key={`${q.kind}|${q.ref}|${q.title}`}><span className="badge warn">{PROBLEM[q.kind] || q.kind}</span> {q.where}: «{q.title}» — {q.why} <span className="muted">· {q.who.length === all ? 'у всех профилей' : q.who.join(' · ')}</span></li>)}</ul>
                  ) : <p className="small muted">Невозможных советов, недоступных вещей, нарушенных требований и циклов не найдено.</p>}
                  {rep.profiles.some(p => p.missing) ? <p className="small ct-bad">Не посчитаны: {rep.profiles.filter(p => p.missing).map(p => `${p.label} (${rep.errors?.[p.id] || 'ошибка'})`).join('; ')}</p> : null}
                </>
              );
            })()}
          </>
        ) : null}
      </Card>
      <Card title="Оценка по постам Hypixel" icon="📰">
        <p className="muted small">Не пересчёт: вещи, названные в тексте постов. Подсказывает, что проверить, но не доказывает, что расчёты сайта поменялись.</p>
        {!d.mentions?.length ? <p className="small muted">Постов пока нет.</p> : d.mentions.map(m => (
          <div key={m.id} className="ct-item">
            <div className="ct-row static"><span className="ct-name"><b>{m.source ? <a href={m.source} target="_blank" rel="noreferrer">{m.title}</a> : m.title}</b></span><span className="muted small">{day(Date.parse(m.date))} · названо вещей: {m.items.length}</span></div>
            {m.items.length ? <p className="muted small">{m.items.slice(0, 25).map(x => x.name).join(', ')}{m.items.length > 25 ? '…' : ''}</p> : null}
          </div>
        ))}
      </Card>
    </>
  );
}
