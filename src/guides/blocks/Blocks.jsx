// «Шаблон гайда v1»: наглядные блоки гайдов вместо таблиц (описание — docs/guide-template.md).
// Данные считает core: у секции поле view = { type, ... }. Section (parts.jsx) рисует блок по view.type,
// а rows/text секции остаются запасным видом для SEO-страниц и старых клиентов.
import { useMemo, useState } from 'react';
import { Badge } from '../../components/ui.jsx';
import { ItemIcon } from '../../components/ItemIcon.jsx';
import { coins, num, RARITY_COLOR } from '../../api.js';
import { useApp } from '../../App.jsx';
import { Rich } from '../Rich.jsx';
import { Slot } from '../Equip.jsx';
import TrophyTiers from '../../components/TrophyTiers.jsx';
import { pct } from '../../components/WikiItem.jsx';
import { useWikiMe, useAatrox, mfNow, dropBonus, MfButton } from '../../components/WikiMe.jsx';
import '../../components/WikiWorld.css';
import { ZoneMapButton } from '../../components/ZoneMap.jsx';
import './blocks.css';

const TONE = { good: '#62d14b', warn: '#ffd25a', bad: '#ff7d6b', muted: '#8f8f8f' };
const TIERS = [['bronze', 'Бронза'], ['silver', 'Серебро'], ['gold', 'Золото'], ['diamond', 'Алмаз']];
const TIER_SHORT = { bronze: 'бронза', silver: 'серебро', gold: 'золото', diamond: 'алмаз' };

function Icon({ id, skin, size = 32 }) {
  const { openItem } = useApp();
  if (skin) return <ItemIcon item={{ skin }} size={size} />;
  if (!id) return <span className="gb-noicon" style={{ width: size, height: size }} aria-hidden="true" />;
  return <ItemIcon id={id} size={size} onClick={() => openItem(id)} />;
}

// ---------- «Твоя рыбалка в цифрах» ----------
function Ring({ value, max, progress }) {
  const r = 34, c = 2 * Math.PI * r;
  const part = Math.min(1, (value + (value < max ? progress : 0)) / max);
  return (
    <svg className="gb-ring" viewBox="0 0 84 84" aria-hidden="true">
      <circle cx="42" cy="42" r={r} className="gb-ring-bg" />
      <circle cx="42" cy="42" r={r} className="gb-ring-fg" strokeDasharray={`${c * part} ${c}`} transform="rotate(-90 42 42)" />
    </svg>
  );
}

