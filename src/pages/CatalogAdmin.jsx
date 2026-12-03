// «Справочник» (только владелец): отчёт о сборке единого справочника предметов и графа.
// Сервер сам пересобирает его раз в сутки из Hypixel, NEU-REPO и SkyHanni-REPO; здесь видно, что заполнено, чего не хватает и что изменилось.
import { useCallback, useEffect, useState } from 'react';
import { Card, Empty, Stat } from '../components/ui.jsx';

const FIELD_NAMES = {
  name: 'Название', rarity: 'Редкость', category: 'Тип', stats: 'Статы', tieredStats: 'Статы по редкости', requires: 'Требования',
  gameStage: 'Этап (Hypixel)', gemSlots: 'Слоты гемов', stars: 'Звёзды', abilities: 'Способности', sources: 'Способы получения',
  npcSell: 'Цена у NPC', museum: 'Музей', salvage: 'Разбор', minion: 'Миньон', obtainment: 'Текст «где взять»',
};
const when = t => (t ? new Date(t).toLocaleString() : '—');
const num = n => (n == null ? '—' : Number(n).toLocaleString('ru-RU'));
const entries = o => Object.entries(o || {});

function Chips({ data, limit = 40 }) {
  const list = entries(data);
  if (!list.length) return <span className="muted small">нет</span>;
  return (
    <div className="pv-admin-tiers">
      {list.slice(0, limit).map(([k, v]) => <span key={k} className="chip">{k}: <b>{num(v)}</b></span>)}
      {list.length > limit ? <span className="muted small">и ещё {list.length - limit}</span> : null}
    </div>
  );
}

