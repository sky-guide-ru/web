// Раздел «Greenhouse»: развитие по мутациям, что посадить до семян, сетка с проверкой и подбором, прибыль.
// Все данные и расчёты приходят с сервера (/api/greenhouse*, расчёты — в core/greenhouse), здесь только показ.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Card, Tabs, Badge, Empty } from '../components/ui.jsx';
import { ItemIcon } from '../components/ItemIcon.jsx';
import { useApp } from '../App.jsx';
import { useApi, api, coins, useProfileStore } from '../api.js';
import { DEC } from '../i18n.js';
import './greenhouse.css';

const RAR = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];
const RNAME = { COMMON: 'Common', UNCOMMON: 'Uncommon', RARE: 'Rare', EPIC: 'Epic', LEGENDARY: 'Legendary' };
const RCOL = { COMMON: '#b9b9b9', UNCOMMON: '#55ff55', RARE: '#6a8dff', EPIC: '#c05cff', LEGENDARY: '#ffaa00' };
// блок под растением: факт вики (Mutations, «Growth Surface»); у обычных культур вики требования не даёт
const soilOf = m => [m.surface, ...(m.surfaceAlt || [])].filter(Boolean).join(' / ');
const SOIL_C = { farmland: '#5a3d24', soul_sand: '#4b3a2e', mycelium: '#6a5a70', sand: '#b9ad7c', end_stone: '#b4b47a' };
const SIM_EV = { spawn: 'появилась', harvest: 'собрана', decay: 'увяла', gone: 'исчез' };
const SOIL = { Farmland: 'farmland', 'Soul Sand': 'soul_sand', Mycelium: 'mycelium', Sand: 'sand', 'End Stone': 'end_stone' };
const N = 10;
const ALL = Array.from({ length: N * N }, (_, i) => i);
const one = v => String(Math.round(v * 10) / 10).replace('.', DEC);
const hours = h => (h >= 48 ? `${one(h / 24)} дн.` : h >= 10 ? `${Math.round(h)} ч` : `${Math.floor(h)} ч ${Math.round((h % 1) * 60)} мин`);
const post = (path, body) => api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
// что нужно мутации: соседи, а у Shellfruit — две мутации, из которых её делают
const needOf = m => (m.inputs.length ? m.inputs : (m.madeFrom || []).map(id => ({ id, plants: 1, cells: 1 })));

function Ico({ id, size = 26 }) { const { openItem } = useApp(); return <ItemIcon id={id} size={size} onClick={() => openItem(id)} />; }
const Rar = ({ r }) => <Badge color={RCOL[r]}>{RNAME[r] || r}</Badge>;

