import { useState } from 'react';
import { cheapestForgeCost } from './drillCosts.js';
import { Card } from '../components/ui.jsx';
import { ItemIcon } from '../components/ItemIcon.jsx';
import { coins, num, saveLocal, useProfileStore } from '../api.js';
import { LOCALE } from '../i18n.js';
import { Rich, RefLink } from './Rich.jsx';
import { Ico } from '../components/Icons.jsx';
const hrs = h => `${(Math.round(h * 10) / 10).toLocaleString(LOCALE)} ч`;
const dur = h => (h >= 1 ? hrs(h) : h * 60 >= 1 ? `${Math.round(h * 60)} мин` : `${Math.max(1, Math.round(h * 3600))} с`);
const days = h => h < 1 ? dur(h) : h >= 24 ? `≈ ${(h / 24).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} дн.` : `≈ ${hrs(h)}`;

export function DrillCard({ f }) {
  const drills = f.drills || [];
  const [pick, setPick] = useState(() => { try { return localStorage.getItem('sb-forge-drill') || ''; } catch { return ''; } });
  // Older Forge keys omitted unrecognized Omelette variants; keep that drill selected.
  const drill = drills.find(d => d.key === pick) || drills.find(d => pick.endsWith('|') && d.key.startsWith(pick)) || drills[0] || null;
  const parts = drill ? drill.upgrades : f.parts || [];
  const firstOf = list => (list.find(p => !p.locked && p.key !== 'drill') || list[0])?.key;
  const [sel, setSel] = useState(() => firstOf(parts));
  const [ticks, setTicks] = useProfileStore('sb-forge-ticks', {});
  const tick = k => { const next = { ...ticks, [k]: !ticks[k] }; setTicks(next); };
  const choose = key => {
    setPick(key); saveLocal('sb-forge-drill', key);
    const d = drills.find(x => x.key === key);
    setSel(firstOf(d?.upgrades || []));
  };
  if (f.guest) return <Card title="Улучшить бур" news="forge-drill"><p className="muted small">Введи свой ник на «Обзоре» — здесь появятся твой бур, его детали и пошаговые цепочки рецептов.</p></Card>;
  const place = d => (d.where?.length ? d.where.join(', ') : '') + (d.count > 1 ? ` ×${d.count}` : '');
  return (
    <Card title="Улучшить бур" news="forge-drill" className="forge-drill">
      {drills.length > 1 ? (
        <label className="forge-pick small">
          <span className="muted">Какой бур улучшить</span>
          <select value={drill.key} onChange={e => choose(e.target.value)}>
            {drills.map(d => <option key={d.key} value={d.key}>{d.name}{place(d) ? ` — ${place(d)}` : ''}</option>)}
          </select>
        </label>
      ) : (
        <p className="muted small">{drill ? <>Твой бур: <RefLink refKey={'i:' + drill.id}>{drill.name}</RefLink>{place(drill) ? ` · ${place(drill)}` : ''}</>
          : f.drill ? <>Твой бур: <RefLink refKey={'i:' + f.drill.id}>{f.drill.name}</RefLink></> : 'Бура пока нет: первый — Mithril Drill SX-R226.'}</p>
      )}
      {parts.map(p => (
        <div key={p.key}>
          <button type="button" className={`forge-part ${sel === p.key ? 'sel' : ''}`} onClick={() => setSel(sel === p.key ? null : p.key)} aria-expanded={sel === p.key}>
            <ItemIcon id={p.next} size={28} />
            <span className="forge-part-main">
              <span className="tiny muted">{p.label}</span>
              <span className="forge-part-name">{p.currentName || <span className="muted">нет</span>} <span className="muted">→</span> {p.nextName}</span>
            </span>
            <span className="tiny muted forge-part-side">{p.locked ? <span className="red"><Ico name="lock" size={11} /> {p.locked}</span> : p.why || days(p.hours)} {sel === p.key ? '▴' : '▾'}</span>
          </button>
          {sel === p.key && <Chain p={p} f={f} ticks={ticks} tick={tick} />}
        </div>
      ))}
    </Card>
  );
}

