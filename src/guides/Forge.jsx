import { openNewsLink } from '../newsLinks.jsx';
// Гайд «The Forge»: слоты (что куётся и когда готово), выгодные рецепты под ритм заходов, пошаговые цепочки деталей бура.
// Данные — extra.forge из core/src/guides/forge.js. У Ironman/Stranded/Bingo вместо выгодных рецептов — «Что ковать для себя».
import { useEffect, useMemo, useState } from 'react';
import { Card } from '../components/ui.jsx';
import { ItemIcon } from '../components/ItemIcon.jsx';
import { coins, num, saveLocal } from '../api.js';
import { LOCALE } from '../i18n.js';
import { useApp } from '../App.jsx';
import { GuideHero, NextSteps, Section } from './parts.jsx';
import { Rich } from './Rich.jsx';
import { Ico, Px } from '../components/Icons.jsx';

const VISIT_LABEL = { 4: 'каждые 4 ч', 12: '2 раза в день', 24: 'раз в сутки' };
const hrs = h => `${(Math.round(h * 10) / 10).toLocaleString(LOCALE)} ч`;
// длительность ковки: часть рецептов (улучшения буров, некоторые детали) куётся за секунды — «0 ч» сбивает с толку
const dur = h => (h >= 1 ? hrs(h) : h * 60 >= 1 ? `${Math.round(h * 60)} мин` : `${Math.max(1, Math.round(h * 3600))} с`);
const TAIL = 'Быстрые рецепты (секунды или минуты) забираешь в тот же заход, их доход ограничен спросом. Покупка материалов и продажа ордером на Bazaar, слотов на рецепт не больше, чем реально продать.';
const FOOT = {
  4: 'Доход в час — на твой ритм: рецепт на 3 ч при заходе каждые 4 ч держит слот 4 ч, а на 6 ч — 8 ч.',
  12: 'Доход в час — на твой ритм: рецепт на 6 ч при заходе 2 раза в день держит слот 12 ч.',
  24: 'Доход в час — на твой ритм: рецепт на 6 ч при заходе раз в сутки держит слот 24 ч.',
};
const days = h => (h >= 36 ? `≈ ${(Math.round(h / 24 * 10) / 10).toLocaleString(LOCALE)} дн.` : `≈ ${hrs(h)}`);

function left(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(m / 60);
  return h ? `${h} ч ${m % 60} мин` : `${m} мин`;
}
const clock = t => new Date(t).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });

function useStoredNum(key, init) {
  const [v, setV] = useState(() => { try { const s = Number(localStorage.getItem(key)); return s || init; } catch { return init; } });
  return [v, x => { setV(x); saveLocal(key, String(x)); }];
}

// Время на клиенте идёт само: «осталось» пересчитывается раз в минуту без запроса к серверу
function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  return now;
}

function Item({ id, size = 28 }) {
  const { openItem } = useApp();
  return <ItemIcon id={id} size={size} onClick={() => openItem(id)} />;
}

