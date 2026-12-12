// Слежение справочника за Hypixel (страницы «Владельцу»): что затронул пост Hypixel, сверка Claude и правки на проверке.
// Hypixel — достоверный источник: его данные идут на сайт сразу. Правки из NEU, SkyHanni и вики ждут проверки Claude
// и «Принять» владельца; при споре с Hypixel остаётся вариант Hypixel. Данные — с сервера, здесь только вид.
// Вёрстка — как у соседних блоков «Справочника»: Card, заголовки «p.small b», чипы pv-admin-tiers, таблица table-scroll.
// Кнопки «Принять/Отклонить» — право catalog.review (api#240: когда там появится can(), показывать по can('catalog.review')).
import { Card } from '../components/ui.jsx';

// Состояние правки: текст и метка (badge warn — ждёт решения, badge — готово, без метки — просто пояснение)
const KIND = {
  ok: ['совпадает', 'badge'], applied: ['применено', 'badge'], checked: ['Claude: верно', 'badge warn'], ready: ['правка готова', 'badge warn'],
  unchecked: ['не проверено', 'badge warn'], conflict: ['спор, остаётся Hypixel', ''], wait: ['ждёт Claude', ''], hypixel: ['ждёт Hypixel', ''],
  post: ['пост Hypixel', ''], wikiEdit: ['вики изменилась', ''], accepted: ['принято', 'badge'], rejected: ['отклонено', ''],
};
const FROM = { neu: 'NEU', skyhanni: 'SkyHanni', wiki: 'вики', hypixel: 'Hypixel', post: 'пост Hypixel' };
const DECIDE = new Set(['ready', 'checked', 'unchecked']);

function State({ s }) {
  const [text, cls] = KIND[s] || [s, ''];
  return cls ? <span className={cls} style={{ whiteSpace: 'nowrap' }}>{text}</span> : <span className="muted small">{text}</span>;
}

/** Таблица правок: что, откуда, состояние и «Принять/Отклонить» */
export function ReviewTable({ list, onDecide }) {
  return (
    <div className="table-scroll">
      <table className="table">
        <thead><tr><th>Что</th><th>Откуда</th><th>Состояние</th>{onDecide ? <th /> : null}</tr></thead>
        <tbody>
          {list.map(r => (
            <tr key={r.id || r.title}>
              <td>{r.title}{r.text ? <div className="muted small">{r.text}</div> : null}</td>
              <td className="muted small">{String(r.from || '').split('+').map(f => FROM[f] || f).join(' + ')}</td>
              <td><State s={r.status} /></td>
              {onDecide ? (
                <td>{DECIDE.has(r.status) ? (
                  <span style={{ display: 'inline-flex', gap: 6 }}>
                    <button type="button" className="btn small" onClick={() => onDecide(r.id, 'accept')}>Принять</button>
                    <button type="button" className="btn ghost small" onClick={() => onDecide(r.id, 'reject')}>Отклонить</button>
                  </span>
                ) : null}</td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Под пересказом поста: что из поста есть в справочнике, чего нет, какие гайды задевает, и сверка Claude */
export function PostTouched({ t, review, onDecide }) {
  if (!t) return null;
  return (
    <>
      <p className="small"><b>Есть в справочнике: {t.have.length}</b></p>
      <div className="pv-admin-tiers">{t.have.map(x => <a key={x.id} className="chip have" href={`#/wiki/${encodeURIComponent(x.id)}`}>{x.name}</a>)}</div>
      {t.missing.length > 0 && (
        <>
          <p className="small"><b>Нет в справочнике: {t.missing.length}</b> <span className="muted">· появится, когда Hypixel добавит в свои данные</span></p>
          <div className="pv-admin-tiers">{t.missing.map(n => <span key={n} className="chip">{n}</span>)}</div>
        </>
      )}
      {t.guides.length > 0 && (
        <>
          <p className="small"><b>Гайды и разделы</b></p>
          <div className="pv-admin-tiers">{t.guides.map(g => <a key={g.href} className="chip" href={`#/${g.href}`}>{g.title}</a>)}</div>
        </>
      )}
      {review?.length > 0 && (
        <>
          <p className="small"><b>Сверка Claude</b></p>
          <ReviewTable list={review} onDecide={onDecide} />
        </>
      )}
    </>
  );
}

/** «Справочник»: изменения сборки по источникам и гайды, которые стоит перечитать */
export function CatalogWatch({ w, onDecide }) {
  if (!w) return null;
  return (
    <>
      <Card title="Изменения с прошлой сборки" icon="🔄">
        <p className="small"><b>Из Hypixel: уже на сайте</b></p>
        <ReviewTable list={w.hypixel} />
        <p className="small"><b>Из NEU, SkyHanni и вики: на проверке</b></p>
        <p className="muted small">Пока правка не подтверждена, на сайте остаётся прежнее значение. Если источник спорит с Hypixel, остаётся вариант Hypixel.</p>
        <ReviewTable list={w.other} onDecide={onDecide} />
      </Card>
      {w.reread?.length > 0 && (
        <Card title="Гайды перечитать" icon="📖">
          <p className="muted small">Гайд попадает сюда, если его затронул пост Hypixel или на официальной вики изменилась страница, на которой он держится.</p>
          <ReviewTable list={w.reread} />
        </Card>
      )}
    </>
  );
}
