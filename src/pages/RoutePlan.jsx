// «Что делать» на графе справочника: шаги «сейчас» и «следующие этапы» (что сделать сначала, чтобы открылось остальное).
import { useState } from 'react';
import { Card, Empty, Badge } from '../components/ui.jsx';
import { useApi, coins } from '../api.js';
import { openNewsLink } from '../newsLinks.jsx';
import { ItemIcon } from '../components/ItemIcon.jsx';
import { useApp } from '../App.jsx';
import { Rich } from '../guides/Rich.jsx';
import './RoutePlan.css';

const BRANCH = { combat: 'Combat', mining: 'Mining', farming: 'Farming', foraging: 'Foraging', fishing: 'Fishing', dungeons: 'Dungeons', slayers: 'Slayers', kuudra: 'Kuudra', dragons: 'Dragons', accessories: 'Accessories', rift: 'Rift', taming: 'Taming', alchemy: 'Alchemy', enchanting: 'Enchanting', carpentry: 'Carpentry', hunting: 'Hunting', pets: 'Питомцы', bestiary: 'Bestiary', misc: 'Прочее', minions: 'Minions', museum: 'Museum', market: 'Деньги', essence: 'Essence' };
const STYLES = [['auto', 'Авто'], ['buy', 'Покупать'], ['farm', 'Фармить сам']];
const HOW = { buy: 'купить', farm: 'добыть самому', 'farm-or-buy': 'добыть или купить' };
const title = t => t?.ru || t?.en || '';

export function Progress({ have, need }) {
  if (need == null || have == null) return null;
  const pct = Math.max(2, Math.min(100, Math.round((have / need) * 100)));
  return <span className="rp-prog" title={`${have} из ${need}`}><i style={{ width: `${pct}%` }} /><b>{have} / {need}</b></span>;
}

export function Step({ s, first }) {
  const app = useApp(); const openItem = id => app?.openItem?.(id);
  const L = s.legacy;
  const icon = s.icon || (s.id.startsWith('item:') ? s.id.slice(5) : null);
  const why = s.why?.[0]?.why;
  const payoff = L?.payoff && !String(L.why || '').toLowerCase().startsWith(String(L.payoff).toLowerCase().replace(/\.$/, '')) ? L.payoff : null;
  return (
    <li className={`rp-step ${first ? 'top' : ''}`}>
      <span className="rp-ico">{icon ? <ItemIcon id={icon} size={36} onClick={() => openItem(icon)} /> : <span className="rp-dot" />}</span>
      <div className="rp-body">
        <div className="rp-head">
          <span className="rp-branch">{BRANCH[s.branch] || s.branch}</span>
          {s.stageRu && <span className="rp-stage">{s.stageRu}</span>}
          {HOW[s.how] && <Badge>{HOW[s.how]}</Badge>}
          {L?.effort && <Badge>{L.effort}</Badge>}
        </div>
        <h4>{title(s.title)}</h4>
        <Progress have={s.have} need={s.need} />
        {why && <p className="rp-why small"><Rich text={`Зачем: ${why}`} /></p>}
        {L?.why && <p className="rp-why small muted"><Rich text={L.why} /></p>}
        {L?.calc && <div className="step-calc small"><Rich text={L.calc} /></div>}
        {(L?.cost > 0 || payoff) && <div className="cost-line">{L.cost > 0 && <Badge color="#ffd25a">~{coins(L.cost)}</Badge>}{payoff && <span className="muted small"> → <Rich text={payoff} /></span>}</div>}
        {s.note && !L && <p className="rp-why small muted"><Rich text={s.note} /></p>}
        {L?.how?.length > 0 && <ul className="how">{L.how.map((h, j) => <li key={j}><Rich text={h} /></li>)}</ul>}
        {s.howSteps?.length > 0 && <ol className="how">{s.howSteps.map((h, j) => <li key={j}><b>{h.title}.</b> <Rich text={h.text} /></li>)}</ol>}
        {s.acquire?.length > 0 && <p className="rp-where small muted">Откуда: {s.acquire.map(a => title(a.title)).join(' · ')}</p>}
        {L?.items?.length > 0 && <div className="item-row">{L.items.map(id => <ItemIcon key={id} id={id} size={36} slot onClick={() => openItem(id)} title={L.itemNames?.[id] || id} />)}</div>}
        <div className="rp-links">
          {L?.guide?.id && <a className="link small step-guide" href={`#/guides/${L.guide.id}`} onClick={e => { e.preventDefault(); openNewsLink(`guides/${L.guide.id}`, L.guide.anchor); }}>Гайд: {L.guide.title} →</a>}
          {s.howto && <a className="link small" href={`#/guides/howto/${s.howto}`}>Как это делать →</a>}
        </div>
      </div>
    </li>
  );
}