function NowCard({ list }) {
  const now = useNow();
  const free = list.filter(s => s.empty).length;
  return (
    <Card title="Сейчас в Forge" news="forge-now" right={<span className="muted small">{free ? `свободно: ${free}` : 'все слоты заняты'}</span>} className="forge-now">
      <div className="forge-slots">
        {list.map(s => {
          if (s.empty) return (
            <div key={s.slot} className="forge-slot free">
              <div className="tiny muted">Слот {s.slot}</div>
              <div className="forge-slot-name muted">пусто</div>
              {s.suggest && <div className="tiny gold">положи <Rich text={s.suggestName} item={s.suggest} /></div>}
            </div>
          );
          const ms = s.end ? s.end - now : null;
          const ready = ms != null && ms <= 0;
          const p = s.end && s.start ? Math.min(1, Math.max(0, (now - s.start) / (s.end - s.start))) : null;
          return (
            <div key={s.slot} className={`forge-slot ${ready ? 'ready' : ''}`}>
              <div className="tiny muted">Слот {s.slot}</div>
              <div className="forge-slot-name"><Item id={s.id} size={22} /> <Rich text={s.name} item={s.id} /></div>
              {ready ? <div className="tiny green">✓ готово — забери</div>
                : ms != null ? <div className="tiny muted">ещё {left(ms)} · до {clock(s.end)}</div>
                  : <div className="tiny muted">куётся</div>}
              {!ready && p != null && <div className="forge-bar"><i style={{ width: `${p * 100}%` }} /></div>}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function ProfitCard({ f }) {
  const [visit, setVisit] = useStoredNum('sb-forge-visit', 12);
  const plan = f.plans.find(p => p.visitH === visit) || f.plans[1] || f.plans[0];
  const row = id => f.rows?.[id];
  return (
    <Card title="Выгодно ковать" news="forge-profit" className="forge-profit"
      right={plan.perHour > 0 && <span className="gold forge-total">≈ {coins(plan.perHour)}/ч{f.guest ? '' : ` на ${f.slots} сл.`}</span>}>
      <div className="forge-visit">
        <span className="muted small">Захожу в Forge:</span>
        <div className="forge-seg" role="group" aria-label="Как часто заходишь в Forge">
          {f.visits.map(v => <button key={v} type="button" className={v === plan.visitH ? 'on' : ''} onClick={() => setVisit(v)}>{VISIT_LABEL[v]}</button>)}
        </div>
      </div>
      {!plan.top.length && <p className="muted small">Сейчас выгодных рецептов под твой HotM не нашлось.</p>}
      <div className="forge-rows">
        <div className="forge-row head"><span /><span>Рецепт</span><span className="num">HotM</span><span className="num">Время</span><span className="num">За ковку</span><span className="num">В час</span></div>
        {plan.top.map(t => {
          const r = row(t.id);
          if (!r) return null;
          return <ProfitRow key={t.id} r={r} perHour={t.perHour} slots={t.slots} slotH={t.slotH} instant={t.instant} />;
        })}
        {(f.goals || []).map(g => <ProfitRow key={g.id} r={g} perHour={g.perHour} instant={g.instant} locked />)}
      </div>
      <p className="tiny muted">
        <Rich text={FOOT[plan.visitH] || FOOT[12]} />{' '}
        <Rich text={TAIL} />
      </p>
      <a className="link-btn small" href="#/money/crafts" onClick={() => saveLocal('sb-money-crafts-kind', JSON.stringify('forge'))}>Все рецепты Forge в «Заработке» →</a>
    </Card>
  );
}

function ProfitRow({ r, perHour, slots, slotH, locked, instant }) {
  const fast = instant ?? r.durationH < 0.25;
  const sl = fast ? null : slots > 0 ? (slots < 1 ? '<1 сл.' : `${Math.round(slots)} сл.`) : null;
  const parts = (r.parts || []).slice(0, 3).map(p => `${num(p.n)} ${p.name}`).join(', ');
  return (
    <div className={`forge-row ${locked ? 'locked' : ''}`}>
      <Item id={r.id} />
      <div className="forge-row-main">
        <div className="forge-row-name">
          <Rich text={r.name} item={r.id} />{r.count > 1 ? ` ×${r.count}` : ''}
          {sl && <span className="forge-pill" title="Сколько твоих слотов занять этим рецептом">{sl}</span>}
          {fast && !locked && <span className="forge-pill" title="Куётся за секунды или минуты: забираешь в тот же заход, слот потом свободен">сразу</span>}
          {r.own && !locked && <span className="forge-pill own" title="Материалы на одну ковку уже есть у тебя">свои</span>}
          {locked && <span className="forge-pill lock"><Ico name="lock" size={11} /> {(r.locked || []).join(', ') || `HotM ${r.hotm}`}</span>}
        </div>
        <div className="tiny muted forge-row-sub"><span className="forge-phone">{dur(r.durationH)} · </span>{parts ? <Rich text={parts} /> : null}{slotH && slotH > r.durationH + 0.5 ? <span> · слот занят {hrs(slotH)}</span> : null}</div>
      </div>
      <span className="num forge-desk">{r.hotm || '—'}</span>
      <span className="num forge-desk">{dur(r.durationH)}</span>
      <span className="num green">+{coins(r.profit)}</span>
      <span className="num gold">{coins(perHour)}</span>
    </div>
  );
}

function SelfCard({ list }) {
  return (
    <Card title="Что ковать для себя" news="forge-self" className="forge-profit forge-self">
      <p className="muted small">Рынка нет: куй то, что нужно для твоего бура. Материалы добываются или покупаются у NPC.</p>
      {!list?.length && <p className="muted small">Все детали бура уже собраны или ждут уровня HotM.</p>}
      <div className="forge-rows">
        {(list || []).map(s => (
          <div key={s.id} className="forge-row self">
            <Item id={s.id} />
            <div className="forge-row-main">
              <div className="forge-row-name"><Rich text={s.name} item={s.id} />{s.crafts > 1 ? ` ×${s.crafts}` : ''}</div>
              <div className="tiny muted">{dur(s.durationH)} · для <Rich text={s.forName} item={s.forId} /></div>
            </div>
            <span className={`small forge-self-st ${s.enough ? 'green' : 'gold'}`}>
              {s.enough ? 'всё есть' : <>не хватает <Rich text={s.missing.map(x => `${num(x.n)} ${x.name}`).join(', ')} /></>}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function Forge({ guide }) {
  const f = guide.extra?.forge || {};
  const sections = useMemo(() => (guide.sections || []), [guide.sections]);
  return (
    <>
      <GuideHero guide={guide} />
      <NextSteps guide={guide} />
      {f.now && <NowCard list={f.now} />}
      <div className="forge-wrap"><div className="forge-grid">
        {f.noMarket ? <SelfCard list={f.self} /> : f.plans ? <ProfitCard f={f} /> : <Card title="Выгодно ковать"><p className="muted small">Цены Bazaar ещё загружаются.</p></Card>}
        <Card title="Улучшить бур" news="forge-drill"><p><Rich text="Детали и переход на следующий бур — в гайде Mining." /></p><a className="link" href="#/guides/mining" onClick={e => { e.preventDefault(); openNewsLink('guides/mining', 'forge-drill'); }}>Открыть гайд Mining →</a></Card>
      </div></div>
      {sections.map((s, i) => <Section key={i} s={s} />)}
    </>
  );
}
