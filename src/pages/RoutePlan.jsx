// «Что делать», вид «Путь»: игрок выбирает одно направление, по каждой его ветке идёт дорожка шагов от «ты здесь» дальше.
// Расчёт целиком на сервере (core plan/view.js через /api/route); здесь только показ.
import { useState } from 'react';
import { Empty } from '../components/ui.jsx';
import { useApi, useProfileStore, coins } from '../api.js';
import { openNewsLink } from '../newsLinks.jsx';
import { ItemIcon } from '../components/ItemIcon.jsx';
import { useApp } from '../App.jsx';
import { Rich } from '../guides/Rich.jsx';
import { EN, LOCALE } from '../i18n.js';
import './RoutePlan.css';

const STYLES = [['auto', 'как выгоднее'], ['buy', 'покупать'], ['farm', 'фармить']];
const HOW = { buy: 'купить', farm: 'добыть самому', 'farm-or-buy': 'добыть или купить', make: 'сделать самому', gift: 'бесплатно' };
const LANE_MAX = 5;
// название цели приходит парой { ru, en }: на /en/ — английское
const title = t => (t && typeof t === 'object' ? (EN ? t.en || t.ru : t.ru || t.en) || '' : t || '');
const whyOf = s => s.why?.[0]?.why || '';
const numOf = s => (s.have != null && s.need != null ? `${Number(s.have).toLocaleString(LOCALE)} / ${Number(s.need).toLocaleString(LOCALE)}` : '');
const icoOf = s => s.icon || (String(s.id).startsWith('item:') ? s.id.slice(5) : 'BARRIER');

/** Строки «как выполнить»: шаги с сервера (NPC, место, координаты, цена), иначе путь из справочника и расчёты плана */
function howLines(s) {
  const out = [];
  if (s.obtain?.steps?.length) { if (s.obtain.title) out.push(`${s.obtain.title}:`); out.push(...s.obtain.steps); }
  else for (const a of s.acquire || []) { const t = title(a.title); if (t) out.push(t); }
  for (const x of s.howSteps || []) out.push(typeof x === 'string' ? x : [x.title, x.text].filter(Boolean).join('. '));
  for (const x of s.legacy?.how || []) if (typeof x === 'string') out.push(x);
  return [...new Set(out)].slice(0, 14);
}

function Chips({ s }) {
  return (
    <div className="rp-chips">
      {HOW[s.how] && <span className="rp-chip">{HOW[s.how]}</span>}
      {s.cost > 0 && <span className="rp-chip gold">~{coins(s.cost)}</span>}
      {!s.cost && s.buyPrice > 0 && <span className="rp-chip" title="Купить сейчас не по карману, шаг рассчитан на добычу">купить ~{coins(s.buyPrice)}, пока не по карману</span>}
      {s.time && <span className="rp-chip">{s.time}</span>}
    </div>
  );
}

function Detail({ s }) {
  const app = useApp();
  const lines = howLines(s), L = s.legacy;
  const pct = s.have != null && s.need > 0 ? Math.max(2, Math.min(100, Math.round((s.have / s.need) * 100))) : null;
  const item = s.item || (String(s.id).startsWith('item:') ? s.id.slice(5) : null); // item — вещь под игрока: у брони Kuudra — сет его класса
  return (
    <div className="rp-detail">
      {whyOf(s) && <div><span className="muted">Зачем: </span><Rich text={whyOf(s)} /></div>}
      {typeof L?.why === 'string' && L.why !== whyOf(s) && <div className="muted small"><Rich text={L.why} /></div>}
      {pct != null && <div className="rp-prog" title={numOf(s)}><i style={{ width: `${pct}%` }} /></div>}
      {lines.length > 0 && <div><span className="muted">Как:</span><ul className="rp-how">{lines.map((x, i) => <li key={i}><Rich text={x} /></li>)}</ul></div>}
      <Chips s={s} />
      <div className="rp-links">
        {item && app?.openItem && <button type="button" className="link" onClick={e => { e.stopPropagation(); app.openItem(item); }}>Карточка предмета →</button>}
        {L?.guide?.id && <a className="link" href={`#/guides/${L.guide.id}`} onClick={e => { e.preventDefault(); e.stopPropagation(); openNewsLink(`guides/${L.guide.id}`, L.guide.anchor); }}>Гайд: {L.guide.title} →</a>}
        {s.howto && <a className="link" href={`#/guides/howto/${s.howto}`} onClick={e => e.stopPropagation()}>Пошагово →</a>}
      </div>
    </div>
  );
}

function Node({ s, i }) {
  const [open, setOpen] = useState(i === 0);
  return (
    <li className={`rp-node${i === 0 ? ' here' : ''}`}>
      <span className="rp-dot">{i + 1}</span>
      <div className="rp-card" role="button" tabIndex={0} aria-expanded={open} onClick={() => setOpen(o => !o)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(o => !o); } }}>
        <div className="rp-ttl">
          {i === 0 && <span className="rp-here">ты здесь</span>}
          <ItemIcon id={icoOf(s)} size={22} />
          <span className="rp-name">{title(s.title)}</span>
          {numOf(s) && <span className="rp-num">{numOf(s)}</span>}
        </div>
        {open ? <Detail s={s} /> : whyOf(s) && <div className="rp-why"><Rich text={whyOf(s)} /></div>}
      </div>
    </li>
  );
}

function Locked({ k }) {
  return (
    <li className="rp-node locked">
      <span className="rp-dot" aria-hidden="true">🔒</span>
      <div className="rp-card"><div className="rp-ttl"><ItemIcon id={k.icon || 'BARRIER'} size={22} /><span className="rp-name">{title(k.title)}</span></div><div className="rp-why">{k.reason}</div></div>
    </li>
  );
}