export function StatsBlock({ d }) {
  const L = d.level;
  return (
    <div className="gb-stats">
      <div className="gb-lvl">
        <div className="gb-lvl-ring">
          <Ring value={L.value} max={L.max} progress={L.progress} />
          <div className="gb-lvl-num"><b>{L.value}</b><span>из {L.max}</span></div>
        </div>
        <div className="gb-lvl-text">
          <div className="gb-k">{d.label || 'Уровень Fishing'}</div>
          {L.value >= L.max
            ? <div className="small gb-good">максимум</div>
            : L.hint
              ? <div className="small muted"><Rich text={L.hint} /></div>
              : <div className="small"><b className="gb-gold">{Math.round(L.progress * 100)}%</b> <span className="muted">до {L.value + 1}</span></div>}
          {d.facts?.length > 0 && <div className="gb-parts-mini">{d.facts.map(([k, v]) => <span key={k}>{k} <b>{v}</b></span>)}</div>}
          <div className="gb-rods">
            {d.rods.map(r => (
              <span key={r.label} className={`gb-rod${r.id ? '' : ' none'}`}>
                {r.id ? <Icon id={r.id} size={22} /> : <span className="gb-noicon" style={{ width: 22, height: 22 }} />}
                <span><span className="gb-k">{r.label}</span><b>{r.name ? <Rich text={r.name} item={r.id} /> : (r.none || 'нет удочки')}</b></span>
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="gb-tiles">
        {d.tiles.map(t => (
          <div key={t.key} className="gb-tile">
            <Icon id={t.icon} size={28} />
            <div className="gb-tile-body">
              <b className="gb-big">{t.text ?? num(t.value)}</b>
              <span className="gb-k">{t.label}</span>
              {t.sub && <span className="gb-parts-mini"><Rich text={t.sub} /></span>}
              {t.parts && (
                <span className="gb-parts-mini">
                  {t.parts.slice(1).map(([k, v]) => <span key={k}><b>{num(v)}</b> {k}</span>)}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- «Как это делать — пошагово» ----------
export function HowtoBlock({ s }) {
  const { openItem } = useApp();
  const [open, setOpen] = useState(-1);
  return (
    <ol className="gb-howto">
      {(s.items || []).map((it, i) => {
        const text = Array.isArray(it.text) ? it.text.join(' ') : it.text;
        const on = open === i;
        return (
          <li key={i} className={on ? 'open' : ''}>
            <div role="button" tabIndex={0} className="gb-howto-row" aria-expanded={on} onClick={() => setOpen(on ? -1 : i)}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(on ? -1 : i); } }}>
              <span className="gb-howto-n">{i + 1}</span>
              <b><Rich text={it.title} /></b>
              {it.items?.length > 0 && (
                <span className="gb-howto-items" onClick={e => e.stopPropagation()}>
                  {it.items.map(id => <ItemIcon key={id} id={id} size={22} onClick={() => openItem(id)} />)}
                </span>
              )}
              <span className="gb-howto-chev">{on ? '−' : '+'}</span>
            </div>
            {on && <div className="gb-howto-body small"><Rich text={text} />{it.link?.guide && <> <a className="link-btn small" href={`#/guides/${it.link.guide}`}>{it.link.label || 'Открыть гайд'} →</a></>}</div>}
          </li>
        );
      })}
    </ol>
  );
}

// ---------- «Путь по уровням» ----------
export function LevelPathBlock({ s, d }) {
  const { lvl, max } = d;
  const items = s.items || [];
  const { openItem } = useApp();
  return (
    <div className="gb-path">
      <div className="gb-track" aria-label={`${d.label || 'Fishing'} ${lvl} из ${max}`}>
        {items.filter(it => it.to > it.from).map((it, i) => {
          const w = (it.to - it.from) / max * 100;
          const fill = Math.max(0, Math.min(1, (lvl - it.from) / (it.to - it.from)));
          return (
            <div key={i} className={`gb-seg${it.done ? ' done' : it.current ? ' current' : ''}`} style={{ width: `${w}%` }}>
              <i style={{ width: `${fill * 100}%` }} />
              <span>{it.from}</span>
            </div>
          );
        })}
        <div className="gb-marker" style={{ left: `${Math.min(100, lvl / max * 100)}%` }}><b>{lvl}</b></div>
      </div>
      <div className={`gb-stages${items.length === 4 ? ' n4' : ''}`}>
        {items.map((it, i) => {
          const t0 = String(it.short || it.title).replace(/^\d+–\d+:\s*/, ''); const title = t0[0].toUpperCase() + t0.slice(1);
          return (
            <div key={i} className={`gb-stage${it.done ? ' done' : it.current ? ' current' : ''}`}>
              <div className="gb-stage-head">
                <span className="gb-range">{it.to > it.from ? `${it.from}–${it.to}` : it.from}</span>
                {it.done ? <span className="gb-done">✓ пройдено</span> : it.current ? <span className="gb-here">ты здесь</span> : null}
              </div>
              <b className="gb-stage-title"><Rich text={title} /></b>
              {it.items?.length > 0 && <div className="gb-stage-items">{it.items.map(id => <ItemIcon key={id} id={id} size={26} onClick={() => openItem(id)} />)}</div>}
              {it.done
                ? <details className="gb-more"><summary>Подробнее</summary><div className="muted small"><Rich text={it.text} /></div></details>
                : <div className="muted small"><Rich text={it.text} /></div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- удочка / броня: карточки как у Equipment ----------
export function GearBlock({ d }) {
  return (
    <div className="eq gb-gear">
      <div className={`eq-grid${d.slots.length === 1 ? ' one' : ''}`}>{d.slots.map(x => <Slot key={x.key} s={x} />)}</div>
      {d.parts && (
        <div className="gb-sub">
          <div className="gb-h">Детали Roddy <span className="muted small">· по одной детали в каждый слот</span></div>
          <div className="gb-parts">
            {d.parts.map(g => (
              <div key={g.slot} className="gb-pgroup">
                <div className="gb-pgroup-h"><span className="eq-slot-ico" aria-hidden="true">{g.ico}</span><b>{g.slot}</b></div>
                {g.items.map(p => (
                  <div key={p.id} className={`gb-part${p.on ? ' on' : ''}${p.ok ? '' : ' locked'}`}>
                    <Icon id={p.id} size={28} />
                    <div className="gb-part-body">
                      <div className="gb-part-top">
                        <b><Rich text={p.name} item={p.id} /></b>
                        {p.on && <Badge color={TONE.good}>стоит</Badge>}
                        <span className={`gb-lv ${p.ok ? 'ok' : 'no'}`}>{p.lvl}</span>
                      </div>
                      <div className="small"><Rich text={p.text} /></div>
                      {p.price ? <div className="gb-price small">{coins(p.price)}</div> : null}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      {d.extras?.length > 0 && (
        <div className="gb-sub">
          <div className="gb-h">Ещё в сетап</div>
          <div className="gb-extras">
            {d.extras.map(x => (
              <div key={x.id} className="gb-extra">
                <Icon id={x.id} size={36} />
                <div className="gb-part-body">
                  <div className="gb-k">{x.label}</div>
                  <div className="gb-part-top"><b><Rich text={x.name} item={x.id} /></b><Badge color={TONE[x.status.tone]}>{x.status.text}</Badge></div>
                  <div className="small"><Rich text={x.what} /></div>
                  <div className="muted small"><Rich text={x.how} />{x.price ? <> · <span className="gb-price">{coins(x.price)}</span></> : null}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Trophy Fish + награды Odger ----------
const short = n => n.replace(' Trophy Fisher', '');
export function TrophyBlock({ d }) {
  const goal = d.ranks.find(r => r.goal) || d.ranks[d.ranks.length - 1];
  const [pick, setPick] = useState(goal?.n);
  const rank = d.ranks.find(r => r.n === pick) || goal;
  const { openItem } = useApp();
  return (
    <div className="gb-trophy">
      <div className="gb-ranks" role="tablist" aria-label="Награды Odger">
        {d.ranks.map(r => {
          const st = r.claimed ? 'claimed' : r.ready ? (r.claimed === false ? 'claim' : 'ready') : r.goal ? 'goal' : 'later';
          const label = { claimed: 'забрано', claim: 'можно забрать!', ready: d.rewardsKnown ? 'выполнено' : 'выполнено', goal: 'следующая цель', later: 'позже' }[st];
          return (
            <button key={r.n} type="button" role="tab" aria-selected={r.n === rank?.n} className={`gb-rank ${st}${r.n === rank?.n ? ' on' : ''}`} onClick={() => setPick(r.n)}>
              <span className="gb-rank-top"><ItemIcon id={r.item} size={30} /><span><b>{short(r.name)}</b><span className="gb-k">{r.needRu}</span></span></span>
              <span className="gb-bar"><i style={{ width: `${Math.min(1, r.have / r.count) * 100}%` }} /></span>
              <span className="gb-rank-foot"><b>{r.have}/{r.count}</b><span>{label}</span></span>
            </button>
          );
        })}
      </div>
      {rank && (
        <div className="gb-rankbox">
          <div className="gb-rank-reward"><span className="gb-k">Награда</span> <Rich text={rank.reward} /></div>
          {rank.ready
            ? <div className="small gb-good">{rank.claimed === false ? 'Условие выполнено — забери награду у Odger.' : 'Условие выполнено.'}{!d.rewardsKnown && ' API не показывает, забрана ли награда.'}</div>
            : (
              <>
                <div className="gb-h">Что принести Odger <span className="muted small">· {rank.n === 1 ? `ещё ${rank.count - rank.have} любых видов из этих` : `${rank.bring.length} видов`}</span></div>
                <div className="gb-bring">
                  {rank.bring.map(b => (
                    <div key={b.key} className="gb-bring-item">
                      <ItemIcon id={b.item} size={30} onClick={() => openItem(b.item)} />
                      <div className="gb-part-body">
                        <div className="gb-part-top">
                          <b><Rich text={b.name} /></b>
                          {b.missing.map(t => <span key={t} className={`gb-tier t-${t}`}>{TIER_SHORT[t]}</span>)}
                        </div>
                        <div className="muted small"><Rich text={b.how} /></div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
        </div>
      )}
      <div className="gb-h">Все 18 видов</div>
      <TrophyTiers counts={d.counts} compact />
      <div className="gb-fishgrid">
        {d.fish.map(f => {
          const best = f.best || 'bronze';
          const id = `${f.key.toUpperCase()}_${best.toUpperCase()}`;
          return (
            <div key={f.key} className={`gb-fish${f.total ? '' : ' none'}`} style={{ '--r': RARITY_COLOR?.[f.rarity] || '#aaa' }}>
              <div className="gb-fish-top">
                <ItemIcon id={id} size={30} onClick={() => openItem(id)} />
                <div className="gb-part-body"><b><Rich text={f.name} /></b><span className="muted small">{f.total ? `всего ${num(f.total)}` : 'не поймана'}</span></div>
              </div>
              <div className="gb-fish-tiers">
                {TIERS.map(([t, ru]) => <span key={t} className={`t-${t}${f.tiers[t] ? ' on' : ''}`} title={ru}>{f.tiers[t] ? num(f.tiers[t]) : '—'}</span>)}
              </div>
              <div className="muted small gb-fish-how"><Rich text={f.how} /></div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Sea Creatures по зонам ----------
const FILTERS = [['all', 'Все'], ['open', 'Доступны тебе'], ['todo', 'Бестиарий не добит'], ['locked', 'Ещё закрыты']];
function Mob({ c }) {
  const pct = c.cap ? Math.min(1, c.kills / c.cap) : 0;
  return (
    <div className={`gb-mob${c.ok === false ? ' locked' : ''}${c.maxed ? ' maxed' : ''}`}>
      <span className="gb-ava">{c.skin || c.icon ? <Icon skin={c.skin} id={c.icon} size={34} /> : <span className="gb-ava-x">{c.name[0]}</span>}</span>
      <div className="gb-part-body">
        <div className="gb-part-top">
          <b><Rich text={c.name} /></b>
          {c.mythic && <span className="gb-myth">мифическое</span>}
          <span className={`gb-lv ${c.ok == null ? 'unk' : c.ok ? 'ok' : 'no'}`} title="Нужный уровень Fishing">{c.lvl ?? '?'}</span>
        </div>
        {c.where && <div className="muted small"><Rich text={c.where} /></div>}
        {c.cap ? (
          <div className="gb-mob-bx">
            <span className="gb-bar"><i style={{ width: `${pct * 100}%` }} /></span>
            <span className="small">{c.maxed ? <span className="gb-good">макс.</span> : <>{num(c.kills)}<span className="muted">/{num(c.cap)}</span></>}</span>
          </div>
        ) : <div className="small muted">убито {num(c.kills)}</div>}
      </div>
    </div>
  );
}

export function ZonesBlock({ d }) {
  const [filter, setFilter] = useState('all');
  const pass = c => filter === 'all' || (filter === 'open' && c.ok) || (filter === 'todo' && !c.maxed && c.ok !== false) || (filter === 'locked' && c.ok === false);
  // Открыты сразу зоны, где есть что добивать по уровню (не события): обычно 2–3 зоны вместо 11
  const openByDefault = useMemo(() => new Set(d.zones.filter(z => !z.event && z.items.some(c => c.ok && !c.maxed)).sort((a, b) => b.open - a.open).slice(0, 2).map(z => z.key)), [d]);
  const total = d.zones.reduce((s, z) => s + z.items.length, 0);
  const maxed = d.zones.reduce((s, z) => s + z.maxed, 0);
  return (
    <div className="gb-sc">
      <div className="gb-sc-bar">
        <div className="gb-chips" role="tablist" aria-label="Фильтр">
          {FILTERS.map(([k, ru]) => <button key={k} type="button" role="tab" aria-selected={filter === k} className={`gb-chip${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>{ru}</button>)}
        </div>
        <span className="muted small">бестиарий добит у {maxed} из {total}</span>
      </div>
      {d.zones.map(z => {
        const list = z.items.filter(pass);
        if (!list.length) return null;
        return (
          <details key={`${z.key}-${filter}`} className="gb-zone" open={filter !== 'all' || openByDefault.has(z.key)}>
            <summary>
              {z.icon && <ItemIcon id={z.icon} size={26} />}
              <b><Rich text={z.name} /></b>
              {z.event && <span className="gb-event">событие</span>}
              <span className="gb-zone-meta muted small">{z.open}/{z.items.length} доступно · макс. {z.maxed}</span>
              <span className="gb-zone-ava" aria-hidden="true">{z.items.slice(0, 6).map(c => <span key={c.name} className="gb-ava sm">{c.skin || c.icon ? <Icon skin={c.skin} id={c.icon} size={22} /> : null}</span>)}</span>
              <span className="eq-chevron" aria-hidden="true" />
            </summary>
            <div className="gb-mobs">{list.map(c => <Mob key={c.name} c={c} />)}</div>
          </details>
        );
      })}
    </div>
  );
}

// ---------- питомцы по назначению ----------
export function PetGroupsBlock({ d }) {
  const { openItem } = useApp();
  if (!d.goals) return null;
  const main = d.goals.filter(g => !g.event);
  const events = d.goals.filter(g => g.event);
  const STATE = { have: 'у тебя', next: 'следующий', past: 'можно пропустить', ahead: '' };
  const Step = ({ x, last }) => (
    <div className={`gb-pstep ${x.state}`}>
      <div className="gb-pstep-rail"><i />{!last && <span />}</div>
      <ItemIcon id={x.id} size={x.state === 'have' || x.state === 'next' ? 40 : 30} onClick={() => openItem(x.id)} />
      <div className="gb-part-body">
        <div className="gb-part-top">
          <b><Rich text={x.name} /></b><span className="muted small">{x.tier}</span>
          {x.stage && <span className="gb-stagechip">{x.stage}</span>}
          {STATE[x.state] && <span className={`gb-pstate ${x.state}`}>{STATE[x.state]}{x.state === 'have' && x.own?.level ? `, ур. ${x.own.level}` : ''}</span>}
        </div>
        {(x.state === 'have' || x.state === 'next' || x.state === 'ahead') && <div className="small"><Rich text={x.why} /></div>}
        {(x.state === 'next' || x.state === 'ahead') && (
          <div className="muted small"><Rich text={x.how} />{x.odds ? <> · шанс {x.odds}</> : null}{x.price ? <> · <span className="gb-price">от {coins(x.price)}</span></> : null}</div>
        )}
      </div>
    </div>
  );
  const Goal = ({ g }) => (
    <div className={`gb-goal${g.ready ? ' ready' : ''}${g.event ? ' event' : ''}`}>
      <div className="gb-goal-h">
        <ItemIcon id={g.icon} size={22} />
        <div className="gb-part-body"><b><Rich text={g.title} /></b><span className="muted small"><Rich text={g.when} /></span></div>
        {g.done && <span className="gb-pstate have">лучший есть</span>}
      </div>
      <div className="gb-ppath">{g.path.map((x, i) => <Step key={x.id} x={x} last={i === g.path.length - 1} />)}</div>
      {g.items.length > 0 && (
        <div className="gb-goal-items">
          <span className="gb-goal-lbl">Дай ему</span>
          {g.items.map(x => (
            <span key={x.id} className={`gb-goal-item${x.on ? ' on' : ''}`} title={x.how}>
              <ItemIcon id={x.id} size={22} onClick={() => openItem(x.id)} />
              <span className="small"><Rich text={x.name} /> <span className="muted">{x.what}</span>{x.on ? <span className="gb-ok"> · у {x.on}</span> : null}</span>
            </span>
          ))}
        </div>
      )}
      {g.side.length > 0 && (
        <div className="gb-goal-alts">
          <span className="gb-goal-lbl">По ситуации</span>
          {g.side.map(a => (
            <span key={a.id} className="small">
              <ItemIcon id={a.id} size={18} onClick={() => openItem(a.id)} /> <Rich text={a.name} />
              {a.own ? <span className="gb-ok"> есть</span> : null}<span className="muted"> — <Rich text={a.note} /></span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
  return (
    <div className="gb-pets">
      <div className="gb-kit">
        <span className="gb-goal-lbl">Твой набор</span>
        {main.filter(g => g.kit).map(g => (
          <span key={g.key} className={`gb-kit-i${g.ready ? ' ready' : ''}`} title={g.title}>
            <ItemIcon id={g.pick.id} size={26} onClick={() => openItem(g.pick.id)} />
            <span className="small"><Rich text={g.title} /><br /><b><Rich text={g.pick.name} /></b>{g.ready ? '' : <span className="muted"> · нет</span>}</span>
          </span>
        ))}
      </div>
      <div className="muted small gb-pets-tip"><Rich text={d.tip} /></div>
      <div className="gb-goals">{main.map(g => <Goal key={g.key} g={g} />)}</div>
      {events.length > 0 && (
        <div className="gb-sub">
          <div className="gb-h">Под события <span className="gb-event">на время события</span></div>
          <div className="gb-goals ev">{events.map(g => <Goal key={g.key} g={g} />)}</div>
        </div>
      )}
    </div>
  );
}

// ---------- события ----------
export function EventsBlock({ d }) {
  const { openItem } = useApp();
  return (
    <div className="gb-events">
      {(Array.isArray(d.items) ? d.items : []).filter(Boolean).map(e => {
        const mobs = Array.isArray(e.mobs) ? e.mobs : [];
        return (
          <div key={e.key} className={`gb-ev${e.status?.active ? ' live' : ''}`}>
            <div className="gb-ev-head">
              <ItemIcon id={e.icon} size={30} />
              <div className="gb-part-body"><b><Rich text={e.name} /></b><span className="muted small"><Rich text={e.when} /></span></div>
              {e.status && <span className={`gb-ev-st${e.status.active ? ' on' : ''}`}>{e.status.active && <i />}{e.status.text}</span>}
            </div>
            {e.text && <div className="small"><Rich text={e.text} /></div>}
            {mobs.length > 0 && <div className="gb-ev-mobs">
              {mobs.map(c => (
                <span key={c.name} className={`gb-ev-mob${c.ok ? '' : ' locked'}`} title={c.lvl ? `Fishing ${c.lvl}` : ''}>
                  <span className="gb-ava sm2">{c.skin || c.icon ? <Icon skin={c.skin} id={c.icon} size={24} /> : <span className="gb-ava-x">{c.name[0]}</span>}</span>
                  <span className="small"><Rich text={c.name} /> <span className={`gb-lvt ${c.lvl == null ? '' : c.ok ? 'ok' : 'no'}`}>{c.lvl ?? '?'}</span></span>
                </span>
              ))}
            </div>}
            <div className="gb-ev-foot">
              <span className="muted small"><Rich text={e.tip} /></span>
              <span className="gb-ev-items">{(e.items || []).map(id => <ItemIcon key={id} id={id} size={24} onClick={() => openItem(id)} />)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------- что продаётся ----------
function Trend({ v }) {
  if (v == null) return <span className="muted small">—</span>;
  const cls = v > 3 ? 'up' : v < -3 ? 'down' : 'flat';
  return <span className={`gb-trend ${cls}`}>{v > 0 ? '▲' : v < 0 ? '▼' : '•'} {Math.abs(v).toLocaleString(undefined, { maximumFractionDigits: 1 })}%</span>;
}
export function MarketBlock({ d }) {
  const { openItem } = useApp();
  return (
    <div className="gb-market">
      {d.top.length > 0 && (
        <div className="gb-top">
          {d.top.map(t => (
            <button key={t.key} type="button" className={`gb-topcard k-${t.key}`} onClick={() => openItem(t.item.id)}>
              <span className="gb-k">{t.label}</span>
              <span className="gb-top-row"><ItemIcon id={t.item.id} size={34} /><span className="gb-part-body"><b><Rich text={t.item.name} /></b>
                <span className="small">{t.key === 'turnover' ? <>~{coins(t.item.turnover)} в сутки</> : t.key === 'rise' ? <Trend v={t.item.d1 ?? t.item.d7} /> : <span className="gb-price">{coins(t.item.price)}</span>}</span></span></span>
            </button>
          ))}
        </div>
      )}
      <div className="gb-mlist">
        {d.items.map(x => (
          <div key={x.id} className="gb-mrow">
            <ItemIcon id={x.id} size={28} onClick={() => openItem(x.id)} />
            <div className="gb-part-body">
              <b><Rich text={x.name} item={x.id} /></b>
              <span className="muted small">с <Rich text={x.from} />{x.note ? <> · <Rich text={x.note} /></> : null}</span>
            </div>
            <div className="gb-mnum">
              <b className="gb-price">{x.price ? coins(x.price) : '—'}</b>
              <span className="small"><Trend v={x.d1 ?? x.d7} />{x.perDay != null && <span className="muted"> · {num(x.perDay)}/сут</span>}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- заработок: как ----------
const REQ_ICO = { ok: '✓', no: '✕', soft: '!', unk: '?' };
export function MethodsBlock({ d }) {
  const max = Math.max(1, ...d.items.map(x => x.coinsPerHour || 0));
  return (
    <div className="gb-methods">
      {d.ways?.length > 0 && (
        <div className="gb-ways">
          {d.ways.map(w => (
            <div key={w.title} className="gb-way">
              <Icon id={w.icon} size={28} />
              <div className="gb-part-body">
                <b><Rich text={w.title} /></b>
                <div className="muted small"><Rich text={w.text} /></div>
                {w.value ? <div className="small">Твои пойманные трофеи сейчас стоили бы <b className="gb-price">~{coins(w.value)}</b>, если их разделать.</div> : null}
              </div>
            </div>
          ))}
        </div>
      )}
      {d.items.length > 0 && (
        <>
          <div className="gb-h">Способы по доходу в час <span className="muted small">· по текущим ценам</span></div>
          <div className="gb-mcards">
            {d.items.map(m => (
              <div key={m.id} className={`gb-method${m.ready ? ' ready' : ''}`}>
                <div className="gb-part-top">
                  <b className="gb-method-t"><Rich text={m.title} /></b>
                  <Badge color={m.ready ? TONE.good : m.available ? TONE.warn : TONE.muted}>{m.ready ? 'можно сейчас' : m.available ? 'можно, но не всё есть' : 'пока закрыто'}</Badge>
                </div>
                <div className="gb-method-inc">
                  <b>{m.coinsPerHour ? `~${coins(m.coinsPerHour)}` : '—'}</b><span className="muted small"> в час</span>
                  <span className="gb-bar"><i style={{ width: `${(m.coinsPerHour || 0) / max * 100}%` }} /></span>
                </div>
                {m.reqs.length > 0 && (
                  <ul className="gb-reqs">
                    {m.reqs.map((r, i) => <li key={i} className={r.state}><i>{REQ_ICO[r.state]}</i><span><Rich text={r.text} /></span></li>)}
                  </ul>
                )}
                <div className="muted small gb-method-src"><Rich text={m.sourceText} /></div>
              </div>
            ))}
          </div>
          <a className="link small guide-sec-link" href="#/money">Все способы и подробный расчёт — в «Заработке» →</a>
        </>
      )}
    </div>
  );
}

// ---------- коллекции ----------
const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
export function CollectionsBlock({ d }) {
  const { openItem } = useApp();
  return (
    <div className="gb-cols">
      {d.items.map(c => {
        const pct = c.maxed ? 1 : c.next ? c.next.progress : 0;
        return (
          <div key={c.id} className={`gb-col${c.maxed ? ' maxed' : ''}`}>
            <div className="gb-fish-top">
              <ItemIcon id={c.icon} size={30} onClick={() => openItem(c.icon)} />
              <div className="gb-part-body"><b><Rich text={c.name} /></b>{c.amount != null && <span className="muted small">{num(c.amount)}</span>}</div>
              {c.tier != null && <span className={`gb-coltier${c.maxed ? ' max' : ''}`}>{c.maxed ? 'MAX' : `${ROMAN[c.tier] || c.tier}/${ROMAN[c.max] || c.max}`}</span>}
            </div>
            {c.tier != null && <span className="gb-bar"><i style={{ width: `${pct * 100}%` }} /></span>}
            {c.next && (
              <div className="small">
                {c.amount != null ? <span className="muted">До {ROMAN[c.next.tier] || c.next.tier}: ещё {num(c.next.left)}.</span> : <span className="muted">Для тира {ROMAN[c.next.tier] || c.next.tier} нужно {num(c.next.need)}.</span>}
                {c.next.unlocks.length > 0 && <> Откроет: {c.next.unlocks.map((u, i) => <span key={i}>{i ? ', ' : ''}<Rich text={u.text} item={u.item || undefined} /></span>)}</>}
              </div>
            )}
            {c.maxed && <div className="small gb-good">Все тиры открыты</div>}
          </div>
        );
      })}
    </div>
  );
}

// ---------- карточки-плитки: места, кристаллы, типы трупов, NPC (общий блок для любых гайдов) ----------
// items[{ key, icon|skin, name, sub, chip{text,tone}, state: done|next|warn|off, value, valueTone, bar, facts[[k,v]], grid{cols,cells[{id,name,role}],soil,soilName}, text, hint, items[], link{guide|href,label} }]
// head[{ label, value, tone }] — строка итогов над плитками; show — сколько плиток видно до «Показать все»; group у плитки — подзаголовок перед ней.
function Tile({ t }) {
  const { openItem } = useApp();
  const [more, setMore] = useState(false);
  const [grid, setGrid] = useState(false);
  return (
    <div className={`gb-tl${t.state ? ` ${t.state}` : ''}`}>
      <div className={`gb-fish-top${t.open ? ' gb-tl-open' : ''}`} {...(t.open ? { role: 'button', tabIndex: 0, title: 'Открыть в вики', onClick: () => openItem(t.open), onKeyDown: e => { if (e.key === 'Enter') openItem(t.open); } } : {})}>
        {(t.icon || t.skin) && <span className="gb-tl-ico"><Icon id={t.icon} skin={t.skin} size={32} /></span>}
        <div className="gb-part-body">
          <div className="gb-part-top">
            <b><Rich text={t.name} item={t.icon || undefined} /></b>
            {t.chip && <Badge color={TONE[t.chip.tone] || TONE.muted}>{t.chip.text}</Badge>}
            {t.open && <span className="gb-tl-go" aria-hidden="true">›</span>}
          </div>
          {t.sub && <span className="muted small"><Rich text={t.sub} /></span>}
        </div>
      </div>
      {t.value != null && <b className={`gb-tl-val${t.valueTone ? ` tone-${t.valueTone}` : ''}`}>{t.value}</b>}
      {t.bar != null && <span className="gb-bar"><i style={{ width: `${Math.max(0, Math.min(1, t.bar)) * 100}%` }} /></span>}
      {t.facts?.length > 0 && (
        <dl className="gb-facts">
          {t.facts.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd><Rich text={String(v)} /></dd></div>)}
        </dl>
      )}
      {t.map && <ZoneMapButton island={t.map.island} zones={t.map.zones} coords={t.map.coords} title={`${t.name}: где ловить`} />}
      {t.grid && (
        <>
          <button type="button" className="gb-tl-morebtn gb-grid-btn" aria-expanded={grid} onClick={() => setGrid(v => !v)}>
            <span>Схема посадки</span><span aria-hidden="true">{grid ? '▴' : '▾'}</span>
          </button>
          {grid && (
            <div className="gb-grid-wrap">
              <div className="gb-grid" style={{ gridTemplateColumns: `repeat(${t.grid.cols}, 36px)` }}>
                {t.grid.cells.map((c, i) => (
                  <span key={i} className={`gb-cell${c.role ? ` ${c.role}` : ''}${c.role === 'out' && t.grid.soil ? ` soil-${t.grid.soil}` : ''}`} title={c.name || undefined}>
                    {c.id && <ItemIcon id={c.id} size={26} onClick={() => openItem(c.id)} />}
                  </span>
                ))}
              </div>
              {t.grid.soilName && <span className="gb-grid-soil muted tiny"><i className={`gb-cell out soil-${t.grid.soil}`} aria-hidden="true" /> вырастет здесь, почва {t.grid.soilName}</span>}
            </div>
          )}
        </>
      )}
      {t.path?.length > 0 && (
        <div className="gb-tl-path">
          {t.path.map((x, i) => (
            <button key={x.id} type="button" className={`gb-tl-step${x.own ? ' own' : ''}`} onClick={() => openItem(x.id)} title="Открыть в вики">
              <span className="gb-tl-stepn">{i + 1}</span>
              <ItemIcon id={x.id} size={28} />
              <span className="gb-part-body"><b className="small">{x.name}</b><span className="muted tiny">{x.tag}</span></span>
              {x.own && <span className="gb-ok" aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
      {t.list?.length > 0 && <ul className="gb-tl-list small">{t.list.map((x, i) => <li key={i}><Rich text={x} /></li>)}</ul>}
      {t.text && <div className="small"><Rich text={t.text} /></div>}
      {t.hint && <div className="muted small"><Rich text={t.hint} /></div>}
      {t.items?.length > 0 && <div className="gb-howto-items">{t.items.map(id => <ItemIcon key={id} id={id} size={24} onClick={() => openItem(id)} />)}</div>}
      {t.link && <a className="link-btn small gb-tl-link" href={t.link.href || `#/guides/${t.link.guide}`}>{t.link.label} →</a>}
      {t.more && (
        <>
          <button type="button" className="gb-tl-morebtn" aria-expanded={more} onClick={() => setMore(v => !v)}>
            <span>{t.more.label}</span><span aria-hidden="true">{more ? '▴' : '▾'}</span>
          </button>
          {more && (
            <div className="gb-tl-parts">
              {t.more.note && <div className="muted small"><Rich text={t.more.note} /></div>}
              {t.more.parts.map((p, i) => (
                <div key={i} className="gb-tl-part">
                  {p.items?.[0] && <ItemIcon id={p.items[0]} size={26} onClick={() => openItem(p.items[0])} />}
                  <div className="gb-part-body">
                    <b className="small"><Rich text={p.title} /></b>
                    {p.text && <span className="muted small"><Rich text={p.text} /></span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function TilesBlock({ d }) {
  const [all, setAll] = useState(false);
  const items = d.items || [];
  const shown = d.show && !all ? items.slice(0, d.show) : items;
  return (
    <div className="gb-tls">
      {d.head?.length > 0 && (
        <div className="gb-tl-head">
          {d.head.map((h, i) => <span key={i} className={`gb-tl-chip${h.tone ? ` tone-${h.tone}` : ''}`}><span className="muted">{h.label}</span> <b>{h.value}</b></span>)}
        </div>
      )}
      <div className={`gb-tl-grid${d.size ? ` gb-tl-${d.size}` : ''}`}>{shown.map(t => (t.group ? [<div key={`g-${t.key}`} className="gb-tl-group">{t.group}</div>, <Tile key={t.key} t={t} />] : <Tile key={t.key} t={t} />))}</div>
      {d.show && items.length > d.show && (
        <button type="button" className="link-btn small gb-tl-more" onClick={() => setAll(v => !v)}>
          {all ? 'Свернуть' : `Показать все (${items.length})`}
        </button>
      )}
    </div>
  );
}

// ---------- вехи с наградами: Commission Milestones, Frozen Corpse Milestones ----------
// items[{ key, name, state: got|claim|next|later, item, reward, extra, need[{label, have, need}] }]
const MS_LABEL = { got: 'пройдено', claim: 'можно забрать!', next: 'следующая', later: 'позже' };
export function MilestonesBlock({ d }) {
  const { openItem } = useApp();
  return (
    <div className="gb-ms">
      {d.items.map(m => (
        <div key={m.key} className={`gb-msc ${m.state}`}>
          <div className="gb-ms-top">
            <span className="gb-ms-n">{m.name}</span>
            <span className="gb-ms-st">{m.state === 'got' ? '✓ ' : ''}{MS_LABEL[m.state]}</span>
          </div>
          <div className="gb-ms-rew">
            {m.item ? <ItemIcon id={m.item} size={28} onClick={() => openItem(m.item)} /> : <span className="gb-ms-dot" aria-hidden="true">✦</span>}
            <span className="small"><Rich text={m.reward} item={m.item || undefined} /></span>
          </div>
          {m.need.length > 0 && (
            <div className="gb-ms-need">
              {m.need.map(x => {
                const known = x.have != null;
                const pct = known ? Math.min(1, x.have / x.need) : m.state === 'got' ? 1 : 0;
                return (
                  <div key={x.label} className={`gb-ms-row${known && x.have >= x.need ? ' ok' : ''}`}>
                    <span className="small"><span className="muted">{x.label}</span> <b>{known && m.state !== 'got' ? `${num(Math.min(x.have, x.need))}/${num(x.need)}` : num(x.need)}</b></span>
                    <span className="gb-bar"><i style={{ width: `${pct * 100}%` }} /></span>
                  </div>
                );
              })}
            </div>
          )}
          {m.extra && <div className="muted small"><Rich text={m.extra} /></div>}
        </div>
      ))}
    </div>
  );
}

// ---------- путь по этапам из справочника (как «Путь по этапам» в вики) ----------
// stages[{ key, count, own, items[{ id, name, rarity, kind, own, more }], rest }], here, hereLabel
const STAGE_L = { novice: 'Начало', early: 'Ранняя', mid: 'Середина', late: 'Поздняя', endgame: 'Endgame' };
export function StagesBlock({ d }) {
  const { openItem } = useApp();
  return (
    <div className="ww-stages gb-stages" style={{ '--n': d.stages.filter(s => s.count || d.here === s.key).length }}>
      {d.stages.filter(s => s.count || d.here === s.key).map(s => {
        const here = d.here === s.key;
        return (
          <div key={s.key} className={`ww-st${here ? ' here' : ''}`}>
            {here && <span className="wm-here" title={d.hereLabel}>ты здесь</span>}
            <div className="ww-stn">{STAGE_L[s.key]}</div>
            <div className="muted tiny">{s.count ? `${s.count} вещ.` : 'нет'}</div>
            {s.own > 0 && <div className="tiny wm-got">есть {s.own}</div>}
            {here && d.hereLabel && <div className="tiny muted">{d.hereLabel}</div>}
            <div className="ww-slots">
              {s.items.map(it => (
                <button key={it.id} type="button" className={`ww-slot${it.own ? ' own' : ''}`} style={{ '--r': RARITY_COLOR[it.rarity] || '#aaa' }} title={it.name} onClick={() => openItem(it.id)}>
                  <ItemIcon id={it.id} size={30} />
                </button>
              ))}
            </div>
            {s.rest > 0 && <span className="muted tiny">и ещё {s.rest}</span>}
          </div>
        );
      })}
    </div>
  );
}

// ---------- дроп моба или босса из справочника: группы по шансу, тир, требование, цена, RNG Meter ----------
// items[{ id, name, rarity, count, chance, group, tier, price, rng, own, need, ok }], groups[], mob, market
const DROP_G = { always: 'Всегда', common: 'Часто', rare: 'Редко', veryRare: 'Почти никогда', unknown: 'Шанс не указан' };
export function DropsBlock({ d }) {
  const { state, openItem } = useApp();
  const me = useWikiMe(state);
  const aatrox = useAatrox();
  const slayer = d.slayer || null;
  const mf = mfNow(me, { slayer, aatrox });
  // noMf: в Rift статы основного мира не работают, прибавку от Magic Find не показываем
  const plus = it => { const b = !d.noMf && it.chance != null ? dropBonus(it.chance, me, mf, false) : 0; return b > 0 ? <span className="wm-add">(+{pct(b)})</span> : null; };
  return (
    <div className="gb-drops">
      {d.groups.map(g => (
        <div key={g} className="ww-dg">
          <div className="ww-dgh"><span>{DROP_G[g]}</span></div>
          {d.items.filter(it => it.group === g).map(it => (
            <button key={it.id} type="button" className="ww-drop gb-drop" onClick={() => openItem(it.id)}>
              <ItemIcon id={it.id} size={28} />
              <span className="nm">
                <span style={{ color: RARITY_COLOR[it.rarity] }}>{it.name}{it.count ? ` ×${it.count}` : ''}</span>
                {it.rng && <Badge color={TONE.warn}>RNG</Badge>}
                <span className="gb-drop-sub muted tiny">
                  {[it.tier, it.need && `${it.ok === true ? '✓ ' : it.ok === false ? '✕ ' : ''}нужно ${it.need}`].filter(Boolean).join(' · ')}
                  {it.price > 0 && <> · <span className="gb-price">{coins(it.price)}</span></>}
                </span>
              </span>
              <span className="ch">{it.chance == null ? '—' : <>{it.chance >= 1 ? '100%' : pct(it.chance)}{plus(it)}</>}</span>
            </button>
          ))}
        </div>
      ))}
      <div className="gb-drops-foot">
        {me && !d.noMf && <MfButton me={me} slayer={slayer} aatrox={aatrox} />}
        {d.mob && <a className="link small" href={`#/wiki/mob/${encodeURIComponent(d.mob)}`}>Страница босса в вики →</a>}
      </div>
    </div>
  );
}

/** Переключатель вариантов одного блока (например, план под разные удочки): чипы сверху, под ними блок выбранного варианта. */
export function SwitchBlock({ s, d }) {
  const options = d.options || [];
  const [key, setKey] = useState(options[0]?.key);
  const cur = options.find(o => o.key === key) || options[0];
  if (!cur) return null;
  const Inner = BLOCKS[cur.view?.type];
  return (
    <div className="gb-switch">
      <div className="gb-switch-row">
        {d.label && <span className="muted small">{d.label}</span>}
        {options.map(o => (
          <button key={o.key} type="button" className={`chip gb-switch-opt${o.key === cur.key ? ' active' : ''}`} onClick={() => setKey(o.key)} aria-pressed={o.key === cur.key}>
            {o.icon && <ItemIcon id={o.icon} size={18} />}
            <span>{o.label}</span>
            {o.sub && <span className="gb-switch-sub">{o.sub}</span>}
          </button>
        ))}
      </div>
      {cur.view?.note && <p className="muted small gb-switch-note"><Rich text={cur.view.note} /></p>}
      {Inner && <Inner key={cur.key} s={s} d={cur.view} />}
    </div>
  );
}

/** view.type → блок. Секции без view (или с неизвестным type) рисуются как раньше. */
export const BLOCKS = {
  stats: StatsBlock, howto: HowtoBlock, path: LevelPathBlock, gear: GearBlock, trophy: TrophyBlock, zones: ZonesBlock,
  pets: PetGroupsBlock, events: EventsBlock, market: MarketBlock, methods: MethodsBlock, collections: CollectionsBlock,
  tiles: TilesBlock, milestones: MilestonesBlock, stages: StagesBlock, drops: DropsBlock,
  switch: SwitchBlock,
};
