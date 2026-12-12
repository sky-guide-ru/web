// Опрос «Этапы прогресса» (по ссылке /#/progress-survey, в меню нет): опытные игроки и новички рассказывают,
// где в игре этапы, стены и обходы. Ответы — для будущего плана «Что делать».
// Анкета приходит с сервера под ник игрока (GET /api/progress-survey?nick=), отправляется целиком один раз (POST …/submit).
// Пока не отправлено, черновик лежит в браузере (localStorage), чтобы перезагрузка ничего не стёрла.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Card, Empty } from '../components/ui.jsx';
import { Rich } from '../guides/Rich.jsx';
import { me, getView } from '../api.js';

const DRAFT = 'sb-psurvey-draft';
const DONE = 'sb-psurvey-done';
const readDraft = () => { try { return JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch { return null; } };
const writeDraft = d => { try { localStorage.setItem(DRAFT, JSON.stringify(d)); } catch { /* приватный режим */ } };
const isDone = () => { try { return localStorage.getItem(DONE) === '1'; } catch { return false; } };

// Выбор вариантов: один, несколько (до max) или по порядку (ordered — у кнопки номер выбора).
// Подписи — обычным текстом: подсказка по термину внутри кнопки открыла бы карточку предмета вместо выбора
function Opts({ options, value = [], max = 1, ordered, onChange, label }) {
  const multi = max > 1;
  const toggle = id => {
    let o;
    if (value.includes(id)) o = value.filter(x => x !== id);
    else if (!multi) o = [id];
    else o = value.length >= max ? (ordered ? value : [...value.slice(1), id]) : [...value, id];
    onChange(o);
  };
  return (
    <div className="sv-opts pv-opts" role={multi ? 'group' : 'radiogroup'} aria-label={label}>
      {options.map(([id, text]) => {
        const i = value.indexOf(id);
        return (
          <button key={id} type="button" className={`sv-opt${i >= 0 ? ' on' : ''}`} aria-pressed={i >= 0} onClick={() => toggle(id)}>
            {ordered && i >= 0 ? <span className="pv-ord">{i + 1}</span> : <span className={`sv-mark${multi ? ' sq' : ''}`} aria-hidden="true" />}{text}
          </button>
        );
      })}
    </div>
  );
}

// Выбор + поле «Другое», когда выбран вариант other
function Sel({ spec, value, onChange, label }) {
  const o = value?.o || [];
  return (
    <>
      <Opts options={spec.options} value={o} max={spec.max || 1} ordered={spec.ordered} label={label} onChange={x => onChange(x.length ? { ...value, o: x } : null)} />
      {spec.other && o.includes('other') && (
        <input className="sv-other" value={value?.other || ''} maxLength={120} placeholder="Что именно?" aria-label={`Другое: ${label}`} onChange={e => onChange({ ...value, o, other: e.target.value })} />
      )}
    </>
  );
}

function Fields({ fields, value = {}, onChange }) {
  return fields.map(f => {
    if (f.when && value[f.when[0]]?.o?.[0] !== f.when[1]) return null;
    return (
      <div key={f.id} className="pv-field">
        <div className="pv-field-label">{f.label}</div>
        <Sel spec={f} value={value[f.id]} label={f.label} onChange={v => { const x = { ...value }; if (v) x[f.id] = v; else delete x[f.id]; onChange(x); }} />
      </div>
    );
  });
}

function Grid({ q, value = {}, onChange }) {
  const set = (rid, o) => { const x = { ...value }; if (o.length) x[rid] = o; else delete x[rid]; if (x.star && !x[x.star]) delete x.star; onChange(x); };
  return (
    <div className="pv-grid">
      {q.rows.map(([rid, label]) => (
        <div key={rid} className={`pv-row${value[rid] ? ' done' : ''}`}>
          <div className="pv-row-label">
            {q.star && (
              <button type="button" className={`pv-star${value.star === rid ? ' on' : ''}`} aria-pressed={value.star === rid} title="Самое первое" aria-label={`Самое первое: ${label}`}
                onClick={() => onChange({ ...value, [rid]: value[rid] || ['now'], star: value.star === rid ? undefined : rid })}>★</button>
            )}
            {label}
          </div>
          <Opts options={q.cols} value={value[rid] || []} max={q.max || 1} label={label} onChange={o => set(rid, o)} />
        </div>
      ))}
    </div>
  );
}

// Есть ли в ответе хоть что-то (во вложенных полях формы тоже)
const filled = v => (Array.isArray(v) ? v.length > 0 : v && typeof v === 'object' ? Object.values(v).some(filled) : v != null && String(v).trim() !== '');

function Question({ q, n, value, onChange }) {
  return (
    <div className={`sv-q${filled(value) ? ' done' : ''}`}>
      <div className="sv-q-head">
        <span className="sv-n">{n}</span>
        <div className="sv-q-text"><Rich text={q.text} />{q.hint && <span className="muted small"> · {q.hint}</span>}</div>
      </div>
      <div className="pv-body">
        {q.profile && (
          <div className="pv-profile">
            <b>{q.profile.title}</b>
            <ul>{q.profile.lines.map(l => <li key={l}><Rich text={l} /></li>)}</ul>
          </div>
        )}
        {q.type === 'text' && <textarea className="sv-other pv-text" rows={3} maxLength={600} value={value || ''} onChange={e => onChange(e.target.value)} placeholder="Свободный ответ (можно пропустить)" aria-label={q.text} />}
        {(q.type === 'one' || q.type === 'multi') && <Sel spec={{ ...q, max: q.type === 'one' ? 1 : q.max }} value={value} label={q.text} onChange={onChange} />}
        {q.type === 'grid' && <Grid q={q} value={value} onChange={onChange} />}
        {q.type === 'form' && !q.rows && <Fields fields={q.fields} value={value} onChange={onChange} />}
        {q.type === 'form' && q.rows && q.rows.map(([rid, label]) => (
          <div key={rid} className="pv-form-row">
            <div className="pv-form-head">{label}</div>
            <Fields fields={q.fields} value={value?.[rid]} onChange={v => onChange({ ...(value || {}), [rid]: v })} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Start({ onStart, busy, err }) {
  const [nick, setNick] = useState(() => me.name || getView()?.player || readDraft()?.nick || '');
  return (
    <Card className="sv-hero">
      <h2>Этапы прогресса в SkyBlock</h2>
      <p>Помоги сделать план «Что делать» умнее. 6 коротких экранов, примерно 8 минут. Отвечай по своему опыту; если до чего-то не дошёл, так и отметь, это тоже полезно. Любой вопрос можно пропустить.</p>
      <p className="muted small">Уровни и снаряжение подтянутся сами по нику: по ним ответы новичков и опытных игроков считаются отдельно. Пройти опрос можно один раз.</p>
      <form className="pv-start" onSubmit={e => { e.preventDefault(); if (nick.trim()) onStart(nick.trim()); }}>
        <input className="sv-other pv-nick" value={nick} maxLength={16} onChange={e => setNick(e.target.value)} placeholder="Ник в Minecraft" aria-label="Ник в Minecraft" autoComplete="nickname" />
        <button className="btn" disabled={busy || !nick.trim()}>{busy ? 'Загружаю профиль…' : 'Начать'}</button>
      </form>
      {err && <p className="pv-err">{err}</p>}
    </Card>
  );
}

function Thanks({ again }) {
  return (
    <Card className="sv-hero">
      <h2>{again ? 'Опрос уже пройден' : 'Спасибо!'}</h2>
      <p>{again ? 'С этого ника или браузера ответы уже пришли. Пройти опрос можно один раз.' : 'Ответы отправлены. Они помогут плану «Что делать» точнее вести игроков по этапам.'}</p>
      <a className="btn" href="#/roadmap">К плану «Что делать»</a>
    </Card>
  );
}

export default function ProgressSurvey() {
  const [d, setD] = useState(null); // ответ сервера с анкетой
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(isDone() ? 'again' : '');
  const [answers, setAnswers] = useState({});
  const [tab, setTab] = useState(0);
  const started = useRef(0);
  const top = useRef(null);
  const [off, setOff] = useState(false); // владелец выключил опрос на «Сервере» → «Опросы»

  // Уже проходил с этого браузера — сразу спасибо (сервер проверит и сам)
  useEffect(() => {
    if (done) return;
    fetch('/api/progress-survey').then(r => r.json()).then(j => { if (j.off) setOff(true); else if (j.done) setDone('again'); }).catch(() => {});
  }, []);

  const start = async nick => {
    setBusy(true); setErr('');
    try {
      const r = await fetch(`/api/progress-survey?nick=${encodeURIComponent(nick)}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Ошибка ${r.status}`);
      if (j.off) { setOff(true); return; }
      if (j.done) { setDone('again'); return; }
      const draft = readDraft();
      const same = draft?.nick?.toLowerCase() === j.nick.toLowerCase();
      setAnswers(same ? draft.answers || {} : {});
      started.current = same && draft.started ? draft.started : Date.now();
      setTab(0);
      setD(j);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const setAnswer = (qid, v) => setAnswers(a => {
    const x = { ...a };
    if (filled(v)) x[qid] = v; else delete x[qid];
    writeDraft({ nick: d.nick, started: started.current, answers: x });
    return x;
  });

  const screens = d?.form?.screens || [];
  const total = useMemo(() => screens.reduce((s, sc) => s + sc.questions.length, 0), [screens]);
  const answered = screens.reduce((s, sc) => s + sc.questions.filter(q => filled(answers[q.id])).length, 0);

  const submit = async () => {
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/progress-survey/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nick: d.nick, answers, seconds: Math.round((Date.now() - started.current) / 1000) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok && !j.done) throw new Error(j.error || `Ошибка ${r.status}`);
      try { localStorage.setItem(DONE, '1'); localStorage.removeItem(DRAFT); } catch { /* приватный режим */ }
      setDone(j.done ? 'again' : 'ok');
      scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  if (off && done !== 'ok') return <div className="survey"><div className="card"><p>Этот опрос сейчас закрыт.</p></div></div>;
  if (done) return <div className="survey"><Thanks again={done === 'again'} /></div>;
  if (!d) return <div className="survey"><Start onStart={start} busy={busy} err={err} /></div>;
  if (!screens.length) return <Card title="Опрос"><Empty>Не удалось загрузить вопросы.</Empty></Card>;

  const sc = screens[tab];
  let n = screens.slice(0, tab).reduce((s, x) => s + x.questions.length, 0);
  const go = i => { setTab(i); top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const last = tab === screens.length - 1;

  return (
    <div className="survey" ref={top}>
      <Card className="sv-hero">
        <h2>Этапы прогресса в SkyBlock</h2>
        <p className="muted small">
          Ник <b>{d.nick}</b>{d.me ? ` · SkyBlock Level ${d.me.sb} · Catacombs ${d.me.cata}` : ' · профиль не загрузился, вопросы без подстройки'}
        </p>
        <div className="sv-progress">
          <div className="goal" style={{ '--g': 'var(--accent)' }}><span className="goal-label">Ответы</span><span className="goal-bar"><i style={{ width: `${Math.max(2, answered / total * 100)}%` }} /></span><b>{answered} / {total}</b></div>
        </div>
      </Card>
      <nav className="sv-tabs" aria-label="Экраны опроса">
        {screens.map((x, i) => {
          const k = x.questions.filter(q => filled(answers[q.id])).length;
          return (
            <button key={x.id} type="button" className={`sv-tab${i === tab ? ' on' : ''}${k === x.questions.length ? ' full' : ''}`} onClick={() => go(i)} aria-current={i === tab ? 'step' : undefined}>
              <span aria-hidden="true">{x.icon}</span> {x.title} <span className="sv-tab-n">{k}/{x.questions.length}</span>
            </button>
          );
        })}
      </nav>
      <Card title={`${sc.icon} ${sc.title}`}>
        <div className="sv-list">
          {sc.questions.map(q => <Question key={q.id} q={q} n={++n} value={answers[q.id]} onChange={v => setAnswer(q.id, v)} />)}
        </div>
        <div className="sv-nav">
          {tab > 0 ? <button type="button" className="btn ghost" onClick={() => go(tab - 1)}>← {screens[tab - 1].title}</button> : <span />}
          {!last
            ? <button type="button" className="btn" onClick={() => go(tab + 1)}>{screens[tab + 1].title} →</button>
            : <button type="button" className="btn" disabled={busy || answered < 5} onClick={submit}>{busy ? 'Отправляю…' : 'Отправить ответы'}</button>}
        </div>
        {last && answered < 5 && <p className="muted small">Нужно ответить хотя бы на 5 вопросов.</p>}
        {last && <p className="muted small">После отправки поменять ответы нельзя.</p>}
        {err && <p className="pv-err">{err}</p>}
      </Card>
    </div>
  );
}
