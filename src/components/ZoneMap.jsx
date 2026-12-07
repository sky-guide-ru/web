// Схема острова сверху: тропы по зонам (/v1/wiki/maps/:id, core catalog islandMap), зоны ловли подсвечены, точки ловли — метками,
// маршрут по тропам до точки (/v1/wiki/maps/:id/route, core/wiki islandRoute). Это рисунок троп, а не картинка мира. Здесь только вид.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EN } from '../i18n.js';
import { num } from '../api.js';
import crimsonLow from '../assets/maps/crimson_isle-low.webp';
import crimsonHigh from '../assets/maps/crimson_isle.webp';
import hubLow from '../assets/maps/hub-low.webp';
import hubHigh from '../assets/maps/hub.webp';
import spidersMap from '../assets/maps/combat_1.webp';
import farmingMap from '../assets/maps/farming_1.webp';
import dwarvenLow from '../assets/maps/mining_3-low.webp';
import dwarvenHigh from '../assets/maps/mining_3.webp';
import winterMap from '../assets/maps/winter.webp';
import './ZoneMap.css';

const cache = new Map();
const sharp = new Set(); // чёткие снимки, которые браузер уже загрузил
/** GET /v1/wiki/maps/… с кэшем на сессию; path null — ничего не грузим */
function useMapData(path) {
  const [st, setSt] = useState(() => ({ path, data: cache.get(path) || null }));
  useEffect(() => {
    if (!path) return undefined;
    if (cache.has(path)) { setSt({ path, data: cache.get(path) }); return undefined; }
    let alive = true;
    fetch(`/v1/wiki/maps/${path}${EN ? (path.includes('?') ? '&' : '?') + 'lang=en' : ''}`, { signal: AbortSignal.timeout(20000) })
      .then(r => (r.ok ? r.json() : null)).then(d => { if (d) { cache.set(path, d); if (cache.size > 80) cache.delete(cache.keys().next().value); } if (alive) setSt({ path, data: d || null }); }, () => {});
    return () => { alive = false; };
  }, [path]);
  return st.path === path ? st.data : null;
}

const dots = pts => { let s = ''; for (let i = 0; i < pts.length; i += 2) s += `M${pts[i]} ${pts[i + 1]}h0`; return s; };
const xyz = c => [c.x, c.y, c.z].map(n => String(n).replace('-', '−')).join(' ');
// Снимок острова сверху под схемой: box — [minX, minZ, maxX, maxZ] в блоках игры. Рендеры мода SkyGuide (DeDiamondPro), CC BY-NC-SA 4.0
const CREDIT = 'SkyGuide · DeDiamondPro · CC BY-NC-SA 4.0', HREF = 'https://github.com/DeDiamondPro/SkyGuide';
// Острова — id как в NEU. Ставим только снимки, сверенные с нынешними тропами (The Park и Rift в моде устарели — их нет).
const BACKDROP = {
  hub: { src: hubLow, hi: hubHigh, box: [-298, -258, 201, 241], credit: CREDIT, href: HREF },
  combat_1: { src: spidersMap, box: [-408, -408, -106, -106], credit: CREDIT, href: HREF },
  farming_1: { src: farmingMap, box: [82, -618, 400, -194], credit: CREDIT, href: HREF },
  mining_3: { src: dwarvenLow, hi: dwarvenHigh, box: [-250, -186, 249, 313], credit: CREDIT, href: HREF },
  winter: { src: winterMap, box: [-140, -114, 125, 132], credit: CREDIT, href: HREF },
  crimson_isle: { src: crimsonLow, hi: crimsonHigh, box: [-772, -1180, 51, -357], credit: CREDIT, href: HREF },
};
const BIG = 150; // зоны крупнее подписываются всегда
const MAXK = 8;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * Схема: zones — названия зон ловли, coords — [{ x, y, z, kind }]. Пока схема не пришла (или её нет) — ничего.
 * Старт маршрута: warp, откуда ближе (по умолчанию), другой warp или нажатие на схему. big — схема в большом окне.
 */