export default function RoutePlan() {
  const [style, setStyle] = useState('auto');
  const { data, loading, error } = useApi(`/plan-view?style=${style}`, [style], { keep: true });
  if (!data && loading) return <Empty>Считаю маршрут…</Empty>;
  if (!data) return <Empty>{error ? 'Маршрут пока недоступен.' : 'Маршрут появится после загрузки профиля.'}</Empty>;
  const locked = !data.mode.market;
  return (
    <div className="grid rp">
      <Card className="span-12" title="Что делать сейчас" right={<span className="muted small">{data.stage?.label} · профиль: {data.mode.label}</span>}>
        <div className="rp-controls">
          <div className="chips" role="group" aria-label="Стиль">
            {STYLES.map(([id, label]) => <button key={id} className={(locked ? 'farm' : style) === id ? 'chip active' : 'chip'} disabled={locked && id !== 'farm'} onClick={() => setStyle(id)}>{label}</button>)}
          </div>
          {data.mode.note && <p className="muted small rp-note"><Rich text={data.mode.note} /></p>}
        </div>
        <ol className="rp-list">{data.now.map((s, i) => <Step key={s.id} s={s} first={i === 0} />)}</ol>
      </Card>
      {data.more?.length > 0 && (
        <Card className="span-12" title="Другие направления" right={<span className="muted small">ближайший шаг каждой ветки — можно взять параллельно</span>}>
          <ul className="rp-next">
            {data.more.map(m => (
              <li key={m.id} className="rp-gate">
                <div className="rp-gate-head"><ItemIcon id={m.icon || 'BARRIER'} size={28} /><span className="rp-branch">{BRANCH[m.branch] || m.branch}</span><b>{title(m.title)}</b><Progress have={m.have} need={m.need} /></div>
                {m.why?.[0]?.why && <p className="rp-why small muted"><Rich text={m.why[0].why} /></p>}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {data.next.length > 0 && (
        <Card className="span-12" title="Следующие этапы" right={<span className="muted small">сделай шаг слева — откроется то, что справа</span>}>
          <ul className="rp-next">
            {data.next.map(g => (
              <li key={g.blocker.id} className="rp-gate">
                <div className="rp-gate-head"><ItemIcon id={g.blocker.icon || 'BARRIER'} size={28} /><span className="rp-branch">{BRANCH[g.blocker.branch] || g.blocker.branch}</span><b>{title(g.blocker.title)}</b><Progress have={g.blocker.have} need={g.blocker.need} />{g.blocker.ready && g.blocker.need == null && !g.blocker.power && !g.blocker.link && <Badge>можно сейчас</Badge>}</div>
                {g.blocker.needs?.length > 0 && <p className="rp-why small muted">Сначала: {g.blocker.needs.map(n => `${title(n.title)}${n.need != null ? ` (${n.have ?? 0}/${n.need})` : ''}`).join(', ')}</p>}
                {g.blocker.link === 'money' && <p className="rp-why small muted"><a className="link" href="#/money">Способы заработка →</a></p>}
                <div className="rp-opens"><span className="muted small">откроет:</span> {g.unlocks.map(u => <span key={u.id} className="rp-chip">{title(u.title)}</span>)}</div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