export default function CatalogAdmin() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [asked, setAsked] = useState(false);
  const load = useCallback(() => {
    fetch('/api/admin/catalog').then(r => r.json()).then(j => (j.error ? setErr(j.error) : (setErr(''), setD(j)))).catch(e => setErr(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);
  // Пока идёт сборка — обновляем отчёт раз в 5 секунд
  useEffect(() => {
    if (!d?.running && !asked) return undefined;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [d?.running, asked, load]);
  useEffect(() => { if (asked && d && !d.running && d.history?.[0]?.reason === 'вручную') setAsked(false); }, [asked, d]);

  const rebuild = () => {
    setAsked(true);
    fetch('/api/admin/catalog/rebuild', { method: 'POST' }).then(() => setTimeout(load, 1000)).catch(e => setErr(e.message));
  };

  if (err) return <Card title="Справочник предметов" icon="📚"><Empty>{err}</Empty></Card>;
  if (!d) return <Card title="Справочник предметов" icon="📚"><p className="muted">Загружаю…</p></Card>;
  const r = d.report;
  const busy = d.running || asked;

  return (
    <>
      <Card title="Справочник предметов" icon="📚" right={
        <button type="button" className="btn" disabled={busy} onClick={rebuild}>{busy ? 'Собираю…' : 'Пересобрать сейчас'}</button>
      }>
        {!d.version ? <Empty>Справочник ещё не собран. Первая сборка идёт через несколько минут после запуска сервера, или нажмите «Пересобрать сейчас».</Empty> : (
          <p className="muted small">Версия <b>{d.version}</b> · собран {when(d.builtAt)} · следующая сборка {when(d.nextAt)}</p>
        )}
        {d.lastError ? <p className="small" style={{ color: 'var(--bad, #e66)' }}>Последняя сборка не удалась ({when(d.lastError.at)}): {d.lastError.message}. Сайт работает на прошлой версии.</p> : null}
        {r ? (
          <div className="stats-row">
            <Stat label="Вещей" value={num(r.totals.items)} sub={`в обоих источниках ${num(r.totals.inBoth)}`} />
            <Stat label="Способов получения" value={num(r.totals.sources)} />
            <Stat label="Узлов графа" value={num(r.totals.nodes)} />
            <Stat label="Связей" value={num(r.totals.edges)} />
            <Stat label="Без способа получения" value={num(r.noSource.withoutText)} sub={`ещё ${num(r.noSource.count - r.noSource.withoutText)} только с текстом`} />
            <Stat label="Можно в Ironman" value={num(r.totals.ironman)} />
          </div>
        ) : null}
      </Card>

      {r ? (
        <>
          <Card title="Что заполнено" icon="✅">
            <div className="table-scroll">
              <table className="table">
                <thead><tr><th>Поле</th><th>Вещей</th><th>%</th><th>Откуда</th></tr></thead>
                <tbody>
                  {entries(r.fields).map(([f, v]) => (
                    <tr key={f}>
                      <td>{FIELD_NAMES[f] || f}</td><td>{num(v.n)}</td><td>{v.pct}%</td>
                      <td className="muted small">{entries(v.from).map(([k, n]) => `${k} ${num(n)}`).join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Способы получения и граф" icon="🕸">
            <p className="small"><b>Способы получения</b></p><Chips data={r.sourceKinds} />
            <p className="small"><b>Узлы</b></p><Chips data={r.nodeKinds} />
            <p className="small"><b>Связи</b></p><Chips data={r.edgeTypes} />
          </Card>

          <Card title="Чего не хватает" icon="🔍">
            <p className="small"><b>Вещи без способа получения</b> ({num(r.noSource.withoutText)}), по видам:</p>
            <Chips data={r.noSource.byKind} />
            {r.noSource.sample?.length ? (
              <details><summary className="small">Первые {r.noSource.sample.length}</summary>
                <p className="muted small">{r.noSource.sample.map(s => s.name).join(', ')}</p>
              </details>
            ) : null}
            <p className="small"><b>Не сопоставлены id из SkyHanni:</b> {num(r.unresolved.count)}</p>
            {r.unresolved.list?.length ? <p className="muted small">{r.unresolved.list.slice(0, 50).map(u => u.raw).join(', ')}</p> : null}
            <p className="small"><b>Ссылки на неизвестные узлы:</b> {num(r.stubs.count)}</p>
            <Chips data={r.stubs.byKind} />
            <p className="small"><b>Новые поля у Hypixel</b> (схема их ещё не читает):</p>
            <Chips data={r.newHypixelKeys} />
            <p className="small"><b>Неиспользуемые файлы SkyHanni:</b> {r.skyhanniUnused?.length ? r.skyhanniUnused.join(', ') : 'нет'}</p>
          </Card>

          {r.diff ? (
            <Card title={`Что изменилось с ${r.diff.from}`} icon="🔄">
              <p className="small">Новых вещей: <b>{num(r.diff.addedCount)}</b> · пропало: <b>{num(r.diff.removedCount)}</b> · изменилось: <b>{num(r.diff.changedCount)}</b></p>
              {r.diff.added?.length ? <p className="muted small">Новые: {r.diff.added.slice(0, 60).join(', ')}</p> : null}
              {r.diff.removed?.length ? <p className="muted small">Пропали: {r.diff.removed.slice(0, 60).join(', ')}</p> : null}
              {r.diff.changed?.length ? <p className="muted small">Изменились: {r.diff.changed.slice(0, 40).map(c => `${c.id} (${c.fields.join(', ')})`).join('; ')}</p> : null}
            </Card>
          ) : null}
        </>
      ) : null}

      {d.history?.length ? (
        <Card title="Прошлые сборки" icon="🕘">
          <div className="table-scroll">
            <table className="table">
              <thead><tr><th>Когда</th><th>Почему</th><th>Вещей</th><th>Связей</th><th>Без источника</th><th>Новых</th><th>Время</th></tr></thead>
              <tbody>
                {d.history.map(h => (
                  <tr key={h.version + h.at}>
                    <td>{when(h.at)}</td><td>{h.reason}</td><td>{num(h.items)}</td><td>{num(h.edges)}</td>
                    <td>{num(h.noSource)}</td><td>{num(h.added)}</td><td>{(h.ms / 1000).toFixed(1)} с</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
    </>
  );
}
