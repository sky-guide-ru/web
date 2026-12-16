// Разделы владельца на странице «Сервер»: в меню один пункт «Сервер», остальное — плитками под заголовком страницы.
// У каждой плитки — короткое состояние раздела (ключ истекает, новые отзывы, черновики), чтобы не заходить внутрь без нужды.
// Плитку видит владелец и тот, кому роль на странице /account дала право «смотреть» этот раздел.
import { useEffect, useState } from 'react';
import { me } from '../api.js';

const get = url => fetch(url, { cache: 'no-store' }).then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
const left = ms => (ms <= 0 ? 'истёк' : ms < 3_600_000 ? `${Math.max(1, Math.round(ms / 60_000))} мин` : ms < 86_400_000 * 2 ? `${Math.round(ms / 3_600_000)} ч` : `${Math.round(ms / 86_400_000)} дн`);
const clock = t => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// Раздел: страница, право «смотреть» (у владельца есть всё), адрес для краткого состояния и как его прочитать.
// Состояние: [текст, ok | mid | bad | idle]
export const OWNER_SECTIONS = [
  { id: 'hypixelkey', label: 'Ключ Hypixel', icon: 'tripwire_hook', fb: '🔑', perm: null, url: '/api/admin/hypixel-key',
    state: d => (!d.set ? ['не задан', 'bad'] : d.health?.state === 'invalid' ? ['Hypixel отклоняет ключ', 'bad']
      : d.expiresAt ? [`действует ещё ${left(d.expiresAt - Date.now())}`, d.expiresAt - Date.now() < 86_400_000 ? 'bad' : 'ok'] : ['работает', 'ok']) },
  { id: 'aikey', label: 'Ключ ИИ', icon: 'redstone_torch', fb: '🤖', perm: null, url: '/api/admin/ai-key',
    state: d => (!d.set ? ['не задан', 'idle'] : !d.check ? ['ещё не проверен', 'mid']
      : d.check.state !== 'ok' ? [{ 'no-model': 'нет такой модели', 'bad-key': 'ключ не принят', down: 'не отвечает' }[d.check.state], 'bad']
      : d.lastCall && !d.lastCall.ok ? ['на связи, последний пересказ с ошибкой', 'mid'] : [`на связи · ${d.model}`, 'ok']) },
  { id: 'discordbot', label: 'Discord-бот', icon: 'name_tag', fb: '🤖', perm: 'discord', url: '/api/admin/discord',
    state: d => (d.bot?.ok ? [d.guild ? 'на связи' : 'на связи, сервер не выбран', d.guild ? 'ok' : 'mid'] : ['не отвечает', 'bad']) },
  { id: 'feedback', label: 'Отзывы', icon: 'writable_book', fb: '✉', perm: 'feedback', url: '/api/admin/feedback',
    state: d => { const n = (d.items || []).filter(f => f.status === 'new').length; return n ? [`новых: ${n}`, 'mid'] : ['новых нет', 'idle']; } },
  { id: 'surveys', label: 'Опросы', icon: 'paper', fb: '📝', perm: 'surveys', url: '/api/admin/surveys',
    state: d => { const on = (d.surveys || []).filter(s => s.on).length, all = (d.surveys || []).length; return on ? [on === all ? `идут все: ${all}` : `идёт ${on} из ${all}`, 'ok'] : ['все выключены', 'idle']; } },
  { id: 'catalog', label: 'Справочник', icon: 'enchanted_book', fb: '📚', perm: 'catalog', url: '/api/admin/catalog',
    state: d => (d.running ? ['собирается…', 'mid'] : d.watch?.pending ? [`на проверке: ${d.watch.pending}`, 'mid'] : d.lastError && (!d.builtAt || d.lastError.at > d.builtAt) ? ['последняя сборка с ошибкой', 'bad']
      : d.builtAt ? [`собран ${clock(d.builtAt)}`, 'ok'] : ['ещё не собран', 'idle']) },
  { id: 'plangraph', label: 'Ноды плана', icon: 'repeater', fb: '🕸', perm: 'plan', url: '/api/admin/plan-graph/history',
    state: d => { const n = (d.history || []).length; return n ? [`правок: ${n}`, 'ok'] : ['слой пуст', 'idle']; } },
  { id: 'hypixelnews', label: 'Новости Hypixel', icon: 'paper', fb: '📰', perm: 'hnews', url: '/api/admin/hypixel-news',
    state: d => {
      const n = (d.posts || []).filter(p => p.status === 'new' || p.status === 'draft').length;
      const r = (d.posts || []).reduce((a, p) => a + (p.review || []).filter(x => x.status === 'ready').length, 0);
      return n || r ? [[n && `ждут решения: ${n}`, r && `правок: ${r}`].filter(Boolean).join(' · '), 'mid'] : ['новых постов нет', 'idle'];
    } },
];

// perm — раздел прав (префикс): плитку видно, если у человека есть хоть одно право раздела (`feedback.read` и т.п.)
export const canSee = sec => !me.guest && (me.admin || (!!sec.perm && (me.perms || []).some(p => p.startsWith(sec.perm + '.'))));

function Tile({ sec }) {
  const [st, setSt] = useState(null);
  useEffect(() => {
    let alive = true;
    get(sec.url).then(d => alive && setSt(sec.state(d))).catch(() => alive && setSt(['нет ответа', 'bad']));
    return () => { alive = false; };
  }, [sec]);
  const [text, cls] = st || ['…', 'idle'];
  return (
    <a href={`#/${sec.id}`} className="oh-tile">
      <span className="nav-ico" data-fb={sec.fb}><img src={`/api/texture/${sec.icon}`} alt="" /></span>
      <span className="oh-txt"><b>{sec.label}</b><small className={`oh-st ${cls}`}>{text}</small></span>
      <span className="oh-go" aria-hidden="true">›</span>
    </a>
  );
}

/** Плитки разделов: только те, что открыты этому человеку. Нет ни одной — блока нет */
export default function OwnerHub() {
  const list = OWNER_SECTIONS.filter(canSee);
  if (!list.length) return null;
  return (
    <div className="card span-12 oh-card">
      <h3>Разделы</h3>
      <div className="oh-grid">{list.map(s => <Tile key={s.id} sec={s} />)}</div>
    </div>
  );
}

/** Над страницей раздела: «← Сервер › Раздел» */
export function Crumb({ label }) {
  return <nav className="oh-crumb" aria-label="Где я"><a href="#/status" className="link">← Сервер</a><span className="muted" aria-hidden="true">›</span><b>{label}</b></nav>;
}
