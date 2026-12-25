// Раскладки Tuning Points под оружие игрока: переключатели «оружие» и «раскладка», таблица очков, итог и «уже на пределе».
// Все цифры и пояснения считает сервер (core/calc/tuning-plan.js); здесь только вид.
import { useState } from 'react';
import { Rich } from '../guides/Rich.jsx';
import { plural } from '../api.js';
import { LOCALE } from '../i18n.js';

const LAYOUTS = [['dmg', 'Больше урона'], ['bal', 'Баланс'], ['hp', 'Живучесть']];
const one = x => (Math.round((x || 0) * 10) / 10).toLocaleString(LOCALE);
const pct = x => `${one((x || 0) * 100)}%`;

export function TuningPlan({ plan }) {
  const [kind, setKind] = useState(plan?.weapon);
  const [layout, setLayout] = useState(plan?.layout || 'dmg');
  const w = plan?.weapons?.find(x => x.kind === kind) || plan?.weapons?.[0];
  const l = w?.layouts?.[layout];
  if (!w || !l) return null;
  // Урон мага без известного масштаба способности сервер не считает (dmgPct: null) — показываем только EHP
  const noDmg = l.dmgPct == null;
  const result = layout === 'hp' || (noDmg && layout === 'bal') ? <>EHP примерно <b>+{pct(l.ehpPct)}</b></>
    : noDmg ? <>Урон способности <Rich text={w.name} /> растёт от <Rich text="Intelligence" /></>
      : layout === 'bal' ? <>Урон примерно <b>+{pct(l.dmgPct)}</b>, EHP <b>+{pct(l.ehpPct)}</b></>
        : <>Урон <Rich text={w.name} /> примерно <b>+{pct(l.dmgPct)}</b></>;
  return (
    <div className="tune-plan" data-news="tuning-plan">
      {plan.weapons.length > 1 && <>
        <div className="muted small tune-label">Оружие</div>
        <div className="chips tune-chips">
          {plan.weapons.map(x => (
            <button key={x.kind} className={x.kind === w.kind ? 'chip active' : 'chip'} onClick={() => setKind(x.kind)}>
              {x.label} · {x.name}{x.byClass ? ' · твой класс' : ''}
            </button>
          ))}
        </div>
      </>}
      <div className="muted small tune-label">Раскладка</div>
      <div className="chips tune-chips">
        {LAYOUTS.map(([id, label]) => <button key={id} className={id === layout ? 'chip active' : 'chip'} onClick={() => setLayout(id)}>{label}</button>)}
      </div>
      <div className="tune-box">
        <table className="tune-rows"><tbody>
          {l.rows.map(r => (
            <tr key={r.key}><td><Rich text={r.name} /></td><td className="muted">{r.points} {plural(r.points, 'очко', 'очка', 'очков')}</td><td className="tune-gain">+{one(r.gives)}</td></tr>
          ))}
        </tbody></table>
        <div className="small tune-res">{result}</div>
        {l.note && <div className="muted small tune-note"><Rich text={l.note} /></div>}
      </div>
      {w.caps?.length > 0 && <>
        <div className="small tune-label"><b>Уже на пределе, туда не вкладывай</b></div>
        <ul className="how tune-caps">{w.caps.map((c, i) => <li key={i}><Rich text={c} /></li>)}</ul>
      </>}
    </div>
  );
}
