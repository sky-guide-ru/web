import DiscordLoginSettings from '../components/DiscordLoginSettings.jsx';
// Раздел «Discord-бот» — только владельцу: каналы, роли и включение функций бота без консоли и .env.
// Списки каналов и ролей бот берёт с сервера Discord сам; каждая правка сохраняется и действует сразу.
// Секреты (токен и ключи) сюда не приходят: сервер отдаёт только «задан / не задан».
import { useCallback, useEffect, useRef, useState } from 'react';
import { can, me } from '../api.js';

const send = (method, url, body) => fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `Ошибка ${r.status}`); return j; });
const STATUS = { ok: ['ok', 'работает'], bad: ['bad', 'нужна правка'], off: ['off', 'выключено'], unknown: ['off', 'не проверено'] };

function Switch({ on, onChange, label, busy }) {
  return <button type="button" className="db-sw" role="switch" aria-checked={!!on} aria-label={label} disabled={busy || !can('discord.features')} onClick={e => { e.stopPropagation(); onChange(!on); }} />;
}

function ChannelSelect({ value, channels, onChange, id, auto }) {
  const groups = [];
  for (const c of channels) { const g = groups.find(x => x.name === c.category); if (g) g.list.push(c); else groups.push({ name: c.category, list: [c] }); }
  const known = !value || channels.some(c => c.id === value);
  return (
    <select id={id} value={value || ''} onChange={e => onChange(e.target.value)}>
      <option value="">{auto ? `— сам: ${auto} —` : '— выбрать канал —'}</option>
      {!known && <option value={value}>канал удалён</option>}
      {groups.map(g => (g.name
        ? <optgroup key={g.name} label={g.name}>{g.list.map(c => <option key={c.id} value={c.id}># {c.name}</option>)}</optgroup>
        : g.list.map(c => <option key={c.id} value={c.id}># {c.name}</option>)))}
    </select>
  );
}

function RoleSelect({ value, roles, onChange, id, empty = '— выбрать роль —', small, disabled }) {
  const known = !value || roles.some(r => r.id === value);
  return (
    <select id={id} value={value || ''} disabled={disabled} className={small ? 'small' : ''} onChange={e => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {!known && <option value={value}>роль удалена</option>}
      {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
    </select>
  );
}

function Field({ f, feat, d, save, act }) {
  const id = `db-${feat.id}-${f.k}`;
  let ctl = null;
  if (f.type === 'channel') {
    ctl = <>
      <ChannelSelect id={id} value={f.value} channels={d.channels} auto={f.auto} onChange={v => save({ values: { [f.k]: v } })} />
      {f.create && can('discord.create') && <button type="button" onClick={() => act(`/api/admin/discord/feature/${feat.id}/channel`, { k: f.k }, 'Создаю канал…')}>Создать канал</button>}
    </>;
  } else if (f.type === 'role') {
    ctl = <>
      {/* Роль, которую бот выдаёт игрокам, выбирает только владелец */}
      <RoleSelect id={id} value={f.value} roles={d.roles} disabled={!me.admin} onChange={v => save({ values: { [f.k]: v } })} />
      {f.create && me.admin && !d.roles.some(r => r.id === f.value) && <button type="button" onClick={() => act(`/api/admin/discord/feature/${feat.id}/roles`, {}, 'Создаю роль…')}>Создать роль {f.create}</button>}
    </>;
  } else if (f.type === 'choice') {
    ctl = <select id={id} value={f.value} onChange={e => save({ values: { [f.k]: e.target.value } })}>{f.opts.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select>;
  } else if (f.type === 'toggle') {
    ctl = <Switch on={f.value} label={f.label} onChange={v => save({ values: { [f.k]: v } })} />;
  } else if (f.type === 'roles') {
    const cur = f.value || {};
    ctl = <>
      <div className="db-roles">
        {f.keys.map(k => (
          <label key={k.id}><span>{k.label}</span>
            <RoleSelect small value={cur[k.id]} roles={d.roles} empty="без пинга" onChange={v => save({ values: { [f.k]: { ...cur, [k.id]: v } } })} />
          </label>
        ))}
      </div>
      {can('discord.create') && <button type="button" onClick={() => act(`/api/admin/discord/feature/${feat.id}/roles`, {}, 'Создаю роли…')}>Создать недостающие роли</button>}
    </>;
  } else if (f.type === 'cmds') {
    const off = new Set(f.value || []);
    ctl = <div className="db-cmds">
      {f.cmds.map(c => (
        <button type="button" key={c.id} aria-pressed={!off.has(c.id)} title={c.ru}
          onClick={() => { const n = new Set(off); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); save({ values: { [f.k]: [...n] } }); }}>{c.label}</button>
      ))}
    </div>;
  }
  return (
    <div className="db-row">
      <label htmlFor={id}>{f.label}</label>
      <div className="db-ctl">{ctl}</div>
    </div>
  );
}

function FeatureCard({ feat, d, open, setOpen, save, act }) {
  const [cls, label] = STATUS[feat.status] || STATUS.unknown;
  const vals = Object.fromEntries(feat.fields.map(f => [f.k, f.value]));
  const shown = feat.fields.filter(f => !f.when || vals[f.when[0]] === f.when[1]);
  return (
    <section className={`card db-card${feat.on ? '' : ' off'}${open ? ' open' : ''}`} id={`db-${feat.id}`}>
      <div className="db-head" role="button" tabIndex={0} aria-expanded={open} onClick={() => setOpen(!open)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(!open); } }}>
        <div><h3>{feat.title}</h3><p>{feat.desc}</p></div>
        <span className={`db-pill ${cls}`}>{label}</span>
        <Switch on={feat.on} label={`Включить: ${feat.title}`} onChange={v => { save({ on: v }); if (v) setOpen(true); }} />
      </div>
      {open && (
        <div className="db-body">
          {/* Без права «Менять каналы и роли» настройки видно, но поменять нельзя */}
          <fieldset className="db-fs" disabled={!can('discord.features')}>{shown.map(f => <Field key={f.k} f={f} feat={feat} d={d} save={save} act={act} />)}</fieldset>
          {feat.notes?.map(n => <div key={n} className="db-check note">{n}</div>)}
          {feat.on && feat.status === 'ok' && <div className="db-check ok">Проверено: бот может писать туда, куда нужно.</div>}
          {feat.on && feat.problems?.map(p => (
            <div key={p.text} className="db-check bad"><div><b>Не заработает:</b> {p.text}.</div>{p.fix && <div className="db-fix">{p.fix}</div>}</div>
          ))}
        </div>
      )}
    </section>
  );
}

export default function DiscordBot() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [msg, setMsg] = useState('Все изменения сохранены');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState({});
  const opened = useRef(false);

  const take = useCallback(j => {
    setD(j); setErr(null);
    // При первом открытии разворачиваем карточки, где что-то не так
    if (!opened.current) { opened.current = true; setOpen(Object.fromEntries(j.features.filter(f => f.status === 'bad').map(f => [f.id, true]))); }
    return j;
  }, []);
  const get = (fresh = false) => fetch(`/api/admin/discord${fresh ? '?fresh=1' : ''}`, { cache: 'no-store' })
    .then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status === 403 ? 'Раздел только для владельца сайта' : `Ошибка ${r.status}`))));
  useEffect(() => { get().then(take).catch(e => setErr(e.message)); }, [take]);

  const run = async (p, wait, done) => {
    setBusy(true); setMsg(wait);
    try { const j = take(await p); setMsg(j.done || done(j)); } catch (e) { setMsg(`Не получилось: ${e.message}`); } finally { setBusy(false); }
  };
  const saveFeature = feat => body => run(send('PUT', `/api/admin/discord/feature/${feat.id}`, body), 'Сохраняю…', () => `Сохранено и применено: ${feat.title}`);
  const act = (url, body, wait) => run(send('POST', url, body), wait, () => 'Готово');
  const test = () => run(send('POST', '/api/admin/discord/test'), 'Отправляю пробные сообщения…', j => {
    const r = j.results || [];
    const bad = r.filter(x => !x.ok).map(x => `${j.features.find(f => f.id === x.id)?.title}: ${x.error || 'не ушло'}`);
    if (!r.length) return 'Проверять нечего: ни один канал не выбран';
    return bad.length ? `Не ушло — ${bad.join('; ')}` : `Пробное сообщение ушло во все места (${r.length}). Бот удалит их через 20 секунд`;
  });

  if (err) return <>{me.admin && <DiscordLoginSettings />}<div className="card warn-card">{err}</div></>;
  if (!d) return <>{me.admin && <DiscordLoginSettings />}<div className="muted small"><div className="spinner" /> Читаю настройки бота…</div></>;

  return (
    <div className="db-page">
      {me.admin && <DiscordLoginSettings />}
      <p className="muted db-sub">Каналы, роли и включение функций. Списки бот берёт со своего сервера Discord, изменения применяются сразу, без перезапуска и без консоли.</p>

      <section className="card db-bot">
        <div className="db-ava">SG</div>
        <div>
          <b>{d.bot.ok ? d.bot.name : 'Бот'}</b>{' '}
          <span className={`db-pill ${d.bot.ok ? 'ok' : 'bad'}`}>{d.bot.ok ? 'на связи' : 'не отвечает'}</span>
          <div className="muted small">{d.bot.ok ? (d.guild ? `${d.channels.length} каналов и ${d.roles.length} ролей` : 'Бот не добавлен ни на один сервер') : d.bot.error}</div>
        </div>
        <div className="db-ctl db-srv">
          {me.admin && d.guilds.length > 1
            ? <select aria-label="Сервер Discord" value={d.guild?.id || ''} onChange={e => run(send('PUT', '/api/admin/discord/guild', { id: e.target.value }), 'Переключаю сервер…', () => 'Сервер выбран')}>
                {d.guilds.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            : d.guild && <span className="db-guild">{d.guild.name}</span>}
          <button type="button" disabled={busy} onClick={() => run(get(true), 'Перечитываю каналы и роли…', () => 'Каналы и роли перечитаны с сервера Discord')}>Обновить списки</button>
        </div>
      </section>

      {d.features.map(f => (
        <FeatureCard key={f.id} feat={f} d={d} open={!!open[f.id]} setOpen={v => setOpen(o => ({ ...o, [f.id]: v }))} save={saveFeature(f)} act={act} />
      ))}

      {me.admin && <section className="db-env">
        <h3>Остаётся в файле сервера</h3>
        <div className="muted small">Секреты на страницу не попадают: видно только, задан ключ или нет. Их вписывают один раз при установке.</div>
        <ul>{d.secrets.filter(s => s.k !== 'clientSecret').map(s => <li key={s.k}><span>{s.label}</span><span className={`db-pill ${s.set ? 'ok' : 'bad'}`}>{s.set ? 'задан' : 'не задан'}</span></li>)}</ul>
      </section>}

      <div className="db-save" role="status" aria-live="polite">
        <span>{msg}</span>
        {can('discord.test') && <button type="button" className="db-pri" disabled={busy} onClick={test}>Проверить всё</button>}
      </div>
    </div>
  );
}
