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

export function Progress({ have, need, thin }) {
  if (need == null || have == null) return null;
  const pct = Math.max(2, Math.min(100, Math.round((have / need) * 100)));
  return <span className={`rp-prog${thin ? " thin" : ""}`} title={`${have} из ${need}`}><i style={{ width: `${pct}%` }} /><b>{have} / {need}</b></span>;
}


// шаблонные фразы, которые ничего не говорят игроку: не показываем
const BOILER = [/^Каждый уровень даёт статы/i, /ступень заменяется старшей/i, /^До \d+\s*—\s*[\d\s]+опыта/i, /Skill Average сейчас/i, /^линия .+ → /i];
const clean = t => (t && !BOILER.some(r => r.test(t)) ? t : null);
// «Откроет: A, B (ещё нужно C)» → чипы; иначе одна строка текста
function whyOf(s) {
  const w = s.why?.[0]?.why || '';
  const m = /^Откроет(?: на [^:]+)?:\s*(.+)$/.exec(w);
  if (m) return { opens: m[1].split(/,\s(?![^()]*\))/).slice(0, 3), text: null };
  return { opens: [], text: clean(w) };
}
const isSetup = s => /^feature:museum_api$/.test(s.id);
const ico = s => s.icon || (s.id.startsWith('item:') ? s.id.slice(5) : null);
const TIME = { минуты: '⏱ минуты', часы: '⏱ часы', дни: '⏱ дни', долго: '⏱ долго' };

function HowBlock({ s }) {
  const L = s.legacy; const app = useApp(); const openItem = id => app?.openItem?.(id);
  const calc = clean(L?.calc); const lwhy = clean(L?.why); const note = !L ? clean(s.note) : null;
  const how = (L?.how || []).filter(h => clean(h));
  return (
    <div className="rp-how">
      {note && <p><Rich text={note} /></p>}
      {lwhy && <p><Rich text={lwhy} /></p>}
      {calc && <p className="muted"><Rich text={calc} /></p>}
      {s.howSteps?.length > 0 && <ol>{s.howSteps.map((h, j) => <li key={j}><b>{h.title}.</b> <Rich text={h.text} /></li>)}</ol>}
      {how.length > 0 && <ul>{how.map((h, j) => <li key={j}><Rich text={h} /></li>)}</ul>}
      {s.acquire?.length > 0 && <p className="muted">Откуда: {s.acquire.map(a => title(a.title)).join(' · ')}</p>}
      {L?.items?.length > 0 && <div className="item-row">{L.items.map(id => <ItemIcon key={id} id={id} size={36} slot onClick={() => openItem(id)} title={L.itemNames?.[id] || id} />)}</div>}
      <div className="rp-links">
        {L?.guide?.id && <a className="link" href={`#/guides/${L.guide.id}`} onClick={e => { e.preventDefault(); openNewsLink(`guides/${L.guide.id}`, L.guide.anchor); }}>Гайд: {L.guide.title} →</a>}
        {s.howto && !s.howSteps && <a className="link" href={`#/guides/howto/${s.howto}`}>Пошагово →</a>}
      </div>
    </div>
  );
}
const hasHow = s => !!(s.howSteps?.length || s.legacy?.how?.some(h => clean(h)) || clean(s.legacy?.calc) || clean(s.legacy?.why) || (!s.legacy && clean(s.note)) || s.acquire?.length || s.legacy?.items?.length || s.legacy?.guide?.id || s.howto);

/** Карточка шага: big — главный шаг (крупно), иначе компактная строка. «Как» раскрывается по клику. */
export function Step({ s, first = false, stage }) {
  const [open, setOpen] = useState(false);
  const app = useApp(); const openItem = id => app?.openItem?.(id);
  const L = s.legacy; const icon = ico(s); const w = whyOf(s);
  const time = s.time ? (TIME[s.time] || `⏱ ${s.time}`) : null;
  const stageChip = s.stageRu && s.stageRu !== stage ? s.stageRu : null;
  return (
    <li className={`rp-step ${first ? 'big' : 'mini'} ${open ? 'open' : ''}`}>
      <span className="rp-ico">{icon ? <ItemIcon id={icon} size={first ? 56 : 40} onClick={() => openItem(icon)} /> : <span className="rp-dot" />}</span>
      <div className="rp-body">
        <div className="rp-head"><span className="rp-branch">{BRANCH[s.branch] || s.branch}</span>{stageChip && <span className="rp-stage">{stageChip}</span>}</div>
        <h3>{title(s.title)}</h3>
        {w.text && <p className="rp-line">{w.text}</p>}
        {w.opens.length > 0 && <div className="rp-opens"><span className="rp-arrow">→ откроет</span>{w.opens.map(o => <span key={o} className="rp-chip">{o}</span>)}</div>}
        <div className="rp-meta">
          <Progress have={s.have} need={s.need} />
          {time && <Badge>{time}</Badge>}
          {s.cost > 0 && <Badge color="#ffd25a">~{coins(s.cost)}</Badge>}
          {HOW[s.how] && <Badge>{HOW[s.how]}</Badge>}
          {hasHow(s) && <button className="rp-how-btn" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? 'Свернуть' : 'Как'}</button>}
        </div>
        {open && <HowBlock s={s} />}
      </div>
    </li>
  );
}