export default function RoutePlan() {
  const [style, setStyle] = useProfileStore('sb-plan-style', 'auto');
  const [focus, setFocus] = useProfileStore('sb-plan-focus', '');
  const [branchSel, setBranchSel] = useState(null);
  const f = typeof focus === 'string' ? focus : '';
  const { data, loading, error } = useApi(`/route?style=${style}&max=12${f ? `&focus=${f}` : ''}`, [style, f], { keep: true });
  if (!data && loading) return <Empty>Считаю путь…</Empty>;
  if (!data || data.empty || !Array.isArray(data.directions)) return <Empty>{error ? 'Путь пока недоступен.' : 'Путь появится после загрузки профиля.'}</Empty>;
  const noMarket = !data.mode?.market;
  const cur = data.directions.find(d => d.id === data.focus) || null;
  const groups = [];
  for (const s of cur ? data.now || [] : []) { let g = groups.find(x => x.id === s.branch); if (!g) groups.push(g = { id: s.branch, title: s.branchTitle || s.branch, steps: [] }); g.steps.push(s); }
  const sel = groups.some(g => g.id === branchSel) ? branchSel : groups[0]?.id;
  const skipped = cur ? data.skipped || [] : [];
  const other = skipped.filter(k => !groups.some(g => g.id === k.branch));
  return (
    <div className="rp">
      <div className="rp-top">
        <div>
          <h2 className="rp-title">Куда идём?</h2>
          <span className="muted small">{data.stage?.label} · профиль: {data.mode?.label}{loading ? ' · обновляю…' : ''}</span>
        </div>
        <div className="rp-style" role="group" aria-label="Вещи">
          <span className="muted small">Вещи:</span>
          {STYLES.map(([id, label]) => <button key={id} type="button" className={`chip${(noMarket ? 'farm' : style) === id ? ' active' : ''}`} disabled={noMarket && id !== 'farm'} onClick={() => setStyle(id)}>{label}</button>)}
        </div>
      </div>
      {data.mode?.note && <p className="muted small rp-note"><Rich text={data.mode.note} /></p>}
      <div className="rp-dirs" data-news="directions">
        {data.directions.map(d => (
          <button key={d.id} type="button" className={`rp-dir${d.id === data.focus ? ' on' : ''}`} onClick={() => { setFocus(d.id); setBranchSel(null); }}>
            <ItemIcon id={d.icon || 'BARRIER'} size={22} /><span>{d.title}</span>{d.hint && <span className="rp-hint">ближе всего</span>}
          </button>
        ))}
      </div>
      {!cur && <Empty>Выбери направление: шаги будут только по нему. Выбор запомнится для этого профиля.</Empty>}
      {cur && groups.length === 0 && <Empty>В этом направлении сейчас нет посильных шагов. Причины ниже.</Empty>}
      {data.tips?.length > 0 && cur && <div className="rp-tips">{data.tips.map(t => <span key={t.id} className="rp-tip"><ItemIcon id={t.icon} size={20} /><b>Совет: {t.title}.</b> <Rich text={t.text} />{t.cost > 0 && <> · ~{coins(t.cost)}</>}{t.bits > 0 && <> · {t.bits} Bits</>}</span>)}</div>}
      {groups.length > 1 && (
        <div className="rp-bsel" role="tablist" aria-label="Ветки">
          {groups.map(g => <button key={g.id} type="button" role="tab" aria-selected={g.id === sel} className={`chip${g.id === sel ? ' active' : ''}`} onClick={() => setBranchSel(g.id)}>{g.title} <span className="muted">{g.steps.length}</span></button>)}
        </div>
      )}
      {groups.length > 0 && (
        <div className={`rp-lanes${groups.length > 1 ? ' multi' : ''}`} data-news="steps">
          {groups.map(g => (
            <section key={g.id} className={`rp-lane${g.id === sel ? ' sel' : ''}`}>
              <h3 className="rp-lane-h"><ItemIcon id={icoOf(g.steps[0])} size={22} />{g.title}</h3>
              <ol className="rp-path">
                {g.steps.slice(0, LANE_MAX).map((s, i) => <Node key={s.id} s={s} i={i} />)}
                {skipped.filter(k => k.branch === g.id).map(k => <Locked key={k.id} k={k} />)}
              </ol>
              {g.steps.length > LANE_MAX && <p className="muted small rp-more">и ещё {g.steps.length - LANE_MAX} дальше по пути</p>}
            </section>
          ))}
        </div>
      )}
      {other.length > 0 && (
        <section className="rp-sec">
          <h3 className="rp-h">Дальше по пути, пока закрыто</h3>
          <ul className="rp-closed">{other.map(k => <li key={k.id}><ItemIcon id={k.icon || 'BARRIER'} size={22} /><div><b>{title(k.title)}</b><div className="muted small">{k.reason}</div></div></li>)}</ul>
        </section>
      )}
      {data.extras?.length > 0 && (
        <section className="rp-sec" data-news="extras">
          <h3 className="rp-h">В стороне от пути: дополнительные занятия</h3>
          <ul className="rp-extras">
            {data.extras.map(x => (
              <li key={x.id}><ItemIcon id={x.icon || 'BARRIER'} size={32} /><div><b>{title(x.title)}</b>{x.have != null && x.need != null && <span className="muted small"> {x.have} / {x.need}</span>}<div className="muted small"><Rich text={x.gives} /></div>{x.howto && <a className="link" href={`#/guides/howto/${x.howto}`}>Пошагово →</a>}</div></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
