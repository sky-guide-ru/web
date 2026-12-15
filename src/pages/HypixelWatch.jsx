// Слежение справочника за Hypixel (страницы «Владельцу»): что затронул пост Hypixel, сверка Claude и правки на проверке.
// Hypixel — достоверный источник: его данные идут на сайт сразу. Правки из NEU, SkyHanni и вики ждут проверки Claude
// и «Принять» владельца; при споре с Hypixel остаётся вариант Hypixel. Данные — с сервера, здесь только вид.
// Вёрстка — как у соседних блоков «Справочника»: Card, заголовки «p.small b», чипы pv-admin-tiers, таблица table-scroll.
// Кнопки «Принять/Отклонить» — право catalog.review (api#240: когда там появится can(), показывать по can('catalog.review')).
import { useMemo, useState } from 'react';
import { Card } from '../components/ui.jsx';
import './catalog-watch.css';

// Состояние правки: текст и метка (badge warn — ждёт решения, badge — готово, без метки — просто пояснение)
const KIND = {
  ok: ['совпадает', 'badge'], applied: ['применено', 'badge'], checked: ['Claude: верно', 'badge warn'], ready: ['правка готова', 'badge warn'],
  unchecked: ['не проверено', 'badge warn'], conflict: ['спор, остаётся Hypixel', ''], wait: ['ждёт Claude', ''], hypixel: ['ждёт Hypixel', ''],
  post: ['пост Hypixel', ''], wikiEdit: ['вики изменилась', ''], accepted: ['принято', 'badge'], rejected: ['отклонено', ''],
};
const FROM = { neu: 'NEU', skyhanni: 'SkyHanni', wiki: 'вики', hypixel: 'Hypixel', post: 'пост Hypixel' };
const DECIDE = new Set(['ready', 'checked', 'unchecked']);

function State({ s }) {
  const [text, cls] = KIND[s] || [s, ''];
  return cls ? <span className={cls} style={{ whiteSpace: 'nowrap' }}>{text}</span> : <span className="muted small">{text}</span>;
}

