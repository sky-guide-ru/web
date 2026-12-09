import { useEffect, useMemo } from 'react';
import { useSnow, flakeCount, makeFlakes } from '../snow.js';
import { useLite } from '../lite.js';
import { Ico } from './Icons.jsx';

// Падающий снег (новогодняя тема, см. snow.js): до сотни маленьких элементов в три слоя глубины, каждый двигает одна CSS-анимация. Клики проходят сквозь них.
export default function Snow() {
  const { on } = useSnow();
  const lite = useLite();
  // Остальные украшения темы (гирлянда, снег на логотипе, зимний остров) включаются классом html.xmas — см. конец lite.css
  useEffect(() => { document.documentElement.classList.toggle('xmas', on); return () => document.documentElement.classList.remove('xmas'); }, [on]);
  const flakes = useMemo(() => (on ? makeFlakes(flakeCount(window.innerWidth, window.innerHeight, lite)) : []), [on, lite]);
  if (!on) return null;
  return (
    <div className="snow" aria-hidden="true">
      {flakes.map(f => (
        <i key={f.id} className={`s${f.shape} p-${f.path}${f.gold ? ' gold' : ''}`}
          style={{ left: `${f.left}%`, width: f.size, height: f.size, fontSize: f.sway, opacity: f.opacity, animationDuration: `${f.fall}s`, animationDelay: `${f.delay}s` }} />
      ))}
    </div>
  );
}

// Гирлянда над шапкой страницы: нить с огоньками цветов сайта. Три слоя-картинки, мигание — два слоя меняют прозрачность.
export function Garland() {
  const { on } = useSnow();
  return on ? <div className="garland" aria-hidden="true"><i /><i /></div> : null;
}

// Переключатель снега: виден только в сезон (декабрь — середина января)
export function SnowToggle() {
  const { season, on, set } = useSnow();
  if (season == null) return null;
  return (
    <button type="button" className={`lite-toggle snow-toggle ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => set(!on)}
      title={on ? 'Снег, гирлянда и зимний остров включены. Нажми, чтобы выключить' : 'Новогодняя тема выключена. Нажми, чтобы включить снег и гирлянду'}>
      <Ico name="snow" size={14} />
      <span>Новогодняя тема</span>
      <span className="snow-state">{on ? 'включена' : 'выключена'}</span>
    </button>
  );
}
