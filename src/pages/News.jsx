import { LOCALE } from '../i18n.js';
// Раздел «Новости»: вкладка «Новости сайта» — что нового на сайте и что исправили, по дням (журнал изменений);
// вкладка «Новости Hypixel» (#/news/hypixel) — обновления SkyBlock в пересказе (HypixelNews.jsx).
// Записи живут в server/news/entries.js и приходят с /api/news вместе со словарём подсказок по тексту.
import { useEffect, useMemo } from 'react';
import { Card, Empty, Tabs } from '../components/ui.jsx';
import { useApi, useHashTab } from '../api.js';
import { RefsProvider } from '../guides/Rich.jsx';
import { NewsBadge } from '../components/NewsPopup.jsx';
import { markNewsSeen, markPatchesSeen, useNewsCounts } from '../news.js';
import { NewsText } from '../newsLinks.jsx';
import HypixelNews from './HypixelNews.jsx';

const dayRu = d => new Date(`${d}T12:00:00`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });

export default function News({ sub }) {
  const { data, error } = useApi('/news');
  const [tab, setTab] = useHashTab('news', sub, ['hypixel', 'site'], 'hypixel');
  // Открыл раздел — точка на кнопке гаснет. Что было новым до этого захода, подсвечиваем в списке
  const before = useMemo(() => { try { return localStorage.getItem('sb-news-seen'); } catch { return null; } }, []);
  const counts = useNewsCounts();
  useEffect(() => {
    if (!data) return;
    if (tab === 'site') markNewsSeen(data.latest);
    else if (data.hypixel) markPatchesSeen(data.hypixel);
    const [, page, section, id] = location.hash.split('/');
    if (page === 'news' && section === tab && id) {
      const el = document.getElementById((tab === 'site' ? 'news-' : 'hn-') + id);
      el?.scrollIntoView({ block: 'center' });
    }
  }, [tab, data]);

  const days = useMemo(() => {
    const out = [];
    for (const e of data?.entries || []) {
      if (out.at(-1)?.date !== e.date) out.push({ date: e.date, items: [] });
      out.at(-1).items.push(e);
    }
    return out;
  }, [data]);
  const fresh = useMemo(() => {
    const list = data?.entries || [];
    const i = before ? list.findIndex(e => e.id === before) : -1;
    return new Set(before && i >= 0 ? list.slice(0, i).map(e => e.id) : []);
  }, [data, before]);

  if (error) return <Card title="Новости"><Empty>Не удалось загрузить новости: {error}</Empty></Card>;
  if (!data) return <div className="skeleton-page" aria-label="Загружаю новости…"><div className="sk sk-hero" /></div>;

  return (
    <RefsProvider refs={data.refs}>
      <div className="news">
        <div className="news-head">
          <h2>Новости и патчи</h2>
          <Tabs tabs={[
            { id: 'hypixel', label: <><img src="/favicon.svg" alt="" /><span className="news-long">Патчноуты SkyBlock</span><span className="news-short">Патчи</span><NewsBadge n={counts.hypixel} /></> },
            { id: 'site', label: <><img src="/api/texture/writable_book" alt="" /><span className="news-long">Обновления сайта</span><span className="news-short">Сайт</span><NewsBadge n={counts.site} /></> },
          ]} value={tab} onChange={setTab} />
          <p className="muted">{tab === 'site' ? 'Что появилось нового и что исправили. Самое свежее — сверху.' : 'Обновления SkyBlock в пересказе: что меняется в игре и где это на сайте.'}</p>
        </div>
        {tab === 'hypixel' && <HypixelNews posts={data.hypixel || []} forum={data.skyblock || []} />}
        {tab === 'site' && days.length === 0 && <Card><Empty>Пока новостей нет.</Empty></Card>}
        {tab === 'site' && days.map(d => (
          <section key={d.date} className="news-day">
            <h3 className="news-date"><time dateTime={d.date}>{dayRu(d.date)}</time></h3>
            {d.items.map(e => (
              <article key={e.id} id={`news-${e.id}`} className={`card news-item news-${e.kind}`}>
                <header className="news-item-head">
                  <span className={`news-kind k-${e.kind}`}>{e.kindRu}</span>
                  <h4><NewsText text={e.title} /></h4>
                  {fresh.has(e.id) && <span className="news-fresh">новое</span>}
                </header>
                <ul>{e.items.map((t, i) => <li key={i}><NewsText text={t} /></li>)}</ul>
              </article>
            ))}
          </section>
        ))}
      </div>
    </RefsProvider>
  );
}
