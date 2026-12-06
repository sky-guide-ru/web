import { useMemo } from 'react';
import { useSnow, flakeCount, makeFlakes } from '../snow.js';
import { useLite } from '../lite.js';
import { Ico } from './Icons.jsx';

// Падающий снег (новогодняя тема, см. snow.js): несколько десятков маленьких элементов, каждый двигает одна CSS-анимация. Клики проходят сквозь них.
export default function Snow() {
  const { on } = useSnow();
  const lite = useLite();
  const flakes = useMemo(() => (on ? makeFlakes(flakeCount(window.innerWidth, window.innerHeight, lite)) : []), [on, lite]);
  if (!on) return null;
  return (
    <div className="snow" aria-hidden="true">
      {flakes.map(f => (
        <i key={f.id} className={`${f.big ? 'big' : f.gold ? 'gold' : ''} p-${f.path}`}
          style={{ left: `${f.left}%`, width: f.size, height: f.size, opacity: f.opacity, animationDuration: `${f.fall}s`, animationDelay: `${f.delay}s` }} />
      ))}
    </div>
  );
}

// Переключатель снега: виден только в сезон (декабрь — середина января)
export function SnowToggle() {
  const { season, on, set } = useSnow();
  if (season == null) return null;
  return (
    <button type="button" className={`lite-toggle snow-toggle ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => set(!on)}
      title={on ? 'Новогодняя тема: идёт снег. Нажми, чтобы выключить' : 'Новогодняя тема выключена. Нажми, чтобы пошёл снег'}>
      <Ico name="snow" size={14} />
      <span>Снег</span>
      <span className="snow-state">{on ? 'включён' : 'выключен'}</span>
    </button>
  );
}
