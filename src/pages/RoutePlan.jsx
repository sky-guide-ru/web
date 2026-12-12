// «Что делать» на графе справочника: игрок выбирает направления, шаги показываются только по ним; отдельно — дополнительные занятия.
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
const BOILER = [/^следующий тир/i, /^следующая ступень/i, /следующий шаг после/i, /следующий (рубеж|уровень)/i, /^Каждый уровень даёт статы/i, /ступень заменяется старшей/i, /^До \d+\s*—\s*[\d\s]+опыта/i, /Skill Average сейчас/i, /^линия .+ → /i];
const clean = t => (t && !BOILER.some(r => r.test(t)) ? t : null);
// «Откроет: A, B (ещё нужно C)» → чипы; иначе одна строка текста
function whyOf(s) {
  const w = s.why?.[0]?.why || '';
  const m = /^Откроет:\s*(.+)$/.exec(w); // «Откроет на Mining 12: …» остаётся строкой: чип читался бы как «на этом шаге»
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

const FOCUS_KEY = 'sb-plan-focus';
const readFocus = () => { try { const v = JSON.parse(localStorage.getItem(FOCUS_KEY) || '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(0, 12) : []; } catch { return []; } };

/** Плитка направления: игрок сам отмечает, чем хочет заняться; под названием — ближайший шаг этой ветки */
function Direction({ d, on, toggle }) {
  return (
    <li>
      <button className={`rp-dir${on ? ' on' : ''}`} aria-pressed={on} onClick={() => toggle(d.id)}>
        <ItemIcon id={d.icon || 'BARRIER'} size={32} />
        <span className="rp-dir-t"><b>{BRANCH[d.id] || d.id}</b><span>{title(d.title)}</span></span>
        {d.hint && <span className="rp-dir-hint">ближе всего</span>}
        <Progress have={d.have} need={d.need} thin />
      </button>
    </li>
  );
}

export default function RoutePlan() {
  const [style, setStyle] = useState('auto');
  const [focus, setFocus] = useState(readFocus);
  const { data, loading, error } = useApi(`/plan-view?style=${style}&focus=${focus.join(',')}`, [style, focus.join(',')], { keep: true });
  const [setupOpen, setSetupOpen] = useState(false);
  if (!data && loading) return <Empty>Считаю маршрут…</Empty>;
  if (!data) return <Empty>{error ? 'Маршрут пока недоступен.' : 'Маршрут появится после загрузки профиля.'}</Empty>;
  const locked = !data.mode.market;
  const stage = data.stage?.label;
  const toggle = id => setFocus(f => { const n = f.includes(id) ? f.filter(x => x !== id) : [...f, id]; try { localStorage.setItem(FOCUS_KEY, JSON.stringify(n)); } catch { /* приватный режим */ } return n; });
  const chosen = new Set(data.focus || []);
  const steps = data.now || [];
  return (
    <div className="rp">
      <div className="rp-top">
        <div><h2 className="rp-title">Что делать</h2><span className="muted small">{stage} · профиль: {data.mode.label}</span></div>
        <div className="chips" role="group" aria-label="Стиль">
          {STYLES.map(([id, label]) => <button key={id} className={(locked ? 'farm' : style) === id ? 'chip active' : 'chip'} disabled={locked && id !== 'farm'} onClick={() => setStyle(id)}>{label}</button>)}
        </div>
      </div>
      {data.mode.note && <p className="muted small rp-note"><Rich text={data.mode.note} /></p>}
      {(data.setup || []).map(s => (
        <div key={s.id} className="rp-strip">
          <span>⚙ {title(s.title)}: {clean(s.legacy?.why) ? <Rich text={(s.legacy.why || '').split('. ')[0]} /> : 'нужна настройка в игре'}</span>
          {hasHow(s) && <button className="rp-how-btn" onClick={() => setSetupOpen(o => !o)}>{setupOpen ? 'Свернуть' : 'Как'}</button>}
          {setupOpen && <HowBlock s={s} />}
        </div>
      ))}
      <section data-news="directions">
        <h3 className="rp-h">Чем хочешь заняться?</h3>
        <p className="muted small rp-sub">Отметь одно или несколько направлений: шаги ниже будут только по ним.</p>
        <ul className="rp-dirs">
          {data.directions.map(d => <Direction key={d.id} d={d} on={chosen.has(d.id)} toggle={toggle} />)}
          {!locked && <li><a className="rp-dir link-tile" href="#/money"><ItemIcon id="GOLD_INGOT" size={32} /><span className="rp-dir-t"><b>Деньги</b><span>Способы заработка под твой профиль →</span></span></a></li>}
        </ul>
      </section>
      {steps.length > 0 && (
        <section data-news="steps">
          <h3 className="rp-h">Твои шаги</h3>
          {data.tips?.length > 0 && <div className="rp-tips">{data.tips.map(t => <span key={t.id} className="rp-tip"><ItemIcon id={t.icon} size={20} /><b>Совет: {t.title}</b> {t.text}{t.cost > 0 && <> · ~{coins(t.cost)}</>}{t.bits > 0 && <> · {t.bits} Bits</>}</span>)}</div>}
          <ol className="rp-list">{steps.map((s, i) => <Step key={s.id} s={s} first={i === 0} stage={stage} />)}</ol>
        </section>
      )}
      {chosen.size > 0 && steps.length === 0 && <p className="muted">По выбранным направлениям посильных шагов сейчас нет. Причины ниже.</p>}
      {data.skipped?.length > 0 && (
        <section className="rp-skipped">
          <h4>Пока не по силам</h4>
          <ul>{data.skipped.map(x => <li key={x.id}><span className="rp-extra-ico sm"><ItemIcon id={x.icon || 'BARRIER'} size={20} /></span><span><b>{title(x.title)}</b>: {x.reason}</span></li>)}</ul>
        </section>
      )}
      {data.extras?.length > 0 && (
        <section data-news="extras">
          <h3 className="rp-h">Дополнительные занятия</h3>
          <p className="muted small rp-sub">Полезны при любом пути, можно делать между делом.</p>
          <ul className="rp-extras">
            {data.extras.map(x => (
              <li key={x.id} className="rp-extra">
                <span className="rp-extra-ico"><ItemIcon id={x.icon || 'BARRIER'} size={32} /></span>
                <div><b>{title(x.title)}</b><p><Rich text={x.gives} /></p><Progress have={x.have} need={x.need} thin />{x.howto && <a className="link" href={`#/guides/howto/${x.howto}`}>Пошагово →</a>}</div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