// ---------- Развитие ----------
function Path({ D, M, name, have, game, toggle, pick }) {
  const tiers = useMemo(() => { const t = {}; for (const m of D.mutations) (t[m.tier] ||= []).push(m); return Object.entries(t).sort((a, b) => a[0] - b[0]); }, [D]);
  const ready = D.mutations.filter(m => !have.has(m.id) && needOf(m).length && needOf(m).every(i => !M[i.id] || have.has(i.id))).sort((a, b) => a.tier - b.tier || RAR.indexOf(a.rarity) - RAR.indexOf(b.rarity));
  const next = ready[0];
  return (
    <>
      <Card title="Следующая мутация" news="next" right={<span className="tiny muted">изучено {have.size} из {D.mutations.length}</span>}>
        {next ? (
          <div className="gh-next">
            <Ico id={next.id} size={44} />
            <div className="gh-next-body">
              <b>{next.name}</b> <Rar r={next.rarity} />
              <div className="small muted">{next.tier > 1 ? 'Все нужные мутации уже изучены. ' : 'Растёт от обычных культур. '}Рядом: {needOf(next).map(i => `${i.plants}× ${name(i.id)}`).join(', ')}. Блок под ней: {soilOf(next)}{next.stages ? `, рост ${next.stages} стадий (${hours(next.stages * D.personal.cycleHours)})` : ', готова сразу'}.</div>
            </div>
            <button className="btn primary" onClick={() => pick(next.id)}>Путь по этапам</button>
          </div>
        ) : <div className="muted">Все доступные мутации изучены.</div>}
        {ready.length > 1 && <div className="gh-also small muted">Тоже можно прямо сейчас: {ready.slice(1, 7).map(m => <button key={m.id} className="chip" onClick={() => pick(m.id)}><ItemIcon id={m.id} size={16} /> {m.name}</button>)}</div>}
      </Card>
      <Card title="Путь по мутациям" news="path" right={<span className="tiny muted">{D.fromGame?.known ? 'изученные взяты из Crop Analyzer' : 'отмечай изученные, как в Crop Analyzer'}</span>}>
        {tiers.map(([d, list]) => {
          const done = list.filter(m => have.has(m.id)).length;
          return (
            <div key={d} className="gh-tier">
              <div className="gh-tier-head"><b>Ступень {d}</b><span className="muted small">{d === '1' ? 'из обычных культур и особых условий' : `нужны мутации ступени ${d - 1}`}</span><span className={`gh-tier-n${done === list.length ? ' ok' : ''}`}>{done}/{list.length}</span></div>
              <div className="gh-tier-list">
                {list.map(m => (
                  <button key={m.id} className={`gh-mut${have.has(m.id) ? ' done' : ready.includes(m) ? ' next' : ' off'}`} onClick={() => toggle(m.id)} title={game.has(m.id) ? 'Изучена в игре' : have.has(m.id) ? 'Изучена. Нажми, чтобы снять отметку' : 'Отметить изученной'}>
                    <ItemIcon id={m.id} size={28} />
                    <span className="gh-mut-n" style={{ color: RCOL[m.rarity] }}>{m.name}{m.surface ? <i className="gh-soil-t"><i className="gh-soil-d" style={{ background: SOIL_C[SOIL[m.surface]] }} />{soilOf(m)}</i> : null}</span>
                    {have.has(m.id) ? <span className="gb-ok">✓</span> : ready.includes(m) ? <span className="gh-dot" /> : null}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        <div className="tiny muted">{D.fromGame?.known ? 'Изученные мутации берутся из игры сами. Остальные можно отметить руками, если уже растишь их.' : 'Отметь мутации, которые уже изучены в Crop Analyzer. Те, что лежат в Sacks, отмечены сами.'}</div>
      </Card>
    </>
  );
}

// ---------- Что посадить ----------
function Grid({ D, M, name, target, setTarget, st, patch, auto }) {
  const [brush, setBrush] = useState(() => needOf(M[target])[0]?.id || D.plants[0]?.id);
  const [mode, setMode] = useState('plant');
  const [more, setMore] = useState([]); // ещё цели для подбора
  const [demo, setDemo] = useState(null); // посадка только посмотреть: лучшая на 100 клетках или этап пути ({ id, cells, open? })
  const [path, setPath] = useState(null); // путь до цели по этапам
  const [si, setSi] = useState(0);
  const [undo, setUndo] = useState(null); // расстановка до «Очистить всё»
  const [sim, setSim] = useState(null); // песочница: кадры прогона по циклам
  const [fi, setFi] = useState(0); // показанный цикл
  const [simN, setSimN] = useState(60);
  const [simH, setSimH] = useState(true);
  const [check, setCheck] = useState(null);
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const frame = sim?.frames[fi] || null; // кадр песочницы показывается на сетке вместо расстановки
  const cells = frame ? frame.cells : demo ? demo.cells : st.cells;
  const openList = frame ? st.open : demo ? demo.open || ALL : st.open;
  const open = useMemo(() => new Set(openList), [openList]);
  const t = M[target];
  const vt = demo?.id || target, tv = M[vt]; // что проверяем на показанной сетке
  const size = id => M[id]?.size || 1;

  // проверка расстановки на сервере: с небольшой задержкой, чтобы не слать запрос на каждую клетку подряд
  const seq = useRef(0);
  useEffect(() => {
    const my = ++seq.current;
    if (frame) { setCheck(null); return undefined; } // в песочнице появление считает сам прогон
    const timer = setTimeout(() => post('/greenhouse/check', { cells, open: openList, target: vt }).then(r => { if (seq.current === my) setCheck(r); }).catch(() => {}), 150);
    return () => clearTimeout(timer);
  }, [cells, openList, vt, !!frame]); // eslint-disable-line react-hooks/exhaustive-deps

  const click = i => {
    if (demo || frame) return;
    setPlan(null); setUndo(null); setSim(null);
    if (mode === 'open') { const n = new Set(st.open); if (n.has(i)) n.delete(i); else n.add(i); return patch({ open: [...n].sort((a, b) => a - b) }); }
    if (!open.has(i)) return;
    const n = { ...st.cells }, x = i % N, y = (i - x) / N;
    if (n[i] && (mode === 'erase' || n[i] === brush)) {
      // большое растение убираем целиком: все его клетки в квадрате вокруг нажатой
      const id = n[i], s = size(id);
      for (let dy = -(s - 1); dy < s; dy++) for (let dx = -(s - 1); dx < s; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < N && Y < N && n[Y * N + X] === id && (s === 1 ? !dx && !dy : true)) delete n[Y * N + X]; }
      return patch({ cells: n });
    }
    if (mode === 'erase') return;
    const s = size(brush);
    if (x + s > N || y + s > N) return;
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) if (!open.has((y + dy) * N + x + dx)) return;
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) n[(y + dy) * N + x + dx] = brush;
    patch({ cells: n });
  };
  const putWiki = () => {
    const L = t.layout; if (!L?.length || demo) return;
    const n = { ...st.cells }; let oy = 3, ox = 3;
    // первое место, где схема целиком ложится на открытые клетки
    find: for (let y = 0; y + L.length <= N; y++) for (let x = 0; x + L[0].length <= N; x++) { if (L.every((r, dy) => r.every((_, dx) => open.has((y + dy) * N + x + dx)))) { oy = y; ox = x; break find; } }
    L.forEach((r, y) => r.forEach((id, x) => { const i = (oy + y) * N + ox + x; if (!open.has(i)) return; delete n[i]; if (id && id !== t.id) n[i] = id; }));
    setPlan(null); patch({ cells: n });
  };
  const runPlan = async () => {
    setBusy(true); setErr(null); setDemo(null); setPath(null); setUndo(null); setSim(null);
    try { const r = await post('/greenhouse/plan', { targets: [target, ...more], open: st.open }); setPlan(r); if (Object.keys(r.cells).length) patch({ cells: r.cells }); }
    catch (e) { setErr(e.serverMessage || e.message); }
    setBusy(false);
  };
  const showBest = id => { const b = M[id]?.best; if (!b) return; setTarget(id); setPlan(null); setPath(null); setSim(null); const c = {}; b.cells.forEach((v, i) => { if (v) c[i] = v; }); setDemo({ id, cells: c }); };

  // этап пути показывается на сетке как пример: своя расстановка не меняется, пока не нажато «Поставить»
  const showStage = (r, k) => { const s = r.stages[k]; setSi(k); setSim(null); setDemo(s.cells ? { id: s.id, cells: s.cells, open: st.open, stage: true } : null); };
  const runPath = async () => {
    setBusy(true); setErr(null); setPlan(null); setUndo(null);
    try { const r = await post('/greenhouse/stages', { target, open: st.open, stock: D.personal.inSacks }); setPath(r); showStage(r, Math.max(0, r.stages.findIndex(s => !s.skip))); }
    catch (e) { setErr(e.serverMessage || e.message); }
    setBusy(false);
  };
  const putStage = () => { const s = path.stages[si]; if (!s?.cells) return; patch({ cells: s.cells }); setDemo(null); setUndo(null); setSim(null); };
  const runSim = async () => {
    setBusy(true); setErr(null);
    try { const r = await post('/greenhouse/sim', { cells: demo ? demo.cells : st.cells, open: demo ? demo.open || ALL : st.open, cycles: simN, harvest: simH, speed: D.personal.speed }); setSim(r); setFi(0); }
    catch (e) { setErr(e.serverMessage || e.message); }
    setBusy(false);
  };
  const clearAll = () => { if (!Object.keys(st.cells).length) return; setUndo(st.cells); setPlan(null); setSim(null); patch({ cells: {} }); };
  const stg = path?.stages[si];
  // пришли с «Развития» по кнопке «Путь по этапам»: сразу считаем путь
  useEffect(() => { if (auto) runPath(); }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps

  // блоки больших растений: клетка → левый верхний угол её блока
  const blocks = useMemo(() => {
    const b = {};
    for (const i of ALL) { const id = cells[i]; const sz = id ? (M[id]?.size || 1) : 1; if (sz < 2 || b[i] != null) continue; const x = i % N, y = (i - x) / N; for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) { const k = (y + dy) * N + x + dx; if (x + dx < N && y + dy < N && cells[k] === id && b[k] == null) b[k] = i; } }
    return b;
  }, [cells, M]);
  const wildSet = useMemo(() => new Set(frame?.wild || []), [frame]);
  const spawn = check?.spawn || {};
  const soils = [...new Set([...Object.values(cells).map(id => M[id]?.surface), ...Object.values(spawn).flat().map(id => M[id]?.surface)].filter(Boolean))];
  const tg = check?.target?.id === vt ? check.target : null;
  const hint = tg?.missing?.cell;
  const grows = [...new Set(Object.values(spawn).flat())];
  const used = Object.keys(cells).length;
  const uniq = check?.unique ?? 0;
  const cyc = 4 / (4 / D.personal.cycleHours + 0.025 * uniq); // тот же цикл, ускоренный Unique Crops
  const spotsOf = tg ? tg.spots.length : 0;
  const pal = [...D.plants, ...D.mutations];
  const extra = D.mutations.filter(x => x.inputs.length && x.id !== target && !more.includes(x.id));
  return (
    <div className="gh-two gh-two-grid">
      <Card title="Сетка Greenhouse" news="grid" right={<div className="tabs gh-modes">{[['plant', 'Сажать'], ['erase', 'Убирать'], ...(D.fromGame?.open ? [] : [['open', 'Открытые клетки']])].map(([k, l]) => <button key={k} className={mode === k ? 'active' : ''} disabled={!!demo} onClick={() => setMode(k)}>{l}</button>)}<button className="gh-clear" disabled={!!demo || !used} onClick={clearAll}>Очистить всё</button></div>}>
        {demo && !frame && !demo.stage && <div className="gh-demo small"><span>Пример на всех 100 клетках: {M[demo.id].name}, мест: {M[demo.id].best.spots}. Твоя расстановка не тронута.</span><button className="btn" onClick={() => setDemo(null)}>Вернуться к своей</button></div>}
        {demo?.stage && !frame && <div className="gh-demo small"><span>Этап {si + 1} из {path.stages.length}: {M[demo.id].name}. Твоя расстановка не тронута.</span><button className="btn" onClick={() => setDemo(null)}>Вернуться к своей</button></div>}
        {frame && <div className="gh-demo small"><span>Песочница: цикл {frame.cycle} из {sim.cycles}, прошло {hours(frame.hours)}. Расстановка не меняется.</span><button className="btn" onClick={() => setSim(null)}>Выйти из песочницы</button></div>}
        {undo && !demo && <div className="gh-demo small"><span>Сетка очищена.</span><button className="btn" onClick={() => { patch({ cells: undo }); setUndo(null); }}>Вернуть посадки</button></div>}
        <div className="gh-board-wrap"><div className="gh-board">
          {ALL.map(i => {
            const id = cells[i], sp = spawn[i], isT = sp?.includes(vt), first = sp && (isT ? tv : M[sp[0]]);
            const big = id && size(id) > 1 ? blocks[i] : null; // большое растение рисуем одним значком на весь блок
            const soil = id && M[id]?.surface ? SOIL[M[id].surface] : null;
            const yg = frame?.young[i], wild = frame && wildSet.has(big ?? i);
            return (
              <button key={i} className={`gb-cell gh-c${open.has(i) ? '' : ' locked'}${id ? ' in' : ''}${big != null && big !== i ? ' bigpart' : ''}${yg ? ' young' : ''}${wild ? ' wild' : ''}${sp ? ` out soil-${SOIL[first.surface] || 'farmland'}` : ''}${isT ? ' target' : ''}${hint === i && !isT ? ' hint' : ''}`} onClick={() => click(i)}
                style={soil && big == null ? { boxShadow: `inset 0 -4px 0 ${SOIL_C[soil]}` } : undefined}
                title={id ? `${name(id)}${M[id]?.surface ? `, блок под ним: ${soilOf(M[id])}` : ''}` : sp ? `Может вырасти: ${sp.map(x => `${name(x)} (блок: ${soilOf(M[x])})`).join(', ')}` : open.has(i) ? '' : 'Клетка закрыта'}>
                {big === i ? <span className="gh-bigbox" style={{ '--s': size(id), boxShadow: soil ? `inset 0 -5px 0 ${SOIL_C[soil]}` : undefined }}><ItemIcon id={id} size={size(id) * 24} /><i className="tiny">{yg ? `${yg[0]}/${yg[1]}` : `${size(id)}×${size(id)}`}</i></span>
                  : id && big == null ? <><ItemIcon id={id} size={26} />{yg ? <i className="gh-age">{yg[0]}/{yg[1]}</i> : null}</> : !id && sp ? <span className="gh-ghost"><ItemIcon id={first.id} size={22} /></span> : null}
              </button>
            );
          })}
        </div></div>
        <div className="gh-legend tiny muted"><span><i className="gb-cell in" /> посажено</span><span><i className="gb-cell out" /> здесь вырастет мутация</span><span><i className="gb-cell gh-c locked" /> клетка закрыта</span></div>
        {soils.length > 0 && <div className="gh-legend tiny muted"><span>Блок под мутацией:</span>{soils.map(x => <span key={x}><i className="gh-soil-d" style={{ background: SOIL_C[SOIL[x]] }} /> {x}</span>)}<span>у обычных культур вики требования не даёт</span></div>}
        {mode === 'open' && !demo && <div className="gh-row small"><span className="muted">Отметь клетки, которые открыты в игре.</span><button className="btn" onClick={() => patch({ open: ALL })}>Открыть все 100</button></div>}
        <div className="gh-palette">
          <div className="gh-list-h">Что сажать</div>
          <div className="gh-pal">{pal.map(c => <button key={c.id} className={`gh-pal-b${brush === c.id ? ' active' : ''}`} title={c.name} onClick={() => { setBrush(c.id); setMode('plant'); }}><ItemIcon id={c.id} size={24} /></button>)}</div>
          <div className="small">Выбрано: <b>{name(brush)}</b>{size(brush) > 1 ? <span className="muted"> · занимает {size(brush)}×{size(brush)} клетки</span> : null}</div>
        </div>
      </Card>
      <div>
        <Card title="Проверка и подбор" news="check">
          <div className="gh-gap small muted">Цель</div>
          <div className="gh-row">
            <select className="gh-sel" value={target} onChange={e => { setTarget(e.target.value); setMore(l => l.filter(x => x !== e.target.value)); setPlan(null); setDemo(null); setPath(null); }}>{RAR.map(r => <optgroup key={r} label={RNAME[r]}>{D.mutations.filter(x => x.rarity === r && x.inputs.length).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}</select>
            {t.layout?.length > 0 && t.inputs.every(i => size(i.id) === 1) && <button className="btn" onClick={putWiki} disabled={!!demo}>Поставить схему вики</button>}
          </div>
          <div className="gh-row">
            <button className="btn primary" onClick={runPath} disabled={busy}>{busy ? 'Считаю…' : 'Путь до цели по этапам'}</button>
          </div>
          {path && stg && <div className="gh-path" data-news="stages">
            <div className="gh-path-h">
              <button className="btn gh-path-b" disabled={!si} onClick={() => showStage(path, si - 1)} aria-label="Прошлый этап">‹</button>
              <b>Этап {si + 1} из {path.stages.length}</b>
              <button className="btn gh-path-b" disabled={si >= path.stages.length - 1} onClick={() => showStage(path, si + 1)} aria-label="Следующий этап">›</button>
            </div>
            <div className="gh-path-dots">{path.stages.map((s, k) => <button key={s.id} className={`gh-pal-b${k === si ? ' active' : ''}${s.skip ? ' done' : ''}`} title={`Этап ${k + 1}: ${s.name}`} onClick={() => showStage(path, k)}><ItemIcon id={s.id} size={22} /></button>)}</div>
            {si === 0 && path.seeds.length > 0 && <div className="small muted gh-gap">Семена на весь путь: {path.seeds.map(x => `${x.count}× ${x.name}`).join(', ')}.</div>}
            <div className="gh-step"><ItemIcon id={stg.id} size={24} /><b>Вырастить {stg.need}× {stg.name}</b></div>
            {stg.skip ? <div className="small muted">В Sacks уже лежит {stg.have} шт. Этап можно пропустить.</div>
              : stg.condition ? <div className="small muted">Растёт без соседей: {stg.condition}.{stg.plants.length ? ` Нужны: ${stg.plants.map(p => p.name).join(', ')}.` : ''}</div>
              : !stg.spots ? <div className="small gh-neg">Не помещается на открытых клетках{stg.vinesShort ? `: открой ещё ${stg.vinesShort} кл. (${stg.vinesShort} Ethereal Vine)` : ''}.</div>
              : <>
                {stg.surface && <div className="small gh-gap"><i className="gh-soil-d" style={{ background: SOIL_C[SOIL[stg.surface]] }} /> Блок под {stg.name}: <b>{soilOf(M[stg.id])}</b></div>}
                <div className="gh-list-h">Посадить на этом этапе</div>
                <div className="gh-chips">{stg.plants.map(p => <span key={p.id} className="gh-chip"><ItemIcon id={p.id} size={20} /> {p.count}× {p.name}{p.mutation ? <i className="tiny muted"> · этап {path.stages.findIndex(s => s.id === p.id) + 1}{M[p.id]?.surface ? `, на ${soilOf(M[p.id])}` : ''}</i> : null}</span>)}</div>
                <div className="small muted gh-top">Мест под {stg.name}: {stg.spots}{stg.spots < stg.need ? `, нужное число наберётся за несколько сборов` : ''}. В среднем около {stg.cycles} циклов ({hours(stg.cycles * D.personal.cycleHours)}): ожидание появления и рост.</div>
                <div className="gh-row gh-top"><button className="btn" onClick={putStage}>Поставить этап в мою сетку</button></div>
              </>}
            <div className="tiny muted">Урожай этапа идёт соседями в следующие. Расчёт по вики, в игре не проверено: 1 предмет за сбор, соседи доживают до конца этапа.</div>
          </div>}
          <div className="gh-gap small muted">Ферма цели</div>
          {more.length > 0 && <div className="gh-chips gh-gap">{more.map(id => <button key={id} className="gh-chip gh-chip-x" onClick={() => setMore(l => l.filter(x => x !== id))} title="Убрать цель"><ItemIcon id={id} size={18} /> {name(id)} ×</button>)}</div>}
          {more.length < 3 && <div className="gh-row"><select className="gh-sel" value="" onChange={e => e.target.value && setMore(l => [...l, e.target.value])}><option value="">+ ещё цель в ту же сетку</option>{extra.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>}
          <div className="gh-row">
            <button className="btn" onClick={runPlan} disabled={busy}>{busy ? 'Подбираю…' : `Засадить целью мои клетки (${st.open.length})`}</button>
            {t.best && <button className="btn" onClick={() => showBest(target)}>Лучшая на 100 клетках</button>}
          </div>
          {err && <div className="small gh-neg gh-gap">{err}</div>}
          {plan && !demo && <div className="gh-plan small">
            {plan.targets.map(p => <div key={p.id} className="gh-step"><ItemIcon id={p.id} size={20} /><b>{name(p.id)}</b>
              <span className="muted">{p.spots.length ? `мест: ${p.spots.length}` : p.vinesShort ? `не помещается: открой ещё ${p.vinesShort} кл. (${p.vinesShort} Ethereal Vine${D.vine.price ? `, около ${coins(p.vinesShort * D.vine.price)}` : ''})` : 'не помещается на открытых клетках'}</span></div>)}
            <div className="tiny muted">{plan.ready ? 'Готовая посадка из расчёта по всем 100 клеткам.' : 'Посадка подобрана перебором: рабочая, но не обязательно лучшая из возможных.'}</div>
          </div>}
          {tg && (spotsOf
            ? <div className="gh-verdict ok"><Ico id={vt} size={28} /><div><b>{tv.name} вырастет</b><div className="small muted">Мест, где она появится: {spotsOf}. Шанс {tv.chance}% за цикл на место, блок под ней: {soilOf(tv)}{tv.size > 1 ? `, место ${tv.size}×${tv.size}` : ''}.</div></div></div>
            : <div className="gh-verdict bad"><Ico id={vt} size={28} /><div><b>{tv.name} пока не вырастет</b><div className="small muted">{tg.missing ? <>В клетке с пунктирной рамкой не хватает рядом: {tg.missing.need.map(q => `${q.cells} кл. ${name(q.id)}`).join(', ')}.</> : 'Нет свободного открытого места.'}</div></div></div>)}
          {grows.length > 0 && <>
            <div className="gh-list-h">Что вырастет на этой расстановке</div>
            <div className="gh-chips">{grows.map(id => <span key={id} className="gh-chip"><ItemIcon id={id} size={20} /> {name(id)}</span>)}</div>
            {grows.length > 1 && <div className="tiny muted gh-top">Если в одной клетке подходят несколько мутаций, какая из них появится — решает игра.</div>}
          </>}
        </Card>
        <Card title="Песочница" news="sandbox" right={<span className="tiny muted">модель по вики</span>}>
          <div className="small muted gh-gap">Прогоняет {demo ? 'показанную посадку' : 'твою расстановку'} по циклам роста: что вырастет, когда появятся мутации и когда соседи увянут.</div>
          <div className="gh-row">
            <select className="gh-sel" value={simN} onChange={e => setSimN(+e.target.value)}>{[30, 60, 120].map(x => <option key={x} value={x}>{x} циклов ({hours(x * D.personal.cycleHours)})</option>)}</select>
            <label className="small gh-check"><input type="checkbox" checked={simH} onChange={e => setSimH(e.target.checked)} /> собирать созревшие мутации</label>
          </div>
          <div className="gh-row"><button className="btn primary" onClick={runSim} disabled={busy || !Object.keys(demo ? demo.cells : st.cells).length}>{busy ? 'Считаю…' : 'Запустить прогон'}</button></div>
          {sim && frame && <>
            <div className="gh-path-h">
              <button className="btn gh-path-b" disabled={!fi} onClick={() => setFi(fi - 1)} aria-label="Прошлый цикл">‹</button>
              <input className="gh-range" type="range" min={0} max={sim.frames.length - 1} value={fi} onChange={e => setFi(+e.target.value)} aria-label="Цикл" />
              <button className="btn gh-path-b" disabled={fi >= sim.frames.length - 1} onClick={() => setFi(fi + 1)} aria-label="Следующий цикл">›</button>
            </div>
            <div className="small"><b>Цикл {frame.cycle}</b> <span className="muted">· прошло {hours(frame.hours)}</span></div>
            {frame.events.length > 0
              ? <div className="gh-chips gh-top">{Object.entries(frame.events.reduce((a, e) => { const k = `${e.t}:${e.id}`; a[k] = (a[k] || 0) + 1; return a; }, {})).map(([k, c]) => { const [t, id] = k.split(':'); return <span key={k} className={`gh-chip ev-${t}`}><ItemIcon id={id} size={18} /> {SIM_EV[t]} {c > 1 ? `${c}× ` : ''}{name(id)}</span>; })}</div>
              : <div className="small muted gh-top">На этом цикле ничего не произошло.</div>}
            {Object.keys(frame.harvested).length > 0 && <div className="small gh-top">Собрано к этому циклу: {Object.entries(frame.harvested).map(([id, c]) => `${c}× ${name(id)}`).join(', ')}.</div>}
            <div className="gh-list-h">В среднем за {sim.cycles} циклов, {sim.runs} прогонов</div>
            {sim.average.length ? sim.average.map(a => <div key={a.id} className="gh-step"><ItemIcon id={a.id} size={20} /><b>{a.name}</b><span className="muted small">{sim.harvest ? `собрано ${a.perRun} шт., ` : ''}появляется в {a.share}% прогонов, впервые около цикла {a.firstCycle}</span></div>)
              : <div className="small muted">Ни одна мутация не появилась: соседей не хватает или они не успели вырасти.</div>}
          </>}
          <div className="tiny muted gh-top">Взято с вики: стадии роста, шанс за цикл, правило соседей, запас и таймеры увядания. Допущения, в игре не проверены: сосед считается только взрослым; из нескольких подходящих мутаций выбор по весу; полив сделан; за сбор 1 предмет. Эффекты растений и особые свойства (Devourer, Godseed, Shellfruit) не считаются.</div>
        </Card>
        <Card title="Твой Greenhouse">
          <div className="gh-stats">
            <div><b>{open.size}/100</b><span className="muted tiny">клеток открыто</span></div>
            <div><b>{used}</b><span className="muted tiny">занято</span></div>
            <div><b>{uniq}/10</b><span className="muted tiny">Unique Crops</span></div>
            <div><b>{hours(cyc)}</b><span className="muted tiny">цикл роста</span></div>
          </div>
          <div className="tiny muted">Клетку открывает 1 Ethereal Vine. {D.fromGame?.open ? 'Открытые клетки взяты из игры. ' : ''}{D.canSave ? 'Расстановка сохраняется в профиле и видна на всех устройствах.' : 'Расстановка хранится в этом браузере.'} Что посажено в клетках, игра не отдаёт: расстановку ставь сам.</div>
        </Card>
      </div>
    </div>
  );
}

// ---------- Прибыль ----------
function Profit({ D, have }) {
  const p = D.personal;
  const [ff, setFf] = useState(p.ff ?? 0);
  const [speed, setSpeed] = useState(p.speed);
  const [yld, setYld] = useState(p.yieldLvl);
  const [uniq, setUniq] = useState(0);
  const [mine, setMine] = useState(false);
  const [q, setQ] = useState(`ff=${ff}&speed=${speed}&yield=${yld}&unique=${uniq}`);
  useEffect(() => { const timer = setTimeout(() => setQ(`ff=${ff}&speed=${speed}&yield=${yld}&unique=${uniq}`), 250); return () => clearTimeout(timer); }, [ff, speed, yld, uniq]);
  const { data, error } = useApi(`/greenhouse/profit?${q}`, [], { keep: true });
  const rows = (data?.rows || []).filter(r => !mine || have.has(r.id));
  const max = Math.max(1, ...rows.map(r => r.perHour));
  const noPrice = data && !data.rows.some(r => r.self > 0);
  return (
    <Card title="Прибыль мутаций" news="profit" right={<label className="small gh-check"><input type="checkbox" checked={mine} onChange={e => setMine(e.target.checked)} /> только изученные</label>}>
      <div className="gh-ctl gh-ctl4">
        <label>Farming Fortune <b>{ff}</b><input type="range" min="0" max="2500" step="10" value={ff} onChange={e => setFf(+e.target.value)} /><span className="tiny muted">{p.ff != null ? `в профиле ${p.ff}` : 'поставь своё число'}</span></label>
        <label>Growth Speed <b>{speed}/9</b><input type="range" min="0" max="9" value={speed} onChange={e => setSpeed(+e.target.value)} /><span className="tiny muted">улучшение Greenhouse</span></label>
        <label>Plant Yield <b>{yld}</b><input type="range" min="0" max="10" value={yld} onChange={e => setYld(+e.target.value)} /><span className="tiny muted">+2% урожая культур за уровень</span></label>
        <label>Unique Crops <b>{uniq}/10</b><input type="range" min="0" max="10" value={uniq} onChange={e => setUniq(+e.target.value)} /><span className="tiny muted">цикл роста {data ? hours(data.cycleHours) : '…'}</span></label>
      </div>
      {error && !data ? <Empty>Не удалось посчитать прибыль. Попробуй обновить страницу.</Empty> : (
        <div className="gh-table">
          <div className="gh-tr gh-th"><span>Мутация</span><span>От пустой клетки до сбора</span><span>Урожай культур</span><span>Мутация и Ethereal Vine</span><span>Износ соседей</span><span>Монет в час с клетки</span></div>
          {rows.map(r => (
            <div key={r.id} className="gh-tr">
              <span className="gh-td-n"><Ico id={r.id} size={26} /><span><b style={{ color: RCOL[r.rarity] }}>{r.name}</b><span className="tiny muted">{r.stages ? `${r.stages} стадий` : 'готова сразу'}{r.size > 1 ? ` · ${r.size}×${r.size}` : ''}{r.spots ? ` · до ${r.spots} мест` : ''}</span></span></span>
              <span>{hours(r.hours)}</span>
              <span>{coins(r.crops)}</span>
              <span>{coins(r.self + r.vine)}</span>
              <span className="gh-neg">{r.wear >= 1 ? `−${coins(r.wear)}` : '—'}</span>
              <span className={`gh-td-v${r.perHour < 0 ? ' gh-neg' : ''}`}><b>{coins(r.perHour)}</b><i className="gb-bar"><i style={{ width: `${Math.max(2, r.perHour / max * 100)}%` }} /></i></span>
            </div>
          ))}
          {data && !rows.length && <Empty>Среди изученных нет мутаций с расчётом. Сними галочку «только изученные».</Empty>}
        </div>
      )}
      <div className="tiny muted">Цены живые. Ожидание появления считается по шансу за цикл. Соседи не уходят с урожаем, но увядают после нескольких мутаций рядом, поэтому их цена разложена на этот запас. За сбор считается одна штука самой мутации и средний шанс Ethereal Vine.{noPrice ? ' Цен на сами мутации сейчас нет: в расчёте только культуры.' : ''}</div>
    </Card>
  );
}

export default function Greenhouse() {
  const { data: D, error, loading, reload } = useApi('/greenhouse', [], { keep: true });
  const [tab, setTab] = useState(() => (new URLSearchParams(location.search).get('gh') || 'path').replace('tree', 'grid'));
  const [target, setTarget] = useState(() => new URLSearchParams(location.search).get('m') || '');
  const [local, setLocal] = useProfileStore('greenhouse', null);
  const [mine, setMine] = useState(null); // отметки, сохранённые на сервере, с правками этой вкладки
  const timer = useRef(null), pending = useRef({});
  const [auto, setAuto] = useState(0); // счётчик «посчитать путь сразу» для вкладки с сеткой
  useEffect(() => { setMine(null); }, [D]);
  const M = useMemo(() => Object.fromEntries((D?.mutations || []).map(m => [m.id, m])), [D]);
  const names = useMemo(() => Object.fromEntries([...(D?.plants || []), ...(D?.mutations || [])].map(x => [x.id, x.name])), [D]);
  if (!D) return <div className="gh"><Card>{error ? <Empty>Раздел не загрузился. <button className="btn" onClick={reload}>Попробовать ещё раз</button></Empty> : <Empty>{loading ? 'Загрузка…' : 'Нет данных'}</Empty>}</Card></div>;
  const name = id => names[id] || id;
  // свои отметки: у владельца профиля — на сервере, у остальных — в браузере
  const own = D.canSave ? (mine || D.state) : { ...D.state, ...(local || {}) };
  // открытые клетки и изученные мутации из игры важнее своих отметок
  const game = new Set(D.personal.analyzed || []);
  const st = { ...own, open: D.fromGame?.open ? D.state.open : own.open, known: [...new Set([...own.known, ...game])] };
  const patch = p => {
    const next = { ...st, ...p };
    if (!D.canSave) return setLocal({ known: next.known, open: next.open, cells: next.cells });
    setMine(next);
    Object.assign(pending.current, p);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { const body = pending.current; pending.current = {}; post('/greenhouse/state', body).catch(() => {}); }, 700);
  };
  const have = new Set(st.known);
  const toggle = id => { if (game.has(id)) return; const n = new Set(have); if (n.has(id)) n.delete(id); else n.add(id); patch({ known: [...n] }); };
  const firstTarget = D.mutations.find(m => !have.has(m.id) && m.inputs.length && m.inputs.every(i => !M[i.id] || have.has(i.id)))?.id || D.mutations.find(m => m.inputs.length)?.id;
  const tgt = M[target] ? target : firstTarget;
  const gridTarget = M[tgt]?.inputs.length ? tgt : D.mutations.find(m => m.inputs.length)?.id;
  const pick = id => { setTarget(id); setTab('grid'); setAuto(n => n + 1); };
  const p = D.personal;
  return (
    <div className="gh">
      <Card className="gh-head">
        <div className="gh-hero"><ItemIcon id="GREENHOUSE_BLUEPRINT" size={48} /><div><h2>Greenhouse</h2><div className="muted small">Мутации: что растить дальше, путь до цели по этапам и сколько это приносит.</div></div>
          <div className="gh-hero-st">
            <div><b>{have.size}/{D.mutations.length}</b><span className="tiny muted">мутаций изучено</span></div>
            <div><b>{st.open.length}/100</b><span className="tiny muted">клеток открыто</span></div>
            {!p.guest && <div><b>Growth Speed {p.speed}</b><span className="tiny muted">цикл роста {hours(p.cycleHours)}</span></div>}
            {!p.guest && <div><b>Plant Yield {p.yieldLvl}</b><span className="tiny muted">+{p.yieldLvl * 2}% урожая культур</span></div>}
          </div>
        </div>
      </Card>
      <Tabs tabs={[{ id: 'path', label: 'Развитие' }, { id: 'grid', label: 'Цель и сетка' }, { id: 'profit', label: 'Прибыль' }]} value={tab} onChange={setTab} />
      {tab === 'path' && <Path D={D} M={M} name={name} have={have} game={game} toggle={toggle} pick={pick} />}
      {tab === 'grid' && <Grid D={D} M={M} name={name} target={gridTarget} setTarget={setTarget} st={st} patch={patch} auto={auto} />}
      {tab === 'profit' && <Profit D={D} have={have} />}
    </div>
  );
}
