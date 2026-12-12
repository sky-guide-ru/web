// Редактор нод «Что делать» (только владельцу): холст с нодами и связями, карточка ноды, правки слоем поверх автографа,
// проверка до сохранения, предпросмотр маршрута на профиле, история и откат. Данные и проверки — у api (/api/admin/plan-graph).
// Правки владельца — отдельный слой (список операций add/edit/disable): автограф из core они не затирают и переживают пересборку.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ItemIcon } from '../components/ItemIcon.jsx';
import { LOCALE } from '../i18n.js';
import './PlanGraph.css';

const URL = '/api/admin/plan-graph';
const post = (path, body, method = 'POST') => fetch(URL + path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error((j.errors || [j.error || `Ошибка ${r.status}`])[0]); e.errors = j.errors; e.status = r.status; throw e; } return j; });

const BRANCHES = { combat: 'Combat', dungeons: 'Dungeons', slayers: 'Slayers', kuudra: 'Kuudra', mining: 'Mining' };
const STAGES = { novice: 'новичок', early: 'начало', mid: 'середина', late: 'поздняя', endgame: 'Endgame' };
const NW = 224, NH = 84, GX = 20, GY = 64; // ноды в ряду — GX, между рядами — GY
const needIds = n => (typeof n === 'string' ? [n] : n.any);
const when = t => new Date(t).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Дерево сверху вниз: ряд = самый длинный путь от начала; в ряду ноды стоят под своими «родителями», чтобы ветки расходились видимо */
function layout(nodes, edges) {
  const ids = nodes.map(n => n.id);
  const into = new Map(ids.map(i => [i, []]));
  for (const e of edges) into.get(e.to)?.push(e.from);
  const depth = new Map();
  const d = (id, path = new Set()) => {
    if (depth.has(id)) return depth.get(id);
    if (path.has(id)) return 0;
    path.add(id);
    const v = (into.get(id) || []).reduce((m, p) => Math.max(m, d(p, path) + 1), 0);
    path.delete(id);
    depth.set(id, v);
    return v;
  };
  ids.forEach(i => d(i));
  const rows = new Map();
  for (const n of nodes) { const l = depth.get(n.id); (rows.get(l) || rows.set(l, []).get(l)).push(n); }
  const pos = new Map();
  const STEP = NW + GX;
  for (const l of [...rows.keys()].sort((a, b) => a - b)) {
    const list = rows.get(l);
    const bary = n => { const xs = (into.get(n.id) || []).map(p => pos.get(p)?.x).filter(x => x != null); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };
    list.sort((a, b) => (bary(a) ?? 1e9) - (bary(b) ?? 1e9) || (a.branch || '').localeCompare(b.branch || '') || a.id.localeCompare(b.id));
    let x = 0;
    list.forEach(n => { const want = bary(n); x = Math.max(x, want != null ? want : 0); pos.set(n.id, { x, y: l * (NH + GY) }); x += STEP; });
  }
  const minX = Math.min(0, ...[...pos.values()].map(p => p.x));
  for (const p of pos.values()) p.x -= minX;
  const maxX = Math.max(0, ...[...pos.values()].map(p => p.x));
  const maxY = Math.max(0, ...[...pos.values()].map(p => p.y));
  return { pos, width: maxX + NW, height: maxY + NH };
}

const keyOf = (kind, v) => (kind === 'opens' ? `${v.from}>${v.to}` : kind === 'requires' ? v.to : v.id);
const touches = (e, id) => e.key === id || (e.kind === 'opens' && (e.key.startsWith(id + '>') || e.key.endsWith('>' + id)));

const XIcon = () => <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;