function Tile({ m }) {
  const [open, setOpen] = useState(false);
  const icon = m.icon || (m.id.startsWith('item:') ? m.id.slice(5) : null);
  const w = whyOf(m);
  return (
    <li className={`rp-tile ${open ? 'open' : ''}`}>
      <button className="rp-tile-btn" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <ItemIcon id={icon || 'BARRIER'} size={32} />
        <span className="rp-tile-t"><span className="rp-branch">{BRANCH[m.branch] || m.branch}</span><b>{title(m.title)}</b></span>
        <Progress have={m.have} need={m.need} thin />{m.left && m.need == null && <span className="rp-left">{m.left}</span>}
      </button>
      {open && <div className="rp-tile-more">{w.text && <p>{w.text}</p>}{w.opens.length > 0 && <div className="rp-opens"><span className="rp-arrow">→ откроет</span>{w.opens.map(o => <span key={o} className="rp-chip">{o}</span>)}</div>}</div>}
    </li>
  );
}

export default function RoutePlan() {
  const [style, setStyle] = useState('auto');
  const { data, loading, error } = useApi(`/plan-view?style=${style}`, [style], { keep: true });
  const [setupOpen, setSetupOpen] = useState(false);
  if (!data && loading) return <Empty>Считаю маршрут…</Empty>;
  if (!data) return <Empty>{error ? 'Маршрут пока недоступен.' : 'Маршрут появится после загрузки профиля.'}</Empty>;
  const locked = !data.mode.market;
  const setup = data.now.filter(isSetup), steps = data.now.filter(s => !isSetup(s));
  const stage = data.stage?.label;
  return (
    <div className="rp">
      <div className="rp-top">
        <div><h2 className="rp-title">Что делать сейчас</h2><span className="muted small">{stage} · профиль: {data.mode.label}</span></div>
        <div className="chips" role="group" aria-label="Стиль">
          {STYLES.map(([id, label]) => <button key={id} className={(locked ? 'farm' : style) === id ? 'chip active' : 'chip'} disabled={locked && id !== 'farm'} onClick={() => setStyle(id)}>{label}</button>)}
        </div>
      </div>
      {data.mode.note && <p className="muted small rp-note"><Rich text={data.mode.note} /></p>}
      {setup.map(s => (
        <div key={s.id} className="rp-strip">
          <span>⚙ {title(s.title)}: {clean(s.legacy?.why) ? <Rich text={(s.legacy.why || '').split('. ')[0]} /> : 'нужна настройка в игре'}</span>
          {hasHow(s) && <button className="rp-how-btn" onClick={() => setSetupOpen(o => !o)}>{setupOpen ? 'Свернуть' : 'Как'}</button>}
          {setupOpen && <HowBlock s={s} />}
        </div>
      ))}
      {data.tips?.length > 0 && <div className="rp-tips">{data.tips.map(t => <span key={t.id} className="rp-tip"><ItemIcon id={t.icon} size={20} /><b>Совет: {t.title}</b> {t.text}{t.cost > 0 && <> · ~{coins(t.cost)}</>}{t.bits > 0 && <> · {t.bits} Bits</>}</span>)}</div>}
      {steps[0] && <ol className="rp-list"><Step s={steps[0]} first stage={stage} /></ol>}
      {steps.length > 1 && <><h3 className="rp-h">Дальше</h3><ol className="rp-list">{steps.slice(1, 3).map(s => <Step key={s.id} s={s} stage={stage} />)}</ol></>}
      {(steps.length > 3 || data.more?.length > 0) && (
        <>
          <h3 className="rp-h">Другие направления</h3>
          <ul className="rp-tiles">{[...steps.slice(3).map(s => ({ ...s })), ...(data.more || [])].map(m => <Tile key={m.id} m={m} />)}</ul>
        </>
      )}
      {data.next.length > 0 && (
        <details className="rp-later">
          <summary>Что откроется дальше ({data.next.length})</summary>
          <ul className="rp-next">
            {data.next.map(g => (
              <li key={g.blocker.id} className="rp-gate">
                <div className="rp-gate-head"><ItemIcon id={g.blocker.icon || 'BARRIER'} size={32} /><b>{title(g.blocker.title)}</b><Progress have={g.blocker.have} need={g.blocker.need} />{g.blocker.ready && g.blocker.need == null && !g.blocker.power && !g.blocker.link && <Badge>можно сейчас</Badge>}</div>
                {g.blocker.needs?.length > 0 && <p className="rp-line">нужно сначала: {g.blocker.needs.map(n => `${title(n.title)}${n.need != null ? ` (${n.have ?? 0}/${n.need})` : ''}`).join(', ')}</p>}
                {g.blocker.link === 'money' && <p className="rp-line"><a className="link" href="#/money">Способы заработка →</a></p>}
                <div className="rp-opens"><span className="rp-arrow">→ откроет</span>{g.unlocks.map(u => <span key={u.id} className="rp-chip">{title(u.title)}</span>)}</div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
