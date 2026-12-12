// Слежение справочника за Hypixel (страницы «Владельцу»): что затронул пост Hypixel, сверка Claude и правки на проверке.
// Hypixel — достоверный источник: его данные идут на сайт сразу. Правки из NEU, SkyHanni и вики ждут проверки Claude
// и «Принять» владельца; при споре с Hypixel остаётся вариант Hypixel. Данные — с сервера, здесь только вид.
import { Card } from '../components/ui.jsx';

const KIND = { ok: ['Совпадает', ' ok'], ready: ['Правка готова', ' warn'], checked: ['Claude: верно', ' ok'], unchecked: ['Не проверено', ' warn'],
  conflict: ['Спор: остаётся Hypixel', ' bad'], wait: ['Ждёт Claude', ''], hypixel: ['Ждёт Hypixel', ''], applied: ['Применено', ' ok'], post: ['Пост Hypixel', ''], wikiEdit: ['Вики изменилась', ''] };
const FROM = { neu: 'NEU', skyhanni: 'SkyHanni', wiki: 'вики', hypixel: 'Hypixel', post: 'пост Hypixel' };

function Row({ r, onDecide }) {
  const [label, cls] = KIND[r.status] || [r.status, ''];
  const canDecide = onDecide && ['ready', 'checked', 'unchecked'].includes(r.status);
  return (
    <div className="hw-row">
      <div>
        <b>{r.title}</b>
        <p className="muted small">{[FROM[r.from], r.text].filter(Boolean).join(' · ')}</p>
      </div>
      <div className="hw-acts">
        <span className={`badge${cls}`}>{label}</span>
        {canDecide && <button type="button" className="btn small" onClick={() => onDecide(r.id, 'accept')}>Принять</button>}
        {canDecide && <button type="button" className="btn ghost small" onClick={() => onDecide(r.id, 'reject')}>Отклонить</button>}
      </div>
    </div>
  );
}

export const ReviewRows = ({ list, onDecide }) => <div className="hw-rows">{list.map(r => <Row key={r.id || r.title} r={r} onDecide={onDecide} />)}</div>;

/** Под пересказом поста: что из поста есть в справочнике, чего нет, какие гайды задевает, и сверка Claude */
export function PostTouched({ t, review, onDecide }) {
  if (!t) return null;
  return (
    <div className="hw-touch">
      <p className="hw-head">Что затронуто на сайте</p>
      <div className="hw-cols">
        <div>
          <p className="small"><b>Есть в справочнике · {t.have.length}</b></p>
          <div className="pv-admin-tiers">{t.have.map(x => <a key={x.id} className="chip have" href={`#/wiki/${encodeURIComponent(x.id)}`}>{x.name}</a>)}</div>
        </div>
        <div>
          <p className="small"><b>Нет в справочнике · {t.missing.length}</b></p>
          <div className="pv-admin-tiers">{t.missing.map(n => <span key={n} className="chip hw-miss">{n}</span>)}</div>
          {t.missing.length > 0 && <p className="muted tiny">Новое появится в справочнике, когда Hypixel добавит его в свои данные.</p>}
        </div>
        <div>
          <p className="small"><b>Гайды и разделы</b></p>
          <div className="pv-admin-tiers">{t.guides.map(g => <a key={g.href} className="chip" href={`#/${g.href}`}>{g.title}</a>)}</div>
        </div>
      </div>
      {review?.length > 0 && (
        <>
          <p className="small hw-sub"><b>Сверка Claude</b></p>
          <ReviewRows list={review} onDecide={onDecide} />
        </>
      )}
    </div>
  );
}

/** «Справочник»: изменения сборки по источникам и гайды, которые стоит перечитать */
export function CatalogWatch({ w, onDecide }) {
  if (!w) return null;
  return (
    <>
      <Card title="Изменения с прошлой сборки" icon="🔄">
        <p className="small"><b>Из Hypixel · уже на сайте</b></p>
        <ReviewRows list={w.hypixel} />
        <p className="small hw-sub"><b>Из NEU, SkyHanni и вики · на проверке</b></p>
        <p className="muted small">Пока правка не подтверждена, на сайте остаётся прежнее значение. Если источник спорит с Hypixel, остаётся вариант Hypixel.</p>
        <ReviewRows list={w.other} onDecide={onDecide} />
      </Card>
      {w.reread?.length > 0 && (
        <Card title="Гайды перечитать" icon="📖">
          <p className="muted small">Гайд попадает сюда, если его затронул пост Hypixel или на официальной вики изменилась страница, на которой он держится.</p>
          <ReviewRows list={w.reread} />
        </Card>
      )}
    </>
  );
}
