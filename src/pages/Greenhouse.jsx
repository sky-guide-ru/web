// МАКЕТ (не для слияния): раздел «Greenhouse» — развитие по мутациям, дерево до семян, сетка, прибыль.
// Данные — снимок справочника (greenhouse-proto.json), цены здесь примерные.
import { useMemo, useState } from 'react';
import { Card, Tabs, Badge } from '../components/ui.jsx';
import { ItemIcon } from '../components/ItemIcon.jsx';
import { useApp } from '../App.jsx';
import DATA from './greenhouse-proto.json';
import BEST from './greenhouse-best.json';
import './greenhouse.css';

const M = Object.fromEntries(DATA.mutations.map(m => [m.id, m]));
const NAME = { ...Object.fromEntries(DATA.crops.map(c => [c.id, c.name])), ...Object.fromEntries(DATA.mutations.map(m => [m.id, m.name])) };
const RAR = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];
const RNAME = { COMMON: 'Common', UNCOMMON: 'Uncommon', RARE: 'Rare', EPIC: 'Epic', LEGENDARY: 'Legendary' };
const RCOL = { COMMON: '#b9b9b9', UNCOMMON: '#55ff55', RARE: '#6a8dff', EPIC: '#c05cff', LEGENDARY: '#ffaa00' };
const SOIL = { Farmland: 'farmland', 'Soul Sand': 'soul_sand', Mycelium: 'mycelium', Sand: 'sand', 'End Stone': 'end_stone' };
const PRICE = { COMMON: 1800, UNCOMMON: 14000, RARE: 90000, EPIC: 420000, LEGENDARY: 2100000 };
const CROP_PRICE = 4.2;
const fmt = v => (v >= 1e6 ? `${(v / 1e6).toFixed(1).replace('.', ',')} млн` : v >= 1e3 ? `${Math.round(v / 1e3)} тыс.` : String(Math.round(v)));
const hours = h => (h >= 48 ? `${(h / 24).toFixed(1).replace('.', ',')} дн.` : `${Math.round(h)} ч`);
const cycleH = (speed, unique) => 4 / (1 + (speed >= 9 ? 0.5 : 0.05 * speed) + 0.025 * Math.min(10, unique));
// глубина мутации: сколько мутаций подряд надо вырастить до неё
const depth = id => { const m = M[id]; if (!m) return 0; if (m.id === 'SHELLFRUIT') return 1 + Math.max(depth('TURTLELLINI'), depth('BLASTBERRY')); return 1 + Math.max(0, ...m.inputs.map(i => depth(i.id))); };
const needOf = m => (m.id === 'SHELLFRUIT' ? [{ id: 'TURTLELLINI', plants: 1, cells: 1 }, { id: 'BLASTBERRY', plants: 1, cells: 1 }] : m.inputs);

function Ico({ id, size = 26 }) { const { openItem } = useApp(); return <ItemIcon id={id} size={size} onClick={() => openItem(id)} />; }
const Rar = ({ r }) => <Badge color={RCOL[r]}>{RNAME[r]}</Badge>;

