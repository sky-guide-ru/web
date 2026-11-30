import { storagePersistent } from '../storage.js';
import { useEffect, useState } from 'react';
import { me } from '../api.js';
import { EN } from '../i18n.js';
import { accountStatus, onAccountChange, syncAccount } from '../accountSync.js';
import { Rich } from '../guides/Rich.jsx';

export function AccountNotice() {
  const [, tick] = useState(0);
  useEffect(() => onAccountChange(() => tick(n => n + 1)), []);
  const status = accountStatus();
  const next = `${location.pathname}${location.search}${location.hash}`;
  if (me.guest) return <p className="small muted account-notice"><Rich text={storagePersistent() ? "Отметки хранятся в этом браузере — войди через Discord, чтобы сохранить везде." : "Не удалось сохранить в браузере. Отметки доступны до закрытия страницы."} />{' '}
    <a href={`/v1/account/discord/start?lang=${EN ? 'en' : 'ru'}&next=${encodeURIComponent(next)}`}><Rich text="Войти через Discord" /></a></p>;
  if (status === 'local') return null;
  return <p className="small muted account-notice" role="status"><Rich text={status === 'saved' ? 'Сохранено на всех устройствах' : status === 'syncing' ? 'Синхронизация…' : !storagePersistent() ? 'Не удалось сохранить в браузере. Отметки доступны до закрытия страницы.' : 'Нет связи. Изменения сохранены в этом браузере и отправятся при подключении.'} />
    {status === 'offline' && <> <button className="link-btn" onClick={() => syncAccount()}><Rich text="Повторить синхронизацию" /></button></>}</p>;
}
