import { useEffect, useMemo } from 'react';
import { useXmas, flakeCount, makeFlakes } from '../snow.js';
import { useLite } from '../lite.js';
import { Ico } from './Icons.jsx';

// Падающий снег (новогодняя тема, см. snow.js): до сотни маленьких элементов в три слоя глубины, каждый двигает одна CSS-анимация. Клики проходят сквозь них.
export default function Snow() {
  const { theme, snow: on } = useXmas();
  const lite = useLite();
  // Неподвижные украшения темы (зимний остров, снег на знаке сайта) включает класс html.xmas — он стоит весь сезон
  useEffect(() => { document.documentElement.classList.toggle('xmas', theme); return () => document.documentElement.classList.remove('xmas'); }, [theme]);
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

// Гирлянда над шапкой страницы: нить с огоньками цветов сайта. Нижний слой — нить и тусклые лампочки, поверх пять слоёв
// «горящих» лампочек: каждая лампочка живёт в одном из слоёв, а слои мигают каждый в своём ритме — выходит вразнобой.
export function Garland() {
  const { garland } = useXmas();
  return garland ? <div className="garland" aria-hidden="true"><div className="garland-in"><i /><i /><i /><i /><i /></div></div> : null;
}

// Переключатели снега и гирлянды: видны только в сезон (декабрь — середина января). Остальная тема в сезон включена всегда.
export function SnowToggle() {
  const { season, snow, garland, setSnow, setGarland } = useXmas();
  if (season == null) return null;
  return (
    <div className="xmas-toggles" role="group" aria-label="Новогодняя тема">
      <button type="button" className={snow ? 'on' : ''} aria-pressed={snow} onClick={() => setSnow(!snow)}
        title={snow ? 'Снег идёт. Нажми, чтобы выключить' : 'Снег выключен. Нажми, чтобы пошёл'}><Ico name="snow" size={14} />Снег</button>
      <button type="button" className={garland ? 'on' : ''} aria-pressed={garland} onClick={() => setGarland(!garland)}
        title={garland ? 'Гирлянда горит. Нажми, чтобы выключить' : 'Гирлянда выключена. Нажми, чтобы зажечь'}><Ico name="bulb" size={14} />Гирлянда</button>
    </div>
  );
}
