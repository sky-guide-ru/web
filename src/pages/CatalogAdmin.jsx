// «Справочник» (только владелец): отчёт о сборке единого справочника предметов и графа.
// Сервер сам пересобирает его раз в сутки из Hypixel, NEU-REPO и SkyHanni-REPO; здесь видно, что заполнено, чего не хватает и что изменилось.
import { LOCALE } from '../i18n.js';
import { useCallback, useEffect, useState } from 'react';
import { Card, Empty, Stat, Tabs } from '../components/ui.jsx';
import { HealthCard, DisputesCard, ItemSearch, SourcesCard, ImpactCard } from './CatalogTrust.jsx';
import { CatalogWatch } from './HypixelWatch.jsx';
import { can } from '../api.js';

const FIELD_NAMES = {
  name: 'Название', rarity: 'Редкость', category: 'Тип', stats: 'Статы', tieredStats: 'Статы по редкости', requires: 'Требования',
  gameStage: 'Этап (Hypixel)', gemSlots: 'Слоты гемов', stars: 'Звёзды', abilities: 'Способности', sources: 'Способы получения',
  npcSell: 'Цена у NPC', museum: 'Музей', salvage: 'Разбор', minion: 'Миньон', obtainment: 'Текст «где взять»',
};
const when = t => (t ? new Date(t).toLocaleString(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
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

const LABEL_NAMES = { branch: 'Ветка', stage: 'Этап', role: 'Роль', unlocks: 'Что открывает', keep: 'Не продавать' };
const PROV_NAMES = { hypixel: 'Hypixel game_stage', requires: 'требования', source: 'источник', upgrade: 'от предшественника', rarity: 'редкость', rule: 'правила', fallback: 'по умолчанию', manual: 'вручную' };
const LACK_NAMES = { stage: 'нет этапа', branch: 'нет ветки', role: 'нет роли', 'stage?': 'этап только по редкости', conflict: 'этап спорный' };

// Ярлыки: сколько вещей получили каждый, откуда, и что осталось разметить вручную (правка — data/labels-manual.json в core через PR)
function LabelsCard({ l }) {
  return (
    <Card title="Ярлыки" icon="🏷">
      <p className="muted small">Снаряжение, которому нужны ярлыки: <b>{num(l.gear)}</b> из {num(l.total)} вещей.</p>
      <div className="ct-cards">
        {entries(l.fields).map(([k, v]) => (
          <div key={k} className="ct-item">
            <div className="ct-row static"><span className="ct-name"><b>{LABEL_NAMES[k] || k}</b></span><span className="small">все {num(v.n)} · {v.pct}% · снаряжение {num(v.gear)} · {v.gearPct}%</span></div>
            <p className="muted small">{entries(v.prov).map(([p, n]) => `${PROV_NAMES[p] || p} ${num(n)}`).join(', ') || '—'}</p>
          </div>
        ))}
      </div>
      {l.byKind ? (
        <details><summary className="small">Пробелы по видам вещей</summary>
          <p className="muted small">{entries(l.byKind).map(([k, v]) => `${k}: ${num(v.n)}, без ветки ${num(v.noBranch)}, без этапа ${num(v.noStage)}`).join('; ')}</p>
        </details>
      ) : null}
      <p className="small"><b>Этапы</b></p><Chips data={l.stage} />
      <p className="small"><b>Ветки</b></p><Chips data={l.branch} />
      <p className="small"><b>Роли</b></p><Chips data={l.role} />
      <p className="small"><b>Разметить вручную: {num(l.manual.todo)}</b> · уже размечено вручную: {num(l.manual.applied)}</p>
      <Chips data={l.manual.byKind} />
      <p className="muted small">Нет этапа: {num(l.manual.missing.stage)} · нет ветки: {num(l.manual.missing.branch)} · нет роли: {num(l.manual.missing.role)}</p>
      {l.manual.sample?.length ? (
        <details><summary className="small">Список ({l.manual.sample.length})</summary>
          <p className="muted small">{l.manual.sample.map(s => `${s.name} (${s.lack.map(x => LACK_NAMES[x] || x).join(', ') || 'проверить'})`).join('; ')}</p>
        </details>
      ) : null}
    </Card>
  );
}

const REASON_NAMES = {
  unknown: 'способ не найден', not_in_api: 'нет в Hypixel API', unreleased: 'не вышло', admin: 'служебное или награда от администрации',
  legacy: 'убрано из игры', limited: 'разовое событие', bingo: 'только Bingo', stranded: 'только Stranded', furniture: 'мебель', cosmetic: 'косметика',
};

// Что Hypixel API не показывает: по каждой механике — сколько вещей и что мод Sky Guide Companion должен прочитать в клиенте игры
function ModResearchCard({ list, noSource }) {
  return (
    <Card title="Нет в API — исследовать модом" icon="🧪">
      <div className="ct-cards">
        {list.map(m => (
          <div key={m.id} className="ct-item">
            <div className="ct-row static"><span className="ct-name"><b>{m.title}</b></span><span>{num(m.count)}</span></div>
            <p className="muted small">{m.read}</p>
            {m.count ? <details><summary className="muted small">примеры</summary><p className="muted small">{(m.names || m.sample).join(', ')}</p></details> : null}
          </div>
        ))}
      </div>
      {noSource?.byReason ? (
        <>
          <p className="small"><b>Вещи без способа получения, почему</b></p>
          <div className="pv-admin-tiers">
            {entries(noSource.byReason).map(([k, v]) => <span key={k} className="chip">{REASON_NAMES[k] || k}: <b>{num(v)}</b></span>)}
          </div>
        </>
      ) : null}
    </Card>
  );
}

export default function CatalogAdmin() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [asked, setAsked] = useState(false);
  const [tab, setTab] = useState('overview');
  const [q, setQ] = useState('');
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

  const h = d.health;
  const openDisputes = h?.disputes?.open || 0;
  const pending = d.watch?.pending || 0;
  const find = s => { setQ(s); setTab('overview'); };
  const tabs = [
    { id: 'overview', label: 'Обзор' },
    { id: 'decide', label: openDisputes + pending ? `Решения · ${openDisputes + pending}` : 'Решения' },
    { id: 'sources', label: 'Источники' },
    { id: 'fill', label: 'Заполненность' },
    { id: 'builds', label: 'Сборки' },
  ];

  return (
    <>
      <Card title="Справочник предметов" icon="📚" right={
        can('catalog.rebuild') && <button type="button" className="btn" disabled={busy} onClick={rebuild}>{busy ? 'Собираю…' : 'Пересобрать сейчас'}</button>
      }>
        {!d.version ? <Empty>Справочник ещё не собран. Первая сборка идёт через несколько минут после запуска сервера, или нажмите «Пересобрать сейчас».</Empty> : (
          <p className="muted small">Версия <b>{d.version}</b> · собран {when(d.builtAt)} · следующая сборка {when(d.nextAt)}
            {d.hypixel?.updatedAt ? <><br />Данные Hypixel обновлены {when(d.hypixel.updatedAt)}. Раз в {d.hypixel.everyMin} мин сайт проверяет данные и посты Hypixel и при обновлении сразу пересобирает справочник.</> : null}</p>
        )}
        {h?.stale ? <p className="small ct-warn">После данных Hypixel ({when(d.hypixel?.updatedAt)}) вышел патч ({when(h.dates?.lastPatch)}). Где Hypixel и NEU расходятся, Hypixel может быть старым: такие споры помечены.</p> : null}
        {d.lastError ? <p className="small" style={{ color: 'var(--bad, #e66)' }}>Последняя сборка не удалась ({when(d.lastError.at)}): {d.lastError.message}. Сайт работает на прошлой версии.</p> : null}
        {r ? (
          <div className="stats-row">
            <Stat label="Вещей" value={num(r.totals.items)} sub={`в обоих источниках ${num(r.totals.inBoth)}`} />
            <Stat label="Способов получения" value={num(r.totals.sources)} />
            <Stat label="Узлов графа" value={num(r.totals.nodes)} />
            <Stat label="Связей" value={num(r.totals.edges)} />
            <Stat label="Без способа получения" value={num(r.noSource.withoutText)} sub={`ещё ${num(r.noSource.count - r.noSource.withoutText)} только с текстом`} />
          </div>
        ) : null}
      </Card>

      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'overview' ? (
        <>
          <ItemSearch q={q} />
          <HealthCard h={h} onFind={find} />
        </>
      ) : null}

      {tab === 'decide' ? (
        <>
          <ImpactCard />
          <DisputesCard />
          {d.watch ? <CatalogWatch w={d.watch} onDecide={can('catalog.review') && ((id, act) => fetch(`/api/admin/catalog/review/${encodeURIComponent(id)}/${act}`, { method: 'POST' }).then(load))} onAcceptGuard={can('catalog.review') && (hash => fetch(`/api/admin/catalog/guard/accept?hash=${encodeURIComponent(hash || '')}`, { method: 'POST' }).then(async r => { const err = r.ok ? null : (await r.json().catch(() => ({}))).error || 'Не удалось принять сборку'; await load(); return err; }))} /> : null}
          {r?.diff && !d.watch ? (
            <Card title={`Что изменилось с ${r.diff.from}`} icon="🔄">
              <p className="small">Новых вещей: <b>{num(r.diff.addedCount)}</b> · пропало: <b>{num(r.diff.removedCount)}</b> · изменилось: <b>{num(r.diff.changedCount)}</b></p>
              {r.diff.added?.length ? <p className="muted small">Новые: {r.diff.added.slice(0, 60).join(', ')}</p> : null}
              {r.diff.removed?.length ? <p className="muted small">Пропали: {r.diff.removed.slice(0, 60).join(', ')}</p> : null}
              {r.diff.changed?.length ? <p className="muted small">Изменились: {r.diff.changed.slice(0, 40).map(c => `${c.id} (${c.fields.join(', ')})`).join('; ')}</p> : null}
            </Card>
          ) : null}
        </>
      ) : null}

      {tab === 'sources' ? <SourcesCard d={d} h={h} /> : null}

      {tab === 'fill' && r ? (
        <>
          <Card title="Что заполнено" icon="✅">
            <div className="ct-cards">
              {entries(r.fields).map(([f, v]) => (
                <div key={f} className="ct-item">
                  <div className="ct-row static"><span className="ct-name"><b>{FIELD_NAMES[f] || f}</b></span><span>{num(v.n)} · {v.pct}%</span></div>
                  <p className="muted small">{entries(v.from).map(([k, n]) => `${k} ${num(n)}`).join(', ') || '—'}</p>
                </div>
              ))}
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
            <p className="small"><b>Не сопоставлены id</b> (SkyHanni, вики): {num(r.unresolved.count)}</p>
            {r.unresolved.list?.length ? <p className="muted small">{r.unresolved.list.slice(0, 50).map(u => u.raw).join(', ')}</p> : null}
            <p className="small"><b>Ссылки на неизвестные узлы:</b> {num(r.stubs.count)}</p>
            <Chips data={r.stubs.byKind} />
            <p className="small"><b>Новые поля у Hypixel</b> (схема их ещё не читает):</p>
            <Chips data={r.newHypixelKeys} />
            <p className="small"><b>Неиспользуемые файлы SkyHanni:</b> {r.skyhanniUnused?.length ? r.skyhanniUnused.join(', ') : 'нет'}</p>
          </Card>

          {r.modResearch?.length ? <ModResearchCard list={r.modResearch} noSource={r.noSource} /> : null}

          {r.labels ? <LabelsCard l={r.labels} /> : null}
        </>
      ) : null}

      {tab === 'builds' ? (
        d.history?.length ? (
          <Card title="Прошлые сборки" icon="🕘">
            <div className="ct-cards">
              {d.history.map(b => (
                <div key={b.version + b.at} className="ct-item">
                  <div className="ct-row static"><span className="ct-name"><b>{when(b.at)}</b></span><span className="muted small">{b.reason} · {(b.ms / 1000).toFixed(1)} с</span></div>
                  <p className="small">Вещей {num(b.items)} · связей {num(b.edges)} · без источника {num(b.noSource)} · новых {num(b.added)}</p>
                  {b.impact ? <p className="small muted">Пересчёт профилей: изменений {num(b.impact.total)}, без прямой причины {num(b.impact.unexplained)}, проблем в советах {num(b.impact.problems)}{b.impact.codeChanged ? ' · сборки разных версий core' : ''}</p> : null}
                </div>
              ))}
            </div>
          </Card>
        ) : <Card title="Прошлые сборки" icon="🕘"><Empty>Сборок ещё не было.</Empty></Card>
      ) : null}
    </>
  );
}
