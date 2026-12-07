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
const SOIL = { Farmland: 'farmland', 'Soul Sand': 'soul_sand', Mycelium: 'mycelium', Sand: 'sand', 'End Stone': 'end_stone' };
const N = 10;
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
              <div className="small muted">{next.tier > 1 ? 'Все нужные мутации уже изучены. ' : 'Растёт от обычных культур. '}Рядом: {needOf(next).map(i => `${i.plants}× ${name(i.id)}`).join(', ')}. Почва {next.surface}{next.stages ? `, рост ${next.stages} стадий (${hours(next.stages * D.personal.cycleHours)})` : ', готова сразу'}.</div>
            </div>
            <button className="btn primary" onClick={() => pick(next.id)}>Что посадить</button>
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
                    <span className="gh-mut-n" style={{ color: RCOL[m.rarity] }}>{m.name}</span>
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
function Tree({ D, M, name, target, setTarget, have, toGrid }) {
  const m = M[target];
  const known = [...have].filter(id => id !== target).sort().join(',');
  const { data: list } = useApi(`/greenhouse/list?target=${encodeURIComponent(target)}&have=${encodeURIComponent(known)}`, [], { keep: true });
  const cyc = D.personal.cycleHours;
  const row = (id, qty, d, key) => {
    const x = M[id], got = x && have.has(id) && d > 0;
    return (
      <div key={key}>
        <div className={`gh-node${got ? ' have' : ''}`} style={{ marginLeft: d * 22 }}>
          <span className="gh-node-q">{qty}×</span><Ico id={id} size={22} />
          <b style={x ? { color: RCOL[x.rarity] } : undefined}>{name(id)}</b>
          {x ? <span className="muted tiny">{x.surface}{x.size > 1 ? `, место ${x.size}×${x.size}` : ''}{x.stages ? ` · ${hours(x.stages * cyc)}` : ''}</span> : <span className="muted tiny">семена</span>}
          {got && <span className="gb-ok">✓ есть</span>}
        </div>
        {x && !got && d < 8 && needOf(x).map((i, k) => row(i.id, i.plants, d + 1, `${key}.${k}`))}
      </div>
    );
  };
  const todo = (list?.steps || []).filter(s => !s.have || s.id === target);
  return (
    <div className="gh-two">
      <Card title="Что нужно до семян" news="tree" right={
        <select className="gh-sel" value={target} onChange={e => setTarget(e.target.value)}>
          {RAR.map(r => <optgroup key={r} label={RNAME[r]}>{D.mutations.filter(x => x.rarity === r).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}
        </select>}>
        <div className="gh-target"><Ico id={m.id} size={40} /><div><b>{m.name}</b> <Rar r={m.rarity} />
          <div className="small muted">{m.condition ? m.condition : `Шанс появиться ${m.chance}% за цикл роста`}{m.effects?.length ? ` · эффекты: ${m.effects.map(e => e.name).join(', ')}` : ''}</div></div></div>
        <div className="gh-tree">{row(m.id, 1, 0, 'r')}</div>
        <div className="tiny muted">Число — сколько растений поставить рядом. Изученные ветки свёрнуты: их сажают готовыми.</div>
        {m.inputs.length > 0 && <div className="gh-row gh-top"><button className="btn primary" onClick={() => toGrid(m.id)}>Подобрать расстановку на сетке</button></div>}
      </Card>
      <div>
        <Card title="Общий список посадки" news="list">
          <div className="small muted gh-gap">Соседи не уходят с урожаем: одну грядку собирают один раз, и она даёт мутацию снова и снова, пока соседи не увянут.</div>
          {list?.seeds?.length > 0 && <>
            <div className="gh-list-h">Семена на одну грядку каждой</div>
            <div className="gh-chips">{list.seeds.map(s => <span key={s.id} className="gh-chip"><ItemIcon id={s.id} size={20} /> {s.count}× {s.name}</span>)}</div>
          </>}
          <div className="gh-list-h">Вырастить по порядку</div>
          {todo.map((s, i) => (
            <div key={s.id} className="gh-step"><span className="gh-step-n">{i + 1}</span><ItemIcon id={s.id} size={22} /><b>{s.name}</b><span className="muted small">нужно {s.qty} шт. · {M[s.id]?.surface}</span></div>
          ))}
        </Card>
        <Card title="Сколько ждать">
          <div className="gh-stats">
            <div><b>{list ? hours(list.stages * cyc) : '…'}</b><span className="muted tiny">только рост по самой длинной ветке</span></div>
            <div><b>{hours(cyc)}</b><span className="muted tiny">цикл роста</span></div>
            <div><b>{todo.length}</b><span className="muted tiny">мутаций вырастить</span></div>
          </div>
          <div className="tiny muted">Появление мутации — шанс за цикл (обычно 25%), поэтому настоящий срок больше.</div>
        </Card>
      </div>
    </div>
  );
}

// ---------- Сетка ----------
const ALL = Array.from({ length: N * N }, (_, i) => i);
function Grid({ D, M, name, target, setTarget, st, patch }) {
  const [brush, setBrush] = useState(() => needOf(M[target])[0]?.id || D.plants[0]?.id);
  const [mode, setMode] = useState('plant');
  const [more, setMore] = useState([]); // ещё цели для подбора
  const [demo, setDemo] = useState(null); // лучшая посадка на 100 клетках: только посмотреть
  const [check, setCheck] = useState(null);
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const cells = demo ? demo.cells : st.cells;
  const openList = demo ? ALL : st.open;
  const open = useMemo(() => new Set(openList), [openList]);
  const t = M[target];
  const size = id => M[id]?.size || 1;

  // проверка расстановки на сервере: с небольшой задержкой, чтобы не слать запрос на каждую клетку подряд
  const seq = useRef(0);
  useEffect(() => {
    const my = ++seq.current;
    const timer = setTimeout(() => post('/greenhouse/check', { cells, open: openList, target }).then(r => { if (seq.current === my) setCheck(r); }).catch(() => {}), 150);
    return () => clearTimeout(timer);
  }, [cells, openList, target]);

  const click = i => {
    if (demo) return;
    setPlan(null);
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
    setBusy(true); setErr(null); setDemo(null);
    try { const r = await post('/greenhouse/plan', { targets: [target, ...more], open: st.open }); setPlan(r); if (Object.keys(r.cells).length) patch({ cells: r.cells }); }
    catch (e) { setErr(e.serverMessage || e.message); }
    setBusy(false);
  };
  const showBest = id => { const b = M[id]?.best; if (!b) return; setTarget(id); setPlan(null); const c = {}; b.cells.forEach((v, i) => { if (v) c[i] = v; }); setDemo({ id, cells: c }); };

  const spawn = check?.spawn || {};
  const tg = check?.target?.id === target ? check.target : null;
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
      <Card title="Сетка Greenhouse" news="grid" right={<div className="tabs gh-modes">{[['plant', 'Сажать'], ['erase', 'Убирать'], ...(D.fromGame?.open ? [] : [['open', 'Открытые клетки']])].map(([k, l]) => <button key={k} className={mode === k ? 'active' : ''} disabled={!!demo} onClick={() => setMode(k)}>{l}</button>)}</div>}>
        {demo && <div className="gh-demo small"><span>Пример на всех 100 клетках: {M[demo.id].name}, мест: {M[demo.id].best.spots}. Твоя расстановка не тронута.</span><button className="btn" onClick={() => setDemo(null)}>Вернуться к своей</button></div>}
        <div className="gh-board-wrap"><div className="gh-board">
          {ALL.map(i => {
            const id = cells[i], sp = spawn[i], isT = sp?.includes(target), first = sp && (isT ? t : M[sp[0]]);
            return (
              <button key={i} className={`gb-cell gh-c${open.has(i) ? '' : ' locked'}${id ? ' in' : ''}${sp ? ` out soil-${SOIL[first.surface] || 'farmland'}` : ''}${isT ? ' target' : ''}${hint === i && !isT ? ' hint' : ''}`} onClick={() => click(i)}
                title={id ? name(id) : sp ? `Может вырасти: ${sp.map(name).join(', ')}` : open.has(i) ? '' : 'Клетка закрыта'}>
                {id ? <ItemIcon id={id} size={26} /> : sp ? <span className="gh-ghost"><ItemIcon id={first.id} size={22} /></span> : null}
              </button>
            );
          })}
        </div></div>
        <div className="gh-legend tiny muted"><span><i className="gb-cell in" /> посажено</span><span><i className="gb-cell out" /> здесь вырастет мутация</span><span><i className="gb-cell gh-c locked" /> клетка закрыта</span></div>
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
            <select className="gh-sel" value={target} onChange={e => { setTarget(e.target.value); setMore(l => l.filter(x => x !== e.target.value)); setPlan(null); setDemo(null); }}>{RAR.map(r => <optgroup key={r} label={RNAME[r]}>{D.mutations.filter(x => x.rarity === r && x.inputs.length).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}</select>
            {t.layout?.length > 0 && <button className="btn" onClick={putWiki} disabled={!!demo}>Поставить схему вики</button>}
          </div>
          {more.length > 0 && <div className="gh-chips gh-gap">{more.map(id => <button key={id} className="gh-chip gh-chip-x" onClick={() => setMore(l => l.filter(x => x !== id))} title="Убрать цель"><ItemIcon id={id} size={18} /> {name(id)} ×</button>)}</div>}
          {more.length < 3 && <div className="gh-row"><select className="gh-sel" value="" onChange={e => e.target.value && setMore(l => [...l, e.target.value])}><option value="">+ ещё цель в ту же сетку</option>{extra.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>}
          <div className="gh-row">
            <button className="btn primary" onClick={runPlan} disabled={busy}>{busy ? 'Подбираю…' : `Подобрать под мои клетки (${st.open.length})`}</button>
            {t.best && <button className="btn" onClick={() => showBest(target)}>Лучшая на 100 клетках</button>}
          </div>
          {err && <div className="small gh-neg gh-gap">{err}</div>}
          {plan && !demo && <div className="gh-plan small">
            {plan.targets.map(p => <div key={p.id} className="gh-step"><ItemIcon id={p.id} size={20} /><b>{name(p.id)}</b>
              <span className="muted">{p.spots.length ? `мест: ${p.spots.length}` : p.vinesShort ? `не помещается: открой ещё ${p.vinesShort} кл. (${p.vinesShort} Ethereal Vine${D.vine.price ? `, около ${coins(p.vinesShort * D.vine.price)}` : ''})` : 'не помещается на открытых клетках'}</span></div>)}
            <div className="tiny muted">{plan.ready ? 'Готовая посадка из расчёта по всем 100 клеткам.' : 'Посадка подобрана перебором: рабочая, но не обязательно лучшая из возможных.'}</div>
          </div>}
          {tg && (spotsOf
            ? <div className="gh-verdict ok"><Ico id={target} size={28} /><div><b>{t.name} вырастет</b><div className="small muted">Мест, где она появится: {spotsOf}. Шанс {t.chance}% за цикл на место, почва {t.surface}{t.size > 1 ? `, место ${t.size}×${t.size}` : ''}.</div></div></div>
            : <div className="gh-verdict bad"><Ico id={target} size={28} /><div><b>{t.name} пока не вырастет</b><div className="small muted">{tg.missing ? <>В клетке с пунктирной рамкой не хватает рядом: {tg.missing.need.map(q => `${q.cells} кл. ${name(q.id)}`).join(', ')}.</> : 'Нет свободного открытого места.'}</div></div></div>)}
          {grows.length > 0 && <>
            <div className="gh-list-h">Что вырастет на этой расстановке</div>
            <div className="gh-chips">{grows.map(id => <span key={id} className="gh-chip"><ItemIcon id={id} size={20} /> {name(id)}</span>)}</div>
            {grows.length > 1 && <div className="tiny muted gh-top">Если в одной клетке подходят несколько мутаций, какая из них появится — решает игра.</div>}
          </>}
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
        <Card title="Лучшая посадка по каждой мутации" news="best" right={<span className="tiny muted">все 100 клеток открыты</span>}>
          <div className="gh-best">
            <div className="gh-best-r gh-th"><span>Мутация</span><span>Мест</span><span>Схема вики</span><span>Соседей</span></div>
            {D.mutations.filter(m => m.best).map(m => (
              <button key={m.id} className={`gh-best-r${demo?.id === m.id ? ' active' : ''}`} onClick={() => showBest(m.id)}>
                <span className="gh-td-n"><ItemIcon id={m.id} size={22} /><b style={{ color: RCOL[m.rarity] }}>{m.name}</b></span>
                <span><b>{m.best.spots}</b></span><span className="muted">{m.wikiSpots ?? '—'}</span><span className="muted">{m.best.used} кл.</span>
              </button>))}
          </div>
          <div className="tiny muted">Мест — сколько мест одновременно ждут эту мутацию. «Схема вики» — та же схема 3×3, повторённая по сетке. Для растений 2×2 и 3×3 число найдено перебором и может быть не предельным.</div>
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
  const [tab, setTab] = useState(() => new URLSearchParams(location.search).get('gh') || 'path');
  const [target, setTarget] = useState(() => new URLSearchParams(location.search).get('m') || '');
  const [local, setLocal] = useProfileStore('greenhouse', null);
  const [mine, setMine] = useState(null); // отметки, сохранённые на сервере, с правками этой вкладки
  const timer = useRef(null), pending = useRef({});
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
  const pick = id => { setTarget(id); setTab('tree'); };
  const p = D.personal;
  return (
    <div className="gh">
      <Card className="gh-head">
        <div className="gh-hero"><ItemIcon id="GREENHOUSE_BLUEPRINT" size={48} /><div><h2>Greenhouse</h2><div className="muted small">Мутации: что растить дальше, что посадить и где, сколько это приносит.</div></div>
          <div className="gh-hero-st">
            <div><b>{have.size}/{D.mutations.length}</b><span className="tiny muted">мутаций изучено</span></div>
            <div><b>{st.open.length}/100</b><span className="tiny muted">клеток открыто</span></div>
            {!p.guest && <div><b>Growth Speed {p.speed}</b><span className="tiny muted">цикл роста {hours(p.cycleHours)}</span></div>}
            {!p.guest && <div><b>Plant Yield {p.yieldLvl}</b><span className="tiny muted">+{p.yieldLvl * 2}% урожая культур</span></div>}
          </div>
        </div>
      </Card>
      <Tabs tabs={[{ id: 'path', label: 'Развитие' }, { id: 'tree', label: 'Что посадить' }, { id: 'grid', label: 'Сетка' }, { id: 'profit', label: 'Прибыль' }]} value={tab} onChange={setTab} />
      {tab === 'path' && <Path D={D} M={M} name={name} have={have} game={game} toggle={toggle} pick={pick} />}
      {tab === 'tree' && <Tree D={D} M={M} name={name} target={tgt} setTarget={setTarget} have={have} toGrid={id => { setTarget(id); setTab('grid'); }} />}
      {tab === 'grid' && <Grid D={D} M={M} name={name} target={gridTarget} setTarget={setTarget} st={st} patch={patch} />}
      {tab === 'profit' && <Profit D={D} have={have} />}
    </div>
  );
}