// ---------- Развитие ----------
function Path({ have, toggle, pick }) {
  const tiers = useMemo(() => { const t = {}; for (const m of DATA.mutations) (t[depth(m.id)] ||= []).push(m); return Object.entries(t).sort((a, b) => a[0] - b[0]); }, []);
  const ready = DATA.mutations.filter(m => !have.has(m.id) && needOf(m).length && needOf(m).every(i => !M[i.id] || have.has(i.id))).sort((a, b) => depth(a.id) - depth(b.id) || RAR.indexOf(a.rarity) - RAR.indexOf(b.rarity));
  const next = ready[0];
  return (
    <>
      <Card title="Следующая мутация" news="next" right={<span className="tiny muted">изучено {have.size} из {DATA.mutations.length}</span>}>
        {next ? (
          <div className="gh-next">
            <Ico id={next.id} size={44} />
            <div className="gh-next-body">
              <b>{next.name}</b> <Rar r={next.rarity} />
              <div className="small muted">Все соседи уже изучены: {needOf(next).map(i => `${i.plants}× ${NAME[i.id]}`).join(', ')}. Почва {next.surface}{next.stages ? `, рост ${next.stages} стадий (${hours(next.stages * 4)})` : ', готова сразу'}.</div>
            </div>
            <button className="btn primary" onClick={() => pick(next.id)}>Что посадить</button>
          </div>
        ) : <div className="muted">Все доступные мутации изучены.</div>}
        {ready.length > 1 && <div className="gh-also small muted">Тоже можно прямо сейчас: {ready.slice(1, 6).map(m => <button key={m.id} className="chip" onClick={() => pick(m.id)}><ItemIcon id={m.id} size={16} /> {m.name}</button>)}</div>}
      </Card>
      <Card title="Путь по мутациям" news="path" right={<span className="tiny muted">отметь изученные в Crop Analyzer</span>}>
        {tiers.map(([d, list]) => {
          const done = list.filter(m => have.has(m.id)).length;
          return (
            <div key={d} className="gh-tier">
              <div className="gh-tier-head"><b>Ступень {d}</b><span className="muted small">{d === '1' ? 'из обычных культур' : `нужны мутации ступени ${d - 1}`}</span><span className={`gh-tier-n${done === list.length ? ' ok' : ''}`}>{done}/{list.length}</span></div>
              <div className="gh-tier-list">
                {list.map(m => (
                  <button key={m.id} className={`gh-mut${have.has(m.id) ? ' done' : ready.includes(m) ? ' next' : ' off'}`} onClick={() => toggle(m.id)} title={have.has(m.id) ? 'Изучена' : 'Отметить изученной'}>
                    <ItemIcon id={m.id} size={28} />
                    <span className="gh-mut-n" style={{ color: RCOL[m.rarity] }}>{m.name}</span>
                    {have.has(m.id) ? <span className="gb-ok">✓</span> : ready.includes(m) ? <span className="gh-dot" /> : null}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </Card>
    </>
  );
}

// ---------- Что посадить ----------
function Tree({ target, setTarget, have, cyc }) {
  const m = M[target];
  // каждая мутация дерева встречается один раз: соседи не тратятся, одна грядка даёт сколько нужно
  const nodes = useMemo(() => {
    const need = new Map(); const order = [];
    const walk = (id, qty, d) => { const x = M[id]; if (!x) return; if (!need.has(id)) { need.set(id, { qty: 0, d }); order.push(id); } const n = need.get(id); n.qty = Math.max(n.qty, qty); n.d = Math.max(n.d, d); for (const i of needOf(x)) walk(i.id, i.plants, d + 1); };
    walk(target, 1, 0);
    return order.map(id => ({ m: M[id], ...need.get(id) })).sort((a, b) => b.d - a.d);
  }, [target]);
  const seeds = {};
  for (const n of nodes) for (const i of needOf(n.m)) if (!M[i.id]) seeds[i.id] = (seeds[i.id] || 0) + i.plants;
  const chain = id => { const x = M[id]; if (!x) return 0; return (x.stages || 0) + Math.max(0, ...needOf(x).map(i => chain(i.id))); };
  const row = (id, qty, d, seen) => {
    const x = M[id];
    return (
      <div key={`${id}-${d}-${seen}`}>
        <div className={`gh-node${x && have.has(id) ? ' have' : ''}`} style={{ marginLeft: d * 22 }}>
          <span className="gh-node-q">{qty}×</span><Ico id={id} size={22} />
          <b style={x ? { color: RCOL[x.rarity] } : undefined}>{NAME[id] || id}</b>
          {x ? <span className="muted tiny">{x.surface}{x.size > 1 ? `, ${x.size}×${x.size}` : ''}{x.stages ? ` · ${hours(x.stages * cyc)}` : ''}</span> : <span className="muted tiny">семена</span>}
          {x && have.has(id) && <span className="gb-ok">✓ есть</span>}
        </div>
        {x && !have.has(id) && needOf(x).map((i, k) => row(i.id, i.plants, d + 1, `${seen}${k}`))}
      </div>
    );
  };
  return (
    <div className="gh-two">
      <Card title="Что нужно до семян" news="tree" right={
        <select className="gh-sel" value={target} onChange={e => setTarget(e.target.value)}>
          {RAR.map(r => <optgroup key={r} label={RNAME[r]}>{DATA.mutations.filter(x => x.rarity === r).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}
        </select>}>
        <div className="gh-target"><Ico id={m.id} size={40} /><div><b>{m.name}</b> <Rar r={m.rarity} /><div className="small muted">{m.condition ? (m.id === 'SHELLFRUIT' ? 'Взорвать Turtlellini с помощью Blastberry' : m.condition) : `Шанс появиться ${m.chance}% за цикл роста`}{m.effects.length ? ` · эффекты: ${m.effects.map(e => e.name).join(', ')}` : ''}</div></div></div>
        <div className="gh-tree">{row(m.id, 1, 0, 'r')}</div>
        <div className="tiny muted">Число — сколько растений поставить рядом. Изученные ветки свёрнуты: их можно посадить готовыми.</div>
      </Card>
      <div>
        <Card title="Общий список посадки" news="list">
          <div className="small muted gh-gap">Соседи не тратятся: одну грядку собирают один раз, и она даёт мутацию снова и снова.</div>
          <div className="gh-list-h">Семена</div>
          <div className="gh-chips">{Object.entries(seeds).map(([id, q]) => <span key={id} className="gh-chip"><ItemIcon id={id} size={20} /> {q}× {NAME[id]}</span>)}</div>
          <div className="gh-list-h">Вырастить по порядку</div>
          {nodes.filter(n => !have.has(n.m.id)).map((n, i) => (
            <div key={n.m.id} className="gh-step"><span className="gh-step-n">{i + 1}</span><ItemIcon id={n.m.id} size={22} /><b>{n.m.name}</b><span className="muted small">нужно {n.qty} шт. · {n.m.surface}</span></div>
          ))}
        </Card>
        <Card title="Сколько ждать">
          <div className="gh-stats">
            <div><b>{hours(chain(target) * cyc)}</b><span className="muted tiny">только рост по самой длинной ветке</span></div>
            <div><b>{hours(cyc)}</b><span className="muted tiny">твой цикл роста</span></div>
            <div><b>{nodes.filter(n => !have.has(n.m.id)).length}</b><span className="muted tiny">мутаций вырастить</span></div>
          </div>
          <div className="tiny muted">Появление мутации — шанс за цикл (обычно 25%), поэтому настоящий срок больше.</div>
        </Card>
      </div>
    </div>
  );
}

// ---------- Сетка ----------
const N = 10;
const START = new Set(Array.from({ length: 25 }, (_, k) => (2 + Math.floor(k / 5)) * N + 2 + (k % 5)));
function Grid({ target, setTarget }) {
  const [cells, setCells] = useState(() => { const c = {}; const L = M.CHOCOBERRY.layout; L.forEach((r, y) => r.forEach((id, x) => { if (id && id !== 'CHOCOBERRY') c[(3 + y) * N + 3 + x] = id; })); return c; });
  const [open, setOpen] = useState(START);
  const [brush, setBrush] = useState('CHOCONUT');
  const [mode, setMode] = useState('plant');
  const [fixed, setFixed] = useState(null); // клетки-цели из готового расчёта
  const loadBest = id => { const b = BEST[id]; if (!b) return; setTarget(id); const c = {}; b.grid.forEach((v, i) => { if (v) c[i] = v; }); setCells(c); setOpen(new Set(Array.from({ length: N * N }, (_, i) => i))); const f = new Set(); const sz = M[id].size || 1; for (const [x, y] of b.targets) for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) f.add((y + dy) * N + x + dx); setFixed(f); };
  const around = i => { const x = i % N, y = (i - x) / N, r = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < N && Y < N) r.push(Y * N + X); } return r; };
  // проверка: в какой пустой клетке что может вырасти
  const spawn = useMemo(() => {
    const out = {};
    for (let i = 0; i < N * N; i++) {
      if (cells[i] || !open.has(i)) continue;
      const cnt = {}; for (const j of around(i)) if (cells[j]) cnt[cells[j]] = (cnt[cells[j]] || 0) + 1;
      const ok = DATA.mutations.filter(m => m.inputs.length && m.size === 1 && m.inputs.every(q => (cnt[q.id] || 0) >= q.cells));
      if (ok.length) out[i] = ok;
    }
    return out;
  }, [cells, open]);
  const t = M[target];
  const best = useMemo(() => { // ближайшая к цели пустая клетка: чего не хватает
    let b = null;
    for (let i = 0; i < N * N; i++) { if (cells[i] || !open.has(i) || !t.inputs.length) continue; const cnt = {}; for (const j of around(i)) if (cells[j]) cnt[cells[j]] = (cnt[cells[j]] || 0) + 1; const miss = t.inputs.map(q => ({ id: q.id, n: Math.max(0, q.cells - (cnt[q.id] || 0)) })).filter(q => q.n); const s = miss.reduce((a, q) => a + q.n, 0); if (!b || s < b.s) b = { i, miss, s }; }
    return b;
  }, [cells, open, target]);
  const click = i => {
    setFixed(null);
    if (mode === 'open') return setOpen(o => { const n = new Set(o); n.has(i) ? n.delete(i) : n.add(i); return n; });
    if (!open.has(i)) return;
    setCells(c => { const n = { ...c }; if (n[i] === brush || mode === 'erase') delete n[i]; else n[i] = brush; return n; });
  };
  const put = () => { const L = t.layout; if (!L.length) return; setFixed(null); setCells(c => { const n = { ...c }; L.forEach((r, y) => r.forEach((id, x) => { const i = (3 + y) * N + 3 + x; delete n[i]; if (id && id !== t.id) n[i] = id; })); return n; }); };
  const uniq = new Set(Object.values(cells)).size;
  const used = Object.keys(cells).length;
  return (
    <div className="gh-two gh-two-grid">
      <Card title="Сетка Greenhouse" news="grid" right={<div className="tabs gh-modes">{[['plant', 'Сажать'], ['erase', 'Убирать'], ['open', 'Открытые клетки']].map(([k, l]) => <button key={k} className={mode === k ? 'active' : ''} onClick={() => setMode(k)}>{l}</button>)}</div>}>
        <div className="gh-board-wrap"><div className="gh-board">
          {Array.from({ length: N * N }, (_, i) => {
            const id = cells[i], sp = fixed ? (fixed.has(i) ? [t] : null) : spawn[i], isT = sp?.some(m => m.id === target);
            return (
              <button key={i} className={`gb-cell gh-c${open.has(i) ? '' : ' locked'}${id ? ' in' : ''}${sp ? ` out soil-${SOIL[sp[0].surface] || 'farmland'}` : ''}${isT ? ' target' : ''}${best && !fixed && best.i === i && !isT ? ' hint' : ''}`} onClick={() => click(i)} title={id ? NAME[id] : sp ? `Может вырасти: ${sp.map(m => m.name).join(', ')}` : ''}>
                {id ? <ItemIcon id={id} size={26} /> : sp ? <span className="gh-ghost"><ItemIcon id={sp[0].id} size={22} /></span> : null}
              </button>
            );
          })}
        </div></div>
        <div className="gh-legend tiny muted"><span><i className="gb-cell in" /> посажено</span><span><i className="gb-cell out" /> здесь вырастет мутация</span><span><i className="gb-cell gh-c locked" /> клетка закрыта</span></div>
        <div className="gh-palette">
          <div className="gh-list-h">Что сажать</div>
          <div className="gh-pal">{[...DATA.crops, ...DATA.mutations].map(c => <button key={c.id} className={`gh-pal-b${brush === c.id ? ' active' : ''}`} title={c.name} onClick={() => { setBrush(c.id); setMode('plant'); }}><ItemIcon id={c.id} size={24} /></button>)}</div>
          <div className="small">Выбрано: <b>{NAME[brush]}</b></div>
        </div>
      </Card>
      <div>
        <Card title="Проверка" news="check">
          <div className="gh-gap small muted">Цель</div>
          <div className="gh-row"><select className="gh-sel" value={target} onChange={e => setTarget(e.target.value)}>{DATA.mutations.filter(x => x.layout.length).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select><button className="btn" onClick={put}>Поставить схему</button></div>
          <div className="gh-row"><button className="btn primary" onClick={() => loadBest(target)} disabled={!BEST[target]}>Лучшая расстановка</button></div>
          {fixed && BEST[target]
            ? <div className="gh-verdict ok"><Ico id={target} size={28} /><div><b>{t.name}: {BEST[target].count} мест на 100 клеток</b><div className="small muted">Посадить {Object.entries(BEST[target].plants).map(([id, q]) => `${q}× ${NAME[id]}`).join(', ')}.{BEST[target].wiki ? ` Схема вики, повторённая по сетке, даёт ${BEST[target].wiki}.` : ''}{BEST[target].rivals.length ? ` В тех же клетках может вырасти и ${BEST[target].rivals.join(', ')}.` : ''}</div></div></div>
            : Object.values(spawn).some(l => l.some(m => m.id === target))
            ? <div className="gh-verdict ok"><Ico id={target} size={28} /><div><b>{t.name} вырастет</b><div className="small muted">Клеток, где она появится: {Object.values(spawn).filter(l => l.some(m => m.id === target)).length}. Шанс {t.chance}% за цикл на клетку, почва {t.surface}.</div></div></div>
            : <div className="gh-verdict bad"><Ico id={target} size={28} /><div><b>{t.name} пока не вырастет</b><div className="small muted">{best ? <>В отмеченной клетке не хватает: {best.miss.map(q => `${q.n}× ${NAME[q.id]}`).join(', ')}.</> : 'Нет свободной открытой клетки.'}</div></div></div>}
          {!fixed && Object.keys(spawn).length > 0 && <>
            <div className="gh-list-h">Что ещё вырастет на этой расстановке</div>
            <div className="gh-chips">{[...new Set(Object.values(spawn).flat())].map(m => <span key={m.id} className="gh-chip"><ItemIcon id={m.id} size={20} /> {m.name}</span>)}</div>
          </>}
        </Card>
        <Card title="Твой Greenhouse">
          <div className="gh-stats">
            <div><b>{open.size}/100</b><span className="muted tiny">клеток открыто</span></div>
            <div><b>{used}</b><span className="muted tiny">занято</span></div>
            <div><b>{Math.min(10, uniq)}/10</b><span className="muted tiny">Unique Crops</span></div>
            <div><b>{hours(cycleH(5, uniq)).replace(' ч', '')} ч {Math.round((cycleH(5, uniq) % 1) * 60)} мин</b><span className="muted tiny">цикл роста</span></div>
          </div>
          <div className="tiny muted">Клетку открывает 1 Ethereal Vine. Расстановка хранится на сайте и после входа видна на всех устройствах.</div>
        </Card>
        <Card title="Лучшая посадка по каждой мутации" news="best" right={<span className="tiny muted">все 100 клеток открыты</span>}>
          <div className="gh-best">
            <div className="gh-best-r gh-th"><span>Мутация</span><span>Мест</span><span>Схема вики</span><span>Соседей</span></div>
            {DATA.mutations.filter(m => BEST[m.id]).map(m => { const b = BEST[m.id]; return (
              <button key={m.id} className={`gh-best-r${target === m.id && fixed ? ' active' : ''}`} onClick={() => loadBest(m.id)}>
                <span className="gh-td-n"><ItemIcon id={m.id} size={22} /><b style={{ color: RCOL[m.rarity] }}>{m.name}</b></span>
                <span><b>{b.count}</b></span><span className="muted">{b.wiki ?? '—'}</span><span className="muted">{b.used} кл.</span>
              </button>); })}
          </div>
          <div className="tiny muted">Мест — сколько клеток одновременно ждут эту мутацию. Нажми на строку, чтобы увидеть расстановку.</div>
        </Card>
      </div>
    </div>
  );
}

// ---------- Прибыль ----------
function Profit({ have }) {
  const [ff, setFf] = useState(650);
  const [speed, setSpeed] = useState(5);
  const [uniq, setUniq] = useState(6);
  const [mine, setMine] = useState(false);
  const cyc = cycleH(speed, uniq);
  const rows = DATA.mutations.filter(m => m.stages && m.chance && m.inputs.length && (!mine || have.has(m.id))).map(m => {
    const crop = m.drops.reduce((s, d) => s + d.n, 0) * (1 + ff / 100) * (1 + 0.025 * Math.min(10, uniq)) * CROP_PRICE;
    const self = PRICE[m.rarity];
    const wait = 100 / m.chance + m.stages; // циклов от пустой клетки до сбора
    // соседи увядают после N мутаций: их цена делится на этот запас
    const wear = m.inputs.reduce((s, i) => s + (M[i.id] ? PRICE[M[i.id].rarity] * i.plants / (M[i.id].spreads || 8) : 0), 0);
    const profit = crop + self - wear;
    return { m, crop, self, wear, profit, h: wait * cyc, perH: profit / (wait * cyc) / (m.size * m.size) };
  }).sort((a, b) => b.perH - a.perH);
  const max = Math.max(...rows.map(r => r.perH));
  return (
    <Card title="Прибыль мутаций" news="profit" right={<label className="small gh-check"><input type="checkbox" checked={mine} onChange={e => setMine(e.target.checked)} /> только изученные</label>}>
      <div className="gh-ctl">
        <label>Farming Fortune <b>{ff}</b><input type="range" min="0" max="2000" step="10" value={ff} onChange={e => setFf(+e.target.value)} /><span className="tiny muted">из твоего профиля</span></label>
        <label>Growth Speed <b>{speed}/9</b><input type="range" min="0" max="9" value={speed} onChange={e => setSpeed(+e.target.value)} /><span className="tiny muted">улучшение в Desk</span></label>
        <label>Unique Crops <b>{uniq}/10</b><input type="range" min="0" max="10" value={uniq} onChange={e => setUniq(+e.target.value)} /><span className="tiny muted">цикл роста {hours(cyc).replace(' ч', '')} ч {Math.round((cyc % 1) * 60)} мин</span></label>
      </div>
      <div className="gh-table">
        <div className="gh-tr gh-th"><span>Мутация</span><span>От пустой клетки до сбора</span><span>Урожай культур</span><span>Сама мутация</span><span>Износ соседей</span><span>Монет в час с клетки</span></div>
        {rows.slice(0, 12).map(r => (
          <div key={r.m.id} className="gh-tr">
            <span className="gh-td-n"><Ico id={r.m.id} size={26} /><span><b style={{ color: RCOL[r.m.rarity] }}>{r.m.name}</b><span className="tiny muted">{r.m.stages} стадий{r.m.size > 1 ? ` · ${r.m.size}×${r.m.size}` : ''}</span></span></span>
            <span>{hours(r.h)}</span>
            <span>{fmt(r.crop)}</span>
            <span>{fmt(r.self)}</span>
            <span className="gh-neg">−{fmt(r.wear)}</span>
            <span className="gh-td-v"><b>{fmt(r.perH)}</b><i className="gb-bar"><i style={{ width: `${Math.max(2, r.perH / max * 100)}%` }} /></i></span>
          </div>
        ))}
      </div>
      <div className="tiny muted">Ожидание появления считается по шансу за цикл. Соседи не уходят с урожаем, но увядают после нескольких мутаций, поэтому их цена разложена на этот запас.</div>
    </Card>
  );
}

export default function Greenhouse() {
  const [tab, setTab] = useState(() => new URLSearchParams(location.search).get('gh') || 'path');
  const [have, setHave] = useState(() => new Set(['ASHWREATH', 'CHOCONUT', 'DUSTGRAIN', 'GLOOMGOURD', 'SCOURROOT', 'SHADEVINE', 'VEILSHROOM', 'WITHERBLOOM', 'LONELILY', 'CREAMBLOOM', 'CHOCOBERRY', 'DUSKBLOOM', 'COALROOT']));
  const [target, setTarget] = useState(() => new URLSearchParams(location.search).get('m') || 'CHOCOBERRY');
  const toggle = id => setHave(h => { const n = new Set(h); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const pick = id => { setTarget(id); setTab('tree'); };
  return (
    <div className="gh">
      <Card className="gh-head">
        <div className="gh-hero"><ItemIcon id="GREENHOUSE_BLUEPRINT" size={48} /><div><h2>Greenhouse</h2><div className="muted small">Мутации: что растить дальше, что посадить и где, сколько это приносит.</div></div>
          <div className="gh-hero-st"><div><b>{have.size}/40</b><span className="tiny muted">мутаций изучено</span></div><div><b>Growth Speed 5</b><span className="tiny muted">цикл роста 3 ч 12 мин</span></div><div><b>Yield 4</b><span className="tiny muted">+8% урожая</span></div></div>
        </div>
      </Card>
      <Tabs tabs={[{ id: 'path', label: 'Развитие' }, { id: 'tree', label: 'Что посадить' }, { id: 'grid', label: 'Сетка' }, { id: 'profit', label: 'Прибыль' }]} value={tab} onChange={setTab} />
      {tab === 'path' && <Path have={have} toggle={toggle} pick={pick} />}
      {tab === 'tree' && <Tree target={target} setTarget={setTarget} have={have} cyc={cycleH(5, 6)} />}
      {tab === 'grid' && <Grid target={target} setTarget={setTarget} />}
      {tab === 'profit' && <Profit have={have} />}
    </div>
  );
}
