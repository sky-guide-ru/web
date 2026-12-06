import { LOCALE } from '../i18n.js';
// Вкладка «Новости Hypixel»: обновления SkyBlock в пересказе (не копия текста Hypixel) со ссылкой на оригинал.
// Пост: { id, date, stage: 'live' | 'alpha' | 'shop', title, lead, top: [...], sections: [{ title, items }], source }.
// Названия предметов в тексте сами становятся подсказками и открывают карточку вики (Rich + общий словарь).
import { Card, Empty } from '../components/ui.jsx';
import { NewsText } from '../newsLinks.jsx';

const STAGE = { live: 'В игре', alpha: 'Тест на Alpha', shop: 'Магазин и акции' };
const dayRu = d => new Date(`${d}T12:00:00`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });

export default function HypixelNews({ posts }) {
  if (!posts.length) return <Card><Empty>Пока новостей нет.</Empty></Card>;
  return posts.map(p => (
    <article key={p.id} id={`hn-${p.id}`} className={`card news-item hn hn-${p.stage}`}>
      <header className="news-item-head">
        <span className="news-kind">{STAGE[p.stage]}</span>
        <h4><NewsText text={p.title} /></h4>
        <time className="muted small hn-date" dateTime={p.date}>{dayRu(p.date)}</time>
      </header>
      {p.lead && <p className="hn-lead"><NewsText text={p.lead} /></p>}
      <ul>{p.top.map((t, i) => <li key={i}><NewsText text={t} /></li>)}</ul>
      {p.sections?.length > 0 && (
        <details className="hn-more">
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
  ));
}
