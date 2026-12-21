// Раздел «Ключ Hypixel» — только владельцу: новый ключ вводится на сайте, без консоли и .env.
// Сервер сначала проверяет ключ запросом к Hypixel, потом сохраняет и сразу переключается на него.
// Сам ключ сюда не приходит: сервер отдаёт только маску (первые и последние 4 знака), дату и срок.
import { useEffect, useState } from 'react';
import { LOCALE } from '../i18n.js';

const KEY_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEALTH = { ok: ['ok', 'работает'], invalid: ['bad', 'не принимается'], unknown: ['off', 'ещё не проверен'] };
const when = t => new Date(t).toLocaleString(LOCALE, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

function left(ms) {
  if (ms <= 0) return 'срок вышел';
  const h = Math.floor(ms / 3600_000);
  if (h >= 48) return `осталось ${Math.floor(h / 24)} дн. ${h % 24} ч`;
  if (h >= 1) return `осталось ${h} ч`;
  return `осталось ${Math.max(1, Math.round(ms / 60_000))} мин`;
}

export default function HypixelKey() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [val, setVal] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text }

  // Автоопрос профилей: по умолчанию выключен (правила Hypixel), профили обновляются при открытии (кэш 10 минут) и кнопкой «Обновить»
  const [poll, setPoll] = useState(null);
  const [pollBusy, setPollBusy] = useState(false);
  const [pollErr, setPollErr] = useState(null);
  useEffect(() => {
    fetch('/api/admin/hypixel-poll', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(setPoll).catch(() => {});
  }, []);
  async function togglePoll() {
    if (!poll || pollBusy) return;
    setPollBusy(true); setPollErr(null);
    try {
      const r = await fetch('/api/admin/hypixel-poll', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ on: !poll.on }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Ошибка ${r.status}`);
      setPoll(j);
    } catch (e) { setPollErr(e.message); } finally { setPollBusy(false); }
  }

  useEffect(() => {
    fetch('/api/admin/hypixel-key', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status === 403 ? 'Раздел только для владельца сайта' : `Ошибка ${r.status}`))))
      .then(setD).catch(e => setErr(e.message));
  }, []);

  const key = val.trim();
  const shapeOk = KEY_RE.test(key);
  async function save(e) {
    e.preventDefault();
    if (!shapeOk || busy) return;
    setBusy(true); setMsg({ ok: null, text: 'Проверяю ключ у Hypixel…' });
    try {
      const r = await fetch('/api/admin/hypixel-key', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Ошибка ${r.status}`);
      setD(j); setVal(''); setMsg({ ok: true, text: j.done || 'Ключ сохранён' });
    } catch (e2) { setMsg({ ok: false, text: e2.message }); } finally { setBusy(false); }
  }

  if (err) return <div className="card warn-card">{err}</div>;
  if (!d) return <div className="muted small"><div className="spinner" /> Читаю ключ…</div>;

  const [hCls, hLabel] = d.set ? (HEALTH[d.health?.state] || HEALTH.unknown) : ['bad', 'не задан'];
  const now = Date.now();
  const soon = d.expiresAt && d.expiresAt - now < 24 * 3600_000;

  return (
    <div className="db-page hk-page">
      <p className="muted db-sub">Новый ключ вводится здесь: сайт проверит его у Hypixel и сразу переключится, без перезапуска и без консоли.</p>

      <section className="card hk-now" data-news="key">
        <div className="hk-top">
          <h3>Ключ на сайте</h3>
          <span className={`db-pill ${hCls}`}>{hLabel}</span>
        </div>
        {d.set ? (
          <div className="hk-kv">
            <span>Ключ</span><code>{d.masked}</code>
            <span>Введён</span><b>{d.since ? when(d.since) : '—'} <span className="muted">· {d.source === 'page' ? 'на этой странице' : 'в файле .env'}</span></b>
            <span>Тип</span><b>{d.type === 'dev' ? 'ключ разработчика (живёт 2 суток)' : d.type === 'production' ? 'ключ приложения (без срока)' : 'станет известен после первого запроса'}</b>
            {d.expiresAt && <><span>Истекает</span><b className={soon ? 'neg' : ''}>примерно {when(d.expiresAt)} <span className={soon ? '' : 'muted'}>· {left(d.expiresAt - now)}</span></b></>}
          </div>
        ) : <p className="muted small">Ключа нет: профили игроков не обновляются, работают только цены.</p>}
        {d.health?.state === 'invalid' && <div className="db-check bad"><b>Hypixel отклоняет ключ:</b> {d.health.error || 'ошибка 403'}. Нужен новый ключ.</div>}
        {d.health?.state !== 'invalid' && soon && <div className="db-check bad">Ключ скоро перестанет работать. Выпусти новый и введи ниже: сайт переключится сразу.</div>}
      </section>

      {poll && (
        <section className="card hk-poll" data-news="poll">
          <div className="hk-top">
            <h3>Автоопрос профилей</h3>
            <span className={`db-pill ${poll.on ? 'bad' : 'ok'}`}>{poll.on ? 'включён' : 'выключен'}</span>
          </div>
          <p className="muted small">
            {poll.on
              ? 'Сайт сам обновляет профили по расписанию: свой — раз в 1–15 минут, открытые чужие — раз в 3–10 минут. Правила Hypixel запрещают такой постоянный опрос.'
              : 'Профиль обновляется, только когда его открывает человек (если данным больше 10 минут), и кнопкой «Обновить» справа вверху (не чаще раза в минуту). Фоновая вкладка и тихие перечитывания страницы в Hypixel не ходят. История и лента пополняются при каждом обновлении.'}
          </p>
          <div className="hk-row">
            <button type="button" className={poll.on ? 'db-pri' : 'btn'} onClick={togglePoll} disabled={pollBusy}>
              {pollBusy ? 'Сохраняю…' : poll.on ? 'Выключить автоопрос' : 'Включить автоопрос'}
            </button>
            {poll.at && <span className="muted small">изменено {when(poll.at)}</span>}
          </div>
          {pollErr && <div className="db-check bad" role="status">{pollErr}</div>}
        </section>
      )}

      <form className="card hk-new" onSubmit={save}>
        <h3>Новый ключ</h3>
        <ol className="hk-steps">
          <li>Открой <a href="https://developer.hypixel.net/dashboard" target="_blank" rel="noreferrer">developer.hypixel.net</a> и нажми <b>Regenerate</b>. Старый ключ сразу перестанет работать, поэтому новый лучше ввести сразу.</li>
          <li>Скопируй ключ и вставь сюда.</li>
        </ol>
        <div className="hk-row">
          <input
            type="text" inputMode="text" autoComplete="off" autoCapitalize="off" spellCheck={false} aria-label="Новый ключ Hypixel"
            placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" value={val} onChange={e => { setVal(e.target.value); setMsg(null); }}
            className={key && !shapeOk ? 'bad' : ''} disabled={busy}
          />
          <button type="submit" className="db-pri" disabled={!shapeOk || busy}>{busy ? 'Проверяю…' : 'Проверить и сохранить'}</button>
        </div>
        {key && !shapeOk && <div className="muted small hk-hint">Ключ выглядит так: 8-4-4-4-12 знаков через дефис.</div>}
        {msg && <div className={`db-check ${msg.ok === true ? 'ok' : msg.ok === false ? 'bad' : 'note'}`} role="status" aria-live="polite">{msg.text}</div>}
        <p className="muted small hk-foot">Ключ хранится только на сервере, на страницу он не возвращается. За сутки до конца ключа разработчика придёт напоминание в тревоги.</p>
      </form>
    </div>
  );
}
