import { useEffect, useState } from 'react';
import { Rich } from '../guides/Rich.jsx';
import { EN } from '../i18n.js';

export default function DiscordLoginSettings() {
  const [settings, setSettings] = useState(null), [clientId, setId] = useState(''), [secret, setSecret] = useState(''), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  const url = '/v1/account/discord/settings';
  useEffect(() => { let alive = true; fetch(url).then(r => { if (!r.ok) throw new Error(); return r.json(); }).then(value => { if (alive) { setSettings(value); setId(value.clientId); } }).catch(() => { if (alive) setMessage('Не удалось сохранить настройки входа.'); }); return () => { alive = false; }; }, []);
  const save = async event => {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const r = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Lang': EN ? 'en' : 'ru' }, body: JSON.stringify({ clientId, secret }) });
      if (!r.ok) throw new Error();
      setSecret(''); setSettings({ ...settings, secretSet: true }); setMessage('Настройки входа сохранены.');
    } catch { setMessage('Не удалось сохранить настройки входа.'); }
    finally { setBusy(false); }
  };
  return <section className="card discord-login-settings"><h2><Rich text="Настройки входа через Discord" /></h2>
    <form onSubmit={save} style={{ display: 'grid', gap: 12, minWidth: 0 }}>
      <label style={{ minWidth: 0 }}>Application ID <input style={{ width: '100%', maxWidth: '100%' }} value={clientId} onChange={e => setId(e.target.value)} inputMode="numeric" pattern="[0-9]{16,22}" required autoComplete="off" /></label>
      <label style={{ minWidth: 0 }}><Rich text="Client Secret приложения Discord" /> <input style={{ width: '100%', maxWidth: '100%' }} type="password" value={secret} onChange={e => setSecret(e.target.value)} autoComplete="new-password" required={!settings?.secretSet} maxLength={256} /></label>
      {settings?.secretSet && <p className="small muted"><Rich text="Секрет сохранён. Оставьте поле пустым, чтобы не менять его." /></p>}
      <p><Rich text="Адрес возврата OAuth" />: <code style={{ overflowWrap: 'anywhere' }}>{settings?.redirectUri}</code></p>
      <p className="small muted"><Rich text="Добавьте этот адрес в OAuth2 → Redirects приложения Discord." /></p>
      <p className="small muted"><Rich text="Для входа нужен только scope identify. Токены пользователей не сохраняются." /></p>
      <button className="btn" disabled={busy || !settings}><Rich text="Сохранить настройки входа" /></button>
      {message && <p role="status"><Rich text={message} /></p>}
    </form>
  </section>;
}
