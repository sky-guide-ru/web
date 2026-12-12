// «Опросы» (раздел на «Сервере»): оба опроса сайта в одном месте. У каждого — выключатель и его ответы.
// Выключенный опрос игроки не видят: ни кнопки «Опрос», ни приглашения; ответы остаются.
// «Этапы прогресса» — /#/progress-survey, ответы со снимком профиля; «Каким быть советчику» — кнопка «Опрос» внизу слева.
import { lazy, Suspense, useEffect, useState } from 'react';
import { Card, Empty } from '../components/ui.jsx';
import { me, can } from '../api.js';
import { chunk } from '../update.js';

const AdvisorResults = lazy(chunk(() => import('./Survey.jsx').then(m => ({ default: m.Results }))));

const send = body => fetch('/api/admin/surveys', { method: body ? 'PUT' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
  .then(r => r.json()).then(j => { if (j.error) throw new Error(j.error); return j; });

function ProgressResults() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => { fetch('/api/progress-survey/stats').then(r => r.json()).then(j => (j.error ? setErr(j.error) : setD(j))).catch(e => setErr(e.message)); }, []);
  const link = `${location.origin}${location.pathname}#/progress-survey`;
  const copy = () => navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {});
  return (
    <>
      {err ? <Empty>{err}</Empty> : !d ? <p className="muted">Считаю…</p> : (
        <>
          <div className="pv-admin-total"><b>{d.total}</b> прошли опрос{d.last ? <span className="muted small"> · последний ответ {new Date(d.last).toLocaleString()}</span> : null}</div>
          <div className="pv-admin-tiers">
            {[1, 2, 3, 4].map(t => <span key={t} className="chip">{d.tierNames[t]}: <b>{d.byTier[t]}</b></span>)}
            <span className="chip">RU: <b>{d.byLang.ru}</b></span>
            <span className="chip">EN: <b>{d.byLang.en}</b></span>
          </div>
          {can('surveys.export') && <><div className="pv-admin-actions">
            <a className="btn" href="/api/progress-survey/results.csv" download>⬇ Скачать CSV</a>
            <a className="btn ghost" href="/api/progress-survey/results.json" download>⬇ Скачать JSON</a>
          </div>
          <p className="muted small">CSV открывается в Excel и Google Таблицах: строка — игрок, сначала его цифры из профиля, потом ответы. Ступень считается по SkyBlock Level: до 100, 100–239, 240–329, 330+.</p></>}
        </>
      )}
      <div className="pv-admin-link">
        <span className="muted small">Ссылка для игроков:</span> <code>{link}</code> <button type="button" className="chip" onClick={copy}>{copied ? 'Скопировано ✓' : 'Копировать'}</button>
      </div>
    </>
  );
}

const RESULTS = { progress: ProgressResults, advisor: () => <Suspense fallback={<p className="muted">Считаю…</p>}><AdvisorResults /></Suspense> };

export default function SurveyAdmin() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState('progress');
  const [busy, setBusy] = useState('');
  useEffect(() => { send().then(setD).catch(e => setErr(e.message)); }, []);
  const manage = can('surveys.toggle');
  const toggle = (id, on) => { setBusy(id); setErr(''); send({ id, on }).then(setD).catch(e => setErr(e.message)).finally(() => setBusy('')); };
  if (!d) return <Card title="Опросы" icon="📝">{err ? <Empty>{err}</Empty> : <p className="muted">Загружаю…</p>}</Card>;
  const cur = d.surveys.find(s => s.id === open) || d.surveys[0];
  const R = RESULTS[cur.id];
  return (
    <div className="sva-page">
      <Card title="Опросы" icon="📝">
        <p className="muted small">Выключенный опрос игроки не видят: ни кнопки, ни приглашения. Ответы остаются.</p>
        <div className="sva-list">
          {d.surveys.map(s => (
            <div key={s.id} className={`sva-row${s.id === cur.id ? ' active' : ''}`}>
              <button type="button" className="sva-main" onClick={() => setOpen(s.id)} aria-pressed={s.id === cur.id}>
                <b>{s.title}</b>
                <span className="muted small">{s.where} · ответов: {s.count}</span>
              </button>
              <span className={`badge${s.on ? '' : ' warn'}`}>{s.on ? 'Идёт' : 'Выключен'}</span>
              {manage && <button type="button" className="db-sw" role="switch" aria-checked={s.on} aria-label={`${s.title}: ${s.on ? 'выключить' : 'включить'}`} disabled={busy === s.id} onClick={() => toggle(s.id, !s.on)} />}
            </div>
          ))}
        </div>
        {err && <p className="neg small">{err}</p>}
      </Card>
      <Card title={`Ответы: ${cur.title}`}><R /></Card>
    </div>
  );
}
