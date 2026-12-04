import { openNewsLink } from '../newsLinks.jsx';
import { useState } from 'react';
import { ItemIcon } from './ItemIcon.jsx';
import { Progress } from './ui.jsx';
import { coins, RARITY_COLOR } from '../api.js';
import { Rich, RefLink } from '../guides/Rich.jsx';

const KIND_RU = { weapon: 'оружие', armor: 'броня', equipment: 'экипировка', accessory: 'аксессуар', tool: 'инструмент', pet: 'питомец', other: 'предмет' };

function Step({ s, open, isDrill }) {
  return (
    <li className={`upg-step${s.locked ? ' locked' : ''}`}>
      <span className="upg-num">{s.order}</span>
      <div className="grow">
        <div className="upg-title"><Rich text={s.title} /></div>
        <div className="muted tiny">
          сейчас: {s.current}
          {s.locked ? ` · ${s.locked}` : ''}
          {s.why ? <> · <Rich text={s.why} /></> : ''}
        </div>
        <Gain s={s} />
        {s.alternatives && <div className="tiny muted">{s.alternatives.map(a => <span key={a.id}><RefLink refKey={'i:' + a.id}>{a.id === 'GOBLIN_OMELETTE_BLUE_CHEESE' ? 'Blue Cheese Goblin Omelette' : 'Sunny Side Goblin Omelette'}</RefLink>{a.price ? ` · ${coins(a.price)}` : ''}{' '}</span>)}</div>}
        {s.note && <div className="muted tiny"><Rich text={s.note} /></div>}
      </div>
      <div className="upg-parts">
        {(s.parts || []).filter(p => p.id).slice(0, 3).map(p => (
          <span key={p.id} className="upg-part" title={`${p.id}${p.price ? ` · ${coins(p.price)} за шт.` : ''}`}>
            <ItemIcon id={p.id} size={24} onClick={() => open?.(p.id)} />
            {p.count > 1 && <span className="tiny">×{p.count >= 1000 ? `${Math.round(p.count / 100) / 10}k` : p.count}</span>}
          </span>
        ))}
      </div>
      <div className="upg-cost">{s.cost == null ? <span className="muted small" title={isDrill ? 'Цена не получена — способы получения есть в блоке «Как получить»' : 'Сейчас нельзя купить на Bazaar и аукционе — где взять, смотри в блоке «Как получить»'}>{isDrill ? 'нет цены' : 'не продаётся'}</span> : s.cost === 0 ? <span className="small">бесплатно</span> : <>{s.approx ? '≈ ' : ''}{coins(s.cost)}</>}</div>
    </li>
  );
}

// Короткое название шага для строки «Сделано: …» — без пояснения в скобках
const short = t => String(t || '').replace(/\s*\([^)]*\)\s*$/, '');

// Польза шага в цифрах: «+4 Accessory Power · 1,2 млн за 1 AP», «+1 очко Tuning»
function Gain({ s }) {
  const g = s.gain;
  if (!g) return null;
  if (g.mp) return <div className="upg-gain tiny">+{g.mp} <Rich text="Accessory Power" />{s.cost > 0 ? ` · ${coins(s.cost / g.mp)} за 1 AP` : ''}</div>;
  if (g.tuning) return <div className="upg-gain tiny">+{g.tuning} очко Tuning{s.cost > 0 ? ` · ${coins(s.cost)} за очко` : ''}</div>;
  return null;
}

/** Чек-лист улучшений своего предмета: по порядку выгоды, с ценами */
export function UpgradePlan({ copies, sel, setSel, open }) {
  const [showDone, setShowDone] = useState(false);
  const [all, setAll] = useState(false);
  const copy = copies.find(c => c.uuid === sel) || copies[0];
  const p = copy.plan;
  const isDrill = p.type === 'DRILL';
  return (
    <div className="upg">
      {copies.length > 1 && (
        <div className="chips" style={{ marginBottom: 8 }}>
          {copies.map(c => (
            <button key={c.uuid} className={`chip${c === copy ? ' active' : ''}`} onClick={() => setSel(c.uuid)} title={c.name}>
              {c.where}{c.value ? ` · ${coins(c.value)}` : ''}
            </button>
          ))}
        </div>
      )}
      <div className="upg-head">
        <Progress value={p.score / 100} max={p.score >= 100} label={isDrill ? `Чек-лист улучшений: ${p.score}%` : `Прокачано на ${p.score}%`} sub={[KIND_RU[p.kind], p.roleRu && `роль: ${p.roleRu}`].filter(Boolean).join(' · ')} />
        <div className="upg-sum small">
          {p.todo.length
            ? <>{isDrill ? 'Предложенные улучшения:' : 'До максимума:'} <b style={{ color: 'var(--gold)' }}>{coins(p.missingCost)}</b>{p.unpriced ? <span className="muted"> + {p.unpriced} {isDrill ? 'шаг(ов) без цены' : 'шаг(ов) не купить на рынке'}</span> : null}</>
            : <b style={{ color: 'var(--green)' }}>{isDrill ? 'Чек-лист выполнен ✓' : 'Всё на максимуме ✓'}</b>}
        </div>
      </div>
      {isDrill && <p className="small"><a className="link" href="#/guides/mining" onClick={e => { e.preventDefault(); openNewsLink('guides/mining', 'forge-drill'); }}><Rich text="Пошаговое улучшение бура и варианты модулей — в гайде Mining →" /></a></p>}
      {p.done.length > 0 && (
        <div className="upg-done">
          <button type="button" className="upg-done-btn" aria-expanded={showDone} onClick={() => setShowDone(v => !v)}>
            <span className="upg-done-ico" aria-hidden>✓</span>
            <span className="grow">Сделано: <Rich text={short(isDrill && p.done[0].group === 'enchant' ? p.done[0].current : p.done[0].title)} />{p.done.length > 1 ? ` и ещё ${p.done.length - 1}` : ''}</span>
            <span className="muted small">{showDone ? 'скрыть ▴' : 'показать ▾'}</span>
          </button>
          {showDone && <ol className="upg-list upg-list-done">{p.done.map(s => (
            <li key={s.key} className="upg-step done">
              <span className="upg-num done">✓</span>
              <div className="grow">
                <div className="upg-title"><Rich text={s.title} /></div>
                {s.current && <div className="muted tiny">сейчас: {s.current}</div>}
              </div>
            </li>
          ))}</ol>}
        </div>
      )}
      {p.todo.length > 0 && <ol className="upg-list">{(all ? p.todo : p.todo.slice(0, 10)).map(s => <Step key={s.key} s={s} open={open} isDrill={isDrill} />)}</ol>}
      {p.todo.length > 10 && <button className="link small upg-more" onClick={() => setAll(v => !v)}>{all ? 'Свернуть' : `Показать все шаги (ещё ${p.todo.length - 10})`}</button>}
      <p className="muted tiny" style={{ marginTop: 8 }}>
        {isDrill ? <>Порядок учитывает условную важность и цену, а не окупаемость. Процент показывает выполнение чек-листа, а не прирост добычи или урона.
        Сумма — покупка предложенных улучшений без продажи старых деталей; замена самого предмета не включена.</> : <>Порядок — по выгоде: сначала то, что даёт больше силы за меньшие деньги. Цены — за сколько купить прямо сейчас: Bazaar (Instant Buy) и самые дешёвые лоты аукциона. «Максимум» — мета-сборка для роли, а не всё подряд: например, Knockback на меч не советуется.</>}
      </p>
    </div>
  );
}

export const copyColor = c => RARITY_COLOR[c?.rarity] || undefined;
