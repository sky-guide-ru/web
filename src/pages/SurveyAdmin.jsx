// «Опросы» (только владелец): сколько прошли опрос «Этапы прогресса» и выгрузка ответов (CSV для таблиц, JSON целиком).
// Ответы — со снимком профиля (ступень, уровни, этажи), чтобы делить их на новичков и опытных. Ссылка для игроков — /#/progress-survey.
import { useEffect, useState } from 'react';
import { Card, Empty } from '../components/ui.jsx';

export default function SurveyAdmin() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => { fetch('/api/progress-survey/stats').then(r => r.json()).then(j => (j.error ? setErr(j.error) : setD(j))).catch(e => setErr(e.message)); }, []);
  const link = `${location.origin}${location.pathname}#/progress-survey`;
  const copy = () => navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {});
  return (
    <Card title="Опрос «Этапы прогресса»" icon="📝">
      {err ? <Empty>{err}</Empty> : !d ? <p className="muted">Считаю…</p> : (
        <>
          <div className="pv-admin-total"><b>{d.total}</b> прошли опрос{d.last ? <span className="muted small"> · последний ответ {new Date(d.last).toLocaleString()}</span> : null}</div>
          <div className="pv-admin-tiers">
            {[1, 2, 3, 4].map(t => <span key={t} className="chip">{d.tierNames[t]}: <b>{d.byTier[t]}</b></span>)}
            <span className="chip">RU: <b>{d.byLang.ru}</b></span>
            <span className="chip">EN: <b>{d.byLang.en}</b></span>
          </div>
          <div className="pv-admin-actions">
            <a className="btn" href="/api/progress-survey/results.csv" download>⬇ Скачать CSV</a>
            <a className="btn ghost" href="/api/progress-survey/results.json" download>⬇ Скачать JSON</a>
          </div>
          <p className="muted small">CSV открывается в Excel и Google Таблицах: строка — игрок, сначала его цифры из профиля, потом ответы. Ступень считается по SkyBlock Level: до 100, 100–239, 240–329, 330+.</p>
        </>
      )}
      <div className="pv-admin-link">
        <span className="muted small">Ссылка для игроков:</span> <code>{link}</code> <button type="button" className="chip" onClick={copy}>{copied ? 'Скопировано ✓' : 'Копировать'}</button>
      </div>
    </Card>
  );
}
