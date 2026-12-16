import { useState } from 'react';
import { STAGE } from '../newsStages.js';
import { LOCALE } from '../i18n.js';
// Вкладка «Новости Hypixel»: обновления SkyBlock в пересказе (не копия текста Hypixel) со ссылкой на оригинал.
// Пост: { id, date, stage, title, lead, top: [...], sections: [{ title, items }], source } — приходит в /api/news (поле hypixel).
// Названия предметов в тексте сами становятся подсказками и открывают карточку вики (Rich + общий словарь).
import { Card, Empty } from '../components/ui.jsx';
import { NewsText } from '../newsLinks.jsx';

export { STAGE };
const dayRu = d => new Date(`${d}T12:00:00`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });

export function HypixelPost({ p, open = false }) {
  return (
    <article id={`hn-${p.id}`} className={`card news-item hn hn-${p.stage}`}>
      <header className="news-item-head">
        <span className="news-kind">{STAGE[p.stage] || STAGE.info}</span>
        <h4><NewsText text={p.title} /></h4>
        <time className="muted small hn-date" dateTime={p.date}>{dayRu(p.date)}</time>
      </header>
      {p.lead && <p className="hn-lead"><NewsText text={p.lead} /></p>}
      <ul>{p.top.map((t, i) => <li key={i}><NewsText text={t} /></li>)}</ul>
      {p.sections?.length > 0 && (
        <details className="hn-more" open={open}>
          <summary>Все изменения по разделам</summary>
          {p.sections.map(s => (
            <section key={s.title}>
              <h5><NewsText text={s.title} /></h5>
              <ul>{s.items.map((t, i) => <li key={i}><NewsText text={t} /></li>)}</ul>
            </section>
          ))}
        </details>
      )}
      <footer className="hn-foot small muted">
        <span>Пересказ Sky Guide.</span>
        <a className="link" href={p.source} target="_blank" rel="noopener noreferrer nofollow">Оригинал на форуме Hypixel ↗</a>
      </footer>
    </article>
  );
}

/** forum — свежие посты форума из Hypixel API (заголовок, дата, ссылка): видно, что вышло, даже если пересказа ещё нет */
export default function HypixelNews({ posts, forum = [] }) {
  const [filter, setFilter] = useState('all');
  const labels = { all: 'Все', ...STAGE };
  return (
    <>
      {posts.length > 0 && <div className="patch-filters">{Object.entries(labels).map(([key, label]) =>
        <button key={key} className={'chip hn hn-' + key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}</div>}
      {filter !== 'all' && !posts.some(p => p.stage === filter) && <Empty>В этой категории пока нет публикаций.</Empty>}
      {posts.length === 0 && <Card><Empty>Пересказов пока нет. Свежие посты Hypixel — по ссылкам ниже.</Empty></Card>}
      {posts.filter(p => filter === 'all' || p.stage === filter).map(p => <HypixelPost key={p.id} p={p} />)}
      {filter === 'all' && forum.length > 0 && (
        <Card title="Свежее на форуме Hypixel" className="news-sb" news="skyblock">
          <ul className="news-sb-list">
            {forum.slice(0, 5).map(n => (
              <li key={n.link}><a className="link" href={n.link} target="_blank" rel="noopener noreferrer nofollow">{n.title}</a> <span className="muted small">{n.date}</span></li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