function Chain({ p, f, ticks, tick }) {
  const leftH = p.hours;
  const buy = p.materials.filter(x => x.missing > 0 && x.id !== 'SKYBLOCK_COIN');
  const coinsNeed = p.materials.find(x => x.id === 'SKYBLOCK_COIN');
  const forgeCost = cheapestForgeCost(p);
  const cheaper = forgeCost != null && p.readyPrice ? (forgeCost < p.readyPrice ? 'ковать выгоднее' : 'дешевле купить готовый') : null;
  return (
    <div className="forge-chain">
      <div className="small"><b>Пошагово: <RefLink refKey={'i:' + p.next}>{p.nextName}</RefLink></b></div>
      {p.steps.map(s => {
        const k = `${p.next}:${s.id}`;
        const done = s.done || ticks[k];
        return (
          <div key={s.id} className={`forge-step ${done ? 'done' : ''}`}>
            <button type="button" className={`forge-ck ${done ? 'ok' : ''}`} onClick={() => !s.done && tick(k)} disabled={s.done}
              aria-label={done ? 'Сделано' : 'Отметить сделанным'}>{done ? '✓' : ''}</button>
            <div>
              <div className="forge-row-name">{s.need > 1 ? `${num(s.need)}× ` : ''}<RefLink refKey={'i:' + s.id}>{s.name}</RefLink></div>
              <div className="tiny muted">{s.durationH > 0.05 ? `по ${dur(s.durationH)}` : 'сразу'} · {s.inputs.map((i, j) => <span key={i.id}>{j ? ', ' : ''}{num(i.n)} <RefLink refKey={'i:' + i.id}>{i.name || nameOf(i.id, p)}</RefLink></span>)}</div>
            </div>
            <span className={`tiny ${s.done ? 'green' : s.have ? 'gold' : 'muted'}`}>{s.id === p.next ? 'в конце' : s.done ? `есть ${num(s.have)}` : s.have ? `есть ${num(s.have)} из ${num(s.need)}` : 'нет'}</span>
          </div>
        );
      })}
      <div className="forge-sum">
        <div><span className="tiny muted">Ковка всей цепочки</span><b>{days(leftH)}</b><span className="tiny muted">на {f.slots} сл.</span></div>
        <div><span className="tiny muted">Сырьё цепочки</span>
          {f.noMarket ? <><b>{buy.length ? `${buy.length} вид.` : 'всё есть'}</b><span className="tiny muted">{buy.length ? 'добыть' : ''}</span></>
            : <><b className="gold">{p.cost == null ? '—' : coins(p.cost)}</b><span className="tiny muted">{p.cost == null ? 'нет цены' : 'докупить'}</span></>}
        </div>
        {!f.noMarket && <div><span className="tiny muted">Готовый</span><b>{p.readyPrice ? coins(p.readyPrice) : '—'}</b><span className={`tiny ${cheaper === 'ковать выгоднее' ? 'green' : 'muted'}`}>{cheaper || (p.readyPrice ? 'сравнение неполное' : 'нет цены готового')}</span></div>}
      </div>
      {!f.noMarket && p.purchaseCost != null && <p className="small"><Rich text="Докупить компоненты для финальной ковки" />: <b className="gold">{coins(p.purchaseCost)}</b>{p.recipeCost != null && <> · полный рецепт: {coins(p.recipeCost)}</>}</p>}
      {!f.noMarket && p.purchaseCost != null && <p className="tiny muted">{(p.purchaseMaterials || []).filter(x => x.missing > 0).map((x, j) => <span key={x.id}>{j ? ', ' : ''}{num(x.missing)} <RefLink refKey={'i:' + x.id}>{x.name}</RefLink></span>)}</p>}
      {buy.length > 0 && <p className="tiny muted">{f.noMarket ? 'Добыть' : 'Сырьё для всей цепочки'}: {buy.map((x, j) => <span key={x.id}>{j ? ', ' : ''}{num(x.missing)} <RefLink refKey={'i:' + x.id}>{x.name}</RefLink></span>)}{coinsNeed?.need ? ` и ${coins(coinsNeed.need)} монет` : ''}.</p>}
    </div>
  );
}

// Имя ингредиента шага: берём из материалов или шагов той же цепочки (сервер уже прислал имена)
function nameOf(id, p) {
  return p.materials.find(x => x.id === id)?.name || p.steps.find(x => x.id === id)?.name || id;
}

