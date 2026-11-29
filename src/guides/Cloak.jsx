// Секция гайда Hunting «Как вкачать David's Cloak» (kind 'cloak'): плащ с редкостью и бонусами,
// 7 веток вех карточками — 30 делений, сколько до следующей и что она даст. Весь текст считает core (guides/hunting.js).
import { useState } from 'react';
import { useApp } from '../App.jsx';
import { ItemIcon } from '../components/ItemIcon.jsx';
import { Rich } from './Rich.jsx';

// Цвета редкостей как в игре (чуть светлее для тёмной темы)
const RC = { COMMON: '#ebebeb', UNCOMMON: '#55ff55', RARE: '#6b8cff', EPIC: '#c065ff', LEGENDARY: '#ffaa00', MYTHIC: '#ff55ff' };
const name = r => r.charAt(0) + r.slice(1).toLowerCase();

function Track({ t }) {
  const { openItem } = useApp();
  const [open, setOpen] = useState(false);
  const done = t.done >= 30;
  const toggle = () => setOpen(o => !o);
  return (
    <div className={`dc-card${done ? ' done' : t.near ? ' near' : ''}${open ? ' open' : ''}`} role="button" tabIndex={0} aria-expanded={open}
      onClick={toggle} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}>
      <div className="dc-head">
        <span onClick={e => { e.stopPropagation(); openItem(t.icon); }}><ItemIcon id={t.icon} size={32} /></span>
        <div className="dc-name"><b><Rich text={t.name} /></b><small><Rich text={t.sub} /></small></div>
        <span className="dc-lvl">{done ? '✓ XXX' : t.roman}<small>/30</small></span>
      </div>
      <div className="dc-ticks" aria-label={`${t.done}/30`}>
        {Array.from({ length: 30 }, (_, i) => (
          <i key={i} className={i < t.done ? 'on' : i === t.done ? 'part' : ''} style={i === t.done ? { '--p': `${Math.round(t.part * 100)}%` } : undefined} />
        ))}
      </div>
      <div className="dc-foot"><span><Rich text={t.left} /></span><span className="dc-give"><Rich text={t.give} /></span><span className="dc-chev" aria-hidden="true" /></div>
      {open && (
        <div className="dc-open" onClick={e => e.stopPropagation()}>
          {t.how && <p><Rich text={t.how} /></p>}
          {t.steps?.length > 0 && (
            <ol className="dc-steps">
              {t.steps.map(x => <li key={x.roman}><b>{x.roman}</b><span>{x.need}</span><span className="dc-step-give"><Rich text={x.give} /></span></li>)}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}

export function CloakSection({ s }) {
  const { openItem } = useApp();
  const ri = s.rarities.indexOf(s.rarity);
  return (
    <div className="dc">
      <div className="dc-hero" style={{ '--rc': RC[s.rarity] }}>
        <button type="button" className="dc-cloak" onClick={() => openItem(s.item)} aria-label="David's Cloak">
          <ItemIcon id={s.item} size={48} />
        </button>
        <div className="dc-mid">
          <div className="dc-title">David's Cloak {s.owned && <span className="dc-rar">{name(s.rarity)}</span>}</div>
          <div className="dc-ladder">
            {s.rarities.map((r, i) => <span key={r} className={i < ri ? 'on' : i === ri ? 'cur' : ''} style={{ '--rc': RC[r] }} title={name(r)} />)}
          </div>
          <div className="dc-hint" style={s.nextRarity ? { '--nc': RC[s.nextRarity] } : undefined}><Rich text={s.hint} /></div>
        </div>
        <div className="dc-now">
          {s.now.map(x => <div key={x.stat}><b><Rich text={`+${x.now} ${x.stat}`} /></b><span>/ {x.max}</span></div>)}
        </div>
      </div>
      <div className="dc-grid">{s.tracks.map(t => <Track key={t.key} t={t} />)}</div>
      {s.more && (
        <details className="dc-more">
          <summary><Rich text={s.more.title} /></summary>
          {s.more.text.map((p, i) => <p key={i}><Rich text={p} /></p>)}
        </details>
      )}
    </div>
  );
}