// words — подписи под схемой: pin (что за метка), pick (заголовок выбора точки), zone (что подсвечено) — по умолчанию про ловлю.
// marks — много мелких меток без маршрута: [{ x, z, name, href?, dim? }] (NPC острова, Fairy Souls).
export const NPC_WORDS = { pin: 'NPC', pick: 'Где стоит', zone: '' };
/** Есть ли у острова снимок: карту вне вики показываем только там, где он есть */
export const hasBackdrop = island => !!BACKDROP[island];
const FISH = { pin: 'точка ловли', pick: 'Где ловить', zone: 'зона ловли' };
export function ZoneMap({ island, zones = [], coords = [], marks = [], words = FISH, big = false, title = '', init = null, onMark = null }) {
  const m = useMapData(island);
  const [start, setStart] = useState(init?.start || null); // null — ближайший warp; { name, x, y, z } — warp; { x, z } — точка на схеме
  const [view, setView] = useState({ k: 1, cx: 0.5, cy: 0.5 }); // масштаб и середина окна в долях схемы
  const [wide, setWide] = useState(false);
  const [dest, setDest] = useState(init?.dest || 0); // какая из точек ловли — цель маршрута
  // Чёткий снимок тяжёлый: сразу грузим лёгкий, чёткий — только при приближении или в большом окне, и кладём поверх, когда он готов
  const hiSrc = BACKDROP[island]?.hi, needHi = !!hiSrc && (big || view.k > 1.4);
  const [hi, setHi] = useState(() => !!hiSrc && sharp.has(hiSrc));
  useEffect(() => {
    if (!needHi || sharp.has(hiSrc)) return undefined;
    let on = true; const im = new Image();
    im.onload = () => { sharp.add(hiSrc); if (on) setHi(true); };
    im.src = hiSrc;
    return () => { on = false; };
  }, [needHi, hiSrc]);
  const box = useRef(null), drag = useRef(null), viewRef = useRef(view);
  viewRef.current = view;
  const to = coords[dest] || coords[0] || null;
  const routePath = m && to ? `${island}/route?to=${to.x},${to.y},${to.z}${start ? `&from=${start.name ? `${start.x},${start.y},${start.z}` : `${start.x},${start.z}`}` : ''}` : null;
  const route = useMapData(routePath);

  const zoom = (f, at = null) => setView(v => {
    const k = clamp(v.k * f, 1, MAXK), half = 0.5 / k;
    // точка под курсором остаётся на месте
    const px = at ? at[0] : 0.5, py = at ? at[1] : 0.5;
    const wx = v.cx + (px - 0.5) / v.k, wy = v.cy + (py - 0.5) / v.k;
    return { k, cx: clamp(wx - (px - 0.5) / k, half, 1 - half), cy: clamp(wy - (py - 0.5) / k, half, 1 - half) };
  });
  const rel = e => { const r = box.current.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };

  // Колёсико и тачпад. Щипок на тачпаде приходит колёсиком с Ctrl (в Safari — событиями gesture*), прокрутка двумя пальцами —
  // колёсиком с мелким шагом: вверх-вниз приближает, как колёсико мыши, вбок двигает схему. В строке без Ctrl нетронутая схема страницу листать не мешает.
  useEffect(() => {
    const el = box.current; if (!el) return undefined;
    const pan = (dx, dy) => setView(v => { const r = el.getBoundingClientRect(), half = 0.5 / v.k; return { ...v, cx: clamp(v.cx + dx / r.width / v.k, half, 1 - half), cy: clamp(v.cy + dy / r.height / v.k, half, 1 - half) }; });
    const onWheel = e => {
      if (e.ctrlKey) { e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY, -30, 30) * 0.012), rel(e)); return; }
      // жест вбок над схемой браузеру не отдаём: иначе Mac листает историю «назад/вперёд»
      if (!big && viewRef.current.k === 1) { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) e.preventDefault(); return; }
      e.preventDefault();
      // вертикальная прокрутка всегда приближает (мышь и тачпад неразличимы: мышь на Mac тоже шлёт мелкий шаг); вбок — двигает
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { pan(e.deltaX, 0); return; }
      const dy = e.deltaMode === 0 ? e.deltaY : e.deltaY * 33;
      zoom(Math.exp(-clamp(dy, -60, 60) * 0.004), rel(e));
    };
    let k0 = 1;
    const onGestureStart = e => { e.preventDefault(); k0 = viewRef.current.k; };
    const onGesture = e => { e.preventDefault(); if (e.scale > 0) zoom((k0 * e.scale) / viewRef.current.k, rel(e)); };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', onGestureStart); el.addEventListener('gesturechange', onGesture); el.addEventListener('gestureend', onGesture);
    return () => { el.removeEventListener('wheel', onWheel); el.removeEventListener('gesturestart', onGestureStart); el.removeEventListener('gesturechange', onGesture); el.removeEventListener('gestureend', onGesture); };
  }, [big, !!m]);

  if (!m) return null;
  const bg = BACKDROP[island] || null;
  // рамка — тропы и снимок целиком: снимок шире троп, обрезать его нельзя
  const pad = bg ? 12 : 44, [x0, z0, x1, z1] = bg ? [Math.min(m.box[0], bg.box[0]), Math.min(m.box[1], bg.box[1]), Math.max(m.box[2], bg.box[2]), Math.max(m.box[3], bg.box[3])] : m.box;
  const w = x1 - x0 + pad * 2, h = z1 - z0 + pad * 2 + (bg ? 0 : 40); // снизу запас под подпись warp
  const vw = w / view.k, vh = h / view.k, vx = x0 - pad + view.cx * w - vw / 2, vz = z0 - pad + view.cy * h - vh / 2;
  const left = x => `${((x - vx) / vw) * 100}%`, top = z => `${((z - vz) / vh) * 100}%`;
  const hot = new Set(zones);
  // подписи соседних зон не лезут на подписи зон ловли и на метки точек
  const busy = [...m.zones.filter(z => hot.has(z.name)).map(z => z.at), ...coords.map(c => [c.x, c.z + vh * 0.04])];
  // подпись зоны ловли поднимается над метками точек, если они стоят прямо под ней
  const clear = at => { const near = coords.filter(c => Math.abs(c.x - at[0]) < vw * 0.12 && Math.abs(c.z - at[1]) < vh * 0.08); return near.length ? Math.min(...near.map(c => c.z)) - vh * 0.045 : at[1]; };
  // подписи двух зон ловли рядом разводятся по высоте
  const hotAt = []; for (const z of m.zones) if (hot.has(z.name)) { let y = clear(z.at); while (hotAt.some(o => Math.abs(o[0] - z.at[0]) < vw * 0.3 && Math.abs(o[1] - y) < vh * 0.06)) y -= vh * 0.065; hotAt.push([z.at[0], y, z.name]); }
  const hotTop = name => hotAt.find(o => o[2] === name)[1];
  const fromName = start ? start.name || null : route?.from?.name || null;

  const down = e => {
    if (e.target.closest('button')) return;
    box.current.setPointerCapture?.(e.pointerId);
    const d = drag.current || (drag.current = { pts: new Map(), moved: false });
    d.pts.set(e.pointerId, [e.clientX, e.clientY]); d.moved = d.pts.size > 1; d.gap = null;
  };
  const move = e => {
    const d = drag.current; if (!d?.pts.has(e.pointerId)) return;
    const old = d.pts.get(e.pointerId), r = box.current.getBoundingClientRect();
    d.pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (d.pts.size === 2) { // щипок двумя пальцами
      const [a, b] = [...d.pts.values()], gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d.gap) zoom(gap / d.gap, [((a[0] + b[0]) / 2 - r.left) / r.width, ((a[1] + b[1]) / 2 - r.top) / r.height]);
      d.gap = gap; d.moved = true; return;
    }
    const dx = e.clientX - old[0], dy = e.clientY - old[1];
    if (Math.abs(e.clientX - (d.x0 ?? (d.x0 = old[0]))) + Math.abs(e.clientY - (d.y0 ?? (d.y0 = old[1]))) > 6) d.moved = true;
    if (d.moved && view.k > 1) setView(v => { const half = 0.5 / v.k; return { ...v, cx: clamp(v.cx - dx / r.width / v.k, half, 1 - half), cy: clamp(v.cy - dy / r.height / v.k, half, 1 - half) }; });
  };
  const up = e => {
    const d = drag.current; if (!d?.pts.has(e.pointerId)) return;
    d.pts.delete(e.pointerId);
    if (d.pts.size) return;
    drag.current = null;
    if (!d.moved && to && !e.target.closest('button')) { const [fx, fy] = rel(e); setStart({ x: Math.round(vx + fx * vw), z: Math.round(vz + fy * vh) }); } // нажатие без сдвига — «я здесь»
  };

  return (
    <figure className={`zm${big ? ' big' : ''}${bg ? ' photo' : ''}`}>
      <div ref={box} className={`zm-box${view.k > 1 ? ' zoomed' : ''}`} style={{ aspectRatio: `${w} / ${h}`, ...(big ? { width: `min(100%, ${(72 * w / h).toFixed(1)}vh)` } : {}) }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; }}>
        <svg viewBox={`${vx} ${vz} ${vw} ${vh}`} aria-hidden="true">
          {bg && <image href={bg.src} x={bg.box[0]} y={bg.box[1]} width={bg.box[2] - bg.box[0]} height={bg.box[3] - bg.box[1]} preserveAspectRatio="none" />}
          {bg && hi && <image href={bg.hi} x={bg.box[0]} y={bg.box[1]} width={bg.box[2] - bg.box[0]} height={bg.box[3] - bg.box[1]} preserveAspectRatio="none" />}
          {!bg && m.zones.filter(z => !hot.has(z.name)).map(z => <path key={z.name || '-'} className="zm-dots" d={dots(z.pts)} />)}
          {!bg && m.zones.filter(z => hot.has(z.name)).map(z => <path key={z.name} className="zm-dots hot" d={dots(z.pts)} />)}
          {route?.pts?.length > 1 && <polyline className="zm-route" points={route.pts.map(p => p.join(',')).join(' ')} />}
        </svg>
        {m.zones.filter(z => z.name && (hot.has(z.name) || (z.pts.length >= BIG * 2 && !busy.some(b => Math.abs(b[0] - z.at[0]) < vw * 0.24 && Math.abs(b[1] - z.at[1]) < vh * 0.06)))).map(z => (
          <span key={z.name} className={`zm-label${hot.has(z.name) ? ' hot' : ''}`} style={{ left: left(z.at[0]), top: top(hot.has(z.name) ? hotTop(z.name) : z.at[1]) }}>{z.name}</span>
        ))}
        {(m.warps || []).map(v => <span key={v.name} className={`zm-warp${v.name === fromName ? ' on' : ''}`} style={{ left: left(v.x), top: top(v.z) }}>{(v.name === fromName || !to) && v.name}</span>)}
        {route && !fromName && <span className="zm-warp on" style={{ left: left(route.from.x), top: top(route.from.z) }}>ты здесь</span>}
        {coords.map((c, i) => (
          <button type="button" key={i} className={`zm-pin${coords.length > 2 ? ' sm' : ''}${coords.length > 1 && c === to ? ' on' : ''}`} style={{ left: left(c.x), top: top(c.z) }}
            title={xyz(c)} aria-label={xyz(c)} onClick={() => setDest(i)}>{(coords.length <= 2 || c === to) && <b>{xyz(c)}</b>}</button>
        ))}
        {marks.map((k, i) => (k.href
          ? <a key={i} className={`zm-mark${k.dim ? ' dim' : ''}`} style={{ left: left(k.x), top: top(k.z) }} href={k.href} title={k.name} aria-label={k.name}>{view.k >= 2.5 && k.label && <b>{k.label}</b>}</a>
          : <button type="button" key={i} className={`zm-mark${k.dim ? ' dim' : ''}`} style={{ left: left(k.x), top: top(k.z) }} title={k.name} aria-label={k.name} onClick={() => onMark?.(k)}>{view.k >= 2.5 && k.label && <b>{k.label}</b>}</button>))}
        <div className="zm-tools">
          <button type="button" onClick={() => zoom(1.6)} disabled={view.k >= MAXK} aria-label="Приблизить" title="Приблизить">+</button>
          <button type="button" onClick={() => zoom(1 / 1.6)} disabled={view.k <= 1} aria-label="Отдалить" title="Отдалить">−</button>
          {!big && <button type="button" onClick={() => setWide(true)} aria-label="Расширить" title="Расширить">⤢</button>}
        </div>
      </div>
      {coords.length > 1 && coords.length <= 4 && (
        <div className="zm-from">
          <span className="muted small">{words.pick}</span>
          {coords.map((c, i) => <button type="button" key={i} className={`zm-chip${c === to ? ' on' : ''}`} onClick={() => setDest(i)}>{c.zone && coords.some(o => o.zone !== c.zone) ? c.zone : xyz(c)}</button>)}
        </div>
      )}
      {to && m.warps?.length > 0 && (
        <div className="zm-from">
          <span className="muted small">Откуда идти</span>
          {(route?.warps || m.warps).map(v => <button type="button" key={v.name} className={`zm-chip${v.name === fromName ? ' on' : ''}`}
            onClick={() => setStart(m.warps.find(x => x.name === v.name) || null)}>{v.name}</button>)}
          <span className="muted small">или нажми на схему там, где стоишь</span>
          {route && <b className="zm-len">≈ {num(route.len)} бл. по тропам</b>}
        </div>
      )}
      <figcaption className="muted tiny">
        {zones.length > 0 && <><span className="zm-key hot" /> {words.zone} · </>}{coords.length > 0 && <><span className="zm-key pin" /> {coords[0].kind === 'geyser' ? 'точки гейзера' : words.pin} · </>}{marks.length > 0 && words.mark && <><span className="zm-key mark" /> {words.mark} · </>}{route && <><span className="zm-key way" /> путь · </>}север сверху. {(route || !bg) && <>{bg ? 'Зелёная линия идёт по тропам острова' : 'Точки на схеме — тропы острова, а не рельеф'}: путь показывает направление, в игре он не проверялся.</>}
        {bg && <> Снимок острова: <a className="link" href={bg.href} target="_blank" rel="noreferrer">{bg.credit}</a>.</>}
      </figcaption>
      {wide && createPortal(<div className="modal-bg" onClick={e => { e.stopPropagation(); setWide(false); }}>
        <div className="modal card zm-modal" role="dialog" aria-modal="true" aria-label={title || 'Схема острова'} onClick={e => e.stopPropagation()}>
          <button className="x-btn modal-x" onClick={() => setWide(false)} aria-label="Закрыть">×</button>
          <h3 className="zm-h">{title || 'Схема острова'}</h3>
          <ZoneMap island={island} zones={zones} coords={coords} marks={marks} words={words} onMark={onMark} big init={{ start, dest }} />
        </div>
      </div>, document.body)}
    </figure>
  );
}

/** Кнопка «На схеме острова» с окном (для плиток гайда, где схема в строке не помещается) */
export function ZoneMapButton({ island, zones, coords, title }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="btn ghost small zm-btn" onClick={() => setOpen(true)}>На схеме острова ›</button>
    {open && createPortal(<div className="modal-bg" onClick={() => setOpen(false)}>
      <div className="modal card zm-modal" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        <button className="x-btn modal-x" onClick={() => setOpen(false)} aria-label="Закрыть">×</button>
        <h3 className="zm-h">{title}</h3>
        <ZoneMap island={island} zones={zones} coords={coords} big />
      </div>
    </div>, document.body)}
  </>;
}
