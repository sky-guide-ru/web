// Раздел «Ключ ИИ» — только владельцу: свой поставщик ИИ с API как у OpenAI для пересказов «Новостей Hypixel».
// Адрес, модель и ключ вводятся здесь, без консоли и .env. Пока поставщик задан, пересказы пишет он, а не ключ Claude сервера.
// Сам ключ сюда не приходит: сервер отдаёт только маску. Связь проверяется бесплатно — списком моделей поставщика.
import { useEffect, useState } from 'react';
import { LOCALE } from '../i18n.js';

const when = t => new Date(t).toLocaleString(LOCALE, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
// Состояние связи: [класс, коротко для плашки, подробно]
export const AI_CHECK = {
  ok: ['ok', 'на связи', 'Ключ принят, модель есть'],
  'no-model': ['bad', 'нет модели', 'Ключ принят, но такой модели у поставщика нет'],
  'bad-key': ['bad', 'ключ не принят', 'Поставщик не принял ключ'],
  down: ['bad', 'не отвечает', 'Поставщик не отвечает'],
};
const send = (method, path = '', body) => fetch(`/api/admin/ai-key${path}`, { method, cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(r.status === 403 ? 'Раздел только для владельца сайта' : j.error || `Ошибка ${r.status}`); return j; });

export default function AiKey() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [form, setForm] = useState({ url: '', model: '', key: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const got = i => { setD(i); setForm(f => ({ url: i.url || f.url, model: i.model || f.model, key: '' })); };
  useEffect(() => { send('GET').then(got).catch(e => setErr(e.message)); }, []);
  const set = k => e => { setForm(f => ({ ...f, [k]: e.target.value })); setMsg(null); };
  const run = (p, text) => { setBusy(true); setMsg(text ? { ok: null, text } : null); p.then(i => { got(i); setMsg(null); }).catch(e => setMsg({ ok: false, text: e.message })).finally(() => setBusy(false)); };

  if (err) return <div className="card warn-card">{err}</div>;
  if (!d) return <div className="muted small"><div className="spinner" /> Проверяю связь…</div>;
  const c = d.check, l = d.lastCall;
  const [cls, pill, long] = !d.set ? ['off', 'не задан', ''] : c ? AI_CHECK[c.state] : ['off', 'ещё не проверен', ''];

  return (
    <div className="db-page hk-page">
      <p className="muted db-sub">Кто пишет пересказы «Новостей Hypixel». Подходит любой поставщик с API как у OpenAI: адрес, модель и ключ вводятся здесь, сайт переключится сразу. Пусто — пишет ключ Claude сервера.</p>

      <section className="card hk-now">
        <div className="hk-top">
          <h3>Поставщик ИИ</h3>
          <span className={`db-pill ${cls}`}>{pill}</span>
        </div>
        {d.set ? (
          <div className="hk-kv">
            <span>Адрес</span><code>{d.url}</code>
            <span>Модель</span><code>{d.model}</code>
            <span>Ключ</span><code>{d.key}</code>
            <span>Введён</span><b>{when(d.savedAt)}</b>
            {c && <><span>Связь</span><b className={cls === 'bad' ? 'neg' : ''}>{long}{c.state === 'ok' ? ` · ответ за ${c.ms} мс` : ''}{c.error ? ` · ${c.error}` : ''} <span className="muted">· проверено {when(c.at)}</span></b></>}
            {c?.like?.length > 0 && <><span>Похожие</span><code>{c.like.join(', ')}</code></>}
            {l && <><span>Пересказ</span><b className={l.ok ? '' : 'neg'}>{l.ok ? `последний получился, ${Math.round(l.ms / 1000)} с` : `последний с ошибкой: ${l.error}`} <span className="muted">· {when(l.at)}</span></b></>}
          </div>
        ) : <p className="muted small">Свой поставщик не задан: пересказы пишет ключ Claude сервера, если он есть.</p>}
        {d.set && (
          <div className="hna-btns">
            <button type="button" disabled={busy} onClick={() => run(send('POST', '/check'), 'Проверяю связь…')}>Проверить связь</button>
            <button type="button" disabled={busy} onClick={() => run(send('DELETE'))}>Убрать</button>
          </div>
        )}
      </section>

      <form className="card hk-new" onSubmit={e => { e.preventDefault(); run(send('PUT', '', form), 'Сохраняю и проверяю связь…'); }}>
        <h3>{d.set ? 'Изменить' : 'Новый поставщик'}</h3>
        <ol className="hk-steps">
          <li>В кабинете поставщика возьми адрес API (обычно кончается на /v1), название модели и ключ.</li>
          <li>Вставь сюда и нажми «Сохранить»: сайт сразу проверит, принят ли ключ и есть ли модель.</li>
        </ol>
        <div className="hk-row"><input type="url" autoComplete="off" spellCheck={false} aria-label="Адрес API" placeholder="https://…/v1" value={form.url} onChange={set('url')} disabled={busy} /></div>
        <div className="hk-row"><input type="text" autoComplete="off" spellCheck={false} aria-label="Модель" placeholder="модель, например gpt-5-mini" value={form.model} onChange={set('model')} disabled={busy} /></div>
        <div className="hk-row">
          <input type="password" autoComplete="off" spellCheck={false} aria-label="Ключ API" placeholder={d.set ? 'новый ключ (пусто — оставить прежний)' : 'ключ API'} value={form.key} onChange={set('key')} disabled={busy} />
          <button type="submit" className="db-pri" disabled={busy || !form.url.trim() || !form.model.trim() || (!d.set && !form.key.trim())}>{busy ? 'Проверяю…' : 'Сохранить'}</button>
        </div>
        {msg && <div className={`db-check ${msg.ok === false ? 'bad' : 'note'}`} role="status" aria-live="polite">{msg.text}</div>}
        <p className="muted small hk-foot">Ключ хранится только на сервере, на страницу он не возвращается. Проверка связи баланс не тратит: сайт спрашивает только список моделей.</p>
      </form>
    </div>
  );
}