export default function PlanGraph() {
  const [snap, setSnap] = useState(null);
  const [err, setErr] = useState(null);
  const [overlay, setOverlay] = useState([]);
  const [draft, setDraft] = useState(null);   // { graph, nodes } с учётом несохранённых правок
  const [errors, setErrors] = useState([]);
  const [states, setStates] = useState({});
  const [player, setPlayer] = useState('');
  const [who, setWho] = useState(null);
  const [branch, setBranch] = useState('');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [preview, setPreview] = useState(null);
  const [hist, setHist] = useState(null);
  const [zoom, setZoom] = useState(null); // null — вписать всё дерево в окно
  const [box, setBox] = useState({ w: 0, h: 0 });

  const load = useCallback(() => fetch(URL, { cache: 'no-store' })
    .then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status === 403 ? 'Раздел только для владельца сайта' : `Ошибка ${r.status}`))))
    .then(j => { setSnap(j); setOverlay(j.overlay); setDraft({ graph: j.graph, nodes: j.nodes, tree: j.tree }); setErrors(j.errors || []); }), []);
  useEffect(() => { load().catch(e => setErr(e.message)); }, [load]);

  const dirty = snap && JSON.stringify(overlay) !== JSON.stringify(snap.overlay);

  // проверка + описания нод с правками: после паузы в вводе
  useEffect(() => {
    if (!snap) return undefined;
    let live = true;
    const t = setTimeout(() => {
      post('/check', { overlay }).then(j => { if (!live) return; setErrors(j.errors || []); if (j.ok) setDraft({ graph: j.graph, nodes: j.nodes, tree: j.tree }); }).catch(e => live && setErrors([e.message]));
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [overlay, snap]);

  // ✓/✕ на профиле
  useEffect(() => {
    if (!snap || errors.length) return undefined;
    let live = true;
    const t = setTimeout(() => {
      post('/states', { overlay, player: player.trim() }).then(j => { if (live) { setStates(j.states); setWho(j.player); setMsg(m => (m?.profile ? null : m)); } })
        .catch(e => live && setMsg({ ok: false, profile: true, text: `Профиль для ✓/✕: ${e.message}` }));
    }, 500);
    return () => { live = false; clearTimeout(t); };
  }, [overlay, player, snap, errors.length]);

  const info = useMemo(() => new Map((draft?.nodes || []).map(n => [n.id, n])), [draft]);
  // Дерево строит core (goalTree): ноды — только цели и рубежи; уровни, деньги и доступ — условия на цели (значки на ноде)
  const view = useMemo(() => {
    if (!draft) return null;
    const goals = Object.values(draft.tree.nodes);
    const edges = draft.tree.edges.map(e => ({ from: e.from, to: e.to, need: e.kind === 'requires', open: e.kind === 'opens' }));
    const inBranch = n => !branch || n.branch === branch;
    const hit = n => !q.trim() || `${n.id} ${n.title.ru} ${n.title.en}`.toLowerCase().includes(q.trim().toLowerCase());
    const core = new Set(goals.filter(n => inBranch(n) && hit(n)).map(n => n.id));
    const near = new Set();
    if (branch || q.trim()) for (const e of edges) { if (core.has(e.from) && !core.has(e.to)) near.add(e.to); if (core.has(e.to) && !core.has(e.from)) near.add(e.from); }
    const shown = goals.filter(n => core.has(n.id) || near.has(n.id));
    const ids = new Set(shown.map(n => n.id));
    const es = edges.filter(e => ids.has(e.from) && ids.has(e.to));
    return { shown, near, edges: es, ...layout(shown, es) };
  }, [draft, branch, q]);

  // ---- правки слоя ----
  const why = reason.trim();
  const base = snap?.base;
  const inBase = (kind, key) => {
    if (kind === 'requires') return !!base.requires.some(r => r.to === key);
    if (kind === 'opens') return !!base.opens.some(o => `${o.from}>${o.to}` === key);
    return !!(base[kind] || {})[key];
  };
  /** Записать правку: сливается с прежней по тому же виду и ключу; значение для add — целиком, для edit — только изменённое */
  const put = (kind, key, patch, full) => setOverlay(list => {
    const i = list.findIndex(e => e.kind === kind && e.key === key);
    const prev = list[i];
    const rest = list.filter((_, j) => j !== i);
    if (prev && prev.op !== 'disable') return [...rest, { ...prev, value: { ...prev.value, ...patch }, why: why || prev.why }];
    const exists = inBase(kind, key);
    return [...rest, exists ? { op: 'edit', kind, key, value: patch, why } : { op: 'add', kind, key, value: { ...(full || {}), ...patch }, why }];
  });
  const drop = (kind, key) => setOverlay(list => {
    const prev = list.find(e => e.kind === kind && e.key === key);
    const rest = list.filter(e => !(e.kind === kind && e.key === key));
    if (prev?.op === 'add' || !inBase(kind, key)) return rest;
    return [...rest, { op: 'disable', kind, key, why }];
  });
  const revert = id => setOverlay(list => list.filter(e => !touches(e, id)));

  const node = sel && info.get(sel);
  const canvasRef = useRef(null);
  const zRef = useRef(1);
  const anchor = useRef(null);
  // Трекпад: два пальца двигают холст (родная прокрутка), щипок (wheel с ctrlKey, в Safari — gesture*) масштабирует вокруг курсора
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return undefined;
    let acc = 1; let at = null; let raf = 0; let last = 1;
    const apply = () => {
      raf = 0;
      const z0 = zRef.current; const z1 = Math.min(1.5, Math.max(0.15, z0 * acc)); acc = 1;
      const fit = el.querySelector('.pg-fit');
      if (!at || !fit || z1 === z0) return;
      anchor.current = { u: (at.x - fit.getBoundingClientRect().left) / z0, v: (at.y - fit.getBoundingClientRect().top) / z0, x: at.x, y: at.y };
      setZoom(+z1.toFixed(3));
    };
    const pinch = (f, x, y) => { at = { x, y }; acc *= f; if (!raf) raf = requestAnimationFrame(apply); };
    const onWheel = e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); pinch(Math.exp(-Math.max(-30, Math.min(30, e.deltaY)) * 0.012), e.clientX, e.clientY); };
    const onStart = e => { e.preventDefault(); last = 1; };
    const onChange = e => { e.preventDefault(); pinch(e.scale / last, e.clientX, e.clientY); last = e.scale; };
    const stop = e => e.preventDefault();
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', onStart); el.addEventListener('gesturechange', onChange); el.addEventListener('gestureend', stop);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', onStart); el.removeEventListener('gesturechange', onChange); el.removeEventListener('gestureend', stop);
    };
  }, [snap && 1]);
  useLayoutEffect(() => {
    const a = anchor.current; const el = canvasRef.current; const fit = el?.querySelector('.pg-fit');
    if (!a || !fit) return;
    anchor.current = null;
    const r = fit.getBoundingClientRect(); const z = zRef.current;
    el.scrollLeft += r.left + a.u * z - a.x; el.scrollTop += r.top + a.v * z - a.y;
  }, [zoom]);
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return undefined;
    const f = () => setBox({ w: el.clientWidth - 24, h: el.clientHeight - 24 });
    f();
    const ro = new ResizeObserver(f); ro.observe(el);
    return () => ro.disconnect();
  }, [snap && 1]);
  useEffect(() => {
    const el = canvasRef.current?.querySelector('.pg-node.sel');
    if (el) el.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [sel]);
  const reqOf = id => draft.graph.requires.find(r => r.to === id);
  const stamp = () => `владелец, ${new Date().toLocaleDateString(LOCALE)}`;

  /** Новая нода-цель: рубеж и требование «нужна такая-то нода» (ветку и этап берём у неё) */
  const addGoal = (id, t, needId) => {
    put('milestones', id, { title: t, branch: info.get(needId)?.branch || 'combat', stage: info.get(needId)?.stage || 'novice' }, {});
    put('requires', id, { needs: [needId], src: 'решение владельца', checked: null }, { to: id });
    setSel(id);
  };

  const save = async () => {
    setBusy(true); setMsg(null);
    try {
      const j = await post('', { overlay, note, rev: snap.rev }, 'PUT');
      setSnap(j); setOverlay(j.overlay); setDraft({ graph: j.graph, nodes: j.nodes, tree: j.tree }); setNote(''); setPreview(null);
      setMsg({ ok: true, text: `Сохранено, правка №${j.rev}. План на сайте уже строится по новому графу` });
    } catch (e) { setMsg({ ok: false, text: e.message }); } finally { setBusy(false); }
  };
  const runPreview = async () => {
    setBusy(true); setMsg(null);
    try { setPreview(await post('/preview', { overlay, player: player.trim() })); } catch (e) { setMsg({ ok: false, text: e.message }); } finally { setBusy(false); }
  };
  const openHist = async () => { try { setHist((await fetch(URL + '/history', { cache: 'no-store' }).then(r => r.json())).history); } catch (e) { setMsg({ ok: false, text: e.message }); } };
  const rollback = async rev => {
    if (!window.confirm(`Вернуть слой правок, каким он был после записи №${rev}? Сейчас сохранённый слой заменится (откат тоже попадёт в историю).`)) return;
    try { const j = await post('/rollback', { rev }); setSnap(j); setOverlay(j.overlay); setDraft({ graph: j.graph, nodes: j.nodes, tree: j.tree }); setHist(null); setMsg({ ok: true, text: `Слой возвращён к записи №${rev}` }); } catch (e) { setMsg({ ok: false, text: e.message }); }
  };

  if (err) return <div className="card warn-card">{err}</div>;
  if (!snap || !draft || !view) return <div className="muted small"><div className="spinner" /> Читаю граф…</div>;

  const fit = Math.max(0.15, Math.min(1, box.w / view.width || 1, box.h / Math.max(view.height, 120) || 1));
  const z = zoom ?? fit;
  zRef.current = z;
  const empty = Object.entries(BRANCHES).filter(([k]) => !draft.nodes.some(n => n.branch === k)).map(([, v]) => v);
  const title = id => info.get(id)?.title.ru || id;
  const mark = id => { const s = states[id]; return !s ? null : s.done ? 'ok' : s.ready ? 'go' : 'no'; };
  const ownerEdits = id => overlay.filter(e => touches(e, id));
  const lacks = overlay.filter(e => !e.why).length;

  return (
    <div className="db-page pg-page">

      <section className="card pg-bar" title="Правки лежат отдельным слоем поверх автографа: пересборка справочника и новые версии их не затирают. Сначала проверка и предпросмотр на профиле, потом сохранение. Пунктир — решение о маршруте («зачем»), сплошная линия — требование игры.">
        <div className="pg-row">
          <select value={branch} onChange={e => setBranch(e.target.value)} aria-label="Ветка">
            <option value="">Все ветки</option>
            {Object.entries(BRANCHES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input className="pg-in" value={q} onChange={e => setQ(e.target.value)} placeholder="Найти ноду" aria-label="Поиск ноды" />
          <input className="pg-in" value={player} onChange={e => setPlayer(e.target.value)} placeholder="Профиль для ✓/✕ (пусто — свой)" aria-label="Профиль" />
          <span className="pg-zoom" role="group" aria-label="Масштаб">
            <button onClick={() => setZoom(Math.max(0.15, +(z - 0.15).toFixed(2)))} aria-label="Меньше">−</button>
            <button onClick={() => setZoom(null)} title="Вписать всё дерево в окно">Вписать</button>
            <button onClick={() => setZoom(Math.min(1.5, +(z + 0.15).toFixed(2)))} aria-label="Больше">+</button>
          </span>
          <span className="muted small">{who ? `✓/✕ по профилю ${who}` : ''}</span>
        </div>
        <div className="pg-row">
          <input className="pg-in wide" value={reason} onChange={e => setReason(e.target.value)} placeholder="Причина правок (уйдёт в историю)" aria-label="Причина правок" maxLength={300} />
          <input className="pg-in" value={note} onChange={e => setNote(e.target.value)} placeholder="Подпись к сохранению" aria-label="Подпись" maxLength={300} />
          <button onClick={runPreview} disabled={busy || !!errors.length}>Как изменится маршрут</button>
          <button className="pg-save" onClick={save} disabled={busy || !dirty || !!errors.length || lacks > 0}>Сохранить{dirty ? ` (${overlay.length})` : ''}</button>
          <button onClick={() => setOverlay(snap.overlay)} disabled={!dirty}>Сбросить несохранённое</button>
          <button onClick={openHist}>История</button>
        </div>
        {errors.length > 0 && <ul className="pg-errors" role="alert">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
        {lacks > 0 && !errors.length && <p className="pg-warn">У {lacks} правок нет причины: впиши её в поле «Причина правок», она подставится в новые правки. Для прежних открой их в карточке ноды.</p>}
        {msg && <p className={msg.ok ? 'pg-ok' : 'pg-warn'}>{msg.text}</p>}
        {empty.length > 0 && <p className="muted small">Ветки {empty.join(', ')} в графе ещё не заполнены: их ноды появятся, когда граф дополнят. Сейчас в нём только боевые ветки.</p>}
        {snap.unverified.length > 0 && <p className="muted small">Факты без даты сверки с вики: {snap.unverified.map(u => title(u.to)).join(', ')}.</p>}
      </section>

      {preview && (
        <section className="card pg-preview">
          <h3>Маршрут на профиле {preview.player}</h3>
          <div className="pg-cols">
            {[['Сейчас', preview.before], ['С правками', preview.after]].map(([h, p]) => (
              <div key={h}>
                <b>{h}</b>
                <ol>{p.now.map(s => <li key={s.id} className={(h === 'С правками' ? preview.changes.added : preview.changes.removed).includes(s.id) ? 'chg' : ''}>{title(s.id)}</li>)}</ol>
                {!p.now.length && <p className="muted small">Готовых шагов нет</p>}
              </div>
            ))}
          </div>
          <p className="muted small">{preview.changes.added.length || preview.changes.removed.length ? `Появилось: ${preview.changes.added.map(title).join(', ') || '—'}. Ушло: ${preview.changes.removed.map(title).join(', ') || '—'}.` : 'Шаги «Сделать сейчас» на этом профиле не меняются.'}</p>
          <button onClick={() => setPreview(null)}>Закрыть</button>
        </section>
      )}

      {hist && (
        <section className="card pg-hist">
          <h3>История правок</h3>
          {!hist.length && <p className="muted">Правок владельца ещё не было.</p>}
          <ul>{hist.map(h => (
            <li key={h.rev}>
              <b>№{h.rev}</b> · {when(h.at)} · {h.by} · {h.kind === 'rollback' ? 'откат' : 'сохранение'} · правок в слое: {h.count}
              {h.note && <span className="muted"> — {h.note}</span>}
              {h.rev !== snap.rev && <button onClick={() => rollback(h.rev)}>Вернуть</button>}
              {h.rev === snap.rev && <span className="db-pill ok">сейчас</span>}
            </li>
          ))}</ul>
          <button onClick={() => setHist(null)}>Закрыть</button>
        </section>
      )}

      <div className="pg-main">
        <div className="pg-canvas card" ref={canvasRef} role="region" aria-label="Холст нод">
          <div className="pg-fit" style={{ width: view.width * z, height: Math.max(view.height, 120) * z }}>
          <div className="pg-stage" style={{ width: view.width, height: Math.max(view.height, 120), transform: `scale(${z})` }}>
            <svg width={view.width} height={Math.max(view.height, 120)} aria-hidden="true">
              <defs><marker id="pg-arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="currentColor" /></marker></defs>
              {view.edges.map(e => {
                const a = view.pos.get(e.from), b = view.pos.get(e.to);
                const x1 = a.x + NW / 2, y1 = a.y + NH, x2 = b.x + NW / 2, y2 = b.y, dy = Math.max(24, (y2 - y1) / 2);
                const on = sel && (e.from === sel || e.to === sel);
                return <path key={`${e.from}>${e.to}`} d={`M${x1} ${y1}C${x1} ${y1 + dy} ${x2} ${y2 - dy} ${x2} ${y2}`} markerEnd="url(#pg-arr)"
                  className={`pg-edge ${e.need ? 'need' : 'open'} ${e.need && e.open ? 'both' : ''} ${on ? 'on' : ''}`} />;
              })}
            </svg>
            {view.shown.map(n => {
              const p = view.pos.get(n.id), m = mark(n.id), s = states[n.id];
              const mine = ownerEdits(n.id).length > 0;
              return (
                <button key={n.id} data-branch={n.branch} className={`pg-node ${sel === n.id ? 'sel' : ''} ${view.near.has(n.id) ? 'near' : ''} ${mine ? 'mine' : ''} m-${m || 'none'}`}
                  style={{ left: p.x, top: p.y, width: NW, height: NH }} onClick={() => setSel(n.id)} title={n.id}>
                  <span className="pg-ico">{n.icon ? <ItemIcon id={n.icon} size={34} /> : '◆'}</span>
                  <span className="pg-txt">
                    <b>{n.title.ru}</b>
                    <i>{n.title.en}</i>
                    <small>{[BRANCHES[n.branch] || n.branch, STAGES[n.stage] || n.stage, n.kind === 'milestone' ? 'рубеж' : n.kind === 'access' ? 'доступ' : null].filter(Boolean).join(' · ')}</small>
                    {n.conditions?.length > 0 && <em className="pg-chips">{n.conditions.map(c => <span key={c.id} className={states[c.id] ? (states[c.id].done ? 'ok' : 'no') : ''} title={c.via ? `через ${info.get(c.via)?.title.ru || c.via}` : undefined}>{states[c.id] ? (states[c.id].done ? '✓' : '✕') : ''} {info.get(c.id)?.title.ru || c.id}</span>)}</em>}
                  </span>
                  <span className="pg-flags">
                    {m && <span className={`pg-mark ${m}`} title={m === 'ok' ? 'Выполнено' : m === 'go' ? 'Можно делать сейчас' : 'Пока закрыто'}>{m === 'ok' ? '✓' : m === 'go' ? '▶' : '✕'}</span>}
                    {s && s.need != null && !s.done && <small>{s.have}/{s.need}</small>}
                    {mine && <span className="pg-own" title="Есть правка владельца">✎</span>}
                    {n.verified === false && <span className="pg-unv" title="Не сверено с вики">?</span>}
                  </span>
                </button>
              );
            })}
          </div>
          </div>
        </div>

        <aside className="pg-side card" aria-live="polite">
          {!node ? <p className="muted">Нажми на ноду, чтобы увидеть её требования, источник и поправить. Пунктир — решение о маршруте («зачем»), сплошная — требование игры.</p> : (
            <NodePanel key={node.id} n={node} snap={snap} info={info} states={states} edits={ownerEdits(node.id)} req={reqOf(node.id)}
              opens={draft.graph.opens.filter(o => o.from === node.id)} ids={[...info.keys()].sort()} goalIds={Object.keys(draft.tree.nodes).sort()}
              api={{ put, drop, revert, select: setSel, why, stamp, setOverlay, title }} />
          )}
          {!node && <NewGoal ids={Object.keys(draft.tree.nodes).sort()} title={title} onAdd={addGoal} />}
        </aside>
      </div>
    </div>
  );
}

function NewGoal({ ids, title, onAdd }) {
  const [id, setId] = useState('');
  const [t, setT] = useState('');
  const [needId, setNeed] = useState('');
  const okId = /^ms:[a-z0-9-]{2,40}$/.test(id) && !ids.includes(id);
  return (
    <div className="pg-new">
      <h4>Новая нода-цель</h4>
      <input className="pg-in" value={id} onChange={e => setId(e.target.value.trim())} placeholder="Код: ms:my-goal" aria-label="Код новой ноды" />
      <input className="pg-in" value={t} onChange={e => setT(e.target.value)} placeholder="Название по-русски" aria-label="Название" />
      <select value={needId} onChange={e => setNeed(e.target.value)} aria-label="Что нужно сначала">
        <option value="">Что нужно сначала…</option>
        {ids.map(i => <option key={i} value={i}>{title(i)}</option>)}
      </select>
      <button disabled={!okId || !t.trim() || !needId} onClick={() => { onAdd(id, t.trim(), needId); setId(''); setT(''); setNeed(''); }}>Добавить</button>
    </div>
  );
}

function Field({ label, children }) { return <label className="pg-f"><span>{label}</span>{children}</label>; }

function NodePanel({ n, snap, info, states, edits, req, opens, ids, goalIds, api }) {
  const s = states[n.id];
  const isMs = n.kind === 'milestone';
  const metaKind = isMs ? 'milestones' : 'nodes';
  const meta = (patch, full) => api.put(metaKind, n.id, patch, isMs ? undefined : full);
  const [newNeed, setNewNeed] = useState('');
  const [newOpen, setNewOpen] = useState('');
  const [newWhy, setNewWhy] = useState('');
  const needs = req?.needs || [];
  const setNeeds = list => (list.length ? api.put('requires', n.id, { needs: list }, { to: n.id, src: 'решение владельца', checked: null }) : api.drop('requires', n.id));
  const doneMark = id => (states[id] ? (states[id].done ? '✓' : '✕') : '');
  const link = id => <button className="pg-link" onClick={() => api.select(id)}>{doneMark(id)} {api.title(id)}</button>;

  return (
    <div className="pg-card">
      <header>
        <span className="pg-ico big">{n.icon ? <ItemIcon id={n.icon} size={48} /> : '◆'}</span>
        <div><h3>{n.title.ru}</h3><p className="muted">{n.title.en}</p></div>
      </header>
      <p className="pg-tags">
        <span className="db-pill off">{n.role === 'condition' ? 'условие' : 'цель'}</span>
        {n.branch && <span className="db-pill off">{BRANCHES[n.branch] || n.branch}</span>}
        {n.stage && <span className="db-pill off">{STAGES[n.stage] || n.stage}</span>}
        <span className={`db-pill ${edits.length ? 'ok' : 'off'}`}>{edits.length ? 'правка владельца' : 'авто'}</span>
        {n.verified === false && <span className="db-pill bad">не сверено с вики</span>}
        {n.verified === true && <span className="db-pill ok">сверено {n.checked}</span>}
      </p>
      <p className="muted small">Код: <code>{n.id}</code></p>

      {s && <p className={`pg-state ${s.done ? 'ok' : s.ready ? 'go' : 'no'}`}>
        {s.done ? '✓ Выполнено' : s.ready ? '▶ Можно делать сейчас' : '✕ Пока закрыто'}{s.need != null ? ` · есть ${s.have} из ${s.need}` : ''}
        {!s.done && s.blockers.length > 0 && <span> · мешает: {s.blockers.map(b => <span key={b}>{link(b)} </span>)}</span>}
      </p>}

      <h4>Нужно для этой ноды</h4>
      {!needs.length && <p className="muted small">Требований нет: это начало ветки.</p>}
      <ul className="pg-list">{needs.map((x, i) => (
        <li key={i}>
          {typeof x === 'string' ? link(x) : <span>любое из: {x.any.map(a => <span key={a}>{link(a)} </span>)}</span>}
          <button className="pg-x" title="Убрать требование" onClick={() => setNeeds(needs.filter((_, j) => j !== i))}><XIcon /></button>
        </li>))}
      </ul>
      <div className="pg-add">
        <select value={newNeed} onChange={e => setNewNeed(e.target.value)} aria-label="Добавить требование">
          <option value="">Добавить требование…</option>
          {ids.filter(i => i !== n.id && !needs.includes(i)).map(i => <option key={i} value={i}>{api.title(i)} ({i})</option>)}
        </select>
        <button disabled={!newNeed} onClick={() => { setNeeds([...needs, newNeed]); setNewNeed(''); }}>+</button>
      </div>
      {req && <>
        <Field label="Источник факта"><input className="pg-in wide" value={req.src || ''} onChange={e => api.put('requires', n.id, { src: e.target.value })} /></Field>
        <Field label="Дата сверки"><input className="pg-in" value={req.checked || ''} placeholder="ГГГГ-ММ-ДД или пусто" onChange={e => api.put('requires', n.id, { checked: e.target.value.trim() || null })} /></Field>
        {req.note && <p className="muted small">Заметка: {req.note}</p>}
      </>}

      <h4>Зачем она, что открывает</h4>
      {!opens.length && <p className="muted small">Дальше ничего не открывает.</p>}
      <ul className="pg-list">{opens.map(o => {
        const k = `${o.from}>${o.to}`;
        return (
          <li key={k} className="col">
            <div>{link(o.to)}<button className="pg-x" title="Убрать связь" onClick={() => api.drop('opens', k)}><XIcon /></button></div>
            <input className="pg-in wide" value={o.why} maxLength={100} onChange={e => api.put('opens', k, { why: e.target.value })} aria-label={`Зачем: ${o.to}`} />
            <small className="muted">{o.by}</small>
          </li>);
      })}</ul>
      {n.role === 'condition' ? <p className="muted small">Это условие, а не цель: связи «открывает» ведут только между целями.</p> : <div className="pg-add col">
        <select value={newOpen} onChange={e => setNewOpen(e.target.value)} aria-label="Открывает">
          <option value="">Связать с нодой…</option>
          {goalIds.filter(i => i !== n.id && !opens.some(o => o.to === i)).map(i => <option key={i} value={i}>{api.title(i)} ({i})</option>)}
        </select>
        <input className="pg-in wide" value={newWhy} maxLength={100} onChange={e => setNewWhy(e.target.value)} placeholder="Зачем (до 100 знаков)" aria-label="Зачем связь" />
        <button disabled={!newOpen || !newWhy.trim()} onClick={() => {
          api.put('opens', `${n.id}>${newOpen}`, { from: n.id, to: newOpen, why: newWhy.trim(), by: api.stamp() }, { from: n.id, to: newOpen, why: newWhy.trim(), by: api.stamp() });
          setNewOpen(''); setNewWhy('');
        }}>Связать</button>
      </div>}

      <h4>Описание ноды</h4>
      <Field label="Название"><input className="pg-in wide" value={n.title.ru} onChange={e => meta({ title: e.target.value }, { })} /></Field>
      {!isMs && <Field label="Name (EN)"><input className="pg-in wide" value={n.title.en} onChange={e => meta({ en: e.target.value })} /></Field>}
      {!isMs && <Field label="Иконка (id предмета)"><input className="pg-in" value={n.icon || ''} onChange={e => meta({ icon: e.target.value.trim().toUpperCase() })} /></Field>}
      <Field label="Ветка"><select value={n.branch || ''} onChange={e => meta({ branch: e.target.value })}>{Object.entries(BRANCHES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      <Field label="Этап"><select value={n.stage || ''} onChange={e => meta({ stage: e.target.value })}><option value="" />{Object.entries(STAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      {!isMs && <Field label="Ссылка на вики"><input className="pg-in wide" value={n.wiki || ''} onChange={e => meta({ wiki: e.target.value.trim() })} /></Field>}
      {!isMs && <Field label="Инструкция «Как это делать»"><select value={n.action || ''} onChange={e => meta({ action: e.target.value || undefined })}><option value="">нет</option>{snap.actions.map(a => <option key={a} value={a}>{a}</option>)}</select></Field>}
      <p className="pg-links">
        {n.wiki && <a href={n.wiki} target="_blank" rel="noreferrer">Вики ↗</a>}
        {n.howto && <a href="#/guides">Как это делать: {n.howto}</a>}
      </p>
      {n.src && <p className="muted small">Источник: {n.src}</p>}

      {edits.length > 0 && <>
        <h4>Правки владельца по этой ноде</h4>
        <ul className="pg-list">{edits.map((e, i) => (
          <li key={i} className="col">
            <span><b>{{ add: 'добавлено', edit: 'изменено', disable: 'выключено' }[e.op]}</b> · {e.kind} · <code>{e.key}</code></span>
            <input className="pg-in wide" value={e.why || ''} placeholder="Причина (обязательно)" onChange={ev => api.setOverlay(l => l.map(x => (x === e ? { ...x, why: ev.target.value } : x)))} aria-label="Причина правки" />
            <small className="muted">{e.by ? `${e.by}, ` : ''}{e.at ? new Date(e.at).toLocaleDateString(LOCALE) : 'не сохранено'}</small>
          </li>))}
        </ul>
        <button onClick={() => api.revert(n.id)}>Вернуть автограф для этой ноды</button>
      </>}
    </div>
  );
}
