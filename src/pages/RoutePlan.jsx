// «Что делать» на графе справочника: шаги «сейчас» и «следующие этапы» (что сделать сначала, чтобы открылось остальное).
import { useState } from 'react';
import { Card, Empty, Badge } from '../components/ui.jsx';
import { useApi } from '../api.js';
import { ItemIcon } from '../components/ItemIcon.jsx';
import { useApp } from '../App.jsx';
import { Rich } from '../guides/Rich.jsx';
import './RoutePlan.css';

const BRANCH = { combat: 'Combat', mining: 'Mining', farming: 'Farming', foraging: 'Foraging', fishing: 'Fishing', dungeons: 'Dungeons', slayers: 'Slayers', kuudra: 'Kuudra', dragons: 'Dragons', accessories: 'Accessories', rift: 'Rift', taming: 'Taming' };
const STYLES = [['auto', 'Авто'], ['buy', 'Покупать'], ['farm', 'Фармить сам']];
const HOW = { buy: 'купить', farm: 'добыть самому', 'farm-or-buy': 'добыть или купить' };
const title = t => t?.ru || t?.en || '';

function Progress({ have, need }) {
  if (need == null || have == null) return null;
  const pct = Math.max(2, Math.min(100, Math.round((have / need) * 100)));
  return <span className="rp-prog" title={`${have} из ${need}`}><i style={{ width: `${pct}%` }} /><b>{have} / {need}</b></span>;
}

function Step({ s, first }) {
  const app = useApp(); const openItem = id => app?.openItem?.(id);
  const item = /^item:/.test(s.id) ? s.id.slice(5) : null;
  const why = s.why?.[0]?.why;
  return (
    <li className={`rp-step ${first ? 'top' : ''}`}>
      <span className="rp-ico">{item ? <ItemIcon id={item} size={36} onClick={() => openItem(item)} /> : <span className="rp-dot" />}</span>
      <div className="rp-body">
        <div className="rp-head">
          <span className="rp-branch">{BRANCH[s.branch] || s.branch}</span>
          {HOW[s.how] && <Badge>{HOW[s.how]}</Badge>}
        </div>
        <h4>{title(s.title)}</h4>
        <Progress have={s.have} need={s.need} />
        {why && <p className="rp-why muted small"><Rich text={`Зачем: ${why}`} /></p>}
        {s.acquire?.length > 0 && <p className="rp-where small muted">Откуда: {s.acquire.map(a => title(a.title)).join(' · ')}</p>}
        {s.howto && <a className="link small" href={`#/guides/howto/${s.howto}`}>Как это делать →</a>}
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
      <Card className="span-12" title="Что делать сейчас" right={<span className="muted small">этап: <b>{data.stage?.id}</b> · профиль: {data.mode.label}</span>}>
        <div className="rp-controls">
          <div className="chips" role="group" aria-label="Стиль">
            {STYLES.map(([id, label]) => <button key={id} className={(locked ? 'farm' : style) === id ? 'chip active' : 'chip'} disabled={locked && id !== 'farm'} onClick={() => setStyle(id)}>{label}</button>)}
          </div>
          {data.mode.note && <p className="muted small rp-note"><Rich text={data.mode.note} /></p>}
        </div>
        <ol className="rp-list">{data.now.map((s, i) => <Step key={s.id} s={s} first={i === 0} />)}</ol>
      </Card>
      {data.next.length > 0 && (
        <Card className="span-12" title="Следующие этапы" right={<span className="muted small">сделай шаг слева — откроется то, что справа</span>}>
          <ul className="rp-next">
            {data.next.map(g => (
              <li key={g.blocker.id} className="rp-gate">
                <div className="rp-gate-head"><span className="rp-branch">{BRANCH[g.blocker.branch] || g.blocker.branch}</span><b>{title(g.blocker.title)}</b><Progress have={g.blocker.have} need={g.blocker.need} /></div>
                <div className="rp-opens"><span className="muted small">откроет:</span> {g.unlocks.map(u => <span key={u.id} className="rp-chip">{title(u.title)}</span>)}</div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