/** Таблица правок: что, откуда, состояние и «Принять/Отклонить» */
export function ReviewTable({ list, onDecide }) {
  return (
    <div className="table-scroll">
      <table className="table">
        <thead><tr><th>Что</th><th>Откуда</th><th>Состояние</th>{onDecide ? <th /> : null}</tr></thead>
        <tbody>
          {list.map(r => (
            <tr key={r.id || r.title}>
              <td>{r.title}{r.text ? <div className="muted small">{r.text}</div> : null}</td>
              <td className="muted small">{String(r.from || '').split('+').map(f => FROM[f] || f).join(' + ')}</td>
              <td><State s={r.status} /></td>
              {onDecide ? (
                <td>{DECIDE.has(r.status) ? (
                  <span style={{ display: 'inline-flex', gap: 6 }}>
                    <button type="button" className="btn small" onClick={() => onDecide(r.id, 'accept')}>Принять</button>
                    <button type="button" className="btn ghost small" onClick={() => onDecide(r.id, 'reject')}>Отклонить</button>
                  </span>
                ) : null}</td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Под пересказом поста: что из поста есть в справочнике, чего нет, какие гайды задевает, и сверка Claude */
export function PostTouched({ t, review, onDecide }) {
  if (!t) return null;
  return (
    <>
      <p className="small"><b>Есть в справочнике: {t.have.length}</b></p>
      <div className="pv-admin-tiers">{t.have.map(x => <a key={x.id} className="chip have" href={`#/wiki/${encodeURIComponent(x.id)}`}>{x.name}</a>)}</div>
      {t.missing.length > 0 && (
        <>
          <p className="small"><b>Нет в справочнике: {t.missing.length}</b> <span className="muted">· появится, когда Hypixel добавит в свои данные</span></p>
          <div className="pv-admin-tiers">{t.missing.map(n => <span key={n} className="chip">{n}</span>)}</div>
        </>
      )}
      {t.guides.length > 0 && (
        <>
          <p className="small"><b>Гайды и разделы</b></p>
          <div className="pv-admin-tiers">{t.guides.map(g => <a key={g.href} className="chip" href={`#/${g.href}`}>{g.title}</a>)}</div>
        </>
      )}
      {review?.length > 0 && (
        <>
          <p className="small"><b>Сверка Claude</b></p>
          <ReviewTable list={review} onDecide={onDecide} />
        </>
      )}
    </>
  );
}

// Категории правки (core catalog/watch-diff.js): подозрительные и критические — первыми
const CATS = [['suspicious', 'Подозрительные', 'не принимаются сами: битый, обрезанный текст или данные пропали'], ['critical', 'Критические', 'статы, способности, требования, числа'],
  ['significant', 'Значимые', 'описание механики'], ['cosmetic', 'Косметические', 'служебные строки и оформление']];
const CAT_ONE = { suspicious: 'подозрительная', critical: 'критическая', significant: 'значимая', cosmetic: 'косметическая' };
const STATUS = [['wait', 'Ждут решения'], ['all', 'Все'], ['unchecked', 'Не проверено'], ['checked', 'Claude: верно'], ['conflict', 'Спор'], ['accepted', 'Принято'], ['rejected', 'Отклонено']];
const PAGE = 40;
const rank = r => { const i = CATS.findIndex(c => c[0] === r.category); return i < 0 ? CATS.length : i; };

/** Строка «Было» или «Стало» с подсветкой изменённых слов */
function Words({ words, side }) {
  const skip = side === 'before' ? 'add' : 'del';
  const mark = side === 'before' ? 'del' : 'add';
  return words.filter(w => w.t !== skip).map((w, i) => (w.t === mark ? <mark key={i} className={`cw-${mark}`}>{w.s}</mark> : <span key={i}>{w.s}</span>));
}

/** Одна часть правки: путь («способность «Wither Impact» · описание») и «Было → Стало» */
function Op({ o }) {
  const path = o.path?.length ? o.path.join(' · ') : null;
  return (
    <div className="cw-op">
      {path ? <div className="cw-path">{path}{o.op === 'added' ? ' · добавлено' : o.op === 'removed' ? ' · убрано' : o.op === 'moved' ? ' · другой порядок' : ''}</div> : null}
      {o.op === 'moved' ? null : (
        <div className="cw-pair">
          {o.op !== 'added' ? <div className="cw-line"><span className="cw-lbl">Было</span><span className="cw-val">{o.words ? <Words words={o.words} side="before" /> : <mark className="cw-del">{o.before}</mark>}</span></div> : null}
          {o.op !== 'removed' ? <div className="cw-line"><span className="cw-lbl">Стало</span><span className="cw-val">{o.words ? <Words words={o.words} side="after" /> : <mark className="cw-add">{o.after}</mark>}</span></div> : null}
        </div>
      )}
    </div>
  );
}

/** Полные исходные данные правки: значения целиком, карточка вещи сейчас, ссылка на источник */
function Raw({ id }) {
  const [d, setD] = useState(null);
  const load = e => {
    if (!e.currentTarget.open || (d && !d.error)) return;
    fetch(`/api/admin/catalog/review/${encodeURIComponent(id)}`).then(r => r.json()).then(setD).catch(err => setD({ error: String(err) }));
  };
  const pre = v => <pre className="cw-pre">{JSON.stringify(v, null, 2)}</pre>;
  return (
    <details className="cw-raw" onToggle={load}>
      <summary className="small">Полные данные</summary>
      {!d ? <p className="muted small">Загрузка…</p> : d.error ? <p className="red small">{d.error}</p> : (
        <>
          <div className="cw-raw-cols">
            <div><p className="small"><b>Было</b></p>{pre(d.before)}</div>
            <div><p className="small"><b>Стало</b></p>{pre(d.after)}</div>
          </div>
          <p className="small">
            <a href={`#/wiki/${encodeURIComponent(d.id)}`}>Карточка в вики</a>
            {d.source ? <> · <a href={d.source} target="_blank" rel="noreferrer">Источник ({FROM[d.from] || d.from})</a></> : null}
          </p>
          <details><summary className="small">Карточка вещи в справочнике сейчас</summary>{pre(d.card)}</details>
        </>
      )}
    </details>
  );
}

/** Правка: что, категория, откуда, состояние, почему, «Было → Стало», полные данные, «Принять/Отклонить» */
function Change({ r, onDecide, rejectOnly }) {
  return (
    <div className={`cw-item cw-${r.category || 'none'}`}>
      <div className="cw-head">
        <b className="cw-title">{r.title}</b>
        <span className="cw-tags">
          {r.category ? <span className={`badge cw-cat-${r.category}`}>{CAT_ONE[r.category]}</span> : null}
          <span className="muted small">{String(r.from || '').split('+').map(f => FROM[f] || f).join(' + ')}</span>
          <State s={r.status} />
        </span>
      </div>
      {r.reasons?.length ? <div className="cw-why small">{r.reasons.join(' · ')}</div> : null}
      {r.diff?.length ? r.diff.map((o, i) => <Op key={i} o={o} />) : <div className="muted small">{r.text}</div>}
      {r.more ? <div className="muted small">и ещё {r.more} — в «Полных данных»</div> : null}
      {/Claude:/.test(r.text || '') ? <div className="muted small">{r.text.slice(r.text.indexOf('Claude:'))}</div> : null}
      <div className="cw-foot">
        <Raw id={r.id} />
        {onDecide && rejectOnly && r.status === 'applied' ? (
          <span className="cw-btns"><button type="button" className="btn ghost small" title="Вернуть прежнее значение" onClick={() => onDecide(r.id, 'reject')}>Отклонить</button></span>
        ) : onDecide && DECIDE.has(r.status) ? (
          <span className="cw-btns">
            <button type="button" className="btn small" onClick={() => onDecide(r.id, 'accept')}>Принять</button>
            <button type="button" className="btn ghost small" onClick={() => onDecide(r.id, 'reject')}>Отклонить</button>
          </span>
        ) : null}
      </div>
    </div>
  );
}

function List({ list, onDecide, rejectOnly }) {
  const [n, setN] = useState(PAGE);
  if (!list.length) return <p className="muted small">Ничего нет.</p>;
  return (
    <>
      {list.slice(0, n).map(r => <Change key={r.id} r={r} onDecide={onDecide} rejectOnly={rejectOnly} />)}
      {list.length > n ? <button type="button" className="btn ghost small" onClick={() => setN(n + PAGE)}>Показать ещё {Math.min(PAGE, list.length - n)} из {list.length - n}</button> : null}
    </>
  );
}

/** Фильтры очереди: категория, источник, состояние, вещь */
function useFilter(list) {
  const [cat, setCat] = useState('all'), [src, setSrc] = useState('all'), [st, setSt] = useState('wait'), [q, setQ] = useState('');
  const out = useMemo(() => {
    const t = q.trim().toLowerCase();
    return list.filter(r => (cat === 'all' || r.category === cat) && (src === 'all' || String(r.from || '').split('+').includes(src))
      && (st === 'all' || (st === 'wait' ? DECIDE.has(r.status) : r.status === st))
      && (!t || r.title.toLowerCase().includes(t) || String(r.item || r.id).toLowerCase().includes(t)))
      .sort((a, b) => rank(a) - rank(b));
  }, [list, cat, src, st, q]);
  const sources = [...new Set(list.flatMap(r => String(r.from || '').split('+')).filter(Boolean))];
  const counts = list.reduce((m, r) => { m[r.category] = (m[r.category] || 0) + 1; return m; }, {});
  const bar = (
    <div className="cw-filters">
      <div className="chips" role="tablist" aria-label="Категория">
        <button type="button" role="tab" aria-selected={cat === 'all'} className={`chip ${cat === 'all' ? 'active' : ''}`} onClick={() => setCat('all')}>Все · {list.length}</button>
        {CATS.filter(([k]) => counts[k]).map(([k, name, hint]) => (
          <button key={k} type="button" role="tab" aria-selected={cat === k} title={hint} className={`chip cw-chip-${k} ${cat === k ? 'active' : ''}`} onClick={() => setCat(k)}>{name} · {counts[k]}</button>
        ))}
      </div>
      <div className="cw-selects">
        <select aria-label="Источник" value={src} onChange={e => setSrc(e.target.value)}>
          <option value="all">Все источники</option>
          {sources.map(f => <option key={f} value={f}>{FROM[f] || f}</option>)}
        </select>
        <select aria-label="Состояние" value={st} onChange={e => setSt(e.target.value)}>{STATUS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <input type="search" placeholder="Вещь: название или id" aria-label="Вещь" value={q} onChange={e => setQ(e.target.value)} />
      </div>
    </div>
  );
  return { list: out, bar };
}

/** «Справочник»: изменения сборки по источникам и гайды, которые стоит перечитать */
export function CatalogWatch({ w, onDecide, onAcceptGuard }) {
  const queue = useFilter(w?.other || []);
  const [guardMsg, setGuardMsg] = useState(null);
  if (!w) return null;
  const cosmetic = w.cosmetic || [];
  return (
    <>
      <Card title="Изменения с прошлой сборки" icon="🔄">
        {w.guard ? <p className="small cw-guard"><b>Последняя сборка отклонена защитой</b> ({w.guard.reasons.join('; ')}). Сайт работает на прошлой версии справочника, источники проверяются дальше.
          {w.guard.accepted ? <> <span className="muted">Сборка принята, пересобирается.</span></>
            : onAcceptGuard ? <> <button type="button" className="btn small" title="Если Hypixel и правда убрал эти вещи: следующая сборка пройдёт, пропавшие вещи придут на проверку по одной" onClick={() => onAcceptGuard(w.guard.hash).then(setGuardMsg)}>Принять сборку</button></> : null}
          {guardMsg ? <> <b>{guardMsg}</b></> : null}</p> : null}
        {w.graph?.added && (w.graph.lost.edges + w.graph.added.edges + w.graph.lost.sources + w.graph.added.sources) > 0 ? <p className="muted small">Связи графа: −{w.graph.lost.edges} / +{w.graph.added.edges} · способы получения: −{w.graph.lost.sources} / +{w.graph.added.sources}</p> : null}
        <p className="small"><b>На проверке: {w.pending}</b> <span className="muted">· из NEU, SkyHanni, вики и подозрительное из Hypixel</span></p>
        <p className="muted small">Пока правка не подтверждена, на сайте остаётся прежнее значение. Если источник спорит с Hypixel, остаётся вариант Hypixel. Подозрительные правки сами не входят никогда.</p>
        {queue.bar}
        <List list={queue.list} onDecide={onDecide} />
        <details className="cw-more">
          <summary className="small"><b>Из Hypixel: уже на сайте · {w.hypixel.length}</b></summary>
          <List list={w.hypixel} />
        </details>
        {w.code?.length > 0 && (
          <details className="cw-more">
            <summary className="small"><b>От новой версии core: уже на сайте · {w.code.length}</b> <span className="muted">· данные источников не менялись, правку сделал код, проверенный в PR</span></summary>
            <List list={w.code} />
          </details>
        )}
        {cosmetic.length > 0 && (
          <details className="cw-more">
            <summary className="small"><b>Косметические: уже на сайте · {cosmetic.length}</b> <span className="muted">· служебные строки лора, пробелы, порядок — смысл не меняется</span></summary>
            <p className="muted small">Если правка всё же меняет смысл — «Отклонить» вернёт прежнее значение.</p>
            <List list={cosmetic} onDecide={onDecide} rejectOnly />
          </details>
        )}
      </Card>
      {w.reread?.length > 0 && (
        <Card title="Гайды перечитать" icon="📖">
          <p className="muted small">Гайд попадает сюда, если его затронул пост Hypixel или на официальной вики изменилась страница, на которой он держится.</p>
          <ReviewTable list={w.reread} />
        </Card>
      )}
    </>
  );
}
