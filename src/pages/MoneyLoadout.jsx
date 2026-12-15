import { closeOnEscape } from '../dialogs.js';
// «Подобрать вещи» в окне способа заработка: игрок меняет вещи по слотам и видит доход с набором, разницу и цену покупок.
// Расчёт — на сервере (/api/market/loadout/:id?pick=слот:номер), тот же, что «Сейчас» в окне способа.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LOCALE } from '../i18n.js';
import { api, coins } from '../api.js';
import { ItemIcon } from '../components/ItemIcon.jsx';
import { Rich } from '../guides/Rich.jsx';
import { Ico, Px } from '../components/Icons.jsx';

import { playTime, usePlayDay } from './playTime.jsx';
const signed = (v, f) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${f(Math.abs(v))}`;
const fmtStat = (k, v) => (k === 'pristine' ? v.toLocaleString(LOCALE, { maximumFractionDigits: 1 }) : Math.round(v).toLocaleString(LOCALE));
const pickStr = p => Object.entries(p).filter(([, v]) => v).map(([k, v]) => `${k}:${v}`).sort().join(',');
const GROUP_IC = { HotM: 'iron_pickaxe', Камни: 'amethyst_shard', 'Magic Find': 'rabbit_foot', Питомец: 'bone' };
const slotIcon = (s, o) => (o?.item || (!o && s.curItem)) ? null : /Reforge/.test(s.label) ? 'anvil' : GROUP_IC[s.group] || 'barrier';

function Icon({ s, o, size = 34 }) {
  const id = o ? o.item : s.curItem;
  const em = slotIcon(s, o);
  return <span className="ml-si">{em ? <Px t={em} size={size - 10} /> : <ItemIcon id={id} size={size - 6} />}</span>;
}

/** Выбор варианта для слота: своя вещь и замены с прибавкой к доходу набора и ценой. */
function Picker({ s, onPick, onClose, openItem }) {
  const [perDay] = usePlayDay();
  const box = useRef(null);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    const f = e => { closeOnEscape(e, box.current, onClose); };
    addEventListener('keydown', f, true);
    return () => removeEventListener('keydown', f, true);
  }, [onClose]);
  const rows = [{ own: true, title: s.cur, item: s.curItem, gainPerHour: s.pick ? s.ownGainPerHour : 0 }, ...s.options];
  const top = rows.reduce((bi, r, i) => (r.gainPerHour > rows[bi].gainPerHour ? i : bi), s.pick || 0);
  return createPortal(
    <div className="modal-bg ml-pick-bg" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ml-pick" role="dialog" aria-modal="true" aria-label={s.label} tabIndex={-1} ref={box}>
        <div className="ml-pick-h">
          <div className="grow"><h3>{s.label}</h3><div className="tiny muted">Доход — с остальными вещами из набора</div></div>
          <button className="x-btn" onClick={onClose} aria-label="Закрыть">×</button>
        </div>
        <div className="ml-pick-l">
          {rows.map((o, i) => {
            const sel = i === (s.pick || 0);
            const g = o.gainPerHour;
            return (
              <div key={i} className={`ml-opt ${sel ? 'sel' : ''}`} role="button" tabIndex={0} onClick={() => onPick(i)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(i); } }}>
                <Icon s={s} o={o.own ? null : o} />
                <div className="grow ml-on">
                  <div className="ml-ot">{o.short || o.title}{o.own && <span className="ml-badge own">у тебя</span>}{i === top && !o.own && !sel && g > 0 && <span className="ml-badge top">выгоднее всего</span>}</div>
                  {(o.why || o.need) && <div className="tiny muted">{o.why && <Rich text={o.why} />}{o.why && o.need ? ' · ' : ''}{o.need && <Rich text={o.need} />}</div>}
                  {o.item && !o.own && <button className="link-btn ml-where" onClick={e => { e.stopPropagation(); openItem(o.item); }}>Где взять ›</button>}
                </div>
                <div className="ml-or">
                  <div className={`ml-og ${g > 0 ? 'green' : g < 0 ? 'red' : ''}`}>{sel ? 'выбрано' : Math.abs(g) < 1000 ? '±0' : `${signed(g, coins)}/ч`}</div>
                  <div className="tiny muted">{o.own ? 'бесплатно' : o.cost ? coins(o.cost) : o.free || (o.cost === 0 ? 'бесплатно' : 'нет цены')}{!o.own && !sel && g > 0 && o.cost ? ` · ${playTime(o.cost / g, perDay)}` : ''}</div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="ml-pick-f tiny muted">Варианты — из гайдов: вещи, которые дают статы этого способа.</div>
      </div>
    </div>,
    document.body,
  );
}

export default function MethodLoadout({ mt, openItem }) {
  const [perDay] = usePlayDay();
  const [picks, setPicks] = useState({});
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null);
  const seq = useRef(0);
  const key = pickStr(picks);
  useEffect(() => {
    const n = ++seq.current;
    setBusy(true);
    api(`/market/loadout/${encodeURIComponent(mt.id)}${key ? `?pick=${encodeURIComponent(key)}` : ''}`)
      .then(d => { if (n === seq.current) { setData(d); setErr(null); } })
      .catch(e => { if (n === seq.current) setErr(e.serverMessage || e.message); })
      .finally(() => { if (n === seq.current) setBusy(false); });
  }, [mt.id, key]);

  if (!data) return <p className="small muted mm2-box">{err || 'Считаю набор…'}</p>;
  const { now, income, cost } = data;
  const diff = income - now;
  const changed = data.slots.filter(s => s.pick).length;
  const isBest = pickStr(data.best) === key;
  const groups = [];
  for (const s of data.slots) {
    let g = groups.find(x => x.name === s.group);
    if (!g) groups.push(g = { name: s.group, slots: [] });
    g.slots.push(s);
  }
  const openSlot = open && data.slots.find(s => s.id === open);
  const t = data.tick;
  return (
    <div className={`ml ${busy ? 'busy' : ''}`}>
      <div className="ml-sum">
        <div className="ml-grid">
          <div className="mm2-num now"><div className="l">Сейчас</div><div className="v">{coins(now)}/ч</div><div className="s">твои вещи</div></div>
          <div className="mm2-num ml-mine"><div className="l">С этим набором</div><div className="v">{coins(income)}/ч</div><div className="s">{changed ? `заменено: ${changed}` : 'ничего не заменено'}</div></div>
          <div className={`mm2-num ml-diff ${diff > 1000 ? 'up' : diff < -1000 ? 'down' : ''}`}>
            <div className="l">Разница и цена</div>
            <div className="v">{Math.abs(diff) < 1000 ? '±0' : `${signed(diff, coins)}/ч`}{now > 0 && Math.abs(diff) >= 1000 && <span className="ml-pct"> {signed(Math.round(diff / now * 100), x => `${x}%`)}</span>}</div>
            <div className="s">{cost ? `докупить ${coins(cost)}${data.unpriced ? '+' : ''}${data.paybackHours && !data.unpriced ? ` · окупится за ${playTime(data.paybackHours, perDay)}` : data.unpriced ? ' · у части вещей нет цены' : ''}` : changed ? 'покупать ничего не нужно' : 'выбери вещи ниже'}</div>
          </div>
        </div>
        <div className="ml-acts">
          <button className="btn small ghost" disabled={!changed} onClick={() => setPicks({})}>↺ Вернуть мои вещи</button>
          <button className="btn small" disabled={isBest} onClick={() => setPicks(data.best)}>★ Собрать лучшее{!isBest && data.bestIncome > now ? ` (+${coins(data.bestIncome - now)}/ч)` : ''}</button>
          <span className="tiny muted ml-hint">Нажми на слот, чтобы примерить другую вещь</span>
        </div>
      </div>
      {data.stats?.length > 0 && (
        <div className="ml-stats">{data.stats.map(st => {
          const d = st.value - st.now;
          return <div key={st.key} className="ml-st"><div className="tiny muted">{st.label}</div><div className="ml-sv">{fmtStat(st.key, st.value)}{Math.abs(d) > 0.05 && <span className={`ml-sd ${d > 0 ? 'green' : 'red'}`}>{signed(d, v => fmtStat(st.key, v))}</span>}</div></div>;
        })}</div>
      )}
      {t && (
        <div className="ml-tick small">
          <Rich text={`Блок ${t.gem[0] + t.gem.slice(1).toLowerCase()} ломается за ${t.ticks} тиков${t.boostTicks ? `, на Mining Speed Boost — за ${t.boostTicks}${t.boostTicks === 4 ? ' (это минимум)' : ''}` : ''}. `
            + (t.needSpeed > 0 ? `До ${t.ticks - 1} тиков не хватает ${t.needSpeed.toLocaleString(LOCALE)} Mining Speed: меньшая прибавка скорости дохода не даст.` : 'Быстрее уже нельзя: дальше помогают только Fortune и Pristine.')} />
        </div>
      )}
      {groups.map(g => (
        <section key={g.name} className="ml-grp">
          <h4 className="mm2-h">{g.name}{g.slots.some(s => s.pick) && <span className="mm2-hr">заменено {g.slots.filter(s => s.pick).length}</span>}</h4>
          <div className="ml-slots">{g.slots.map(s => {
            const o = s.pick ? s.options[s.pick - 1] : null;
            const better = !s.pick && s.options.some(x => x.gainPerHour > 1000);
            return (
              <button key={s.id} className={`ml-slot ${s.pick ? 'ch' : ''}`} onClick={() => setOpen(s.id)}>
                <Icon s={s} o={o} />
                <span className="ml-sb">
                  <span className="ml-sk">{s.label}</span>
                  <span className="ml-sn" title={o ? o.title : s.cur}>{o ? o.short || o.title : s.cur}</span>
                  <span className="ml-sd2 tiny">{o ? (Math.abs(s.ownGainPerHour) < 1000 ? <span className="muted">±0/ч</span> : <span className={-s.ownGainPerHour > 0 ? 'green' : 'red'}>{signed(-s.ownGainPerHour, coins)}/ч</span>) : <span className="muted">{better ? 'есть лучше' : '✓ у тебя'}</span>}</span>
                </span>
              </button>
            );
          })}</div>
        </section>
      ))}
      <p className="tiny muted ml-note">Тот же расчёт, что «Сейчас»: статы вещей прибавляются к твоим HotM, аксессуарам и баффам. Цены — Auction House и Bazaar сейчас; продажу старой вещи в цену не вычитаем.</p>
      {openSlot && <Picker s={openSlot} openItem={openItem} onClose={() => setOpen(null)} onPick={i => { setPicks(p => ({ ...p, [openSlot.id]: i })); setOpen(null); }} />}
    </div>
  );
}
