// «Новости Hypixel» (только владелец): посты Hypixel о SkyBlock, найденные на вики, и черновики их пересказа.
// Сервер сам находит новый пост и пишет черновик на русском и английском; здесь его читают, правят и публикуют.
// Замечания — то, что автомат не смог сверить с оригиналом (например, число, которого в посте нет).
import { LOCALE } from '../i18n.js';
import { useCallback, useEffect, useState } from 'react';
import { Card, Empty, Tabs } from '../components/ui.jsx';
import { RefsProvider } from '../guides/Rich.jsx';
import { HypixelPost, STAGE } from './HypixelNews.jsx';
import { PostTouched } from './HypixelWatch.jsx';
import { can, me } from '../api.js';

const day = d => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const when = t => (t ? new Date(t).toLocaleString(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const STATUS = { new: 'Ждёт Claude', draft: 'Черновик', published: 'На сайте', skipped: 'Пропущен' };
const statusOf = p => p.retryAt ? 'Ожидает повтора' : p.draftFailures >= 4 && p.status === 'new' ? 'Повторы исчерпаны' : (p.status !== 'published' ? STATUS[p.status] : pendingReview(p) ? `На сайте · правок на проверке: ${pendingReview(p)}` : p.autoPublished ? 'Вышел сам: замечаний нет' : STATUS.published);
// Пост ждёт решения, пока у него черновик или есть правка справочника на проверке (даже если пересказ уже вышел сам).
// Разобранный пост уходит во вкладку «Разобраны» и показывается свёрнутой строкой; открыть можно кнопкой.
const OPEN_REVIEW = new Set(['ready', 'checked', 'unchecked']);
const pendingReview = p => (p.review || []).filter(r => OPEN_REVIEW.has(r.status)).length;
const isTodo = p => p.status === 'new' || p.status === 'draft' || (p.status === 'published' && pendingReview(p) > 0);
const FILTERS = [{ id: 'todo', label: 'Ждут решения' }, { id: 'published', label: 'Разобраны' }, { id: 'skipped', label: 'Пропущены' }];
const send = (method, path, body) => fetch(`/api/admin/hypixel-news${path}`, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
  .then(r => r.json()).then(j => { if (j.error) throw new Error(j.error); return j; });

function PostCard({ p, ai, onChange, folded }) {
  const [open, setOpen] = useState(!folded);
  const [lang, setLang] = useState('ru');
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState({ ru: p.ruText, en: p.enText });
  const [stage, setStage] = useState(p.stage);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { setText({ ru: p.ruText, en: p.enText }); setStage(p.stage); }, [p.ruText, p.enText, p.stage]);
  // Ответ без post (старый сервер на «Принять/Отклонить») карточку не трогает, а не роняет страницу
  const run = (name, fn) => { setBusy(name); setErr(''); fn().then(j => { if (j?.post) onChange(j.post); }).catch(e => setErr(e.message)).finally(() => setBusy('')); };
  const body = lang === 'en' ? p.en : p.ru;
  const reviewed = (p.review || []).filter(r => r.status === 'accepted' || r.status === 'rejected').length;

  if (!open) return (
    <Card className={`hna-post hna-${p.status}`} title={p.srcTitle} right={<span className={`badge${p.status === 'published' && !pendingReview(p) ? '' : ' warn'}`}>{statusOf(p)}</span>}>
      <p className="muted small">
        {day(p.date)}{p.publishedAt ? ` · опубликован ${when(p.publishedAt)}` : ''}{reviewed ? ` · правок разобрано: ${reviewed}` : ''}
      </p>
      <div className="hna-btns"><button type="button" className="btn ghost small" onClick={() => setOpen(true)}>Открыть</button></div>
    </Card>
  );

  return (
    <Card className={`hna-post hna-${p.status}`} title={p.srcTitle} right={<span className={`badge${p.status === 'published' && !pendingReview(p) ? '' : ' warn'}`}>{statusOf(p)}</span>}>
      <p className="muted small">
        {day(p.date)} · <a className="link" href={p.source} target="_blank" rel="noopener noreferrer">оригинал на форуме</a> · оригинал {Math.round(p.chars / 1000)} тыс. знаков
        {p.draftedAt ? ` · черновик ${when(p.draftedAt)}` : ''}{p.publishedAt ? ` · опубликован ${when(p.publishedAt)}` : ''}
      </p>
      {!p.skyblock && <p className="small hna-warn">Похоже, пост не про SkyBlock.</p>}
      {p.error && <div className="small hna-warn">Черновик не получился. {p.retryAt && <>Следующая попытка не раньше {when(p.retryAt)}. </>}<details><summary>Причина</summary>{p.error}</details></div>}
      {p.warnings.length > 0 && (
        <details className="hna-warns" open={p.status !== 'published'}>
          <summary>Проверить перед публикацией: {p.warnings.length}</summary>
          <ul>{p.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </details>
      )}
      {p.ru && (
        <>
          <div className="hna-bar">
            <Tabs tabs={[{ id: 'ru', label: 'Русский' }, { id: 'en', label: 'English' }]} value={lang} onChange={setLang} />
            <label className="small muted">Ярлык{' '}
              <select value={stage} disabled={!can('hnews.edit')} onChange={e => { setStage(e.target.value); run('stage', () => send('PUT', `/${p.id}`, { stage: e.target.value })); }}>
                {Object.entries(STAGE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
          {edit ? (
            <>
              <textarea className="hna-text" rows={16} value={text[lang]} onChange={e => setText({ ...text, [lang]: e.target.value })} spellCheck={false} />
              <p className="muted tiny">Первая строка с «#» — заголовок, затем вступление, строки с «-» — пункты, «##» — раздел. Ссылка на раздел сайта: [текст](guides/taming).</p>
            </>
          ) : body && <HypixelPost p={{ ...body, id: p.id, date: p.date, stage, source: p.source }} open />}
        </>
      )}
      {!edit && <PostTouched t={p.touched} review={p.review} onDecide={can('catalog.review') && ((rid, act) => run('review', () => send('POST', `/${p.id}/review/${encodeURIComponent(rid)}/${act}`)))} />}
      {err && <p className="small hna-warn">{err}</p>}
      <div className="hna-btns">
        {edit ? (
          <>
            <button type="button" className="btn" disabled={!!busy} onClick={() => run('save', () => send('PUT', `/${p.id}`, { ru: text.ru, en: text.en }).then(j => { setEdit(false); return j; }))}>{busy === 'save' ? 'Сохраняю…' : 'Сохранить'}</button>
            <button type="button" className="btn ghost" onClick={() => { setEdit(false); setText({ ru: p.ruText, en: p.enText }); }}>Отмена</button>
          </>
        ) : (
          <>
            {can('hnews.publish') && p.ru && p.status !== 'published' && <button type="button" className="btn" disabled={!!busy} onClick={() => run('publish', () => send('POST', `/${p.id}/publish`))}>{busy === 'publish' ? 'Публикую…' : 'Опубликовать'}</button>}
            {can('hnews.publish') && p.status === 'published' && <button type="button" className="btn ghost" disabled={!!busy} onClick={() => run('unpublish', () => send('POST', `/${p.id}/unpublish`))}>Снять с сайта</button>}
            {can('hnews.edit') && (p.status !== 'published' || can('hnews.publish')) && p.ru && <button type="button" className="btn ghost" disabled={!!busy} onClick={() => setEdit(true)}>Править текст</button>}
            {can('hnews.ai') && (p.status !== 'published' || can('hnews.publish')) && <button type="button" className="btn ghost" disabled={!!busy || !ai} title={ai ? '' : 'Нет ключа Claude на сервере'} onClick={() => run('draft', () => send('POST', `/${p.id}/draft`))}>
              {busy === 'draft' ? 'Пишу, около минуты…' : p.ru ? 'Написать заново' : 'Написать черновик'}
            </button>}
            {can('hnews.publish') && p.status !== 'skipped' && p.status !== 'published' && <button type="button" className="btn ghost" disabled={!!busy} onClick={() => run('skip', () => send('POST', `/${p.id}/skip`))}>Пропустить</button>}
          </>
        )}
      </div>
    </Card>
  );
}

export default function HypixelNewsAdmin() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState('todo');
  const [checking, setChecking] = useState(false);
  const load = useCallback(() => send('GET', '').then(j => { setErr(''); setD(j); }).catch(e => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const check = () => { setChecking(true); send('POST', '/check').then(setD).catch(e => setErr(e.message)).finally(() => setChecking(false)); };
  const setAi = ai => send('PUT', '/ai', { ai }).then(load).catch(e => setErr(e.message));
  const onChange = post => post?.id && setD(x => ({ ...x, posts: x.posts.map(p => (p.id === post.id ? post : p)) }));

  if (!d) return <Card title="Новости Hypixel" icon="📰">{err ? <Empty>{err}</Empty> : <p className="muted">Загружаю…</p>}</Card>;
  const of = f => d.posts.filter(p => (f === 'todo' ? isTodo(p) : !isTodo(p) && p.status === f));
  const list = of(filter);

  return (
    <RefsProvider refs={null}>
      <Card title="Новости Hypixel" icon="📰" right={can('hnews.check') && <button type="button" className="btn" disabled={checking || d.running} onClick={check}>{checking || d.running ? 'Проверяю, до пары минут…' : 'Проверить сейчас'}</button>}>
        <p className="muted small">
          {d.autoPublish
            ? 'Раз в 15 минут сайт проверяет данные Hypixel и новые посты о SkyBlock: при обновлении пересобирает справочник и пишет пересказ. Пересказ без замечаний выходит на сайт сам, посты с замечаниями ждут кнопки «Опубликовать».'
            : 'Сервер раз в 3 часа ищет новые посты Hypixel о SkyBlock и пишет черновик пересказа. На сайт пост попадает только после кнопки «Опубликовать».'}
          {' '}Последняя проверка: {when(d.checkedAt)}.
          {d.reviewedAt ? <> Claude сверил посты со справочником: {when(d.reviewedAt)}.</> : null}
        </p>
        {d.aiMode && me.admin && (
          <div className="hna-btns">
            <span className="small"><b>Кто пишет пересказ:</b></span>
            <button type="button" className={`btn small${d.aiMode === 'key' ? '' : ' ghost'}`} onClick={() => setAi('key')}>Ключ сервера</button>
            <button type="button" className={`btn small${d.aiMode === 'schedule' ? '' : ' ghost'}`} onClick={() => setAi('schedule')}>Claude по расписанию</button>
          </div>
        )}
        {d.aiMode === 'schedule'
          ? <p className="muted small">Ждут Claude: {d.waitingClaude || 0}. Облачный Claude забирает их по расписанию и возвращает пересказ.</p>
          : !d.ai && <p className="small hna-warn">На сервере нет ключа ИИ: посты находятся и ждут пересказа{d.waitingClaude ? ` (${d.waitingClaude})` : ''}. Можно задать свой в разделе <a className="link" href="#/aikey">Ключ ИИ</a> или переключить на «Claude по расписанию».</p>}
        {(err || d.error) && <p className="small hna-warn">Проверка не удалась: {err || d.error.message}</p>}
        <Tabs tabs={FILTERS.map(f => ({ ...f, label: `${f.label} · ${of(f.id).length}` }))} value={filter} onChange={setFilter} />
      </Card>
      {list.length === 0 && <Card><Empty>{filter === 'todo' ? 'Новых постов нет.' : 'Пусто.'}</Empty></Card>}
      {list.map(p => <PostCard key={p.id} p={p} ai={d.ai} onChange={onChange} folded={filter !== 'todo'} />)}
    </RefsProvider>
  );
}
